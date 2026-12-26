<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <AppModal
        v-if="!isPage"
        v-model="visible"
        :fullscreen="dialogFullscreen"
        :max-width="800"
        :show-close="true"
        panel-class="border-0"
        body-class="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 py-6 sm:px-6 sm:py-8"
        @close="close"
    >
        <template #header>
            <div class="flex min-w-0 flex-1 items-center">
                <img :src="logoUrl" class="mr-3 size-8 object-contain" alt="Logo" />
                <h2 class="text-xl font-bold tracking-tight text-sem-fg">
                    {{ $t("app.changelog_title", "What's New") }}
                </h2>
                <span
                    v-if="version"
                    class="ml-3 inline-flex h-5 items-center rounded-xs bg-sem-action-primary px-2 text-[10px] font-black uppercase tracking-tighter text-sem-action-primary-text"
                >
                    v{{ version }}
                </span>
            </div>
        </template>

        <div v-if="loading">
            <LoadingState message="Loading changelog..." />
        </div>

        <div v-else-if="error" class="flex flex-col items-center justify-center space-y-4 py-10 text-center">
            <MaterialDesignIcon icon-name="alert-circle-outline" class="size-16 text-sem-danger" />
            <div class="text-lg font-bold text-sem-danger">{{ error }}</div>
            <button type="button" class="primary-chip px-6!" @click="fetchChangelog">Retry</button>
        </div>

        <div v-else class="changelog-content prose max-w-none dark:prose-invert text-sem-fg">
            <!-- eslint-disable-next-line vue/no-v-html -- sanitized via sanitizeTrustedHtml -->
            <div v-html="changelogHtml"></div>
        </div>

        <template #actions>
            <div class="flex w-full flex-wrap items-center gap-y-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <div class="flex min-w-0 flex-col gap-1">
                    <label class="flex items-center gap-2 text-sm font-medium text-sem-fg-muted">
                        <input
                            v-model="dontShowAgain"
                            type="checkbox"
                            class="rounded-sm border-sem-border text-sem-info focus:ring-sem-accent"
                        />
                        {{ $t("app.do_not_show_again", "Do not show again for this version") }}
                    </label>
                    <label class="flex items-center gap-2 text-sm font-medium text-sem-fg-muted">
                        <input
                            v-model="dontShowEver"
                            type="checkbox"
                            class="rounded-sm border-sem-border text-sem-danger focus:ring-sem-danger"
                        />
                        {{ $t("app.do_not_show_ever", "Do not show ever again") }}
                    </label>
                </div>
                <div class="flex-1" />
                <button type="button" class="primary-chip h-10! rounded-xl! px-8!" @click="close">
                    {{ $t("common.close", "Close") }}
                </button>
            </div>
        </template>
    </AppModal>

    <div v-else class="flex h-full flex-col overflow-hidden bg-sem-surface">
        <div class="flex-1 overflow-y-auto px-6 py-10 md:px-12">
            <div class="mx-auto max-w-4xl">
                <div class="mb-8 flex items-center gap-4">
                    <img :src="logoUrl" class="size-16 object-contain" alt="Logo" />
                    <div>
                        <h1 class="mb-1 text-4xl font-black uppercase tracking-tighter text-sem-fg">
                            {{ $t("app.changelog_title", "What's New") }}
                        </h1>
                        <div class="flex items-center gap-2">
                            <span
                                class="inline-flex h-5 items-center rounded-xs bg-sem-action-primary px-2 text-[10px] font-black text-sem-action-primary-text"
                            >
                                v{{ version }}
                            </span>
                            <span class="text-sm font-medium text-sem-fg-muted">Full release history</span>
                        </div>
                    </div>
                </div>

                <div v-if="loading" class="py-20">
                    <LoadingState />
                </div>

                <div v-else-if="error" class="flex flex-col items-center justify-center space-y-4 py-20 text-center">
                    <MaterialDesignIcon icon-name="alert-circle-outline" class="size-16 text-sem-danger" />
                    <div class="text-lg font-bold text-sem-danger">{{ error }}</div>
                    <button type="button" class="primary-chip px-6!" @click="fetchChangelog">Retry</button>
                </div>

                <div v-else class="changelog-content prose max-w-none pb-20 dark:prose-invert">
                    <!-- eslint-disable-next-line vue/no-v-html -- sanitized via sanitizeTrustedHtml -->
                    <div v-html="changelogHtml"></div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import AppModal from "./AppModal.vue";
import LoadingState from "./LoadingState.vue";
import MaterialDesignIcon from "./MaterialDesignIcon.vue";
import GlobalEmitter from "../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../js/constants";
import { sanitizeTrustedHtml } from "../js/sanitizeTrustedHtml.js";
import logoUrl from "../assets/images/logo.png";

defineOptions({ name: "ChangelogModal" });

const props = withDefaults(
    defineProps<{
        appVersion?: string;
    }>(),
    {
        appVersion: "",
    }
);

const instance = getCurrentInstance();
const injectedRoute = useRoute();

function resolveRoute(): any {
    return (instance?.proxy as any)?.$route ?? injectedRoute;
}

