<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="access-point-network"
            :title="$t('tools.nearby.title')"
            :description="$t('tools.nearby.description')"
            accent="teal"
        >
            <template #actions>
                <button type="button" class="secondary-chip py-1! px-3!" :disabled="loading" @click="refreshAll">
                    <MaterialDesignIcon icon-name="refresh" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{ $t("tools.nearby.refresh") }}</span>
                </button>
            </template>
        </ToolsPageHeader>

        <div class="flex-1 min-h-0 overflow-y-auto w-full px-3 sm:px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div class="space-y-4 w-full min-w-0 max-w-3xl mx-auto">
                <!-- capability banner -->
                <div class="rounded-xl border border-sem-border bg-sem-surface p-4">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-sm font-medium text-sem-fg">{{ $t("tools.nearby.capabilities") }}</span>
                        <span
                            v-for="cap in capabilityBadges"
                            :key="cap.key"
                            class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                            :class="
                                cap.ok
                                    ? 'bg-sem-success/15 text-sem-success dark:bg-sem-success/15 dark:text-sem-success'
                                    : 'bg-sem-surface-muted text-sem-fg-muted dark:bg-sem-surface'
                            "
                        >
                            <MaterialDesignIcon :icon-name="cap.ok ? 'check' : 'minus'" class="w-3 h-3" />
                            {{ cap.label }}
                        </span>
                        <span
                            v-if="satelliteEnabled"
                            class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium bg-sem-info/15 text-sem-info dark:bg-sem-info/15 dark:text-sem-info"
                        >
                            <MaterialDesignIcon icon-name="satellite-variant" class="w-3 h-3" />
                            {{ $t("tools.nearby.satellite_active") }}
                        </span>
                    </div>
                </div>

                <!-- unsupported (desktop) notice -->
                <div
                    v-if="!loading && capabilities && capabilities.supported === false"
                    class="rounded-xl border border-amber-500/30 bg-sem-warning/15 p-4 text-sm text-sem-fg"
                >
                    <div class="flex items-start gap-3">
                        <MaterialDesignIcon icon-name="information-outline" class="w-5 h-5 text-sem-warning shrink-0" />
                        <p>{{ $t("tools.nearby.android_only") }}</p>
                    </div>
                </div>

                <!-- permission banner -->
                <div
                    v-if="capabilities && capabilities.supported && !nearbyWifiGranted"
                    class="rounded-xl border border-amber-500/30 bg-sem-warning/15 p-4"
                >
                    <div class="flex flex-wrap items-center gap-3">
                        <MaterialDesignIcon icon-name="shield-alert-outline" class="w-5 h-5 text-sem-warning" />
                        <p class="flex-1 text-sm text-sem-fg min-w-0">{{ $t("tools.nearby.permission_hint") }}</p>
                        <button
                            type="button"
                            class="primary-chip py-1! px-3!"
                            :disabled="requestingPermission"
                            @click="requestNearbyPermission"
                        >
                            {{ $t("tools.nearby.grant_permission") }}
                        </button>
                    </div>
                </div>

                <!-- host card -->
                <div class="rounded-xl border border-sem-border bg-sem-surface p-4 sm:p-5 space-y-4">
                    <div class="flex items-center gap-3">
                        <div class="p-2 rounded-lg bg-sem-success/15 dark:bg-sem-success/15">
                            <MaterialDesignIcon
                                icon-name="access-point"
                                class="w-5 h-5 text-sem-success dark:text-sem-success"
                            />
                        </div>
                        <div>
                            <h2 class="text-base font-bold text-sem-fg">{{ $t("tools.nearby.host_title") }}</h2>
                            <p class="text-sm text-sem-fg-muted">{{ $t("tools.nearby.host_description") }}</p>
                        </div>
                    </div>

                    <div v-if="!hotspotActive">
                        <button
                            type="button"
                            class="primary-chip py-1.5! px-4!"
                            :disabled="startingHotspot || !canUseHotspot"
                            @click="startHotspot"
                        >
                            <MaterialDesignIcon icon-name="access-point-plus" class="w-4 h-4" />
                            {{ startingHotspot ? $t("tools.nearby.starting") : $t("tools.nearby.start_hotspot") }}
                        </button>
                    </div>

                    <div v-else class="space-y-4">
                        <div class="flex flex-col sm:flex-row gap-4">
                            <div v-if="wifiQrDataUrl" class="shrink-0 self-center sm:self-start">
                                <img
                                    :src="wifiQrDataUrl"
                                    :alt="$t('tools.nearby.qr_alt')"
                                    class="w-44 h-44 rounded-lg border border-sem-border bg-sem-surface p-2"
                                />
                            </div>
                            <div class="space-y-2 min-w-0 flex-1">
                                <div class="text-sm">
                                    <span class="text-sem-fg-muted">{{ $t("tools.nearby.ssid") }}:</span>
                                    <span class="font-mono font-medium text-sem-fg break-all">{{ hotspotSsid }}</span>
                                    <button
                                        type="button"
                                        class="ml-1 text-sem-fg-muted hover:text-sem-fg align-middle"
                                        :title="$t('common.copy')"
                                        @click="copyValue(hotspotSsid)"
                                    >
                                        <MaterialDesignIcon icon-name="content-copy" class="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <div class="text-sm">
                                    <span class="text-sem-fg-muted">{{ $t("tools.nearby.passphrase") }}:</span>
                                    <span class="font-mono font-medium text-sem-fg break-all">{{
                                        hotspotPassphrase
                                    }}</span>
                                    <button
                                        type="button"
                                        class="ml-1 text-sem-fg-muted hover:text-sem-fg align-middle"
                                        :title="$t('common.copy')"
                                        @click="copyValue(hotspotPassphrase)"
                                    >
                                        <MaterialDesignIcon icon-name="content-copy" class="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <p class="text-xs text-sem-fg-muted">{{ $t("tools.nearby.qr_hint") }}</p>
                            </div>
                        </div>
                        <div class="flex flex-wrap gap-2">
                            <button
                                type="button"
                                class="secondary-chip py-1! px-3!"
                                :disabled="startingHotspot"
                                @click="rotateHotspot"
                            >
                                <MaterialDesignIcon icon-name="refresh" class="w-3.5 h-3.5" />
                                {{ $t("tools.nearby.rotate") }}
                            </button>
                            <button
                                type="button"
                                class="secondary-chip py-1! px-3! text-sem-danger! hover:bg-sem-danger/15! dark:hover:bg-sem-danger/15!"
                                @click="stopHotspot"
                            >
                                <MaterialDesignIcon icon-name="access-point-remove" class="w-3.5 h-3.5" />
                                {{ $t("tools.nearby.stop_hotspot") }}
                            </button>
                        </div>
                    </div>
                </div>

                <!-- join card -->
                <div class="rounded-xl border border-sem-border bg-sem-surface p-4 sm:p-5 space-y-4">
                    <div class="flex items-center gap-3">
                        <div class="p-2 rounded-lg bg-sem-info/15">
                            <MaterialDesignIcon icon-name="wifi-plus" class="w-5 h-5 text-sem-info" />
                        </div>
                        <div>
                            <h2 class="text-base font-bold text-sem-fg">{{ $t("tools.nearby.join_title") }}</h2>
                            <p class="text-sm text-sem-fg-muted">{{ $t("tools.nearby.join_description") }}</p>
                        </div>
                    </div>

                    <div
                        v-if="joinConnected"
                        class="rounded-lg border border-sem-success bg-sem-success/15 p-3 flex flex-wrap items-center gap-3"
                    >
                        <MaterialDesignIcon icon-name="wifi-check" class="w-5 h-5 text-sem-success" />
                        <p class="flex-1 text-sm text-sem-fg min-w-0">{{ $t("tools.nearby.join_connected") }}</p>
                        <button
                            type="button"
                            class="secondary-chip py-1! px-3! text-sem-danger! hover:bg-sem-danger/15! dark:hover:bg-sem-danger/15!"
                            @click="leaveNetwork"
                        >
                            {{ $t("tools.nearby.leave") }}
                        </button>
                    </div>
                    <p v-if="joinConnected" class="text-xs text-sem-fg-muted -mt-2">
                        {{ $t("tools.nearby.join_internet_note") }}
                    </p>

                    <div class="flex flex-wrap gap-2">
                        <button
                            type="button"
                            class="primary-chip py-1.5! px-4!"
                            :disabled="!cameraSupported || joining"
                            @click="openScannerDialog"
                        >
                            <MaterialDesignIcon icon-name="qrcode-scan" class="w-4 h-4" />
                            {{ $t("tools.nearby.scan_qr") }}
                        </button>
                    </div>
                    <p v-if="joinStatus === 'requested' && !joinConnected" class="text-xs text-sem-fg-muted">
                        {{ $t("tools.nearby.join_waiting") }}
                    </p>

                    <details class="group">
                        <summary class="text-sm text-sem-fg-muted cursor-pointer select-none hover:text-sem-fg">
                            {{ $t("tools.nearby.manual_entry") }}
                        </summary>
                        <div class="mt-3 space-y-3">
                            <input
                                v-model="joinSsid"
                                type="text"
                                class="w-full rounded-lg border border-sem-border bg-sem-canvas px-3 py-2 text-sm text-sem-fg"
                                :placeholder="$t('tools.nearby.ssid')"
                                maxlength="32"
                            />
                            <input
                                v-model="joinPassphrase"
                                type="password"
                                class="w-full rounded-lg border border-sem-border bg-sem-canvas px-3 py-2 text-sm text-sem-fg"
                                :placeholder="$t('tools.nearby.passphrase')"
                                maxlength="63"
                            />
                            <button
                                type="button"
                                class="primary-chip py-1! px-3!"
                                :disabled="!joinSsid || joining"
                                @click="joinManual"
                            >
                                {{ joining ? $t("tools.nearby.joining") : $t("tools.nearby.join") }}
                            </button>
                        </div>
                    </details>
                </div>

                <!-- wifi direct card -->
                <div class="rounded-xl border border-sem-border bg-sem-surface p-4 sm:p-5 space-y-4">
                    <div class="flex items-center gap-3">
                        <div class="p-2 rounded-lg bg-sem-info/15 dark:bg-sem-info/15">
                            <MaterialDesignIcon
                                icon-name="wifi-tethering"
                                class="w-5 h-5 text-sem-info dark:text-sem-info"
                            />
                        </div>
                        <div>
                            <h2 class="text-base font-bold text-sem-fg">{{ $t("tools.nearby.p2p_title") }}</h2>
                            <p class="text-sm text-sem-fg-muted">{{ $t("tools.nearby.p2p_description") }}</p>
                        </div>
                    </div>

                    <div v-if="!p2pActive">
                        <button
                            type="button"
                            class="primary-chip py-1.5! px-4!"
                            :disabled="startingP2p || !canUseP2p"
                            @click="startP2p"
                        >
                            <MaterialDesignIcon icon-name="wifi-tethering" class="w-4 h-4" />
                            {{ startingP2p ? $t("tools.nearby.starting") : $t("tools.nearby.start_group") }}
                        </button>
                    </div>

                    <div v-else class="space-y-4">
                        <div class="flex flex-col sm:flex-row gap-4">
                            <div v-if="p2pQrDataUrl" class="shrink-0 self-center sm:self-start">
                                <img
                                    :src="p2pQrDataUrl"
                                    :alt="$t('tools.nearby.qr_alt')"
                                    class="w-44 h-44 rounded-lg border border-sem-border bg-sem-surface p-2"
                                />
                            </div>
                            <div class="space-y-2 min-w-0 flex-1">
                                <div class="text-sm">
                                    <span class="text-sem-fg-muted">{{ $t("tools.nearby.ssid") }}:</span>
                                    <span class="font-mono font-medium text-sem-fg break-all">{{ p2pSsid }}</span>
                                    <button
                                        type="button"
                                        class="ml-1 text-sem-fg-muted hover:text-sem-fg align-middle"
                                        :title="$t('common.copy')"
                                        @click="copyValue(p2pSsid)"
                                    >
                                        <MaterialDesignIcon icon-name="content-copy" class="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <div class="text-sm">
                                    <span class="text-sem-fg-muted">{{ $t("tools.nearby.passphrase") }}:</span>
                                    <span class="font-mono font-medium text-sem-fg break-all">{{ p2pPassphrase }}</span>
                                    <button
                                        type="button"
                                        class="ml-1 text-sem-fg-muted hover:text-sem-fg align-middle"
                                        :title="$t('common.copy')"
                                        @click="copyValue(p2pPassphrase)"
                                    >
                                        <MaterialDesignIcon icon-name="content-copy" class="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <p class="text-xs text-sem-fg-muted">{{ $t("tools.nearby.qr_hint") }}</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            class="secondary-chip py-1! px-3! text-sem-danger! hover:bg-sem-danger/15! dark:hover:bg-sem-danger/15!"
                            @click="stopP2p"
                        >
                            <MaterialDesignIcon icon-name="wifi-off" class="w-3.5 h-3.5" />
                            {{ $t("tools.nearby.stop_group") }}
                        </button>
                    </div>
                </div>

                <!-- wifi aware card -->
                <div class="rounded-xl border border-sem-border bg-sem-surface p-4 sm:p-5 space-y-4">
                    <div class="flex items-center gap-3">
                        <div class="p-2 rounded-lg bg-sem-success/15">
                            <MaterialDesignIcon icon-name="radar" class="w-5 h-5 text-sem-success" />
                        </div>
                        <div>
                            <h2 class="text-base font-bold text-sem-fg">{{ $t("tools.nearby.aware_title") }}</h2>
                            <p class="text-sm text-sem-fg-muted">{{ $t("tools.nearby.aware_description") }}</p>
                        </div>
                    </div>

                    <div v-if="!awareActive" class="space-y-3">
                        <div class="flex flex-wrap gap-3 text-sm text-sem-fg">
                            <label class="inline-flex items-center gap-2 cursor-pointer">
                                <input v-model="awareMode" type="radio" value="subscribe" class="accent-sem-accent" />
                                {{ $t("tools.nearby.aware_subscribe") }}
                            </label>
                            <label class="inline-flex items-center gap-2 cursor-pointer">
                                <input v-model="awareMode" type="radio" value="publish" class="accent-sem-accent" />
                                {{ $t("tools.nearby.aware_publish") }}
                            </label>
                        </div>
                        <button
                            type="button"
                            class="primary-chip py-1.5! px-4!"
                            :disabled="startingAware || !canUseAware"
                            @click="startAware"
                        >
                            <MaterialDesignIcon icon-name="radar" class="w-4 h-4" />
                            {{ startingAware ? $t("tools.nearby.starting") : $t("tools.nearby.aware_start") }}
                        </button>
                        <p class="text-xs text-sem-fg-muted">{{ $t("tools.nearby.aware_hint") }}</p>
                    </div>

                    <div v-else class="space-y-3">
                        <div class="flex flex-wrap items-center gap-2 text-sm text-sem-fg">
                            <span
                                class="inline-flex items-center gap-1.5 rounded-full bg-sem-success/15 px-2.5 py-0.5 text-xs font-medium text-sem-success"
                            >
                                <MaterialDesignIcon icon-name="radar" class="w-3 h-3" />
                                {{ awareStatus.role }}
                            </span>
                            <span class="text-sem-fg-muted">
                                {{
                                    $t("tools.nearby.aware_peers", {
                                        peers: awareStatus.peers,
                                        links: awareStatus.links,
                                    })
                                }}
                            </span>
                        </div>
                        <button
                            type="button"
                            class="secondary-chip py-1! px-3! text-sem-danger! hover:bg-sem-danger/15! dark:hover:bg-sem-danger/15!"
                            @click="stopAware"
                        >
                            <MaterialDesignIcon icon-name="stop" class="w-3.5 h-3.5" />
                            {{ $t("tools.nearby.aware_stop") }}
                        </button>
                    </div>
                </div>

                <!-- nfc card -->
                <div class="rounded-xl border border-sem-border bg-sem-surface p-4 sm:p-5 space-y-4">
                    <div class="flex items-center gap-3">
                        <div class="p-2 rounded-lg bg-sem-warning/15">
                            <MaterialDesignIcon icon-name="nfc-variant" class="w-5 h-5 text-sem-warning" />
                        </div>
                        <div>
                            <h2 class="text-base font-bold text-sem-fg">{{ $t("tools.nearby.nfc_title") }}</h2>
                            <p class="text-sm text-sem-fg-muted">{{ $t("tools.nearby.nfc_description") }}</p>
                        </div>
                    </div>

                    <div class="space-y-3">
                        <div class="flex flex-wrap items-center gap-3">
                            <button
                                v-if="!nfcSharing"
                                type="button"
                                class="secondary-chip py-1! px-3!"
                                :disabled="!nfcSharePayload || !canUseNfc"
                                @click="startNfcShare"
                            >
                                <MaterialDesignIcon icon-name="nfc-variant" class="w-3.5 h-3.5" />
                                {{ $t("tools.nearby.nfc_share_credentials") }}
                            </button>
                            <button
                                v-else
                                type="button"
                                class="secondary-chip py-1! px-3! text-sem-danger! hover:bg-sem-danger/15! dark:hover:bg-sem-danger/15!"
                                @click="stopNfcShare"
                            >
                                <MaterialDesignIcon icon-name="nfc-variant-off" class="w-3.5 h-3.5" />
                                {{ $t("tools.nearby.nfc_share_stop") }}
                            </button>
                            <button
                                v-if="!nfcReading"
                                type="button"
                                class="secondary-chip py-1! px-3!"
                                :disabled="!canUseNfc"
                                @click="startNfcRead"
                            >
                                <MaterialDesignIcon icon-name="cellphone-nfc" class="w-3.5 h-3.5" />
                                {{ $t("tools.nearby.nfc_read_start") }}
                            </button>
                            <button
                                v-else
                                type="button"
                                class="secondary-chip py-1! px-3! text-sem-danger! hover:bg-sem-danger/15! dark:hover:bg-sem-danger/15!"
                                @click="stopNfcRead"
                            >
                                {{ $t("tools.nearby.nfc_read_stop") }}
                            </button>
                        </div>
                        <p v-if="!nfcSharePayload" class="text-xs text-sem-fg-muted">
                            {{ $t("tools.nearby.nfc_no_credentials") }}
                        </p>
                        <p v-else-if="nfcSharing" class="text-xs text-sem-warning">
                            {{ $t("tools.nearby.nfc_sharing_note") }}
                        </p>
                        <p v-if="nfcReading" class="text-xs text-sem-fg-muted">
                            {{ $t("tools.nearby.nfc_reading") }}
                        </p>
                        <div
                            v-if="nfcLastPayload"
                            class="rounded-lg border border-sem-border bg-sem-canvas p-3 space-y-2"
                        >
                            <p class="text-xs font-mono text-sem-fg break-all">{{ nfcLastPayload }}</p>
                            <button
                                v-if="nfcPayloadJoinable"
                                type="button"
                                class="primary-chip py-1! px-3!"
                                @click="joinFromNfc"
                            >
                                {{ $t("tools.nearby.nfc_join_this") }}
                            </button>
                        </div>
                    </div>
                </div>

                <!-- satellite posture hint -->
                <div
                    v-if="capabilities?.satellite?.feature"
                    class="rounded-xl border border-sem-border bg-sem-surface p-4 text-sm text-sem-fg-muted flex items-start gap-3"
                >
                    <MaterialDesignIcon icon-name="satellite-variant" class="w-5 h-5 text-sem-fg-muted shrink-0" />
                    <p>{{ $t("tools.nearby.satellite_hint") }}</p>
                </div>

                <!-- autointerface hint -->
                <div
                    v-if="autoInterfaceHint"
                    class="rounded-xl border border-sem-border bg-sem-surface p-4 text-sm text-sem-fg-muted flex items-start gap-3"
                >
                    <MaterialDesignIcon icon-name="information-outline" class="w-5 h-5 text-sem-fg-muted shrink-0" />
                    <p>
                        {{ $t("tools.nearby.autointerface_hint") }}
                        <RouterLink to="/interfaces/add" class="text-sem-accent hover:underline">
                            {{ $t("tools.nearby.autointerface_link") }}
                        </RouterLink>
                    </p>
                </div>
            </div>
        </div>

        <!-- QR scanner dialog -->
        <div
            v-if="isScannerDialogOpen"
            class="fixed inset-0 z-220 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
            @click.self="closeScannerDialog"
        >
            <div class="w-full max-w-xl rounded-2xl bg-sem-surface shadow-2xl overflow-hidden">
                <div class="px-5 py-4 border-b border-sem-border flex items-center justify-between">
                    <h3 class="text-lg font-bold text-sem-fg">{{ $t("tools.nearby.scan_qr") }}</h3>
                    <button type="button" class="text-sem-fg-muted hover:text-sem-fg" @click="closeScannerDialog">
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-5 space-y-3">
                    <video
                        ref="scannerVideo"
                        class="w-full rounded-xl bg-black max-h-[60vh]"
                        autoplay
                        playsinline
                        muted
                    ></video>
                    <div class="text-sm text-sem-fg-muted">
                        {{ scannerError || $t("tools.nearby.scanner_hint") }}
                    </div>
                </div>
            </div>
        </div>

        <!-- join confirm dialog -->
        <div
            v-if="pendingJoin"
            class="fixed inset-0 z-230 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
            @click.self="pendingJoin = null"
        >
            <div class="w-full max-w-md rounded-2xl bg-sem-surface shadow-2xl overflow-hidden">
                <div class="px-5 py-4 border-b border-sem-border">
                    <h3 class="text-lg font-bold text-sem-fg">{{ $t("tools.nearby.confirm_join_title") }}</h3>
                </div>
                <div class="p-5 space-y-4">
                    <p class="text-sm text-sem-fg">
                        {{ $t("tools.nearby.confirm_join_body", { ssid: pendingJoin.ssid }) }}
                    </p>
                    <div class="flex justify-end gap-2">
                        <button type="button" class="secondary-chip py-1! px-3!" @click="pendingJoin = null">
                            {{ $t("common.cancel") }}
                        </button>
                        <button type="button" class="primary-chip py-1! px-3!" :disabled="joining" @click="confirmJoin">
                            {{ $t("tools.nearby.join") }}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import QRCode from "qrcode";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToastUtils from "../../js/ToastUtils";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import {
    attachStreamToVideo,
    decodeQrFromVideo,
    describeCameraError as describeQrCameraError,
    isCameraSupported,
    startCameraStream,
} from "../../js/qrScannerUtils";
import { buildWifiQrPayload, parseWifiQrPayload } from "../../js/locallinkUri";
import { documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";

defineOptions({ name: "NearbyPage" });

const { t } = useI18n({ useScope: "global" });

const loading = ref(false);
const capabilities = ref(null);
const nearbyWifiGranted = ref(true);
const requestingPermission = ref(false);
const hotspotActive = ref(false);
const hotspotSsid = ref(null);
const hotspotPassphrase = ref(null);
const startingHotspot = ref(false);
const wifiQrDataUrl = ref(null);
const joinSsid = ref("");
const joinPassphrase = ref("");
const joinStatus = ref("idle");
const joining = ref(false);
const pendingJoin = ref(null);
const isScannerDialogOpen = ref(false);
const scannerError = ref(null);
const scannerStream = ref(null);
const autoInterfaceHint = ref(false);
const androidBridge = new AndroidBridge();
const cameraSupported = isCameraSupported();
const p2pActive = ref(false);
const p2pSsid = ref(null);
const p2pPassphrase = ref(null);
const startingP2p = ref(false);
const p2pQrDataUrl = ref(null);
const awareMode = ref("subscribe");
const awareStatus = ref({ role: "off", session: false, peers: 0, links: 0 });
const startingAware = ref(false);
const nfcSharing = ref(false);
const nfcReading = ref(false);
const nfcLastPayload = ref(null);
const scannerVideo = ref(null);
let scannerAnimationFrame = null;
let permListener = null;
let joinPoll = null;
let awarePoll = null;
let nfcPoll = null;
let isUnmounted = false;
let nearbyLoadSeq = 0;
let capabilitiesLoadSeq = 0;
let scannerSeq = 0;

function asObject(value) {
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function finiteCount(value) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : 0;
}

function stopStreamTracks(stream) {
    if (!stream || typeof stream.getTracks !== "function") {
        return;
    }
    stream.getTracks().forEach((track) => track.stop());
}

const capabilityBadges = computed(() => {
    const caps = capabilities.value || {};
    const capT = (key) => t(`tools.nearby.cap_${key}`);
    return [
        { key: "hotspot", label: capT("hotspot"), ok: Boolean(caps.hotspot) },
        { key: "join", label: capT("join"), ok: Boolean(caps.wifi_join_specifier) },
        { key: "aware", label: capT("aware"), ok: Boolean(caps.wifi_aware_available) },
        { key: "direct", label: capT("direct"), ok: Boolean(caps.wifi_direct) },
        { key: "nfc", label: capT("nfc"), ok: Boolean(caps.nfc) },
        { key: "satellite", label: capT("satellite"), ok: Boolean(caps.satellite?.feature) },
    ];
});

const satelliteEnabled = computed(() => {
    return Boolean(capabilities.value?.satellite?.enabled);
});

const canUseHotspot = computed(() => {
    return Boolean(capabilities.value?.supported && capabilities.value?.hotspot);
});

const canUseP2p = computed(() => {
    return Boolean(capabilities.value?.supported && capabilities.value?.wifi_direct);
});

const canUseAware = computed(() => {
    return Boolean(capabilities.value?.supported && capabilities.value?.wifi_aware_available);
});

const canUseNfc = computed(() => {
    return Boolean(capabilities.value?.supported && capabilities.value?.nfc);
});

const awareActive = computed(() => {
    return awareStatus.value.role !== "off" || awareStatus.value.session;
});

const nfcSharePayload = computed(() => {
    if (hotspotActive.value && hotspotSsid.value && hotspotPassphrase.value) {
        return buildWifiQrPayload({
            ssid: hotspotSsid.value,
            passphrase: hotspotPassphrase.value,
        });
    }
    if (p2pActive.value && p2pSsid.value && p2pPassphrase.value) {
        return buildWifiQrPayload({
            ssid: p2pSsid.value,
            passphrase: p2pPassphrase.value,
        });
    }
    return null;
});

const nfcPayloadJoinable = computed(() => {
    return Boolean(nfcLastPayload.value && parseWifiQrPayload(nfcLastPayload.value));
});

const joinConnected = computed(() => {
    return Boolean(capabilities.value?.join_network_connected);
});

function onIdentitySwitched() {
    capabilities.value = null;
    void refreshAll();
    void Promise.all([loadP2pStatus(), loadAwareStatus(), loadNfcStatus()]);
}

async function refreshAll() {
    const seq = ++nearbyLoadSeq;
    loading.value = true;
    try {
        await Promise.all([loadCapabilities(), loadInterfaces()]);
    } finally {
        if (!isUnmounted && seq === nearbyLoadSeq) {
            loading.value = false;
        }
    }
}

async function loadCapabilities() {
    const seq = ++capabilitiesLoadSeq;
    try {
        const res = await window.api.get(apiPath("/locallink/capabilities"));
        if (isUnmounted || seq !== capabilitiesLoadSeq) {
            return;
        }
        capabilities.value = asObject(res.data) || { supported: false };
        if (capabilities.value.supported) {
            nearbyWifiGranted.value =
                Boolean(capabilities.value.permission_nearby_wifi) ||
                androidBridge.hasPermission(AndroidBridge.PERM_NEARBY_WIFI);
        }
        if (capabilities.value.hotspot_active && !hotspotActive.value) {
            await loadHotspotStatus();
        }
    } catch {
        if (isUnmounted || seq !== capabilitiesLoadSeq) {
            return;
        }
        capabilities.value = { supported: false };
    }
}

async function loadHotspotStatus() {
    try {
        const res = await window.api.get(apiPath("/locallink/hotspot/status"));
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        hotspotActive.value = Boolean(data.active);
        if (hotspotActive.value && !hotspotSsid.value) {
            hotspotSsid.value = data.ssid || null;
        }
    } catch {
        // status is best effort
    }
}

async function loadInterfaces() {
    try {
        const res = await window.api.get(apiPath("/reticulum/interfaces"));
        if (isUnmounted) {
            return;
        }
        const raw = res.data?.interfaces;
        const interfaces = Array.isArray(raw) ? raw : asObject(raw) || {};
        const hasAuto = Object.values(interfaces).some(
            (iface) => iface && iface.type === "AutoInterface" && iface.enabled
        );
        autoInterfaceHint.value = !hasAuto;
    } catch {
        if (!isUnmounted) {
            autoInterfaceHint.value = false;
        }
    }
}

async function requestNearbyPermission() {
    requestingPermission.value = true;
    try {
        const result = await androidBridge.requestPermission(AndroidBridge.PERM_NEARBY_WIFI);
        if (isUnmounted) {
            return;
        }
        if (result === "granted") {
            nearbyWifiGranted.value = true;
            await loadCapabilities();
        } else if (result === "settings") {
            ToastUtils.warning(t("tools.nearby.permission_settings"));
        } else if (result !== "requested") {
            ToastUtils.warning(t("tools.nearby.permission_failed"));
        }
    } finally {
        if (!isUnmounted) {
            requestingPermission.value = false;
        }
    }
}

async function startHotspot() {
    startingHotspot.value = true;
    try {
        const res = await window.api.post(apiPath("/locallink/hotspot/start"), {});
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        if (!data.ok) {
            ToastUtils.error(data.error || t("tools.nearby.hotspot_failed"));
            return;
        }
        hotspotActive.value = true;
        hotspotSsid.value = data.ssid;
        hotspotPassphrase.value = data.passphrase;
        await renderWifiQr();
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("tools.nearby.hotspot_started"));
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.hotspot_failed"));
        }
    } finally {
        if (!isUnmounted) {
            startingHotspot.value = false;
        }
    }
}

