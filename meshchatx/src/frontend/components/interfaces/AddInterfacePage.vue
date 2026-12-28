<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <div class="overflow-y-auto flex-1 min-h-0">
            <div class="w-full max-w-[1920px] mx-auto px-4 md:px-5 lg:px-8 py-4 md:py-6 lg:py-8 space-y-6">
                <AddInterfacePageHeader :is-editing-interface="isEditingInterface" />

                <div class="flex flex-col-reverse gap-8 xl:flex-row xl:items-start xl:gap-10">
                    <div class="flex-1 min-w-0 space-y-6 xl:max-w-4xl 2xl:max-w-5xl">
                        <!-- Main Form Card -->
                        <div class="glass-card space-y-8">
                            <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <AddInterfaceBasicInfo
                                    v-model:new-interface-name="newInterfaceName"
                                    v-model:new-interface-type="newInterfaceType"
                                    :is-editing-interface="isEditingInterface"
                                    :aware-interface-supported="awareInterfaceSupported"
                                    :aware-tile-hint="awareTileHint"
                                />

                                <!-- Dynamic Interface Specific Settings Column -->
                                <div class="space-y-6">
                                    <AddInterfaceConnectionHeading />

                                    <AddInterfaceEmptyTypeState :new-interface-type="newInterfaceType" />

                                    <!-- Interface Specific Fields -->
                                    <div
                                        v-if="newInterfaceType"
                                        class="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300"
                                    >
                                        <AddInterfaceTypeFields
                                            :new-interface-type="newInterfaceType"
                                            :reticulum-min-fixed-mtu="reticulumMinFixedMtu"
                                            :host-kernel-interfaces-loading="hostKernelInterfacesLoading"
                                            :host-kernel-interfaces="hostKernelInterfaces"
                                            :host-kernel-interfaces-unavailable="hostKernelInterfacesUnavailable"
                                            :iodine-command-hint="iodineCommandHint"
                                            :transport-enabled="transportEnabled"
                                            :has-existing-i2-p-interface="hasExistingI2PInterface"
                                            :is-editing-interface="isEditingInterface"
                                            :I2PSettings="I2PSettings"
                                            :remove-i2-p-peer="removeI2PPeer"
                                            :add-i2-p-peer="addI2PPeer"
                                            :new-interface-r-node-use-i-p="newInterfaceRNodeUseIP"
                                            :new-interface-r-node-use-ble="newInterfaceRNodeUseBle"
                                            :new-interface-r-node-use-bt="newInterfaceRNodeUseBt"
                                            :set-r-node-transport-ip="setRNodeTransportIp"
                                            :on-r-node-ble-toggled="onRNodeBleToggled"
                                            v-model:new-interface-target-host="newInterfaceTargetHost"
                                            :on-r-node-bt-toggled="onRNodeBtToggled"
                                            v-model:new-interface-target-port="newInterfaceTargetPort"
                                            :on-serial-port-change="onSerialPortChange"
                                            v-model:new-interface-bootstrap-only="newInterfaceBootstrapOnly"
                                            :serial-port-missing-value="serialPortMissingValue"
                                            v-model:new-interface-k-i-s-s-framing-enabled="
                                                newInterfaceKISSFramingEnabled
                                            "
                                            :serial-port-missing-option-label="serialPortMissingOptionLabel"
                                            v-model:new-interface-i2-p-tunneling-enabled="
                                                newInterfaceI2PTunnelingEnabled
                                            "
                                            :comports="comports"
                                            v-model:new-interface-connect-timeout="newInterfaceConnectTimeout"
                                            :serial-port-option-label="serialPortOptionLabel"
                                            v-model:new-interface-max-reconnect-tries="newInterfaceMaxReconnectTries"
                                            :comports-loading="comportsLoading"
                                            v-model:new-interface-fixed-m-t-u="newInterfaceFixedMTU"
                                            :comports-error="comportsError"
                                            v-model:new-interface-backbone-listen-mode="newInterfaceBackboneListenMode"
                                            :comports-loaded="comportsLoaded"
                                            v-model:new-interface-transport-identity="newInterfaceTransportIdentity"
                                            :serial-ports-empty-message="serialPortsEmptyMessage"
                                            v-model:new-interface-backbone-listen-ip="newInterfaceBackboneListenIp"
                                            :load-comports="loadComports"
                                            v-model:new-interface-backbone-listen-port="newInterfaceBackboneListenPort"
                                            :formatted-frequency="formattedFrequency"
                                            v-model:new-interface-backbone-listen-device="
                                                newInterfaceBackboneListenDevice
                                            "
                                            :RNodeInterfaceDefaults="RNodeInterfaceDefaults"
                                            v-model:new-interface-prefer-i-p-v6="newInterfacePreferIPV6"
                                            :auto-interface-chip-active="autoInterfaceChipActive"
                                            v-model:new-interface-block-fast-flapping="newInterfaceBlockFastFlapping"
                                            :toggle-auto-interface-comma-token="toggleAutoInterfaceCommaToken"
                                            v-model:new-interface-fast-flapping-block-time="
                                                newInterfaceFastFlappingBlockTime
                                            "
                                            :docs-reticulum-interfaces-overview="docsReticulumInterfacesOverview"
                                            v-model:new-interface-fast-flapping-threshold="
                                                newInterfaceFastFlappingThreshold
                                            "
                                            :aware-needs-permission="awareNeedsPermission"
                                            v-model:new-interface-fast-flapping-grace="newInterfaceFastFlappingGrace"
                                            :aware-permission-requesting="awarePermissionRequesting"
                                            v-model:new-interface-client-limit="newInterfaceClientLimit"
                                            :request-aware-permission="requestAwarePermission"
                                            v-model:new-interface-listen-ip="newInterfaceListenIp"
                                            v-model:new-interface-listen-port="newInterfaceListenPort"
                                            v-model:new-interface-network-device="newInterfaceNetworkDevice"
                                            v-model:new-interface-forward-ip="newInterfaceForwardIp"
                                            v-model:new-interface-forward-port="newInterfaceForwardPort"
                                            v-model:new-interface-iodine-role="newInterfaceIodineRole"
                                            v-model:new-interface-iodine-domain="newInterfaceIodineDomain"
                                            v-model:new-interface-connectable="newInterfaceConnectable"
                                            v-model:new-interface-r-node-i-p-host="newInterfaceRNodeIPHost"
                                            v-model:new-interface-r-node-ble-peer="newInterfaceRNodeBlePeer"
                                            v-model:new-interface-r-node-bt-peer="newInterfaceRNodeBtPeer"
                                            v-model:new-interface-port="newInterfacePort"
                                            v-model:RNodeGHzValue.number="RNodeGHzValue"
                                            v-model:RNodeMHzValue.number="RNodeMHzValue"
                                            v-model:RNodekHzValue.number="RNodekHzValue"
                                            v-model:new-interface-bandwidth="newInterfaceBandwidth"
                                            v-model:new-interface-txpower.number="newInterfaceTxpower"
                                            v-model:new-interface-spreading-factor="newInterfaceSpreadingFactor"
                                            v-model:new-interface-coding-rate="newInterfaceCodingRate"
                                            v-model:new-interface-flow-control="newInterfaceFlowControl"
                                            v-model:new-interface-i-d-callsign="newInterfaceIDCallsign"
                                            v-model:new-interface-i-d-interval="newInterfaceIDInterval"
                                            v-model:new-interface-airtime-limit-long="newInterfaceAirtimeLimitLong"
                                            v-model:new-interface-airtime-limit-short="newInterfaceAirtimeLimitShort"
                                            v-model:new-interface-speed="newInterfaceSpeed"
                                            v-model:new-interface-databits="newInterfaceDatabits"
                                            v-model:new-interface-parity="newInterfaceParity"
                                            v-model:new-interface-stopbits="newInterfaceStopbits"
                                            v-model:new-interface-preamble="newInterfacePreamble"
                                            v-model:new-interface-t-x-tail="newInterfaceTXTail"
                                            v-model:new-interface-persistence="newInterfacePersistence"
                                            v-model:new-interface-slot-time="newInterfaceSlotTime"
                                            v-model:new-interface-callsign="newInterfaceCallsign"
                                            v-model:new-interface-s-s-i-d="newInterfaceSSID"
                                            v-model:new-interface-group-i-d="newInterfaceGroupID"
                                            v-model:new-interface-discovery-scope="newInterfaceDiscoveryScope"
                                            v-model:new-interface-multicast-address-type="
                                                newInterfaceMulticastAddressType
                                            "
                                            v-model:new-interface-discovery-port="newInterfaceDiscoveryPort"
                                            v-model:new-interface-data-port="newInterfaceDataPort"
                                            v-model:new-interface-devices="newInterfaceDevices"
                                            v-model:new-interface-ignored-devices="newInterfaceIgnoredDevices"
                                            v-model:new-interface-configured-bitrate="newInterfaceConfiguredBitrate"
                                            v-model:new-interface-command="newInterfaceCommand"
                                            v-model:new-interface-respawn-delay="newInterfaceRespawnDelay"
                                            v-model:new-interface-http-tunnel-mode="newInterfaceHttpTunnelMode"
                                            v-model:new-interface-http-server-url="newInterfaceHttpServerUrl"
                                            v-model:new-interface-http-listen-host="newInterfaceHttpListenHost"
                                            v-model:new-interface-http-listen-port="newInterfaceHttpListenPort"
                                            v-model:new-interface-http-poll-interval="newInterfaceHttpPollInterval"
                                            v-model:new-interface-http-check-user-agent="newInterfaceHttpCheckUserAgent"
                                            v-model:new-interface-http-version="newInterfaceHttpVersion"
                                            v-model:new-interface-http-mtu="newInterfaceHttpMtu"
                                            v-model:new-interface-http-user-agent="newInterfaceHttpUserAgent"
                                            v-model:new-interface-http-tls-certfile="newInterfaceHttpTlsCertfile"
                                            v-model:new-interface-http-tls-keyfile="newInterfaceHttpTlsKeyfile"
                                            v-model:new-interface-http-tls-verify="newInterfaceHttpTlsVerify"
                                            v-model:new-interface-aware-mode="newInterfaceAwareMode"
                                            v-model:new-interface-aware-peers="newInterfaceAwarePeers"
                                        />

                                        <div v-if="newInterfaceType === '__external__'" class="space-y-4">
                                            <AddInterfaceExternalIntro />
                                            <div
                                                class="rounded-xl border border-sem-warning bg-sem-warning/15 p-3 space-y-2"
                                            >
                                                <AddInterfaceExternalInstallCopy
                                                    :interface-modules-path="interfaceModulesPath"
                                                />
                                                <div class="flex flex-wrap items-center gap-2">
                                                    <input
                                                        ref="interface-module-file-input"
                                                        type="file"
                                                        accept=".py,text/x-python,text/plain"
                                                        class="hidden"
                                                        @change="onInterfaceModuleFileSelected"
                                                    />
                                                    <AddInterfaceModuleInstallButton
                                                        :interface-module-busy="interfaceModuleBusy"
                                                        :pick-interface-module-file="pickInterfaceModuleFile"
                                                    />
                                                    <AddInterfaceModuleOverwriteField
                                                        v-model:interface-module-overwrite="interfaceModuleOverwrite"
                                                    />
                                                </div>
                                                <AddInterfaceInstalledModules
                                                    v-if="installedInterfaceModules.length"
                                                    v-model:custom-external-type-name="customExternalTypeName"
                                                    :installed-interface-modules="installedInterfaceModules"
                                                    :interface-module-busy="interfaceModuleBusy"
                                                    :delete-installed-interface-module="deleteInstalledInterfaceModule"
                                                />
                                                <AddInterfaceModulesEmpty v-else />
                                            </div>
                                            <AddInterfaceCustomTypeField
                                                v-model:custom-external-type-name="customExternalTypeName"
                                            />
                                            <AddInterfaceCustomJsonField
                                                v-model:custom-external-options-json="customExternalOptionsJson"
                                            />
                                            <BundledDocsHint
                                                hint-i18n-key="interfaces.custom_external_docs_hint"
                                                link-i18n-key="interfaces.custom_external_docs_link"
                                                :docs-rel-path="docsReticulumInterfacesOverview"
                                                paragraph-class="text-xs text-sem-fg-muted"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <AddInterfaceAdvancedStack
                                :new-interface-type="newInterfaceType"
                                :RNodeInterfaceLoRaParameters="RNodeInterfaceLoRaParameters"
                                :discovery="discovery"
                                :apply-discovery-patch="applyDiscoveryPatch"
                                :reticulum-discovery="reticulumDiscovery"
                                :saving-discovery="savingDiscovery"
                                :save-reticulum-discovery-config="saveReticulumDiscoveryConfig"
                                :shared-interface-settings="sharedInterfaceSettings"
                            />

                            <AddInterfaceSaveFooter
                                :is-saving="isSaving"
                                :is-editing-interface="isEditingInterface"
                                :save-interface="saveInterface"
                            />
                        </div>
                    </div>

                    <AddInterfaceSidebar
                        v-model:raw-config-input="rawConfigInput"
                        v-model:community-type-filter="communityTypeFilter"
                        :is-editing-interface="isEditingInterface"
                        :community-presets-enabled="communityPresetsEnabled"
                        :community-interfaces="communityInterfaces"
                        :community-type-filter-options="communityTypeFilterOptions"
                        :filtered-community-interfaces="filteredCommunityInterfaces"
                        :update-config="updateConfig"
                        :community-preset-address="communityPresetAddress"
                        :quick-add-interface-from-config="quickAddInterfaceFromConfig"
                        :community-presets-dismissed="communityPresetsDismissed"
                        :community-interfaces-fetch-done="communityInterfacesFetchDone"
                        :brand="brand"
                        :brand-host="brandHost"
                        :handle-raw-config-input="handleRawConfigInput"
                        :detected-configs="detectedConfigs"
                    />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import ExpandingSection from "./ExpandingSection.vue";
