<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->
<template>
    <SettingsSelfTestSection
        :show-section="session.showSection"
        :self-test-running="session.selfTestRunning"
        :self-test-results="session.selfTestResults"
        :self-test-checks="session.selfTestChecks"
        :all-self-test-checks-passed="session.allSelfTestChecksPassed"
        :run-self-test="session.runSelfTest"
        :is-self-test-reason-expanded="session.isSelfTestReasonExpanded"
        :toggle-self-test-reason="session.toggleSelfTestReason"
    />

    <PluginsSettingsSection :visible="session.showSection('plugins')" />
    <UpdatesSettingsSection v-if="session.UPDATE_SYSTEM_ROLLOUT" :visible="session.showSection('updates')" />

    <TelephonySettingsSection
        :visible="session.showSection('telephony')"
        :config="session.config"
        @enabled-change="session.onTelephoneEnabledChange"
    />

    <DesktopSettingsSection
        :visible="session.showSection('desktop')"
        :config="session.config"
        :desktop-close-settings="session.desktopCloseSettings"
        @hardware-acceleration-change="session.onDesktopHardwareAccelerationEnabledChange"
        @tray-enabled-change="session.onDesktopTrayEnabledChange"
        @close-behavior-change="session.onDesktopCloseBehaviorChange"
    />

    <AndroidSettingsSection
        v-if="session.isMeshChatXAndroid"
        :visible="session.showSection('android')"
        :android-shell-privacy="session.androidShellPrivacy"
        :remote-backend-url="androidRemoteBackendUrl"
        :effective-backend-url="session.androidEffectiveBackendUrl"
        :remote-backend-active="session.androidRemoteBackendActive"
        @update:block-screenshots="
            (v) => {
                session.androidShellPrivacy.blockScreenshots = v;
                session.saveAndroidBlockScreenshots();
            }
        "
        @update:clear-clipboard-on-background="
            (v) => {
                session.androidShellPrivacy.clearClipboardOnBackground = v;
                session.saveAndroidClearClipboardOnBackground();
            }
        "
        @update:remote-backend-url="(v) => (androidRemoteBackendUrl = v)"
        @apply-remote-backend="session.applyAndroidRemoteBackend"
        @clear-remote-backend="session.clearAndroidRemoteBackend"
        @share-apk="session.shareAndroidApk"
    />

    <ArchiverSettingsSection
        :visible="session.showSection('archiver')"
        :config="session.config"
        @enabled-change="session.onPageArchiverEnabledChangeWrapper"
        @config-change="
            (patch) => {
                Object.assign(session.config, patch);
                onPageArchiverConfigChange();
            }
        "
        @flush="session.flushArchivedPages"
    />

    <SettingsNomadRendererSection
        v-model:micron-wasm-update-modal-open="micronWasmUpdateModalOpen"
        :show-section="session.showSection"
        :config="session.config"
        :micron-wasm-bundled-in-build="session.micronWasmBundledInBuild"
        :micron-wasm-release-label="session.micronWasmReleaseLabel"
        :micron-wasm-release-is-override="session.micronWasmReleaseIsOverride"
        :on-nomad-renderer-markdown-toggle="session.onNomadRendererMarkdownToggle"
        :on-nomad-renderer-html-toggle="session.onNomadRendererHtmlToggle"
        :on-nomad-renderer-plaintext-toggle="session.onNomadRendererPlaintextToggle"
        :on-nomad-micron-wasm-toggle="session.onNomadMicronWasmToggle"
        :on-nomad-micron-default-engine-select="session.onNomadMicronDefaultEngineSelect"
        :on-nomad-default-page-path-change="session.onNomadDefaultPagePathChange"
        :on-nomad-image-loading-policy-change="session.onNomadImageLoadingPolicyChange"
    />

    <SettingsCrawlerSection
        :show-section="session.showSection"
        :config="session.config"
        :on-crawler-enabled-change="session.onCrawlerEnabledChange"
        :on-crawler-config-change="session.onCrawlerConfigChange"
    />

    <!-- Appearance -->
    <AppearanceSettingsSection
        :visible="session.showSection('appearance')"
        :config="session.config"
        :detailed-outbound-send-status="session.configStore.detailedOutboundSendStatus"
        :outbound-transfer-progress-enabled="session.configStore.outboundTransferProgressEnabled"
        :message-timestamp-grouping-enabled="session.configStore.messageTimestampGroupingEnabled"
        :message-icon-preview-style="session.messageIconPreviewStyle"
        @update-field="
            (p) => {
                session.config[p.key] = p.value;
            }
        "
        @theme-change="session.onThemeChange"
        @theme-preset-change="session.onThemePresetChange"
        @accent-color-change="session.onAccentColorChange"
        @custom-canvas-color-change="session.onCustomCanvasColorChange"
        @custom-surface-color-change="session.onCustomSurfaceColorChange"
        @messages-sidebar-position-change="session.onMessagesSidebarPositionChange"
        @app-sidebar-layout-change="session.onAppSidebarLayoutChange"
        @message-font-size-change="session.onMessageFontSizeChange"
        @message-icon-size-change="session.onMessageIconSizeChange"
        @ui-transparency-change="session.onUiTransparencyChange"
        @ui-glass-enabled-change="session.onUiGlassEnabledChange"
        @messages-multi-pane-enabled-change="session.onMessagesMultiPaneEnabledChange"
        @nomad-tabs-enabled-change="session.onNomadTabsEnabledChange"
        @nomad-private-tabs-enabled-change="session.onNomadPrivateTabsEnabledChange"
        @nomad-history-enabled-change="session.onNomadHistoryEnabledChange"
        @ui-font-family-change="session.onUiFontFamilyChange"
        @ui-custom-font-change="session.onUiCustomFontChange"
        @rrc-enabled-change="session.onRrcEnabledChange"
        @rrc-unread-badges-enabled-change="session.onRrcUnreadBadgesEnabledChange"
        @reset-appearance-defaults="session.resetAppearanceDefaults"
        @detailed-outbound-send-status-change="session.onDetailedOutboundSendStatusChange"
        @outbound-transfer-progress-enabled-change="session.onOutboundTransferProgressEnabledChange"
        @message-timestamp-grouping-change="session.onMessageTimestampGroupingChange"
        @bubble-color-change="session.onMessageBubbleColorChange"
    />

    <!-- Battery saver -->
    <BatterySettingsSection
        :visible="session.showSection('battery')"
        :battery-saver="session.batterySaver"
        :battery-interface-rows="session.batteryInterfaceRows"
        :battery-bitrate-busy="session.batteryBitrateBusy"
        @enabled-change="session.onBatterySaverEnabledChange"
        @patch="session.patchBatterySaver"
        @apply-bitrates="session.applyBatteryBitrateLimitsNow"
        @restore-bitrates="session.restoreBatteryBitrateLimitsNow"
    />

    <ExperimentalLiveSettingsSection
        :visible="session.showSection('experimentalLive')"
        :live-transport-mode="session.config.live_transport_mode || 'auto'"
        :sidecar-enabled="session.config.webtransport_sidecar_enabled === true"
        @mode-change="session.onLiveTransportModeChange"
        @sidecar-change="session.onWebtransportSidecarChange"
    />

    <VisualiserSettingsSection
        :visible="session.showSection('visualiser')"
        :renderer="visualiserRenderer"
        :view-mode="visualiserViewMode"
        :show-disabled-interfaces="session.visualiserShowDisabledInterfaces"
        :show-discovered-interfaces="session.visualiserShowDiscoveredInterfaces"
        @renderer-change="
            (v) => {
                visualiserRenderer = v;
                session.onVisualiserRendererChange();
            }
        "
        @view-mode-change="
            (v) => {
                visualiserViewMode = v;
                session.onVisualiserViewModeChange();
            }
        "
        @show-disabled-change="session.onVisualiserShowDisabledChange"
        @show-discovered-change="session.onVisualiserShowDiscoveredChange"
    />

    <SettingsLocationSection
        :show-section="session.showSection"
        :config="session.config"
        :update-config="session.updateConfig"
        :is-android-location-source-available="session.isAndroidLocationSourceAvailable"
        :map-overlay-limit-fields="session.mapOverlayLimitFields"
        :on-map-overlay-limit-change="session.onMapOverlayLimitChange"
    />

    <!-- Language -->
    <LanguageSettingsSection
        :visible="session.showSection('language')"
        :language="session.config.language"
        @change="session.onLanguageSectionChange"
    />

    <SettingsTranslationSection
        :show-section="session.showSection"
        :config="session.config"
        :update-config="session.updateConfig"
    />

    <SettingsNetworkSecuritySection
        :show-section="session.showSection"
        :config="session.config"
        :update-config="session.updateConfig"
        :on-announce-store-toggle="session.onAnnounceStoreToggle"
        :on-announce-limits-change="session.onAnnounceLimitsChange"
    />

    <BandwidthSettingsSection
        :visible="session.showSection('bandwidth')"
        :config="session.config"
        @enabled-change="session.onLimitedBandwidthEnabledChange"
    />

    <SettingsTransportSection
        v-model:remote-management-allowed-text="remoteManagementAllowedText"
        v-model:settings-mgmt-identity-path="settingsMgmtIdentityPath"
        v-model:rpc-key-visible="rpcKeyVisible"
        :show-section="session.showSection"
        :config="session.config"
        :reticulum-instance="session.reticulumInstance"
        :reticulum-instance-saving="session.reticulumInstanceSaving"
        :settings-mgmt-identity-hash="session.settingsMgmtIdentityHash"
        :displayed-rpc-config-snippet="session.displayedRpcConfigSnippet"
        :on-is-transport-enabled-change-wrapper="session.onIsTransportEnabledChangeWrapper"
        :on-share-instance-change="session.onShareInstanceChange"
        :on-respond-to-probes-change="session.onRespondToProbesChange"
        :on-enable-remote-management-change="session.onEnableRemoteManagementChange"
        :save-remote-management-allowed="session.saveRemoteManagementAllowed"
        :on-settings-mgmt-identity-hash="session.onSettingsMgmtIdentityHash"
        :on-shared-instance-type-change="session.onSharedInstanceTypeChange"
        :on-instance-name-change="session.onInstanceNameChange"
        :copy-rpc-config-snippet="session.copyRpcConfigSnippet"
    />

    <SettingsInterfacesSection
        :show-section="session.showSection"
        :config="session.config"
        :on-show-suggested-community-interfaces-change-wrapper="session.onShowSuggestedCommunityInterfacesChangeWrapper"
    />

    <BlockedSettingsSection :visible="session.showSection('blocked')" />

    <SettingsPrivacySection
        v-model:screen-security-enabled="screenSecurityEnabled"
        :show-section="session.showSection"
        :config="session.config"
        :reticulum-instance="session.reticulumInstance"
        :reticulum-instance-saving="session.reticulumInstanceSaving"
        :show-windows-screen-security="session.showWindowsScreenSecurity"
        :screen-security-saving="session.screenSecuritySaving"
        :trusted-telemetry-peers="session.trustedTelemetryPeers"
        :on-local-message-auto-delete-enabled-change="session.onLocalMessageAutoDeleteEnabledChange"
        :on-local-message-auto-delete-params-change="session.onLocalMessageAutoDeleteParamsChange"
        :on-screen-security-change="session.onScreenSecurityChange"
        :on-privacy-mode-change="session.onPrivacyModeChange"
        :on-multi-session-warning-change="session.onMultiSessionWarningChange"
        :on-local-hops-delta-change="session.onLocalHopsDeltaChange"
        :on-tuning-change="session.onTuningChange"
        :update-config="session.updateConfig"
        :revoke-telemetry-trust="session.revokeTelemetryTrust"
    />

    <SettingsAuthSection
        v-model:oidc-client-secret="oidcClientSecret"
        :show-section="session.showSection"
        :config="session.config"
        :oidc-redirect-uri="session.oidcRedirectUri"
        :on-auth-enabled-change="session.onAuthEnabledChange"
        :on-oidc-enabled-change="session.onOidcEnabledChange"
        :on-oidc-config-change="session.onOidcConfigChange"
        :on-oidc-secret-change="session.onOidcSecretChange"
        :clear-oidc-secret="session.clearOidcSecret"
    />

    <SettingsWebExposureSection
        v-model:exposure-ack-firewall="exposureAckFirewall"
        v-model:exposure-ack-vpn="exposureAckVpn"
        :show-section="session.showSection"
        :server-security="session.serverSecurity"
        :persist-exposure-acknowledgements="session.persistExposureAcknowledgements"
        :on-web-ui-allowlist-change="session.onWebUiAllowlistChange"
    />

    <SettingsSourcesSection
        :show-section="session.showSection"
        :config="session.config"
        :on-gitea-config-change="session.onGiteaConfigChange"
    />

    <SettingsCspSection
        :show-section="session.showSection"
        :config="session.config"
        :on-csp-config-change="session.onCspConfigChange"
    />

    <NotificationSoundSettings
        v-show="session.showSection('notificationSounds')"
        :config="session.config"
        :show-section="session.showSection('notificationSounds')"
        :update-config="session.updateConfig"
    />

    <SettingsMessagesSection
        :show-section="session.showSection"
        :config="session.config"
        :on-delivery-helptips-enabled-change-wrapper="session.onDeliveryHelptipsEnabledChangeWrapper"
        :on-auto-resend-failed-messages-when-announce-received-change-wrapper="
            session.onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper
        "
        :on-allow-auto-resending-failed-messages-with-attachments-change-wrapper="
            session.onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper
        "
        :on-auto-send-failed-messages-to-propagation-node-change-wrapper="
            session.onAutoSendFailedMessagesToPropagationNodeChangeWrapper
        "
        :inbound-stamps-enabled="session.inboundStampsEnabled"
        :on-inbound-stamps-enabled-change="session.onInboundStampsEnabledChange"
        :on-lxmf-inbound-stamp-cost-change="session.onLxmfInboundStampCostChange"
        :on-lxmf-flood-protection-enabled-change="session.onLxmfFloodProtectionEnabledChange"
        :on-lxmf-flood-threshold-change="session.onLxmfFloodThresholdChange"
        :on-lxmf-flood-max-stamp-cost-change="session.onLxmfFloodMaxStampCostChange"
        :on-lxmf-flood-cooldown-change="session.onLxmfFloodCooldownChange"
    />

    <SettingsPropagationSection
        v-model:lxmf-incoming-delivery-preset="lxmfIncomingDeliveryPreset"
        v-model:lxmf-incoming-delivery-custom-amount="lxmfIncomingDeliveryCustomAmount"
        v-model:lxmf-incoming-delivery-custom-unit="lxmfIncomingDeliveryCustomUnit"
        v-model:lxmf-propagation-transfer-limit-input-mb="lxmfPropagationTransferLimitInputMb"
        v-model:lxmf-propagation-sync-limit-input-mb="lxmfPropagationSyncLimitInputMb"
        :show-section="session.showSection"
        :config="session.config"
        :format-seconds-ago-for-i18n="session.formatSecondsAgoForI18n"
        :format-byte-size="session.formatByteSize"
        :on-lxmf-local-propagation-node-enabled-change-wrapper="session.onLxmfLocalPropagationNodeEnabledChangeWrapper"
        :on-lxmf-preferred-propagation-node-auto-select-change="session.onLxmfPreferredPropagationNodeAutoSelectChange"
        :on-lxmf-preferred-propagation-node-destination-hash-change="
            session.onLxmfPreferredPropagationNodeDestinationHashChange
        "
        :save-preferred-propagation-node-hash="session.savePreferredPropagationNodeHash"
        :on-preferred-propagation-node-paste="session.onPreferredPropagationNodePaste"
        :paste-preferred-propagation-node-hash="session.pastePreferredPropagationNodeHash"
        :clear-preferred-propagation-node-hash="session.clearPreferredPropagationNodeHash"
        :on-lxmf-preferred-propagation-node-auto-sync-interval-seconds-change="
            session.onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange
        "
        :on-lxmf-incoming-delivery-preset-change="session.onLxmfIncomingDeliveryPresetChange"
        :on-lxmf-incoming-delivery-custom-change="session.onLxmfIncomingDeliveryCustomChange"
        :on-lxmf-propagation-transfer-limit-change="session.onLxmfPropagationTransferLimitChange"
        :on-lxmf-propagation-sync-limit-change="session.onLxmfPropagationSyncLimitChange"
        :on-lxmf-propagation-node-stamp-cost-change="session.onLxmfPropagationNodeStampCostChange"
        :on-lxmf-propagation-sequential-validation-change="session.onLxmfPropagationSequentialValidationChange"
        :on-lxmf-propagation-static-peers-bypass-change="session.onLxmfPropagationStaticPeersBypassChange"
        :on-lxmf-propagation-max-inbound-syncs-change="session.onLxmfPropagationMaxInboundSyncsChange"
    />

    <SettingsReticulumStackSection
        :show-section="session.showSection"
        :reloading-rns="session.reloadingRns"
        :reload-rns="session.reloadRns"
        :reload-rns-status-message="session.reloadRnsStatusMessage"
    />

    <SettingsShortcutsSection
        v-model:shortcuts-expanded="shortcutsExpanded"
        :show-section="session.showSection"
        :get-shortcut-keys="session.getShortcutKeys"
        :save-shortcut="session.saveShortcut"
        :delete-shortcut="session.deleteShortcut"
    />
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { proxyRefs } from "vue";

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

const props = defineProps({
    session: { type: Object, required: true },
});
const session = proxyRefs(props.session);
</script>
