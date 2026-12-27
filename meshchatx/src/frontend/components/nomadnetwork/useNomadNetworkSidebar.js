// SPDX-License-Identifier: 0BSD AND MIT

import { computed, getCurrentInstance, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import Utils from "../../js/Utils";
import DialogUtils from "../../js/DialogUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import ToastUtils from "../../js/ToastUtils";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import DownloadUtils from "../../js/DownloadUtils";
import { isUnknownNodeDisplayName } from "../../js/nomadUnknownNodeName.js";
import { useNomadFavouritesLayout } from "../../js/nomadnet/useNomadFavouritesLayout.js";
import { getNomadSidebarTab, setNomadSidebarTab } from "../../js/nomadnet/nomadSidebarTabState.js";
import { loadNomadAnnouncesSort, saveNomadAnnouncesSort } from "../../js/browserLayoutStore.js";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";

export function useNomadNetworkSidebar(props, emit) {
    const instance = getCurrentInstance();
    let globalT = null;
    try {
        globalT = useI18n({ useScope: "global" }).t;
    } catch {
        globalT = null;
    }

    function t(key, params) {
        const translate = instance?.proxy?.$t;
        if (typeof translate === "function") {
            return translate(key, params);
        }
        if (globalT) {
            return globalT(key, params);
        }
        return key;
    }

    const configStore = useConfigStore();

    const {
        favouritesSearchTerm,
        defaultSectionId,
        sections,
        sectionOrder,
        favouritesBySection,
        editingSectionId,
        editingSectionName,
        draggingFavouriteHash,
        draggingFavouriteHashes,
        draggingFavouriteSectionId,
        dragOverSectionId,
        draggingSectionId,
        draggingSectionOverId,
        orderedSections,
        sectionsWithFavourites,
        favouritesSearchNoResults,
        collapsedFavouritePreview,
        flatVisibleFavouriteDestinationHashes,
        persistFavouriteLayout,
        ensureFavouriteLayout,
        moveFavouriteToSection,
        moveFavouritesToSection,
        isFavouriteRowDragging,
        toggleSectionCollapse,
        createSection,
        saveSectionName,
        cancelEditingSection,
    } = useNomadFavouritesLayout({
        t,
        getFavourites: () => props.favourites,
    });

    const tab = ref(getNomadSidebarTab());
    const announcesSort = ref(loadNomadAnnouncesSort());
    const mobileUrlInput = ref("");
    const favouritesSelectionMode = ref(false);
    const announcesSelectionMode = ref(false);
    const selectedFavouriteHashes = ref([]);
    const selectedAnnounceHashes = ref([]);
    const favouriteBulkMoveMenuOpen = ref(false);
    const favouriteContextMenu = ref({
        show: false,
        x: 0,
        y: 0,
        targetHash: null,
        targetSectionId: null,
        justOpened: false,
    });
    const sectionContextMenu = ref({
        show: false,
        x: 0,
        y: 0,
        sectionId: null,
    });
    const announceContextMenu = ref({
        show: false,
        x: 0,
        y: 0,
        node: null,
        justOpened: false,
    });
    const smUp = ref(typeof window !== "undefined" ? window.innerWidth >= 640 : true);

    let smUpMql = null;
    let smUpResize = null;

    const sectionInputRefs = {};

    function setSectionInputRef(sectionId, el) {
        if (el) {
            sectionInputRefs[sectionId] = el;
        } else {
            delete sectionInputRefs[sectionId];
        }
    }

    const effectiveCollapsed = computed(() => props.collapsed && smUp.value);

    const favouriteContextIdentifiesOnConnect = computed(() => {
        const favourite = getFavouriteByHash(favouriteContextMenu.value.targetHash);
        return Boolean(favourite?.identify_on_connect);
    });

    const sidebarRootClass = computed(() => {
        const base =
            "flex flex-col min-h-0 bg-sem-surface border-r border-sem-border transition-[width] duration-300 ease-in-out overflow-hidden";
        if (effectiveCollapsed.value) {
            return `${base} w-16 min-w-16 max-w-16`;
        }
        return `${base} w-full sm:w-80 sm:min-w-80 md:max-lg:w-64 md:max-lg:min-w-64 lg:w-80 lg:min-w-80`;
    });

    const blockedDestinations = computed(() => useIdentityStore().blockedDestinations);

    function nodeUpdatedAtTs(node) {
        if (typeof node?._updated_at_ts === "number" && Number.isFinite(node._updated_at_ts)) {
            return node._updated_at_ts;
        }
        const ts = new Date(node?.updated_at).getTime();
        return Number.isFinite(ts) ? ts : 0;
    }

    function nodeCreatedAtTs(node) {
        if (typeof node?._created_at_ts === "number" && Number.isFinite(node._created_at_ts)) {
            return node._created_at_ts;
        }
        const ts = new Date(node?.created_at || node?.updated_at).getTime();
        return Number.isFinite(ts) ? ts : 0;
    }

    const nodesOrderedByLatestAnnounce = computed(() => {
        const nodes = Object.values(props.nodes);
        const timedNodes = nodes.map((node) => ({
            node,
            t: nodeUpdatedAtTs(node),
        }));
        timedNodes.sort((a, b) => b.t - a.t);
        return timedNodes.map((entry) => entry.node);
    });

    const nodesOrderedByAnnounceSort = computed(() => {
        if (announcesSort.value === "last_announced") {
            return nodesOrderedByLatestAnnounce.value;
        }
        const nodes = Object.values(props.nodes);
        const keyed = nodes.map((node) => ({
            node,
            created: nodeCreatedAtTs(node),
        }));
        if (announcesSort.value === "name") {
            keyed.sort((a, b) =>
                (a.node.custom_display_name || a.node.display_name || "").localeCompare(
                    b.node.custom_display_name || b.node.display_name || ""
                )
            );
        } else if (announcesSort.value === "most_announced") {
            keyed.sort(
                (a, b) =>
                    (Number(b.node.announce_count) || 0) - (Number(a.node.announce_count) || 0) || b.created - a.created
            );
        } else {
            keyed.sort((a, b) => b.created - a.created);
        }
        return keyed.map((entry) => entry.node);
    });

    const searchedNodes = computed(() => {
        const search = (props.nodesSearchTerm || "").toLowerCase();
        const ordered = nodesOrderedByAnnounceSort.value;
        if (!search) {
            return ordered;
        }
        return ordered.filter((node) => {
            const label = (node.custom_display_name || node.display_name || "").toLowerCase();
            const matchesDisplayName = label.includes(search);
            const matchesDestinationHash = node.destination_hash.toLowerCase().includes(search);
            return matchesDisplayName || matchesDestinationHash;
        });
    });

    const collapsedAnnounceNodesPreview = computed(() => nodesOrderedByLatestAnnounce.value.slice(0, 5));

    const flatVisibleAnnounceDestinationHashes = computed(() => searchedNodes.value.map((n) => n.destination_hash));

    const allVisibleFavouritesSelected = computed(() => {
        const ids = flatVisibleFavouriteDestinationHashes.value;
        return ids.length > 0 && ids.every((id) => selectedFavouriteHashes.value.includes(id));
    });

    const allVisibleAnnouncesSelected = computed(() => {
        const ids = flatVisibleAnnounceDestinationHashes.value;
        return ids.length > 0 && ids.every((id) => selectedAnnounceHashes.value.includes(id));
    });

    function toggleFavouritesSelectionMode() {
        favouritesSelectionMode.value = !favouritesSelectionMode.value;
        if (!favouritesSelectionMode.value) {
            selectedFavouriteHashes.value = [];
        }
        favouriteBulkMoveMenuOpen.value = false;
    }

    function toggleAnnouncesSelectionMode() {
        announcesSelectionMode.value = !announcesSelectionMode.value;
        if (!announcesSelectionMode.value) {
            selectedAnnounceHashes.value = [];
        }
    }

    function onAnnouncesSortChange(event) {
        announcesSort.value = event.target.value;
        saveNomadAnnouncesSort(announcesSort.value);
    }

    function exitFavouritesSelectionMode() {
        favouritesSelectionMode.value = false;
        selectedFavouriteHashes.value = [];
        favouriteBulkMoveMenuOpen.value = false;
    }

    function exitAnnouncesSelectionMode() {
        announcesSelectionMode.value = false;
        selectedAnnounceHashes.value = [];
    }

    function toggleSelectFavourite(hash) {
        const i = selectedFavouriteHashes.value.indexOf(hash);
        if (i >= 0) {
            selectedFavouriteHashes.value.splice(i, 1);
        } else {
            selectedFavouriteHashes.value.push(hash);
        }
    }

    function toggleSelectAnnounce(hash) {
        const i = selectedAnnounceHashes.value.indexOf(hash);
        if (i >= 0) {
            selectedAnnounceHashes.value.splice(i, 1);
        } else {
            selectedAnnounceHashes.value.push(hash);
        }
    }

    function toggleSelectAllVisibleFavourites() {
        const ids = flatVisibleFavouriteDestinationHashes.value;
        if (ids.length === 0) {
            return;
        }
        if (ids.every((id) => selectedFavouriteHashes.value.includes(id))) {
            selectedFavouriteHashes.value = selectedFavouriteHashes.value.filter((h) => !ids.includes(h));
        } else {
            selectedFavouriteHashes.value = [...new Set([...selectedFavouriteHashes.value, ...ids])];
        }
    }

    function toggleSelectAllVisibleAnnounces() {
        const ids = flatVisibleAnnounceDestinationHashes.value;
        if (ids.length === 0) {
            return;
        }
        if (ids.every((id) => selectedAnnounceHashes.value.includes(id))) {
            selectedAnnounceHashes.value = selectedAnnounceHashes.value.filter((h) => !ids.includes(h));
        } else {
            selectedAnnounceHashes.value = [...new Set([...selectedAnnounceHashes.value, ...ids])];
        }
    }

    function onFavouriteRowActivate(favourite) {
        if (isBlocked(favourite.destination_hash)) {
            return;
        }
        if (favouritesSelectionMode.value) {
            toggleSelectFavourite(favourite.destination_hash);
            return;
        }
        onFavouriteClick(favourite);
    }

    function onAnnounceRowActivate(node) {
        if (isBlocked(node.identity_hash || node.destination_hash)) {
            return;
        }
        if (announcesSelectionMode.value) {
            toggleSelectAnnounce(node.destination_hash);
            return;
        }
        onNodeClick(node);
    }

    function closeFavouriteBulkMoveMenu() {
        favouriteBulkMoveMenuOpen.value = false;
    }

    function bulkMoveSelectedFavouritesToSection(sectionId) {
        if (!sectionId || selectedFavouriteHashes.value.length === 0) {
            closeFavouriteBulkMoveMenu();
            return;
        }
        moveFavouritesToSection([...selectedFavouriteHashes.value], sectionId);
        closeFavouriteBulkMoveMenu();
        exitFavouritesSelectionMode();
    }

    async function bulkRemoveSelectedFavourites() {
        const hashes = [...selectedFavouriteHashes.value];
        if (hashes.length === 0) {
            return;
        }
        if (!(await DialogUtils.confirm(t("nomadnet.bulk_remove_favourites_confirm", { count: hashes.length })))) {
            return;
        }
        emit("bulk-remove-favourites", hashes);
        exitFavouritesSelectionMode();
    }

    async function bulkBanishSelectedAnnounces() {
        const nodes = selectedAnnounceHashes.value
            .map((h) => props.nodes[h])
            .filter((n) => n && !isBlocked(n.identity_hash) && !isBlocked(n.destination_hash));
        if (nodes.length === 0) {
            return;
        }
        if (!(await DialogUtils.confirm(t("nomadnet.bulk_block_confirm", { count: nodes.length })))) {
            return;
        }
        try {
            for (const node of nodes) {
                await window.api.post(apiPath("/blocked-destinations"), {
                    destination_hash: node.identity_hash,
                });
            }
            GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
            ToastUtils.success(t("nomadnet.bulk_block_done", { count: nodes.length }));
        } catch (e) {
            DialogUtils.alert(t("nomadnet.failed_to_block_node"));
            console.error(e);
        }
        exitAnnouncesSelectionMode();
    }

    function bulkAddSelectedAnnouncesToFavourites() {
        const nodes = selectedAnnounceHashes.value
            .map((h) => props.nodes[h])
            .filter((n) => n && !isFavourite(n.destination_hash));
        if (nodes.length === 0) {
            ToastUtils.info(t("nomadnet.bulk_nothing_to_add_favourites"));
            return;
        }
        emit("bulk-add-favourites", nodes);
        exitAnnouncesSelectionMode();
    }

    function startEditingSection(section) {
        editingSectionId.value = section.id;
        editingSectionName.value = section.name;
        nextTick(() => {
            const el = sectionInputRefs[section.id];
            if (el) {
                el.focus();
            }
        });
    }

    function isBlocked(identityHash) {
        return blockedDestinations.value.some((b) => b.destination_hash === identityHash);
    }

    function isFavourite(destinationHash) {
        return props.favourites.some((f) => f.destination_hash === destinationHash);
    }

    function favouriteDisplayName(favourite) {
        if (!favourite) {
            return "";
        }
        const hash = favourite.destination_hash;
        const cached = hash ? props.nodes?.[hash] : null;
        const cachedName = cached?.custom_display_name || cached?.display_name || "";
        if (cachedName && !isUnknownNodeDisplayName(cachedName, t("nomadnet.unknown_node"))) {
            return cachedName;
        }
        const favouriteName = favourite.custom_display_name || favourite.display_name || "";
        if (favouriteName && !isUnknownNodeDisplayName(favouriteName, t("nomadnet.unknown_node"))) {
            return favouriteName;
        }
        return favouriteName || t("nomadnet.unknown_node");
    }

    function addFavouriteFromContext() {
        const node = announceContextMenu.value.node;
        if (!node) {
            closeContextMenus();
            return;
        }
        closeContextMenus();
        emit("add-favourite", node);
    }

    async function blockAnnounceFromContext() {
        const node = announceContextMenu.value.node;
        if (!node) {
            closeContextMenus();
            return;
        }
        closeContextMenus();
        await onBlockNode(node);
    }

    async function unblockAnnounceFromContext() {
        const node = announceContextMenu.value.node;
        if (!node) {
            closeContextMenus();
            return;
        }
        closeContextMenus();
        await onUnblockNode(node.identity_hash);
    }

    async function onBlockNode(node) {
        if (!(await DialogUtils.confirm(t("nomadnet.block_node_confirm", { name: node.display_name })))) {
            return;
        }

        try {
            await window.api.post(apiPath("/blocked-destinations"), {
                destination_hash: node.identity_hash,
            });
            GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
            DialogUtils.alert(t("nomadnet.node_blocked_successfully"));
        } catch (e) {
            DialogUtils.alert(t("nomadnet.failed_to_block_node"));
            console.log(e);
        }
    }

    async function onUnblockNode(identityHash) {
        try {
            await window.api.delete(apiPath(`/blocked-destinations/${identityHash}`));
            GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
            DialogUtils.alert(t("nomadnet.banishment_lifted"));
        } catch (e) {
            DialogUtils.alert(t("nomadnet.failed_lift_banishment"));
            console.log(e);
        }
    }

    function onNodeClick(node) {
        if (isBlocked(node.identity_hash || node.destination_hash)) {
            return;
        }
        emit("node-click", node);
    }

    function onFavouriteClick(favourite) {
        if (isBlocked(favourite.destination_hash)) {
            return;
        }
        onNodeClick(favourite);
    }

    function onRenameFavourite(favourite) {
        emit("rename-favourite", favourite);
    }

    function onRemoveFavourite(favourite) {
        emit("remove-favourite", favourite);
    }

    function onFavouriteDragStart(event, favourite, sectionId) {
        let hashes;
        if (
            favouritesSelectionMode.value &&
            selectedFavouriteHashes.value.includes(favourite.destination_hash) &&
            selectedFavouriteHashes.value.length > 1
        ) {
            hashes = [...selectedFavouriteHashes.value];
        } else {
            hashes = [favourite.destination_hash];
        }
        try {
            if (event?.dataTransfer) {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", favourite.destination_hash);
                if (hashes.length > 1) {
                    event.dataTransfer.setData("application/x-meshchat-nomad-favs", JSON.stringify(hashes));
                }
            }
        } catch {
            // ignore for browsers that prevent setting drag meta
        }
        draggingFavouriteHashes.value = hashes;
        draggingFavouriteHash.value = favourite.destination_hash;
        draggingFavouriteSectionId.value = sectionId;
    }

    function onFavouriteDragOver(event) {
        if (event?.dataTransfer) {
            event.dataTransfer.dropEffect = "move";
        }
    }

    function onFavouriteDrop(event, targetSectionId, targetFavourite) {
        const hashes =
            draggingFavouriteHashes.value.length > 0
                ? [...draggingFavouriteHashes.value]
                : draggingFavouriteHash.value
                  ? [draggingFavouriteHash.value]
                  : [];
        if (!hashes.length) {
            return;
        }
        if (hashes.includes(targetFavourite.destination_hash)) {
            return;
        }
        moveFavouritesToSection(hashes, targetSectionId, targetFavourite.destination_hash);
    }

    function onFavouriteDragEnd() {
        draggingFavouriteHash.value = null;
        draggingFavouriteHashes.value = [];
        draggingFavouriteSectionId.value = null;
        dragOverSectionId.value = null;
    }

    function onSectionDragOver(sectionId) {
        dragOverSectionId.value = sectionId;
    }

    function onSectionDragLeave() {
        dragOverSectionId.value = null;
    }

    function onDropOnSection(sectionId) {
        const hashes =
            draggingFavouriteHashes.value.length > 0
                ? [...draggingFavouriteHashes.value]
                : draggingFavouriteHash.value
                  ? [draggingFavouriteHash.value]
                  : [];
        if (!hashes.length) {
            return;
        }
        moveFavouritesToSection(hashes, sectionId);
    }

    function onSectionDragStart(sectionId) {
        draggingSectionId.value = sectionId;
    }

    function onSectionReorderDragOver(sectionId) {
        if (!draggingSectionId.value || draggingSectionId.value === sectionId) {
            return;
        }
        draggingSectionOverId.value = sectionId;
    }

    function onSectionDrop(targetSectionId) {
        if (!draggingSectionId.value || draggingSectionId.value === targetSectionId) {
            onSectionDragEnd();
            return;
        }
        const currentOrder = [...sectionOrder.value];
        const fromIndex = currentOrder.indexOf(draggingSectionId.value);
        const toIndex = currentOrder.indexOf(targetSectionId);
        if (fromIndex === -1 || toIndex === -1) {
            onSectionDragEnd();
            return;
        }
        currentOrder.splice(fromIndex, 1);
        currentOrder.splice(toIndex, 0, draggingSectionId.value);
        sectionOrder.value = currentOrder;
        persistFavouriteLayout();
        onSectionDragEnd();
    }

    function onSectionDragEnd() {
        draggingSectionId.value = null;
        draggingSectionOverId.value = null;
    }

    function openFavouriteContextMenu(event, favourite, sectionId) {
        if (event && event.type === "contextmenu") {
            if (!shouldOpenCustomContextMenu(event)) {
                return;
            }
            if (typeof event.preventDefault === "function") {
                event.preventDefault();
            }
        }
        favouriteContextMenu.value = {
            show: true,
            justOpened: true,
            x: event.clientX,
            y: event.clientY,
            targetHash: favourite.destination_hash,
            targetSectionId: sectionId,
        };
        sectionContextMenu.value.show = false;
        setTimeout(() => {
            favouriteContextMenu.value.justOpened = false;
        }, 50);
    }

    function openSectionContextMenu(event, section) {
        if (!shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        sectionContextMenu.value = {
            show: true,
            x: event.pageX || event.clientX,
            y: event.pageY || event.clientY,
            sectionId: section.id,
        };
        favouriteContextMenu.value.show = false;
    }

    async function exportSectionFavouritesFromContext() {
        const sid = sectionContextMenu.value.sectionId;
        if (!sid) {
            closeContextMenus();
            return;
        }
        const section = sections.value.find((s) => s.id === sid);
        closeContextMenus();
        if (!section) {
            return;
        }
        const hashes = favouritesBySection.value[sid] || [];
        const payload = {
            format: "meshchatx/nomadnet_favourites_section/v1",
            exported_at: new Date().toISOString(),
            section: {
                id: section.id,
                name: section.name,
                collapsed: section.collapsed === true,
            },
            destination_hashes: hashes.filter((h) => typeof h === "string"),
        };
        const slug = (section.name || "section")
            .replace(/[^a-z0-9]+/gi, "_")
            .replace(/^_|_$/g, "")
            .slice(0, 48);
        const namePart = slug || "section";
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        try {
            await DownloadUtils.downloadFile(`nomadnet_favourites_section_${namePart}.json`, blob);
            ToastUtils.success(t("nomadnet.section_favourites_exported"));
        } catch {
            ToastUtils.error(t("nomadnet.section_favourites_export_failed"));
        }
    }

    function closeContextMenus() {
        favouriteContextMenu.value.show = false;
        sectionContextMenu.value.show = false;
        announceContextMenu.value.show = false;
        favouriteBulkMoveMenuOpen.value = false;
    }

    function openAnnounceContextMenu(event, node) {
        if (!shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        announceContextMenu.value = {
            show: true,
            justOpened: true,
            x: event.clientX,
            y: event.clientY,
            node,
        };
        favouriteContextMenu.value.show = false;
        sectionContextMenu.value.show = false;
        setTimeout(() => {
            announceContextMenu.value.justOpened = false;
        }, 50);
    }

    function getFavouriteByHash(hash) {
        return props.favourites.find((fav) => fav.destination_hash === hash);
    }

    function renameFavouriteFromContext() {
        const favourite = getFavouriteByHash(favouriteContextMenu.value.targetHash);
        if (!favourite) {
            closeContextMenus();
            return;
        }
        closeContextMenus();
        onRenameFavourite(favourite);
    }

    function toggleIdentifyOnConnectFromContext() {
        const hash = favouriteContextMenu.value.targetHash;
        closeContextMenus();
        if (!hash) {
            return;
        }
        emit("toggle-identify-on-connect", hash);
    }

    function removeFavouriteFromContext() {
        const favourite = getFavouriteByHash(favouriteContextMenu.value.targetHash);
        if (!favourite) {
            closeContextMenus();
            return;
        }
        closeContextMenus();
        onRemoveFavourite(favourite);
    }

    async function banishFavouriteFromContext() {
        const favourite = getFavouriteByHash(favouriteContextMenu.value.targetHash);
        if (!favourite) {
            closeContextMenus();
            return;
        }
        closeContextMenus();
        if (
            !(await DialogUtils.confirm(
                t("nomadnet.block_node_confirm", {
                    name: favourite.display_name || favourite.custom_display_name,
                })
            ))
        ) {
            return;
        }
        try {
            await window.api.post(apiPath("/blocked-destinations"), {
                destination_hash: favourite.destination_hash,
            });
            GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
            DialogUtils.alert(t("nomadnet.node_blocked_successfully"));
        } catch (e) {
            DialogUtils.alert(t("nomadnet.failed_to_block_node"));
            console.error(e);
        }
    }

    async function unblockFavouriteFromContext() {
        const hash = favouriteContextMenu.value.targetHash;
        if (!hash) {
            closeContextMenus();
            return;
        }
        closeContextMenus();
        try {
            await window.api.delete(apiPath(`/blocked-destinations/${hash}`));
            GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
            DialogUtils.alert(t("nomadnet.banishment_lifted"));
        } catch (e) {
            DialogUtils.alert(t("nomadnet.failed_lift_banishment"));
            console.error(e);
        }
    }

    function moveContextFavouriteToSection(sectionId) {
        if (!favouriteContextMenu.value.targetHash) {
            return;
        }
        moveFavouriteToSection(favouriteContextMenu.value.targetHash, sectionId);
        closeContextMenus();
    }

    async function renameSectionFromContext() {
        const section = sections.value.find((sec) => sec.id === sectionContextMenu.value.sectionId);
        if (!section) {
            closeContextMenus();
            return;
        }
        const name = await DialogUtils.prompt(t("nomadnet.rename_section"), section.name);
        if (!name || name === section.name) {
            closeContextMenus();
            return;
        }
        sections.value = sections.value.map((sec) => (sec.id === section.id ? { ...sec, name } : sec));
        persistFavouriteLayout();
        closeContextMenus();
    }

    async function removeSectionFromContext() {
        const sectionId = sectionContextMenu.value.sectionId;
        if (!sectionId || sectionId === defaultSectionId.value) {
            closeContextMenus();
            return;
        }
        const confirmed = await DialogUtils.confirm(t("nomadnet.delete_section_confirm"));
        if (!confirmed) {
            closeContextMenus();
            return;
        }
        const retainedSections = sections.value.filter((section) => section.id !== sectionId);
        const migrated = favouritesBySection.value[sectionId] || [];
        const nextMap = { ...favouritesBySection.value };
        delete nextMap[sectionId];
        nextMap[defaultSectionId.value] = [...(nextMap[defaultSectionId.value] || []), ...migrated];
        sections.value = retainedSections;
        sectionOrder.value = sectionOrder.value.filter((id) => id !== sectionId);
        favouritesBySection.value = nextMap;
        persistFavouriteLayout();
        closeContextMenus();
    }

    function copyToClipboard(text, label) {
        if (!text) return;
        navigator.clipboard.writeText(text);
        ToastUtils.success(`${label} copied to clipboard`);
    }

    function submitMobileUrl() {
        const url = mobileUrlInput.value.trim();
        if (!url) {
            return;
        }
        mobileUrlInput.value = "";
        emit("navigate-url", url);
    }

    function onNodesSearchInput(event) {
        emit("nodes-search-changed", event.target.value);
    }

    function onNodesScroll(event) {
        const element = event.target;
        // if scrolled near bottom (within 200px)
        if (element.scrollHeight - element.scrollTop - element.clientHeight < 200) {
            if (props.hasMoreNodes && !props.isLoadingMoreNodes) {
                emit("load-more-nodes");
            }
        }
    }

    watch(
        () => props.favourites,
        () => {
            ensureFavouriteLayout();
        },
        { deep: true }
    );

    watch(tab, (newTab) => {
        setNomadSidebarTab(newTab);
        exitFavouritesSelectionMode();
        exitAnnouncesSelectionMode();
        favouriteBulkMoveMenuOpen.value = false;
    });

    onMounted(() => {
        smUpMql = window.matchMedia("(min-width: 640px)");
        smUpResize = () => {
            smUp.value = smUpMql.matches;
        };
        smUpResize();
        smUpMql.addEventListener("change", smUpResize);
    });

    onUnmounted(() => {
        if (smUpMql && smUpResize) {
            smUpMql.removeEventListener("change", smUpResize);
        }
    });

    const formatTimeAgoForI18n = (datetimeString) => Utils.formatTimeAgoForI18n(datetimeString);
    const formatDestinationHash = (destinationHash) => Utils.formatDestinationHash(destinationHash);

    return {
        instance,
        globalT,
        t,
        configStore,
        tab,
        announcesSort,
        mobileUrlInput,
        favouritesSelectionMode,
        announcesSelectionMode,
        selectedFavouriteHashes,
        selectedAnnounceHashes,
        favouriteBulkMoveMenuOpen,
        favouriteContextMenu,
        sectionContextMenu,
        announceContextMenu,
        smUp,
        smUpMql,
        smUpResize,
        sectionInputRefs,
        setSectionInputRef,
        effectiveCollapsed,
        favouriteContextIdentifiesOnConnect,
        sidebarRootClass,
        blockedDestinations,
        nodeUpdatedAtTs,
        nodeCreatedAtTs,
        nodesOrderedByLatestAnnounce,
        nodesOrderedByAnnounceSort,
        searchedNodes,
        collapsedAnnounceNodesPreview,
        flatVisibleAnnounceDestinationHashes,
        allVisibleFavouritesSelected,
        allVisibleAnnouncesSelected,
        toggleFavouritesSelectionMode,
        toggleAnnouncesSelectionMode,
        onAnnouncesSortChange,
        exitFavouritesSelectionMode,
        exitAnnouncesSelectionMode,
        toggleSelectFavourite,
        toggleSelectAnnounce,
        toggleSelectAllVisibleFavourites,
        toggleSelectAllVisibleAnnounces,
        onFavouriteRowActivate,
        onAnnounceRowActivate,
        closeFavouriteBulkMoveMenu,
        bulkMoveSelectedFavouritesToSection,
        bulkRemoveSelectedFavourites,
        bulkBanishSelectedAnnounces,
        bulkAddSelectedAnnouncesToFavourites,
        startEditingSection,
        isBlocked,
        isFavourite,
        favouriteDisplayName,
        addFavouriteFromContext,
        blockAnnounceFromContext,
        unblockAnnounceFromContext,
        onBlockNode,
        onUnblockNode,
        onNodeClick,
        onFavouriteClick,
        onRenameFavourite,
        onRemoveFavourite,
        onFavouriteDragStart,
        onFavouriteDragOver,
        onFavouriteDrop,
        onFavouriteDragEnd,
        onSectionDragOver,
        onSectionDragLeave,
        onDropOnSection,
        onSectionDragStart,
        onSectionReorderDragOver,
        onSectionDrop,
        onSectionDragEnd,
        openFavouriteContextMenu,
        openSectionContextMenu,
        exportSectionFavouritesFromContext,
        closeContextMenus,
        openAnnounceContextMenu,
        getFavouriteByHash,
        renameFavouriteFromContext,
        toggleIdentifyOnConnectFromContext,
        removeFavouriteFromContext,
        banishFavouriteFromContext,
        unblockFavouriteFromContext,
        moveContextFavouriteToSection,
        renameSectionFromContext,
        removeSectionFromContext,
        copyToClipboard,
        submitMobileUrl,
        onNodesSearchInput,
        onNodesScroll,
        formatTimeAgoForI18n,
        formatDestinationHash,
        favouritesSearchTerm,
        defaultSectionId,
        sections,
        sectionOrder,
        favouritesBySection,
        editingSectionId,
        editingSectionName,
        draggingFavouriteHash,
        draggingFavouriteHashes,
        draggingFavouriteSectionId,
        dragOverSectionId,
        draggingSectionId,
        draggingSectionOverId,
        orderedSections,
        sectionsWithFavourites,
        favouritesSearchNoResults,
        collapsedFavouritePreview,
        flatVisibleFavouriteDestinationHashes,
        persistFavouriteLayout,
        ensureFavouriteLayout,
        moveFavouriteToSection,
        moveFavouritesToSection,
        isFavouriteRowDragging,
        toggleSectionCollapse,
        createSection,
        saveSectionName,
        cancelEditingSection,
    };
}
