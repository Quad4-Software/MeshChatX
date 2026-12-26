<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas text-sem-fg">
        <div class="flex-1 overflow-y-auto overflow-x-hidden w-full px-3 sm:px-5 md:px-5 lg:px-8 py-4 sm:py-6">
            <div class="space-y-0 w-full max-w-5xl mx-auto min-w-0">
                <div class="identities-section identities-section--hero">
                    <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div class="space-y-2 flex-1 min-w-0">
                            <div class="text-xs uppercase tracking-wide text-sem-fg-muted">
                                {{ $t("identities.eyebrow") }}
                            </div>
                            <h1 class="text-2xl sm:text-3xl font-black text-sem-fg tracking-tight">
                                {{ $t("identities.title") }}
                            </h1>
                            <p class="text-sm text-sem-fg-muted leading-relaxed max-w-xl">
                                {{ $t("identities.manage") }}
                            </p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2 shrink-0">
                            <button type="button" class="primary-chip" @click="showCreateModal = true">
                                <MaterialDesignIcon icon-name="plus" class="size-4" />
                                <span class="hidden sm:inline">{{ $t("identities.new_identity") }}</span>
                            </button>
                            <button type="button" class="secondary-chip" @click="showImportModal = true">
                                <MaterialDesignIcon icon-name="file-import" class="size-4" />
                                <span class="hidden sm:inline">{{ $t("identities.import") }}</span>
                            </button>
                            <button
                                type="button"
                                class="secondary-chip"
                                :disabled="identities.length === 0"
                                @click="downloadAllIdentities"
                            >
                                <MaterialDesignIcon icon-name="file-export" class="size-4" />
                                <span class="hidden sm:inline">{{ $t("identities.export_all") }}</span>
                            </button>
                        </div>
                    </div>
                </div>

                <input
                    ref="identityFileInput"
                    type="file"
                    accept=".bin,.key,.identity,application/octet-stream,*/*"
                    class="hidden"
                    @change="onIdentityRestoreFileChange"
                />

                <template v-if="isLoading && identities.length === 0">
                    <div class="identities-section">
                        <div
                            v-for="i in 4"
                            :key="'skel-' + i"
                            class="flex items-center gap-3 border-b border-sem-border px-1 py-3"
                        >
                            <div class="size-10 sm:size-12 rounded-full bg-sem-surface-muted animate-pulse shrink-0" />
                            <div class="flex-1 min-w-0 space-y-2">
                                <div class="h-4 w-32 bg-sem-surface-muted rounded-sm animate-pulse" />
                                <div class="h-3 w-48 bg-sem-surface-muted rounded-sm animate-pulse" />
                            </div>
                        </div>
                    </div>
                </template>

                <template v-else-if="currentIdentity">
                    <div class="identities-section space-y-4">
                        <div class="text-xs uppercase tracking-wide text-sem-fg-muted">
                            {{ $t("identities.active_identity") }}
                        </div>
                        <div class="flex items-center gap-3 sm:gap-4">
                            <div class="size-10 sm:size-12 shrink-0">
                                <LxmfUserIcon
                                    :icon-name="currentIdentity.icon_name"
                                    :icon-foreground-colour="currentIdentity.icon_foreground_colour"
                                    :icon-background-colour="currentIdentity.icon_background_colour"
                                    icon-class="w-full h-full"
                                />
                            </div>
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-center gap-2">
                                    <h2 class="text-lg font-bold text-sem-fg truncate">
                                        {{ currentIdentity.display_name }}
                                    </h2>
                                    <span
                                        class="px-2 py-0.5 rounded-full bg-sem-info/15 text-sem-info text-[10px] font-semibold uppercase tracking-wide"
                                    >
                                        {{ $t("identities.current") }}
                                    </span>
                                </div>
                                <p
                                    v-if="currentIdentity.message_count != null"
                                    class="text-sm text-sem-fg-muted mt-0.5"
                                >
                                    {{ $t("identities.message_count", { count: currentIdentity.message_count }) }}
                                </p>
                            </div>
                        </div>

                        <div class="grid gap-3 sm:grid-cols-2">
                            <div class="address-card">
                                <div class="address-card__label">{{ $t("app.identity_hash") }}</div>
                                <div class="address-card__value monospace-field">{{ currentIdentity.hash }}</div>
                                <button
                                    type="button"
                                    class="address-card__action"
                                    @click="copyAddress(currentIdentity.hash)"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                                    {{ $t("app.copy") }}
                                </button>
                            </div>
                            <div v-if="currentIdentity.lxmf_address" class="address-card">
                                <div class="address-card__label">{{ $t("app.lxmf_address") }}</div>
                                <div class="address-card__value monospace-field">
                                    {{ currentIdentity.lxmf_address }}
                                </div>
                                <button
                                    type="button"
                                    class="address-card__action"
                                    @click="copyAddress(currentIdentity.lxmf_address)"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                                    {{ $t("app.copy") }}
                                </button>
                            </div>
                            <div v-if="currentIdentity.lxst_address" class="address-card">
                                <div class="address-card__label">{{ $t("identities.lxst_address") }}</div>
                                <div class="address-card__value monospace-field">
                                    {{ currentIdentity.lxst_address }}
                                </div>
                                <button
                                    type="button"
                                    class="address-card__action"
                                    @click="copyAddress(currentIdentity.lxst_address)"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                                    {{ $t("app.copy") }}
                                </button>
                            </div>
                        </div>

                        <div class="flex flex-wrap gap-2">
                            <button type="button" class="secondary-chip" @click="downloadIdentityFile">
                                <MaterialDesignIcon icon-name="file-export" class="size-4" />
                                {{ $t("identities.export_key_file") }}
                            </button>
                            <button type="button" class="secondary-chip" @click="copyIdentityBase32">
                                <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                                {{ $t("identities.copy_base32") }}
                            </button>
                        </div>
                    </div>
                </template>

                <div v-if="!isLoading && otherIdentities.length > 0" class="identities-section">
                    <div class="text-xs uppercase tracking-wide text-sem-fg-muted mb-3">
                        {{ $t("identities.other_identities") }}
                    </div>
                    <div class="divide-y divide-gray-100 dark:divide-zinc-800">
                        <div
                            v-for="identity in otherIdentities"
                            :key="identity.hash"
                            v-memo="[
                                identity.hash,
                                identity.display_name,
                                identity.lxmf_address,
                                identity.lxst_address,
                                identity.message_count,
                                identity.icon_name,
                                identity.icon_background_colour,
                                identity.icon_foreground_colour,
                                expandedAddressHashes[identity.hash],
                            ]"
                            class="identity-row group py-3 px-1 transition-colors hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface"
                        >
                            <div class="flex items-center gap-3">
                                <div class="size-10 sm:size-12 shrink-0">
                                    <LxmfUserIcon
                                        :icon-name="identity.icon_name"
                                        :icon-foreground-colour="identity.icon_foreground_colour"
                                        :icon-background-colour="identity.icon_background_colour"
                                        icon-class="w-full h-full"
                                    />
                                </div>
                                <div class="min-w-0 flex-1">
                                    <div class="font-semibold text-sem-fg truncate">
                                        {{ identity.display_name }}
                                    </div>
                                    <p v-if="identity.message_count != null" class="text-xs text-sem-fg-muted mt-0.5">
                                        {{ $t("identities.message_count", { count: identity.message_count }) }}
                                    </p>
                                </div>
                                <div class="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        class="secondary-chip"
                                        :title="$t('identities.switch')"
                                        @click="switchIdentity(identity)"
                                    >
                                        <MaterialDesignIcon icon-name="swap-horizontal" class="size-4" />
                                        <span class="hidden sm:inline">{{ $t("identities.switch_label") }}</span>
                                    </button>
                                    <button
                                        type="button"
                                        class="p-2 rounded-xl text-sem-fg-muted hover:text-sem-danger hover:bg-sem-danger/15 transition"
                                        :title="$t('identities.delete')"
                                        @click="deleteIdentity(identity)"
                                    >
                                        <MaterialDesignIcon icon-name="delete-outline" class="size-5" />
                                    </button>
                                </div>
                            </div>
                            <div
                                v-if="identity.lxmf_address || identity.lxst_address || identity.hash"
                                class="mt-2 pl-11 sm:pl-14"
                            >
                                <button
                                    type="button"
                                    class="text-xs font-semibold text-sem-accent hover:underline"
                                    @click="toggleAddresses(identity.hash)"
                                >
                                    {{
                                        expandedAddressHashes[identity.hash]
                                            ? $t("identities.hide_addresses")
                                            : $t("identities.show_addresses")
                                    }}
                                </button>
                                <div v-if="expandedAddressHashes[identity.hash]" class="grid gap-2 mt-2 sm:grid-cols-2">
                                    <div class="address-card">
                                        <div class="address-card__label">{{ $t("app.identity_hash") }}</div>
                                        <div class="address-card__value monospace-field text-xs">
                                            {{ identity.hash }}
                                        </div>
                                        <button
                                            type="button"
                                            class="address-card__action"
                                            @click="copyAddress(identity.hash)"
                                        >
                                            <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                                            {{ $t("app.copy") }}
                                        </button>
                                    </div>
                                    <div v-if="identity.lxmf_address" class="address-card">
                                        <div class="address-card__label">{{ $t("app.lxmf_address") }}</div>
                                        <div class="address-card__value monospace-field text-xs">
                                            {{ identity.lxmf_address }}
                                        </div>
                                        <button
                                            type="button"
                                            class="address-card__action"
                                            @click="copyAddress(identity.lxmf_address)"
                                        >
                                            <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                                            {{ $t("app.copy") }}
                                        </button>
                                    </div>
                                    <div v-if="identity.lxst_address" class="address-card">
                                        <div class="address-card__label">{{ $t("identities.lxst_address") }}</div>
                                        <div class="address-card__value monospace-field text-xs">
                                            {{ identity.lxst_address }}
                                        </div>
                                        <button
                                            type="button"
                                            class="address-card__action"
                                            @click="copyAddress(identity.lxst_address)"
                                        >
                                            <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                                            {{ $t("app.copy") }}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div
                    v-if="!isLoading && identities.length === 0"
                    class="identities-section py-12 text-center text-sem-fg-muted"
                >
                    <MaterialDesignIcon icon-name="account-group" class="size-12 mx-auto mb-3 opacity-40" />
                    <h3 class="text-lg font-semibold text-sem-fg">
                        {{ $t("identities.no_identities") }}
                    </h3>
                    <p class="mt-1 text-sm">{{ $t("identities.create_first") }}</p>
                    <button type="button" class="primary-chip mt-4" @click="showCreateModal = true">
                        <MaterialDesignIcon icon-name="plus" class="size-4" />
                        {{ $t("identities.new_identity") }}
                    </button>
                </div>
            </div>
        </div>

        <div
            v-if="showCreateModal"
            v-escape-close="closeCreateModal"
            class="fixed inset-0 z-200 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            @click.self="showCreateModal = false"
        >
            <div
                role="dialog"
                aria-modal="true"
                class="w-full max-w-md rounded-2xl bg-sem-surface shadow-2xl overflow-hidden"
            >
                <div class="px-5 py-4 border-b border-sem-border flex items-center justify-between">
                    <h2 class="text-lg font-bold text-sem-fg">
                        {{ $t("identities.new_identity") }}
                    </h2>
                    <button type="button" class="text-sem-fg-muted hover:text-sem-fg" @click="showCreateModal = false">
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-5 space-y-4">
                    <p class="text-sm text-sem-fg-muted">{{ $t("identities.generate_fresh") }}</p>
                    <div>
                        <label class="block text-xs uppercase tracking-wider font-semibold text-sem-fg-muted mb-1">
                            {{ $t("identities.display_name") }}
                        </label>
                        <input
                            v-model="newIdentityName"
                            type="text"
                            :placeholder="$t('identities.display_name_hint')"
                            class="input-field"
                            autofocus
                            @keyup.enter="createIdentity"
                        />
                    </div>
                </div>
                <div class="px-5 py-4 border-t border-sem-border flex justify-end gap-2">
                    <button type="button" class="secondary-chip" @click="showCreateModal = false">
                        {{ $t("common.cancel") }}
                    </button>
                    <button type="button" class="primary-chip" :disabled="isCreating" @click="createIdentity">
                        <MaterialDesignIcon
                            :icon-name="isCreating ? 'loading' : 'check'"
                            class="size-4"
                            :class="{ 'animate-spin': isCreating }"
                        />
                        {{ $t("common.add") }}
                    </button>
                </div>
            </div>
        </div>

        <div
            v-if="showImportModal"
            v-escape-close="closeImportModal"
            class="fixed inset-0 z-200 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            @click.self="showImportModal = false"
        >
            <div
                role="dialog"
                aria-modal="true"
                class="w-full max-w-md rounded-2xl bg-sem-surface shadow-2xl overflow-hidden"
            >
                <div class="px-5 py-4 border-b border-sem-border flex items-center justify-between">
                    <h2 class="text-lg font-bold text-sem-fg">
                        {{ $t("identities.import") }}
                    </h2>
                    <button type="button" class="text-sem-fg-muted hover:text-sem-fg" @click="showImportModal = false">
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-5 space-y-4">
                    <p class="text-sm text-sem-fg-muted">{{ $t("identities.import_hint") }}</p>
                    <p class="text-xs text-sem-fg-muted">
                        {{ $t("identities.import_key_only_hint") }}
                    </p>
                    <button
                        type="button"
                        class="w-full secondary-chip justify-center"
                        :disabled="identityRestoreInProgress"
                        @click="identityFileInput?.click()"
                    >
                        <MaterialDesignIcon
                            v-if="identityRestoreInProgress"
                            icon-name="loading"
                            class="size-4 animate-spin"
                        />
                        <MaterialDesignIcon v-else icon-name="upload" class="size-4" />
                        {{ $t("identities.upload_key_file") }}
                    </button>
                    <div class="border-t border-sem-border pt-4 space-y-3">
                        <label class="block text-xs uppercase tracking-wider font-semibold text-sem-fg-muted">
                            {{ $t("identities.paste_base32") }}
                        </label>
                        <textarea
                            v-model="identityRestoreBase32"
                            rows="3"
                            class="input-field font-mono text-xs w-full"
                            :placeholder="$t('identities.paste_base32_placeholder')"
                            :disabled="identityRestoreInProgress"
                        />
                        <div v-if="identityRestoreError" role="alert" class="text-sm text-sem-danger">
                            {{ identityRestoreError }}
                        </div>
                        <div v-if="identityRestoreMessage" class="text-sm text-sem-success">
                            {{ identityRestoreMessage }}
                        </div>
                        <button
                            type="button"
                            class="primary-chip"
                            :disabled="identityRestoreInProgress || !identityRestoreBase32.trim()"
                            @click="restoreIdentityBase32"
                        >
                            <MaterialDesignIcon
                                v-if="identityRestoreInProgress"
                                icon-name="loading"
                                class="size-4 animate-spin"
                            />
                            {{
                                identityRestoreInProgress
                                    ? $t("identities.restoring")
                                    : $t("identities.confirm_restore")
                            }}
                        </button>
                    </div>
                </div>
                <div class="px-5 py-4 border-t border-sem-border">
                    <button type="button" class="w-full secondary-chip justify-center" @click="showImportModal = false">
                        {{ $t("common.cancel") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as identitiesApi from "../../js/api/identities.js";
import * as identityApi from "../../js/api/identity.js";

defineOptions({ name: "IdentitiesPage" });

let t;
try {
    ({ t } = useI18n({ useScope: "global" }));
} catch {
    const instance = getCurrentInstance();
    t = (key, params) => {
        const proxyT = instance?.proxy?.$t;
        if (typeof proxyT === "function") {
            return proxyT(key, params);
        }
        return key;
    };
}

const identities = ref([]);
const isLoading = ref(false);
const showCreateModal = ref(false);
const showImportModal = ref(false);
const newIdentityName = ref("");
const isCreating = ref(false);
const identityRestoreBase32 = ref("");
const identityRestoreInProgress = ref(false);
const identityRestoreMessage = ref("");
const identityRestoreError = ref("");
const identityRestoreFile = ref(null);
const expandedAddressHashes = ref({});
const identityFileInput = ref(null);
let isUnmounted = false;
let identitiesLoadSeq = 0;
let reloadTimer = null;

const currentIdentity = computed(() => identities.value.find((i) => i.is_current) || null);
const otherIdentities = computed(() => identities.value.filter((i) => !i.is_current));

function asIdentityList(value) {
    return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : [];
}

function closeCreateModal() {
    showCreateModal.value = false;
}

function closeImportModal() {
    showImportModal.value = false;
}

function onIdentitySwitchAborted() {
    if (isUnmounted) {
        return;
    }
    isCreating.value = false;
}

function onIdentitySwitched() {
    if (isUnmounted) {
        return;
    }
    identitiesLoadSeq += 1;
    void getIdentities();
    isCreating.value = false;
}

function toggleAddresses(hash) {
    expandedAddressHashes.value = {
        ...expandedAddressHashes.value,
        [hash]: !expandedAddressHashes.value[hash],
    };
}

async function copyAddress(value) {
    if (!value) return;
    try {
        await navigator.clipboard.writeText(value);
        if (!isUnmounted) {
            ToastUtils.success(t("common.copied"));
        }
    } catch {
        if (!isUnmounted) {
            ToastUtils.error(t("identities.identity_copy_failed"));
        }
    }
}

async function getIdentities() {
    const seq = ++identitiesLoadSeq;
    isLoading.value = true;
    try {
        const response = await window.api.get(apiPath("/identities"));
        if (isUnmounted || seq !== identitiesLoadSeq) {
            return;
        }
        identities.value = asIdentityList(response.data?.identities);
    } catch (e) {
        console.error(e);
        if (isUnmounted || seq !== identitiesLoadSeq) {
            return;
        }
        ToastUtils.error(t("identities.failed_load"));
    } finally {
        if (!isUnmounted && seq === identitiesLoadSeq) {
            isLoading.value = false;
        }
    }
}

async function downloadIdentityFile() {
    try {
        const response = await identityApi.downloadBackup(
            {},
            {
                responseType: "arraybuffer",
            }
        );
        if (isUnmounted) {
            return;
        }
        await DownloadUtils.downloadFromApiResponse(response, "identity");
        if (!isUnmounted) {
            ToastUtils.success(t("identities.identity_exported"));
        }
    } catch {
        if (!isUnmounted) {
            ToastUtils.error(t("identities.identity_export_failed"));
        }
    }
}

async function copyIdentityBase32() {
    try {
        const response = await window.api.post(apiPath("/identity/backup/base32"));
        if (isUnmounted) {
            return;
        }
        const base32 = typeof response.data?.identity_base32 === "string" ? response.data.identity_base32 : "";
        if (!base32) {
            ToastUtils.error(t("identities.no_identity_available"));
            return;
        }
        await navigator.clipboard.writeText(base32);
        if (!isUnmounted) {
            ToastUtils.success(t("identities.identity_copied"));
        }
    } catch {
        if (!isUnmounted) {
            ToastUtils.error(t("identities.identity_copy_failed"));
        }
    }
}

async function downloadAllIdentities() {
    try {
        const response = await identitiesApi.postExportAll(
            {},
            {
                responseType: "arraybuffer",
            }
        );
        if (isUnmounted) {
            return;
        }
        await DownloadUtils.downloadFromApiResponse(response, "identities_export.zip");
        if (!isUnmounted) {
            ToastUtils.success(t("identities.export_all_success"));
        }
    } catch (e) {
        if (isUnmounted) {
            return;
        }
        const raw = e?.response?.data?.message;
        const msg = typeof raw === "string" && raw ? raw : t("identities.export_all_failed");
        ToastUtils.error(msg);
    }
}

function onIdentityRestoreFileChange(event) {
    const files = event.target.files;
    const file = files?.[0] || null;
    identityRestoreError.value = "";
    identityRestoreMessage.value = "";
    if (!file) {
        event.target.value = "";
        return;
    }
    if (file.size === 0) {
        identityRestoreError.value = t("identities.identity_restore_empty_file");
        ToastUtils.error(identityRestoreError.value);
        event.target.value = "";
        return;
    }
    if (file.size > 65536) {
        identityRestoreError.value = t("identities.identity_restore_file_too_large");
        ToastUtils.error(identityRestoreError.value);
        event.target.value = "";
        return;
    }
    identityRestoreFile.value = file;
    void restoreIdentityFile();
    event.target.value = "";
}

function normalizeBase32(value) {
    return String(value || "").replace(/\s+/g, "");
}

async function maybeSwitchToRestoredIdentity(identity) {
    if (!identity?.hash) {
        return;
    }
    const switchNow = await DialogUtils.confirm(
        t("identities.switch_after_restore_confirm", {
            name: identity.display_name || identity.hash,
        })
    );
    if (!switchNow || isUnmounted) {
        return;
    }
    await switchIdentity({
        hash: identity.hash,
        display_name: identity.display_name || identity.hash,
        is_current: false,
    });
}

async function restoreIdentityFile() {
    if (identityRestoreInProgress.value || !identityRestoreFile.value) return;
    identityRestoreInProgress.value = true;
    identityRestoreMessage.value = "";
    identityRestoreError.value = "";
    try {
        const formData = new FormData();
        formData.append("file", identityRestoreFile.value);
        const response = await identityApi.restoreIdentity(formData, {
            headers: { "Content-Type": "multipart/form-data" },
        });
        if (isUnmounted) {
            return;
        }
        const message = response.data?.message ?? t("identities.identity_restored");
        identityRestoreMessage.value = message;
        identityRestoreFile.value = null;
        ToastUtils.success(message);
        await getIdentities();
        if (isUnmounted) {
            return;
        }
        showImportModal.value = false;
        await maybeSwitchToRestoredIdentity(response.data?.identity);
    } catch (e) {
        if (isUnmounted) {
            return;
        }
        const msg = e?.response?.data?.message || t("identities.identity_restore_failed");
        identityRestoreError.value = msg;
        ToastUtils.error(msg);
    } finally {
        if (!isUnmounted) {
            identityRestoreInProgress.value = false;
        }
    }
}

async function restoreIdentityBase32() {
    const normalized = normalizeBase32(identityRestoreBase32.value);
    if (identityRestoreInProgress.value || !normalized) return;
    identityRestoreInProgress.value = true;
    identityRestoreMessage.value = "";
    identityRestoreError.value = "";
    try {
        const response = await window.api.post(apiPath("/identity/restore"), {
            base32: normalized,
        });
        if (isUnmounted) {
            return;
        }
        const message = response.data?.message ?? t("identities.identity_restored");
        identityRestoreMessage.value = message;
        identityRestoreBase32.value = "";
        ToastUtils.success(message);
        await getIdentities();
        if (isUnmounted) {
            return;
        }
        showImportModal.value = false;
        await maybeSwitchToRestoredIdentity(response.data?.identity);
    } catch (e) {
        if (isUnmounted) {
            return;
        }
        const msg = e?.response?.data?.message || t("identities.identity_restore_failed");
        identityRestoreError.value = msg;
        ToastUtils.error(msg);
    } finally {
        if (!isUnmounted) {
            identityRestoreInProgress.value = false;
        }
    }
}

async function createIdentity() {
    if (isCreating.value) {
        return;
    }
    if (!newIdentityName.value) {
        ToastUtils.warning(t("identities.enter_display_name_warning"));
        return;
    }

    isCreating.value = true;
    try {
        await window.api.post(apiPath("/identities/create"), {
            display_name: newIdentityName.value,
        });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("identities.created"));
        showCreateModal.value = false;
        newIdentityName.value = "";
        await getIdentities();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(t("identities.failed_create"));
        }
    } finally {
        if (!isUnmounted) {
            isCreating.value = false;
        }
    }
}

