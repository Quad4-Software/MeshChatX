# Raspberry Pi headless setup

This guide shows a simple headless setup for running MeshChatX on a Raspberry Pi 4
with a web UI you can access from another device on your network.

This install path uses a release wheel, which already includes frontend assets.

## Automated Setup Scripts

```bash
curl -fsSL 'https://raw.githubusercontent.com/Quad4-Software/MeshChatX/refs/heads/master/scripts/rpi/install_meshchatx.sh' | bash
```

If you have the repo cloned locally already:

```bash
bash scripts/rpi/install_meshchatx.sh
```

The one-line curl command feeds the script on stdin. The installer still
reads your answers from the terminal, so it waits at each question.

The installer guides you through:

- Optional espeak-ng install (tries apt/dnf/pacman)
- Install method (pipx or venv + pip)
- Wheel choice (latest stable, latest pre-release, or a custom URL)
- Optional **cosign** attestation: if a *.whl.cosign.bundle is published
  next to the wheel, you can verify it. The script uses cosign on PATH if
  present, or downloads a **checksum-verified** official Linux binary to /tmp
  (the Sigstore bundle format is not reimplemented in shell, so you still use the
  real cosign to verify, without installing a distro package)
- Storage and Reticulum directories
- Bind host and port (with availability check)
- HTTPS on/off (default on)
- Service mode (system, user, or none)
- Service startup validation via the HTTP status endpoint

If startup validation fails, it prints recent logs and stops the service to avoid
restart loops.

## 1) Install Base Dependencies

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y python3 python3-pip pipx
```

## 2) Enable pipx Path

```bash
pipx ensurepath
source ~/.profile
```

If pipx is not available in your distro package repo, install it with:

```bash
python3 -m pip install --user pipx
python3 -m pipx ensurepath
source ~/.profile
```

## 3) Install MeshChatX with pipx (recommended)

Preferred option (recommended): install from a release wheel,
because the wheel bundles frontend assets.

```bash
pipx install /path/to/reticulum_meshchatx-<version>-py3-none-any.whl
```

Direct example (replace X.Y.Z with the release you want):

```bash
pipx install "https://github.com/Quad4-Software/MeshChatX/releases/download/vX.Y.Z/reticulum_meshchatx-X.Y.Z-py3-none-any.whl"
```

py3-none-any wheels are architecture-independent, so the same wheel artifact
works on Raspberry Pi ARM and x86_64 Linux systems.

Upgrade example:

```bash
pipx upgrade reticulum-meshchatx
```

## 4) Install MeshChatX without pipx (venv + pip)

If you prefer not to use pipx:

```bash
mkdir -p ~/meshchatx
cd ~/meshchatx
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install "https://github.com/Quad4-Software/MeshChatX/releases/download/vX.Y.Z/reticulum_meshchatx-X.Y.Z-py3-none-any.whl"
```

Run command in venv mode:

```bash
~/meshchatx/.venv/bin/meshchatx --headless --host 0.0.0.0 --port 8000
```

## 5) Run MeshChatX (Headless)

pipx puts the program at `~/.local/bin/meshchatx`. A venv puts it at
`~/meshchatx/.venv/bin/meshchatx`. Check with:

```bash
command -v meshchatx
```

If that prints nothing, the pipx directory is not on PATH yet. Run
`source ~/.profile`, or call the full path above.

```bash
meshchatx --headless --host 0.0.0.0 --port 8000
```

Then open:

```bash
http://<pi-ip>:8000
```

## 6) Configure a systemd Service

systemd keeps MeshChatX running in the background and starts it automatically
on boot.

You have two service styles:

- System service (/etc/systemd/system/...) for always-on host services.
- User service (~/.config/systemd/user/...) for per-user sessions.

The service user is the account you installed with, not a fixed name.
Raspberry Pi OS often uses `pi`, but a Pi set up as `bob` must use `bob`.
The group is that account's primary group (`id -gn`), which may be the
same as the user name or `users`.

Print the values this unit will use:

```bash
id -un
id -gn
echo "$HOME"
command -v meshchatx || echo "$HOME/.local/bin/meshchatx"
```

### Option A: System service (recommended for Pi node/server use)

This writes `/etc/systemd/system/meshchatx.service` for a pipx install
under the account you are logged in as. Storage stays in `~/meshchatx/storage`
and Reticulum config stays in `~/.reticulum`.

```bash
install_user="$(id -un)"
install_group="$(id -gn)"
install_home="$HOME"
bin_path="${install_home}/.local/bin/meshchatx"
path_env="${install_home}/.local/bin:/usr/bin:/bin"
mkdir -p "${install_home}/meshchatx/storage" "${install_home}/.reticulum"
sudo chown -R "${install_user}:${install_group}" "${install_home}/meshchatx" "${install_home}/.reticulum"
sudo tee /etc/systemd/system/meshchatx.service >/dev/null <<EOF
[Unit]
Description=MeshChatX Headless (system service)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${install_user}
Group=${install_group}
WorkingDirectory=${install_home}/meshchatx
Environment="PATH=${path_env}"
Environment="MALLOC_ARENA_MAX=2"
Environment="OPENBLAS_NUM_THREADS=1"
Environment="MESHCHAT_LOG_DB=0"
ExecStart=${bin_path} --headless --host 0.0.0.0 --port 8000 --storage-dir ${install_home}/meshchatx/storage --reticulum-config-dir ${install_home}/.reticulum
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now meshchatx.service
sudo systemctl status meshchatx.service
```

For a venv install, set these two lines before the `tee` command:

```bash
bin_path="${install_home}/meshchatx/.venv/bin/meshchatx"
path_env="${install_home}/meshchatx/.venv/bin:/usr/bin:/bin"
```

`User=` and `Group=` must be that login account. `bob:users` is correct
when `id -un` prints `bob` and `id -gn` prints `users`.

### Option B: User service (no sudo system unit)

Create ~/.config/systemd/user/meshchatx.service:

```ini
[Unit]
Description=MeshChatX Headless (user service)
After=network-online.target

