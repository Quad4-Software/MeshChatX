<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="space-y-4">
        <div class="interfaces-subpanel space-y-4">
            <div class="flex flex-wrap gap-3 items-center">
                <div class="flex-1">
                    <div class="text-xs uppercase tracking-wide text-sem-fg-muted">Discovery</div>
                    <div class="text-xl font-semibold text-sem-fg">Interface Discovery</div>
                    <div class="text-sm text-sem-fg-muted">
                        Publish your interfaces for others to find, or listen for announced entrypoints and auto-connect
                        to them.
                    </div>
                </div>
                <RouterLink :to="{ name: 'interfaces.add' }" class="secondary-chip text-sm">
                    <MaterialDesignIcon icon-name="lan" class="w-4 h-4" />
                    Configure Per-Interface
                </RouterLink>
            </div>
            <div class="grid gap-4 min-w-0 lg:grid-cols-2">
                <div class="space-y-2 text-sm text-sem-fg min-w-0">
                    <div class="font-semibold text-sem-fg">Publish (Server)</div>
                    <div>
                        Enable discovery while adding or editing an interface to broadcast reachable details. Reticulum
                        will sign and stamp announces automatically.
                    </div>
                    <div class="text-xs text-sem-fg-muted">
                        Requires LXMF in the Python environment. Transport is optional for publishing, but usually
                        recommended so peers can connect back.
                    </div>
                </div>
                <div class="space-y-3 min-w-0">
                    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div class="flex flex-col min-w-0 pr-0 sm:pr-4">
                            <div class="text-sm font-semibold text-sem-fg">Discover Interfaces (Peer)</div>
                            <div class="text-xs text-sem-fg-muted">
                                Listen for discovery announces and optionally auto-connect to available interfaces.
                            </div>
                        </div>
                        <Toggle v-model="discoveryConfig.discover_interfaces" class="shrink-0 sm:my-auto" />
                    </div>
                    <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 min-w-0">
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Allowed Sources</div>
                            <input
                                v-model="discoveryConfig.interface_discovery_sources"
                                type="text"
                                placeholder="Comma separated identity hashes"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Discovery Whitelist</div>
                            <input
                                v-model="discoveryConfig.interface_discovery_whitelist"
                                type="text"
                                placeholder="Names, hosts, ids, or host:port globs"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Discovery Blacklist</div>
                            <input
                                v-model="discoveryConfig.interface_discovery_blacklist"
                                type="text"
                                placeholder="Names, hosts, ids, or host:port globs"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Required Stamp Value</div>
                            <input
                                v-model.number="discoveryConfig.required_discovery_value"
                                type="number"
                                min="0"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Max Stored Interfaces</div>
                            <input
                                v-model.number="discoveryConfig.discovered_interfaces_max_return"
                                type="number"
                                min="1"
                                max="50000"
                                class="input-field"
                            />
                            <div class="text-xs text-sem-fg-muted">
                                Cap on stored and listed discovered interfaces, default 500.
                            </div>
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Mark Unknown After (Days)</div>
                            <input
                                v-model.number="discoveryConfig.interface_discovery_unknown_after_days"
                                type="number"
                                min="0"
                                step="0.5"
                                class="input-field"
                            />
                            <div class="text-xs text-sem-fg-muted">Default 1 day.</div>
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Mark Stale After (Days)</div>
                            <input
                                v-model.number="discoveryConfig.interface_discovery_stale_after_days"
                                type="number"
                                min="0"
                                step="0.5"
                                class="input-field"
                            />
                            <div class="text-xs text-sem-fg-muted">Default 3 days.</div>
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Delete After (Days)</div>
                            <input
                                v-model.number="discoveryConfig.interface_discovery_remove_after_days"
                                type="number"
                                min="0"
                                step="0.5"
                                class="input-field"
                            />
                            <div class="text-xs text-sem-fg-muted">
                                Discovered interfaces older than this are deleted, default 7 days.
                            </div>
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Auto-connect Slots</div>
                            <input
                                v-model.number="discoveryConfig.autoconnect_discovered_interfaces"
                                type="number"
                                min="0"
                                max="32"
                                class="input-field"
                            />
                            <div class="text-xs text-sem-fg-muted">
                                0 disables auto-connect. 3 suits a home node, about 12 a backbone node.
                            </div>
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">
                                {{ $t("interfaces.default_gravity_label") }}
                            </div>
                            <input v-model.number="discoveryConfig.default_gravity" type="number" class="input-field" />
                            <div class="text-xs text-sem-fg-muted">
                                {{ $t("interfaces.default_gravity_hint") }}
                            </div>
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">
                                {{ $t("interfaces.autoconnect_interface_mode_label") }}
                            </div>
                            <select v-model="discoveryConfig.autoconnect_interface_mode" class="input-field">
                                <option value="">
                                    {{ $t("interfaces.mode_default_full") }}
                                </option>
                                <option value="full">
                                    {{ $t("interfaces.mode_full") }}
                                </option>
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
                            <div class="text-xs text-sem-fg-muted">
                                {{ $t("interfaces.autoconnect_interface_mode_hint") }}
                            </div>
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">
                                {{ $t("interfaces.autoconnect_interface_gravity_label") }}
                            </div>
                            <input
                                v-model.number="discoveryConfig.autoconnect_interface_gravity"
                                type="number"
                                class="input-field"
                            />
                            <div class="text-xs text-sem-fg-muted">
                                {{ $t("interfaces.autoconnect_interface_gravity_hint") }}
                            </div>
                        </div>
                        <div class="sm:col-span-2">
                            <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div class="min-w-0 pr-0 sm:pr-4">
                                    <div class="text-sm font-semibold text-sem-fg">
                                        {{ $t("interfaces.autoconnect_announces_to_internal_label") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("interfaces.autoconnect_announces_to_internal_hint") }}
                                    </div>
                                </div>
                                <Toggle
                                    v-model="discoveryConfig.autoconnect_announces_to_internal"
                                    class="shrink-0 sm:my-auto"
                                />
                            </div>
                        </div>
                        <div class="sm:col-span-2">
                            <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div class="min-w-0 pr-0 sm:pr-4">
                                    <div class="text-sm font-semibold text-sem-fg">
                                        {{ $t("interfaces.autoconnect_unverified_label") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("interfaces.autoconnect_unverified_hint") }}
                                    </div>
                                </div>
                                <Toggle
                                    v-model="discoveryConfig.autoconnect_unverified_implementations"
                                    class="shrink-0 sm:my-auto"
                                />
                            </div>
                        </div>
                        <div class="sm:col-span-2">
                            <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div class="min-w-0 pr-0 sm:pr-4">
                                    <div class="text-sm font-semibold text-sem-fg">
                                        {{ $t("interfaces.discovery_default_bootstrap_only") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        <BundledDocsHint paragraph-class="text-xs text-sem-fg-muted" />
                                    </div>
                                </div>
                                <Toggle v-model="discoveryConfig.default_bootstrap_only" class="shrink-0 sm:my-auto" />
                            </div>
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg">Network Identity Path</div>
                            <input
                                v-model="discoveryConfig.network_identity"
                                type="text"
                                placeholder="~/.reticulum/storage/identities/..."
                                class="input-field"
                            />
                        </div>
                    </div>
                    <div class="flex justify-end">
                        <button
                            type="button"
                            class="primary-chip text-xs"
                            :disabled="savingDiscovery"
                            @click="saveDiscoveryConfig"
                        >
                            <MaterialDesignIcon
                                :icon-name="savingDiscovery ? 'progress-clock' : 'content-save'"
                                class="w-4 h-4"
                            />
                            <span class="ml-1">Save Discovery Settings</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import Toggle from "../forms/Toggle.vue";
import BundledDocsHint from "./BundledDocsHint.vue";

defineProps({
    savingDiscovery: {
        type: Boolean,
        required: true,
    },
    saveDiscoveryConfig: {
        type: Function,
        required: true,
    },
});

const discoveryConfig = defineModel("discoveryConfig", {
    required: true,
    validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
});
</script>
