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
defineOptions({ name: "NearbyPage" });

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToolsPageHeader from "./ToolsPageHeader.vue";

import { useNearbyPage } from "./useNearbyPage.js";

const {
    asObject,
    finiteCount,
    stopStreamTracks,
    onIdentitySwitched,
    refreshAll,
    loadCapabilities,
    loadHotspotStatus,
    loadInterfaces,
    requestNearbyPermission,
    startHotspot,
    stopHotspot,
    rotateHotspot,
    renderWifiQr,
    copyValue,
    openScannerDialog,
    startScanner,
    detectQrLoop,
    onQrScanned,
    stopScanner,
    closeScannerDialog,
    confirmJoin,
    joinManual,
    joinNetwork,
    startJoinPolling,
    stopJoinPolling,
    leaveNetwork,
    loadP2pStatus,
    startP2p,
    stopP2p,
    loadAwareStatus,
    startAware,
    stopAware,
    startAwarePolling,
    stopAwarePolling,
    loadNfcStatus,
    startNfcShare,
    stopNfcShare,
    startNfcRead,
    stopNfcRead,
    startNfcPolling,
    stopNfcPolling,
    joinFromNfc,
    loading,
    capabilities,
    nearbyWifiGranted,
    requestingPermission,
    hotspotActive,
    hotspotSsid,
    hotspotPassphrase,
    startingHotspot,
    wifiQrDataUrl,
    joinSsid,
    joinPassphrase,
    joinStatus,
    joining,
    pendingJoin,
    isScannerDialogOpen,
    scannerError,
    scannerStream,
    autoInterfaceHint,
    androidBridge,
    cameraSupported,
    p2pActive,
    p2pSsid,
    p2pPassphrase,
    startingP2p,
    p2pQrDataUrl,
    awareMode,
    awareStatus,
    startingAware,
    nfcSharing,
    nfcReading,
    nfcLastPayload,
    scannerVideo,
    capabilityBadges,
    satelliteEnabled,
    canUseHotspot,
    canUseP2p,
    canUseAware,
    canUseNfc,
    awareActive,
    nfcSharePayload,
    nfcPayloadJoinable,
    joinConnected,
} = useNearbyPage();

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
