<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div
        class="interface-card min-w-0 transition-all duration-300"
        :class="{
            'opacity-60 grayscale-[0.5]': !isInterfaceEnabled(iface) || iface._restart_required || !isReticulumRunning,
            'border-sem-warning ring-sem-warning ring-2':
                iface._restart_required && showRestartBanner && isReticulumRunning,
        }"
    >
        <div class="relative">
            <!-- Offline Overlay -->
            <div
                v-if="!isReticulumRunning"
                class="absolute inset-0 z-10 flex items-center justify-center bg-sem-surface/20 backdrop-blur-[0.5px] rounded-3xl pointer-events-none"
            >
                <div
                    class="bg-sem-danger/90 text-sem-action-danger-text px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider"
                >
                    <MaterialDesignIcon icon-name="lan-disconnect" class="w-3.5 h-3.5" />
                    <span>Reticulum Offline</span>
                </div>
            </div>

            <!-- Restart Required Overlay -->
            <div
                v-if="isReticulumRunning && iface._restart_required"
                class="absolute inset-0 z-10 flex items-center justify-center bg-sem-surface/20 backdrop-blur-[0.5px] rounded-3xl pointer-events-none"
            >
                <div
                    class="bg-sem-warning/90 text-sem-action-warning-text px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider"
                >
                    <MaterialDesignIcon icon-name="restart" class="w-3.5 h-3.5" />
                    <span>{{ $t("interfaces.restart_required") }}</span>
                </div>
            </div>

            <div class="flex gap-4 min-w-0 items-start">
                <div class="interface-card__icon shrink-0">
                    <MaterialDesignIcon :icon-name="iconName" class="w-6 h-6" />
                </div>
                <div class="flex-1 min-w-0 space-y-2 overflow-hidden">
                    <div class="flex items-center gap-2 flex-wrap">
                        <div class="text-lg font-semibold text-sem-fg truncate min-w-0">
                            {{ iface._name }}
                        </div>
                        <span class="type-chip shrink-0">{{ iface.type }}</span>
                        <span :class="statusChipClass" class="shrink-0">{{
                            isInterfaceEnabled(iface) ? $t("app.enabled") : $t("app.disabled")
                        }}</span>
                        <span
                            v-if="isReticulumRunning && isInterfaceEnabled(iface)"
                            :class="ifaceLinkStatusChipClass"
                            class="shrink-0"
                            >{{ ifaceLinkStatusLabel }}</span
                        >
                        <span v-if="isDiscoverable()" class="discoverable-chip shrink-0">Discoverable</span>
                    </div>
                    <div class="text-sm text-sem-fg-muted wrap-break-word min-w-0">
                        {{ description }}
                    </div>
                    <div class="flex flex-wrap gap-2 text-xs text-sem-fg-muted">
                        <span v-if="iface._stats?.bitrate" class="stat-chip"
                            >{{ $t("interface.bitrate") }} {{ formatBitsPerSecond(iface._stats?.bitrate ?? 0) }}</span
                        >
                        <span v-if="iface._stats?.gravity != null" class="stat-chip"
                            >{{ $t("interface.gravity") }} {{ iface._stats.gravity }}</span
                        >
                        <span class="stat-chip" :class="{ 'stat-chip--zero-traffic': isIfaceStatBytesZero('txb') }"
                            >{{ $t("interface.tx") }} {{ formatBytes(iface._stats?.txb ?? 0) }}</span
                        >
                        <span class="stat-chip" :class="{ 'stat-chip--zero-traffic': isIfaceStatBytesZero('rxb') }"
                            >{{ $t("interface.rx") }} {{ formatBytes(iface._stats?.rxb ?? 0) }}</span
                        >
                        <span v-if="iface.type === 'RNodeInterface' && iface._stats?.noise_floor" class="stat-chip"
                            >{{ $t("interface.noise") }} {{ iface._stats?.noise_floor }} dBm</span
                        >
                        <span v-if="iface._stats?.clients != null" class="stat-chip"
                            >{{ $t("interface.clients") }} {{ iface._stats?.clients }}</span
                        >
                    </div>
                    <div v-if="iface._stats?.ifac_signature" class="ifac-line">
                        <span class="text-sem-success font-semibold">{{ iface._stats.ifac_size * 8 }}-bit IFAC</span>
                        <span v-if="iface._stats?.ifac_netname">• {{ iface._stats.ifac_netname }}</span>
                        <span>•</span>
                        <button
                            type="button"
                            class="text-sem-accent hover:underline"
                            @click="onIFACSignatureClick(iface._stats.ifac_signature)"
                        >
                            <span class="font-mono">{{ iface._stats.ifac_signature.slice(0, 8) }}</span>…<span
                                class="font-mono"
                                >{{ iface._stats.ifac_signature.slice(-8) }}</span
                            >
                        </button>
                    </div>
                </div>
                <div class="z-20 flex shrink-0 flex-row items-start gap-1 sm:items-center sm:gap-2">
                    <button
                        v-if="isInterfaceEnabled(iface)"
                        type="button"
                        class="inline-flex items-center justify-center rounded-full p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 shrink-0 border-0 bg-transparent text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                        :title="$t('interface.disable')"
                        @click="disableInterface"
                    >
                        <MaterialDesignIcon icon-name="power" class="w-5 h-5 sm:w-4 sm:h-4" />
                        <span class="hidden sm:inline sm:ml-1.5 text-xs font-semibold">{{
                            $t("interface.disable")
                        }}</span>
                    </button>
                    <button
                        v-else
                        type="button"
                        class="inline-flex items-center justify-center rounded-full p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 shrink-0 border-0 bg-transparent text-sem-success hover:bg-sem-surface-muted transition-colors"
                        :title="$t('interface.enable')"
                        @click="enableInterface"
                    >
                        <MaterialDesignIcon icon-name="power" class="w-5 h-5 sm:w-4 sm:h-4" />
                        <span class="hidden sm:inline sm:ml-1.5 text-xs font-semibold">{{
                            $t("interface.enable")
                        }}</span>
                    </button>
                    <div class="relative z-50 shrink-0">
                        <DropDownMenu>
                            <template #button>
                                <IconButton>
                                    <MaterialDesignIcon icon-name="dots-vertical" class="w-5 h-5" />
                                </IconButton>
                            </template>
                            <template #items>
                                <div class="max-h-60 overflow-auto py-1 space-y-1">
                                    <DropDownMenuItem v-if="canRestart" @click="reloadInterface">
                                        <MaterialDesignIcon icon-name="restart" class="w-5 h-5" />
                                        <span>{{ $t("interface.restart_interface") }}</span>
                                    </DropDownMenuItem>
                                    <DropDownMenuItem @click="editInterface">
                                        <MaterialDesignIcon icon-name="pencil" class="w-5 h-5" />
                                        <span>{{ $t("interface.edit_interface") }}</span>
                                    </DropDownMenuItem>
                                    <DropDownMenuItem @click="exportInterface">
                                        <MaterialDesignIcon icon-name="export" class="w-5 h-5" />
                                        <span>{{ $t("interface.export_interface") }}</span>
                                    </DropDownMenuItem>
                                    <DropDownMenuItem @click="shareInterface">
                                        <MaterialDesignIcon icon-name="share-variant-outline" class="w-5 h-5" />
                                        <span>{{ $t("interface.share_interface") }}</span>
                                    </DropDownMenuItem>
                                    <DropDownMenuItem @click="deleteInterface">
                                        <MaterialDesignIcon icon-name="trash-can" class="w-5 h-5 text-sem-danger" />
                                        <span class="text-sem-danger">{{ $t("interface.delete_interface") }}</span>
                                    </DropDownMenuItem>
                                </div>
                            </template>
                        </DropDownMenu>
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="['UDPInterface', 'RNodeInterface'].includes(iface.type)"
            class="mt-4 grid gap-2 text-sm text-sem-fg-secondary"
        >
            <div v-if="iface.type === 'UDPInterface'" class="detail-grid">
                <div>
                    <div class="detail-label">{{ $t("interface.listen") }}</div>
                    <div class="detail-value min-w-0 break-all">{{ iface.listen_ip }}:{{ iface.listen_port }}</div>
                </div>
                <div>
                    <div class="detail-label">{{ $t("interface.forward") }}</div>
                    <div class="detail-value min-w-0 break-all">{{ iface.forward_ip }}:{{ iface.forward_port }}</div>
                </div>
            </div>
            <div v-else-if="iface.type === 'RNodeInterface'" class="detail-grid">
                <div>
                    <div class="detail-label">{{ $t("interface.port") }}</div>
                    <div class="detail-value min-w-0 break-all">{{ iface.port }}</div>
                </div>
                <div>
                    <div class="detail-label">{{ $t("interface.frequency") }}</div>
                    <div class="detail-value min-w-0 break-all">{{ formatFrequency(iface.frequency) }}</div>
                </div>
                <div>
                    <div class="detail-label">{{ $t("interface.bandwidth") }}</div>
                    <div class="detail-value min-w-0 break-all">{{ formatFrequency(iface.bandwidth) }}</div>
                </div>
                <div>
                    <div class="detail-label">{{ $t("interface.spreading_factor") }}</div>
                    <div class="detail-value min-w-0 break-all">{{ iface.spreadingfactor }}</div>
                </div>
                <div>
                    <div class="detail-label">{{ $t("interface.coding_rate") }}</div>
                    <div class="detail-value min-w-0 break-all">{{ iface.codingrate }}</div>
                </div>
                <div>
                    <div class="detail-label">{{ $t("interface.txpower") }}</div>
                    <div class="detail-value min-w-0 break-all">{{ iface.txpower }} dBm</div>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
