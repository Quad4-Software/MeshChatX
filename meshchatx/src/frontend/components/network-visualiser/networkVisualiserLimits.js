// SPDX-License-Identifier: 0BSD

/* Skip event-loop yields when the path table is small enough for one paint. */
export const VIZ_SYNC_PATH_THRESHOLD = 180;

/*
 * Straight edges ({ enabled: false } object, never the boolean false). Boolean
 * smooth breaks vis-network 9.x on later setOptions(). "continuous" curves
 * recompute every drag frame and are too heavy once the graph is large.
 */
export const VIZ_EDGE_SMOOTH = { enabled: false };
