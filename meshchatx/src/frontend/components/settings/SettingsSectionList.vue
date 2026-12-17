<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->
<template>
    <SettingsSelfTestSection
        :show-section="showSection"
        :self-test-running="selfTestRunning"
        :self-test-results="selfTestResults"
        :self-test-checks="selfTestChecks"
        :all-self-test-checks-passed="allSelfTestChecksPassed"
        :run-self-test="runSelfTest"
        :is-self-test-reason-expanded="isSelfTestReasonExpanded"
        :toggle-self-test-reason="toggleSelfTestReason"
    />

    <PluginsSettingsSection :visible="showSection('plugins')" />
    <UpdatesSettingsSection v-if="UPDATE_SYSTEM_ROLLOUT" :visible="showSection('updates')" />

    <TelephonySettingsSection
        :visible="showSection('telephony')"
        :config="config"
        @enabled-change="onTelephoneEnabledChange"
    />

    <DesktopSettingsSection
        :visible="showSection('desktop')"
        :config="config"
        :desktop-close-settings="desktopCloseSettings"
        @hardware-acceleration-change="onDesktopHardwareAccelerationEnabledChange"
        @tray-enabled-change="onDesktopTrayEnabledChange"
        @close-behavior-change="onDesktopCloseBehaviorChange"
    />

    <AndroidSettingsSection
        v-if="isMeshChatXAndroid"
        :visible="showSection('android')"
        :android-shell-privacy="androidShellPrivacy"
        :remote-backend-url="androidRemoteBackendUrl"
        :effective-backend-url="androidEffectiveBackendUrl"
        :remote-backend-active="androidRemoteBackendActive"
        @update:block-screenshots="
            (v) => {
                androidShellPrivacy.blockScreenshots = v;
                saveAndroidBlockScreenshots();
            }
        "
        @update:clear-clipboard-on-background="
            (v) => {
                androidShellPrivacy.clearClipboardOnBackground = v;
                saveAndroidClearClipboardOnBackground();
            }
        "
        @update:remote-backend-url="(v) => (androidRemoteBackendUrl = v)"
        @apply-remote-backend="applyAndroidRemoteBackend"
        @clear-remote-backend="clearAndroidRemoteBackend"
        @share-apk="shareAndroidApk"
    />

    <ArchiverSettingsSection
        :visible="showSection('archiver')"
        :config="config"
        @enabled-change="onPageArchiverEnabledChangeWrapper"
        @config-change="
            (patch) => {
                Object.assign(config, patch);
                onPageArchiverConfigChange();
            }
        "
        @flush="flushArchivedPages"
    />

    <SettingsNomadRendererSection
        :show-section="showSection"
        :config="config"
        :micron-wasm-bundled-in-build="micronWasmBundledInBuild"
        :micron-wasm-release-label="micronWasmReleaseLabel"
        :micron-wasm-release-is-override="micronWasmReleaseIsOverride"
        v-model:micron-wasm-update-modal-open="micronWasmUpdateModalOpen"
        :on-nomad-renderer-markdown-toggle="onNomadRendererMarkdownToggle"
        :on-nomad-renderer-html-toggle="onNomadRendererHtmlToggle"
        :on-nomad-renderer-plaintext-toggle="onNomadRendererPlaintextToggle"
        :on-nomad-micron-wasm-toggle="onNomadMicronWasmToggle"
        :on-nomad-micron-default-engine-select="onNomadMicronDefaultEngineSelect"
        :on-nomad-default-page-path-change="onNomadDefaultPagePathChange"
        :on-nomad-image-loading-policy-change="onNomadImageLoadingPolicyChange"
    />

    <SettingsCrawlerSection
        :show-section="showSection"
        :config="config"
        :on-crawler-enabled-change="onCrawlerEnabledChange"
        :on-crawler-config-change="onCrawlerConfigChange"
    />

    <!-- Appearance -->
    <AppearanceSettingsSection
        :visible="showSection('appearance')"
        :config="config"
        :detailed-outbound-send-status="configStore.detailedOutboundSendStatus"
        :outbound-transfer-progress-enabled="configStore.outboundTransferProgressEnabled"
        :message-timestamp-grouping-enabled="configStore.messageTimestampGroupingEnabled"
        :message-icon-preview-style="messageIconPreviewStyle"
        @update-field="
            (p) => {
                config[p.key] = p.value;
            }
        "
        @theme-change="onThemeChange"
        @theme-preset-change="onThemePresetChange"
        @accent-color-change="onAccentColorChange"
        @custom-canvas-color-change="onCustomCanvasColorChange"
        @custom-surface-color-change="onCustomSurfaceColorChange"
        @messages-sidebar-position-change="onMessagesSidebarPositionChange"
        @app-sidebar-layout-change="onAppSidebarLayoutChange"
        @message-font-size-change="onMessageFontSizeChange"
        @message-icon-size-change="onMessageIconSizeChange"
        @ui-transparency-change="onUiTransparencyChange"
        @ui-glass-enabled-change="onUiGlassEnabledChange"
        @messages-multi-pane-enabled-change="onMessagesMultiPaneEnabledChange"
        @nomad-tabs-enabled-change="onNomadTabsEnabledChange"
        @nomad-private-tabs-enabled-change="onNomadPrivateTabsEnabledChange"
        @nomad-history-enabled-change="onNomadHistoryEnabledChange"
        @ui-font-family-change="onUiFontFamilyChange"
        @ui-custom-font-change="onUiCustomFontChange"
        @rrc-enabled-change="onRrcEnabledChange"
        @rrc-unread-badges-enabled-change="onRrcUnreadBadgesEnabledChange"
        @reset-appearance-defaults="resetAppearanceDefaults"
        @detailed-outbound-send-status-change="onDetailedOutboundSendStatusChange"
        @outbound-transfer-progress-enabled-change="onOutboundTransferProgressEnabledChange"
        @message-timestamp-grouping-change="onMessageTimestampGroupingChange"
        @bubble-color-change="onMessageBubbleColorChange"
    />

    <!-- Battery saver -->
    <BatterySettingsSection
        :visible="showSection('battery')"
        :battery-saver="batterySaver"
        :battery-interface-rows="batteryInterfaceRows"
        :battery-bitrate-busy="batteryBitrateBusy"
        @enabled-change="onBatterySaverEnabledChange"
        @patch="patchBatterySaver"
        @apply-bitrates="applyBatteryBitrateLimitsNow"
        @restore-bitrates="restoreBatteryBitrateLimitsNow"
    />

    <ExperimentalLiveSettingsSection
        :visible="showSection('experimentalLive')"
        :live-transport-mode="config.live_transport_mode || 'auto'"
        :sidecar-enabled="config.webtransport_sidecar_enabled === true"
        @mode-change="onLiveTransportModeChange"
        @sidecar-change="onWebtransportSidecarChange"
    />

    <VisualiserSettingsSection
        :visible="showSection('visualiser')"
        :renderer="visualiserRenderer"
        :view-mode="visualiserViewMode"
        :show-disabled-interfaces="visualiserShowDisabledInterfaces"
        :show-discovered-interfaces="visualiserShowDiscoveredInterfaces"
        @renderer-change="
            (v) => {
                visualiserRenderer = v;
                onVisualiserRendererChange();
            }
        "
        @view-mode-change="
            (v) => {
                visualiserViewMode = v;
                onVisualiserViewModeChange();
            }
        "
        @show-disabled-change="onVisualiserShowDisabledChange"
        @show-discovered-change="onVisualiserShowDiscoveredChange"
    />

    <SettingsLocationSection
        :show-section="showSection"
        :config="config"
        :update-config="updateConfig"
        :is-android-location-source-available="isAndroidLocationSourceAvailable"
        :map-overlay-limit-fields="mapOverlayLimitFields"
        :on-map-overlay-limit-change="onMapOverlayLimitChange"
    />

    <!-- Language -->
    <LanguageSettingsSection
        :visible="showSection('language')"
        :language="config.language"
        @change="onLanguageSectionChange"
    />

    <SettingsTranslationSection :show-section="showSection" :config="config" :update-config="updateConfig" />

    <SettingsNetworkSecuritySection
        :show-section="showSection"
        :config="config"
        :update-config="updateConfig"
        :on-announce-store-toggle="onAnnounceStoreToggle"
        :on-announce-limits-change="onAnnounceLimitsChange"
    />

    <BandwidthSettingsSection
        :visible="showSection('bandwidth')"
        :config="config"
        @enabled-change="onLimitedBandwidthEnabledChange"
    />

    <SettingsTransportSection
        :show-section="showSection"
        :config="config"
        :reticulum-instance="reticulumInstance"
        :reticulum-instance-saving="reticulumInstanceSaving"
        v-model:remote-management-allowed-text="remoteManagementAllowedText"
        v-model:settings-mgmt-identity-path="settingsMgmtIdentityPath"
        v-model:rpc-key-visible="rpcKeyVisible"
        :settings-mgmt-identity-hash="settingsMgmtIdentityHash"
        :displayed-rpc-config-snippet="displayedRpcConfigSnippet"
        :on-is-transport-enabled-change-wrapper="onIsTransportEnabledChangeWrapper"
        :on-share-instance-change="onShareInstanceChange"
        :on-respond-to-probes-change="onRespondToProbesChange"
        :on-enable-remote-management-change="onEnableRemoteManagementChange"
        :save-remote-management-allowed="saveRemoteManagementAllowed"
        :on-settings-mgmt-identity-hash="onSettingsMgmtIdentityHash"
        :on-shared-instance-type-change="onSharedInstanceTypeChange"
        :on-instance-name-change="onInstanceNameChange"
        :copy-rpc-config-snippet="copyRpcConfigSnippet"
    />

    <SettingsInterfacesSection
        :show-section="showSection"
        :config="config"
        :on-show-suggested-community-interfaces-change-wrapper="onShowSuggestedCommunityInterfacesChangeWrapper"
    />

    <BlockedSettingsSection :visible="showSection('blocked')" />

    <SettingsPrivacySection
        :show-section="showSection"
        :config="config"
        :reticulum-instance="reticulumInstance"
        :reticulum-instance-saving="reticulumInstanceSaving"
        :show-windows-screen-security="showWindowsScreenSecurity"
        v-model:screen-security-enabled="screenSecurityEnabled"
        :screen-security-saving="screenSecuritySaving"
        :trusted-telemetry-peers="trustedTelemetryPeers"
        :on-local-message-auto-delete-enabled-change="onLocalMessageAutoDeleteEnabledChange"
        :on-local-message-auto-delete-params-change="onLocalMessageAutoDeleteParamsChange"
        :on-screen-security-change="onScreenSecurityChange"
        :on-privacy-mode-change="onPrivacyModeChange"
        :on-multi-session-warning-change="onMultiSessionWarningChange"
        :on-local-hops-delta-change="onLocalHopsDeltaChange"
        :on-tuning-change="onTuningChange"
        :update-config="updateConfig"
        :revoke-telemetry-trust="revokeTelemetryTrust"
    />

    <SettingsAuthSection
        :show-section="showSection"
        :config="config"
        v-model:oidc-client-secret="oidcClientSecret"
        :oidc-redirect-uri="oidcRedirectUri"
        :on-auth-enabled-change="onAuthEnabledChange"
        :on-oidc-enabled-change="onOidcEnabledChange"
        :on-oidc-config-change="onOidcConfigChange"
        :on-oidc-secret-change="onOidcSecretChange"
        :clear-oidc-secret="clearOidcSecret"
    />

    <SettingsWebExposureSection
        :show-section="showSection"
        :server-security="serverSecurity"
        v-model:exposure-ack-firewall="exposureAckFirewall"
        v-model:exposure-ack-vpn="exposureAckVpn"
        :persist-exposure-acknowledgements="persistExposureAcknowledgements"
        :on-web-ui-allowlist-change="onWebUiAllowlistChange"
    />

    <SettingsSourcesSection
        :show-section="showSection"
        :config="config"
        :on-gitea-config-change="onGiteaConfigChange"
    />

    <SettingsCspSection :show-section="showSection" :config="config" :on-csp-config-change="onCspConfigChange" />

    <NotificationSoundSettings
        v-show="showSection('notificationSounds')"
        :config="config"
        :show-section="showSection('notificationSounds')"
        :update-config="updateConfig"
    />

    <SettingsMessagesSection
        :show-section="showSection"
        :config="config"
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
        :inbound-stamps-enabled="inboundStampsEnabled"
        :on-inbound-stamps-enabled-change="onInboundStampsEnabledChange"
        :on-lxmf-inbound-stamp-cost-change="onLxmfInboundStampCostChange"
        :on-lxmf-flood-protection-enabled-change="onLxmfFloodProtectionEnabledChange"
        :on-lxmf-flood-threshold-change="onLxmfFloodThresholdChange"
        :on-lxmf-flood-max-stamp-cost-change="onLxmfFloodMaxStampCostChange"
        :on-lxmf-flood-cooldown-change="onLxmfFloodCooldownChange"
    />

    <SettingsPropagationSection
        :show-section="showSection"
        :config="config"
        v-model:lxmf-incoming-delivery-preset="lxmfIncomingDeliveryPreset"
        v-model:lxmf-incoming-delivery-custom-amount="lxmfIncomingDeliveryCustomAmount"
        v-model:lxmf-incoming-delivery-custom-unit="lxmfIncomingDeliveryCustomUnit"
        v-model:lxmf-propagation-transfer-limit-input-mb="lxmfPropagationTransferLimitInputMb"
        v-model:lxmf-propagation-sync-limit-input-mb="lxmfPropagationSyncLimitInputMb"
        :format-seconds-ago-for-i18n="formatSecondsAgoForI18n"
        :format-byte-size="formatByteSize"
        :on-lxmf-local-propagation-node-enabled-change-wrapper="onLxmfLocalPropagationNodeEnabledChangeWrapper"
        :on-lxmf-preferred-propagation-node-auto-select-change="onLxmfPreferredPropagationNodeAutoSelectChange"
        :on-lxmf-preferred-propagation-node-destination-hash-change="
            onLxmfPreferredPropagationNodeDestinationHashChange
        "
        :save-preferred-propagation-node-hash="savePreferredPropagationNodeHash"
        :on-preferred-propagation-node-paste="onPreferredPropagationNodePaste"
        :paste-preferred-propagation-node-hash="pastePreferredPropagationNodeHash"
        :clear-preferred-propagation-node-hash="clearPreferredPropagationNodeHash"
        :on-lxmf-preferred-propagation-node-auto-sync-interval-seconds-change="
            onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange
        "
        :on-lxmf-incoming-delivery-preset-change="onLxmfIncomingDeliveryPresetChange"
        :on-lxmf-incoming-delivery-custom-change="onLxmfIncomingDeliveryCustomChange"
        :on-lxmf-propagation-transfer-limit-change="onLxmfPropagationTransferLimitChange"
        :on-lxmf-propagation-sync-limit-change="onLxmfPropagationSyncLimitChange"
        :on-lxmf-propagation-node-stamp-cost-change="onLxmfPropagationNodeStampCostChange"
        :on-lxmf-propagation-sequential-validation-change="onLxmfPropagationSequentialValidationChange"
        :on-lxmf-propagation-static-peers-bypass-change="onLxmfPropagationStaticPeersBypassChange"
        :on-lxmf-propagation-max-inbound-syncs-change="onLxmfPropagationMaxInboundSyncsChange"
    />

    <SettingsReticulumStackSection
        :show-section="showSection"
        :reloading-rns="reloadingRns"
        :reload-rns="reloadRns"
        :reload-rns-status-message="reloadRnsStatusMessage"
    />

    <SettingsShortcutsSection
        v-model:shortcuts-expanded="shortcutsExpanded"
        :show-section="showSection"
        :get-shortcut-keys="getShortcutKeys"
        :save-shortcut="saveShortcut"
        :delete-shortcut="deleteShortcut"
    />
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import LanguageSettingsSection from "./sections/LanguageSettingsSection.vue";
import DesktopSettingsSection from "./sections/DesktopSettingsSection.vue";
import TelephonySettingsSection from "./sections/TelephonySettingsSection.vue";
import AppearanceSettingsSection from "./sections/AppearanceSettingsSection.vue";
import BatterySettingsSection from "./sections/BatterySettingsSection.vue";
import ExperimentalLiveSettingsSection from "./sections/ExperimentalLiveSettingsSection.vue";
import VisualiserSettingsSection from "./sections/VisualiserSettingsSection.vue";
import BlockedSettingsSection from "./sections/BlockedSettingsSection.vue";
import AndroidSettingsSection from "./sections/AndroidSettingsSection.vue";
import ArchiverSettingsSection from "./sections/ArchiverSettingsSection.vue";
import BandwidthSettingsSection from "./sections/BandwidthSettingsSection.vue";
import SettingsInterfacesSection from "./SettingsInterfacesSection.vue";
import SettingsAuthSection from "./SettingsAuthSection.vue";
import SettingsPropagationSection from "./SettingsPropagationSection.vue";
import SettingsReticulumStackSection from "./SettingsReticulumStackSection.vue";
import SettingsLocationSection from "./SettingsLocationSection.vue";
import SettingsNetworkSecuritySection from "./SettingsNetworkSecuritySection.vue";
import SettingsTranslationSection from "./SettingsTranslationSection.vue";
import SettingsShortcutsSection from "./SettingsShortcutsSection.vue";
import SettingsMessagesSection from "./SettingsMessagesSection.vue";
import SettingsNomadRendererSection from "./SettingsNomadRendererSection.vue";
import SettingsTransportSection from "./SettingsTransportSection.vue";
import SettingsPrivacySection from "./SettingsPrivacySection.vue";
import SettingsWebExposureSection from "./SettingsWebExposureSection.vue";
import SettingsSelfTestSection from "./SettingsSelfTestSection.vue";
import SettingsCrawlerSection from "./SettingsCrawlerSection.vue";
import SettingsCspSection from "./SettingsCspSection.vue";
import SettingsSourcesSection from "./SettingsSourcesSection.vue";
import NotificationSoundSettings from "./NotificationSoundSettings.vue";
import PluginsSettingsSection from "./PluginsSettingsSection.vue";
import UpdatesSettingsSection from "./sections/UpdatesSettingsSection.vue";

