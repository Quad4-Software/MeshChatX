<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="relative z-20 flex items-center gap-2 px-3 sm:px-4 py-2 border-b border-sem-border bg-sem-canvas">
        <div class="shrink-0 mr-3">
            <LxmfUserIcon
                :custom-image="selectedPeer.contact_image"
                :icon-name="selectedPeer.lxmf_user_icon ? selectedPeer.lxmf_user_icon.icon_name : ''"
                :icon-foreground-colour="
                    selectedPeer.lxmf_user_icon ? selectedPeer.lxmf_user_icon.foreground_colour : ''
                "
                :icon-background-colour="
                    selectedPeer.lxmf_user_icon ? selectedPeer.lxmf_user_icon.background_colour : ''
                "
                icon-class="shrink-0"
                :icon-style="messageIconStyle"
            />
        </div>

        <div class="min-w-0 flex-1">
            <div class="flex items-center cursor-pointer min-w-0 group" @click="$emit('edit-display-name')">
                <div
                    v-if="selectedPeer.custom_display_name != null"
                    class="mr-1.5 text-sem-fg-muted group-hover:text-sem-fg dark:group-hover:text-sem-fg transition-colors"
                    :title="$t('messages.custom_display_name')"
                >
                    <MaterialDesignIcon icon-name="tag-outline" class="size-4" />
                </div>
                <div
                    class="font-semibold text-sem-fg truncate max-w-[min(40vw,12rem)] sm:max-w-sm text-base"
                    :title="selectedPeer.custom_display_name ?? selectedPeer.display_name"
                >
                    {{ selectedPeer.custom_display_name ?? selectedPeer.display_name }}
                </div>
            </div>
            <div class="text-xs text-sem-fg-muted mt-0.5 flex items-center gap-2 min-w-0">
                <div
                    class="cursor-pointer hover:text-sem-accent transition-colors truncate max-w-[min(40vw,12rem)] sm:max-w-[16rem] lg:max-w-none min-w-0"
                    :title="selectedPeer.destination_hash"
                    @click="$emit('copy-hash', selectedPeer.destination_hash)"
                >
                    {{ destinationDisplay }}
                </div>

                <div
                    v-if="
                        showPeerPathRow ||
                        selectedPeerSignalMetrics?.snr != null ||
                        selectedPeerLxmfStampInfo?.stamp_cost ||
                        lxmfHasOutboundTicket
                    "
                    class="hidden sm:flex items-center gap-2 min-w-0"
                >
                    <span class="text-sem-fg-muted shrink-0">•</span>

                    <div class="flex items-center gap-2 truncate">
                        <span
                            v-if="showPeerPathRow"
                            class="flex items-center gap-1 shrink-0"
                            :class="peerPathRowClass"
                            :title="peerPathRowTitle"
                            @click="onPeerPathRowClick"
                        >
                            <MaterialDesignIcon
                                v-if="peerPathBusy"
                                icon-name="loading"
                                class="size-3.5 animate-spin shrink-0"
                            />
                            <span>{{ peerPathRowLabel }}</span>
                        </span>

                        <span v-if="selectedPeerSignalMetrics?.snr != null" class="flex items-center gap-2 shrink-0">
                            <span class="text-sem-fg-muted opacity-50">•</span>
                            <span
                                class="cursor-pointer hover:text-sem-fg hover:text-sem-fg"
                                title="Signal quality"
                                @click="$emit('signal-metrics-click', selectedPeerSignalMetrics)"
                                >{{ $t("messages.snr", { snr: selectedPeerSignalMetrics.snr }) }}</span
                            >
                        </span>

                        <span
                            v-if="selectedPeerLxmfStampInfo?.stamp_cost || lxmfHasOutboundTicket"
                            class="flex items-center gap-1 shrink-0"
                        >
                            <span class="text-sem-fg-muted opacity-50">•</span>
                            <MaterialDesignIcon
                                v-if="lxmfHasOutboundTicket"
                                icon-name="ticket-confirmation"
                                class="size-3.5 shrink-0"
                                :class="
                                    lxmfStampTicketValid ? 'text-sem-success' : 'text-amber-600 dark:text-sem-warning'
                                "
                                :title="
                                    lxmfStampTicketValid
                                        ? $t('messages.stamp_ticket_valid', {
                                              expires: lxmfStampTicketExpiresRelative,
                                          })
                                        : $t('messages.stamp_ticket_expired')
                                "
                            />
                            <span
                                v-if="selectedPeerLxmfStampInfo?.stamp_cost"
                                class="cursor-pointer hover:text-sem-fg hover:text-sem-fg"
                                title="LXMF stamp requirement"
                                @click="$emit('stamp-info-click', selectedPeerLxmfStampInfo)"
                                >{{ $t("messages.stamp_cost", { cost: selectedPeerLxmfStampInfo.stamp_cost }) }}</span
                            >
                        </span>
                    </div>
                </div>

                <span
                    v-if="showPeerPathRow"
                    class="sm:hidden flex items-center gap-1 shrink-0"
                    :class="peerPathRowClass"
                    :title="peerPathRowTitle"
                    data-testid="peer-path-pill-mobile"
                    @click="onPeerPathRowClick"
                >
                    <span class="text-sem-fg-muted shrink-0">•</span>
                    <MaterialDesignIcon
                        v-if="peerPathBusy"
                        icon-name="loading"
                        class="size-3.5 animate-spin shrink-0"
                    />
                    <span class="truncate">{{ peerPathRowLabel }}</span>
                </span>
            </div>
        </div>

        <div class="ml-auto flex items-center gap-0 min-w-0 shrink-0">
            <DropDownMenu v-if="!compactPeerActions" class="shrink-0" data-testid="conversation-path-ops">
                <template #button>
                    <IconButton :title="$t('nomadnet.path_finder')" :disabled="pathfinderInProgress">
                        <MaterialDesignIcon
                            :icon-name="pathfinderInProgress ? 'loading' : 'map-marker-path'"
                            :class="['size-5', pathfinderInProgress ? 'animate-spin' : '']"
                        />
                    </IconButton>
                </template>
                <template #items>
                    <DropDownMenuItem @click="$emit('path-finder-quick')">
                        <MaterialDesignIcon icon-name="flash" class="size-5" />
                        <span>{{ $t("nomadnet.path_finder_quick_request") }}</span>
                    </DropDownMenuItem>
                    <DropDownMenuItem @click="$emit('path-finder-force')">
                        <MaterialDesignIcon icon-name="map-marker-radius" class="size-5" />
                        <span>{{ $t("nomadnet.path_finder_force_find") }}</span>
                    </DropDownMenuItem>
                    <DropDownMenuItem @click="$emit('path-finder-drop')">
                        <MaterialDesignIcon icon-name="reload-alert" class="size-5" />
                        <span>{{ $t("nomadnet.path_finder_drop_and_request") }}</span>
                    </DropDownMenuItem>
                </template>
            </DropDownMenu>

            <ConversationDropDownMenu
                v-if="selectedPeer"
                :peer="selectedPeer"
                :compact="compactPeerActions"
                :has-failed-messages="hasFailedOrCancelledMessages"
                :pathfinder-in-progress="pathfinderInProgress"
                @conversation-deleted="$emit('conversation-deleted')"
                @set-custom-display-name="$emit('edit-display-name')"
                @popout="$emit('popout')"
                @retry-failed="$emit('retry-failed')"
                @open-telemetry-history="$emit('open-telemetry-history')"
                @start-call="$emit('start-call')"
                @share-contact="$emit('share-contact')"
                @path-finder-quick="$emit('path-finder-quick')"
                @path-finder-force="$emit('path-finder-force')"
                @path-finder-drop="$emit('path-finder-drop')"
            />

            <IconButton
                data-testid="conversation-close"
                :title="compactPeerActions ? $t('messages.back_to_list') : $t('common.close')"
                class="shrink-0"
                @click="$emit('close')"
            >
                <MaterialDesignIcon :icon-name="compactPeerActions ? 'arrow-left' : 'close'" class="size-5" />
            </IconButton>
        </div>
    </div>
