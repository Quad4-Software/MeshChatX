<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="radar"
            :title="$t('rnprobe.title')"
            :description="$t('tools.rnprobe.description')"
            :eyebrow="$t('rnprobe.network_diagnostics')"
            accent="purple"
        />
        <div
            class="flex-1 overflow-y-auto w-full px-4 md:px-5 lg:px-8 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="w-full max-w-4xl mx-auto">
                <div class="fused-panel">
                    <div class="fused-section space-y-5">
                        <div class="grid lg:grid-cols-2 gap-4">
                            <div>
                                <label class="glass-label">{{ $t("rnprobe.destination_hash") }}</label>
                                <input
                                    v-model="destinationHash"
                                    type="text"
                                    placeholder="e.g. 7b746057a7294469799cd8d7d429676a"
                                    class="input-field font-mono"
                                />
                            </div>
                            <div>
                                <label class="glass-label">{{ $t("rnprobe.full_destination_name") }}</label>
                                <input
                                    v-model="fullName"
                                    type="text"
                                    placeholder="e.g. lxmf.delivery"
                                    class="input-field"
                                />
                            </div>
                        </div>

                        <div class="grid lg:grid-cols-3 gap-4">
                            <div>
                                <label class="glass-label">{{ $t("rnprobe.probe_size_bytes") }}</label>
                                <input v-model="probeSize" type="number" min="1" max="1024" class="input-field" />
                            </div>
                            <div>
                                <label class="glass-label">{{ $t("rnprobe.number_of_probes") }}</label>
                                <input v-model="probes" type="number" min="1" max="50" class="input-field" />
                            </div>
                            <div>
                                <label class="glass-label">{{ $t("rnprobe.wait_between_probes") }}</label>
                                <input v-model="wait" type="number" min="0" step="0.1" class="input-field" />
                            </div>
                        </div>

                        <div class="flex gap-2">
                            <button
                                v-if="!isRunning"
                                type="button"
                                class="primary-chip px-4 py-2 text-sm"
                                @click="startProbe"
                            >
                                <MaterialDesignIcon icon-name="radar" class="w-4 h-4" />
                                {{ $t("rnprobe.start_probe") }}
                            </button>
                            <button
                                v-else
                                type="button"
                                class="secondary-chip px-4 py-2 text-sm text-sem-danger border-sem-danger dark:border-sem-danger/50"
                                @click="stopProbe"
                            >
                                <MaterialDesignIcon icon-name="stop" class="w-4 h-4" />
                                {{ $t("rnprobe.stop") }}
                            </button>
                            <button type="button" class="secondary-chip px-4 py-2 text-sm" @click="clearResults">
                                <MaterialDesignIcon icon-name="broom" class="w-4 h-4" />
                                {{ $t("rnprobe.clear_results") }}
                            </button>
                        </div>

                        <div v-if="summary" class="p-3 rounded-lg bg-sem-surface-muted text-sem-info">
                            <div class="font-semibold">{{ $t("rnprobe.summary") }}:</div>
                            <div class="text-sm mt-1">
                                {{ $t("rnprobe.sent") }}: {{ summary.sent }}, {{ $t("rnprobe.delivered") }}:
                                {{ summary.delivered }}, {{ $t("rnprobe.timeouts") }}: {{ summary.timeouts }},
                                {{ $t("rnprobe.failed") }}:
                                {{ summary.failed }}
                            </div>
                        </div>
                    </div>

                    <div class="fused-section flex flex-col min-h-[320px] space-y-3">
                        <div class="flex items-center justify-between gap-4">
                            <div>
                                <div class="text-sm font-semibold text-sem-fg">
                                    {{ $t("rnprobe.probe_results") }}
                                </div>
                                <div class="text-xs text-sem-fg-muted">
                                    {{ $t("rnprobe.probe_responses_realtime") }}
                                </div>
                            </div>
                        </div>

                        <div
                            class="flex-1 overflow-y-auto rounded-2xl bg-black/80 text-sem-success font-mono text-xs p-3 space-y-2 shadow-inner border border-sem-border"
                        >
                            <div v-if="results.length === 0" class="text-emerald-500/80">
                                {{ $t("rnprobe.no_probes_yet") }}
                            </div>
                            <div v-for="(result, index) in results" :key="index" class="space-y-1">
                                <div class="flex items-center gap-2">
                                    <span class="text-sem-success">{{
                                        $t("rnprobe.probe_number", { number: result.probe_number })
                                    }}</span>
                                    <span class="text-sem-fg-muted">({{ result.size }} {{ $t("rnprobe.bytes") }})</span>
                                    <span class="text-sem-fg-muted">-&gt;</span>
                                    <span class="text-sem-success">{{ result.destination }}</span>
                                </div>
                                <div v-if="result.via || result.interface" class="text-sem-fg-muted ml-4">
                                    {{ result.via }}{{ result.interface }}
                                </div>
                                <div v-if="result.status === 'delivered'" class="text-sem-success ml-4 space-y-1">
                                    <div>{{ $t("rnprobe.summary") }}: {{ $t("rnprobe.delivered") }}</div>
                                    <div>{{ $t("rnprobe.hops") }}: {{ result.hops }}</div>
                                    <div>{{ $t("rnprobe.rtt") }}: {{ result.rtt_string }}</div>
                                    <div v-if="result.reception_stats" class="space-x-2">
                                        <span v-if="result.reception_stats.rssi"
                                            >{{ $t("rnprobe.rssi") }}: {{ result.reception_stats.rssi }} dBm</span
                                        >
                                        <span v-if="result.reception_stats.snr"
                                            >{{ $t("rnprobe.snr") }}: {{ result.reception_stats.snr }} dB</span
                                        >
                                        <span v-if="result.reception_stats.quality"
                                            >{{ $t("rnprobe.quality") }}: {{ result.reception_stats.quality }}%</span
                                        >
                                    </div>
                                </div>
                                <div v-else-if="result.status === 'timeout'" class="text-sem-warning ml-4">
                                    {{ $t("rnprobe.summary") }}: {{ $t("rnprobe.timeout") }}
                                </div>
                                <div v-else class="text-sem-danger ml-4">
                                    {{ $t("rnprobe.summary") }}: {{ $t("rnprobe.failed") }}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import DialogUtils from "../../js/DialogUtils";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import * as rnprobeApi from "../../js/api/rnprobe.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import { EMITTER_EVENTS } from "../../js/constants";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "RNProbePage" });

