<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="filter-variant"
            :title="$t('tools.sieve_filters.title')"
            :description="$t('tools.sieve_filters.description')"
            accent="violet"
        />
        <div class="flex-1 overflow-y-auto w-full pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div class="p-3 sm:p-4 md:p-6 max-w-6xl mx-auto w-full space-y-4 min-w-0">
                <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                    <div class="space-y-4 min-w-0 order-2 xl:order-1">
                        <div class="rounded-xl border border-sem-border bg-sem-surface p-4 space-y-3">
                            <div class="flex items-center justify-between gap-2">
                                <h2 class="text-base font-semibold text-sem-fg">
                                    {{ $t("tools.sieve_filters.rules_heading") }}
                                </h2>
                                <button
                                    type="button"
                                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-sem-action-primary text-sem-action-primary-text hover:bg-sem-action-primary-hover transition-colors"
                                    @click="addRule"
                                >
                                    <MaterialDesignIcon icon-name="plus" class="size-4" />
                                    {{ $t("tools.sieve_filters.add_rule") }}
                                </button>
                            </div>
                            <p class="text-xs text-sem-fg-muted">
                                {{ $t("tools.sieve_filters.order_hint") }}
                            </p>

                            <div v-if="filters.length === 0" class="text-sm text-sem-fg-muted py-6 text-center">
                                {{ $t("tools.sieve_filters.empty_rules") }}
                            </div>

                            <div v-else class="space-y-3">
                                <div
                                    v-for="(rule, index) in filters"
                                    :key="rule.id"
                                    class="rounded-lg border border-sem-border p-3 space-y-3 bg-sem-surface-muted/80 dark:bg-sem-surface"
                                >
                                    <div class="flex flex-wrap items-center justify-between gap-2">
                                        <label class="inline-flex items-center gap-2 text-sm text-sem-fg">
                                            <input
                                                v-model="rule.enabled"
                                                type="checkbox"
                                                class="rounded-sm border-sem-border"
                                            />
                                            {{ $t("tools.sieve_filters.enabled") }}
                                        </label>
                                        <div class="flex items-center gap-1">
                                            <button
                                                type="button"
                                                class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-gray-200 dark:hover:bg-sem-surface"
                                                :title="$t('tools.sieve_filters.move_up')"
                                                :disabled="index === 0"
                                                @click="moveRule(index, -1)"
                                            >
                                                <MaterialDesignIcon icon-name="chevron-up" class="size-5" />
                                            </button>
                                            <button
                                                type="button"
                                                class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-gray-200 dark:hover:bg-sem-surface"
                                                :title="$t('tools.sieve_filters.move_down')"
                                                :disabled="index === filters.length - 1"
                                                @click="moveRule(index, 1)"
                                            >
                                                <MaterialDesignIcon icon-name="chevron-down" class="size-5" />
                                            </button>
                                            <button
                                                type="button"
                                                class="p-1.5 rounded-lg text-sem-danger hover:bg-sem-danger/15 dark:hover:bg-red-950/40"
                                                :title="$t('tools.sieve_filters.remove_rule')"
                                                @click="removeRule(index)"
                                            >
                                                <MaterialDesignIcon icon-name="delete-outline" class="size-5" />
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <label
                                            class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1"
                                            >{{ $t("tools.sieve_filters.terms_label") }}</label
                                        >
                                        <textarea
                                            :value="termsText(rule)"
                                            rows="3"
                                            class="w-full px-3 py-2 rounded-lg border border-sem-border bg-sem-surface text-sm text-sem-fg font-mono"
                                            :placeholder="$t('tools.sieve_filters.terms_placeholder')"
                                            @input="onTermsInput(rule, $event)"
                                        />
                                    </div>
                                    <div>
                                        <label
                                            class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1"
                                            >{{ $t("tools.sieve_filters.scope_label") }}</label
                                        >
                                        <select
                                            v-model="rule.scope"
                                            class="w-full px-3 py-2 rounded-lg border border-sem-border bg-sem-surface text-sm text-sem-fg"
                                        >
                                            <option value="everyone">
                                                {{ $t("tools.sieve_filters.scope_everyone") }}
                                            </option>
                                            <option value="contacts">
                                                {{ $t("tools.sieve_filters.scope_contacts") }}
                                            </option>
                                            <option value="non_contacts">
                                                {{ $t("tools.sieve_filters.scope_non_contacts") }}
                                            </option>
                                        </select>
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">
                                            {{ $t("tools.sieve_filters.match_targets_label") }}
                                        </div>
                                        <label class="flex items-center gap-2 text-sm text-sem-fg">
                                            <input
                                                v-model="rule.match_peer_fields"
                                                type="checkbox"
                                                class="rounded-sm border-sem-border"
                                                @change="onMatchTargetsChange(rule)"
                                            />
                                            {{ $t("tools.sieve_filters.match_peer_fields") }}
                                        </label>
                                        <label class="flex items-center gap-2 text-sm text-sem-fg">
                                            <input
                                                v-model="rule.match_message"
                                                type="checkbox"
                                                class="rounded-sm border-sem-border"
                                                @change="onMatchTargetsChange(rule)"
                                            />
                                            {{ $t("tools.sieve_filters.match_message") }}
                                        </label>
                                        <p class="text-xs text-sem-fg-muted">
                                            {{ $t("tools.sieve_filters.match_targets_hint") }}
                                        </p>
                                    </div>
                                    <div>
                                        <label
                                            class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1"
                                            >{{ $t("tools.sieve_filters.match_mode_label") }}</label
                                        >
                                        <select
                                            v-model="rule.match_mode"
                                            class="w-full px-3 py-2 rounded-lg border border-sem-border bg-sem-surface text-sm text-sem-fg"
                                        >
                                            <option value="substring">
                                                {{ $t("tools.sieve_filters.match_mode_substring") }}
                                            </option>
                                            <option value="regex">
                                                {{ $t("tools.sieve_filters.match_mode_regex") }}
                                            </option>
                                        </select>
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label
                                                class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1"
                                                >{{ $t("tools.sieve_filters.action_label") }}</label
                                            >
                                            <select
                                                v-model="rule.action"
                                                class="w-full px-3 py-2 rounded-lg border border-sem-border bg-sem-surface text-sm text-sem-fg"
                                                @change="onActionChange(rule)"
                                            >
                                                <option value="hide">
                                                    {{ $t("tools.sieve_filters.action_hide") }}
                                                </option>
                                                <option value="ignore">
                                                    {{ $t("tools.sieve_filters.action_ignore") }}
                                                </option>
                                                <option value="folder">
                                                    {{ $t("tools.sieve_filters.action_folder") }}
                                                </option>
                                                <option value="banish">
                                                    {{ $t("tools.sieve_filters.action_banish") }}
                                                </option>
                                            </select>
                                        </div>
                                        <div v-if="rule.action === 'folder'">
                                            <label
                                                class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1"
                                                >{{ $t("tools.sieve_filters.folder_label") }}</label
                                            >
                                            <select
                                                v-model.number="rule.folder_id"
                                                class="w-full px-3 py-2 rounded-lg border border-sem-border bg-sem-surface text-sm text-sem-fg"
                                            >
                                                <option v-for="f in folders" :key="f.id" :value="f.id">
                                                    {{ f.name }}
                                                </option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="flex flex-wrap gap-2 pt-2">
                                <button
                                    type="button"
                                    class="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-sem-action-primary text-sem-action-primary-text hover:bg-sem-action-primary-hover"
                                    :disabled="isSaving"
                                    @click="save"
                                >
                                    <MaterialDesignIcon
                                        v-if="!isSaving"
                                        icon-name="content-save-outline"
                                        class="size-4"
                                    />
                                    <span v-if="isSaving">{{ $t("tools.sieve_filters.saving") }}</span>
                                    <span v-else>{{ $t("tools.sieve_filters.save") }}</span>
                                </button>
                                <button
                                    type="button"
                                    class="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-sem-border dark:border-sem-border text-sem-fg hover:bg-sem-surface-muted"
                                    :disabled="isSaving"
                                    @click="reload"
                                >
                                    <MaterialDesignIcon icon-name="restore" class="size-4" />
                                    {{ $t("tools.sieve_filters.revert") }}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="min-w-0 order-1 xl:order-2 space-y-2">
                        <h2 class="text-base font-semibold text-sem-fg px-1">
                            {{ $t("tools.sieve_filters.flow_heading") }}
                        </h2>
                        <SieveFlowNetwork :filters="filters" :folders="folders" :labels="flowLabels" />
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount, onMounted } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SieveFlowNetwork from "./internal/SieveFlowNetwork.vue";
import ToastUtils from "../../js/ToastUtils";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import { useTranslateUi } from "../../js/localeLoader.js";

