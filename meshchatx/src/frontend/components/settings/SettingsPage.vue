<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div v-if="config" class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas text-sem-fg">
        <div
            class="flex-1 overflow-y-auto overflow-x-hidden w-full min-w-0 px-3 sm:px-5 md:px-5 lg:px-8 py-4 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="space-y-0 w-full max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto min-w-0">
                <SettingsProfileHero
                    :config="config"
                    :on-display-name-change="onDisplayNameChange"
                    :on-display-name-blur="onDisplayNameBlur"
                    :copy-value="copyValue"
                />

                <!-- search bar: sticky, transparent so it blends into the page;
                     extra bottom gap keeps the divider off the sidebar -->
                <div class="sticky top-0 z-10 pt-3 pb-4 sm:pt-4 sm:pb-5 mb-4 border-b border-sem-border min-w-0">
                    <div class="relative w-full max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto min-w-0 px-0">
                        <SettingsSearchIcon />
                        <input
                            ref="settingsSearchInput"
                            :value="searchQuery"
                            type="search"
                            inputmode="search"
                            enterkeyhint="search"
                            autocomplete="off"
                            autocorrect="off"
                            autocapitalize="none"
                            spellcheck="false"
                            :aria-label="$t('settings.search_label')"
                            :class="[
                                'w-full bg-sem-surface border border-sem-border rounded-2xl py-3 pl-12 text-sm focus:ring-2 focus:ring-sem-focus focus:border-sem-focus-border outline-hidden transition-all shadow-xs',
                                settingsSearchActive ? 'pr-12' : 'pr-4',
                            ]"
                            :placeholder="$t('app.search_settings')"
                            @input="onSettingsSearchInput"
                            @change="onSettingsSearchInput"
                            @compositionend="onSettingsSearchCompositionEnd"
                            @keydown.esc.prevent="clearSettingsSearch"
                        />
                        <SettingsSearchClearButton
                            :settings-search-active="settingsSearchActive"
                            :clear-settings-search="clearSettingsSearch"
                        />
                    </div>
                    <SettingsSearchMatchCount
                        :settings-search-active="settingsSearchActive"
                        :has-search-results="hasSearchResults"
                        :settings-search-match-total="settingsSearchMatchTotal"
                    />
                </div>

                <SettingsSearchEmptyState
                    :settings-search-active="settingsSearchActive"
                    :has-search-results="hasSearchResults"
                    :settings-search-display="settingsSearchDisplay"
                    :clear-settings-search="clearSettingsSearch"
                />

                <!-- settings panel -->
                <div v-show="hasSearchResults" class="settings-panel">
                    <SettingsNav
                        :active-tab="settingsNavActiveTab"
                        :match-counts="settingsSearchActive ? settingsSearchMatchCounts : null"
                        :mode="settingsMode"
                        @select="onSettingsNavSelect"
                        @update:mode="onSettingsModeChange"
                    />
                    <div class="settings-panel__content">
                        <StrangerProtectionSettingsSection
                            :visible="showSection('strangerProtection')"
                            :config="config"
                            @block-attachments-change="onStrangerAttachmentBlockChange"
                            @block-all-change="onBlockAllFromStrangersChange"
                            @unknown-banner-change="onShowUnknownContactBannerChange"
                            @warn-links-change="onWarnOnStrangerLinksChange"
                        />

                        <BanishmentSettingsSection
                            :visible="showSection('banishment')"
                            :config="config"
                            @enabled-change="onBanishedEffectEnabledChange"
                            @text-change="onBanishedTextChange"
                            @color-change="onBanishedColorChange"
                        />

                        <StickersSettingsSection
                            v-model:replace-duplicates="stickerImportReplaceDuplicates"
                            :visible="showSection('stickers')"
                            :sticker-count="stickerCount"
                            @export="exportStickers"
                            @import="importStickers"
                        />

                        <GifsSettingsSection
                            v-model:replace-duplicates="gifImportReplaceDuplicates"
                            :visible="showSection('gifs')"
                            :gif-count="gifCount"
                            @export="exportGifs"
                            @import="importGifs"
                        />

                        <!-- Maintenance & Data -->
                        <section v-show="showSection('maintenance')" class="settings-section break-inside-avoid">
                            <SettingsMaintenanceHeader />
                            <div class="settings-section__body space-y-4">
                                <SettingsMessagePurgeCard
                                    v-model:message-age-purge-mode="messageAgePurgeMode"
                                    v-model:message-age-purge-days="messageAgePurgeDays"
                                    v-model:message-age-purge-before-date="messageAgePurgeBeforeDate"
                                    :message-age-purge-preview-count="messageAgePurgePreviewCount"
                                    :message-age-purge-preview-loading="messageAgePurgePreviewLoading"
                                    :message-age-purge-busy="messageAgePurgeBusy"
                                    :refresh-message-age-purge-preview="refreshMessageAgePurgePreview"
                                    :export-old-messages-archive="exportOldMessagesArchive"
                                    :purge-old-messages="purgeOldMessages"
                                />

                                <SettingsMaintenanceActions :maintenance-actions="maintenanceActions" />

                                <SettingsBackupLimitField
                                    :config="config"
                                    :on-backup-config-change="onBackupConfigChange"
                                />

                                <div class="grid grid-cols-2 gap-3 mt-4">
                                    <SettingsMessageTransferButtons
                                        :export-messages="exportMessages"
                                        :trigger-import="triggerImport"
                                    />
                                    <input
                                        ref="importFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="importMessages"
                                    />
                                </div>

                                <div class="grid grid-cols-2 gap-3 mt-2 pt-4 border-t border-sem-border">
                                    <SettingsFolderTransferButtons
                                        :export-folders="exportFolders"
                                        :trigger-folder-import="triggerFolderImport"
                                    />
                                    <input
                                        ref="importFolderFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="importFolders"
                                    />
                                </div>

                                <div class="grid grid-cols-2 gap-3 mt-2 pt-4 border-t border-sem-border">
                                    <SettingsFavouriteTransferButtons
                                        :export-nomadnet-favourites-layout="exportNomadnetFavouritesLayout"
                                        :trigger-nomadnet-favourites-import="triggerNomadnetFavouritesImport"
                                    />
                                    <input
                                        ref="nomadnetFavouritesImportFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="importNomadnetFavouritesLayoutFile"
                                    />
                                </div>
                            </div>
                        </section>

                        <SettingsSectionList
                            v-model:exposure-ack-firewall="exposureAckFirewall"
                            v-model:exposure-ack-vpn="exposureAckVpn"
                            v-model:micron-wasm-update-modal-open="micronWasmUpdateModalOpen"
                            v-model:rpc-key-visible="rpcKeyVisible"
                            v-model:screen-security-enabled="screenSecurityEnabled"
                            v-model:shortcuts-expanded="shortcutsExpanded"
                            v-model:lxmf-incoming-delivery-custom-amount="lxmfIncomingDeliveryCustomAmount"
                            v-model:lxmf-propagation-sync-limit-input-mb="lxmfPropagationSyncLimitInputMb"
                            v-model:lxmf-propagation-transfer-limit-input-mb="lxmfPropagationTransferLimitInputMb"
                            v-model:lxmf-incoming-delivery-custom-unit="lxmfIncomingDeliveryCustomUnit"
                            v-model:lxmf-incoming-delivery-preset="lxmfIncomingDeliveryPreset"
                            v-model:oidc-client-secret="oidcClientSecret"
                            v-model:remote-management-allowed-text="remoteManagementAllowedText"
                            v-model:settings-mgmt-identity-path="settingsMgmtIdentityPath"
                            v-model:visualiser-renderer="visualiserRenderer"
                            v-model:visualiser-view-mode="visualiserViewMode"
                            v-model:android-remote-backend-url="androidRemoteBackendUrl"
                            :show-section="showSection"
                            :run-self-test="runSelfTest"
                            :toggle-self-test-reason="toggleSelfTestReason"
                            :update-config="updateConfig"
                            :reload-rns="reloadRns"
                            :get-shortcut-keys="getShortcutKeys"
                            :save-shortcut="saveShortcut"
                            :delete-shortcut="deleteShortcut"
                            :save-android-block-screenshots="saveAndroidBlockScreenshots"
                            :save-android-clear-clipboard-on-background="saveAndroidClearClipboardOnBackground"
                            :apply-android-remote-backend="applyAndroidRemoteBackend"
                            :clear-android-remote-backend="clearAndroidRemoteBackend"
                            :share-android-apk="shareAndroidApk"
                            :flush-archived-pages="flushArchivedPages"
                            :copy-rpc-config-snippet="copyRpcConfigSnippet"
                            :save-remote-management-allowed="saveRemoteManagementAllowed"
                            :paste-preferred-propagation-node-hash="pastePreferredPropagationNodeHash"
                            :clear-preferred-propagation-node-hash="clearPreferredPropagationNodeHash"
                            :save-preferred-propagation-node-hash="savePreferredPropagationNodeHash"
                            :clear-oidc-secret="clearOidcSecret"
                            :revoke-telemetry-trust="revokeTelemetryTrust"
                            :persist-exposure-acknowledgements="persistExposureAcknowledgements"
                            :format-seconds-ago-for-i18n="formatSecondsAgoForI18n"
                            :format-byte-size="formatByteSize"
                            :on-telephone-enabled-change="onTelephoneEnabledChange"
                            :on-desktop-hardware-acceleration-enabled-change="
                                onDesktopHardwareAccelerationEnabledChange
                            "
                            :on-desktop-tray-enabled-change="onDesktopTrayEnabledChange"
                            :on-desktop-close-behavior-change="onDesktopCloseBehaviorChange"
                            :on-page-archiver-enabled-change-wrapper="onPageArchiverEnabledChangeWrapper"
                            :on-nomad-renderer-markdown-toggle="onNomadRendererMarkdownToggle"
                            :on-nomad-renderer-html-toggle="onNomadRendererHtmlToggle"
                            :on-nomad-renderer-plaintext-toggle="onNomadRendererPlaintextToggle"
                            :on-nomad-micron-wasm-toggle="onNomadMicronWasmToggle"
                            :on-nomad-micron-default-engine-select="onNomadMicronDefaultEngineSelect"
                            :on-nomad-default-page-path-change="onNomadDefaultPagePathChange"
                            :on-nomad-image-loading-policy-change="onNomadImageLoadingPolicyChange"
                            :on-crawler-enabled-change="onCrawlerEnabledChange"
                            :on-crawler-config-change="onCrawlerConfigChange"
                            :on-theme-change="onThemeChange"
                            :on-theme-preset-change="onThemePresetChange"
                            :on-accent-color-change="onAccentColorChange"
                            :on-custom-canvas-color-change="onCustomCanvasColorChange"
                            :on-custom-surface-color-change="onCustomSurfaceColorChange"
                            :on-messages-sidebar-position-change="onMessagesSidebarPositionChange"
                            :on-app-sidebar-layout-change="onAppSidebarLayoutChange"
                            :on-message-font-size-change="onMessageFontSizeChange"
                            :on-message-icon-size-change="onMessageIconSizeChange"
                            :on-ui-transparency-change="onUiTransparencyChange"
                            :on-ui-glass-enabled-change="onUiGlassEnabledChange"
                            :on-messages-multi-pane-enabled-change="onMessagesMultiPaneEnabledChange"
                            :on-nomad-tabs-enabled-change="onNomadTabsEnabledChange"
                            :on-nomad-private-tabs-enabled-change="onNomadPrivateTabsEnabledChange"
                            :on-nomad-history-enabled-change="onNomadHistoryEnabledChange"
                            :on-ui-font-family-change="onUiFontFamilyChange"
                            :on-ui-custom-font-change="onUiCustomFontChange"
                            :on-rrc-enabled-change="onRrcEnabledChange"
                            :on-rrc-unread-badges-enabled-change="onRrcUnreadBadgesEnabledChange"
                            :reset-appearance-defaults="resetAppearanceDefaults"
                            :on-detailed-outbound-send-status-change="onDetailedOutboundSendStatusChange"
                            :on-outbound-transfer-progress-enabled-change="onOutboundTransferProgressEnabledChange"
                            :on-message-timestamp-grouping-change="onMessageTimestampGroupingChange"
                            :on-message-bubble-color-change="onMessageBubbleColorChange"
                            :on-battery-saver-enabled-change="onBatterySaverEnabledChange"
                            :patch-battery-saver="patchBatterySaver"
                            :apply-battery-bitrate-limits-now="applyBatteryBitrateLimitsNow"
                            :restore-battery-bitrate-limits-now="restoreBatteryBitrateLimitsNow"
                            :on-live-transport-mode-change="onLiveTransportModeChange"
                            :on-webtransport-sidecar-change="onWebtransportSidecarChange"
                            :on-visualiser-renderer-change="onVisualiserRendererChange"
                            :on-visualiser-view-mode-change="onVisualiserViewModeChange"
                            :on-visualiser-show-disabled-change="onVisualiserShowDisabledChange"
                            :on-visualiser-show-discovered-change="onVisualiserShowDiscoveredChange"
                            :on-map-overlay-limit-change="onMapOverlayLimitChange"
                            :on-language-section-change="onLanguageSectionChange"
                            :on-announce-store-toggle="onAnnounceStoreToggle"
                            :on-announce-limits-change="onAnnounceLimitsChange"
                            :on-limited-bandwidth-enabled-change="onLimitedBandwidthEnabledChange"
                            :on-is-transport-enabled-change-wrapper="onIsTransportEnabledChangeWrapper"
                            :on-share-instance-change="onShareInstanceChange"
                            :on-respond-to-probes-change="onRespondToProbesChange"
                            :on-enable-remote-management-change="onEnableRemoteManagementChange"
                            :on-settings-mgmt-identity-hash="onSettingsMgmtIdentityHash"
                            :on-shared-instance-type-change="onSharedInstanceTypeChange"
                            :on-instance-name-change="onInstanceNameChange"
                            :on-show-suggested-community-interfaces-change-wrapper="
                                onShowSuggestedCommunityInterfacesChangeWrapper
                            "
                            :on-local-message-auto-delete-enabled-change="onLocalMessageAutoDeleteEnabledChange"
                            :on-local-message-auto-delete-params-change="onLocalMessageAutoDeleteParamsChange"
                            :on-screen-security-change="onScreenSecurityChange"
                            :on-privacy-mode-change="onPrivacyModeChange"
                            :on-multi-session-warning-change="onMultiSessionWarningChange"
                            :on-local-hops-delta-change="onLocalHopsDeltaChange"
                            :on-tuning-change="onTuningChange"
                            :on-auth-enabled-change="onAuthEnabledChange"
                            :on-oidc-enabled-change="onOidcEnabledChange"
                            :on-oidc-config-change="onOidcConfigChange"
                            :on-oidc-secret-change="onOidcSecretChange"
                            :on-web-ui-allowlist-change="onWebUiAllowlistChange"
                            :on-gitea-config-change="onGiteaConfigChange"
                            :on-csp-config-change="onCspConfigChange"
                            :on-delivery-helptips-enabled-change-wrapper="onDeliveryHelptipsEnabledChangeWrapper"
                            :on-auto-resend-failed-messages-when-announce-received-change-wrapper="
                                onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper
                            "
                            :on-allow-auto-resending-failed-messages-with-attachments-change-wrapper="
                                onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper
                            "
                            :on-auto-send-failed-messages-to-propagation-node-change-wrapper="
                                onAutoSendFailedMessagesToPropagationNodeChangeWrapper
                            "
                            :on-inbound-stamps-enabled-change="onInboundStampsEnabledChange"
                            :on-lxmf-inbound-stamp-cost-change="onLxmfInboundStampCostChange"
                            :on-lxmf-flood-protection-enabled-change="onLxmfFloodProtectionEnabledChange"
                            :on-lxmf-flood-threshold-change="onLxmfFloodThresholdChange"
                            :on-lxmf-flood-max-stamp-cost-change="onLxmfFloodMaxStampCostChange"
                            :on-lxmf-flood-cooldown-change="onLxmfFloodCooldownChange"
                            :on-lxmf-local-propagation-node-enabled-change-wrapper="
                                onLxmfLocalPropagationNodeEnabledChangeWrapper
                            "
                            :on-lxmf-preferred-propagation-node-auto-select-change="
                                onLxmfPreferredPropagationNodeAutoSelectChange
                            "
                            :on-lxmf-preferred-propagation-node-destination-hash-change="
                                onLxmfPreferredPropagationNodeDestinationHashChange
                            "
                            :on-lxmf-preferred-propagation-node-auto-sync-interval-seconds-change="
                                onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange
                            "
                            :on-lxmf-incoming-delivery-preset-change="onLxmfIncomingDeliveryPresetChange"
                            :on-lxmf-incoming-delivery-custom-change="onLxmfIncomingDeliveryCustomChange"
                            :on-lxmf-propagation-transfer-limit-change="onLxmfPropagationTransferLimitChange"
                            :on-lxmf-propagation-sync-limit-change="onLxmfPropagationSyncLimitChange"
                            :on-lxmf-propagation-node-stamp-cost-change="onLxmfPropagationNodeStampCostChange"
                            :on-lxmf-propagation-sequential-validation-change="
                                onLxmfPropagationSequentialValidationChange
                            "
                            :on-lxmf-propagation-static-peers-bypass-change="onLxmfPropagationStaticPeersBypassChange"
                            :on-lxmf-propagation-max-inbound-syncs-change="onLxmfPropagationMaxInboundSyncsChange"
                            :on-preferred-propagation-node-paste="onPreferredPropagationNodePaste"
                            :UPDATE_SYSTEM_ROLLOUT="UPDATE_SYSTEM_ROLLOUT"
                            :is-mesh-chat-x-android="isMeshChatXAndroid"
                            :self-test-running="selfTestRunning"
                            :all-self-test-checks-passed="allSelfTestChecksPassed"
                            :micron-wasm-bundled-in-build="micronWasmBundledInBuild"
                            :micron-wasm-release-is-override="micronWasmReleaseIsOverride"
                            :reticulum-instance-saving="reticulumInstanceSaving"
                            :screen-security-saving="screenSecuritySaving"
                            :show-windows-screen-security="showWindowsScreenSecurity"
                            :inbound-stamps-enabled="inboundStampsEnabled"
                            :reloading-rns="reloadingRns"
                            :visualiser-show-disabled-interfaces="visualiserShowDisabledInterfaces"
                            :visualiser-show-discovered-interfaces="visualiserShowDiscoveredInterfaces"
                            :battery-bitrate-busy="batteryBitrateBusy"
                            :android-remote-backend-active="androidRemoteBackendActive"
                            :is-android-location-source-available="isAndroidLocationSourceAvailable"
                            :is-self-test-reason-expanded="isSelfTestReasonExpanded"
                            :self-test-results="selfTestResults"
                            :self-test-checks="selfTestChecks"
                            :battery-interface-rows="batteryInterfaceRows"
                            :trusted-telemetry-peers="trustedTelemetryPeers"
                            :map-overlay-limit-fields="mapOverlayLimitFields"
                            :config="config"
                            :android-shell-privacy="androidShellPrivacy"
                            :desktop-close-settings="desktopCloseSettings"
                            :battery-saver="batterySaver"
                            :reticulum-instance="reticulumInstance"
                            :server-security="serverSecurity"
                            :config-store="configStore"
                            :message-icon-preview-style="messageIconPreviewStyle"
                            :micron-wasm-release-label="micronWasmReleaseLabel"
                            :oidc-redirect-uri="oidcRedirectUri"
                            :settings-mgmt-identity-hash="settingsMgmtIdentityHash"
                            :displayed-rpc-config-snippet="displayedRpcConfigSnippet"
                            :android-effective-backend-url="androidEffectiveBackendUrl"
                            :reload-rns-status-message="reloadRnsStatusMessage"
                        />
                    </div>
                </div>
            </div>
        </div>
        <micron-wasm-update-modal v-model="micronWasmUpdateModalOpen" @saved="onMicronWasmOverrideSaved" />
    </div>
