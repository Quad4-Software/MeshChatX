<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <main id="main-content" class="flex flex-1 min-w-0 overflow-hidden">
        <RouterView v-slot="{ Component, route: viewRoute }" class="flex-1 min-w-0 h-full bg-sem-canvas">
            <template v-if="Component">
                <KeepAlive>
                    <component
                        :is="Component"
                        v-if="viewRoute.meta.keepAlive"
                        :key="viewRoute.name"
                        class="flex-1 min-w-0 h-full bg-sem-canvas"
                    />
                </KeepAlive>
                <Transition name="route-view-fade" mode="out-in">
                    <component
                        :is="Component"
                        v-if="!viewRoute.meta.keepAlive"
                        :key="viewRoute.meta.stableKey ? viewRoute.name : viewRoute.fullPath"
                        class="flex-1 min-w-0 h-full bg-sem-canvas"
                    />
                </Transition>
            </template>
        </RouterView>
    </main>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
</script>
