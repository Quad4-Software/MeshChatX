<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <span
        v-show="items.length > 0"
        class="inline-flex h-full items-center"
        :class="floating ? 'pointer-events-auto absolute right-2 top-2 z-30' : 'relative'"
    >
        <button
            ref="button"
            type="button"
            class="relative flex h-full w-8 min-[900px]:w-9 shrink-0 items-center justify-center rounded-lg text-sem-fg-muted transition-colors hover:bg-sem-surface/80 cursor-pointer focus-ring-inset"
            :class="buttonClass"
            :title="buttonTitle"
            :aria-label="buttonTitle"
            :aria-expanded="open ? 'true' : 'false'"
            @click="toggle"
        >
            <span class="relative inline-flex size-5 items-center justify-center">
                <svg
                    v-if="activeCount > 0"
                    class="pointer-events-none absolute inset-[-3px] size-[26px] text-sem-accent"
                    viewBox="0 0 36 36"
                    aria-hidden="true"
                >
                    <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        stroke="currentColor"
                        stroke-opacity="0.25"
                        stroke-width="3"
                    />
                    <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                        stroke-linecap="round"
                        :stroke-dasharray="ringLength"
                        :stroke-dashoffset="ringOffset"
                        transform="rotate(-90 18 18)"
                    />
                </svg>
                <MaterialDesignIcon icon-name="download" class="relative size-4 min-[900px]:size-5" />
                <span
                    v-if="activeCount > 1"
                    class="absolute -right-2 -top-1.5 min-w-4 rounded-full bg-sem-accent px-1 text-center text-[9px] font-semibold leading-4 text-white"
                >
                    {{ activeCount }}
                </span>
                <span
                    v-else-if="failedCount > 0 && activeCount === 0"
                    class="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-sem-danger"
                />
            </span>
        </button>
        <Teleport to="body">
            <div
                v-if="open"
                v-click-outside="{ handler: close, capture: true }"
                class="fixed z-50 flex max-h-[min(24rem,calc(100vh-1rem))] w-[min(22rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl border border-sem-border bg-sem-surface text-sem-fg shadow-lg"
                role="dialog"
                :aria-label="$t('nomadnet.downloads_menu')"
                :style="{ top: menuTop + 'px', right: menuRight + 'px' }"
                @keydown.escape="close"
            >
                <div class="flex items-center justify-between gap-2 border-b border-sem-border px-3 py-2">
                    <div class="text-xs font-semibold uppercase tracking-wider text-sem-fg-muted">
                        {{ $t("nomadnet.downloads") }}
                    </div>
                    <button
                        v-if="finishedCount > 0"
                        type="button"
                        class="cursor-pointer text-xs text-sem-accent hover:underline"
                        @click="clearFinishedNomadDownloads"
                    >
                        {{ $t("nomadnet.download_clear_finished") }}
                    </button>
                </div>
                <div class="px-3 py-1.5 text-[11px] leading-snug text-sem-fg-muted">
                    {{ $t("nomadnet.downloads_background_hint") }}
                </div>
                <div v-if="items.length === 0" class="px-3 py-4 text-center text-xs text-sem-fg-muted">
                    {{ $t("nomadnet.downloads_empty") }}
                </div>
                <div v-else class="min-h-0 flex-1 overflow-y-auto">
                    <div v-for="item in items" :key="item.id" class="border-t border-sem-border px-3 py-2">
                        <div class="flex items-start gap-2">
                            <MaterialDesignIcon
                                :icon-name="rowIcon(item)"
                                class="mt-0.5 size-4 shrink-0"
                                :class="rowIconClass(item)"
                            />
                            <div class="min-w-0 flex-1">
                                <div class="truncate text-xs font-medium" :title="item.fileName">
                                    {{ item.fileName }}
                                </div>
                                <div class="mt-0.5 truncate text-[11px] text-sem-fg-muted">{{ rowStatus(item) }}</div>
                            </div>
                            <div class="flex shrink-0 items-center gap-1">
                                <button
                                    v-if="isActive(item)"
                                    type="button"
                                    class="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-sem-danger hover:bg-sem-danger/10"
                                    :title="$t('nomadnet.download_cancel')"
                                    @click="cancelNomadDownload(item.id)"
                                >
                                    {{ $t("common.cancel") }}
                                </button>
                                <button
                                    v-if="canRetry(item)"
                                    type="button"
                                    class="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-sem-accent hover:bg-sem-accent/10"
                                    @click="retryNomadDownload(item.id)"
                                >
                                    {{ $t("nomadnet.download_retry") }}
                                </button>
                                <button
                                    v-if="!isActive(item)"
                                    type="button"
                                    class="cursor-pointer rounded p-0.5 text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg"
                                    :title="$t('nomadnet.download_remove')"
                                    @click="dismissNomadDownload(item.id)"
                                >
                                    <MaterialDesignIcon icon-name="close" class="size-3.5" />
                                </button>
                            </div>
                        </div>
                        <div
                            v-if="isActive(item)"
                            class="mt-1.5 h-1 overflow-hidden rounded-full bg-sem-surface-muted"
                            role="progressbar"
                            :aria-valuenow="percent(item)"
                            aria-valuemin="0"
                            aria-valuemax="100"
                        >
                            <div
                                class="h-full rounded-full bg-sem-accent transition-[width] duration-300"
                                :style="{ width: percent(item) + '%' }"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </Teleport>
    </span>
</template>

