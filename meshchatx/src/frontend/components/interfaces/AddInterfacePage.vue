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
                                    v-model:newInterfaceName="newInterfaceName"
                                    v-model:newInterfaceType="newInterfaceType"
                                    :isEditingInterface="isEditingInterface"
                                    :awareInterfaceSupported="awareInterfaceSupported"
                                    :awareTileHint="awareTileHint"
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
                                            :newInterfaceType="newInterfaceType"
                                            :reticulumMinFixedMtu="reticulumMinFixedMtu"
                                            :hostKernelInterfacesLoading="hostKernelInterfacesLoading"
                                            :hostKernelInterfaces="hostKernelInterfaces"
                                            :hostKernelInterfacesUnavailable="hostKernelInterfacesUnavailable"
                                            :iodineCommandHint="iodineCommandHint"
                                            :transportEnabled="transportEnabled"
                                            :hasExistingI2PInterface="hasExistingI2PInterface"
                                            :isEditingInterface="isEditingInterface"
                                            :I2PSettings="I2PSettings"
                                            :removeI2PPeer="removeI2PPeer"
                                            :addI2PPeer="addI2PPeer"
                                            :newInterfaceRNodeUseIP="newInterfaceRNodeUseIP"
                                            :newInterfaceRNodeUseBle="newInterfaceRNodeUseBle"
                                            :newInterfaceRNodeUseBt="newInterfaceRNodeUseBt"
                                            :setRNodeTransportIp="setRNodeTransportIp"
                                            :onRNodeBleToggled="onRNodeBleToggled"
                                            :onRNodeBtToggled="onRNodeBtToggled"
                                            :onSerialPortChange="onSerialPortChange"
                                            :serialPortMissingValue="serialPortMissingValue"
                                            :serialPortMissingOptionLabel="serialPortMissingOptionLabel"
                                            :comports="comports"
                                            :serialPortOptionLabel="serialPortOptionLabel"
                                            :comportsLoading="comportsLoading"
                                            :comportsError="comportsError"
                                            :comportsLoaded="comportsLoaded"
                                            :serialPortsEmptyMessage="serialPortsEmptyMessage"
                                            :loadComports="loadComports"
                                            :formattedFrequency="formattedFrequency"
                                            :RNodeInterfaceDefaults="RNodeInterfaceDefaults"
                                            :autoInterfaceChipActive="autoInterfaceChipActive"
                                            :toggleAutoInterfaceCommaToken="toggleAutoInterfaceCommaToken"
                                            :docsReticulumInterfacesOverview="docsReticulumInterfacesOverview"
                                            :awareNeedsPermission="awareNeedsPermission"
                                            :awarePermissionRequesting="awarePermissionRequesting"
                                            :requestAwarePermission="requestAwarePermission"
                                            v-model:newInterfaceTargetHost="newInterfaceTargetHost"
                                            v-model:newInterfaceTargetPort="newInterfaceTargetPort"
                                            v-model:newInterfaceBootstrapOnly="newInterfaceBootstrapOnly"
                                            v-model:newInterfaceKISSFramingEnabled="newInterfaceKISSFramingEnabled"
                                            v-model:newInterfaceI2PTunnelingEnabled="newInterfaceI2PTunnelingEnabled"
                                            v-model:newInterfaceConnectTimeout="newInterfaceConnectTimeout"
                                            v-model:newInterfaceMaxReconnectTries="newInterfaceMaxReconnectTries"
                                            v-model:newInterfaceFixedMTU="newInterfaceFixedMTU"
                                            v-model:newInterfaceBackboneListenMode="newInterfaceBackboneListenMode"
                                            v-model:newInterfaceTransportIdentity="newInterfaceTransportIdentity"
                                            v-model:newInterfaceBackboneListenIp="newInterfaceBackboneListenIp"
                                            v-model:newInterfaceBackboneListenPort="newInterfaceBackboneListenPort"
                                            v-model:newInterfaceBackboneListenDevice="newInterfaceBackboneListenDevice"
                                            v-model:newInterfacePreferIPV6="newInterfacePreferIPV6"
                                            v-model:newInterfaceBlockFastFlapping="newInterfaceBlockFastFlapping"
                                            v-model:newInterfaceFastFlappingBlockTime="
                                                newInterfaceFastFlappingBlockTime
                                            "
                                            v-model:newInterfaceFastFlappingThreshold="
                                                newInterfaceFastFlappingThreshold
                                            "
                                            v-model:newInterfaceFastFlappingGrace="newInterfaceFastFlappingGrace"
                                            v-model:newInterfaceClientLimit="newInterfaceClientLimit"
                                            v-model:newInterfaceListenIp="newInterfaceListenIp"
                                            v-model:newInterfaceListenPort="newInterfaceListenPort"
                                            v-model:newInterfaceNetworkDevice="newInterfaceNetworkDevice"
                                            v-model:newInterfaceForwardIp="newInterfaceForwardIp"
                                            v-model:newInterfaceForwardPort="newInterfaceForwardPort"
                                            v-model:newInterfaceIodineRole="newInterfaceIodineRole"
                                            v-model:newInterfaceIodineDomain="newInterfaceIodineDomain"
                                            v-model:newInterfaceConnectable="newInterfaceConnectable"
                                            v-model:newInterfaceRNodeIPHost="newInterfaceRNodeIPHost"
                                            v-model:newInterfaceRNodeBlePeer="newInterfaceRNodeBlePeer"
                                            v-model:newInterfaceRNodeBtPeer="newInterfaceRNodeBtPeer"
                                            v-model:newInterfacePort="newInterfacePort"
                                            v-model:RNodeGHzValue.number="RNodeGHzValue"
                                            v-model:RNodeMHzValue.number="RNodeMHzValue"
                                            v-model:RNodekHzValue.number="RNodekHzValue"
                                            v-model:newInterfaceBandwidth="newInterfaceBandwidth"
                                            v-model:newInterfaceTxpower.number="newInterfaceTxpower"
                                            v-model:newInterfaceSpreadingFactor="newInterfaceSpreadingFactor"
                                            v-model:newInterfaceCodingRate="newInterfaceCodingRate"
                                            v-model:newInterfaceFlowControl="newInterfaceFlowControl"
                                            v-model:newInterfaceIDCallsign="newInterfaceIDCallsign"
                                            v-model:newInterfaceIDInterval="newInterfaceIDInterval"
                                            v-model:newInterfaceAirtimeLimitLong="newInterfaceAirtimeLimitLong"
                                            v-model:newInterfaceAirtimeLimitShort="newInterfaceAirtimeLimitShort"
                                            v-model:newInterfaceSpeed="newInterfaceSpeed"
                                            v-model:newInterfaceDatabits="newInterfaceDatabits"
                                            v-model:newInterfaceParity="newInterfaceParity"
                                            v-model:newInterfaceStopbits="newInterfaceStopbits"
                                            v-model:newInterfacePreamble="newInterfacePreamble"
                                            v-model:newInterfaceTXTail="newInterfaceTXTail"
                                            v-model:newInterfacePersistence="newInterfacePersistence"
                                            v-model:newInterfaceSlotTime="newInterfaceSlotTime"
                                            v-model:newInterfaceCallsign="newInterfaceCallsign"
                                            v-model:newInterfaceSSID="newInterfaceSSID"
                                            v-model:newInterfaceGroupID="newInterfaceGroupID"
                                            v-model:newInterfaceDiscoveryScope="newInterfaceDiscoveryScope"
                                            v-model:newInterfaceMulticastAddressType="newInterfaceMulticastAddressType"
                                            v-model:newInterfaceDiscoveryPort="newInterfaceDiscoveryPort"
                                            v-model:newInterfaceDataPort="newInterfaceDataPort"
                                            v-model:newInterfaceDevices="newInterfaceDevices"
                                            v-model:newInterfaceIgnoredDevices="newInterfaceIgnoredDevices"
                                            v-model:newInterfaceConfiguredBitrate="newInterfaceConfiguredBitrate"
                                            v-model:newInterfaceCommand="newInterfaceCommand"
                                            v-model:newInterfaceRespawnDelay="newInterfaceRespawnDelay"
                                            v-model:newInterfaceHttpTunnelMode="newInterfaceHttpTunnelMode"
                                            v-model:newInterfaceHttpServerUrl="newInterfaceHttpServerUrl"
                                            v-model:newInterfaceHttpListenHost="newInterfaceHttpListenHost"
                                            v-model:newInterfaceHttpListenPort="newInterfaceHttpListenPort"
                                            v-model:newInterfaceHttpPollInterval="newInterfaceHttpPollInterval"
                                            v-model:newInterfaceHttpCheckUserAgent="newInterfaceHttpCheckUserAgent"
                                            v-model:newInterfaceHttpVersion="newInterfaceHttpVersion"
                                            v-model:newInterfaceHttpMtu="newInterfaceHttpMtu"
                                            v-model:newInterfaceHttpUserAgent="newInterfaceHttpUserAgent"
                                            v-model:newInterfaceHttpTlsCertfile="newInterfaceHttpTlsCertfile"
                                            v-model:newInterfaceHttpTlsKeyfile="newInterfaceHttpTlsKeyfile"
                                            v-model:newInterfaceHttpTlsVerify="newInterfaceHttpTlsVerify"
                                            v-model:newInterfaceAwareMode="newInterfaceAwareMode"
                                            v-model:newInterfaceAwarePeers="newInterfaceAwarePeers"
                                        />

                                        <div v-if="newInterfaceType === '__external__'" class="space-y-4">
                                            <AddInterfaceExternalIntro />
                                            <div
                                                class="rounded-xl border border-sem-warning dark:border-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 p-3 space-y-2"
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
                                :newInterfaceType="newInterfaceType"
                                :RNodeInterfaceLoRaParameters="RNodeInterfaceLoRaParameters"
                                :discovery="discovery"
                                :apply-discovery-patch="applyDiscoveryPatch"
                                :reticulumDiscovery="reticulumDiscovery"
                                :savingDiscovery="savingDiscovery"
                                :saveReticulumDiscoveryConfig="saveReticulumDiscoveryConfig"
                                :sharedInterfaceSettings="sharedInterfaceSettings"
                            />

                            <AddInterfaceSaveFooter
                                :isSaving="isSaving"
                                :isEditingInterface="isEditingInterface"
                                :saveInterface="saveInterface"
                            />
                        </div>
                    </div>

                    <AddInterfaceSidebar
                        v-model:raw-config-input="rawConfigInput"
                        v-model:community-type-filter="communityTypeFilter"
                        :isEditingInterface="isEditingInterface"
                        :communityPresetsEnabled="communityPresetsEnabled"
                        :communityInterfaces="communityInterfaces"
                        :communityTypeFilterOptions="communityTypeFilterOptions"
                        :filteredCommunityInterfaces="filteredCommunityInterfaces"
                        :updateConfig="updateConfig"
                        :communityPresetAddress="communityPresetAddress"
                        :quickAddInterfaceFromConfig="quickAddInterfaceFromConfig"
                        :communityPresetsDismissed="communityPresetsDismissed"
                        :communityInterfacesFetchDone="communityInterfacesFetchDone"
                        :brand="brand"
                        :brandHost="brandHost"
                        :handleRawConfigInput="handleRawConfigInput"
                        :detectedConfigs="detectedConfigs"
                    />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useInterfaceChangesStore } from "../../js/stores/interfaceChangesStore.js";