const visible = ref(false);
const loading = ref(true);
const error = ref<string | null>(null);
const changelogHtml = ref("");
const version = ref("");
const dontShowAgain = ref(false);
const dontShowEver = ref(false);
const windowWidth = ref(typeof window !== "undefined" ? window.innerWidth : 1024);

const currentVersion = computed(() => version.value || props.appVersion);
const isPage = computed(() => resolveRoute()?.meta?.isPage === true);
const dialogFullscreen = computed(() => windowWidth.value < 768);

watch(visible, (value) => {
    if (!value) {
        onVisibleUpdate(false);
    }
});

let onWindowResize: (() => void) | null = null;

onMounted(() => {
    onWindowResize = () => {
        windowWidth.value = window.innerWidth;
    };
    window.addEventListener("resize", onWindowResize, { passive: true });
    if (isPage.value) {
        fetchChangelog();
    }
});

onBeforeUnmount(() => {
    if (onWindowResize) {
        window.removeEventListener("resize", onWindowResize);
    }
});

async function show() {
    visible.value = true;
    await fetchChangelog();
}

async function fetchChangelog() {
    loading.value = true;
    error.value = null;
    try {
        const response = await window.api.get(apiPath("/app/changelog"));
        version.value = response.data.version;

        let html = response.data.html;
        html = html.replace(/\[(\d+\.\d+\.\d+)\]/g, '<span class="version-tag">$1</span>');

        changelogHtml.value = sanitizeTrustedHtml(html);
    } catch (e) {
        error.value = "Failed to load changelog.";
        console.error(e);
    } finally {
        loading.value = false;
    }
}

async function close() {
    if (!dontShowEver.value && !dontShowAgain.value) {
        try {
            await window.api.post(apiPath("/app/changelog/seen"), {
                version: currentVersion.value || "0.0.0",
            });
        } catch (e) {
            console.error("Failed to auto-mark changelog as seen:", e);
        }
    } else {
        await markAsSeen();
    }
    visible.value = false;
    GlobalEmitter.emit(EMITTER_EVENTS.CHANGELOG_CLOSED);
}

async function markAsSeen() {
    if (dontShowEver.value) {
        try {
            await window.api.post(apiPath("/app/changelog/seen"), {
                version: "999.999.999",
            });
        } catch (e) {
            console.error("Failed to mark changelog as seen forever:", e);
        }
    } else if (dontShowAgain.value) {
        try {
            await window.api.post(apiPath("/app/changelog/seen"), {
                version: currentVersion.value,
            });
        } catch (e) {
            console.error("Failed to mark changelog as seen for this version:", e);
        }
    }
}

async function onVisibleUpdate(val: boolean) {
    if (!val) {
        await markAsSeen();
    }
}

defineExpose({ show, close, visible });
</script>

<style>
@reference "../style.css";
.changelog-content {
    @apply leading-relaxed min-w-0;
    overflow-wrap: break-word;
}

.changelog-content pre {
    @apply max-w-full overflow-x-auto;
}

.changelog-content code {
    overflow-wrap: anywhere;
}

.changelog-content table {
    @apply block max-w-full overflow-x-auto;
}

.changelog-content img {
    @apply h-auto max-w-full;
}

.changelog-content h1 {
    @apply text-3xl font-black mt-2 mb-6 text-sem-fg tracking-tight uppercase border-b-2 border-sem-border pb-2;
}

.changelog-content h2 {
    @apply flex flex-wrap items-center gap-x-3 gap-y-1 text-xl font-bold mt-8 mb-4 text-sem-fg;
}

.changelog-content h2::before {
    content: "VERSION";
    @apply text-[10px] font-black bg-sem-action-primary text-sem-action-primary-text px-1.5 py-0.5 rounded-xs tracking-tighter;
}

.changelog-content h3 {
    @apply text-lg font-bold mt-6 mb-3 text-sem-accent flex items-center gap-2;
}

.changelog-content h3::before {
    content: "•";
    @apply text-sem-info font-black;
}

.changelog-content p {
    @apply my-4 text-sem-fg-muted leading-relaxed;
}

.changelog-content ul {
    @apply my-6 space-y-3 list-disc pl-6;
}

.changelog-content li {
    @apply text-sem-fg-muted transition-colors hover:text-sem-fg dark:hover:text-white;
}

.changelog-content strong {
    @apply font-bold text-sem-fg;
}

.changelog-content code {
    @apply bg-sem-surface-muted px-1.5 py-0.5 rounded-xs text-sem-info font-mono text-[0.85em] border border-sem-info dark:border-sem-info;
}

.changelog-content hr {
    @apply my-10 border-sem-border;
}

.changelog-content h2 {
    counter-increment: version-counter;
}

.changelog-content h2 {
    @apply py-2 px-4 bg-sem-surface-muted/50 rounded-md border border-sem-border;
}

.changelog-content .version-tag {
    @apply bg-sem-action-primary text-sem-action-primary-text px-2 py-0.5 rounded-xs font-black text-sm tracking-tighter;
}
</style>
