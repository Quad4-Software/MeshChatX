<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="email-send-outline"
            :title="$t('tools.forwarder.title')"
            :description="$t('tools.forwarder.description')"
            accent="rose"
        />
        <div class="flex-1 overflow-y-auto w-full pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div class="p-4 md:p-6 w-full max-w-5xl mx-auto">
                <div class="fused-panel">
                    <div class="fused-section space-y-4">
                        <div class="text-lg font-semibold text-sem-fg">
                            {{ $t("forwarder.add_rule") }}
                        </div>
                        <div class="grid gap-4 md:grid-cols-3">
                            <div class="space-y-1">
                                <label class="text-xs font-medium text-sem-fg-muted uppercase tracking-wider">{{
                                    $t("forwarder.name")
                                }}</label>
                                <input
                                    v-model="newRule.name"
                                    type="text"
                                    :placeholder="$t('forwarder.name_placeholder')"
                                    class="w-full px-4 py-2 rounded-xl border border-sem-border bg-sem-surface text-sem-fg focus:ring-2 focus:ring-sem-accent transition-all outline-hidden"
                                />
                            </div>
                            <div class="space-y-1">
                                <label class="text-xs font-medium text-sem-fg-muted uppercase tracking-wider">{{
                                    $t("forwarder.forward_to_hash")
                                }}</label>
                                <input
                                    v-model="newRule.forward_to_hash"
                                    type="text"
                                    :placeholder="$t('forwarder.destination_placeholder')"
                                    class="w-full px-4 py-2 rounded-xl border border-sem-border bg-sem-surface text-sem-fg focus:ring-2 focus:ring-sem-accent transition-all outline-hidden"
                                />
                            </div>
                            <div class="space-y-1">
                                <label class="text-xs font-medium text-sem-fg-muted uppercase tracking-wider">{{
                                    $t("forwarder.source_filter")
                                }}</label>
                                <input
                                    v-model="newRule.source_filter_hash"
                                    type="text"
                                    :placeholder="$t('forwarder.source_filter_placeholder')"
                                    class="w-full px-4 py-2 rounded-xl border border-sem-border bg-sem-surface text-sem-fg focus:ring-2 focus:ring-sem-accent transition-all outline-hidden"
                                />
                            </div>
                        </div>
                        <div class="flex justify-end">
                            <button
                                class="px-6 py-2 bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text rounded-xl font-medium transition-colors flex items-center gap-2"
                                @click="addRule"
                            >
                                <MaterialDesignIcon icon-name="plus" class="w-5 h-5" />
                                {{ $t("forwarder.add_button") }}
                            </button>
                        </div>
                    </div>

                    <div class="fused-section space-y-4">
                        <div class="text-lg font-semibold text-sem-fg">
                            {{ $t("forwarder.active_rules") }}
                        </div>
                        <div v-if="rules.length === 0" class="text-center py-12 text-sem-fg-muted">
                            {{ $t("forwarder.no_rules") }}
                        </div>
                        <div
                            v-for="rule in rules"
                            :key="rule.id"
                            class="flex items-center justify-between gap-4 py-4 border-b border-sem-border last:border-b-0"
                        >
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2 mb-1">
                                    <div
                                        class="px-2 py-0.5 rounded-sm text-[10px] font-bold uppercase tracking-wider"
                                        :class="
                                            rule.is_active
                                                ? 'bg-sem-success/15 text-sem-success dark:bg-sem-success/15 dark:text-sem-success'
                                                : 'bg-sem-surface-muted text-sem-fg dark:bg-sem-surface text-sem-fg-muted'
                                        "
                                    >
                                        {{ rule.is_active ? $t("forwarder.active") : $t("forwarder.disabled") }}
                                    </div>
                                    <span class="text-xs text-sem-fg-muted">ID: {{ rule.id }}</span>
                                </div>
                                <div v-if="rule.name" class="text-base font-semibold text-sem-fg mb-1">
                                    {{ rule.name }}
                                </div>
                                <div class="space-y-1">
                                    <div class="flex items-center gap-2">
                                        <MaterialDesignIcon
                                            icon-name="arrow-right"
                                            class="w-4 h-4 text-sem-info shrink-0"
                                        />
                                        <span class="text-sm font-medium text-sem-fg truncate">
                                            {{ $t("forwarder.forwarding_to", { hash: rule.forward_to_hash }) }}
                                        </span>
                                    </div>
                                    <div v-if="rule.source_filter_hash" class="flex items-center gap-2">
                                        <MaterialDesignIcon
                                            icon-name="filter-variant"
                                            class="w-4 h-4 text-sem-info shrink-0"
                                        />
                                        <span class="text-sm text-sem-fg-muted truncate">
                                            {{
                                                $t("forwarder.source_filter_display", { hash: rule.source_filter_hash })
                                            }}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div class="flex items-center gap-2">
                                <button
                                    class="p-2 hover:bg-sem-surface-muted rounded-lg transition-colors"
                                    :title="rule.is_active ? $t('forwarder.disabled') : $t('forwarder.active')"
                                    @click="toggleRule(rule.id)"
                                >
                                    <MaterialDesignIcon
                                        :icon-name="rule.is_active ? 'toggle-switch' : 'toggle-switch-off'"
                                        class="w-6 h-6"
                                        :class="rule.is_active ? 'text-sem-info' : 'text-sem-fg-muted'"
                                    />
                                </button>
                                <button
                                    class="p-2 hover:bg-sem-danger/15 dark:hover:bg-sem-danger/15 text-sem-danger rounded-lg transition-colors"
                                    :title="$t('common.delete')"
                                    @click="deleteRule(rule.id)"
                                >
                                    <MaterialDesignIcon icon-name="delete" class="w-6 h-6" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import WebSocketConnection from "../../js/WebSocketConnection";
