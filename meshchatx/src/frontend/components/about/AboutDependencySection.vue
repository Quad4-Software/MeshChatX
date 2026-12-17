<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Dependency Chain -->
    <div v-if="appInfo" class="about-section">
        <div class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] mb-8 flex items-center gap-2">
            <MaterialDesignIcon icon-name="link-variant" class="size-3.5" />
            {{ $t("about.dependency_chain") }}
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 relative min-w-0">
            <div class="flex flex-col space-y-8 min-w-0">
                <div class="flex items-center gap-5">
                    <div
                        class="w-12 h-12 rounded-2xl bg-sem-accent/10 flex items-center justify-center border border-sem-accent/20 shadow-xs"
                    >
                        <img :src="logoUrl" class="w-7 h-7 object-contain" />
                    </div>
                    <div>
                        <div class="text-sm font-black text-sem-fg">
                            {{ $t("about.app_name") }}
                        </div>
                        <div class="text-xs font-mono font-bold text-sem-fg-muted">v{{ aboutDisplayVersion }}</div>
                    </div>
                </div>
                <div class="flex items-center gap-5 pl-5 border-l-2 border-sem-border ml-6 relative">
                    <div
                        class="absolute left-[-2px] top-0 bottom-0 w-[2px] bg-linear-to-b from-blue-500 to-emerald-500"
                    ></div>
                    <div
                        class="w-12 h-12 rounded-2xl bg-sem-warning/15 flex items-center justify-center border border-sem-success text-sem-success shadow-xs"
                    >
                        <MaterialDesignIcon icon-name="robot" class="size-6" />
                    </div>
                    <div>
                        <div class="text-sm font-black text-sem-fg leading-tight">LXMFy</div>
                        <div class="text-xs font-mono font-bold text-sem-fg-muted mt-1">
                            v{{ (appInfo.dependencies && appInfo.dependencies.lxmfy) || "unknown" }}
                        </div>
                    </div>
                </div>
                <div class="flex items-center gap-5 pl-5 border-l-2 border-sem-border ml-6 relative">
                    <div
                        class="absolute left-[-2px] top-0 bottom-0 w-[2px] bg-linear-to-b from-emerald-500 to-purple-500"
                    ></div>
                    <div
                        class="w-12 h-12 rounded-2xl bg-purple-500/10 flex items-center justify-center border border-purple-500/20 text-sem-info shadow-xs"
                    >
                        <MaterialDesignIcon icon-name="message-text" class="size-6" />
                    </div>
                    <div>
                        <div class="text-sm font-black text-sem-fg leading-tight">LXMF</div>
                        <div class="text-xs font-mono font-bold text-sem-fg-muted mt-1">
                            v{{ appInfo.lxmf_version }}
                        </div>
                    </div>
                </div>
                <div
                    v-if="appInfo.lxst_version"
                    class="flex items-center gap-5 pl-5 border-l-2 border-sem-border ml-6 relative"
                >
                    <div
                        class="absolute left-[-2px] top-0 bottom-0 w-[2px] bg-linear-to-b from-purple-500 to-rose-500"
                    ></div>
                    <div
                        class="w-12 h-12 rounded-2xl bg-rose-500/10 flex items-center justify-center border border-rose-500/20 text-sem-info shadow-xs"
                    >
                        <MaterialDesignIcon icon-name="phone" class="size-6" />
                    </div>
                    <div>
                        <div class="text-sm font-black text-sem-fg leading-tight">LXST</div>
                        <div class="text-xs font-mono font-bold text-sem-fg-muted mt-1">
                            v{{ appInfo.lxst_version }}
                        </div>
                    </div>
                </div>
                <div class="flex items-center gap-5 pl-5 border-l-2 border-sem-border ml-6 relative">
                    <div
                        class="absolute left-[-2px] top-0 bottom-0 w-[2px] bg-linear-to-b from-rose-500 to-indigo-500"
                    ></div>
                    <div
                        class="w-12 h-12 rounded-2xl bg-sem-warning/15 flex items-center justify-center border border-indigo-500/20 text-sem-info shadow-xs"
                    >
                        <MaterialDesignIcon icon-name="lan" class="size-6" />
                    </div>
                    <div>
                        <div class="text-sm font-black text-sem-fg leading-tight">RNS</div>
                        <div class="flex flex-wrap items-center gap-2 mt-1 min-w-0">
                            <div class="text-xs font-mono font-bold text-sem-fg-muted shrink-0">
                                v{{ appInfo.rns_version }}
                            </div>
                            <div
                                :class="[
                                    appInfo.is_connected_to_shared_instance
                                        ? 'bg-sem-accent/10 text-sem-accent border-sem-accent/20'
                                        : 'bg-sem-warning/15 text-sem-success border-sem-success',
                                ]"
                                class="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-sm border max-w-full wrap-break-word"
                            >
                                {{
                                    appInfo.is_connected_to_shared_instance
                                        ? $t("about.shared_instance_badge", {
                                              address: appInfo.shared_instance_address || $t("about.path_unknown"),
                                          })
                                        : $t("about.main_instance_badge")
                                }}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="space-y-8 min-w-0">
                <div
                    v-if="runtimeInfo"
                    class="py-4 sm:p-5 border-t border-sem-border/60 sm:border sm:rounded-2xl sm:bg-black/2 dark:sm:bg-white/2 min-w-0"
                >
                    <div class="text-[10px] font-black text-black dark:text-white uppercase tracking-[0.2em] mb-4">
                        {{ $t("about.core_runtime") }}
                    </div>
                    <div class="grid grid-cols-2 gap-x-6 gap-y-4">
                        <div v-if="runtimeInfo.shell" class="flex flex-col">
                            <span class="text-[9px] font-black text-black dark:text-white uppercase leading-none">{{
                                $t("about.shell_runtime")
                            }}</span>
                            <span
                                class="text-[11px] font-mono font-bold mt-1.5 text-black dark:text-white tracking-tight"
                                >{{ runtimeInfo.shell }} v{{ runtimeInfo.wailsVersion }}</span
                            >
                        </div>
                        <div v-if="runtimeInfo.webview" class="flex flex-col">
                            <span class="text-[9px] font-black text-black dark:text-white uppercase leading-none">{{
                                $t("about.webview_runtime")
                            }}</span>
                            <span
                                class="text-[11px] font-mono font-bold mt-1.5 text-black dark:text-white tracking-tight"
                                >{{ runtimeInfo.webview }}</span
                            >
                        </div>
                        <div v-if="runtimeInfo.os" class="flex flex-col">
                            <span class="text-[9px] font-black text-black dark:text-white uppercase leading-none">{{
                                $t("about.platform_runtime")
                            }}</span>
                            <span
                                class="text-[11px] font-mono font-bold mt-1.5 text-black dark:text-white tracking-tight"
                                >{{ runtimeInfo.os }}/{{ runtimeInfo.arch }}</span
                            >
                        </div>
                    </div>
                </div>

                <div v-if="appInfo.dependencies" class="pt-2">
                    <div class="text-[10px] font-black text-black dark:text-white uppercase tracking-[0.2em] mb-4">
                        {{ $t("about.backend_stack") }}
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
                        <div v-for="(version, name) in appInfo.dependencies" :key="name" class="flex flex-col">
                            <span
                                class="text-[9px] font-black text-black dark:text-white uppercase truncate leading-none"
                                >{{ name.replace("_", " ") }}</span
                            >
                            <span
                                class="text-[10px] font-mono font-bold mt-1.5 text-black dark:text-white tracking-tight"
                                >v{{ version }}</span
                            >
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    appInfo: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        default: null,
    },
    logoUrl: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    aboutDisplayVersion: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    runtimeInfo: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        default: null,
    },
});
</script>
