# Identities, privacy, and security

MeshChatX separates cryptographic identities, network security, and optional privacy controls. This page summarises how they interact.

## Identities

Each identity is a Reticulum key pair with its own:

- SQLite database and LXMF router directory
- Settings in the config table via ConfigManager
- Storage path under `storage/identities/<identity_hash>/`

Create, import, or switch identities from **Identities**. Only one identity is active in the UI at a time. A switch can keep the previous context loaded so a later return is faster. At most four live contexts stay in memory. Older unused contexts are torn down so routers and managers do not leak state.

![Identity page with active identity and management controls](../assets/guides/identity-security/01-identities-overview-dark.webp)

Shared resources include the Reticulum process and interface configuration in ~/.reticulum unless you override paths.

## Announces

MeshChatX tracks announces for aspects such as:

| Aspect            | Meaning                           |
| ----------------- | --------------------------------- |
| lxmf.delivery     | Peer accepts LXMF messages        |
| lxst.telephony    | Peer accepts LXST calls           |
| lxmf.propagation  | Propagation node                  |
| nomadnetwork.node | NomadNet page server              |
| rrc.hub           | Relay chat hub (when RRC enabled) |
| map-data-v1       | Published GeoJSON/KML/KMZ packs   |

Announce records store signal metadata and parsed app data for display names and icons.

## Web UI authentication

Optional password authentication is enabled with --auth or MESHCHAT_AUTH=true. Sessions use encrypted cookies. Mutating API requests require CSRF tokens.

Access attempts are logged. Repeated failures can trigger lockout when auth is enabled.

Reset a forgotten password with --reset-password or MESHCHAT_RESET_PASSWORD=true, then set a new password in the UI.

### Single sign-on (OIDC)

MeshChatX can sign users in through an external OpenID Connect provider such as Authentik, Keycloak, or Pocket ID. The flow is Authorization Code with PKCE, state, and nonce, and ID tokens are verified against the provider JWKS (RS256, ES256, or EdDSA).

Configure it under Settings, Authentication, Single sign-on, or with MESHCHAT_OIDC_* environment variables (which take precedence over the UI fields and lock them). A working OIDC setup also enforces authentication on the web UI even if password auth was never enabled, so a configured provider can act as the only sign-in method.

Required provider settings:

- Issuer URL: the provider issuer, for example https://idp.example.com/application/o/meshchatx/ (Authentik) or https://idp.example.com/realms/master (Keycloak). Pasting a full discovery URL ending in /.well-known/openid-configuration also works.
- Client ID and, for confidential clients, client secret.
- Redirect URI: https://<your-meshchatx-host>/api/v1/auth/oidc/callback, registered exactly as shown in the settings page.

Provider notes:

- Authentik: create a Provider of type OAuth2/OpenID and an Application. The issuer is shown on the provider detail page.
- Keycloak: create a client in the realm, enable client authentication if you want a secret, and add the redirect URI under Valid redirect URIs. The issuer is the realm URL.
- Pocket ID: create an OIDC client and add the callback URL. Pocket ID issues PKCE public clients, so a client secret is optional.

Deployment notes:

- Behind a reverse proxy, set MESHCHAT_TRUSTED_PROXIES so the app derives the public https redirect URI from X-Forwarded-* headers. Without trusted proxies the callback URL uses the internal origin and providers reject it.
- Privacy mode blocks OIDC discovery, JWKS, and token requests because they are clearnet HTTP calls. SSO is unavailable while privacy mode is on.
- The client secret is stored per identity in the config database and is never returned by the API. Rotating it just means typing a new value in the settings field.
- If a bad OIDC config locks the UI, start with MESHCHAT_OIDC_ENABLED=0 to force it off (it wins over stored settings), or clear the other MESHCHAT_OIDC_* variables and set oidc_enabled to false in the stored config.

Password auth stays available alongside OIDC. If no local password is set, the login page offers the SSO button plus a link to set one.

### Demo mode

MESHCHAT_DEMO_MODE=1 (or --demo) enables a public demo profile: privacy mode on, plugins off, no outbound announces, and a default-deny HTTP mutation policy with mesh send blocked. Status reports demo_mode: true.

MESHCHAT_AUTH_PAGE_HINT sets optional plain text on the login page (independent of demo mode). Demo Docker compose defaults to username and password hints for the demo account.