</template>

<script setup>
import {
    computed,
    getCurrentInstance,
    nextTick,
    onBeforeUnmount,
    onMounted,
    reactive,
    ref,
    shallowRef,
    watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useConfigStore } from "../../js/stores/configStore";
import Utils from "../../js/Utils";
import WebSocketConnection from "../../js/WebSocketConnection";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { copyValue } from "./settingsCopyValue.js";
import {
    onDetailedOutboundSendStatusChange,
    onOutboundTransferProgressEnabledChange,
    onMessageTimestampGroupingChange,
} from "./settingsDisplayToggles.js";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { readTextFromClipboard } from "../../js/clipboardUtils.js";
import { importMessagesFromFile } from "../../js/messageImport";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import SettingsSearchEmptyState from "./SettingsSearchEmptyState.vue";
import SettingsSearchClearButton from "./SettingsSearchClearButton.vue";
import SettingsSearchIcon from "./SettingsSearchIcon.vue";
import SettingsSearchMatchCount from "./SettingsSearchMatchCount.vue";
import Toggle from "../forms/Toggle.vue";
import ManagementIdentityPicker from "../tools/ManagementIdentityPicker.vue";
import ShortcutRecorder from "./ShortcutRecorder.vue";
import SettingsProfileHero from "./SettingsProfileHero.vue";
import SettingsMessagePurgeCard from "./SettingsMessagePurgeCard.vue";
import SettingsMaintenanceActions from "./SettingsMaintenanceActions.vue";
import SettingsMaintenanceHeader from "./SettingsMaintenanceHeader.vue";
import SettingsBackupLimitField from "./SettingsBackupLimitField.vue";
import SettingsMessageTransferButtons from "./SettingsMessageTransferButtons.vue";
import SettingsFolderTransferButtons from "./SettingsFolderTransferButtons.vue";
import SettingsFavouriteTransferButtons from "./SettingsFavouriteTransferButtons.vue";
import SettingsSectionBlock from "./SettingsSectionBlock.vue";
import SettingsSectionList from "./SettingsSectionList.vue";
import StrangerProtectionSettingsSection from "./sections/StrangerProtectionSettingsSection.vue";
import BanishmentSettingsSection from "./sections/BanishmentSettingsSection.vue";
import StickersSettingsSection from "./sections/StickersSettingsSection.vue";
import GifsSettingsSection from "./sections/GifsSettingsSection.vue";
import SettingsNav from "./SettingsNav.vue";
import KeyboardShortcuts from "../../js/KeyboardShortcuts";
import DesktopUtils from "../../js/DesktopUtils";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import {
    numOrNull,
    sanitizeColorConfigFields as normalizeConfigColors,
    fetchMergedConfig,
    patchServerConfig,
    publishPatchedConfig,
} from "../../js/settings/settingsConfigService";
import { applyAppearanceTheme } from "../../theme/themeEngine.js";
import { getUiI18n, normalizeUiLocaleCode, setLocale } from "../../js/localeLoader.js";
import { useSettingsShellHandlers } from "./useSettingsShellHandlers.js";
import { useSettingsAppearanceHandlers } from "./useSettingsAppearanceHandlers.js";
import { useSettingsDataHandlers } from "./useSettingsDataHandlers.js";
import { applyTransportMode } from "../../js/settings/settingsTransportService";
import * as maintenanceClient from "../../js/settings/settingsMaintenanceClient";
import { useMessageAgePurge } from "../../js/settings/useMessageAgePurge.js";
import { useSelfTest } from "../../js/settings/useSelfTest.js";
import { useBatterySaver } from "../../js/settings/useBatterySaver.js";
import { useReticulumInstance } from "../../js/settings/useReticulumInstance.js";
import {
    loadVisualiserDisplayPrefs,
    normalizeVisualiserViewMode,
    persistVisualiserShowDisabled,
    persistVisualiserShowDiscovered,
    persistVisualiserRenderer,
    persistVisualiserViewMode,
} from "../../js/settings/settingsVisualiserPrefs";
import {
    incomingDeliveryBytesFromCustom,
    incomingDeliveryBytesFromPresetKey,
    syncIncomingDeliveryFieldsFromBytes,
} from "../../js/settings/incomingDeliveryLimit";
import { bytesToMb, mbToBytes, formatByteSize } from "../../js/settings/settingsByteFormat.js";
import { normalizeRetentionValue } from "../../js/localMessageRetention";
import { matchesSettingSearch, matchesSettingSearchFuzzy, normalizeSearchString } from "../../js/settingsSearchUtils";
import {
    ALL_SETTINGS_SECTIONS,
    DEFAULT_SETTINGS_TAB,
    getSettingsTab,
    isAdvancedSettingsSection,
    normalizeSettingsTabId,
    SETTINGS_TABS,
    settingsSectionBelongsToTab,
    settingsSectionSearchExtras,
    settingsTabHasVisibleSections,
} from "../../js/settings/settingsTabs.js";
import { getAllSettingsSectionKeywords } from "../../js/registries/settingsSectionRegistry";
import { isMicronWasmBundled } from "../../js/MicronWasmLoader.js";
import { isAndroidLocationSupported } from "../../js/androidLocation.js";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import { getMicronWasmRuntimeOverride } from "../../js/MicronWasmRuntimeOverride.js";
import { getEffectiveMicronWasmReleaseLabel, MICRON_WASM_OVERRIDE_CHANGED_EVENT } from "../../js/micronWasmVersion.js";
import MicronWasmUpdateModal from "./MicronWasmUpdateModal.vue";
import { loadNomadFavouritesLayout, saveNomadFavouritesLayout } from "../../js/nomadFavouritesLayoutStore.js";
import {
    UPDATE_SYSTEM_ROLLOUT,
    getKeyboardShortcuts,
    normalizeNomadnetFavouritesLayoutShape,
    parseNomadnetFavouritesImportData,
    sectionAvailable,
} from "../../js/settings/settingsPageFormat.js";
import { useTranslateUi } from "../../js/localeLoader.js";
import { buildSettingsPageExpose } from "./settingsPageExpose.js";