</template>

<script setup>
import { computed } from "vue";
import Utils from "../../js/Utils";
import { fromNow } from "../../libs/datetime.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import IconButton from "../IconButton.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import ConversationDropDownMenu from "./ConversationDropDownMenu.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "ConversationPeerHeader" });

const props = defineProps({
    selectedPeer: {
        type: Object,
        required: true,
    },
    compactPeerActions: {
        type: Boolean,
        default: false,
    },
    hasFailedOrCancelledMessages: {
        type: Boolean,
        default: false,
    },
    messageIconStyle: {
        type: Object,
        default: () => ({}),
    },
    selectedPeerPath: {
        type: Object,
        default: null,
    },
    peerPathSnapshot: {
        type: Object,
        default: null,
    },
    peerPathLoading: {
        type: Boolean,
        default: false,
    },
    peerPathWarming: {
        type: Boolean,
        default: false,
    },
    selectedPeerSignalMetrics: {
        type: Object,
        default: null,
    },
    selectedPeerLxmfStampInfo: {
        type: Object,
        default: null,
    },
    pathfinderInProgress: {
        type: Boolean,
        default: false,
    },
});

const emit = defineEmits([
    "edit-display-name",
    "copy-hash",
    "destination-path-click",
    "signal-metrics-click",
    "stamp-info-click",
    "conversation-deleted",
    "popout",
    "retry-failed",
    "open-telemetry-history",
    "start-call",
    "share-contact",
    "close",
    "path-finder-quick",
    "path-finder-force",
    "path-finder-drop",
]);

