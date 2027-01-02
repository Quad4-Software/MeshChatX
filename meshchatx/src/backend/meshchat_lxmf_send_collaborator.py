# SPDX-License-Identifier: 0BSD

import asyncio
import contextlib
import logging
import sys
import time

import LXMF

from meshchatx.src.backend import reticulum_pathfinding, traffic_stats
from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.colour_utils import ColourUtils
from meshchatx.src.backend.lxmf_message_fields import (
    LxmfAudioField,
    LxmfFileAttachmentsField,
    LxmfImageField,
)
from meshchatx.src.backend.lxmf_utils import (
    FIELD_REACTION,
    FIELD_REPLY_QUOTE,
    FIELD_REPLY_TO,
    LXMF_APP_EXTENSIONS_FIELD,
    _lxmf_hash_hex,
    build_lxmf_reaction_field,
    convert_lxmf_message_to_dict,
    extract_sideband_command_entries,
    lxmf_fields_dict,
    lxmf_is_reaction_only_delivery,
)
from meshchatx.src.backend.memory_pressure import prune_lxmf_incoming_timestamps
from meshchatx.src.backend.meshchat_app_collaborator import (
    AppCollaborator,
)
from meshchatx.src.backend.meshchat_utils import (
    has_attachments,
    lxmf_signature_validated,
    normalize_lxmf_destination_hash,
    parse_lxmf_display_name,
    parse_lxmf_icon_appearance,
)
from meshchatx.src.backend.sideband_commands import SidebandCommands
from meshchatx.src.backend.telemetry_utils import _valid_number

logger = logging.getLogger("meshchatx")
TELEMETRY_STREAM_ENTRY_CAP = 64
MAX_INBOUND_LXMF_CONTENT_CHARS = 1 * 1024 * 1024


