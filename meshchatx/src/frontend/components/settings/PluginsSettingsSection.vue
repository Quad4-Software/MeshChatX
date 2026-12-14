<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <SettingsSectionBlock
        v-show="visible"
        :title="$t('plugins.settings.title')"
        :description="$t('plugins.settings.description')"
    >
        <div class="space-y-4">
            <div
                class="rounded-xl border-2 border-dashed border-sem-border bg-sem-surface-muted/40 p-6 text-center transition-colors"
                :class="dragActive ? 'border-sem-accent bg-sem-info/15 dark:bg-sem-info/15' : ''"
                @dragenter.prevent="dragActive = true"
                @dragover.prevent="dragActive = true"
                @dragleave.prevent="dragActive = false"
                @drop.prevent="onDropArchive"
            >
                <p class="text-sm font-medium text-sem-fg">
                    {{ $t("plugins.settings.drag_drop") }}
                </p>
                <p class="mt-1 text-xs text-sem-fg-muted">
                    {{ $t("plugins.settings.install_zip") }}
                </p>
                <label class="mt-4 inline-flex">
                    <input
                        ref="fileInput"
                        type="file"
                        accept=".zip,.wasm,application/zip,application/wasm"
                        class="sr-only"
                        :disabled="installing || previewing"
                        @change="onInstallFile"
                    />
                    <span
                        class="px-4 py-2 rounded-md bg-sem-action-primary text-sem-action-primary-text text-sm cursor-pointer hover:bg-sem-info"
                        :class="installing || previewing ? 'opacity-60 pointer-events-none' : ''"
                    >
                        {{
                            installing || previewing
                                ? $t("plugins.settings.installing")
                                : $t("plugins.settings.choose_file")
                        }}
                    </span>
                </label>
            </div>

            <div
                v-if="!plugins.length"
                class="rounded-lg border border-sem-border px-4 py-8 text-center text-sm text-sem-fg-muted"
            >
                {{ $t("plugins.settings.empty_state") }}
            </div>

            <div v-for="plugin in plugins" :key="plugin.id" class="rounded-lg border border-sem-border p-4 space-y-3">
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="min-w-0 space-y-2">
                        <div class="flex flex-wrap items-center gap-2">
                            <h3 class="text-base font-semibold text-sem-fg">{{ plugin.name }}</h3>
                            <span
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide"
                                :class="
                                    plugin.enabled
                                        ? 'bg-sem-success/15 text-sem-success dark:bg-sem-success/15 text-sem-success'
                                        : 'bg-sem-surface-muted text-sem-fg dark:bg-sem-surface text-sem-fg-muted'
                                "
                            >
                                {{
                                    plugin.enabled
                                        ? $t("plugins.settings.badge_enabled")
                                        : $t("plugins.settings.badge_disabled")
                                }}
                            </span>
                            <span
                                v-if="plugin.has_frontend"
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-sem-info/15 text-sky-800 dark:bg-sem-info/15 text-sem-info"
                            >
                                {{ $t("plugins.settings.badge_frontend") }}
                            </span>
                            <span
                                v-if="plugin.has_backend && plugin.backend_type === 'python'"
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-sem-success/15 text-sem-success dark:bg-sem-success/15 text-sem-success"
                            >
                                {{ $t("plugins.settings.badge_python") }}
                            </span>
                            <span
                                v-else-if="plugin.has_backend"
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-sem-info/15 text-violet-800 dark:bg-sem-info/15 text-sem-info"
                            >
                                {{ $t("plugins.settings.badge_wasm") }}
                            </span>
                            <span
                                v-if="plugin.requires_network_fetch"
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-sem-warning/15 text-sem-warning dark:bg-sem-warning/15 dark:text-sem-warning"
                            >
                                {{ $t("plugins.settings.badge_network") }}
                            </span>
                            <span
                                v-if="plugin.signature?.trusted"
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-sem-success/15 text-sem-success dark:bg-sem-success/15 text-sem-success"
                            >
                                {{ $t("plugins.settings.badge_trusted") }}
                            </span>
                            <span
                                v-else-if="plugin.signature?.valid"
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-sem-info/15 text-sky-800 dark:bg-sem-info/15 text-sem-info"
                            >
                                {{ $t("plugins.settings.badge_signed") }}
                            </span>
                            <span
                                v-else-if="plugin.signature?.present && !plugin.signature?.valid"
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-sem-danger/15 text-sem-danger dark:bg-sem-danger/15 text-sem-danger"
                            >
                                {{ $t("plugins.settings.badge_invalid_signature") }}
                            </span>
                            <span
                                v-if="plugin.tampered"
                                class="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-sem-danger/15 text-sem-danger dark:bg-sem-danger/15 text-sem-danger"
                            >
                                {{ $t("plugins.settings.badge_tampered") }}
                            </span>
                        </div>
                        <p class="text-sm text-sem-fg-muted">{{ plugin.description }}</p>
                        <p class="text-xs text-sem-fg-muted">{{ plugin.id }} · v{{ plugin.version }}</p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button
                            v-if="!plugin.enabled"
                            type="button"
                            class="px-3 py-1.5 rounded-md bg-sem-action-primary text-sem-action-primary-text text-sm"
                            :disabled="busyPluginId === plugin.id"
                            @click="enablePlugin(plugin.id)"
                        >
                            {{ $t("plugins.settings.enable") }}
                        </button>
                        <button
                            v-else
                            type="button"
                            class="px-3 py-1.5 rounded-md bg-zinc-600 text-white text-sm"
                            :disabled="busyPluginId === plugin.id"
                            @click="disablePlugin(plugin.id)"
                        >
                            {{ $t("plugins.settings.disable") }}
                        </button>
                        <button
                            type="button"
                            class="px-3 py-1.5 rounded-md border border-sem-danger text-sem-danger text-sm"
                            :disabled="busyPluginId === plugin.id"
                            @click="confirmRemove(plugin)"
                        >
                            {{ $t("plugins.settings.remove") }}
                        </button>
                    </div>
                </div>
                <div v-if="permissionLines(plugin).length" class="text-sm text-sem-fg">
                    <p class="font-medium">{{ $t("plugins.settings.permissions") }}</p>
                    <ul class="list-disc pl-5">
                        <li v-for="line in permissionLines(plugin)" :key="line">{{ line }}</li>
                    </ul>
                </div>
                <div v-if="(plugin.network_endpoints || []).length" class="text-sm text-sem-fg space-y-1">
                    <p class="font-medium">{{ $t("plugins.settings.network_endpoints") }}</p>
                    <ul class="list-disc pl-5">
                        <li
                            v-for="endpoint in plugin.network_endpoints"
                            :key="endpoint"
                            class="font-mono text-xs break-all"
                        >
                            {{ endpoint }}
                        </li>
                    </ul>
                </div>
                <p v-if="plugin.auto_disabled_reason" class="text-sm text-sem-warning">
                    {{ $t("plugins.settings.auto_disabled", { reason: plugin.auto_disabled_reason }) }}
                </p>
            </div>

            <section class="rounded-lg border border-sem-warning dark:border-sem-warning p-4 space-y-3">
                <div>
                    <h3 class="text-sm font-semibold text-sem-fg">
                        {{ $t("plugins.sideband.title") }}
                    </h3>
                    <p class="text-xs text-sem-fg-muted mt-1">
                        {{ $t("plugins.sideband.description") }}
                    </p>
                </div>
                <label class="flex items-start gap-2 text-sm text-sem-fg">
                    <input
                        v-model="sidebandConfig.service_plugins_enabled"
                        type="checkbox"
                        class="mt-1 rounded border-sem-border"
                        @change="onSidebandMasterToggle"
                    />
                    <span>{{ $t("plugins.sideband.master_enable") }}</span>
                </label>
                <label class="flex items-start gap-2 text-sm text-sem-fg">
                    <input
                        v-model="sidebandConfig.command_plugins_enabled"
                        type="checkbox"
                        class="mt-1 rounded border-sem-border"
                        :disabled="!sidebandConfig.service_plugins_enabled"
                    />
                    <span>{{ $t("plugins.sideband.command_enable") }}</span>
                </label>
                <label class="block text-sm text-sem-fg space-y-1">
                    <span>{{ $t("plugins.sideband.path") }}</span>
                    <div class="flex flex-col sm:flex-row gap-2">
                        <input
                            v-model="sidebandConfig.command_plugins_path"
                            type="text"
                            class="w-full rounded-md border border-sem-border bg-sem-surface px-3 py-1.5 text-sm min-w-0"
                            :disabled="!sidebandConfig.service_plugins_enabled"
                        />
                        <button
                            type="button"
                            class="px-3 py-1.5 rounded-md border border-sem-border text-sm shrink-0 min-h-[44px]"
                            :disabled="!sidebandConfig.service_plugins_enabled || sidebandBusy"
                            :title="$t('plugins.sideband.browse_title')"
                            @click="pickSidebandPluginsDirectory"
                        >
                            {{ $t("plugins.sideband.browse") }}
                        </button>
                    </div>
                </label>
                <div class="flex flex-wrap gap-2">
                    <button
                        type="button"
                        class="px-3 py-1.5 rounded-md bg-sem-action-primary text-sem-action-primary-text text-sm"
                        :disabled="sidebandBusy"
                        @click="saveSidebandConfig"
                    >
                        {{ $t("plugins.sideband.save") }}
                    </button>
                    <button
                        type="button"
                        class="px-3 py-1.5 rounded-md border border-sem-border text-sm"
                        :disabled="sidebandBusy"
                        @click="reloadSideband"
                    >
                        {{ $t("plugins.sideband.reload") }}
                    </button>
                </div>
                <div v-if="sidebandPlugins.length" class="space-y-2">
                    <p class="text-sm font-medium text-sem-fg">
                        {{ $t("plugins.sideband.loaded") }}
                    </p>
                    <ul class="space-y-2">
                        <li
                            v-for="item in sidebandPlugins"
                            :key="item.path"
                            class="rounded-md border border-sem-border px-3 py-2 text-xs space-y-1"
                        >
                            <p class="font-medium text-sem-fg">
                                {{ item.name }}
                                <span class="uppercase text-sem-fg-muted">({{ item.type }})</span>
                            </p>
                            <p v-if="item.error" class="text-sem-danger">{{ item.error }}</p>
                            <ul v-if="(item.security_findings || []).length" class="list-disc pl-4 text-sem-fg-muted">
                                <li v-for="finding in item.security_findings" :key="finding.id">
                                    {{ finding.message }}
                                </li>
                            </ul>
                        </li>
                    </ul>
                </div>
            </section>
        </div>

        <PluginInstallDialog
            :open="dialogOpen"
            :preview="installPreview"
            :confirming="installing"
            @cancel="cancelInstallPreview"
            @confirm="confirmInstallPreview"
        />
    </SettingsSectionBlock>