async function stopHotspot() {
    try {
        await window.api.post(apiPath("/locallink/hotspot/stop"), {});
        if (isUnmounted) {
            return;
        }
        hotspotActive.value = false;
        hotspotSsid.value = null;
        hotspotPassphrase.value = null;
        wifiQrDataUrl.value = null;
        ToastUtils.info(t("tools.nearby.hotspot_stopped"));
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.hotspot_failed"));
        }
    }
}

async function rotateHotspot() {
    await stopHotspot();
    await startHotspot();
}

async function renderWifiQr() {
    const payload = buildWifiQrPayload({
        ssid: hotspotSsid.value,
        passphrase: hotspotPassphrase.value,
    });
    if (!payload) {
        wifiQrDataUrl.value = null;
        return;
    }
    try {
        const dataUrl = await QRCode.toDataURL(payload, { margin: 1, scale: 6 });
        if (isUnmounted) {
            return;
        }
        wifiQrDataUrl.value = dataUrl;
    } catch {
        if (!isUnmounted) {
            wifiQrDataUrl.value = null;
        }
    }
}

async function copyValue(value) {
    if (!value) return;
    try {
        await navigator.clipboard.writeText(value);
        if (!isUnmounted) {
            ToastUtils.success(t("common.copied"));
        }
    } catch {
        if (!isUnmounted) {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
}

async function openScannerDialog() {
    isScannerDialogOpen.value = true;
    scannerError.value = null;
    await nextTick();
    await startScanner();
}

async function startScanner() {
    const seq = ++scannerSeq;
    if (!cameraSupported) {
        scannerError.value = t("tools.nearby.camera_not_supported");
        return;
    }
    try {
        const stream = await startCameraStream();
        if (isUnmounted || seq !== scannerSeq || !isScannerDialogOpen.value) {
            stopStreamTracks(stream);
            return;
        }
        if (!stream.getVideoTracks().length) {
            scannerError.value = t("tools.nearby.camera_not_found");
            stopStreamTracks(stream);
            return;
        }
        if (scannerStream.value && scannerStream.value !== stream) {
            stopStreamTracks(scannerStream.value);
        }
        scannerStream.value = stream;
        const video = scannerVideo.value;
        if (!(await attachStreamToVideo(stream, video))) {
            if (scannerStream.value === stream) {
                stopScanner();
            } else {
                stopStreamTracks(stream);
            }
            return;
        }
        if (isUnmounted || seq !== scannerSeq || !isScannerDialogOpen.value) {
            if (scannerStream.value === stream) {
                stopScanner();
            } else {
                stopStreamTracks(stream);
            }
            return;
        }
        detectQrLoop();
    } catch (e) {
        if (isUnmounted || seq !== scannerSeq) {
            return;
        }
        stopScanner();
        scannerError.value = describeQrCameraError(e, {
            permissionDenied: t("tools.nearby.camera_denied"),
            notFound: t("tools.nearby.camera_not_found"),
            failed: t("tools.nearby.camera_failed"),
        });
    }
}

function detectQrLoop() {
    if (!isScannerDialogOpen.value) return;
    const video = scannerVideo.value;
    decodeQrFromVideo(video)
        .then((qr) => {
            if (!isScannerDialogOpen.value) return;
            if (qr) {
                onQrScanned(qr);
                return;
            }
            scannerAnimationFrame = requestAnimationFrame(() => detectQrLoop());
        })
        .catch(() => {
            if (isScannerDialogOpen.value) {
                scannerAnimationFrame = requestAnimationFrame(() => detectQrLoop());
            }
        });
}

function onQrScanned(raw) {
    const parsed = parseWifiQrPayload(raw);
    if (!parsed) {
        scannerError.value = t("tools.nearby.qr_not_wifi");
        scannerAnimationFrame = requestAnimationFrame(() => detectQrLoop());
        return;
    }
    closeScannerDialog();
    pendingJoin.value = parsed;
}

function stopScanner() {
    if (scannerAnimationFrame) {
        cancelAnimationFrame(scannerAnimationFrame);
        scannerAnimationFrame = null;
    }
    if (scannerStream.value) {
        scannerStream.value.getTracks().forEach((track) => track.stop());
        scannerStream.value = null;
    }
}

function closeScannerDialog() {
    scannerSeq += 1;
    isScannerDialogOpen.value = false;
    stopScanner();
}

async function confirmJoin() {
    if (!pendingJoin.value) return;
    const { ssid, passphrase } = pendingJoin.value;
    pendingJoin.value = null;
    await joinNetwork(ssid, passphrase);
}

async function joinManual() {
    if (!joinSsid.value) return;
    await joinNetwork(joinSsid.value.trim(), joinPassphrase.value || null);
}

async function joinNetwork(ssid, passphrase) {
    joining.value = true;
    try {
        const res = await window.api.post(apiPath("/locallink/wifi/join"), {
            ssid,
            passphrase,
        });
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        if (!data.ok && data.status !== "requested") {
            ToastUtils.error(data.error || t("tools.nearby.join_failed"));
            return;
        }
        joinStatus.value = data.status || "requested";
        ToastUtils.info(t("tools.nearby.join_requested"));
        startJoinPolling();
        await loadCapabilities();
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.join_failed"));
        }
    } finally {
        if (!isUnmounted) {
            joining.value = false;
        }
    }
}

function startJoinPolling() {
    if (isUnmounted) {
        return;
    }
    stopJoinPolling();
    let attempts = 0;
    joinPoll = setInterval(async () => {
        if (isUnmounted) {
            stopJoinPolling();
            return;
        }
        attempts += 1;
        await loadCapabilities();
        if (isUnmounted) {
            stopJoinPolling();
            return;
        }
        if (joinConnected.value || attempts >= 10 || capabilities.value?.join_status === "idle") {
            stopJoinPolling();
        }
    }, 3000);
}

function stopJoinPolling() {
    if (joinPoll) {
        clearInterval(joinPoll);
        joinPoll = null;
    }
}

async function leaveNetwork() {
    try {
        await window.api.post(apiPath("/locallink/wifi/leave"), {});
        if (isUnmounted) {
            return;
        }
        joinStatus.value = "idle";
        stopJoinPolling();
        await loadCapabilities();
        if (!isUnmounted) {
            ToastUtils.info(t("tools.nearby.left"));
        }
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.join_failed"));
        }
    }
}

