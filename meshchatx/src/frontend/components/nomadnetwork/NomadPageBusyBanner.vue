<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex min-w-0" role="status" aria-live="polite">
        <div class="my-auto">
            <svg
                class="animate-spin mr-3 h-5 w-5 shrink-0"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
            >
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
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
            class="my-auto shrink-0 bg-sem-action-danger hover:bg-sem-action-danger-hover rounded-sm px-3 py-1 text-sm font-semibold text-sem-action-danger-text cursor-pointer ml-3"
            @click="cancelPageBusy"
        >
            {{ $t("common.cancel") }}
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    pageBusyBannerLine: {
        validator: (value) => value == null || typeof value === "string",
    },
    cancelPageBusy: {
        type: Function,
        required: true,
    },
});
</script>
