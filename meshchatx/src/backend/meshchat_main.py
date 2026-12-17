# SPDX-License-Identifier: 0BSD

import argparse
import base64
import json
import os
import sys

import RNS

from meshchatx.android_push_bridge import (
    _get_android_external_files_dir,
)
from meshchatx.src.backend.appcontainer_sandbox import (
    appcontainer_requested,
    apply_windows_process_mitigations,
    is_appcontainer_child,
)
from meshchatx.src.backend.demo_mode import (
    auth_bypass_from_env,
)
from meshchatx.src.backend.landlock_sandbox import (
    apply_landlock_sandbox,
    extra_read_roots_from_app,
)
from meshchatx.src.backend.legacy_migrator import (
    resolve_startup_storage,
)
from meshchatx.src.backend.recovery import (
    CrashRecovery,
    format_memory_log_line,
)
from meshchatx.src.backend.rns_filesync_handler import (
    collect_external_filesync_rw_roots,
)
from meshchatx.src.backend.rns_ratchet_persist import (
    install_bounded_ratchet_persist,
    raise_nofile_soft_limit,
)
from meshchatx.src.backend.rns_startup_recovery import (
    install_rns_panic_containment,
    install_shared_instance_rpc_backlog,
    install_shared_instance_rpc_deadline,
)
from meshchatx.src.backend.seccomp_sandbox import (
    apply_seccomp_sandbox,
)
from meshchatx.src.env_config import MeshchatEnv
from meshchatx.src.env_utils import env_bool, env_str
from meshchatx.src.path_utils import (
    atomic_write_bytes,
    get_file_path,
    resolve_log_dir,
    resolve_meshchat_data_roots,
)