import DialogUtils from "../../js/DialogUtils";
import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";
import { numOrNull, parseRNodeFrequencyHz } from "../../js/interfaceDiscoveryUtils";
import {
    COMMUNITY_FILTER_OPTIONS,
    communityPresetAddress as presetAddress,
    filterCommunityInterfaces,
} from "../../js/interfaces/communityPresetFilter.js";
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
import { RETICULUM_MANUAL_INTERFACES_OVERVIEW_REL } from "../../js/reticulumDocsEntryUrl.js";
import { brand } from "../../js/brand.js";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import { useRNodeInterfaceForm } from "../../js/interfaces/useRNodeInterfaceForm.js";
import {
    buildPayloadFromImportedConfig,
    isDedicatedFormInterfaceType,
    parseBool,
} from "../../js/interfaces/addInterfaceParseUtils.js";
import { useInterfaceSaveLoad } from "./useInterfaceSaveLoad.js";

defineOptions({ name: "AddInterfacePage" });

const docsReticulumInterfacesOverview = RETICULUM_MANUAL_INTERFACES_OVERVIEW_REL;

const instance = getCurrentInstance();
const ownerInstance = instance;
const injectedRouter = useRouter();
const injectedRoute = useRoute();
function resolveRouter() {
    return instance?.proxy?.$router ?? injectedRouter;
}
function resolveRoute() {
    return instance?.proxy?.$route ?? injectedRoute;
}
const t = useTranslateUi();
const rawConfigInput = ref("");
const detectedConfigs = ref([]);
const isSaving = ref(false);
const isEditingInterface = ref(false);
const customExternalTypeName = ref("");
const customExternalOptionsJson = ref("{}");
const interfaceModulesPath = ref("");
const installedInterfaceModules = ref([]);
const interfaceModuleOverwrite = ref(false);
const interfaceModuleBusy = ref(false);
const config = ref(null);
const communityInterfaces = ref([]);
const communityInterfacesFetchDone = ref(false);
const communityTypeFilter = ref("all");
const comports = ref([]);
const comportsLoading = ref(false);
const comportsLoaded = ref(false);
const comportsError = ref(null);
const comportsRequestSeq = ref(0);
const hostKernelInterfaces = ref([]);
const hostKernelInterfacesLoading = ref(false);
const hostKernelInterfacesUnavailable = ref(null);
const newInterfaceName = ref(null);
const newInterfaceType = ref(null);
const newInterfaceGroupID = ref(null);
const newInterfaceMulticastAddressType = ref(null);
const newInterfaceDevices = ref(null);
const newInterfaceIgnoredDevices = ref(null);
const newInterfaceDiscoveryScope = ref(null);
const newInterfaceDiscoveryPort = ref(null);
const newInterfaceDataPort = ref(null);
const newInterfaceTargetHost = ref(null);
const newInterfaceTargetPort = ref(null);
const newInterfaceTransportIdentity = ref(null);
const newInterfaceListenIp = ref(null);
const newInterfaceListenPort = ref(null);
const newInterfaceNetworkDevice = ref(null);
const newInterfacePreferIPV6 = ref(false);
const newInterfaceKISSFramingEnabled = ref(false);
const newInterfaceI2PTunnelingEnabled = ref(false);
const newInterfaceConnectTimeout = ref(null);
const newInterfaceMaxReconnectTries = ref(null);
const newInterfaceFixedMTU = ref(null);
const newInterfaceBootstrapOnly = ref(true);
const newInterfaceConfiguredBitrate = ref(null);
const newInterfaceConnectable = ref(false);
const newInterfaceBackboneListenMode = ref(false);
const newInterfaceBackboneListenPort = ref(null);
const newInterfaceBackboneListenIp = ref(null);
const newInterfaceBackboneListenDevice = ref(null);
const newInterfaceBlockFastFlapping = ref(true);
const newInterfaceFastFlappingBlockTime = ref(720);
const newInterfaceFastFlappingThreshold = ref(20);
const newInterfaceFastFlappingGrace = ref(5);
const newInterfaceClientLimit = ref(null);
const newInterfaceHttpTunnelMode = ref("client");
const newInterfaceHttpServerUrl = ref(null);
const newInterfaceHttpPollInterval = ref(0.1);
const newInterfaceHttpListenHost = ref("0.0.0.0");
const newInterfaceHttpListenPort = ref(8080);
const newInterfaceHttpMtu = ref(4096);
const newInterfaceHttpVersion = ref(1);
const newInterfaceHttpUserAgent = ref("RNS-HTTP-Tunnel/1.0");
const newInterfaceHttpCheckUserAgent = ref(true);
const newInterfaceHttpTlsVerify = ref(true);
const newInterfaceHttpTlsCertfile = ref(null);
const newInterfaceHttpTlsKeyfile = ref(null);
const locallinkCapabilities = ref(null);
const newInterfaceAwareMode = ref("subscribe");
const newInterfaceAwarePeers = ref(4);
const awarePermissionRequesting = ref(false);
const androidBridge = ref(new AndroidBridge());
const reticulumInstance = reactive({
    share_instance: true,
    local_hops_delta: false,
    respond_to_probes: false,
    enable_remote_management: false,
    shared_instance_type: "",
    instance_name: "default",
    rpc_key: null,
    rpc_config_snippet: null,
    is_connected_to_shared_instance: false,
    enable_transport: false,
});
const existingInterfaces = ref({});
const sharedInterfaceSettings = reactive({
    mode: null,
    network_name: null,
    passphrase: null,
    ifac_size: null,
    bitrate: null,
    recursive_prs: false,
    announces_from_internal: true,
    announces_to_internal: false,
    gravity: null,
    hop_limiter: null,
});
const discovery = reactive({
    discoverable: false,
    discovery_name: "",
    announce_interval: 360,
    reachable_on: "",
    discovery_stamp_value: 14,
    discovery_encrypt: false,
    publish_ifac: false,
    latitude: null,
    longitude: null,
    height: null,
    location_cmd: "",
    discovery_frequency: null,
    discovery_bandwidth: null,
    discovery_modulation: null,
});
const reticulumDiscovery = reactive({
    discover_interfaces: false,
    interface_discovery_sources: "",
    interface_discovery_whitelist: "",
    interface_discovery_blacklist: "",
    required_discovery_value: null,
    autoconnect_discovered_interfaces: null,
    default_bootstrap_only: false,
    network_identity: "",
});
const savingDiscovery = ref(false);
const newInterfaceForwardIp = ref(null);
const newInterfaceForwardPort = ref(null);
const newInterfaceIodineRole = ref("client");
const newInterfaceIodineDomain = ref("");
const I2PSettings = reactive({
    newInterfacePeers: [],
});
const newInterfacePort = ref(null);
const newInterfaceSpeed = ref(null);
const newInterfaceDatabits = ref(null);
const newInterfaceParity = ref(null);
const newInterfaceStopbits = ref(null);
const newInterfacePreamble = ref(null);
const newInterfaceTXTail = ref(null);
const newInterfacePersistence = ref(null);
const newInterfaceSlotTime = ref(null);
const newInterfaceSSID = ref(null);
const newInterfaceCallsign = ref(null);
const newInterfaceIDCallsign = ref(null);
const newInterfaceIDInterval = ref(null);
const newInterfaceFlowControl = ref(false);
const newInterfaceAirtimeLimitLong = ref(null);
const newInterfaceAirtimeLimitShort = ref(null);
const newInterfaceCommand = ref(null);
const newInterfaceRespawnDelay = ref(null);
let onWindowResize = null;
let _awarePermListener = null;

