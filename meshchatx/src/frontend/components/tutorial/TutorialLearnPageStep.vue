<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Step 6: Learn & Create -->
    <div class="tutorial-step max-w-3xl">
        <header class="tutorial-step-header">
            <div class="tutorial-step-icon tutorial-step-icon--info">
                <MaterialDesignIcon icon-name="lightbulb-on" class="size-6" />
            </div>
            <div class="min-w-0">
                <h2 class="tutorial-step-title">{{ $t("tutorial.learn_create") }}</h2>
                <p class="tutorial-step-desc">{{ $t("tutorial.learn_create_desc_page") }}</p>
            </div>
        </header>

        <div class="mx-auto flex w-full max-w-2xl flex-col gap-4">
            <div class="tutorial-card">
                <div class="flex items-start gap-4">
                    <span class="tutorial-icon-tile bg-sem-accent/10 text-sem-accent">
                        <MaterialDesignIcon icon-name="book-open-variant" class="size-5" />
                    </span>
                    <div class="min-w-0 flex-1">
                        <div class="font-bold text-sem-fg">{{ $t("tutorial.documentation") }}</div>
                        <p class="mt-0.5 text-sm text-sem-fg-muted">
                            {{ $t("tutorial.documentation_desc_page") }}
                        </p>
                        <div class="mt-3 flex flex-wrap gap-2">
                            <a
                                href="/meshchatx-docs/index.html"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="tutorial-mini-btn tutorial-mini-btn--primary"
                            >
                                {{ $t("tutorial.read_meshchatx_docs") }}
                            </a>
                            <a
                                :href="reticulumBundledDocsUrl"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="tutorial-mini-btn tutorial-mini-btn--secondary"
                            >
                                {{ $t("tutorial.reticulum_manual") }}
                            </a>
                        </div>
                    </div>
                </div>
            </div>

            <div class="tutorial-card">
                <div class="flex items-start gap-4">
                    <span class="tutorial-icon-tile bg-sem-warning/10 text-sem-warning">
                        <MaterialDesignIcon icon-name="file-document-edit-outline" class="size-5" />
                    </span>
                    <div class="min-w-0 flex-1">
                        <div class="font-bold text-sem-fg">{{ $t("tutorial.micron_editor") }}</div>
                        <p class="mt-0.5 text-sm text-sem-fg-muted">
                            {{ $t("tutorial.micron_editor_desc_page") }}
                        </p>
                        <div class="mt-3 flex flex-wrap gap-2">
                            <button
                                type="button"
                                class="tutorial-mini-btn tutorial-mini-btn--primary"
                                @click="gotoRoute('micron-editor')"
                            >
                                {{ $t("tutorial.open_micron_editor") }}
                            </button>
                            <button
                                type="button"
                                class="tutorial-mini-btn tutorial-mini-btn--secondary"
                                @click="gotoRoute('mesh-server')"
                            >
                                {{ $t("tutorial.open_mesh_server") }}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div
                class="tutorial-link-card"
                role="button"
                tabindex="0"
                @click="gotoRoute('identities')"
                @keydown.enter="gotoRoute('identities')"
            >
                <span class="tutorial-icon-tile bg-sem-info/10 text-sem-info">
                    <MaterialDesignIcon icon-name="account-multiple-outline" class="size-5" />
                </span>
                <span class="min-w-0 flex-1">
                    <span class="block font-bold text-sem-fg">
                        {{ $t("tutorial.identities_card_title") }}
                    </span>
                    <span class="mt-0.5 block text-sm text-sem-fg-muted">
                        {{ $t("tutorial.identities_card_desc_page") }}
                    </span>
                </span>
                <MaterialDesignIcon icon-name="chevron-right" class="mt-1 size-5 shrink-0 text-sem-fg-muted" />
            </div>

            <div
                class="tutorial-link-card"
                role="button"
                tabindex="0"
                @click="gotoRoute('archives')"
                @keydown.enter="gotoRoute('archives')"
            >
                <span class="tutorial-icon-tile bg-sem-success/10 text-sem-success">
                    <MaterialDesignIcon icon-name="archive-outline" class="size-5" />
                </span>
                <span class="min-w-0 flex-1">
                    <span class="block font-bold text-sem-fg">{{ $t("tutorial.archiver") }}</span>
                    <span class="mt-0.5 block text-sm text-sem-fg-muted">
                        {{ $t("tutorial.archiver_desc_page") }}
                    </span>
                </span>
                <MaterialDesignIcon icon-name="chevron-right" class="mt-1 size-5 shrink-0 text-sem-fg-muted" />
            </div>
        </div>

        <div class="mx-auto w-full max-w-2xl">
            <p class="mb-3 text-center text-xs font-semibold text-sem-fg-muted">
                {{ $t("tutorial.learn_create_more") }}
            </p>
            <div class="grid grid-cols-2 gap-2.5">
                <div
                    class="tutorial-mini-card"
                    role="button"
                    tabindex="0"
                    @click="gotoRoute('nomadnetwork')"
                    @keydown.enter="gotoRoute('nomadnetwork')"
                >
                    <MaterialDesignIcon icon-name="earth" class="size-5 shrink-0 text-sem-info" />
                    <span class="min-w-0">
                        <span class="block text-xs font-bold leading-tight text-sem-fg">
                            {{ $t("tutorial.paper_messages") }}
                        </span>
                        <span class="mt-0.5 block text-[11px] leading-snug text-sem-fg-muted line-clamp-3">
                            {{ $t("tutorial.paper_messages_desc") }}
                        </span>
                    </span>
                </div>

                <div
                    class="tutorial-mini-card"
                    role="button"
                    tabindex="0"
                    @click="gotoRoute('messages')"
                    @keydown.enter="gotoRoute('messages')"
                >
                    <MaterialDesignIcon icon-name="message-text-outline" class="size-5 shrink-0 text-sem-success" />
                    <span class="min-w-0">
                        <span class="block text-xs font-bold leading-tight text-sem-fg">
                            {{ $t("tutorial.send_messages") }}
                        </span>
                        <span class="mt-0.5 block text-[11px] leading-snug text-sem-fg-muted line-clamp-3">
                            {{ $t("tutorial.send_messages_desc") }}
                        </span>
                    </span>
                </div>

                <div
                    class="tutorial-mini-card"
                    role="button"
                    tabindex="0"
                    @click="gotoRoute('network-visualiser')"
                    @keydown.enter="gotoRoute('network-visualiser')"
                >
                    <MaterialDesignIcon icon-name="hub" class="size-5 shrink-0 text-sem-success" />
                    <span class="min-w-0">
                        <span class="block text-xs font-bold leading-tight text-sem-fg">
                            {{ $t("tutorial.explore_nodes") }}
                        </span>
                        <span class="mt-0.5 block text-[11px] leading-snug text-sem-fg-muted line-clamp-3">
                            {{ $t("tutorial.explore_nodes_desc") }}
                        </span>
                    </span>
                </div>

                <div
                    class="tutorial-mini-card"
                    role="button"
                    tabindex="0"
                    @click="gotoRoute('call')"
                    @keydown.enter="gotoRoute('call')"
                >
                    <MaterialDesignIcon icon-name="phone-in-talk-outline" class="size-5 shrink-0 text-sem-danger" />
                    <span class="min-w-0">
                        <span class="block text-xs font-bold leading-tight text-sem-fg">
                            {{ $t("tutorial.voice_calls") }}
                        </span>
                        <span class="mt-0.5 block text-[11px] leading-snug text-sem-fg-muted line-clamp-3">
                            {{ $t("tutorial.voice_calls_desc") }}
                        </span>
                    </span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    reticulumBundledDocsUrl: {
        validator: (value) => value == null || typeof value === "string",
    },
    gotoRoute: {
        type: Function,
        required: true,
    },
});
</script>
