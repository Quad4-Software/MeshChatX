// SPDX-License-Identifier: 0BSD

import { getCurrentInstance } from "vue";
import DialogUtils from "../../js/DialogUtils";
import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";
import { useInterfaceChangesStore } from "../../js/stores/interfaceChangesStore.js";
import { numOrNull, parseRNodeFrequencyHz } from "../../js/interfaceDiscoveryUtils";
import {
    buildPayloadFromImportedConfig,
    isDedicatedFormInterfaceType,
    parseBool,
} from "../../js/interfaces/addInterfaceParseUtils.js";

export function useInterfaceSaveLoad(options = {}) {
    const {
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
    } = options;

    async function loadInterfaceToEdit(interfaceName) {
        try {
            const response = await window.api.get(apiPath("/reticulum/interfaces"));
            const interfaces = response.data.interfaces;
            const iface = interfaces[interfaceName];
            if (!iface) {
                DialogUtils.alert(t("interfaces.interface_not_found"));
                resolveRouter().push({ name: "interfaces" });
                return;
            }

            newInterfaceName.value = interfaceName;
            newInterfaceType.value = iface.type;
            customExternalTypeName.value = "";
            customExternalOptionsJson.value = "{}";
            if (!isDedicatedFormInterfaceType(iface.type)) {
                newInterfaceType.value = "__external__";
                customExternalTypeName.value = iface.type;
                const skip = new Set(["type", "name", "interface_enabled", "enabled"]);
                const flat = {};
                for (const [k, v] of Object.entries(iface)) {
                    if (skip.has(k)) {
                        continue;
                    }
                    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
                        continue;
                    }
                    flat[k] = v;
                }
                customExternalOptionsJson.value = JSON.stringify(flat, null, 2);
            }

            newInterfaceTargetHost.value = iface.target_host ?? iface.remote ?? null;
            newInterfaceTargetPort.value = iface.target_port ?? null;
            newInterfaceTransportIdentity.value = iface.transport_identity ?? null;
            if (iface.type === "I2PInterface" && Array.isArray(iface.peers)) {
                I2PSettings.newInterfacePeers = [...iface.peers];
            }
            newInterfaceListenIp.value = iface.listen_ip;
            newInterfaceListenPort.value = iface.listen_port;
            newInterfaceForwardIp.value = iface.forward_ip;
            newInterfaceForwardPort.value = iface.forward_port;
            newInterfaceNetworkDevice.value = iface.device;
            newInterfacePreferIPV6.value = parseBool(iface.prefer_ipv6);
            newInterfaceKISSFramingEnabled.value = parseBool(iface.kiss_framing);
            newInterfaceI2PTunnelingEnabled.value = parseBool(iface.i2p_tunneled);
            newInterfaceConnectTimeout.value = iface.connect_timeout ?? null;
            newInterfaceMaxReconnectTries.value = iface.max_reconnect_tries ?? null;
            newInterfaceFixedMTU.value = iface.fixed_mtu ?? null;
            newInterfaceConnectable.value = iface.connectable === undefined ? false : parseBool(iface.connectable);

            if (iface.type === "BackboneInterface") {
                newInterfaceBackboneListenMode.value = iface.listen_port != null && iface.listen_port !== "";
                newInterfaceBackboneListenIp.value = iface.listen_ip ?? null;
                newInterfaceBackboneListenPort.value = iface.listen_port ?? null;
                newInterfaceBackboneListenDevice.value = iface.device ?? null;
                newInterfaceBlockFastFlapping.value =
                    iface.block_fast_flapping === undefined || iface.block_fast_flapping === null
                        ? true
                        : parseBool(iface.block_fast_flapping);
                newInterfaceFastFlappingBlockTime.value =
                    iface.fast_flapping_block_time != null && iface.fast_flapping_block_time !== ""
                        ? Number(iface.fast_flapping_block_time)
                        : 720;
                newInterfaceFastFlappingThreshold.value =
                    iface.fast_flapping_threshold != null && iface.fast_flapping_threshold !== ""
                        ? Number(iface.fast_flapping_threshold)
                        : 20;
                newInterfaceFastFlappingGrace.value =
                    iface.fast_flapping_grace != null && iface.fast_flapping_grace !== ""
                        ? Number(iface.fast_flapping_grace)
                        : 5;
                newInterfaceClientLimit.value =
                    iface.client_limit != null && iface.client_limit !== "" ? Number(iface.client_limit) : null;
            }

            if (
                iface.type === "TCPClientInterface" ||
                (iface.type === "BackboneInterface" && !(iface.listen_port != null && iface.listen_port !== ""))
            ) {
                newInterfaceBootstrapOnly.value =
                    iface.bootstrap_only !== undefined && iface.bootstrap_only !== null && iface.bootstrap_only !== ""
                        ? parseBool(iface.bootstrap_only)
                        : false;
            }

            newInterfaceGroupID.value = iface.group_id ?? null;
            newInterfaceMulticastAddressType.value = iface.multicast_address_type ?? null;
            newInterfaceDevices.value = iface.devices ?? null;
            newInterfaceIgnoredDevices.value = iface.ignored_devices ?? null;
            newInterfaceDiscoveryScope.value = iface.discovery_scope ?? null;
            newInterfaceDiscoveryPort.value = iface.discovery_port ?? null;
            newInterfaceDataPort.value = iface.data_port ?? null;
            newInterfaceConfiguredBitrate.value = iface.configured_bitrate ?? null;

            if (iface.type === "HTTPInterface") {
                const tunnelMode = String(iface.mode || "client").toLowerCase();
                newInterfaceHttpTunnelMode.value = tunnelMode === "server" ? "server" : "client";
                newInterfaceHttpServerUrl.value = iface.server_url ?? null;
                newInterfaceHttpPollInterval.value =
                    iface.poll_interval != null && iface.poll_interval !== "" ? Number(iface.poll_interval) : 0.1;
                newInterfaceHttpListenHost.value = iface.listen_host ?? "0.0.0.0";
                newInterfaceHttpListenPort.value = iface.listen_port ?? 8080;
                newInterfaceHttpMtu.value = iface.mtu != null && iface.mtu !== "" ? Number(iface.mtu) : 4096;
                newInterfaceHttpVersion.value =
                    iface.http_version != null && iface.http_version !== "" ? Number(iface.http_version) : 1;
                newInterfaceHttpUserAgent.value = iface.user_agent ?? "RNS-HTTP-Tunnel/1.0";
                newInterfaceHttpCheckUserAgent.value =
                    iface.check_user_agent === undefined || iface.check_user_agent === null
                        ? true
                        : parseBool(iface.check_user_agent);
                newInterfaceHttpTlsVerify.value =
                    iface.tls_verify === undefined || iface.tls_verify === null ? true : parseBool(iface.tls_verify);
                newInterfaceHttpTlsCertfile.value = iface.tls_certfile ?? null;
                newInterfaceHttpTlsKeyfile.value = iface.tls_keyfile ?? null;
            }

            newInterfaceFlowControl.value = parseBool(iface.flow_control);
            newInterfaceCallsign.value = iface.callsign ?? null;
            newInterfaceIDCallsign.value = iface.id_callsign ?? null;
            newInterfaceIDInterval.value = iface.id_interval ?? null;
            newInterfaceAirtimeLimitLong.value = iface.airtime_limit_long ?? null;
            newInterfaceAirtimeLimitShort.value = iface.airtime_limit_short ?? null;
            newInterfaceSSID.value = iface.ssid ?? null;
            newInterfaceSpeed.value = iface.speed ?? null;
            newInterfaceDatabits.value = iface.databits ?? null;
            newInterfaceParity.value = iface.parity ?? null;
            newInterfaceStopbits.value = iface.stopbits ?? null;
            newInterfacePreamble.value = iface.preamble ?? null;
            newInterfaceTXTail.value = iface.txtail ?? null;
            newInterfacePersistence.value = iface.persistence ?? null;
            newInterfaceSlotTime.value = iface.slottime ?? null;

            newInterfacePort.value = iface.port;
            newInterfaceRNodeUseIP.value = false;
            newInterfaceRNodeUseBle.value = false;
            newInterfaceRNodeBlePeer.value = "";
            newInterfaceRNodeUseBt.value = false;
            newInterfaceRNodeBtPeer.value = "";
            if (iface.port && String(iface.port).toLowerCase().startsWith("ble://")) {
                newInterfaceRNodeUseBle.value = true;
                newInterfaceRNodeBlePeer.value = String(iface.port);
            } else if (iface.port && String(iface.port).toLowerCase().startsWith("bt://")) {
                newInterfaceRNodeUseBt.value = true;
                newInterfaceRNodeBtPeer.value = String(iface.port);
            } else if (iface.ble_name || iface.ble_addr || parseBool(iface.force_ble)) {
                // Android-normalized BLE entry: ble_name/ble_addr/force_ble
                // replace the ble:// port written by the desktop scheme.
                newInterfaceRNodeUseBle.value = true;
                newInterfaceRNodeBlePeer.value = iface.ble_addr || iface.ble_name || "ble://";
            } else if (
                parseBool(iface.allow_bluetooth) &&
                (iface.target_device_name || iface.target_device_address || !iface.port)
            ) {
                // Android-normalized classic Bluetooth entry.
                newInterfaceRNodeUseBt.value = true;
                newInterfaceRNodeBtPeer.value = iface.target_device_address || iface.target_device_name || "bt://";
            } else if (iface.port && String(iface.port).startsWith("tcp://")) {
                newInterfaceRNodeIPHost.value = parseRnodeTcpHostFromPort(iface.port);
                newInterfaceRNodeUseIP.value = true;
            }
            newInterfaceFrequency.value = iface.frequency;
            newInterfaceBandwidth.value = iface.bandwidth;
            newInterfaceTxpower.value = iface.txpower;
            newInterfaceSpreadingFactor.value = iface.spreadingfactor;
            newInterfaceCodingRate.value = iface.codingrate;
            newInterfaceCommand.value = iface.command;
            newInterfaceRespawnDelay.value = iface.respawn_delay;
            if (iface.type === "AwareInterface") {
                newInterfaceAwareMode.value = iface.mode === "publish" ? "publish" : "subscribe";
                newInterfaceAwarePeers.value = iface.peers != null && iface.peers !== "" ? Number(iface.peers) : 4;
            }
            sharedInterfaceSettings.mode = ["HTTPInterface", "AwareInterface"].includes(iface.type) ? null : iface.mode;
            sharedInterfaceSettings.bitrate = iface.bitrate;
            sharedInterfaceSettings.network_name = iface.network_name;
            sharedInterfaceSettings.passphrase = iface.passphrase;
            sharedInterfaceSettings.recursive_prs = parseBool(iface.recursive_prs);
            sharedInterfaceSettings.announces_from_internal =
                iface.announces_from_internal === undefined || iface.announces_from_internal === null
                    ? true
                    : parseBool(iface.announces_from_internal);
            sharedInterfaceSettings.announces_to_internal = parseBool(iface.announces_to_internal);
            sharedInterfaceSettings.gravity =
                iface.gravity !== undefined && iface.gravity !== null && iface.gravity !== ""
                    ? Number(iface.gravity)
                    : null;
            sharedInterfaceSettings.hop_limiter =
                iface.hop_limiter !== undefined && iface.hop_limiter !== null && iface.hop_limiter !== ""
                    ? Number(iface.hop_limiter)
                    : null;

            if (iface.frequency) {
                RNodeGHzValue.value = Math.floor(iface.frequency / 1e9);
                RNodeMHzValue.value = Math.floor((iface.frequency % 1e9) / 1e6);
                RNodekHzValue.value = Math.floor((iface.frequency % 1e6) / 1e3);
            }

            discovery.discoverable = parseBool(iface.discoverable);
            discovery.discovery_name = iface.discovery_name ?? "";
            discovery.announce_interval =
                iface.announce_interval != null && iface.announce_interval !== ""
                    ? Number(iface.announce_interval)
                    : 360;
            discovery.reachable_on = iface.reachable_on ?? "";
            discovery.discovery_stamp_value =
                iface.discovery_stamp_value != null && iface.discovery_stamp_value !== ""
                    ? Number(iface.discovery_stamp_value)
                    : 14;
            discovery.discovery_encrypt = parseBool(iface.discovery_encrypt);
            discovery.publish_ifac = parseBool(iface.publish_ifac);
            discovery.latitude = iface.latitude != null && iface.latitude !== "" ? Number(iface.latitude) : null;
            discovery.longitude = iface.longitude != null && iface.longitude !== "" ? Number(iface.longitude) : null;
            discovery.height = iface.height != null && iface.height !== "" ? Number(iface.height) : null;
            discovery.location_cmd = iface.location_cmd ?? "";
            discovery.discovery_frequency =
                iface.discovery_frequency != null && iface.discovery_frequency !== ""
                    ? Number(iface.discovery_frequency)
                    : null;
            discovery.discovery_bandwidth =
                iface.discovery_bandwidth != null && iface.discovery_bandwidth !== ""
                    ? Number(iface.discovery_bandwidth)
                    : null;
            discovery.discovery_modulation =
                iface.discovery_modulation != null && iface.discovery_modulation !== ""
                    ? Number(iface.discovery_modulation)
                    : null;
        } catch (e) {
            console.log(e);
        }
    }

    function handleRawConfigInput() {
        if (!rawConfigInput.value.trim()) {
            detectedConfigs.value = [];
            return;
        }

        const configs = [];
        const sections = rawConfigInput.value.split(/\[\[(.*?)\]\]/);

        // sections[0] is everything before the first [[...]]
        for (let i = 1; i < sections.length; i += 2) {
            const name = sections[i].trim();
            const content = sections[i + 1] || "";
            const config = { name };

            // simple key-value extraction
            const lines = content.split("\n");
            for (const line of lines) {
                const match = line.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/);
                if (match) {
                    const key = match[1].trim();
                    let value = match[2].trim();

                    // clean up quotes if present
                    if (
                        (value.startsWith('"') && value.endsWith('"')) ||
                        (value.startsWith("'") && value.endsWith("'"))
                    ) {
                        value = value.substring(1, value.length - 1);
                    }

                    config[key] = value;
                }
            }

            if (config.type) {
                configs.push(config);
            }
        }

        detectedConfigs.value = configs;

        // if only one config, auto-import it directly
        if (configs.length === 1) {
            const inst = getCurrentInstance() ?? ownerInstance;
            const quickAdd = inst?.setupState?.quickAddInterfaceFromConfig;
            if (typeof quickAdd === "function") {
                void quickAdd(configs[0]);
            } else {
                void quickAddInterfaceFromConfig(configs[0]);
            }
        }
    }

    function applyConfig(config) {
        if (!config) return;

        newInterfaceName.value = config.name || newInterfaceName.value;
        newInterfaceType.value = config.type;

        // Map raw config keys to component data
        if (config.target_host) newInterfaceTargetHost.value = config.target_host;
        if (config.target_port) newInterfaceTargetPort.value = Number(config.target_port);
        if (config.listen_ip) newInterfaceListenIp.value = config.listen_ip;
        if (config.listen_port) newInterfaceListenPort.value = Number(config.listen_port);
        if (config.forward_ip) newInterfaceForwardIp.value = config.forward_ip;
        if (config.forward_port) newInterfaceForwardPort.value = Number(config.forward_port);
        newInterfaceRNodeUseBle.value = false;
        newInterfaceRNodeUseIP.value = false;
        newInterfaceRNodeUseBt.value = false;
        if (config.port) {
            newInterfacePort.value = config.port;
            if (String(config.port).toLowerCase().startsWith("ble://")) {
                newInterfaceRNodeUseBle.value = true;
                newInterfaceRNodeBlePeer.value = config.port;
            } else if (String(config.port).toLowerCase().startsWith("bt://")) {
                newInterfaceRNodeUseBt.value = true;
                newInterfaceRNodeBtPeer.value = config.port;
            } else if (config.port.startsWith("tcp://")) {
                newInterfaceRNodeIPHost.value = parseRnodeTcpHostFromPort(config.port);
                newInterfaceRNodeUseIP.value = true;
            }
        } else if (config.ble_name || config.ble_addr || parseBool(config.force_ble)) {
            newInterfaceRNodeUseBle.value = true;
            newInterfaceRNodeBlePeer.value = config.ble_addr || config.ble_name || "ble://";
        } else if (parseBool(config.allow_bluetooth)) {
            newInterfaceRNodeUseBt.value = true;
            newInterfaceRNodeBtPeer.value = config.target_device_address || config.target_device_name || "bt://";
        }

        // Radio params
        if (config.frequency) {
            const hz = parseRNodeFrequencyHz(config.frequency);
            if (hz != null && hz > 0) {
                RNodeGHzValue.value = Math.floor(hz / 1e9);
                RNodeMHzValue.value = Math.floor((hz % 1e9) / 1e6);
                RNodekHzValue.value = Math.floor((hz % 1e6) / 1e3);
            }
        }
        if (config.bandwidth) newInterfaceBandwidth.value = Number(config.bandwidth);
        if (config.txpower) newInterfaceTxpower.value = Number(config.txpower);
        if (config.spreadingfactor) newInterfaceSpreadingFactor.value = Number(config.spreadingfactor);
        if (config.codingrate) newInterfaceCodingRate.value = Number(config.codingrate);

        // KISS/AX.25
        if (config.callsign) newInterfaceCallsign.value = config.callsign;
        if (config.ssid) newInterfaceSSID.value = config.ssid;
        if (config.id_callsign) newInterfaceIDCallsign.value = config.id_callsign;
        if (config.id_interval) newInterfaceIDInterval.value = Number(config.id_interval);
        if (config.flow_control !== undefined) newInterfaceFlowControl.value = parseBool(config.flow_control);
        if (config.preamble) newInterfacePreamble.value = Number(config.preamble);
        if (config.txtail) newInterfaceTXTail.value = Number(config.txtail);
        if (config.persistence) newInterfacePersistence.value = Number(config.persistence);
        if (config.slottime) newInterfaceSlotTime.value = Number(config.slottime);
        if (config.speed) newInterfaceSpeed.value = Number(config.speed);
        if (config.databits) newInterfaceDatabits.value = Number(config.databits);
        if (config.parity) newInterfaceParity.value = config.parity;
        if (config.stopbits) newInterfaceStopbits.value = Number(config.stopbits);

        // AutoInterface
        if (config.group_id) newInterfaceGroupID.value = config.group_id;
        if (config.discovery_scope) newInterfaceDiscoveryScope.value = config.discovery_scope;
        if (config.discovery_port) newInterfaceDiscoveryPort.value = Number(config.discovery_port);
        if (config.data_port) newInterfaceDataPort.value = Number(config.data_port);
        if (config.multicast_address_type) newInterfaceMulticastAddressType.value = config.multicast_address_type;
        if (config.devices) newInterfaceDevices.value = config.devices;
        if (config.ignored_devices) newInterfaceIgnoredDevices.value = config.ignored_devices;
        if (config.configured_bitrate) newInterfaceConfiguredBitrate.value = Number(config.configured_bitrate);

        // TCP / Network extras
        if (config.kiss_framing !== undefined) newInterfaceKISSFramingEnabled.value = parseBool(config.kiss_framing);
        if (config.i2p_tunneled !== undefined) newInterfaceI2PTunnelingEnabled.value = parseBool(config.i2p_tunneled);
        if (config.connect_timeout) newInterfaceConnectTimeout.value = Number(config.connect_timeout);
        if (config.max_reconnect_tries) newInterfaceMaxReconnectTries.value = Number(config.max_reconnect_tries);
        if (config.fixed_mtu) newInterfaceFixedMTU.value = Number(config.fixed_mtu);
        if (config.bootstrap_only !== undefined && config.bootstrap_only !== null && config.bootstrap_only !== "") {
            newInterfaceBootstrapOnly.value = parseBool(config.bootstrap_only);
        }
        if (config.device) newInterfaceNetworkDevice.value = config.device;
        if (config.prefer_ipv6 !== undefined) newInterfacePreferIPV6.value = parseBool(config.prefer_ipv6);
        if (config.connectable !== undefined) newInterfaceConnectable.value = parseBool(config.connectable);

        // RNode airtime / id callsign
        if (config.airtime_limit_long) newInterfaceAirtimeLimitLong.value = Number(config.airtime_limit_long);
        if (config.airtime_limit_short) newInterfaceAirtimeLimitShort.value = Number(config.airtime_limit_short);

        // Advanced
        if (config.mode) sharedInterfaceSettings.mode = config.mode;
        if (config.bitrate) sharedInterfaceSettings.bitrate = Number(config.bitrate);
        if (config.network_name) sharedInterfaceSettings.network_name = config.network_name;
        if (config.passphrase) sharedInterfaceSettings.passphrase = config.passphrase;
        if (config.recursive_prs !== undefined && config.recursive_prs !== null && config.recursive_prs !== "") {
            sharedInterfaceSettings.recursive_prs = parseBool(config.recursive_prs);
        }
        if (
            config.announces_from_internal !== undefined &&
            config.announces_from_internal !== null &&
            config.announces_from_internal !== ""
        ) {
            sharedInterfaceSettings.announces_from_internal = parseBool(config.announces_from_internal);
        }
        if (
            config.announces_to_internal !== undefined &&
            config.announces_to_internal !== null &&
            config.announces_to_internal !== ""
        ) {
            sharedInterfaceSettings.announces_to_internal = parseBool(config.announces_to_internal);
        }
        if (config.gravity !== undefined && config.gravity !== null && config.gravity !== "") {
            sharedInterfaceSettings.gravity = Number(config.gravity);
        }
        if (config.hop_limiter !== undefined && config.hop_limiter !== null && config.hop_limiter !== "") {
            sharedInterfaceSettings.hop_limiter = Number(config.hop_limiter);
        }
        if (config.client_limit !== undefined && config.client_limit !== null && config.client_limit !== "") {
            newInterfaceClientLimit.value = Number(config.client_limit);
        }
        if (
            config.block_fast_flapping !== undefined &&
            config.block_fast_flapping !== null &&
            config.block_fast_flapping !== ""
        ) {
            newInterfaceBlockFastFlapping.value = parseBool(config.block_fast_flapping);
        }
        if (config.fast_flapping_block_time)
            newInterfaceFastFlappingBlockTime.value = Number(config.fast_flapping_block_time);
        if (config.fast_flapping_threshold)
            newInterfaceFastFlappingThreshold.value = Number(config.fast_flapping_threshold);
        if (config.fast_flapping_grace) newInterfaceFastFlappingGrace.value = Number(config.fast_flapping_grace);

        if (config.discoverable !== undefined && config.discoverable !== null && config.discoverable !== "") {
            discovery.discoverable = parseBool(config.discoverable);
        }
        if (config.discovery_name) discovery.discovery_name = config.discovery_name;
        if (config.announce_interval != null && config.announce_interval !== "") {
            discovery.announce_interval = Number(config.announce_interval);
        }
        if (config.reachable_on) discovery.reachable_on = config.reachable_on;
        if (config.discovery_stamp_value) discovery.discovery_stamp_value = Number(config.discovery_stamp_value);
        if (config.discovery_encrypt !== undefined) discovery.discovery_encrypt = parseBool(config.discovery_encrypt);
        if (config.publish_ifac !== undefined) discovery.publish_ifac = parseBool(config.publish_ifac);
        if (config.latitude != null && config.latitude !== "") {
            discovery.latitude = Number(config.latitude);
        }
        if (config.longitude != null && config.longitude !== "") {
            discovery.longitude = Number(config.longitude);
        }
        if (config.height) discovery.height = Number(config.height);
        if (config.location_cmd) discovery.location_cmd = String(config.location_cmd);

        ToastUtils.success(`Imported configuration for "${config.name}"`);

        // clear input if applied
        rawConfigInput.value = "";
        detectedConfigs.value = [];
    }

    function applyDiscoveredInterfacePrefill() {
        let prefill = null;
        try {
            if (typeof sessionStorage !== "undefined") {
                const raw = sessionStorage.getItem("meshchatx.discoveredInterfacePrefill");
                if (raw) {
                    prefill = JSON.parse(raw);
                    sessionStorage.removeItem("meshchatx.discoveredInterfacePrefill");
                }
            }
        } catch (e) {
            console.log(e);
        }
        if (!prefill) return;

        if (prefill.config_entry) {
            rawConfigInput.value = prefill.config_entry;
            handleRawConfigInput();
            return;
        }

        const config = {
            name: prefill.name || "Discovered Interface",
            type: prefill.type || "BackboneInterface",
            target_host: prefill.target_host || null,
            target_port: prefill.target_port != null ? String(prefill.target_port) : null,
            transport_identity: prefill.transport_identity || null,
            network_name: prefill.network_name || null,
            passphrase: prefill.passphrase || null,
            frequency: prefill.frequency ?? null,
            bandwidth: prefill.bandwidth ?? null,
            spreadingfactor: prefill.spreadingfactor ?? null,
            codingrate: prefill.codingrate ?? null,
            latitude: prefill.latitude ?? null,
            longitude: prefill.longitude ?? null,
            height: prefill.height ?? null,
        };
        applyConfig(config);
        ToastUtils.success(t("interfaces.discovered_prefill_applied"));
    }

    function applyIodineDefaults() {
        // Pre-fill a working UDP-over-iodine stanza for the chosen role.
        // Users can still edit every field afterwards.
        if (!newInterfaceName.value) {
            newInterfaceName.value = "Iodine UDP";
        }
        if (newInterfaceListenPort.value == null || newInterfaceListenPort.value === "") {
            newInterfaceListenPort.value = 6969;
        }
        if (newInterfaceForwardPort.value == null || newInterfaceForwardPort.value === "") {
            newInterfaceForwardPort.value = 6969;
        }
        if (newInterfaceIodineRole.value === "server") {
            newInterfaceListenIp.value = "10.0.0.1";
            newInterfaceForwardIp.value = "10.0.0.255";
            sharedInterfaceSettings.mode = "access_point";
        } else {
            newInterfaceListenIp.value = "0.0.0.0";
            newInterfaceForwardIp.value = "10.0.0.1";
            sharedInterfaceSettings.mode = "roaming";
        }
        if (sharedInterfaceSettings.bitrate == null || sharedInterfaceSettings.bitrate === "") {
            sharedInterfaceSettings.bitrate = 20000;
        }
    }

    async function quickAddInterfaceFromConfig(config) {
        if (!config || !config.type || !config.name || isSaving.value) {
            return;
        }
        if (config.type === "I2PInterface" && !canAddI2PInterface.value) {
            ToastUtils.error(
                !transportEnabled.value ? t("interfaces.i2p_transport_required") : t("interfaces.i2p_already_exists")
            );
            return;
        }
        isSaving.value = true;
        try {
            const response = await window.api.post(
                apiPath("/reticulum/interfaces/add"),
                buildPayloadFromImportedConfig(config)
            );
            ToastUtils.success(response.data?.message || `Imported interface "${config.name}"`);
            useInterfaceChangesStore().hasPendingInterfaceChanges = true;
            useInterfaceChangesStore().modifiedInterfaceNames.add(config.name);
            rawConfigInput.value = "";
            detectedConfigs.value = [];
            resolveRouter().push({ name: "interfaces" });
        } catch (e) {
            const message = e.response?.data?.message ?? `Failed to import "${config.name}"`;
            ToastUtils.error(message);
            console.log(e);
        } finally {
            isSaving.value = false;
        }
    }

    function validateFixedMtuOrWarn() {
        if (newInterfaceType.value !== "TCPClientInterface") {
            return true;
        }
        const mtu = numOrNull(newInterfaceFixedMTU.value);
        if (mtu == null) {
            return true;
        }
        if (mtu < reticulumMinFixedMtu.value) {
            ToastUtils.error(
                t("interfaces.fixed_mtu_min", {
                    min: reticulumMinFixedMtu.value,
                })
            );
            return false;
        }
        return true;
    }

    async function saveInterface() {
        if (isSaving.value) return;
        isSaving.value = true;
        try {
            const discoveryEnabled = discovery.discoverable === true;
            const freqHz = Math.round(calculateFrequencyInHz());

            if (!validateFixedMtuOrWarn()) {
                return;
            }

            if (newInterfaceType.value === "I2PInterface" && !canAddI2PInterface.value) {
                ToastUtils.error(
                    !transportEnabled.value
                        ? t("interfaces.i2p_transport_required")
                        : t("interfaces.i2p_already_exists")
                );
                return;
            }

            if (newInterfaceType.value === "I2PInterface") {
                const peers = (I2PSettings.newInterfacePeers || []).map((p) => String(p).trim()).filter(Boolean);
                if (!peers.length) {
                    ToastUtils.error(t("interfaces.i2p_peers_required"));
                    return;
                }
            }

            if (
                newInterfaceType.value === "RNodeInterface" &&
                (newInterfaceRNodeUseBle.value || newInterfaceRNodeUseBt.value)
            ) {
                await requestRNodeBluetoothPermission();
            }

            if (newInterfaceType.value === "RNodeInterface" && newInterfaceRNodeUseBle.value) {
                const raw = (newInterfaceRNodeBlePeer.value || "").trim();
                const inner = raw.toLowerCase().startsWith("ble://") ? raw.slice(6).trim() : raw;
                if (!inner) {
                    ToastUtils.warning(t("interfaces.rnode_ble_peer_required"));
                    return;
                }
            }

            if (
                newInterfaceType.value === "RNodeIPInterface" ||
                (newInterfaceType.value === "RNodeInterface" && newInterfaceRNodeUseIP.value)
            ) {
                if (!buildRNodeTcpPort()) {
                    ToastUtils.error(t("interfaces.rnode_tcp_host_required"));
                    return;
                }
            }

            if (
                newInterfaceType.value === "TCPServerInterface" ||
                newInterfaceType.value === "UDPInterface" ||
                newInterfaceType.value === "IodineUDPInterface"
            ) {
                const lip = String(newInterfaceListenIp.value ?? "").trim();
                if (!lip) {
                    ToastUtils.error(t("interfaces.listen_ip_required"));
                    return;
                }
            }

            if (newInterfaceType.value === "AwareInterface") {
                if (!awareInterfaceSupported.value) {
                    ToastUtils.error(awareTileHint.value || t("interfaces.aware_unsupported_toast"));
                    return;
                }
                const awarePeers = numOrNull(newInterfaceAwarePeers.value);
                if (awarePeers != null && (awarePeers < 1 || awarePeers > 8)) {
                    ToastUtils.error(t("interfaces.aware_max_peers_invalid"));
                    return;
                }
            }

            if (newInterfaceType.value === "HTTPInterface") {
                if (newInterfaceHttpTunnelMode.value === "client") {
                    if (!(newInterfaceHttpServerUrl.value || "").trim()) {
                        ToastUtils.error(t("interfaces.http_tunnel_server_url_required"));
                        return;
                    }
                } else if (newInterfaceHttpListenPort.value == null || newInterfaceHttpListenPort.value === "") {
                    ToastUtils.error(t("interfaces.http_tunnel_listen_port_required"));
                    return;
                }
            }

            if (newInterfaceType.value === "__external__") {
                const typeStr = (customExternalTypeName.value || "").trim();
                if (!typeStr) {
                    ToastUtils.error(t("interfaces.custom_external_type_required"));
                    return;
                }
                let extra = {};
                try {
                    extra = JSON.parse((customExternalOptionsJson.value || "").trim() || "{}");
                } catch {
                    ToastUtils.error(t("interfaces.custom_external_json_invalid"));
                    return;
                }
                if (extra !== null && typeof extra !== "object") {
                    ToastUtils.error(t("interfaces.custom_external_json_invalid"));
                    return;
                }
                const payload = {
                    allow_overwriting_interface: isEditingInterface.value,
                    name: newInterfaceName.value,
                    type: typeStr,
                    extra_config: extra,
                    discoverable: discoveryEnabled ? "yes" : null,
                    discovery_name: discoveryEnabled ? discovery.discovery_name : null,
                    announce_interval: discoveryEnabled ? (numOrNull(discovery.announce_interval) ?? 360) : null,
                    reachable_on: discoveryEnabled ? discovery.reachable_on : null,
                    discovery_stamp_value: discoveryEnabled ? (numOrNull(discovery.discovery_stamp_value) ?? 14) : null,
                    discovery_encrypt: discoveryEnabled ? discovery.discovery_encrypt === true : null,
                    publish_ifac: discoveryEnabled ? discovery.publish_ifac === true : null,
                    latitude: discoveryEnabled ? numOrNull(discovery.latitude) : null,
                    longitude: discoveryEnabled ? numOrNull(discovery.longitude) : null,
                    height: discoveryEnabled ? numOrNull(discovery.height) : null,
                    location_cmd: discoveryEnabled ? (discovery.location_cmd || "").trim() || null : null,
                    discovery_frequency: discoveryEnabled ? numOrNull(discovery.discovery_frequency) : null,
                    discovery_bandwidth: discoveryEnabled ? numOrNull(discovery.discovery_bandwidth) : null,
                    discovery_modulation: discoveryEnabled ? numOrNull(discovery.discovery_modulation) : null,
                    mode: sharedInterfaceSettings.mode || null,
                    recursive_prs: sharedInterfaceSettings.recursive_prs === true,
                    announces_from_internal: sharedInterfaceSettings.announces_from_internal !== false,
                    announces_to_internal: sharedInterfaceSettings.announces_to_internal === true,
                    gravity: numOrNull(sharedInterfaceSettings.gravity),
                    hop_limiter: numOrNull(sharedInterfaceSettings.hop_limiter),
                    bitrate: sharedInterfaceSettings.bitrate,
                    network_name: sharedInterfaceSettings.network_name,
                    passphrase: sharedInterfaceSettings.passphrase,
                };
                const response = await window.api.post(apiPath("/reticulum/interfaces/add"), payload);
                if (response.data.message) ToastUtils.success(response.data.message);
                useInterfaceChangesStore().hasPendingInterfaceChanges = true;
                useInterfaceChangesStore().modifiedInterfaceNames.add(newInterfaceName.value);
                resolveRouter().push({ name: "interfaces" });
                return;
            }

            const i2pPeers =
                newInterfaceType.value === "I2PInterface"
                    ? (I2PSettings.newInterfacePeers || []).map((p) => String(p).trim()).filter(Boolean)
                    : undefined;

            const isBackboneListener =
                newInterfaceType.value === "BackboneInterface" && newInterfaceBackboneListenMode.value === true;

            const payload = {
                allow_overwriting_interface: isEditingInterface.value,
                name: newInterfaceName.value,
                type: newInterfaceType.value === "IodineUDPInterface" ? "UDPInterface" : newInterfaceType.value,
                target_host: isBackboneListener ? null : newInterfaceTargetHost.value,
                target_port: isBackboneListener ? null : newInterfaceTargetPort.value,
                transport_identity: isBackboneListener ? null : newInterfaceTransportIdentity.value,
                peers: newInterfaceType.value === "AwareInterface" ? numOrNull(newInterfaceAwarePeers.value) : i2pPeers,
                listen_ip: isBackboneListener
                    ? (newInterfaceBackboneListenIp.value || "").trim() || null
                    : newInterfaceType.value === "TCPServerInterface" ||
                        newInterfaceType.value === "UDPInterface" ||
                        newInterfaceType.value === "IodineUDPInterface"
                      ? String(newInterfaceListenIp.value ?? "").trim()
                      : newInterfaceListenIp.value,
                listen_port: isBackboneListener
                    ? newInterfaceBackboneListenPort.value || null
                    : newInterfaceType.value === "HTTPInterface" && newInterfaceHttpTunnelMode.value === "server"
                      ? newInterfaceHttpListenPort.value
                      : newInterfaceListenPort.value,
                forward_ip: newInterfaceForwardIp.value,
                forward_port: newInterfaceForwardPort.value,
                device: isBackboneListener
                    ? (newInterfaceBackboneListenDevice.value || "").trim() || null
                    : (newInterfaceNetworkDevice.value || "").trim() || null,
                prefer_ipv6: newInterfacePreferIPV6.value === true,
                block_fast_flapping: isBackboneListener ? newInterfaceBlockFastFlapping.value === true : null,
                fast_flapping_block_time: isBackboneListener
                    ? numOrNull(newInterfaceFastFlappingBlockTime.value)
                    : null,
                fast_flapping_threshold: isBackboneListener ? numOrNull(newInterfaceFastFlappingThreshold.value) : null,
                fast_flapping_grace: isBackboneListener ? numOrNull(newInterfaceFastFlappingGrace.value) : null,
                client_limit: isBackboneListener ? numOrNull(newInterfaceClientLimit.value) : null,
                kiss_framing: newInterfaceKISSFramingEnabled.value === true,
                i2p_tunneled: newInterfaceI2PTunnelingEnabled.value === true,
                connect_timeout: numOrNull(newInterfaceConnectTimeout.value),
                max_reconnect_tries: numOrNull(newInterfaceMaxReconnectTries.value),
                fixed_mtu: numOrNull(newInterfaceFixedMTU.value),
                bootstrap_only:
                    newInterfaceType.value === "TCPClientInterface" ||
                    (newInterfaceType.value === "BackboneInterface" && !newInterfaceBackboneListenMode.value)
                        ? newInterfaceBootstrapOnly.value === true
                        : undefined,
                connectable: newInterfaceType.value === "I2PInterface" ? newInterfaceConnectable.value === true : null,
                port:
                    newInterfaceType.value === "RNodeIPInterface" || newInterfaceRNodeUseIP.value
                        ? buildRNodeTcpPort()
                        : newInterfaceRNodeUseBle.value
                          ? effectiveRNodeBlePort()
                          : newInterfaceRNodeUseBt.value
                            ? effectiveRNodeBtPort()
                            : newInterfacePort.value,
                frequency: freqHz,
                bandwidth: newInterfaceBandwidth.value,
                txpower: newInterfaceTxpower.value,
                spreadingfactor: newInterfaceSpreadingFactor.value,
                codingrate: newInterfaceCodingRate.value,
                flow_control: newInterfaceFlowControl.value === true,
                callsign: newInterfaceCallsign.value,
                id_callsign: newInterfaceIDCallsign.value,
                id_interval: numOrNull(newInterfaceIDInterval.value),
                airtime_limit_long: numOrNull(newInterfaceAirtimeLimitLong.value),
                airtime_limit_short: numOrNull(newInterfaceAirtimeLimitShort.value),
                ssid: numOrNull(newInterfaceSSID.value),
                speed: numOrNull(newInterfaceSpeed.value),
                databits: numOrNull(newInterfaceDatabits.value),
                parity: newInterfaceParity.value,
                stopbits: numOrNull(newInterfaceStopbits.value),
                preamble: numOrNull(newInterfacePreamble.value),
                txtail: numOrNull(newInterfaceTXTail.value),
                persistence: numOrNull(newInterfacePersistence.value),
                slottime: numOrNull(newInterfaceSlotTime.value),
                group_id: newInterfaceGroupID.value,
                multicast_address_type: newInterfaceMulticastAddressType.value,
                devices: newInterfaceDevices.value,
                ignored_devices: newInterfaceIgnoredDevices.value,
                discovery_scope: newInterfaceDiscoveryScope.value,
                discovery_port: numOrNull(newInterfaceDiscoveryPort.value),
                data_port: numOrNull(newInterfaceDataPort.value),
                configured_bitrate: numOrNull(newInterfaceConfiguredBitrate.value),
                command: newInterfaceCommand.value,
                respawn_delay: newInterfaceRespawnDelay.value,
                server_url:
                    newInterfaceType.value === "HTTPInterface" && newInterfaceHttpTunnelMode.value === "client"
                        ? (newInterfaceHttpServerUrl.value || "").trim() || null
                        : null,
                poll_interval:
                    newInterfaceType.value === "HTTPInterface" && newInterfaceHttpTunnelMode.value === "client"
                        ? numOrNull(newInterfaceHttpPollInterval.value)
                        : null,
                listen_host:
                    newInterfaceType.value === "HTTPInterface" && newInterfaceHttpTunnelMode.value === "server"
                        ? (newInterfaceHttpListenHost.value || "").trim() || "0.0.0.0"
                        : null,
                mtu: newInterfaceType.value === "HTTPInterface" ? numOrNull(newInterfaceHttpMtu.value) : null,
                http_version:
                    newInterfaceType.value === "HTTPInterface" ? numOrNull(newInterfaceHttpVersion.value) : null,
                user_agent:
                    newInterfaceType.value === "HTTPInterface"
                        ? (newInterfaceHttpUserAgent.value || "").trim() || null
                        : null,
                check_user_agent:
                    newInterfaceType.value === "HTTPInterface" && newInterfaceHttpTunnelMode.value === "server"
                        ? newInterfaceHttpCheckUserAgent.value === true
                        : null,
                tls_verify:
                    newInterfaceType.value === "HTTPInterface" ? newInterfaceHttpTlsVerify.value === true : null,
                tls_certfile:
                    newInterfaceType.value === "HTTPInterface"
                        ? (newInterfaceHttpTlsCertfile.value || "").trim() || null
                        : null,
                tls_keyfile:
                    newInterfaceType.value === "HTTPInterface"
                        ? (newInterfaceHttpTlsKeyfile.value || "").trim() || null
                        : null,
                discoverable: discoveryEnabled ? "yes" : null,
                discovery_name: discoveryEnabled ? discovery.discovery_name : null,
                announce_interval: discoveryEnabled ? (numOrNull(discovery.announce_interval) ?? 360) : null,
                reachable_on: discoveryEnabled ? discovery.reachable_on : null,
                discovery_stamp_value: discoveryEnabled ? (numOrNull(discovery.discovery_stamp_value) ?? 14) : null,
                discovery_encrypt: discoveryEnabled ? discovery.discovery_encrypt === true : null,
                publish_ifac: discoveryEnabled ? discovery.publish_ifac === true : null,
                latitude: discoveryEnabled ? numOrNull(discovery.latitude) : null,
                longitude: discoveryEnabled ? numOrNull(discovery.longitude) : null,
                height: discoveryEnabled ? numOrNull(discovery.height) : null,
                location_cmd: discoveryEnabled ? (discovery.location_cmd || "").trim() || null : null,
                discovery_frequency: discoveryEnabled ? numOrNull(discovery.discovery_frequency) : null,
                discovery_bandwidth: discoveryEnabled ? numOrNull(discovery.discovery_bandwidth) : null,
                discovery_modulation: discoveryEnabled ? numOrNull(discovery.discovery_modulation) : null,
                mode:
                    newInterfaceType.value === "HTTPInterface"
                        ? newInterfaceHttpTunnelMode.value || "client"
                        : newInterfaceType.value === "AwareInterface"
                          ? newInterfaceAwareMode.value
                          : sharedInterfaceSettings.mode || null,
                recursive_prs: sharedInterfaceSettings.recursive_prs === true,
                announces_from_internal: sharedInterfaceSettings.announces_from_internal !== false,
                announces_to_internal: sharedInterfaceSettings.announces_to_internal === true,
                gravity: numOrNull(sharedInterfaceSettings.gravity),
                hop_limiter: numOrNull(sharedInterfaceSettings.hop_limiter),
                bitrate: sharedInterfaceSettings.bitrate,
                network_name: sharedInterfaceSettings.network_name,
                passphrase: sharedInterfaceSettings.passphrase,
            };

            const response = await window.api.post(apiPath("/reticulum/interfaces/add"), payload);

            if (response.data.message) ToastUtils.success(response.data.message);
            useInterfaceChangesStore().hasPendingInterfaceChanges = true;
            useInterfaceChangesStore().modifiedInterfaceNames.add(newInterfaceName.value);
            resolveRouter().push({ name: "interfaces" });
        } catch (e) {
            const message = e.response?.data?.message ?? "Failed to save interface connection.";
            ToastUtils.error(message);
            console.log(e);
        } finally {
            isSaving.value = false;
        }
    }

    return {
        loadInterfaceToEdit,
        handleRawConfigInput,
        applyConfig,
        applyDiscoveredInterfacePrefill,
        applyIodineDefaults,
        quickAddInterfaceFromConfig,
        validateFixedMtuOrWarn,
        saveInterface,
    };
}