const __useRNodeInterfaceForm = useRNodeInterfaceForm();
const {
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
} = __useRNodeInterfaceForm;

const brandHost = computed(() => {
    try {
        return new URL(brand.homepage).hostname;
    } catch {
        return brand.homepage;
    }
});
const communityTypeFilterOptions = computed(() => {
    return COMMUNITY_FILTER_OPTIONS;
});
const filteredCommunityInterfaces = computed(() => {
    return filterCommunityInterfaces(communityInterfaces.value, communityTypeFilter.value);
});
const communityPresetsEnabled = computed(() => {
    if (isEditingInterface.value) {
        return false;
    }
    const c = config.value;
    if (!c) {
        return true;
    }
    const v = c.show_suggested_community_interfaces;
    if (v === undefined || v === null) {
        return true;
    }
    return parseBool(v);
});
const communityPresetsDismissed = computed(() => {
    if (isEditingInterface.value || !config.value) {
        return false;
    }
    const v = config.value.show_suggested_community_interfaces;
    if (v === undefined || v === null) {
        return false;
    }
    return !parseBool(v);
});
const reticulumMinFixedMtu = computed(() => {
    return 500;
});
const serialPortsEmptyMessage = computed(() => {
    return androidBridge.value.isAvailable()
        ? t("interfaces.serial_ports_empty_android")
        : t("interfaces.serial_ports_empty");
});
const serialPortMissingValue = computed(() => {
    if (!newInterfacePort.value) {
        return null;
    }
    return comports.value.some((port) => port.device === newInterfacePort.value) ? null : newInterfacePort.value;
});
const serialPortMissingOptionLabel = computed(() => {
    const suffix = comportsLoaded.value ? ` (${t("interfaces.serial_port_not_detected")})` : "";
    return `${serialPortMissingValue.value ?? ""}${suffix}`;
});
const transportEnabled = computed(() => {
    if (config.value && config.value.is_transport_enabled === true) {
        return true;
    }
    return reticulumInstance.enable_transport === true;
});
const hasExistingI2PInterface = computed(() => {
    return Object.values(existingInterfaces.value || {}).some((iface) => iface && iface.type === "I2PInterface");
});
const canAddI2PInterface = computed(() => {
    if (isEditingInterface.value && newInterfaceType.value === "I2PInterface") {
        return true;
    }
    return transportEnabled.value && !hasExistingI2PInterface.value;
});
const awareInterfaceSupported = computed(() => {
    const caps = locallinkCapabilities.value;
    return Boolean(caps && caps.supported && caps.wifi_aware && caps.wifi_aware_available);
});
const awareNeedsPermission = computed(() => {
    const caps = locallinkCapabilities.value;
    return Boolean(awareInterfaceSupported.value && caps && !caps.permission_nearby_wifi);
});
const awareTileHint = computed(() => {
    const caps = locallinkCapabilities.value;
    if (caps === null) {
        return t("interfaces.aware_checking");
    }
    if (!caps.supported) {
        return t("interfaces.aware_android_only");
    }
    if (!caps.wifi_aware) {
        return t("interfaces.aware_not_supported");
    }
    if (!caps.wifi_aware_available) {
        return t("interfaces.aware_unavailable");
    }
    if (!caps.permission_nearby_wifi) {
        return t("interfaces.aware_permission_required");
    }
    return null;
});
const iodineCommandHint = computed(() => {
    const domain = (newInterfaceIodineDomain.value || "").trim() || "tunnel.example.com";
    const serverIp = newInterfaceIodineRole.value === "server" ? newInterfaceListenIp.value || "10.0.0.1" : "10.0.0.1";
    if (newInterfaceIodineRole.value === "server") {
        return t("interfaces.iodine_hint_server", { domain, ip: serverIp });
    }
    return t("interfaces.iodine_hint_client", { domain });
});

