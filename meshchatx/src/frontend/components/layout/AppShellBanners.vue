<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div>
        <div
            v-if="showEmergency"
            class="relative z-100 bg-sem-action-danger text-sem-action-danger-text px-4 py-2 text-center text-sm font-bold shadow-md animate-pulse"
        >
            <div class="flex items-center justify-center gap-2">
                <MaterialDesignIcon icon-name="alert-decagram" class="size-5" />
                <span>{{ emergencyLabel }}</span>
            </div>
        </div>

        <div
            v-if="showDemo"
            class="relative z-100 bg-sem-action-warning text-sem-action-warning-text px-4 py-2 text-center text-sm font-medium shadow-md border-b border-sem-warning/80"
            role="status"
        >
            {{ demoLabel }}
        </div>

        <div
            v-if="showWsDisconnected"
            class="relative z-100 bg-sem-action-danger text-sem-action-danger-text px-4 py-3 text-center text-sm font-medium shadow-md border-b border-sem-danger/80"
            role="status"
            aria-live="polite"
        >
            <p>{{ wsDisconnectedLabel }}</p>
            <div v-if="showBackendRecoveryActions" class="mt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                    type="button"
                    class="rounded-md bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25 disabled:opacity-60"
                    :disabled="backendRestarting"
                    @click="emit('restart-backend')"
                >
                    {{ restartBackendLabel }}
                </button>
                <button
                    type="button"
                    class="rounded-md bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20"
                    @click="emit('view-backend-logs')"
                >
                    {{ viewBackendLogsLabel }}
                </button>
            </div>
        </div>
        <div
            v-if="showWsReconnected"
            class="relative z-100 bg-sem-action-success text-sem-action-success-text px-4 py-2 text-center text-sm font-medium shadow-md border-b border-sem-success/80 transition-opacity duration-300"
            role="status"
            aria-live="polite"
        >
            {{ wsReconnectedLabel }}
        </div>
        <div
            v-if="showNetworkStarting"
            class="relative z-100 bg-sem-action-info text-sem-action-info-text px-4 py-2 text-center text-sm font-medium shadow-md border-b border-sem-info/80"
            role="status"
            aria-live="polite"
        >
            {{ networkStartingLabel }}
        </div>
        <div
            v-if="showLanBindNoAuth"
            class="relative z-100 bg-sem-action-warning text-sem-action-warning-text px-4 py-3 text-center text-sm font-medium shadow-md border-b border-sem-warning/80"
            role="status"
            aria-live="polite"
        >
            <p>{{ lanBindNoAuthLabel }}</p>
            <div class="mt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                    type="button"
                    class="rounded-md bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25"
                    @click="emit('open-settings')"
                >
                    {{ openSettingsLabel }}
                </button>
                <button
                    type="button"
                    class="rounded-md bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20"
                    @click="emit('dismiss-lan-bind-no-auth')"
                >
                    {{ dismissLanBindNoAuthLabel }}
                </button>
            </div>
        </div>
        <div
            v-if="showInsecureRemoteAccess"
            class="relative z-100 bg-sem-action-warning text-sem-action-warning-text px-4 py-3 text-center text-sm font-medium shadow-md border-b border-sem-warning/80"
            role="status"
            aria-live="polite"
        >
            <p>{{ insecureRemoteAccessLabel }}</p>
            <div class="mt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                    type="button"
                    class="rounded-md bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20"
                    @click="emit('dismiss-insecure-remote-access')"
                >
                    {{ dismissInsecureRemoteAccessLabel }}
                </button>
            </div>
        </div>
        <div
            v-if="showNetworkDegraded"
            class="relative z-100 bg-sem-action-warning text-sem-action-warning-text px-4 py-3 text-center text-sm font-medium shadow-md border-b border-sem-warning/80"
            role="status"
            aria-live="polite"
        >
            <p>{{ networkDegradedLabel }}</p>
            <div class="mt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                    type="button"
                    class="rounded-md bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25 disabled:opacity-60"
                    :disabled="networkRecovering"
                    @click="emit('recover-network')"
                >
                    {{ recoverNetworkLabel }}
                </button>
                <button
                    v-if="!showOpenBackups"
                    type="button"
                    class="rounded-md bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20"
                    @click="emit('open-settings')"
                >
                    {{ openSettingsLabel }}
                </button>
                <button
                    v-if="showOpenBackups"
                    type="button"
                    class="rounded-md bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25 disabled:opacity-60"
                    :disabled="autoRecovering"
                    @click="emit('auto-recover-database')"
                >
                    {{ autoRecoverLabel }}
                </button>
                <button
                    v-if="showOpenBackups"
                    type="button"
                    class="rounded-md bg-white/15 px-3 py-1 text-xs font-semibold hover:bg-white/25"
                    @click="emit('open-backups')"
                >
                    {{ openBackupsLabel }}
                </button>
                <button
                    type="button"
                    class="rounded-md bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20"
                    @click="emit('open-interfaces')"
                >
                    {{ openInterfacesLabel }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineOptions({ name: "AppShellBanners" });

withDefaults(
    defineProps<{
        showEmergency?: boolean;
        emergencyLabel?: string;
        showDemo?: boolean;
        demoLabel?: string;
        showWsDisconnected?: boolean;
        wsDisconnectedLabel?: string;
        showBackendRecoveryActions?: boolean;
        backendRestarting?: boolean;
        restartBackendLabel?: string;
        viewBackendLogsLabel?: string;
        showWsReconnected?: boolean;
        wsReconnectedLabel?: string;
        showNetworkStarting?: boolean;
        networkStartingLabel?: string;
        showLanBindNoAuth?: boolean;
        lanBindNoAuthLabel?: string;
        dismissLanBindNoAuthLabel?: string;
        showInsecureRemoteAccess?: boolean;
        insecureRemoteAccessLabel?: string;
        dismissInsecureRemoteAccessLabel?: string;
        showNetworkDegraded?: boolean;
        networkDegradedLabel?: string;
        networkRecovering?: boolean;
        recoverNetworkLabel?: string;
        openSettingsLabel?: string;
        showOpenBackups?: boolean;
        openBackupsLabel?: string;
        autoRecoverLabel?: string;
        autoRecovering?: boolean;
        openInterfacesLabel?: string;
    }>(),
    {
        showEmergency: false,
        emergencyLabel: "",
        showDemo: false,
        demoLabel: "",
        showWsDisconnected: false,
        wsDisconnectedLabel: "",
        showBackendRecoveryActions: false,
        backendRestarting: false,
        restartBackendLabel: "",
        viewBackendLogsLabel: "",
        showWsReconnected: false,
        wsReconnectedLabel: "",
        showNetworkStarting: false,
        networkStartingLabel: "",
        showLanBindNoAuth: false,
        lanBindNoAuthLabel: "",
        dismissLanBindNoAuthLabel: "",
        showInsecureRemoteAccess: false,
        insecureRemoteAccessLabel: "",
        dismissInsecureRemoteAccessLabel: "",
        showNetworkDegraded: false,
        networkDegradedLabel: "",
        networkRecovering: false,
        recoverNetworkLabel: "",
        openSettingsLabel: "",
        showOpenBackups: false,
        openBackupsLabel: "",
        autoRecoverLabel: "",
        autoRecovering: false,
        openInterfacesLabel: "",
    }
);

const emit = defineEmits<{
    "restart-backend": [];
    "view-backend-logs": [];
    "recover-network": [];
    "open-settings": [];
    "dismiss-lan-bind-no-auth": [];
    "dismiss-insecure-remote-access": [];
    "open-backups": [];
    "auto-recover-database": [];
    "open-interfaces": [];
}>();
</script>