import AddInterfaceTypeFields from "./AddInterfaceTypeFields.vue";
import AddInterfaceAdvancedStack from "./AddInterfaceAdvancedStack.vue";
import AddInterfacePageHeader from "./AddInterfacePageHeader.vue";
import AddInterfaceBasicInfo from "./AddInterfaceBasicInfo.vue";
import AddInterfaceSaveFooter from "./AddInterfaceSaveFooter.vue";
import AddInterfaceInstalledModules from "./AddInterfaceInstalledModules.vue";
import AddInterfaceModulesEmpty from "./AddInterfaceModulesEmpty.vue";
import AddInterfaceModuleInstallButton from "./AddInterfaceModuleInstallButton.vue";
import AddInterfaceModuleOverwriteField from "./AddInterfaceModuleOverwriteField.vue";
import AddInterfaceCustomTypeField from "./AddInterfaceCustomTypeField.vue";
import AddInterfaceCustomJsonField from "./AddInterfaceCustomJsonField.vue";
import AddInterfaceSidebar from "./AddInterfaceSidebar.vue";
import AddInterfaceEmptyTypeState from "./AddInterfaceEmptyTypeState.vue";
import AddInterfaceConnectionHeading from "./AddInterfaceConnectionHeading.vue";
import AddInterfaceExternalIntro from "./AddInterfaceExternalIntro.vue";
import AddInterfaceExternalInstallCopy from "./AddInterfaceExternalInstallCopy.vue";
import BitrateInput from "../forms/BitrateInput.vue";
import DurationInput from "../forms/DurationInput.vue";
import Toggle from "../forms/Toggle.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import BundledDocsHint from "./BundledDocsHint.vue";
import { useAddInterfacePage } from "./useAddInterfacePage.js";

