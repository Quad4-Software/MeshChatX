<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <AppModal
        v-model="visible"
        :fullscreen="dialogFullscreen"
        :max-width="800"
        persistent
        :show-close="false"
        panel-class="border-0 bg-sem-surface overflow-hidden relative"
        body-class="flex min-h-0 flex-1 flex-col overflow-hidden p-0"
    >
        <TutorialProgressSegments :current-step="currentStep" :total-steps="totalSteps" />

        <TutorialStepTopBar
            :current-step="currentStep"
            :total-steps="totalSteps"
            :config="config"
            :on-language-change="onLanguageChange"
            :toggle-theme="toggleTheme"
        />

        <TutorialReticulumBusyBar :reticulum-busy="reticulumBusy" />

        <TutorialModalSteps
            :current-step="currentStep"
            v-model:android-storage-setup-choice="androidStorageSetupChoice"
            :migration-offer="migrationOffer"
            :migration-busy="migrationBusy"
            :migration-migrate="migrationMigrate"
            :migration-fresh="migrationFresh"
            :android-storage-setup="androidStorageSetup"
            :android-storage-busy="androidStorageBusy"
            :apply-android-storage-setup="applyAndroidStorageSetup"
            v-model:identity-name="identityName"
            v-model:identity-import-base32="identityImportBase32"
            :original-identity-hash="originalIdentityHash"
            :format-identity-hash="formatIdentityHash"
            :tutorial-nav-busy="tutorialNavBusy"
            :identity-mode="identityMode"
            :set-identity-mode="setIdentityMode"
            :default-username="defaultUsername"
            :identity-import-file="identityImportFile"
            :on-identity-import-file-change="onIdentityImportFileChange"
            :on-identity-import-base32-input="onIdentityImportBase32Input"
            :identity-import-error="identityImportError"
            :connection-setup-busy="connectionSetupBusy"
            :connection-mode="connectionMode"
            :use-recommended-mode="useRecommendedMode"
            :use-discovery-mode="useDiscoveryMode"
            :use-local-mode="useLocalMode"
            :use-manual-mode="useManualMode"
            :bootstrap-pick-busy="bootstrapPickBusy"
            :pick-random-tcp-bootstraps="pickRandomTcpBootstraps"
            :bootstrap-selected-labels="bootstrapSelectedLabels"
            :selected-bootstrap-keys="selectedBootstrapKeys"
            v-model:default-bootstrap-only="defaultBootstrapOnly"
            :bootstrap-action-busy="bootstrapActionBusy"
            :persist-default-bootstrap-only="persistDefaultBootstrapOnly"
            :is-page="isPage"
            :goto-add-interface="gotoAddInterface"
            :has-any-bootstraps-to-show="hasAnyBootstrapsToShow"
            v-model:bootstrap-list-search="bootstrapListSearch"
            :sorted-discovered-interfaces="sortedDiscoveredInterfaces"
            v-model:bootstrap-discovered-section-open="bootstrapDiscoveredSectionOpen"
            :filtered-discovered-for-bootstrap="filteredDiscoveredForBootstrap"
            :is-bootstrap-selected="isBootstrapSelected"
            :toggle-bootstrap="toggleBootstrap"
            :get-discovery-icon="getDiscoveryIcon"
            v-model:bootstrap-community-section-open="bootstrapCommunitySectionOpen"
            :community-interfaces="communityInterfaces"
            :filtered-community-for-bootstrap="filteredCommunityForBootstrap"
            :loading-interfaces="loadingInterfaces"
            :selected-bootstrap-count="selectedBootstrapCount"
            :skip-bootstraps="skipBootstraps"
            :confirm-bootstraps="confirmBootstraps"
            :saving-propagation="savingPropagation"
            :enable-auto-propagation="enableAutoPropagation"
            :next-step="nextStep"
            :reticulum-bundled-docs-url="reticulumBundledDocsUrl"
            :goto-route="gotoRoute"
            :interface-added-via-tutorial="interfaceAddedViaTutorial"
        />

        <TutorialFooterNav
            :current-step="currentStep"
            :total-steps="totalSteps"
            :tutorial-nav-busy="tutorialNavBusy"
            :previous-step="previousStep"
            :skip-tutorial="skipTutorial"
            :show-footer-continue="showFooterContinue"
            :identity-mode="identityMode"
            :has-identity-import-input="hasIdentityImportInput"
            :handle-primary-action="handlePrimaryAction"
            :finishing-tutorial="finishingTutorial"
            :finish-tutorial="finishTutorial"
        />
    </AppModal>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import AppModal from "../AppModal.vue";
import TutorialModalSteps from "./TutorialModalSteps.vue";
import TutorialFooterNav from "./TutorialFooterNav.vue";
import TutorialReticulumBusyBar from "./TutorialReticulumBusyBar.vue";
import TutorialStepTopBar from "./TutorialStepTopBar.vue";
import TutorialProgressSegments from "./TutorialProgressSegments.vue";

