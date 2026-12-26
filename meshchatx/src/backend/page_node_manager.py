# SPDX-License-Identifier: 0BSD

"""PageNodeManager: Manages the lifecycle of multiple PageNode instances.

Handles creation, deletion, persistence, start/stop, and announce
scheduling for page nodes. Each node gets its own subdirectory under
storage/page_nodes/<node_id>/.
"""

import os
import threading
import uuid

from meshchatx.src.backend.page_node import (
    PageNode,
    normalize_announce_interval_seconds,
    resolve_persisted_announce_interval,
)


def snapshot_page_nodes(manager):
    """Return a list of page nodes, copying under the manager lock when present.

    HTTP handlers, identity lifecycle, and RNS request threads can mutate or
    iterate the node map at the same time. Tests that stub the manager with a
    plain dict still work because a missing lock falls back to a list copy.
    """
    if manager is None:
        return []
    snapshot = getattr(type(manager), "snapshot_nodes", None)
    if callable(snapshot):
        return manager.snapshot_nodes()
    nodes = getattr(manager, "nodes", None) or {}
    try:
        return list(nodes.values())
    except Exception:
        return []


class PageNodeManager:
    """Manages multiple PageNode instances."""

    def __init__(self, storage_dir, on_announce=None):
        self.storage_dir = os.path.join(storage_dir, "page_nodes")
        os.makedirs(self.storage_dir, exist_ok=True)
        self.nodes: dict[str, PageNode] = {}
        self.on_announce = on_announce
        self._lock = threading.RLock()

    def snapshot_nodes(self):
        """Return a stable list of currently registered nodes."""
        with self._lock:
            return list(self.nodes.values())

    def load_nodes(self):
        """Discover and load all persisted nodes from disk."""
        if not os.path.isdir(self.storage_dir):
            return

        for entry in os.listdir(self.storage_dir):
            node_dir = os.path.join(self.storage_dir, entry)
            if not os.path.isdir(node_dir):
                continue
            config = PageNode.load_config(node_dir)
            if config is None:
                continue
            node_id = config.get("node_id")
            if not node_id:
                continue
            with self._lock:
                if node_id in self.nodes:
                    continue
            interval = resolve_persisted_announce_interval(config)
            try:
                node = PageNode(
                    node_id=node_id,
                    name=config.get("name") or node_id,
                    base_dir=node_dir,
                    announce_enabled=config.get("announce_enabled", True),
                    announce_interval_seconds=normalize_announce_interval_seconds(
                        interval,
                    ),
                    executable_pages_enabled=config.get(
                        "executable_pages_enabled", False
                    ),
                    executable_page_names=config.get("executable_page_names"),
                    on_announce=self.on_announce,
                )
            except Exception as e:
                print(f"Skipping unloadable node {node_id}: {e}")
                continue
            with self._lock:
                if node_id in self.nodes:
                    continue
                self.nodes[node_id] = node
            if interval != config.get("announce_interval_seconds"):
                node.save_config()

    def create_node(
        self,
        name,
        node_id=None,
        announce_enabled=True,
        announce_interval_seconds=None,
        executable_pages_enabled=False,
    ):
        """Create a new page node, persist its config, and return it."""
        if node_id is None:
            node_id = str(uuid.uuid4())

        node_dir = os.path.join(self.storage_dir, node_id)
        os.makedirs(node_dir, exist_ok=True)

        node = PageNode(
            node_id=node_id,
            name=name,
            base_dir=node_dir,
            announce_enabled=announce_enabled,
            announce_interval_seconds=normalize_announce_interval_seconds(
                announce_interval_seconds,
            ),
            executable_pages_enabled=executable_pages_enabled,
            on_announce=self.on_announce,
        )
        node.save_config()
        with self._lock:
            self.nodes[node_id] = node
        return node

    def delete_node(self, node_id):
        """Stop and remove a node, deleting its directory."""
        with self._lock:
            node = self.nodes.pop(node_id, None)
        if node is None:
            return False

        if node.running:
            node.teardown()

        import shutil

        shutil.rmtree(node.base_dir, ignore_errors=True)
        return True

    def start_node(self, node_id, initial_announce_delay=0.0):
        """Set up and start serving for a specific node."""
        with self._lock:
            node = self.nodes.get(node_id)
            if node is None:
                raise KeyError(f"Node {node_id} not found")
            if node.running:
                return node.get_destination_hash()
        return node.setup(initial_announce_delay=initial_announce_delay)

    def stop_node(self, node_id):
        """Stop serving for a specific node."""
        with self._lock:
            node = self.nodes.get(node_id)
            if node is None:
                raise KeyError(f"Node {node_id} not found")
        node.teardown()

    def start_all(self):
        """Start all loaded nodes, staggering their initial announce burst."""
        announcing_index = 0
        # Half a second is enough to avoid a simultaneous wire burst without
        # making large local node sets meaningfully slower to become reachable.
        stagger_seconds = 0.5
        for node in self.snapshot_nodes():
            try:
                delay = 0.0
                if node.announce_enabled:
                    delay = announcing_index * stagger_seconds
                    announcing_index += 1
                self.start_node(node.node_id, initial_announce_delay=delay)
            except Exception as e:
                print(f"Failed to start page node {node.node_id}: {e}")

    def stop_all(self):
        """Stop all running nodes."""
        for node in self.snapshot_nodes():
            try:
                self.stop_node(node.node_id)
            except Exception as e:
                print(f"Failed to stop page node {node.node_id}: {e}")

    def announce_node(self, node_id):
        """Send an announce for a specific node."""
        with self._lock:
            node = self.nodes.get(node_id)
            if node is None:
                raise KeyError(f"Node {node_id} not found")
        node.announce()

    def announce_all(self):
        """Send announces for all running nodes."""
        for node in self.snapshot_nodes():
            if node.running:
                try:
                    node.announce()
                except Exception as e:
                    print(f"Failed to announce page node {node.node_id}: {e}")

    def set_announce_settings(
        self,
        node_id,
        announce_enabled=None,
        announce_interval_seconds=None,
    ):
        """Update a node's announce enablement/interval, persist, and resync its timer."""
        with self._lock:
            node = self.nodes.get(node_id)
            if node is None:
                raise KeyError(f"Node {node_id} not found")
        node.set_announce_settings(
            announce_enabled=announce_enabled,
            announce_interval_seconds=announce_interval_seconds,
        )
        node.save_config()
        return node

    def set_executable_pages_enabled(self, node_id, enabled):
        """Enable or disable executable page serving for a node."""
        with self._lock:
            node = self.nodes.get(node_id)
            if node is None:
                raise KeyError(f"Node {node_id} not found")
        node.set_executable_pages_enabled(enabled)
        node.save_config()
        return node

    def rename_node(self, node_id, new_name):
        """Rename a node and persist the change."""
        with self._lock:
            node = self.nodes.get(node_id)
            if node is None:
                raise KeyError(f"Node {node_id} not found")
            node.name = new_name
        node.save_config()

    def get_node(self, node_id):
        """Return a node by id or None."""
        with self._lock:
            return self.nodes.get(node_id)

    def list_nodes(self):
        """Return status dicts for all nodes."""
        return [node.get_status() for node in self.snapshot_nodes()]

    def teardown(self):
        """Stop all nodes and clear state."""
        self.stop_all()
        with self._lock:
            self.nodes.clear()