</template>

<script setup>
import { getCurrentInstance, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import SettingsSectionBlock from "./SettingsSectionBlock.vue";
import PluginInstallDialog from "./PluginInstallDialog.vue";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import DesktopUtils from "../../js/DesktopUtils";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import { permissionLabel } from "../../js/plugins/pluginPermissions.js";
import { pluginHost } from "../../js/plugins/PluginHost.js";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, WS_EVENTS } from "../../js/constants";

defineOptions({ name: "PluginsSettingsSection" });

defineProps({
    visible: {
        type: Boolean,
        default: true,
    },
});

let t;
let locale;
try {
    ({ t, locale } = useI18n({ useScope: "global" }));
} catch {
    const instance = getCurrentInstance();
    t = (key, params) => {
        const proxyT = instance?.proxy?.$t;
        if (typeof proxyT === "function") {
            return proxyT(key, params);
        }
        return key;
    };
    locale = { value: "en" };
}

const plugins = ref([]);
const dragActive = ref(false);
const installing = ref(false);
const previewing = ref(false);
const busyPluginId = ref(null);
const dialogOpen = ref(false);
const installPreview = ref(null);
const pendingArchive = ref(null);
const sidebandBusy = ref(false);
const sidebandPlugins = ref([]);
const sidebandConfig = ref({
    service_plugins_enabled: false,
    command_plugins_enabled: false,
    command_plugins_path: "",
});
const fileInput = ref(null);