const t = useTranslateUi();

const destinationDisplay = computed(() => Utils.formatDestinationHash(props.selectedPeer?.destination_hash));
const peerPathBusy = computed(() => props.pathfinderInProgress || props.peerPathWarming);
const showPeerPathRow = computed(
    () =>
        peerPathBusy.value ||
        props.peerPathLoading ||
        props.selectedPeerPath != null ||
        (props.peerPathSnapshot != null && !props.selectedPeerPath)
);
const peerPathRowLabel = computed(() => {
    if (peerPathBusy.value) {
        return t("messages.outbound_pathfinding_short");
    }
    if (props.peerPathLoading && !props.selectedPeerPath) {
        return t("messages.path_loading");
    }
    if (props.selectedPeerPath) {
        let label =
            props.selectedPeerPath.hops === 0 || props.selectedPeerPath.hops === 1
                ? t("messages.direct")
                : t("messages.hops_away", { count: props.selectedPeerPath.hops });
        if (props.peerPathSnapshot?.path_stale) {
            label += ` (${t("messages.path_stale_label")})`;
        } else if (props.peerPathSnapshot?.path_unresponsive) {
            label += ` (${t("messages.path_unresponsive_label")})`;
        }
        return label;
    }
    return t("messages.path_no_route");
});
const peerPathRowClass = computed(() => {
    const base = "cursor-pointer hover:text-sem-fg hover:text-sem-fg";
    if (peerPathBusy.value) {
        return `${base} text-sem-accent`;
    }
    if (!props.selectedPeerPath) {
        return `${base} text-sem-warning`;
    }
    if (props.peerPathSnapshot?.path_stale || props.peerPathSnapshot?.path_unresponsive) {
        return `${base} text-sem-warning`;
    }
    return base;
});
const peerPathRowTitle = computed(() => {
    if (peerPathBusy.value) {
        return t("messages.outbound_pathfinding_tooltip");
    }
    if (!props.selectedPeerPath) {
        return t("messages.path_no_route_hint");
    }
    return t("messages.path_info_title");
});
const lxmfHasOutboundTicket = computed(() => props.selectedPeerLxmfStampInfo?.outbound_ticket_expiry != null);
const lxmfStampTicketExpiryMs = computed(() => {
    const e = props.selectedPeerLxmfStampInfo?.outbound_ticket_expiry;
    if (e == null) {
        return null;
    }
    const n = Number(e);
    if (!Number.isFinite(n)) {
        return null;
    }
    return n * 1000;
});
const lxmfStampTicketValid = computed(() => {
    const ms = lxmfStampTicketExpiryMs.value;
    if (ms == null) {
        return false;
    }
    return ms > Date.now();
});
const lxmfStampTicketExpiresRelative = computed(() => {
    const ms = lxmfStampTicketExpiryMs.value;
    if (ms == null) {
        return "";
    }
    return fromNow(ms);
});

function onPeerPathRowClick() {
    if (props.selectedPeerPath) {
        emit("destination-path-click", props.selectedPeerPath);
    } else {
        emit("path-finder-quick");
    }
}

defineExpose({
    destinationDisplay,
    peerPathBusy,
    showPeerPathRow,
    peerPathRowLabel,
    peerPathRowClass,
    peerPathRowTitle,
    lxmfHasOutboundTicket,
    lxmfStampTicketExpiryMs,
    lxmfStampTicketValid,
    lxmfStampTicketExpiresRelative,
    onPeerPathRowClick,
});
</script>
