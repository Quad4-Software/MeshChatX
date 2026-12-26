<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="robot-plus"
            :title="$t('bots.setup_title')"
            :description="$t('bots.setup_description')"
            accent="blue"
            back-to="/bots"
            :back-label="$t('tools.bots.title')"
        />
        <div
            class="flex-1 overflow-y-auto w-full px-3 sm:px-4 md:px-5 lg:px-8 py-4 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="space-y-6 w-full max-w-3xl mx-auto">
                <div v-if="loading" class="text-sm text-sem-fg-muted">
                    {{ $t("bots.loading") }}
                </div>

                <template v-else>
                    <div class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-5">
                        <h3 class="text-sm font-semibold text-sem-fg mb-3">
                            {{ $t("bots.choose_template") }}
                        </h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                                v-for="template in templates"
                                :key="template.id"
                                type="button"
                                class="relative flex items-start gap-3 rounded-lg border-2 p-3 text-left transition-all hover:bg-sem-surface-muted"
                                :class="
                                    selectedTemplateId === template.id
                                        ? 'border-sem-accent bg-sem-surface-muted'
                                        : 'border-sem-border'
                                "
                                @click="selectTemplate(template)"
                            >
                                <LxmfUserIcon
                                    v-if="template.default_icon && template.default_icon.icon_name"
                                    :icon-name="template.default_icon.icon_name"
                                    :icon-foreground-colour="template.default_icon.fg_color"
                                    :icon-background-colour="template.default_icon.bg_color"
                                    icon-class="size-9 shrink-0"
                                />
                                <div class="min-w-0">
                                    <div class="font-semibold text-sem-fg text-sm">
                                        {{ template.name }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted mt-0.5">
                                        {{ template.description }}
                                    </div>
                                </div>
                                <MaterialDesignIcon
                                    v-if="selectedTemplateId === template.id"
                                    icon-name="check-circle"
                                    class="size-5 text-sem-info absolute top-2 right-2"
                                />
                            </button>
                        </div>
                    </div>

                    <template v-if="selectedTemplate">
                        <div class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-5">
                            <label class="glass-label">{{ $t("bots.bot_name") }}</label>
                            <input
                                v-model="name"
                                type="text"
                                :placeholder="selectedTemplate.name"
                                class="input-field"
                                maxlength="256"
                            />
                        </div>

                        <div
                            v-if="selectedTemplateId === 'custom'"
                            class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-5"
                        >
                            <h3 class="text-sm font-semibold text-sem-fg mb-3">
                                {{ $t("bots.custom_section") }}
                            </h3>
                            <BotCustomCommandsEditor v-model="customDraft" />
                        </div>

                        <div
                            v-if="selectedTemplateId === 'rrc'"
                            class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-5"
                        >
                            <h3 class="text-sm font-semibold text-sem-fg mb-3">
                                {{ $t("bots.rrc_section") }}
                            </h3>
                            <BotRrcFields v-model="rrcDraft" />
                        </div>

                        <div class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-5">
                            <h3 class="text-sm font-semibold text-sem-fg mb-3">
                                {{ $t("bots.appearance") }}
                            </h3>
                            <LxmfIconEditor v-model="iconDraft" />
                        </div>

                        <div class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-5">
                            <h3 class="text-sm font-semibold text-sem-fg mb-1">
                                {{ $t("bots.advanced_lxmf_settings") }}
                            </h3>
                            <p class="text-xs text-sem-fg-muted mb-3">
                                {{ $t("bots.advanced_lxmf_settings_hint") }}
                            </p>
                            <LxmfConfigFields v-model="lxmfDraft" />
                        </div>

                        <div class="flex justify-end gap-2 pb-4">
                            <button
                                type="button"
                                class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-sem-border bg-sem-surface text-sem-fg-muted hover:bg-gray-50 dark:hover:bg-sem-surface-muted transition-colors"
                                :disabled="isStarting"
                                @click="goBack"
                            >
                                {{ $t("common.cancel") }}
                            </button>
                            <button
                                type="button"
                                class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors disabled:opacity-50 disabled:cursor-not-allowed bg-sem-action-primary text-sem-action-primary-text border-sem-info hover:bg-sem-info dark:bg-sem-info dark:border-sem-accent dark:hover:bg-sem-info"
                                :disabled="isStarting || !canCreate"
                                @click="createBot"
                            >
                                <span
                                    v-if="isStarting"
                                    class="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"
                                ></span>
                                <MaterialDesignIcon v-else icon-name="robot-plus" class="size-4" />
                                {{ $t("bots.create_and_start") }}
                            </button>
                        </div>
                    </template>
                </template>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import ToastUtils from "../../js/ToastUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import LxmfIconEditor from "../LxmfIconEditor.vue";
import { defaultBotIconDraft } from "../lxmfIconDraft";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import LxmfConfigFields from "./internal/BotLxmfConfigFields.vue";
import BotCustomCommandsEditor from "./internal/BotCustomCommandsEditor.vue";
import { buildCustomPayload, defaultCustomDraft } from "./internal/botCustomDraft";
import BotRrcFields from "./internal/BotRrcFields.vue";
import { buildRrcPayload, defaultRrcDraft } from "./internal/botRrcDraft";
import { buildLxmfConfigPatch, defaultLxmfConfigDraft } from "./internal/botLxmfConfigForm.js";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "BotSetupPage" });