const exposureAckFirewall = defineModel("exposureAckFirewall", {
    validator: (value) => value == null || typeof value === "boolean",
});

const exposureAckVpn = defineModel("exposureAckVpn", {
    validator: (value) => value == null || typeof value === "boolean",
});

const micronWasmUpdateModalOpen = defineModel("micronWasmUpdateModalOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});

const rpcKeyVisible = defineModel("rpcKeyVisible", {
    validator: (value) => value == null || typeof value === "boolean",
});

const screenSecurityEnabled = defineModel("screenSecurityEnabled", {
    validator: (value) => value == null || typeof value === "boolean",
});

const shortcutsExpanded = defineModel("shortcutsExpanded", {
    validator: (value) => value == null || typeof value === "boolean",
});

const lxmfIncomingDeliveryCustomAmount = defineModel("lxmfIncomingDeliveryCustomAmount", {
    validator: (value) => value == null || typeof value === "number",
});

const lxmfPropagationSyncLimitInputMb = defineModel("lxmfPropagationSyncLimitInputMb", {
    validator: (value) => value == null || typeof value === "number",
});

const lxmfPropagationTransferLimitInputMb = defineModel("lxmfPropagationTransferLimitInputMb", {
    validator: (value) => value == null || typeof value === "number",
});

const lxmfIncomingDeliveryCustomUnit = defineModel("lxmfIncomingDeliveryCustomUnit", {
    validator: (value) => value == null || typeof value === "string",
});

const lxmfIncomingDeliveryPreset = defineModel("lxmfIncomingDeliveryPreset", {
    validator: (value) => value == null || typeof value === "string",
});

const oidcClientSecret = defineModel("oidcClientSecret", {
    validator: (value) => value == null || typeof value === "string",
});

const remoteManagementAllowedText = defineModel("remoteManagementAllowedText", {
    validator: (value) => value == null || typeof value === "string",
});

const settingsMgmtIdentityPath = defineModel("settingsMgmtIdentityPath", {
    validator: (value) => value == null || typeof value === "string",
});

const visualiserRenderer = defineModel("visualiserRenderer", {
    validator: (value) => value == null || typeof value === "string",
});

const visualiserViewMode = defineModel("visualiserViewMode", {
    validator: (value) => value == null || typeof value === "string",
});

const androidRemoteBackendUrl = defineModel("androidRemoteBackendUrl", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    showSection: { type: Function, required: true },
    runSelfTest: { type: Function, required: true },
    toggleSelfTestReason: { type: Function, required: true },
    updateConfig: { type: Function, required: true },
    reloadRns: { type: Function, required: true },
    getShortcutKeys: { type: Function, required: true },
    saveShortcut: { type: Function, required: true },
    deleteShortcut: { type: Function, required: true },
    saveAndroidBlockScreenshots: { type: Function, required: true },
    saveAndroidClearClipboardOnBackground: { type: Function, required: true },
    applyAndroidRemoteBackend: { type: Function, required: true },
    clearAndroidRemoteBackend: { type: Function, required: true },
    shareAndroidApk: { type: Function, required: true },
    flushArchivedPages: { type: Function, required: true },
    copyRpcConfigSnippet: { type: Function, required: true },
    saveRemoteManagementAllowed: { type: Function, required: true },
    pastePreferredPropagationNodeHash: { type: Function, required: true },
    clearPreferredPropagationNodeHash: { type: Function, required: true },
    savePreferredPropagationNodeHash: { type: Function, required: true },
    clearOidcSecret: { type: Function, required: true },
    revokeTelemetryTrust: { type: Function, required: true },
    persistExposureAcknowledgements: { type: Function, required: true },
    formatSecondsAgoForI18n: { type: Function, required: true },
    formatByteSize: { type: Function, required: true },
    onTelephoneEnabledChange: { type: Function, required: true },
    onDesktopHardwareAccelerationEnabledChange: { type: Function, required: true },
    onDesktopTrayEnabledChange: { type: Function, required: true },
    onDesktopCloseBehaviorChange: { type: Function, required: true },
    onPageArchiverEnabledChangeWrapper: { type: Function, required: true },
    onNomadRendererMarkdownToggle: { type: Function, required: true },
    onNomadRendererHtmlToggle: { type: Function, required: true },
    onNomadRendererPlaintextToggle: { type: Function, required: true },
    onNomadMicronWasmToggle: { type: Function, required: true },
    onNomadMicronDefaultEngineSelect: { type: Function, required: true },
    onNomadDefaultPagePathChange: { type: Function, required: true },
    onNomadImageLoadingPolicyChange: { type: Function, required: true },
    onCrawlerEnabledChange: { type: Function, required: true },
    onCrawlerConfigChange: { type: Function, required: true },
    onThemeChange: { type: Function, required: true },
    onThemePresetChange: { type: Function, required: true },
    onAccentColorChange: { type: Function, required: true },
    onCustomCanvasColorChange: { type: Function, required: true },
    onCustomSurfaceColorChange: { type: Function, required: true },
    onMessagesSidebarPositionChange: { type: Function, required: true },
    onAppSidebarLayoutChange: { type: Function, required: true },
    onMessageFontSizeChange: { type: Function, required: true },
    onMessageIconSizeChange: { type: Function, required: true },
    onUiTransparencyChange: { type: Function, required: true },
    onUiGlassEnabledChange: { type: Function, required: true },
    onMessagesMultiPaneEnabledChange: { type: Function, required: true },
    onNomadTabsEnabledChange: { type: Function, required: true },
    onNomadPrivateTabsEnabledChange: { type: Function, required: true },
    onNomadHistoryEnabledChange: { type: Function, required: true },
    onUiFontFamilyChange: { type: Function, required: true },
    onUiCustomFontChange: { type: Function, required: true },
    onRrcEnabledChange: { type: Function, required: true },
    onRrcUnreadBadgesEnabledChange: { type: Function, required: true },
    resetAppearanceDefaults: { type: Function, required: true },
    onDetailedOutboundSendStatusChange: { type: Function, required: true },
    onOutboundTransferProgressEnabledChange: { type: Function, required: true },
    onMessageTimestampGroupingChange: { type: Function, required: true },
    onMessageBubbleColorChange: { type: Function, required: true },
    onBatterySaverEnabledChange: { type: Function, required: true },
    patchBatterySaver: { type: Function, required: true },
    applyBatteryBitrateLimitsNow: { type: Function, required: true },
    restoreBatteryBitrateLimitsNow: { type: Function, required: true },
    onLiveTransportModeChange: { type: Function, required: true },
    onWebtransportSidecarChange: { type: Function, required: true },
    onVisualiserRendererChange: { type: Function, required: true },
    onVisualiserViewModeChange: { type: Function, required: true },
    onVisualiserShowDisabledChange: { type: Function, required: true },
    onVisualiserShowDiscoveredChange: { type: Function, required: true },
    onMapOverlayLimitChange: { type: Function, required: true },
    onLanguageSectionChange: { type: Function, required: true },
    onAnnounceStoreToggle: { type: Function, required: true },
    onAnnounceLimitsChange: { type: Function, required: true },
    onLimitedBandwidthEnabledChange: { type: Function, required: true },
    onIsTransportEnabledChangeWrapper: { type: Function, required: true },
    onShareInstanceChange: { type: Function, required: true },
    onRespondToProbesChange: { type: Function, required: true },
    onEnableRemoteManagementChange: { type: Function, required: true },
    onSettingsMgmtIdentityHash: { type: Function, required: true },
    onSharedInstanceTypeChange: { type: Function, required: true },
    onInstanceNameChange: { type: Function, required: true },
    onShowSuggestedCommunityInterfacesChangeWrapper: { type: Function, required: true },
    onLocalMessageAutoDeleteEnabledChange: { type: Function, required: true },
    onLocalMessageAutoDeleteParamsChange: { type: Function, required: true },
    onScreenSecurityChange: { type: Function, required: true },
    onPrivacyModeChange: { type: Function, required: true },
    onMultiSessionWarningChange: { type: Function, required: true },
    onLocalHopsDeltaChange: { type: Function, required: true },
    onTuningChange: { type: Function, required: true },
    onAuthEnabledChange: { type: Function, required: true },
    onOidcEnabledChange: { type: Function, required: true },
    onOidcConfigChange: { type: Function, required: true },
    onOidcSecretChange: { type: Function, required: true },
    onWebUiAllowlistChange: { type: Function, required: true },
    onGiteaConfigChange: { type: Function, required: true },
    onCspConfigChange: { type: Function, required: true },
    onDeliveryHelptipsEnabledChangeWrapper: { type: Function, required: true },
    onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper: { type: Function, required: true },
    onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper: { type: Function, required: true },
    onAutoSendFailedMessagesToPropagationNodeChangeWrapper: { type: Function, required: true },
    onInboundStampsEnabledChange: { type: Function, required: true },
    onLxmfInboundStampCostChange: { type: Function, required: true },
    onLxmfFloodProtectionEnabledChange: { type: Function, required: true },
    onLxmfFloodThresholdChange: { type: Function, required: true },
    onLxmfFloodMaxStampCostChange: { type: Function, required: true },
    onLxmfFloodCooldownChange: { type: Function, required: true },
    onLxmfLocalPropagationNodeEnabledChangeWrapper: { type: Function, required: true },
    onLxmfPreferredPropagationNodeAutoSelectChange: { type: Function, required: true },
    onLxmfPreferredPropagationNodeDestinationHashChange: { type: Function, required: true },
    onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange: { type: Function, required: true },
    onLxmfIncomingDeliveryPresetChange: { type: Function, required: true },
    onLxmfIncomingDeliveryCustomChange: { type: Function, required: true },
    onLxmfPropagationTransferLimitChange: { type: Function, required: true },
    onLxmfPropagationSyncLimitChange: { type: Function, required: true },
    onLxmfPropagationNodeStampCostChange: { type: Function, required: true },
    onLxmfPropagationSequentialValidationChange: { type: Function, required: true },
    onLxmfPropagationStaticPeersBypassChange: { type: Function, required: true },
    onLxmfPropagationMaxInboundSyncsChange: { type: Function, required: true },
    onPreferredPropagationNodePaste: { type: Function, required: true },
    UPDATE_SYSTEM_ROLLOUT: { type: Boolean, required: true },
    isMeshChatXAndroid: { type: Boolean, required: true },
    selfTestRunning: { type: Boolean, default: false },
    allSelfTestChecksPassed: { type: Boolean, default: false },
    micronWasmBundledInBuild: { type: Boolean, default: false },
    micronWasmReleaseIsOverride: { type: Boolean, default: false },
    reticulumInstanceSaving: { type: Boolean, default: false },
    screenSecuritySaving: { type: Boolean, default: false },
    showWindowsScreenSecurity: { type: Boolean, default: false },
    inboundStampsEnabled: { type: Boolean, default: false },
    reloadingRns: { type: Boolean, default: false },
    visualiserShowDisabledInterfaces: { type: Boolean, default: false },
    visualiserShowDiscoveredInterfaces: { type: Boolean, default: false },
    batteryBitrateBusy: { type: Boolean, default: false },
    androidRemoteBackendActive: { type: Boolean, default: false },
    isAndroidLocationSourceAvailable: { type: Boolean, default: false },
    isSelfTestReasonExpanded: { type: Function, required: true },
    selfTestResults: {
        default: () => [],
        validator: (value) => Array.isArray(value),
    },
    selfTestChecks: {
        default: () => [],
        validator: (value) => Array.isArray(value),
    },
    batteryInterfaceRows: {
        default: () => [],
        validator: (value) => Array.isArray(value),
    },
    trustedTelemetryPeers: {
        default: () => [],
        validator: (value) => Array.isArray(value),
    },
    mapOverlayLimitFields: {
        default: () => [],
        validator: (value) => Array.isArray(value),
    },
    config: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    androidShellPrivacy: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    desktopCloseSettings: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    batterySaver: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    reticulumInstance: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    serverSecurity: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    configStore: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    messageIconPreviewStyle: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    micronWasmReleaseLabel: {
        default: "",
        validator: (value) => value == null || typeof value === "string",
    },
    oidcRedirectUri: {
        default: "",
        validator: (value) => value == null || typeof value === "string",
    },
    settingsMgmtIdentityHash: {
        default: "",
        validator: (value) => value == null || typeof value === "string",
    },
    displayedRpcConfigSnippet: {
        default: "",
        validator: (value) => value == null || typeof value === "string",
    },
    androidEffectiveBackendUrl: {
        default: "",
        validator: (value) => value == null || typeof value === "string",
    },
    reloadRnsStatusMessage: {
        default: "",
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