defineOptions({ name: "SettingsPage" });

const formatSecondsAgoForI18n = Utils.formatSecondsAgoForI18n;

const instance = getCurrentInstance();
const ownerInstance = instance;
const exposeI18n = shallowRef(null);
function resolveComponentI18n() {
    const inst = getCurrentInstance() ?? ownerInstance;
    return exposeI18n.value ?? inst?.proxy?.$i18n ?? getUiI18n();
}
const injectedRouter = useRouter();
const injectedRoute = useRoute();
function resolveRouter() {
    return instance?.proxy?.$router ?? injectedRouter;
}
function resolveRoute() {
    return instance?.proxy?.$route ?? injectedRoute ?? { query: {}, params: {}, meta: {} };
}
const configStore = useConfigStore();
const t = useTranslateUi();
const settingsSearchInput = ref(null);
const importFile = ref(null);
const importFolderFile = ref(null);
const nomadnetFavouritesImportFile = ref(null);
const shortcutsExpanded = ref(typeof window !== "undefined" ? window.innerWidth >= 1024 : true);
const config = reactive({
    display_name: "",
    identity_hash: "",
    lxmf_address_hash: "",
    theme: "system",
    theme_preset: "default",
    accent_color: null,
    custom_canvas_color: null,
    custom_surface_color: null,
    is_transport_enabled: false,
    auto_resend_failed_messages_when_announce_received: null,
    allow_auto_resending_failed_messages_with_attachments: null,
    auto_send_failed_messages_to_propagation_node: null,
    delivery_helptips_enabled: true,
    show_suggested_community_interfaces: null,
    lxmf_delivery_transfer_limit_in_bytes: 1000 * 1000 * 10,
    lxmf_propagation_transfer_limit_in_bytes: 1000 * 256,
    lxmf_propagation_sync_limit_in_bytes: 1000 * 10240,
    lxmf_local_propagation_node_enabled: null,
    lxmf_propagation_sequential_validation: true,
    lxmf_propagation_static_peers_bypass_sequential: true,
    lxmf_propagation_max_inbound_syncs: 3,
    lxmf_preferred_propagation_node_destination_hash: null,
    lxmf_preferred_propagation_node_auto_select: null,
    archives_max_storage_gb: 1,
    backup_max_count: 5,
    block_attachments_from_strangers: true,
    block_all_from_strangers: false,
    show_unknown_contact_banner: true,
    warn_on_stranger_links: true,
    banished_effect_enabled: true,
    banished_text: "BANISHED",
    banished_color: "#dc2626",
    blackhole_integration_enabled: true,
    announce_store_lxmf_delivery: true,
    announce_store_lxst_telephony: true,
    announce_store_nomadnetwork_node: true,
    announce_store_lxmf_propagation: true,
    announce_store_map_data: false,
    announce_max_stored_lxmf_delivery: 1000,
    announce_max_stored_nomadnetwork_node: 1000,
    announce_max_stored_lxmf_propagation: 1000,
    announce_max_stored_map_data: 1000,
    announce_fetch_limit_lxmf_delivery: 500,
    announce_fetch_limit_nomadnetwork_node: 500,
    announce_fetch_limit_lxmf_propagation: 500,
    announce_fetch_limit_map_data: 500,
    announce_search_max_fetch: 2000,
    discovered_interfaces_max_return: 500,
    message_font_size: 14,
    messages_sidebar_position: "left",
    messages_multi_pane_enabled: true,
    nomad_tabs_enabled: true,
    nomad_private_tabs_enabled: true,
    nomad_history_enabled: true,
    rrc_enabled: true,
    rrc_unread_badges_enabled: true,
    message_icon_size: 28,
    ui_transparency: 0,
    ui_glass_enabled: true,
    live_transport_mode: "auto",
    webtransport_sidecar_enabled: false,
    message_outbound_bubble_color: "#4f46e5",
    message_inbound_bubble_color: null,
    message_failed_bubble_color: "#ef4444",
    message_waiting_bubble_color: "#e5e7eb",
    telephone_tone_generator_enabled: true,
    telephone_tone_generator_volume: 50,
    location_source: "disabled",
    location_manual_lat: "0.0",
    location_manual_lon: "0.0",
    location_manual_alt: "0.0",
    map_default_lat: "0.0",
    map_default_lon: "0.0",
    map_default_zoom: 2,
    map_tile_server_url: "https://s3.quad4.io/pmtiles/planet.pmtiles",
    map_nominatim_api_url: "https://geocoder.quad4.io",
    map_offline_enabled: true,
    map_tile_cache_enabled: true,
    map_coordinate_format: "wgs84",
    map_overlay_max_bytes: 8 * 1024 * 1024,
    map_overlay_max_features: 50000,
    map_overlay_max_kmz_uncompressed_bytes: 16 * 1024 * 1024,
    map_overlay_max_sources: 64,
    map_overlay_max_concurrent_jobs: 2,
    map_overlay_path_timeout_seconds: 30,
    map_overlay_transfer_timeout_seconds: 120,
    map_overlay_job_timeout_seconds: 300,
    map_overlay_max_retries: 3,
    map_overlay_retry_delay_seconds: 2,
    telemetry_enabled: false,
    limited_bandwidth_enabled: false,
    gitea_base_url: "",
    csp_extra_connect_src: "",
    csp_extra_img_src: "",
    csp_extra_frame_src: "",
    csp_extra_script_src: "",
    csp_extra_style_src: "",
    nomad_render_markdown_enabled: true,
    nomad_render_html_enabled: true,
    nomad_render_plaintext_enabled: true,
    nomad_micron_wasm_enabled: true,
    nomad_micron_default_engine: "js",
    nomad_default_page_path: "/page/index.mu",
    local_message_auto_delete_enabled: false,
    local_message_auto_delete_value: 30,
    local_message_auto_delete_unit: "days",
    privacy_mode_enabled: false,
    multi_session_warning_enabled: true,
    translation_models_url: "https://s3.quad4.io/firefox-models",
});
const serverSecurity = reactive({
    listen_host: null,
    listen_port: null,
    https_enabled: true,
    is_loopback_bind: true,
    web_ui_ip_allowlist: "",
    auth_enabled: false,
    landlock_requested: false,
    landlock_active: false,
    landlock_kernel_supported: false,
    landlock_auto_enabled: false,
    landlock_disabled_by_env: false,
    appcontainer_requested: false,
    appcontainer_active: false,
    appcontainer_supported: false,
    appcontainer_auto_enabled: false,
    appcontainer_disabled_by_env: false,
    seccomp_requested: false,
    seccomp_active: false,
    seccomp_kernel_supported: false,
    seccomp_auto_enabled: false,
    seccomp_disabled_by_env: false,
});
const exposureAckFirewall = ref(false);
const exposureAckVpn = ref(false);
const oidcClientSecret = ref("");
const oidcSecretDirty = ref(false);
const oidcSecretClear = ref(false);
const lxmfIncomingDeliveryPreset = ref("10mb");
const lxmfIncomingDeliveryCustomAmount = ref(10);
const lxmfIncomingDeliveryCustomUnit = ref("mb");
const lxmfPropagationTransferLimitInputMb = ref(0.256);
const lxmfPropagationSyncLimitInputMb = ref(10.24);
const lastRememberedInboundStampCost = ref(8);
const shortcuts = ref([]);
const reloadingRns = ref(false);
const reloadRnsStatusMessage = ref("");
const searchQuery = ref("");
const searchTabFilter = ref(null);
const settingsMode = ref("simple");
const activeSettingsTab = ref(DEFAULT_SETTINGS_TAB);
const micronWasmUpdateModalOpen = ref(false);
const micronWasmReleaseLabel = ref(null);
const micronWasmReleaseIsOverride = ref(false);
const trustedTelemetryPeers = ref([]);
const stickerCount = ref(0);
const stickerImportReplaceDuplicates = ref(false);
const gifCount = ref(0);
const gifImportReplaceDuplicates = ref(false);
const visualiserShowDisabledInterfaces = ref(false);
const visualiserShowDiscoveredInterfaces = ref(false);
const visualiserRenderer = ref("auto");
const visualiserViewMode = ref("flat");
const rpcKeyVisible = ref(false);
const desktopCloseSettings = reactive({
    closeBehavior: "ask",
    trayEnabled: true,
});
const screenSecurityEnabled = ref(false);
const screenSecuritySaving = ref(false);
const showWindowsScreenSecurity = ref(false);
const androidShellPrivacy = reactive({
    blockScreenshots: false,
    clearClipboardOnBackground: false,
});
const androidRemoteBackendUrl = ref("");
const androidEffectiveBackendUrl = ref("");
const androidRemoteBackendActive = ref(false);
let onWindowResize = null;