let onPluginDisabled = null;

function currentLocale() {
    return locale?.value || "en";
}

function permissionLines(plugin) {
    const granted = plugin.granted_permissions || plugin.declared_permissions || [];
    if (!granted.length) {
        return [t("plugins.permissions.none")];
    }
    return granted.map((id) => permissionLabel(id, (key) => t(key)));
}

async function refresh() {
    if (!window.api?.get) {
        return;
    }
    try {
        const response = await window.api.get(apiPath("/plugins"));
        plugins.value = response.data?.plugins || [];
    } catch (e) {
        console.error("Failed to load plugins", e);
        ToastUtils.error(t("app.sync_error_generic"));
    }
}

async function refreshSideband() {
    if (!window.api?.get) {
        return;
    }
    try {
        const response = await window.api.get(apiPath("/sideband-plugins"));
        const config = response.data?.config || {};
        sidebandConfig.value = {
            service_plugins_enabled: Boolean(config.service_plugins_enabled),
            command_plugins_enabled: Boolean(config.command_plugins_enabled),
            command_plugins_path: config.command_plugins_path || "",
        };
        sidebandPlugins.value = response.data?.plugins || [];
    } catch (e) {
        console.error("Failed to load sideband plugins", e);
        ToastUtils.error(t("app.sync_error_generic"));
    }
}

