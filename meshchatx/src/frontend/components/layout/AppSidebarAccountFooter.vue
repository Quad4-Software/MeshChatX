<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-if="config" class="bg-sem-surface border-t border-sem-border">
        <div
            class="cursor-pointer text-sem-fg-secondary"
            data-testid="sidebar-account-chip"
            @click="onAccountChipClick"
        >
            <div class="flex items-center gap-2" :class="isCollapsed ? 'justify-center p-2' : 'p-3 pb-1'">
                <RouterLink :to="{ name: 'profile.icon' }" class="shrink-0" @click.stop>
                    <LxmfUserIcon
                        :icon-name="config.lxmf_user_icon_name"
                        :icon-foreground-colour="config.lxmf_user_icon_foreground_colour"
                        :icon-background-colour="config.lxmf_user_icon_background_colour"
                        icon-class="size-8"
                    />
                </RouterLink>
                <div v-if="!isCollapsed" class="min-w-0 flex-1">
                    <div class="min-w-0 truncate text-sm font-semibold text-sem-fg" :title="identityLabel">
                        {{ identityLabel }}
                    </div>
                </div>
                <div v-if="!isCollapsed" class="flex shrink-0 items-center gap-1">
                    <button
                        type="button"
                        class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-accent focus-ring-sem transition-colors"
                        :title="$t('app.announce_now')"
                        data-testid="sidebar-announce-radio"
                        @click.stop="emit('send-announce')"
                    >
                        <MaterialDesignIcon icon-name="radio" class="size-5" />
                    </button>
                    <button
                        type="button"
                        class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-accent focus-ring-sem transition-colors"
                        :title="$t('app.show_qr')"
                        @click.stop="emit('open-lxmf-qr')"
                    >
                        <MaterialDesignIcon icon-name="qrcode" class="size-5" />
                    </button>
                    <MaterialDesignIcon
                        :icon-name="isExpanded ? 'chevron-up' : 'chevron-down'"
                        class="size-5 text-sem-fg-muted shrink-0"
                    />
                </div>
            </div>
            <div
                v-if="!isCollapsed"
                class="px-3 pb-2 text-[11px] leading-snug text-sem-fg-muted"
                data-testid="sidebar-last-announced"
            >
                <span v-if="config.last_announced_at">
                    {{ $t("app.last_announced", { time: lastAnnouncedLabel }) }}
                </span>
                <span v-else>{{ $t("app.last_announced_never") }}</span>
            </div>
        </div>

        <div
            v-if="isExpanded && !isCollapsed"
            class="divide-y divide-sem-border border-t border-sem-border text-sem-fg"
        >
            <div class="p-2">
                <input
                    :value="displayName"
                    type="text"
                    data-testid="sidebar-display-name"
                    :placeholder="$t('app.display_name_placeholder')"
                    class="input-field w-full min-w-0"
                    @input="emit('update:displayName', $event.target.value)"
                    @keydown.enter.prevent="emit('save-identity')"
                    @blur="emit('save-identity')"
                />
            </div>

            <div class="p-2 space-y-2 text-xs">
                <div>
                    <div class="text-sem-fg-muted">{{ $t("app.identity_hash") }}</div>
                    <button
                        type="button"
                        class="mt-0.5 block w-full truncate text-left font-mono text-[11px] text-sem-fg-muted hover:text-sem-info"
                        :title="config.identity_hash"
                        @click="emit('copy-value', config.identity_hash, $t('app.identity_hash'))"
                    >
                        {{ config.identity_hash }}
                    </button>
                </div>
                <div>
                    <div class="text-sem-fg-muted">{{ $t("app.lxmf_address") }}</div>
                    <button
                        type="button"
                        class="mt-0.5 block w-full truncate text-left font-mono text-[11px] text-sem-fg-muted hover:text-sem-info"
                        :title="config.lxmf_address_hash"
                        @click="emit('copy-value', config.lxmf_address_hash, $t('app.lxmf_address'))"
                    >
                        {{ config.lxmf_address_hash }}
                    </button>
                </div>
            </div>

            <div class="p-2">
                <label class="block text-xs text-sem-fg-muted mb-1">
                    {{ $t("app.announce_interval") }}
                </label>
                <select
                    :value="config.auto_announce_interval_seconds"
                    class="bg-sem-surface-muted border border-sem-border text-sem-fg text-sm rounded-lg focus:ring-sem-accent focus:border-sem-accent block w-full p-2.5 dark:focus:ring-sem-info dark:focus:border-sem-info"
                    @change="emit('announce-interval-change', Number($event.target.value))"
                >
                    <option :value="0">{{ $t("app.disabled") }}</option>
                    <option :value="MIN_ANNOUNCE_INTERVAL_SECONDS">{{ $t("app.announce_interval_15m") }}</option>
                    <option :value="1800">{{ $t("app.announce_interval_30m") }}</option>
                    <option :value="3600">{{ $t("app.announce_interval_1h") }}</option>
                    <option :value="10800">{{ $t("app.announce_interval_3h") }}</option>
                    <option :value="DEFAULT_ANNOUNCE_INTERVAL_SECONDS">{{ $t("app.announce_interval_6h") }}</option>
                    <option :value="43200">{{ $t("app.announce_interval_12h") }}</option>
                    <option :value="MAX_ANNOUNCE_INTERVAL_SECONDS">{{ $t("app.announce_interval_24h") }}</option>
                </select>
            </div>

            <div class="p-2">
                <RouterLink
                    :to="{ name: 'identities' }"
                    class="text-xs font-semibold text-sem-info hover:text-sem-info"
                >
                    {{ $t("app.manage_identities") }}
                </RouterLink>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useRouter } from "vue-router";
import {
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    MAX_ANNOUNCE_INTERVAL_SECONDS,
    MIN_ANNOUNCE_INTERVAL_SECONDS,
} from "../../js/constants";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";

const props = withDefaults(
    defineProps<{
        config: Record<string, any>;
        displayName?: string;
        identityLabel: string;
        lastAnnouncedLabel?: string;
        isCollapsed?: boolean;
    }>(),
    {
        displayName: "",
        lastAnnouncedLabel: "",
        isCollapsed: false,
    }
);

const emit = defineEmits<{
    "update:displayName": [value: string];
    "save-identity": [];
    "send-announce": [];
    "announce-interval-change": [...args: any[]];
    "copy-value": [...args: any[]];
    "open-lxmf-qr": [];
}>();

const router = useRouter();

const isExpanded = ref(false);

watch(
    () => props.isCollapsed,
    (collapsed) => {
        if (collapsed) {
            isExpanded.value = false;
        }
    }
);

function onAccountChipClick() {
    if (props.isCollapsed) {
        router.push({ name: "identities" });
        return;
    }
    isExpanded.value = !isExpanded.value;
}
</script>