async function loadP2pStatus() {
    try {
        const res = await window.api.get(apiPath("/locallink/p2p/status"));
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        p2pActive.value = Boolean(data.active);
        if (p2pActive.value && !p2pSsid.value) {
            p2pSsid.value = data.ssid || null;
        }
    } catch {
        if (!isUnmounted) {
            p2pActive.value = false;
        }
    }
}

async function startP2p() {
    startingP2p.value = true;
    try {
        const res = await window.api.post(apiPath("/locallink/p2p/start"), {});
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        if (!data.ok) {
            ToastUtils.error(data.error || t("tools.nearby.group_failed"));
            return;
        }
        p2pActive.value = true;
        p2pSsid.value = data.ssid;
        p2pPassphrase.value = data.passphrase;
        const payload = buildWifiQrPayload({
            ssid: p2pSsid.value,
            passphrase: p2pPassphrase.value,
        });
        if (payload) {
            try {
                const dataUrl = await QRCode.toDataURL(payload, { margin: 1, scale: 6 });
                if (isUnmounted) {
                    return;
                }
                p2pQrDataUrl.value = dataUrl;
            } catch {
                if (!isUnmounted) {
                    p2pQrDataUrl.value = null;
                }
            }
        } else {
            p2pQrDataUrl.value = null;
        }
        if (!isUnmounted) {
            ToastUtils.success(t("tools.nearby.group_started"));
        }
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.group_failed"));
        }
    } finally {
        if (!isUnmounted) {
            startingP2p.value = false;
        }
    }
}