async function switchIdentity(identity) {
    if (identity.is_current) return;

    if (!(await DialogUtils.confirm(t("identities.switch_confirm", { name: identity.display_name })))) {
        return;
    }

    try {
        isCreating.value = true;
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHING_START);

        const response = await window.api.post(apiPath("/identities/switch"), {
            identity_hash: identity.hash,
        });
        if (isUnmounted) {
            return;
        }
        const payload = response?.data && typeof response.data === "object" ? response.data : {};

        if (payload.hotswapped) {
            GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED_APPLY, {
                identity_hash: payload.identity_hash ?? identity.hash,
                display_name: payload.display_name ?? identity.display_name ?? "",
                requires_reauth: Boolean(payload.requires_reauth),
            });
        } else {
            ToastUtils.info(t("identities.switch_scheduled"));
            isCreating.value = false;
            GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT);
            if (reloadTimer) {
                clearTimeout(reloadTimer);
            }
            reloadTimer = setTimeout(() => {
                reloadTimer = null;
                window.location.reload();
            }, 2000);
        }
    } catch (e) {
        console.error(e);
        if (isUnmounted) {
            return;
        }
        const errorMsg = e.response?.data?.message || t("identities.failed_switch") || "Failed to switch identity";
        ToastUtils.error(errorMsg);
        isCreating.value = false;
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT);
    }
}