function communityPresetAddress(iface) {
    return presetAddress(iface);
}

async function loadLocalLinkCapabilities() {
    try {
        const res = await window.api.get(apiPath("/locallink/capabilities"));
        locallinkCapabilities.value = res.data || { supported: false };
    } catch {
        locallinkCapabilities.value = { supported: false };
    }
}

async function requestAwarePermission() {
    awarePermissionRequesting.value = true;
    try {
        const result = await androidBridge.value.requestPermission(AndroidBridge.PERM_NEARBY_WIFI);
        if (result === "granted") {
            await loadLocalLinkCapabilities();
        } else if (result === "settings") {
            ToastUtils.warning(t("tools.nearby.permission_settings"));
        } else if (result !== "requested") {
            ToastUtils.warning(t("interfaces.aware_permission_failed"));
        }
    } finally {
        awarePermissionRequesting.value = false;
    }
}

async function requestRNodeBluetoothPermission() {
    // RNode BLE and classic Bluetooth both fail silently on Android
    // without BLUETOOTH_CONNECT/BLUETOOTH_SCAN, so ask while the user
    // is still looking at the form instead of after a dead attach.
    if (!androidBridge.value.isAvailable()) {
        return;
    }
    if (androidBridge.value.hasPermission(AndroidBridge.PERM_BLUETOOTH)) {
        return;
    }
    const result = await androidBridge.value.requestPermission(AndroidBridge.PERM_BLUETOOTH);
    if (result === "settings") {
        ToastUtils.error(t("interfaces.rnode_bt_permission_denied"));
    } else if (result !== "granted" && result !== "requested" && result !== true) {
        ToastUtils.warning(t("interfaces.rnode_bt_permission_denied"));
    }
}

