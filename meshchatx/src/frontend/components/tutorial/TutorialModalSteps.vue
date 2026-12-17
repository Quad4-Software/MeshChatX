<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-6 md:px-10 md:py-8">
        <div class="flex min-h-full w-full flex-col justify-center">
            <transition name="fade-slide" mode="out-in">
                <TutorialWelcomeStep
                    v-if="currentStep === 1"
                    key="step1"
                    v-model:android-storage-setup-choice="androidStorageSetupChoice"
                    :migration-offer="migrationOffer"
                    :migration-busy="migrationBusy"
                    :migration-migrate="migrationMigrate"
                    :migration-fresh="migrationFresh"
                    :android-storage-setup="androidStorageSetup"
                    :android-storage-busy="androidStorageBusy"
                    :apply-android-storage-setup="applyAndroidStorageSetup"
                />

                <TutorialIdentityStep
                    v-else-if="currentStep === 2"
                    key="step2-identity"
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
                />

                <!-- Step 3: Choose Connection Mode -->
                <TutorialConnectionStep
                    v-else-if="currentStep === 3"
                    key="step3-mode"
                    :connection-setup-busy="connectionSetupBusy"
                    :connection-mode="connectionMode"
                    :use-recommended-mode="useRecommendedMode"
                    :use-discovery-mode="useDiscoveryMode"
                    :use-local-mode="useLocalMode"
                    :use-manual-mode="useManualMode"
                />

                <!-- Step 4: Bootstrap Selection -->
                <TutorialBootstrapStep
                    v-else-if="currentStep === 4"
                    key="step4-bootstrap"
                    :bootstrap-pick-busy="bootstrapPickBusy"
                    :pick-random-tcp-bootstraps="pickRandomTcpBootstraps"
                    :bootstrap-selected-labels="bootstrapSelectedLabels"
                    :selected-bootstrap-keys="selectedBootstrapKeys"
                    v-model:default-bootstrap-only="defaultBootstrapOnly"
                    :bootstrap-action-busy="bootstrapActionBusy"
                    :persist-default-bootstrap-only="persistDefaultBootstrapOnly"
                    :is-page="isPage"
                    :tutorial-nav-busy="tutorialNavBusy"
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
                />

                <!-- Step 5: Propagation Mode -->
                <TutorialPropagationStep
                    v-else-if="currentStep === 5"
                    key="step5-prop"
                    :tutorial-nav-busy="tutorialNavBusy"
                    :saving-propagation="savingPropagation"
                    :enable-auto-propagation="enableAutoPropagation"
                    :next-step="nextStep"
                />

                <!-- Step 6: Learn & Create -->
                <TutorialLearnStep
                    v-else-if="currentStep === 7"
                    key="step6-tools"
                    :reticulum-bundled-docs-url="reticulumBundledDocsUrl"
                    :goto-route="gotoRoute"
                />

                <!-- Step 7: Privacy -->
                <div v-else-if="currentStep === 8" key="step7-privacy" class="tutorial-step max-w-3xl">
                    <TutorialPrivacyStep />
                </div>

                <!-- Step 8: Finish -->
                <TutorialFinishStep
                    v-else-if="currentStep === 6"
                    key="step8-finish"
                    :interface-added-via-tutorial="interfaceAddedViaTutorial"
                />
            </transition>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import TutorialPrivacyStep from "../TutorialPrivacyStep.vue";
import TutorialWelcomeStep from "./TutorialWelcomeStep.vue";
import TutorialIdentityStep from "./TutorialIdentityStep.vue";
import TutorialBootstrapStep from "./TutorialBootstrapStep.vue";
import TutorialConnectionStep from "./TutorialConnectionStep.vue";
import TutorialPropagationStep from "./TutorialPropagationStep.vue";
import TutorialLearnStep from "./TutorialLearnStep.vue";
import TutorialFinishStep from "./TutorialFinishStep.vue";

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
    currentStep: {
        required: true,
        validator: (value) => typeof value === "number",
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
});
</script>

<style scoped>
@reference "../../style.css";

.fade-slide-enter-active,
.fade-slide-leave-active {
    transition:
        opacity 0.22s ease-out,
        transform 0.22s ease-out;
}

.fade-slide-enter-from {
    opacity: 0;
    transform: translateX(24px);
}

.fade-slide-leave-to {
    opacity: 0;
    transform: translateX(-24px);
}
</style>
