<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <!-- Progress Bar -->
        <div
            v-if="status.status === 'extracting'"
            class="w-full h-1 bg-sem-surface-muted overflow-hidden relative shrink-0"
        >
            <div class="bg-sem-info h-full transition-all duration-300" :style="{ width: status.progress + '%' }"></div>
            <div class="absolute inset-0 bg-sem-info/30 animate-pulse"></div>
        </div>

        <div class="flex-1 relative bg-sem-surface overflow-hidden flex min-h-0">
            <!-- Docs control column -->
            <aside
                class="hidden lg:flex flex-col w-72 shrink-0 border-r border-sem-border bg-sem-canvas/80 dark:bg-sem-surface z-30"
            >
                <div class="p-3 border-b border-sem-border space-y-3 shrink-0">
                    <RouterLink
                        to="/tools"
                        class="inline-flex items-center gap-0.5 rounded-lg -ml-1 pl-0 pr-1.5 py-1.5 text-sm font-medium text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                        :aria-label="$t('tools.back_to_tools')"
                    >
                        <MaterialDesignIcon icon-name="chevron-left" class="size-5 shrink-0" />
                        <span class="truncate max-w-[8rem]">{{ $t("app.tools") }}</span>
                    </RouterLink>

                    <div class="flex bg-sem-surface-muted p-0.5 rounded-lg w-full">
                        <button
                            class="flex-1 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all flex items-center justify-center gap-1.5"
                            :class="
                                activeTab === 'meshchatx'
                                    ? 'bg-sem-surface dark:bg-sem-surface-muted text-sem-accent shadow-xs'
                                    : 'text-sem-fg-muted hover:text-sem-fg dark:hover:text-sem-fg-secondary'
                            "
                            @click="activeTab = 'meshchatx'"
                        >
                            <img :src="meshchatxLogoUrl" alt="" class="w-3.5 h-3.5 object-contain shrink-0" />
                            {{ $t("docs.tab_meshchatx") }}
                        </button>
                        <button
                            class="flex-1 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all flex items-center justify-center gap-1.5"
                            :class="
                                activeTab === 'reticulum'
                                    ? 'bg-sem-surface dark:bg-sem-surface-muted text-sem-accent shadow-xs'
                                    : 'text-sem-fg-muted hover:text-sem-fg dark:hover:text-sem-fg-secondary'
                            "
                            @click="activeTab = 'reticulum'"
                        >
                            <img :src="reticulumLogoUrl" alt="" class="w-3.5 h-3.5 object-contain shrink-0" />
                            {{ $t("docs.tab_reticulum") }}
                        </button>
                    </div>

                    <div v-if="status.has_docs || status.has_meshchatx_docs" class="w-full">
                        <SearchInput
                            v-model="searchQuery"
                            compact
                            :placeholder="$t('docs.search_placeholder')"
                            :loading="isSearching"
                            @update:model-value="debounceSearch"
                            @clear="clearSearch"
                        />
                    </div>

                    <div class="flex items-center flex-wrap gap-1">
                        <div
                            v-if="activeTab === 'reticulum' && (status.has_docs || status.versions.length > 0)"
                            class="relative"
                        >
                            <button
                                v-click-outside="() => (showVersions = false)"
                                class="p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors flex items-center gap-1.5"
                                :class="{ 'bg-sem-surface-muted': showVersions }"
                                @click="showVersions = !showVersions"
                            >
                                <MaterialDesignIcon icon-name="history" class="w-4 h-4" />
                                <span class="text-[10px] font-bold uppercase truncate max-w-[5rem]">{{
                                    status.current_version || $t("docs.default_version")
                                }}</span>
                            </button>
                            <div
                                v-if="showVersions"
                                class="absolute left-0 mt-2 w-48 bg-sem-surface border border-sem-border rounded-xl shadow-xl z-50 overflow-hidden"
                            >
                                <div
                                    class="p-2 border-b border-sem-border dark:border-sem-border bg-sem-surface-muted/80 dark:bg-sem-surface/80"
                                >
                                    <span class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-wider">{{
                                        $t("docs.versions")
                                    }}</span>
                                </div>
                                <div class="max-h-64 overflow-y-auto py-1">
                                    <button
                                        v-for="version in status.versions"
                                        :key="version"
                                        class="w-full px-4 py-2 text-left text-[11px] hover:bg-sem-info/15 dark:hover:bg-sem-info/15 transition-colors flex items-center justify-between group"
                                        :class="
                                            status.current_version === version
                                                ? 'text-sem-accent font-bold'
                                                : 'text-sem-fg-muted'
                                        "
                                        @click="switchVersion(version)"
                                    >
                                        <span class="truncate">{{ version }}</span>
                                        <div class="flex items-center space-x-1">
                                            <MaterialDesignIcon
                                                v-if="status.current_version === version"
                                                icon-name="check"
                                                class="w-3.5 h-3.5"
                                            />
                                            <button
                                                v-if="status.versions.length > 1"
                                                type="button"
                                                class="p-1 hover:text-sem-danger opacity-0 group-hover:opacity-100 transition-opacity"
                                                title="Delete this version"
                                                @click.stop="deleteVersion(version)"
                                            >
                                                <MaterialDesignIcon icon-name="delete" class="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </button>
                                    <div
                                        v-if="status.versions.length === 0"
                                        class="px-4 py-3 text-center text-sem-fg-muted text-[10px]"
                                    >
                                        {{ $t("docs.no_versions") }}
                                    </div>
                                </div>
                                <div
                                    class="p-2 border-t border-sem-border dark:border-sem-border bg-sem-surface-muted/80 dark:bg-sem-surface/80"
                                >
                                    <label
                                        class="flex items-center justify-center gap-2 px-3 py-1.5 bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text rounded-lg cursor-pointer transition-colors text-[10px] font-bold uppercase"
                                    >
                                        <MaterialDesignIcon icon-name="upload" class="w-3.5 h-3.5" />
                                        <span>{{ $t("docs.upload_zip") }}</span>
                                        <input type="file" accept=".zip" class="hidden" @change="handleZipUpload" />
                                    </label>
                                </div>
                            </div>
                        </div>

                        <div v-if="activeTab === 'reticulum' && status.has_docs" class="relative">
                            <button
                                v-click-outside="() => (showLanguages = false)"
                                class="p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors flex items-center gap-1.5"
                                :class="{ 'bg-sem-surface-muted': showLanguages }"
                                @click="showLanguages = !showLanguages"
                            >
                                <MaterialDesignIcon icon-name="translate" class="w-4 h-4" />
                                <span class="text-[10px] font-bold uppercase">{{ currentLang }}</span>
                            </button>
                            <div v-if="showLanguages" class="absolute left-0 top-full mt-1 z-20">
                                <div
                                    class="dropdown-caret pointer-events-none absolute -top-[5px] left-4 border-t border-l border-sem-border"
                                    aria-hidden="true"
                                ></div>
                                <div
                                    class="bg-sem-surface border border-sem-border rounded-lg shadow-xl p-1 min-w-[120px]"
                                >
                                    <button
                                        v-for="lang in allLanguages"
                                        :key="lang.code"
                                        class="flex items-center w-full px-3 py-2 text-[10px] font-bold uppercase hover:bg-sem-surface-muted rounded-md transition-colors"
                                        :class="lang.code === currentLang ? 'text-sem-accent' : 'text-sem-fg-muted'"
                                        @click="setLanguage(lang.code)"
                                    >
                                        {{ lang.name }} ({{ lang.code }})
                                    </button>
                                </div>
                            </div>
                        </div>

                        <button
                            v-if="status.has_docs || status.has_meshchatx_docs"
                            class="p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors"
                            title="Export all documentation as ZIP"
                            @click="exportDocs"
                        >
                            <MaterialDesignIcon icon-name="download" class="w-4 h-4" />
                        </button>

                        <button
                            v-if="status.has_docs"
                            class="p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors"
                            :title="$t('docs.btn_share')"
                            @click="exportReticulumDocs"
                        >
                            <MaterialDesignIcon icon-name="share-variant" class="w-4 h-4" />
                        </button>

                        <label
                            :class="{ 'opacity-50 pointer-events-none': status.status === 'extracting' }"
                            class="p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors cursor-pointer"
                            :title="$t('docs.btn_upload')"
                        >
                            <MaterialDesignIcon
                                :icon-name="status.status === 'extracting' ? 'loading' : 'upload'"
                                :class="{ 'animate-spin': status.status === 'extracting' }"
                                class="w-4 h-4"
                            />
                            <input
                                type="file"
                                accept=".zip"
                                class="hidden"
                                :disabled="status.status === 'extracting'"
                                @change="handleZipUpload"
                            />
                        </label>

                        <a
                            v-if="status.has_docs"
                            :href="localDocsUrl"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex items-center px-2 py-1 bg-sem-surface text-sem-fg rounded-lg hover:opacity-90 transition-opacity font-bold text-[10px] shadow-xs"
                        >
                            <MaterialDesignIcon icon-name="open-in-new" class="w-3 h-3 mr-1" />
                            {{ $t("docs.open_external") }}
                        </a>
                    </div>

                    <template v-if="activeTab === 'meshchatx' && !searchQuery">
                        <h3 class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">
                            {{ $t("docs.sections_title") }}
                        </h3>
                        <p
                            v-if="manifestWarning"
                            class="text-[11px] leading-relaxed text-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 border border-sem-warning dark:border-sem-warning rounded-lg px-2.5 py-2"
                        >
                            {{ manifestWarning }}
                        </p>
                        <p
                            v-if="meshchatxListError"
                            class="text-[11px] leading-relaxed text-sem-danger bg-sem-danger/15 dark:bg-sem-danger/15 border border-sem-danger dark:border-sem-danger rounded-lg px-2.5 py-2"
                        >
                            {{ meshchatxListError }}
                        </p>
                        <div v-if="docLanguages.length > 1" class="flex flex-wrap gap-1.5">
                            <button
                                v-for="lang in docLanguages"
                                :key="lang.code"
                                type="button"
                                class="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide transition-colors"
                                :class="
                                    meshchatxDocsLang === lang.code
                                        ? 'bg-sem-info/15 dark:bg-sem-info/15 text-sem-info dark:text-sem-info'
                                        : 'bg-sem-surface-muted text-sem-fg-muted hover:text-sem-fg'
                                "
                                @click="setMeshchatxDocsLang(lang.code)"
                            >
                                {{ lang.code }}
                            </button>
                        </div>
                    </template>
                </div>

                <nav
                    v-if="activeTab === 'meshchatx' && !searchQuery"
                    class="flex-1 overflow-y-auto p-3 space-y-5 custom-scroll"
                >
                    <div v-for="section in visibleDocSections" :key="section.id">
                        <p class="px-2 mb-2 text-[10px] font-bold uppercase tracking-widest text-sem-fg-muted">
                            {{ section.title }}
                        </p>
                        <div class="space-y-0.5">
                            <button
                                v-for="item in section.items"
                                :key="item.path"
                                type="button"
                                class="w-full text-left px-3 py-2 rounded-xl text-xs transition-all flex items-center gap-2.5"
                                :class="
                                    selectedDocPath === item.path
                                        ? 'bg-cyan-50 dark:bg-sem-info/15 text-sem-info dark:text-sem-info font-semibold shadow-xs ring-1 ring-cyan-200/80 dark:ring-cyan-800/60'
                                        : 'text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg'
                                "
                                @click="selectDoc(item.path)"
                            >
                                <MaterialDesignIcon
                                    :icon-name="
                                        item.type === 'markdown' ? 'language-markdown' : 'file-document-outline'
                                    "
                                    class="w-4 h-4 shrink-0 opacity-70"
                                />
                                <span class="truncate">{{ item.title }}</span>
                            </button>
                        </div>
                    </div>
                </nav>
            </aside>

            <!-- Main content column -->
            <div class="flex-1 flex flex-col min-w-0 overflow-hidden relative">
                <!-- Mobile controls -->
                <div class="lg:hidden p-2 border-b border-sem-border bg-sem-surface space-y-2 shrink-0 z-20">
                    <div class="flex items-center gap-2">
                        <RouterLink
                            to="/tools"
                            class="inline-flex items-center justify-center gap-0.5 rounded-lg pl-0 pr-1.5 py-1.5 min-h-9 min-w-9 text-sm font-medium text-sem-fg-muted hover:bg-sem-surface-muted transition-colors shrink-0"
                            :aria-label="$t('tools.back_to_tools')"
                        >
                            <MaterialDesignIcon icon-name="chevron-left" class="size-6 shrink-0" />
                        </RouterLink>
                        <div class="flex bg-sem-surface-muted p-0.5 rounded-lg flex-1 min-w-0">
                            <button
                                class="flex-1 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all flex items-center justify-center gap-1.5 min-w-0"
                                :class="
                                    activeTab === 'meshchatx'
                                        ? 'bg-sem-surface text-sem-accent shadow-xs'
                                        : 'text-sem-fg-muted hover:text-sem-fg'
                                "
                                @click="activeTab = 'meshchatx'"
                            >
                                <img :src="meshchatxLogoUrl" alt="" class="w-3.5 h-3.5 object-contain shrink-0" />
                                <span class="truncate">{{ $t("docs.tab_meshchatx") }}</span>
                            </button>
                            <button
                                class="flex-1 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all flex items-center justify-center gap-1.5 min-w-0"
                                :class="
                                    activeTab === 'reticulum'
                                        ? 'bg-sem-surface text-sem-accent shadow-xs'
                                        : 'text-sem-fg-muted hover:text-sem-fg'
                                "
                                @click="activeTab = 'reticulum'"
                            >
                                <img :src="reticulumLogoUrl" alt="" class="w-3.5 h-3.5 object-contain shrink-0" />
                                <span class="truncate">{{ $t("docs.tab_reticulum") }}</span>
                            </button>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button
                                v-if="status.has_docs || status.has_meshchatx_docs"
                                class="p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors"
                                title="Export all documentation as ZIP"
                                @click="exportDocs"
                            >
                                <MaterialDesignIcon icon-name="download" class="w-4 h-4" />
                            </button>
                            <label
                                :class="{ 'opacity-50 pointer-events-none': status.status === 'extracting' }"
                                class="p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors cursor-pointer"
                                :title="$t('docs.btn_upload')"
                            >
                                <MaterialDesignIcon
                                    :icon-name="status.status === 'extracting' ? 'loading' : 'upload'"
                                    :class="{ 'animate-spin': status.status === 'extracting' }"
                                    class="w-4 h-4"
                                />
                                <input
                                    type="file"
                                    accept=".zip"
                                    class="hidden"
                                    :disabled="status.status === 'extracting'"
                                    @change="handleZipUpload"
                                />
                            </label>
                        </div>
                    </div>

                    <div v-if="status.has_docs || status.has_meshchatx_docs" class="flex items-center gap-2">
                        <SearchInput
                            v-model="searchQuery"
                            compact
                            class="flex-1 min-w-0"
                            :placeholder="$t('docs.search_placeholder_mobile')"
                            :loading="isSearching"
                            @update:model-value="debounceSearch"
                            @clear="clearSearch"
                        />
                        <DropDownMenu v-if="activeTab === 'meshchatx' && !searchQuery && visibleDocSections.length">
                            <template #button>
                                <button
                                    type="button"
                                    class="inline-flex items-center gap-1 rounded-lg border border-sem-border bg-sem-surface-muted px-2.5 py-1.5 text-xs font-medium text-sem-fg max-w-[10rem]"
                                    :title="$t('docs.sections_title')"
                                >
                                    <span class="truncate">{{ selectedDocTitle || $t("docs.select_doc") }}</span>
                                    <MaterialDesignIcon icon-name="chevron-down" class="w-4 h-4 shrink-0" />
                                </button>
                            </template>
                            <template #items>
                                <div class="max-h-80 overflow-y-auto">
                                    <template v-for="section in visibleDocSections" :key="section.id">
                                        <div
                                            class="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-sem-fg-muted"
                                        >
                                            {{ section.title }}
                                        </div>
                                        <DropDownMenuItem
                                            v-for="item in section.items"
                                            :key="item.path"
                                            @click="selectDoc(item.path)"
                                        >
                                            <span
                                                class="truncate text-xs"
                                                :class="
                                                    selectedDocPath === item.path ? 'font-semibold text-sem-accent' : ''
                                                "
                                                >{{ item.title }}</span
                                            >
                                        </DropDownMenuItem>
                                    </template>
                                </div>
                            </template>
                        </DropDownMenu>
                    </div>
                </div>

                <!-- Search Results Overlay -->
                <div
                    v-if="searchResults.length > 0 && searchQuery"
                    class="absolute inset-0 z-20 bg-sem-surface overflow-y-auto"
                >
                    <div class="max-w-2xl mx-auto p-6 space-y-6">
                        <div class="flex items-center justify-between px-2">
                            <h2 class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">
                                {{ $t("docs.search_results") }}
                            </h2>
                            <span
                                class="text-[10px] font-bold text-sem-info px-2 py-0.5 bg-sem-surface-muted rounded-full"
                                >{{ $t("docs.matches_count", { count: searchResults.length }) }}</span
                            >
                        </div>
                        <div class="space-y-2">
                            <div
                                v-for="result in searchResults"
                                :key="result.path"
                                class="group p-4 hover:bg-sem-surface-muted/50 rounded-2xl cursor-pointer transition-colors border border-sem-border/50 hover:border-sem-info dark:hover:border-sem-info"
                                @click="navigateTo(result.path)"
                            >
                                <div class="flex items-start justify-between gap-4">
                                    <div
                                        class="font-bold text-sm text-sem-fg group-hover:text-sem-info dark:group-hover:text-sem-info transition-colors"
                                    >
                                        {{ result.title }}
                                    </div>
                                    <div class="flex items-center space-x-2">
                                        <span
                                            class="px-1.5 py-0.5 rounded-sm bg-sem-surface-muted text-[8px] font-bold text-sem-fg-muted uppercase tracking-tighter"
                                        >
                                            {{ result.source }}
                                        </span>
                                        <div class="text-[9px] text-sem-fg-muted uppercase font-mono mt-0.5 shrink-0">
                                            {{ result.path.split("/").pop() }}
                                        </div>
                                    </div>
                                </div>
                                <!-- eslint-disable vue/no-v-html -- sanitized via highlightMatch -->
                                <p
                                    class="mt-1.5 text-xs text-sem-fg-muted line-clamp-3 leading-relaxed"
                                    v-html="highlightMatch(result.snippet)"
                                ></p>
                                <!-- eslint-enable vue/no-v-html -->
                            </div>
                        </div>
                    </div>
                </div>

                <!-- No Results State -->
                <div
                    v-if="searchQuery && !isSearching && searchResults.length === 0 && !searchError"
                    class="absolute inset-0 z-20 bg-sem-surface flex flex-col items-center justify-center p-8 text-center"
                >
                    <div class="w-16 h-16 bg-sem-surface-muted/50 rounded-full flex items-center justify-center mb-4">
                        <MaterialDesignIcon icon-name="text-search" class="w-8 h-8 text-sem-fg-muted" />
                    </div>
                    <h3 class="text-sm font-medium text-sem-fg">{{ $t("docs.no_results") }}</h3>
                    <p class="text-xs text-sem-fg-muted mt-1">{{ $t("docs.no_results_hint") }}</p>
                    <button
                        class="mt-4 text-xs font-bold text-sem-info hover:text-sem-info transition-colors"
                        @click="clearSearch"
                    >
                        {{ $t("docs.clear_search") }}
                    </button>
                </div>

                <div
                    v-if="searchError && searchQuery"
                    class="absolute inset-0 z-20 bg-sem-surface flex flex-col items-center justify-center p-8 text-center"
                >
                    <div
                        class="w-16 h-16 bg-sem-danger/15 dark:bg-sem-danger/15 rounded-full flex items-center justify-center mb-4"
                    >
                        <MaterialDesignIcon icon-name="alert-circle-outline" class="w-8 h-8 text-sem-danger" />
                    </div>
                    <h3 class="text-sm font-medium text-sem-fg">{{ $t("docs.search_failed") }}</h3>
                    <p class="text-xs text-sem-fg-muted mt-1 max-w-sm">{{ searchError }}</p>
                    <button
                        class="mt-4 text-xs font-bold text-sem-info hover:text-sem-info transition-colors"
                        @click="clearSearch"
                    >
                        {{ $t("docs.clear_search") }}
                    </button>
                </div>

                <div
                    v-if="status.last_error"
                    class="absolute inset-0 z-10 flex items-center justify-center p-6 bg-sem-surface dark:bg-sem-surface backdrop-blur-xs"
                >
                    <div
                        class="max-w-md w-full p-6 bg-sem-danger/15 border border-red-100 dark:border-sem-danger rounded-2xl text-sem-danger text-center shadow-xl"
                    >
                        <MaterialDesignIcon icon-name="alert-circle-outline" class="w-12 h-12 mx-auto mb-3" />
                        <div class="text-lg font-bold mb-2">{{ $t("docs.error") }}</div>
                        <div class="text-sm opacity-80">{{ status.last_error }}</div>
                        <div class="flex flex-col gap-4 mt-6">
                            <label
                                class="w-full px-6 py-2.5 bg-sem-action-primary text-sem-action-primary-text rounded-xl text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer flex items-center justify-center gap-2"
                            >
                                <MaterialDesignIcon icon-name="upload" class="w-3.5 h-3.5" />
                                <span>{{ $t("docs.btn_upload") }}</span>
                                <input type="file" accept=".zip" class="hidden" @change="handleZipUpload" />
                            </label>
                            <button
                                class="text-[10px] font-bold text-red-500/60 hover:text-sem-danger uppercase tracking-widest transition-colors"
                                @click="dismissError"
                            >
                                {{ $t("docs.dismiss") }}
                            </button>
                        </div>
                    </div>
                </div>

                <div
                    v-if="status.status === 'extracting'"
                    class="absolute inset-0 z-10 flex flex-col items-center justify-center bg-sem-surface dark:bg-sem-surface backdrop-blur-md"
                >
                    <div class="relative w-24 h-24 mb-6">
                        <div class="absolute inset-0 border-4 border-sem-info dark:border-sem-info rounded-full"></div>
                        <div
                            class="absolute inset-0 border-4 border-sem-info rounded-full transition-all duration-300"
                            :style="{ clipPath: `inset(0 0 0 0)`, transform: `rotate(${status.progress * 3.6}deg)` }"
                            style="border-color: transparent; border-top-color: currentColor"
                        ></div>
                        <div class="absolute inset-0 flex items-center justify-center">
                            <MaterialDesignIcon
                                icon-name="folder-zip-outline"
                                class="w-10 h-10 text-sem-info animate-pulse"
                            />
                        </div>
                    </div>
                    <h3 class="text-lg font-bold text-sem-fg mb-1">
                        {{ $t("docs.status_extracting") }}
                    </h3>
                    <p class="text-sm text-sem-fg-muted">
                        {{ $t("docs.complete_percent", { percent: status.progress }) }}
                    </p>
                </div>

                <!-- MeshChatX Docs View -->
                <div v-if="activeTab === 'meshchatx' && !searchQuery" class="flex flex-1 min-h-0 overflow-hidden">
                    <div class="flex-1 flex min-w-0 bg-sem-surface dark:bg-sem-surface overflow-hidden">
                        <div class="flex-1 flex flex-col min-w-0 overflow-hidden">
                            <div
                                v-if="selectedDocContent"
                                ref="docContentScroller"
                                class="flex-1 overflow-y-auto scroll-smooth custom-scroll"
                            >
                                <div class="max-w-3xl mx-auto px-5 py-8 md:px-10 md:py-12">
                                    <!-- eslint-disable vue/no-v-html -- sanitized via sanitizeTrustedHtml -->
                                    <article
                                        ref="docsProse"
                                        class="docs-prose max-w-none wrap-break-word"
                                        @click="handleDocClick"
                                        v-html="selectedDocContent.html"
                                    ></article>
                                    <!-- eslint-enable vue/no-v-html -->
                                </div>
                            </div>
                            <div
                                v-else-if="docLoadError"
                                class="flex-1 flex flex-col items-center justify-center p-8 text-center"
                            >
                                <MaterialDesignIcon
                                    icon-name="alert-circle-outline"
                                    class="w-12 h-12 mb-4 text-sem-danger"
                                />
                                <h3 class="text-sm font-semibold text-sem-fg">{{ $t("docs.load_doc_failed") }}</h3>
                                <p class="text-xs mt-2 max-w-sm text-sem-fg-muted">{{ docLoadError }}</p>
                            </div>
                            <div
                                v-else-if="meshchatxDocs.length > 0"
                                class="flex-1 flex flex-col items-center justify-center p-8 text-center text-sem-fg-muted"
                            >
                                <MaterialDesignIcon icon-name="book-open-outline" class="w-12 h-12 mb-4 opacity-40" />
                                <h3 class="text-sm font-semibold text-sem-fg">{{ $t("docs.select_doc") }}</h3>
                            </div>
                            <div
                                v-else
                                class="flex-1 flex flex-col items-center justify-center p-8 text-center text-sem-fg-muted"
                            >
                                <MaterialDesignIcon
                                    icon-name="alert-circle-outline"
                                    class="w-12 h-12 mb-4 opacity-40"
                                />
                                <h3 class="text-sm font-semibold text-sem-fg">{{ $t("docs.no_docs_found") }}</h3>
                                <p class="text-xs mt-1 max-w-xs">{{ $t("docs.no_docs_hint") }}</p>
                            </div>
                        </div>

                        <aside
                            v-if="docToc.length > 0 && selectedDocContent"
                            class="hidden xl:flex flex-col w-56 shrink-0 border-l border-sem-border bg-sem-canvas/50 dark:bg-sem-surface"
                        >
                            <div class="p-4 border-b border-sem-border">
                                <h3 class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">
                                    {{ $t("docs.on_this_page") }}
                                </h3>
                            </div>
                            <nav class="flex-1 overflow-y-auto p-3 space-y-1 custom-scroll">
                                <a
                                    v-for="entry in docToc"
                                    :key="entry.id"
                                    :href="`#${entry.id}`"
                                    class="block py-1 text-xs text-sem-fg-muted hover:text-sem-info dark:hover:text-sem-info transition-colors"
                                    :class="entry.level === 3 ? 'pl-3' : ''"
                                    @click.prevent="scrollToHeading(entry.id)"
                                >
                                    {{ entry.text }}
                                </a>
                            </nav>
                        </aside>
                    </div>
                </div>

                <!-- Reticulum Docs View -->
                <!-- Uploaded manuals are user-supplied HTML: sandbox keeps them
                     in an opaque origin so embedded scripts cannot reach the
                     app DOM, session, or API. allow-scripts keeps the bundled
                     manual's own JS working. -->
                <iframe
                    v-if="activeTab === 'reticulum' && status.has_docs && !searchQuery"
                    :key="localDocsUrl"
                    ref="docsFrame"
                    :src="localDocsUrl"
                    sandbox="allow-scripts allow-forms allow-modals"
                    class="w-full flex-1 min-h-0 border-none opacity-0 transition-opacity duration-1000"
                    @load="onReticulumFrameLoad"
                ></iframe>

                <div
                    v-else-if="
                        activeTab === 'reticulum' && !status.has_docs && status.status !== 'extracting' && !searchQuery
                    "
                    class="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4"
                >
                    <div class="w-16 h-16 bg-sem-surface-muted/50 rounded-full flex items-center justify-center">
                        <MaterialDesignIcon icon-name="book-outline" class="w-8 h-8 text-sem-fg-muted" />
                    </div>
                    <div>
                        <h3 class="text-sm font-medium text-sem-fg">
                            {{ $t("docs.reticulum_manual") }}
                        </h3>
                        <p class="text-xs text-sem-fg-muted mt-1 max-w-[260px]">
                            {{ $t("docs.empty_state_hint") }}
                        </p>
                    </div>
                    <label
                        class="px-6 py-1.5 bg-sem-action-primary text-sem-action-primary-text rounded-lg text-xs font-bold hover:bg-sem-info transition-colors shadow-lg shadow-sem-action-primary/20 cursor-pointer flex items-center gap-2"
                    >
                        <MaterialDesignIcon icon-name="upload" class="w-3.5 h-3.5" />
                        <span>{{ $t("docs.btn_upload") }}</span>
                        <input type="file" accept=".zip" class="hidden" @change="handleZipUpload" />
                    </label>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