async function stopP2p() {
    try {
        await window.api.post(apiPath("/locallink/p2p/stop"), {});
        if (isUnmounted) {
            return;
        }
        p2pActive.value = false;
        p2pSsid.value = null;
        p2pPassphrase.value = null;
        p2pQrDataUrl.value = null;
        ToastUtils.info(t("tools.nearby.group_stopped"));
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.group_failed"));
        }
    }
}

async function loadAwareStatus() {
    try {
        const res = await window.api.get(apiPath("/locallink/aware/status"));
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        awareStatus.value = {
            role: data.role || "off",
            session: Boolean(data.session),
            peers: finiteCount(data.peers),
            links: finiteCount(data.links),
        };
    } catch {
        if (!isUnmounted) {
            awareStatus.value = { role: "off", session: false, peers: 0, links: 0 };
        }
    }
}

async function startAware() {
    startingAware.value = true;
    try {
        const res = await window.api.post(apiPath("/locallink/aware/start"), {
            mode: awareMode.value,
        });
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        if (!data.ok) {
            ToastUtils.error(data.error || t("tools.nearby.aware_failed"));
            return;
        }
        awareStatus.value.role = awareMode.value;
        awareStatus.value.session = true;
        ToastUtils.success(t("tools.nearby.aware_started"));
        startAwarePolling();
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.aware_failed"));
        }
    } finally {
        if (!isUnmounted) {
            startingAware.value = false;
        }
    }
}

