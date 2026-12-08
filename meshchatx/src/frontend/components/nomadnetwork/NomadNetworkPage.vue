<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-1 min-w-0 h-full overflow-hidden">
        <!-- nomadnetwork sidebar -->
        <NomadNetworkSidebar
            v-if="!isPopoutMode"
            :class="{ 'hidden sm:flex': selectedNode }"
            :collapsed="nomadNetworkSidebarCollapsed"
            :nodes="nodes"
            :favourites="favourites"
            :selected-destination-hash="selectedNode?.destination_hash || ''"
            :nodes-search-term="nodesSearchTerm"
            :total-nodes-count="totalNodesCount"
            :is-loading-more-nodes="isLoadingMoreNodes"
            :is-searching-nodes="isSearchingNodes"
            :has-more-nodes="hasMoreNodes"
            @node-click="onNodeClick"
            @rename-favourite="onRenameFavourite"
            @remove-favourite="onRemoveFavourite"
            @add-favourite="addFavourite"
            @toggle-identify-on-connect="toggleIdentifyOnConnect"
            @bulk-remove-favourites="onBulkRemoveFavourites"
            @bulk-add-favourites="onBulkAddFavouritesFromAnnounces"
            @nodes-search-changed="onNodesSearchChanged"
            @navigate-url="onNodePageUrlClick"
            @load-more-nodes="loadMoreNodes"
            @toggle-collapse="nomadNetworkSidebarCollapsed = !nomadNetworkSidebarCollapsed"
        />

        <div
            class="flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas"
            :class="selectedNode ? 'flex' : 'hidden sm:flex'"
        >
            <!-- node -->
            <div
                v-if="selectedNode"
                ref="nodeViewerRoot"
                class="flex flex-col h-full min-h-0 bg-sem-surface overflow-hidden sm:m-0 sm:border-0 relative"
            >
                <!-- banished overlay -->
                <div
                    v-if="configStore.config.banished_effect_enabled && isSelectedNodeBlocked"
                    class="banished-overlay"
                    :style="{ background: configStore.config.banished_color + '33' }"
                >
                    <span
                        class="banished-text opacity-100! text-white! shadow-lg! bg-sem-danger! px-4! py-2! rounded-xl! border-2! tracking-widest!"
                        :style="{
                            'background-color': configStore.config.banished_color,
                            'border-color': configStore.config.banished_color,
                        }"
                        >{{ configStore.config.banished_text }}</span
                    >
                </div>

                <!-- header -->
                <div
                    class="flex min-w-0 items-center gap-1 border-b px-2 py-0.5 sm:px-3"
                    :class="
                        isPrivate
                            ? 'border-purple-500/50 bg-[#1a0b33] text-sem-info'
                            : 'border-sem-border bg-sem-surface'
                    "
                >
                    <div
                        v-if="isPrivate"
                        class="my-auto flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-purple-200"
                        :title="$t('nomadnet.private_browsing_hint')"
                    >
                        <MaterialDesignIcon icon-name="incognito" class="size-4 text-purple-300" />
                        <span class="hidden sm:inline">{{ $t("nomadnet.private_tab") }}</span>
                    </div>
                    <!-- favourite button -->
                    <div v-if="!isPrivate" class="my-auto shrink-0">
                        <IconButton
                            v-if="isFavourite(selectedNode.destination_hash)"
                            class="nomad-icon-btn text-sem-warning"
                            :title="$t('nomadnet.remove_favourite')"
                            @click="removeFavourite(selectedNode)"
                        >
                            <MaterialDesignIcon icon-name="star" class="size-5" />
                        </IconButton>
                        <IconButton
                            v-else
                            class="nomad-icon-btn text-sem-fg-muted"
                            :title="$t('nomadnet.add_favourite')"
                            @click="addFavourite(selectedNode)"
                        >
                            <MaterialDesignIcon icon-name="star-outline" class="size-5" />
                        </IconButton>
                    </div>

                    <!-- node info -->
                    <div class="my-auto text-sem-fg flex-1 min-w-0 flex items-center gap-2 overflow-hidden">
                        <span
                            class="font-medium truncate inline-block min-w-0 max-w-[min(100%,12rem)] sm:max-w-xs md:max-w-sm"
                            :title="selectedNode.custom_display_name || selectedNode.display_name"
                            >{{ selectedNode.custom_display_name || selectedNode.display_name }}</span
                        >
                        <button
                            v-if="selectedNode.destination_hash"
                            type="button"
                            class="nomad-labeled-btn hidden sm:inline-flex shrink-0 font-mono text-sem-fg-muted"
                            data-testid="nomad-destination-id"
                            :title="selectedNode.destination_hash"
                            :aria-label="`${$t('nomadnet.copy_address')} ${selectedNode.destination_hash}`"
                            @click="copySelectedNodeAddress"
                        >
                            {{ formatDestinationHash(selectedNode.destination_hash) }}
                        </button>
                        <span
                            v-if="selectedNodePath"
                            class="text-xs text-sem-fg-muted cursor-pointer whitespace-nowrap shrink-0 hidden sm:inline"
                            @click="onDestinationPathClick(selectedNodePath)"
                        >
                            {{ selectedNodePath.hops }}
                            {{ selectedNodePath.hops === 1 ? $t("app.hop") : $t("app.hops_plural") }}
                            <template v-if="navbarPageStats">
                                · {{ navbarPageStats.duration }} · {{ navbarPageStats.sizeLabel }}
                            </template>
                        </span>
                        <ClickPopover v-if="nomadBrowserRendererChip && !isLoadingNodePage">
                            <template #activator>
                                <span
                                    class="shrink-0 hidden sm:inline-flex sm:items-center max-w-[7.5rem] md:max-w-[9rem] truncate rounded px-1 py-0.5 text-[11px] font-medium leading-tight text-sem-fg-muted cursor-pointer outline-hidden focus-visible:ring-2 focus-visible:ring-sem-accent dark:focus-visible:ring-sem-info"
                                    tabindex="0"
                                    role="button"
                                    >{{ nomadBrowserRendererChip.label }}</span
                                >
                            </template>
                            <div
                                class="rounded-lg border border-[var(--mc-border-strong)] bg-[var(--mc-surface)] px-3 py-2 text-xs leading-snug text-[var(--mc-text-secondary)] shadow-lg"
                            >
                                <template v-if="nomadBrowserRendererChip.popoverVariant === 'wasm_active'">
                                    <span>{{ $t("nomadnet.renderer_popover_micron_wasm_powered") }}</span>
                                    <a
                                        class="font-medium text-[var(--mc-text-secondary)] underline underline-offset-2 hover:opacity-90"
                                        :href="micronParserGoRepoUrl"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        @click.stop
                                        >{{ $t("settings.nomad_micron_wasm_link_label") }}</a
                                    ><span>{{
                                        $t("nomadnet.renderer_popover_micron_wasm_active_tail", {
                                            version: nomadBrowserRendererChip.micronGoRelease,
                                        })
                                    }}</span>
                                </template>
                                <template v-else-if="nomadBrowserRendererChip.popoverVariant === 'wasm_pending'">
                                    <a
                                        class="font-medium text-[var(--mc-text-secondary)] underline underline-offset-2 hover:opacity-90"
                                        :href="micronParserGoRepoUrl"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        @click.stop
                                        >{{ $t("settings.nomad_micron_wasm_link_label") }}</a
                                    ><span>{{
                                        $t("nomadnet.renderer_popover_micron_wasm_pending_tail", {
                                            version: nomadBrowserRendererChip.micronGoRelease,
                                        })
                                    }}</span>
                                </template>
                                <template v-else>
                                    {{ nomadBrowserRendererChip.tooltipBody }}
                                </template>

                                <div
                                    v-if="showMicronRendererInMobileMenu"
                                    class="mt-2 pt-2 border-t border-[var(--mc-border-strong)] flex flex-col gap-1.5"
                                >
                                    <div
                                        class="text-[10px] font-bold uppercase tracking-wider text-[var(--mc-text-secondary)] opacity-80"
                                    >
                                        {{ $t("nomadnet.renderer_switch_title") }}
                                    </div>
                                    <div class="flex gap-1">
                                        <button
                                            class="flex-1 rounded px-2 py-1 text-[10px] font-bold transition-colors"
                                            :class="
                                                (configStore.config.nomad_micron_default_engine || 'js') === 'js'
                                                    ? 'bg-sem-action-primary text-sem-action-primary-text dark:bg-sem-info'
                                                    : 'bg-[var(--mc-context-hover)] text-[var(--mc-text-secondary)] hover:bg-[var(--mc-border-strong)]'
                                            "
                                            :disabled="!configStore.config.nomad_micron_wasm_enabled"
                                            @click.stop="
                                                (configStore.config.nomad_micron_default_engine || 'js') === 'js'
                                                    ? null
                                                    : applyNomadMicronDefaultEngine('js')
                                            "
                                        >
                                            JS
                                        </button>
                                        <button
                                            class="flex-1 rounded px-2 py-1 text-[10px] font-bold transition-colors"
                                            :class="
                                                (configStore.config.nomad_micron_default_engine || 'js') === 'wasm'
                                                    ? 'bg-sem-action-primary text-sem-action-primary-text dark:bg-sem-info'
                                                    : 'bg-[var(--mc-context-hover)] text-[var(--mc-text-secondary)] hover:bg-[var(--mc-border-strong)]'
                                            "
                                            :disabled="!configStore.config.nomad_micron_wasm_enabled"
                                            @click.stop="
                                                (configStore.config.nomad_micron_default_engine || 'js') === 'wasm'
                                                    ? null
                                                    : applyNomadMicronDefaultEngine('wasm')
                                            "
                                        >
                                            WASM
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </ClickPopover>
                    </div>

                    <!-- archive button (mobile gets it in the overflow menu) -->
                    <div
                        v-if="!isPrivate && (pageArchives.length > 0 || nodePageContent)"
                        ref="archiveAnchorDesktop"
                        class="my-auto shrink-0 hidden lg:block"
                    >
                        <button
                            type="button"
                            class="nomad-labeled-btn inline-flex text-sem-fg-muted"
                            :class="{ 'text-sem-accent': pageArchives.length > 0 }"
                            :title="$t('app.archives')"
                            :aria-label="$t('app.archives')"
                            data-testid="nomad-archives"
                            @click="toggleArchiveDropdown"
                        >
                            <MaterialDesignIcon icon-name="archive" class="size-5 shrink-0" />
                            <span class="max-w-[5.5rem] truncate">{{ $t("app.archives") }}</span>
                        </button>
                    </div>

                    <button
                        v-if="!isPrivate"
                        type="button"
                        class="nomad-labeled-btn inline-flex shrink-0 lg:hidden"
                        :class="selectedNodeIdentifiesOnConnect ? 'text-sem-accent' : 'text-sem-fg-muted'"
                        :title="
                            selectedNodeIdentifiesOnConnect
                                ? $t('nomadnet.identify_on_connect_on')
                                : $t('nomadnet.identify_on_connect_off')
                        "
                        :aria-label="
                            selectedNodeIdentifiesOnConnect
                                ? $t('nomadnet.identify_on_connect_on')
                                : $t('nomadnet.identify_on_connect_off')
                        "
                        :aria-pressed="selectedNodeIdentifiesOnConnect ? 'true' : 'false'"
                        data-testid="nomad-identify"
                        @click="toggleIdentifyOnConnect(selectedNode.destination_hash)"
                    >
                        <MaterialDesignIcon icon-name="fingerprint" class="size-5 shrink-0" />
                        <span class="max-w-[5.5rem] truncate">{{ $t("nomadnet.identify_short") }}</span>
                    </button>

                    <DropDownMenu v-if="!isPrivate && selectedNode" class="shrink-0 lg:hidden">
                        <template #button>
                            <button
                                type="button"
                                class="nomad-labeled-btn inline-flex"
                                :class="selectedNodeImagesAutoLoad ? 'text-sem-accent' : 'text-sem-fg-muted'"
                                :title="`${$t('nomadnet.image_loading_policy_title')}: ${selectedNodeImagePolicyLabel}`"
                                :aria-label="`${$t('nomadnet.image_loading_policy_title')}: ${selectedNodeImagePolicyLabel}`"
                                aria-haspopup="menu"
                                data-testid="nomad-image-policy"
                            >
                                <MaterialDesignIcon icon-name="image-outline" class="size-5 shrink-0" />
                                <span class="max-w-[6.5rem] truncate">{{ selectedNodeImagePolicyLabel }}</span>
                            </button>
                        </template>
                        <template #items>
                            <div class="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-sem-fg-muted">
                                {{ $t("nomadnet.image_loading_policy_title") }}
                            </div>
                            <DropDownMenuItem
                                v-for="option in imagePolicyOptions"
                                :key="option.value"
                                class="flex items-center"
                                @click="selectedNodeImageLoadingPolicy = option.value"
                            >
                                <span class="flex size-5 shrink-0 items-center justify-center">
                                    <MaterialDesignIcon
                                        v-if="selectedNodeImageLoadingPolicy === option.value"
                                        icon-name="check"
                                        class="size-4 text-sem-accent"
                                    />
                                </span>
                                <span>{{ option.label }}</span>
                            </DropDownMenuItem>
                        </template>
                    </DropDownMenu>

                    <div class="hidden shrink-0 items-center gap-0 lg:flex">
                        <button
                            v-if="!isPrivate"
                            type="button"
                            class="nomad-labeled-btn inline-flex"
                            :class="selectedNodeIdentifiesOnConnect ? 'text-sem-accent' : 'text-sem-fg-muted'"
                            :title="
                                selectedNodeIdentifiesOnConnect
                                    ? $t('nomadnet.identify_on_connect_on')
                                    : $t('nomadnet.identify_on_connect_off')
                            "
                            :aria-label="
                                selectedNodeIdentifiesOnConnect
                                    ? $t('nomadnet.identify_on_connect_on')
                                    : $t('nomadnet.identify_on_connect_off')
                            "
                            :aria-pressed="selectedNodeIdentifiesOnConnect ? 'true' : 'false'"
                            data-testid="nomad-identify"
                            @click="toggleIdentifyOnConnect(selectedNode.destination_hash)"
                        >
                            <MaterialDesignIcon icon-name="fingerprint" class="size-5 shrink-0" />
                            <span class="max-w-[5.5rem] truncate">{{ $t("nomadnet.identify_short") }}</span>
                        </button>
                        <IconButton
                            v-if="nodePageContent"
                            class="nomad-icon-btn text-sem-fg-muted"
                            :title="$t('nomadnet.translate_page')"
                            @click="openNomadPageTranslation"
                        >
                            <MaterialDesignIcon icon-name="translate" class="size-5" />
                        </IconButton>
                        <IconButton
                            v-if="!isPrivate"
                            class="nomad-icon-btn text-sem-fg-muted"
                            :title="$t('nomadnet.pop_out_browser')"
                            @click="openNomadnetPopout"
                        >
                            <MaterialDesignIcon icon-name="open-in-new" class="size-5" />
                        </IconButton>
                        <DropDownMenu v-if="!isPrivate && selectedNode" class="shrink-0">
                            <template #button>
                                <button
                                    type="button"
                                    class="nomad-labeled-btn inline-flex"
                                    :class="selectedNodeImagesAutoLoad ? 'text-sem-accent' : 'text-sem-fg-muted'"
                                    :title="`${$t('nomadnet.image_loading_policy_title')}: ${selectedNodeImagePolicyLabel}`"
                                    :aria-label="`${$t('nomadnet.image_loading_policy_title')}: ${selectedNodeImagePolicyLabel}`"
                                    aria-haspopup="menu"
                                    data-testid="nomad-image-policy"
                                >
                                    <MaterialDesignIcon icon-name="image-outline" class="size-5 shrink-0" />
                                    <span class="max-w-[6.5rem] truncate">{{ selectedNodeImagePolicyLabel }}</span>
                                </button>
                            </template>
                            <template #items>
                                <div
                                    class="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-sem-fg-muted"
                                >
                                    {{ $t("nomadnet.image_loading_policy_title") }}
                                </div>
                                <DropDownMenuItem
                                    v-for="option in imagePolicyOptions"
                                    :key="option.value"
                                    class="flex items-center"
                                    @click="selectedNodeImageLoadingPolicy = option.value"
                                >
                                    <span class="flex size-5 shrink-0 items-center justify-center">
                                        <MaterialDesignIcon
                                            v-if="selectedNodeImageLoadingPolicy === option.value"
                                            icon-name="check"
                                            class="size-4 text-sem-accent"
                                        />
                                    </span>
                                    <span>{{ option.label }}</span>
                                </DropDownMenuItem>
                            </template>
                        </DropDownMenu>
                        <IconButton
                            class="nomad-icon-btn text-sem-fg-muted"
                            :title="$t('common.cancel')"
                            @click="onCloseNodeViewer"
                        >
                            <MaterialDesignIcon icon-name="close" class="size-5" />
                        </IconButton>
                    </div>

                    <div ref="archiveAnchorMobile" class="shrink-0 lg:hidden">
                        <DropDownMenu class="shrink-0">
                            <template #button>
                                <IconButton
                                    :title="$t('messages.more_actions')"
                                    class="nomad-icon-btn text-sem-fg-muted"
                                >
                                    <MaterialDesignIcon icon-name="dots-horizontal" class="size-5" />
                                </IconButton>
                            </template>
                            <template #items>
                                <DropDownMenuItem @click="reloadNodePage">
                                    <MaterialDesignIcon icon-name="refresh" class="size-5" />
                                    <span>{{ $t("common.refresh") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem
                                    v-if="!isPrivate && (pageArchives.length > 0 || nodePageContent)"
                                    @click="toggleArchiveDropdown"
                                >
                                    <MaterialDesignIcon icon-name="archive" class="size-5" />
                                    <span>{{ $t("app.archives") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem @click="toggleNodePageSource">
                                    <MaterialDesignIcon icon-name="code-tags" class="size-5" />
                                    <span>{{
                                        isShowingNodePageSource ? $t("nomadnet.hide_source") : $t("app.toggle_source")
                                    }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem v-if="selectedNode" @click="runPathFinderQuickRequest">
                                    <MaterialDesignIcon icon-name="map-marker-path" class="size-5" />
                                    <span>{{ $t("nomadnet.path_finder_quick_request") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem v-if="selectedNode" @click="runPathFinderForceFind">
                                    <MaterialDesignIcon icon-name="map-marker-radius" class="size-5" />
                                    <span>{{ $t("nomadnet.path_finder_force_find") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem v-if="selectedNode" @click="runPathFinderDropAndRequest">
                                    <MaterialDesignIcon icon-name="reload-alert" class="size-5" />
                                    <span>{{ $t("nomadnet.path_finder_drop_and_request") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem
                                    v-if="showMicronRendererInMobileMenu"
                                    @click="applyNomadMicronDefaultEngine('js')"
                                >
                                    <MaterialDesignIcon icon-name="language-javascript" class="size-5" />
                                    <span>{{ $t("nomadnet.renderer_menu_js") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem
                                    v-if="showMicronRendererInMobileMenu"
                                    @click="applyNomadMicronDefaultEngine('wasm')"
                                >
                                    <MaterialDesignIcon icon-name="memory" class="size-5" />
                                    <span>{{ $t("nomadnet.renderer_menu_wasm") }}</span>
                                </DropDownMenuItem>
                            </template>
                        </DropDownMenu>
                    </div>

                    <IconButton
                        class="nomad-icon-btn shrink-0 text-sem-fg-muted lg:hidden"
                        :title="$t('common.cancel')"
                        @click="onCloseNodeViewer"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </IconButton>
                </div>

                <!-- browser navigation -->
                <div
                    class="nomad-browser-chrome flex w-full min-w-0 items-center gap-0.5 overflow-x-auto border-b border-sem-border bg-sem-surface px-2 py-0.5 sm:gap-1 sm:px-3"
                >
                    <IconButton
                        class="nomad-icon-btn shrink-0"
                        :title="$t('nomadnet.nav_home')"
                        @click="loadNodePage(selectedNode.destination_hash, defaultNodePagePath)"
                    >
                        <MaterialDesignIcon icon-name="home" class="size-5" />
                    </IconButton>
                    <IconButton
                        class="nomad-icon-btn hidden lg:inline-flex shrink-0"
                        :title="$t('common.refresh')"
                        @click="reloadNodePage"
                    >
                        <MaterialDesignIcon icon-name="refresh" class="size-5" />
                    </IconButton>
                    <button
                        type="button"
                        class="nomad-labeled-btn hidden lg:inline-flex shrink-0"
                        :title="isShowingNodePageSource ? $t('nomadnet.hide_source') : $t('nomadnet.view_source')"
                        :aria-label="isShowingNodePageSource ? $t('nomadnet.hide_source') : $t('nomadnet.view_source')"
                        :aria-pressed="isShowingNodePageSource ? 'true' : 'false'"
                        :class="{ 'bg-sem-warning/15 text-sem-success': isShowingNodePageSource }"
                        data-testid="nomad-view-source"
                        @click="toggleNodePageSource"
                    >
                        <MaterialDesignIcon icon-name="code-tags" class="size-5 shrink-0" />
                        <span class="max-w-[5.5rem] truncate">{{ $t("nomadnet.source_short") }}</span>
                    </button>
                    <IconButton
                        class="nomad-icon-btn shrink-0"
                        :title="$t('nomadnet.nav_back')"
                        :disabled="nodePagePathHistory.length === 0"
                        @click="loadPreviousNodePage"
                    >
                        <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
                    </IconButton>
                    <div class="my-auto min-w-0 flex-1 px-0.5 sm:px-1">
                        <input
                            v-model="nodePagePathUrlInput"
                            type="text"
                            :placeholder="$t('nomadnet.enter_nomadnet_url')"
                            class="nomad-url-input block w-full min-w-0"
                            @keyup.enter="onNodePageUrlClick(nodePagePathUrlInput)"
                        />
                    </div>
                    <button
                        type="button"
                        class="nomad-labeled-btn inline-flex md:hidden shrink-0"
                        :title="
                            nomadDisplayMode === 'fit'
                                ? $t('nomadnet.display_mode_fit')
                                : $t('nomadnet.display_mode_scroll')
                        "
                        :aria-label="
                            nomadDisplayMode === 'fit'
                                ? $t('nomadnet.display_mode_fit')
                                : $t('nomadnet.display_mode_scroll')
                        "
                        :aria-pressed="nomadDisplayMode === 'scroll' ? 'true' : 'false'"
                        data-testid="nomad-display-mode"
                        @click="toggleNomadDisplayMode"
                    >
                        <MaterialDesignIcon
                            :icon-name="
                                nomadDisplayMode === 'fit' ? 'arrow-expand-horizontal' : 'arrow-collapse-horizontal'
                            "
                            class="size-5 shrink-0"
                        />
                        <span class="max-w-[5.5rem] truncate">{{
                            nomadDisplayMode === "fit"
                                ? $t("nomadnet.display_mode_fit_short")
                                : $t("nomadnet.display_mode_scroll_short")
                        }}</span>
                    </button>
                    <IconButton
                        class="nomad-icon-btn hidden lg:inline-flex shrink-0"
                        :title="$t('nomadnet.nav_go')"
                        @click="onNodePageUrlClick(nodePagePathUrlInput)"
                    >
                        <MaterialDesignIcon icon-name="arrow-right" class="size-5" />
                    </IconButton>
                    <NomadDownloadsMenu v-if="!embedded" button-class="nomad-icon-btn" />

                    <!-- path ops stay in the mobile ⋯ menu; below xl they
                         would squeeze the URL input on narrow screens.
                         The wrapper carries hidden: DropDownMenu's own
                         inline-block would win over it otherwise. -->
                    <div v-if="selectedNode" class="hidden xl:block shrink-0">
                        <DropDownMenu class="shrink-0">
                            <template #button>
                                <button
                                    type="button"
                                    class="nomad-labeled-btn inline-flex text-sem-accent"
                                    :title="$t('nomadnet.path_finder')"
                                    :aria-label="$t('nomadnet.path_finder')"
                                    :disabled="pathfinderInProgress"
                                    data-testid="nomad-path-finder"
                                >
                                    <MaterialDesignIcon
                                        :icon-name="pathfinderInProgress ? 'loading' : 'map-marker-path'"
                                        :class="['size-5 shrink-0', pathfinderInProgress ? 'animate-spin' : '']"
                                    />
                                    <span class="max-w-[5.5rem] truncate">{{ $t("nomadnet.path_short") }}</span>
                                </button>
                            </template>
                            <template #items>
                                <DropDownMenuItem @click="runPathFinderQuickRequest">
                                    <MaterialDesignIcon icon-name="flash" class="size-5" />
                                    <span>{{ $t("nomadnet.path_finder_quick_request") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem @click="runPathFinderForceFind">
                                    <MaterialDesignIcon icon-name="map-marker-radius" class="size-5" />
                                    <span>{{ $t("nomadnet.path_finder_force_find") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem @click="runPathFinderDropAndRequest">
                                    <MaterialDesignIcon icon-name="reload-alert" class="size-5" />
                                    <span>{{ $t("nomadnet.path_finder_drop_and_request") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem
                                    v-if="!isPrivate && (hasArchivesForCurrentPage || pageArchives.length > 0)"
                                    @click="loadLatestArchiveSnapshot"
                                >
                                    <MaterialDesignIcon icon-name="archive-clock" class="size-5" />
                                    <span>{{ $t("nomadnet.path_finder_load_archive") }}</span>
                                </DropDownMenuItem>
                            </template>
                        </DropDownMenu>
                    </div>
                </div>

                <!-- archive dropdown: anchored to whichever toggle is visible -->
                <div
                    v-if="isArchiveDropdownOpen"
                    class="absolute w-64 bg-sem-surface border border-sem-border rounded-lg shadow-lg z-50 overflow-hidden"
                    :style="archiveDropdownStyle"
                >
                    <div
                        class="p-2 border-b border-sem-border font-semibold text-xs text-sem-fg-muted uppercase tracking-wider flex justify-between items-center"
                    >
                        <span>{{ $t("nomadnet.page_archives") }}</span>
                        <button
                            v-if="nodePageContent"
                            :title="$t('nomadnet.archive_current_version')"
                            class="text-sem-info hover:text-sem-accent dark:hover:text-sem-info"
                            @click.stop="manualArchive"
                        >
                            <MaterialDesignIcon icon-name="plus" class="size-5" />
                        </button>
                    </div>
                    <div class="max-h-64 overflow-y-auto">
                        <div v-if="pageArchives.length === 0" class="p-3 text-sm text-sem-fg-muted text-center">
                            {{ $t("nomadnet.no_archives_for_this_page") }}
                        </div>
                        <div
                            v-for="archive in pageArchives"
                            v-else
                            :key="archive.id"
                            class="p-2 hover:bg-sem-surface-muted cursor-pointer border-b last:border-b-0 border-sem-border"
                            @click="loadArchivedPage(archive.id)"
                        >
                            <div class="text-sm font-medium text-sem-fg">
                                {{ formatDate(archive.created_at) }}
                            </div>
                            <div class="text-xs text-sem-fg-muted truncate">{{ archive.hash.substring(0, 16) }}...</div>
                        </div>
                    </div>
                </div>

                <!-- page content: capture-phase clicks so <a href> is handled before browser default navigation -->
                <div
                    :class="[
                        'flex-1 min-h-0 min-w-0 flex flex-col overflow-x-hidden nodeContainer relative contain-[layout_paint]',
                        nodeContainerOverflowClass,
                        nomadRenderedShellFullBleed ? 'p-0 bg-transparent text-sem-fg' : 'p-3 bg-black text-white',
                        nomadShellDark ? 'nomad-shell-dark' : '',
                    ]"
                    :style="nodeContainerShellStyle"
                    @click.capture="onElementClick"
                    @auxclick.capture="onElementClick"
                    @contextmenu="onPageContextMenu"
                    @touchstart.passive="onNodeContainerTouchStart"
                    @touchmove.passive="onNodeContainerTouchMove"
                    @touchend="onNodeContainerTouchEnd"
                    @touchcancel="onNodeContainerTouchCancel"
                >
                    <!-- pull-to-refresh indicator -->
                    <div
                        v-if="navPullDistance > 8"
                        class="pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center"
                    >
                        <div
                            class="flex size-9 items-center justify-center rounded-full border border-sem-border bg-sem-surface shadow-md"
                            :style="{
                                opacity: Math.min(1, navPullDistance / NAV_PULL_TRIGGER_PX),
                                transform: `scale(${0.6 + 0.4 * Math.min(1, navPullDistance / NAV_PULL_TRIGGER_PX)})`,
                            }"
                        >
                            <MaterialDesignIcon
                                icon-name="refresh"
                                class="size-5"
                                :class="[
                                    navPullDistance >= NAV_PULL_TRIGGER_PX
                                        ? 'animate-spin text-sem-accent'
                                        : 'text-sem-fg',
                                ]"
                            />
                        </div>
                    </div>
                    <!-- edge swipe-back indicator -->
                    <div v-if="navSwipeBackDistance > 8" class="pointer-events-none absolute left-0 top-1/2 z-20">
                        <div
                            class="flex size-9 items-center justify-center rounded-full border shadow-md"
                            :class="
                                navSwipeBackDistance >= NAV_SWIPE_BACK_TRIGGER_PX
                                    ? 'border-sem-accent bg-sem-surface text-sem-accent'
                                    : 'border-sem-border bg-sem-surface text-sem-fg'
                            "
                            :style="{
                                opacity: Math.min(1, navSwipeBackDistance / NAV_SWIPE_BACK_TRIGGER_PX),
                                transform: `translate(${Math.min(navSwipeBackDistance * 0.5, 56) - 44}px, -50%)`,
                            }"
                        >
                            <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
                        </div>
                    </div>

                    <!-- archived version notice -->
                    <div
                        v-if="isShowingArchivedVersion"
                        :class="[
                            'mb-4 flex min-w-0 items-center justify-between gap-2 rounded-sm border border-sem-warning bg-sem-warning/15 p-2 text-sem-warning',
                            nomadRenderedShellFullBleed ? 'mx-3 mt-3' : '',
                        ]"
                    >
                        <div class="flex min-w-0 items-center gap-2">
                            <MaterialDesignIcon icon-name="clock" class="size-5 shrink-0" />
                            <span v-if="archivedAt" class="min-w-0 text-sm font-medium wrap-break-word">{{
                                $t("nomadnet.viewing_archived_version_from", { time: formatDate(archivedAt) })
                            }}</span>
                            <span v-else class="min-w-0 text-sm font-medium wrap-break-word">{{
                                $t("nomadnet.viewing_archived_version")
                            }}</span>
                        </div>
                        <button
                            class="shrink-0 text-xs bg-yellow-700/50 hover:bg-sem-warning px-2 py-1 rounded-sm transition"
                            @click="reloadNodePage"
                        >
                            {{ $t("nomadnet.load_live") }}
                        </button>
                    </div>

                    <div v-if="showPageBusyBanner" class="flex min-w-0" role="status" aria-live="polite">
                        <div class="my-auto">
                            <svg
                                class="animate-spin mr-3 h-5 w-5 text-white"
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <circle
                                    class="opacity-25"
                                    cx="12"
                                    cy="12"
                                    r="10"
                                    stroke="currentColor"
                                    stroke-width="4"
                                ></circle>
                                <path
                                    class="opacity-75"
                                    fill="currentColor"
                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                ></path>
                            </svg>
                        </div>
                        <div class="my-auto min-w-0 flex-1 truncate">{{ pageBusyBannerLine }}</div>
                        <button
                            type="button"
                            class="my-auto text-white bg-sem-danger hover:bg-sem-danger dark:bg-sem-danger dark:hover:bg-sem-danger rounded-sm px-3 py-1 text-sm font-semibold cursor-pointer ml-3"
                            @click="cancelPageBusy"
                        >
                            {{ $t("common.cancel") }}
                        </button>
                    </div>
                    <div v-else-if="showCancelledPageState" class="flex" role="status">
                        <div class="my-auto flex-1">
                            <div>
                                {{
                                    pageRenderAborted
                                        ? $t("nomadnet.crash_tab_render_cancelled")
                                        : $t("nomadnet.page_download_cancelled")
                                }}
                            </div>
                            <div class="text-sm text-sem-fg-muted">{{ $t("nomadnet.page_stopped_hint") }}</div>
                        </div>
                        <button
                            v-if="pageRenderAborted && canRetryCrashTabRender"
                            type="button"
                            class="my-auto text-white bg-sem-info hover:bg-sem-info dark:bg-sem-info dark:hover:bg-sem-info rounded-sm px-3 py-1 text-sm font-semibold cursor-pointer ml-3"
                            @click="retryCrashTabRender"
                        >
                            {{ $t("nomadnet.crash_tab_reload") }}
                        </button>
                        <button
                            v-else-if="selectedNode?.destination_hash && nodePagePath"
                            type="button"
                            class="my-auto text-white bg-sem-info hover:bg-sem-info dark:bg-sem-info dark:hover:bg-sem-info rounded-sm px-3 py-1 text-sm font-semibold cursor-pointer ml-3"
                            @click="reloadNodePage"
                        >
                            {{ $t("common.refresh") }}
                        </button>
                    </div>
                    <div
                        v-else-if="isFailedPageContent(nodePageContent)"
                        class="flex flex-col items-center justify-center h-full text-center space-y-4"
                        role="alert"
                    >
                        <div class="text-sem-danger font-semibold text-lg">
                            {{ $t("nomadnet.failed_to_load_page") }}
                        </div>
                        <div class="text-sem-fg-muted text-sm max-w-md break-words">{{ nodePageContent }}</div>

                        <div v-if="!isPrivate && hasArchivesForCurrentPage" class="space-y-2">
                            <div class="text-sm text-sem-fg-muted">{{ $t("nomadnet.archived_version_available") }}</div>
                            <button
                                type="button"
                                class="inline-flex items-center gap-2 rounded-lg bg-sem-action-primary px-4 py-2 text-sm font-semibold text-sem-action-primary-text shadow-sm hover:bg-sem-info"
                                @click="toggleArchiveDropdown"
                            >
                                <MaterialDesignIcon icon-name="archive" class="size-5" />
                                {{ $t("nomadnet.view_archive") }}
                            </button>
                        </div>
                        <button
                            v-else-if="selectedNode?.destination_hash"
                            type="button"
                            class="my-auto text-white bg-sem-info hover:bg-sem-info dark:bg-sem-info dark:hover:bg-sem-info rounded-sm px-3 py-1 text-sm font-semibold cursor-pointer"
                            @click="reloadNodePage"
                        >
                            {{ $t("common.refresh") }}
                        </button>
                    </div>
                    <div v-else-if="showEmptyPageState" class="flex">
                        <div class="my-auto flex-1">
                            <div>{{ $t("nomadnet.page_empty_title") }}</div>
                            <div class="text-sm text-sem-fg-muted">{{ $t("nomadnet.page_empty_body") }}</div>
                        </div>
                        <button
                            v-if="selectedNode?.destination_hash"
                            type="button"
                            class="my-auto text-white bg-sem-info hover:bg-sem-info dark:bg-sem-info dark:hover:bg-sem-info rounded-sm px-3 py-1 text-sm font-semibold cursor-pointer ml-3"
                            @click="reloadNodePage"
                        >
                            {{ $t("common.refresh") }}
                        </button>
                    </div>
                    <div
                        v-if="showCrashTabHost"
                        class="relative min-h-0 w-full min-w-0 overflow-hidden bg-black"
                        :class="
                            showPageBusyBanner ||
                            showCancelledPageState ||
                            isFailedPageContent(nodePageContent) ||
                            showEmptyPageState
                                ? 'pointer-events-none absolute inset-0 opacity-0'
                                : 'flex-1'
                        "
                    >
                        <NomadCrashTab
                            ref="crashTab"
                            class="absolute inset-0 h-full min-h-0 w-full min-w-0"
                            :path="nodePagePath || ''"
                            :content="crashTabPageContent"
                            :show-source="isShowingNodePageSource"
                            :page-partials="pagePartials"
                            :render-options="nomadRenderOptions"
                            :content-class="nomadCrashTabContentClass"
                            :color="nomadCrashTabColor"
                            :background="nomadCrashTabBackground"
                            :active="isActive"
                            :reveal="!showPageBusyBanner"
                            @contextmenu="onCrashTabContextMenu"
                            @navigate="onCrashTabNavigate"
                            @partials="onCrashTabPartials"
                            @images="onCrashTabImages"
                            @images-added="onCrashTabImagesAdded"
                            @image-action="onCrashTabImageAction"
                            @view-source="showPageSource"
                            @hung="onCrashTabHung"
                            @render-started="onCrashTabRenderStarted"
                            @render-done="onCrashTabRenderDone"
                            @aborted="onCrashTabAborted"
                            @shell-background="onCrashTabShellBackground"
                            @nav-gesture="onCrashTabNavGesture"
                        />
                    </div>
                    <Teleport to="body">
                        <div
                            v-if="multilineHintVisible"
                            class="multiline-hint pointer-events-none fixed z-200 bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] px-2 py-1 rounded text-xs bg-amber-300 text-sem-fg shadow"
                        >
                            {{ $t("nomadnet.multiline_hint") }}
                        </div>
                    </Teleport>
                </div>

                <!-- file downloads keep running if this tab closes -->
                <div
                    v-if="activePageFileDownloads.length"
                    class="flex w-full flex-col border-t border-sem-border text-sem-fg"
                    aria-live="polite"
                >
                    <div
                        v-for="item in activePageFileDownloads"
                        :key="item.id"
                        class="flex w-full items-center gap-2 px-2 py-2"
                    >
                        <svg
                            class="h-5 w-5 shrink-0 animate-spin"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <circle
                                class="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                stroke-width="4"
                            ></circle>
                            <path
                                class="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            ></path>
                        </svg>
                        <div class="min-w-0 flex-1">
                            <div class="truncate text-sm">
                                {{
                                    $t("nomadnet.downloading_file", {
                                        name: item.fileName,
                                        percent: downloadPercent(item),
                                    })
                                }}
                                <span v-if="item.bytesPerSecond" class="text-sem-fg-muted">
                                    · {{ formatBytesPerSecond(item.bytesPerSecond) }}
                                </span>
                                <span class="text-sem-fg-muted"> · {{ downloadEtaLabel(item) }}</span>
                            </div>
                            <div
                                class="mt-1 h-1 overflow-hidden rounded-full bg-sem-surface-muted"
                                role="progressbar"
                                :aria-valuenow="downloadPercent(item)"
                                aria-valuemin="0"
                                aria-valuemax="100"
                            >
                                <div
                                    class="h-full rounded-full bg-sem-accent transition-[width] duration-300"
                                    :style="{ width: downloadPercent(item) + '%' }"
                                ></div>
                            </div>
                        </div>
                        <button
                            type="button"
                            class="my-auto shrink-0 cursor-pointer rounded-sm bg-sem-danger px-3 py-1 text-sm font-semibold text-white"
                            @click="cancelNomadDownload(item.id)"
                        >
                            {{ $t("common.cancel") }}
                        </button>
                    </div>
                </div>
            </div>

            <!-- no node selected -->
            <div v-else class="flex flex-col mx-auto my-auto text-center leading-5 text-sem-fg">
                <div class="mx-auto mb-1">
                    <MaterialDesignIcon
                        :icon-name="isPrivate ? 'incognito' : 'earth'"
                        class="w-6 h-6"
                        :class="isPrivate ? 'text-purple-300' : 'dark:text-sem-fg-secondary'"
                    />
                </div>
                <div class="font-semibold">{{ $t("nomadnet.no_active_node") }}</div>
                <div>{{ $t("nomadnet.select_node_to_browse") }}</div>
                <div class="mx-auto mt-3 flex w-full max-w-md items-center gap-2 px-4 sm:max-w-lg">
                    <input
                        v-model="emptyNomadUrlInput"
                        type="text"
                        :placeholder="$t('nomadnet.enter_nomadnet_url')"
                        class="nomad-url-input flex-1 block w-full min-w-0"
                        @keyup.enter="onNodePageUrlClick(emptyNomadUrlInput)"
                    />
                    <IconButton
                        type="button"
                        :title="$t('nomadnet.nav_go')"
                        @click="onNodePageUrlClick(emptyNomadUrlInput)"
                    >
                        <MaterialDesignIcon icon-name="arrow-right" class="size-5" />
                    </IconButton>
                </div>
                <div
                    v-if="isPrivate"
                    class="mx-auto mt-4 w-full max-w-md rounded-xl border border-purple-500/50 bg-purple-950/40 px-4 py-3 text-left sm:max-w-lg"
                >
                    <div class="flex items-start gap-2.5">
                        <MaterialDesignIcon icon-name="incognito" class="mt-0.5 size-4 shrink-0 text-purple-300" />
                        <div class="text-sm leading-snug text-purple-100/90">
                            {{ $t("nomadnet.private_browsing_hint") }}
                        </div>
                    </div>
                </div>
                <div
                    v-else
                    class="mx-auto mt-4 w-full max-w-md rounded-xl border border-sem-border bg-sem-surface-muted/50 px-4 py-3 text-left sm:max-w-lg"
                >
                    <div class="flex items-start gap-2.5">
                        <MaterialDesignIcon icon-name="earth" class="mt-0.5 size-4 shrink-0 text-sem-accent" />
                        <div class="text-sm leading-snug text-sem-fg-muted">
                            {{ $t("nomadnet.normal_browsing_hint") }}
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <NomadBrowserContextMenu
            v-if="!embedded"
            :show="standaloneContextMenu.show"
            :x="standaloneContextMenu.x"
            :y="standaloneContextMenu.y"
            :just-opened="standaloneContextMenu.justOpened"
            :has-active-page="standaloneContextHasActivePage"
            :can-favourite="!isPrivate && Boolean(selectedNode?.destination_hash)"
            :is-favourite="selectedNode ? isFavourite(selectedNode.destination_hash) : false"
            :can-download-page="standaloneContextCanDownloadPage"
            :show-tab-actions="false"
            @close="closeStandaloneContextMenu"
            @view-source="onStandaloneContextViewSource"
            @reload="onStandaloneContextReload"
            @favorite="onStandaloneContextFavorite"
            @download-page="onStandaloneContextDownloadPage"
        />
    </div>
</template>

<script>
import { mapStores } from "pinia";
import { useNetworkStore } from "../../js/stores/networkStore";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import MicronParser from "../../js/MicronParser";
import LinkUtils from "../../js/LinkUtils";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import {
    renderNomadPageByPath,
    resolveNomadPageShellBackground,
    isolateNomadLinksInHtml,
} from "../../js/NomadPageRenderer";
import DialogUtils from "../../js/DialogUtils";
import { recordNomadVisit } from "../../js/nomadHistory";
import {
    afterHistoryRewind,
    captureHistoryPosition,
    shouldConsumeNomadBack,
} from "../../js/nomadnet/nomadHistoryBack.js";
import WebSocketConnection from "../../js/WebSocketConnection";
import LiveTransport from "../../js/liveTransport.js";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as favouritesApi from "../../js/api/favourites.js";
import NomadNetworkSidebar from "./NomadNetworkSidebar.vue";
import NomadBrowserContextMenu from "./NomadBrowserContextMenu.vue";
import NomadDownloadsMenu from "./NomadDownloadsMenu.vue";
import NomadCrashTab from "./NomadCrashTab.vue";
import {
    nomadDownloads,
    startNomadDownload,
    cancelNomadDownload,
    abandonNomadDownload,
    nomadDownloadsOwnsEvent,
    displayDownloadEta,
    formatDownloadEta,
} from "../../js/nomadnet/nomadDownloadsManager.js";
import Utils from "../../js/Utils";
import DownloadUtils from "../../js/DownloadUtils";
import AndroidDownloadBridge from "../../js/AndroidDownloadBridge";
import ToastUtils from "../../js/ToastUtils";
import { openAppContextMenuUnlessTextSelection } from "../../js/contextMenuUtils.js";
import { getNomadDisplayMode, setNomadDisplayMode, NOMAD_DISPLAY_MODE_EVENT } from "../../js/nomadDisplayMode.js";
import { getDestinationPath, runDestinationPathFinder } from "../../js/reticulumPathfinding.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import IconButton from "../IconButton.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { shouldPollKeepAliveEmbedded } from "../../js/keepAlivePoll.js";
import { patchServerConfig } from "../../js/settings/settingsConfigService";
import {
    preloadNomadMicronWasm,
    invalidateNomadMicronWasmPreload,
    isMicronWasmBundled,
} from "../../js/MicronWasmLoader";
import { getEffectiveMicronWasmReleaseLabel, MICRON_WASM_OVERRIDE_CHANGED_EVENT } from "../../js/micronWasmVersion.js";
import ClickPopover from "../ClickPopover.vue";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore";
import { isUnknownNodeDisplayName, resolveFavouriteUpsertDisplayName } from "../../js/nomadUnknownNodeName.js";
import { useNomadNodesList } from "../../js/nomadnet/useNomadNodesList.js";
import {
    NAV_SWIPE_EDGE_PX,
    NAV_SWIPE_BACK_TRIGGER_PX,
    NAV_PULL_TRIGGER_PX,
    NAV_SWIPE_BACK_MAX_PX,
    NAV_PULL_MAX_PX,
    isNavSwipeBackMotion,
    computeNavSwipeBackDistance,
    computeNavPullDistance,
} from "../../js/nomadNavGestures.js";

// Bounds the per-tab page content cache. Least recently viewed pages evict first.
const NODE_PAGE_CACHE_MAX = 50;
const NODE_PAGE_HISTORY_MAX = 100;

// Bound on buffered download chunks per transfer. The backend caps pages
// at 4 MiB of text (up to 16 MiB as UTF-8) and files at 10 MiB.
const NOMAD_DOWNLOAD_BUFFER_MAX_BYTES = 16 * 1024 * 1024;

export default {
    name: "NomadNetworkPage",
    components: {
        NomadNetworkSidebar,
        NomadBrowserContextMenu,
        NomadDownloadsMenu,
        NomadCrashTab,
        ClickPopover,
        MaterialDesignIcon,
        IconButton,
        DropDownMenu,
        DropDownMenuItem,
    },
    inject: {
        nomadBrowserTabActions: {
            default: null,
        },
    },
    beforeRouteLeave(_to, _from, next) {
        if (this.embedded) {
            next();
            return;
        }
        if (!shouldConsumeNomadBack(this.historyPosition, this.hasNomadBackTarget())) {
            next();
            return;
        }
        afterHistoryRewind(() => this.consumeNomadBack());
        next(false);
    },
    props: {
        destinationHash: {
            type: String,
            required: false,
            default: "",
        },
        embedded: {
            type: Boolean,
            default: false,
        },
        tabsEnabled: {
            type: Boolean,
            default: false,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        isPrivate: {
            type: Boolean,
            default: false,
        },
        initialPath: {
            type: String,
            required: false,
            default: null,
        },
    },
    emits: ["navigate", "open-node", "close-tab"],
    setup() {
        return { ...useNomadNodesList() };
    },
    data() {
        return {
            reloadInterval: null,
            nodeDetailAbortController: null,

            nomadNetworkSidebarCollapsed: loadFeatureSidebarCollapsed("nomadnetwork") ?? false,
            selectedNode: null,
            selectedNodePath: null,

            favourites: [],

            isLoadingNodePage: false,
            isShowingNodePageSource: false,
            nomadDisplayMode: getNomadDisplayMode(),
            nodePageRequestSequence: 0,
            nodePagePath: null,
            nodePagePathUrlInput: null,
            emptyNomadUrlInput: "",
            nodePageContent: null,
            nodePageProgress: 0,
            nodePageLoadPhase: null,
            pageLoadStartedAt: null,
            lastPageLoadDurationMs: null,
            lastPageContentBytes: null,
            nodePagePathHistory: [],
            historyPosition: null,
            nodePageCache: {},
            currentPageDownloadId: null,
            pendingNomadPageCancelWithoutId: false,
            pageRenderAborted: false,
            // Correlates download requests with the request_id the backend
            // echoes on every download event.
            nomadRequestSeq: 0,
            // Archive loads use client-supplied negative ids so they can
            // never collide with backend-minted transfer ids.
            archiveDownloadSeq: 0,

            pageDownloadIds: [],
            currentFileDownloadId: null,

            nomadnetPageDownloadCallbacks: {},
            nomadnetFileDownloadCallbacks: {},
            nomadPageDownloadChunkBuffers: {},
            nomadFileDownloadChunkBuffers: {},

            pageArchives: [],
            isArchiveDropdownOpen: false,
            archiveDropdownStyle: {},
            navTouchStartX: 0,
            navTouchStartY: 0,
            navTouchStartScrollTop: 0,
            navSwipeEdgeActive: false,
            navSwipeBackDistance: 0,
            navPullDistance: 0,
            NAV_SWIPE_BACK_TRIGGER_PX,
            NAV_PULL_TRIGGER_PX,
            isLoadingArchives: false,
            hasArchivesForCurrentPage: false,
            isShowingArchivedVersion: false,
            archivedAt: null,
            isSelectedNodeBlocked: false,

            pagePartials: {},
            loadedPartialIds: {},
            partialIdsByKey: {},
            partialRefreshByKey: {},
            partialRefreshTimers: {},
            processPartialsRaf: null,
            crashTabPartials: [],
            crashTabImages: [],
            nomadImageCache: new Map(),
            nomadImageDownloadCallbacks: {},
            nomadImagePerNodePolicies: {},
            isCrashTabRendering: false,
            multilineCleanup: null,
            multilineHintVisible: false,

            pathfinderInProgress: false,
            pendingLoadLatestArchive: false,

            nomadMicronWasmReady: false,
            micronWasmReleaseLabel: null,
            wasmBundled: isMicronWasmBundled(),
            pageShellBackground: null,
            standaloneContextMenu: {
                show: false,
                justOpened: false,
                x: 0,
                y: 0,
            },
        };
    },
    computed: {
        ...mapStores(useConfigStore),
        defaultNodePagePath() {
            const p = useConfigStore().config?.nomad_default_page_path;
            return typeof p === "string" && p.startsWith("/page/") ? p : "/page/index.mu";
        },
        standaloneContextHasActivePage() {
            return Boolean(this.selectedNode && this.nodePagePath);
        },
        selectedNodeIdentifiesOnConnect() {
            const hash = this.selectedNode?.destination_hash;
            if (!hash) {
                return false;
            }
            return this.identifiesOnConnect(hash);
        },
        standaloneContextCanDownloadPage() {
            return Boolean(
                this.nodePageContent &&
                this.nodePagePath &&
                !this.isFailedPageContent(this.nodePageContent) &&
                !this.isCancelledPageContent(this.nodePageContent) &&
                !this.pageRenderAborted
            );
        },
        activePageFileDownloads() {
            void nomadDownloads.now;
            const ids = this.pageDownloadIds;
            return nomadDownloads.items.filter(
                (item) => ids.includes(item.id) && (item.status === "downloading" || item.status === "queued")
            );
        },
        showCancelledPageState() {
            if (this.isLoadingNodePage || this.isCrashTabRendering) {
                return false;
            }
            return this.pageRenderAborted || this.isCancelledPageContent(this.nodePageContent);
        },
        showEmptyPageState() {
            if (this.isLoadingNodePage || this.isCrashTabRendering || this.showCancelledPageState) {
                return false;
            }
            if (this.isFailedPageContent(this.nodePageContent)) {
                return false;
            }
            return this.nodePageContent == null || this.nodePageContent === "";
        },
        showPageBusyBanner() {
            return this.isLoadingNodePage || this.isCrashTabRendering;
        },
        pageBusyBannerLine() {
            if (this.isLoadingNodePage) {
                return this.nomadnetPageLoadingLine;
            }
            return this.$t("nomadnet.load_phase_default");
        },
        showCrashTabHost() {
            if (!this.selectedNode || !this.nodePagePath) {
                return false;
            }
            if (this.showCancelledPageState) {
                return false;
            }
            if (this.isFailedPageContent(this.nodePageContent)) {
                return false;
            }
            if (this.showEmptyPageState) {
                return false;
            }
            // Keep the iframe mounted during download/render so it stays warm and dark.
            return true;
        },
        crashTabPageContent() {
            if (this.isLoadingNodePage) {
                return "";
            }
            if (this.isCancelledPageContent(this.nodePageContent) || this.isFailedPageContent(this.nodePageContent)) {
                return "";
            }
            return this.nodePageContent || "";
        },
        canRetryCrashTabRender() {
            return Boolean(
                this.pageRenderAborted &&
                this.nodePageContent &&
                !this.isCancelledPageContent(this.nodePageContent) &&
                !this.isFailedPageContent(this.nodePageContent)
            );
        },
        selectedNodeImageLoadingPolicy: {
            get() {
                const hash = this.selectedNode?.destination_hash;
                if (!hash) {
                    return "inherit";
                }
                const override = this.nomadImagePerNodePolicies[hash];
                return this.sanitizeImagePolicy(override) || "inherit";
            },
            set(value) {
                const hash = this.selectedNode?.destination_hash;
                if (!hash) {
                    return;
                }
                const safe = this.sanitizeImagePolicy(value) || "inherit";
                const next = { ...this.nomadImagePerNodePolicies };
                if (safe === "inherit") {
                    delete next[hash];
                } else {
                    next[hash] = safe;
                }
                this.nomadImagePerNodePolicies = next;
            },
        },
        imagePolicyOptions() {
            return [
                { value: "inherit", label: this.$t("nomadnet.image_loading_policy_inherit") },
                { value: "never", label: this.$t("nomadnet.image_loading_policy_never_short") },
                { value: "manual", label: this.$t("nomadnet.image_loading_policy_manual_short") },
                { value: "auto", label: this.$t("nomadnet.image_loading_policy_auto_short") },
                { value: "always", label: this.$t("nomadnet.image_loading_policy_always_short") },
            ];
        },
        selectedNodeImagePolicyLabel() {
            const active = this.imagePolicyOptions.find((o) => o.value === this.selectedNodeImageLoadingPolicy);
            return active ? active.label : "";
        },
        selectedNodeImagesAutoLoad() {
            const hash = this.selectedNode?.destination_hash;
            if (!hash) {
                return false;
            }
            return ["auto", "always"].includes(this.getNomadImagePolicy(hash));
        },
        nomadMicronWasmFeatureEffective() {
            return isMicronWasmBundled() && (useConfigStore().config || {}).nomad_micron_wasm_enabled === true;
        },
        micronParserGoRepoUrl() {
            return "https://github.com/Quad4-Software/micron-parser-go";
        },
        nomadMicronWasmActive() {
            const engineWasm = (useConfigStore().config?.nomad_micron_default_engine || "js") === "wasm";
            return (
                this.nomadMicronWasmFeatureEffective &&
                this.nomadMicronWasmReady === true &&
                typeof globalThis.micronConvert === "function" &&
                engineWasm
            );
        },
        nomadRenderOptions() {
            const c = useConfigStore().config || {};
            const engineWasm = (c.nomad_micron_default_engine || "js") === "wasm";
            return {
                renderMarkdown: c.nomad_render_markdown_enabled !== false,
                renderHtml: c.nomad_render_html_enabled !== false,
                renderPlaintext: c.nomad_render_plaintext_enabled !== false,
                nomadDestinationHash: this.selectedNode?.destination_hash || null,
                nomad_micron_wasm_use:
                    this.nomadMicronWasmFeatureEffective && this.nomadMicronWasmReady === true && engineWasm,
                locale: typeof this.$i18n?.locale === "string" ? this.$i18n.locale : "en",
            };
        },
        /**
         * Active page renderer label for the toolbar chip (.mu uses Micron JS vs WASM).
         */
        nomadBrowserRendererChip() {
            if (!this.selectedNode || !this.nodePagePath) {
                return null;
            }
            if (this.isShowingNodePageSource) {
                return null;
            }
            const [p] = this.nodePagePath.split("`");
            const pathLower = (p || "").toLowerCase();
            const micronGoRelease = this.micronWasmReleaseLabel || "\u2014";
            const plainChip = (labelKey, detailKey, detailParams) => {
                const detail = detailKey ? this.$t(detailKey, detailParams ?? {}) : "";
                return {
                    label: this.$t(labelKey),
                    popoverVariant: null,
                    tooltipBody: detail,
                };
            };
            if (pathLower.endsWith(".mu")) {
                if (this.nomadMicronWasmActive) {
                    return {
                        label: this.$t("nomadnet.renderer_chip_micron_wasm"),
                        popoverVariant: "wasm_active",
                        micronGoRelease,
                    };
                }
                const wasmPreferred =
                    this.nomadMicronWasmFeatureEffective &&
                    (useConfigStore().config?.nomad_micron_default_engine || "js") === "wasm";
                if (wasmPreferred && !this.nomadMicronWasmReady) {
                    return {
                        label: this.$t("nomadnet.renderer_chip_micron_js"),
                        popoverVariant: "wasm_pending",
                        micronGoRelease,
                    };
                }
                return plainChip("nomadnet.renderer_chip_micron_js", "nomadnet.renderer_hint_micron_js");
            }
            if (pathLower.endsWith(".md")) {
                return plainChip("nomadnet.renderer_chip_markdown", "nomadnet.renderer_hint_markdown");
            }
            if (pathLower.endsWith(".html")) {
                return plainChip("nomadnet.renderer_chip_html", "nomadnet.renderer_hint_html");
            }
            if (pathLower.endsWith(".txt")) {
                return plainChip("nomadnet.renderer_chip_plaintext", "nomadnet.renderer_hint_plaintext");
            }
            return null;
        },
        /**
         * True when the loaded Nomad URL points at a .mu page. Strips Nomad ` suffix
         * (e.g. /page/foo.mu`g=reticulum|...) so engine switching matches the renderer chip.
         */
        nodePagePathIsMicronMu() {
            if (!this.nodePagePath) {
                return false;
            }
            const [p] = this.nodePagePath.split("`");
            return (p || "").toLowerCase().endsWith(".mu");
        },
        showMicronRendererInMobileMenu() {
            if (!this.wasmBundled || !this.selectedNode || !this.nodePagePath || this.isShowingNodePageSource) {
                return false;
            }
            return this.nodePagePathIsMicronMu;
        },
        blockedDestinations() {
            return useIdentityStore().blockedDestinations;
        },
        popoutRouteType() {
            if (this.$route?.meta?.popoutType) {
                return this.$route.meta.popoutType;
            }
            return this.$route?.query?.popout ?? this.getHashPopoutValue();
        },
        isPopoutMode() {
            return this.popoutRouteType === "nomad";
        },
        navbarPageStats() {
            if (this.lastPageLoadDurationMs == null || this.lastPageContentBytes == null || !this.selectedNodePath) {
                return null;
            }
            return {
                duration: this.formatShortDuration(this.lastPageLoadDurationMs),
                sizeLabel: Utils.formatBytes(this.lastPageContentBytes),
            };
        },
        nomadnetPageLoadingLine() {
            const phase = this.nodePageLoadPhase;
            if (!phase) {
                return this.$t("nomadnet.load_phase_default");
            }
            const key = `nomadnet.load_phase_${phase}`;
            const translated = this.$t(key);
            const base =
                typeof translated === "string" && translated !== key
                    ? translated
                    : this.$t("nomadnet.load_phase_default");
            if (this.nodePageProgress > 0 && (phase === "transferring" || phase === "requesting_page")) {
                return `${base} (${this.nodePageProgress}%)`;
            }
            return base;
        },
        crashTabContentKey() {
            // Change detector only. Do not Micron-parse on the shell thread.
            if (!this.nodePagePath || this.nodePageContent == null) {
                return "";
            }
            return `${this.isShowingNodePageSource ? "src" : "page"}:${this.nodePagePath}:${this.nodePageContent.length}`;
        },
        nomadCrashTabContentClass() {
            if (this.isShowingNodePageSource) {
                return "source bg-black";
            }
            if (!this.nodePagePath) {
                return "";
            }
            const [p] = this.nodePagePath.split("`");
            const pl = (p || "").toLowerCase();
            const classes = [];
            if (pl.endsWith(".mu") || pl.endsWith(".md") || pl.endsWith(".html")) {
                classes.push("nomad-page-rich");
            }
            if (pl.endsWith(".html")) {
                classes.push("nomad-page-html-host");
            } else if (pl.endsWith(".md")) {
                classes.push("nomad-markdown-host");
            } else if (pl.endsWith(".mu")) {
                classes.push("bg-black");
            } else {
                classes.push("plaintext-page");
            }
            if (this.nomadRenderedShellFullBleed) {
                classes.push("pad");
                if (this.nomadShellDark) {
                    classes.push("nomad-shell-dark");
                }
            }
            return classes.join(" ");
        },
        nomadCrashTabColor() {
            if (this.isShowingNodePageSource) {
                return "#dddddd";
            }
            if (this.nomadRenderedShellFullBleed) {
                return this.nomadShellDark ? "#f3f4f6" : "#111827";
            }
            if (!this.nodePagePath) {
                return "#dddddd";
            }
            const [p] = this.nodePagePath.split("`");
            const pl = (p || "").toLowerCase();
            if (pl.endsWith(".mu")) {
                // Match micron-parser DEFAULT_FG_DARK.
                return "#dddddd";
            }
            return "#f3f4f6";
        },
        nomadCrashTabBackground() {
            // Do not feed pageShellBackground (from shell-background postMessage) back
            // into the iframe. That re-triggered full renders and stuck Loading page.
            if (this.isShowingNodePageSource) {
                return "#000000";
            }
            if (!this.nodePagePath) {
                return "#000000";
            }
            const [p] = this.nodePagePath.split("`");
            const pl = (p || "").toLowerCase();
            if (pl.endsWith(".mu")) {
                const fromHeader = this.micronHeaderBackgroundCss;
                if (fromHeader) {
                    return fromHeader;
                }
                return "#000000";
            }
            if (pl.endsWith(".txt") || !pl.includes(".")) {
                return "#000000";
            }
            return "transparent";
        },
        micronHeaderBackgroundCss() {
            if (!this.nodePageContent || typeof this.nodePageContent !== "string") {
                return null;
            }
            if (!this.nodePagePath) {
                return null;
            }
            const [p] = this.nodePagePath.split("`");
            if (!(p || "").toLowerCase().endsWith(".mu")) {
                return null;
            }
            try {
                const { bg } = MicronParser.prototype.parseHeaderTags.call(null, this.nodePageContent);
                if (!bg || bg === "default") {
                    return null;
                }
                return MicronParser.prototype.colorToCss.call(null, bg);
            } catch (e) {
                console.warn("nomadnet: parse micron #!bg= failed", e);
            }
            return null;
        },
        hasPageLoadFailed() {
            if (this.isLoadingNodePage) {
                return false;
            }
            if (!this.selectedNode) {
                return false;
            }
            return this.isFailedPageContent(this.nodePageContent);
        },
        nodeContainerOverflowClass() {
            // The rendered page lives in the crash-tab frame and scrolls
            // inside itself. If the shell container stays scrollable here,
            // padding and subpixel layout can make it a hair taller than its
            // slot and surface a second slider next to the frame's (and the
            // fixed frame tracks the oversized host rect). Keep scrolling
            // only for the state banners, which are real flow content.
            const stateShown =
                this.showPageBusyBanner ||
                this.showCancelledPageState ||
                this.isFailedPageContent(this.nodePageContent) ||
                this.showEmptyPageState;
            if (this.showCrashTabHost && !stateShown) {
                return "overflow-y-hidden";
            }
            return "overflow-y-auto";
        },
        nodeContainerShellStyle() {
            if (this.nomadRenderedShellFullBleed && this.pageShellBackground) {
                return { background: this.pageShellBackground };
            }
            const muBg = this.micronHeaderBackgroundCss;
            if (muBg) {
                return { background: muBg };
            }
            return null;
        },
        nomadShellDark() {
            if (!this.nomadRenderedShellFullBleed) {
                return true;
            }
            const bg = this.pageShellBackground;
            if (!bg || typeof bg !== "string") {
                return false;
            }
            const lower = bg.toLowerCase().replace(/\s/g, "");
            if (lower === "#000" || lower === "#000000" || lower === "black" || lower === "rgb(0,0,0)") {
                return true;
            }
            const rgbMatch = lower.match(/^rgba?\((\d+),(\d+),(\d+)/);
            if (rgbMatch) {
                const r = Number(rgbMatch[1]);
                const g = Number(rgbMatch[2]);
                const b = Number(rgbMatch[3]);
                const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
                return luminance < 0.45;
            }
            return false;
        },
        nomadRenderedShellFullBleed() {
            if (!this.nodePagePath || this.isShowingNodePageSource) {
                return false;
            }
            if (this.isLoadingNodePage) {
                return false;
            }
            if (this.isFailedPageContent(this.nodePageContent) || this.isCancelledPageContent(this.nodePageContent)) {
                return false;
            }
            if (this.pageRenderAborted) {
                return false;
            }
            const [p] = this.nodePagePath.split("`");
            if ((p || "").toLowerCase().endsWith(".mu")) {
                return false;
            }
            return true;
        },
        nomadPageContentClasses() {
            if (!this.nodePagePath || this.isShowingNodePageSource) {
                return ["h-full", "wrap-break-word", "whitespace-pre-wrap", "text-sem-fg"];
            }
            const [p] = this.nodePagePath.split("`");
            const pl = (p || "").toLowerCase();
            const isRich = pl.endsWith(".mu") || pl.endsWith(".md") || pl.endsWith(".html");
            const isHtml = pl.endsWith(".html");
            const isMd = pl.endsWith(".md");
            const classes = ["h-full", "wrap-break-word"];
            if (this.nomadRenderedShellFullBleed && !isHtml) {
                classes.push("px-3", "py-3");
            }
            if (isRich) {
                classes.push("nomad-page-rich");
            } else {
                classes.push("whitespace-pre-wrap");
            }
            if (isHtml) {
                classes.push("nomad-page-html-host");
            } else if (pl.endsWith(".mu")) {
                classes.push("text-sem-fg");
            } else {
                classes.push("text-sem-fg", "text-sem-fg");
            }
            if (isMd) {
                classes.push("nomad-markdown-host");
            }
            return classes;
        },
    },
    watch: {
        nomadNetworkSidebarCollapsed(collapsed) {
            saveFeatureSidebarCollapsed("nomadnetwork", collapsed);
        },
        crashTabContentKey() {
            this.loadedPartialIds = {};
            this.crashTabPartials = [];
        },
        nomadRenderedShellFullBleed() {
            this.syncPageShellBackground();
        },
        selectedNode: {
            handler() {
                this.checkIfSelectedNodeBlocked();
            },
            deep: true,
        },
        blockedDestinations: {
            handler() {
                this.checkIfSelectedNodeBlocked();
            },
            deep: true,
        },
    },
    beforeUnmount() {
        if (this.processPartialsRaf != null) {
            cancelAnimationFrame(this.processPartialsRaf);
            this.processPartialsRaf = null;
        }
        clearInterval(this.reloadInterval);
        if (typeof this._liveTransportReadyWatch === "function") {
            this._liveTransportReadyWatch();
            this._liveTransportReadyWatch = null;
        }
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.onWebsocketReconnected);
        window.removeEventListener(NOMAD_DISPLAY_MODE_EVENT, this.onNomadDisplayModeChanged);
        this.nodesListAbortController?.abort();
        this.nodeDetailAbortController?.abort();
        this.clearPartials();
        this.clearNomadImageState();
        if (this.isLoadingNodePage || this.currentPageDownloadId !== null) {
            this.cancelPageDownload();
        }
        this.nomadPageDownloadChunkBuffers = {};
        this.nomadFileDownloadChunkBuffers = {};
        for (const entry of Object.values(this.nomadnetPageDownloadCallbacks || {})) {
            entry?.cancelPendingSend?.();
        }
        this.nomadnetPageDownloadCallbacks = {};
        this.releasePageOwnedFileTransfers();
        this.nomadImageDownloadCallbacks = {};
        this.teardownMultilineExpansion();

        offWsEvent(WS_EVENTS.ANNOUNCE, this.onNomadAnnounceEvent);
        offWsEvent(WS_EVENTS.NOMADNET_PAGE_DOWNLOAD, this.onNomadPageDownloadEvent);
        offWsEvent(WS_EVENTS.NOMADNET_FILE_DOWNLOAD, this.onNomadFileDownloadEvent);
        offWsEvent(WS_EVENTS.NOMADNET_DOWNLOAD_CANCELLED, this.onNomadDownloadCancelledEvent);
        offWsEvent(WS_EVENTS.NOMADNET_PAGE_ARCHIVES, this.onNomadPageArchivesEvent);
        offWsEvent(WS_EVENTS.NOMADNET_PAGE_ARCHIVE_ADDED, this.onNomadPageArchiveAddedEvent);
        offWsEvent(WS_EVENTS.ERROR, this.onWsErrorEvent);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, this.onIdentitySwitched);
        GlobalEmitter.off(MICRON_WASM_OVERRIDE_CHANGED_EVENT, this.refreshMicronWasmReleaseLabel);
    },
    created() {
        // Tabs that opened on a node close it entirely. Tabs that started on
        // the node list keep that list when the viewer closes.
        this._startedWithDestination = Boolean((this.destinationHash || "").trim());
    },
    mounted() {
        this.rememberHistoryPosition();
        // listen for websocket messages
        onWsEvent(WS_EVENTS.ANNOUNCE, this.onNomadAnnounceEvent);
        onWsEvent(WS_EVENTS.NOMADNET_PAGE_DOWNLOAD, this.onNomadPageDownloadEvent);
        onWsEvent(WS_EVENTS.NOMADNET_FILE_DOWNLOAD, this.onNomadFileDownloadEvent);
        onWsEvent(WS_EVENTS.NOMADNET_DOWNLOAD_CANCELLED, this.onNomadDownloadCancelledEvent);
        onWsEvent(WS_EVENTS.NOMADNET_PAGE_ARCHIVES, this.onNomadPageArchivesEvent);
        onWsEvent(WS_EVENTS.NOMADNET_PAGE_ARCHIVE_ADDED, this.onNomadPageArchiveAddedEvent);
        onWsEvent(WS_EVENTS.ERROR, this.onWsErrorEvent);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, this.onIdentitySwitched);
        GlobalEmitter.on(MICRON_WASM_OVERRIDE_CHANGED_EVENT, this.refreshMicronWasmReleaseLabel);
        window.addEventListener(NOMAD_DISPLAY_MODE_EVENT, this.onNomadDisplayModeChanged);
        this.refreshMicronWasmReleaseLabel();

        this.$watch(
            () => useConfigStore().config?.nomad_micron_wasm_enabled,
            async (enabled) => {
                if (!isMicronWasmBundled()) {
                    this.nomadMicronWasmReady = false;
                    return;
                }
                if (!enabled) {
                    this.nomadMicronWasmReady = false;
                    return;
                }
                invalidateNomadMicronWasmPreload();
                this.nomadMicronWasmReady = await preloadNomadMicronWasm();
            }
        );

        this.$watch(
            () => useConfigStore().config?.nomad_micron_default_engine,
            () => {
                if (this.nodePageContent && this.nodePagePathIsMicronMu) {
                    const content = this.nodePageContent;
                    this.nodePageContent = null;
                    this.$nextTick(() => {
                        this.nodePageContent = content;
                        this.beginCrashTabRenderWait();
                    });
                }
            }
        );

        if (isMicronWasmBundled() && useConfigStore().config?.nomad_micron_wasm_enabled === true) {
            preloadNomadMicronWasm().then((ok) => {
                this.nomadMicronWasmReady = ok === true;
            });
        }

        // load nomadnetwork node if a destination hash was provided on page load
        const bootstrapHash = (this.destinationHash || "").trim();
        if (bootstrapHash) {
            const bootstrapPath = this.embedded ? this.initialPath : this.$route.query.path;
            const bootstrapArchiveId = this.embedded ? null : this.$route.query.archive_id;
            (async () => {
                await this.getNomadnetworkNodeAnnounce(bootstrapHash);

                this.selectedNode = this.resolveNodeForHash(bootstrapHash);

                this.getNodePath(bootstrapHash);

                if (bootstrapArchiveId) {
                    await this.loadArchivedPage(bootstrapArchiveId);
                } else if (bootstrapPath) {
                    await this.onNodePageUrlClick(`${bootstrapHash}:${bootstrapPath}`);
                } else {
                    await this.onNodePageUrlClick(`${bootstrapHash}:${this.defaultNodePagePath}`);
                }
            })();
        }

        this.getFavourites();
        this.getNomadnetworkNodeAnnounces();

        // update info every few seconds (slower when live transport is ready)
        this.startFavouritesPollInterval();
        this._liveTransportReadyWatch = this.$watch(
            () => useNetworkStore().liveTransportReady,
            () => {
                this.startFavouritesPollInterval();
            }
        );

        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.onWebsocketReconnected);
        this.$nextTick(() => this.scheduleProcessPartials());
    },
    methods: {
        formatDestinationHash(destinationHash) {
            return Utils.formatDestinationHash(destinationHash);
        },
        async copySelectedNodeAddress() {
            const hash = (this.selectedNode?.destination_hash || "").trim();
            if (!hash) {
                return;
            }
            try {
                await navigator.clipboard.writeText(hash);
                ToastUtils.success(this.$t("common.copied"));
            } catch {
                ToastUtils.error(this.$t("common.failed_to_copy"));
            }
        },
        onWebsocketReconnected() {
            this.getFavourites();
            this.getNomadnetworkNodeAnnounces();
            this.resendInFlightNomadDownloads();
        },
        // Downloads sent on the previous socket report their results to the
        // dead client and never arrive here, so the page/file/image would
        // spin forever. Cancel the orphaned backend transfer and re-issue
        // the request on the new socket.
        resendInFlightNomadDownloads() {
            for (const map of [this.nomadnetPageDownloadCallbacks, this.nomadnetFileDownloadCallbacks]) {
                for (const key of Object.keys(map || {})) {
                    const entry = map[key];
                    if (!entry || !entry.sent || typeof entry.payload !== "string") {
                        continue;
                    }
                    const oldDownloadId = entry.downloadId;
                    entry.downloadId = null;
                    if (oldDownloadId != null) {
                        // clearing ids first keeps the "cancelled" event for
                        // the old download from purging the resent entry or
                        // flashing the cancelled UI state
                        if (entry.primary && this.currentPageDownloadId === oldDownloadId) {
                            this.currentPageDownloadId = null;
                        }
                        if (this.currentFileDownloadId === oldDownloadId) {
                            this.currentFileDownloadId = null;
                        }
                        for (const imageContext of Object.values(this.nomadImageDownloadCallbacks || {})) {
                            if (imageContext && imageContext.downloadId === oldDownloadId) {
                                imageContext.downloadId = null;
                            }
                        }
                        WebSocketConnection.send(
                            JSON.stringify({
                                type: "nomadnet.download.cancel",
                                download_id: oldDownloadId,
                            })
                        );
                    }
                    if (WebSocketConnection.send(entry.payload)) {
                        continue;
                    }
                    // socket died between the reconnect event and this
                    // resend: settle the entry the same way a failed
                    // initial send does, so the download does not spin
                    delete map[key];
                    const reason =
                        typeof this.$t === "function"
                            ? this.$t("nomadnet.websocket_not_connected")
                            : "websocket_not_connected";
                    if (entry.onFailureCallback) {
                        entry.onFailureCallback(reason);
                    } else if (entry.primary && this.isLoadingNodePage) {
                        this.isLoadingNodePage = false;
                        this.nodePageLoadPhase = null;
                        this.currentPageDownloadId = null;
                        this.nodePageContent = `Failed loading page: ${reason}`;
                        ToastUtils.error(
                            typeof this.$t === "function"
                                ? this.$t("nomadnet.failed_to_load_page")
                                : "failed_to_load_page"
                        );
                    }
                }
            }
        },
        startFavouritesPollInterval() {
            if (this.reloadInterval) {
                clearInterval(this.reloadInterval);
                this.reloadInterval = null;
            }
            const pollMs = useNetworkStore().liveTransportReady ? 30000 : 5000;
            this.reloadInterval = setInterval(() => {
                if (this.shouldPollFavourites()) {
                    this.getFavourites();
                }
            }, pollMs);
        },
        shouldPollFavourites() {
            return shouldPollKeepAliveEmbedded(this.embedded, this.isActive);
        },
        onIdentitySwitched() {
            this.favourites = [];
            this.nodePageCache = {};
            this.nodes = {};
            this.selectedNode = null;
            this.nodePageContent = null;
            this.nomadImagePerNodePolicies = {};
            this.clearNomadImageState();
            this.clearPartials?.();
            this.getFavourites();
            this.getNomadnetworkNodeAnnounces();
        },
        async refreshMicronWasmReleaseLabel() {
            if (!isMicronWasmBundled()) {
                this.micronWasmReleaseLabel = null;
                return;
            }
            this.micronWasmReleaseLabel = await getEffectiveMicronWasmReleaseLabel();
        },
        getEmbeddedTabStateHash() {
            return (this.selectedNode?.destination_hash || "").trim();
        },
        async restoreEmbeddedTabState(destinationHash, pagePath = null) {
            const hash = (destinationHash || "").trim();
            if (!this.embedded || !hash) {
                return;
            }
            try {
                await this.getNomadnetworkNodeAnnounce(hash);
                this.selectedNode = this.resolveNodeForHash(hash);
                const path = typeof pagePath === "string" && pagePath.length > 0 ? pagePath : this.defaultNodePagePath;
                await this.loadNodePage(hash, path, null, false, true);
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("nomadnet.tab_restore_failed"));
            }
        },
        ownsNomadPageDownloadEvent(nomadnetPageDownload, downloadId) {
            const responsePagePath = `${nomadnetPageDownload.destination_hash}:${nomadnetPageDownload.page_path}`;
            const callbackKey = this.getNomadnetPageDownloadCallbackKey(
                nomadnetPageDownload.destination_hash,
                nomadnetPageDownload.page_path
            );
            if (this.nomadnetPageDownloadCallbacks[callbackKey]) {
                return true;
            }
            if (this.currentPageDownloadId !== null && this.currentPageDownloadId === downloadId) {
                return true;
            }
            if (!this.nodePagePath || this.nodePagePath !== responsePagePath) {
                return false;
            }
            if (this.isLoadingNodePage) {
                return true;
            }
            return !this.embedded || this.isActive;
        },
        ownsNomadFileDownloadEvent(nomadnetFileDownload, downloadId) {
            const callbackKey = this.getNomadnetFileDownloadCallbackKey(
                nomadnetFileDownload.destination_hash,
                nomadnetFileDownload.file_path
            );
            if (this.nomadnetFileDownloadCallbacks[callbackKey]) {
                return true;
            }
            if (this.currentFileDownloadId !== null && this.currentFileDownloadId === downloadId) {
                return true;
            }
            const imageId = nomadnetFileDownload.data?.image_id;
            if (imageId != null && this.nomadImageDownloadCallbacks[imageId]) {
                return true;
            }
            return !this.embedded || this.isActive;
        },
        /**
         * Returns true if the given page content represents a failed load.
         * Matches the explicit "request_failed" sentinel and the user-facing
         * "Failed loading page: ..." string set when a download callback fires
         * with a failure reason (e.g. "Could not establish link to destination.").
         */
        isFailedPageContent(content) {
            if (content == null) {
                return false;
            }
            if (content === "request_failed") {
                return true;
            }
            if (typeof content !== "string") {
                return false;
            }
            return content.startsWith("Failed loading page:");
        },
        /**
         * Cancelled downloads use a stable sentinel so the crash-tab renderer
         * never mounts an empty white iframe for status text.
         */
        isCancelledPageContent(content) {
            if (content == null || typeof content !== "string") {
                return false;
            }
            if (content === "page_download_cancelled") {
                return true;
            }
            try {
                return content === this.$t("nomadnet.page_download_cancelled");
            } catch {
                return false;
            }
        },
        applyPageDownloadCancelledUi() {
            this.pageRenderAborted = false;
            this.isCrashTabRendering = false;
            this.isLoadingNodePage = false;
            this.nodePageLoadPhase = null;
            this.nodePageProgress = 0;
            this.nodePageContent = "page_download_cancelled";
        },
        async applyNomadMicronDefaultEngine(engine) {
            if (!isMicronWasmBundled()) {
                return;
            }
            if (!useConfigStore().config?.nomad_micron_wasm_enabled) {
                return;
            }
            const next = engine === "wasm" ? "wasm" : "js";
            if ((useConfigStore().config?.nomad_micron_default_engine || "js") === next) {
                return;
            }
            try {
                const cfg = await patchServerConfig({ nomad_micron_default_engine: next }, window.api);
                useConfigStore().mergeConfig(cfg);
                if (this.nodePageContent && this.nodePagePathIsMicronMu) {
                    const content = this.nodePageContent;
                    this.nodePageContent = null;
                    this.$nextTick(() => {
                        this.nodePageContent = content;
                        this.beginCrashTabRenderWait();
                    });
                }
            } catch (e) {
                console.error("Failed to update Micron default engine", e);
                ToastUtils.error(this.$t("nomadnet.renderer_setting_failed"));
            }
        },
        scheduleProcessPartials() {
            if (this.processPartialsRaf != null) {
                cancelAnimationFrame(this.processPartialsRaf);
            }
            this.processPartialsRaf = requestAnimationFrame(() => {
                this.processPartialsRaf = null;
                this.processPartials();
            });
        },
        teardownMultilineExpansion() {
            if (typeof this.multilineCleanup === "function") {
                try {
                    this.multilineCleanup();
                } catch (e) {
                    console.warn("nomadnet: multiline cleanup failed", e);
                }
            }
            this.multilineCleanup = null;
            this.multilineHintVisible = false;
        },
        refreshMultilineExpansion() {
            this.teardownMultilineExpansion();
            if (this.isShowingNodePageSource) return;
            if (this.nomadMicronWasmActive) return;
            const path = this.nodePagePath || "";
            const [pagePathWithoutData] = path.split("`");
            if (!pagePathWithoutData.toLowerCase().endsWith(".mu")) return;
            const container = this.$el?.querySelector?.(".nodeContainer");
            if (!container) return;
            const onArmed = (e) => {
                e.detail?.element?.classList?.add("Mu-armed");
                this.multilineHintVisible = true;
            };
            const onDisarmed = (e) => {
                e.detail?.element?.classList?.remove("Mu-armed");
                this.multilineHintVisible = false;
            };
            const onExpanded = (e) => {
                e.detail?.element?.classList?.add("Mu-multiline");
                this.multilineHintVisible = false;
            };
            container.addEventListener("micron-multiline-armed", onArmed);
            container.addEventListener("micron-multiline-disarmed", onDisarmed);
            container.addEventListener("micron-field-multiline-enabled", onExpanded);
            const detach = MicronParser.enableDoubleEnterMultiline(container, {
                windowMs: 500,
                rows: 4,
            });
            this.multilineCleanup = () => {
                container.removeEventListener("micron-multiline-armed", onArmed);
                container.removeEventListener("micron-multiline-disarmed", onDisarmed);
                container.removeEventListener("micron-field-multiline-enabled", onExpanded);
                if (typeof detach === "function") detach();
            };
        },
        openNomadnetPopout() {
            if (this.isPrivate || !this.selectedNode) {
                return;
            }
            const destinationHash = this.selectedNode.destination_hash || "";
            const encodedHash = encodeURIComponent(destinationHash);
            const url = `${window.location.origin}${window.location.pathname}#/popout/nomadnetwork/${encodedHash}`;
            window.open(url, "_blank", "width=1100,height=800,noopener");
        },
        async openNomadPageTranslation() {
            // The rendered page lives in the sandboxed crash-tab frame, so
            // ask it for text over postMessage. The .nodeContainer fallback
            // covers non-frame content such as the plain shell states.
            let text = "";
            try {
                const crashTab = this.$refs.crashTab;
                if (crashTab && typeof crashTab.getPageText === "function") {
                    text = (await crashTab.getPageText()) || "";
                }
            } catch {
                text = "";
            }
            if (!text.trim()) {
                const container = this.$el?.querySelector?.(".nodeContainer");
                text = container ? container.innerText?.trim() : "";
            }
            if (!text.trim()) {
                ToastUtils.info(this.$t("nomadnet.no_page_text_to_translate"));
                return;
            }
            text = text.trim();
            const maxLen = 2000;
            const snippet = text.length > maxLen ? `${text.slice(0, maxLen)}...` : text;
            const encoded = encodeURIComponent(snippet);
            const url = `${window.location.origin}${window.location.pathname}#/translator?text=${encoded}`;
            window.open(url, "_blank", "noopener");
        },
        checkIfSelectedNodeBlocked() {
            if (!this.selectedNode) {
                this.isSelectedNodeBlocked = false;
                return;
            }
            const identityHash = this.selectedNode.identity_hash || this.selectedNode.destination_hash;
            this.isSelectedNodeBlocked = useIdentityStore().blockedDestinations.some(
                (b) => b.destination_hash === identityHash
            );
        },
        getLinkNavOptions(event) {
            const modifierClick = event.ctrlKey || event.metaKey;
            const middleClick = event.button === 1;
            return {
                forceNewTab: modifierClick || middleClick,
                activate: !modifierClick && !middleClick,
            };
        },
        shouldOpenInNewTab(destinationHash, navOptions = {}) {
            if (!this.embedded || !this.tabsEnabled) {
                return false;
            }
            if (navOptions.forceNewTab) {
                return true;
            }
            if (!destinationHash || !this.destinationHash) {
                return false;
            }
            return destinationHash !== this.destinationHash;
        },
        emitOpenNode(destinationHash, pagePath, title = null, navOptions = {}) {
            this.$emit("open-node", {
                destinationHash,
                pagePath,
                title,
                activate: navOptions.activate !== false,
                forceNewTab: navOptions.forceNewTab === true,
            });
        },
        onElementClick(event) {
            handleRichHtmlLinkClick(event, {
                onNomadUrl: (url) => {
                    this.onNodePageUrlClick(url, null, true, false, this.getLinkNavOptions(event));
                },
                onLxmfAddress: (address) => {
                    const routeName = this.isPopoutMode ? "messages-popout" : "messages";
                    this.$router.push({
                        name: routeName,
                        params: { destinationHash: address },
                    });
                },
                onOpenNode: (destination, fields) => {
                    this.onNodePageUrlClick(destination, fields, true, false, this.getLinkNavOptions(event));
                },
            });
        },
        onNomadAnnounceEvent(json) {
            if (json?.announce?.aspect === "nomadnetwork.node") {
                this.updateNodeFromAnnounce(json.announce);
            }
        },
        async onWebsocketMessage(message) {
            const raw = typeof message === "string" ? message : message?.data;
            const json = typeof raw === "string" ? JSON.parse(raw) : message;
            await this._handleNomadWsPayload(json);
        },
        async onNomadPageDownloadEvent(json) {
            await this._handleNomadWsPayload({ ...json, type: "nomadnet.page.download" });
        },
        async onNomadFileDownloadEvent(json) {
            await this._handleNomadWsPayload({ ...json, type: "nomadnet.file.download" });
        },
        onNomadDownloadCancelledEvent(json) {
            return this._handleNomadWsPayload({ ...json, type: "nomadnet.download.cancelled" });
        },
        onNomadPageArchivesEvent(json) {
            return this._handleNomadWsPayload({ ...json, type: "nomadnet.page.archives" });
        },
        onNomadPageArchiveAddedEvent(json) {
            return this._handleNomadWsPayload({ ...json, type: "nomadnet.page.archive.added" });
        },
        async _handleNomadWsPayload(json) {
            switch (json.type) {
                case "announce": {
                    const aspect = json?.announce?.aspect;
                    if (aspect === "nomadnetwork.node") {
                        this.updateNodeFromAnnounce(json.announce);
                    }
                    break;
                }
                case "nomadnet.page.download": {
                    let nomadnetPageDownload = json.nomadnet_page_download;
                    const downloadId = json.download_id;

                    if (!this.ownsNomadPageDownloadEvent(nomadnetPageDownload, downloadId)) {
                        break;
                    }

                    if (nomadnetPageDownload.status === "chunk") {
                        this.appendDownloadChunk(this.nomadPageDownloadChunkBuffers, downloadId, nomadnetPageDownload);
                        break;
                    }

                    if (nomadnetPageDownload.status === "success" && nomadnetPageDownload.chunked) {
                        nomadnetPageDownload = {
                            ...nomadnetPageDownload,
                            page_content: this.consumeDownloadChunksAsText(
                                this.nomadPageDownloadChunkBuffers,
                                downloadId
                            ),
                        };
                    }

                    const responsePagePath = `${nomadnetPageDownload.destination_hash}:${nomadnetPageDownload.page_path}`;

                    if (nomadnetPageDownload.status === "success" && nomadnetPageDownload.is_archived_version) {
                        if (downloadId !== this.currentPageDownloadId) {
                            // Reply to a superseded or foreign archive load.
                            return;
                        }
                        this.nodePagePath = responsePagePath;
                        this.nodePagePathUrlInput = responsePagePath;
                        this.isShowingArchivedVersion = true;
                        this.archivedAt = nomadnetPageDownload.archived_at;
                        this.nodePageContent = nomadnetPageDownload.page_content;
                        this.nodePageProgress = 100;
                        this.isLoadingNodePage = false;
                        this.beginCrashTabRenderWait();
                        this.nodePageLoadPhase = null;
                        this.currentPageDownloadId = null;
                        {
                            const pc = nomadnetPageDownload.page_content || "";
                            this.lastPageLoadDurationMs =
                                this.pageLoadStartedAt != null ? Date.now() - this.pageLoadStartedAt : 0;
                            this.lastPageContentBytes = new TextEncoder().encode(pc).length;
                        }
                        this.fetchArchives();
                        return;
                    }

                    if (
                        nomadnetPageDownload.status === "failure" &&
                        this.isLoadingNodePage &&
                        this.currentPageDownloadId === downloadId &&
                        !this.nomadnetPageDownloadCallbacks[
                            this.getNomadnetPageDownloadCallbackKey(
                                nomadnetPageDownload.destination_hash,
                                nomadnetPageDownload.page_path
                            )
                        ]?.onFailureCallback
                    ) {
                        delete this.nomadPageDownloadChunkBuffers[downloadId];
                        this.isLoadingNodePage = false;
                        this.nodePageLoadPhase = null;
                        this.currentPageDownloadId = null;
                        this.nodePageProgress = 0;
                        ToastUtils.error(this.$t("nomadnet.failed_to_load_page"));
                        this.nodePageContent = `Failed loading page: ${
                            nomadnetPageDownload.failure_reason || "archive not found"
                        }`;
                        return;
                    }

                    // ignore response if it's for a different page than currently requested/viewed
                    // but allow responses for partial pages (they have registered callbacks)
                    if (this.nodePagePath && responsePagePath !== this.nodePagePath) {
                        const callbackKey = this.getNomadnetPageDownloadCallbackKey(
                            nomadnetPageDownload.destination_hash,
                            nomadnetPageDownload.page_path
                        );
                        if (!this.nomadnetPageDownloadCallbacks[callbackKey]) {
                            return;
                        }
                    }

                    if (nomadnetPageDownload.status === "started") {
                        const startedCallbackKey = this.getNomadnetPageDownloadCallbackKey(
                            nomadnetPageDownload.destination_hash,
                            nomadnetPageDownload.page_path
                        );
                        const startedCallback = this.nomadnetPageDownloadCallbacks[startedCallbackKey];
                        const eventRequestId = json.request_id ?? nomadnetPageDownload.request_id;
                        if (!startedCallback) {
                            // The entry was removed before this transfer was
                            // tagged (cancelPageDownload with no download id).
                            // Cancel the orphaned backend transfer, but only
                            // for the page this instance is showing: started
                            // events are broadcast to every tab.
                            if (
                                this.pendingNomadPageCancelWithoutId &&
                                this.nodePagePath &&
                                responsePagePath === this.nodePagePath
                            ) {
                                this.pendingNomadPageCancelWithoutId = false;
                                WebSocketConnection.send(
                                    JSON.stringify({
                                        type: "nomadnet.download.cancel",
                                        download_id: downloadId,
                                    })
                                );
                            }
                            break;
                        }
                        if (startedCallback.cancelled) {
                            // Tombstone left for a sent-but-untagged request
                            // that was cancelled or replaced. This started is
                            // the orphaned transfer, so cancel it.
                            this.pendingNomadPageCancelWithoutId = false;
                            delete this.nomadnetPageDownloadCallbacks[startedCallbackKey];
                            WebSocketConnection.send(
                                JSON.stringify({
                                    type: "nomadnet.download.cancel",
                                    download_id: downloadId,
                                })
                            );
                            return;
                        }
                        if (
                            startedCallback.requestId != null &&
                            eventRequestId != null &&
                            String(startedCallback.requestId) !== String(eventRequestId)
                        ) {
                            // Started belongs to a request this key replaced.
                            // Its backend transfer is orphaned. Cancel it
                            // instead of tagging the new entry.
                            WebSocketConnection.send(
                                JSON.stringify({
                                    type: "nomadnet.download.cancel",
                                    download_id: downloadId,
                                })
                            );
                            return;
                        }
                        if (this.pendingNomadPageCancelWithoutId && startedCallback.primary) {
                            this.pendingNomadPageCancelWithoutId = false;
                            // Drop the entry rather than tagging it: a later
                            // started event for a replacement backend download
                            // must not resurrect a page the user cancelled.
                            startedCallback.cancelPendingSend?.();
                            delete this.nomadnetPageDownloadCallbacks[startedCallbackKey];
                            WebSocketConnection.send(
                                JSON.stringify({
                                    type: "nomadnet.download.cancel",
                                    download_id: downloadId,
                                })
                            );
                            return;
                        }
                        if (startedCallback.downloadId != null && startedCallback.downloadId !== downloadId) {
                            // Backend restarted this transfer after the entry
                            // was already tagged: stale attempt, cancel it.
                            WebSocketConnection.send(
                                JSON.stringify({
                                    type: "nomadnet.download.cancel",
                                    download_id: downloadId,
                                })
                            );
                            return;
                        }
                        // Tag the entry so a later cancelled event can purge it.
                        startedCallback.downloadId = downloadId;
                        // Partials must not steal currentPageDownloadId from the main page load.
                        if (startedCallback.primary) {
                            this.currentPageDownloadId = downloadId;
                        }
                        return;
                    }

                    if (nomadnetPageDownload.status === "phase") {
                        if (this.currentPageDownloadId !== downloadId) {
                            return;
                        }
                        if (this.nodePagePath && responsePagePath !== this.nodePagePath) {
                            return;
                        }
                        this.nodePageLoadPhase = nomadnetPageDownload.load_phase || null;
                        return;
                    }

                    // find download callbacks
                    const getNomadnetPageDownloadCallbackKey = this.getNomadnetPageDownloadCallbackKey(
                        nomadnetPageDownload.destination_hash,
                        nomadnetPageDownload.page_path
                    );
                    const nomadnetPageDownloadCallback =
                        this.nomadnetPageDownloadCallbacks[getNomadnetPageDownloadCallbackKey];

                    // if no callback found for other statuses, return
                    if (!nomadnetPageDownloadCallback) {
                        return;
                    }

                    if (nomadnetPageDownloadCallback.cancelled && downloadId !== this.currentPageDownloadId) {
                        // Tombstone for a sent-but-untagged request that was
                        // cancelled. Terminal events retire it. Progress means
                        // the transfer still runs and needs a cancel.
                        this.pendingNomadPageCancelWithoutId = false;
                        delete this.nomadnetPageDownloadCallbacks[getNomadnetPageDownloadCallbackKey];
                        if (nomadnetPageDownload.status === "progress") {
                            WebSocketConnection.send(
                                JSON.stringify({
                                    type: "nomadnet.download.cancel",
                                    download_id: downloadId,
                                })
                            );
                        }
                        return;
                    }

                    // Drop events from a transfer this key replaced. Page
                    // events echo the request_id we sent, and a tagged entry
                    // must see its own download id.
                    const pageEventRequestId = json.request_id ?? nomadnetPageDownload.request_id;
                    if (
                        (nomadnetPageDownloadCallback.requestId != null &&
                            pageEventRequestId != null &&
                            String(nomadnetPageDownloadCallback.requestId) !== String(pageEventRequestId)) ||
                        (nomadnetPageDownloadCallback.downloadId != null &&
                            nomadnetPageDownloadCallback.downloadId !== downloadId)
                    ) {
                        return;
                    }

                    // handle success
                    if (nomadnetPageDownload.status === "success") {
                        if (nomadnetPageDownloadCallback.onSuccessCallback) {
                            nomadnetPageDownloadCallback.onSuccessCallback(nomadnetPageDownload.page_content);
                        }
                        delete this.nomadnetPageDownloadCallbacks[getNomadnetPageDownloadCallbackKey];
                        if (this.currentPageDownloadId === downloadId) {
                            this.currentPageDownloadId = null;
                        }
                        return;
                    }

                    // handle failure
                    if (nomadnetPageDownload.status === "failure" && nomadnetPageDownloadCallback.onFailureCallback) {
                        this.hasArchivesForCurrentPage = this.isPrivate ? false : nomadnetPageDownload.has_archives;
                        nomadnetPageDownloadCallback.onFailureCallback(nomadnetPageDownload.failure_reason);
                        delete this.nomadnetPageDownloadCallbacks[getNomadnetPageDownloadCallbackKey];
                        delete this.nomadPageDownloadChunkBuffers[downloadId];
                        if (this.currentPageDownloadId === downloadId) {
                            this.currentPageDownloadId = null;
                        }
                        return;
                    }

                    // handle progress
                    if (nomadnetPageDownload.status === "progress" && nomadnetPageDownloadCallback.onProgressCallback) {
                        nomadnetPageDownloadCallback.onProgressCallback(nomadnetPageDownload.progress);
                        return;
                    }

                    break;
                }
                case "nomadnet.file.download": {
                    let nomadnetFileDownload = json.nomadnet_file_download;
                    const downloadId = json.download_id;

                    if (nomadDownloadsOwnsEvent(json)) {
                        break;
                    }

                    if (!this.ownsNomadFileDownloadEvent(nomadnetFileDownload, downloadId)) {
                        break;
                    }

                    if (nomadnetFileDownload.status === "chunk") {
                        this.appendDownloadChunk(this.nomadFileDownloadChunkBuffers, downloadId, nomadnetFileDownload);
                        break;
                    }

                    if (nomadnetFileDownload.status === "success" && nomadnetFileDownload.chunked) {
                        nomadnetFileDownload = {
                            ...nomadnetFileDownload,
                            file_bytes: this.consumeDownloadChunksAsBase64(
                                this.nomadFileDownloadChunkBuffers,
                                downloadId
                            ),
                        };
                    }

                    const imageId = nomadnetFileDownload.data?.image_id;
                    if (imageId != null && this.nomadImageDownloadCallbacks[imageId]) {
                        const imageCallback = this.nomadImageDownloadCallbacks[imageId];
                        if (!this.ownsNomadImageDownloadEvent(nomadnetFileDownload, imageId)) {
                            return;
                        }
                        if (nomadnetFileDownload.status === "started") {
                            imageCallback.downloadId = downloadId;
                            return;
                        }
                        if (nomadnetFileDownload.status === "success" && imageCallback.onSuccessCallback) {
                            imageCallback.onSuccessCallback(
                                nomadnetFileDownload.file_name,
                                nomadnetFileDownload.file_bytes
                            );
                            delete this.nomadImageDownloadCallbacks[imageId];
                            return;
                        }
                        if (nomadnetFileDownload.status === "failure" && imageCallback.onFailureCallback) {
                            imageCallback.onFailureCallback(nomadnetFileDownload.failure_reason);
                            delete this.nomadImageDownloadCallbacks[imageId];
                            delete this.nomadFileDownloadChunkBuffers[downloadId];
                            return;
                        }
                        if (nomadnetFileDownload.status === "progress" && imageCallback.onProgressCallback) {
                            imageCallback.onProgressCallback(nomadnetFileDownload.progress);
                            return;
                        }
                    }

                    if (nomadnetFileDownload.status === "started") {
                        const fileCallbackKey = this.getNomadnetFileDownloadCallbackKey(
                            nomadnetFileDownload.destination_hash,
                            nomadnetFileDownload.file_path
                        );
                        const fileEntry = this.nomadnetFileDownloadCallbacks[fileCallbackKey];
                        if (!fileEntry) {
                            break;
                        }
                        const fileEventRequestId =
                            json.request_id ?? nomadnetFileDownload.request_id ?? nomadnetFileDownload.data?.request_id;
                        if (
                            (fileEntry.requestId != null &&
                                fileEventRequestId != null &&
                                String(fileEntry.requestId) !== String(fileEventRequestId)) ||
                            (fileEntry.downloadId != null && fileEntry.downloadId !== downloadId)
                        ) {
                            // Started belongs to a transfer this key replaced
                            // or to an older backend attempt. Cancel it so it
                            // cannot clobber the live download id.
                            WebSocketConnection.send(
                                JSON.stringify({
                                    type: "nomadnet.download.cancel",
                                    download_id: downloadId,
                                })
                            );
                            return;
                        }
                        fileEntry.downloadId = downloadId;
                        this.currentFileDownloadId = downloadId;
                        AndroidDownloadBridge.sessionStart(downloadId);
                        AndroidDownloadBridge.notifyProgress(
                            downloadId,
                            this.nomadDownloadFileName(nomadnetFileDownload),
                            0
                        );
                        return;
                    }

                    // find download callbacks
                    const getNomadnetFileDownloadCallbackKey = this.getNomadnetFileDownloadCallbackKey(
                        nomadnetFileDownload.destination_hash,
                        nomadnetFileDownload.file_path
                    );
                    const nomadnetFileDownloadCallback =
                        this.nomadnetFileDownloadCallbacks[getNomadnetFileDownloadCallbackKey];
                    if (!nomadnetFileDownloadCallback) {
                        console.log(
                            "did not find nomadnet file download callback for key: " +
                                getNomadnetFileDownloadCallbackKey
                        );
                        return;
                    }

                    // Drop events from a transfer this key replaced. File
                    // events echo the request_id we sent, and a tagged entry
                    // must see its own download id.
                    const fileResultRequestId =
                        json.request_id ?? nomadnetFileDownload.request_id ?? nomadnetFileDownload.data?.request_id;
                    if (
                        (nomadnetFileDownloadCallback.requestId != null &&
                            fileResultRequestId != null &&
                            String(nomadnetFileDownloadCallback.requestId) !== String(fileResultRequestId)) ||
                        (nomadnetFileDownloadCallback.downloadId != null &&
                            nomadnetFileDownloadCallback.downloadId !== downloadId)
                    ) {
                        return;
                    }

                    // handle success
                    if (nomadnetFileDownload.status === "success" && nomadnetFileDownloadCallback.onSuccessCallback) {
                        nomadnetFileDownloadCallback.onSuccessCallback(
                            nomadnetFileDownload.file_name,
                            nomadnetFileDownload.file_bytes,
                            downloadId
                        );
                        AndroidDownloadBridge.sessionEnd(downloadId);
                        delete this.nomadnetFileDownloadCallbacks[getNomadnetFileDownloadCallbackKey];
                        if (this.currentFileDownloadId === downloadId) {
                            this.currentFileDownloadId = null;
                        }
                        return;
                    }

                    // handle failure
                    if (nomadnetFileDownload.status === "failure" && nomadnetFileDownloadCallback.onFailureCallback) {
                        AndroidDownloadBridge.notifyFailed(
                            downloadId,
                            this.nomadDownloadFileName(nomadnetFileDownload)
                        );
                        AndroidDownloadBridge.sessionEnd(downloadId);
                        nomadnetFileDownloadCallback.onFailureCallback(nomadnetFileDownload.failure_reason);
                        delete this.nomadnetFileDownloadCallbacks[getNomadnetFileDownloadCallbackKey];
                        delete this.nomadFileDownloadChunkBuffers[downloadId];
                        if (this.currentFileDownloadId === downloadId) {
                            this.currentFileDownloadId = null;
                        }
                        return;
                    }

                    // handle progress
                    if (nomadnetFileDownload.status === "progress" && nomadnetFileDownloadCallback.onProgressCallback) {
                        nomadnetFileDownloadCallback.onProgressCallback(nomadnetFileDownload.progress);
                        AndroidDownloadBridge.notifyProgress(
                            downloadId,
                            this.nomadDownloadFileName(nomadnetFileDownload),
                            nomadnetFileDownload.progress * 100
                        );
                        return;
                    }

                    break;
                }
                case "nomadnet.download.cancelled": {
                    // handle download cancellation
                    const downloadId = json.download_id;
                    delete this.nomadPageDownloadChunkBuffers[downloadId];
                    delete this.nomadFileDownloadChunkBuffers[downloadId];
                    if (nomadDownloadsOwnsEvent(json)) {
                        break;
                    }
                    this.purgeDownloadCallbacksForId(downloadId);
                    AndroidDownloadBridge.cancelNotification(downloadId);
                    AndroidDownloadBridge.sessionEnd(downloadId);

                    // clear page download if it matches
                    if (this.currentPageDownloadId === downloadId) {
                        this.currentPageDownloadId = null;
                        this.pendingNomadPageCancelWithoutId = false;
                        this.applyPageDownloadCancelledUi();
                    } else if (this.isCancelledPageContent(this.nodePageContent)) {
                        this.pendingNomadPageCancelWithoutId = false;
                    }

                    // clear file download if it matches
                    if (this.currentFileDownloadId === downloadId) {
                        this.currentFileDownloadId = null;
                    }

                    break;
                }
                case "nomadnet.page.archives": {
                    const currentRelativePath = this.nodePagePath?.includes(":")
                        ? this.nodePagePath.split(":").slice(1).join(":")
                        : this.nodePagePath;

                    if (
                        this.selectedNode &&
                        json.destination_hash === this.selectedNode.destination_hash &&
                        (json.page_path === this.nodePagePath || json.page_path === currentRelativePath)
                    ) {
                        this.pageArchives = json.archives;
                        this.isLoadingArchives = false;

                        if (this.pendingLoadLatestArchive) {
                            this.pendingLoadLatestArchive = false;
                            if (this.pageArchives.length > 0) {
                                this.loadArchivedPage(this.pageArchives[0].id);
                            } else {
                                ToastUtils.info(this.$t("nomadnet.no_archives_for_this_page"));
                            }
                        }
                    }
                    break;
                }
                case "nomadnet.page.archive.added": {
                    const currentRelativePath = this.nodePagePath?.includes(":")
                        ? this.nodePagePath.split(":").slice(1).join(":")
                        : this.nodePagePath;

                    if (
                        this.selectedNode &&
                        json.destination_hash === this.selectedNode.destination_hash &&
                        (json.page_path === this.nodePagePath || json.page_path === currentRelativePath)
                    ) {
                        ToastUtils.success(this.$t("nomadnet.page_archived_successfully"));
                        this.fetchArchives();
                    }
                    break;
                }
            }
        },
        onDestinationPathClick: function (path) {
            ToastUtils.info(
                `${path.hops} ${path.hops === 1 ? this.$t("app.hop") : this.$t("app.hops_plural")} away via ${path.next_hop_interface}`
            );
        },
        async getFavourites() {
            try {
                const response = await favouritesApi.listFavourites({
                    params: {
                        aspect: "nomadnetwork.node",
                    },
                });
                this.favourites = response.data.favourites;
            } catch (e) {
                // do nothing if failed to load favourites
                console.log(e);
            }
        },
        isUnknownNodeName(name) {
            return isUnknownNodeDisplayName(name, this.$t("nomadnet.unknown_node"));
        },
        resolveNodeForHash(destinationHash) {
            const hash = (destinationHash || "").trim();
            if (!hash) {
                return null;
            }
            const cached = this.nodes[hash];
            const favourite = this.favourites.find((f) => f.destination_hash === hash);
            const favouriteName = favourite?.custom_display_name || favourite?.display_name || "";
            if (cached) {
                const cachedName = cached.custom_display_name || cached.display_name || "";
                if (this.isUnknownNodeName(cachedName) && favouriteName && !this.isUnknownNodeName(favouriteName)) {
                    return {
                        ...cached,
                        display_name: favouriteName,
                        custom_display_name: favourite?.custom_display_name || favouriteName,
                    };
                }
                return cached;
            }
            if (favouriteName && !this.isUnknownNodeName(favouriteName)) {
                return {
                    ...favourite,
                    display_name: favouriteName,
                    aspect: favourite.aspect || "nomadnetwork.node",
                };
            }
            const selectedHash = this.selectedNode?.destination_hash;
            if (selectedHash && Object.is(selectedHash, hash)) {
                const existingName = this.selectedNode.custom_display_name || this.selectedNode.display_name;
                if (existingName && !this.isUnknownNodeName(existingName)) {
                    return this.selectedNode;
                }
            }
            return {
                destination_hash: hash,
                display_name: this.$t("nomadnet.unknown_node"),
                aspect: "nomadnetwork.node",
            };
        },
        isFavourite(destinationHash) {
            return (
                this.favourites.find((favourite) => {
                    return favourite.destination_hash === destinationHash;
                }) != null
            );
        },
        identifiesOnConnect(destinationHash) {
            const favourite = this.favourites.find((f) => f.destination_hash === destinationHash);
            return Boolean(favourite?.identify_on_connect);
        },
        async addFavourite(node) {
            if (this.isPrivate) {
                return false;
            }
            try {
                const existing = this.favourites.find(
                    (favourite) => favourite.destination_hash === node.destination_hash
                );
                const displayName = resolveFavouriteUpsertDisplayName(node, existing, this.$t("nomadnet.unknown_node"));
                await window.api.post(apiPath("/favourites/add"), {
                    destination_hash: node.destination_hash,
                    display_name: displayName,
                    aspect: "nomadnetwork.node",
                });
                await this.getFavourites();
                return true;
            } catch (e) {
                console.log(e);
                return false;
            }
        },
        async removeFavourite(node) {
            if (this.isPrivate) {
                return false;
            }
            try {
                await window.api.delete(apiPath(`/favourites/${node.destination_hash}`));
                await this.getFavourites();
                return true;
            } catch (e) {
                console.log(e);
                return false;
            }
        },
        async onBulkRemoveFavourites(hashes) {
            if (!Array.isArray(hashes) || hashes.length === 0) {
                return;
            }
            let removed = 0;
            for (const h of hashes) {
                try {
                    await window.api.delete(apiPath(`/favourites/${h}`));
                    removed += 1;
                } catch (e) {
                    console.log(e);
                }
            }
            await this.getFavourites();
            if (removed > 0) {
                ToastUtils.success(this.$t("nomadnet.bulk_remove_favourites_done", { count: removed }));
            }
        },
        async onBulkAddFavouritesFromAnnounces(nodes) {
            if (!Array.isArray(nodes) || nodes.length === 0) {
                return;
            }
            let added = 0;
            for (const node of nodes) {
                if (this.isFavourite(node.destination_hash)) {
                    continue;
                }
                try {
                    const displayName = resolveFavouriteUpsertDisplayName(node, null, this.$t("nomadnet.unknown_node"));
                    await window.api.post(apiPath("/favourites/add"), {
                        destination_hash: node.destination_hash,
                        display_name: displayName,
                        aspect: "nomadnetwork.node",
                    });
                    added += 1;
                } catch (e) {
                    console.log(e);
                }
            }
            await this.getFavourites();
            if (added > 0) {
                ToastUtils.success(this.$t("nomadnet.bulk_add_favourites_done", { count: added }));
            }
        },
        async getNomadnetworkNodeAnnounce(destinationHash) {
            try {
                if (this.nodeDetailAbortController) {
                    this.nodeDetailAbortController.abort();
                }
                this.nodeDetailAbortController = new AbortController();
                const response = await announcesApi.listAnnounces({
                    params: {
                        destination_hash: destinationHash,
                        limit: 1,
                    },
                    signal: this.nodeDetailAbortController.signal,
                });

                const nodeAnnounces = response.data.announces;
                for (const nodeAnnounce of nodeAnnounces) {
                    this.updateNodeFromAnnounce(nodeAnnounce);
                }
            } catch (e) {
                if (window.api.isCancel?.(e)) return;
                console.log(e);
            }
        },
        async loadNodePage(
            destinationHash,
            pagePath,
            fieldData = null,
            addToHistory = true,
            loadFromCache = true,
            navOptions = {}
        ) {
            // The backend echoes destination_hash lowercase in every download
            // event; normalize once here so route params and tab state cannot
            // desync the callback keys.
            destinationHash = (destinationHash || "").toLowerCase();
            if (this.shouldOpenInNewTab(destinationHash, navOptions)) {
                this.emitOpenNode(
                    destinationHash,
                    pagePath,
                    this.selectedNode?.custom_display_name || this.selectedNode?.display_name || null,
                    navOptions
                );
                return;
            }

            // update current route (skipped while embedded, as the browser shell owns routing)
            if (this.embedded) {
                this.$emit("navigate", {
                    destinationHash: destinationHash,
                    pagePath: pagePath,
                    title: this.selectedNode?.custom_display_name || this.selectedNode?.display_name || null,
                });
            } else if (!this.isPrivate) {
                const routeName = this.isPopoutMode ? "nomadnetwork-popout" : "nomadnetwork";
                const routeOptions = {
                    name: routeName,
                    params: {
                        destinationHash: destinationHash,
                    },
                };
                if (!this.isPopoutMode && this.$route?.query) {
                    routeOptions.query = { ...this.$route.query };
                }
                this.$router.replace(routeOptions);
            } else if (this.$route?.params?.destinationHash || this.$route?.query?.path) {
                // Private non-embedded: strip any leaked hash/path from the URL bar.
                const routeName = this.isPopoutMode ? "nomadnetwork-popout" : "nomadnetwork";
                const routeOptions = { name: routeName, params: {} };
                if (!this.isPopoutMode && this.$route?.query) {
                    routeOptions.query = { ...this.$route.query };
                    delete routeOptions.query.path;
                    delete routeOptions.query.archive_id;
                    delete routeOptions.query.newTab;
                }
                this.$router.replace(routeOptions);
            }

            // get new sequence for this page load
            const seq = ++this.nodePageRequestSequence;

            this.pendingNomadPageCancelWithoutId = false;
            this.pageRenderAborted = false;
            this.isCrashTabRendering = false;

            // get previous page path
            const previousNodePagePath = this.nodePagePath;

            // update ui
            this.isLoadingNodePage = true;
            this.isShowingArchivedVersion = false;
            this.archivedAt = null;
            this.nodePagePath = `${destinationHash}:${pagePath}`;
            recordNomadVisit(
                destinationHash,
                pagePath,
                this.selectedNode?.custom_display_name || this.selectedNode?.display_name || null,
                this.isPrivate
            );
            this.nodePageContent = null;
            this.pageArchives = [];
            this.nodePageProgress = 0;
            this.nodePageLoadPhase = null;
            this.pageLoadStartedAt = Date.now();
            this.lastPageLoadDurationMs = null;
            this.lastPageContentBytes = null;
            this.clearPartials();
            // In-flight image downloads belong to the previous page. Cancel
            // them so their events cannot write into this page's image slots.
            this.cancelStaleImageDownloads();
            this.crashTabImages = [];

            // update url bar
            this.nodePagePathUrlInput = this.nodePagePath;

            // update node path
            this.getNodePath(destinationHash);

            // add to previous page to history if we are not loading that previous page
            if (addToHistory && previousNodePagePath != null && previousNodePagePath !== this.nodePagePath) {
                this.nodePagePathHistory.push(previousNodePagePath);
                // Cap history so long sessions do not grow it without bound.
                if (this.nodePagePathHistory.length > NODE_PAGE_HISTORY_MAX) {
                    this.nodePagePathHistory.splice(0, this.nodePagePathHistory.length - NODE_PAGE_HISTORY_MAX);
                }
            }

            // check if we can load this page from the cache (never in private browse)
            if (loadFromCache && !this.isPrivate) {
                // load from cache
                const nodePagePathCacheKey = `${destinationHash}:${pagePath}`;
                const cachedNodePageContent = this.nodePageCache[nodePagePathCacheKey];
                if (cachedNodePageContent != null) {
                    // refresh recency for the LRU bound
                    delete this.nodePageCache[nodePagePathCacheKey];
                    this.nodePageCache[nodePagePathCacheKey] = cachedNodePageContent;
                }

                // if page is cache, we can just return it now
                if (cachedNodePageContent != null) {
                    this.nodePageContent = cachedNodePageContent;
                    this.isLoadingNodePage = false;
                    this.beginCrashTabRenderWait();
                    this.nodePageLoadPhase = null;
                    this.lastPageLoadDurationMs = 0;
                    this.lastPageContentBytes = new TextEncoder().encode(cachedNodePageContent).length;
                    this.fetchArchives();
                    return;
                }
            }

            this.downloadNomadNetPage(
                destinationHash,
                pagePath,
                fieldData,
                (pageContent) => {
                    // do nothing if callback is for a previous request
                    if (seq !== this.nodePageRequestSequence) {
                        return;
                    }

                    // update page content
                    this.nodePageContent = pageContent;

                    // update cache (never for private browse)
                    if (!this.isPrivate) {
                        const nodePagePathCacheKey = `${destinationHash}:${pagePath}`;
                        this.nodePageCache[nodePagePathCacheKey] = this.nodePageContent;
                        const cacheKeys = Object.keys(this.nodePageCache);
                        for (let i = 0; i <= cacheKeys.length - NODE_PAGE_CACHE_MAX; i++) {
                            delete this.nodePageCache[cacheKeys[i]];
                        }
                    }

                    // update status
                    this.isLoadingNodePage = false;
                    this.beginCrashTabRenderWait();
                    this.nodePageLoadPhase = null;
                    if (this.pageLoadStartedAt != null) {
                        this.lastPageLoadDurationMs = Date.now() - this.pageLoadStartedAt;
                    }
                    this.lastPageContentBytes = new TextEncoder().encode(pageContent).length;

                    // update node path
                    this.getNodePath(destinationHash);

                    // check if this page has archives
                    this.fetchArchives();
                },
                (failureReason) => {
                    // do nothing if callback is for a previous request
                    if (seq !== this.nodePageRequestSequence) {
                        return;
                    }

                    // update page content
                    this.nodePageContent = `Failed loading page: ${failureReason}`;
                    this.isLoadingNodePage = false;
                    this.nodePageLoadPhase = null;
                    this.lastPageLoadDurationMs = null;
                    this.lastPageContentBytes = null;

                    // update node path
                    this.getNodePath(destinationHash);
                },
                (progress) => {
                    // do nothing if callback is for a previous request
                    if (seq !== this.nodePageRequestSequence) {
                        return;
                    }

                    // update page content
                    this.nodePageProgress = Math.round(progress * 100);
                },
                { primary: true }
            );
        },
        clearPartials() {
            Object.values(this.partialRefreshTimers).forEach((t) => clearTimeout(t));
            this.partialRefreshTimers = {};
            this.pagePartials = {};
            this.loadedPartialIds = {};
            this.partialIdsByKey = {};
            this.partialRefreshByKey = {};
            this.cancelPendingNomadPageSends();
        },
        cancelPendingNomadPageSends() {
            const callbacks = this.nomadnetPageDownloadCallbacks || {};
            for (const key of Object.keys(callbacks)) {
                const entry = callbacks[key];
                if (entry && typeof entry.cancelPendingSend === "function") {
                    entry.cancelPendingSend();
                }
            }
        },
        processPartials() {
            if (!this.selectedNode || !this.nodePagePath || !this.nodePageContent || this.isShowingNodePageSource)
                return;
            const [pagePathWithoutData] = this.nodePagePath.split("`");
            if (!pagePathWithoutData.endsWith(".mu")) return;
            if (!this.nodePageContent.includes("`{")) {
                return;
            }

            const placeholders = this.crashTabPartials || [];
            if (placeholders.length === 0) return;

            // Hostile pages can emit many partials / 1s refresh loops. Cap fan-out
            // and floor refresh so browsing cannot coerce unbounded mesh traffic.
            const MAX_PARTIAL_PLACEHOLDERS = 32;
            const MAX_PARTIAL_FETCHES_PER_PASS = 8;
            const MIN_PARTIAL_REFRESH_SEC = 5;

            const idsByKey = {};
            const refreshByKey = {};
            const needLoad = new Set();

            const fieldsByKey = {};
            let seenPlaceholders = 0;
            placeholders.forEach((el) => {
                if (seenPlaceholders >= MAX_PARTIAL_PLACEHOLDERS) {
                    return;
                }
                seenPlaceholders += 1;
                const id = el.id;
                const dest = el.dest;
                const path = el.path;
                const refreshAttr = el.refresh;
                let refresh = refreshAttr ? parseInt(refreshAttr, 10) : null;
                if (Number.isFinite(refresh) && refresh > 0) {
                    refresh = Math.max(refresh, MIN_PARTIAL_REFRESH_SEC);
                } else {
                    refresh = null;
                }
                const fieldsStr = el.fields;
                const key = dest + ":" + path;
                if (!idsByKey[key]) idsByKey[key] = [];
                idsByKey[key].push({ id, refresh });
                if (refresh != null && refresh > 0) {
                    refreshByKey[key] = Math.min(refreshByKey[key] ?? Infinity, refresh);
                }
                if (fieldsStr && !fieldsByKey[key]) {
                    const fieldData = {};
                    for (const part of fieldsStr.split("|")) {
                        const eq = part.indexOf("=");
                        if (eq > 0) {
                            let name = part.slice(0, eq);
                            if (name.startsWith("field_")) name = name.slice(6);
                            fieldData[name] = part.slice(eq + 1);
                        }
                    }
                    fieldsByKey[key] = fieldData;
                }
                if (!this.loadedPartialIds[id]) needLoad.add(key);
            });

            this.partialIdsByKey = idsByKey;
            this.partialRefreshByKey = refreshByKey;

            const micronOpts = {
                useWasm: this.nomadMicronWasmActive,
                isPartial: true,
            };

            const muParser = new MicronParser();
            const updatePartialDom = (html, ids) => {
                const crashTab = this.$refs.crashTab;
                if (!crashTab || typeof crashTab.setPartialHtml !== "function") {
                    return;
                }
                for (const { id } of ids) {
                    if (id) {
                        crashTab.setPartialHtml(id, html);
                    }
                }
            };
            let fetchBudget = MAX_PARTIAL_FETCHES_PER_PASS;
            needLoad.forEach((key) => {
                if (fetchBudget <= 0) {
                    return;
                }
                fetchBudget -= 1;
                const colon = key.indexOf(":");
                const dest = key.slice(0, colon);
                const path = colon >= 0 ? key.slice(colon + 1) : "";
                const fields = fieldsByKey[key] || [];
                this.downloadNomadNetPage(
                    dest,
                    path,
                    fields,
                    (pageContent) => {
                        let html = muParser.convertMicronToHtml(pageContent, {}, micronOpts);
                        html = isolateNomadLinksInHtml(html, dest);
                        const ids = this.partialIdsByKey[key];
                        if (ids) {
                            updatePartialDom(html, ids);
                            for (const { id } of ids) {
                                if (id) {
                                    this.loadedPartialIds[id] = true;
                                }
                            }
                            this.$nextTick(() => this.scheduleProcessPartials());
                        }
                        const refreshSec = this.partialRefreshByKey[key];
                        if (refreshSec != null && refreshSec > 0) {
                            const scheduleRefresh = () => {
                                this.partialRefreshTimers[key] = setTimeout(() => {
                                    this.downloadNomadNetPage(dest, path, fields, (content) => {
                                        const idList = this.partialIdsByKey[key];
                                        // Navigating away clears partialIdsByKey. Without
                                        // this gate the timer chain re-arms forever for a
                                        // page the user already left.
                                        if (!idList) {
                                            delete this.partialRefreshTimers[key];
                                            return;
                                        }
                                        let h = muParser.convertMicronToHtml(content, {}, micronOpts);
                                        h = isolateNomadLinksInHtml(h, dest);
                                        updatePartialDom(h, idList);
                                        for (const { id } of idList) {
                                            if (id) {
                                                this.loadedPartialIds[id] = true;
                                            }
                                        }
                                        this.$nextTick(() => this.scheduleProcessPartials());
                                        scheduleRefresh();
                                    });
                                }, refreshSec * 1000);
                            };
                            scheduleRefresh();
                        }
                    },
                    () => {}
                );
            });
        },
        syncPageShellBackground() {
            if (!this.nomadRenderedShellFullBleed) {
                this.pageShellBackground = null;
                return;
            }
            // Crash-tab content lives in an opaque iframe. Background comes from
            // the shell-background postMessage, not DOM probing in the parent.
            if (this.$refs.crashTab) {
                return;
            }
            const container = this.$el?.querySelector?.(".nodeContainer");
            if (!container) {
                this.pageShellBackground = null;
                return;
            }
            const root = container.querySelector(".nomad-html-root");
            this.pageShellBackground = root ? resolveNomadPageShellBackground(root) : null;
        },
        onCrashTabShellBackground(background) {
            if (!this.nomadRenderedShellFullBleed) {
                return;
            }
            this.pageShellBackground = background || null;
        },
        onCrashTabPartials(partials) {
            this.crashTabPartials = Array.isArray(partials) ? partials : [];
            this.scheduleProcessPartials();
            this.$nextTick(() => {
                this.refreshMultilineExpansion();
                this.syncPageShellBackground();
            });
        },
        onCrashTabImages(images) {
            this.crashTabImages = Array.isArray(images) ? images : [];
            this.cancelStaleImageDownloads();
            this.scheduleImageLoads();
        },
        onCrashTabImagesAdded(images) {
            // Images injected by set-partial arrive with absolute indexes
            // past the render-done list; merge by index so earlier entries
            // (and any removed ones) keep their positions.
            if (!Array.isArray(images)) {
                return;
            }
            for (const image of images) {
                if (image && Number.isInteger(image.index)) {
                    this.crashTabImages[image.index] = image;
                }
            }
            this.scheduleImageLoads();
        },
        onCrashTabImageAction(payload) {
            if (!payload) {
                return;
            }
            if (payload.action === "view") {
                const dataUrl = String(payload.dataUrl || "");
                if (/^data:image\/(webp|png|jpeg|jpg|gif|bmp|svg\+xml);base64,/i.test(dataUrl)) {
                    window.open(dataUrl, "_blank", "noopener,noreferrer");
                }
                return;
            }
            if (payload.action !== "load") {
                return;
            }
            const image = this.crashTabImages[payload.index];
            if (!image) {
                return;
            }
            this.loadNomadImage(image, payload.index);
        },
        getNomadImagePolicy(destinationHash) {
            const perNode = destinationHash ? this.nomadImagePerNodePolicies[destinationHash] : null;
            const safePerNode = this.sanitizeImagePolicy(perNode);
            if (safePerNode) {
                return safePerNode;
            }
            const global = useConfigStore().config?.nomad_image_loading_policy;
            const safeGlobal = this.sanitizeImagePolicy(global);
            return safeGlobal || "manual";
        },
        sanitizeImagePolicy(value) {
            const policy = String(value || "")
                .trim()
                .toLowerCase();
            if (["never", "manual", "auto", "always"].includes(policy)) {
                return policy;
            }
            return null;
        },
        // Per-node image policies are kept in memory only. Persisting them to
        // localStorage would leak browsing choices across private sessions and
        // identities, so the map is reset on identity switch and on unmount.
        cancelStaleImageDownloads() {
            for (const key of Object.keys(this.nomadImageDownloadCallbacks)) {
                const context = this.nomadImageDownloadCallbacks[key];
                if (context) {
                    abandonNomadDownload(context.requestId, context.downloadId);
                    if (this.currentFileDownloadId != null && this.currentFileDownloadId === context.downloadId) {
                        this.currentFileDownloadId = null;
                    }
                    // The image download also registered a file-callback
                    // entry. A late started event for it would hijack
                    // currentFileDownloadId from a real download.
                    this.dropNomadImageFileCallback(context);
                }
                delete this.nomadImageDownloadCallbacks[key];
            }
        },
        resolveNomadImageDestination(imageUrl, imagePath) {
            const raw = (imagePath || imageUrl || "").trim();
            const parsed = this.parseNomadnetworkUrl(raw);
            const destinationHash = (
                parsed?.destination_hash ||
                this.selectedNode?.destination_hash ||
                ""
            ).toLowerCase();
            let filePath = (parsed?.path || "").trim();
            const backtickIndex = filePath.indexOf("`");
            if (backtickIndex >= 0) {
                filePath = filePath.substring(0, backtickIndex);
            }
            if (!/^[a-f0-9]{32}$/.test(destinationHash)) {
                return { destinationHash: "", filePath: "" };
            }
            const cleanFilePath = filePath.startsWith("/") ? filePath.slice(1) : filePath;
            if (!cleanFilePath.startsWith("media/") && !cleanFilePath.startsWith("file/")) {
                return { destinationHash: "", filePath: "" };
            }
            if (cleanFilePath.startsWith("media/")) {
                if (!/\.(webp|png|jpe?g|bmp|gif|tiff)$/i.test(cleanFilePath)) {
                    return { destinationHash: "", filePath: "" };
                }
            } else if (cleanFilePath.startsWith("file/")) {
                if (!/\.(webp|png|jpe?g|bmp|gif|tiff)$/i.test(cleanFilePath)) {
                    return { destinationHash: "", filePath: "" };
                }
            }
            // Reject obvious traversal or dangerous characters.
            if (
                cleanFilePath.includes("..") ||
                [...cleanFilePath].some((ch) => ch.charCodeAt(0) < 32 || '<>"|?*'.includes(ch))
            ) {
                return { destinationHash: "", filePath: "" };
            }
            return { destinationHash, filePath };
        },
        getNomadImageCacheKey(destinationHash, filePath) {
            return `${destinationHash || ""}:${filePath || ""}`;
        },
        setNomadImageCacheEntry(cacheKey, value) {
            if (this.isPrivate || !cacheKey) {
                return;
            }
            // Simple LRU: if over 64 entries, delete the oldest.
            const maxEntries = 64;
            if (this.nomadImageCache.size >= maxEntries && !this.nomadImageCache.has(cacheKey)) {
                const firstKey = this.nomadImageCache.keys().next().value;
                this.nomadImageCache.delete(firstKey);
            }
            this.nomadImageCache.set(cacheKey, value);
        },
        clearNomadImageState() {
            this.cancelStaleImageDownloads();
            this.nomadImageCache.clear();
            this.crashTabImages = [];
        },
        detectNomadImageMimeFromBase64(fileBytes) {
            if (typeof fileBytes !== "string" || fileBytes.length === 0) {
                return "image/webp";
            }
            const needed = 24;
            const chars = Math.ceil((needed / 3) * 4);
            let prefix = fileBytes.slice(0, chars);
            while (prefix.length % 4 !== 0) {
                prefix += "=";
            }
            try {
                const raw = atob(prefix);
                const bytes = new Uint8Array(raw.length);
                for (let i = 0; i < raw.length; i++) {
                    bytes[i] = raw.charCodeAt(i);
                }
                if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
                    return "image/gif";
                }
                if (
                    bytes.length >= 4 &&
                    bytes[0] === 0x89 &&
                    bytes[1] === 0x50 &&
                    bytes[2] === 0x4e &&
                    bytes[3] === 0x47
                ) {
                    return "image/png";
                }
                if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
                    return "image/jpeg";
                }
                if (bytes.length >= 4 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
                    return "image/bmp";
                }
                if (
                    bytes.length >= 12 &&
                    bytes[0] === 0x52 &&
                    bytes[1] === 0x49 &&
                    bytes[2] === 0x46 &&
                    bytes[3] === 0x46 &&
                    bytes[8] === 0x57 &&
                    bytes[9] === 0x45 &&
                    bytes[10] === 0x42 &&
                    bytes[11] === 0x50
                ) {
                    return "image/webp";
                }
                if (
                    bytes.length >= 4 &&
                    ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
                        (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
                ) {
                    return "image/tiff";
                }
            } catch {
                return "image/webp";
            }
            return "image/webp";
        },
        getNomadImageDataUrl(fileBytes) {
            if (!fileBytes) {
                return null;
            }
            const mime = this.detectNomadImageMimeFromBase64(fileBytes);
            return `data:${mime};base64,${fileBytes}`;
        },
        scheduleImageLoads() {
            for (let i = 0; i < this.crashTabImages.length; i++) {
                const image = this.crashTabImages[i];
                if (!image) {
                    continue;
                }
                const { destinationHash } = this.resolveNomadImageDestination(image.url, image.path);
                const policy = this.getNomadImagePolicy(destinationHash);
                if (policy === "auto" || policy === "always") {
                    this.loadNomadImage(image, i);
                } else if (policy === "never") {
                    this.setCrashTabImage(i, "error", { reason: this.$t("nomadnet.image_policy_never") });
                }
            }
        },
        setCrashTabImage(index, state, payload = {}) {
            if (this.$refs.crashTab && typeof this.$refs.crashTab.setImage === "function") {
                this.$refs.crashTab.setImage(index, state, payload);
            }
        },
        loadNomadImage(image, index) {
            if (!image || (!image.url && !image.path)) {
                return;
            }
            const { destinationHash, filePath } = this.resolveNomadImageDestination(image.url, image.path);
            if (!destinationHash || !filePath) {
                this.setCrashTabImage(index, "error", { reason: this.$t("nomadnet.image_invalid_url") });
                return;
            }
            const cacheKey = this.getNomadImageCacheKey(destinationHash, filePath);
            const cached = this.nomadImageCache.get(cacheKey);
            if (cached) {
                this.setCrashTabImage(index, "loaded", { dataUrl: cached.dataUrl, actualSize: cached.size });
                return;
            }
            const existing = this.nomadImageDownloadCallbacks[index];
            if (existing) {
                return;
            }
            this.setCrashTabImage(index, "loading");
            const requestId = this.generateNomadImageRequestId();
            const data = {
                image_id: index,
                request_id: requestId,
                page_path: this.nodePagePath || "",
                // Upstream /media handlers reject requests without a key field;
                // null is accepted, a micron k= value fills it when present.
                key: image.key || null,
            };
            if (image.profile) {
                data.image_profile = image.profile;
            }
            const context = {
                destinationHash,
                filePath,
                requestId,
                downloadId: null,
                onSuccessCallback: (fileName, fileBytes) =>
                    this.onNomadImageDownloadSuccess(index, fileName, fileBytes),
                onFailureCallback: (reason) => this.onNomadImageDownloadFailure(index, reason),
                onProgressCallback: (progress) => this.onNomadImageDownloadProgress(index, progress),
            };
            this.nomadImageDownloadCallbacks[index] = context;
            this.downloadNomadNetFile(
                destinationHash,
                filePath,
                data,
                context.onSuccessCallback,
                context.onFailureCallback,
                context.onProgressCallback
            );
        },
        generateNomadImageRequestId() {
            return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
        },
        // A rejected request (rate limit, dropped frame) still emits a WS error
        // with the echoed request_id. Without this, pending downloads would sit
        // on the loading state forever since no status event ever arrives.
        onWsErrorEvent(json) {
            const requestId = json?.request_id;
            if (requestId == null) {
                return;
            }
            const reason = json.message || this.$t("nomadnet.image_load_failed");
            for (const key of Object.keys(this.nomadImageDownloadCallbacks)) {
                const context = this.nomadImageDownloadCallbacks[key];
                if (context && String(context.requestId) === String(requestId)) {
                    this.onNomadImageDownloadFailure(Number(key), reason);
                }
            }
            for (const map of [this.nomadnetFileDownloadCallbacks, this.nomadnetPageDownloadCallbacks]) {
                for (const key of Object.keys(map || {})) {
                    const entry = map[key];
                    if (entry && entry.requestId != null && String(entry.requestId) === String(requestId)) {
                        entry.cancelPendingSend?.();
                        entry.onFailureCallback?.(reason);
                        delete map[key];
                    }
                }
            }
        },
        ownsNomadImageDownloadEvent(eventData, index) {
            const context = this.nomadImageDownloadCallbacks[index];
            if (!context) {
                return false;
            }
            const eventRequestId = eventData.request_id ?? eventData.data?.request_id;
            if (eventRequestId != null && String(eventRequestId) !== String(context.requestId)) {
                return false;
            }
            if (
                eventData.download_id != null &&
                context.downloadId != null &&
                Number(eventData.download_id) !== Number(context.downloadId)
            ) {
                return false;
            }
            if (eventData.destination_hash && eventData.destination_hash !== context.destinationHash) {
                return false;
            }
            if (eventData.file_path && eventData.file_path !== context.filePath) {
                return false;
            }
            return true;
        },
        onNomadImageDownloadSuccess(imageId, fileName, fileBytes) {
            const entry = this.nomadImageDownloadCallbacks[imageId];
            if (!entry) {
                return;
            }
            delete this.nomadImageDownloadCallbacks[imageId];
            this.dropNomadImageFileCallback(entry);
            const image = this.crashTabImages[imageId];
            if (!image) {
                return;
            }
            const { destinationHash, filePath } = entry;
            const cacheKey = this.getNomadImageCacheKey(destinationHash, filePath);
            const dataUrl = this.getNomadImageDataUrl(fileBytes);
            const actualSize = Utils.formatBytes(fileBytes ? Math.ceil(fileBytes.length * 0.75) : 0);
            if (!this.isPrivate) {
                this.setNomadImageCacheEntry(cacheKey, { dataUrl, size: actualSize });
            }
            this.setCrashTabImage(imageId, "loaded", { dataUrl, actualSize });
        },
        onNomadImageDownloadFailure(imageId, reason) {
            const entry = this.nomadImageDownloadCallbacks[imageId];
            if (entry) {
                delete this.nomadImageDownloadCallbacks[imageId];
                this.dropNomadImageFileCallback(entry);
            }
            this.setCrashTabImage(imageId, "error", { reason: reason || this.$t("nomadnet.image_load_failed") });
        },
        onNomadImageDownloadProgress(imageId, progress) {
            this.setCrashTabImage(imageId, "loading", { progress });
        },
        onCrashTabHung() {
            // If the user has already navigated away, the crash tab should not
            // fire a warning that appears on a different page. Only warn when
            // this page is still active.
            if (!this.isActive) {
                this.isCrashTabRendering = false;
                return;
            }
            this.isCrashTabRendering = false;
            ToastUtils.warning(this.$t("nomadnet.crash_tab_hung_toast"), 5000, "nomad-crash-tab-hung");
        },
        onCrashTabNavigate(payload) {
            if (!payload || !payload.kind) {
                return;
            }
            const navOptions = {
                forceNewTab: payload.ctrlKey || payload.metaKey || payload.button === 1,
                activate: !(payload.ctrlKey || payload.metaKey || payload.button === 1),
            };
            if (payload.kind === "nomad") {
                this.onNodePageUrlClick(payload.url, null, true, false, navOptions);
                return;
            }
            if (payload.kind === "lxmf") {
                const address = payload.url;
                if (!address || !/^[a-fA-F0-9]{32}$/.test(address)) {
                    return;
                }
                const routeName = this.isPopoutMode ? "messages-popout" : "messages";
                this.$router.push({
                    name: routeName,
                    params: { destinationHash: address },
                });
                return;
            }
            if (payload.kind === "http") {
                const httpHref = LinkUtils.httpUrlHrefOrNull(String(payload.url || "").trim());
                if (httpHref) {
                    window.open(httpHref, "_blank", "noopener,noreferrer");
                }
                return;
            }
            if (payload.kind === "openNode") {
                const destination = payload.url;
                if (!destination) {
                    return;
                }
                const fields = payload.fields;
                const fieldSpec = payload.fieldSpec;
                if (fields && typeof fields === "object") {
                    this.onNodePageUrlClick(destination, fields, true, false, navOptions);
                } else {
                    this.onNodePageUrlClick(destination, fieldSpec, true, false, navOptions);
                }
            }
        },
        renderPageContent(path, content) {
            // Used for partials and tests. Full page paint runs in NomadCrashTab.
            if (!this.isShowingNodePageSource) {
                const [pagePathWithoutData] = path.split("`");
                return renderNomadPageByPath(
                    pagePathWithoutData,
                    content,
                    this.pagePartials,
                    MicronParser,
                    this.nomadRenderOptions
                );
            }

            return String(content ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#039;");
        },
        cancelCrashTabRender() {
            const crashTab = this.$refs.crashTab;
            if (crashTab && typeof crashTab.abortRender === "function") {
                crashTab.abortRender();
            }
            this.isCrashTabRendering = false;
        },
        cancelPageBusy() {
            if (this.isLoadingNodePage) {
                this.cancelPageDownload();
                return;
            }
            if (this.isCrashTabRendering) {
                this.cancelCrashTabRender();
            }
        },
        onCrashTabRenderStarted() {
            this.isCrashTabRendering = true;
        },
        onCrashTabRenderDone() {
            this.isCrashTabRendering = false;
            ToastUtils.dismiss("nomad-crash-tab-hung");
        },
        beginCrashTabRenderWait() {
            if (
                this.nodePageContent &&
                !this.isFailedPageContent(this.nodePageContent) &&
                !this.isCancelledPageContent(this.nodePageContent)
            ) {
                this.isCrashTabRendering = true;
            }
        },
        onCrashTabAborted() {
            this.isCrashTabRendering = false;
            this.pageRenderAborted = true;
            ToastUtils.dismiss("nomad-crash-tab-hung");
            ToastUtils.info(this.$t("nomadnet.crash_tab_render_cancelled"));
        },
        retryCrashTabRender() {
            this.pageRenderAborted = false;
            this.isCrashTabRendering = true;
            ToastUtils.dismiss("nomad-crash-tab-hung");
        },
        onNomadDisplayModeChanged(event) {
            this.nomadDisplayMode = (event && event.detail) || getNomadDisplayMode();
        },
        toggleNomadDisplayMode() {
            this.nomadDisplayMode = setNomadDisplayMode(this.nomadDisplayMode === "fit" ? "scroll" : "fit");
        },
        toggleNodePageSource() {
            this.isShowingNodePageSource = !this.isShowingNodePageSource;
        },
        showPageSource() {
            if (!this.nodePagePath) {
                ToastUtils.warning(this.$t("nomadnet.view_source_unavailable"));
                return false;
            }
            this.isShowingNodePageSource = true;
            return true;
        },
        async toggleFavouriteFromContext() {
            if (this.isPrivate) {
                ToastUtils.info(this.$t("nomadnet.private_browsing_hint"));
                return false;
            }
            if (!this.selectedNode?.destination_hash) {
                ToastUtils.warning(this.$t("nomadnet.context_menu_page_unavailable"));
                return false;
            }
            const wasFavourite = this.isFavourite(this.selectedNode.destination_hash);
            const ok = wasFavourite
                ? await this.removeFavourite(this.selectedNode)
                : await this.addFavourite(this.selectedNode);
            if (!ok) {
                ToastUtils.error(this.$t("nomadnet.context_menu_favourite_failed"));
                return false;
            }
            ToastUtils.success(
                wasFavourite ? this.$t("nomadnet.favourite_removed") : this.$t("nomadnet.favourite_added")
            );
            return true;
        },
        async downloadPageToDisk() {
            if (
                !this.nodePageContent ||
                !this.nodePagePath ||
                this.isFailedPageContent(this.nodePageContent) ||
                this.isCancelledPageContent(this.nodePageContent)
            ) {
                ToastUtils.warning(this.$t("nomadnet.download_page_unavailable"));
                return false;
            }
            const parsed = this.parseNomadnetworkUrl(this.nodePagePath);
            // parsed.path may carry backtick field data (`key=val`); the
            // download filename must come from the path portion only.
            const pathPart = String(parsed?.path || this.nodePagePath || "").split("`")[0];
            const segments = pathPart.split("/").filter(Boolean);
            const filename = segments.length > 0 ? segments[segments.length - 1] : "nomad-page.txt";
            try {
                const blob = new Blob([this.nodePageContent], { type: "text/plain;charset=utf-8" });
                await DownloadUtils.downloadFile(filename, blob);
                ToastUtils.success(this.$t("nomadnet.download_page_started"));
                return true;
            } catch (error) {
                console.error("nomad page download failed", error);
                ToastUtils.error(this.$t("nomadnet.download_page_failed"));
                return false;
            }
        },
        onPageContextMenu(event) {
            openAppContextMenuUnlessTextSelection(
                event,
                (ev) => {
                    if (this.embedded && this.nomadBrowserTabActions) {
                        this.nomadBrowserTabActions.openContextMenu(ev);
                        return;
                    }
                    this.openStandaloneContextMenu(ev);
                },
                { touchPrefersNative: true }
            );
        },
        onCrashTabContextMenu(coords) {
            const ev = { clientX: coords.clientX, clientY: coords.clientY };
            if (this.embedded && this.nomadBrowserTabActions) {
                this.nomadBrowserTabActions.openContextMenu(ev);
                return;
            }
            this.openStandaloneContextMenu(ev);
        },
        openStandaloneContextMenu(event) {
            this.standaloneContextMenu = {
                show: true,
                justOpened: true,
                x: event.clientX,
                y: event.clientY,
            };
            setTimeout(() => {
                this.standaloneContextMenu.justOpened = false;
            }, 50);
        },
        closeStandaloneContextMenu() {
            this.standaloneContextMenu.show = false;
        },
        async runStandaloneContextAction(actionFn) {
            try {
                await actionFn();
            } catch (error) {
                console.error("nomad page context menu action failed", error);
                ToastUtils.error(this.$t("nomadnet.context_menu_action_failed"));
            } finally {
                this.closeStandaloneContextMenu();
            }
        },
        onStandaloneContextViewSource() {
            this.runStandaloneContextAction(() => this.showPageSource());
        },
        onStandaloneContextReload() {
            this.runStandaloneContextAction(() => this.reloadNodePage());
        },
        onStandaloneContextFavorite() {
            this.runStandaloneContextAction(() => this.toggleFavouriteFromContext());
        },
        onStandaloneContextDownloadPage() {
            this.runStandaloneContextAction(() => this.downloadPageToDisk());
        },
        async reloadNodePage() {
            // reload current node page without adding to history and without using cache
            this.onNodePageUrlClick(this.nodePagePath, null, false, false);
        },
        async runPathFinderQuickRequest() {
            const hash = this.selectedNode?.destination_hash;
            if (!hash || this.pathfinderInProgress) return;
            this.pathfinderInProgress = true;
            try {
                await runDestinationPathFinder(window.api, hash, "quick");
                ToastUtils.success(this.$t("nomadnet.path_finder_request_sent"));
                await this.reloadNodePage();
            } catch (e) {
                console.error("path finder quick request failed", e);
                ToastUtils.error(this.$t("nomadnet.path_finder_failed"));
            } finally {
                this.pathfinderInProgress = false;
            }
        },
        async runPathFinderForceFind() {
            const hash = this.selectedNode?.destination_hash;
            if (!hash || this.pathfinderInProgress) return;
            this.pathfinderInProgress = true;
            try {
                const { path } = await runDestinationPathFinder(window.api, hash, "force", {
                    forceTimeout: 15,
                });
                if (path) {
                    ToastUtils.success(this.$t("nomadnet.path_finder_found"));
                    await this.reloadNodePage();
                } else {
                    ToastUtils.error(this.$t("nomadnet.path_finder_not_found"));
                }
            } catch (e) {
                console.error("path finder force find failed", e);
                ToastUtils.error(this.$t("nomadnet.path_finder_failed"));
            } finally {
                this.pathfinderInProgress = false;
            }
        },
        async runPathFinderDropAndRequest() {
            const hash = this.selectedNode?.destination_hash;
            if (!hash || this.pathfinderInProgress) return;
            this.pathfinderInProgress = true;
            try {
                await runDestinationPathFinder(window.api, hash, "drop_then_request", {
                    onDropPathError: (e) => console.warn("drop-path failed (continuing)", e),
                });
                ToastUtils.success(this.$t("nomadnet.path_finder_dropped_and_requested"));
                await this.reloadNodePage();
            } catch (e) {
                console.error("path finder drop+request failed", e);
                ToastUtils.error(this.$t("nomadnet.path_finder_failed"));
            } finally {
                this.pathfinderInProgress = false;
            }
        },
        loadLatestArchiveSnapshot() {
            if (this.isPrivate) {
                return;
            }
            if (this.pageArchives && this.pageArchives.length > 0) {
                this.loadArchivedPage(this.pageArchives[0].id);
                return;
            }
            this.pendingLoadLatestArchive = true;
            this.fetchArchives();
            ToastUtils.info(this.$t("nomadnet.path_finder_archive_loading"));
        },
        async loadPreviousNodePage() {
            // get the previous path from history, or do nothing
            const previousNodePagePath = this.nodePagePathHistory.pop();
            if (!previousNodePagePath) {
                return;
            }

            // load the page
            this.onNodePageUrlClick(previousNodePagePath, null, null, true);
        },
        rememberHistoryPosition() {
            this.historyPosition = captureHistoryPosition(this.historyPosition);
        },
        hasNomadBackTarget() {
            if (this.nodePagePathHistory.length > 0) {
                return true;
            }
            if (this.selectedNode) {
                return true;
            }
            return Boolean((this.destinationHash || "").trim());
        },
        consumeNomadBack() {
            if (this.nodePagePathHistory.length > 0) {
                this.loadPreviousNodePage();
                return;
            }
            this.returnToNomadAnnounces();
        },
        returnToNomadAnnounces() {
            // The close button drops a tab that was opened on a node. System
            // back should land on the announce list instead.
            const startedOnNode = this._startedWithDestination;
            this._startedWithDestination = false;
            this.onCloseNodeViewer();
            this._startedWithDestination = startedOnNode;
        },
        parseNomadnetworkUrl: function (url) {
            if (typeof url !== "string" || url === "") {
                return null;
            }
            // parse relative urls
            if (url.startsWith(":")) {
                // remove leading ":"
                var path = url.substring(1);

                // if page path is empty we should load default page path
                if (path === "") {
                    path = this.defaultNodePagePath;
                }

                const queryIndex = path.indexOf("?");
                return {
                    destination_hash: null, // node hash was not in provided url
                    path: queryIndex >= 0 ? path.substring(0, queryIndex) : path,
                    query: queryIndex >= 0 ? path.substring(queryIndex + 1) : null,
                };
            }

            // parse absolute urls such as 00000000000000000000000000000000:/page/index.mu
            if (url.includes(":")) {
                // parse destination hash and url
                const [destinationHash, ...relativeUrl] = url.split(":");

                // ensure destination is expected length and hex encoded
                if (/^[a-fA-F0-9]{32}$/.test(destinationHash)) {
                    const joined = relativeUrl.join(":");
                    const queryIndex = joined.indexOf("?");
                    return {
                        // The backend echoes hashes lowercase; uppercase input
                        // would miss every download callback key.
                        destination_hash: destinationHash.toLowerCase(),
                        path: queryIndex >= 0 ? joined.substring(0, queryIndex) : joined,
                        query: queryIndex >= 0 ? joined.substring(queryIndex + 1) : null,
                    };
                }
            }

            // parse relative page/file urls (e.g. /file/artifact`g=reticulum|r=lxmf)
            if (url.startsWith("/page/") || url.startsWith("/file/")) {
                const queryIndex = url.indexOf("?");
                return {
                    destination_hash: null,
                    path: queryIndex >= 0 ? url.substring(0, queryIndex) : url,
                    query: queryIndex >= 0 ? url.substring(queryIndex + 1) : null,
                };
            }

            // parse node id only
            if (/^[a-fA-F0-9]{32}$/.test(url)) {
                return {
                    destination_hash: url.toLowerCase(),
                    path: this.defaultNodePagePath,
                    query: null,
                };
            }

            // unsupported url
            return null;
        },
        async onNodePageUrlClick(url, options = null, addToHistory = true, useCache = false, navOptions = {}) {
            let fieldData = [];

            if (options && typeof options === "object" && !Array.isArray(options)) {
                useCache = false;
                fieldData = options;
            } else if (options === "*") {
                useCache = false; // we want to send another request with the field data
                // Scope to this tab only. Inactive tabs stay mounted with v-show.
                const inputs = this.$el.querySelectorAll(".nodeContainer input, .nodeContainer textarea");

                const inputValues = {};

                for (const input of inputs) {
                    if (input.type === "radio" || input.type === "checkbox") {
                        // Only add if the input is checked
                        if (input.checked) {
                            inputValues[input.name] = input.value;
                        }
                    } else {
                        // For other input types, just get the value
                        inputValues[input.name || input.id || input.type] = input.value;
                    }
                }

                fieldData = inputValues;
            } else if (options !== null && options !== "") {
                useCache = false;
                // split options into an array of names
                const validNames = options.split("|");

                // Select inputs within this tab's container only
                const inputs = this.$el.querySelectorAll(".nodeContainer input, .nodeContainer textarea");

                const inputValues = {};

                // Filter inputs by name and handle their values
                for (const input of inputs) {
                    if (validNames.includes(input.name)) {
                        if (input.type === "radio" || input.type === "checkbox") {
                            // Only add if the input is checked
                            if (input.checked) {
                                inputValues[input.name] = input.value;
                            }
                        } else {
                            // For other input types, just get the value
                            inputValues[input.name] = input.value;
                        }
                    }
                }

                fieldData = inputValues;
            }

            const httpHref = typeof url === "string" ? LinkUtils.httpUrlHrefOrNull(url.trim()) : null;
            if (httpHref) {
                window.open(httpHref, "_blank", "noopener,noreferrer");
                return;
            }

            // lxmf urls should open the conversation (not a Nomad node tab)
            const urlTrimmed = typeof url === "string" ? url.trim() : "";
            const normalizedLxmf = Utils.normalizeMeshchatHashHex(urlTrimmed);
            const lxmfLower = urlTrimmed.toLowerCase();
            if (normalizedLxmf.length === 32 && (lxmfLower.startsWith("lxmf@") || lxmfLower.startsWith("lxmf://"))) {
                const destinationHash = normalizedLxmf;
                const routeName = this.isPopoutMode ? "messages-popout" : "messages";
                await this.$router.push({
                    name: routeName,
                    params: {
                        destinationHash: destinationHash,
                    },
                });
                return;
            }

            // attempt to parse url
            const parsedUrl = this.parseNomadnetworkUrl(url);
            if (parsedUrl != null) {
                // reset archive states
                this.isShowingArchivedVersion = false;
                this.archivedAt = null;
                this.hasArchivesForCurrentPage = false;
                this.pageArchives = [];
                this.isArchiveDropdownOpen = false;

                // use parsed destination hash, or fallback to selected node destination hash
                const destinationHash = parsedUrl.destination_hash || this.selectedNode?.destination_hash || null;
                if (!destinationHash) {
                    ToastUtils.warning(this.$t("nomadnet.select_node_to_browse"));
                    return;
                }

                // download file into the shared downloads manager so it
                // survives this tab closing
                if (parsedUrl.path.startsWith("/file/") || parsedUrl.path.startsWith("/media/")) {
                    let filePath = parsedUrl.path;
                    let fileData = parsedUrl.query;
                    const pathBacktickIndex = filePath.indexOf("`");
                    if (pathBacktickIndex >= 0) {
                        fileData = filePath.substring(pathBacktickIndex + 1);
                        filePath = filePath.substring(0, pathBacktickIndex);
                    }

                    const started = startNomadDownload({
                        destinationHash,
                        filePath,
                        data: fileData,
                        isPrivate: Boolean(this.isPrivate),
                    });
                    if (started?.id && !this.pageDownloadIds.includes(started.id)) {
                        this.pageDownloadIds.push(started.id);
                    }
                    if (started?.alreadyRunning) {
                        ToastUtils.info(this.$t("nomadnet.download_already_running"));
                    }

                    this.emptyNomadUrlInput = "";
                    return;
                }

                // update selected node, so relative urls work correctly when returned by the new node
                this.selectedNode = this.resolveNodeForHash(destinationHash);

                // navigate to node page
                this.emptyNomadUrlInput = "";
                this.loadNodePage(destinationHash, parsedUrl.path, fieldData, addToHistory, useCache, navOptions);
                return;
            }

            // unsupported url
            ToastUtils.warning(this.$t("nomadnet.unsupported_url") + url);
        },
        nomadDownloadFileName(nomadnetFileDownload) {
            const fromName = nomadnetFileDownload?.file_name;
            if (typeof fromName === "string" && fromName) {
                return fromName;
            }
            const path = nomadnetFileDownload?.file_path;
            if (typeof path === "string" && path) {
                return path.split("/").pop() || path;
            }
            return "download";
        },
        downloadFileFromBase64: async function (fileName, fileBytesBase64, downloadId) {
            DownloadUtils.downloadFromBase64(fileName, fileBytesBase64, { downloadId });
        },
        formatBytesPerSecond: function (bytesPerSecond) {
            return Utils.formatBytesPerSecond(bytesPerSecond);
        },
        onNodeClick: function (node) {
            const hash = node?.destination_hash;
            const resolved = hash ? this.resolveNodeForHash(hash) : node;
            const title =
                resolved?.custom_display_name ||
                resolved?.display_name ||
                node?.custom_display_name ||
                node?.display_name ||
                null;
            if (this.shouldOpenInNewTab(hash, {})) {
                this.emitOpenNode(hash, this.defaultNodePagePath, title, { activate: true });
                return;
            }

            this.selectedNode = resolved || node;
            this.loadNodePage(hash, this.defaultNodePagePath);
        },
        async onRenameFavourite(favourite) {
            // ask user for new display name
            const displayName = await DialogUtils.prompt(this.$t("nomadnet.rename_favourite"));
            if (displayName == null) {
                return;
            }
            const trimmed = typeof displayName === "string" ? displayName.trim() : "";
            if (!trimmed) {
                return;
            }

            try {
                // rename on server
                await window.api.post(apiPath(`/favourites/${favourite.destination_hash}/rename`), {
                    display_name: trimmed,
                });

                // reload favourites
                await this.getFavourites();

                const dh = favourite.destination_hash;
                if (this.nodes[dh]) {
                    this.nodes[dh] = {
                        ...this.nodes[dh],
                        custom_display_name: trimmed,
                        display_name: trimmed,
                    };
                }
                if (this.selectedNode?.destination_hash === dh) {
                    this.selectedNode = {
                        ...this.selectedNode,
                        custom_display_name: trimmed,
                        display_name: trimmed,
                    };
                }
            } catch (e) {
                console.log(e);
                ToastUtils.error(this.$t("nomadnet.failed_rename_favourite"));
            }
        },
        async onRemoveFavourite(favourite) {
            // ask user to confirm
            if (!(await DialogUtils.confirm(this.$t("nomadnet.remove_favourite_confirm")))) {
                return;
            }

            this.removeFavourite(favourite);
        },
        onCloseNodeViewer: function () {
            // clear selected node
            this.selectedNode = null;

            if (this.embedded) {
                if (this._startedWithDestination) {
                    this.$emit("close-tab");
                    return;
                }
                // A browse tab keeps its list context. Emitting navigate with
                // an empty hash resets the tab state instead of destroying it.
                this.$emit("navigate", { destinationHash: "", pagePath: "", title: "" });
                return;
            }

            if (this.isPopoutMode) {
                window.close();
                return;
            }

            // update current route
            const routeName = this.isPopoutMode ? "nomadnetwork-popout" : "nomadnetwork";
            const routeOptions = { name: routeName };
            if (!this.isPopoutMode && this.$route?.query) {
                routeOptions.query = { ...this.$route.query };
            }
            this.$router.replace(routeOptions);
        },
        getNomadnetPageDownloadCallbackKey: function (destinationHash, pagePath) {
            return `${destinationHash}:${pagePath}`;
        },
        getNomadnetFileDownloadCallbackKey: function (destinationHash, filePath) {
            return `${destinationHash}:${filePath}`;
        },
        decodeBase64ToBytes(base64) {
            const binary = atob(base64 || "");
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
            }
            return bytes;
        },
        appendDownloadChunk(chunkBuffers, downloadId, chunkPayload) {
            if (downloadId == null) {
                return;
            }
            const entry = chunkBuffers[downloadId] || { chunks: [], bytes: 0 };
            const chunk = this.decodeBase64ToBytes(chunkPayload.chunk_b64);
            if (entry.bytes + chunk.length > NOMAD_DOWNLOAD_BUFFER_MAX_BYTES) {
                // Over the backend payload cap: drop the buffered chunks so a
                // hostile or orphaned transfer cannot grow memory unbounded.
                delete chunkBuffers[downloadId];
                return;
            }
            entry.chunks.push(chunk);
            entry.bytes += chunk.length;
            chunkBuffers[downloadId] = entry;
        },
        consumeDownloadChunkBytes(chunkBuffers, downloadId) {
            const entry = chunkBuffers[downloadId];
            delete chunkBuffers[downloadId];
            const chunks = entry?.chunks || [];
            const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
            const merged = new Uint8Array(totalLength);
            let offset = 0;
            for (const chunk of chunks) {
                merged.set(chunk, offset);
                offset += chunk.length;
            }
            return merged;
        },
        consumeDownloadChunksAsText(chunkBuffers, downloadId) {
            return new TextDecoder("utf-8").decode(this.consumeDownloadChunkBytes(chunkBuffers, downloadId));
        },
        consumeDownloadChunksAsBase64(chunkBuffers, downloadId) {
            return Utils.arrayBufferToBase64(this.consumeDownloadChunkBytes(chunkBuffers, downloadId));
        },
        toggleArchiveDropdown() {
            this.isArchiveDropdownOpen = !this.isArchiveDropdownOpen;
            if (this.isArchiveDropdownOpen) {
                this.fetchArchives();
                this.$nextTick(() => this.positionArchiveDropdown());
            }
        },
        positionArchiveDropdown() {
            const viewer = this.$refs.nodeViewerRoot;
            const anchor = [this.$refs.archiveAnchorMobile, this.$refs.archiveAnchorDesktop].find(
                (el) => el && el.offsetParent !== null
            );
            if (!viewer || !anchor) {
                return;
            }
            const viewerRect = viewer.getBoundingClientRect();
            const anchorRect = anchor.getBoundingClientRect();
            this.archiveDropdownStyle = {
                top: `${anchorRect.bottom - viewerRect.top + 4}px`,
                right: `${Math.max(8, viewerRect.right - anchorRect.right)}px`,
            };
        },
        onNodeContainerTouchStart(e) {
            const touch = e.touches[0];
            if (!touch) {
                return;
            }
            const el = e.currentTarget;
            this.navTouchStartX = touch.clientX;
            this.navTouchStartY = touch.clientY;
            this.navTouchStartScrollTop = el.scrollTop;
            this.navSwipeEdgeActive = touch.clientX - el.getBoundingClientRect().left <= NAV_SWIPE_EDGE_PX;
            this.navSwipeBackDistance = 0;
            this.navPullDistance = 0;
        },
        onNodeContainerTouchMove(e) {
            const touch = e.touches[0];
            if (!touch) {
                return;
            }
            const dx = touch.clientX - this.navTouchStartX;
            const dy = touch.clientY - this.navTouchStartY;
            if (this.navSwipeEdgeActive && isNavSwipeBackMotion(dx, dy) && this.nodePagePathHistory.length > 0) {
                this.navSwipeBackDistance = computeNavSwipeBackDistance(dx, dy);
                this.navPullDistance = 0;
                return;
            }
            // Reversing direction mid-gesture must cancel a swipe that had
            // already armed, otherwise touchend fires on a stale distance.
            this.navSwipeBackDistance = 0;
            const el = e.currentTarget;
            this.navPullDistance = computeNavPullDistance(dx, dy, this.navTouchStartScrollTop, el.scrollTop);
        },
        onNodeContainerTouchEnd() {
            this.finishNavGesture(this.navSwipeBackDistance, this.navPullDistance);
        },
        onNodeContainerTouchCancel() {
            // An interrupted gesture (alert, gesture conflict) is not a
            // completed swipe or pull, so it must not trigger either action.
            this.resetNavGestureState();
        },
        /**
         * Shared completion for container touches and frame-forwarded
         * gestures. The frame cannot know the shell history length, so the
         * swipe-back guard lives here on every path.
         *
         * @param {number} swipeDistance final reversal-aware swipe-back distance
         * @param {number} pullDistance final reversal-aware pull distance
         */
        finishNavGesture(swipeDistance, pullDistance) {
            const goBack = swipeDistance >= NAV_SWIPE_BACK_TRIGGER_PX && this.nodePagePathHistory.length > 0;
            const refresh = !goBack && pullDistance >= NAV_PULL_TRIGGER_PX;
            this.resetNavGestureState();
            if (goBack) {
                this.loadPreviousNodePage();
            } else if (refresh) {
                this.reloadNodePage();
            }
        },
        resetNavGestureState() {
            this.navSwipeEdgeActive = false;
            this.navSwipeBackDistance = 0;
            this.navPullDistance = 0;
        },
        /**
         * Gesture events forwarded by the sandboxed renderer frame. Touches
         * inside the iframe never reach this document, so the frame measures
         * them against its own scroller and posts progress through the crash
         * tab channel. Distances arrive reversal-aware and capped, exactly as
         * the container handlers compute them.
         *
         * @param {object} gesture { kind: "swipe-back"|"pull", phase: "progress"|"end"|"cancel", distance }
         */
        onCrashTabNavGesture(gesture) {
            if (!gesture || typeof gesture !== "object") {
                return;
            }
            if (!this.isActive) {
                return;
            }
            const kind = gesture.kind;
            if (kind !== "swipe-back" && kind !== "pull") {
                return;
            }
            const distance = Number(gesture.distance) || 0;
            if (gesture.phase === "progress") {
                this.applyFrameNavGestureProgress(kind, distance);
                return;
            }
            if (gesture.phase === "end") {
                this.finishNavGesture(kind === "swipe-back" ? distance : 0, kind === "pull" ? distance : 0);
                return;
            }
            if (gesture.phase === "cancel") {
                this.resetNavGestureState();
            }
        },
        applyFrameNavGestureProgress(kind, distance) {
            if (kind === "swipe-back") {
                // Mirror the container path: without history the edge swipe
                // shows no feedback at all.
                this.navSwipeEdgeActive = true;
                this.navSwipeBackDistance =
                    this.nodePagePathHistory.length > 0 ? Math.min(distance, NAV_SWIPE_BACK_MAX_PX) : 0;
                if (this.navSwipeBackDistance > 0) {
                    this.navPullDistance = 0;
                }
                return;
            }
            this.navPullDistance = Math.min(distance, NAV_PULL_MAX_PX);
            if (this.navPullDistance > 0) {
                this.navSwipeBackDistance = 0;
            }
        },
        fetchArchives() {
            if (this.isPrivate) {
                this.pageArchives = [];
                this.isLoadingArchives = false;
                return;
            }
            if (!this.selectedNode || !this.nodePagePath) return;
            const parsed = this.parseNomadnetworkUrl(this.nodePagePath);
            if (!parsed) return;
            this.isLoadingArchives = true;

            const sent = WebSocketConnection.send(
                JSON.stringify({
                    type: "nomadnet.page.archives.get",
                    destination_hash: this.selectedNode.destination_hash,
                    page_path: parsed.path,
                })
            );
            if (!sent) {
                this.isLoadingArchives = false;
            }
        },
        loadArchivedPage(archiveId) {
            if (this.isPrivate) {
                return;
            }
            this.isArchiveDropdownOpen = false;

            // Same teardown as loadNodePage so an in-flight page load cannot
            // overwrite the archived content, and partial refresh timers do
            // not keep arming mesh downloads into the archived frame.
            this.nodePageRequestSequence += 1;
            this.pendingNomadPageCancelWithoutId = false;
            this.pageRenderAborted = false;
            this.isCrashTabRendering = false;
            this.clearPartials();
            this.cancelStaleImageDownloads();
            this.crashTabImages = [];

            const parsedCurrent = this.parseNomadnetworkUrl(this.nodePagePath || "");
            const currentDh = parsedCurrent?.destination_hash || this.selectedNode?.destination_hash;
            const currentPath = parsedCurrent?.path;
            if (currentDh && currentPath) {
                this.retireNomadPageDownloadEntry(this.getNomadnetPageDownloadCallbackKey(currentDh, currentPath));
            }
            const previousDownloadId = this.currentPageDownloadId;
            if (previousDownloadId !== null) {
                this.currentPageDownloadId = null;
                this.purgeDownloadCallbacksForId(previousDownloadId);
                WebSocketConnection.send(
                    JSON.stringify({
                        type: "nomadnet.download.cancel",
                        download_id: previousDownloadId,
                    })
                );
            }

            this.isLoadingNodePage = true;
            this.isShowingArchivedVersion = false;
            this.archivedAt = null;
            this.nodePageProgress = 0;
            this.pageLoadStartedAt = Date.now();
            this.nodePageLoadPhase = null;

            const archive = this.pageArchives.find((a) => a.id === archiveId);
            if (archive) {
                this.nodePagePath = `${archive.destination_hash}:${archive.page_path}`;
                this.nodePagePathUrlInput = this.nodePagePath;
            }

            // Own the reply even when the local archive list is empty or stale.
            // Without this, ownsNomadPageDownloadEvent rejects path-mismatched
            // archive payloads and isLoadingNodePage stays true forever.
            this.archiveDownloadSeq += 1;
            const downloadId = -this.archiveDownloadSeq;
            this.currentPageDownloadId = downloadId;

            const sent = WebSocketConnection.send(
                JSON.stringify({
                    type: "nomadnet.page.archive.load",
                    archive_id: archiveId,
                    download_id: downloadId,
                })
            );
            if (sent === false) {
                this.isLoadingNodePage = false;
                this.nodePageLoadPhase = null;
                this.currentPageDownloadId = null;
                ToastUtils.error(this.$t("nomadnet.tab_restore_failed"));
            }
        },
        manualArchive() {
            if (this.isPrivate) {
                ToastUtils.info(this.$t("nomadnet.private_browsing_hint"));
                return;
            }
            if (!this.selectedNode || !this.nodePagePath || !this.nodePageContent) return;
            ToastUtils.info(this.$t("nomadnet.archiving_page"));

            const parsed = this.parseNomadnetworkUrl(this.nodePagePath);
            if (!parsed) return;

            WebSocketConnection.send(
                JSON.stringify({
                    type: "nomadnet.page.archive.add",
                    destination_hash: this.selectedNode.destination_hash,
                    page_path: parsed.path,
                    content: this.nodePageContent,
                })
            );
        },
        formatDate(dateStr) {
            if (!dateStr) return "Unknown Date";
            const date = new Date(dateStr);
            if (isNaN(date.getTime())) return "Invalid Date";
            return date.toLocaleString();
        },
        formatShortDuration(ms) {
            if (ms == null || ms < 0) {
                return "";
            }
            if (ms < 1000) {
                return `${Math.round(ms)} ms`;
            }
            const s = ms / 1000;
            if (s < 60) {
                return s < 10 ? `${s.toFixed(1)} s` : `${Math.round(s)} s`;
            }
            const m = Math.floor(s / 60);
            const rs = Math.round(s - m * 60);
            return `${m}m ${rs}s`;
        },
        async getNodePath(destinationHash) {
            this.selectedNodePath = null;

            try {
                const response = await getDestinationPath(window.api, destinationHash, {});

                this.selectedNodePath = response.data.path;
            } catch (e) {
                console.log(e);
            }
        },
        async identify(destinationHash) {
            await this.toggleIdentifyOnConnect(destinationHash);
        },
        async toggleIdentifyOnConnect(destinationHash) {
            if (this.isPrivate) {
                ToastUtils.info(this.$t("nomadnet.private_browsing_hint"));
                return;
            }
            if (!destinationHash) {
                return;
            }
            const currentlyOn = this.favourites.some(
                (favourite) => favourite.destination_hash === destinationHash && Boolean(favourite.identify_on_connect)
            );
            const enable = !currentlyOn;
            try {
                if (enable) {
                    if (!(await DialogUtils.confirm(this.$t("nomadnet.identify_confirm")))) {
                        return;
                    }
                }
                const node = this.selectedNode?.destination_hash === destinationHash ? this.selectedNode : null;
                const existing = this.favourites.find((favourite) => favourite.destination_hash === destinationHash);
                const displayName = resolveFavouriteUpsertDisplayName(
                    node || existing || { destination_hash: destinationHash },
                    existing,
                    this.$t("nomadnet.unknown_node")
                );
                await window.api.post(apiPath(`/favourites/${destinationHash}/identify-on-connect`), {
                    enabled: enable,
                    display_name: displayName,
                    aspect: "nomadnetwork.node",
                });
                await this.getFavourites();
                if (enable) {
                    this.reloadNodePage();
                }
            } catch (e) {
                ToastUtils.error(e.response?.data?.message ?? this.$t("nomadnet.identify_on_connect_failed"));
            }
        },
        getHashPopoutValue() {
            const hash = window.location.hash || "";
            const match = hash.match(/popout=([^&]+)/);
            return match ? decodeURIComponent(match[1]) : null;
        },
        downloadNomadNetFile(
            destinationHash,
            filePath,
            data,
            onSuccessCallback,
            onFailureCallback,
            onProgressCallback
        ) {
            try {
                // set callbacks for nomadnet filePath download
                const callbackKey = this.getNomadnetFileDownloadCallbackKey(destinationHash, filePath);
                const previous = this.nomadnetFileDownloadCallbacks[callbackKey];
                // The replaced entry may have an in-flight backend transfer;
                // cancel it or its late events can tag or fail the
                // replacement download.
                if (previous && previous.downloadId != null) {
                    WebSocketConnection.send(
                        JSON.stringify({
                            type: "nomadnet.download.cancel",
                            download_id: previous.downloadId,
                        })
                    );
                    if (this.currentFileDownloadId === previous.downloadId) {
                        this.currentFileDownloadId = null;
                    }
                }
                // The backend echoes request_id on every event for this
                // transfer, letting the handlers drop events from a
                // superseded request for the same file.
                const requestId = data && data.request_id != null ? data.request_id : `nf-${++this.nomadRequestSeq}`;
                const entry = {
                    onSuccessCallback: onSuccessCallback,
                    onFailureCallback: onFailureCallback,
                    onProgressCallback: onProgressCallback,
                    requestId: requestId,
                };
                this.nomadnetFileDownloadCallbacks[callbackKey] = entry;

                // ask reticulum to download file from nomadnet
                const payload = {
                    type: "nomadnet.file.download",
                    request_id: requestId,
                    nomadnet_file_download: {
                        destination_hash: destinationHash,
                        file_path: filePath,
                        private: Boolean(this.isPrivate),
                    },
                };
                if (data != null) {
                    payload.nomadnet_file_download.data = data;
                }
                const payloadStr = JSON.stringify(payload);
                if (!WebSocketConnection.send(payloadStr)) {
                    delete this.nomadnetFileDownloadCallbacks[callbackKey];
                    if (onFailureCallback) {
                        onFailureCallback(this.$t("nomadnet.websocket_not_connected"));
                    }
                } else {
                    // kept so resendInFlightNomadDownloads() can re-issue
                    // this request after a websocket reconnect
                    entry.payload = payloadStr;
                    entry.sent = true;
                }
            } catch (e) {
                console.error(e);
            }
        },
        downloadNomadNetPage(
            destinationHash,
            pagePath,
            fieldData,
            onSuccessCallback,
            onFailureCallback,
            onProgressCallback,
            options = {}
        ) {
            const primary = options.primary === true;
            const callbackKey = this.getNomadnetPageDownloadCallbackKey(destinationHash, pagePath);
            const previous = this.nomadnetPageDownloadCallbacks[callbackKey];
            if (previous && typeof previous.cancelPendingSend === "function") {
                previous.cancelPendingSend();
            }
            // The replaced entry may have an in-flight backend transfer;
            // cancel it or its late events can tag or fail the replacement
            // download.
            if (previous && previous.downloadId != null) {
                WebSocketConnection.send(
                    JSON.stringify({
                        type: "nomadnet.download.cancel",
                        download_id: previous.downloadId,
                    })
                );
                if (this.currentPageDownloadId === previous.downloadId) {
                    this.currentPageDownloadId = null;
                }
            }

            // The backend echoes request_id on every event for this
            // transfer, letting the handlers drop events from a superseded
            // request for the same page.
            const requestId = `np-${++this.nomadRequestSeq}`;
            const payload = JSON.stringify({
                type: "nomadnet.page.download",
                request_id: requestId,
                nomadnet_page_download: {
                    destination_hash: destinationHash,
                    page_path: pagePath,
                    field_data: fieldData,
                    private: Boolean(this.isPrivate),
                },
            });

            let pendingTimer = null;
            let onWsRetry = null;
            let pendingCancelled = false;
            const requestToken = Symbol("nomad-page-download");
            const cancelPendingSend = () => {
                pendingCancelled = true;
                if (pendingTimer != null) {
                    clearTimeout(pendingTimer);
                    pendingTimer = null;
                }
                if (onWsRetry) {
                    LiveTransport.off("connected", onWsRetry);
                    LiveTransport.off("ready", onWsRetry);
                    onWsRetry = null;
                }
            };

            const entry = {
                onSuccessCallback: onSuccessCallback,
                onFailureCallback: onFailureCallback,
                onProgressCallback: onProgressCallback,
                primary,
                requestId,
                requestToken,
                cancelPendingSend,
            };
            this.nomadnetPageDownloadCallbacks[callbackKey] = entry;

            const isCurrentEntry = () => {
                const current = this.nomadnetPageDownloadCallbacks[callbackKey];
                return Boolean(current) && current.requestToken === requestToken && !pendingCancelled;
            };

            const failNotConnected = () => {
                const stillCurrent = this.nomadnetPageDownloadCallbacks[callbackKey]?.requestToken === requestToken;
                cancelPendingSend();
                if (!stillCurrent) {
                    return;
                }
                delete this.nomadnetPageDownloadCallbacks[callbackKey];
                const reason =
                    typeof this.$t === "function"
                        ? this.$t("nomadnet.websocket_not_connected")
                        : "websocket_not_connected";
                if (onFailureCallback) {
                    onFailureCallback(reason);
                    return;
                }
                if (primary && this.isLoadingNodePage) {
                    this.isLoadingNodePage = false;
                    this.nodePageLoadPhase = null;
                    this.currentPageDownloadId = null;
                    this.nodePageContent = `Failed loading page: ${reason}`;
                    ToastUtils.error(this.$t("nomadnet.failed_to_load_page"));
                }
            };

            const trySend = () => {
                if (WebSocketConnection.send(payload)) {
                    // kept so resendInFlightNomadDownloads() can re-issue
                    // this request after a websocket reconnect
                    entry.payload = payload;
                    entry.sent = true;
                    cancelPendingSend();
                    return true;
                }
                return false;
            };

            try {
                if (trySend()) {
                    return;
                }
                // Bootstrap / reconnect race: queue until the socket is usable.
                onWsRetry = () => {
                    if (!isCurrentEntry()) {
                        cancelPendingSend();
                        return;
                    }
                    if (!trySend()) {
                        failNotConnected();
                    }
                };
                LiveTransport.on("connected", onWsRetry);
                LiveTransport.on("ready", onWsRetry);
                pendingTimer = setTimeout(() => {
                    pendingTimer = null;
                    if (!isCurrentEntry()) {
                        cancelPendingSend();
                        return;
                    }
                    if (typeof LiveTransport.isOpen === "function" && LiveTransport.isOpen()) {
                        onWsRetry();
                        return;
                    }
                    failNotConnected();
                }, 20000);
            } catch (e) {
                console.error(e);
                failNotConnected();
            }
        },
        cancelPageDownload() {
            if (!this.isLoadingNodePage && this.currentPageDownloadId === null) {
                this.cancelCrashTabRender();
                return;
            }

            const downloadId = this.currentPageDownloadId;
            const parsed = this.parseNomadnetworkUrl(this.nodePagePath || "");
            const dh = parsed?.destination_hash || this.selectedNode?.destination_hash;
            const pathPart = parsed?.path;
            if (dh && pathPart) {
                const key = this.getNomadnetPageDownloadCallbackKey(dh, pathPart);
                this.retireNomadPageDownloadEntry(key);
            }

            this.nodePageRequestSequence += 1;
            if (downloadId !== null) {
                this.pendingNomadPageCancelWithoutId = false;
                this.currentPageDownloadId = null;
                this.purgeDownloadCallbacksForId(downloadId);
                WebSocketConnection.send(
                    JSON.stringify({
                        type: "nomadnet.download.cancel",
                        download_id: downloadId,
                    })
                );
            } else {
                this.pendingNomadPageCancelWithoutId = true;
            }
            this.applyPageDownloadCancelledUi();
        },
        // Removes the callback entry for key. If the request was sent but no
        // started tagged it yet, a cancelled tombstone stays behind so the
        // late started can cancel the orphaned backend transfer instead of
        // tagging a replacement entry or being ignored.
        retireNomadPageDownloadEntry(key) {
            const entry = this.nomadnetPageDownloadCallbacks[key];
            if (!entry) {
                return;
            }
            entry.cancelPendingSend?.();
            if (entry.sent && entry.downloadId == null) {
                this.nomadnetPageDownloadCallbacks[key] = { cancelled: true };
            } else {
                delete this.nomadnetPageDownloadCallbacks[key];
            }
        },
        // Drops page/file/image callback entries tagged with a download id.
        // Cancelled or orphaned transfers otherwise leave their closures
        // registered until success or failure events that never arrive.
        purgeDownloadCallbacksForId(downloadId) {
            if (downloadId == null) {
                return;
            }
            for (const map of [
                this.nomadnetPageDownloadCallbacks,
                this.nomadnetFileDownloadCallbacks,
                this.nomadImageDownloadCallbacks,
            ]) {
                for (const [key, entry] of Object.entries(map || {})) {
                    if (entry && entry.downloadId === downloadId) {
                        entry.cancelPendingSend?.();
                        delete map[key];
                        if (map === this.nomadImageDownloadCallbacks) {
                            this.dropNomadImageFileCallback(entry);
                        }
                    }
                }
            }
        },
        // Image downloads also register a file-callback entry under
        // dest:filePath. Drop it once the image settles so a reconnect resend
        // does not re-issue a completed image as a ghost download. The
        // requestId check avoids removing a newer entry for the same file.
        dropNomadImageFileCallback(context) {
            if (!context) {
                return;
            }
            const fileKey = this.getNomadnetFileDownloadCallbackKey(context.destinationHash, context.filePath);
            const fileEntry = this.nomadnetFileDownloadCallbacks[fileKey];
            if (fileEntry && (fileEntry.requestId == null || fileEntry.requestId === context.requestId)) {
                delete this.nomadnetFileDownloadCallbacks[fileKey];
            }
        },
        cancelNomadDownload,
        downloadPercent(item) {
            return Math.max(0, Math.min(100, Math.round((Number(item?.progress) || 0) * 100)));
        },
        downloadPhaseLabel(phase) {
            if (phase === "finding_path") {
                return this.$t("nomadnet.load_phase_finding_path");
            }
            if (phase === "establishing_link") {
                return this.$t("nomadnet.load_phase_establishing_link");
            }
            if (phase === "requesting_page") {
                return this.$t("nomadnet.download_phase_requesting");
            }
            if (phase === "transferring") {
                return this.$t("nomadnet.download_phase_transferring");
            }
            return "";
        },
        downloadEtaLabel(item) {
            const eta = displayDownloadEta(item, nomadDownloads.now);
            if (eta == null) {
                return this.downloadPhaseLabel(item?.phase) || this.$t("nomadnet.download_time_unknown");
            }
            return this.$t("nomadnet.download_time_left", { time: formatDownloadEta(eta) });
        },
        // File transfers owned by this tab (inline images, not the downloads
        // manager) stop when the tab goes away. Untagged requests are cancelled
        // once the backend assigns an id.
        releasePageOwnedFileTransfers() {
            for (const entry of Object.values(this.nomadnetFileDownloadCallbacks || {})) {
                if (!entry || entry.cancelled) {
                    continue;
                }
                if (entry.sent || entry.downloadId != null) {
                    abandonNomadDownload(entry.requestId, entry.downloadId);
                }
            }
            this.nomadnetFileDownloadCallbacks = {};
            this.currentFileDownloadId = null;
        },
    },
};
</script>

<style>
@import "../../css/nomad-page-chrome.css";

.nomad-icon-btn {
    border-radius: 10px !important;
    border: none !important;
    background: transparent !important;
}

.nomad-icon-btn:hover {
    background: color-mix(in srgb, var(--mc-context-hover) 65%, transparent) !important;
}

.nomad-labeled-btn {
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
    min-height: 2.75rem;
    padding: 0 0.5rem;
    border-radius: 10px;
    border: none;
    background: transparent;
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
}

.nomad-labeled-btn:hover {
    background: color-mix(in srgb, var(--mc-context-hover) 65%, transparent);
}

.nomad-labeled-btn:focus-visible {
    outline: 2px solid var(--mc-accent, #60a5fa);
    outline-offset: 1px;
}

.nomad-labeled-btn:disabled {
    opacity: 0.45;
    cursor: default;
}

.nomad-url-input {
    border-radius: 0.5rem;
    border: 1px solid var(--mc-border, #27272a);
    background: color-mix(in srgb, var(--mc-surface-muted, #18181b) 85%, transparent);
    padding: 0.35rem 0.75rem;
    font-size: 0.8125rem;
    color: var(--mc-text, #f3f4f6);
    outline: none;
    transition:
        border-color 120ms ease,
        box-shadow 120ms ease;
}

@media (max-height: 700px) {
    .nomad-url-input {
        padding: 0.2rem 0.6rem;
        font-size: 0.75rem;
    }
}

.nomad-url-input:focus {
    border-color: var(--mc-accent, #60a5fa);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--mc-accent, #60a5fa) 25%, transparent);
}
</style>
