# LXMF messaging

MeshChatX uses LXMF (LXMF Message Format) for direct and store-and-forward messaging over Reticulum. Each identity has an LXMRouter registered under aspect lxmf.delivery.

## Conversations

Open **Messages** to see your conversation list. Each row is a peer destination you have exchanged traffic with or selected from announces.

![The Messages home](../assets/guides/compose-message/01-overview-dark.webp)

On an empty Conversations page, **Show my QR** displays your LXMF address for another user to scan. The mobile Compose flow offers the same QR exchange. You can also paste a destination hash directly into the address field. The empty Announces tab includes quick actions for announcing your identity and opening interface setup when no peers are visible yet.

The Messages sidebar icon shows a red count when you have unread LXMF conversations. Opening a thread marks it read. If a new message arrives while that thread is already open, it is marked read without needing to switch away and back.

On mobile, the conversation header has a path-status badge. **Direct** means the traffic uses a direct link. A hop count means Reticulum knows a multi-hop path. **No path** means the peer is currently unreachable. Tap the badge to open Path Finder and inspect possible routes.

From a conversation you can:

- Send and receive text messages
- Attach images, audio clips, and files
- Reply with quotes and add reactions
- Organise threads into folders and pin important chats
- Run bulk operations on multiple conversations

Incoming messages arrive over the WebSocket as lxmf_message events. The UI updates without a full page reload.

![Composer with message input and actions](../assets/guides/compose-message/02-compose-dark.webp)

## Contacts and address exchange

Open **Contacts** to manage saved peers, import contacts, and add a contact manually. Contacts make it easier to start conversations and place calls without copying hashes each time.

![Contacts page with add and import controls](../assets/guides/contacts-add/01-contacts-dark.webp)

QR exchange is useful when two people are physically together. One person shows the QR code from the empty Conversations page or mobile Compose flow. The other scans it, then the first message can start without waiting for an announce to propagate.

## Attachments and rich content

The composer supports:

- **Images** via LXMF image fields
- **Audio** via LXMF audio fields
- **Files** as LXMF file attachments
- **Stickers and GIFs** when enabled in settings
- **User icons** stored as LXMF app data

Large payloads follow LXMF sizing and stamp rules configured in settings.

If an attachment download stops because the link drops or the sender goes offline, the message keeps a retry control. Retry resumes the resource transfer when a path is available again. A failed retry does not delete the message body or other attachments.

## Relay Chat

Relay Chat uses RRC hubs and rooms for group text. Direct LXMF threads still handle one-to-one conversations. Enable Relay Chat with `rrc_enabled`, then open **Relay Chat** and add a hub by hash. Rooms support short text messages, presence, and shared channels for groups using the same hub.

![Relay Chat connected to a hub and lobby](../assets/guides/relay-chat/01-relay-overview-dark.webp)

RRC text can use Micron-style colour and formatting where the hub and client support it. Hubs enforce their own limits. A hub keeps at most 256 registered rooms, a founder can register at most 16 rooms, and `/list` returns at most 256 rooms. Chat bodies must be text. Ping bodies are capped at 256 bytes and pings are rate-limited.

Relay Chat messages can use the same local translation controls as LXMF conversations.

## Propagation nodes

When a peer is not reachable directly, LXMF can store messages on propagation nodes.

MeshChatX can:

- Run a **local propagation node** on your identity
- **Sync** with remote propagation nodes you trust
- **Auto-select** a preferred propagation peer via AutoPropagationManager from local lxmf.propagation announces and RNS paths (small sync probe, remembered destination hashes, no central directory)
- **Retry** failed direct deliveries through propagation when configured

Manage nodes from the **Propagation nodes** tool or from related settings entries.

## Stamp costs and stranger protection

LXMF uses work proofs (stamps) to limit abuse. Settings let you tune:

- Outbound stamp costs for your messages
- Inbound stamp requirements for unknown senders
- **Stranger protection** options such as blocking strangers, attachments, or links from unknown peers
- **Flood protection** with rate-based inbound stamp costs

Raise inbound costs when you operate a public-facing node. Lower them on trusted private meshes.

## Filtering and blocking

- **Blocked** destinations stop traffic from specific hashes.
- **Sieve filters** drop inbound messages by pattern.
- **Message blocklist** banishes a sender when their message or name matches a phrase you saved. It stays off until you turn it on.
- **Spam reporting** helps you mark unwanted conversations.

## Paper messages

**Paper message** under **Tools** generates LXMF URIs you can share as QR codes. Another MeshChatX user can ingest the URI to receive the payload. Useful for offline handoff when no live path exists yet.

## Forwarding

ForwardingManager supports alias identities that forward messages between peers according to rules you define. Configure forwarding from the **Forwarder** tool.

## Import and export

You can import and export messages and folder structures for backup or migration. Operations go through the API and respect identity boundaries.

A single conversation can also be exported as JSON. Messages are written in order. Attachment entries include metadata such as file name, size, type, and attachment state, but not the attachment bytes. Copy large files separately if you need a complete backup.

## Local retention

**Local message auto-delete** removes old messages after a configured retention period. Tune this in settings if you operate on storage-constrained hardware.

## Messaging flow

```
Composer in UI
    |
    v
POST /api/v1/lxmf-messages/send
    |
    v
LXMRouter (identity-local)
    |
    +--> Direct path to peer destination
    |
    +--> Propagation node (when direct delivery fails or policy requires it)
    |
    v
Peer LXMF router
    |
    v
WebSocket lxmf_message event on recipient UI
```

## Tips

- Set a **display name** in settings so announces show a friendly label.
- Enable **auto-announce** so your lxmf.delivery aspect stays visible on the mesh.
- Check **Interfaces** if messages stall. No path to the peer means LXMF cannot deliver.
- Review stamp settings before joining busy public meshes.
- While a large message is downloading, the header shows **Cancel incoming**. That stops active LXMF delivery resource transfers (cancel_all_inbound / per-resource cancel). Outbound send cancel stays on each message menu.

## See also

- **Reticulum interfaces** for connectivity
- **Identities, privacy, and security** for auth and HTTPS
- Reticulum manual section on LXMF for protocol detail