async function stopAware() {
    try {
        await window.api.post(apiPath("/locallink/aware/stop"), {});
        if (isUnmounted) {
            return;
        }
        awareStatus.value = { role: "off", session: false, peers: 0, links: 0 };
        stopAwarePolling();
        ToastUtils.info(t("tools.nearby.aware_stopped"));
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.aware_failed"));
        }
    }
}

let _nearbyVis = { hidden: false };
let _nearbyResume = { last: null };
let _nearbyVisibilityHandler = null;

function startAwarePolling() {
    if (isUnmounted) {
        return;
    }
    stopAwarePolling();
    awarePoll = setInterval(() => {
        if (isUnmounted || documentIsHidden()) {
            return;
        }
        loadAwareStatus();
    }, 3000);
}

function stopAwarePolling() {
    if (awarePoll) {
        clearInterval(awarePoll);
        awarePoll = null;
    }
}

async function loadNfcStatus() {
    try {
        const res = await window.api.get(apiPath("/locallink/nfc/status"));
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        nfcSharing.value = Boolean(data.sharing);
        nfcReading.value = Boolean(data.reading);
        if (typeof data.last_payload === "string" && data.last_payload) {
            nfcLastPayload.value = data.last_payload;
        }
    } catch {
        // status is best effort
    }
}

