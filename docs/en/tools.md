# Tools and utilities

The **Tools** page groups mesh diagnostics and helper apps. Each tool opens its own view with a back link to the grid.

## Feature tools and guides

- [Relay Chat](messaging.md) connects to RRC hubs and rooms for group text chat.
- [Offline Translator](translation.md) translates text locally with Bergamot language packs.
- [Maps and offline archives](offline-maps.md) covers online prompts, coordinate search, exports, and local tile archives.
- [Network Visualiser](interfaces.md) shows mesh topology and node paths as a graph.
- **Reticulum Config Editor** edits the raw Reticulum config with versioned backups and restore controls.
- **Repository Server** hosts Python wheels for offline package installs on mesh-connected machines.
- **RNode Flasher** updates supported LoRa RNode firmware.

![Network visualiser graph](../assets/guides/network-visualiser/01-visualiser-overview-dark.webp)

## Network diagnostics

| Tool               | Purpose                                            |
| ------------------ | -------------------------------------------------- |
| Ping               | Measure round-trip time to a reachable destination |
| RNProbe            | Probe whether a destination answers                |
| RNPath             | Inspect the path table                             |
| RNPath-trace       | Trace hops toward a destination                    |
| RNStatus           | Read node status information                       |
| Network visualiser | Graph view of topology (also in main navigation). See [Network Visualiser](interfaces.md) |
| Nearby             | Link devices over local transports (Android)       |

Use these when messages or pages fail despite interfaces showing as enabled. See [Nearby transports](platform-guides/nearby-transports.md) for the hotspot, WiFi Direct, WiFi Aware, and NFC flows.

## File transfer and shell

| Tool         | Purpose                                                |
| ------------ | ------------------------------------------------------ |
| RNCP         | Send or fetch files over Reticulum                     |
| RNS FileSync | Sync a directory with peers over rns_filesync.filesync |
| RNSH         | Remote shell sessions with streamed output             |

RNCP progress events arrive on the WebSocket as rncp.transfer.progress.
FileSync progress and peer events use filesync.sync.progress, filesync.peer.connected, filesync.peer.disconnected, filesync.file.updated, filesync.file.deleted, and filesync.error.
FileSync uses the bundled rns_filesync package and keeps sync state under the active identity storage directory.

## Messaging helpers

| Tool              | Purpose                                         |
| ----------------- | ----------------------------------------------- |
| Propagation nodes | Manage LXMF propagation nodes and sync          |
| Forwarder         | Configure LXMF forwarding rules between aliases |
| Sieve filters     | Pattern-based inbound message filtering         |
| Message blocklist | Block known unwanted content                    |
| Paper message     | Create or ingest LXMF URIs and QR workflows     |
| Bots              | Run subprocess LXMF bots from templates         |

Bot templates include echo, note, and reminder starters. They use the bundled lxmfy package.

## Content and publishing

| Tool          | Purpose                               |
| ------------- | ------------------------------------- |
| Mesh Server   | Host NomadNet-compatible page nodes   |
| Micron editor | Edit .mu pages locally                |
| Documentation | MeshChatX guides and Reticulum manual |

## Configuration editors

| Tool                    | Purpose                                 |
| ----------------------- | --------------------------------------- |
| Reticulum config editor | Edit raw Reticulum configuration with backups |
| Repository server       | Host Python wheels for offline installs       |

## Hardware and translation

| Tool          | Purpose                                                    |
| ------------- | ---------------------------------------------------------- |
| RNode flasher | Flash or update RNode firmware. See [Reticulum interfaces](interfaces.md) |
| Translator    | Translate text on this device with Bergamot language packs. See [Offline translator](translation.md) |

Pack downloads stop while privacy mode is on. Translating text you already have packs for stays on this device.

## Debugging

| Tool       | Purpose                       |
| ---------- | ----------------------------- |
| Debug logs | View backend debug log stream |

## Relay chat server

When rrc_enabled is on, you can run a local RRC hub from relay chat server settings. Hubs announce aspect rrc.hub. Client UI lives under **Relay chat** in the main navigation. A hub keeps at most 256 registered rooms, a founder at most 16, and /list returns at most 256 rooms. Chat bodies must be text. Pings are rate-limited and ping bodies are capped at 256 bytes.

## Plugins

Installed plugins can add rows to **Tools** and **Navigation** through contribution manifests. The bundled example is **Hello Example** (com.meshchatx.mcx-hello), a minimal plugin exercising activation, invoke, and isolated storage.

Plugins are capability-gated, not fully open-ended: they cannot rewrite core MeshChatX. Supported packaged runtimes are **frontend JS** (Worker), optional **backend WASM** (wasmtime), and optional **backend Python** (backend.type: "python"). Install sources include ZIP archives and single-file **WASM bundles** with embedded plugin.json / files / optional RSG signature.

ZIP and WASM installs show a confirmation dialog with requested permissions, scanned/declared external HTTP URLs, signature status (unsigned / signed / trusted / invalid), and heuristic security findings. Invalid signatures hard-block install. You can deny individual grants and optionally trust a valid signer. After install, MeshChatX stores an integrity hash and auto-disables tampered plugins.

Optional **Sideband-compatible** plugins load flat *.py files from a configured directory when the master switch is enabled (danger confirm). They run in-process with full host access. Optional sibling filename.py.rsg signatures are verified over file bytes.

Sign packages with scripts/sign-plugin.py (sign or verify for dir, zip, wasm, or py) using a Reticulum identity (rnid or in-process RNS.Identity). MeshChatX plugin signing uses signature file meshchatx.plugin.rsg and WASM custom sections meshchatx.plugin, meshchatx.files, and meshchatx.signature.

Disable packaged plugins at startup with --disable-plugins if you need a minimal surface.

## Command palette

Press the command palette shortcut (configured in settings) to jump to tools and pages without returning to the grid.

## Choosing a tool

```
Symptom                          Tool to try first
-------------------------------- -----------------
No peers visible                 Interfaces, then RNPath
Message stuck sending            RNPath, Propagation nodes
Cannot reach Nomad page          Ping, RNProbe
Need to push a file              RNCP
Remote administration            RNSH (with care)
Want offline Python packages     Repository server
```

## See also

- **Reticulum interfaces** for transport setup
- **LXMF messaging** and **Nomad Network** for feature-specific workflows
- [Plugins](plugins.md) for extending MeshChatX functionality
- **Documentation** for offline manuals