defineOptions({ name: "DocsPage" });

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";

import { useDocsPage } from "./useDocsPage.js";

const {
    fetchStatus,
    dismissError,
    fetchMeshChatXDocs,
    setMeshchatxDocsLang,
    selectDoc,
    extractDocToc,
    scrollToHeading,
    onReticulumFrameLoad,
    switchVersion,
    deleteVersion,
    handleZipUpload,
    exportDocs,
    exportReticulumDocs,
    setLanguage,
    debounceSearch,
    performSearch,
    clearSearch,
    applyDocumentationRouteQuery,
    navigateTo,
    highlightMatch,
    handleDocClick,
    route,
    t,
    meshchatxLogoUrl,
    reticulumLogoUrl,
    status,
    showLanguages,
    showVersions,
    searchQuery,
    searchResults,
    isSearching,
    activeTab,
    meshchatxDocs,
    docSections,
    docLanguages,
    defaultDocsLanguage,
    reticulumDocsLang,
    meshchatxDocsLang,
    docToc,
    meshchatxListError,
    docLoadError,
    manifestWarning,
    searchError,
    selectedDocPath,
    selectedDocContent,
    selectedReticulumPath,
    reticulumDocsCacheBust,
    languages,
    docsProse,
    docsFrame,
    docContentScroller,
    currentLang,
    selectedDocTitle,
    localDocsUrl,
    allLanguages,
    reticulumDocsQueryParam,
    visibleDocSections,
    firstDocPath,
} = useDocsPage();