async function startNfcShare() {
    try {
        const res = await window.api.post(apiPath("/locallink/nfc/share"), {
            payload: nfcSharePayload.value,
        });
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        if (!data.ok) {
            ToastUtils.error(data.error || t("tools.nearby.nfc_failed"));
            return;
        }
        nfcSharing.value = true;
        ToastUtils.info(t("tools.nearby.nfc_sharing_note"));
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.nfc_failed"));
        }
    }
}

async function stopNfcShare() {
    try {
        await window.api.post(apiPath("/locallink/nfc/share"), { payload: null });
        if (isUnmounted) {
            return;
        }
        nfcSharing.value = false;
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.nfc_failed"));
        }
    }
}

async function startNfcRead() {
    try {
        const res = await window.api.post(apiPath("/locallink/nfc/read/start"), {});
        if (isUnmounted) {
            return;
        }
        const data = asObject(res.data) || {};
        if (!data.ok) {
            ToastUtils.error(data.error || t("tools.nearby.nfc_failed"));
            return;
        }
        nfcReading.value = true;
        nfcLastPayload.value = null;
        startNfcPolling();
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.nfc_failed"));
        }
    }
}

async function stopNfcRead() {
    try {
        await window.api.post(apiPath("/locallink/nfc/read/stop"), {});
        if (isUnmounted) {
            return;
        }
        nfcReading.value = false;
        stopNfcPolling();
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.error || t("tools.nearby.nfc_failed"));
        }
    }
}

