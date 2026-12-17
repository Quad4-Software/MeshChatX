<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Messages (LXMF delivery, retries, inbound stamps) -->
    <section v-show="showSection('messages')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">{{ $t("app.lxmf_settings_eyebrow") }}</div>
                <h2>{{ $t("app.messages") }}</h2>
                <p>{{ $t("app.messages_description") }}</p>
            </div>
        </header>
        <div class="settings-section__body space-y-3">
            <label class="setting-toggle">
                <Toggle
                    id="delivery-helptips-enabled"
                    v-model="config.delivery_helptips_enabled"
                    @update:model-value="onDeliveryHelptipsEnabledChangeWrapper"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.delivery_helptips_enabled") }}</span>
                    <span class="setting-toggle__description">{{
                        $t("app.delivery_helptips_enabled_description")
                    }}</span>
                </span>
            </label>
            <label class="setting-toggle">
                <Toggle
                    id="auto-resend-failed"
                    v-model="config.auto_resend_failed_messages_when_announce_received"
                    @update:model-value="onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.auto_resend_title") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.auto_resend_description") }}</span>
                </span>
            </label>
            <label class="setting-toggle">
                <Toggle
                    id="allow-retries-attachments"
                    v-model="config.allow_auto_resending_failed_messages_with_attachments"
                    @update:model-value="onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.retry_attachments_title") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.retry_attachments_description") }}</span>
                </span>
            </label>
            <label class="setting-toggle">
                <Toggle
                    id="auto-fallback-propagation"
                    v-model="config.auto_send_failed_messages_to_propagation_node"
                    @update:model-value="onAutoSendFailedMessagesToPropagationNodeChangeWrapper"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.auto_fallback_title") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.auto_fallback_description") }}</span>
                </span>
            </label>
            <label class="setting-toggle">
                <Toggle
                    id="inbound-stamps-required"
                    :model-value="inboundStampsEnabled"
                    @update:model-value="onInboundStampsEnabledChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.inbound_stamps_required_title") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.inbound_stamps_required_description") }}</span>
                </span>
            </label>
            <div v-show="inboundStampsEnabled" class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.inbound_stamp_cost") }}
                </div>
                <input
                    v-model.number="config.lxmf_inbound_stamp_cost"
                    type="number"
                    min="1"
                    max="254"
                    placeholder="8"
                    class="input-field"
                    @input="onLxmfInboundStampCostChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.inbound_stamp_description") }}
                </div>
            </div>
            <hr class="border-sem-border dark:border-sem-border" />
            <div>
                <div class="text-sm font-medium text-sem-fg mb-1">
                    {{ $t("app.flood_protection") }}
                </div>
                <div class="text-xs text-sem-fg-muted mb-3">
                    {{ $t("app.flood_protection_description") }}
                </div>
                <label class="setting-toggle">
                    <Toggle
                        id="lxmf-flood-protection"
                        v-model="config.lxmf_flood_protection_enabled"
                        @update:model-value="onLxmfFloodProtectionEnabledChange"
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.flood_protection_enabled") }}</span>
                    </span>
                </label>
                <div v-show="config.lxmf_flood_protection_enabled" class="space-y-3 mt-2">
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.flood_threshold") }}
                        </div>
                        <input
                            v-model.number="config.lxmf_flood_threshold_per_minute"
                            type="number"
                            min="1"
                            max="1000"
                            placeholder="30"
                            class="input-field"
                            @input="onLxmfFloodThresholdChange"
                        />
                    </div>
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.flood_max_stamp_cost") }}
                        </div>
                        <input
                            v-model.number="config.lxmf_flood_max_stamp_cost"
                            type="number"
                            min="1"
                            max="254"
                            placeholder="24"
                            class="input-field"
                            @input="onLxmfFloodMaxStampCostChange"
                        />
                    </div>
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.flood_cooldown") }}
                        </div>
                        <input
                            v-model.number="config.lxmf_flood_cooldown_seconds"
                            type="number"
                            min="30"
                            max="3600"
                            placeholder="300"
                            class="input-field"
                            @input="onLxmfFloodCooldownChange"
                        />
                    </div>
                </div>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    config: {
        validator: (value) => value == null || typeof value === "object",
        default: null,
    },
    onDeliveryHelptipsEnabledChangeWrapper: {
        type: Function,
        required: true,
    },
    onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper: {
        type: Function,
        required: true,
    },
    onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper: {
        type: Function,
        required: true,
    },
    onAutoSendFailedMessagesToPropagationNodeChangeWrapper: {
        type: Function,
        required: true,
    },
    inboundStampsEnabled: {
        type: Boolean,
        required: true,
    },
    onInboundStampsEnabledChange: {
        type: Function,
        required: true,
    },
    onLxmfInboundStampCostChange: {
        type: Function,
        required: true,
    },
    onLxmfFloodProtectionEnabledChange: {
        type: Function,
        required: true,
    },
    onLxmfFloodThresholdChange: {
        type: Function,
        required: true,
    },
    onLxmfFloodMaxStampCostChange: {
        type: Function,
        required: true,
    },
    onLxmfFloodCooldownChange: {
        type: Function,
        required: true,
    },
});
</script>
