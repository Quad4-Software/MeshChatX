<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <AddInterfaceTcpClientFields
        :newInterfaceType="newInterfaceType"
        :reticulumMinFixedMtu="reticulumMinFixedMtu"
        v-model:newInterfaceTargetHost="newInterfaceTargetHost"
        v-model:newInterfaceTargetPort="newInterfaceTargetPort"
        v-model:newInterfaceBootstrapOnly="newInterfaceBootstrapOnly"
        v-model:newInterfaceKISSFramingEnabled="newInterfaceKISSFramingEnabled"
        v-model:newInterfaceI2PTunnelingEnabled="newInterfaceI2PTunnelingEnabled"
        v-model:newInterfaceConnectTimeout="newInterfaceConnectTimeout"
        v-model:newInterfaceMaxReconnectTries="newInterfaceMaxReconnectTries"
        v-model:newInterfaceFixedMTU="newInterfaceFixedMTU"
    />

    <AddInterfaceBackboneFields
        :newInterfaceType="newInterfaceType"
        :hostKernelInterfacesLoading="hostKernelInterfacesLoading"
        :hostKernelInterfaces="hostKernelInterfaces"
        :hostKernelInterfacesUnavailable="hostKernelInterfacesUnavailable"
        v-model:newInterfaceBackboneListenMode="newInterfaceBackboneListenMode"
        v-model:newInterfaceTargetHost="newInterfaceTargetHost"
        v-model:newInterfaceTargetPort="newInterfaceTargetPort"
        v-model:newInterfaceTransportIdentity="newInterfaceTransportIdentity"
        v-model:newInterfaceBootstrapOnly="newInterfaceBootstrapOnly"
        v-model:newInterfaceBackboneListenIp="newInterfaceBackboneListenIp"
        v-model:newInterfaceBackboneListenPort="newInterfaceBackboneListenPort"
        v-model:newInterfaceBackboneListenDevice="newInterfaceBackboneListenDevice"
        v-model:newInterfacePreferIPV6="newInterfacePreferIPV6"
        v-model:newInterfaceBlockFastFlapping="newInterfaceBlockFastFlapping"
        v-model:newInterfaceFastFlappingBlockTime="newInterfaceFastFlappingBlockTime"
        v-model:newInterfaceFastFlappingThreshold="newInterfaceFastFlappingThreshold"
        v-model:newInterfaceFastFlappingGrace="newInterfaceFastFlappingGrace"
        v-model:newInterfaceClientLimit="newInterfaceClientLimit"
    />

    <AddInterfaceTcpServerFields
        :newInterfaceType="newInterfaceType"
        :hostKernelInterfacesLoading="hostKernelInterfacesLoading"
        :hostKernelInterfaces="hostKernelInterfaces"
        :hostKernelInterfacesUnavailable="hostKernelInterfacesUnavailable"
        v-model:newInterfaceListenIp="newInterfaceListenIp"
        v-model:newInterfaceListenPort="newInterfaceListenPort"
        v-model:newInterfaceNetworkDevice="newInterfaceNetworkDevice"
        v-model:newInterfacePreferIPV6="newInterfacePreferIPV6"
        v-model:newInterfaceI2PTunnelingEnabled="newInterfaceI2PTunnelingEnabled"
    />

    <AddInterfaceUdpFields
        :newInterfaceType="newInterfaceType"
        v-model:newInterfaceForwardIp="newInterfaceForwardIp"
        v-model:newInterfaceForwardPort="newInterfaceForwardPort"
    />

    <AddInterfaceIodineFields
        :newInterfaceType="newInterfaceType"
        :iodineCommandHint="iodineCommandHint"
        v-model:newInterfaceIodineRole="newInterfaceIodineRole"
        v-model:newInterfaceIodineDomain="newInterfaceIodineDomain"
    />

    <AddInterfaceI2pFields
        :newInterfaceType="newInterfaceType"
        :transportEnabled="transportEnabled"
        :hasExistingI2PInterface="hasExistingI2PInterface"
        :isEditingInterface="isEditingInterface"
        :I2PSettings="I2PSettings"
        :removeI2PPeer="removeI2PPeer"
        :addI2PPeer="addI2PPeer"
        v-model:newInterfaceConnectable="newInterfaceConnectable"
    />

    <AddInterfaceRNodeFields
        :newInterfaceType="newInterfaceType"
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
    />

    <AddInterfaceSerialFields
        :newInterfaceType="newInterfaceType"
        v-model:newInterfaceSpeed="newInterfaceSpeed"
        v-model:newInterfaceDatabits="newInterfaceDatabits"
        v-model:newInterfaceParity="newInterfaceParity"
        v-model:newInterfaceStopbits="newInterfaceStopbits"
    />

    <AddInterfaceKissFields
        :newInterfaceType="newInterfaceType"
        v-model:newInterfacePreamble="newInterfacePreamble"
        v-model:newInterfaceTXTail="newInterfaceTXTail"
        v-model:newInterfacePersistence="newInterfacePersistence"
        v-model:newInterfaceSlotTime="newInterfaceSlotTime"
        v-model:newInterfaceFlowControl="newInterfaceFlowControl"
        v-model:newInterfaceIDCallsign="newInterfaceIDCallsign"
        v-model:newInterfaceIDInterval="newInterfaceIDInterval"
    />

    <AddInterfaceAx25Fields
        :newInterfaceType="newInterfaceType"
        v-model:newInterfaceCallsign="newInterfaceCallsign"
        v-model:newInterfaceSSID="newInterfaceSSID"
    />

    <AddInterfaceAutoFields
        :newInterfaceType="newInterfaceType"
        :hostKernelInterfacesLoading="hostKernelInterfacesLoading"
        :hostKernelInterfaces="hostKernelInterfaces"
        :hostKernelInterfacesUnavailable="hostKernelInterfacesUnavailable"
        :autoInterfaceChipActive="autoInterfaceChipActive"
        :toggleAutoInterfaceCommaToken="toggleAutoInterfaceCommaToken"
        v-model:newInterfaceGroupID="newInterfaceGroupID"
        v-model:newInterfaceDiscoveryScope="newInterfaceDiscoveryScope"
        v-model:newInterfaceMulticastAddressType="newInterfaceMulticastAddressType"
        v-model:newInterfaceDiscoveryPort="newInterfaceDiscoveryPort"
        v-model:newInterfaceDataPort="newInterfaceDataPort"
        v-model:newInterfaceDevices="newInterfaceDevices"
        v-model:newInterfaceIgnoredDevices="newInterfaceIgnoredDevices"
        v-model:newInterfaceConfiguredBitrate="newInterfaceConfiguredBitrate"
    />

    <AddInterfacePipeFields
        :newInterfaceType="newInterfaceType"
        v-model:newInterfaceCommand="newInterfaceCommand"
        v-model:newInterfaceRespawnDelay="newInterfaceRespawnDelay"
    />

    <AddInterfaceHttpTunnelFields
        :newInterfaceType="newInterfaceType"
        :docsReticulumInterfacesOverview="docsReticulumInterfacesOverview"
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
    />

    <AddInterfaceLocalFields
        :newInterfaceType="newInterfaceType"
        :docsReticulumInterfacesOverview="docsReticulumInterfacesOverview"
    />

    <AddInterfaceWifiAwareFields
        :newInterfaceType="newInterfaceType"
        :awareNeedsPermission="awareNeedsPermission"
        :awarePermissionRequesting="awarePermissionRequesting"
        :requestAwarePermission="requestAwarePermission"
        v-model:newInterfaceAwareMode="newInterfaceAwareMode"
        v-model:newInterfaceAwarePeers="newInterfaceAwarePeers"
    />
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import AddInterfaceTcpClientFields from "./AddInterfaceTcpClientFields.vue";
import AddInterfaceBackboneFields from "./AddInterfaceBackboneFields.vue";
import AddInterfaceTcpServerFields from "./AddInterfaceTcpServerFields.vue";
import AddInterfaceUdpFields from "./AddInterfaceUdpFields.vue";
import AddInterfaceIodineFields from "./AddInterfaceIodineFields.vue";
import AddInterfaceI2pFields from "./AddInterfaceI2pFields.vue";
import AddInterfaceRNodeFields from "./AddInterfaceRNodeFields.vue";
import AddInterfaceSerialFields from "./AddInterfaceSerialFields.vue";
import AddInterfaceKissFields from "./AddInterfaceKissFields.vue";
import AddInterfaceAx25Fields from "./AddInterfaceAx25Fields.vue";
import AddInterfaceAutoFields from "./AddInterfaceAutoFields.vue";
import AddInterfacePipeFields from "./AddInterfacePipeFields.vue";
import AddInterfaceHttpTunnelFields from "./AddInterfaceHttpTunnelFields.vue";
import AddInterfaceLocalFields from "./AddInterfaceLocalFields.vue";
import AddInterfaceWifiAwareFields from "./AddInterfaceWifiAwareFields.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    reticulumMinFixedMtu: {
        type: Number,
        required: true,
    },
    hostKernelInterfacesLoading: {
        type: Boolean,
        required: true,
    },
    hostKernelInterfaces: {
        type: Array,
        required: true,
    },
    hostKernelInterfacesUnavailable: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    iodineCommandHint: {
        type: String,
        required: true,
    },
    transportEnabled: {
        type: Boolean,
        required: true,
    },
    hasExistingI2PInterface: {
        type: Boolean,
        required: true,
    },
    isEditingInterface: {
        type: Boolean,
        required: true,
    },
    I2PSettings: {
        type: Object,
        required: true,
    },
    removeI2PPeer: {
        type: Function,
        required: true,
    },
    addI2PPeer: {
        type: Function,
        required: true,
    },
    newInterfaceRNodeUseIP: {
        type: Boolean,
        required: true,
    },
    newInterfaceRNodeUseBle: {
        type: Boolean,
        required: true,
    },
    newInterfaceRNodeUseBt: {
        type: Boolean,
        required: true,
    },
    setRNodeTransportIp: {
        type: Function,
        required: true,
    },
    onRNodeBleToggled: {
        type: Function,
        required: true,
    },
    onRNodeBtToggled: {
        type: Function,
        required: true,
    },
    onSerialPortChange: {
        type: Function,
        required: true,
    },
    serialPortMissingValue: {
        validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    },
    serialPortMissingOptionLabel: {
        validator: (value) => value == null || typeof value === "string",
    },
    comports: {
        type: Array,
        required: true,
    },
    serialPortOptionLabel: {
        type: Function,
        required: true,
    },
    comportsLoading: {
        type: Boolean,
        required: true,
    },
    comportsError: {
        validator: (value) => value == null || typeof value === "string",
    },
    comportsLoaded: {
        type: Boolean,
        required: true,
    },
    serialPortsEmptyMessage: {
        type: String,
        required: true,
    },
    loadComports: {
        type: Function,
        required: true,
    },
    formattedFrequency: {
        validator: (value) => value == null || typeof value === "string",
    },
    RNodeInterfaceDefaults: {
        type: Object,
        required: true,
    },
    autoInterfaceChipActive: {
        type: Function,
        required: true,
    },
    toggleAutoInterfaceCommaToken: {
        type: Function,
        required: true,
    },
    docsReticulumInterfacesOverview: {
        type: String,
        required: true,
    },
    awareNeedsPermission: {
        type: Boolean,
        required: true,
    },
    awarePermissionRequesting: {
        type: Boolean,
        required: true,
    },
    requestAwarePermission: {
        type: Function,
        required: true,
    },
});

