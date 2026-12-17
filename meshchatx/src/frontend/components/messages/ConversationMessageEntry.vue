<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <ConversationImageGroup v-if="entry.type === 'imageGroup'" :entry="entry" :cv="cv" />
    <div
        v-else-if="entry.type === 'dateDivider'"
        class="flex items-center justify-center gap-3 w-full max-w-full my-3 shrink-0 px-2 select-none"
        role="separator"
        :aria-label="cv.formatDateDividerLabel(entry.dayKey)"
    >
        <span class="h-px w-10 shrink-0 bg-sem-surface-raised/85 sm:w-14 dark:bg-zinc-600/70" aria-hidden="true" />
        <span
            class="max-w-[min(100%,18rem)] text-center text-[11px] font-medium leading-snug tracking-wide text-sem-fg-muted/95 text-sem-fg-muted/95"
        >
            {{ cv.formatDateDividerLabel(entry.dayKey) }}
        </span>
        <span class="h-px w-10 shrink-0 bg-sem-surface-raised/85 sm:w-14 dark:bg-zinc-600/70" aria-hidden="true" />
    </div>
    <div
        v-for="chatItem in [entry.chatItem]"
        v-else
        :id="cv.isImageOnlyMessage(chatItem) ? `message-${chatItem.lxmf_message.hash}` : undefined"
        :key="chatItem.lxmf_message.hash"
        class="flex flex-col max-w-[85%] sm:max-w-[75%] md:max-lg:max-w-[70%] lg:max-w-[65%] mb-2 group min-w-0 shrink-0 [overflow-anchor:none]"
        :class="{
            'ml-auto items-end': chatItem.is_outbound,
            'mr-auto items-start': !chatItem.is_outbound,
        }"
        @contextmenu="cv.onMessageContextMenu($event, chatItem, false)"
    >
        <ConversationStandaloneImage :chat-item="chatItem" :cv="cv" />
        <ConversationImageOnlyTime :chat-item="chatItem" :cv="cv" :entry="entry" />

        <ConversationMessageBubble
            :chat-item="chatItem"
            :cv="cv"
            :entry="entry"
            :parsed-items="parsedItems"
            :bubble-vm="bubbleVm"
        />

        <!-- expanded message details -->
        <div
            v-if="cv.expandedMessageInfo === chatItem.lxmf_message.hash"
            class="mt-2 px-1 text-xs text-sem-fg-muted space-y-0.5"
        >
            <div
                v-for="(line, index) in cv.getMessageInfoLines(chatItem.lxmf_message, chatItem.is_outbound)"
                :key="index"
                class="break-all"
            >
                {{ line }}
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed } from "vue";
import ConversationImageGroup from "./ConversationImageGroup.vue";
import ConversationImageOnlyTime from "./ConversationImageOnlyTime.vue";
import ConversationStandaloneImage from "./ConversationStandaloneImage.vue";
import ConversationMessageBubble from "./ConversationMessageBubble.vue";

defineOptions({ name: "ConversationMessageEntry" });

const props = defineProps({
    entry: {
        type: Object,
        required: true,
    },
    cv: {
        type: Object,
        required: true,
    },
});

const parsedItems = computed(() => props.cv.getParsedItems(props.entry?.chatItem));
const bubbleVm = computed(() => props.cv.bubbleViewModel(props.entry?.chatItem));
</script>
