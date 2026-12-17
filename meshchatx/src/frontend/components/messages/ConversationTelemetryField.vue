<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- telemetry / location field -->
    <div v-if="chatItem.lxmf_message.fields?.telemetry" class="pb-1 mt-1 space-y-2">
        <div class="flex flex-wrap gap-2">
            <button
                v-if="telemetryLocationCoords(chatItem.lxmf_message.fields.telemetry.location)"
                type="button"
                class="flex items-center gap-2 border border-sem-border/60 hover:bg-sem-surface-muted rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                :class="
                    chatItem.is_outbound
                        ? cv.outboundEmbeddedCardClass(chatItem)
                        : 'bg-sem-surface-muted/50 text-sem-fg-muted'
                "
                @click="cv.viewLocationOnMap(chatItem.lxmf_message.fields.telemetry.location)"
            >
                <MaterialDesignIcon icon-name="map-marker" class="size-5" />
                <div class="text-left">
                    <div class="font-bold text-[10px] uppercase tracking-wider opacity-80">
                        {{ $t("messages.location") }}
                    </div>
                    <div class="text-[9px] font-mono opacity-70">
                        {{ formatTelemetryLocationCoords(chatItem.lxmf_message.fields.telemetry.location) }}
                    </div>
                </div>
            </button>

            <!-- Live Track Toggle Button (only for incoming) -->
            <button
                v-if="!chatItem.is_outbound"
                type="button"
                class="flex items-center gap-2 border border-sem-border/60 hover:bg-sem-surface-muted rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                :class="[
                    cv.selectedPeer?.is_tracking
                        ? 'bg-sem-accent/20 text-sem-accent border-sem-accent/30 shadow-inner'
                        : 'bg-sem-surface-muted/50 text-sem-fg-muted',
                ]"
                @click="cv.toggleTracking()"
            >
                <MaterialDesignIcon
                    :icon-name="cv.selectedPeer?.is_tracking ? 'radar' : 'crosshairs'"
                    class="size-5"
                    :class="{
                        'animate-pulse text-sem-accent': cv.selectedPeer?.is_tracking,
                    }"
                />
                <div class="text-left">
                    <div class="font-bold text-[10px] uppercase tracking-wider opacity-80">
                        {{ cv.selectedPeer?.is_tracking ? $t("messages.tracking_active") : $t("messages.live_track") }}
                    </div>
                    <div class="text-[9px] opacity-70">
                        {{
                            cv.selectedPeer?.is_tracking
                                ? $t("messages.auto_requesting_location")
                                : $t("messages.enable_live_tracking")
                        }}
                    </div>
                </div>
            </button>
        </div>

        <!-- other sensor data if available -->
        <div
            v-if="
                chatItem.lxmf_message.fields.telemetry.battery || chatItem.lxmf_message.fields.telemetry.physical_link
            "
            class="flex gap-3 px-1"
        >
            <div
                v-if="chatItem.lxmf_message.fields.telemetry.battery"
                class="flex items-center gap-1 opacity-60 text-[10px]"
            >
                <MaterialDesignIcon icon-name="battery" class="size-3" />
                <span>{{ chatItem.lxmf_message.fields.telemetry.battery.charge_percent }}%</span>
            </div>
            <div
                v-if="chatItem.lxmf_message.fields.telemetry.physical_link"
                class="flex items-center gap-1 opacity-60 text-[10px]"
            >
                <MaterialDesignIcon icon-name="antenna" class="size-3" />
                <span>{{
                    $t("messages.snr_val", {
                        snr: chatItem.lxmf_message.fields.telemetry.physical_link.snr,
                    })
                }}</span>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { formatTelemetryLocationCoords, telemetryLocationCoords } from "../../js/lxmfTelemetryLocation.js";

defineOptions({ name: "ConversationTelemetryField" });

defineProps({
    chatItem: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    cv: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
});
</script>