function startNfcPolling() {
    if (isUnmounted) {
        return;
    }
    stopNfcPolling();
    nfcPoll = setInterval(() => {
        if (isUnmounted || documentIsHidden()) {
            return;
        }
        loadNfcStatus();
    }, 1500);
}

function stopNfcPolling() {
    if (nfcPoll) {
        clearInterval(nfcPoll);
        nfcPoll = null;
    }
}

function joinFromNfc() {
    const parsed = parseWifiQrPayload(nfcLastPayload.value);
    if (parsed) {
        pendingJoin.value = parsed;
    }
}

onMounted(async () => {
    isUnmounted = false;
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    permListener = (event) => {
        if (isUnmounted) {
            return;
        }
        if (event?.detail?.group === "nearby_wifi") {
            nearbyWifiGranted.value = Boolean(event.detail.granted);
            loadCapabilities();
        }
    };
    window.addEventListener("meshchatx-android-permission", permListener);
    _nearbyVis = { hidden: documentIsHidden() };
    _nearbyResume = { last: null };
    _nearbyVisibilityHandler = () => {
        if (isUnmounted) {
            return;
        }
        const edge = noteVisibilityEdge(_nearbyVis, documentIsHidden());
        if (!edge.changed || !edge.becameVisible) {
            return;
        }
        if (!takeVisibleResume(_nearbyResume)) {
            return;
        }
        if (awarePoll) {
            loadAwareStatus();
        }
        if (nfcPoll) {
            loadNfcStatus();
        }
    };
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", _nearbyVisibilityHandler);
    }
    await refreshAll();
    if (isUnmounted) {
        return;
    }
    await Promise.all([loadP2pStatus(), loadAwareStatus(), loadNfcStatus()]);
});

