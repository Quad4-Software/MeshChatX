# SPDX-License-Identifier: 0BSD

"""App-bound collaborators that keep copied mixin method bodies using self."""


class AppBoundCollaborator:
    """Forward attribute access to the owning app.

    Copied mixin bodies keep using self.attr. Instance overrides and patches
    on the app stay visible because every lookup goes through the app.
    """

    def __init__(self, app):
        object.__setattr__(self, "_app", app)

    def __getattribute__(self, name):
        if name == "_app" or (name.startswith("__") and name.endswith("__")):
            return object.__getattribute__(self, name)
        app = object.__getattribute__(self, "_app")
        return getattr(app, name)

    def __setattr__(self, name, value):
        if name == "_app":
            object.__setattr__(self, name, value)
            return
        setattr(object.__getattribute__(self, "_app"), name, value)

    def __delattr__(self, name):
        if name == "_app":
            object.__delattr__(self, name)
            return
        delattr(object.__getattribute__(self, "_app"), name)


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

    return get_collaborator(app, "lxmf_delivery", LxmfDelivery)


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
