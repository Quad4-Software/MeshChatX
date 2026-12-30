# Getting started with MeshChatX

MeshChatX is a local-first mesh communications client built on the Reticulum Network Stack. It combines direct messaging over LXMF, voice calls over LXST, NomadNet page browsing, relay chat, maps, and a large set of Reticulum utilities in one application you can run on a desktop, a headless server, or a mobile device.

MeshChatX is an independent fork of [Reticulum MeshChat](https://github.com/liamcottle/reticulum-meshchat). It is not affiliated with the upstream project. The website is [meshchatx.com](https://meshchatx.com). Source and releases live on [GitHub](https://github.com/Quad4-Software/MeshChatX).

## What you need to know first

Reticulum is the mesh networking layer. It handles identities, paths, interfaces, and encrypted transport between nodes. LXMF is the messaging protocol MeshChatX uses for conversations, attachments, and propagation. LXST is the telephony layer used for audio calls.

MeshChatX does not replace Reticulum. It runs Reticulum inside a Python process, exposes a web UI, and stores your per-identity data locally in SQLite.

## First launch and onboarding

On the first desktop launch, MeshChatX asks how it should use the Reticulum configuration:

- **Create a private config** keeps MeshChatX separate from other Reticulum programs.
- **Copy the system config** copies the existing `~/.reticulum` settings into the MeshChatX config, then future changes stay separate.
- **Share the system config** uses the same live configuration as other Reticulum programs. Interface changes in one program can affect the others.

Choose the private config when you are unsure. It avoids surprise changes to an existing Reticulum setup. Starting with `--reticulum-config-dir` or `--data-dir` bypasses the prompt because you have already chosen the storage layout.

The onboarding wizard then walks through identity, interface, and privacy basics. You can skip it and reopen the same areas later. Nothing in the wizard is one-way.

## Connect to the mesh

Open **Interfaces** after onboarding. On a home or office LAN, `AutoInterface` can discover nearby Reticulum nodes without manual addresses. For internet or backbone access, add a TCP client interface or a Backbone hub supplied by your mesh operator. A single stable hub is enough for a first install.

![Interfaces page with add and status controls](../assets/guides/interfaces-setup/01-interfaces-overview-dark.webp)

If the sidebar warns that no interface is enabled, LXMF messages, calls, and Nomad pages cannot leave the device. Enable an interface first, then wait for the path table and announces to fill in. Open the **RNPath** tool when a peer still has no path.

Announce your identity after connectivity works. Keep **auto-announce** on if you want other nodes to discover your LXMF address. Manual announce is useful on quiet radio networks.

## Start your first conversation

Open **Messages**. On an empty Conversations page, use **Show my QR** to let another MeshChatX user scan your address. On mobile, the Compose button offers the same QR exchange flow. You can also paste a 32-character destination hash into the address field.

![Messages home with compose actions](../assets/guides/compose-message/01-overview-dark.webp)

The empty Announces tab has quick actions for announcing yourself and opening interface setup. Use those when no peers appear after a few minutes.

When you open a conversation on mobile, the header path badge shows **Direct**, a hop count, or **No path**. Tap the badge to open Path Finder and inspect the route. A missing path usually means the peer is offline, the interface is down, or neither side has a propagation node available.

## Appearance and language

Open **Settings** to set the theme, language, message density, and accessibility options before daily use. The appearance controls apply immediately and are stored per identity.

![Settings appearance controls](../assets/guides/settings-appearance/01-settings-dark.webp)

## How the application is laid out

When you open MeshChatX you work inside a single-page web interface. The sidebar lists the main areas of the app. The **Tools** page groups diagnostics and utilities. **Settings** holds per-identity configuration. **Identities** lets you create or switch between separate cryptographic identities.

The shortest first-run path is: install, choose the Reticulum config layout, finish onboarding, enable one interface, announce, then scan or paste a peer address in Messages. The sections above cover each step.

## Runtime shape

MeshChatX ships as one Python service that serves both the API and the built frontend assets.

```
Browser or desktop window
    |
    v
Vue 3 frontend (hash routes such as #/messages)
    |
    |  REST under /api/v1/*  and  WebSocket at /ws
    v
meshchatx/meshchat.py (aiohttp server)
    |
    +--> SQLite database (per identity)
    +--> LXMF router and message store
    +--> LXST telephone (when enabled)
    +--> Reticulum stack (interfaces, paths, announces)
```

The same backend code powers Docker images, Python wheels, Linux packages, desktop (Wails) builds, and the Android APK. Packaging differs. Behaviour is intended to stay consistent.

In a regular browser (including headless or LAN installs), MeshChatX may register a service worker that caches hashed UI assets and the app shell so repeat loads are faster and a hard refresh can still show the boot splash while the local backend restarts. Mesh messaging, identity, and API data still require the Python backend. The Wails desktop shell does not use this service worker path.

## Main areas of the UI

| Area               | Route               | Purpose                                               |
| ------------------ | ------------------- | ----------------------------------------------------- |
| Messages           | /messages           | LXMF direct messaging, folders, attachments           |
| Audio calls        | /call               | LXST voice calls and voicemail                        |
| Contacts           | /contacts           | Telephone contacts and call-related entries           |
| Relay chat         | /relay-chat         | RRC hubs and rooms (when enabled in settings)         |
| Nomad Network      | /nomadnetwork       | Browse remote NomadNet pages and files                |
| Map                | /map                | OpenLayers map, offline tiles, telemetry              |
| Network visualiser | /network-visualiser | Graph view of mesh topology (sidebar Explore)         |
| Tools              | /tools              | Ping, path tools, RNCP, bots, documentation, and more |
| Settings           | /settings           | Theme, language, LXMF, telephone, security            |
| Archives           | /archives           | Versioned snapshots of Nomad pages (sidebar More)     |
| Interfaces         | /interfaces         | Add and manage Reticulum interfaces (sidebar More)    |
| Blocked            | /blocked            | Blocked destinations (sidebar More)                   |
| Identities         | /identities         | Create, import, or switch identities (sidebar More)   |
| About              | /about              | Version, health, backups (sidebar More or footer)     |
| Documentation      | /documentation      | MeshChatX guides and the Reticulum manual             |

Relay chat appears only when rrc_enabled is turned on in settings. When enabled, the Relay chat icon can show a red mention count. Messages shows unread conversation count. Calls shows unread missed-call count.

## Documentation in the app

The **Documentation** page has two tabs.

**MeshChatX** shows the guides in this bundle. They are markdown files synced from the docs/ directory in the repository and rendered offline inside the app.

**Reticulum** shows the upstream Reticulum manual as pre-built HTML. It is bundled at build time. You can upload a newer manual ZIP if you need a different version. An upload with an unsafe root folder name is rejected. A failed extract is cleaned up, and a version is listed only after extract finishes.

Use the search bar to query both sets at once. A search query longer than 200 characters is refused. Results stop at 25 hits, and files larger than 2 MiB are skipped. MeshChatX guide text is currently available in English. The Reticulum manual body is English. Localized landing pages exist for several languages on the Reticulum tab.

## Storage locations

| Data                  | Typical path (CLI default)                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------ |
| MeshChatX app data    | ./storage (or --storage-dir / MESHCHAT_STORAGE_DIR)                                        |
| Reticulum config      | ~/.reticulum (or --reticulum-config-dir / MESHCHAT_RETICULUM_CONFIG_DIR)                   |
| Portable bundle       | `<data-dir>/storage` and `<data-dir>/.reticulum` when using --data-dir / MESHCHAT_DATA_DIR |
| Desktop data          | ~/.reticulum-meshchatx and ~/.reticulum unless overridden at launch                        |
| Per-identity database | `<storage>/identities/<identity_hash>/database.db`                                         |
| Docker volume         | meshchatx-config mounted at /config                                                        |

Legacy upstream data may still exist under ~/.reticulum-meshchat/. Migration tooling can move you to the MeshChatX layout.

## Where to go next

- **Installation and setup** covers Docker, wheels, desktop packages, and CLI flags.
- **Building from source and packaging** covers offline builds, docker/Dockerfile.build, and Android APKs.
- **Development** covers task/make, version sync, and adding locales.
- **Architecture and design** explains backend managers, identity scoping, and the API model.
- **LXMF messaging** and **Audio calls** describe day-to-day communication features.
- **Identities, privacy, and security** covers backups and corruption recovery.
- **Reticulum interfaces** explains how your node joins the mesh.
- Platform guides under **Platform guides** cover Raspberry Pi, Android Termux, Meta Quest, and Linux sandboxing (Firejail and Bubblewrap).

For protocol-level detail, open the **Reticulum** tab in Documentation or visit the [Reticulum manual](https://reticulum.network/manual/) online.
