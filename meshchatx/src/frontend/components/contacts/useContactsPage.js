// SPDX-License-Identifier: 0BSD

import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import QRCode from "qrcode";
import Utils from "../../js/Utils";
import WebSocketConnection from "../../js/WebSocketConnection";
import ToastUtils from "../../js/ToastUtils";
import DownloadUtils from "../../js/DownloadUtils";
import DialogUtils from "../../js/DialogUtils";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import GlobalEmitter from "../../js/GlobalEmitter";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import * as announcesApi from "../../js/api/announces.js";
import * as telephoneApi from "../../js/api/telephone.js";
import { isCameraSupported } from "../../js/qrScannerUtils";
import { MIN_VIRTUAL_SIDEBAR_ITEMS } from "../../js/sidebarListVirtual.js";

export function useContactsPage() {
    const setupInstance = getCurrentInstance();
    let injectedRouter = null;
    try {
        injectedRouter = useRouter();
    } catch {
        // unit tests may provide $router mocks instead
    }
    const t = useTranslateUi();

    function resolveRouter() {
        return setupInstance?.proxy?.$router ?? injectedRouter;
    }

    const contacts = ref([]);
    const contactsSearch = ref("");
    const isLoading = ref(false);
    const isLoadingMore = ref(false);
    const contactsPageSize = ref(30);
    const contactsOffset = ref(0);
    const totalContactsCount = ref(0);
    const config = ref(null);
    const myIdentityUri = ref(null);
    const myQrDataUrl = ref(null);
    const isMyIdentityDialogOpen = ref(false);
    const isAddDialogOpen = ref(false);
    const isSubmitting = ref(false);
    const newContactName = ref("");
    const newContactInput = ref("");
    const isScannerDialogOpen = ref(false);
    const pendingLxmaImport = ref(false);
    const contextMenu = ref({
        visible: false,
        x: 0,
        y: 0,
        contact: null,
    });
    const isImportDialogOpen = ref(false);
    const importError = ref(null);
    const importFileInput = ref(null);
    let searchDebounceTimeout = null;
    let lxmaImportTimeout = null;
    let contactsLoadSeq = 0;
    let configLoadSeq = 0;
    let isUnmounted = false;

    const cameraSupported = computed(() => {
        return isCameraSupported();
    });

    const hasMoreContacts = computed(() => {
        return contacts.value.length < totalContactsCount.value;
    });

    const mergedContacts = computed(() => {
        const map = new Map();
        for (const c of contacts.value) {
            if (!c || typeof c !== "object") {
                continue;
            }
            const key = c.name?.toLowerCase() || "";
            if (!map.has(key)) {
                map.set(key, { ...c });
            } else {
                const existing = map.get(key);
                // Merge fields so both LXMF and LXST addresses are visible
                existing.lxmf_address = existing.lxmf_address || c.lxmf_address;
                existing.lxst_address = existing.lxst_address || c.lxst_address;
                existing.remote_destination_hash = existing.remote_destination_hash || c.remote_destination_hash;
                existing.remote_telephony_hash = existing.remote_telephony_hash || c.remote_telephony_hash;
                existing.remote_identity_hash = existing.remote_identity_hash || c.remote_identity_hash;
            }
        }
        return Array.from(map.values());
    });

    async function onIdentitySwitched() {
        // Contacts, the share URI, and its QR all belong to the old
        // identity. Drop them before the new identity's data lands.
        contactsLoadSeq += 1;
        configLoadSeq += 1;
        if (searchDebounceTimeout) {
            clearTimeout(searchDebounceTimeout);
            searchDebounceTimeout = null;
        }
        if (lxmaImportTimeout) {
            clearTimeout(lxmaImportTimeout);
            lxmaImportTimeout = null;
        }
        pendingLxmaImport.value = false;
        isSubmitting.value = false;
        contacts.value = [];
        totalContactsCount.value = 0;
        contactsOffset.value = 0;
        myQrDataUrl.value = null;
        myIdentityUri.value = null;
        closeContextMenu();
        await getConfig();
        if (!isUnmounted) {
            await getContacts();
        }
    }

    async function getConfig() {
        const seq = ++configLoadSeq;
        try {
            const response = await window.api.get(apiPath("/config"));
            if (isUnmounted || seq !== configLoadSeq) {
                return;
            }
            config.value = response?.data?.config || null;
            const uri = buildMyIdentityUri();
            myIdentityUri.value = uri;
            if (uri) {
                const dataUrl = await QRCode.toDataURL(uri, { margin: 1, scale: 6 });
                if (isUnmounted || seq !== configLoadSeq) {
                    return;
                }
                myQrDataUrl.value = dataUrl;
            } else {
                myQrDataUrl.value = null;
            }
        } catch (e) {
            console.log(e);
        }
    }

    function buildMyIdentityUri() {
        if (!config.value?.lxmf_address_hash) return null;
        if (config.value?.identity_public_key) {
            return `lxma://${config.value.lxmf_address_hash}:${config.value.identity_public_key}`;
        }
        // Bare hash: lxma:// and lxmf:// are not universally parsed;
        // every LXMF client accepts the 32-hex form.
        return config.value.lxmf_address_hash;
    }

    async function getContacts(append = false) {
        const seq = ++contactsLoadSeq;
        if (append) {
            isLoadingMore.value = true;
        } else {
            isLoading.value = true;
            contactsOffset.value = 0;
        }
        try {
            const response = await telephoneApi.listContacts({
                params: {
                    search: contactsSearch.value || undefined,
                    limit: contactsPageSize.value,
                    offset: contactsOffset.value,
                },
            });
            if (isUnmounted || seq !== contactsLoadSeq) {
                return;
            }
            const list = Array.isArray(response?.data?.contacts)
                ? response.data.contacts
                : Array.isArray(response?.data)
                  ? response.data
                  : [];
            totalContactsCount.value = response?.data?.total_count ?? list.length;
            if (append) {
                contacts.value = [...contacts.value, ...list];
            } else {
                contacts.value = list;
            }
            contactsOffset.value += list.length;
        } catch (e) {
            if (isUnmounted || seq !== contactsLoadSeq) {
                return;
            }
            console.log(e);
            ToastUtils.error(t("contacts.failed_load_contacts"));
        } finally {
            if (!isUnmounted && seq === contactsLoadSeq) {
                isLoading.value = false;
                isLoadingMore.value = false;
            }
        }
    }

    function loadMoreContacts() {
        if (isLoadingMore.value || !hasMoreContacts.value) return;
        getContacts(true);
    }

    function onContactsSearchInput() {
        if (searchDebounceTimeout) clearTimeout(searchDebounceTimeout);
        searchDebounceTimeout = setTimeout(() => {
            getContacts();
        }, 250);
    }

    function openAddDialog() {
        newContactName.value = "";
        newContactInput.value = "";
        pendingLxmaImport.value = false;
        isAddDialogOpen.value = true;
    }

    function openImportDialog() {
        importError.value = null;
        isImportDialogOpen.value = true;
    }

    function closeImportDialog() {
        isImportDialogOpen.value = false;
        importError.value = null;
    }

    function onImportFileChange(event) {
        const file = event.target.files?.[0];
        if (!file) return;
        importError.value = null;
        const reader = new FileReader();
        reader.onload = (e) => {
            if (isUnmounted) {
                return;
            }
            try {
                const json = JSON.parse(e.target?.result || "{}");
                const contacts = json.contacts ?? (Array.isArray(json) ? json : []);
                if (!Array.isArray(contacts) || contacts.length === 0) {
                    importError.value = t("contacts.import_failed");
                    return;
                }
                importContacts(contacts);
            } catch {
                importError.value = t("contacts.import_failed");
            }
        };
        reader.onerror = () => {
            if (isUnmounted) {
                return;
            }
            importError.value = t("contacts.import_failed");
        };
        reader.readAsText(file);
        event.target.value = "";
    }

    async function importContacts(contacts) {
        try {
            const response = await window.api.post(apiPath("/telephone/contacts/import"), {
                contacts,
            });
            if (isUnmounted) {
                return;
            }
            const added = response.data?.added ?? 0;
            ToastUtils.success(t("contacts.import_success", { added }));
            closeImportDialog();
            await getContacts();
        } catch (e) {
            if (isUnmounted) {
                return;
            }
            importError.value = e?.response?.data?.message || t("contacts.import_failed");
        }
    }

    async function exportContacts() {
        try {
            const response = await window.api.get(apiPath("/telephone/contacts/export"));
            const contacts = Array.isArray(response.data?.contacts) ? response.data.contacts : [];
            const blob = new Blob([JSON.stringify({ contacts }, null, 2)], {
                type: "application/json",
            });
            await DownloadUtils.downloadFile("contacts_export.json", blob);
            ToastUtils.success(t("contacts.export_success"));
        } catch (e) {
            ToastUtils.error(e?.response?.data?.message || t("contacts.export_failed"));
        }
    }

    function closeAddDialog() {
        isAddDialogOpen.value = false;
        pendingLxmaImport.value = false;
        if (lxmaImportTimeout) {
            clearTimeout(lxmaImportTimeout);
            lxmaImportTimeout = null;
        }
    }

    function openMyIdentityDialog() {
        isMyIdentityDialogOpen.value = true;
    }

    function closeMyIdentityDialog() {
        isMyIdentityDialogOpen.value = false;
    }

    function parseLxmaUri(input) {
        const normalized = input.trim();
        const match = normalized.match(/^lxma:\/\/([0-9a-f]{32}):([0-9a-f]{64}|[0-9a-f]{128})$/i);
        if (!match) return null;
        return {
            destinationHash: match[1].toLowerCase(),
            publicKeyHex: match[2].toLowerCase(),
            normalizedUri: `lxma://${match[1].toLowerCase()}:${match[2].toLowerCase()}`,
        };
    }

    function extractDestinationHash(input) {
        const raw = input.trim().toLowerCase();
        if (/^[0-9a-f]{32}$/.test(raw)) return raw;
        const lxmfMatch = raw.match(/^lxmf:\/\/([0-9a-f]{32})$/);
        if (lxmfMatch) return lxmfMatch[1];
        const lxmMatch = raw.match(/^lxm:\/\/([0-9a-f]{32})$/);
        if (lxmMatch) return lxmMatch[1];
        return null;
    }

    async function submitAddContact() {
        if (!newContactInput.value || isSubmitting.value || pendingLxmaImport.value) return;
        isSubmitting.value = true;
        try {
            const lxmaData = parseLxmaUri(newContactInput.value);
            if (lxmaData) {
                const sent = WebSocketConnection.send(
                    JSON.stringify({
                        type: "lxm.ingest_uri",
                        uri: lxmaData.normalizedUri,
                    })
                );
                if (!sent) {
                    isSubmitting.value = false;
                    ToastUtils.error(t("contacts.failed_add_contact"));
                    return;
                }
                pendingLxmaImport.value = true;
                ToastUtils.info(t("contacts.importing_lxma"));
                // No result arrives when the request is dropped, so bound
                // the wait instead of leaving the submit button spinning.
                clearTimeout(lxmaImportTimeout);
                lxmaImportTimeout = setTimeout(() => {
                    lxmaImportTimeout = null;
                    if (isUnmounted) {
                        return;
                    }
                    if (pendingLxmaImport.value) {
                        pendingLxmaImport.value = false;
                        isSubmitting.value = false;
                    }
                }, 30000);
                return;
            }

            const destinationHash = extractDestinationHash(newContactInput.value);
            if (!destinationHash) {
                ToastUtils.error(t("contacts.invalid_contact_input"));
                return;
            }

            const existing = await window.api.get(apiPath(`/telephone/contacts/check/${destinationHash}`));
            if (isUnmounted) {
                return;
            }
            if (existing.data?.is_contact || existing.data?.contact?.id) {
                ToastUtils.info(t("contacts.contact_already_exists"));
                return;
            }

            await window.api.post(apiPath("/telephone/contacts"), {
                name: newContactName.value?.trim() || `Contact ${destinationHash.slice(0, 8)}`,
                lxmf_address: destinationHash,
            });
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("contacts.contact_added"));
            closeAddDialog();
            await getContacts();
        } catch (e) {
            if (isUnmounted) {
                return;
            }
            ToastUtils.error(e.response?.data?.message || t("contacts.failed_add_contact"));
        } finally {
            if (!isUnmounted && !pendingLxmaImport.value) {
                isSubmitting.value = false;
            }
        }
    }

    async function onLxmIngestUriResult(json) {
        if (isUnmounted || !pendingLxmaImport.value) {
            return;
        }
        if (!json || typeof json !== "object") {
            pendingLxmaImport.value = false;
            isSubmitting.value = false;
            clearTimeout(lxmaImportTimeout);
            lxmaImportTimeout = null;
            return;
        }
        pendingLxmaImport.value = false;
        isSubmitting.value = false;
        clearTimeout(lxmaImportTimeout);
        if (json.status === "success" && json.ingest_type === "lxma_contact") {
            ToastUtils.success(json.message || t("contacts.contact_added"));
            closeAddDialog();
            await getContacts();
        } else if (json.status === "error") {
            ToastUtils.error(json.message || t("contacts.failed_add_contact"));
        }
    }

    async function removeContact(contact) {
        closeContextMenu();
        if (!contact?.id) return;
        const duplicates = contacts.value.filter((c) => c.name === contact.name && c.id !== contact.id);
        const confirmMsg =
            duplicates.length > 0
                ? t("contacts.remove_duplicates_confirm", {
                      count: duplicates.length,
                      name: contact.name,
                  })
                : t("contacts.remove_contact_confirm");
        if (!(await DialogUtils.confirm(confirmMsg))) return;
        try {
            const ids = [contact.id, ...duplicates.map((c) => c.id)];
            for (const id of ids) {
                await window.api.delete(apiPath(`/telephone/contacts/${id}`));
            }
            ToastUtils.success(t("contacts.contact_removed"));
            await getContacts();
        } catch {
            ToastUtils.error(t("contacts.failed_remove_contact"));
        }
    }

    async function editContactName(contact) {
        closeContextMenu();
        if (!contact?.id) return;
        const entered = await DialogUtils.prompt(t("contacts.enter_contact_name"), contact.name);
        if (entered == null) return;
        const name = String(entered).trim();
        if (!name || name === contact.name) return;
        try {
            const duplicates = contacts.value.filter((c) => c.name === contact.name && c.id !== contact.id);
            const ids = [contact.id, ...duplicates.map((c) => c.id)];
            for (const id of ids) {
                await window.api.patch(apiPath(`/telephone/contacts/${id}`), { name });
            }
            const allContacts = [contact, ...duplicates];
            for (const c of allContacts) {
                const destHash = c.remote_destination_hash || c.lxmf_address || c.remote_identity_hash;
                if (destHash) {
                    await window.api.post(apiPath(`/destination/${destHash}/custom-display-name/update`), {
                        display_name: name,
                    });
                }
            }
            ToastUtils.success(t("contacts.contact_updated"));
            await getContacts();
        } catch {
            ToastUtils.error(t("contacts.failed_update_contact"));
        }
    }

    function openConversation(contact) {
        closeContextMenu();
        const hash = contact.remote_destination_hash || contact.lxmf_address || contact.remote_identity_hash;
        if (!hash) return;
        resolveRouter()?.push?.({ name: "messages", params: { destinationHash: hash } });
    }

    function callContact(contact) {
        closeContextMenu();
        const hash = contact.remote_telephony_hash || contact.remote_destination_hash || contact.remote_identity_hash;
        if (!hash) return;
        resolveRouter()?.push?.({ name: "call", query: { destination_hash: hash, tab: "phone" } });
    }

    function openContextMenu(event, contact) {
        if (event && event.type === "contextmenu") {
            if (!shouldOpenCustomContextMenu(event)) {
                return;
            }
            if (typeof event.preventDefault === "function") {
                event.preventDefault();
            }
        }
        contextMenu.value.visible = true;
        contextMenu.value.contact = contact;
        contextMenu.value.x = event.clientX;
        contextMenu.value.y = event.clientY;
    }

    function closeContextMenu() {
        contextMenu.value.visible = false;
        contextMenu.value.contact = null;
    }

    async function fetchContactLxmaUri(contact) {
        const destinationHash = (contact?.lxmf_address || contact?.remote_identity_hash || "").toLowerCase();
        if (!/^[0-9a-f]{32}$/.test(destinationHash)) return null;
        try {
            const response = await announcesApi.listAnnounces({
                params: {
                    destination_hash: destinationHash,
                    limit: 1,
                },
            });
            const announce = response.data?.announces?.[0];
            const publicKeyBase64 = announce?.identity_public_key;
            if (!publicKeyBase64) return null;
            let binary;
            try {
                binary = atob(publicKeyBase64);
            } catch {
                return null;
            }
            const publicKeyHex = Array.from(binary)
                .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
                .join("");
            if (publicKeyHex.length !== 64 && publicKeyHex.length !== 128) return null;
            return `lxma://${destinationHash}:${publicKeyHex}`;
        } catch {
            return null;
        }
    }

    async function copyContactUri(contact) {
        closeContextMenu();
        const lxmaUri = await fetchContactLxmaUri(contact);
        if (lxmaUri) {
            await copyToClipboard(lxmaUri, t("contacts.contact_uri_copied"));
            return;
        }

        const destinationHash = contact?.lxmf_address || contact?.remote_identity_hash;
        if (destinationHash) {
            // Bare hash for maximum client compatibility. lxmf:// is not
            // accepted by every LXMF client.
            await copyToClipboard(destinationHash, t("contacts.contact_uri_copied"));
        } else {
            ToastUtils.error(t("contacts.failed_build_contact_uri"));
        }
    }

    function formatContactHash(hash) {
        return Utils.formatDestinationHash(hash);
    }

    async function copyContactHash(hash) {
        if (!hash) {
            return;
        }
        await copyToClipboard(hash, t("common.copied"));
    }

    async function shareContact(contact) {
        closeContextMenu();
        const lxmaUri = await fetchContactLxmaUri(contact);
        const destinationHash = contact?.lxmf_address || contact?.remote_identity_hash;
        // Bare hash fallback: lxmf:// is not accepted by every LXMF
        // client, while the 32-hex form is.
        const fallback = destinationHash || null;
        const uri = lxmaUri || fallback;
        if (!uri) {
            ToastUtils.error(t("contacts.failed_build_contact_uri"));
            return;
        }
        await shareUri(uri);
    }

    async function shareUri(uri) {
        try {
            if (navigator.share) {
                await navigator.share({
                    title: t("contacts.share"),
                    text: uri,
                });
                return;
            }
        } catch {
            // ignore and fallback to clipboard
        }
        await copyToClipboard(uri, t("contacts.contact_uri_copied"));
    }

    async function copyToClipboard(value, successMessage) {
        try {
            await navigator.clipboard.writeText(value);
            ToastUtils.success(successMessage || t("common.copied"));
        } catch {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }

    async function pasteFromClipboard() {
        try {
            newContactInput.value = await navigator.clipboard.readText();
        } catch {
            ToastUtils.error(t("messages.failed_read_clipboard"));
        }
    }

    function openScannerDialog() {
        isScannerDialogOpen.value = true;
    }

    function onScannerQrScanned(qr) {
        newContactInput.value = qr;
        isScannerDialogOpen.value = false;
        ToastUtils.success(t("contacts.qr_scanned"));
    }

    onBeforeUnmount(() => {
        isUnmounted = true;
        contactsLoadSeq += 1;
        configLoadSeq += 1;
        offWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, onLxmIngestUriResult);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        clearTimeout(lxmaImportTimeout);
        lxmaImportTimeout = null;
        if (searchDebounceTimeout) {
            clearTimeout(searchDebounceTimeout);
            searchDebounceTimeout = null;
        }
    });

    onMounted(async () => {
        isUnmounted = false;
        onWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, onLxmIngestUriResult);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        await getConfig();
        if (!isUnmounted) {
            await getContacts();
        }
    });

    return {
        resolveRouter,
        onIdentitySwitched,
        getConfig,
        buildMyIdentityUri,
        getContacts,
        loadMoreContacts,
        onContactsSearchInput,
        openAddDialog,
        openImportDialog,
        closeImportDialog,
        onImportFileChange,
        importContacts,
        exportContacts,
        closeAddDialog,
        openMyIdentityDialog,
        closeMyIdentityDialog,
        parseLxmaUri,
        extractDestinationHash,
        submitAddContact,
        onLxmIngestUriResult,
        removeContact,
        editContactName,
        openConversation,
        callContact,
        openContextMenu,
        closeContextMenu,
        fetchContactLxmaUri,
        copyContactUri,
        formatContactHash,
        copyContactHash,
        shareContact,
        shareUri,
        copyToClipboard,
        pasteFromClipboard,
        openScannerDialog,
        onScannerQrScanned,
        t,
        contacts,
        contactsSearch,
        isLoading,
        isLoadingMore,
        contactsPageSize,
        contactsOffset,
        totalContactsCount,
        config,
        myIdentityUri,
        myQrDataUrl,
        isMyIdentityDialogOpen,
        isAddDialogOpen,
        isSubmitting,
        newContactName,
        newContactInput,
        isScannerDialogOpen,
        pendingLxmaImport,
        contextMenu,
        isImportDialogOpen,
        importError,
        importFileInput,
        cameraSupported,
        hasMoreContacts,
        mergedContacts,
    };
}
