# SPDX-License-Identifier: 0BSD

"""Explicit app collaborators and the public-method binder for MeshChat."""

import inspect
from functools import wraps


class AppCollaborator:
    """Hold an explicit reference to the owning MeshChat app.

    Collaborator methods read and write app state through self.app so
    instance patches on the app remain visible.
    """

    def __init__(self, app):
        self.app = app


def _app_dict(app):
    try:
        data = object.__getattribute__(app, "__dict__")
    except AttributeError:
        data = getattr(app, "__dict__", None)
    if type(data) is dict:
        return data
    return None


def get_collaborator(app, attr, factory):
    """Return the collaborator stored on app, creating it when missing."""
    data = _app_dict(app)
    if data is not None:
        existing = data.get(attr)
        if isinstance(existing, factory):
            return existing
    collab = factory(app)
    try:
        setattr(app, attr, collab)
    except Exception:
        if data is not None:
            data[attr] = collab
    return collab


def get_lxmf_delivery(app):
    """Return the LXMF delivery collaborator, including send methods."""
    from meshchatx.src.backend.meshchat_lxmf_delivery import LxmfDelivery

    collab = get_collaborator(app, "lxmf_delivery", LxmfDelivery)
    data = _app_dict(app)
    if data is not None:
        data["lxmf_send"] = collab
    else:
        try:
            app.lxmf_send = collab
        except Exception:
            pass
    return collab


def _collaborator_members(collab_cls):
    """Yield public collaborator callables, skipping the app holder base."""
    seen = set()
    for cls in collab_cls.__mro__:
        if cls is object or cls is AppCollaborator:
            continue
        for name, value in cls.__dict__.items():
            if name in seen or name == "app" or name.startswith("__"):
                continue
            if isinstance(value, (staticmethod, classmethod)) or callable(value):
                seen.add(name)
                yield name, value


def _resolve_bound_collaborator(app, attr, factory):
    """Return the collaborator used by a bound app method."""
    if attr == "lxmf_delivery":
        return get_lxmf_delivery(app)
    return get_collaborator(app, attr, factory)


def _bind_one_method(app_cls, attr, factory, name, raw):
    """Install one collaborator callable onto the app class."""
    if isinstance(raw, staticmethod):
        setattr(app_cls, name, raw)
        return
    if isinstance(raw, classmethod):
        setattr(app_cls, name, raw)
        return

    target = raw
    if inspect.iscoroutinefunction(target):

        @wraps(target)
        async def async_wrapper(self, *args, **kwargs):
            collab = _resolve_bound_collaborator(self, attr, factory)
            return await getattr(collab, name)(*args, **kwargs)

        setattr(app_cls, name, async_wrapper)
        return

    @wraps(target)
    def wrapper(self, *args, **kwargs):
        collab = _resolve_bound_collaborator(self, attr, factory)
        return getattr(collab, name)(*args, **kwargs)

    setattr(app_cls, name, wrapper)


def bind_collaborator_methods(app_cls, attr, factory) -> None:
    """Copy collaborator methods onto app_cls so the public API stays put."""
    for name, raw in _collaborator_members(factory):
        _bind_one_method(app_cls, attr, factory, name, raw)


def bind_meshchat_collaborator_methods(app_cls) -> None:
    """Bind identity, LXMF, startup, and websocket methods onto app_cls."""
    from meshchatx.src.backend.meshchat_identity_admin import IdentityAdmin
    from meshchatx.src.backend.meshchat_identity_lifecycle import IdentityLifecycle
    from meshchatx.src.backend.meshchat_lxmf_delivery import LxmfDelivery
    from meshchatx.src.backend.meshchat_startup import Startup
    from meshchatx.src.backend.meshchat_websocket import Websocket

    bind_collaborator_methods(app_cls, "identity_lifecycle", IdentityLifecycle)
    bind_collaborator_methods(app_cls, "identity_admin", IdentityAdmin)
    bind_collaborator_methods(app_cls, "lxmf_delivery", LxmfDelivery)
    bind_collaborator_methods(app_cls, "startup", Startup)
    bind_collaborator_methods(app_cls, "websocket", Websocket)


def attach_meshchat_collaborators(app) -> None:
    """Construct identity, LXMF, startup, and websocket collaborators on app."""
    from meshchatx.src.backend.meshchat_identity_admin import IdentityAdmin
    from meshchatx.src.backend.meshchat_identity_lifecycle import IdentityLifecycle
    from meshchatx.src.backend.meshchat_lxmf_delivery import LxmfDelivery
    from meshchatx.src.backend.meshchat_startup import Startup
    from meshchatx.src.backend.meshchat_websocket import Websocket

    app.identity_lifecycle = IdentityLifecycle(app)
    app.identity_admin = IdentityAdmin(app)
    app.lxmf_delivery = LxmfDelivery(app)
    app.lxmf_send = app.lxmf_delivery
    app.startup = Startup(app)
    app.websocket = Websocket(app)