async function deleteIdentity(identity) {
    if (!(await DialogUtils.confirm(t("identities.delete_confirm", { name: identity.display_name })))) {
        return;
    }

    try {
        await window.api.delete(apiPath(`/identities/${identity.hash}`));
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("identities.deleted"));
        await getIdentities();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(t("identities.failed_delete"));
        }
    }
}

onMounted(() => {
    isUnmounted = false;
    void getIdentities();
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT, onIdentitySwitchAborted);
});

onBeforeUnmount(() => {
    isUnmounted = true;
    identitiesLoadSeq += 1;
    if (reloadTimer) {
        clearTimeout(reloadTimer);
        reloadTimer = null;
    }
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT, onIdentitySwitchAborted);
});

defineExpose({
    identities,
    isLoading,
    currentIdentity,
    otherIdentities,
    showCreateModal,
    showImportModal,
    newIdentityName,
    isCreating,
    identityRestoreBase32,
    identityRestoreInProgress,
    identityRestoreMessage,
    identityRestoreError,
    identityRestoreFile,
    expandedAddressHashes,
    closeCreateModal,
    closeImportModal,
    getIdentities,
    createIdentity,
    switchIdentity,
    restoreIdentityBase32,
    restoreIdentityFile,
    onIdentityRestoreFileChange,
    downloadIdentityFile,
    deleteIdentity,
    downloadAllIdentities,
    copyIdentityBase32,
    copyAddress,
    toggleAddresses,
});
</script>

<style scoped>
@reference "../../style.css";
.identities-section {
    @apply w-full border-b border-sem-border py-4 sm:py-6;
}
.identities-section--hero {
    @apply border-b border-sem-border py-4 sm:py-6;
}
</style>