function replaceConfigState(next) {
    const source = next && typeof next === "object" ? next : {};
    for (const key of Object.keys(config)) {
        delete config[key];
    }
    Object.assign(config, source);
}

const __useMessageAgePurge = useMessageAgePurge({ t });
const {
    messageAgePurgeMode,
    messageAgePurgeDays,
    messageAgePurgeBeforeDate,
    messageAgePurgePreviewCount,
    messageAgePurgePreviewLoading,
    messageAgePurgeBusy,
    messageAgeFilterParams,
    refreshMessageAgePurgePreview,
    exportOldMessagesArchive,
    purgeOldMessages,
} = __useMessageAgePurge;
const __useSelfTest = useSelfTest({ t });
const {
    selfTestRunning,
    selfTestResults,
    selfTestExpandedReasons,
    isSelfTestReasonExpanded,
    toggleSelfTestReason,
    runSelfTest,
    selfTestChecks,
    allSelfTestChecksPassed,
} = __useSelfTest;
const __useBatterySaver = useBatterySaver({ t });
const {
    batterySaver,
    batteryInterfaceRows,
    batteryBitrateBusy,
    loadBatterySaverPrefsFromStorage,
    loadBatteryInterfaceRows,
    patchBatterySaver,
    onBatterySaverEnabledChange,
    onBatteryBitrateLimitChange,
    applyBatteryBitrateLimitsNow,
    restoreBatteryBitrateLimitsNow,
} = __useBatterySaver;
const __useReticulumInstance = useReticulumInstance({
    t,
    getRpcKeyVisible: () => rpcKeyVisible.value,
});
const {
    reticulumInstance,
    reticulumInstanceSaving,
    remoteManagementAllowedText,
    settingsMgmtIdentityPath,
    settingsMgmtIdentityHash,
    loadReticulumInstanceSettings,
    patchReticulumInstance,
    onShareInstanceChange,
    onLocalHopsDeltaChange,
    onRespondToProbesChange,
    onEnableRemoteManagementChange,
    saveRemoteManagementAllowed,
    onSettingsMgmtIdentityHash,
    onSharedInstanceTypeChange,
    onInstanceNameChange,
    onTuningChange,
    copyRpcConfigSnippet,
    displayedRpcConfigSnippet,
} = __useReticulumInstance;