const instance = getCurrentInstance();
// Tests mock $router/$route as global properties without installing vue-router,
// so resolve through the instance proxy first and fall back to the injection.
const injectedRouter = useRouter();
const injectedRoute = useRoute();

function resolveRouter(): any {
    return (instance?.proxy as any)?.$router ?? injectedRouter;
}

function resolveRoute(): any {
    return (instance?.proxy as any)?.$route ?? injectedRoute;
}

const t = useTranslateUi();
const templates = ref<any[]>([]);
const loading = ref(true);
const selectedTemplateId = ref<string | null>(null);
const name = ref("");
const lxmfDraft = ref<any>(defaultLxmfConfigDraft());
const iconDraft = ref<any>(null);
const customDraft = ref<any>(defaultCustomDraft());
const rrcDraft = ref<any>(defaultRrcDraft());
const isStarting = ref(false);
let isUnmounted = false;
let templatesLoadSeq = 0;

const selectedTemplate = computed(
    () => templates.value.find((template) => template.id === selectedTemplateId.value) || null
);
const canCreate = computed(() => {
    if (!selectedTemplateId.value) {
        return false;
    }
    if (selectedTemplateId.value === "rrc") {
        return /^[0-9a-f]{32}$/.test((rrcDraft.value.hub || "").trim().toLowerCase());
    }
    if (selectedTemplateId.value === "custom") {
        return buildCustomPayload(customDraft.value).commands.length > 0;
    }
    return true;
});

async function loadTemplates() {
    const seq = ++templatesLoadSeq;
    try {
        const response = await window.api.get(apiPath("/bots/status"));
        if (isUnmounted || seq !== templatesLoadSeq) {
            return;
        }
        const raw = response?.data?.templates;
        templates.value = Array.isArray(raw) ? raw.filter((template) => template && typeof template === "object") : [];
        const wanted = resolveRoute()?.query.template;
        const found = templates.value.find((template) => template.id === wanted);
        selectTemplate(found || templates.value[0] || null);
    } catch (e) {
        console.error("[BotSetupPage] status failed", e?.response?.data || e?.message || e);
        if (isUnmounted || seq !== templatesLoadSeq) {
            return;
        }
        ToastUtils.error(t("bots.failed_to_load"));
    } finally {
        if (!isUnmounted && seq === templatesLoadSeq) {
            loading.value = false;
        }
    }
}

function selectTemplate(template) {
    if (!template) {
        selectedTemplateId.value = null;
        return;
    }
    selectedTemplateId.value = template.id;
    if (!name.value || isTemplateDefaultName(name.value)) {
        name.value = template.name;
    }
    if (!iconDraft.value) {
        iconDraft.value = template.default_icon ? defaultBotIconDraft(template.default_icon) : null;
    }
}

function isTemplateDefaultName(value) {
    return templates.value.some((template) => template.name === value);
}

async function createBot() {
    if (isStarting.value || !selectedTemplate.value) {
        return;
    }
    const templateId = selectedTemplate.value.id;
    if (templateId === "rrc" && !canCreate.value) {
        ToastUtils.error(t("bots.rrc_hub_required"));
        return;
    }
    if (templateId === "custom" && !canCreate.value) {
        ToastUtils.error(t("bots.custom_requires_command"));
        return;
    }
    isStarting.value = true;
    try {
        const payload: Record<string, any> = {
            template_id: templateId,
            name: name.value,
        };
        const lxmfPatch = buildLxmfConfigPatch(lxmfDraft.value);
        if (Object.keys(lxmfPatch).length > 0) {
            payload.lxmf_config = lxmfPatch;
        }
        if (iconDraft.value && iconDraft.value.icon_name) {
            payload.icon = iconDraft.value;
        }
        if (templateId === "custom") {
            payload.custom = buildCustomPayload(customDraft.value);
        }
        if (templateId === "rrc") {
            payload.rrc = buildRrcPayload(rrcDraft.value);
        }
        await window.api.post(apiPath("/bots/start"), payload);
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.bot_started"));
        resolveRouter()?.push("/bots");
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.failed_to_start"));
        }
    } finally {
        if (!isUnmounted) {
            isStarting.value = false;
        }
    }
}

function goBack() {
    resolveRouter()?.push("/bots");
}

onMounted(() => {
    isUnmounted = false;
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    loadTemplates();
});

onBeforeUnmount(() => {
    isUnmounted = true;
    templatesLoadSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

function onIdentitySwitched() {
    templates.value = [];
    void loadTemplates();
}

defineExpose({
    templates,
    loading,
    selectedTemplateId,
    name,
    lxmfDraft,
    iconDraft,
    customDraft,
    rrcDraft,
    isStarting,
    selectedTemplate,
    canCreate,
    loadTemplates,
    selectTemplate,
    isTemplateDefaultName,
    createBot,
    goBack,
});
</script>

<style scoped>
@reference "../../style.css";
.glass-label {
    @apply block text-sm font-semibold text-sem-fg mb-1;
}
</style>