defineOptions({ name: "AddInterfacePage" });

const {
    docsReticulumInterfacesOverview,
    instance,
    ownerInstance,
    injectedRouter,
    injectedRoute,
    resolveRouter,
    resolveRoute,
    t,
    rawConfigInput,
    detectedConfigs,
    isSaving,
    isEditingInterface,
    customExternalTypeName,
    customExternalOptionsJson,
    interfaceModulesPath,
    installedInterfaceModules,
    interfaceModuleOverwrite,
    interfaceModuleBusy,
    config,
    communityInterfaces,
    communityInterfacesFetchDone,
    communityTypeFilter,
    comports,
    comportsLoading,
    comportsLoaded,
    comportsError,
    comportsRequestSeq,
    hostKernelInterfaces,
    hostKernelInterfacesLoading,
    hostKernelInterfacesUnavailable,
    newInterfaceName,
    newInterfaceType,
    newInterfaceGroupID,
    newInterfaceMulticastAddressType,
    newInterfaceDevices,
    newInterfaceIgnoredDevices,
    newInterfaceDiscoveryScope,
    newInterfaceDiscoveryPort,
    newInterfaceDataPort,
    newInterfaceTargetHost,
    newInterfaceTargetPort,
    newInterfaceTransportIdentity,
    newInterfaceListenIp,
    newInterfaceListenPort,
    newInterfaceNetworkDevice,
    newInterfacePreferIPV6,
    newInterfaceKISSFramingEnabled,
    newInterfaceI2PTunnelingEnabled,
    newInterfaceConnectTimeout,
    newInterfaceMaxReconnectTries,
    newInterfaceFixedMTU,
    newInterfaceBootstrapOnly,
    newInterfaceConfiguredBitrate,
    newInterfaceConnectable,
    newInterfaceBackboneListenMode,
    newInterfaceBackboneListenPort,
    newInterfaceBackboneListenIp,
    newInterfaceBackboneListenDevice,
    newInterfaceBlockFastFlapping,
    newInterfaceFastFlappingBlockTime,
    newInterfaceFastFlappingThreshold,
    newInterfaceFastFlappingGrace,
    newInterfaceClientLimit,
    newInterfaceHttpTunnelMode,
    newInterfaceHttpServerUrl,
    newInterfaceHttpPollInterval,
    newInterfaceHttpListenHost,
    newInterfaceHttpListenPort,
    newInterfaceHttpMtu,
    newInterfaceHttpVersion,
    newInterfaceHttpUserAgent,
    newInterfaceHttpCheckUserAgent,
    newInterfaceHttpTlsVerify,
    newInterfaceHttpTlsCertfile,
    newInterfaceHttpTlsKeyfile,
    locallinkCapabilities,
    newInterfaceAwareMode,
    newInterfaceAwarePeers,
    awarePermissionRequesting,
    androidBridge,
    reticulumInstance,
    existingInterfaces,
    sharedInterfaceSettings,
    discovery,
    reticulumDiscovery,
    savingDiscovery,
    newInterfaceForwardIp,
    newInterfaceForwardPort,
    newInterfaceIodineRole,
    newInterfaceIodineDomain,
    I2PSettings,
    newInterfacePort,
    newInterfaceSpeed,
    newInterfaceDatabits,
    newInterfaceParity,
    newInterfaceStopbits,
    newInterfacePreamble,
    newInterfaceTXTail,
    newInterfacePersistence,
    newInterfaceSlotTime,
    newInterfaceSSID,
    newInterfaceCallsign,
    newInterfaceIDCallsign,
    newInterfaceIDInterval,
    newInterfaceFlowControl,
    newInterfaceAirtimeLimitLong,
    newInterfaceAirtimeLimitShort,
    newInterfaceCommand,
    newInterfaceRespawnDelay,
    onWindowResize,
    _awarePermListener,
    __useRNodeInterfaceForm,
    newInterfaceRNodeUseIP,
    newInterfaceRNodeUseBle,
    newInterfaceRNodeBlePeer,
    newInterfaceRNodeUseBt,
    newInterfaceRNodeBtPeer,
    newInterfaceRNodeIPHost,
    RNodeGHzValue,
    RNodeMHzValue,
    RNodekHzValue,
    newInterfaceFrequency,
    newInterfaceBandwidth,
    newInterfaceTxpower,
    newInterfaceSpreadingFactor,
    newInterfaceCodingRate,
    calculateFrequencyInHz,
    buildRNodeTcpPort,
    parseRnodeTcpHostFromPort,
    effectiveRNodeBlePort,
    effectiveRNodeBtPort,
    setRNodeTransportIp,
    setRNodeTransportBle,
    setRNodeTransportBt,
    updateRNodeCalculations,
    calculateRNodeParameters,
    addSubInterface,
    removeSubInterface,
    formattedFrequency,
    RNodeInterfaceDefaults,
    RNodeInterfaceLoRaParameters,
    brandHost,
    communityTypeFilterOptions,
    filteredCommunityInterfaces,
    communityPresetsEnabled,
    communityPresetsDismissed,
    reticulumMinFixedMtu,
    serialPortsEmptyMessage,
    serialPortMissingValue,
    serialPortMissingOptionLabel,
    transportEnabled,
    hasExistingI2PInterface,
    canAddI2PInterface,
    awareInterfaceSupported,
    awareNeedsPermission,
    awareTileHint,
    iodineCommandHint,
    communityPresetAddress,
    loadLocalLinkCapabilities,
    requestAwarePermission,
    requestRNodeBluetoothPermission,
    onRNodeBleToggled,
    onRNodeBtToggled,
    loadInterfaceToEdit,
    handleRawConfigInput,
    applyConfig,
    applyDiscoveredInterfacePrefill,
    applyIodineDefaults,
    quickAddInterfaceFromConfig,
    validateFixedMtuOrWarn,
    saveInterface,
    applyDiscoveryPatch,
    loadInstalledInterfaceModules,
    pickInterfaceModuleFile,
    onInterfaceModuleFileSelected,
    deleteInstalledInterfaceModule,
    getConfig,
    loadReticulumInstance,
    loadExistingInterfaces,
    updateConfig,
    loadReticulumDiscoveryConfig,
    saveReticulumDiscoveryConfig,
    loadComports,
    serialPortOptionLabel,
    onSerialPortChange,
    requestUsbSerialPermission,
    autoInterfaceChipActive,
    toggleAutoInterfaceCommaToken,
    loadHostKernelInterfaces,
    loadCommunityInterfaces,
    addI2PPeer,
    removeI2PPeer,
    useKISSAX25,
    brand,
    buildPayloadFromImportedConfig,
    isDedicatedFormInterfaceType,
    parseBool,
    RETICULUM_MANUAL_INTERFACES_OVERVIEW_REL,
} = useAddInterfacePage();

