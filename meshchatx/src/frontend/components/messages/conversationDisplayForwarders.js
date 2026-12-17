// SPDX-License-Identifier: 0BSD
import { buildDisplayGroupsNewestFirst } from "./conversationDisplayGroups.js";
import { canMergeImageIntoImageStrip } from "./conversationMessageHelpers.js";
import { lxmfDeliveryDestinationHexFromContact as lxmfDeliveryDestinationHexFromContactHelper } from "./lxmf/contactDisplay.js";

const LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES = 10 * 1000 * 1000;

function _buildDisplayGroupsNewestFirst(items) {
    return buildDisplayGroupsNewestFirst(items, (item) => canMergeImageIntoImageStrip(item));
}

function lxmfDeliveryDestinationHexFromContact(contact) {
    return lxmfDeliveryDestinationHexFromContactHelper(contact);
}

function composeAttachmentExceedsDirectDeliveryLimit(byteSize) {
    return (byteSize ?? 0) > LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES;
}

export {
    LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES,
    _buildDisplayGroupsNewestFirst,
    lxmfDeliveryDestinationHexFromContact,
    composeAttachmentExceedsDirectDeliveryLimit,
};