const sectionKeywords = computed(() => {
    return getAllSettingsSectionKeywords();
});
const micronWasmBundledInBuild = computed(() => {
    return isMicronWasmBundled();
});
const oidcRedirectUri = computed(() => {
    return window.location.origin + apiPath("/auth/oidc/callback");
});
const maintenanceActions = computed(() => {
    return [
        {
            key: "messages",
            icon: "forum-remove-outline",
            title: "maintenance.clear_messages",
            desc: "maintenance.clear_messages_desc",
            handler: clearMessages,
        },
        {
            key: "duplicates",
            icon: "content-duplicate",
            title: "maintenance.clear_duplicates",
            desc: "maintenance.clear_duplicates_desc",
            handler: clearDuplicateMessages,
        },
        {
            key: "announces",
            icon: "broadcast-off",
            title: "maintenance.clear_announces",
            desc: "maintenance.clear_announces_desc",
            handler: clearAnnounces,
        },
        {
            key: "nomadnet_favs",
            icon: "bookmark-remove",
            title: "maintenance.clear_nomadnet_favs",
            desc: "maintenance.clear_nomadnet_favs_desc",
            handler: clearNomadnetFavorites,
        },
        {
            key: "lxmf_icons",
            icon: "account-off",
            title: "maintenance.clear_lxmf_icons",
            desc: "maintenance.clear_lxmf_icons_desc",
            handler: clearLxmfIcons,
        },
        {
            key: "stickers",
            icon: "emoticon-outline",
            title: "maintenance.clear_stickers",
            desc: "maintenance.clear_stickers_desc",
            handler: clearStickers,
        },
        {
            key: "gifs",
            icon: "file-gif-box",
            title: "maintenance.clear_gifs",
            desc: "maintenance.clear_gifs_desc",
            handler: clearGifs,
        },
        {
            key: "archives",
            icon: "delete-sweep",
            title: "maintenance.clear_archives",
            desc: "maintenance.clear_archives_desc",
            handler: clearArchives,
        },
        {
            key: "reticulum_docs",
            icon: "book-remove",
            title: "maintenance.clear_reticulum_docs",
            desc: "maintenance.clear_reticulum_docs_desc",
            handler: clearReticulumDocs,
        },
        {
            key: "path_table",
            icon: "map-marker-remove",
            title: "maintenance.clear_path_table",
            desc: "maintenance.clear_path_table_desc",
            handler: clearPathTable,
        },
    ];
});
const settingsSearchActive = computed(() => {
    return normalizeSearchString(searchQuery.value).length > 0;
});
const settingsSearchDisplay = computed(() => {
    return normalizeSearchString(searchQuery.value) || searchQuery.value;
});
const settingsSearchMatchedKeys = computed(() => {
    if (!settingsSearchActive.value) {
        return null;
    }
    const translate = (key) => t(key);
    const strict = ALL_SETTINGS_SECTIONS.filter(
        (key) => sectionAvailable(key) && matchesSettingSearch(sectionSearchTexts(key), translate, searchQuery.value)
    );
    if (strict.length > 0) {
        return new Set(strict);
    }
    return new Set(
        ALL_SETTINGS_SECTIONS.filter(
            (key) =>
                sectionAvailable(key) &&
                matchesSettingSearchFuzzy(sectionSearchTexts(key), translate, searchQuery.value)
        )
    );
});
const effectiveSettingsTab = computed(() => {
    if (settingsMode.value === "simple") {
        const tab = getSettingsTab(activeSettingsTab.value);
        if (!settingsTabHasVisibleSections(tab, "simple")) {
            const first = SETTINGS_TABS.find((t) => settingsTabHasVisibleSections(t, "simple"));
            if (first) {
                return first.id;
            }
        }
    }
    return activeSettingsTab.value;
});
const settingsNavActiveTab = computed(() => {
    if (settingsSearchActive.value) {
        const filter = searchTabFilter.value;
        if (filter && settingsSearchMatchCounts.value[filter] > 0) {
            return filter;
        }
        return "";
    }
    return effectiveSettingsTab.value;
});
const settingsSearchMatchCounts = computed(() => {
    /** @type {Record<string, number>} */
    const counts = {};
    const matched = settingsSearchMatchedKeys.value;
    for (const tab of SETTINGS_TABS) {
        counts[tab.id] = matched ? tab.sections.filter((sectionKey) => matched.has(sectionKey)).length : 0;
    }
    return counts;
});
const settingsSearchMatchTotal = computed(() => {
    return settingsSearchMatchedKeys.value ? settingsSearchMatchedKeys.value.size : 0;
});
const hasSearchResults = computed(() => {
    if (!settingsSearchActive.value) return true;
    return settingsSearchMatchTotal.value > 0;
});
const safeConfig = computed(() => {
    if (!config) {
        return {
            display_name: "",
            identity_hash: "",
            lxmf_address_hash: "",
            theme: "system",
            is_transport_enabled: false,
            location_source: "disabled",
            location_manual_lat: "0.0",
            location_manual_lon: "0.0",
            location_manual_alt: "0.0",
        };
    }
    return config;
});
const previewTextStyle = computed(() => {
    const size = config?.message_font_size || 14;
    return { "font-size": `${size}px` };
});
const messageIconPreviewStyle = computed(() => {
    const size = Number(config?.message_icon_size) || 28;
    return {
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        minHeight: `${size}px`,
        transition: "width 120ms linear, height 120ms linear",
    };
});
const inboundStampsEnabled = computed(() => {
    const c = config?.lxmf_inbound_stamp_cost;
    return (typeof c === "number" ? c : Number(c) || 0) > 0;
});
const mapOverlayLimitFields = computed(() => {
    return [
        {
            key: "map_overlay_max_bytes",
            labelKey: "app.map_overlay_max_bytes",
            min: 65536,
            max: 67108864,
        },
        {
            key: "map_overlay_max_features",
            labelKey: "app.map_overlay_max_features",
            min: 100,
            max: 500000,
        },
        {
            key: "map_overlay_max_kmz_uncompressed_bytes",
            labelKey: "app.map_overlay_max_kmz_uncompressed_bytes",
            min: 262144,
            max: 134217728,
        },
        {
            key: "map_overlay_max_sources",
            labelKey: "app.map_overlay_max_sources",
            min: 1,
            max: 256,
        },
        {
            key: "map_overlay_max_concurrent_jobs",
            labelKey: "app.map_overlay_max_concurrent_jobs",
            min: 1,
            max: 8,
        },
        {
            key: "map_overlay_path_timeout_seconds",
            labelKey: "app.map_overlay_path_timeout_seconds",
            min: 5,
            max: 300,
        },
        {
            key: "map_overlay_transfer_timeout_seconds",
            labelKey: "app.map_overlay_transfer_timeout_seconds",
            min: 15,
            max: 600,
        },
        {
            key: "map_overlay_job_timeout_seconds",
            labelKey: "app.map_overlay_job_timeout_seconds",
            min: 30,
            max: 1800,
        },
        {
            key: "map_overlay_max_retries",
            labelKey: "app.map_overlay_max_retries",
            min: 0,
            max: 10,
        },
        {
            key: "map_overlay_retry_delay_seconds",
            labelKey: "app.map_overlay_retry_delay_seconds",
            min: 1,
            max: 120,
        },
    ];
});
const isMeshChatXAndroid = computed(() => {
    return (
        typeof window !== "undefined" &&
        window.MeshChatXAndroid &&
        typeof window.MeshChatXAndroid.getPlatform === "function" &&
        window.MeshChatXAndroid.getPlatform() === "android"
    );
});
const isAndroidLocationSourceAvailable = computed(() => {
    return isAndroidLocationSupported();
});