defineExpose({
    I2PSettings,
    RNodeGHzValue,
    RNodeMHzValue,
    RNodekHzValue,
    addI2PPeer,
    addSubInterface,
    androidBridge,
    applyConfig,
    applyDiscoveredInterfacePrefill,
    applyDiscoveryPatch,
    applyIodineDefaults,
    autoInterfaceChipActive,
    awareInterfaceSupported,
    awareNeedsPermission,
    awarePermissionRequesting,
    awareTileHint,
    brandHost,
    buildPayloadFromImportedConfig,
    buildRNodeTcpPort,
    calculateFrequencyInHz,
    calculateRNodeParameters,
    canAddI2PInterface,
    communityInterfaces,
    communityInterfacesFetchDone,
    communityPresetAddress,
    communityPresetsDismissed,
    communityPresetsEnabled,
    communityTypeFilter,
    communityTypeFilterOptions,
    comports,
    comportsError,
    comportsLoaded,
    comportsLoading,
    comportsRequestSeq,
    config,
    customExternalOptionsJson,
    customExternalTypeName,
    deleteInstalledInterfaceModule,
    detectedConfigs,
    discovery,
    effectiveRNodeBlePort,
    effectiveRNodeBtPort,
    existingInterfaces,
    filteredCommunityInterfaces,
    formattedFrequency,
    getConfig,
    handleRawConfigInput,
    hasExistingI2PInterface,
    hostKernelInterfaces,
    hostKernelInterfacesLoading,
    hostKernelInterfacesUnavailable,
    installedInterfaceModules,
    interfaceModuleBusy,
    interfaceModuleOverwrite,
    interfaceModulesPath,
    iodineCommandHint,
    isDedicatedFormInterfaceType,
    isEditingInterface,
    isSaving,
    loadCommunityInterfaces,
    loadComports,
    loadExistingInterfaces,
    loadHostKernelInterfaces,
    loadInstalledInterfaceModules,
    loadInterfaceToEdit,
    loadLocalLinkCapabilities,
    loadReticulumDiscoveryConfig,
    loadReticulumInstance,
    locallinkCapabilities,
    newInterfaceAirtimeLimitLong,
    newInterfaceAirtimeLimitShort,
    newInterfaceAwareMode,
    newInterfaceAwarePeers,
    newInterfaceBackboneListenDevice,
    newInterfaceBackboneListenIp,
    newInterfaceBackboneListenMode,
    newInterfaceBackboneListenPort,
    newInterfaceBandwidth,
    newInterfaceBlockFastFlapping,
    newInterfaceBootstrapOnly,
    newInterfaceCallsign,
    newInterfaceClientLimit,
    newInterfaceCodingRate,
    newInterfaceCommand,
    newInterfaceConfiguredBitrate,
    newInterfaceConnectTimeout,
    newInterfaceConnectable,
    newInterfaceDataPort,
    newInterfaceDatabits,
    newInterfaceDevices,
    newInterfaceDiscoveryPort,
    newInterfaceDiscoveryScope,
    newInterfaceFastFlappingBlockTime,
    newInterfaceFastFlappingGrace,
    newInterfaceFastFlappingThreshold,
    newInterfaceFixedMTU,
    newInterfaceFlowControl,
    newInterfaceForwardIp,
    newInterfaceForwardPort,
    newInterfaceFrequency,
    newInterfaceGroupID,
    newInterfaceHttpCheckUserAgent,
    newInterfaceHttpListenHost,
    newInterfaceHttpListenPort,
    newInterfaceHttpMtu,
    newInterfaceHttpPollInterval,
    newInterfaceHttpServerUrl,
    newInterfaceHttpTlsCertfile,
    newInterfaceHttpTlsKeyfile,
    newInterfaceHttpTlsVerify,
    newInterfaceHttpTunnelMode,
    newInterfaceHttpUserAgent,
    newInterfaceHttpVersion,
    newInterfaceI2PTunnelingEnabled,
    newInterfaceIDCallsign,
    newInterfaceIDInterval,
    newInterfaceIgnoredDevices,
    newInterfaceIodineDomain,
    newInterfaceIodineRole,
    newInterfaceKISSFramingEnabled,
    newInterfaceListenIp,
    newInterfaceListenPort,
    newInterfaceMaxReconnectTries,
    newInterfaceMulticastAddressType,
    newInterfaceName,
    newInterfaceNetworkDevice,
    newInterfaceParity,
    newInterfacePersistence,
    newInterfacePort,
    newInterfacePreamble,
    newInterfacePreferIPV6,
    newInterfaceRNodeBlePeer,
    newInterfaceRNodeBtPeer,
    newInterfaceRNodeIPHost,
    newInterfaceRNodeUseBle,
    newInterfaceRNodeUseBt,
    newInterfaceRNodeUseIP,
    newInterfaceRespawnDelay,
    newInterfaceSSID,
    newInterfaceSlotTime,
    newInterfaceSpeed,
    newInterfaceSpreadingFactor,
    newInterfaceStopbits,
    newInterfaceTXTail,
    newInterfaceTargetHost,
    newInterfaceTargetPort,
    newInterfaceTransportIdentity,
    newInterfaceTxpower,
    newInterfaceType,
    onInterfaceModuleFileSelected,
    onRNodeBleToggled,
    onRNodeBtToggled,
    onSerialPortChange,
    onWindowResize,
    parseBool,
    parseRnodeTcpHostFromPort,
    pickInterfaceModuleFile,
    quickAddInterfaceFromConfig,
    rawConfigInput,
    removeI2PPeer,
    removeSubInterface,
    requestAwarePermission,
    requestRNodeBluetoothPermission,
    requestUsbSerialPermission,
    reticulumDiscovery,
    reticulumInstance,
    reticulumMinFixedMtu,
    saveInterface,
    saveReticulumDiscoveryConfig,
    savingDiscovery,
    serialPortMissingOptionLabel,
    serialPortMissingValue,
    serialPortOptionLabel,
    serialPortsEmptyMessage,
    setRNodeTransportBle,
    setRNodeTransportBt,
    setRNodeTransportIp,
    sharedInterfaceSettings,
    toggleAutoInterfaceCommaToken,
    transportEnabled,
    updateConfig,
    updateRNodeCalculations,
    useKISSAX25,
    validateFixedMtuOrWarn,
    $refs: instance?.proxy?.$refs,
});
</script>

<style scoped>
@reference "../../style.css";
:deep(.glass-card) {
    @apply bg-sem-surface backdrop-blur-sm border border-sem-border rounded-3xl shadow-xl p-6;
}
:deep(.input-field) {
    @apply bg-sem-surface-muted/90 dark:bg-sem-surface border border-sem-border text-sm rounded-2xl focus:ring-2 focus:ring-sem-info focus:border-sem-info dark:focus:ring-sem-focus dark:focus:border-sem-accent block w-full min-w-0 p-2.5 text-sem-fg transition;
}
:deep(.glass-label) {
    @apply mb-1.5 block text-xs uppercase font-bold text-sem-fg-muted tracking-wider;
}
:deep(.glass-field) {
    @apply space-y-1;
}
</style>