import DialogUtils from "../../js/DialogUtils";
import Utils from "../../js/Utils";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import IconButton from "../IconButton.vue";
import DropDownMenu from "../DropDownMenu.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

export default {
    name: "Interface",
    components: {
        DropDownMenu,
        IconButton,
        DropDownMenuItem,
        MaterialDesignIcon,
    },
    props: {
        iface: {
            type: Object,
            required: true,
        },
        isReticulumRunning: {
            type: Boolean,
            default: true,
        },
    },
    emits: ["enable", "disable", "edit", "export", "delete", "reload", "share"],
    data() {
        return {};
    },
    computed: {
        iconName() {
            switch (this.iface.type) {
                case "AutoInterface":
                    return "home-automation";
                case "RNodeInterface":
                    return this.iface.port && this.iface.port.startsWith("tcp://") ? "lan-connect" : "radio-tower";
                case "RNodeMultiInterface":
                    return "access-point-network";
                case "TCPClientInterface":
                    return "lan-connect";
                case "TCPServerInterface":
                    return "lan";
                case "UDPInterface":
                    return "wan";
                case "SerialInterface":
                    return "usb-port";
                case "KISSInterface":
                case "AX25KISSInterface":
                    return "antenna";
                case "I2PInterface":
                    return "eye";
                case "PipeInterface":
                    return "pipe";
                case "HTTPInterface":
                    return "web";
                case "AwareInterface":
                    return "wifi-tethering";
                default:
                    return "server-network";
            }
        },
        description() {
            if (this.iface.type === "TCPClientInterface") {
                return `${this.iface.target_host}:${this.iface.target_port}`;
            }
            if (this.iface.type === "HTTPInterface") {
                const tunnelMode = String(this.iface.mode || "").toLowerCase();
                if (tunnelMode === "server") {
                    return `HTTP ${this.iface.listen_host || "0.0.0.0"}:${this.iface.listen_port}`;
                }
                return this.iface.server_url || "HTTP tunnel client";
            }
            if (this.iface.type === "TCPServerInterface" || this.iface.type === "UDPInterface") {
                return `${this.iface.listen_ip}:${this.iface.listen_port}`;
            }
            if (this.iface.type === "SerialInterface") {
                return `${this.iface.port} @ ${this.iface.speed || "9600"}bps`;
            }
            if (this.iface.type === "RNodeInterface" && this.iface.port && this.iface.port.startsWith("tcp://")) {
                return `RNode over IP @ ${this.iface.port.replace("tcp://", "")}`;
            }
            if (this.iface.type === "AutoInterface") {
                return "Auto-detect Ethernet and Wi-Fi peers";
            }
            if (this.iface.type === "AwareInterface") {
                const role = String(this.iface.mode || "subscribe").toLowerCase();
                const peers = this.iface.peers;
                return `WiFi Aware (${role}${peers != null && peers !== "" ? `, max ${peers} peers` : ""})`;
            }
            if (this.iface.type === "BackboneInterface") {
                if (this.isBackboneIfacTunnel) {
                    return "Backbone (IFAC tunnel)";
                }
                const remote = this.iface.remote || this.iface.target_host;
                const port = this.iface.target_port ?? this.iface.listen_port;
                if (remote && port != null && port !== "") {
                    return `${remote}:${port}`;
                }
                const listenIp = this.iface.listen_ip;
                if ((listenIp || listenIp === "") && port != null && port !== "") {
                    return `${listenIp || "0.0.0.0"}:${port}`;
                }
                return "Backbone (public relay)";
            }
            return this.iface.description || "Custom interface";
        },
        statusChipClass() {
            return this.isInterfaceEnabled(this.iface)
                ? "inline-flex items-center rounded-full bg-sem-success/15 text-sem-success px-2 py-0.5 text-xs font-semibold"
                : "inline-flex items-center rounded-full bg-sem-danger/15 text-sem-danger px-2 py-0.5 text-xs font-semibold";
        },
        ifaceLinkStatusKey() {
            const v = this.normalizedIfaceLinkUp;
            if (v === true) return "up";
            if (v === false) return "down";
            return null;
        },
        ifaceLinkStatusLabel() {
            const key = this.ifaceLinkStatusKey;
            if (key === "up") return this.$t("interface.link_up");
            if (key === "down") return this.$t("interface.link_down");
            return this.$t("interface.link_unknown");
        },
        ifaceLinkStatusChipClass() {
            const key = this.ifaceLinkStatusKey;
            if (key === "up") {
                return "inline-flex items-center rounded-full bg-sem-success/15 text-sem-success px-2 py-0.5 text-xs font-semibold";
            }
            if (key === "down") {
                return "inline-flex items-center rounded-full bg-sem-warning/15 text-sem-warning px-2 py-0.5 text-xs font-semibold";
            }
            return "inline-flex items-center rounded-full bg-sem-surface-muted text-sem-fg-muted px-2 py-0.5 text-xs font-semibold";
        },
        normalizedIfaceLinkUp() {
            if (!this.isReticulumRunning || !this.isInterfaceEnabled(this.iface)) {
                return null;
            }
            const st = this.iface._stats;
            if (!st || typeof st !== "object") {
                // If stats are missing, the interface is likely detached or
                // not yet initialised, so show down rather than unknown.
                return false;
            }
            if ("status" in st) {
                const s = st.status;
                if (s === true) return true;
                if (s === false) return false;
                if (typeof s === "string") {
                    const t = s.toLowerCase();
                    if (t === "up") return true;
                    if (t === "down") return false;
                }
            }
            if (st.connected === true || st.online === true) return true;
            if (st.connected === false || st.online === false) return false;
            return null;
        },
        canRestart() {
            // RNS 1.5.5 live reload only applies while the interface is
            // attached. a missing stats entry means it is detached or down.
            return this.isReticulumRunning && this.isInterfaceEnabled(this.iface) && this.iface._stats != null;
        },
        isBackboneIfacTunnel() {
            if (this.iface.type !== "BackboneInterface") {
                return false;
            }
            if (this.iface._stats?.ifac_signature) {
                return true;
            }
            return Boolean(
                this.iface.passphrase || this.iface.network_name || this.iface.ifac_netname || this.iface.ifac_netkey
            );
        },
    },
    methods: {
        onIFACSignatureClick: function (ifacSignature) {
            DialogUtils.alert(ifacSignature);
        },
        isDiscoverable() {
            const value = this.iface.discoverable;
            if (typeof value === "string") {
                return ["true", "yes", "1", "on"].includes(value.toLowerCase());
            }
            return Boolean(value);
        },
        isInterfaceEnabled: function (iface) {
            return Utils.isInterfaceEnabled(iface);
        },
        enableInterface() {
            this.$emit("enable");
        },
        disableInterface() {
            this.$emit("disable");
        },
        editInterface() {
            this.$emit("edit");
        },
        exportInterface() {
            this.$emit("export");
        },
        shareInterface() {
            this.$emit("share");
        },
        deleteInterface() {
            this.$emit("delete");
        },
        reloadInterface() {
            this.$emit("reload");
        },
        formatBitsPerSecond: function (bits) {
            return Utils.formatBitsPerSecond(bits);
        },
        formatBytes: function (bytes) {
            return Utils.formatBytes(bytes);
        },
        formatFrequency(hz) {
            return Utils.formatFrequency(hz);
        },
        isIfaceStatBytesZero(field) {
            const st = this.iface._stats;
            if (!st) {
                return false;
            }
            const raw = st[field];
            const n = raw == null ? 0 : Number(raw);
            return (Number.isFinite(n) ? n : 0) === 0;
        },
    },
};
</script>