def main():
    # Tests patch these names on meshchatx.meshchat.
    import meshchatx.meshchat as meshchat_mod

    ReticulumMeshChat = meshchat_mod.ReticulumMeshChat
    _maybe_run_embedded_module = meshchat_mod._maybe_run_embedded_module

    from meshchatx.src.backend.profile_permissions import apply_process_umask

    apply_process_umask()

    if _maybe_run_embedded_module():
        return

    # Windows: mirror Linux Landlock by supervising the real process in an
    # AppContainer when requested. The desktop shell already enters via the launcher
    # module. Skip when already inside the container or when this process is
    # the launcher supervisor (MESHCHAT_APPCONTAINER_LAUNCHER=1).
    # One-shot CLI diagnostics and backup tools run in-process so CI and
    # operators are not blocked on CreateProcess into an AppContainer.
    _oneshot_cli_flags = (
        "--self-check",
        "--reset-password",
        "--backup-db",
        "--restore-db",
        "--restore-from-snapshot",
        "--list-backups",
        "--export-backup",
        "--help",
        "-h",
        "--version",
    )
    if (
        sys.platform == "win32"
        and appcontainer_requested()
        and not is_appcontainer_child()
        and (env_str("MESHCHAT_APPCONTAINER_LAUNCHER") or "").strip()
        not in (
            "1",
            "true",
            "yes",
            "on",
        )
        and not any(flag in sys.argv for flag in _oneshot_cli_flags)
    ):
        from meshchatx.src.backend.appcontainer_launcher import run_launcher

        os.environ.update({"MESHCHAT_APPCONTAINER_LAUNCHER": "1"})
        raise SystemExit(run_launcher(sys.argv[1:]))

    # Initialize crash recovery system early to catch startup errors
    recovery = CrashRecovery()
    recovery.install()
    # Broken-pipe writes (I2P SAM keepalives, dropped TCP peers) must raise
    # EPIPE into Python, not kill the process via the default SIGPIPE action.
    from meshchatx.src.backend.lifecycle.signal_shutdown import ignore_sigpipe

    ignore_sigpipe()
    raise_nofile_soft_limit()
    install_rns_panic_containment()
    install_shared_instance_rpc_deadline()
    install_shared_instance_rpc_backlog()
    install_bounded_ratchet_persist()

    env = MeshchatEnv.load()
    parser = argparse.ArgumentParser(description="ReticulumMeshChat")
    parser.add_argument(
        "--host",
        nargs="?",
        default=env.host,
        type=str,
        help="The address the web server should listen on. Can also be set via MESHCHAT_HOST environment variable.",
    )
    parser.add_argument(
        "--port",
        nargs="?",
        default=env.port,
        type=int,
        help="The port the web server should listen on. Can also be set via MESHCHAT_PORT environment variable.",
    )
    parser.add_argument(
        "--extra-listen-host",
        action="append",
        default=[],
        type=str,
        help="Additional address the web server should listen on besides --host (repeatable). Refused unless HTTPS is active and authentication with a password is enabled.",
    )
    # If we are running from a frozen application (AppImage, EXE, etc),
    # we should default to headless mode unless explicitly requested.
    is_frozen = getattr(sys, "frozen", False)
    # env_bool keeps MESHCHAT_HEADLESS=0 able to override the frozen default.
    default_headless = env_bool("MESHCHAT_HEADLESS", is_frozen)

    parser.add_argument(
        "--headless",
        action="store_true",
        default=default_headless,
        help="Web browser will not automatically launch when this flag is passed. Can also be set via MESHCHAT_HEADLESS environment variable.",
    )
    parser.add_argument(
        "--identity-file",
        type=str,
        default=env.identity_file,
        help="Path to a Reticulum Identity file to use as your LXMF address. Can also be set via MESHCHAT_IDENTITY_FILE environment variable.",
    )
    parser.add_argument(
        "--identity-base64",
        type=str,
        default=env.identity_base64,
        help="A base64 encoded Reticulum Identity to use as your LXMF address. Can also be set via MESHCHAT_IDENTITY_BASE64 environment variable.",
    )
    parser.add_argument(
        "--identity-base32",
        type=str,
        default=env.identity_base32,
        help="A base32 encoded Reticulum Identity to use as your LXMF address. Can also be set via MESHCHAT_IDENTITY_BASE32 environment variable.",
    )
    parser.add_argument(
        "--generate-identity-file",
        type=str,
        help="Generates and saves a new Reticulum Identity to the provided file path and then exits.",
    )
    parser.add_argument(
        "--generate-identity-base64",
        action="store_true",
        help="Outputs a randomly generated Reticulum Identity as base64 and then exits.",
    )
    parser.add_argument(
        "--auto-recover",
        action="store_true",
        default=env.auto_recover,
        help="Attempt to automatically recover the SQLite database on startup before serving the app. Can also be set via MESHCHAT_AUTO_RECOVER environment variable.",
    )
    parser.add_argument(
        "--auth",
        action="store_true",
        default=env.auth,
        help="Enable basic authentication for the web interface. Can also be set via MESHCHAT_AUTH environment variable.",
    )
    parser.add_argument(
        "--demo",
        action="store_true",
        default=env.demo_mode,
        help="Public demo mode: read-only mesh and blocked API mutations. Can also be set via MESHCHAT_DEMO_MODE environment variable.",
    )
    parser.add_argument(
        "--no-https",
        action="store_true",
        default=env.no_https,
        help="Disable HTTPS and use HTTP instead. Can also be set via MESHCHAT_NO_HTTPS environment variable.",
    )
    parser.add_argument(
        "--ssl-cert",
        type=str,
        default=env.ssl_cert,
        metavar="PATH",
        help="Path to PEM TLS certificate. Use with --ssl-key (or MESHCHAT_SSL_KEY). Overrides the default identity storage ssl/cert.pem.",
    )
    parser.add_argument(
        "--ssl-key",
        type=str,
        default=env.ssl_key,
        metavar="PATH",
        help="Path to PEM TLS private key. Use with --ssl-cert (or MESHCHAT_SSL_CERT). Overrides the default identity storage ssl/key.pem.",
    )
    parser.add_argument(
        "--no-crash-recovery",
        action="store_true",
        default=env.no_crash_recovery,
        help="Disable the crash recovery and diagnostic system. Can also be set via MESHCHAT_NO_CRASH_RECOVERY environment variable.",
    )
    parser.add_argument(
        "--backup-db",
        type=str,
        help="Create a database backup zip at the given path and exit.",
    )
    parser.add_argument(
        "--list-backups",
        action="store_true",
        help="List automatic database backups in storage (JSON) and exit.",
    )
    parser.add_argument(
        "--export-backup",
        nargs="*",
        default=None,
        metavar="ARG",
        help=(
            "Export a backup and exit. One argument: write a new zip to PATH. "
            "Two arguments: copy backup NAME from storage to DEST."
        ),
    )
    parser.add_argument(
        "--restore-db",
        type=str,
        help="Restore the database from the given path (zip or db file) and exit.",
    )
    parser.add_argument(
        "--data-dir",
        type=str,
        default=env.data_dir,
        help=(
            "Portable data root: uses <dir>/storage and <dir>/.reticulum when "
            "--storage-dir and --reticulum-config-dir are not set. "
            "Can also be set via MESHCHAT_DATA_DIR."
        ),
    )
    parser.add_argument(
        "--reticulum-config-dir",
        type=str,
        default=env.reticulum_config_dir,
        help="Path to a Reticulum config directory for the RNS stack to use (e.g: ~/.reticulum). Can also be set via MESHCHAT_RETICULUM_CONFIG_DIR environment variable.",
    )
    parser.add_argument(
        "--storage-dir",
        type=str,
        default=env.storage_dir,
        help="Path to a directory for storing databases and config files (default: ./storage). Can also be set via MESHCHAT_STORAGE_DIR environment variable.",
    )
    parser.add_argument(
        "--public-dir",
        type=str,
        default=env.public_dir,
        help="Path to the directory containing the frontend static files (default: bundled public folder). Can also be set via MESHCHAT_PUBLIC_DIR environment variable.",
    )
    parser.add_argument(
        "--gitea-base-url",
        type=str,
        default=env.gitea_base_url,
        help="Base URL for Gitea instance. Can also be set via MESHCHAT_GITEA_BASE_URL environment variable.",
    )
    parser.add_argument(
        "--test-exception-message",
        type=str,
        help="Throws an exception. Used for testing the desktop error dialog",
    )
    parser.add_argument(
        "args",
        nargs=argparse.REMAINDER,
    )  # allow unknown command line args
    parser.add_argument(
        "--emergency",
        action="store_true",
        help="Start in emergency mode (no database, LXMF and peer announces only). Can also be set via MESHCHAT_EMERGENCY environment variable.",
        default=env.emergency,
    )

    parser.add_argument(
        "--rns-log-level",
        type=str,
        default=None,
        metavar="LEVEL",
        help=(
            "Reticulum (RNS) stack log level: none, critical, error, warning, notice, "
            "verbose, debug, extreme, or a numeric level. "
            "When set, overrides MESHCHAT_RNS_LOG_LEVEL."
        ),
    )

    parser.add_argument(
        "--restore-from-snapshot",
        type=str,
        help="Restore the database from a specific snapshot name or path on startup.",
        default=env.restore_snapshot,
    )

    parser.add_argument(
        "--reset-password",
        action="store_true",
        default=env.reset_password,
        help="Clear the stored password hash on startup so a new password can be set via the web UI. Can also be set via MESHCHAT_RESET_PASSWORD environment variable.",
    )

    parser.add_argument(
        "--memory-diag",
        action="store_true",
        default=env.memory_diag,
        help="Enable tracemalloc-based memory diagnostics. Can also be set via MESHCHAT_MEMORY_DIAG environment variable.",
    )

    parser.add_argument(
        "--disable-plugins",
        action="store_true",
        default=env.disable_plugins,
        help="Disable the plugin system entirely. Can also be set via MESHCHAT_DISABLE_PLUGINS environment variable.",
    )

    parser.add_argument(
        "--self-check",
        action="store_true",
        default=env.self_check,
        help="Run system self-check diagnostics on startup and then exit with 0 if all checks pass, or 1 if any fail. Can also be set via MESHCHAT_SELF_CHECK environment variable.",
    )

    args = parser.parse_args()

    ssl_cert = (args.ssl_cert or "").strip() or None
    ssl_key = (args.ssl_key or "").strip() or None
    if bool(ssl_cert) != bool(ssl_key):
        parser.error(
            "Both --ssl-cert and --ssl-key (or MESHCHAT_SSL_CERT and MESHCHAT_SSL_KEY) must be set together.",
        )

    # Disable crash recovery if requested via flag
    if args.no_crash_recovery:
        recovery.disable()

    reticulum_config_dir_explicit = bool(args.reticulum_config_dir or args.data_dir)

    args.storage_dir, args.reticulum_config_dir = resolve_meshchat_data_roots(
        data_dir=args.data_dir,
        storage_dir=args.storage_dir,
        reticulum_config_dir=args.reticulum_config_dir,
    )

    planned_storage_dir = args.storage_dir
    if not planned_storage_dir:
        # On Android, prefer user-accessible external storage
        android_external = _get_android_external_files_dir()
        if android_external:
            planned_storage_dir = android_external
        else:
            planned_storage_dir = os.path.join("storage")
    effective_storage_dir, migration_context = resolve_startup_storage(
        planned_storage_dir,
    )
    args.storage_dir = effective_storage_dir
    recovery.update_paths(
        storage_dir=effective_storage_dir,
        reticulum_config_dir=args.reticulum_config_dir,
    )

    # check if we want to test exception messages
    if args.test_exception_message is not None:
        raise Exception(args.test_exception_message)

    # util to generate reticulum identity and save to file without using rnid
    if args.generate_identity_file is not None:
        # do not overwrite existing files, otherwise user could lose existing keys
        if os.path.exists(args.generate_identity_file):
            print(
                "DANGER: the provided identity file path already exists, not overwriting!",
            )
            return

        # generate a new identity and save to provided file path
        identity = RNS.Identity(create_keys=True)
        private_key = identity.get_private_key()
        if private_key is None:
            raise RuntimeError("generated identity has no private key")
        atomic_write_bytes(
            args.generate_identity_file,
            private_key,
            mode=0o600,
        )

        print(
            f"A new Reticulum Identity has been saved to: {args.generate_identity_file}",
        )
        return

    # util to generate reticulum identity as base64 without using rnid
    if args.generate_identity_base64 is True:
        identity = RNS.Identity(create_keys=True)
        private_key = identity.get_private_key()
        if private_key is None:
            raise RuntimeError("generated identity has no private key")
        print(base64.b64encode(private_key).decode("utf-8"))
        return

    profile_was_new = False
    if args.storage_dir:
        profile_was_new = not os.path.isdir(
            os.path.join(args.storage_dir, "identities")
        ) and not os.path.exists(os.path.join(args.storage_dir, "identity"))

    identity_file_path = None

    # use provided identity, or fallback to a random one
    if args.identity_file is not None:
        identity = RNS.Identity(create_keys=False)
        identity.load(args.identity_file)
        identity_file_path = args.identity_file
        print(
            f"Reticulum Identity <{identity.hash.hex()}> has been loaded from file {args.identity_file}.",
        )
    elif args.identity_base64 is not None or args.identity_base32 is not None:
        identity = RNS.Identity(create_keys=False)
        if args.identity_base64 is not None:
            identity.load_private_key(base64.b64decode(args.identity_base64))
        else:
            try:
                identity.load_private_key(
                    base64.b32decode(args.identity_base32, casefold=True),
                )
            except Exception as exc:
                msg = f"Invalid base32 identity: {exc}"
                raise ValueError(msg) from exc
        base_storage_dir = args.storage_dir or os.path.join("storage")
        os.makedirs(base_storage_dir, exist_ok=True)
        default_identity_file = os.path.join(base_storage_dir, "identity")
        if not os.path.exists(default_identity_file):
            private_key = identity.get_private_key()
            if private_key is None:
                raise RuntimeError("generated identity has no private key")
            atomic_write_bytes(
                default_identity_file,
                private_key,
                mode=0o600,
            )
        identity_file_path = default_identity_file
        print(
            f"Reticulum Identity <{identity.hash.hex()}> has been loaded from provided key.",
        )
    else:
        # ensure provided storage dir exists, or the default storage dir exists
        base_storage_dir = args.storage_dir or os.path.join("storage")
        os.makedirs(base_storage_dir, exist_ok=True)

        # configure path to default identity file
        default_identity_file = os.path.join(base_storage_dir, "identity")

        # if default identity file does not exist, generate a new identity and save it
        if not os.path.exists(default_identity_file):
            identity = RNS.Identity(create_keys=True)
            private_key = identity.get_private_key()
            if private_key is None:
                raise RuntimeError("generated identity has no private key")
            atomic_write_bytes(
                default_identity_file,
                private_key,
                mode=0o600,
            )
            print(
                f"Reticulum Identity <{identity.hash.hex()}> has been randomly generated and saved to {default_identity_file}.",
            )

        # default identity file exists, load it
        identity = RNS.Identity(create_keys=False)
        identity.load(default_identity_file)
        identity_file_path = default_identity_file
        print(
            f"Reticulum Identity <{identity.hash.hex()}> has been loaded from file {default_identity_file}.",
        )

    # init app (allow optional one-shot backup/restore before running)
    rns_log_cli = (args.rns_log_level or "").strip() or None

    mem_check = sys.modules["meshchatx.meshchat"].evaluate_startup_memory(
        args.emergency,
    )
    print(format_memory_log_line(mem_check), flush=True)
    if mem_check.get("message"):
        print(mem_check["message"], flush=True)
    if mem_check["action"] == "abort":
        print(
            "Startup aborted due to critically low memory. "
            "Free RAM or relaunch with --emergency.",
            file=sys.stderr,
            flush=True,
        )
        sys.exit(1)

    needs_immediate_network = bool(
        args.self_check
        or args.reset_password
        or args.backup_db
        or args.list_backups
        or args.export_backup is not None
        or args.restore_db
        or args.restore_from_snapshot,
    )
    if auth_bypass_from_env():
        print(
            "WARNING: MESHCHAT_AUTH_BYPASS=1 disables web UI authentication",
            file=sys.stderr,
            flush=True,
        )

    demo_mode = bool(args.demo)

    reticulum_meshchat = ReticulumMeshChat(
        identity,
        args.storage_dir,
        args.reticulum_config_dir,
        auto_recover=args.auto_recover,
        identity_file_path=identity_file_path,
        auth_enabled=args.auth,
        public_dir=args.public_dir,
        emergency=args.emergency,
        gitea_base_url=args.gitea_base_url,
        ssl_cert_path=ssl_cert,
        ssl_key_path=ssl_key,
        rns_loglevel=rns_log_cli,
        migration_context=migration_context,
        memory_diag_enabled=args.memory_diag,
        plugins_enabled=(not args.disable_plugins) and not demo_mode,
        defer_network_setup=not needs_immediate_network,
        headless=bool(args.headless),
        demo_mode=demo_mode,
        reticulum_config_dir_explicit=reticulum_config_dir_explicit,
        profile_was_new=profile_was_new,
    )

    # store recovery on app for wiring with identity context
    reticulum_meshchat._crash_recovery = recovery
    recovery.app = reticulum_meshchat

    # update recovery with known paths (database_path may be unset until identity setup)
    recovery.update_paths(
        storage_dir=reticulum_meshchat.storage_dir,
        database_path=reticulum_meshchat.database_path,
        public_dir=reticulum_meshchat.public_dir_override or get_file_path("public"),
        reticulum_config_dir=reticulum_meshchat.reticulum_config_dir,
    )

    if args.self_check:
        results = reticulum_meshchat.run_self_test()
        print("\n================================", flush=True)
        print("   System Self-Check Results", flush=True)
        print("================================", flush=True)

        all_passed = True
        from meshchatx.src.backend.self_check import SELF_CHECK_LABELS

        for key, name in SELF_CHECK_LABELS.items():
            check = results.get(key, {"status": "failed", "reason": "No result"})
            if check["status"] == "ok":
                print(f"[OK]     {name}", flush=True)
            elif check["status"] == "skipped":
                reason = check.get("reason") or "unavailable"
                print(f"[SKIP]   {name} - Reason: {reason}", flush=True)
            else:
                all_passed = False
                reason = check.get("reason") or "Unknown error"
                print(f"[FAILED] {name} - Reason: {reason}", flush=True)

        print("================================", flush=True)
        if all_passed:
            print("Status: SUCCESS (All checks passed)", flush=True)
            print("================================\n", flush=True)
            sys.exit(0)
        else:
            print("Status: FAILED", flush=True)
            print("================================\n", flush=True)
            sys.exit(1)

    if args.reset_password:
        if reticulum_meshchat.reset_password():
            print("Password has been reset. Set a new password via the web UI.")
        else:
            print("No password was set. Nothing to reset.")

    if args.backup_db:
        result = reticulum_meshchat.backup_database(args.backup_db)
        print(f"Backup written to {result['path']} ({result['size']} bytes)")
        return

    if args.list_backups:
        backups = reticulum_meshchat.list_database_backups()
        print(json.dumps({"backups": backups, "total": len(backups)}, indent=2))
        return

    if args.export_backup is not None:
        parts = args.export_backup
        if len(parts) == 1:
            result = reticulum_meshchat.backup_database(parts[0])
            print(f"Backup written to {result['path']} ({result['size']} bytes)")
        elif len(parts) == 2:
            result = reticulum_meshchat.export_database_backup(parts[0], parts[1])
            print(
                f"Exported {result['name']} to {result['path']} ({result['size']} bytes)",
            )
        else:
            print(
                "Usage: --export-backup PATH | --export-backup NAME DEST",
                file=sys.stderr,
            )
            sys.exit(2)
        return

    if args.restore_db:
        result = reticulum_meshchat.restore_database(args.restore_db)
        print(f"Restored database from {args.restore_db}")
        print(f"Integrity check: {result['integrity_check']}")
        return

    if args.restore_from_snapshot:
        snapshot_path = args.restore_from_snapshot
        if not os.path.exists(snapshot_path):
            # Try in identity storage snapshots
            potential_path = os.path.join(
                reticulum_meshchat.storage_path,
                "snapshots",
                snapshot_path,
            )
            if os.path.exists(potential_path):
                snapshot_path = potential_path
            elif os.path.exists(potential_path + ".zip"):
                snapshot_path = potential_path + ".zip"

        if os.path.exists(snapshot_path):
            print(f"Restoring database from snapshot: {snapshot_path}")
            result = reticulum_meshchat.restore_database(snapshot_path)
            print(
                f"Snapshot restoration complete. Integrity check: {result['integrity_check']}",
            )
            reticulum_meshchat.setup_identity(identity)
            reticulum_meshchat._mark_network_ready()
            reticulum_meshchat._finish_deferred_startup_services()
        else:
            print(f"Error: Snapshot not found at {snapshot_path}")

    enable_https = not args.no_https
    reticulum_meshchat.appcontainer_active = is_appcontainer_child()
    if reticulum_meshchat.appcontainer_active:
        apply_windows_process_mitigations()
    landlock_extra_read_roots = extra_read_roots_from_app(reticulum_meshchat)
    # Custom TLS cert/key may live outside the standard roots (for example a
    # mounted Kubernetes Secret at /tls). Grant read access to their parent
    # directories so the sandboxed process can load them in run().
    for tls_path in (
        reticulum_meshchat.ssl_cert_path,
        reticulum_meshchat.ssl_key_path,
    ):
        if tls_path:
            tls_dir = os.path.dirname(os.path.abspath(str(tls_path)))
            if tls_dir and tls_dir not in landlock_extra_read_roots:
                landlock_extra_read_roots.append(tls_dir)
    reticulum_meshchat.landlock_active = apply_landlock_sandbox(
        storage_dir=reticulum_meshchat.storage_dir,
        reticulum_config_dir=reticulum_meshchat.reticulum_config_dir,
        public_dir=reticulum_meshchat.public_dir_override or get_file_path("public"),
        log_dir=resolve_log_dir(),
        extra_read_roots=landlock_extra_read_roots,
        extra_rw_roots=collect_external_filesync_rw_roots(
            reticulum_meshchat.storage_dir,
        ),
    )
    # Apply after Landlock so landlock_* syscalls are not blocked by the filter.
    reticulum_meshchat.seccomp_active = apply_seccomp_sandbox()
    reticulum_meshchat.run(
        args.host,
        args.port,
        launch_browser=args.headless is False,
        enable_https=enable_https,
        extra_listen_hosts=args.extra_listen_host,
    )
