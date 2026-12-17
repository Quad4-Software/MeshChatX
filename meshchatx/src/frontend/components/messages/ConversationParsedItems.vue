<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- parsed items (contacts / paper messages) -->
    <div v-if="parsedItems" class="mt-2 space-y-2">
        <!-- contact -->
        <div
            v-if="parsedItems.contact"
            class="flex flex-col gap-2 p-3 rounded-xl border"
            :class="
                chatItem.is_outbound
                    ? cv.isThemeOutboundBubble(chatItem)
                        ? 'bg-sem-surface/10 border-white/20'
                        : 'bg-black/5 border-black/10'
                    : 'bg-sem-surface-muted border-sem-info/20'
            "
        >
            <div
                class="flex items-center gap-2"
                :class="
                    chatItem.is_outbound
                        ? cv.isThemeOutboundBubble(chatItem)
                            ? 'text-white'
                            : 'text-sem-fg'
                        : 'text-sem-info'
                "
            >
                <MaterialDesignIcon icon-name="account-plus-outline" class="size-5" />
                <span class="text-sm font-bold">{{ $t("messages.contact_shared") }}</span>
            </div>
            <div class="flex items-center gap-3">
                <LxmfUserIcon
                    v-if="parsedItems.contact.lxmf_user_icon || parsedItems.contact.custom_image"
                    :custom-image="parsedItems.contact.custom_image || ''"
                    :icon-name="parsedItems.contact.lxmf_user_icon?.icon_name || ''"
                    :icon-foreground-colour="parsedItems.contact.lxmf_user_icon?.foreground_colour || ''"
                    :icon-background-colour="parsedItems.contact.lxmf_user_icon?.background_colour || ''"
                    icon-class="size-9"
                />
                <div class="flex-1 min-w-0">
                    <div
                        class="text-sm font-bold truncate"
                        :class="
                            chatItem.is_outbound
                                ? cv.isThemeOutboundBubble(chatItem)
                                    ? 'text-white'
                                    : 'text-sem-fg'
                                : 'text-sem-fg'
                        "
                    >
                        {{ parsedItems.contact.name }}
                    </div>
                    <div
                        class="text-[10px] font-mono truncate"
                        :class="
                            chatItem.is_outbound
                                ? cv.isThemeOutboundBubble(chatItem)
                                    ? 'text-white/70'
                                    : 'text-sem-fg-muted'
                                : 'text-sem-fg-muted'
                        "
                    >
                        {{ parsedItems.contact.hash }}
                    </div>
                    <div
                        v-if="parsedItems.contact.lxmf_address"
                        class="text-[9px] font-mono truncate"
                        :class="
                            chatItem.is_outbound
                                ? cv.isThemeOutboundBubble(chatItem)
                                    ? 'text-white/60'
                                    : 'text-sem-fg-muted'
                                : 'text-sem-fg-muted'
                        "
                    >
                        LXMF: {{ parsedItems.contact.lxmf_address }}
                    </div>
                    <div
                        v-if="parsedItems.contact.lxst_address"
                        class="text-[9px] font-mono truncate"
                        :class="
                            chatItem.is_outbound
                                ? cv.isThemeOutboundBubble(chatItem)
                                    ? 'text-white/60'
                                    : 'text-sem-fg-muted'
                                : 'text-sem-fg-muted'
                        "
                    >
                        LXST: {{ parsedItems.contact.lxst_address }}
                    </div>
                </div>
            </div>
            <button
                v-if="!chatItem.is_outbound"
                type="button"
                class="w-full py-2 bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text rounded-lg text-xs font-bold transition-colors shadow-xs"
                @click="
                    cv.addContact(
                        parsedItems.contact.name,
                        parsedItems.contact.hash,
                        parsedItems.contact.lxmf_address,
                        parsedItems.contact.lxst_address,
                        parsedItems.contact.lxmf_user_icon
                    )
                "
            >
                Add to Contacts
            </button>
        </div>

        <!-- paper message auto-conversion -->
        <div
            v-if="parsedItems.paperMessage"
            class="flex flex-col gap-2 p-3 rounded-xl border"
            :class="
                chatItem.is_outbound
                    ? cv.isThemeOutboundBubble(chatItem)
                        ? 'bg-sem-surface/10 border-white/20'
                        : 'bg-black/5 border-black/10'
                    : cv.isPaperMessageIngested(chatItem)
                      ? 'bg-sem-success/5 border-sem-success/20'
                      : 'bg-sem-success/5 border-sem-success/10'
            "
        >
            <div
                class="flex items-center gap-2"
                :class="
                    chatItem.is_outbound
                        ? cv.isThemeOutboundBubble(chatItem)
                            ? 'text-white'
                            : 'text-sem-fg'
                        : 'text-sem-success'
                "
            >
                <MaterialDesignIcon
                    :icon-name="cv.isPaperMessageIngested(chatItem) ? 'qrcode' : 'qrcode-scan'"
                    class="size-5"
                />
                <span class="text-sm font-bold">{{
                    cv.isPaperMessageIngested(chatItem)
                        ? $t("messages.paper_message_ingested")
                        : $t("messages.paper_message_detected")
                }}</span>
                <MaterialDesignIcon
                    v-if="cv.isPaperMessageIngested(chatItem)"
                    icon-name="check-circle"
                    class="size-4 text-sem-success"
                />
            </div>
            <p
                class="text-xs leading-relaxed"
                :class="
                    chatItem.is_outbound
                        ? cv.isThemeOutboundBubble(chatItem)
                            ? 'text-white/80'
                            : 'text-sem-fg-muted'
                        : 'text-sem-success/80 text-sem-fg-muted'
                "
            >
                {{
                    cv.isPaperMessageIngested(chatItem)
                        ? $t("messages.paper_message_ingested_desc")
                        : $t("messages.paper_message_detected_desc")
                }}
            </p>
            <button
                v-if="!chatItem.is_outbound && !cv.isPaperMessageIngested(chatItem)"
                type="button"
                class="w-full py-2 bg-sem-action-success hover:bg-sem-action-success-hover text-sem-action-success-text rounded-lg text-xs font-bold transition-colors shadow-xs"
                @click="cv.ingestPaperMessage(parsedItems.paperMessage, chatItem.lxmf_message.hash)"
            >
                {{ $t("messages.paper_message_ingest") }}
            </button>
        </div>

        <div
            v-if="parsedItems.mapLink"
            class="flex flex-col gap-2 p-3 rounded-xl bg-sem-info/5 border border-sem-info/20"
        >
            <div class="flex items-center gap-2 text-sem-info">
                <MaterialDesignIcon icon-name="map-marker-radius" class="size-5" />
                <span class="text-sm font-bold">{{
                    parsedItems.mapLink.kind === "ping"
                        ? $t("messages.map_link_ping_title")
                        : $t("messages.map_link_share_title")
                }}</span>
            </div>
            <div class="text-[10px] font-mono text-sem-info break-all">
                {{ parsedItems.mapLink.parsed.lat.toFixed(5) }},
                {{ parsedItems.mapLink.parsed.lon.toFixed(5) }}
                (z{{ parsedItems.mapLink.parsed.zoom }})
            </div>
            <button
                type="button"
                class="w-full py-2 bg-sem-action-info hover:bg-sem-action-info-hover text-sem-action-info-text rounded-lg text-xs font-bold transition-colors shadow-xs"
                @click="cv.openMapShareFromParsed(parsedItems.mapLink.parsed)"
            >
                {{ $t("messages.map_link_open") }}
            </button>
            <button
                type="button"
                class="w-full py-2 bg-sem-surface border border-sem-info/20 text-sem-info rounded-lg text-xs font-bold"
                @click="cv.copyMapShareUri(parsedItems.mapLink.uri)"
            >
                {{ $t("messages.map_link_copy_uri") }}
            </button>
        </div>

        <div
            v-if="parsedItems.relayLink"
            class="flex flex-col gap-2 p-3 rounded-xl bg-sem-info/15 dark:bg-sem-info/15 border border-sem-info dark:border-sem-info"
        >
            <div class="flex items-center gap-2 text-violet-800 dark:text-sem-info">
                <MaterialDesignIcon icon-name="forum-outline" class="size-5" />
                <span class="text-sm font-bold">{{
                    parsedItems.relayLink.parsed.room
                        ? $t("messages.relay_link_room_title")
                        : $t("messages.relay_link_hub_title")
                }}</span>
            </div>
            <div
                v-if="parsedItems.relayLink.parsed.name"
                class="text-xs font-semibold text-violet-900/90 dark:text-violet-200/90 truncate"
            >
                {{ parsedItems.relayLink.parsed.name }}
            </div>
            <div v-if="parsedItems.relayLink.parsed.room" class="text-xs text-violet-900/80 dark:text-violet-200/90">
                #{{ parsedItems.relayLink.parsed.room }}
            </div>
            <div class="text-[10px] font-mono text-violet-900/80 dark:text-violet-200/90 break-all">
                {{ parsedItems.relayLink.parsed.hub }}
            </div>
            <button
                type="button"
                class="w-full py-2 bg-sem-info hover:bg-sem-info text-white rounded-lg text-xs font-bold transition-colors shadow-xs"
                @click="cv.openRelayShareFromParsed(parsedItems.relayLink.parsed)"
            >
                {{ $t("messages.relay_link_join") }}
            </button>
            <button
                type="button"
                class="w-full py-2 bg-sem-surface border border-sem-info dark:border-sem-info text-sem-info text-sem-info rounded-lg text-xs font-bold"
                @click="cv.copyRelayShareUri(parsedItems.relayLink.uri)"
            >
                {{ $t("messages.relay_link_copy_uri") }}
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";

defineOptions({ name: "ConversationParsedItems" });

defineProps({
    parsedItems: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    chatItem: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    cv: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
});
</script>
