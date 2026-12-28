<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div v-if="settingsPage.config" class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas text-sem-fg">
        <div
            class="flex-1 overflow-y-auto overflow-x-hidden w-full min-w-0 px-3 sm:px-5 md:px-5 lg:px-8 py-4 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="space-y-0 w-full max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto min-w-0">
                <SettingsProfileHero
                    :config="settingsPage.config"
                    :on-display-name-change="settingsPage.onDisplayNameChange"
                    :on-display-name-blur="settingsPage.onDisplayNameBlur"
                    :copy-value="settingsPage.copyValue"
                />

                <!-- search bar: sticky, transparent so it blends into the page;
                     extra bottom gap keeps the divider off the sidebar -->
                <div class="sticky top-0 z-10 pt-3 pb-4 sm:pt-4 sm:pb-5 mb-4 border-b border-sem-border min-w-0">
                    <div class="relative w-full max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto min-w-0 px-0">
                        <SettingsSearchIcon />
                        <input
                            ref="settingsSearchInput"
                            :value="settingsPage.searchQuery"
                            type="search"
                            inputmode="search"
                            enterkeyhint="search"
                            autocomplete="off"
                            autocorrect="off"
                            autocapitalize="none"
                            spellcheck="false"
                            :aria-label="$t('settings.search_label')"
                            :class="[
                                'w-full bg-sem-surface border border-sem-border rounded-2xl py-3 pl-12 text-sm focus:ring-2 focus:ring-sem-focus focus:border-sem-focus-border outline-hidden transition-all shadow-xs',
                                settingsPage.settingsSearchActive ? 'pr-12' : 'pr-4',
                            ]"
                            :placeholder="$t('app.search_settings')"
                            @input="settingsPage.onSettingsSearchInput"
                            @change="settingsPage.onSettingsSearchInput"
                            @compositionend="settingsPage.onSettingsSearchCompositionEnd"
                            @keydown.esc.prevent="settingsPage.clearSettingsSearch"
                        />
                        <SettingsSearchClearButton
                            :settings-search-active="settingsPage.settingsSearchActive"
                            :clear-settings-search="settingsPage.clearSettingsSearch"
                        />
                    </div>
                    <SettingsSearchMatchCount
                        :settings-search-active="settingsPage.settingsSearchActive"
                        :has-search-results="settingsPage.hasSearchResults"
                        :settings-search-match-total="settingsPage.settingsSearchMatchTotal"
                    />
                </div>

                <SettingsSearchEmptyState
                    :settings-search-active="settingsPage.settingsSearchActive"
                    :has-search-results="settingsPage.hasSearchResults"
                    :settings-search-display="settingsPage.settingsSearchDisplay"
                    :clear-settings-search="settingsPage.clearSettingsSearch"
                />

                <!-- settings panel -->
                <div v-show="settingsPage.hasSearchResults" class="settings-panel">
                    <SettingsNav
                        :active-tab="settingsPage.settingsNavActiveTab"
                        :match-counts="
                            settingsPage.settingsSearchActive ? settingsPage.settingsSearchMatchCounts : null
                        "
                        :mode="settingsPage.settingsMode"
                        @select="settingsPage.onSettingsNavSelect"
                        @update:mode="settingsPage.onSettingsModeChange"
                    />
                    <div class="settings-panel__content">
                        <StrangerProtectionSettingsSection
                            :visible="settingsPage.showSection('strangerProtection')"
                            :config="settingsPage.config"
                            @block-attachments-change="settingsPage.onStrangerAttachmentBlockChange"
                            @block-all-change="settingsPage.onBlockAllFromStrangersChange"
                            @unknown-banner-change="settingsPage.onShowUnknownContactBannerChange"
                            @warn-links-change="settingsPage.onWarnOnStrangerLinksChange"
                        />

                        <BanishmentSettingsSection
                            :visible="settingsPage.showSection('banishment')"
                            :config="settingsPage.config"
                            @enabled-change="settingsPage.onBanishedEffectEnabledChange"
                            @text-change="settingsPage.onBanishedTextChange"
                            @color-change="settingsPage.onBanishedColorChange"
                        />

                        <StickersSettingsSection
                            v-model:replace-duplicates="settingsPage.stickerImportReplaceDuplicates"
                            :visible="settingsPage.showSection('stickers')"
                            :sticker-count="settingsPage.stickerCount"
                            @export="settingsPage.exportStickers"
                            @import="settingsPage.importStickers"
                        />

                        <GifsSettingsSection
                            v-model:replace-duplicates="settingsPage.gifImportReplaceDuplicates"
                            :visible="settingsPage.showSection('gifs')"
                            :gif-count="settingsPage.gifCount"
                            @export="settingsPage.exportGifs"
                            @import="settingsPage.importGifs"
                        />

                        <!-- Maintenance & Data -->
                        <section
                            v-show="settingsPage.showSection('maintenance')"
                            class="settings-section break-inside-avoid"
                        >
                            <SettingsMaintenanceHeader />
                            <div class="settings-section__body space-y-4">
                                <SettingsMessagePurgeCard
                                    v-model:message-age-purge-mode="settingsPage.messageAgePurgeMode"
                                    v-model:message-age-purge-days="settingsPage.messageAgePurgeDays"
                                    v-model:message-age-purge-before-date="settingsPage.messageAgePurgeBeforeDate"
                                    :message-age-purge-preview-count="settingsPage.messageAgePurgePreviewCount"
                                    :message-age-purge-preview-loading="settingsPage.messageAgePurgePreviewLoading"
                                    :message-age-purge-busy="settingsPage.messageAgePurgeBusy"
                                    :refresh-message-age-purge-preview="settingsPage.refreshMessageAgePurgePreview"
                                    :export-old-messages-archive="settingsPage.exportOldMessagesArchive"
                                    :purge-old-messages="settingsPage.purgeOldMessages"
                                />

                                <SettingsMaintenanceActions :maintenance-actions="settingsPage.maintenanceActions" />

                                <SettingsBackupLimitField
                                    :config="settingsPage.config"
                                    :on-backup-config-change="settingsPage.onBackupConfigChange"
                                />

                                <div class="grid grid-cols-2 gap-3 mt-4">
                                    <SettingsMessageTransferButtons
                                        :export-messages="settingsPage.exportMessages"
                                        :trigger-import="settingsPage.triggerImport"
                                    />
                                    <input
                                        ref="importFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="settingsPage.importMessages"
                                    />
                                </div>

                                <div class="grid grid-cols-2 gap-3 mt-2 pt-4 border-t border-sem-border">
                                    <SettingsFolderTransferButtons
                                        :export-folders="settingsPage.exportFolders"
                                        :trigger-folder-import="settingsPage.triggerFolderImport"
                                    />
                                    <input
                                        ref="importFolderFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="settingsPage.importFolders"
                                    />
                                </div>

                                <div class="grid grid-cols-2 gap-3 mt-2 pt-4 border-t border-sem-border">
                                    <SettingsFavouriteTransferButtons
                                        :export-nomadnet-favourites-layout="settingsPage.exportNomadnetFavouritesLayout"
                                        :trigger-nomadnet-favourites-import="
                                            settingsPage.triggerNomadnetFavouritesImport
                                        "
                                    />
                                    <input
                                        ref="nomadnetFavouritesImportFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="settingsPage.importNomadnetFavouritesLayoutFile"
                                    />
                                </div>
                            </div>
                        </section>

                        <SettingsSectionList
                            v-model:exposure-ack-firewall="settingsPage.exposureAckFirewall"
                            v-model:exposure-ack-vpn="settingsPage.exposureAckVpn"
                            v-model:micron-wasm-update-modal-open="settingsPage.micronWasmUpdateModalOpen"
                            v-model:rpc-key-visible="settingsPage.rpcKeyVisible"
                            v-model:screen-security-enabled="settingsPage.screenSecurityEnabled"
                            v-model:shortcuts-expanded="settingsPage.shortcutsExpanded"
                            v-model:lxmf-incoming-delivery-custom-amount="settingsPage.lxmfIncomingDeliveryCustomAmount"
                            v-model:lxmf-propagation-sync-limit-input-mb="settingsPage.lxmfPropagationSyncLimitInputMb"
                            v-model:lxmf-propagation-transfer-limit-input-mb="
                                settingsPage.lxmfPropagationTransferLimitInputMb
                            "
                            v-model:lxmf-incoming-delivery-custom-unit="settingsPage.lxmfIncomingDeliveryCustomUnit"
                            v-model:lxmf-incoming-delivery-preset="settingsPage.lxmfIncomingDeliveryPreset"
                            v-model:oidc-client-secret="settingsPage.oidcClientSecret"
                            v-model:remote-management-allowed-text="settingsPage.remoteManagementAllowedText"
                            v-model:settings-mgmt-identity-path="settingsPage.settingsMgmtIdentityPath"
                            v-model:visualiser-renderer="settingsPage.visualiserRenderer"
                            v-model:visualiser-view-mode="settingsPage.visualiserViewMode"
                            v-model:android-remote-backend-url="settingsPage.androidRemoteBackendUrl"
                            :session="settingsPageApi"
                        />
                    </div>
                </div>
            </div>
        </div>
        <micron-wasm-update-modal
            v-model="settingsPage.micronWasmUpdateModalOpen"
            @saved="settingsPage.onMicronWasmOverrideSaved"
        />
    </div>