async function onSidebandMasterToggle() {
    if (sidebandConfig.value.service_plugins_enabled) {
        const ok = await DialogUtils.confirm(t("plugins.sideband.danger_confirm"));
        if (!ok) {
            sidebandConfig.value.service_plugins_enabled = false;
        }
    }
}

async function pickSidebandPluginsDirectory() {
    if (!sidebandConfig.value.service_plugins_enabled) {
        return;
    }
    const picked = await DesktopUtils.pickDirectory();
    if (picked) {
        sidebandConfig.value.command_plugins_path = picked;
        ToastUtils.success(t("plugins.sideband.path_picked"));
        return;
    }
    if (DesktopUtils.isDesktop()) {
        return;
    }
    const android = new AndroidBridge();
    let initial = sidebandConfig.value.command_plugins_path || "";
    if (android.isAvailable()) {
        const suggested = android.getSidebandPluginsDefaultPath();
        if (suggested && !initial) {
            initial = suggested;
        }
    }
    const entered = await DialogUtils.prompt(
        initial ? `${t("plugins.sideband.path_prompt")}\n${initial}` : t("plugins.sideband.path_prompt")
    );
    if (entered != null && String(entered).trim()) {
        sidebandConfig.value.command_plugins_path = String(entered).trim();
        ToastUtils.success(t("plugins.sideband.path_picked"));
    }
}

async function saveSidebandConfig() {
    sidebandBusy.value = true;
    try {
        const response = await window.api.post(apiPath("/plugins/config"), {
            service_plugins_enabled: sidebandConfig.value.service_plugins_enabled,
            command_plugins_enabled: sidebandConfig.value.command_plugins_enabled,
            command_plugins_path: sidebandConfig.value.command_plugins_path || null,
        });
        sidebandPlugins.value = response.data?.plugins || [];
        ToastUtils.success(t("plugins.sideband.saved"));
    } catch (error) {
        ToastUtils.error(t("plugins.settings.install_failed", { reason: error?.message || String(error) }));
    } finally {
        sidebandBusy.value = false;
    }
}

async function reloadSideband() {
    sidebandBusy.value = true;
    try {
        const response = await window.api.post(apiPath("/sideband-plugins/reload"));
        sidebandPlugins.value = response.data?.plugins || [];
        ToastUtils.success(t("plugins.sideband.reloaded"));
    } catch (error) {
        ToastUtils.error(t("plugins.settings.install_failed", { reason: error?.message || String(error) }));
    } finally {
        sidebandBusy.value = false;
    }
}

