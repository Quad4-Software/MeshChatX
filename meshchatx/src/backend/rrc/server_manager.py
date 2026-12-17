# SPDX-License-Identifier: 0BSD

import contextlib
import os
import threading

import RNS

from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.server import (
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    SERVER_DIR_NAME,
    STORE_FILENAME,
    RRCHubServer,
    _persisted_hub_interval,
    normalize_rate_limit_msgs_per_minute,
)
from meshchatx.src.path_utils import atomic_write_bytes


class RRCServerManager:
    """Hosts and persists multiple RRC hubs for a single node."""

    def __init__(self, storage_dir, on_change=None, owner_identity=None):
        self.storage_dir = storage_dir
        self._on_change = on_change
        self.owner_identity = (
            bytes(owner_identity)
            if isinstance(owner_identity, (bytes, bytearray))
            else None
        )
        self.hubs = []
        self._lock = threading.RLock()
        self._loaded = False
        self._save_lock = threading.Lock()

    def _owner_trusted_hex_list(self):
        if self.owner_identity is None:
            return None
        return [bytes(self.owner_identity).hex()]

    def set_change_callback(self, cb):
        self._on_change = cb

    def _notify_change(self, hub=None):
        with contextlib.suppress(Exception):
            if self._on_change is not None:
                self._on_change(hub)

    def _server_dir(self):
        return os.path.join(self.storage_dir, SERVER_DIR_NAME)

    def _store_path(self):
        return os.path.join(self._server_dir(), STORE_FILENAME)

    def _identity_path(self, hub_id):
        return os.path.join(self._server_dir(), hub_id + ".identity")

    def _hub_dir(self, hub_id):
        return os.path.join(self._server_dir(), hub_id)

    def find_hub(self, hub_id):
        with self._lock:
            for hub in self.hubs:
                if hub.hub_id == hub_id:
                    return hub
        return None

    def create_hub(
        self,
        name=None,
        greeting=None,
        announce=True,
        announce_interval_seconds=DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
        rate_limit_msgs_per_minute=None,
        enabled=True,
    ):
        identity = RNS.Identity()
        os.makedirs(self._server_dir(), exist_ok=True)
        identity.to_file(self._identity_path(identity.hash.hex()))
        hub = RRCHubServer(
            self,
            identity,
            name=name,
            greeting=greeting,
            announce=announce,
            announce_interval_seconds=announce_interval_seconds,
            rate_limit_msgs_per_minute=rate_limit_msgs_per_minute,
            enabled=enabled,
        )
        trusted = self._owner_trusted_hex_list()
        hub.configure_storage(
            self._hub_dir(hub.hub_id),
            trusted=trusted,
            banned=[],
        )
        with self._lock:
            self.hubs.append(hub)
        if enabled:
            with contextlib.suppress(Exception):
                hub.start()
        self.save()
        self._notify_change(hub)
        return hub

    def delete_hub(self, hub_id):
        hub = self.find_hub(hub_id)
        if hub is None:
            return False
        with contextlib.suppress(Exception):
            hub.stop()
        with self._lock:
            if hub in self.hubs:
                self.hubs.remove(hub)
        with contextlib.suppress(Exception):
            path = self._identity_path(hub_id)
            if os.path.isfile(path):
                os.unlink(path)
        with contextlib.suppress(Exception):
            import shutil

            hub_dir = self._hub_dir(hub_id)
            if os.path.isdir(hub_dir):
                shutil.rmtree(hub_dir)
        self.save()
        self._notify_change()
        return True

    def start_hub(self, hub_id):
        hub = self.find_hub(hub_id)
        if hub is None:
            return False
        hub.enabled = True
        with contextlib.suppress(Exception):
            hub.start()
        self.save()
        self._notify_change(hub)
        return True

    def stop_hub(self, hub_id):
        hub = self.find_hub(hub_id)
        if hub is None:
            return False
        hub.enabled = False
        with contextlib.suppress(Exception):
            hub.stop()
        self.save()
        self._notify_change(hub)
        return True

    def update_hub(
        self,
        hub_id,
        name=None,
        greeting=None,
        announce=None,
        announce_interval_seconds=None,
        rate_limit_msgs_per_minute=None,
        trusted_identities=None,
        banned_identities=None,
    ):
        hub = self.find_hub(hub_id)
        if hub is None:
            return False
        if name is not None:
            hub.name = name
        if greeting is not None:
            hub.greeting = greeting or None
        if announce is not None or announce_interval_seconds is not None:
            hub.set_announce_settings(
                announce=announce,
                announce_interval_seconds=announce_interval_seconds,
            )
        if rate_limit_msgs_per_minute is not None:
            hub.rate_limit_msgs_per_minute = normalize_rate_limit_msgs_per_minute(
                rate_limit_msgs_per_minute,
                default=hub.rate_limit_msgs_per_minute,
            )
        if trusted_identities is not None or banned_identities is not None:
            hub.policy.apply_config(
                trusted_list=trusted_identities,
                banned_list=banned_identities,
            )
            hub.policy.save()
        self.save()
        self._notify_change(hub)
        return True

    def create_room(
        self,
        hub_id,
        name,
        topic=None,
        private=False,
        moderated=False,
        invite_only=False,
        topic_ops_only=False,
        no_outside_msgs=False,
        key=None,
    ):
        hub = self.find_hub(hub_id)
        if hub is None:
            return False
        hub.register_room(
            name,
            topic=topic,
            private=private,
            moderated=moderated,
            invite_only=invite_only,
            topic_ops_only=topic_ops_only,
            no_outside_msgs=no_outside_msgs,
            key=key,
        )
        self.save()
        self._notify_change(hub)
        return True

    def delete_room(self, hub_id, name):
        hub = self.find_hub(hub_id)
        if hub is None:
            return False
        hub.unregister_room(name)
        self.save()
        self._notify_change(hub)
        return True

    def load(self):
        if self._loaded:
            return
        self._loaded = True
        path = self._store_path()
        if not os.path.isfile(path):
            return
        try:
            with open(path, "rb") as f:
                obj = proto.decode(f.read())
        except Exception as e:
            RNS.log("Failed to load RRC hub servers: " + str(e), RNS.LOG_ERROR)
            return
        if not isinstance(obj, dict):
            return
        migrated = False
        for entry in obj.get("hubs", []):
            if self._load_entry(entry):
                migrated = True
        if migrated:
            self.save()

    def _load_entry(self, entry):
        if not isinstance(entry, dict):
            return False
        hub_id = entry.get("id")
        if not isinstance(hub_id, str):
            return False
        ident_path = self._identity_path(hub_id)
        if not os.path.isfile(ident_path):
            return False
        identity = RNS.Identity.from_file(ident_path)
        if identity is None:
            return False
        interval = _persisted_hub_interval(entry)
        hub = RRCHubServer(
            self,
            identity,
            name=entry.get("name"),
            greeting=entry.get("greeting"),
            announce=bool(entry.get("announce", True)),
            announce_interval_seconds=(
                interval if interval is not None else DEFAULT_ANNOUNCE_INTERVAL_SECONDS
            ),
            rate_limit_msgs_per_minute=entry.get("rate_limit_msgs_per_minute"),
            enabled=bool(entry.get("enabled", True)),
        )
        hub.configure_storage(
            self._hub_dir(hub_id),
            trusted=entry.get("trusted_identities"),
            banned=entry.get("banned_identities"),
        )
        for room in entry.get("rooms", []):
            if isinstance(room, dict) and isinstance(room.get("name"), str):
                rname = proto.normalize_room(room["name"])
                if rname in hub.rooms._registry:
                    continue
                with contextlib.suppress(Exception):
                    hub.register_room(
                        room["name"],
                        topic=room.get("topic"),
                        private=bool(room.get("private")),
                        moderated=bool(room.get("moderated", False)),
                        invite_only=bool(room.get("invite_only", False)),
                        topic_ops_only=bool(room.get("topic_ops_only", False)),
                        no_outside_msgs=bool(room.get("no_outside_msgs", False)),
                        key=room.get("key"),
                    )
        with self._lock:
            self.hubs.append(hub)
        if hub.enabled:
            with contextlib.suppress(Exception):
                hub.start()
        return interval != entry.get("announce_interval_seconds")

    def save(self):
        path = self._store_path()
        tmp_path = path + ".tmp"
        with self._save_lock:
            try:
                with self._lock:
                    entries = [hub.config_entry() for hub in self.hubs]
                atomic_write_bytes(path, proto.encode({"hubs": entries}))
            except Exception:
                with contextlib.suppress(Exception):
                    os.unlink(tmp_path)

    def to_dict(self):
        """Return a JSON-serializable summary of all hosted hubs."""
        with self._lock:
            hubs = list(self.hubs)
        return {"hubs": [hub.to_dict() for hub in hubs]}

    def shutdown(self):
        for hub in list(self.hubs):
            with contextlib.suppress(Exception):
                hub.stop()