MESHCHAT_AUTH_BYPASS=1 skips session auth for local testing only. Do not use it on internet-facing deployments.

## Transport security

- HTTPS and WSS are on by default.
- Self-signed certificates are generated per identity when custom PEM files are missing.
- Pass --ssl-cert and --ssl-key for managed certificates.
- Use --no-https only on trusted loopback setups.
- WebSocket upgrades require a same-authority Origin when the browser sends one. Missing Origin is allowed on loopback binds (and when password auth is enabled) so local non-browser tools keep working. On a non-loopback bind without password auth, a missing Origin is rejected.
- /ws inbound messages are rate-limited per connection. Nomad file downloads over WS are capped (default 10 MiB) and large transfers use chunked frames. Debug counters are at GET /api/v1/debug/websocket.
- The experimental WebTransport live channel does not start, and does not join the live event bus, while password or OIDC authentication is enabled.

The desktop shell loads the UI from the local HTTPS origin served by the embedded backend.

## Desktop and Android hardening

The desktop and Android shells treat even loopback traffic as a security boundary:

- The shell pins the loopback HTTPS certificate it expects from the embedded backend. A different local certificate does not silently replace it.
- JavaScript bridge objects are exposed only to the top-level application context. Embedded frames do not receive the same bridge access.
- Local TLS probes require TLS 1.2 or newer.
- NFC identity share requires an unlocked device before the share can proceed.
- Android local network access uses HTTPS, password authentication, and certificate fingerprint verification. Access is limited to private network ranges. Arbitrary internet hosts are not accepted.
- The experimental WebTransport sidecar is disabled when password or OIDC authentication is on. Authenticated sessions use the normal HTTPS and WebSocket channel.

These checks limit what a malicious local process or injected frame can do. They do not replace operating system user separation.

## IP allowlisting

app_security_settings can restrict which client IPs may use the web UI. Combine with auth when exposing the service beyond localhost.

## Privacy mode

**Privacy mode** blocks outbound HTTP from MeshChatX features that would otherwise call the public internet. Language pack downloads and similar fetches respect this flag. Translating text you already have packs for stays on the device.

Privacy mode does not disable Reticulum mesh traffic. It limits clearnet fetches from the app itself.

External links are a different surface. When you open an http(s) link in the UI, the desktop and Android shells hand it to the system browser. Privacy mode does not block that hand-off. The flag governs what the app fetches, not which links you choose to open.

## Internet access prompts

User-triggered clearnet actions ask before connecting. Maps, Translator, and Updates show an **Internet connection required** dialog before remote tile loads, geocoding, tile export, catalog access, pack downloads, update checks, and update downloads. The dialog names the destination host, such as `s3.quad4.io` or `geocoder.quad4.io`, and says which action needs the connection.

Cancel leaves the current offline or local state unchanged. For example, cancelling Online Mode in Maps keeps Offline Mode active. Cancelling a translator catalog request makes no catalog request.

Loopback, `.local`, and private LAN URLs skip the prompt because they are local infrastructure. RNS-only update transport also skips it because no clearnet connection is needed.

The prompt is a consent control, not the enforcement boundary. Privacy Mode is the hard block. When Privacy Mode is on, the backend refuses outbound clearnet HTTP from guarded features. The page Content Security Policy also strips the shipped public map tile and geocoder origins so the browser cannot silently retry those requests. Custom local services still work when they use loopback or LAN addresses.

## Third-party requests

MeshChatX traffic stays on your devices except for the following, all of which you can change or disable:

- **Map basemap:** the default is the Quad4 planet PMTiles archive at https://s3.quad4.io/pmtiles/planet.pmtiles. Point it at any PMTiles or MBTiles source, including self-hosted or fully offline archives. See **Offline maps**.
- **Place search:** the default geocoder is https://geocoder.quad4.io. Change the URL in map settings to another server that uses the same /api and /reverse layout, or run your own. Results are OpenStreetMap data. The map shows © OpenStreetMap contributors.
- **Raster tiles:** https://tile.openstreetmap.org is available as an alternative basemap through the same setting.
- **Update checks:** off by default. When enabled they contact github.com release feeds.
- **Configured services:** OIDC discovery and token requests go to your identity provider, language pack downloads go to the model server you set, and plugin fetches go to the plugin index you configure.

