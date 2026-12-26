# SPDX-License-Identifier: 0BSD


class DatabaseSchemaInitialMixin:
    def _create_initial_tables(self):
        # We create the config table first so we can track version
        config_sql = """
            CREATE TABLE IF NOT EXISTS config (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                key TEXT UNIQUE,
                value TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """
        self._safe_execute(config_sql)
        self._sync_table_columns("config", config_sql)

        # Other essential tables that were present from version 1
        # Peewee automatically creates tables if they don't exist.
        tables = {
            "announces": """
                CREATE TABLE IF NOT EXISTS announces (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT UNIQUE,
                    aspect TEXT,
                    identity_hash TEXT,
                    identity_public_key TEXT,
                    app_data TEXT,
                    rssi INTEGER,
                    snr REAL,
                    quality REAL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "custom_destination_display_names": """
                CREATE TABLE IF NOT EXISTS custom_destination_display_names (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT UNIQUE,
                    display_name TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "favourite_destinations": """
                CREATE TABLE IF NOT EXISTS favourite_destinations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT UNIQUE,
                    display_name TEXT,
                    aspect TEXT,
                    identify_on_connect INTEGER NOT NULL DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "lxmf_messages": """
                CREATE TABLE IF NOT EXISTS lxmf_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    hash TEXT UNIQUE,
                    source_hash TEXT,
                    destination_hash TEXT,
                    peer_hash TEXT,
                    state TEXT,
                    progress REAL,
                    is_incoming INTEGER,
                    method TEXT,
                    delivery_attempts INTEGER DEFAULT 0,
                    next_delivery_attempt_at REAL,
                    title TEXT,
                    content TEXT,
                    fields TEXT,
                    fields_meta TEXT,
                    has_image INTEGER,
                    has_audio INTEGER,
                    has_files INTEGER,
                    has_reaction INTEGER,
                    has_telemetry INTEGER,
                    timestamp REAL,
                    rssi INTEGER,
                    snr REAL,
                    quality REAL,
                    is_spam INTEGER DEFAULT 0,
                    reply_to_hash TEXT,
                    path_hops_at_send INTEGER,
                    path_interface_at_send TEXT,
                    path_finding_measure TEXT,
                    path_row_hash_hex TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "lxmf_conversation_read_state": """
                CREATE TABLE IF NOT EXISTS lxmf_conversation_read_state (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT UNIQUE,
                    last_read_at DATETIME,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "lxmf_user_icons": """
                CREATE TABLE IF NOT EXISTS lxmf_user_icons (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT UNIQUE,
                    icon_name TEXT,
                    foreground_colour TEXT,
                    background_colour TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "blocked_destinations": """
                CREATE TABLE IF NOT EXISTS blocked_destinations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT UNIQUE,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "spam_keywords": """
                CREATE TABLE IF NOT EXISTS spam_keywords (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    keyword TEXT UNIQUE,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "archived_pages": """
                CREATE TABLE IF NOT EXISTS archived_pages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT,
                    page_path TEXT,
                    content TEXT,
                    hash TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "crawl_tasks": """
                CREATE TABLE IF NOT EXISTS crawl_tasks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT,
                    page_path TEXT,
                    retry_count INTEGER DEFAULT 0,
                    last_retry_at DATETIME,
                    next_retry_at DATETIME,
                    status TEXT DEFAULT 'pending',
                    depth INTEGER DEFAULT 0,
                    priority REAL DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(destination_hash, page_path)
                )
            """,
            "crawl_opt_outs": """
                CREATE TABLE IF NOT EXISTS crawl_opt_outs (
                    destination_hash TEXT PRIMARY KEY,
                    reason TEXT,
                    source TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "crawl_node_stats": """
                CREATE TABLE IF NOT EXISTS crawl_node_stats (
                    destination_hash TEXT PRIMARY KEY,
                    pages_indexed INTEGER DEFAULT 0,
                    last_request_at DATETIME,
                    last_rtt_ms REAL,
                    last_hops INTEGER,
                    skipped_reason TEXT,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "lxmf_forwarding_rules": """
                CREATE TABLE IF NOT EXISTS lxmf_forwarding_rules (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT,
                    identity_hash TEXT,
                    forward_to_hash TEXT,
                    source_filter_hash TEXT,
                    is_active INTEGER DEFAULT 1,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "lxmf_forwarding_mappings": """
                CREATE TABLE IF NOT EXISTS lxmf_forwarding_mappings (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    alias_identity_private_key TEXT,
                    alias_hash TEXT UNIQUE,
                    original_sender_hash TEXT,
                    final_recipient_hash TEXT,
                    original_destination_hash TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "call_history": """
                CREATE TABLE IF NOT EXISTS call_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    remote_identity_hash TEXT,
                    remote_identity_name TEXT,
                    is_incoming INTEGER,
                    status TEXT,
                    duration_seconds INTEGER,
                    timestamp REAL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "voicemails": """
                CREATE TABLE IF NOT EXISTS voicemails (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    remote_identity_hash TEXT,
                    remote_identity_name TEXT,
                    filename TEXT,
                    duration_seconds INTEGER,
                    is_read INTEGER DEFAULT 0,
                    timestamp REAL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "notification_viewed_state": """
                CREATE TABLE IF NOT EXISTS notification_viewed_state (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT UNIQUE,
                    last_viewed_at DATETIME,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "lxmf_telemetry": """
                CREATE TABLE IF NOT EXISTS lxmf_telemetry (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT,
                    timestamp REAL,
                    data BLOB,
                    received_from TEXT,
                    physical_link TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(destination_hash, timestamp)
                )
            """,
            "telemetry_tracking": """
                CREATE TABLE IF NOT EXISTS telemetry_tracking (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    destination_hash TEXT UNIQUE,
                    is_tracking INTEGER DEFAULT 1,
                    interval_seconds INTEGER DEFAULT 60,
                    last_request_at REAL,
                    unanswered_count INTEGER DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "ringtones": """
                CREATE TABLE IF NOT EXISTS ringtones (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    filename TEXT,
                    display_name TEXT,
                    storage_filename TEXT,
                    is_primary INTEGER DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "notification_sounds": """
                CREATE TABLE IF NOT EXISTS notification_sounds (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    filename TEXT,
                    display_name TEXT,
                    storage_filename TEXT,
                    is_primary INTEGER DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "contacts": """
                CREATE TABLE IF NOT EXISTS contacts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT,
                    remote_identity_hash TEXT UNIQUE,
                    lxmf_address TEXT,
                    lxst_address TEXT,
                    custom_image TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "notifications": """
                CREATE TABLE IF NOT EXISTS notifications (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    type TEXT,
                    remote_hash TEXT,
                    title TEXT,
                    content TEXT,
                    is_viewed INTEGER DEFAULT 0,
                    timestamp REAL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "keyboard_shortcuts": """
                CREATE TABLE IF NOT EXISTS keyboard_shortcuts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    identity_hash TEXT,
                    action TEXT,
                    keys TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(identity_hash, action)
                )
            """,
            "map_drawings": """
                CREATE TABLE IF NOT EXISTS map_drawings (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    identity_hash TEXT,
                    name TEXT,
                    data TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "map_overlay_sources": """
                CREATE TABLE IF NOT EXISTS map_overlay_sources (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    identity_hash TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    destination_hash TEXT NOT NULL,
                    path_or_repo_path TEXT NOT NULL,
                    ref TEXT NOT NULL DEFAULT 'HEAD',
                    group_name TEXT,
                    repository TEXT,
                    name TEXT NOT NULL,
                    enabled INTEGER NOT NULL DEFAULT 1,
                    visible INTEGER NOT NULL DEFAULT 1,
                    refresh_interval_seconds INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'pending',
                    last_error TEXT,
                    last_fetched_at DATETIME,
                    next_refresh_at DATETIME,
                    content_sha256 TEXT,
                    resolved_ref TEXT,
                    format TEXT,
                    byte_size INTEGER,
                    cache_relpath TEXT,
                    job_id TEXT,
                    generation INTEGER NOT NULL DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(identity_hash, kind, destination_hash, path_or_repo_path, ref)
                )
            """,
            "user_stickers": """
                CREATE TABLE IF NOT EXISTS user_stickers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    identity_hash TEXT NOT NULL,
                    name TEXT,
                    image_type TEXT NOT NULL,
                    image_blob BLOB NOT NULL,
                    content_hash TEXT NOT NULL,
                    source_message_hash TEXT,
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL,
                    UNIQUE(identity_hash, content_hash)
                )
            """,
            "user_gifs": """
                CREATE TABLE IF NOT EXISTS user_gifs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    identity_hash TEXT NOT NULL,
                    name TEXT,
                    image_type TEXT NOT NULL,
                    image_blob BLOB NOT NULL,
                    content_hash TEXT NOT NULL,
                    source_message_hash TEXT,
                    usage_count INTEGER NOT NULL DEFAULT 0,
                    last_used_at REAL,
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL,
                    UNIQUE(identity_hash, content_hash)
                )
            """,
            "lxmf_last_sent_icon_hashes": """
                CREATE TABLE IF NOT EXISTS lxmf_last_sent_icon_hashes (
                    destination_hash TEXT PRIMARY KEY,
                    icon_hash TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "debug_logs": """
                CREATE TABLE IF NOT EXISTS debug_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp REAL,
                    level TEXT,
                    module TEXT,
                    message TEXT,
                    is_anomaly INTEGER DEFAULT 0,
                    anomaly_type TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "lxmf_folders": """
                CREATE TABLE IF NOT EXISTS lxmf_folders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT UNIQUE,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """,
            "lxmf_conversation_folders": """
                CREATE TABLE IF NOT EXISTS lxmf_conversation_folders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    peer_hash TEXT UNIQUE,
                    folder_id INTEGER,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (folder_id) REFERENCES lxmf_folders(id) ON DELETE CASCADE
                )
            """,
            "lxmf_conversation_summaries": """
                CREATE TABLE IF NOT EXISTS lxmf_conversation_summaries (
                    peer_hash TEXT PRIMARY KEY NOT NULL,
                    latest_message_id INTEGER NOT NULL,
                    latest_message_hash TEXT,
                    source_hash TEXT,
                    destination_hash TEXT,
                    state TEXT,
                    progress REAL,
                    is_incoming INTEGER,
                    title TEXT,
                    content_preview TEXT,
                    timestamp REAL,
                    is_spam INTEGER,
                    reply_to_hash TEXT,
                    created_at TEXT,
                    updated_at TEXT,
                    has_image INTEGER,
                    has_audio INTEGER,
                    has_files INTEGER,
                    has_reaction INTEGER,
                    has_telemetry INTEGER,
                    failed_count INTEGER NOT NULL DEFAULT 0
                )
            """,
            "map_published": """
                CREATE TABLE IF NOT EXISTS map_published (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    identity_hash TEXT NOT NULL,
                    map_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    format TEXT NOT NULL,
                    size INTEGER NOT NULL,
                    sha256 TEXT NOT NULL,
                    bbox TEXT,
                    feature_count INTEGER NOT NULL DEFAULT 0,
                    path TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(identity_hash, map_id)
                )
            """,
        }

        for table_name, create_sql in tables.items():
            self._safe_execute(create_sql)

            # Robust self-healing: Ensure existing tables have all modern columns
            self._sync_table_columns(table_name, create_sql)

            # Create indexes that were present
            if table_name == "announces":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_announces_aspect ON announces(aspect)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_announces_identity_hash ON announces(identity_hash)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_announces_updated_at ON announces(updated_at)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_announces_aspect_updated "
                    "ON announces(aspect, updated_at DESC, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_announces_identity_aspect_updated "
                    "ON announces(identity_hash, aspect, updated_at DESC)",
                )
            elif table_name == "lxmf_messages":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_source_hash ON lxmf_messages(source_hash)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_destination_hash ON lxmf_messages(destination_hash)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_peer_hash ON lxmf_messages(peer_hash)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_timestamp ON lxmf_messages(timestamp)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_peer_ts ON lxmf_messages(peer_hash, timestamp)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_peer_id ON lxmf_messages(peer_hash, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_peer_incoming_id "
                    "ON lxmf_messages(peer_hash, is_incoming, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_reply_to_hash ON lxmf_messages(reply_to_hash)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_created_at ON lxmf_messages(created_at)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_peer_ts_id "
                    "ON lxmf_messages(peer_hash, timestamp DESC, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_peer_incoming_ts "
                    "ON lxmf_messages(peer_hash, is_incoming, timestamp DESC, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_messages_noncanonical_created_at "
                    "ON lxmf_messages(id) "
                    "WHERE created_at IS NOT NULL "
                    "AND (instr(created_at, 'T') = 0 OR created_at NOT LIKE '%+00:00')",
                )
            elif table_name == "archived_pages":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_archived_pages_dest_created_id "
                    "ON archived_pages(destination_hash, created_at DESC, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_archived_pages_created_id "
                    "ON archived_pages(created_at DESC, id DESC)",
                )
            elif table_name == "crawl_tasks":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_crawl_tasks_status_priority_created "
                    "ON crawl_tasks(status, priority, created_at)",
                )
            elif table_name == "contacts":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_contacts_name ON contacts(name)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_contacts_remote_identity_hash "
                    "ON contacts(remote_identity_hash)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_contacts_lxmf_address "
                    "ON contacts(lxmf_address)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_contacts_lxst_address "
                    "ON contacts(lxst_address)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_contacts_remote_identity_hash_lower "
                    "ON contacts(lower(remote_identity_hash))",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_contacts_lxmf_address_lower "
                    "ON contacts(lower(lxmf_address))",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_contacts_lxst_address_lower "
                    "ON contacts(lower(lxst_address))",
                )
            elif table_name == "notifications":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_notifications_is_viewed_ts_id "
                    "ON notifications(is_viewed, timestamp DESC, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_notifications_ts_id "
                    "ON notifications(timestamp DESC, id DESC)",
                )
            elif table_name == "blocked_destinations":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_blocked_destinations_hash ON blocked_destinations(destination_hash)",
                )
            elif table_name == "spam_keywords":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_spam_keywords_keyword ON spam_keywords(keyword)",
                )
            elif table_name == "notification_viewed_state":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_notification_viewed_state_destination_hash ON notification_viewed_state(destination_hash)",
                )
                self._safe_execute(
                    "CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_viewed_state_dest_hash_unique ON notification_viewed_state(destination_hash)",
                )
            elif table_name == "lxmf_telemetry":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_telemetry_destination_hash ON lxmf_telemetry(destination_hash)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_telemetry_timestamp ON lxmf_telemetry(timestamp)",
                )
                self._safe_execute(
                    "CREATE UNIQUE INDEX IF NOT EXISTS idx_lxmf_telemetry_dest_ts_unique ON lxmf_telemetry(destination_hash, timestamp)",
                )
            elif table_name == "debug_logs":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_debug_logs_timestamp ON debug_logs(timestamp)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_debug_logs_level ON debug_logs(level)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_debug_logs_level_ts_id "
                    "ON debug_logs(level, timestamp DESC, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_debug_logs_ts_id "
                    "ON debug_logs(timestamp DESC, id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_debug_logs_anomaly ON debug_logs(is_anomaly)",
                )
            elif table_name == "lxmf_conversation_summaries":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_conversation_summaries_latest_id "
                    "ON lxmf_conversation_summaries(latest_message_id DESC)",
                )
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_lxmf_conversation_summaries_timestamp "
                    "ON lxmf_conversation_summaries(timestamp DESC)",
                )
            elif table_name == "map_published":
                self._safe_execute(
                    "CREATE INDEX IF NOT EXISTS idx_map_published_identity "
                    "ON map_published(identity_hash)",
                )
                self._safe_execute(
                    "CREATE UNIQUE INDEX IF NOT EXISTS idx_map_published_identity_map "
                    "ON map_published(identity_hash, map_id)",
                )