async function onRNodeBleToggled(value) {
    setRNodeTransportBle(value);
    if (value) {
        await requestRNodeBluetoothPermission();
    }
}

async function onRNodeBtToggled(value) {
    setRNodeTransportBt(value);
    if (value) {
        await requestRNodeBluetoothPermission();
    }
}

const {
    loadInterfaceToEdit,
    handleRawConfigInput,
    applyConfig,
    applyDiscoveredInterfacePrefill,
    applyIodineDefaults,
    quickAddInterfaceFromConfig,
    validateFixedMtuOrWarn,
    saveInterface,
} = useInterfaceSaveLoad({
    t,
    resolveRouter,
    ownerInstance,
    requestRNodeBluetoothPermission,
    calculateFrequencyInHz,
    buildRNodeTcpPort,
    parseRnodeTcpHostFromPort,
    effectiveRNodeBlePort,
    effectiveRNodeBtPort,
    rawConfigInput,
    detectedConfigs,
    isSaving,
    isEditingInterface,
    customExternalTypeName,
    customExternalOptionsJson,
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
    newInterfaceIodineRole,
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
    newInterfaceAwareMode,
    newInterfaceAwarePeers,
    newInterfaceForwardIp,
    newInterfaceForwardPort,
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
    newInterfaceRNodeUseIP,
    newInterfaceRNodeUseBle,
    newInterfaceRNodeBlePeer,
    newInterfaceRNodeUseBt,
    newInterfaceRNodeBtPeer,
    newInterfaceRNodeIPHost,
    newInterfaceFrequency,
    newInterfaceBandwidth,
    newInterfaceTxpower,
    newInterfaceSpreadingFactor,
    newInterfaceCodingRate,
    RNodeGHzValue,
    RNodeMHzValue,
    RNodekHzValue,
    sharedInterfaceSettings,
    discovery,
    reticulumMinFixedMtu,
    canAddI2PInterface,
    transportEnabled,
    awareInterfaceSupported,
    awareTileHint,
});

