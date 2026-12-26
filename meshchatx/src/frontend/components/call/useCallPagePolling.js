// SPDX-License-Identifier: 0BSD

import { useNetworkStore } from "../../js/stores/networkStore";

export function useCallPagePolling(ctx) {
    function startHistoryPollInterval() {
        if (ctx.historyInterval) {
            clearInterval(ctx.historyInterval);
            ctx.historyInterval = null;
        }
        const historyMs = ctx.callNeedsFastPolling.value ? 10000 : 30000;
        ctx.historyInterval = setInterval(() => {
            if (typeof document !== "undefined" && document.visibilityState === "hidden") {
                return;
            }
            ctx.getHistory();
            ctx.getVoicemails();
            ctx.getRecordings();
            ctx.getContacts();
            ctx.getDiscovery();
        }, historyMs);
    }

    function startStatusPollInterval() {
        if (ctx.statusInterval) {
            clearInterval(ctx.statusInterval);
            ctx.statusInterval = null;
        }
        const statusMs = ctx.callNeedsFastPolling.value ? 1000 : useNetworkStore().liveTransportReady ? 15000 : 5000;
        ctx.statusInterval = setInterval(() => {
            if (typeof document !== "undefined" && document.visibilityState === "hidden") {
                return;
            }
            ctx.getStatus();
            ctx.getVoicemailStatus();
            ctx.getRingtoneStatus();
        }, statusMs);
    }
    function onWebsocketReconnected() {
        ctx.getStatus();
        ctx.getHistory();
        ctx.getVoicemails();
        ctx.getVoicemailStatus();
    }

    function stopPollIntervals() {
        if (ctx.statusInterval) {
            clearInterval(ctx.statusInterval);
            ctx.statusInterval = null;
        }
        if (ctx.historyInterval) {
            clearInterval(ctx.historyInterval);
            ctx.historyInterval = null;
        }
    }

    return {
        startHistoryPollInterval,
        startStatusPollInterval,
        onWebsocketReconnected,
        stopPollIntervals,
    };
}
