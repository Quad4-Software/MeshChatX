<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <DropDownMenu v-if="compact">
        <template #button>
            <IconButton :title="$t('messages.more_actions')">
                <MaterialDesignIcon icon-name="dots-vertical" class="size-5" />
            </IconButton>
        </template>
        <template #items>
            <DropDownMenuItem v-if="hasFailedMessages" @click="$emit('retry-failed')">
                <MaterialDesignIcon icon-name="refresh" class="size-5 text-sem-danger" />
                <span>{{ $t("messages.retry_failed") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem @click="$emit('start-call')">
                <MaterialDesignIcon icon-name="phone" class="size-5" />
                <span>{{ $t("messages.start_call") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem @click="$emit('share-contact')">
                <MaterialDesignIcon icon-name="notebook-outline" class="size-5" />
                <span>{{ $t("messages.share_contact") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem :disabled="exporting" @click="onExportConversation">
                <MaterialDesignIcon icon-name="download" class="size-5" />
                <span>{{ $t("messages.export_chat") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem v-if="isMeshChatXAndroid" @click="onShareApk">
                <MaterialDesignIcon icon-name="share-variant" class="size-5" />
                <span>{{ $t("messages.share_apk") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem
                data-testid="path-finder-quick"
                :disabled="pathfinderInProgress"
                @click="$emit('path-finder-quick')"
            >
                <MaterialDesignIcon icon-name="flash" class="size-5" />
                <span>{{ $t("nomadnet.path_finder_quick_request") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem
                data-testid="path-finder-force"
                :disabled="pathfinderInProgress"
                @click="$emit('path-finder-force')"
            >
                <MaterialDesignIcon icon-name="map-marker-radius" class="size-5" />
                <span>{{ $t("nomadnet.path_finder_force_find") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem
                data-testid="path-finder-drop"
                :disabled="pathfinderInProgress"
                @click="$emit('path-finder-drop')"
            >
                <MaterialDesignIcon icon-name="reload-alert" class="size-5" />
                <span>{{ $t("nomadnet.path_finder_drop_and_request") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem @click="onPingDestination">
                <MaterialDesignIcon icon-name="flash" class="size-5" />
                <span>{{ $t("messages.ping_peer") }}</span>
            </DropDownMenuItem>
            <DropDownMenuItem @click="$emit('open-telemetry-history')">
                <MaterialDesignIcon icon-name="satellite-variant" class="size-5" />
                <span>{{ $t("messages.telemetry_history") }}</span>
            </DropDownMenuItem>

            <div v-if="configStore.config?.telemetry_enabled" class="border-t">
                <DropDownMenuItem @click="onToggleTelemetryTrust">
                    <MaterialDesignIcon
                        :icon-name="contact?.is_telemetry_trusted ? 'shield-check' : 'shield-outline'"
                        :class="contact?.is_telemetry_trusted ? 'text-sem-accent' : 'text-sem-fg-muted'"
                        class="size-5"
                    />
                    <span>{{
                        contact?.is_telemetry_trusted
                            ? $t("app.telemetry_trust_revoke")
                            : $t("app.telemetry_trust_grant")
                    }}</span>
                </DropDownMenuItem>
            </div>

            <div class="border-t border-sem-border" />

            <DropDownMenuItem @click="onSetCustomDisplayName">
                <MaterialDesignIcon icon-name="account-edit" class="size-5" />
                <span>{{ $t("messages.set_custom_display_name") }}</span>
            </DropDownMenuItem>

            <div class="border-t">
                <DropDownMenuItem v-if="!isBlocked" @click="onBlockDestination">
                    <MaterialDesignIcon icon-name="gavel" class="size-5 text-sem-danger" />
                    <span class="text-sem-danger">{{ $t("messages.banish_user") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem v-else @click="onUnblockDestination">
                    <MaterialDesignIcon icon-name="check-circle" class="size-5 text-sem-success" />
                    <span class="text-sem-success">{{ $t("banishment.lift_banishment") }}</span>
                </DropDownMenuItem>
            </div>

            <div class="border-t">
                <DropDownMenuItem @click="onDeleteMessageHistory">
                    <MaterialDesignIcon icon-name="delete" class="size-5 text-sem-danger" />
                    <span class="text-sem-danger">{{ $t("messages.delete_message_history") }}</span>
                </DropDownMenuItem>
            </div>
        </template>
    </DropDownMenu>
    <div v-else class="flex items-center gap-0.5 justify-end">
        <IconButton
            v-if="hasFailedMessages"
            :title="$t('messages.retry_failed')"
            class="shrink-0"
            @click="$emit('retry-failed')"
        >
            <MaterialDesignIcon icon-name="refresh" class="size-5 text-sem-danger" />
        </IconButton>
        <IconButton :title="$t('messages.start_call')" class="shrink-0" @click="$emit('start-call')">
            <MaterialDesignIcon icon-name="phone" class="size-5" />
        </IconButton>
        <DropDownMenu class="shrink-0">
            <template #button>
                <IconButton :title="$t('messages.more_actions')">
                    <MaterialDesignIcon icon-name="dots-vertical" class="size-5" />
                </IconButton>
            </template>
            <template #items>
                <DropDownMenuItem @click="$emit('share-contact')">
                    <MaterialDesignIcon icon-name="notebook-outline" class="size-5" />
                    <span>{{ $t("messages.share_contact") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem :disabled="exporting" @click="onExportConversation">
                    <MaterialDesignIcon icon-name="download" class="size-5" />
                    <span>{{ $t("messages.export_chat") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem v-if="isMeshChatXAndroid" :title="$t('messages.share_apk')" @click="onShareApk">
                    <MaterialDesignIcon icon-name="share-variant" class="size-5" />
                    <span>{{ $t("messages.share_apk") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem @click="onPingDestination">
                    <MaterialDesignIcon icon-name="flash" class="size-5" />
                    <span>{{ $t("messages.ping_peer") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem @click="$emit('open-telemetry-history')">
                    <MaterialDesignIcon icon-name="satellite-variant" class="size-5" />
                    <span>{{ $t("messages.telemetry_history") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem v-if="configStore.config?.telemetry_enabled" @click="onToggleTelemetryTrust">
                    <MaterialDesignIcon
                        :icon-name="contact?.is_telemetry_trusted ? 'shield-check' : 'shield-outline'"
                        :class="contact?.is_telemetry_trusted ? 'text-sem-accent' : 'text-sem-fg-muted'"
                        class="size-5"
                    />
                    <span>{{
                        contact?.is_telemetry_trusted
                            ? $t("app.telemetry_trust_revoke")
                            : $t("app.telemetry_trust_grant")
                    }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem @click="onSetCustomDisplayName">
                    <MaterialDesignIcon icon-name="account-edit" class="size-5" />
                    <span>{{ $t("messages.set_custom_display_name") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem v-if="!isBlocked" @click="onBlockDestination">
                    <MaterialDesignIcon icon-name="gavel" class="size-5 text-sem-danger" />
                    <span class="text-sem-danger">{{ $t("messages.banish_user") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem v-else @click="onUnblockDestination">
                    <MaterialDesignIcon icon-name="check-circle" class="size-5 text-sem-success" />
                    <span class="text-sem-success">{{ $t("banishment.lift_banishment") }}</span>
                </DropDownMenuItem>
                <DropDownMenuItem @click="onDeleteMessageHistory">
                    <MaterialDesignIcon icon-name="delete" class="size-5 text-sem-danger" />
                    <span class="text-sem-danger">{{ $t("messages.delete_message_history") }}</span>
                </DropDownMenuItem>
            </template>
        </DropDownMenu>
        <IconButton
            data-testid="conversation-popout"
            :title="$t('messages.pop_out_chat')"
            class="shrink-0"
            @click="$emit('popout')"
        >
            <MaterialDesignIcon icon-name="open-in-new" class="size-5" />
        </IconButton>
    </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import IconButton from "../IconButton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import DialogUtils from "../../js/DialogUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as pingApi from "../../js/api/ping.js";
import ToastUtils from "../../js/ToastUtils";
import { exportConversation } from "../../js/messages/exportConversation";
import AndroidBridge from "../../js/rnode/AndroidBridge.js";
import { isRetryableHttpError } from "../../js/httpRetry.js";
import { isIdentityHttpReady, runWhenIdentityHttpReady } from "../../js/identityHttpReady.js";

defineOptions({ name: "ConversationDropDownMenu" });

const props = defineProps({
    peer: {
        type: Object,
        required: true,
    },
    hasFailedMessages: {
        type: Boolean,
        default: false,
    },
    compact: {
        type: Boolean,
        default: true,
    },
    pathfinderInProgress: {
        type: Boolean,
        default: false,
    },
});

const emit = defineEmits([
    "conversation-deleted",
    "set-custom-display-name",
    "block-status-changed",
    "popout",
    "view-telemetry-history",
    "retry-failed",
    "open-telemetry-history",
    "start-call",
    "share-contact",
    "path-finder-quick",
    "path-finder-force",
    "path-finder-drop",
]);

const t = useTranslateUi();

const configStore = useConfigStore();

const contact = ref(null);
const pingInFlight = ref(false);
const exporting = ref(false);
let stopContactReadyWatch = null;

const isBlocked = computed(() => {
    if (!props.peer) {
        return false;
    }
    return useIdentityStore().blockedDestinations.some((b) => b.destination_hash === props.peer.destination_hash);
});

const isMeshChatXAndroid = computed(
    () =>
        typeof window !== "undefined" &&
        window.MeshChatXAndroid &&
        typeof window.MeshChatXAndroid.getPlatform === "function" &&
        window.MeshChatXAndroid.getPlatform() === "android" &&
        typeof window.MeshChatXAndroid.shareApk === "function"
);

watch(
    () => props.peer,
    () => {
        fetchContact();
    },
    { immediate: true }
);

function onShareApk() {
    const bridge = new AndroidBridge();
    if (!bridge.shareApk()) {
        ToastUtils.error(t("messages.share_apk_failed"));
    }
}

function onContactUpdated(data) {
    if (props.peer?.destination_hash === data.remote_identity_hash) {
        fetchContact();
    }
}

async function fetchContact() {
    if (!props.peer || !props.peer.destination_hash) return;
    if (!isIdentityHttpReady()) {
        if (!stopContactReadyWatch) {
            stopContactReadyWatch = runWhenIdentityHttpReady(() => {
                stopContactReadyWatch = null;
                fetchContact();
            });
        }
        return;
    }
    const peerHash = props.peer.destination_hash;
    try {
        const response = await window.api.get(apiPath(`/telephone/contacts/check/${peerHash}`));
        if (props.peer?.destination_hash !== peerHash) {
            return;
        }
        if (response.data.is_contact) {
            contact.value = response.data.contact;
        } else {
            contact.value = null;
        }
    } catch (e) {
        if (!isRetryableHttpError(e)) {
            console.error("Failed to fetch contact", e);
        }
    }
}

async function onToggleTelemetryTrust() {
    const newStatus = !contact.value?.is_telemetry_trusted;
    try {
        if (!contact.value) {
            await window.api.post(apiPath("/telephone/contacts"), {
                name: props.peer.display_name,
                remote_identity_hash: props.peer.identity_hash || undefined,
                lxmf_address: props.peer.destination_hash,
                is_telemetry_trusted: true,
            });
            await fetchContact();
        } else {
            await window.api.patch(apiPath(`/telephone/contacts/${contact.value.id}`), {
                is_telemetry_trusted: newStatus,
            });
            contact.value.is_telemetry_trusted = newStatus;
        }
        GlobalEmitter.emit(EMITTER_EVENTS.CONTACT_UPDATED, {
            remote_identity_hash: props.peer.identity_hash || props.peer.destination_hash,
            is_telemetry_trusted: newStatus,
        });
        DialogUtils.alert(newStatus ? t("app.telemetry_trust_granted_alert") : t("app.telemetry_trust_revoked_alert"));
    } catch (e) {
        DialogUtils.alert(t("app.telemetry_trust_failed"));
        console.error(e);
    }
}

async function onBlockDestination() {
    if (!(await DialogUtils.confirm(t("messages.banish_confirm")))) {
        return;
    }

    try {
        await window.api.post(apiPath("/blocked-destinations"), {
            destination_hash: props.peer.destination_hash,
        });
        GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
        DialogUtils.alert(t("messages.user_banished"));
        emit("block-status-changed");
    } catch (e) {
        DialogUtils.alert(t("messages.failed_banish_user"));
        console.log(e);
    }
}

async function onUnblockDestination() {
    try {
        await window.api.delete(apiPath(`/blocked-destinations/${props.peer.destination_hash}`));
        GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
        DialogUtils.alert(t("banishment.banishment_lifted"));
        emit("block-status-changed");
    } catch (e) {
        DialogUtils.alert(t("banishment.failed_lift_banishment"));
        console.log(e);
    }
}

async function onExportConversation() {
    if (exporting.value) return;
    exporting.value = true;
    const key = `export-chat-${props.peer.destination_hash}`;
    ToastUtils.loading(t("messages.exporting_chat"), 0, key);
    try {
        await exportConversation(props.peer);
    } catch {
        ToastUtils.error(t("messages.export_chat_failed"));
    } finally {
        ToastUtils.dismiss(key);
        exporting.value = false;
    }
}

async function onDeleteMessageHistory() {
    if (!(await DialogUtils.confirm(t("messages.delete_history_confirm")))) {
        return;
    }

    try {
        await window.api.delete(apiPath(`/lxmf-messages/conversation/${props.peer.destination_hash}`));
        emit("conversation-deleted");
    } catch (e) {
        DialogUtils.alert(t("messages.failed_delete_history"));
        console.log(e);
    }
}

async function onSetCustomDisplayName() {
    emit("set-custom-display-name");
}

async function onPingDestination() {
    if (!props.peer || !props.peer.destination_hash) {
        DialogUtils.alert(t("messages.invalid_destination_hash"));
        return;
    }

    const destinationHash = props.peer.destination_hash;
    if (destinationHash.length !== 32 || !/^[0-9a-fA-F]+$/.test(destinationHash)) {
        DialogUtils.alert(t("messages.invalid_destination_hash_format"));
        return;
    }

    if (pingInFlight.value) {
        return;
    }
    pingInFlight.value = true;
    const pingToastKey = "conversation-ping";
    ToastUtils.loading(t("messages.ping_in_progress"), 0, pingToastKey);
    try {
        const response = await pingApi.postLxmfDelivery(
            destinationHash,
            {},
            {
                params: {
                    timeout: 30,
                },
            }
        );

        const pingResult = response.data.ping_result;
        const rttMilliseconds = (pingResult.rtt * 1000).toFixed(3);
        const rttDurationString = `${rttMilliseconds} ms`;

        const info = [
            t("messages.ping_reply_from", { hash: destinationHash }),
            t("messages.duration", { duration: rttDurationString }),
            t("messages.hops_there", { count: pingResult.hops_there }),
            t("messages.hops_back", { count: pingResult.hops_back }),
        ];

        if (pingResult.quality != null) {
            info.push(t("messages.signal_quality", { quality: pingResult.quality }));
        }

        if (pingResult.rssi != null) {
            info.push(t("messages.rssi_val", { rssi: pingResult.rssi }));
        }

        if (pingResult.snr != null) {
            info.push(t("messages.snr_val", { snr: pingResult.snr }));
        }

        DialogUtils.alert(info.join("\n"));
    } catch (e) {
        const message = e.response?.data?.message ?? t("messages.ping_failed");
        console.warn("Ping failed:", message);
        DialogUtils.alert(message);
    } finally {
        ToastUtils.dismiss(pingToastKey);
        pingInFlight.value = false;
    }
}

onMounted(() => {
    GlobalEmitter.on(EMITTER_EVENTS.CONTACT_UPDATED, onContactUpdated);
});

onUnmounted(() => {
    GlobalEmitter.off(EMITTER_EVENTS.CONTACT_UPDATED, onContactUpdated);
    if (typeof stopContactReadyWatch === "function") {
        stopContactReadyWatch();
        stopContactReadyWatch = null;
    }
});

defineExpose({
    onShareApk,
    fetchContact,
    contact,
    isBlocked,
    pingInFlight,
});
</script>