const visible = defineModel("visible", { validator: (value) => value == null || typeof value === "boolean" });
const defaultBootstrapOnly = defineModel("defaultBootstrapOnly", {
    default: false,
    validator: (value) => value == null || typeof value === "boolean",
});
const bootstrapDiscoveredSectionOpen = defineModel("bootstrapDiscoveredSectionOpen", {
    default: true,
    validator: (value) => value == null || typeof value === "boolean",
});
const bootstrapCommunitySectionOpen = defineModel("bootstrapCommunitySectionOpen", {
    default: true,
    validator: (value) => value == null || typeof value === "boolean",
});
const androidStorageSetupChoice = defineModel("androidStorageSetupChoice", {
    required: true,
    validator: (value) => value == null || typeof value === "string",
});
const bootstrapListSearch = defineModel("bootstrapListSearch", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});
const identityName = defineModel("identityName", {
    required: true,
    validator: (value) => value == null || typeof value === "string",
});
const identityImportBase32 = defineModel("identityImportBase32", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    dialogFullscreen: {
        type: Boolean,
        required: true,
    },
    currentStep: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    totalSteps: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    config: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onLanguageChange: {
        type: Function,
        required: true,
    },
    toggleTheme: {
        type: Function,
        required: true,
    },
    reticulumBusy: {
        type: Boolean,
        required: true,
    },
    migrationOffer: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    migrationBusy: {
        type: Boolean,
        required: true,
    },
    migrationMigrate: {
        type: Function,
        required: true,
    },
    migrationFresh: {
        type: Function,
        required: true,
    },
    androidStorageSetup: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    androidStorageBusy: {
        type: Boolean,
        required: true,
    },
    applyAndroidStorageSetup: {
        type: Function,
        required: true,
    },
    originalIdentityHash: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    formatIdentityHash: {
        type: Function,
        required: true,
    },
    tutorialNavBusy: {
        type: Boolean,
        required: true,
    },
    identityMode: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    setIdentityMode: {
        type: Function,
        required: true,
    },
    defaultUsername: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    identityImportFile: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onIdentityImportFileChange: {
        type: Function,
        required: true,
    },
    onIdentityImportBase32Input: {
        type: Function,
        required: true,
    },
    identityImportError: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    connectionSetupBusy: {
        type: Boolean,
        required: true,
    },
    connectionMode: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    useRecommendedMode: {
        type: Function,
        required: true,
    },
    useDiscoveryMode: {
        type: Function,
        required: true,
    },
    useLocalMode: {
        type: Function,
        required: true,
    },
    useManualMode: {
        type: Function,
        required: true,
    },
    bootstrapPickBusy: {
        type: Boolean,
        required: true,
    },
    pickRandomTcpBootstraps: {
        type: Function,
        required: true,
    },
    bootstrapSelectedLabels: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    selectedBootstrapKeys: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    bootstrapActionBusy: {
        type: Boolean,
        required: true,
    },
    persistDefaultBootstrapOnly: {
        type: Function,
        required: true,
    },
    isPage: {
        type: Boolean,
        required: true,
    },
    gotoAddInterface: {
        type: Function,
        required: true,
    },
    hasAnyBootstrapsToShow: {
        type: Boolean,
        required: true,
    },
    sortedDiscoveredInterfaces: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    filteredDiscoveredForBootstrap: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    isBootstrapSelected: {
        type: Function,
        required: true,
    },
    toggleBootstrap: {
        type: Function,
        required: true,
    },
    getDiscoveryIcon: {
        type: Function,
        required: true,
    },
    communityInterfaces: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    filteredCommunityForBootstrap: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    loadingInterfaces: {
        type: Boolean,
        required: true,
    },
    selectedBootstrapCount: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    skipBootstraps: {
        type: Function,
        required: true,
    },
    confirmBootstraps: {
        type: Function,
        required: true,
    },
    savingPropagation: {
        type: Boolean,
        required: true,
    },
    enableAutoPropagation: {
        type: Function,
        required: true,
    },
    nextStep: {
        type: Function,
        required: true,
    },
    reticulumBundledDocsUrl: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    gotoRoute: {
        type: Function,
        required: true,
    },
    interfaceAddedViaTutorial: {
        type: Boolean,
        required: true,
    },
    previousStep: {
        type: Function,
        required: true,
    },
    skipTutorial: {
        type: Function,
        required: true,
    },
    showFooterContinue: {
        type: Boolean,
        required: true,
    },
    hasIdentityImportInput: {
        type: Boolean,
        required: true,
    },
    handlePrimaryAction: {
        type: Function,
        required: true,
    },
    finishingTutorial: {
        type: Boolean,
        required: true,
    },
    finishTutorial: {
        type: Function,
        required: true,
    },
});
</script>