const settingsMaintenanceLoaders = {
    loadStickerCount: null,
    loadGifCount: null,
};

const settingsShellApi = useSettingsShellHandlers({
    ownerInstance,
    resolveRoute,
    resolveRouter,
    replaceConfigState,
    t,
    config,
    serverSecurity,
    exposureAckFirewall,
    exposureAckVpn,
    desktopCloseSettings,
    showWindowsScreenSecurity,
    screenSecurityEnabled,
    screenSecuritySaving,
    visualiserShowDisabledInterfaces,
    visualiserShowDiscoveredInterfaces,
    visualiserRenderer,
    visualiserViewMode,
    trustedTelemetryPeers,
    searchQuery,
    searchTabFilter,
    settingsMode,
    activeSettingsTab,
    shortcuts,
    reloadingRns,
    reloadRnsStatusMessage,
    androidShellPrivacy,
    androidRemoteBackendUrl,
    androidEffectiveBackendUrl,
    androidRemoteBackendActive,
    lxmfIncomingDeliveryPreset,
    lxmfIncomingDeliveryCustomAmount,
    lxmfIncomingDeliveryCustomUnit,
    lxmfPropagationTransferLimitInputMb,
    lxmfPropagationSyncLimitInputMb,
    lastRememberedInboundStampCost,
    sectionKeywords,
    settingsSearchActive,
    settingsSearchMatchedKeys,
    settingsSearchMatchCounts,
    effectiveSettingsTab,
    isMeshChatXAndroid,
    mapOverlayLimitFields,
    loadBatteryInterfaceRows,
    loadReticulumInstanceSettings,
    loadStickerCount: () => settingsMaintenanceLoaders.loadStickerCount?.(),
    loadGifCount: () => settingsMaintenanceLoaders.loadGifCount?.(),
});
const {
    saveTimeouts,
    onIdentitySwitched,
    onLiveTransportModeChange,
    onWebtransportSidecarChange,
    loadDesktopCloseSettings,
    loadScreenSecuritySettings,
    onScreenSecurityChange,
    onDesktopTrayEnabledChange,
    onDesktopCloseBehaviorChange,
    loadVisualiserDisplayPrefsFromStorage,
    onVisualiserShowDisabledChange,
    onVisualiserShowDiscoveredChange,
    onVisualiserRendererChange,
    onVisualiserViewModeChange,
    getTrustedTelemetryPeers,
    revokeTelemetryTrust,
    onSettingsSearchInput,
    onSettingsSearchCompositionEnd,
    clearSettingsSearch,
    onSettingsSearchHotkey,
    onSettingsNavSelect,
    sectionSearchTexts,
    sectionMatchesQuery,
    shareAndroidApk,
    loadAndroidShellPrivacy,
    applyAndroidRemoteBackend,
    clearAndroidRemoteBackend,
    saveAndroidBlockScreenshots,
    saveAndroidClearClipboardOnBackground,
    matchesSearch,
    showSection,
    applyRouteTarget,
    selectSettingsTab,
    onSettingsModeChange,
    onConfigEvent,
    onKeyboardShortcutsEvent,
    onReloadStatusEvent,
    onWebsocketMessage,
    getConfig,
    loadExposureAcknowledgements,
    persistExposureAcknowledgements,
    getServerSecurity,
    onPrivacyModeChange,
    onMultiSessionWarningChange,
    onWebUiAllowlistChange,
    getShortcutKeys,
    saveShortcut,
    deleteShortcut,
    queueConfigSave,
    cancelConfigSave,
    cancelPendingConfigSaves,
    flushPendingConfigSaves,
    pendingConfigSaveKeys,
    configPreservingPendingSaves,
    onLimitedBandwidthEnabledChange,
    updateConfig,
    onMapOverlayLimitChange,
    syncLxmfTransferLimitInputs,
    sanitizeColorConfigFields,
    onAnnounceLimitsChange,
    onAnnounceStoreToggle,
    onThemeChange,
    onThemePresetChange,
    onAccentColorChange,
    onCustomCanvasColorChange,
    onCustomSurfaceColorChange,
    onMessagesSidebarPositionChange,
    onAppSidebarLayoutChange,
    onMessageFontSizeChange,
    onDisplayNameChange,
    onDisplayNameBlur,
    onMessageIconSizeChange,
    onUiTransparencyChange,
    onUiGlassEnabledChange,
    onMessagesMultiPaneEnabledChange,
    onNomadTabsEnabledChange,
    onNomadPrivateTabsEnabledChange,
    onNomadHistoryEnabledChange,
    onUiFontFamilyChange,
    onUiCustomFontChange,
    onRrcEnabledChange,
    onRrcUnreadBadgesEnabledChange,
} = settingsShellApi;