class LxmfSend(AppCollaborator):
    async def send_message(
        self,
        destination_hash: str,
        content: str,
        image_field: LxmfImageField | None = None,
        audio_field: LxmfAudioField | None = None,
        file_attachments_field: LxmfFileAttachmentsField | None = None,
        telemetry_data: bytes | None = None,
        commands: list | None = None,
        delivery_method: str | None = None,
        title: str = "",
        sender_identity_hash: str | None = None,
        reply_to_hash: str | None = None,
        reply_quoted_content: str | None = None,
        reaction_to_hash: str | None = None,
        reaction_emoji: str | None = None,
        app_extensions: dict | None = None,
        no_display: bool = False,
        timestamp: float | None = None,
        context=None,
    ) -> LXMF.LXMessage:
        meshchat_mod = sys.modules["meshchatx.meshchat"]
        RNS = meshchat_mod.RNS
        LXMF = meshchat_mod.LXMF
        AsyncUtils = meshchat_mod.AsyncUtils
        convert_lxmf_message_to_dict = meshchat_mod.convert_lxmf_message_to_dict
        ctx = context or self.app.current_context
        if not ctx:
            raise RuntimeError("No identity context available for sending message")

        if isinstance(content, bytes):
            content_str = content.decode("utf-8", errors="replace")
        else:
            content_str = content or ""
        quoted_str = reply_quoted_content or ""
        if isinstance(title, bytes):
            title = title.decode("utf-8", errors="replace")
        title_str = title or ""
        has_standard_reaction = (
            reaction_to_hash is not None and reaction_emoji is not None
        )
        is_reaction_only = bool(
            has_standard_reaction
            and not (content_str and content_str.strip())
            and not (title_str and title_str.strip())
            and image_field is None
            and audio_field is None
            and file_attachments_field is None
            and telemetry_data is None
            and commands is None
            and reply_to_hash is None
            and not (quoted_str and quoted_str.strip()),
        )

        # convert destination hash to bytes
        try:
            destination_hash_bytes = bytes.fromhex(destination_hash)
        except (TypeError, ValueError) as exc:
            msg = "Invalid destination hash."
            raise ValueError(msg) from exc

        wants_propagated = delivery_method == "propagated"
        is_local_self = self.app._is_self_lxmf_destination(destination_hash, ctx)
        if is_local_self and wants_propagated:
            msg = "Propagated delivery is not available for messages to yourself."
            raise ValueError(msg)

        destination_identity = await asyncio.to_thread(
            self.app.recall_identity,
            destination_hash,
        )
        if destination_identity is None and is_local_self and ctx.identity:
            destination_identity = ctx.identity
        if destination_identity is None:
            msg = (
                "Could not recall destination identity. "
                "Wait for an announce from this peer, then try again."
            )
            raise LookupError(msg)

        delivery_hash_bytes = reticulum_pathfinding.lxmf_delivery_hash_bytes(
            destination_identity,
            destination_hash_bytes,
        )

        # Telemetry payloads are ephemeral. Falling back to propagation burns a
        # stamp PoW round on every failed opportunistic send (the tracking loop
        # fires once a minute) and only ever delivers stale location pings.
        is_telemetry_payload = telemetry_data is not None or any(
            isinstance(command, dict) and SidebandCommands.TELEMETRY_REQUEST in command
            for command in (commands or [])
        )

        # Direct/opportunistic need a live peer path. Propagated needs a path to
        # the preferred propagation node (not the peer).
        prop_node_bytes = None
        if is_local_self:
            path_outcome = reticulum_pathfinding.OutboundPathOutcome(
                True,
                "local_self",
                False,
            )
        elif wants_propagated:
            router = ctx.message_router
            with contextlib.suppress(Exception):
                prop_node_bytes = (
                    router.get_outbound_propagation_node() if router else None
                )
            if (
                not isinstance(prop_node_bytes, (bytes, bytearray))
                or not prop_node_bytes
            ):
                msg = (
                    "No preferred propagation node configured. "
                    "Set one in Settings or Propagation Nodes, then try again."
                )
                raise ValueError(msg)
            prop_node_bytes = bytes(prop_node_bytes)
            local_propagation_destination = getattr(
                router,
                "propagation_destination",
                None,
            )
            local_propagation_hash = getattr(
                local_propagation_destination,
                "hash",
                None,
            )
            if (
                isinstance(local_propagation_hash, (bytes, bytearray))
                and bytes(local_propagation_hash) == prop_node_bytes
            ):
                path_outcome = reticulum_pathfinding.OutboundPathOutcome(
                    True,
                    "local_propagation_node",
                    False,
                )
            else:
                path_outcome = await self.app._await_transport_path(prop_node_bytes)
        else:
            # Reticulum keeps a live path table, and entries expire when peers move or links drop.
            # We cannot replay "old" paths from the app layer. Transport.request_path refreshes discovery.
            # Wait on lxmf.delivery, not an identity hash or some other aspect dest.
            path_outcome = await self.app._await_transport_path(delivery_hash_bytes)

        # A pathless direct or opportunistic send would otherwise die here even
        # though a reachable propagation node could store and forward the
        # message. When the operator opted into propagation fallback, retry
        # the path wait against the outbound propagation node instead.
        if (
            not is_local_self
            and not wants_propagated
            and not path_outcome.path_available
            and not is_telemetry_payload
            and bool(ctx.config.auto_send_failed_messages_to_propagation_node.get())
        ):
            router = ctx.message_router
            candidate_prop = router.get_outbound_propagation_node() if router else None
            if (
                isinstance(candidate_prop, (bytes, bytearray))
                and len(candidate_prop) > 0
            ):
                candidate_prop_bytes = bytes(candidate_prop)
                local_propagation_destination = getattr(
                    router,
                    "propagation_destination",
                    None,
                )
                local_propagation_hash = getattr(
                    local_propagation_destination,
                    "hash",
                    None,
                )
                if (
                    isinstance(local_propagation_hash, (bytes, bytearray))
                    and bytes(local_propagation_hash) == candidate_prop_bytes
                ):
                    prop_outcome = reticulum_pathfinding.OutboundPathOutcome(
                        True,
                        "local_propagation_node",
                        False,
                    )
                else:
                    prop_outcome = await self.app._await_transport_path(
                        candidate_prop_bytes,
                    )
                if prop_outcome.path_available:
                    wants_propagated = True
                    prop_node_bytes = candidate_prop_bytes
                    path_outcome = prop_outcome

        # Pathless sends are reported to the caller as a timeout, but the
        # message still gets built below so it can be persisted as failed and
        # picked up by announce-triggered auto-resend or a manual resend once
        # a path appears. Only raising here would drop the send silently.

        # create destination for recipients lxmf delivery address
        lxmf_destination = RNS.Destination(
            destination_identity,
            RNS.Destination.OUT,
            RNS.Destination.SINGLE,
            "lxmf",
            "delivery",
        )

        # determine how the user wants to send the message
        desired_delivery_method = None
        if delivery_method == "direct":
            desired_delivery_method = LXMF.LXMessage.DIRECT
        elif delivery_method == "opportunistic":
            desired_delivery_method = LXMF.LXMessage.OPPORTUNISTIC
        elif delivery_method == "propagated":
            desired_delivery_method = LXMF.LXMessage.PROPAGATED

        # determine how to send the message if the user didn't provide a method
        if desired_delivery_method is None:
            # send messages over a direct link by default
            desired_delivery_method = LXMF.LXMessage.DIRECT
            if (
                not ctx.message_router.delivery_link_available(delivery_hash_bytes)
                and RNS.Identity.current_ratchet_id(delivery_hash_bytes) is not None
            ):
                # since there's no link established to the destination, it's faster to send opportunistically
                # this is because it takes several packets to establish a link, and then we still have to send the message over it
                # oppotunistic mode will send the message in a single packet (if the message is small enough, otherwise it falls back to a direct link)
                # we will only do this if an encryption ratchet is available, so single packet delivery is more secure
                desired_delivery_method = LXMF.LXMessage.OPPORTUNISTIC

        if wants_propagated:
            # Explicit propagated sends already resolve here. This override
            # covers the pathless direct/opportunistic propagation fallback.
            desired_delivery_method = LXMF.LXMessage.PROPAGATED

        # determine which identity to send from
        source_destination = ctx.local_lxmf_destination
        if sender_identity_hash is not None:
            if (
                ctx.forwarding_manager
                and sender_identity_hash
                in ctx.forwarding_manager.forwarding_destinations
            ):
                source_destination = ctx.forwarding_manager.forwarding_destinations[
                    sender_identity_hash
                ]
            else:
                print(
                    f"Warning: requested sender identity {sender_identity_hash} not found, using default.",
                )

        # create lxmf message
        lxmf_message = LXMF.LXMessage(
            lxmf_destination,
            source_destination,
            content,
            title=title,
            desired_method=desired_delivery_method,
        )
        # Resends pin the original timestamp so the wire payload hashes
        # identically to the first attempt and dedupes downstream instead
        # of arriving as a copy stamped at retry time.
        if isinstance(timestamp, (int, float)) and timestamp > 0:
            lxmf_message.timestamp = float(timestamp)
        lxmf_message.try_propagation_on_fail = (
            False
            if is_telemetry_payload
            else ctx.config.auto_send_failed_messages_to_propagation_node.get()
        )

        lxmf_message.fields = {}

        if not is_reaction_only:
            lxmf_message.fields[LXMF.FIELD_RENDERER] = LXMF.RENDERER_MARKDOWN

        if self.app._is_contact(destination_hash, context=ctx) and not is_reaction_only:
            lxmf_message.include_ticket = True

        # add file attachments field
        if file_attachments_field is not None:
            # create array of [[file_name, file_bytes], [file_name, file_bytes], ...]
            file_attachments = [
                [file_attachment.file_name, file_attachment.file_bytes]
                for file_attachment in file_attachments_field.file_attachments
            ]

            # set field attachments field
            lxmf_message.fields[LXMF.FIELD_FILE_ATTACHMENTS] = file_attachments

        # add image field
        if image_field is not None:
            lxmf_message.fields[LXMF.FIELD_IMAGE] = [
                image_field.image_type,
                image_field.image_bytes,
            ]

        # add audio field
        if audio_field is not None:
            audio_bytes = audio_field.audio_bytes
            if audio_field.audio_mode == LXMF.AM_OPUS_OGG:
                audio_bytes = self.app._convert_webm_opus_to_ogg(audio_bytes)
            lxmf_message.fields[LXMF.FIELD_AUDIO] = [
                audio_field.audio_mode,
                audio_bytes,
            ]

        # add telemetry field
        if telemetry_data is not None:
            lxmf_message.fields[LXMF.FIELD_TELEMETRY] = telemetry_data

        # add commands field
        if commands is not None:
            lxmf_message.fields[LXMF.FIELD_COMMANDS] = commands

        if reply_to_hash is not None:
            lxmf_message.fields[FIELD_REPLY_TO] = bytes.fromhex(reply_to_hash)
        if reply_quoted_content is not None and reply_quoted_content:
            lxmf_message.fields[FIELD_REPLY_QUOTE] = reply_quoted_content.encode(
                "utf-8",
            )

        if reaction_to_hash is not None and reaction_emoji is not None:
            lxmf_message.fields[FIELD_REACTION] = build_lxmf_reaction_field(
                reaction_to_hash,
                reaction_emoji,
            )
        elif app_extensions is not None:
            lxmf_message.fields[LXMF_APP_EXTENSIONS_FIELD] = app_extensions

        # add icon appearance if configured and not already sent to this destination
        current_icon_hash = self.app.get_current_icon_hash()
        if current_icon_hash is not None and not is_reaction_only:
            last_sent_icon_hash = self.app.database.misc.get_last_sent_icon_hash(
                destination_hash,
            )

            if last_sent_icon_hash != current_icon_hash:
                lxmf_user_icon_name = self.app.config.lxmf_user_icon_name.get()
                lxmf_user_icon_foreground_colour = (
                    self.app.config.lxmf_user_icon_foreground_colour.get()
                )
                lxmf_user_icon_background_colour = (
                    self.app.config.lxmf_user_icon_background_colour.get()
                )

                lxmf_message.fields[LXMF.FIELD_ICON_APPEARANCE] = [
                    lxmf_user_icon_name,
                    ColourUtils.hex_colour_to_byte_array(
                        lxmf_user_icon_foreground_colour,
                    ),
                    ColourUtils.hex_colour_to_byte_array(
                        lxmf_user_icon_background_colour,
                    ),
                ]

                # update last sent icon hash for this destination
                ctx.database.misc.update_last_sent_icon_hash(
                    destination_hash,
                    current_icon_hash,
                )

        if is_local_self:
            lxmf_message.pack()
            lxmf_message.state = LXMF.LXMessage.DELIVERED
            lxmf_message.progress = 1.0
            local_peer = ctx.local_lxmf_destination.hexhash
            if not no_display:
                self.app.db_upsert_lxmf_message(
                    lxmf_message,
                    context=ctx,
                    path_finding_measure=reticulum_pathfinding.format_outbound_path_finding_measure(
                        path_outcome,
                    ),
                    path_row_hash_hex=local_peer,
                    state_override="delivered",
                    method_override="local",
                )
                ws_payload = convert_lxmf_message_to_dict(
                    lxmf_message,
                    include_attachments=False,
                    reticulum=getattr(self.app, "reticulum", None),
                    message_router=ctx.message_router,
                )
                ws_payload["state"] = "delivered"
                ws_payload["method"] = "local"
                ws_payload["progress"] = 100.0
                await self.app.websocket_broadcast(
                    {
                        "type": "lxmf_message_created",
                        "lxmf_message": ws_payload,
                    },
                )
            return lxmf_message

        if not path_outcome.path_available:
            # A late path response may have landed while the message was
            # being built. Recheck before committing to the failed state.
            path_wait_target = (
                prop_node_bytes if wants_propagated else delivery_hash_bytes
            )
            if isinstance(path_wait_target, (bytes, bytearray)) and (
                RNS.Transport.has_path(bytes(path_wait_target))
            ):
                path_outcome = reticulum_pathfinding.OutboundPathOutcome(
                    True,
                    "late_path_response",
                    False,
                )

        if not path_outcome.path_available:
            # Persist the failed outbound so the announce-triggered
            # auto-resend and manual resend can deliver it once a path
            # appears, instead of dropping it at the path gate. Reaction-only
            # payloads rebuild through send_reaction and telemetry is
            # ephemeral, so neither is stored.
            if not (no_display or is_reaction_only or is_telemetry_payload):
                lxmf_message.pack()
                lxmf_message.state = LXMF.LXMessage.FAILED
                path_row_hex = None
                if wants_propagated and isinstance(
                    prop_node_bytes,
                    (bytes, bytearray),
                ):
                    path_row_hex = bytes(prop_node_bytes).hex()
                elif isinstance(delivery_hash_bytes, (bytes, bytearray)):
                    path_row_hex = delivery_hash_bytes.hex()
                self.app.db_upsert_lxmf_message(
                    lxmf_message,
                    context=ctx,
                    path_finding_measure=reticulum_pathfinding.format_outbound_path_finding_measure(
                        path_outcome,
                    ),
                    path_row_hash_hex=path_row_hex,
                    state_override="failed",
                )
                await self.app.websocket_broadcast(
                    {
                        "type": "lxmf_message_created",
                        "lxmf_message": convert_lxmf_message_to_dict(
                            lxmf_message,
                            include_attachments=False,
                            reticulum=getattr(self.app, "reticulum", None),
                            message_router=ctx.message_router,
                        ),
                    },
                )
            if wants_propagated:
                msg = (
                    "No path to preferred propagation node. "
                    "Open Propagation Nodes or Path Finder, wait for a route, then try again."
                )
            else:
                msg = (
                    "No path to destination. "
                    "Use Path Finder or wait for a route, then try again."
                )
            raise TimeoutError(msg)

        # register delivery callbacks
        lxmf_message.register_delivery_callback(
            lambda msg: self.app.on_lxmf_sending_state_updated(msg, context=ctx),
        )
        lxmf_message.register_failed_callback(
            lambda msg: self.app.on_lxmf_sending_failed(msg, context=ctx),
        )

        # determine which router to use
        router = ctx.message_router
        if (
            sender_identity_hash is not None
            and ctx.forwarding_manager
            and sender_identity_hash in ctx.forwarding_manager.forwarding_routers
        ):
            router = ctx.forwarding_manager.forwarding_routers[sender_identity_hash]

        # send lxmf message to be routed to destination
        router.handle_outbound(lxmf_message)

        # upsert lxmf message to database
        if not no_display:
            path_row_hex = None
            if path_outcome.path_available:
                if wants_propagated and isinstance(prop_node_bytes, (bytes, bytearray)):
                    path_row_hex = bytes(prop_node_bytes).hex()
                else:
                    path_row_hex = delivery_hash_bytes.hex()
            self.app.db_upsert_lxmf_message(
                lxmf_message,
                context=ctx,
                path_finding_measure=reticulum_pathfinding.format_outbound_path_finding_measure(
                    path_outcome,
                ),
                path_row_hash_hex=path_row_hex,
            )

        # tell all websocket clients that old failed message was deleted so it can remove from ui
        if not no_display:
            await self.app.websocket_broadcast(
                {
                    "type": "lxmf_message_created",
                    "lxmf_message": convert_lxmf_message_to_dict(
                        lxmf_message,
                        include_attachments=False,
                        reticulum=getattr(self.app, "reticulum", None),
                        message_router=ctx.message_router,
                    ),
                },
            )

        # handle lxmf message progress loop without blocking or awaiting
        # otherwise other incoming websocket packets will not be processed until sending is complete
        # which results in the next message not showing up until the first message is finished
        if not no_display:
            AsyncUtils.run_async(
                self.app.handle_lxmf_message_progress(lxmf_message, context=ctx),
            )

        return lxmf_message

    def on_lxmf_delivery(self, lxmf_message: LXMF.LXMessage, context=None):
        """Handle inbound LXMF delivery from Reticulum (synchronous callback)."""
        ctx = context or self.app.current_context
        if not ctx or not ctx.running or not ctx.database:
            logger.warning(
                "Dropping inbound LXMF delivery: context not ready "
                "(ctx=%s running=%s database=%s)",
                ctx is not None,
                getattr(ctx, "running", None) if ctx else None,
                ctx.database is not None if ctx else None,
            )
            return

        try:
            source_hash = lxmf_message.source_hash.hex()
            unverified_reason = getattr(lxmf_message, "unverified_reason", None)

            packed = getattr(lxmf_message, "packed", None)
            traffic_stats.get_meter().record(
                traffic_stats.COMPONENT_LXMF,
                rx=(
                    len(packed)
                    if packed
                    else len(lxmf_message.content or b"")
                    + len(lxmf_message.title or b"")
                    + 96
                ),
                peer=source_hash,
            )

            if unverified_reason == LXMF.LXMessage.SIGNATURE_INVALID:
                logger.warning("Invalid LXMF signature from %s, dropping", source_hash)
                return

            # check if source is blocked - reject immediately
            if self.app.is_destination_blocked(source_hash, context=ctx):
                print(f"Rejecting LXMF message from blocked source: {source_hash}")
                return

            # track incoming message timestamps for flood protection
            flood_owner = self.app._lxmf_flood_state_owner(ctx)
            with self.app._lxmf_flood_lock:
                flood_owner._lxmf_incoming_timestamps.append(time.time())
                flood_owner._lxmf_incoming_timestamps = prune_lxmf_incoming_timestamps(
                    flood_owner._lxmf_incoming_timestamps,
                )
            self.app._check_lxmf_flood_protection(context=ctx)

            if ctx.config.block_all_from_strangers.get() and not self.app._is_contact(
                source_hash,
                context=ctx,
            ):
                print(
                    f"Blocking entire message from stranger: {source_hash}",
                )
                return

            is_sideband_telemetry_request = False
            lxmf_fields = lxmf_fields_dict(lxmf_message)

            # FIELD_COMMANDS (9) is the LXMF-standard command slot.
            # Field 0x01 is FIELD_EMBEDDED_LXMS on the wire. Sideband also put
            # telemetry requests there historically, so only treat Sideband-shaped
            # entries as commands and leave packed embedded LXMs alone.
            commands = []
            if LXMF.FIELD_COMMANDS in lxmf_fields:
                commands.extend(
                    extract_sideband_command_entries(lxmf_fields[LXMF.FIELD_COMMANDS]),
                )
            embedded_field = getattr(LXMF, "FIELD_EMBEDDED_LXMS", 0x01)
            if embedded_field in lxmf_fields and embedded_field != LXMF.FIELD_COMMANDS:
                commands.extend(
                    extract_sideband_command_entries(lxmf_fields[embedded_field]),
                )

            if commands:
                for command in commands:
                    if (
                        (
                            isinstance(command, dict)
                            and (
                                SidebandCommands.TELEMETRY_REQUEST in command
                                or str(SidebandCommands.TELEMETRY_REQUEST) in command
                                or f"0x{SidebandCommands.TELEMETRY_REQUEST:02x}"
                                in command
                            )
                        )
                        or (
                            isinstance(command, (list, tuple))
                            and SidebandCommands.TELEMETRY_REQUEST in command
                        )
                        or command == SidebandCommands.TELEMETRY_REQUEST
                        or str(command) == str(SidebandCommands.TELEMETRY_REQUEST)
                    ):
                        is_sideband_telemetry_request = True
                    if (
                        isinstance(command, dict)
                        and SidebandCommands.PLUGIN_COMMAND in command
                        and lxmf_signature_validated(lxmf_message)
                    ):
                        plugin_command = command.get(SidebandCommands.PLUGIN_COMMAND)
                        if isinstance(plugin_command, bytes):
                            plugin_command = plugin_command.decode(
                                "utf-8",
                                errors="replace",
                            )
                        if isinstance(plugin_command, str) and plugin_command.strip():
                            if not self.app._is_contact(source_hash, context=ctx):
                                print(
                                    "Ignoring plugin command from non-contact: "
                                    f"{source_hash}",
                                )
                            else:
                                try:
                                    self.app.sideband_plugin_loader.handle_plugin_command(
                                        plugin_command,
                                        lxmf_message,
                                    )
                                except Exception as exc:
                                    print(f"Sideband plugin command failed: {exc}")

            # Respond to telemetry requests as a side effect. Do not return early:
            # spam, stranger-attachment, and drop policies must still run.
            if is_sideband_telemetry_request:
                if not ctx.config.telemetry_enabled.get():
                    print(f"Telemetry is disabled, ignoring request from {source_hash}")
                elif not lxmf_signature_validated(lxmf_message):
                    print(
                        f"Ignoring unsigned telemetry request from {source_hash}",
                    )
                else:
                    contact = ctx.database.contacts.get_contact_by_identity_hash(
                        source_hash,
                    )
                    if not contact or not contact.get("is_telemetry_trusted"):
                        print(
                            f"Telemetry request from untrusted peer {source_hash}, ignoring",
                        )
                    else:
                        lat, lon = self.app._resolve_location_for_telemetry()
                        if lat is not None and lon is not None:
                            print(f"Responding to telemetry request from {source_hash}")
                            self.app.handle_telemetry_request(source_hash)
                        else:
                            if not hasattr(self.app, "_telemetry_no_location_warned"):
                                self.app._telemetry_no_location_warned = set()
                            if (
                                source_hash
                                not in self.app._telemetry_no_location_warned
                            ):
                                if len(self.app._telemetry_no_location_warned) >= 256:
                                    self.app._telemetry_no_location_warned.clear()
                                self.app._telemetry_no_location_warned.add(source_hash)
                                print(
                                    f"Cannot respond to telemetry request from {source_hash}: No location set. "
                                    "Set manual coordinates in Settings > Location to respond.",
                                )

            # check for spam keywords
            is_spam = False
            message_title = lxmf_message.title if hasattr(lxmf_message, "title") else ""
            message_content = (
                lxmf_message.content if hasattr(lxmf_message, "content") else ""
            )
            if isinstance(message_content, bytes):
                message_content = message_content.decode("utf-8", errors="replace")
            elif message_content is None:
                message_content = ""
            elif not isinstance(message_content, str):
                message_content = ""
            if len(message_content) > MAX_INBOUND_LXMF_CONTENT_CHARS:
                message_content = message_content[:MAX_INBOUND_LXMF_CONTENT_CHARS]
                lxmf_message.content = message_content
            if isinstance(message_title, bytes):
                message_title = message_title.decode("utf-8", errors="replace")
            elif message_title is None:
                message_title = ""

            is_reaction_only = lxmf_is_reaction_only_delivery(
                lxmf_fields,
                message_title,
                message_content,
            )

            # check spam keywords (reaction+body must not skip spam)
            if not is_reaction_only and self.app.check_spam_keywords(
                message_title,
                message_content,
                context=ctx,
            ):
                is_spam = True
                print(
                    f"Marking LXMF message as spam due to keyword match: {source_hash}",
                )

            # reject attachments from blocked sources (already checked above, but double-check)
            attachments_stripped = False
            if has_attachments(lxmf_fields):
                if self.app.is_destination_blocked(source_hash, context=ctx):
                    print(
                        f"Rejecting LXMF message with attachments from blocked source: {source_hash}",
                    )
                    return
                # reject attachments from spam sources
                if is_spam:
                    print(
                        f"Rejecting LXMF message with attachments from spam source: {source_hash}",
                    )
                    return
                # strip attachments from strangers (non-contacts) if setting is enabled
                if (
                    ctx.config.block_attachments_from_strangers.get()
                    and not self.app._is_contact(source_hash, context=ctx)
                ):
                    for key in (
                        LXMF.FIELD_FILE_ATTACHMENTS,
                        LXMF.FIELD_IMAGE,
                        LXMF.FIELD_AUDIO,
                    ):
                        if key in lxmf_fields:
                            del lxmf_fields[key]
                    lxmf_message.fields = lxmf_fields
                    attachments_stripped = True
                    print(
                        f"Stripped attachments from stranger: {source_hash}",
                    )

            # upsert lxmf message to database with spam flag
            self.app.db_upsert_lxmf_message(
                lxmf_message,
                is_spam=is_spam,
                attachments_stripped=attachments_stripped,
                context=ctx,
            )
            self.app._maybe_store_path_at_send_for_lxmf(ctx, lxmf_message)

            # allow_duplicate redeliveries re-upsert idempotently above, but
            # must not re-forward or re-broadcast the same message.
            is_redelivery = self.app._lxmf_delivery_already_seen(
                ctx,
                _lxmf_hash_hex(getattr(lxmf_message, "hash", None)),
            )

            # handle forwarding
            if not is_redelivery and lxmf_signature_validated(lxmf_message):
                self.app.handle_forwarding(lxmf_message, context=ctx)

            self.app._apply_lxmf_sieve_folder_rule(
                source_hash,
                context=ctx,
                message_title=message_title,
                message_content=message_content,
            )
            self.app._apply_lxmf_sieve_banish_rule(
                source_hash,
                context=ctx,
                message_title=message_title,
                message_content=message_content,
            )
            self.app._apply_message_blocklist_banish_rule(
                source_hash,
                context=ctx,
                message_title=message_title,
                message_content=message_content,
            )

            # handle telemetry
            try:
                if lxmf_signature_validated(lxmf_message):
                    message_fields = lxmf_fields_dict(lxmf_message)

                    # Single telemetry entry
                    if LXMF.FIELD_TELEMETRY in message_fields:
                        self.app.process_incoming_telemetry(
                            source_hash,
                            message_fields[LXMF.FIELD_TELEMETRY],
                            lxmf_message,
                            context=ctx,
                        )

                    # Telemetry stream (multiple entries)
                    if (
                        hasattr(LXMF, "FIELD_TELEMETRY_STREAM")
                        and LXMF.FIELD_TELEMETRY_STREAM in message_fields
                    ):
                        stream = message_fields[LXMF.FIELD_TELEMETRY_STREAM]
                        if isinstance(stream, (list, tuple)):
                            if len(stream) > TELEMETRY_STREAM_ENTRY_CAP:
                                logger.warning(
                                    "Truncating LXMF telemetry stream from %s "
                                    "(%s entries) to %s",
                                    source_hash,
                                    len(stream),
                                    TELEMETRY_STREAM_ENTRY_CAP,
                                )
                                stream = stream[:TELEMETRY_STREAM_ENTRY_CAP]
                            sender_trusted = False
                            contact = (
                                ctx.database.contacts.get_contact_by_identity_hash(
                                    source_hash,
                                )
                            )
                            if contact and contact.get("is_telemetry_trusted"):
                                sender_trusted = True
                            # Batch the whole stream into one explicit
                            # transaction. Each process_incoming_telemetry
                            # call writes an upsert plus a trim and a
                            # tracking-counter reset, so autocommit cost a
                            # trusted stream of N entries up to 3N WAL
                            # commits. The begin/commit shape mirrors
                            # debug_logs insert_logs: when this thread is
                            # already inside a transaction we join it
                            # instead of committing a caller's unfinished
                            # work early.
                            provider = ctx.database.provider
                            already_in_transaction = provider.connection.in_transaction
                            if not already_in_transaction:
                                provider.begin()
                            try:
                                for entry in stream:
                                    if (
                                        not isinstance(entry, (list, tuple))
                                        or len(entry) < 3
                                    ):
                                        continue
                                    entry_source = normalize_lxmf_destination_hash(
                                        entry[0],
                                    )
                                    if not entry_source:
                                        continue
                                    if (
                                        entry_source != source_hash
                                        and not sender_trusted
                                    ):
                                        continue
                                    entry_timestamp = _valid_number(entry[1])
                                    if entry_timestamp is None:
                                        continue
                                    entry_data = entry[2]
                                    self.app.process_incoming_telemetry(
                                        entry_source,
                                        entry_data,
                                        lxmf_message,
                                        timestamp_override=int(entry_timestamp),
                                        context=ctx,
                                    )
                                if not already_in_transaction:
                                    provider.commit()
                            except Exception:
                                if not already_in_transaction:
                                    provider.rollback()
                                raise
            except Exception:
                msg_hash = getattr(lxmf_message, "hash", None)
                logger.exception(
                    "Failed to handle telemetry in LXMF message %s from %s",
                    msg_hash.hex() if isinstance(msg_hash, bytes) else msg_hash,
                    source_hash,
                )

            # update lxmf user icon if icon appearance field is available
            try:
                if lxmf_signature_validated(lxmf_message):
                    message_fields = lxmf_fields_dict(lxmf_message)
                    icon_appearance = parse_lxmf_icon_appearance(
                        message_fields.get(LXMF.FIELD_ICON_APPEARANCE),
                    )
                    if icon_appearance:
                        icon_name, foreground_colour, background_colour = (
                            icon_appearance
                        )

                        local_hash = (
                            ctx.local_lxmf_destination.hexhash
                            if ctx.local_lxmf_destination
                            else None
                        )
                        source_hash = lxmf_message.source_hash.hex()

                        # ignore our own icon and empty payloads to avoid overwriting peers with our appearance
                        if (
                            source_hash and local_hash and source_hash == local_hash
                        ) or (
                            not icon_name
                            or not foreground_colour
                            or not background_colour
                        ):
                            pass
                        else:
                            local_icon_name = ctx.config.lxmf_user_icon_name.get()
                            local_icon_fg = (
                                ctx.config.lxmf_user_icon_foreground_colour.get()
                            )
                            local_icon_bg = (
                                ctx.config.lxmf_user_icon_background_colour.get()
                            )

                            # if incoming icon matches our own, skip storing and clear any mistaken stored copy
                            # for now, but this will need to be updated later if two users do have the same icon
                            if (
                                local_icon_name
                                and local_icon_fg
                                and local_icon_bg
                                and icon_name == local_icon_name
                                and foreground_colour == local_icon_fg
                                and background_colour == local_icon_bg
                            ):
                                ctx.database.misc.delete_user_icon(source_hash)
                            else:
                                self.app.update_lxmf_user_icon(
                                    source_hash,
                                    icon_name,
                                    foreground_colour,
                                    background_colour,
                                    context=ctx,
                                )
            except Exception:
                logger.exception(
                    "failed to update lxmf user icon from lxmf message from %s",
                    source_hash,
                )

            sender_name = ctx.database.announces.get_custom_display_name(source_hash)
            if not sender_name:
                announce = ctx.database.announces.get_announce_by_hash(source_hash)
                if announce and announce["app_data"]:
                    sender_name = parse_lxmf_display_name(
                        app_data_base64=announce["app_data"],
                        default_value=None,
                    )

            if not sender_name:
                sender_name = source_hash[:8]

            msg_dict = convert_lxmf_message_to_dict(
                lxmf_message,
                include_attachments=False,
                reticulum=getattr(self.app, "reticulum", None),
            )
            self.app._merge_stored_path_fields_from_db(
                ctx,
                _lxmf_hash_hex(getattr(lxmf_message, "hash", None)),
                msg_dict,
            )

            suppress_notifications = self.app._lxmf_sieve_suppresses_notifications(
                source_hash,
                context=ctx,
                message_title=message_title,
                message_content=message_content,
            )

            if not is_redelivery:
                AsyncUtils.run_async(
                    self.app.websocket_broadcast(
                        {
                            "type": "lxmf.delivery",
                            "remote_identity_name": sender_name,
                            "lxmf_message": msg_dict,
                            "sieve_suppress_notifications": suppress_notifications,
                        },
                    ),
                )

        except Exception:
            msg_hash = getattr(lxmf_message, "hash", None)
            logger.exception(
                "lxmf_delivery error for message %s",
                msg_hash.hex() if isinstance(msg_hash, bytes) else msg_hash,
            )
