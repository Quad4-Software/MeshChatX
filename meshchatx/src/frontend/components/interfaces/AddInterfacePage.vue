<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <div class="overflow-y-auto flex-1 min-h-0">
            <div class="w-full max-w-[1920px] mx-auto px-4 md:px-5 lg:px-8 py-4 md:py-6 lg:py-8 space-y-6">
                <!-- Header Section -->
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div class="min-w-0">
                        <h1 class="text-2xl font-bold text-sem-fg flex items-center gap-2">
                            <MaterialDesignIcon
                                :icon-name="isEditingInterface ? 'pencil' : 'plus-circle-outline'"
                                class="size-7 text-sem-accent"
                            />
                            {{ isEditingInterface ? $t("interfaces.edit_interface") : $t("interfaces.add_interface") }}
                        </h1>
                        <p class="text-sm text-sem-fg-muted mt-1">
                            {{
                                isEditingInterface
                                    ? "Update existing connection settings."
                                    : "Create a new connection to the Reticulum network."
                            }}
                        </p>
                    </div>
                    <div class="flex gap-2 shrink-0">
                        <RouterLink :to="{ name: 'interfaces' }" class="secondary-chip">
                            <MaterialDesignIcon icon-name="arrow-left" class="size-4" />
                            Back to List
                        </RouterLink>
                    </div>
                </div>

                <div class="flex flex-col-reverse gap-8 xl:flex-row xl:items-start xl:gap-10">
                    <div class="flex-1 min-w-0 space-y-6 xl:max-w-4xl 2xl:max-w-5xl">
                        <!-- Main Form Card -->
                        <div class="glass-card space-y-8">
                            <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <!-- Basic Info Column -->
                                <div class="space-y-6">
                                    <div class="flex items-center gap-2 pb-2 border-b border-sem-border">
                                        <MaterialDesignIcon
                                            icon-name="information-outline"
                                            class="size-5 text-sem-fg-muted"
                                        />
                                        <h3 class="font-bold text-sem-fg">Basic Configuration</h3>
                                    </div>

                                    <div>
                                        <FormLabel class="glass-label">Interface Name</FormLabel>
                                        <input
                                            v-model="newInterfaceName"
                                            type="text"
                                            :disabled="isEditingInterface"
                                            placeholder="e.g. Home Node or Mobile TCP"
                                            class="input-field"
                                            :class="[isEditingInterface ? 'cursor-not-allowed opacity-60' : '']"
                                        />
                                    </div>

                                    <div>
                                        <FormLabel class="glass-label">Transport Type</FormLabel>

                                        <!-- Visual Transport Selection -->
                                        <div class="grid grid-cols-2 gap-2">
                                            <button
                                                v-for="type in [
                                                    {
                                                        id: 'TCPClientInterface',
                                                        name: 'TCP Client',
                                                        icon: 'lan-connect',
                                                        color: 'text-sem-accent',
                                                    },
                                                    {
                                                        id: 'BackboneInterface',
                                                        name: 'Backbone',
                                                        icon: 'transit-connection-variant',
                                                        color: 'text-sem-info',
                                                    },
                                                    {
                                                        id: 'TCPServerInterface',
                                                        name: 'TCP Server',
                                                        icon: 'server-network',
                                                        color: 'text-sem-info',
                                                    },
                                                    {
                                                        id: 'UDPInterface',
                                                        name: 'UDP',
                                                        icon: 'broadcast',
                                                        color: 'text-sem-info',
                                                    },
                                                    {
                                                        id: 'RNodeInterface',
                                                        name: 'RNode (LoRa)',
                                                        icon: 'radio-handheld',
                                                        color: 'text-sem-success',
                                                    },
                                                    {
                                                        id: 'I2PInterface',
                                                        name: 'I2P Tunnel',
                                                        icon: 'tunnel',
                                                        color: 'text-sem-info',
                                                    },
                                                    {
                                                        id: 'SerialInterface',
                                                        name: 'Serial (Generic)',
                                                        icon: 'serial-port',
                                                        color: 'text-sem-warning',
                                                    },
                                                    {
                                                        id: 'KISSInterface',
                                                        name: 'KISS (TNC)',
                                                        icon: 'radio-tower',
                                                        color: 'text-sem-warning',
                                                    },
                                                    {
                                                        id: 'AutoInterface',
                                                        name: 'Auto (Local)',
                                                        icon: 'auto-fix',
                                                        color: 'text-sem-info',
                                                    },
                                                    {
                                                        id: 'HTTPInterface',
                                                        name: 'HTTP Tunnel',
                                                        icon: 'web',
                                                        color: 'text-sem-success',
                                                    },
                                                    {
                                                        id: 'AwareInterface',
                                                        name: 'WiFi Aware',
                                                        icon: 'wifi-tethering',
                                                        color: 'text-lime-500',
                                                    },
                                                ]"
                                                :key="type.id"
                                                type="button"
                                                class="flex flex-col items-center justify-center p-3 rounded-2xl border transition-all duration-200 text-center gap-1 group"
                                                :disabled="type.id === 'AwareInterface' && !awareInterfaceSupported"
                                                :title="type.id === 'AwareInterface' ? awareTileHint || '' : ''"
                                                :class="[
                                                    newInterfaceType === type.id
                                                        ? 'bg-sem-info/10 border-sem-accent ring-1 ring-sem-info/50'
                                                        : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border hover:border-sem-border dark:hover:border-sem-border',
                                                    type.id === 'AwareInterface' && !awareInterfaceSupported
                                                        ? 'opacity-40 cursor-not-allowed saturate-50'
                                                        : '',
                                                ]"
                                                @click="newInterfaceType = type.id"
                                            >
                                                <MaterialDesignIcon
                                                    :icon-name="type.icon"
                                                    class="size-6 transition-transform group-hover:scale-110"
                                                    :class="[
                                                        newInterfaceType === type.id ? 'text-sem-accent' : type.color,
                                                    ]"
                                                />
                                                <span
                                                    class="text-[10px] font-bold uppercase tracking-tight"
                                                    :class="[
                                                        newInterfaceType === type.id
                                                            ? 'text-sem-info dark:text-sem-info'
                                                            : 'text-sem-fg-muted',
                                                    ]"
                                                >
                                                    {{ type.name }}
                                                </span>
                                                <span
                                                    v-if="type.id === 'AwareInterface' && !awareInterfaceSupported"
                                                    class="text-[9px] font-semibold uppercase tracking-tight text-sem-fg-muted leading-tight"
                                                >
                                                    {{ awareTileHint }}
                                                </span>
                                            </button>
                                        </div>

                                        <!-- Fallback/More select for less common types -->
                                        <div class="mt-3">
                                            <select
                                                v-model="newInterfaceType"
                                                class="input-field appearance-none pr-10 py-1.5! text-[11px]! opacity-70 hover:opacity-100"
                                            >
                                                <option :value="null">More options...</option>
                                                <option value="AX25KISSInterface">AX.25 KISS (Amateur Radio)</option>
                                                <option value="LocalInterface">Local Interface (Loopback)</option>
                                                <option value="PipeInterface">Pipe Interface (External)</option>
                                                <option value="RNodeIPInterface">RNode over IP</option>
                                                <option value="BackboneInterface">Backbone (public relay)</option>
                                                <option value="IodineUDPInterface">
                                                    {{ $t("interfaces.iodine_option") }}
                                                </option>
                                                <option value="__external__">
                                                    Custom / external module (RNS interfacepath)
                                                </option>
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                <!-- Dynamic Interface Specific Settings Column -->
                                <div class="space-y-6">
                                    <div class="flex items-center gap-2 pb-2 border-b border-sem-border">
                                        <MaterialDesignIcon icon-name="cog-outline" class="size-5 text-sem-fg-muted" />
                                        <h3 class="font-bold text-sem-fg">Connection Details</h3>
                                    </div>

                                    <!-- No selection placeholder -->
                                    <div
                                        v-if="!newInterfaceType"
                                        class="h-48 flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-sem-border rounded-3xl"
                                    >
                                        <MaterialDesignIcon
                                            icon-name="arrow-left-bold"
                                            class="size-10 text-gray-200 dark:text-sem-fg animate-pulse"
                                        />
                                        <p class="text-sm text-sem-fg-muted dark:text-sem-fg-secondary mt-2">
                                            Select an interface type to configure connection settings.
                                        </p>
                                    </div>

                                    <!-- Interface Specific Fields -->
                                    <div v-else class="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                                        <!-- TCP Client -->
                                        <div v-if="newInterfaceType === 'TCPClientInterface'" class="space-y-4">
                                            <div>
                                                <FormLabel class="glass-label">Target Host</FormLabel>
                                                <input
                                                    v-model="newInterfaceTargetHost"
                                                    type="text"
                                                    placeholder="e.g. 1.2.3.4 or example.com"
                                                    class="input-field"
                                                />
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">Target Port</FormLabel>
                                                <input
                                                    v-model="newInterfaceTargetPort"
                                                    type="number"
                                                    placeholder="4242"
                                                    class="input-field"
                                                />
                                            </div>
                                            <div class="flex items-start gap-2">
                                                <Toggle id="tcp-bootstrap-only" v-model="newInterfaceBootstrapOnly" />
                                                <div class="min-w-0">
                                                    <FormLabel
                                                        for="tcp-bootstrap-only"
                                                        class="cursor-pointer mb-0! text-sm block"
                                                        >{{
                                                            $t("interfaces.discovery_default_bootstrap_only")
                                                        }}</FormLabel
                                                    >
                                                    <BundledDocsHint
                                                        paragraph-class="text-xs text-sem-fg-muted mt-0.5"
                                                    />
                                                </div>
                                            </div>
                                            <ExpandingSection class="glass-card p-0! overflow-hidden">
                                                <template #title
                                                    ><span class="text-sm font-bold">{{
                                                        $t("interfaces.advanced")
                                                    }}</span></template
                                                >
                                                <template #content>
                                                    <div class="p-4 space-y-4">
                                                        <div class="flex items-center gap-2">
                                                            <Toggle
                                                                id="tcp-kiss-framing"
                                                                v-model="newInterfaceKISSFramingEnabled"
                                                            />
                                                            <FormLabel
                                                                for="tcp-kiss-framing"
                                                                class="cursor-pointer mb-0! text-sm"
                                                                >Use KISS framing (legacy compatibility)</FormLabel
                                                            >
                                                        </div>
                                                        <div class="flex items-center gap-2">
                                                            <Toggle
                                                                id="tcp-i2p-tunneled"
                                                                v-model="newInterfaceI2PTunnelingEnabled"
                                                            />
                                                            <FormLabel
                                                                for="tcp-i2p-tunneled"
                                                                class="cursor-pointer mb-0! text-sm"
                                                                >I2P Tunneled (target is an I2P b32)</FormLabel
                                                            >
                                                        </div>
                                                        <div class="grid grid-cols-3 gap-3">
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Connect Timeout</FormLabel
                                                                >
                                                                <DurationInput
                                                                    v-model="newInterfaceConnectTimeout"
                                                                    placeholder="default"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Max Reconnect Tries</FormLabel
                                                                >
                                                                <input
                                                                    v-model="newInterfaceMaxReconnectTries"
                                                                    type="number"
                                                                    min="0"
                                                                    placeholder="default"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label">Fixed MTU</FormLabel>
                                                                <input
                                                                    v-model="newInterfaceFixedMTU"
                                                                    type="number"
                                                                    :min="reticulumMinFixedMtu"
                                                                    placeholder="auto"
                                                                    class="input-field"
                                                                />
                                                                <p class="mt-1 text-xs text-sem-fg-muted">
                                                                    {{
                                                                        $t("interfaces.fixed_mtu_hint", {
                                                                            min: reticulumMinFixedMtu,
                                                                        })
                                                                    }}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </template>
                                            </ExpandingSection>
                                        </div>

                                        <div v-if="newInterfaceType === 'BackboneInterface'" class="space-y-4">
                                            <div class="flex items-center gap-2">
                                                <Toggle
                                                    id="backbone-listen-mode"
                                                    v-model="newInterfaceBackboneListenMode"
                                                />
                                                <FormLabel
                                                    for="backbone-listen-mode"
                                                    class="cursor-pointer mb-0! text-sm"
                                                    >Listener mode (host this backbone)</FormLabel
                                                >
                                            </div>
                                            <div v-if="!newInterfaceBackboneListenMode" class="space-y-4">
                                                <div>
                                                    <FormLabel class="glass-label">Remote host</FormLabel>
                                                    <input
                                                        v-model="newInterfaceTargetHost"
                                                        type="text"
                                                        placeholder="e.g. example.com or 1.2.3.4"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">Target port</FormLabel>
                                                    <input
                                                        v-model="newInterfaceTargetPort"
                                                        type="number"
                                                        placeholder="4242"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.backbone_transport_identity_label")
                                                    }}</FormLabel>
                                                    <input
                                                        v-model="newInterfaceTransportIdentity"
                                                        type="text"
                                                        :placeholder="
                                                            $t('interfaces.backbone_transport_identity_placeholder')
                                                        "
                                                        class="input-field font-mono text-xs"
                                                    />
                                                    <p class="text-xs text-sem-fg-muted mt-1">
                                                        {{ $t("interfaces.backbone_transport_identity_hint") }}
                                                    </p>
                                                </div>
                                                <div class="flex items-start gap-2">
                                                    <Toggle
                                                        id="backbone-bootstrap-only"
                                                        v-model="newInterfaceBootstrapOnly"
                                                    />
                                                    <div class="min-w-0">
                                                        <FormLabel
                                                            for="backbone-bootstrap-only"
                                                            class="cursor-pointer mb-0! text-sm block"
                                                            >{{
                                                                $t("interfaces.discovery_default_bootstrap_only")
                                                            }}</FormLabel
                                                        >
                                                        <BundledDocsHint
                                                            paragraph-class="text-xs text-sem-fg-muted mt-0.5"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                            <div v-else class="space-y-4">
                                                <div>
                                                    <FormLabel class="glass-label"
                                                        >Listen IP (optional if Device is set)</FormLabel
                                                    >
                                                    <input
                                                        v-model="newInterfaceBackboneListenIp"
                                                        type="text"
                                                        placeholder="0.0.0.0"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">Listen Port</FormLabel>
                                                    <input
                                                        v-model="newInterfaceBackboneListenPort"
                                                        type="number"
                                                        placeholder="4242"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">Device (optional)</FormLabel>
                                                    <input
                                                        v-model="newInterfaceBackboneListenDevice"
                                                        type="text"
                                                        placeholder="Kernel interface e.g. eth0, wlan0"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <div
                                                    v-if="
                                                        hostKernelInterfacesLoading ||
                                                        hostKernelInterfaces.length ||
                                                        hostKernelInterfacesUnavailable
                                                    "
                                                    class="rounded-xl border border-sem-border bg-sem-surface-muted/50 dark:bg-sem-surface/30 p-3 space-y-2"
                                                >
                                                    <p class="text-xs text-sem-fg-muted">
                                                        {{ $t("interfaces.kernel_iface_picker_title") }}
                                                    </p>
                                                    <div
                                                        v-if="hostKernelInterfacesLoading"
                                                        class="text-xs text-sem-fg-muted"
                                                    >
                                                        {{ $t("interfaces.kernel_iface_loading") }}
                                                    </div>
                                                    <div v-else class="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                                                        <button
                                                            v-for="iface in hostKernelInterfaces"
                                                            :key="'bb-' + iface.name"
                                                            type="button"
                                                            class="px-2.5 py-1.5 text-left text-xs rounded-lg border border-sem-border bg-sem-surface dark:bg-sem-surface hover:border-sem-accent dark:hover:border-sem-accent transition-colors max-w-full"
                                                            @click="newInterfaceBackboneListenDevice = iface.name"
                                                        >
                                                            <span class="font-mono font-medium text-sem-fg">{{
                                                                iface.name
                                                            }}</span>
                                                            <span
                                                                v-if="iface.addresses && iface.addresses.length"
                                                                class="block text-[10px] text-sem-fg-muted truncate max-w-[20rem]"
                                                                >{{
                                                                    iface.addresses.slice(0, 3).join(" \u00b7 ")
                                                                }}</span
                                                            >
                                                        </button>
                                                    </div>
                                                    <p
                                                        v-if="hostKernelInterfacesUnavailable"
                                                        class="text-xs text-amber-600 dark:text-sem-warning"
                                                    >
                                                        {{ hostKernelInterfacesUnavailable }}
                                                    </p>
                                                    <p class="text-xs text-sem-fg-muted">
                                                        {{ $t("interfaces.kernel_iface_picker_help") }}
                                                    </p>
                                                </div>
                                                <ExpandingSection class="glass-card p-0! overflow-hidden">
                                                    <template #title
                                                        ><span class="text-sm font-bold">{{
                                                            $t("interfaces.advanced")
                                                        }}</span></template
                                                    >
                                                    <template #content>
                                                        <div class="p-4 space-y-4">
                                                            <div class="flex items-center gap-2">
                                                                <Toggle
                                                                    id="backbone-listen-ipv6"
                                                                    v-model="newInterfacePreferIPV6"
                                                                />
                                                                <FormLabel
                                                                    for="backbone-listen-ipv6"
                                                                    class="cursor-pointer mb-0! text-sm"
                                                                    >Prefer IPv6</FormLabel
                                                                >
                                                            </div>
                                                            <div
                                                                class="rounded-xl border border-sem-border bg-sem-surface-muted/50 dark:bg-sem-surface/30 p-3 space-y-3"
                                                            >
                                                                <div class="flex items-start justify-between gap-4">
                                                                    <div class="min-w-0">
                                                                        <FormLabel class="glass-label mb-0!">{{
                                                                            $t("interfaces.block_fast_flapping_label")
                                                                        }}</FormLabel>
                                                                        <p class="text-xs text-sem-fg-muted mt-1">
                                                                            {{
                                                                                $t(
                                                                                    "interfaces.block_fast_flapping_hint"
                                                                                )
                                                                            }}
                                                                        </p>
                                                                    </div>
                                                                    <Toggle v-model="newInterfaceBlockFastFlapping" />
                                                                </div>
                                                                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                                    <div>
                                                                        <FormLabel class="glass-label">{{
                                                                            $t(
                                                                                "interfaces.fast_flapping_block_time_label"
                                                                            )
                                                                        }}</FormLabel>
                                                                        <input
                                                                            v-model.number="
                                                                                newInterfaceFastFlappingBlockTime
                                                                            "
                                                                            type="number"
                                                                            min="1"
                                                                            class="input-field"
                                                                            placeholder="720"
                                                                        />
                                                                    </div>
                                                                    <div>
                                                                        <FormLabel class="glass-label">{{
                                                                            $t(
                                                                                "interfaces.fast_flapping_threshold_label"
                                                                            )
                                                                        }}</FormLabel>
                                                                        <input
                                                                            v-model.number="
                                                                                newInterfaceFastFlappingThreshold
                                                                            "
                                                                            type="number"
                                                                            min="0.1"
                                                                            step="0.1"
                                                                            class="input-field"
                                                                        />
                                                                    </div>
                                                                    <div>
                                                                        <FormLabel class="glass-label">{{
                                                                            $t("interfaces.fast_flapping_grace_label")
                                                                        }}</FormLabel>
                                                                        <input
                                                                            v-model.number="
                                                                                newInterfaceFastFlappingGrace
                                                                            "
                                                                            type="number"
                                                                            min="0"
                                                                            class="input-field"
                                                                            placeholder="5"
                                                                        />
                                                                    </div>
                                                                    <div>
                                                                        <FormLabel class="glass-label">{{
                                                                            $t("interfaces.client_limit_label")
                                                                        }}</FormLabel>
                                                                        <input
                                                                            v-model.number="newInterfaceClientLimit"
                                                                            type="number"
                                                                            min="1"
                                                                            class="input-field"
                                                                            :placeholder="
                                                                                $t(
                                                                                    'interfaces.client_limit_placeholder'
                                                                                )
                                                                            "
                                                                        />
                                                                        <p class="text-xs text-sem-fg-muted mt-1">
                                                                            {{ $t("interfaces.client_limit_hint") }}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </template>
                                                </ExpandingSection>
                                            </div>
                                        </div>

                                        <!-- TCP Server / UDP -->
                                        <div
                                            v-if="
                                                ['TCPServerInterface', 'UDPInterface', 'IodineUDPInterface'].includes(
                                                    newInterfaceType
                                                )
                                            "
                                            class="space-y-4"
                                        >
                                            <div>
                                                <FormLabel class="glass-label">Listen IP</FormLabel>
                                                <input
                                                    v-model="newInterfaceListenIp"
                                                    type="text"
                                                    placeholder="0.0.0.0"
                                                    class="input-field"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">Listen Port</FormLabel>
                                                <input
                                                    v-model="newInterfaceListenPort"
                                                    type="number"
                                                    placeholder="4242"
                                                    class="input-field"
                                                />
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">Device (optional)</FormLabel>
                                                <input
                                                    v-model="newInterfaceNetworkDevice"
                                                    type="text"
                                                    placeholder="e.g. eth0 (real OS interface, leave empty to use Listen IP only)"
                                                    class="input-field"
                                                />
                                            </div>
                                            <div
                                                v-if="
                                                    hostKernelInterfacesLoading ||
                                                    hostKernelInterfaces.length ||
                                                    hostKernelInterfacesUnavailable
                                                "
                                                class="rounded-xl border border-sem-border bg-sem-surface-muted/50 dark:bg-sem-surface/30 p-3 space-y-2"
                                            >
                                                <p class="text-xs text-sem-fg-muted">
                                                    {{ $t("interfaces.kernel_iface_picker_title") }}
                                                </p>
                                                <div
                                                    v-if="hostKernelInterfacesLoading"
                                                    class="text-xs text-sem-fg-muted"
                                                >
                                                    {{ $t("interfaces.kernel_iface_loading") }}
                                                </div>
                                                <div v-else class="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                                                    <button
                                                        v-for="iface in hostKernelInterfaces"
                                                        :key="'srv-' + iface.name"
                                                        type="button"
                                                        class="px-2.5 py-1.5 text-left text-xs rounded-lg border border-sem-border bg-sem-surface dark:bg-sem-surface hover:border-sem-accent dark:hover:border-sem-accent transition-colors max-w-full"
                                                        @click="newInterfaceNetworkDevice = iface.name"
                                                    >
                                                        <span class="font-mono font-medium text-sem-fg">{{
                                                            iface.name
                                                        }}</span>
                                                        <span
                                                            v-if="iface.addresses && iface.addresses.length"
                                                            class="block text-[10px] text-sem-fg-muted truncate max-w-[20rem]"
                                                            >{{ iface.addresses.slice(0, 3).join(" \u00b7 ") }}</span
                                                        >
                                                    </button>
                                                </div>
                                                <p
                                                    v-if="hostKernelInterfacesUnavailable"
                                                    class="text-xs text-amber-600 dark:text-sem-warning"
                                                >
                                                    {{ hostKernelInterfacesUnavailable }}
                                                </p>
                                                <p class="text-xs text-sem-fg-muted">
                                                    {{ $t("interfaces.kernel_iface_picker_help") }}
                                                </p>
                                            </div>
                                            <ExpandingSection
                                                v-if="newInterfaceType === 'TCPServerInterface'"
                                                class="glass-card p-0! overflow-hidden"
                                            >
                                                <template #title
                                                    ><span class="text-sm font-bold">{{
                                                        $t("interfaces.advanced")
                                                    }}</span></template
                                                >
                                                <template #content>
                                                    <div class="p-4 space-y-4">
                                                        <div class="flex flex-wrap items-center gap-4">
                                                            <div class="flex items-center gap-2">
                                                                <Toggle
                                                                    id="tcp-server-ipv6"
                                                                    v-model="newInterfacePreferIPV6"
                                                                />
                                                                <FormLabel
                                                                    for="tcp-server-ipv6"
                                                                    class="cursor-pointer mb-0! text-sm"
                                                                    >Prefer IPv6</FormLabel
                                                                >
                                                            </div>
                                                            <div class="flex items-center gap-2">
                                                                <Toggle
                                                                    id="tcp-server-i2p"
                                                                    v-model="newInterfaceI2PTunnelingEnabled"
                                                                />
                                                                <FormLabel
                                                                    for="tcp-server-i2p"
                                                                    class="cursor-pointer mb-0! text-sm"
                                                                    >I2P Tunneled</FormLabel
                                                                >
                                                            </div>
                                                        </div>
                                                    </div>
                                                </template>
                                            </ExpandingSection>
                                        </div>

                                        <!-- UDP Extras -->
                                        <div
                                            v-if="['UDPInterface', 'IodineUDPInterface'].includes(newInterfaceType)"
                                            class="grid grid-cols-2 gap-4"
                                        >
                                            <div>
                                                <FormLabel class="glass-label">Forward IP</FormLabel>
                                                <input
                                                    v-model="newInterfaceForwardIp"
                                                    type="text"
                                                    placeholder="255.255.255.255"
                                                    class="input-field"
                                                />
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">Forward Port</FormLabel>
                                                <input
                                                    v-model="newInterfaceForwardPort"
                                                    type="number"
                                                    placeholder="4242"
                                                    class="input-field"
                                                />
                                            </div>
                                        </div>

                                        <!-- Iodine DNS tunnel (UDP over iodine) -->
                                        <div v-if="newInterfaceType === 'IodineUDPInterface'" class="space-y-4">
                                            <div
                                                class="bg-sem-warning/15 dark:bg-sem-warning/15 p-3 rounded-2xl border border-sem-warning dark:border-sem-warning text-xs text-sem-warning dark:text-sem-warning space-y-1"
                                            >
                                                <div class="font-semibold">
                                                    {{ $t("interfaces.iodine_requirements_title") }}
                                                </div>
                                                <p>{{ $t("interfaces.iodine_requirements_body") }}</p>
                                            </div>
                                            <div class="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                                                    :class="
                                                        newInterfaceIodineRole === 'client'
                                                            ? 'bg-sem-warning/15 border-sem-success text-sem-success dark:text-sem-success'
                                                            : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                                                    "
                                                    @click="newInterfaceIodineRole = 'client'"
                                                >
                                                    {{ $t("interfaces.iodine_role_client") }}
                                                </button>
                                                <button
                                                    type="button"
                                                    class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                                                    :class="
                                                        newInterfaceIodineRole === 'server'
                                                            ? 'bg-sem-warning/15 border-sem-success text-sem-success dark:text-sem-success'
                                                            : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                                                    "
                                                    @click="newInterfaceIodineRole = 'server'"
                                                >
                                                    {{ $t("interfaces.iodine_role_server") }}
                                                </button>
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.iodine_domain")
                                                }}</FormLabel>
                                                <input
                                                    v-model="newInterfaceIodineDomain"
                                                    type="text"
                                                    placeholder="tunnel.example.com"
                                                    class="input-field"
                                                />
                                            </div>
                                            <p class="text-xs text-sem-fg-muted leading-relaxed font-mono">
                                                {{ iodineCommandHint }}
                                            </p>
                                        </div>

                                        <!-- I2P Interface -->
                                        <div v-if="newInterfaceType === 'I2PInterface'" class="space-y-4">
                                            <div
                                                class="bg-sem-warning/15 dark:bg-sem-warning/15 p-3 rounded-2xl border border-sem-warning dark:border-sem-warning text-xs text-sem-warning dark:text-sem-warning space-y-1"
                                            >
                                                <div class="font-semibold">
                                                    {{ $t("interfaces.i2p_requirements_title") }}
                                                </div>
                                                <p>{{ $t("interfaces.i2p_requirements_body") }}</p>
                                            </div>
                                            <div
                                                class="bg-sem-info/5 dark:bg-sem-info/15 p-3 rounded-2xl border border-sem-info dark:border-sem-info text-xs text-blue-800"
                                            >
                                                {{ $t("interfaces.i2p_sam_required") }}
                                            </div>
                                            <div
                                                v-if="!transportEnabled"
                                                class="bg-sem-danger/15 dark:bg-sem-danger/15 p-3 rounded-2xl border border-sem-danger dark:border-sem-danger text-xs text-sem-danger text-sem-danger"
                                            >
                                                {{ $t("interfaces.i2p_transport_required") }}
                                            </div>
                                            <div
                                                v-else-if="hasExistingI2PInterface && !isEditingInterface"
                                                class="bg-sem-danger/15 dark:bg-sem-danger/15 p-3 rounded-2xl border border-sem-danger dark:border-sem-danger text-xs text-sem-danger text-sem-danger"
                                            >
                                                {{ $t("interfaces.i2p_already_exists") }}
                                            </div>
                                            <div class="flex items-center gap-2">
                                                <Toggle id="i2p-connectable" v-model="newInterfaceConnectable" />
                                                <FormLabel for="i2p-connectable" class="cursor-pointer mb-0! text-sm">{{
                                                    $t("interfaces.i2p_connectable_label")
                                                }}</FormLabel>
                                            </div>
                                            <p class="text-xs text-sem-fg-muted">
                                                {{ $t("interfaces.i2p_connectable_hint") }}
                                            </p>
                                            <div
                                                v-if="newInterfaceConnectable"
                                                class="bg-sem-warning/15 dark:bg-sem-warning/15 p-3 rounded-2xl border border-sem-warning dark:border-sem-warning text-xs text-sem-warning dark:text-sem-warning"
                                            >
                                                {{ $t("interfaces.i2p_connectable_warning") }}
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.i2p_peers_label")
                                                }}</FormLabel>
                                                <div class="space-y-2">
                                                    <div
                                                        v-for="(peer, index) in I2PSettings.newInterfacePeers"
                                                        :key="index"
                                                        class="flex items-center gap-2"
                                                    >
                                                        <input
                                                            v-model="I2PSettings.newInterfacePeers[index]"
                                                            type="text"
                                                            :placeholder="$t('interfaces.i2p_peers_placeholder')"
                                                            class="input-field"
                                                        />
                                                        <button
                                                            type="button"
                                                            class="text-sem-danger hover:text-sem-danger p-1"
                                                            @click="removeI2PPeer(index)"
                                                        >
                                                            <MaterialDesignIcon
                                                                icon-name="trash-can-outline"
                                                                class="size-5"
                                                            />
                                                        </button>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        class="secondary-chip py-1! px-3! text-[10px]!"
                                                        @click="addI2PPeer('')"
                                                    >
                                                        <MaterialDesignIcon icon-name="plus" class="size-3" />
                                                        {{ $t("interfaces.i2p_peers_add") }}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        <!-- RNode / Hardware -->
                                        <div
                                            v-if="
                                                [
                                                    'RNodeInterface',
                                                    'RNodeIPInterface',
                                                    'SerialInterface',
                                                    'KISSInterface',
                                                    'AX25KISSInterface',
                                                ].includes(newInterfaceType)
                                            "
                                            class="space-y-4"
                                        >
                                            <div
                                                v-if="newInterfaceType === 'RNodeInterface'"
                                                class="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:gap-6"
                                            >
                                                <div class="flex items-center gap-2">
                                                    <Toggle
                                                        id="rnode-use-ip"
                                                        :model-value="newInterfaceRNodeUseIP"
                                                        @update:model-value="setRNodeTransportIp"
                                                    />
                                                    <FormLabel for="rnode-use-ip" class="cursor-pointer mb-0! text-sm"
                                                        >Connect over network (IP)</FormLabel
                                                    >
                                                </div>
                                                <div class="flex items-center gap-2">
                                                    <Toggle
                                                        id="rnode-use-ble"
                                                        :model-value="newInterfaceRNodeUseBle"
                                                        @update:model-value="onRNodeBleToggled"
                                                    />
                                                    <FormLabel
                                                        for="rnode-use-ble"
                                                        class="cursor-pointer mb-0! text-sm"
                                                        >{{ $t("interfaces.rnode_ble_toggle") }}</FormLabel
                                                    >
                                                </div>
                                                <div class="flex items-center gap-2">
                                                    <Toggle
                                                        id="rnode-use-bt"
                                                        :model-value="newInterfaceRNodeUseBt"
                                                        @update:model-value="onRNodeBtToggled"
                                                    />
                                                    <FormLabel
                                                        for="rnode-use-bt"
                                                        class="cursor-pointer mb-0! text-sm"
                                                        >{{ $t("interfaces.rnode_bt_toggle") }}</FormLabel
                                                    >
                                                </div>
                                            </div>

                                            <div
                                                v-if="newInterfaceRNodeUseIP || newInterfaceType === 'RNodeIPInterface'"
                                                class="space-y-2"
                                            >
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.rnode_ip_host_label")
                                                    }}</FormLabel>
                                                    <input
                                                        v-model="newInterfaceRNodeIPHost"
                                                        type="text"
                                                        placeholder="10.0.0.1"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <p class="text-xs text-sem-fg-muted leading-relaxed">
                                                    {{ $t("interfaces.rnode_tcp_port_fixed_hint") }}
                                                </p>
                                            </div>
                                            <div
                                                v-else-if="
                                                    newInterfaceType === 'RNodeInterface' && newInterfaceRNodeUseBle
                                                "
                                                class="space-y-2"
                                            >
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.rnode_ble_peer_label")
                                                }}</FormLabel>
                                                <input
                                                    v-model="newInterfaceRNodeBlePeer"
                                                    type="text"
                                                    :placeholder="$t('interfaces.rnode_ble_peer_placeholder')"
                                                    class="input-field font-mono text-sm"
                                                    autocapitalize="off"
                                                    autocomplete="off"
                                                    spellcheck="false"
                                                />
                                                <p class="text-[11px] leading-relaxed text-sem-fg-muted">
                                                    {{ $t("interfaces.rnode_ble_hint") }}
                                                </p>
                                            </div>
                                            <div
                                                v-else-if="
                                                    newInterfaceType === 'RNodeInterface' && newInterfaceRNodeUseBt
                                                "
                                                class="space-y-2"
                                            >
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.rnode_bt_peer_label")
                                                }}</FormLabel>
                                                <input
                                                    v-model="newInterfaceRNodeBtPeer"
                                                    type="text"
                                                    :placeholder="$t('interfaces.rnode_bt_peer_placeholder')"
                                                    class="input-field font-mono text-sm"
                                                    autocapitalize="off"
                                                    autocomplete="off"
                                                    spellcheck="false"
                                                />
                                                <p class="text-[11px] leading-relaxed text-sem-fg-muted">
                                                    {{ $t("interfaces.rnode_bt_hint") }}
                                                </p>
                                            </div>
                                            <div v-else>
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.serial_port_label")
                                                }}</FormLabel>
                                                <div class="relative">
                                                    <select
                                                        v-model="newInterfacePort"
                                                        class="input-field appearance-none pr-10"
                                                        @change="onSerialPortChange"
                                                    >
                                                        <option :value="null" disabled>
                                                            {{ $t("interfaces.serial_port_placeholder") }}
                                                        </option>
                                                        <option
                                                            v-if="serialPortMissingValue"
                                                            :value="serialPortMissingValue"
                                                        >
                                                            {{ serialPortMissingOptionLabel }}
                                                        </option>
                                                        <option
                                                            v-for="port in comports"
                                                            :key="port.device"
                                                            :value="port.device"
                                                        >
                                                            {{ serialPortOptionLabel(port) }}
                                                        </option>
                                                    </select>
                                                    <div
                                                        class="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-sem-fg-muted"
                                                    >
                                                        <MaterialDesignIcon icon-name="chevron-down" class="size-5" />
                                                    </div>
                                                </div>
                                                <p v-if="comportsLoading" class="mt-1 text-[11px] text-sem-fg-muted">
                                                    {{ $t("interfaces.comports_loading") }}
                                                </p>
                                                <p v-else-if="comportsError" class="mt-1 text-[11px] text-sem-danger">
                                                    {{ comportsError }}
                                                </p>
                                                <p
                                                    v-else-if="comportsLoaded && comports.length === 0"
                                                    class="mt-1 text-[11px] leading-relaxed text-sem-fg-muted"
                                                >
                                                    {{ serialPortsEmptyMessage }}
                                                </p>
                                                <div class="mt-2 flex justify-end">
                                                    <button
                                                        type="button"
                                                        class="text-[10px] uppercase font-bold text-sem-accent hover:text-sem-info tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
                                                        :disabled="comportsLoading"
                                                        @click="loadComports"
                                                    >
                                                        {{ $t("interfaces.serial_ports_refresh") }}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        <!-- RNode Radio Parameters -->
                                        <div
                                            v-if="['RNodeInterface', 'RNodeIPInterface'].includes(newInterfaceType)"
                                            class="space-y-4 pt-4 border-t border-sem-border"
                                        >
                                            <div>
                                                <FormLabel class="glass-label">Frequency (Hz)</FormLabel>
                                                <div class="flex items-center gap-2">
                                                    <div class="flex-1">
                                                        <input
                                                            v-model.number="RNodeGHzValue"
                                                            type="number"
                                                            min="0"
                                                            class="input-field text-center"
                                                        />
                                                        <div class="text-[10px] text-center text-sem-fg-muted mt-1">
                                                            GHz
                                                        </div>
                                                    </div>
                                                    <div class="flex-1">
                                                        <input
                                                            v-model.number="RNodeMHzValue"
                                                            type="number"
                                                            min="0"
                                                            class="input-field text-center"
                                                        />
                                                        <div class="text-[10px] text-center text-sem-fg-muted mt-1">
                                                            MHz
                                                        </div>
                                                    </div>
                                                    <div class="flex-1">
                                                        <input
                                                            v-model.number="RNodekHzValue"
                                                            type="number"
                                                            min="0"
                                                            class="input-field text-center"
                                                        />
                                                        <div class="text-[10px] text-center text-sem-fg-muted mt-1">
                                                            kHz
                                                        </div>
                                                    </div>
                                                </div>
                                                <div
                                                    v-if="formattedFrequency"
                                                    class="mt-2 text-center text-sm font-mono text-sem-accent font-bold"
                                                >
                                                    {{ formattedFrequency }}
                                                </div>
                                            </div>
                                            <div class="grid grid-cols-2 gap-4">
                                                <div>
                                                    <FormLabel class="glass-label">Bandwidth</FormLabel>
                                                    <select v-model="newInterfaceBandwidth" class="input-field">
                                                        <option
                                                            v-for="bw in RNodeInterfaceDefaults.bandwidths"
                                                            :key="bw"
                                                            :value="bw"
                                                        >
                                                            {{ bw / 1000 }} kHz
                                                        </option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">Power (dBm)</FormLabel>
                                                    <input
                                                        v-model.number="newInterfaceTxpower"
                                                        type="number"
                                                        :min="RNodeInterfaceDefaults.txpowerMin"
                                                        :max="RNodeInterfaceDefaults.txpowerMax"
                                                        step="1"
                                                        class="input-field"
                                                    />
                                                </div>
                                            </div>
                                            <div class="grid grid-cols-2 gap-4">
                                                <div>
                                                    <FormLabel class="glass-label">Spreading Factor</FormLabel>
                                                    <select v-model="newInterfaceSpreadingFactor" class="input-field">
                                                        <option
                                                            v-for="sf in RNodeInterfaceDefaults.spreadingfactors"
                                                            :key="sf"
                                                            :value="sf"
                                                        >
                                                            SF{{ sf }}
                                                        </option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">Coding Rate</FormLabel>
                                                    <select v-model="newInterfaceCodingRate" class="input-field">
                                                        <option
                                                            v-for="cr in RNodeInterfaceDefaults.codingrates"
                                                            :key="cr"
                                                            :value="cr"
                                                        >
                                                            4:{{ cr }}
                                                        </option>
                                                    </select>
                                                </div>
                                            </div>
                                            <ExpandingSection class="glass-card p-0! overflow-hidden">
                                                <template #title
                                                    ><span class="text-sm font-bold">{{
                                                        $t("interfaces.advanced")
                                                    }}</span></template
                                                >
                                                <template #content>
                                                    <div class="p-4 space-y-4">
                                                        <div class="flex items-center gap-2">
                                                            <Toggle
                                                                id="rnode-flow-control"
                                                                v-model="newInterfaceFlowControl"
                                                            />
                                                            <FormLabel
                                                                for="rnode-flow-control"
                                                                class="cursor-pointer mb-0! text-sm"
                                                                >Hardware flow control</FormLabel
                                                            >
                                                        </div>
                                                        <div class="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Station ID Callsign</FormLabel
                                                                >
                                                                <input
                                                                    v-model="newInterfaceIDCallsign"
                                                                    type="text"
                                                                    placeholder="e.g. NOCALL"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label">ID Interval</FormLabel>
                                                                <DurationInput
                                                                    v-model="newInterfaceIDInterval"
                                                                    placeholder="10 minutes"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div class="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Airtime Limit Long (%)</FormLabel
                                                                >
                                                                <input
                                                                    v-model="newInterfaceAirtimeLimitLong"
                                                                    type="number"
                                                                    min="0"
                                                                    max="100"
                                                                    step="0.1"
                                                                    placeholder="optional"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Airtime Limit Short (%)</FormLabel
                                                                >
                                                                <input
                                                                    v-model="newInterfaceAirtimeLimitShort"
                                                                    type="number"
                                                                    min="0"
                                                                    max="100"
                                                                    step="0.1"
                                                                    placeholder="optional"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </template>
                                            </ExpandingSection>
                                        </div>

                                        <!-- Serial port settings (Serial/KISS/AX25KISS) -->
                                        <div
                                            v-if="
                                                ['SerialInterface', 'KISSInterface', 'AX25KISSInterface'].includes(
                                                    newInterfaceType
                                                )
                                            "
                                            class="space-y-4 pt-4 border-t border-sem-border"
                                        >
                                            <div class="grid grid-cols-2 gap-4">
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.serial_baud_rate_label")
                                                    }}</FormLabel>
                                                    <input
                                                        v-model="newInterfaceSpeed"
                                                        type="number"
                                                        min="0"
                                                        placeholder="9600"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.serial_data_bits_label")
                                                    }}</FormLabel>
                                                    <select v-model="newInterfaceDatabits" class="input-field">
                                                        <option :value="null">
                                                            {{ $t("interfaces.serial_databits_default_option") }}
                                                        </option>
                                                        <option :value="5">5</option>
                                                        <option :value="6">6</option>
                                                        <option :value="7">7</option>
                                                        <option :value="8">8</option>
                                                    </select>
                                                </div>
                                            </div>
                                            <div class="grid grid-cols-2 gap-4">
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.serial_parity_label")
                                                    }}</FormLabel>
                                                    <select v-model="newInterfaceParity" class="input-field">
                                                        <option :value="null">
                                                            {{ $t("interfaces.serial_parity_default_option") }}
                                                        </option>
                                                        <option value="N">
                                                            {{ $t("interfaces.serial_parity_none_option") }}
                                                        </option>
                                                        <option value="E">
                                                            {{ $t("interfaces.serial_parity_even_option") }}
                                                        </option>
                                                        <option value="O">
                                                            {{ $t("interfaces.serial_parity_odd_option") }}
                                                        </option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.serial_stop_bits_label")
                                                    }}</FormLabel>
                                                    <select v-model="newInterfaceStopbits" class="input-field">
                                                        <option :value="null">
                                                            {{ $t("interfaces.serial_stopbits_default_option") }}
                                                        </option>
                                                        <option :value="1">1</option>
                                                        <option :value="2">2</option>
                                                    </select>
                                                </div>
                                            </div>
                                        </div>

                                        <!-- KISS framing parameters (KISS/AX25KISS) -->
                                        <div
                                            v-if="['KISSInterface', 'AX25KISSInterface'].includes(newInterfaceType)"
                                            class="space-y-4 pt-4 border-t border-sem-border"
                                        >
                                            <ExpandingSection class="glass-card p-0! overflow-hidden">
                                                <template #title
                                                    ><span class="text-sm font-bold">{{
                                                        $t("interfaces.advanced")
                                                    }}</span></template
                                                >
                                                <template #content>
                                                    <div class="p-4 space-y-4">
                                                        <div class="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <FormLabel class="glass-label">Preamble (ms)</FormLabel>
                                                                <input
                                                                    v-model="newInterfacePreamble"
                                                                    type="number"
                                                                    min="0"
                                                                    placeholder="350"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label">TX Tail (ms)</FormLabel>
                                                                <input
                                                                    v-model="newInterfaceTXTail"
                                                                    type="number"
                                                                    min="0"
                                                                    placeholder="20"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Persistence (0-255)</FormLabel
                                                                >
                                                                <input
                                                                    v-model="newInterfacePersistence"
                                                                    type="number"
                                                                    min="0"
                                                                    max="255"
                                                                    placeholder="64"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Slot Time (ms)</FormLabel
                                                                >
                                                                <input
                                                                    v-model="newInterfaceSlotTime"
                                                                    type="number"
                                                                    min="0"
                                                                    placeholder="20"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div class="flex items-center gap-2">
                                                            <Toggle
                                                                id="kiss-flow-control"
                                                                v-model="newInterfaceFlowControl"
                                                            />
                                                            <FormLabel
                                                                for="kiss-flow-control"
                                                                class="cursor-pointer mb-0! text-sm"
                                                                >Hardware flow control</FormLabel
                                                            >
                                                        </div>
                                                        <div class="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Beacon Callsign</FormLabel
                                                                >
                                                                <input
                                                                    v-model="newInterfaceIDCallsign"
                                                                    type="text"
                                                                    placeholder="optional"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Beacon Interval</FormLabel
                                                                >
                                                                <DurationInput
                                                                    v-model="newInterfaceIDInterval"
                                                                    placeholder="optional"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </template>
                                            </ExpandingSection>
                                        </div>

                                        <!-- AX.25 KISS extras -->
                                        <div
                                            v-if="newInterfaceType === 'AX25KISSInterface'"
                                            class="space-y-4 pt-4 border-t border-sem-border"
                                        >
                                            <div class="grid grid-cols-2 gap-4">
                                                <div>
                                                    <FormLabel class="glass-label">AX.25 Callsign</FormLabel>
                                                    <input
                                                        v-model="newInterfaceCallsign"
                                                        type="text"
                                                        placeholder="e.g. NOCALL"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">SSID (0-15)</FormLabel>
                                                    <input
                                                        v-model="newInterfaceSSID"
                                                        type="number"
                                                        min="0"
                                                        max="15"
                                                        placeholder="0"
                                                        class="input-field"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <!-- AutoInterface -->
                                        <div v-if="newInterfaceType === 'AutoInterface'" class="space-y-4">
                                            <div
                                                class="bg-pink-50/50 dark:bg-pink-900/10 p-3 rounded-2xl border border-pink-100 dark:border-pink-900/20 text-xs text-pink-800 text-sem-info"
                                            >
                                                ⓘ Auto Interface auto-discovers peers on connected networks via IPv6
                                                multicast.
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">Group ID (optional)</FormLabel>
                                                <input
                                                    v-model="newInterfaceGroupID"
                                                    type="text"
                                                    placeholder="reticulum"
                                                    class="input-field"
                                                />
                                                <p class="text-[10px] text-sem-fg-muted mt-1">
                                                    Only peers sharing the same group_id will discover each other.
                                                </p>
                                            </div>
                                            <ExpandingSection class="glass-card p-0! overflow-hidden">
                                                <template #title
                                                    ><span class="text-sm font-bold">{{
                                                        $t("interfaces.advanced")
                                                    }}</span></template
                                                >
                                                <template #content>
                                                    <div class="p-4 space-y-4">
                                                        <div class="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Discovery Scope</FormLabel
                                                                >
                                                                <select
                                                                    v-model="newInterfaceDiscoveryScope"
                                                                    class="input-field"
                                                                >
                                                                    <option :value="null">Default (link)</option>
                                                                    <option value="link">Link (local segment)</option>
                                                                    <option value="admin">Administrative</option>
                                                                    <option value="site">Site</option>
                                                                    <option value="organisation">Organisation</option>
                                                                    <option value="global">Global</option>
                                                                </select>
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Multicast Address Type</FormLabel
                                                                >
                                                                <select
                                                                    v-model="newInterfaceMulticastAddressType"
                                                                    class="input-field"
                                                                >
                                                                    <option :value="null">Default (temporary)</option>
                                                                    <option value="temporary">Temporary</option>
                                                                    <option value="permanent">Permanent</option>
                                                                </select>
                                                            </div>
                                                        </div>
                                                        <div class="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <FormLabel class="glass-label"
                                                                    >Discovery Port</FormLabel
                                                                >
                                                                <input
                                                                    v-model="newInterfaceDiscoveryPort"
                                                                    type="number"
                                                                    min="1"
                                                                    max="65535"
                                                                    placeholder="29716"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label">Data Port</FormLabel>
                                                                <input
                                                                    v-model="newInterfaceDataPort"
                                                                    type="number"
                                                                    min="1"
                                                                    max="65535"
                                                                    placeholder="42671"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <FormLabel class="glass-label"
                                                                >Allowed Devices (comma separated)</FormLabel
                                                            >
                                                            <input
                                                                v-model="newInterfaceDevices"
                                                                type="text"
                                                                placeholder="e.g. eth0, wlan0"
                                                                class="input-field"
                                                            />
                                                            <div
                                                                v-if="
                                                                    hostKernelInterfacesLoading ||
                                                                    hostKernelInterfaces.length ||
                                                                    hostKernelInterfacesUnavailable
                                                                "
                                                                class="mt-1.5 space-y-1"
                                                            >
                                                                <p class="text-[10px] text-sem-fg-muted">
                                                                    {{ $t("interfaces.auto_iface_ifname_chips_hint") }}
                                                                </p>
                                                                <div
                                                                    v-if="hostKernelInterfacesLoading"
                                                                    class="text-[10px] text-sem-fg-muted"
                                                                >
                                                                    {{ $t("interfaces.kernel_iface_loading") }}
                                                                </div>
                                                                <div
                                                                    v-else
                                                                    class="flex flex-wrap gap-1 max-h-20 overflow-y-auto"
                                                                >
                                                                    <button
                                                                        v-for="iface in hostKernelInterfaces"
                                                                        :key="'auto-allow-' + iface.name"
                                                                        type="button"
                                                                        class="max-w-full truncate px-1.5 py-0.5 text-[10px] rounded border font-mono transition-colors"
                                                                        :class="
                                                                            autoInterfaceChipActive(
                                                                                'newInterfaceDevices',
                                                                                iface.name
                                                                            )
                                                                                ? 'border-sem-info bg-sem-info/10 text-sem-info dark:border-sem-accent dark:bg-sem-info/15'
                                                                                : 'border-sem-border bg-sem-surface text-sem-fg hover:border-sem-info  dark:bg-sem-surface text-sem-fg dark:hover:border-sem-accent'
                                                                        "
                                                                        @click="
                                                                            toggleAutoInterfaceCommaToken(
                                                                                'newInterfaceDevices',
                                                                                iface.name
                                                                            )
                                                                        "
                                                                    >
                                                                        {{ iface.name }}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <FormLabel class="glass-label"
                                                                >Ignored Devices (comma separated)</FormLabel
                                                            >
                                                            <input
                                                                v-model="newInterfaceIgnoredDevices"
                                                                type="text"
                                                                placeholder="e.g. tun0, docker0"
                                                                class="input-field"
                                                            />
                                                            <div
                                                                v-if="
                                                                    hostKernelInterfacesLoading ||
                                                                    hostKernelInterfaces.length ||
                                                                    hostKernelInterfacesUnavailable
                                                                "
                                                                class="mt-1.5 space-y-1"
                                                            >
                                                                <p class="text-[10px] text-sem-fg-muted">
                                                                    {{ $t("interfaces.auto_iface_ifname_chips_hint") }}
                                                                </p>
                                                                <div
                                                                    v-if="hostKernelInterfacesLoading"
                                                                    class="text-[10px] text-sem-fg-muted"
                                                                >
                                                                    {{ $t("interfaces.kernel_iface_loading") }}
                                                                </div>
                                                                <div
                                                                    v-else
                                                                    class="flex flex-wrap gap-1 max-h-20 overflow-y-auto"
                                                                >
                                                                    <button
                                                                        v-for="iface in hostKernelInterfaces"
                                                                        :key="'auto-ignore-' + iface.name"
                                                                        type="button"
                                                                        class="max-w-full truncate px-1.5 py-0.5 text-[10px] rounded border font-mono transition-colors"
                                                                        :class="
                                                                            autoInterfaceChipActive(
                                                                                'newInterfaceIgnoredDevices',
                                                                                iface.name
                                                                            )
                                                                                ? 'border-sem-warning bg-sem-warning/15 text-sem-warning dark:border-sem-warning dark:bg-sem-warning/15 dark:text-sem-warning'
                                                                                : 'border-sem-border bg-sem-surface text-sem-fg hover:border-sem-warning  dark:bg-sem-surface text-sem-fg dark:hover:border-sem-warning'
                                                                        "
                                                                        @click="
                                                                            toggleAutoInterfaceCommaToken(
                                                                                'newInterfaceIgnoredDevices',
                                                                                iface.name
                                                                            )
                                                                        "
                                                                    >
                                                                        {{ iface.name }}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <FormLabel class="glass-label"
                                                                >Configured Bitrate</FormLabel
                                                            >
                                                            <BitrateInput
                                                                v-model="newInterfaceConfiguredBitrate"
                                                                placeholder="optional override"
                                                            />
                                                        </div>
                                                    </div>
                                                </template>
                                            </ExpandingSection>
                                        </div>

                                        <!-- Pipe Interface -->
                                        <div v-if="newInterfaceType === 'PipeInterface'" class="space-y-4">
                                            <div
                                                class="bg-sem-surface-muted/50 bg-sem-surface p-3 rounded-2xl border border-sem-border text-xs text-sem-fg-muted"
                                            >
                                                ⓘ Interface with external programs via stdin/stdout.
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">Command</FormLabel>
                                                <input
                                                    v-model="newInterfaceCommand"
                                                    type="text"
                                                    placeholder="e.g. netcat -l 5757"
                                                    class="input-field"
                                                />
                                            </div>
                                            <ExpandingSection class="glass-card p-0! overflow-hidden">
                                                <template #title
                                                    ><span class="text-sm font-bold">{{
                                                        $t("interfaces.advanced")
                                                    }}</span></template
                                                >
                                                <template #content>
                                                    <div class="p-4 space-y-4">
                                                        <div>
                                                            <FormLabel class="glass-label">Respawn Delay</FormLabel>
                                                            <DurationInput
                                                                v-model="newInterfaceRespawnDelay"
                                                                placeholder="5 seconds"
                                                            />
                                                        </div>
                                                    </div>
                                                </template>
                                            </ExpandingSection>
                                        </div>

                                        <!-- HTTP tunnel (bundled RNS-over-HTTP) -->
                                        <div v-if="newInterfaceType === 'HTTPInterface'" class="space-y-4">
                                            <p class="text-xs text-sem-fg-muted leading-relaxed">
                                                {{ $t("interfaces.http_tunnel_intro") }}
                                            </p>
                                            <div class="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                                                    :class="
                                                        newInterfaceHttpTunnelMode === 'client'
                                                            ? 'bg-sem-warning/15 border-sem-success text-sem-success dark:text-sem-success'
                                                            : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                                                    "
                                                    @click="newInterfaceHttpTunnelMode = 'client'"
                                                >
                                                    {{ $t("interfaces.http_tunnel_mode_client") }}
                                                </button>
                                                <button
                                                    type="button"
                                                    class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                                                    :class="
                                                        newInterfaceHttpTunnelMode === 'server'
                                                            ? 'bg-sem-warning/15 border-sem-success text-sem-success dark:text-sem-success'
                                                            : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                                                    "
                                                    @click="newInterfaceHttpTunnelMode = 'server'"
                                                >
                                                    {{ $t("interfaces.http_tunnel_mode_server") }}
                                                </button>
                                            </div>
                                            <div v-if="newInterfaceHttpTunnelMode === 'client'" class="space-y-4">
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.http_tunnel_server_url")
                                                    }}</FormLabel>
                                                    <input
                                                        v-model="newInterfaceHttpServerUrl"
                                                        type="url"
                                                        placeholder="https://example.com:8080/"
                                                        class="input-field"
                                                        autocomplete="off"
                                                        spellcheck="false"
                                                    />
                                                </div>
                                            </div>
                                            <div v-else class="space-y-4">
                                                <div class="grid grid-cols-2 gap-4">
                                                    <div>
                                                        <FormLabel class="glass-label">{{
                                                            $t("interfaces.http_tunnel_listen_host")
                                                        }}</FormLabel>
                                                        <input
                                                            v-model="newInterfaceHttpListenHost"
                                                            type="text"
                                                            placeholder="0.0.0.0"
                                                            class="input-field"
                                                        />
                                                    </div>
                                                    <div>
                                                        <FormLabel class="glass-label">{{
                                                            $t("interfaces.http_tunnel_listen_port")
                                                        }}</FormLabel>
                                                        <input
                                                            v-model="newInterfaceHttpListenPort"
                                                            type="number"
                                                            min="1"
                                                            max="65535"
                                                            placeholder="8080"
                                                            class="input-field"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                            <ExpandingSection class="glass-card p-0! overflow-hidden">
                                                <template #title
                                                    ><span class="text-sm font-bold">{{
                                                        $t("interfaces.advanced")
                                                    }}</span></template
                                                >
                                                <template #content>
                                                    <div class="p-4 space-y-4">
                                                        <div v-if="newInterfaceHttpTunnelMode === 'client'">
                                                            <FormLabel class="glass-label">{{
                                                                $t("interfaces.http_tunnel_poll_interval")
                                                            }}</FormLabel>
                                                            <DurationInput
                                                                v-model="newInterfaceHttpPollInterval"
                                                                placeholder="0.1 seconds"
                                                            />
                                                        </div>
                                                        <div v-else class="flex items-center justify-between gap-4">
                                                            <div class="min-w-0">
                                                                <FormLabel class="glass-label mb-0!">{{
                                                                    $t("interfaces.http_tunnel_check_user_agent")
                                                                }}</FormLabel>
                                                                <p class="text-xs text-sem-fg-muted mt-1">
                                                                    {{
                                                                        $t(
                                                                            "interfaces.http_tunnel_check_user_agent_hint"
                                                                        )
                                                                    }}
                                                                </p>
                                                            </div>
                                                            <Toggle v-model="newInterfaceHttpCheckUserAgent" />
                                                        </div>
                                                        <div class="grid grid-cols-2 gap-4">
                                                            <div>
                                                                <FormLabel class="glass-label">{{
                                                                    $t("interfaces.http_tunnel_http_version")
                                                                }}</FormLabel>
                                                                <select
                                                                    v-model="newInterfaceHttpVersion"
                                                                    class="input-field"
                                                                >
                                                                    <option :value="1">HTTP/1.1</option>
                                                                    <option :value="2">HTTP/2</option>
                                                                    <option :value="3">HTTP/3</option>
                                                                </select>
                                                                <p class="mt-1 text-xs text-sem-fg-muted">
                                                                    {{ $t("interfaces.http_tunnel_http_version_hint") }}
                                                                </p>
                                                            </div>
                                                            <div>
                                                                <FormLabel class="glass-label">{{
                                                                    $t("interfaces.http_tunnel_mtu")
                                                                }}</FormLabel>
                                                                <input
                                                                    v-model="newInterfaceHttpMtu"
                                                                    type="number"
                                                                    min="128"
                                                                    placeholder="4096"
                                                                    class="input-field"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <FormLabel class="glass-label">{{
                                                                $t("interfaces.http_tunnel_user_agent")
                                                            }}</FormLabel>
                                                            <input
                                                                v-model="newInterfaceHttpUserAgent"
                                                                type="text"
                                                                placeholder="RNS-HTTP-Tunnel/1.0"
                                                                class="input-field"
                                                                autocomplete="off"
                                                                spellcheck="false"
                                                            />
                                                        </div>
                                                        <div
                                                            v-if="newInterfaceHttpVersion >= 2"
                                                            class="space-y-4 rounded-2xl border border-sem-border p-3"
                                                        >
                                                            <p class="text-xs text-sem-fg-muted">
                                                                {{ $t("interfaces.http_tunnel_tls_hint") }}
                                                            </p>
                                                            <div
                                                                v-if="newInterfaceHttpTunnelMode === 'server'"
                                                                class="grid grid-cols-1 gap-3"
                                                            >
                                                                <div>
                                                                    <FormLabel class="glass-label"
                                                                        >tls_certfile</FormLabel
                                                                    >
                                                                    <input
                                                                        v-model="newInterfaceHttpTlsCertfile"
                                                                        type="text"
                                                                        placeholder="/path/to/cert.pem"
                                                                        class="input-field font-mono text-xs"
                                                                        autocomplete="off"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <FormLabel class="glass-label"
                                                                        >tls_keyfile</FormLabel
                                                                    >
                                                                    <input
                                                                        v-model="newInterfaceHttpTlsKeyfile"
                                                                        type="text"
                                                                        placeholder="/path/to/key.pem"
                                                                        class="input-field font-mono text-xs"
                                                                        autocomplete="off"
                                                                    />
                                                                </div>
                                                            </div>
                                                            <div
                                                                v-if="newInterfaceHttpTunnelMode === 'client'"
                                                                class="flex items-center justify-between gap-4"
                                                            >
                                                                <FormLabel class="glass-label mb-0!">{{
                                                                    $t("interfaces.http_tunnel_tls_verify")
                                                                }}</FormLabel>
                                                                <Toggle v-model="newInterfaceHttpTlsVerify" />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </template>
                                            </ExpandingSection>

                                            <BundledDocsHint
                                                hint-i18n-key="interfaces.http_tunnel_docs_hint"
                                                link-i18n-key="interfaces.http_tunnel_docs_link"
                                                :docs-rel-path="docsReticulumInterfacesOverview"
                                                paragraph-class="text-xs text-sem-fg-muted"
                                            />
                                        </div>

                                        <!-- LocalInterface: IPC path used internally by RNS. Optional external module -->
                                        <div v-if="newInterfaceType === 'LocalInterface'" class="space-y-4">
                                            <div class="text-sm text-sem-fg leading-snug">
                                                {{ $t("interfaces.loopback_local_title") }}
                                            </div>
                                            <p class="text-xs text-sem-fg-muted leading-relaxed">
                                                {{ $t("interfaces.loopback_local_body") }}
                                            </p>
                                            <BundledDocsHint
                                                hint-i18n-key="interfaces.loopback_local_docs_hint"
                                                link-i18n-key="interfaces.loopback_local_docs_link"
                                                :docs-rel-path="docsReticulumInterfacesOverview"
                                                paragraph-class="text-xs text-sem-fg-muted"
                                            />
                                        </div>

                                        <!-- WiFi Aware (NAN) - Android only, bundled AwareInterface module -->
                                        <div v-if="newInterfaceType === 'AwareInterface'" class="space-y-4">
                                            <p class="text-xs text-sem-fg-muted leading-relaxed">
                                                {{ $t("tools.nearby.aware_description") }}
                                            </p>
                                            <div
                                                v-if="awareNeedsPermission"
                                                class="rounded-xl border border-sem-warning dark:border-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 p-3 space-y-2"
                                            >
                                                <p
                                                    class="text-xs text-sem-warning dark:text-amber-200/90 leading-relaxed"
                                                >
                                                    {{ $t("interfaces.aware_permission_banner") }}
                                                </p>
                                                <button
                                                    type="button"
                                                    class="secondary-chip py-1.5! px-3! text-[10px]!"
                                                    :disabled="awarePermissionRequesting"
                                                    @click="requestAwarePermission"
                                                >
                                                    {{ $t("interfaces.aware_permission_grant") }}
                                                </button>
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.aware_role_label")
                                                }}</FormLabel>
                                                <div class="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                                                        :class="
                                                            newInterfaceAwareMode === 'subscribe'
                                                                ? 'bg-lime-500/10 border-lime-500 text-lime-700 dark:text-lime-300'
                                                                : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                                                        "
                                                        @click="newInterfaceAwareMode = 'subscribe'"
                                                    >
                                                        {{ $t("tools.nearby.aware_subscribe") }}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                                                        :class="
                                                            newInterfaceAwareMode === 'publish'
                                                                ? 'bg-lime-500/10 border-lime-500 text-lime-700 dark:text-lime-300'
                                                                : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                                                        "
                                                        @click="newInterfaceAwareMode = 'publish'"
                                                    >
                                                        {{ $t("tools.nearby.aware_publish") }}
                                                    </button>
                                                </div>
                                                <p class="text-xs text-sem-fg-muted mt-1.5 leading-relaxed">
                                                    {{ $t("tools.nearby.aware_hint") }}
                                                </p>
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.aware_max_peers")
                                                }}</FormLabel>
                                                <input
                                                    v-model="newInterfaceAwarePeers"
                                                    type="number"
                                                    min="1"
                                                    max="8"
                                                    placeholder="4"
                                                    class="input-field"
                                                />
                                                <p class="text-xs text-sem-fg-muted mt-1.5 leading-relaxed">
                                                    {{ $t("interfaces.aware_max_peers_hint") }}
                                                </p>
                                            </div>
                                        </div>

                                        <!-- External interface module (TypeName.py under Reticulum interfacepath) -->
                                        <div v-if="newInterfaceType === '__external__'" class="space-y-4">
                                            <p class="text-xs text-sem-fg-muted leading-relaxed">
                                                {{ $t("interfaces.custom_external_intro") }}
                                            </p>
                                            <div
                                                class="rounded-xl border border-sem-warning dark:border-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 p-3 space-y-2"
                                            >
                                                <p
                                                    class="text-xs text-sem-warning dark:text-amber-200/90 leading-relaxed"
                                                >
                                                    {{ $t("interfaces.custom_external_install_intro") }}
                                                </p>
                                                <p
                                                    v-if="interfaceModulesPath"
                                                    class="text-[10px] font-mono text-amber-800/80 dark:text-amber-200/70 break-all"
                                                >
                                                    {{ $t("interfaces.custom_external_interfacepath_label") }}:
                                                    {{ interfaceModulesPath }}
                                                </p>
                                                <div class="flex flex-wrap items-center gap-2">
                                                    <input
                                                        ref="interface-module-file-input"
                                                        type="file"
                                                        accept=".py,text/x-python,text/plain"
                                                        class="hidden"
                                                        @change="onInterfaceModuleFileSelected"
                                                    />
                                                    <button
                                                        type="button"
                                                        class="secondary-chip py-1.5! px-3! text-[10px]!"
                                                        :disabled="interfaceModuleBusy"
                                                        @click="pickInterfaceModuleFile"
                                                    >
                                                        {{ $t("interfaces.custom_external_install_button") }}
                                                    </button>
                                                    <label
                                                        class="flex items-center gap-1.5 text-[10px] text-sem-fg-muted"
                                                    >
                                                        <input
                                                            v-model="interfaceModuleOverwrite"
                                                            type="checkbox"
                                                            class="rounded-sm"
                                                        />
                                                        {{ $t("interfaces.custom_external_install_overwrite") }}
                                                    </label>
                                                </div>
                                                <ul
                                                    v-if="installedInterfaceModules.length"
                                                    class="text-[10px] font-mono text-sem-fg-muted space-y-1"
                                                >
                                                    <li
                                                        v-for="mod in installedInterfaceModules"
                                                        :key="mod.filename"
                                                        class="flex items-center justify-between gap-2"
                                                    >
                                                        <button
                                                            type="button"
                                                            class="text-left hover:underline"
                                                            @click="customExternalTypeName = mod.type"
                                                        >
                                                            {{ mod.filename }}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            class="text-sem-danger hover:text-sem-danger shrink-0"
                                                            :disabled="interfaceModuleBusy"
                                                            :title="$t('interfaces.custom_external_module_delete')"
                                                            @click="deleteInstalledInterfaceModule(mod.type)"
                                                        >
                                                            {{ $t("interfaces.custom_external_module_delete") }}
                                                        </button>
                                                    </li>
                                                </ul>
                                                <p v-else class="text-[10px] text-sem-fg-muted">
                                                    {{ $t("interfaces.custom_external_modules_empty") }}
                                                </p>
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.custom_external_type_label")
                                                }}</FormLabel>
                                                <input
                                                    v-model="customExternalTypeName"
                                                    type="text"
                                                    class="input-field font-mono text-xs"
                                                    :placeholder="$t('interfaces.custom_external_type_placeholder')"
                                                    autocomplete="off"
                                                    spellcheck="false"
                                                />
                                            </div>
                                            <div>
                                                <FormLabel class="glass-label">{{
                                                    $t("interfaces.custom_external_json_label")
                                                }}</FormLabel>
                                                <textarea
                                                    v-model="customExternalOptionsJson"
                                                    rows="10"
                                                    class="input-field font-mono text-xs min-h-[10rem]"
                                                    :placeholder="$t('interfaces.custom_external_json_placeholder')"
                                                ></textarea>
                                            </div>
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

                            <!-- Advanced Sections -->
                            <div class="space-y-4 pt-4">
                                <!-- RNode Advanced Tools -->
                                <ExpandingSection
                                    v-if="['RNodeInterface', 'RNodeIPInterface'].includes(newInterfaceType)"
                                    class="glass-card p-0! overflow-hidden"
                                >
                                    <template #title
                                        ><span class="text-sm font-bold">Calculated Parameters</span></template
                                    >
                                    <template #content>
                                        <div class="p-6 space-y-6">
                                            <div>
                                                <FormLabel class="glass-label">Antenna Gain (dBi)</FormLabel>
                                                <input
                                                    v-model.number="RNodeInterfaceLoRaParameters.antennaGain"
                                                    type="number"
                                                    class="input-field"
                                                />
                                            </div>
                                            <div class="grid grid-cols-3 gap-3">
                                                <div
                                                    class="bg-sem-info/5 p-3 rounded-2xl border border-blue-500/10 text-center"
                                                >
                                                    <div class="text-[10px] uppercase font-bold text-sem-accent mb-1">
                                                        Sensitivity
                                                    </div>
                                                    <div class="text-lg font-mono font-bold">
                                                        {{ RNodeInterfaceLoRaParameters.sensitivity ?? "???" }}
                                                    </div>
                                                </div>
                                                <div
                                                    class="bg-sem-info/5 p-3 rounded-2xl border border-blue-500/10 text-center"
                                                >
                                                    <div class="text-[10px] uppercase font-bold text-sem-accent mb-1">
                                                        Data Rate
                                                    </div>
                                                    <div class="text-lg font-mono font-bold">
                                                        {{ RNodeInterfaceLoRaParameters.dataRate ?? "???" }}
                                                    </div>
                                                </div>
                                                <div
                                                    class="bg-sem-info/5 p-3 rounded-2xl border border-blue-500/10 text-center"
                                                >
                                                    <div class="text-[10px] uppercase font-bold text-sem-accent mb-1">
                                                        Link Budget
                                                    </div>
                                                    <div class="text-lg font-mono font-bold">
                                                        {{ RNodeInterfaceLoRaParameters.linkBudget ?? "???" }}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </template>
                                </ExpandingSection>

                                <!-- Interface Discovery Settings -->
                                <AddInterfaceDiscoveryPanel :discovery="discovery" @patch="applyDiscoveryPatch" />

                                <!-- Global Discovery Settings -->
                                <ExpandingSection class="glass-card p-0! overflow-hidden">
                                    <template #title
                                        ><span class="text-sm font-bold">Discovery Listener (Peer)</span></template
                                    >
                                    <template #content>
                                        <div class="p-6 space-y-6">
                                            <div class="flex items-center justify-between">
                                                <div class="max-w-md">
                                                    <FormLabel class="glass-label mb-0!"
                                                        >Enable Discovery Listener</FormLabel
                                                    >
                                                    <p class="text-xs text-sem-fg-muted">
                                                        Listen for announced interfaces and optionally auto-connect.
                                                    </p>
                                                </div>
                                                <Toggle v-model="reticulumDiscovery.discover_interfaces" />
                                            </div>
                                            <div
                                                class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2"
                                            >
                                                <div class="max-w-xl min-w-0">
                                                    <FormLabel class="glass-label mb-0! text-sm">{{
                                                        $t("interfaces.discovery_default_bootstrap_only")
                                                    }}</FormLabel>
                                                    <BundledDocsHint paragraph-class="text-xs text-sem-fg-muted" />
                                                </div>
                                                <Toggle v-model="reticulumDiscovery.default_bootstrap_only" />
                                            </div>
                                            <div
                                                v-if="reticulumDiscovery.discover_interfaces"
                                                class="space-y-4 pt-4 border-t border-sem-border animate-in fade-in slide-in-from-top-2"
                                            >
                                                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <input
                                                        v-model="reticulumDiscovery.interface_discovery_whitelist"
                                                        type="text"
                                                        placeholder="Whitelist (names, hosts, IDs)"
                                                        class="input-field"
                                                    />
                                                    <input
                                                        v-model="reticulumDiscovery.interface_discovery_blacklist"
                                                        type="text"
                                                        placeholder="Blacklist (names, hosts, IDs)"
                                                        class="input-field"
                                                    />
                                                </div>
                                                <div class="flex justify-end">
                                                    <button
                                                        type="button"
                                                        class="primary-chip text-[10px]!"
                                                        :disabled="savingDiscovery"
                                                        @click="saveReticulumDiscoveryConfig"
                                                    >
                                                        <MaterialDesignIcon icon-name="content-save" class="size-3" />
                                                        Save Listener Prefs
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </template>
                                </ExpandingSection>

                                <!-- Shared Advanced Settings -->
                                <ExpandingSection class="glass-card p-0! overflow-hidden">
                                    <template #title
                                        ><span class="text-sm font-bold">{{
                                            $t("interfaces.advanced_section_title")
                                        }}</span></template
                                    >
                                    <template #content>
                                        <div class="p-6 space-y-6">
                                            <div class="grid grid-cols-2 gap-4">
                                                <div
                                                    v-if="
                                                        !['HTTPInterface', 'AwareInterface'].includes(newInterfaceType)
                                                    "
                                                >
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.interface_mode_label")
                                                    }}</FormLabel>
                                                    <select v-model="sharedInterfaceSettings.mode" class="input-field">
                                                        <option :value="undefined">
                                                            {{ $t("interfaces.mode_default_full") }}
                                                        </option>
                                                        <option value="full">{{ $t("interfaces.mode_full") }}</option>
                                                        <option value="gateway">
                                                            {{ $t("interfaces.mode_gateway") }}
                                                        </option>
                                                        <option value="access_point">
                                                            {{ $t("interfaces.mode_access_point") }}
                                                        </option>
                                                        <option value="roaming">
                                                            {{ $t("interfaces.mode_roaming") }}
                                                        </option>
                                                        <option value="boundary">
                                                            {{ $t("interfaces.mode_boundary") }}
                                                        </option>
                                                        <option value="internal">
                                                            {{ $t("interfaces.mode_internal") }}
                                                        </option>
                                                    </select>
                                                    <p class="text-xs text-sem-fg-muted mt-1">
                                                        {{ $t("interfaces.mode_hint") }}
                                                    </p>
                                                </div>
                                                <div
                                                    v-else-if="newInterfaceType === 'HTTPInterface'"
                                                    class="col-span-2"
                                                >
                                                    <p class="text-xs text-sem-fg-muted">
                                                        {{ $t("interfaces.http_tunnel_mode_note") }}
                                                    </p>
                                                </div>
                                                <div v-else class="col-span-2">
                                                    <p class="text-xs text-sem-fg-muted">
                                                        {{ $t("interfaces.aware_mode_note") }}
                                                    </p>
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.forced_bitrate_label")
                                                    }}</FormLabel>
                                                    <BitrateInput
                                                        v-model="sharedInterfaceSettings.bitrate"
                                                        :placeholder="$t('interfaces.forced_bitrate_placeholder')"
                                                    />
                                                </div>
                                            </div>
                                            <div class="space-y-4 pt-2">
                                                <div class="flex items-start justify-between gap-4">
                                                    <div class="min-w-0 max-w-md">
                                                        <FormLabel class="glass-label mb-0!">{{
                                                            $t("interfaces.recursive_prs_label")
                                                        }}</FormLabel>
                                                        <p class="text-xs text-sem-fg-muted mt-1">
                                                            {{ $t("interfaces.recursive_prs_hint") }}
                                                        </p>
                                                    </div>
                                                    <Toggle v-model="sharedInterfaceSettings.recursive_prs" />
                                                </div>
                                                <div class="flex items-start justify-between gap-4">
                                                    <div class="min-w-0 max-w-md">
                                                        <FormLabel class="glass-label mb-0!">{{
                                                            $t("interfaces.announces_from_internal_label")
                                                        }}</FormLabel>
                                                        <p class="text-xs text-sem-fg-muted mt-1">
                                                            {{ $t("interfaces.announces_from_internal_hint") }}
                                                        </p>
                                                    </div>
                                                    <Toggle v-model="sharedInterfaceSettings.announces_from_internal" />
                                                </div>
                                                <div class="flex items-start justify-between gap-4">
                                                    <div class="min-w-0 max-w-md">
                                                        <FormLabel class="glass-label mb-0!">{{
                                                            $t("interfaces.announces_to_internal_label")
                                                        }}</FormLabel>
                                                        <p class="text-xs text-sem-fg-muted mt-1">
                                                            {{ $t("interfaces.announces_to_internal_hint") }}
                                                        </p>
                                                    </div>
                                                    <Toggle v-model="sharedInterfaceSettings.announces_to_internal" />
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.gravity_label")
                                                    }}</FormLabel>
                                                    <input
                                                        v-model="sharedInterfaceSettings.gravity"
                                                        type="number"
                                                        :placeholder="$t('interfaces.gravity_placeholder')"
                                                        class="input-field"
                                                    />
                                                    <p class="text-xs text-sem-fg-muted mt-1">
                                                        {{ $t("interfaces.gravity_hint") }}
                                                    </p>
                                                </div>
                                                <div>
                                                    <FormLabel class="glass-label">{{
                                                        $t("interfaces.hop_limiter_label")
                                                    }}</FormLabel>
                                                    <input
                                                        v-model="sharedInterfaceSettings.hop_limiter"
                                                        type="number"
                                                        min="0"
                                                        max="128"
                                                        :placeholder="$t('interfaces.hop_limiter_placeholder')"
                                                        class="input-field"
                                                    />
                                                    <p class="text-xs text-sem-fg-muted mt-1">
                                                        {{ $t("interfaces.hop_limiter_hint") }}
                                                    </p>
                                                </div>
                                            </div>
                                            <div class="space-y-4 pt-4 border-t border-sem-border">
                                                <FormLabel class="glass-label">Interface Access Code (IFAC)</FormLabel>
                                                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <input
                                                        v-model="sharedInterfaceSettings.network_name"
                                                        type="text"
                                                        placeholder="Network Name"
                                                        class="input-field"
                                                    />
                                                    <input
                                                        v-model="sharedInterfaceSettings.passphrase"
                                                        type="text"
                                                        placeholder="Passphrase"
                                                        class="input-field"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </template>
                                </ExpandingSection>
                            </div>

                            <!-- Footer Save Action -->
                            <div
                                class="pt-8 flex flex-wrap items-center justify-between gap-4 border-t border-sem-border"
                            >
                                <button
                                    type="button"
                                    class="secondary-chip px-10! py-3! text-sm!"
                                    @click="$router.push({ name: 'interfaces' })"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    class="primary-chip px-4 py-2 text-sm"
                                    :disabled="isSaving"
                                    @click="saveInterface"
                                >
                                    <MaterialDesignIcon
                                        :icon-name="isSaving ? 'loading' : isEditingInterface ? 'content-save' : 'plus'"
                                        class="size-5"
                                        :class="{ 'animate-spin': isSaving }"
                                    />
                                    {{ isEditingInterface ? "Update Connection" : "Create Connection" }}
                                </button>
                            </div>
                        </div>
                    </div>

                    <aside
                        class="w-full shrink-0 space-y-4 xl:w-96 xl:sticky xl:top-4 xl:self-start xl:max-h-[min(calc(100dvh-6rem),920px)] xl:overflow-y-auto xl:border-l border-sem-border/80 xl:pl-8"
                        :aria-label="$t('interfaces.add_interface_sidebar_a11y')"
                    >
                        <div
                            v-if="!isEditingInterface && communityPresetsEnabled && communityInterfaces.length > 0"
                            class="glass-card p-0! overflow-hidden"
                        >
                            <div
                                class="bg-sem-surface-muted/50 dark:bg-sem-surface-muted/50 p-4 border-b border-sem-border flex items-center justify-between gap-2"
                            >
                                <div class="min-w-0">
                                    <h2 class="font-bold text-sem-fg flex items-center gap-2 text-sm">
                                        <MaterialDesignIcon
                                            icon-name="lightning-bolt"
                                            class="size-5 text-sem-warning"
                                        />
                                        {{ $t("interfaces.community_quick_start") }}
                                    </h2>
                                    <p class="text-xs text-sem-fg-muted mt-0.5">
                                        {{ $t("interfaces.community_quick_start_hint") }}
                                    </p>
                                </div>
                                <div class="flex items-center gap-0.5 shrink-0">
                                    <DropDownMenu>
                                        <template #button>
                                            <button
                                                type="button"
                                                class="relative p-1 text-sem-fg-muted transition-colors hover:text-sem-fg shrink-0"
                                                :title="$t('interfaces.community_filter_title')"
                                            >
                                                <MaterialDesignIcon icon-name="filter-variant" class="size-5" />
                                                <span
                                                    v-if="communityTypeFilter !== 'all'"
                                                    class="absolute right-0 top-0 size-2 rounded-full bg-sem-action-primary"
                                                ></span>
                                            </button>
                                        </template>
                                        <template #items>
                                            <DropDownMenuItem
                                                v-for="opt in communityTypeFilterOptions"
                                                :key="opt.id"
                                                @click.stop="communityTypeFilter = opt.id"
                                            >
                                                <MaterialDesignIcon
                                                    :icon-name="communityTypeFilter === opt.id ? 'check' : opt.icon"
                                                    class="w-5 h-5"
                                                    :class="
                                                        communityTypeFilter === opt.id
                                                            ? 'text-sem-accent'
                                                            : 'text-sem-fg-muted'
                                                    "
                                                />
                                                <span>{{ $t(opt.labelKey) }}</span>
                                            </DropDownMenuItem>
                                        </template>
                                    </DropDownMenu>
                                    <button
                                        type="button"
                                        class="text-sem-fg-muted hover:text-sem-fg-muted hover:text-sem-fg transition-colors p-1 shrink-0"
                                        :title="$t('interfaces.community_quick_start_hide')"
                                        @click="updateConfig({ show_suggested_community_interfaces: false })"
                                    >
                                        <MaterialDesignIcon icon-name="close" class="size-5" />
                                    </button>
                                </div>
                            </div>

                            <div
                                class="divide-y divide-gray-100 dark:divide-zinc-800 max-h-[min(50vh,28rem)] overflow-y-auto"
                            >
                                <div
                                    v-for="communityIface in filteredCommunityInterfaces"
                                    :key="
                                        communityIface.name +
                                        (communityIface.target_host || '') +
                                        (communityIface.target_port || '')
                                    "
                                    class="flex p-3 sm:p-4 items-center gap-2 hover:bg-sem-surface-muted/30 dark:hover:bg-zinc-800/20 transition-colors"
                                >
                                    <div class="min-w-0 flex-1">
                                        <div
                                            class="font-bold text-sm text-sem-fg truncate"
                                            :title="communityIface.name"
                                        >
                                            {{ communityIface.name }}
                                        </div>
                                        <div
                                            class="text-[10px] font-mono text-sem-fg-muted mt-0.5 flex flex-wrap items-center gap-2 min-w-0"
                                        >
                                            <MaterialDesignIcon icon-name="server-network" class="size-3 shrink-0" />
                                            <span
                                                class="truncate max-w-full"
                                                :title="communityPresetAddress(communityIface)"
                                            >
                                                {{ communityPresetAddress(communityIface) }}
                                            </span>
                                            <span
                                                v-if="communityIface.online === true"
                                                class="text-sem-success flex items-center gap-1"
                                            >
                                                <span class="size-1.5 rounded-full bg-sem-success animate-pulse"></span>
                                                Online
                                            </span>
                                            <span v-else-if="communityIface.online === false" class="text-sem-danger"
                                                >Offline</span
                                            >
                                        </div>
                                        <div
                                            v-if="communityIface.description"
                                            class="text-[10px] text-sem-fg-muted mt-1 italic line-clamp-2"
                                        >
                                            {{ communityIface.description }}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        class="primary-chip py-1.5! px-2! text-[10px]! shrink-0"
                                        @click="quickAddInterfaceFromConfig(communityIface)"
                                    >
                                        {{ $t("interfaces.community_use_preset") }}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div
                            v-else-if="
                                !isEditingInterface && communityPresetsDismissed && communityInterfaces.length > 0
                            "
                            class="glass-card p-4 space-y-3"
                        >
                            <p class="text-sm text-sem-fg-muted">
                                {{ $t("interfaces.community_presets_hidden_hint") }}
                            </p>
                            <button
                                type="button"
                                class="primary-chip py-2! px-4! text-xs! w-full"
                                @click="updateConfig({ show_suggested_community_interfaces: true })"
                            >
                                {{ $t("interfaces.community_presets_show_again") }}
                            </button>
                        </div>

                        <div
                            v-else-if="
                                !isEditingInterface &&
                                communityPresetsEnabled &&
                                communityInterfacesFetchDone &&
                                communityInterfaces.length === 0
                            "
                            class="glass-card p-4 text-sm text-sem-fg-muted"
                        >
                            {{ $t("interfaces.community_presets_empty") }}
                        </div>

                        <div class="grid grid-cols-1 gap-4">
                            <div
                                class="glass-card flex items-center gap-4 bg-sem-info/5 dark:bg-sem-info/15 border-sem-info dark:border-sem-info"
                            >
                                <div
                                    class="size-10 rounded-2xl bg-sem-info/10 flex items-center justify-center text-sem-accent shrink-0"
                                >
                                    <MaterialDesignIcon icon-name="map-search-outline" class="size-6" />
                                </div>
                                <div class="flex-1 min-w-0">
                                    <h3 class="text-sm font-bold text-sem-fg">
                                        {{ $t("interfaces.find_more_nodes") }}
                                    </h3>
                                    <div class="flex flex-wrap gap-2 mt-1">
                                        <a
                                            href="https://directory.rns.recipes/"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            class="secondary-chip py-1! px-2! text-[9px]!"
                                            >rns.recipes</a
                                        >
                                        <a
                                            :href="brand.homepage + '/interfaces'"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            class="secondary-chip py-1! px-2! text-[9px]!"
                                            >{{ brandHost }}</a
                                        >
                                        <a
                                            href="https://rmap.world/"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            class="secondary-chip py-1! px-2! text-[9px]!"
                                            >rmap.world</a
                                        >
                                    </div>
                                </div>
                            </div>

                            <div
                                class="glass-card flex flex-col gap-2 p-4! bg-sem-success/15 dark:bg-sem-success/15 border-sem-success dark:border-sem-success"
                            >
                                <div class="flex items-center justify-between gap-2">
                                    <h3
                                        class="text-xs font-bold text-sem-success dark:text-sem-success uppercase tracking-widest flex items-center gap-2"
                                    >
                                        <MaterialDesignIcon icon-name="import" class="size-4" />
                                        {{ $t("interfaces.quick_import") }}
                                    </h3>
                                    <span class="text-[10px] text-sem-fg-muted shrink-0">{{
                                        $t("interfaces.quick_import_paste_hint")
                                    }}</span>
                                </div>
                                <textarea
                                    v-model="rawConfigInput"
                                    :placeholder="$t('interfaces.quick_import_placeholder')"
                                    class="w-full h-20 bg-white/50 dark:bg-sem-surface/50 border border-emerald-100/50 dark:border-sem-success rounded-xl p-2 text-[10px] font-mono focus:ring-1 focus:ring-sem-success outline-hidden transition"
                                    @input="handleRawConfigInput"
                                ></textarea>

                                <div v-if="detectedConfigs.length > 1" class="flex flex-wrap gap-2 mt-1">
                                    <button
                                        v-for="cfg in detectedConfigs"
                                        :key="cfg.name"
                                        type="button"
                                        class="bg-sem-success/10 hover:bg-sem-warning/15 border border-sem-success/20 rounded-lg px-2 py-1 text-[9px] font-bold text-sem-success transition"
                                        @click="quickAddInterfaceFromConfig(cfg)"
                                    >
                                        {{ $t("interfaces.quick_import_apply", { name: cfg.name }) }}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </aside>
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
import AddInterfaceDiscoveryPanel from "./internal/AddInterfaceDiscoveryPanel.vue";
import FormLabel from "../forms/FormLabel.vue";
import BitrateInput from "../forms/BitrateInput.vue";
import DurationInput from "../forms/DurationInput.vue";
import Toggle from "../forms/Toggle.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import BundledDocsHint from "./BundledDocsHint.vue";
import { RETICULUM_MANUAL_INTERFACES_OVERVIEW_REL } from "../../js/reticulumDocsEntryUrl.js";
import { brand } from "../../js/brand.js";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import { useRNodeInterfaceForm } from "../../js/interfaces/useRNodeInterfaceForm.js";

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