defineExpose({
    activeTab,
    status,
    dismissError,
    localDocsUrl,
    setLanguage,
    selectedDocPath,
    docToc,
    meshchatxListError,
    docLoadError,
    manifestWarning,
    searchQuery,
    performSearch,
    searchError,
    extractDocToc,
    onReticulumFrameLoad,
});
</script>

<style scoped>
iframe {
    color-scheme: light dark;
}

.docs-prose {
    color: var(--mc-text-secondary);
    font-size: 0.9375rem;
    line-height: 1.7;
}

.docs-prose :deep(h1) {
    letter-spacing: -0.02em;
}

.docs-prose :deep(h2 a),
.docs-prose :deep(h3 a) {
    color: inherit;
    text-decoration: none;
}

.docs-prose :deep(pre) {
    color: #f4f4f5 !important;
}

.docs-prose :deep(pre code) {
    color: inherit !important;
}

.docs-prose :deep(code) {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}

.docs-prose :deep(table) {
    width: 100%;
    border-collapse: collapse;
    margin: 1.25rem 0;
    font-size: 0.875rem;
}

.docs-prose :deep(th),
.docs-prose :deep(td) {
    border: 1px solid var(--mc-border);
    padding: 0.5rem 0.75rem;
    text-align: left;
}

.docs-prose :deep(th) {
    background-color: var(--mc-surface-muted);
    font-weight: 700;
}

.docs-prose :deep(tr:nth-child(even)) {
    background-color: color-mix(in srgb, var(--mc-surface-muted) 65%, transparent);
}

.docs-prose :deep(a) {
    color: #0369a1;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 2px;
}

.docs-prose :deep(blockquote) {
    border-left-color: color-mix(in srgb, var(--mc-accent) 55%, transparent);
}

.dark .docs-prose {
    color: #e4e4e7;
}

.dark .docs-prose :deep(p),
.dark .docs-prose :deep(li),
.dark .docs-prose :deep(td),
.dark .docs-prose :deep(th),
.dark .docs-prose :deep(strong),
.dark .docs-prose :deep(em),
.dark .docs-prose :deep(span),
.dark .docs-prose :deep(blockquote) {
    color: #e4e4e7 !important;
}

.dark .docs-prose :deep(h1),
.dark .docs-prose :deep(h2),
.dark .docs-prose :deep(h3),
.dark .docs-prose :deep(h4) {
    color: #f4f4f5 !important;
}

.dark .docs-prose :deep(a) {
    color: #7dd3fc !important;
}

.dark .docs-prose :deep(h2 a),
.dark .docs-prose :deep(h3 a) {
    color: inherit !important;
    text-decoration: none;
}
</style>