watch(newInterfaceType, (value) => {
    if (value === "__external__") {
        loadInstalledInterfaceModules();
    }
    if (value === "IodineUDPInterface") {
        applyIodineDefaults();
    }
});
watch(newInterfaceIodineRole, () => {
    if (newInterfaceType.value === "IodineUDPInterface") {
        applyIodineDefaults();
    }
});

onMounted(() => {
    getConfig();
    loadReticulumInstance();
    loadExistingInterfaces();
    loadReticulumDiscoveryConfig();
    loadComports();
    loadHostKernelInterfaces();
    loadCommunityInterfaces();
    loadLocalLinkCapabilities();
    _awarePermListener = (event) => {
        if (event?.detail?.group === "nearby_wifi") {
            loadLocalLinkCapabilities();
        }
    };
    window.addEventListener("meshchatx-android-permission", _awarePermListener);
    if (newInterfaceType.value === "__external__") {
        loadInstalledInterfaceModules();
    }

    // check if we are editing an interface
    const interfaceName = resolveRoute().query.interface_name;
    if (interfaceName != null) {
        isEditingInterface.value = true;
        loadInterfaceToEdit(interfaceName);
    }

    // check if we have a discovered interface prefill payload
    if (resolveRoute().query.from_discovered) {
        applyDiscoveredInterfacePrefill();
    }
});

onBeforeUnmount(() => {
    if (_awarePermListener) {
        window.removeEventListener("meshchatx-android-permission", _awarePermListener);
    }
});

