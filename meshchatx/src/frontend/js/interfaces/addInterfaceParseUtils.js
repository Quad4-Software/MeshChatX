// SPDX-License-Identifier: 0BSD

import { numOrNull, parseRNodeFrequencyHz } from "../interfaceDiscoveryUtils";

export function parseBool(value) {
    if (typeof value === "string") {
        return ["true", "yes", "1", "y", "on"].includes(value.toLowerCase());
    }
    return Boolean(value);
}

export function isDedicatedFormInterfaceType(t) {
    const builtin = new Set([
        "TCPClientInterface",
        "BackboneInterface",
        "I2PInterface",
        "TCPServerInterface",
        "UDPInterface",
        "RNodeInterface",
        "RNodeIPInterface",
        "RNodeMultiInterface",
        "SerialInterface",
        "KISSInterface",
        "AX25KISSInterface",
        "PipeInterface",
        "AutoInterface",
        "LocalInterface",
        "HTTPInterface",
        "AwareInterface",
    ]);
    return builtin.has(t);
}

export function buildPayloadFromImportedConfig(config) {
    const discoveryEnabled =
        config.discoverable !== undefined && config.discoverable !== null && config.discoverable !== ""
            ? parseBool(config.discoverable)
            : false;
    const backboneConnector =
        config.type === "BackboneInterface" &&
        Boolean(config.remote || config.target_host) &&
        !(config.listen_port != null && String(config.listen_port).trim() !== "");
    let bootstrapOnlyPayload;
    if (config.type === "TCPClientInterface" || backboneConnector) {
        if (config.bootstrap_only !== undefined && config.bootstrap_only !== null && config.bootstrap_only !== "") {
            bootstrapOnlyPayload = parseBool(config.bootstrap_only);
        }
    }
    const i2pPeers =
        config.type === "I2PInterface"
            ? Array.isArray(config.i2p_peers)
                ? config.i2p_peers.map((p) => String(p).trim()).filter(Boolean)
                : Array.isArray(config.peers)
                  ? config.peers.map((p) => String(p).trim()).filter(Boolean)
                  : []
            : undefined;
    return {
        allow_overwriting_interface: false,
        name: config.name,
        type: config.type,
        target_host: config.target_host || config.remote || null,
        target_port: numOrNull(config.target_port),
        transport_identity: config.transport_identity || null,
        peers: i2pPeers,
        listen_ip: config.listen_ip || null,
        listen_port: numOrNull(config.listen_port),
        port: config.port || null,
        frequency: parseRNodeFrequencyHz(config.frequency) ?? numOrNull(config.frequency),
        bandwidth: numOrNull(config.bandwidth),
        txpower: numOrNull(config.txpower),
        spreadingfactor: numOrNull(config.spreadingfactor),
        codingrate: numOrNull(config.codingrate),
        command: config.command || null,
        respawn_delay: numOrNull(config.respawn_delay),
        discoverable: discoveryEnabled ? "yes" : null,
        discovery_name: discoveryEnabled ? config.discovery_name || config.name || null : null,
        announce_interval: discoveryEnabled ? (numOrNull(config.announce_interval) ?? 360) : null,
        reachable_on: discoveryEnabled ? config.reachable_on || config.target_host || null : null,
        discovery_stamp_value: discoveryEnabled ? (numOrNull(config.discovery_stamp_value) ?? 14) : null,
        discovery_encrypt: discoveryEnabled
            ? config.discovery_encrypt !== undefined
                ? parseBool(config.discovery_encrypt)
                : false
            : null,
        publish_ifac: discoveryEnabled
            ? config.publish_ifac !== undefined
                ? parseBool(config.publish_ifac)
                : false
            : null,
        latitude: discoveryEnabled ? numOrNull(config.latitude) : null,
        longitude: discoveryEnabled ? numOrNull(config.longitude) : null,
        height: discoveryEnabled ? numOrNull(config.height) : null,
        location_cmd: discoveryEnabled
            ? config.location_cmd
                ? String(config.location_cmd).trim() || null
                : null
            : null,
        discovery_frequency: discoveryEnabled ? numOrNull(config.discovery_frequency) : null,
        discovery_bandwidth: discoveryEnabled ? numOrNull(config.discovery_bandwidth) : null,
        discovery_modulation: discoveryEnabled ? numOrNull(config.discovery_modulation) : null,
        mode: config.mode || null,
        recursive_prs:
            config.recursive_prs !== undefined && config.recursive_prs !== null && config.recursive_prs !== ""
                ? parseBool(config.recursive_prs)
                : false,
        announces_from_internal:
            config.announces_from_internal !== undefined &&
            config.announces_from_internal !== null &&
            config.announces_from_internal !== ""
                ? parseBool(config.announces_from_internal)
                : true,
        announces_to_internal:
            config.announces_to_internal !== undefined &&
            config.announces_to_internal !== null &&
            config.announces_to_internal !== ""
                ? parseBool(config.announces_to_internal)
                : false,
        gravity:
            config.gravity !== undefined && config.gravity !== null && config.gravity !== ""
                ? numOrNull(config.gravity)
                : null,
        hop_limiter:
            config.hop_limiter !== undefined && config.hop_limiter !== null && config.hop_limiter !== ""
                ? numOrNull(config.hop_limiter)
                : null,
        bitrate: numOrNull(config.bitrate),
        network_name: config.network_name || null,
        passphrase: config.passphrase || null,
        forward_ip: config.forward_ip || null,
        forward_port: numOrNull(config.forward_port),
        device: config.device || null,
        prefer_ipv6:
            config.prefer_ipv6 !== undefined && config.prefer_ipv6 !== null && config.prefer_ipv6 !== ""
                ? parseBool(config.prefer_ipv6)
                : null,
        block_fast_flapping:
            config.type === "BackboneInterface" &&
            config.listen_port != null &&
            String(config.listen_port).trim() !== ""
                ? config.block_fast_flapping !== undefined &&
                  config.block_fast_flapping !== null &&
                  config.block_fast_flapping !== ""
                    ? parseBool(config.block_fast_flapping)
                    : true
                : null,
        fast_flapping_block_time:
            config.type === "BackboneInterface" &&
            config.listen_port != null &&
            String(config.listen_port).trim() !== ""
                ? numOrNull(config.fast_flapping_block_time)
                : null,
        fast_flapping_threshold:
            config.type === "BackboneInterface" &&
            config.listen_port != null &&
            String(config.listen_port).trim() !== ""
                ? numOrNull(config.fast_flapping_threshold)
                : null,
        fast_flapping_grace:
            config.type === "BackboneInterface" &&
            config.listen_port != null &&
            String(config.listen_port).trim() !== ""
                ? numOrNull(config.fast_flapping_grace)
                : null,
        client_limit:
            config.type === "BackboneInterface" &&
            config.listen_port != null &&
            String(config.listen_port).trim() !== ""
                ? numOrNull(config.client_limit)
                : null,
        kiss_framing:
            config.kiss_framing !== undefined && config.kiss_framing !== null && config.kiss_framing !== ""
                ? parseBool(config.kiss_framing)
                : null,
        i2p_tunneled:
            config.i2p_tunneled !== undefined && config.i2p_tunneled !== null && config.i2p_tunneled !== ""
                ? parseBool(config.i2p_tunneled)
                : null,
        connect_timeout: numOrNull(config.connect_timeout),
        max_reconnect_tries: numOrNull(config.max_reconnect_tries),
        fixed_mtu: numOrNull(config.fixed_mtu),
        connectable:
            config.type === "I2PInterface"
                ? config.connectable !== undefined && config.connectable !== null && config.connectable !== ""
                    ? parseBool(config.connectable)
                    : false
                : null,
        group_id: config.group_id || null,
        multicast_address_type: config.multicast_address_type || null,
        devices: config.devices || null,
        ignored_devices: config.ignored_devices || null,
        discovery_scope: config.discovery_scope || null,
        discovery_port: numOrNull(config.discovery_port),
        data_port: numOrNull(config.data_port),
        configured_bitrate: numOrNull(config.configured_bitrate),
        callsign: config.callsign || null,
        id_callsign: config.id_callsign || null,
        id_interval: numOrNull(config.id_interval),
        ssid: numOrNull(config.ssid),
        airtime_limit_long: numOrNull(config.airtime_limit_long),
        airtime_limit_short: numOrNull(config.airtime_limit_short),
        speed: numOrNull(config.speed),
        databits: numOrNull(config.databits),
        parity: config.parity || null,
        stopbits: numOrNull(config.stopbits),
        preamble: numOrNull(config.preamble),
        txtail: numOrNull(config.txtail),
        persistence: numOrNull(config.persistence),
        slottime: numOrNull(config.slottime),
        flow_control:
            config.flow_control !== undefined && config.flow_control !== null && config.flow_control !== ""
                ? parseBool(config.flow_control)
                : null,
        bootstrap_only: bootstrapOnlyPayload,
    };
}