<script>
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import Utils from "../../js/Utils";
import {
    nomadDownloads,
    cancelNomadDownload,
    retryNomadDownload,
    dismissNomadDownload,
    clearFinishedNomadDownloads,
    displayDownloadEta,
    formatDownloadEta,
} from "../../js/nomadnet/nomadDownloadsManager.js";

const RING_LENGTH = 2 * Math.PI * 15;

export default {
    name: "NomadDownloadsMenu",
    components: { MaterialDesignIcon },
    props: {
        buttonClass: {
            type: String,
            default: "",
        },
        floating: {
            type: Boolean,
            default: false,
        },
    },
    data() {
        return {
            open: false,
            menuTop: 36,
            menuRight: 8,
        };
    },
    computed: {
        items() {
            void nomadDownloads.now;
            return nomadDownloads.items;
        },
        menuNonce() {
            return nomadDownloads.menuNonce;
        },
        activeItems() {
            return this.items.filter((item) => this.isActive(item));
        },
        activeCount() {
            return this.activeItems.length;
        },
        failedCount() {
            return this.items.filter((item) => item.status === "failed").length;
        },
        finishedCount() {
            return this.items.filter((item) => !this.isActive(item)).length;
        },
        leadProgress() {
            if (this.activeItems.length === 0) {
                return 0;
            }
            const latest = this.activeItems.reduce((best, item) => (item.updatedAt > best.updatedAt ? item : best));
            return Math.max(0, Math.min(1, Number(latest.progress) || 0));
        },
        ringLength() {
            return RING_LENGTH;
        },
        ringOffset() {
            return RING_LENGTH * (1 - this.leadProgress);
        },
        buttonTitle() {
            if (this.activeCount > 0) {
                return this.$t("nomadnet.downloads_active_count", { count: this.activeCount });
            }
            return this.$t("nomadnet.downloads_menu");
        },
    },
    watch: {
        menuNonce(value, previous) {
            if (value !== previous && this.items.length > 0) {
                this.openMenu();
            }
        },
    },
    methods: {
        cancelNomadDownload,
        retryNomadDownload,
        dismissNomadDownload,
        clearFinishedNomadDownloads,
        isActive(item) {
            return item.status === "downloading" || item.status === "queued";
        },
        canRetry(item) {
            return item.status === "failed" || item.status === "cancelled";
        },
        percent(item) {
            return Math.max(0, Math.min(100, Math.round((Number(item.progress) || 0) * 100)));
        },
        rowIcon(item) {
            if (item.status === "failed") {
                return "alert-circle";
            }
            if (item.status === "complete") {
                return "check-circle";
            }
            if (item.status === "cancelled") {
                return "close-circle";
            }
            return "download";
        },
        rowIconClass(item) {
            if (item.status === "failed") {
                return "text-sem-danger";
            }
            if (item.status === "complete") {
                return "text-sem-success";
            }
            return "text-sem-fg-muted";
        },
        phaseLabel(phase) {
            if (phase === "finding_path") {
                return this.$t("nomadnet.load_phase_finding_path");
            }
            if (phase === "establishing_link") {
                return this.$t("nomadnet.load_phase_establishing_link");
            }
            if (phase === "requesting_page") {
                return this.$t("nomadnet.download_phase_requesting");
            }
            if (phase === "transferring") {
                return this.$t("nomadnet.download_phase_transferring");
            }
            return "";
        },
        rowStatus(item) {
            if (item.status === "failed") {
                return this.$t("nomadnet.download_failed_reason", { reason: this.failureLabel(item.failureReason) });
            }
            if (item.status === "complete") {
                return this.$t("nomadnet.download_complete");
            }
            if (item.status === "cancelled") {
                return this.$t("nomadnet.download_cancelled");
            }
            if (item.status === "queued") {
                return this.$t("nomadnet.download_status_queued");
            }
            const parts = [`${this.percent(item)}%`];
            if (item.bytesPerSecond) {
                parts.push(Utils.formatBytesPerSecond(item.bytesPerSecond));
            }
            const eta = displayDownloadEta(item, nomadDownloads.now);
            if (eta == null) {
                const phase = this.phaseLabel(item.phase);
                parts.push(phase || this.$t("nomadnet.download_time_unknown"));
            } else {
                parts.push(this.$t("nomadnet.download_time_left", { time: formatDownloadEta(eta) }));
            }
            return parts.join(" · ");
        },
        failureLabel(reason) {
            if (reason === "websocket_not_connected") {
                return this.$t("nomadnet.websocket_not_connected");
            }
            if (reason === "file_not_found") {
                return this.$t("nomadnet.download_file_not_found");
            }
            if (reason === "file_too_large") {
                return this.$t("nomadnet.download_file_too_large");
            }
            if (reason === "request_failed") {
                return this.$t("nomadnet.download_request_failed");
            }
            if (reason === "save_failed") {
                return this.$t("nomadnet.download_save_failed");
            }
            if (reason === "identity_switched") {
                return this.$t("nomadnet.download_identity_switched");
            }
            return reason || this.$t("nomadnet.download_failed");
        },
        toggle() {
            if (this.open) {
                this.close();
                return;
            }
            this.openMenu();
        },
        openMenu() {
            this.open = true;
            this.$nextTick(() => this.positionMenu());
        },
        close() {
            this.open = false;
        },
        positionMenu() {
            const button = this.$refs.button;
            if (!button || typeof button.getBoundingClientRect !== "function") {
                return;
            }
            const rect = button.getBoundingClientRect();
            this.menuTop = rect.bottom + 4;
            this.menuRight = Math.max(8, window.innerWidth - rect.right);
        },
    },
};
</script>
