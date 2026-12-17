<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Raw Message Modal -->
    <Transition
        enter-active-class="transition ease-out duration-200"
        enter-from-class="opacity-0 scale-95"
        enter-to-class="opacity-100 scale-100"
        leave-active-class="transition ease-in duration-150"
        leave-from-class="opacity-100 scale-100"
        leave-to-class="opacity-0 scale-95"
    >
        <div
            v-if="isRawMessageModalOpen"
            class="fixed inset-0 z-150 flex items-center justify-center p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/60 backdrop-blur-xs"
            @click.self="isRawMessageModalOpen = false"
        >
            <div
                class="w-full max-w-2xl bg-sem-surface rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[min(90dvh,48rem)]"
            >
                <div class="px-6 py-4 border-b border-sem-border flex items-center justify-between shrink-0">
                    <h3 class="text-lg font-bold text-sem-fg">Raw LXMF Message</h3>
                    <button
                        type="button"
                        class="text-sem-fg-muted hover:text-sem-fg-muted transition-colors"
                        @click="isRawMessageModalOpen = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-6" />
                    </button>
                </div>
                <div class="p-0 overflow-y-auto bg-sem-surface-muted dark:bg-sem-canvas grow">
                    <div class="p-6 space-y-6">
                        <!-- header / status info -->
                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Message ID</label
                                >
                                <div class="text-sm font-mono text-sem-fg">
                                    {{ rawMessageData.id }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >State</label
                                >
                                <div class="flex items-center gap-2">
                                    <span
                                        class="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset"
                                        :class="
                                            rawMessageData.state === 'delivered'
                                                ? 'bg-sem-success/15 text-sem-success ring-green-600/20 dark:bg-sem-success/15 dark:text-sem-success'
                                                : 'bg-sem-info/5 text-sem-info ring-sem-info/10 dark:bg-sem-info/15'
                                        "
                                    >
                                        {{ rawMessageData.state }}
                                    </span>
                                    <span v-if="rawMessageData.is_incoming" class="text-[10px] text-sem-fg-muted"
                                        >Incoming</span
                                    >
                                    <span v-else class="text-[10px] text-sem-fg-muted">Outbound</span>
                                </div>
                            </div>
                        </div>

                        <div class="space-y-1">
                            <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                >Message Hash</label
                            >
                            <div
                                class="text-sm font-mono break-all text-sem-fg bg-sem-surface p-2 rounded-sm border border-sem-border"
                            >
                                {{ rawMessageData.hash }}
                            </div>
                        </div>

                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Source Hash</label
                                >
                                <div class="text-xs font-mono break-all text-sem-fg">
                                    {{ rawMessageData.source_hash }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Destination Hash</label
                                >
                                <div class="text-xs font-mono break-all text-sem-fg">
                                    {{ rawMessageData.destination_hash }}
                                </div>
                            </div>
                        </div>

                        <div v-if="rawMessageHasStoredPath" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted">{{
                                    $t("messages.raw_path_interface_at_send")
                                }}</label>
                                <div class="text-sm text-sem-fg wrap-break-word">
                                    {{
                                        rawMessageData.path_interface_at_send != null &&
                                        rawMessageData.path_interface_at_send !== ""
                                            ? rawMessageData.path_interface_at_send
                                            : $t("messages.raw_path_value_unknown")
                                    }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted">{{
                                    $t("messages.raw_path_hops_at_send")
                                }}</label>
                                <div class="text-sm text-sem-fg">
                                    {{
                                        rawMessageData.path_hops_at_send != null
                                            ? rawMessageData.path_hops_at_send
                                            : $t("messages.raw_path_value_unknown")
                                    }}
                                </div>
                            </div>
                        </div>

                        <div
                            v-if="rawMessageData.path_finding_measure || rawMessageData.path_row_hash_hex"
                            class="grid grid-cols-1 sm:grid-cols-2 gap-4"
                        >
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted">{{
                                    $t("messages.raw_path_finding_measure")
                                }}</label>
                                <div class="text-sm font-mono text-sem-fg wrap-break-word">
                                    {{ rawMessageData.path_finding_measure || $t("messages.raw_path_value_unknown") }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted">{{
                                    $t("messages.raw_path_row_hash_rnpath")
                                }}</label>
                                <div class="flex flex-wrap items-center gap-2">
                                    <div class="text-xs font-mono break-all text-sem-fg">
                                        {{ rawMessageData.path_row_hash_hex || $t("messages.raw_path_value_unknown") }}
                                    </div>
                                    <button
                                        v-if="rawMessageData.path_row_hash_hex"
                                        type="button"
                                        class="text-xs text-sem-accent hover:underline shrink-0"
                                        @click="copyHash(rawMessageData.path_row_hash_hex)"
                                    >
                                        {{ $t("messages.copy_hash") }}
                                    </button>
                                </div>
                                <div class="text-[10px] text-sem-fg-muted">
                                    {{ $t("messages.raw_path_row_hash_rnpath_hint") }}
                                </div>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Method</label
                                >
                                <div class="text-sm text-sem-fg capitalize">
                                    {{ rawMessageData.method }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >RSSI</label
                                >
                                <div class="text-sm text-sem-fg">
                                    {{ rawMessageData.rssi || "N/A" }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >SNR</label
                                >
                                <div class="text-sm text-sem-fg">
                                    {{ rawMessageData.snr || "N/A" }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Attempts</label
                                >
                                <div class="text-sm text-sem-fg">
                                    {{ rawMessageData.delivery_attempts }}
                                </div>
                            </div>
                        </div>

                        <div class="space-y-1">
                            <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                >Content / App Data</label
                            >
                            <div
                                v-if="!isRawMessageBodyOversized"
                                class="text-xs font-mono bg-sem-surface p-3 rounded-sm border border-sem-border whitespace-pre-wrap break-all text-sem-fg text-sem-fg-muted"
                            >
                                {{ rawMessageData.content }}
                            </div>
                            <div v-else class="rounded-lg border border-sem-warning/20 bg-sem-warning/5 p-3 space-y-2">
                                <p class="text-xs text-sem-warning leading-relaxed">
                                    {{
                                        $t("messages.oversized_body_notice", {
                                            count: rawMessageBodyCharCount,
                                        })
                                    }}
                                </p>
                                <button
                                    type="button"
                                    class="inline-flex items-center gap-2 rounded-lg bg-sem-action-warning hover:bg-sem-action-warning-hover px-3 py-2 text-xs font-semibold text-sem-action-warning-text transition-colors"
                                    @click="copyRawMessageModalContent"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="size-4 shrink-0" />
                                    {{ $t("messages.oversized_body_copy") }}
                                </button>
                            </div>
                        </div>

                        <div v-if="rawMessageData.raw_uri" class="space-y-1">
                            <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                >Raw LXMF URI</label
                            >
                            <div
                                class="text-[10px] font-mono bg-sem-surface p-2 rounded-sm border border-sem-border break-all text-sem-fg-muted"
                            >
                                {{ rawMessageData.raw_uri }}
                            </div>
                        </div>

                        <!-- JSON fallback for full detail -->
                        <details class="group">
                            <summary
                                class="flex items-center gap-2 cursor-pointer text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted hover:text-sem-fg-muted transition-colors"
                            >
                                <MaterialDesignIcon
                                    icon-name="chevron-right"
                                    class="size-4 group-open:rotate-90 transition-transform"
                                />
                                View Full JSON Object
                            </summary>
                            <div class="mt-2 p-4 bg-black/5 dark:bg-black/20 rounded-lg overflow-x-auto">
                                <pre class="text-[10px] font-mono text-sem-fg-muted">{{
                                    rawMessageJsonPreviewPretty
                                }}</pre>
                            </div>
                        </details>
                    </div>
                </div>
                <div class="px-6 py-4 border-t border-sem-border flex justify-end shrink-0">
                    <button
                        type="button"
                        class="px-4 py-2 bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text rounded-lg text-sm font-bold transition-colors"
                        @click="isRawMessageModalOpen = false"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    </Transition>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const isRawMessageModalOpen = defineModel("isRawMessageModalOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});

defineProps({
    rawMessageData: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    rawMessageHasStoredPath: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    isRawMessageBodyOversized: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    rawMessageBodyCharCount: {
        validator: (value) => value == null || typeof value === "number",
    },
    rawMessageJsonPreviewPretty: {
        validator: (value) => value == null || typeof value === "string",
    },
    copyHash: { validator: (value) => typeof value === "function" },
    copyRawMessageModalContent: { validator: (value) => typeof value === "function" },
});
</script>
