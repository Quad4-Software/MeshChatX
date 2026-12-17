<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Step 2: Identity Setup -->
    <div class="tutorial-step max-w-3xl">
        <header class="tutorial-step-header">
            <div class="tutorial-step-icon">
                <MaterialDesignIcon icon-name="account-key" class="size-6" />
            </div>
            <div class="min-w-0">
                <h2 class="tutorial-step-title">{{ $t("tutorial.identity_title") }}</h2>
                <p class="tutorial-step-desc">{{ $t("tutorial.identity_desc_page") }}</p>
            </div>
        </header>

        <div v-if="originalIdentityHash" class="tutorial-card">
            <div class="text-xs font-bold uppercase tracking-wide text-sem-fg-muted">
                {{ $t("app.identity_hash") }}
            </div>
            <div class="mt-1.5 break-all font-mono text-xs text-sem-fg-muted select-all">
                {{ formatIdentityHash(originalIdentityHash) }}
            </div>
            <p class="mt-2 text-xs text-sem-fg-muted">{{ $t("tutorial.identity_new_desc") }}</p>
        </div>

        <input
            ref="identityImportFileInput"
            type="file"
            accept=".bin,.key,.identity,application/octet-stream,*/*"
            class="hidden"
            @change="onIdentityImportFileChange"
        />
        <div
            class="grid grid-cols-1 gap-3 sm:grid-cols-2"
            :class="{ 'pointer-events-none opacity-70': tutorialNavBusy }"
            :aria-busy="tutorialNavBusy"
        >
            <button
                type="button"
                class="tutorial-choice"
                :class="identityMode === 'new' ? 'tutorial-choice--selected' : ''"
                :disabled="tutorialNavBusy"
                @click="setIdentityMode('new')"
            >
                <span class="tutorial-icon-tile bg-sem-accent/10 text-sem-accent">
                    <MaterialDesignIcon icon-name="account-plus-outline" class="size-5" />
                </span>
                <span class="min-w-0 flex-1">
                    <span class="block font-bold text-sem-fg">
                        {{ $t("tutorial.identity_new") }}
                    </span>
                    <span class="mt-0.5 block text-sm text-sem-fg-muted">
                        {{ $t("tutorial.identity_new_desc") }}
                    </span>
                </span>
                <span v-if="identityMode === 'new'" class="tutorial-choice__check">
                    <MaterialDesignIcon icon-name="check" class="size-3.5" />
                </span>
            </button>
            <button
                type="button"
                class="tutorial-choice"
                :class="identityMode === 'import' ? 'tutorial-choice--selected' : ''"
                :disabled="tutorialNavBusy"
                @click="setIdentityMode('import')"
            >
                <span class="tutorial-icon-tile bg-sem-info/10 text-sem-info">
                    <MaterialDesignIcon icon-name="file-import-outline" class="size-5" />
                </span>
                <span class="min-w-0 flex-1">
                    <span class="block font-bold text-sem-fg">
                        {{ $t("tutorial.identity_import") }}
                    </span>
                    <span class="mt-0.5 block text-sm text-sem-fg-muted">
                        {{ $t("tutorial.identity_import_desc") }}
                    </span>
                </span>
                <span v-if="identityMode === 'import'" class="tutorial-choice__check">
                    <MaterialDesignIcon icon-name="check" class="size-3.5" />
                </span>
            </button>
        </div>
        <div class="tutorial-card space-y-3">
            <label class="block text-sm font-semibold text-sem-fg">
                {{ $t("tutorial.identity_set_name") }}
            </label>
            <input
                v-model="identityName"
                type="text"
                :placeholder="defaultUsername"
                class="input-field"
                :disabled="tutorialNavBusy"
            />
            <div v-if="identityMode === 'import'" class="space-y-3 border-t border-sem-border pt-3">
                <p class="text-xs text-sem-fg-muted">
                    {{ $t("tutorial.identity_import_key_only_hint") }}
                </p>
                <button
                    type="button"
                    class="tutorial-action-btn tutorial-action-btn-secondary w-full justify-center"
                    :disabled="tutorialNavBusy"
                    @click="$refs.identityImportFileInput?.click()"
                >
                    {{ identityImportFile ? identityImportFile.name : $t("tutorial.identity_upload_file") }}
                </button>
                <textarea
                    v-model="identityImportBase32"
                    rows="4"
                    class="input-field font-mono"
                    :placeholder="$t('tutorial.identity_base32_placeholder')"
                    :disabled="Boolean(identityImportFile) || tutorialNavBusy"
                    @input="onIdentityImportBase32Input"
                />
                <p v-if="identityImportFile && identityImportBase32.trim()" class="text-xs text-sem-warning">
                    {{ $t("tutorial.identity_file_overrides_base32") }}
                </p>
            </div>
            <p v-if="identityImportError" role="alert" class="text-sm text-sem-danger">
                {{ identityImportError }}
            </p>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const identityImportFileInput = ref(null);

const identityName = defineModel("identityName", {
    required: true,
});

const identityImportBase32 = defineModel("identityImportBase32", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    originalIdentityHash: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    formatIdentityHash: {
        type: Function,
        required: true,
    },
    tutorialNavBusy: {
        type: Boolean,
        required: true,
    },
    identityMode: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    setIdentityMode: {
        type: Function,
        required: true,
    },
    defaultUsername: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    identityImportFile: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onIdentityImportFileChange: {
        type: Function,
        required: true,
    },
    onIdentityImportBase32Input: {
        type: Function,
        required: true,
    },
    identityImportError: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