Privacy mode drops the shipped map tile and geocoder hosts from the page policy. A tile or geocoder address you set yourself stays allowed. For a fully offline map, load an MBTiles or PMTiles archive and point those settings at a local server.

## Linux sandboxing

On Linux, MeshChatX can enable two complementary in-process sandboxes when supported:

- **Landlock** restricts filesystem paths the backend may use. User-local programs under ~/.local need explicit read and sometimes write roots. See **Linux sandboxing** in Platform guides.
- **Seccomp-BPF** installs a syscall denylist (via libseccomp) that blocks kernel-admin and related calls a mesh client does not need.

Both auto-enable when available and fall back to a no-op when the platform, kernel, or libraries cannot support them. Override with:

```bash
MESHCHAT_LANDLOCK=0   # or 1 to force
MESHCHAT_SECCOMP=0    # or 1 to force
```

Android never enables these in-process sandboxes (the Android app seccomp policy already constrains the process, and Landlock syscalls are blocked there).

See **Linux sandboxing** in Platform guides for optional Firejail and Bubblewrap wrappers around the host install.

## Windows desktop AppContainer

Windows desktop builds can spawn the Python backend inside an LPAC AppContainer. The sandbox is off by default. Set MESHCHAT_APPCONTAINER=1 to require it or MESHCHAT_APPCONTAINER=auto to use it with an unsandboxed fallback when setup fails. Check /api/v1/server/security for appcontainer_active when debugging sandbox-related SQLite or filesystem errors on Windows.

## Blocking and filtering

Use **Blocked** for specific destination hashes. Combine with sieve filters, message blocklists, and LXMF stamp policies described in **LXMF messaging**.

## Data backup

Database backups land in database-backups/. Before a schema upgrade, MeshChatX writes a backup-pre-migrate-v*-to-v*.zip in that folder unless MESHCHAT_SKIP_PRE_MIGRATE_BACKUP=1. After a successful migration it runs PRAGMA quick_check and keeps the five newest pre-migrate zips (override with MESHCHAT_PRE_MIGRATE_BACKUP_KEEP, 0 disables pruning). If the stored schema version is newer than this build supports, startup refuses to migrate. Only one process should use a given identity storage directory at a time (storage lock). Roll back by restoring a backup zip and running an older MeshChatX build. Export snapshots from **About** or the API. desktop crash recovery can offer restore when integrity checks fail.

CLI examples:

```bash
meshchatx --list-backups
meshchatx --export-backup /path/to/export.zip
meshchatx --export-backup backup-20260101-120000.zip /path/to/copy.zip
meshchatx --restore-db /path/to/backup.zip
```

When the backend can start briefly, or you run from source:

```bash
meshchatx --storage-dir /path/to/storage --restore-db /path/to/backup.zip
```

## Data at rest

MeshChatX does not encrypt the database, identity keys, attachments, or backups. Anyone who can read the storage directory can read everything in it, and each backup zip contains the identity private key. Use full-disk or volume encryption (LUKS, FileVault, BitLocker, Android device encryption) and keep backups in encrypted storage if the device might be lost or seized.

On Linux and macOS the profile is created private: directories 0700 and files 0600. An existing profile from an older version is tightened once at startup, and MESHCHATX_NO_UMASK=1 opts out for setups that deliberately share the profile. Windows relies on the user profile ACLs instead.

Before a database restore, the displaced live files are moved to `database-backups/pre-restore-<timestamp>/` inside the identity storage directory. The newest two are kept and older ones are pruned. If that move is not possible, for example when the backups directory sits on another filesystem, the old files are deleted as before.

## Browser storage

Unsent message drafts are kept in the browser or webview localStorage in plain text. They are not encrypted and they survive logout until cleared. Avoid drafting sensitive content on shared devices.

## Database corruption and data reset

If MeshChatX fails to start with errors such as database disk image is malformed, DatabaseError, or corrupted ratchet data, the desktop crash screen offers:

- Restore latest backup from database-backups/ or snapshots/ inside the MeshChatX storage folder
- Choose backup file for a zip you saved elsewhere
- Try auto-repair (--auto-recover: SQLite checkpoint / integrity pass)
- Emergency mode, which opens the app without the database so you can export from About when possible
- Copy reset instructions with the folders to delete for a clean reinstall

