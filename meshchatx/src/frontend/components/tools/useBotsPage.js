// SPDX-License-Identifier: 0BSD

import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useNetworkStore } from "../../js/stores/networkStore";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as botsApi from "../../js/api/bots.js";
import { buildCustomPayload, defaultCustomDraft, draftFromBotCustom } from "./internal/botCustomDraft";
import { buildRrcPayload, defaultRrcDraft, draftFromBotRrc } from "./internal/botRrcDraft";
import { buildLxmfConfigPatch, defaultLxmfConfigDraft, draftFromBotLxmfConfig } from "./internal/botLxmfConfigForm.js";

export function useBotsPage() {
    const t = useTranslateUi();
    const setupInstance = getCurrentInstance();
    let injectedRouter = null;
    let injectedRoute = { meta: {} };
    try {
        injectedRouter = useRouter();
        injectedRoute = useRoute();
    } catch {
        // unit tests may omit vue-router and provide $router mocks
    }
    const networkStore = useNetworkStore();

    function resolveRouter() {
        return setupInstance?.proxy?.$router ?? injectedRouter;
    }

    function resolveRoute() {
        return setupInstance?.proxy?.$route ?? injectedRoute ?? { meta: {} };
    }

    const bots = ref([]);
    const templates = ref([]);
    const loading = ref(true);
    let refreshInterval = null;
    const relativeTimerTick = ref(0);
    let relativeTimerInterval = null;
    let isUnmounted = false;
    let statusLoadSeq = 0;
    let processLogSeq = 0;
    const editingBotId = ref(null);
    const editingNameDraft = ref("");
    const processLogModalBot = ref(null);
    const processLogText = ref("");
    const processLogTruncated = ref(false);
    const processLogLoading = ref(false);
    const lxmfConfigModalBot = ref(null);
    const lxmfConfigDraft = ref(defaultLxmfConfigDraft());
    const lxmfConfigSaving = ref(false);
    const iconModalBot = ref(null);
    const iconDraft = ref(null);
    const iconSaving = ref(false);
    const customModalBot = ref(null);
    const customDraft = ref(defaultCustomDraft());
    const customSaving = ref(false);
    const rrcModalBot = ref(null);
    const rrcDraft = ref(defaultRrcDraft());
    const rrcSaving = ref(false);

    const processLogDisplayText = computed(() => {
        const trimmed = (processLogText.value || "").trim();
        if (trimmed) {
            return processLogText.value;
        }
        return processLogLoading.value ? "" : t("bots.process_log_empty");
    });

    function onWebsocketReconnected() {
        if (isUnmounted) {
            return;
        }
        void getStatus();
    }

    function onIdentitySwitched() {
        statusLoadSeq += 1;
        processLogSeq += 1;
        bots.value = [];
        templates.value = [];
        cancelEditName();
        closeProcessLog();
        closeIconEditor();
        closeCustomEditor();
        closeRrcEditor();
        closeLxmfConfig();
        void getStatus();
    }

    function startStatusPollInterval() {
        if (refreshInterval) {
            clearInterval(refreshInterval);
            refreshInterval = null;
        }
        const pollMs = networkStore.liveTransportReady ? 30000 : 5000;
        refreshInterval = setInterval(() => {
            if (isUnmounted) {
                return;
            }
            if (typeof document !== "undefined" && document.hidden) {
                return;
            }
            getStatus();
        }, pollMs);
    }

    async function getStatus() {
        const seq = ++statusLoadSeq;
        try {
            const response = await window.api.get(apiPath("/bots/status"));
            if (isUnmounted || seq !== statusLoadSeq) {
                return;
            }
            const payload = response?.data && typeof response.data === "object" ? response.data : {};
            const status = payload.status && typeof payload.status === "object" ? payload.status : {};
            bots.value = Array.isArray(status.bots) ? status.bots.filter((bot) => bot && typeof bot === "object") : [];
            templates.value = Array.isArray(payload.templates)
                ? payload.templates.filter((item) => item && typeof item === "object")
                : [];
            loading.value = false;
        } catch (e) {
            if (isUnmounted || seq !== statusLoadSeq) {
                return;
            }
            console.error("[BotsPage] getStatus failed", e?.response?.data || e?.message || e);
            loading.value = false;
            ToastUtils.error(t("app.sync_error_generic"));
        }
    }

    function openSetup(template) {
        resolveRouter()?.push?.({
            name: "bot-setup",
            query: { template: template.id },
        });
    }

    async function stopBot(botId) {
        try {
            await window.api.post(apiPath("/bots/stop"), { bot_id: botId });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.bot_stopped"));
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(t("bots.failed_to_stop"));
            }
        }
    }

    async function startExisting(bot) {
        try {
            const payload = {
                bot_id: bot.id,
                template_id: bot.template_id || bot.template,
                name: bot.name,
            };
            if (payload.template_id === "rrc" && bot.rrc) {
                payload.rrc = bot.rrc;
            }
            await window.api.post(apiPath("/bots/start"), payload);
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.bot_started"));
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.failed_to_start"));
            }
        }
    }

    async function restartExisting(bot) {
        try {
            await window.api.post(apiPath("/bots/restart"), { bot_id: bot.id });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.bot_started"));
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.failed_to_start"));
            }
        }
    }

    async function deleteBot(botId) {
        if (!(await DialogUtils.confirm(t("common.delete_confirm")))) return;
        try {
            await window.api.post(apiPath("/bots/delete"), { bot_id: botId });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.bot_deleted"));
            if (editingBotId.value === botId) {
                cancelEditName();
            }
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(t("bots.failed_to_delete"));
            }
        }
    }

    async function exportIdentity(botId) {
        try {
            const response = await botsApi.exportBots({ bot_id: botId }, { responseType: "arraybuffer" });
            if (isUnmounted) {
                return;
            }
            await DownloadUtils.downloadFromApiResponse(response, `bot_${botId}_identity`);
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.export_failed"));
            }
        }
    }

    function startEditName(bot) {
        editingBotId.value = bot.id;
        editingNameDraft.value = bot.name || "";
    }

    function cancelEditName() {
        editingBotId.value = null;
        editingNameDraft.value = "";
    }

    async function saveBotName(bot) {
        if (editingBotId.value !== bot.id) {
            return;
        }
        const name = (editingNameDraft.value || "").trim();
        if (!name) {
            ToastUtils.error(t("bots.name_required"));
            return;
        }
        try {
            await window.api.patch(apiPath("/bots/update"), {
                bot_id: bot.id,
                name,
            });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.bot_renamed"));
            cancelEditName();
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.rename_failed"));
            }
        }
    }

    async function forceAnnounce(bot) {
        try {
            await window.api.post(apiPath("/bots/announce"), { bot_id: bot.id });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.announce_triggered"));
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.announce_failed"));
            }
        }
    }

    function botLastError(bot) {
        const trimmed = (bot?.last_error || "").trim();
        return trimmed;
    }

    function closeProcessLog() {
        processLogSeq += 1;
        processLogModalBot.value = null;
        processLogText.value = "";
        processLogTruncated.value = false;
        processLogLoading.value = false;
    }

    async function openProcessLog(bot) {
        const seq = ++processLogSeq;
        processLogModalBot.value = bot;
        processLogText.value = "";
        processLogTruncated.value = false;
        processLogLoading.value = true;
        try {
            const response = await botsApi.getSubprocessLog({
                params: { bot_id: bot.id },
            });
            if (isUnmounted || seq !== processLogSeq || processLogModalBot.value?.id !== bot.id) {
                return;
            }
            const payload = response?.data && typeof response.data === "object" ? response.data : {};
            processLogText.value = payload.log === null || payload.log === undefined ? "" : String(payload.log);
            processLogTruncated.value = Boolean(payload.truncated);
        } catch (e) {
            console.error(e);
            if (isUnmounted || seq !== processLogSeq) {
                return;
            }
            ToastUtils.error(e.response?.data?.message || t("bots.process_log_failed"));
            closeProcessLog();
        } finally {
            if (!isUnmounted && seq === processLogSeq) {
                processLogLoading.value = false;
            }
        }
    }

    async function copyProcessLog() {
        const trimmed = (processLogText.value || "").trim();
        if (!trimmed) {
            return;
        }
        try {
            await navigator.clipboard.writeText(processLogText.value);
            if (!isUnmounted) {
                ToastUtils.success(t("bots.process_log_copied"));
            }
        } catch {
            if (!isUnmounted) {
                ToastUtils.error(t("common.failed_to_copy"));
            }
        }
    }

    function rrcRoomsFor(bot) {
        return Array.isArray(bot?.rrc?.rooms) ? bot.rrc.rooms : [];
    }

    function customCommandCount(bot) {
        return Array.isArray(bot?.custom?.commands) ? bot.custom.commands.length : 0;
    }

    function displayIconFor(bot) {
        if (bot.icon && bot.icon.icon_name) {
            return bot.icon;
        }
        if (bot.icon_cleared) {
            return null;
        }
        const templateId = bot.template_id || bot.template;
        const template = (Array.isArray(templates.value) ? templates.value : []).find((item) => item.id === templateId);
        const spec = template && template.default_icon;
        return spec && spec.icon_name ? spec : null;
    }

    function lxmfAddressFor(bot) {
        const raw = bot.lxmf_address || bot.full_address;
        if (!raw || typeof raw !== "string") {
            return "";
        }
        const h = raw.trim().toLowerCase();
        return h.length === 32 && /^[0-9a-f]+$/.test(h) ? h : "";
    }

    function openChatWithBot(bot) {
        const h = lxmfAddressFor(bot);
        if (!h) {
            return;
        }
        const activeRoute = resolveRoute();
        const routeName = activeRoute.meta?.isPopout ? "messages-popout" : "messages";
        resolveRouter()?.push?.({ name: routeName, params: { destinationHash: h } });
    }

    async function copyLxmfAddress(bot) {
        const h = lxmfAddressFor(bot);
        if (!h) {
            return;
        }
        try {
            await navigator.clipboard.writeText(h);
            if (!isUnmounted) {
                ToastUtils.success(t("translator.copied_to_clipboard"));
            }
        } catch {
            if (!isUnmounted) {
                ToastUtils.error(t("common.failed_to_copy"));
            }
        }
    }

    function formatRelativeSince(iso) {
        if (!iso) {
            return "";
        }
        let timestamp;
        try {
            timestamp = new Date(iso).getTime();
        } catch {
            return String(iso);
        }
        if (Number.isNaN(timestamp)) {
            return String(iso);
        }
        const now = Date.now() + 0 * relativeTimerTick.value;
        let sec = Math.floor((now - timestamp) / 1000);
        if (sec < 0) {
            sec = 0;
        }
        if (sec < 60) {
            return `${sec}s`;
        }
        const min = Math.floor(sec / 60);
        if (min < 60) {
            return min === 1 ? `${min}m` : `${min}m`;
        }
        const h = Math.floor(min / 60);
        if (h < 24) {
            return h === 1 ? `${h}h` : `${h}h`;
        }
        const d = Math.floor(h / 24);
        if (d < 30) {
            return d === 1 ? "1 day" : `${d} days`;
        }
        const mo = Math.floor(d / 30);
        if (d < 365) {
            return mo === 1 ? "1 month" : `${mo} months`;
        }
        const y = Math.floor(d / 365);
        return y === 1 ? "1 year" : `${y} years`;
    }

    function openLxmfConfig(bot) {
        lxmfConfigModalBot.value = bot;
        lxmfConfigDraft.value = draftFromBotLxmfConfig(bot.lxmf_config);
    }

    function closeLxmfConfig() {
        lxmfConfigModalBot.value = null;
        lxmfConfigDraft.value = defaultLxmfConfigDraft();
        lxmfConfigSaving.value = false;
    }

    function formatEffectiveLxmfConfig(effective) {
        if (!effective || typeof effective !== "object") {
            return "";
        }
        return JSON.stringify(effective, null, 2);
    }

    async function saveLxmfConfig() {
        if (!lxmfConfigModalBot.value || lxmfConfigSaving.value) {
            return;
        }
        if (lxmfConfigDraft.value.propagation_mode === "manual") {
            const node = (lxmfConfigDraft.value.propagation_node || "").trim().toLowerCase();
            if (!/^[0-9a-f]{32}$/.test(node)) {
                ToastUtils.error(t("bots.lxmf_config_manual_node_required"));
                return;
            }
        }
        lxmfConfigSaving.value = true;
        try {
            const patch = buildLxmfConfigPatch(lxmfConfigDraft.value, { clearEmpty: true });
            await window.api.patch(apiPath("/bots/lxmf-config"), {
                bot_id: lxmfConfigModalBot.value.id,
                lxmf_config: patch,
            });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.lxmf_config_saved"));
            if (lxmfConfigModalBot.value.running) {
                ToastUtils.info(t("bots.lxmf_config_restart_hint"));
            }
            closeLxmfConfig();
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.lxmf_config_failed"));
            }
        } finally {
            if (!isUnmounted) {
                lxmfConfigSaving.value = false;
            }
        }
    }

    function openIconEditor(bot) {
        iconModalBot.value = bot;
        iconDraft.value = bot.icon && bot.icon.icon_name ? { ...bot.icon } : null;
    }

    function closeIconEditor() {
        iconModalBot.value = null;
        iconDraft.value = null;
        iconSaving.value = false;
    }

    async function saveIcon() {
        if (!iconModalBot.value || iconSaving.value) {
            return;
        }
        iconSaving.value = true;
        try {
            await window.api.patch(apiPath("/bots/update"), {
                bot_id: iconModalBot.value.id,
                icon: iconDraft.value,
            });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.icon_saved"));
            if (iconModalBot.value.running) {
                ToastUtils.info(t("bots.restart_hint_generic"));
            }
            closeIconEditor();
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.icon_save_failed"));
            }
        } finally {
            if (!isUnmounted) {
                iconSaving.value = false;
            }
        }
    }

    function openCustomEditor(bot) {
        customModalBot.value = bot;
        customDraft.value = draftFromBotCustom(bot.custom);
    }

    function closeCustomEditor() {
        customModalBot.value = null;
        customDraft.value = defaultCustomDraft();
        customSaving.value = false;
    }

    async function saveCustom() {
        if (!customModalBot.value || customSaving.value) {
            return;
        }
        const payload = buildCustomPayload(customDraft.value);
        if (payload.commands.length === 0) {
            ToastUtils.error(t("bots.custom_requires_command"));
            return;
        }
        customSaving.value = true;
        try {
            await window.api.patch(apiPath("/bots/update"), {
                bot_id: customModalBot.value.id,
                custom: payload,
            });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.custom_saved"));
            if (customModalBot.value.running) {
                ToastUtils.info(t("bots.restart_hint_generic"));
            }
            closeCustomEditor();
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.custom_save_failed"));
            }
        } finally {
            if (!isUnmounted) {
                customSaving.value = false;
            }
        }
    }

    function openRrcEditor(bot) {
        rrcModalBot.value = bot;
        rrcDraft.value = draftFromBotRrc(bot.rrc);
    }

    function closeRrcEditor() {
        rrcModalBot.value = null;
        rrcDraft.value = defaultRrcDraft();
        rrcSaving.value = false;
    }

    async function saveRrc() {
        if (!rrcModalBot.value || rrcSaving.value) {
            return;
        }
        const payload = buildRrcPayload(rrcDraft.value);
        if (!/^[0-9a-f]{32}$/.test(payload.hub)) {
            ToastUtils.error(t("bots.rrc_hub_required"));
            return;
        }
        rrcSaving.value = true;
        try {
            await window.api.patch(apiPath("/bots/update"), {
                bot_id: rrcModalBot.value.id,
                rrc: payload,
            });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("bots.rrc_saved"));
            if (rrcModalBot.value.running) {
                ToastUtils.info(t("bots.restart_hint_generic"));
            }
            closeRrcEditor();
            getStatus();
        } catch (e) {
            console.error(e);
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.message || t("bots.rrc_save_failed"));
            }
        } finally {
            if (!isUnmounted) {
                rrcSaving.value = false;
            }
        }
    }

    function formatUptime(seconds) {
        const raw = Number(seconds);
        let s = Number.isFinite(raw) ? Math.max(0, raw) : 0;
        const d = Math.floor(s / 86400);
        s -= d * 86400;
        const h = Math.floor(s / 3600);
        s -= h * 3600;
        const m = Math.floor(s / 60);
        s -= m * 60;
        if (d) {
            return `${d}d ${h}h`;
        }
        if (h) {
            return `${h}h ${m}m`;
        }
        if (m) {
            return `${m}m ${Math.floor(s)}s`;
        }
        return `${Math.floor(s)}s`;
    }

    watch(
        () => networkStore.liveTransportReady,
        () => {
            if (isUnmounted) {
                return;
            }
            startStatusPollInterval();
        }
    );

    onMounted(() => {
        isUnmounted = false;
        getStatus();
        startStatusPollInterval();
        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        relativeTimerInterval = setInterval(() => {
            if (isUnmounted) {
                return;
            }
            if (typeof document !== "undefined" && document.hidden) {
                return;
            }
            relativeTimerTick.value += 1;
        }, 1000);
    });

    onBeforeUnmount(() => {
        isUnmounted = true;
        statusLoadSeq += 1;
        processLogSeq += 1;
        if (refreshInterval) {
            clearInterval(refreshInterval);
            refreshInterval = null;
        }
        if (relativeTimerInterval) {
            clearInterval(relativeTimerInterval);
            relativeTimerInterval = null;
        }
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    });

    return {
        resolveRouter,
        resolveRoute,
        onWebsocketReconnected,
        onIdentitySwitched,
        startStatusPollInterval,
        getStatus,
        openSetup,
        stopBot,
        startExisting,
        restartExisting,
        deleteBot,
        exportIdentity,
        startEditName,
        cancelEditName,
        saveBotName,
        forceAnnounce,
        botLastError,
        closeProcessLog,
        openProcessLog,
        copyProcessLog,
        rrcRoomsFor,
        customCommandCount,
        displayIconFor,
        lxmfAddressFor,
        openChatWithBot,
        copyLxmfAddress,
        formatRelativeSince,
        openLxmfConfig,
        closeLxmfConfig,
        formatEffectiveLxmfConfig,
        saveLxmfConfig,
        openIconEditor,
        closeIconEditor,
        saveIcon,
        openCustomEditor,
        closeCustomEditor,
        saveCustom,
        openRrcEditor,
        closeRrcEditor,
        saveRrc,
        formatUptime,
        t,
        networkStore,
        bots,
        templates,
        loading,
        relativeTimerTick,
        editingBotId,
        editingNameDraft,
        processLogModalBot,
        processLogText,
        processLogTruncated,
        processLogLoading,
        lxmfConfigModalBot,
        lxmfConfigDraft,
        lxmfConfigSaving,
        iconModalBot,
        iconDraft,
        iconSaving,
        customModalBot,
        customDraft,
        customSaving,
        rrcModalBot,
        rrcDraft,
        rrcSaving,
        processLogDisplayText,
    };
}