const settingsAppearanceApi = useSettingsAppearanceHandlers({
    t,
    config,
    resolveComponentI18n,
    replaceConfigState,
    lxmfIncomingDeliveryPreset,
    lxmfIncomingDeliveryCustomAmount,
    lxmfIncomingDeliveryCustomUnit,
    lxmfPropagationTransferLimitInputMb,
    lxmfPropagationSyncLimitInputMb,
    lastRememberedInboundStampCost,
    micronWasmReleaseLabel,
    micronWasmReleaseIsOverride,
    updateConfig,
    queueConfigSave,
    cancelConfigSave,
    syncLxmfTransferLimitInputs,
});
const {
    resetAppearanceDefaults,
    onMessageBubbleColorChange,
    onLanguageSectionChange,
    onLanguageChange,
    onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper,
    onDeliveryHelptipsEnabledChangeWrapper,
    onDeliveryHelptipsEnabledChange,
    onAutoResendFailedMessagesWhenAnnounceReceivedChange,
    onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper,
    onAllowAutoResendingFailedMessagesWithAttachmentsChange,
    onAutoSendFailedMessagesToPropagationNodeChangeWrapper,
    onAutoSendFailedMessagesToPropagationNodeChange,
    onShowSuggestedCommunityInterfacesChangeWrapper,
    onShowSuggestedCommunityInterfacesChange,
    onLxmfPreferredPropagationNodeDestinationHashChange,
    onPreferredPropagationNodePaste,
    pastePreferredPropagationNodeHash,
    clearPreferredPropagationNodeHash,
    savePreferredPropagationNodeHash,
    onLxmfPreferredPropagationNodeAutoSelectChange,
    onLxmfLocalPropagationNodeEnabledChangeWrapper,
    onLxmfLocalPropagationNodeEnabledChange,
    onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange,
    onLxmfIncomingDeliveryPresetChange,
    onLxmfIncomingDeliveryCustomChange,
    onLxmfPropagationTransferLimitChange,
    onLxmfPropagationSyncLimitChange,
    onInboundStampsEnabledChange,
    onLxmfInboundStampCostChange,
    onLxmfPropagationNodeStampCostChange,
    onLxmfPropagationSequentialValidationChange,
    onLxmfPropagationStaticPeersBypassChange,
    onLxmfPropagationMaxInboundSyncsChange,
    onLxmfFloodProtectionEnabledChange,
    onLxmfFloodThresholdChange,
    onLxmfFloodMaxStampCostChange,
    onLxmfFloodCooldownChange,
    onPageArchiverEnabledChangeWrapper,
    onPageArchiverConfigChange,
    onNomadRendererMarkdownToggle,
    onNomadRendererHtmlToggle,
    onNomadRendererPlaintextToggle,
    onNomadMicronWasmToggle,
    onNomadMicronDefaultEngineSelect,
    onMicronWasmOverrideSaved,
    refreshMicronWasmReleaseInfo,
    onNomadDefaultPagePathChange,
    onNomadImageLoadingPolicyChange,
    onStrangerAttachmentBlockChange,
    onBlockAllFromStrangersChange,
    onShowUnknownContactBannerChange,
    onWarnOnStrangerLinksChange,
    onLocalMessageAutoDeleteEnabledChange,
    onLocalMessageAutoDeleteParamsChange,
    onBanishedEffectEnabledChange,
    onBanishedTextChange,
    onBanishedColorChange,
    onBanishedConfigChange,
    onCrawlerEnabledChange,
    onCrawlerConfigChange,
} = settingsAppearanceApi;