### Storage locations

| Platform         | MeshChatX storage                              | Reticulum network stack              |
| ---------------- | ---------------------------------------------- | ------------------------------------ |
| Linux / macOS    | ~/.reticulum-meshchatx/                        | ~/.reticulum/                        |
| Windows          | `%USERPROFILE%\.reticulum-meshchatx\`          | `%USERPROFILE%\.reticulum\`          |
| Windows portable | `<MeshChatX.exe folder>\.reticulum-meshchatx\` | `<MeshChatX.exe folder>\.reticulum\` |

Legacy Reticulum MeshChat data may still exist at ~/.reticulum-meshchat/ (or the Windows equivalent). Automatic database backups go to database-backups/ inside the MeshChatX storage folder after a successful run.

### Complete removal

Quit MeshChatX. On Windows, also end ReticulumMeshChatX.exe in Task Manager if it is still running. Then delete the MeshChatX storage folder and the Reticulum config folder for your install type. That removes the local identity, messages, contacts, path cache, and ratchet state. The next launch creates a new identity unless you restore a backup first.

Linux / macOS:

```bash
rm -rf ~/.reticulum-meshchatx ~/.reticulum ~/.reticulum-meshchat
```

Windows PowerShell:

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\.reticulum-meshchatx", "$env:USERPROFILE\.reticulum", "$env:USERPROFILE\.reticulum-meshchat" -ErrorAction SilentlyContinue
```

If you pass --storage-dir or --reticulum-config-dir, delete those directories instead.

## Integrity checks

Startup integrity verification runs in packaged desktop builds and can be triggered from the backend. Failed checks surface recovery options instead of silently corrupting data.

Each identity storage directory keeps a signed manifest (`integrity-manifest.json`) of SHA-256 hashes for files that should be stable at rest: the `identity` private key, `database.db`, and any unexpected top-level file. Directories the app or remote peers rewrite during normal operation (lxmf_router, docs, database-backups, filesync, map data, RRC state, media folders) are excluded, since monitoring them only produces false alarms.

The baseline is refreshed at clean shutdown or when you press **Acknowledge** under About, never right after a check flagged a problem. If the previous run ended without a clean shutdown, or the app version changed, drift in non-critical files is reported once as expected change instead of an alarm. Critical findings (identity or database tampering, a missing or forged manifest, an identity hash mismatch) block startup until you acknowledge them through the recovery path or restore the files.

Unacknowledged findings are stored in the manifest and resurface on every boot until acknowledged. A signing key and registry under `<storage>/integrity/` bind manifests to this install, so deleting or swapping `integrity-manifest.json` is detected rather than treated as a first run. This detects offline tampering of one identity tree, disk corruption, and restores of the wrong identity data. It cannot stop an attacker who controls the whole storage directory, since the key lives next to the data.

## Plugin signing and trust

Packaged plugins may include a Reticulum Signature (.rsg) over a canonical ZIP payload (sorted paths, fixed 1980-01-01 mtimes, signature file excluded). MeshChatX plugin signing writes meshchatx.plugin.rsg and WASM sections meshchatx.plugin / meshchatx.files / meshchatx.signature.

Policy:

- Unsigned packages are allowed
- Present but invalid signatures hard-block install
- Valid signers can be added to a user trusted-publishers list (ignored if the list file is tampered outside MeshChatX)
- Installed plugin trees get an integrity hash, on-disk changes disable the plugin as tampered

Sideband Python plugins are opt-in via a master danger switch. They are not ZIP-permission gated. Optional per-file .py.rsg signatures are verified over script bytes.

## Safe deployment patterns

```
Recommended for most users
    |
    v
Bind 127.0.0.1, use HTTPS, enable auth if others use the same host
    |
    v
Add interfaces only for meshes you trust
    |
    v
Keep backups and test restore on upgrades
```

Avoid exposing port 8000 directly to the internet without a reverse proxy, strong auth, and network-level filtering. MeshChatX is designed as a personal or small-team operator console, not a multi-tenant public website.

## Multi-user hosts

On shared computers, use separate OS user accounts or separate --storage-dir values so SQLite databases and identity files do not overlap.

## See also

- **Architecture and design** for session and API details
- **Installation and setup** for CLI security flags
- Reticulum manual cryptography chapters for identity math
