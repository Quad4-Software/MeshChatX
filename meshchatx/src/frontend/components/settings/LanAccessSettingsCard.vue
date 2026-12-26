<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="space-y-3 rounded-lg border border-sem-border p-3" data-testid="lan-access-card">
        <div class="setting-toggle__title">{{ $t("settings.lan_access_heading") }}</div>
        <p class="text-xs opacity-80">{{ $t("settings.lan_access_desc") }}</p>

        <div
            v-if="status && !status.auth_ok"
            class="rounded-lg border border-sem-warning/50 bg-sem-warning/10 p-2.5 text-xs text-sem-fg"
            data-testid="lan-access-auth-banner"
        >
            <div class="font-semibold">{{ $t("settings.lan_access_no_password_title") }}</div>
            <p class="opacity-80 mt-0.5">{{ $t("settings.lan_access_no_password_desc") }}</p>
        </div>

        <label class="setting-toggle">
            <input
                type="checkbox"
                class="rounded-sm"
                data-testid="lan-access-toggle"
                :checked="enabledDraft"
                :disabled="saving || (status ? !status.auth_ok && !enabledDraft : true)"
                @change="onToggle"
            />
            <span class="setting-toggle__label">
                <span class="setting-toggle__title">{{ $t("settings.lan_access_enable") }}</span>
                <span class="setting-toggle__description">{{ $t("settings.lan_access_enable_desc") }}</span>
            </span>
        </label>

        <div v-if="enabledDraft" class="space-y-2">
            <label class="block text-xs font-semibold" for="lan-access-bind">{{
                $t("settings.lan_access_bind_label")
            }}</label>
            <select
                id="lan-access-bind"
                v-model="bindDraft"
                data-testid="lan-access-bind"
                class="w-full rounded-sm border border-sem-border bg-sem-surface px-2 py-1.5 text-sm text-sem-fg"
                :disabled="saving"
                @change="onBindChange"
            >
                <option value="all">{{ $t("settings.lan_access_bind_all") }}</option>
                <option
                    v-for="candidate in status?.candidates || []"
                    :key="candidate.address"
                    :value="candidate.address"
                >
                    {{ candidate.address }} ({{ candidate.interface
                    }}<template v-if="candidate.kind === 'wifi'">, {{ $t("settings.lan_access_kind_wifi") }}</template
                    >)
                </option>
            </select>
        </div>

        <div
            v-if="status && status.restart_required"
            class="rounded-lg border border-sem-info/50 bg-sem-info/10 p-2.5 text-xs text-sem-fg"
            data-testid="lan-access-restart-notice"
        >
            {{ $t("settings.lan_access_restart_required") }}
            <button
                type="button"
                class="mt-1.5 rounded-sm border border-sem-info px-2 py-1 text-xs text-sem-info hover:bg-sem-info/15"
                data-testid="lan-access-restart-button"
                @click="restartApp"
            >
                {{ $t("settings.lan_access_restart_now") }}
            </button>
        </div>

        <div
            v-if="status && status.blocked_reason"
            class="rounded-lg border border-sem-danger/50 bg-sem-danger/10 p-2.5 text-xs text-sem-fg"
            data-testid="lan-access-blocked"
        >
            {{ blockedReasonText }}
        </div>

        <div v-if="status && status.enabled && status.urls.length" class="space-y-1.5" data-testid="lan-access-urls">
            <div class="text-xs font-semibold">{{ $t("settings.lan_access_urls_heading") }}</div>
            <div v-for="url in status.urls" :key="url" class="flex items-center gap-2">
                <code class="min-w-0 flex-1 truncate rounded-sm bg-sem-surface-muted/60 px-2 py-1 text-xs">{{
                    url
                }}</code>
                <button
                    type="button"
                    class="shrink-0 rounded-sm border border-sem-border px-2 py-1 text-xs hover:bg-sem-surface-muted"
                    @click="copyText(url)"
                >
                    {{ copied === url ? $t("settings.lan_access_copied") : $t("settings.lan_access_copy") }}
                </button>
            </div>
            <div v-if="status.cert_fingerprint_sha256" class="text-xs opacity-80" data-testid="lan-access-fingerprint">
                {{ $t("settings.lan_access_cert_fingerprint") }}:
                <code class="break-all text-[11px]">{{ status.cert_fingerprint_sha256 }}</code>
            </div>
            <p v-if="status.private_range_default_active" class="text-xs opacity-80">
                {{ $t("settings.lan_access_private_filter_note") }}
            </p>
        </div>

        <p v-if="error" class="text-xs text-sem-danger" data-testid="lan-access-error">{{ error }}</p>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { getLanAccessStatus, updateLanAccess } from "../../js/api/lanAccess.js";
import AndroidStorageBridge from "../../js/AndroidStorageBridge.js";

const { t } = useI18n({ useScope: "global" });

const status = ref<Record<string, any> | null>(null);
const enabledDraft = ref(false);
const bindDraft = ref("all");
const saving = ref(false);
const error = ref("");
const copied = ref("");

const blockedReasonText = computed(() => {
    const reason = status.value?.blocked_reason;
    if (reason === "https_required") {
        return t("settings.lan_access_blocked_https");
    }
    if (reason === "auth_required") {
        return t("settings.lan_access_blocked_auth");
    }
    return "";
});

async function refresh() {
    try {
        const response = await getLanAccessStatus();
        const data = response?.data ?? response;
        status.value = data;
        enabledDraft.value = Boolean(data?.enabled);
        bindDraft.value = data?.bind || "all";
    } catch {
        status.value = null;
    }
}

async function save() {
    saving.value = true;
    error.value = "";
    try {
        const response = await updateLanAccess({ enabled: enabledDraft.value, bind: bindDraft.value });
        const data = response?.data ?? response;
        status.value = data;
    } catch (e: any) {
        const data = e?.response?.data;
        error.value = data?.error || t("settings.lan_access_error_generic");
        enabledDraft.value = Boolean(status.value?.enabled);
        bindDraft.value = status.value?.bind || "all";
    } finally {
        saving.value = false;
    }
}

function onToggle(event: Event) {
    enabledDraft.value = (event.target as HTMLInputElement).checked;
    save();
}

function onBindChange() {
    save();
}

function restartApp() {
    try {
        new AndroidStorageBridge().restartApp();
    } catch {
        error.value = t("settings.lan_access_error_generic");
    }
}

async function copyText(text: string) {
    try {
        await navigator.clipboard.writeText(text);
        copied.value = text;
        setTimeout(() => {
            if (copied.value === text) {
                copied.value = "";
            }
        }, 1500);
    } catch {
        error.value = t("settings.lan_access_error_generic");
    }
}

onMounted(refresh);
</script>