const settingsDataApi = useSettingsDataHandlers({
    ownerInstance,
    resolveRouter,
    replaceConfigState,
    t,
    config,
    serverSecurity,
    oidcClientSecret,
    oidcSecretDirty,
    oidcSecretClear,
    reloadingRns,
    reloadRnsStatusMessage,
    stickerCount,
    stickerImportReplaceDuplicates,
    gifCount,
    gifImportReplaceDuplicates,
    configPreservingPendingSaves,
    loadReticulumInstanceSettings,
    updateConfig,
    queueConfigSave,
    getConfig,
});
const {
    onTelephoneEnabledChange,
    onDesktopOpenCallsInSeparateWindowChange,
    onDesktopHardwareAccelerationEnabledChange,
    onAuthEnabledChange,
    onOidcEnabledChange,
    onOidcSecretChange,
    clearOidcSecret,
    onOidcConfigChange,
    onGiteaConfigChange,
    onCspConfigChange,
    onBackupConfigChange,
    flushArchivedPages,
    onIsTransportEnabledChangeWrapper,
    onIsTransportEnabledChange,
    reloadRns,
    clearMessages,
    clearDuplicateMessages,
    clearAnnounces,
    clearNomadnetFavorites,
    clearLxmfIcons,
    clearStickers,
    loadStickerCount,
    exportStickers,
    importStickers,
    clearGifs,
    loadGifCount,
    exportGifs,
    importGifs,
    clearArchives,
    clearReticulumDocs,
    clearPathTable,
    exportMessages,
    triggerImport,
    importMessages,
    exportFolders,
    triggerFolderImport,
    importFolders,
    mergeNomadnetFavouritesSectionImport,
    exportNomadnetFavouritesLayout,
    triggerNomadnetFavouritesImport,
    importNomadnetFavouritesLayoutFile,
} = settingsDataApi;

settingsMaintenanceLoaders.loadStickerCount = loadStickerCount;
settingsMaintenanceLoaders.loadGifCount = loadGifCount;

watch(
    () => resolveRoute().query,
    () => {
        applyRouteTarget();
    }
);

onMounted(() => {
    // listen for websocket events
    onWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
    onWsEvent(WS_EVENTS.KEYBOARD_SHORTCUTS, onKeyboardShortcutsEvent);
    onWsEvent(WS_EVENTS.RETICULUM_RELOAD_STATUS, onReloadStatusEvent);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(MICRON_WASM_OVERRIDE_CHANGED_EVENT, refreshMicronWasmReleaseInfo);
    window.addEventListener("keydown", onSettingsSearchHotkey);

    getConfig();
    refreshMicronWasmReleaseInfo();
    getServerSecurity();
    loadExposureAcknowledgements();
    getTrustedTelemetryPeers();
    loadStickerCount();
    loadGifCount();
    loadVisualiserDisplayPrefsFromStorage();
    loadBatterySaverPrefsFromStorage();
    loadBatteryInterfaceRows();
    loadDesktopCloseSettings();
    loadScreenSecuritySettings();
    loadReticulumInstanceSettings();
    loadAndroidShellPrivacy();
    try {
        const savedMode = localStorage.getItem(STORAGE_KEYS.SETTINGS_MODE);
        if (savedMode === "simple" || savedMode === "advanced") {
            settingsMode.value = savedMode;
        }
    } catch {
        /* ignore */
    }
    applyRouteTarget();
});

onBeforeUnmount(() => {
    // stop listening for websocket events
    offWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
    offWsEvent(WS_EVENTS.KEYBOARD_SHORTCUTS, onKeyboardShortcutsEvent);
    offWsEvent(WS_EVENTS.RETICULUM_RELOAD_STATUS, onReloadStatusEvent);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(MICRON_WASM_OVERRIDE_CHANGED_EVENT, refreshMicronWasmReleaseInfo);
    window.removeEventListener("keydown", onSettingsSearchHotkey);
    // Fire any pending debounced saves instead of dropping the last
    // edits made before leaving the page.
    flushPendingConfigSaves();
});

defineExpose(
    buildSettingsPageExpose(
        {
            settingsShellApi,
            settingsAppearanceApi,
            settingsDataApi,
        },
        {
            activeSettingsTab,
            allSelfTestChecksPassed,
            androidEffectiveBackendUrl,
            androidRemoteBackendActive,
            androidRemoteBackendUrl,
            androidShellPrivacy,
            applyBatteryBitrateLimitsNow,
            batteryBitrateBusy,
            batteryInterfaceRows,
            batterySaver,
            bytesToMb,
            config,
            configStore,
            copyRpcConfigSnippet,
            copyValue,
            desktopCloseSettings,
            displayedRpcConfigSnippet,
            effectiveSettingsTab,
            exportOldMessagesArchive,
            exposureAckFirewall,
            exposureAckVpn,
            formatByteSize,
            getKeyboardShortcuts,
            gifCount,
            gifImportReplaceDuplicates,
            hasSearchResults,
            inboundStampsEnabled,
            isAndroidLocationSourceAvailable,
            isMeshChatXAndroid,
            isSelfTestReasonExpanded,
            lastRememberedInboundStampCost,
            loadBatteryInterfaceRows,
            loadBatterySaverPrefsFromStorage,
            loadReticulumInstanceSettings,
            lxmfIncomingDeliveryCustomAmount,
            lxmfIncomingDeliveryCustomUnit,
            lxmfIncomingDeliveryPreset,
            lxmfPropagationSyncLimitInputMb,
            lxmfPropagationTransferLimitInputMb,
            maintenanceActions,
            mapOverlayLimitFields,
            mbToBytes,
            messageAgeFilterParams,
            messageAgePurgeBeforeDate,
            messageAgePurgeBusy,
            messageAgePurgeDays,
            messageAgePurgeMode,
            messageAgePurgePreviewCount,
            messageAgePurgePreviewLoading,
            messageIconPreviewStyle,
            micronWasmBundledInBuild,
            micronWasmReleaseIsOverride,
            micronWasmReleaseLabel,
            micronWasmUpdateModalOpen,
            normalizeNomadnetFavouritesLayoutShape,
            oidcClientSecret,
            oidcRedirectUri,
            oidcSecretClear,
            oidcSecretDirty,
            onBatteryBitrateLimitChange,
            onBatterySaverEnabledChange,
            onDetailedOutboundSendStatusChange,
            onEnableRemoteManagementChange,
            onInstanceNameChange,
            onLocalHopsDeltaChange,
            onMessageTimestampGroupingChange,
            onOutboundTransferProgressEnabledChange,
            onRespondToProbesChange,
            onSettingsMgmtIdentityHash,
            onShareInstanceChange,
            onSharedInstanceTypeChange,
            onTuningChange,
            onWindowResize,
            parseNomadnetFavouritesImportData,
            patchBatterySaver,
            patchReticulumInstance,
            previewTextStyle,
            purgeOldMessages,
            refreshMessageAgePurgePreview,
            reloadRnsStatusMessage,
            reloadingRns,
            remoteManagementAllowedText,
            restoreBatteryBitrateLimitsNow,
            reticulumInstance,
            reticulumInstanceSaving,
            rpcKeyVisible,
            runSelfTest,
            safeConfig,
            saveRemoteManagementAllowed,
            screenSecurityEnabled,
            screenSecuritySaving,
            searchQuery,
            searchTabFilter,
            sectionAvailable,
            sectionKeywords,
            selfTestChecks,
            selfTestExpandedReasons,
            selfTestResults,
            selfTestRunning,
            serverSecurity,
            settingsMgmtIdentityHash,
            settingsMgmtIdentityPath,
            settingsMode,
            settingsNavActiveTab,
            settingsSearchActive,
            settingsSearchDisplay,
            settingsSearchMatchCounts,
            settingsSearchMatchTotal,
            settingsSearchMatchedKeys,
            shortcuts,
            shortcutsExpanded,
            showWindowsScreenSecurity,
            stickerCount,
            stickerImportReplaceDuplicates,
            toggleSelfTestReason,
            trustedTelemetryPeers,
            visualiserRenderer,
            visualiserShowDisabledInterfaces,
            visualiserShowDiscoveredInterfaces,
            visualiserViewMode,
            exposeI18n,
            $refs: instance?.proxy?.$refs,
        }
    )
);
</script>

<style scoped src="./settingsPage.css"></style>