[Service]
Type=simple
WorkingDirectory=%h/meshchatx
Environment="PATH=%h/.local/bin:/usr/bin:/bin"
ExecStart=%h/.local/bin/meshchatx --headless --host 0.0.0.0 --port 8000 --storage-dir %h/meshchatx/storage --reticulum-config-dir %h/.reticulum
Restart=always
RestartSec=3

[Install]
WantedBy=default.target
```

`%h` is the home directory of the account that starts the unit, so this
file works for `bob` without editing paths. That `ExecStart` is the pipx
location. For a venv, use `%h/meshchatx/.venv/bin` in `PATH` and
`%h/meshchatx/.venv/bin/meshchatx` as `ExecStart`.

Enable/start user service:

```bash
systemctl --user daemon-reload
systemctl --user enable --now meshchatx.service
systemctl --user status meshchatx.service
```

If you want user services to stay active without login:

```bash
sudo loginctl enable-linger "$(id -un)"
```

### Service management commands

```bash
sudo systemctl restart meshchatx.service
sudo systemctl stop meshchatx.service
sudo systemctl disable meshchatx.service
```

## Low-memory and SD card tuning

These settings matter most on multi-core boards (Pi 3, 4, 5, Zero 2 W)
running a 64-bit OS. The install script already writes them into the
generated systemd units.

- MALLOC_ARENA_MAX=2 caps the number of glibc malloc arenas. The default
  scales with CPU core count (8 per core on 64-bit), which wastes tens of
  megabytes of RAM in a threaded Python process. Two arenas is plenty for
  this workload.
- OPENBLAS_NUM_THREADS=1 keeps the OpenBLAS copy bundled with numpy from
  spawning one worker thread per CPU core. MeshChatX only uses numpy for
  small audio codec buffers, which never benefit from BLAS threading.
- MESHCHAT_LOG_DB=0 stops writing debug logs into the SQLite database.
  Logs stay in the in-memory ring buffer, which avoids a steady stream of
  small WAL writes to the SD card. Leave it enabled if you want the debug
  log viewer to keep working across restarts.

If you wrote the service file by hand, add the variables like this:

```ini
[Service]
Environment="MALLOC_ARENA_MAX=2"
Environment="OPENBLAS_NUM_THREADS=1"
Environment="MESHCHAT_LOG_DB=0"
```

Then reload and restart:

```bash
sudo systemctl daemon-reload
sudo systemctl restart meshchatx.service
```

Useful logs and troubleshooting:

```bash
journalctl -u meshchatx.service -f
journalctl -u meshchatx.service -n 200 --no-pager
systemctl show meshchatx.service -p ExecStart -p User -p Group
```

## Reset Password

If you forget the web UI password and have SSH access to the Pi, reset it with the --reset-password flag:

```bash
meshchatx --reset-password --headless --host 0.0.0.0 --port 8000
```

Or set the environment variable:

```bash
MESHCHAT_RESET_PASSWORD=true meshchatx --headless --host 0.0.0.0 --port 8000
```

This clears the stored password hash on startup. Open the web UI and you will see the Initial Setup screen where you can set a new password. After resetting, you can stop the app and restart without the flag.

## Notes

- Reticulum configuration and identity data are stored in the service user's home
  directory by default (for example ~/.reticulum and MeshChatX storage paths).
- If you attach RNode hardware by USB, make sure the service user has permission
  to access serial devices (dialout group on Debian-based systems).