async function enablePlugin(pluginId) {
    busyPluginId.value = pluginId;
    try {
        await window.api.post(apiPath(`/plugins/${encodeURIComponent(pluginId)}/enable`));
        await pluginHost.loadEnabledPlugins(window.api, currentLocale());
        await refresh();
        ToastUtils.success(t("plugins.settings.enabled"));
    } catch (error) {
        ToastUtils.error(t("plugins.settings.install_failed", { reason: error?.message || String(error) }));
        await refresh();
    } finally {
        busyPluginId.value = null;
    }
}

async function disablePlugin(pluginId) {
    busyPluginId.value = pluginId;
    try {
        await window.api.post(apiPath(`/plugins/${encodeURIComponent(pluginId)}/disable`));
        pluginHost.unloadPlugin(pluginId);
        await refresh();
        ToastUtils.info(t("plugins.settings.disabled"));
    } finally {
        busyPluginId.value = null;
    }
}

async function confirmRemove(plugin) {
    const prompt = t("plugins.settings.confirm_remove", { name: plugin.name || plugin.id });
    if (!(await DialogUtils.confirm(prompt))) {
        return;
    }
    void removePlugin(plugin.id);
}

async function removePlugin(pluginId) {
    busyPluginId.value = pluginId;
    try {
        await window.api.delete(apiPath(`/plugins/${encodeURIComponent(pluginId)}`));
        pluginHost.unloadPlugin(pluginId);
        await refresh();
        ToastUtils.info(t("plugins.settings.removed"));
    } finally {
        busyPluginId.value = null;
    }
}

async function beginInstallPreview(file) {
    if (!file) {
        return;
    }
    previewing.value = true;
    pendingArchive.value = file;
    try {
        const formData = new FormData();
        formData.append("archive", file);
        const response = await window.api.post(apiPath("/plugins/preview"), formData);
        installPreview.value = response.data;
        dialogOpen.value = true;
    } catch (error) {
        pendingArchive.value = null;
        installPreview.value = null;
        ToastUtils.error(t("plugins.settings.install_failed", { reason: error?.message || String(error) }));
    } finally {
        previewing.value = false;
        dragActive.value = false;
        if (fileInput.value) {
            fileInput.value.value = "";
        }
    }
}

function cancelInstallPreview() {
    dialogOpen.value = false;
    installPreview.value = null;
    pendingArchive.value = null;
}

async function confirmInstallPreview({ grantedPermissions, trustPublisher, signer, signerName }) {
    if (!pendingArchive.value) {
        cancelInstallPreview();
        return;
    }
    installing.value = true;
    try {
        if (trustPublisher && signer) {
            await window.api.post(apiPath("/plugins/trusted-publishers"), {
                identity: signer,
                name: signerName || signer,
            });
        }
        const formData = new FormData();
        formData.append("archive", pendingArchive.value);
        formData.append("granted_permissions", JSON.stringify(grantedPermissions || []));
        await window.api.post(apiPath("/plugins/install"), formData);
        await refresh();
        ToastUtils.success(t("plugins.settings.installed"));
        cancelInstallPreview();
    } catch (error) {
        ToastUtils.error(t("plugins.settings.install_failed", { reason: error?.message || String(error) }));
    } finally {
        installing.value = false;
    }
}

async function onInstallFile(event) {
    const file = event.target.files?.[0];
    await beginInstallPreview(file);
}

async function onDropArchive(event) {
    dragActive.value = false;
    const file = event.dataTransfer?.files?.[0];
    await beginInstallPreview(file);
}

onMounted(() => {
    void refresh();
    void refreshSideband();
    onPluginDisabled = (payload) => {
        if (payload?.event === "plugin.disabled") {
            ToastUtils.warning(t("plugins.settings.kill_switch", { reason: payload?.payload?.reason || "" }));
            pluginHost.unloadPlugin(payload?.plugin_id);
            void refresh();
        }
    };
    onWsEvent(WS_EVENTS.PLUGIN_EVENT, onPluginDisabled);
});

onBeforeUnmount(() => {
    offWsEvent(WS_EVENTS.PLUGIN_EVENT, onPluginDisabled);
});
</script>
