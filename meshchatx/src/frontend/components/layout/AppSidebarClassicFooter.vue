<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-if="config">
        <div class="bg-sem-surface border-t border-sem-border">
            <div
                class="flex items-center gap-2 text-sem-fg cursor-pointer"
                :class="isCollapsed ? 'justify-center p-2' : 'p-3'"
                @click="isShowingMyIdentitySection = !isShowingMyIdentitySection"
            >
                <div class="shrink-0">
                    <RouterLink :to="{ name: 'profile.icon' }" @click.stop>
                        <LxmfUserIcon
                            :icon-name="config.lxmf_user_icon_name"
                            :icon-foreground-colour="config.lxmf_user_icon_foreground_colour"
                            :icon-background-colour="config.lxmf_user_icon_background_colour"
                            icon-class="size-7"
                        />
                    </RouterLink>
                </div>
                <div v-if="!isCollapsed" class="min-w-0 flex-1 text-sem-fg truncate" :title="identityLabel">
                    {{ identityLabel }}
                </div>
            </div>
            <div
                v-if="isShowingMyIdentitySection && !isCollapsed"
                class="divide-y divide-sem-border text-sem-fg border-t border-sem-border"
            >
                <div class="p-2">
                    <input
                        :value="displayName"
                        type="text"
                        data-testid="sidebar-display-name"
                        :placeholder="$t('app.display_name_placeholder')"
                        class="input-field w-full"
                        @input="emit('update:displayName', $event.target.value)"
                        @keydown.enter.prevent="emit('save-identity')"
                        @blur="emit('save-identity')"
                    />
                </div>
                <div class="p-2 overflow-hidden text-xs">
                    <div>{{ $t("app.identity_hash") }}</div>
                    <div
                        class="min-w-0 text-[10px] text-sem-fg-muted truncate font-mono cursor-pointer"
                        :title="config.identity_hash"
                        @click="emit('copy-value', config.identity_hash, $t('app.identity_hash'))"
                    >
                        {{ config.identity_hash }}
                    </div>
                </div>
                <div class="p-2 overflow-hidden text-xs">
                    <div>{{ $t("app.lxmf_address") }}</div>
                    <div class="flex min-w-0 items-center gap-1">
                        <div
                            class="min-w-0 flex-1 text-[10px] text-sem-fg-muted truncate font-mono cursor-pointer"
                            :title="config.lxmf_address_hash"
                            @click="emit('copy-value', config.lxmf_address_hash, $t('app.lxmf_address'))"
                        >
                            {{ config.lxmf_address_hash }}
                        </div>
                        <button
                            type="button"
                            class="shrink-0 rounded-lg p-1 text-sem-fg-muted hover:text-sem-info transition-colors"
                            :title="$t('app.show_qr')"
                            @click.stop="emit('open-lxmf-qr')"
                        >
                            <MaterialDesignIcon icon-name="qrcode" class="size-4" />
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <div class="bg-sem-surface border-t border-sem-border">
            <div
                class="flex items-center gap-2 text-sem-fg cursor-pointer"
                :class="isCollapsed ? 'justify-center p-2' : 'p-3'"
                data-testid="sidebar-announce-header"
                @click="isShowingAnnounceSection = !isShowingAnnounceSection"
            >
                <button
                    type="button"
                    class="flex shrink-0 items-center justify-center rounded-md border-0 bg-transparent p-0 text-inherit cursor-pointer"
                    :title="$t('app.announce_now')"
                    data-testid="sidebar-announce-radio"
                    @click.stop="emit('send-announce')"
                >
                    <MaterialDesignIcon icon-name="radio" class="size-6" />
                </button>
                <div v-if="!isCollapsed" class="min-w-0 flex-1 truncate">
                    {{ $t("app.announce") }}
                </div>
                <div v-if="!isCollapsed" class="ml-auto shrink-0">
                    <button
                        type="button"
                        class="inline-flex items-center gap-x-1 rounded-md border border-sem-border bg-sem-surface-muted px-2 py-1 text-sm font-semibold text-sem-fg shadow-xs hover:bg-sem-surface-raised focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sem-focus"
                        @click.stop="emit('send-announce')"
                    >
                        {{ $t("app.announce_now") }}
                    </button>
                </div>
            </div>
            <div
                v-if="isShowingAnnounceSection && !isCollapsed"
                class="divide-y divide-sem-border text-sem-fg border-t border-sem-border"
            >
                <div class="p-2">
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
                    <div class="text-[10px] leading-snug text-sem-fg-muted mt-1" data-testid="sidebar-last-announced">
                        <span v-if="config.last_announced_at">
                            {{ $t("app.last_announced", { time: lastAnnouncedLabel }) }}
                        </span>
                        <span v-else>{{ $t("app.last_announced_never") }}</span>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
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

const isShowingMyIdentitySection = ref(true);
const isShowingAnnounceSection = ref(true);

watch(
    () => props.isCollapsed,
    (collapsed) => {
        if (collapsed) {
            isShowingMyIdentitySection.value = false;
            isShowingAnnounceSection.value = false;
        }
    }
);
</script>
