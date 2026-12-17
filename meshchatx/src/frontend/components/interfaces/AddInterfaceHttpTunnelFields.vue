<!-- SPDX-License-Identifier: 0BSD -->
<template>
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
                <FormLabel class="glass-label">{{ $t("interfaces.http_tunnel_server_url") }}</FormLabel>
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
                    <FormLabel class="glass-label">{{ $t("interfaces.http_tunnel_listen_host") }}</FormLabel>
                    <input v-model="newInterfaceHttpListenHost" type="text" placeholder="0.0.0.0" class="input-field" />
                </div>
                <div>
                    <FormLabel class="glass-label">{{ $t("interfaces.http_tunnel_listen_port") }}</FormLabel>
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
                ><span class="text-sm font-bold">{{ $t("interfaces.advanced") }}</span></template
            >
            <template #content>
                <div class="p-4 space-y-4">
                    <div v-if="newInterfaceHttpTunnelMode === 'client'">
                        <FormLabel class="glass-label">{{ $t("interfaces.http_tunnel_poll_interval") }}</FormLabel>
                        <DurationInput v-model="newInterfaceHttpPollInterval" placeholder="0.1 seconds" />
                    </div>
                    <div v-else class="flex items-center justify-between gap-4">
                        <div class="min-w-0">
                            <FormLabel class="glass-label mb-0!">{{
                                $t("interfaces.http_tunnel_check_user_agent")
                            }}</FormLabel>
                            <p class="text-xs text-sem-fg-muted mt-1">
                                {{ $t("interfaces.http_tunnel_check_user_agent_hint") }}
                            </p>
                        </div>
                        <Toggle v-model="newInterfaceHttpCheckUserAgent" />
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <FormLabel class="glass-label">{{ $t("interfaces.http_tunnel_http_version") }}</FormLabel>
                            <select v-model="newInterfaceHttpVersion" class="input-field">
                                <option :value="1">HTTP/1.1</option>
                                <option :value="2">HTTP/2</option>
                                <option :value="3">HTTP/3</option>
                            </select>
                            <p class="mt-1 text-xs text-sem-fg-muted">
                                {{ $t("interfaces.http_tunnel_http_version_hint") }}
                            </p>
                        </div>
                        <div>
                            <FormLabel class="glass-label">{{ $t("interfaces.http_tunnel_mtu") }}</FormLabel>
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
                        <FormLabel class="glass-label">{{ $t("interfaces.http_tunnel_user_agent") }}</FormLabel>
                        <input
                            v-model="newInterfaceHttpUserAgent"
                            type="text"
                            placeholder="RNS-HTTP-Tunnel/1.0"
                            class="input-field"
                            autocomplete="off"
                            spellcheck="false"
                        />
                    </div>
                    <div v-if="newInterfaceHttpVersion >= 2" class="space-y-4 rounded-2xl border border-sem-border p-3">
                        <p class="text-xs text-sem-fg-muted">
                            {{ $t("interfaces.http_tunnel_tls_hint") }}
                        </p>
                        <div v-if="newInterfaceHttpTunnelMode === 'server'" class="grid grid-cols-1 gap-3">
                            <div>
                                <FormLabel class="glass-label">tls_certfile</FormLabel>
                                <input
                                    v-model="newInterfaceHttpTlsCertfile"
                                    type="text"
                                    placeholder="/path/to/cert.pem"
                                    class="input-field font-mono text-xs"
                                    autocomplete="off"
                                />
                            </div>
                            <div>
                                <FormLabel class="glass-label">tls_keyfile</FormLabel>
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ExpandingSection from "./ExpandingSection.vue";
import FormLabel from "../forms/FormLabel.vue";
import DurationInput from "../forms/DurationInput.vue";
import Toggle from "../forms/Toggle.vue";
import BundledDocsHint from "./BundledDocsHint.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    docsReticulumInterfacesOverview: {
        type: String,
        required: true,
    },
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
</script>
