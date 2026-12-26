<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-wrap justify-center border-b border-sem-border shrink-0">
        <button
            :class="tabClass('phone')"
            class="py-2 px-4 border-b-2 font-medium text-sm transition-all"
            @click="emit('update:activeTab', 'phone')"
        >
            Phone
        </button>
        <button
            :class="tabClass('phonebook')"
            class="py-2 px-4 border-b-2 font-medium text-sm transition-all"
            @click="emit('update:activeTab', 'phonebook')"
        >
            Phonebook
        </button>
        <button
            :class="tabClass('voicemail')"
            class="py-2 px-4 border-b-2 font-medium text-sm flex items-center gap-2 transition-all"
            @click="emit('update:activeTab', 'voicemail')"
        >
            Voicemail
            <span
                v-if="unreadVoicemailsCount > 0"
                class="bg-sem-action-danger text-sem-action-danger-text text-[10px] px-1.5 py-0.5 rounded-full animate-pulse"
                >{{ unreadVoicemailsCount }}</span
            >
        </button>
        <button
            :class="tabClass('contacts')"
            class="py-2 px-4 border-b-2 font-medium text-sm transition-all"
            @click="emit('update:activeTab', 'contacts')"
        >
            Contacts
        </button>
        <button
            :class="tabClass('ringtone')"
            class="py-2 px-4 border-b-2 font-medium text-sm transition-all"
            @click="emit('update:activeTab', 'ringtone')"
        >
            {{ $t("call.ringtone") }}
        </button>
    </div>
</template>

<script setup lang="ts">
const props = withDefaults(
    defineProps<{
        activeTab: string;
        unreadVoicemailsCount?: number;
    }>(),
    {
        unreadVoicemailsCount: 0,
    }
);

const emit = defineEmits<{
    "update:activeTab": [tab: string];
}>();

function tabClass(tab: string) {
    return props.activeTab === tab
        ? "border-sem-accent text-sem-accent"
        : "border-transparent text-sem-fg-muted hover:text-sem-fg-muted hover:text-sem-fg hover:border-sem-border";
}
</script>
