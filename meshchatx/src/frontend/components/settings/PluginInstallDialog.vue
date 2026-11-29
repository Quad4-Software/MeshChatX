<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-if="open && preview" class="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
        <button
            type="button"
            class="absolute inset-0 bg-black/50"
            :aria-label="$t('plugins.install_dialog.close')"
            :disabled="confirming"
            @click="onCancel"
        />
        <div
            class="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-sem-border bg-sem-surface shadow-xl p-5 space-y-4"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="plugin-install-title"
        >
            <h2 id="plugin-install-title" class="text-lg font-semibold text-sem-fg">
                {{
                    preview.requires_network_fetch
                        ? $t("plugins.install_dialog.network_title")
                        : $t("plugins.install_dialog.title")
                }}
            </h2>
            <p class="text-sm text-sem-fg-muted">
                {{ $t("plugins.install_dialog.message", { name: preview.name, id: preview.id }) }}
            </p>

            <div class="space-y-1">
                <p class="text-sm font-medium text-sem-fg">
                    {{ preview.name }}
                    <span class="text-xs font-normal text-sem-fg-muted">v{{ preview.version }}</span>
                </p>
                <p v-if="preview.description" class="text-sm text-sem-fg-muted">
                    {{ preview.description }}
                </p>
            </div>

            <section class="space-y-2">
                <h3 class="text-sm font-semibold text-sem-fg">
                    {{ $t("plugins.install_dialog.signature") }}
                </h3>
                <p class="text-sm" :class="signatureClass">
                    {{ signatureLabel }}
                </p>
                <p v-if="preview.signature?.signer" class="text-xs font-mono break-all text-sem-fg-muted">
                    {{ preview.signature.signer }}
                    <span v-if="preview.signature.signer_name"> ({{ preview.signature.signer_name }})</span>
                </p>
                <p v-if="preview.signature?.error" class="text-xs text-sem-danger">
                    {{ preview.signature.error }}
                </p>
                <label v-if="canTrustPublisher" class="inline-flex items-center gap-2 text-xs text-sem-fg">
                    <input v-model="trustPublisher" type="checkbox" class="rounded border-sem-border" />
                    {{ $t("plugins.install_dialog.trust_publisher") }}
                </label>
            </section>

            <section v-if="(preview.security_findings || []).length" class="space-y-2">
                <h3 class="text-sm font-semibold text-sem-fg">
                    {{ $t("plugins.install_dialog.security_findings") }}
                </h3>
                <ul class="space-y-1 rounded-md border border-sem-border p-3">
                    <li v-for="finding in preview.security_findings" :key="finding.id" class="text-xs text-sem-fg">
                        <span class="font-semibold uppercase">{{ finding.severity }}</span>
                        {{ finding.message }}
                    </li>
                </ul>
            </section>

            <section v-if="(preview.permissions || []).length" class="space-y-2">
                <h3 class="text-sm font-semibold text-sem-fg">
                    {{ $t("plugins.install_dialog.permissions") }}
                </h3>
                <p class="text-xs text-sem-fg-muted">
                    {{ $t("plugins.install_dialog.permissions_hint") }}
                </p>
                <ul class="space-y-2">
                    <li
                        v-for="perm in preview.permissions"
                        :key="perm"
                        class="flex items-center justify-between gap-3 rounded-md border border-sem-border px-3 py-2"
                    >
                        <span class="text-sm text-sem-fg">{{ labelFor(perm) }}</span>
                        <label class="inline-flex items-center gap-2 text-xs text-sem-fg-muted">
                            <input v-model="grantedMap[perm]" type="checkbox" class="rounded border-sem-border" />
                            {{ $t("plugins.install_dialog.grant") }}
                        </label>
                    </li>
                </ul>
            </section>

            <section v-if="preview.requires_network_fetch" class="space-y-2">
                <h3 class="text-sm font-semibold text-sem-fg">
                    {{ $t("plugins.install_dialog.network_endpoints") }}
                </h3>
                <p v-if="!networkFetchGranted" class="text-xs text-sem-warning">
                    {{ $t("plugins.install_dialog.network_endpoints_blocked") }}
                </p>
                <ul
                    v-if="(preview.network_endpoints || []).length"
                    class="space-y-1 rounded-md border border-sem-border p-3"
                >
                    <li
                        v-for="endpoint in preview.network_endpoints"
                        :key="endpoint"
                        class="text-xs font-mono break-all text-sem-fg"
                    >
                        {{ endpoint }}
                    </li>
                </ul>
                <p v-else class="text-xs text-sem-fg-muted">
                    {{ $t("plugins.install_dialog.network_endpoints_unknown") }}
                </p>
            </section>

            <div class="flex justify-end gap-2 pt-2">
                <button
                    type="button"
                    class="px-3 py-1.5 rounded-md border border-sem-border text-sm"
                    :disabled="confirming"
                    @click="onCancel"
                >
                    {{ $t("plugins.install_dialog.cancel") }}
                </button>
                <button
                    type="button"
                    class="px-3 py-1.5 rounded-md bg-sem-action-primary text-sem-action-primary-text text-sm disabled:opacity-50"
                    :disabled="confirming || signatureBlocksInstall"
                    @click="confirm"
                >
                    {{ confirming ? $t("plugins.settings.installing") : $t("plugins.install_dialog.confirm") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { permissionLabel } from "../../js/plugins/pluginPermissions.js";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "PluginInstallDialog" });