<style scoped>
@reference "../../style.css";
.interface-card {
    @apply relative bg-sem-surface/90 backdrop-blur-sm border border-sem-border rounded-3xl shadow-lg p-4 space-y-3 hover:z-10 min-w-0;
    overflow: visible;
}
.interface-card__icon {
    @apply w-12 h-12 rounded-2xl bg-sem-accent/10 text-sem-accent flex items-center justify-center;
}
.type-chip {
    @apply inline-flex items-center rounded-full bg-sem-surface-muted px-2 py-0.5 text-xs font-semibold text-sem-fg-secondary;
}
.stat-chip {
    @apply inline-flex items-center rounded-full border border-sem-border px-2 py-0.5;
}
.stat-chip--zero-traffic {
    @apply border-sem-danger/60 bg-sem-danger/10 text-sem-danger font-semibold;
}
.ifac-line {
    @apply text-xs flex flex-wrap items-center gap-1;
}
.discoverable-chip {
    @apply inline-flex items-center rounded-full bg-sem-info/15 text-sem-info px-2 py-0.5 text-xs font-semibold;
}
.detail-grid {
    @apply grid gap-3 sm:grid-cols-2;
}
.detail-label {
    @apply text-xs uppercase tracking-wide text-sem-fg-muted;
}
.detail-value {
    @apply text-sm font-medium text-sem-fg min-w-0 break-all;
}
</style>