onBeforeUnmount(() => {
    isUnmounted = true;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    nearbyLoadSeq += 1;
    capabilitiesLoadSeq += 1;
    scannerSeq += 1;
    isScannerDialogOpen.value = false;
    stopScanner();
    stopJoinPolling();
    stopAwarePolling();
    stopNfcPolling();
    // NFC emits only while this screen is open.
    if (nfcSharing.value) {
        window.api.post(apiPath("/locallink/nfc/share"), { payload: null }).catch(() => {});
    }
    if (nfcReading.value) {
        window.api.post(apiPath("/locallink/nfc/read/stop"), {}).catch(() => {});
    }
    if (permListener) {
        window.removeEventListener("meshchatx-android-permission", permListener);
    }
    if (_nearbyVisibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _nearbyVisibilityHandler);
    }
});

defineExpose({
    onQrScanned,
    pendingJoin,
    confirmJoin,
    startP2p,
    p2pActive,
    p2pSsid,
    awareMode,
    startAware,
    awareStatus,
    stopAwarePolling,
    nfcSharePayload,
    hotspotActive,
    hotspotSsid,
    hotspotPassphrase,
    nfcLastPayload,
    nfcPayloadJoinable,
    joinFromNfc,
    startNfcRead,
    loadAwareStatus,
    openScannerDialog,
    closeScannerDialog,
    joinNetwork,
    capabilities,
    loadNfcStatus,
    loadCapabilities,
    refreshAll,
});
</script>