interface PluginSignature {
    present?: boolean;
    valid?: boolean;
    trusted?: boolean;
    signer?: string;
    signer_name?: string;
    error?: string;
    [key: string]: unknown;
}

interface PluginPreview {
    permissions?: string[];
    signature?: PluginSignature;
    id?: string;
    name?: string;
    version?: string;
    description?: string;
    requires_network_fetch?: boolean;
    network_endpoints?: unknown[];
    security_findings?: {
        id?: string;
        severity?: string;
        message?: string;
        [key: string]: unknown;
    }[];
    [key: string]: unknown;
}

const props = withDefaults(
    defineProps<{
        open?: boolean;
        preview?: PluginPreview | null;
        confirming?: boolean;
    }>(),
    {
        open: false,
        preview: null,
        confirming: false,
    }
);

const emit = defineEmits<{
    confirm: [
        payload: {
            grantedPermissions: string[];
            trustPublisher: boolean;
            signer: string;
            signerName: string;
        },
    ];
    cancel: [];
}>();

const t = useTranslateUi();

const grantedMap = ref<Record<string, boolean>>({});
const trustPublisher = ref(false);

const networkFetchGranted = computed(() => grantedMap.value["network:fetch"] === true);
const signatureBlocksInstall = computed(() => {
    const signature = props.preview?.signature;
    return Boolean(signature?.present && !signature?.valid);
});
const canTrustPublisher = computed(() => {
    const signature = props.preview?.signature;
    return Boolean(signature?.valid && signature?.signer && !signature?.trusted);
});
const signatureLabel = computed(() => {
    const signature = props.preview?.signature || {};
    if (signature.present && !signature.valid) {
        return t("plugins.install_dialog.signature_invalid");
    }
    if (signature.valid && signature.trusted) {
        return t("plugins.install_dialog.signature_trusted");
    }
    if (signature.valid) {
        return t("plugins.install_dialog.signature_signed");
    }
    return t("plugins.install_dialog.signature_unsigned");
});
const signatureClass = computed(() => {
    const signature = props.preview?.signature || {};
    if (signature.present && !signature.valid) {
        return "text-sem-danger";
    }
    if (signature.valid && signature.trusted) {
        return "text-sem-success";
    }
    if (signature.valid) {
        return "text-sem-info";
    }
    return "text-sem-fg-muted";
});

function resetGrants() {
    const next: Record<string, boolean> = {};
    for (const perm of props.preview?.permissions || []) {
        next[perm] = perm !== "backend:python";
    }
    grantedMap.value = next;
    trustPublisher.value = false;
}

watch(
    () => props.open,
    (value) => {
        if (value) {
            resetGrants();
        }
    },
    { immediate: true }
);

watch(
    () => props.preview,
    () => {
        resetGrants();
    },
    { immediate: true }
);

function labelFor(perm: string) {
    return permissionLabel(perm, (key) => t(key));
}

function selectedPermissions() {
    return (props.preview?.permissions || []).filter((perm) => grantedMap.value[perm]);
}

function onCancel() {
    if (!props.confirming) {
        emit("cancel");
    }
}

function confirm() {
    if (signatureBlocksInstall.value) {
        return;
    }
    emit("confirm", {
        grantedPermissions: selectedPermissions(),
        trustPublisher: trustPublisher.value,
        signer: props.preview?.signature?.signer || "",
        signerName: props.preview?.signature?.signer_name || "",
    });
}

defineExpose({ grantedMap, selectedPermissions, resetGrants, confirm });
</script>
