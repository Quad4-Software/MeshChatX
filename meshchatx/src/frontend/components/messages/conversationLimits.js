// SPDX-License-Identifier: 0BSD

export const SCROLL_SETTLE_MAX_PASSES = 24;
export const OPEN_CONVERSATION_SCROLL_FOLLOW_MS = 4000;
export const SEND_OVERSIZED_CONFIRM_BYTES = 1000 * 900;
// Bounds the in-memory window during deep scroll-back. Tail items are dropped
// and refetched when the user scrolls back to the newest edge.
export const MAX_CHAT_ITEMS = 2000;