const newInterfaceTargetHost = defineModel("newInterfaceTargetHost", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceTargetPort = defineModel("newInterfaceTargetPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
const newInterfaceBootstrapOnly = defineModel("newInterfaceBootstrapOnly", {
    type: Boolean,
    required: true,
});
const newInterfaceKISSFramingEnabled = defineModel("newInterfaceKISSFramingEnabled", {
    type: Boolean,
    required: true,
});
const newInterfaceI2PTunnelingEnabled = defineModel("newInterfaceI2PTunnelingEnabled", {
    type: Boolean,
    required: true,
});
const newInterfaceConnectTimeout = defineModel("newInterfaceConnectTimeout", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceMaxReconnectTries = defineModel("newInterfaceMaxReconnectTries", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceFixedMTU = defineModel("newInterfaceFixedMTU", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceBackboneListenMode = defineModel("newInterfaceBackboneListenMode", {
    type: Boolean,
    required: true,
});
const newInterfaceTransportIdentity = defineModel("newInterfaceTransportIdentity", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceBackboneListenIp = defineModel("newInterfaceBackboneListenIp", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceBackboneListenPort = defineModel("newInterfaceBackboneListenPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
const newInterfaceBackboneListenDevice = defineModel("newInterfaceBackboneListenDevice", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfacePreferIPV6 = defineModel("newInterfacePreferIPV6", {
    type: Boolean,
    required: true,
});
const newInterfaceBlockFastFlapping = defineModel("newInterfaceBlockFastFlapping", {
    type: Boolean,
    required: true,
});
const newInterfaceFastFlappingBlockTime = defineModel("newInterfaceFastFlappingBlockTime", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceFastFlappingThreshold = defineModel("newInterfaceFastFlappingThreshold", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceFastFlappingGrace = defineModel("newInterfaceFastFlappingGrace", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceClientLimit = defineModel("newInterfaceClientLimit", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceListenIp = defineModel("newInterfaceListenIp", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceListenPort = defineModel("newInterfaceListenPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
const newInterfaceNetworkDevice = defineModel("newInterfaceNetworkDevice", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceForwardIp = defineModel("newInterfaceForwardIp", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceForwardPort = defineModel("newInterfaceForwardPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
const newInterfaceIodineRole = defineModel("newInterfaceIodineRole", {
    type: String,
    required: true,
});
const newInterfaceIodineDomain = defineModel("newInterfaceIodineDomain", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceConnectable = defineModel("newInterfaceConnectable", {
    type: Boolean,
    required: true,
});
const newInterfaceRNodeIPHost = defineModel("newInterfaceRNodeIPHost", {
    validator: (value) => value == null || typeof value === "string",
});
const newInterfaceRNodeBlePeer = defineModel("newInterfaceRNodeBlePeer", {
    validator: (value) => value == null || typeof value === "string",
});
const newInterfaceRNodeBtPeer = defineModel("newInterfaceRNodeBtPeer", {
    validator: (value) => value == null || typeof value === "string",
});
const newInterfacePort = defineModel("newInterfacePort", {
    validator: (value) => value == null || typeof value === "string",
});
const RNodeGHzValue = defineModel("RNodeGHzValue", {
    validator: (value) => value == null || typeof value === "number",
});
const RNodeMHzValue = defineModel("RNodeMHzValue", {
    validator: (value) => value == null || typeof value === "number",
});
const RNodekHzValue = defineModel("RNodekHzValue", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceBandwidth = defineModel("newInterfaceBandwidth", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceTxpower = defineModel("newInterfaceTxpower", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceSpreadingFactor = defineModel("newInterfaceSpreadingFactor", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceCodingRate = defineModel("newInterfaceCodingRate", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceFlowControl = defineModel("newInterfaceFlowControl", {
    type: Boolean,
    required: true,
});
const newInterfaceIDCallsign = defineModel("newInterfaceIDCallsign", {
    validator: (value) => value == null || typeof value === "string",
});
const newInterfaceIDInterval = defineModel("newInterfaceIDInterval", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
});
const newInterfaceAirtimeLimitLong = defineModel("newInterfaceAirtimeLimitLong", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
});
const newInterfaceAirtimeLimitShort = defineModel("newInterfaceAirtimeLimitShort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
});
const newInterfaceSpeed = defineModel("newInterfaceSpeed", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceDatabits = defineModel("newInterfaceDatabits", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceParity = defineModel("newInterfaceParity", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceStopbits = defineModel("newInterfaceStopbits", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfacePreamble = defineModel("newInterfacePreamble", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceTXTail = defineModel("newInterfaceTXTail", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfacePersistence = defineModel("newInterfacePersistence", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceSlotTime = defineModel("newInterfaceSlotTime", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceCallsign = defineModel("newInterfaceCallsign", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceSSID = defineModel("newInterfaceSSID", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceGroupID = defineModel("newInterfaceGroupID", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceDiscoveryScope = defineModel("newInterfaceDiscoveryScope", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceMulticastAddressType = defineModel("newInterfaceMulticastAddressType", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceDiscoveryPort = defineModel("newInterfaceDiscoveryPort", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceDataPort = defineModel("newInterfaceDataPort", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceDevices = defineModel("newInterfaceDevices", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceIgnoredDevices = defineModel("newInterfaceIgnoredDevices", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceConfiguredBitrate = defineModel("newInterfaceConfiguredBitrate", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceCommand = defineModel("newInterfaceCommand", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceRespawnDelay = defineModel("newInterfaceRespawnDelay", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceHttpTunnelMode = defineModel("newInterfaceHttpTunnelMode", {
    type: String,
    required: true,
});
const newInterfaceHttpServerUrl = defineModel("newInterfaceHttpServerUrl", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceHttpListenHost = defineModel("newInterfaceHttpListenHost", {
    type: String,
    required: true,
});
const newInterfaceHttpListenPort = defineModel("newInterfaceHttpListenPort", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceHttpPollInterval = defineModel("newInterfaceHttpPollInterval", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceHttpCheckUserAgent = defineModel("newInterfaceHttpCheckUserAgent", {
    type: Boolean,
    required: true,
});
const newInterfaceHttpVersion = defineModel("newInterfaceHttpVersion", {
    type: Number,
    required: true,
});
const newInterfaceHttpMtu = defineModel("newInterfaceHttpMtu", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceHttpUserAgent = defineModel("newInterfaceHttpUserAgent", {
    type: String,
    required: true,
});
const newInterfaceHttpTlsCertfile = defineModel("newInterfaceHttpTlsCertfile", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceHttpTlsKeyfile = defineModel("newInterfaceHttpTlsKeyfile", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceHttpTlsVerify = defineModel("newInterfaceHttpTlsVerify", {
    type: Boolean,
    required: true,
});
const newInterfaceAwareMode = defineModel("newInterfaceAwareMode", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceAwarePeers = defineModel("newInterfaceAwarePeers", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
</script>
