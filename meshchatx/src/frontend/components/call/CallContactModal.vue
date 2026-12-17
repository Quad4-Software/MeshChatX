<!-- eslint-disable vue/no-mutating-props -->
<template>
    <!-- Contact Modal -->
    <div
        v-if="isContactModalOpen"
        class="fixed inset-0 z-150 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs transition-opacity"
        @click.self="$emit('update:isContactModalOpen', false)"
    >
        <div
            class="w-full max-w-lg bg-sem-surface rounded-3xl shadow-2xl overflow-hidden transform transition-all scale-100"
        >
            <div
                class="px-6 py-5 border-b border-sem-border flex items-center justify-between bg-sem-surface-muted/50 dark:bg-sem-surface/50"
            >
                <div class="flex items-center gap-3">
                    <div class="p-2 bg-sem-info/10 text-sem-accent rounded-xl">
                        <MaterialDesignIcon icon-name="account-plus" class="size-6" />
                    </div>
                    <h3 class="text-xl font-bold text-sem-fg tracking-tight">
                        {{ editingContact ? $t("call.edit_contact") : $t("call.add_contact") }}
                    </h3>
                </div>
                <button
                    type="button"
                    class="p-2 text-sem-fg-muted hover:text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted rounded-full transition-all"
                    @click="$emit('update:isContactModalOpen', false)"
                >
                    <MaterialDesignIcon icon-name="close" class="size-6" />
                </button>
            </div>

            <div class="p-6 space-y-6">
                <div class="space-y-4">
                    <div class="flex flex-col items-center justify-center pb-4">
                        <div class="relative group">
                            <div
                                class="size-24 rounded-full overflow-hidden bg-sem-surface-muted border-2 border-dashed border-sem-border flex items-center justify-center"
                            >
                                <img
                                    v-if="contactForm.custom_image"
                                    :src="contactForm.custom_image"
                                    class="w-full h-full object-cover"
                                />
                                <MaterialDesignIcon v-else icon-name="camera-plus" class="size-8 text-sem-fg-muted" />
                            </div>
                            <button
                                type="button"
                                class="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 group-hover:opacity-100 transition-opacity rounded-full"
                                @click="contactImageInput?.click?.()"
                            >
                                <span class="text-xs font-bold">{{
                                    contactForm.custom_image ? "Change" : "Upload"
                                }}</span>
                            </button>
                            <button
                                v-if="contactForm.custom_image"
                                type="button"
                                class="absolute -top-1 -right-1 p-1 bg-sem-action-danger text-sem-action-danger-text rounded-full shadow-lg hover:bg-sem-action-danger-hover transition-colors"
                                @click="contactForm.custom_image = null"
                            >
                                <MaterialDesignIcon icon-name="close" class="size-3" />
                            </button>
                        </div>
                        <input
                            ref="contactImageInput"
                            type="file"
                            class="hidden"
                            accept="image/*"
                            @change="onContactImageChange"
                        />
                        <p class="text-[10px] text-sem-fg-muted mt-2 uppercase font-bold tracking-widest">
                            Profile Image
                        </p>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1">
                            {{ $t("call.contact_name") }}
                        </label>
                        <input v-model="contactForm.name" type="text" class="input-field" placeholder="e.g. John Doe" />
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1">
                            {{ $t("call.identity_hash") }}
                        </label>
                        <input
                            v-model="contactForm.remote_identity_hash"
                            type="text"
                            class="input-field font-mono text-sm"
                            placeholder="e.g. a39610c89d18bb48c73e429582423c24"
                        />
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label
                                class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1"
                            >
                                {{ $t("app.lxmf_address") }}
                            </label>
                            <input
                                v-model="contactForm.lxmf_address"
                                type="text"
                                class="input-field font-mono text-xs"
                                :placeholder="$t('common.optional')"
                            />
                        </div>
                        <div>
                            <label
                                class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1"
                            >
                                {{ $t("identities.lxst_address") }}
                            </label>
                            <input
                                v-model="contactForm.lxst_address"
                                type="text"
                                class="input-field font-mono text-xs"
                                :placeholder="$t('common.optional')"
                            />
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1">
                            {{ $t("call.preferred_ringtone") }}
                        </label>
                        <select v-model="contactForm.preferred_ringtone_id" class="input-field">
                            <option :value="null">{{ $t("call.default_global_setting") }}</option>
                            <option :value="-1">{{ $t("call.random") }}</option>
                            <optgroup :label="$t('call.uploaded_ringtones')">
                                <option v-for="rt in ringtones" :key="rt.id" :value="rt.id">
                                    {{ rt.display_name }}
                                </option>
                            </optgroup>
                        </select>
                    </div>
                </div>

                <div class="flex gap-3 mt-8">
                    <button
                        type="button"
                        class="flex-1 px-6 py-3 rounded-2xl bg-sem-surface-muted text-sem-fg-muted font-bold hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-all active:scale-95"
                        @click="$emit('update:isContactModalOpen', false)"
                    >
                        {{ $t("common.cancel") }}
                    </button>
                    <button
                        type="button"
                        class="flex-2 px-6 py-3 rounded-2xl bg-sem-action-primary text-sem-action-primary-text font-bold shadow-lg shadow-sem-action-primary/20 hover:bg-sem-action-primary-hover transition-all active:scale-95"
                        @click="saveContact(contactForm)"
                    >
                        {{ $t("call.save_contact") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const contactImageInput = ref(null);

defineProps({
    isContactModalOpen: { type: Boolean, required: true },
    editingContact: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    contactForm: {
        type: Object,
        required: true,
    },
    ringtones: {
        type: Array,
        required: true,
    },
    onContactImageChange: { type: Function, required: true },
    saveContact: { type: Function, required: true },
});

defineEmits(["update:isContactModalOpen"]);
</script>
