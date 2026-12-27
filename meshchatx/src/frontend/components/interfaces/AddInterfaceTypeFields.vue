<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <AddInterfaceTcpClientFields
        v-model:new-interface-target-host="newInterfaceTargetHost"
        v-model:new-interface-target-port="newInterfaceTargetPort"
        v-model:new-interface-bootstrap-only="newInterfaceBootstrapOnly"
        v-model:new-interface-k-i-s-s-framing-enabled="newInterfaceKISSFramingEnabled"
        v-model:new-interface-i2-p-tunneling-enabled="newInterfaceI2PTunnelingEnabled"
        v-model:new-interface-connect-timeout="newInterfaceConnectTimeout"
        v-model:new-interface-max-reconnect-tries="newInterfaceMaxReconnectTries"
        v-model:new-interface-fixed-m-t-u="newInterfaceFixedMTU"
        :new-interface-type="newInterfaceType"
        :reticulum-min-fixed-mtu="reticulumMinFixedMtu"
    />

    <AddInterfaceBackboneFields
        v-model:new-interface-backbone-listen-mode="newInterfaceBackboneListenMode"
        v-model:new-interface-target-host="newInterfaceTargetHost"
        v-model:new-interface-target-port="newInterfaceTargetPort"
        v-model:new-interface-transport-identity="newInterfaceTransportIdentity"
        v-model:new-interface-bootstrap-only="newInterfaceBootstrapOnly"
        v-model:new-interface-backbone-listen-ip="newInterfaceBackboneListenIp"
        v-model:new-interface-backbone-listen-port="newInterfaceBackboneListenPort"
        v-model:new-interface-backbone-listen-device="newInterfaceBackboneListenDevice"
        v-model:new-interface-prefer-i-p-v6="newInterfacePreferIPV6"
        v-model:new-interface-block-fast-flapping="newInterfaceBlockFastFlapping"
        v-model:new-interface-fast-flapping-block-time="newInterfaceFastFlappingBlockTime"
        v-model:new-interface-fast-flapping-threshold="newInterfaceFastFlappingThreshold"
        v-model:new-interface-fast-flapping-grace="newInterfaceFastFlappingGrace"
        v-model:new-interface-client-limit="newInterfaceClientLimit"
        :new-interface-type="newInterfaceType"
        :host-kernel-interfaces-loading="hostKernelInterfacesLoading"
        :host-kernel-interfaces="hostKernelInterfaces"
        :host-kernel-interfaces-unavailable="hostKernelInterfacesUnavailable"
    />

    <AddInterfaceTcpServerFields
        v-model:new-interface-listen-ip="newInterfaceListenIp"
        v-model:new-interface-listen-port="newInterfaceListenPort"
        v-model:new-interface-network-device="newInterfaceNetworkDevice"
        v-model:new-interface-prefer-i-p-v6="newInterfacePreferIPV6"
        v-model:new-interface-i2-p-tunneling-enabled="newInterfaceI2PTunnelingEnabled"
        :new-interface-type="newInterfaceType"
        :host-kernel-interfaces-loading="hostKernelInterfacesLoading"
        :host-kernel-interfaces="hostKernelInterfaces"
        :host-kernel-interfaces-unavailable="hostKernelInterfacesUnavailable"
    />

    <AddInterfaceUdpFields
        v-model:new-interface-forward-ip="newInterfaceForwardIp"
        v-model:new-interface-forward-port="newInterfaceForwardPort"
        :new-interface-type="newInterfaceType"
    />

    <AddInterfaceIodineFields
        v-model:new-interface-iodine-role="newInterfaceIodineRole"
        v-model:new-interface-iodine-domain="newInterfaceIodineDomain"
        :new-interface-type="newInterfaceType"
        :iodine-command-hint="iodineCommandHint"
    />

    <AddInterfaceI2pFields
        v-model:new-interface-connectable="newInterfaceConnectable"
        :new-interface-type="newInterfaceType"
        :transport-enabled="transportEnabled"
        :has-existing-i2-p-interface="hasExistingI2PInterface"
        :is-editing-interface="isEditingInterface"
        :I2PSettings="I2PSettings"
        :remove-i2-p-peer="removeI2PPeer"
        :add-i2-p-peer="addI2PPeer"
    />

    <AddInterfaceRNodeFields
        v-model:new-interface-r-node-i-p-host="newInterfaceRNodeIPHost"
        v-model:new-interface-r-node-ble-peer="newInterfaceRNodeBlePeer"
        :new-interface-type="newInterfaceType"
        v-model:new-interface-r-node-bt-peer="newInterfaceRNodeBtPeer"
        :new-interface-r-node-use-i-p="newInterfaceRNodeUseIP"
        v-model:new-interface-port="newInterfacePort"
        :new-interface-r-node-use-ble="newInterfaceRNodeUseBle"
        v-model:RNodeGHzValue.number="RNodeGHzValue"
        :new-interface-r-node-use-bt="newInterfaceRNodeUseBt"
        v-model:RNodeMHzValue.number="RNodeMHzValue"
        :set-r-node-transport-ip="setRNodeTransportIp"
        v-model:RNodekHzValue.number="RNodekHzValue"
        :on-r-node-ble-toggled="onRNodeBleToggled"
        v-model:new-interface-bandwidth="newInterfaceBandwidth"
        :on-r-node-bt-toggled="onRNodeBtToggled"
        v-model:new-interface-txpower.number="newInterfaceTxpower"
        :on-serial-port-change="onSerialPortChange"
        v-model:new-interface-spreading-factor="newInterfaceSpreadingFactor"
        :serial-port-missing-value="serialPortMissingValue"
        v-model:new-interface-coding-rate="newInterfaceCodingRate"
        :serial-port-missing-option-label="serialPortMissingOptionLabel"
        v-model:new-interface-flow-control="newInterfaceFlowControl"
        :comports="comports"
        v-model:new-interface-i-d-callsign="newInterfaceIDCallsign"
        :serial-port-option-label="serialPortOptionLabel"
        v-model:new-interface-i-d-interval="newInterfaceIDInterval"
        :comports-loading="comportsLoading"
        v-model:new-interface-airtime-limit-long="newInterfaceAirtimeLimitLong"
        :comports-error="comportsError"
        v-model:new-interface-airtime-limit-short="newInterfaceAirtimeLimitShort"
        :comports-loaded="comportsLoaded"
        :serial-ports-empty-message="serialPortsEmptyMessage"
        :load-comports="loadComports"
        :formatted-frequency="formattedFrequency"
        :RNodeInterfaceDefaults="RNodeInterfaceDefaults"
    />

    <AddInterfaceSerialFields
        v-model:new-interface-speed="newInterfaceSpeed"
        v-model:new-interface-databits="newInterfaceDatabits"
        v-model:new-interface-parity="newInterfaceParity"
        v-model:new-interface-stopbits="newInterfaceStopbits"
        :new-interface-type="newInterfaceType"
    />

    <AddInterfaceKissFields
        v-model:new-interface-preamble="newInterfacePreamble"
        v-model:new-interface-t-x-tail="newInterfaceTXTail"
        v-model:new-interface-persistence="newInterfacePersistence"
        v-model:new-interface-slot-time="newInterfaceSlotTime"
        v-model:new-interface-flow-control="newInterfaceFlowControl"
        v-model:new-interface-i-d-callsign="newInterfaceIDCallsign"
        v-model:new-interface-i-d-interval="newInterfaceIDInterval"
        :new-interface-type="newInterfaceType"
    />

    <AddInterfaceAx25Fields
        v-model:new-interface-callsign="newInterfaceCallsign"
        v-model:new-interface-s-s-i-d="newInterfaceSSID"
        :new-interface-type="newInterfaceType"
    />

    <AddInterfaceAutoFields
        v-model:new-interface-group-i-d="newInterfaceGroupID"
        v-model:new-interface-discovery-scope="newInterfaceDiscoveryScope"
        v-model:new-interface-multicast-address-type="newInterfaceMulticastAddressType"
        v-model:new-interface-discovery-port="newInterfaceDiscoveryPort"
        v-model:new-interface-data-port="newInterfaceDataPort"
        v-model:new-interface-devices="newInterfaceDevices"
        v-model:new-interface-ignored-devices="newInterfaceIgnoredDevices"
        v-model:new-interface-configured-bitrate="newInterfaceConfiguredBitrate"
        :new-interface-type="newInterfaceType"
        :host-kernel-interfaces-loading="hostKernelInterfacesLoading"
        :host-kernel-interfaces="hostKernelInterfaces"
        :host-kernel-interfaces-unavailable="hostKernelInterfacesUnavailable"
        :auto-interface-chip-active="autoInterfaceChipActive"
        :toggle-auto-interface-comma-token="toggleAutoInterfaceCommaToken"
    />

    <AddInterfacePipeFields
        v-model:new-interface-command="newInterfaceCommand"
        v-model:new-interface-respawn-delay="newInterfaceRespawnDelay"
        :new-interface-type="newInterfaceType"
    />

    <AddInterfaceHttpTunnelFields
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
        :new-interface-type="newInterfaceType"
        :docs-reticulum-interfaces-overview="docsReticulumInterfacesOverview"
    />

    <AddInterfaceLocalFields
        :new-interface-type="newInterfaceType"
        :docs-reticulum-interfaces-overview="docsReticulumInterfacesOverview"
    />

    <AddInterfaceWifiAwareFields
        v-model:new-interface-aware-mode="newInterfaceAwareMode"
        v-model:new-interface-aware-peers="newInterfaceAwarePeers"
        :new-interface-type="newInterfaceType"
        :aware-needs-permission="awareNeedsPermission"
        :aware-permission-requesting="awarePermissionRequesting"
        :request-aware-permission="requestAwarePermission"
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