function parseBool(value) {
    if (typeof value === "string") {
        return ["true", "yes", "1", "y", "on"].includes(value.toLowerCase());
    }
    return Boolean(value);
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
            iface.announce_interval != null && iface.announce_interval !== "" ? Number(iface.announce_interval) : 360;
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
                if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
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

function buildPayloadFromImportedConfig(config) {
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
                !transportEnabled.value ? t("interfaces.i2p_transport_required") : t("interfaces.i2p_already_exists")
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
            fast_flapping_block_time: isBackboneListener ? numOrNull(newInterfaceFastFlappingBlockTime.value) : null,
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
            http_version: newInterfaceType.value === "HTTPInterface" ? numOrNull(newInterfaceHttpVersion.value) : null,
            user_agent:
                newInterfaceType.value === "HTTPInterface"
                    ? (newInterfaceHttpUserAgent.value || "").trim() || null
                    : null,
            check_user_agent:
                newInterfaceType.value === "HTTPInterface" && newInterfaceHttpTunnelMode.value === "server"
                    ? newInterfaceHttpCheckUserAgent.value === true
                    : null,
            tls_verify: newInterfaceType.value === "HTTPInterface" ? newInterfaceHttpTlsVerify.value === true : null,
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

function addI2PPeer(address = "") {
    I2PSettings.newInterfacePeers.push(address);
}

function removeI2PPeer(index) {
    I2PSettings.newInterfacePeers.splice(index, 1);
}

function useKISSAX25() {
    newInterfaceType.value = newInterfaceType.value === "AX25KISSInterface" ? "KISSInterface" : "AX25KISSInterface";
}

function isDedicatedFormInterfaceType(t) {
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