const t = useTranslateUi();
const isRunning = ref(false);
const destinationHash = ref<string | null>(null);
const fullName = ref("lxmf.delivery");
const probeSize = ref(16);
const probes = ref(1);
const wait = ref(0);
const results = ref<any[]>([]);
const summary = ref<Record<string, number> | null>(null);
const abortController = ref<AbortController | null>(null);

async function startProbe() {
    if (isRunning.value) {
        return;
    }

    if (!destinationHash.value || destinationHash.value.length !== 32) {
        DialogUtils.alert(t("rnprobe.invalid_hash"));
        return;
    }

    if (!fullName.value) {
        DialogUtils.alert(t("rnprobe.provide_full_name"));
        return;
    }

    isRunning.value = true;
    abortController.value = new AbortController();
    results.value = [];
    summary.value = null;

    try {
        const response = await rnprobeApi.postRnprobe(
            {
                destination_hash: destinationHash.value,
                full_name: fullName.value,
                size: probeSize.value,
                probes: probes.value,
                wait: wait.value,
            },
            {
                signal: abortController.value.signal,
            }
        );

        results.value = response.data.results || [];
        summary.value = {
            sent: response.data.sent || 0,
            delivered: response.data.delivered || 0,
            timeouts: response.data.timeouts || 0,
            failed: response.data.failed || 0,
        };
    } catch (e) {
        if (!window.api.isCancel?.(e)) {
            console.error(e);
            DialogUtils.alert(e.response?.data?.message || t("rnprobe.failed_to_probe"));
        }
    } finally {
        isRunning.value = false;
    }
}

function stopProbe() {
    isRunning.value = false;
    if (abortController.value) {
        abortController.value.abort();
    }
}

function clearResults() {
    results.value = [];
    summary.value = null;
}

onMounted(() => {
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

onBeforeUnmount(() => {
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    stopProbe();
});

function onIdentitySwitched() {
    stopProbe();
    destinationHash.value = null;
    results.value = [];
    summary.value = null;
}

defineExpose({
    isRunning,
    destinationHash,
    fullName,
    probeSize,
    probes,
    wait,
    results,
    summary,
    startProbe,
    stopProbe,
    clearResults,
});
</script>
