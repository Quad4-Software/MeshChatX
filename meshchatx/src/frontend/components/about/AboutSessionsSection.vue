<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Active sessions -->
    <div class="about-section">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
            <div class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] flex items-center gap-2">
                <MaterialDesignIcon icon-name="monitor-multiple" class="size-3.5" />
                {{ $t("about.active_sessions") }}
            </div>
            <span class="text-[11px] font-black uppercase tracking-wider text-sem-fg-muted">
                {{ $t("about.active_sessions_count", { count: activeSessionCount }) }}
            </span>
        </div>
        <p class="text-[11px] leading-relaxed text-sem-fg-muted mb-4">
            {{ $t("about.active_sessions_description") }}
        </p>
        <div v-if="!activeSessions.length" class="text-sm text-sem-fg-muted">
            {{ $t("about.active_sessions_empty") }}
        </div>
        <ul v-else class="space-y-3 list-none">
            <li
                v-for="session in activeSessions"
                :key="session.id"
                class="rounded-xl border border-sem-border bg-sem-surface-muted/70 dark:bg-sem-surface p-3 min-w-0"
            >
                <div class="grid gap-2 text-[11px] sm:grid-cols-2">
                    <div class="min-w-0">
                        <div class="text-[10px] font-black uppercase tracking-wider text-sem-fg-muted mb-1">
                            {{ $t("about.active_session_ip") }}
                        </div>
                        <div class="font-mono text-sem-fg break-all">
                            {{ session.ip || "unknown" }}
                        </div>
                    </div>
                    <div class="min-w-0">
                        <div class="text-[10px] font-black uppercase tracking-wider text-sem-fg-muted mb-1">
                            {{ $t("about.active_session_connected") }}
                        </div>
                        <div class="text-sem-fg">
                            {{ formatSessionConnectedAt(session.connected_at) }}
                        </div>
                    </div>
                    <div class="min-w-0 sm:col-span-2">
                        <div class="text-[10px] font-black uppercase tracking-wider text-sem-fg-muted mb-1">
                            {{ $t("about.active_session_user_agent") }}
                        </div>
                        <div class="font-mono text-sem-fg-secondary break-all">
                            {{ session.user_agent || "unknown" }}
                        </div>
                    </div>
                </div>
            </li>
        </ul>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    activeSessionCount: {
        type: Number,
        required: true,
    },
    activeSessions: {
        type: Array,
        required: true,
    },
    formatSessionConnectedAt: {
        type: Function,
        required: true,
    },
});
</script>
