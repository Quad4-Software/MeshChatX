<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- sidebar backdrop for mobile -->
    <div
        v-if="isSidebarOpen"
        class="absolute inset-0 z-65 bg-black/20 backdrop-blur-xs sm:hidden"
        @click="isSidebarOpen = false"
    ></div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

const isSidebarOpen = defineModel("isSidebarOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});
</script>