import GlobalEmitter from "../../js/GlobalEmitter";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "ForwarderPage" });

const t = useTranslateUi();
const rules = ref<any[]>([]);
const newRule = reactive({
    name: "",
    forward_to_hash: "",
    source_filter_hash: "",
    is_active: true,
});
let pendingAdd = false;
let pendingDelete = false;

function onWebsocketReconnected() {
    fetchRules();
}

function onIdentitySwitched() {
    rules.value = [];
    pendingAdd = false;
    pendingDelete = false;
    fetchRules();
}

function fetchRules() {
    WebSocketConnection.send(
        JSON.stringify({
            type: "lxmf.forwarding.rules.get",
        })
    );
}

function onForwardingRules(data) {
    rules.value = data.rules;
    if (pendingAdd) {
        pendingAdd = false;
        newRule.name = "";
        newRule.forward_to_hash = "";
        newRule.source_filter_hash = "";
        ToastUtils.success(t("forwarder.rule_added"));
    }
    if (pendingDelete) {
        pendingDelete = false;
        ToastUtils.success(t("forwarder.rule_deleted"));
    }
}

function addRule() {
    if (!newRule.forward_to_hash) return;
    const hash = String(newRule.forward_to_hash || "").trim();
    if (hash.length !== 32 || !/^[0-9a-fA-F]+$/.test(hash)) {
        ToastUtils.warning(t("forwarder.invalid_hash"));
        return;
    }
    const sent = WebSocketConnection.send(
        JSON.stringify({
            type: "lxmf.forwarding.rule.add",
            rule: { ...newRule, forward_to_hash: hash },
        })
    );
    if (sent === false) {
        ToastUtils.error(t("forwarder.send_failed"));
        return;
    }
    pendingAdd = true;
}

async function deleteRule(id) {
    if (await DialogUtils.confirm(t("forwarder.delete_confirm"))) {
        const sent = WebSocketConnection.send(
            JSON.stringify({
                type: "lxmf.forwarding.rule.delete",
                id: id,
            })
        );
        if (sent === false) {
            ToastUtils.error(t("forwarder.send_failed"));
            return;
        }
        pendingDelete = true;
    }
}

function toggleRule(id) {
    const sent = WebSocketConnection.send(
        JSON.stringify({
            type: "lxmf.forwarding.rule.toggle",
            id: id,
        })
    );
    if (sent === false) {
        ToastUtils.error(t("forwarder.send_failed"));
    }
}

onMounted(() => {
    onWsEvent(WS_EVENTS.LXMF_FORWARDING_RULES, onForwardingRules);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    fetchRules();
});

onBeforeUnmount(() => {
    offWsEvent(WS_EVENTS.LXMF_FORWARDING_RULES, onForwardingRules);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

defineExpose({
    rules,
    newRule,
    fetchRules,
    onForwardingRules,
    addRule,
    deleteRule,
    toggleRule,
});
</script>