function newRuleId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return `r-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const t = useTranslateUi();

const filters = ref([]);
const folders = ref([]);
const isSaving = ref(false);
let isUnmounted = false;
let loadSeq = 0;

const flowLabels = computed(() => {
    return {
        sourceNode: t("tools.sieve_filters.flow_source"),
        sourceHint: t("tools.sieve_filters.flow_source_hint"),
        rulePrefix: t("tools.sieve_filters.flow_if"),
        hide: t("tools.sieve_filters.flow_hide"),
        ignore: t("tools.sieve_filters.action_ignore"),
        banish: t("tools.sieve_filters.flow_banish"),
        folder: t("tools.sieve_filters.flow_folder"),
        noRules: t("tools.sieve_filters.flow_no_rules"),
        graphScopeEveryone: t("tools.sieve_filters.graph_scope_everyone"),
        graphScopeContacts: t("tools.sieve_filters.graph_scope_contacts"),
        graphScopeNonContacts: t("tools.sieve_filters.graph_scope_non_contacts"),
        graphMatchPeer: t("tools.sieve_filters.graph_match_peer"),
        graphMatchMessage: t("tools.sieve_filters.graph_match_message"),
        graphMatchModeSubstring: t("tools.sieve_filters.graph_match_mode_substring"),
        graphMatchModeRegex: t("tools.sieve_filters.graph_match_mode_regex"),
    };
});

onMounted(() => {
    isUnmounted = false;
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    reload();
});

onBeforeUnmount(() => {
    isUnmounted = true;
    loadSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

function onIdentitySwitched() {
    filters.value = [];
    folders.value = [];
    void reload();
}

function termsText(rule) {
    return (rule.terms || []).join("\n");
}

function onTermsInput(rule, e) {
    const raw = (e.target && e.target.value) || "";
    rule.terms = raw
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
}

function onActionChange(rule) {
    if (rule.action === "folder" && folders.value.length && (rule.folder_id == null || rule.folder_id === "")) {
        rule.folder_id = folders.value[0].id;
    }
    if (rule.action !== "folder") {
        rule.folder_id = null;
    }
}

function onMatchTargetsChange(rule) {
    if (!rule.match_peer_fields && !rule.match_message) {
        rule.match_peer_fields = true;
    }
}

function mapRuleFromApi(r) {
    let action = r.action || "ignore";
    if (action === "block") {
        action = "hide";
    }
    return {
        id: r.id || newRuleId(),
        enabled: r.enabled !== false,
        scope: r.scope === "contacts" || r.scope === "non_contacts" ? r.scope : "everyone",
        terms: Array.isArray(r.terms) ? [...r.terms] : [],
        action,
        folder_id: r.folder_id ?? null,
        match_peer_fields: r.match_peer_fields !== false,
        match_message: !!r.match_message,
        match_mode: r.match_mode === "regex" ? "regex" : "substring",
    };
}

function addRule() {
    const base = {
        id: newRuleId(),
        enabled: true,
        scope: "everyone",
        terms: [],
        action: "ignore",
        folder_id: folders.value.length ? folders.value[0].id : null,
        match_peer_fields: true,
        match_message: false,
        match_mode: "substring",
    };
    filters.value.push(base);
}

function removeRule(index) {
    filters.value.splice(index, 1);
}

function moveRule(index, delta) {
    const j = index + delta;
    if (j < 0 || j >= filters.value.length) {
        return;
    }
    const copy = filters.value.slice();
    const t = copy[index];
    copy[index] = copy[j];
    copy[j] = t;
    filters.value = copy;
}

function normalizeForSave() {
    return filters.value.map((r) => {
        const scope = r.scope === "contacts" || r.scope === "non_contacts" ? r.scope : "everyone";
        const match_peer_fields = r.match_peer_fields !== false;
        const match_message = !!r.match_message;
        const targets_ok = match_peer_fields || match_message;
        return {
            id: r.id,
            enabled: !!r.enabled,
            scope,
            terms: Array.isArray(r.terms) ? r.terms : [],
            action: r.action === "block" ? "hide" : r.action,
            folder_id: r.action === "folder" ? r.folder_id : null,
            match_peer_fields: targets_ok ? match_peer_fields : true,
            match_message: targets_ok ? match_message : false,
            match_mode: r.match_mode === "regex" ? "regex" : "substring",
        };
    });
}

async function reload() {
    const seq = ++loadSeq;
    try {
        const [fRes, foldersRes] = await Promise.all([
            window.api.get(apiPath("/lxmf/sieve-filters")),
            window.api.get(apiPath("/lxmf/folders")),
        ]);
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        const raw = fRes.data.filters || [];
        filters.value = raw.map((r) => mapRuleFromApi(r));
        folders.value = foldersRes.data || [];
        onActionChangeForAll();
    } catch (e) {
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        console.error(e);
        ToastUtils.error(t("tools.sieve_filters.load_failed"));
    }
}

function onActionChangeForAll() {
    filters.value.forEach((r) => onActionChange(r));
}

async function save() {
    const seq = loadSeq;
    isSaving.value = true;
    try {
        const payload = { filters: normalizeForSave() };
        const res = await window.api.put(apiPath("/lxmf/sieve-filters"), payload);
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        filters.value = (res.data.filters || []).map((r) => mapRuleFromApi(r));
        ToastUtils.success(t("tools.sieve_filters.saved"));
    } catch (e) {
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        const msg =
            (e.response && e.response.data && e.response.data.message) ||
            e.message ||
            t("tools.sieve_filters.save_failed");
        ToastUtils.error(msg);
    } finally {
        if (!isUnmounted) {
            isSaving.value = false;
        }
    }
}
</script>