function applyDiscoveryPatch(patch) {
    Object.assign(discovery, patch);
}

async function loadInstalledInterfaceModules() {
    try {
        const response = await window.api.get(apiPath("/reticulum/interface-modules"));
        interfaceModulesPath.value = response.data?.interfacepath || "";
        installedInterfaceModules.value = Array.isArray(response.data?.modules) ? response.data.modules : [];
    } catch (e) {
        console.log(e);
        interfaceModulesPath.value = "";
        installedInterfaceModules.value = [];
    }
}

function pickInterfaceModuleFile() {
    const input = (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs["interface-module-file-input"];
    if (input) {
        input.value = "";
        input.click();
    }
}

async function onInterfaceModuleFileSelected(event) {
    const file = event?.target?.files?.[0];
    if (!file) {
        return;
    }
    interfaceModuleBusy.value = true;
    try {
        const formData = new FormData();
        formData.append("file", file, file.name);
        if (interfaceModuleOverwrite.value) {
            formData.append("overwrite", "1");
        }
        const response = await window.api.post(apiPath("/reticulum/interface-modules"), formData);
        const typeName = response.data?.type;
        if (typeName) {
            customExternalTypeName.value = typeName;
        }
        ToastUtils.success(response.data?.message || t("interfaces.custom_external_install_success"));
        await loadInstalledInterfaceModules();
    } catch (e) {
        const message = e?.response?.data?.message || t("interfaces.custom_external_install_failed");
        ToastUtils.error(message);
    } finally {
        interfaceModuleBusy.value = false;
        if (event?.target) {
            event.target.value = "";
        }
    }
}

async function deleteInstalledInterfaceModule(typeName) {
    if (!typeName || interfaceModuleBusy.value) {
        return;
    }
    interfaceModuleBusy.value = true;
    try {
        const response = await window.api.delete(
            apiPath(`/reticulum/interface-modules/${encodeURIComponent(typeName)}`)
        );
        ToastUtils.success(response.data?.message || t("interfaces.custom_external_module_deleted"));
        if (customExternalTypeName.value === typeName) {
            customExternalTypeName.value = "";
        }
        await loadInstalledInterfaceModules();
    } catch (e) {
        const message = e?.response?.data?.message || t("interfaces.custom_external_module_delete_failed");
        ToastUtils.error(message);
    } finally {
        interfaceModuleBusy.value = false;
    }
}

async function getConfig() {
    try {
        const response = await window.api.get(apiPath("/config"));
        config.value = response.data.config;
    } catch (e) {
        console.log(e);
    }
}

async function loadReticulumInstance() {
    try {
        const response = await window.api.get(apiPath("/reticulum/instance"));
        if (response.data?.instance) {
            Object.assign(reticulumInstance, response.data.instance);
        }
    } catch (e) {
        console.log(e);
    }
}

async function loadExistingInterfaces() {
    try {
        const response = await window.api.get(apiPath("/reticulum/interfaces"));
        existingInterfaces.value = response.data?.interfaces || {};
    } catch (e) {
        console.log(e);
        existingInterfaces.value = {};
    }
}

async function updateConfig(config) {
    try {
        const response = await window.api.patch(apiPath("/config"), config);
        config.value = response.data.config;
    } catch (e) {
        ToastUtils.error(t("common.save_failed"));
        console.log(e);
    }
}

async function loadReticulumDiscoveryConfig() {
    try {
        const response = await window.api.get(apiPath("/reticulum/discovery"));
        const discovery = response.data?.discovery ?? {};
        reticulumDiscovery.discover_interfaces = parseBool(discovery.discover_interfaces);
        reticulumDiscovery.interface_discovery_whitelist = discovery.interface_discovery_whitelist ?? "";
        reticulumDiscovery.interface_discovery_blacklist = discovery.interface_discovery_blacklist ?? "";
        reticulumDiscovery.default_bootstrap_only = parseBool(discovery.default_bootstrap_only ?? false);
        if (!isEditingInterface.value) {
            newInterfaceBootstrapOnly.value = reticulumDiscovery.default_bootstrap_only;
        }
    } catch (e) {
        console.log(e);
    }
}

async function saveReticulumDiscoveryConfig() {
    if (savingDiscovery.value) return;
    savingDiscovery.value = true;
    try {
        const payload = {
            discover_interfaces: reticulumDiscovery.discover_interfaces,
            interface_discovery_whitelist: reticulumDiscovery.interface_discovery_whitelist || null,
            interface_discovery_blacklist: reticulumDiscovery.interface_discovery_blacklist || null,
            default_bootstrap_only: reticulumDiscovery.default_bootstrap_only,
        };
        await window.api.patch(apiPath("/reticulum/discovery"), payload);
        ToastUtils.success("Discovery listener preferences saved.");
    } catch (e) {
        ToastUtils.error("Failed to save discovery preferences.");
        console.log(e);
    } finally {
        savingDiscovery.value = false;
    }
}

async function loadComports() {
    const requestSeq = ++comportsRequestSeq.value;
    comportsLoading.value = true;
    comportsError.value = null;
    try {
        const response = await window.api.get(apiPath("/comports"));
        if (requestSeq !== comportsRequestSeq.value) {
            return;
        }
        comports.value = Array.isArray(response.data?.comports) ? response.data.comports : [];
        comportsLoaded.value = true;
    } catch (e) {
        if (requestSeq !== comportsRequestSeq.value) {
            return;
        }
        console.log(e);
        comportsError.value = t("interfaces.comports_load_failed");
    } finally {
        if (requestSeq === comportsRequestSeq.value) {
            comportsLoading.value = false;
        }
    }
}

function serialPortOptionLabel(port) {
    const product = port.product || t("interfaces.serial_port_product_unknown");
    const base = `${port.device} (${product})`;
    return port.has_permission === false ? `${base} (${t("interfaces.serial_port_permission_suffix")})` : base;
}

function onSerialPortChange() {
    const port = comports.value.find((entry) => entry.device === newInterfacePort.value);
    if (port && port.has_permission === false) {
        requestUsbSerialPermission(port.device);
    }
}

async function requestUsbSerialPermission(deviceName) {
    try {
        const response = await window.api.post(apiPath("/comports/usb-permission"), {
            device: deviceName,
        });
        if (response.data?.granted) {
            ToastUtils.success(t("interfaces.usb_permission_granted"));
            await loadComports();
        } else if (response.data?.requested) {
            ToastUtils.warning(t("interfaces.usb_permission_requested"));
        } else {
            ToastUtils.warning(t("interfaces.usb_permission_failed"));
        }
    } catch (e) {
        console.log(e);
        ToastUtils.error(t("interfaces.usb_permission_failed"));
    }
}

function autoInterfaceChipActive(fieldKey, token) {
    const raw = this[fieldKey];
    if (raw == null || raw === "") {
        return false;
    }
    return String(raw)
        .split(",")
        .map((s) => s.trim())
        .includes(token);
}

function toggleAutoInterfaceCommaToken(fieldKey, token) {
    const raw = this[fieldKey];
    let str = raw == null || raw === "" ? "" : String(raw);
    const tokens = str
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    const i = tokens.indexOf(token);
    if (i === -1) {
        tokens.push(token);
    } else {
        tokens.splice(i, 1);
    }
    const next = tokens.join(", ");
    this[fieldKey] = next === "" ? null : next;
}

async function loadHostKernelInterfaces() {
    hostKernelInterfacesLoading.value = true;
    hostKernelInterfacesUnavailable.value = null;
    try {
        const response = await window.api.get(apiPath("/system/network-interfaces"));
        hostKernelInterfaces.value = response.data.interfaces || [];
        hostKernelInterfacesUnavailable.value = response.data.unavailable_reason || null;
    } catch (e) {
        hostKernelInterfaces.value = [];
        hostKernelInterfacesUnavailable.value = e.response?.data?.message ?? e.message ?? "unavailable";
        console.log(e);
    } finally {
        hostKernelInterfacesLoading.value = false;
    }
}

async function loadCommunityInterfaces() {
    try {
        const response = await window.api.get(apiPath("/community-interfaces"));
        communityInterfaces.value = response.data.interfaces ?? [];
    } catch (e) {
        console.log(e);
        communityInterfaces.value = [];
    } finally {
        communityInterfacesFetchDone.value = true;
    }
}

function addI2PPeer(address = "") {
    I2PSettings.newInterfacePeers.push(address);
}

function removeI2PPeer(index) {
    I2PSettings.newInterfacePeers.splice(index, 1);
}

function useKISSAX25() {
    newInterfaceType.value = newInterfaceType.value === "AX25KISSInterface" ? "KISSInterface" : "AX25KISSInterface";
}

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
.glass-card {
    @apply bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border rounded-3xl shadow-xl p-6;
}
.input-field {
    @apply bg-sem-surface-muted/90 dark:bg-sem-surface border border-sem-border text-sm rounded-2xl focus:ring-2 focus:ring-sem-info focus:border-sem-info dark:focus:ring-sem-focus dark:focus:border-sem-accent block w-full p-2.5 text-sem-fg text-sem-fg transition;
}
.glass-label {
    @apply mb-1.5 block text-xs uppercase font-bold text-sem-fg-muted tracking-wider;
}
.glass-field {
    @apply space-y-1;
}
</style>