</template>

<script setup>
import { proxyRefs } from "vue";
import SettingsSearchEmptyState from "./SettingsSearchEmptyState.vue";
import SettingsSearchClearButton from "./SettingsSearchClearButton.vue";
import SettingsSearchIcon from "./SettingsSearchIcon.vue";
import SettingsSearchMatchCount from "./SettingsSearchMatchCount.vue";
import Toggle from "../forms/Toggle.vue";
import ManagementIdentityPicker from "../tools/ManagementIdentityPicker.vue";
import ShortcutRecorder from "./ShortcutRecorder.vue";
import SettingsProfileHero from "./SettingsProfileHero.vue";
import SettingsMessagePurgeCard from "./SettingsMessagePurgeCard.vue";
import SettingsMaintenanceActions from "./SettingsMaintenanceActions.vue";
import SettingsMaintenanceHeader from "./SettingsMaintenanceHeader.vue";
import SettingsBackupLimitField from "./SettingsBackupLimitField.vue";
import SettingsMessageTransferButtons from "./SettingsMessageTransferButtons.vue";
import SettingsFolderTransferButtons from "./SettingsFolderTransferButtons.vue";
import SettingsFavouriteTransferButtons from "./SettingsFavouriteTransferButtons.vue";
import SettingsSectionBlock from "./SettingsSectionBlock.vue";
import SettingsSectionList from "./SettingsSectionList.vue";
import StrangerProtectionSettingsSection from "./sections/StrangerProtectionSettingsSection.vue";
import BanishmentSettingsSection from "./sections/BanishmentSettingsSection.vue";
import StickersSettingsSection from "./sections/StickersSettingsSection.vue";
import GifsSettingsSection from "./sections/GifsSettingsSection.vue";
import SettingsNav from "./SettingsNav.vue";
import MicronWasmUpdateModal from "./MicronWasmUpdateModal.vue";
import LanguageSettingsSection from "./sections/LanguageSettingsSection.vue";
import DesktopSettingsSection from "./sections/DesktopSettingsSection.vue";
import TelephonySettingsSection from "./sections/TelephonySettingsSection.vue";
import AppearanceSettingsSection from "./sections/AppearanceSettingsSection.vue";
import BatterySettingsSection from "./sections/BatterySettingsSection.vue";
import VisualiserSettingsSection from "./sections/VisualiserSettingsSection.vue";
import BlockedSettingsSection from "./sections/BlockedSettingsSection.vue";
import AndroidSettingsSection from "./sections/AndroidSettingsSection.vue";
import ArchiverSettingsSection from "./sections/ArchiverSettingsSection.vue";
import BandwidthSettingsSection from "./sections/BandwidthSettingsSection.vue";
import PluginsSettingsSection from "./PluginsSettingsSection.vue";
import { useSettingsPage } from "./useSettingsPage.js";
import { buildSettingsPageExpose } from "./settingsPageExpose.js";

defineOptions({ name: "SettingsPage" });

const settingsPageApi = useSettingsPage();
const settingsPage = proxyRefs(settingsPageApi);
const { settingsSearchInput, importFile, importFolderFile, nomadnetFavouritesImportFile } = settingsPageApi;

defineExpose(
    buildSettingsPageExpose(
        {
            settingsShellApi: settingsPageApi.settingsShellApi,
            settingsAppearanceApi: settingsPageApi.settingsAppearanceApi,
            settingsDataApi: settingsPageApi.settingsDataApi,
        },
        {
            ...settingsPageApi,
            exposeI18n: settingsPageApi.exposeI18n,
            $refs: settingsPageApi.instance?.proxy?.$refs,
        }
    )
);
</script>

<style scoped src="./settingsPage.css"></style>
