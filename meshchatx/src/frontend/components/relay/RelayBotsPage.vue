<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
        <div class="mx-auto w-full max-w-3xl space-y-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 class="text-lg font-semibold">{{ $t("relay_chat.bots_title") }}</h2>
                    <p class="text-sm text-sem-fg-muted">{{ $t("relay_chat.bots_subtitle") }}</p>
                </div>
                <div class="flex items-center gap-2">
                    <button
                        type="button"
                        :class="btnSecondary"
                        :title="$t('relay_chat.bots_manage_all')"
                        @click="$router.push({ name: 'bots' })"
                    >
                        <MaterialDesignIcon icon-name="cog" class="size-4" />
                        {{ $t("relay_chat.bots_manage_all") }}
                    </button>
                    <button type="button" :class="btnPrimary" @click="showCreate = !showCreate">
                        <MaterialDesignIcon icon-name="plus" class="size-4" />
                        {{ $t("relay_chat.bots_new") }}
                    </button>
                </div>
            </div>

            <!-- create form -->
            <div v-if="showCreate" class="rounded-xl border border-sem-border bg-sem-canvas p-4 space-y-3">
                <div class="grid gap-3 sm:grid-cols-2">
                    <label class="flex flex-col gap-1">
                        <span class="text-xs font-medium text-sem-fg-muted">{{ $t("bots.bot_name") }}</span>
                        <input v-model.trim="form.name" type="text" class="input-field" maxlength="48" />
                    </label>
                    <label class="flex flex-col gap-1">
                        <span class="text-xs font-medium text-sem-fg-muted">{{ $t("relay_chat.bots_form_nick") }}</span>
                        <input v-model.trim="form.nick" type="text" class="input-field" maxlength="32" />
                    </label>
                    <label class="flex flex-col gap-1 sm:col-span-2">
                        <span class="text-xs font-medium text-sem-fg-muted">{{ $t("relay_chat.bots_form_hub") }}</span>
                        <div class="flex gap-2">
                            <select v-model="form.hubPick" class="input-field min-w-0 flex-1">
                                <option value="">{{ $t("relay_chat.bots_form_hub_custom") }}</option>
                                <option v-for="h in knownHubs" :key="h.hash" :value="h.hash">
                                    {{ h.name || $t("relay_chat.bots_form_hub_custom") }} ({{ formatHash(h.hash) }})
                                </option>
                            </select>
                            <input
                                v-if="!form.hubPick"
                                v-model.trim="form.hubCustom"
                                type="text"
                                class="input-field min-w-0 flex-1 font-mono"
                                maxlength="64"
                                placeholder="<hub destination hash>"
                            />
                        </div>
                    </label>
                    <label class="flex flex-col gap-1 sm:col-span-2">
                        <span class="text-xs font-medium text-sem-fg-muted">{{
                            $t("relay_chat.bots_form_rooms")
                        }}</span>
                        <input
                            v-model.trim="form.roomsCsv"
                            type="text"
                            class="input-field"
                            placeholder="#general, #dev"
                        />
                        <span class="text-xs text-sem-fg-muted">{{ $t("relay_chat.bots_form_rooms_hint") }}</span>
                    </label>
                    <label class="flex items-center justify-between gap-2 sm:col-span-2">
                        <span class="text-sm">{{ $t("relay_chat.bots_form_mention_only") }}</span>
                        <Toggle v-model="form.mentionOnly" />
                    </label>
                    <label class="flex flex-col gap-1">
                        <span class="text-xs font-medium text-sem-fg-muted">{{
                            $t("relay_chat.bots_form_prefix")
                        }}</span>
                        <input v-model.trim="form.prefix" type="text" class="input-field" maxlength="4" />
                    </label>
                    <label class="flex flex-col gap-1">
                        <span class="text-xs font-medium text-sem-fg-muted">{{
                            $t("relay_chat.bots_form_cooldown")
                        }}</span>
                        <input v-model.number="form.rateSeconds" type="number" min="0" max="3600" class="input-field" />
                    </label>
                </div>
                <div class="flex items-center justify-end gap-2">
                    <button type="button" :class="btnSecondary" @click="resetCreate">
                        {{ $t("bots.cancel") }}
                    </button>
                    <button
                        type="button"
                        :class="btnPrimary"
                        :disabled="creating || !form.name || !effectiveHubHash"
                        @click="createBot"
                    >
                        <MaterialDesignIcon v-if="creating" icon-name="loading" class="size-4 animate-spin" />
                        {{ $t("relay_chat.bots_create") }}
                    </button>
                </div>
            </div>

            <!-- bot list -->
            <div v-if="botsLoading" class="flex justify-center py-8">
                <MaterialDesignIcon icon-name="loading" class="size-6 animate-spin text-sem-fg-muted" />
            </div>
            <div
                v-else-if="rrcBots.length === 0"
                class="flex flex-col items-center gap-2 rounded-xl border border-sem-border bg-sem-canvas p-8 text-center text-sm text-sem-fg-muted"
            >
                <MaterialDesignIcon icon-name="robot-off" class="size-10 opacity-40" />
                {{ $t("relay_chat.bots_none") }}
            </div>
            <template v-else>
                <div
                    v-for="bot in rrcBots"
                    :key="bot.id"
                    class="rounded-xl border border-sem-border bg-sem-canvas p-4 space-y-3"
                >
                    <div class="flex flex-wrap items-start justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-2">
                                <span
                                    class="size-2 shrink-0 rounded-full"
                                    :class="bot.running ? 'bg-sem-success' : 'bg-sem-fg-muted'"
                                ></span>
                                <span class="font-semibold truncate">{{ bot.name }}</span>
                                <span v-if="bot.rrc?.nick" class="text-xs text-sem-fg-muted">@{{ bot.rrc.nick }}</span>
                            </div>
                            <div class="mt-1 space-y-0.5 text-xs text-sem-fg-muted">
                                <div v-if="bot.rrc?.hub" class="font-mono truncate">
                                    {{ $t("relay_chat.bots_hub") }}: {{ formatHash(bot.rrc.hub) }}
                                </div>
                                <div v-if="bot.rrc?.rooms?.length">
                                    {{ $t("relay_chat.bots_rooms") }}:
                                    {{ bot.rrc.rooms.map((r) => "#" + r.replace(/^#/, "")).join(", ") }}
                                </div>
                                <div v-if="bot.last_error" class="text-sem-danger break-all">{{ bot.last_error }}</div>
                            </div>
                        </div>
                        <div class="flex shrink-0 items-center gap-1.5">
                            <button
                                v-if="!bot.running"
                                type="button"
                                :class="[btnSecondary, 'px-2.5! py-1.5! text-xs!']"
                                @click="startBot(bot)"
                            >
                                <MaterialDesignIcon icon-name="play" class="size-4" />
                                {{ $t("relay_chat.host_start") }}
                            </button>
                            <button
                                v-else
                                type="button"
                                :class="[btnSecondary, 'px-2.5! py-1.5! text-xs!']"
                                @click="stopBot(bot)"
                            >
                                <MaterialDesignIcon icon-name="stop" class="size-4" />
                                {{ $t("relay_chat.host_stop") }}
                            </button>
                            <button
                                type="button"
                                :class="btnIcon"
                                :title="$t('bots.delete_bot')"
                                @click="confirmDelete(bot)"
                            >
                                <MaterialDesignIcon icon-name="delete" class="size-4" />
                            </button>
                        </div>
                    </div>
                </div>
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import Toggle from "../forms/Toggle.vue";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import GlobalEmitter from "../../js/GlobalEmitter";
import { useTranslateUi } from "../../js/localeLoader.js";
import { documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";

defineOptions({ name: "RelayBotsPage" });

withDefaults(
    defineProps<{
        knownHubs?: any[];
    }>(),
    {
        knownHubs: () => [],
    }
);

const t = useTranslateUi();

const btnPrimary =
    "inline-flex items-center justify-center gap-1.5 rounded-lg bg-sem-action-primary px-3 py-2 text-sm font-semibold text-sem-action-primary-text transition hover:bg-sem-action-primary-hover disabled:opacity-50";
const btnSecondary =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-sem-border bg-sem-surface-raised px-3 py-2 text-sm font-medium text-sem-fg transition hover:bg-sem-surface-muted disabled:opacity-50";
const btnIcon =
    "inline-flex items-center justify-center rounded-lg p-2 text-sem-fg-muted transition hover:bg-sem-surface-muted hover:text-sem-fg";

const defaultForm = () => ({
    name: "",
    nick: "",
    hubPick: "",
    hubCustom: "",
    roomsCsv: "#general",
    mentionOnly: true,
    prefix: "!",
    rateSeconds: 8,
});

const botsLoading = ref(false);
const bots = ref<any[]>([]);
const creating = ref(false);
const showCreate = ref(false);
const form = reactive(defaultForm());
let pollTimer: ReturnType<typeof setInterval> | null = null;
let _botsVis = { hidden: false };
let _botsResume = { last: null };
let _botsVisibilityHandler: (() => void) | null = null;
let botsFetchSeq = 0;

function onIdentitySwitched() {
    botsFetchSeq += 1;
    bots.value = [];
    fetchBots();
}

const rrcBots = computed(() => bots.value.filter((b) => (b.template_id || b.template) === "rrc"));
const effectiveHubHash = computed(() => form.hubPick || form.hubCustom);

onMounted(() => {
    fetchBots();
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    pollTimer = setInterval(() => {
        if (documentIsHidden()) {
            return;
        }
        fetchBots({ quiet: true });
    }, 5000);
    _botsVis = { hidden: documentIsHidden() };
    _botsResume = { last: null };
    _botsVisibilityHandler = () => {
        const edge = noteVisibilityEdge(_botsVis, documentIsHidden());
        if (!edge.changed || !edge.becameVisible) {
            return;
        }
        if (!takeVisibleResume(_botsResume)) {
            return;
        }
        fetchBots({ quiet: true });
    };
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", _botsVisibilityHandler);
    }
});

onBeforeUnmount(() => {
    if (pollTimer) clearInterval(pollTimer);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    if (_botsVisibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _botsVisibilityHandler);
    }
});

function formatHash(h) {
    const s = String(h || "");
    return s.length > 20 ? `${s.slice(0, 10)}…${s.slice(-8)}` : s;
}

function parseRooms(csv) {
    return String(csv || "")
        .split(",")
        .map((r) => r.trim().replace(/^#+/, ""))
        .filter(Boolean);
}

async function fetchBots({ quiet = false } = {}) {
    const seq = ++botsFetchSeq;
    if (!quiet) botsLoading.value = true;
    try {
        const res = await window.api.get(apiPath("/bots/status"));
        if (seq !== botsFetchSeq) {
            return;
        }
        bots.value = res?.data?.status?.bots || [];
    } catch {
        if (seq !== botsFetchSeq) {
            return;
        }
        if (!quiet) bots.value = [];
    } finally {
        if (seq === botsFetchSeq) {
            botsLoading.value = false;
        }
    }
}

function resetCreate() {
    Object.assign(form, defaultForm());
    showCreate.value = false;
}

async function createBot() {
    creating.value = true;
    try {
        await window.api.post(apiPath("/bots/start"), {
            template_id: "rrc",
            name: form.name,
            rrc: {
                hub: effectiveHubHash.value,
                rooms: parseRooms(form.roomsCsv),
                nick: form.nick || form.name,
                mention_only: form.mentionOnly,
                prefix: form.prefix || "!",
                rate_seconds: Math.max(0, Math.min(3600, Number(form.rateSeconds) || 8)),
            },
        });
        ToastUtils.success(t("bots.bot_started"));
        resetCreate();
        await fetchBots({ quiet: true });
    } catch (e: any) {
        ToastUtils.error(e?.response?.data?.message || t("bots.failed_to_start"));
    } finally {
        creating.value = false;
    }
}

async function startBot(bot) {
    try {
        await window.api.post(apiPath("/bots/start"), {
            template_id: "rrc",
            bot_id: bot.id,
            name: bot.name,
        });
        ToastUtils.success(t("bots.bot_started"));
    } catch (e: any) {
        ToastUtils.error(e?.response?.data?.message || t("bots.failed_to_start"));
    }
    await fetchBots({ quiet: true });
}

async function stopBot(bot) {
    try {
        await window.api.post(apiPath("/bots/stop"), { bot_id: bot.id });
        ToastUtils.success(t("bots.bot_stopped"));
    } catch (e: any) {
        ToastUtils.error(e?.response?.data?.message || t("bots.failed_to_stop"));
    }
    await fetchBots({ quiet: true });
}

async function confirmDelete(bot) {
    const ok = await DialogUtils.confirm(t("relay_chat.bots_delete_confirm", { name: bot.name }));
    if (!ok) return;
    try {
        await window.api.post(apiPath("/bots/delete"), { bot_id: bot.id });
        ToastUtils.success(t("bots.bot_deleted"));
    } catch (e: any) {
        ToastUtils.error(e?.response?.data?.message || t("bots.failed_to_delete"));
    }
    await fetchBots({ quiet: true });
}

defineExpose({
    botsLoading,
    bots,
    creating,
    showCreate,
    form,
    rrcBots,
    effectiveHubHash,
    formatHash,
    parseRooms,
    fetchBots,
    resetCreate,
    createBot,
    startBot,
    stopBot,
    confirmDelete,
});
</script>
