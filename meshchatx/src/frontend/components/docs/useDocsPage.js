// SPDX-License-Identifier: 0BSD

import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import { apiPath } from "../../js/constants";
import * as docsApi from "../../js/api/docs.js";
import * as meshchatxDocsApi from "../../js/api/meshchatxDocs.js";
import { bundledReticulumDocsUrl } from "../../js/reticulumDocsEntryUrl.js";
import { sanitizeTrustedHtml } from "../../js/sanitizeTrustedHtml.js";

export function useDocsPage() {
    const route = useRoute();
    const t = useTranslateUi();

    const meshchatxLogoUrl = ref("/assets/images/logo.png");
    const reticulumLogoUrl = ref("/assets/images/reticulum_logo_512.png");
    const status = ref({
        status: "idle",
        progress: 0,
        last_error: null,
        has_docs: false,
        has_meshchatx_docs: false,
        versions: [],
        current_version: null,
    });
    const showLanguages = ref(false);
    const showVersions = ref(false);
    const searchQuery = ref("");
    const searchResults = ref([]);
    const isSearching = ref(false);
    const activeTab = ref("meshchatx");
    const meshchatxDocs = ref([]);
    const docSections = ref([]);
    const docLanguages = ref([]);
    const defaultDocsLanguage = ref("en");
    const reticulumDocsLang = ref("en");
    const meshchatxDocsLang = ref("en");
    const docToc = ref([]);
    const meshchatxListError = ref(null);
    const docLoadError = ref(null);
    const manifestWarning = ref(null);
    const searchError = ref(null);
    const selectedDocPath = ref(null);
    const selectedDocContent = ref(null);
    const selectedReticulumPath = ref(null);
    const reticulumDocsCacheBust = ref(0);
    const languages = ref({
        en: "English",
        de: "Deutsch",
        es: "Español",
        jp: "日本語",
        nl: "Nederlands",
        pl: "Polski",
        "pt-br": "Português",
        tr: "Türkçe",
        uk: "Українська",
        "zh-cn": "简体中文",
    });
    const docsProse = ref(null);
    const docsFrame = ref(null);
    const docContentScroller = ref(null);
    let searchTimeout = null;
    let statusInterval = null;
    let statusInFlight = false;
    let docSelectSeq = 0;
    let docsListSeq = 0;
    let searchSeq = 0;
    let isUnmounted = false;

    const currentLang = computed(() => {
        return reticulumDocsLang.value;
    });

    const selectedDocTitle = computed(() => {
        for (const section of visibleDocSections.value || []) {
            for (const item of section.items || []) {
                if (item.path === selectedDocPath.value) {
                    return item.title;
                }
            }
        }
        return null;
    });

    const localDocsUrl = computed(() => {
        let path;
        if (selectedReticulumPath.value) {
            path = `/reticulum-docs/${selectedReticulumPath.value}`;
        } else {
            path = bundledReticulumDocsUrl(currentLang.value);
        }
        if (reticulumDocsCacheBust.value) {
            const sep = path.includes("?") ? "&" : "?";
            return `${path}${sep}v=${reticulumDocsCacheBust.value}`;
        }
        return path;
    });

    const allLanguages = computed(() => {
        return Object.entries(languages.value).map(([code, name]) => ({
            code,
            name,
        }));
    });

    const reticulumDocsQueryParam = computed(() => {
        return route?.query?.reticulum;
    });

    const visibleDocSections = computed(() => {
        const lang = meshchatxDocsLang.value;
        const fallback = defaultDocsLanguage.value || "en";
        return docSections.value
            .map((section) => ({
                ...section,
                items: (section.items || []).filter(
                    (item) => item.lang === lang || item.lang === fallback || lang === fallback
                ),
            }))
            .filter((section) => section.items.length > 0);
    });

    const firstDocPath = computed(() => {
        for (const section of visibleDocSections.value) {
            if (section.items?.length) {
                return section.items[0].path;
            }
        }
        return meshchatxDocs.value[0]?.path || null;
    });

    async function fetchStatus() {
        if (isUnmounted || statusInFlight) {
            return;
        }
        statusInFlight = true;
        try {
            const response = await window.api.get(apiPath("/docs/status"));
            if (isUnmounted) {
                return;
            }
            status.value = response?.data && typeof response.data === "object" ? response.data : status.value;
            if (!status.value || typeof status.value !== "object") {
                return;
            }

            if (!status.value.has_docs && status.value.has_meshchatx_docs && activeTab.value === "reticulum") {
                activeTab.value = "meshchatx";
            } else if (status.value.has_docs && !status.value.has_meshchatx_docs && activeTab.value === "meshchatx") {
                activeTab.value = "reticulum";
            }
        } catch (error) {
            console.error("Failed to fetch docs status:", error);
        } finally {
            statusInFlight = false;
        }
        if (!isUnmounted && reticulumDocsQueryParam.value) {
            applyDocumentationRouteQuery();
        }
    }

    function dismissError() {
        status.value = { ...status.value, last_error: null };
    }

    async function fetchMeshChatXDocs() {
        const seq = ++docsListSeq;
        meshchatxListError.value = null;
        manifestWarning.value = null;
        try {
            const response = await meshchatxDocsApi.getList({
                params: { lang: meshchatxDocsLang.value },
            });
            if (isUnmounted || seq !== docsListSeq) {
                return;
            }
            const data = response?.data;
            if (Array.isArray(data)) {
                meshchatxDocs.value = data;
                docSections.value = [];
                docLanguages.value = [{ code: "en", name: "English" }];
            } else if (data && typeof data === "object") {
                meshchatxDocs.value = Array.isArray(data.docs) ? data.docs : [];
                docSections.value = Array.isArray(data.sections) ? data.sections : [];
                docLanguages.value = Array.isArray(data.languages) ? data.languages : [{ code: "en", name: "English" }];
                defaultDocsLanguage.value = data.default_language || "en";
                if (data.manifest_error) {
                    manifestWarning.value = t("docs.manifest_warning");
                }
            } else {
                meshchatxDocs.value = [];
                docSections.value = [];
                docLanguages.value = [{ code: "en", name: "English" }];
            }
            if (!docLanguages.value.some((l) => l.code === meshchatxDocsLang.value)) {
                meshchatxDocsLang.value = defaultDocsLanguage.value || "en";
            }
            if (meshchatxDocs.value.length > 0 && !selectedDocPath.value) {
                const requested = route?.query?.doc;
                const start =
                    requested && meshchatxDocs.value.some((d) => d.path === requested) ? requested : firstDocPath.value;
                if (start) {
                    selectDoc(start);
                }
            }
        } catch (error) {
            if (isUnmounted || seq !== docsListSeq) {
                return;
            }
            console.error("Failed to fetch MeshChatX docs list:", error);
            meshchatxDocs.value = [];
            docSections.value = [];
            meshchatxListError.value = error.response?.data?.error || t("docs.load_list_failed");
        }
    }

    async function setMeshchatxDocsLang(langCode) {
        if (meshchatxDocsLang.value === langCode) {
            return;
        }
        meshchatxDocsLang.value = langCode;
        selectedDocPath.value = null;
        selectedDocContent.value = null;
        docToc.value = [];
        await fetchMeshChatXDocs();
    }

    async function selectDoc(path) {
        if (!path) {
            return;
        }
        const seq = ++docSelectSeq;
        selectedDocPath.value = path;
        docLoadError.value = null;
        try {
            const response = await meshchatxDocsApi.getContent({
                params: { path },
            });
            if (isUnmounted || seq !== docSelectSeq) {
                return;
            }
            if (!response.data?.html && !response.data?.content) {
                throw new Error("Empty document response");
            }
            selectedDocContent.value = {
                ...response.data,
                html: sanitizeTrustedHtml(response.data?.html || ""),
            };
            docToc.value = extractDocToc(selectedDocContent.value?.html || "");
        } catch (error) {
            if (isUnmounted || seq !== docSelectSeq) {
                return;
            }
            console.error("Failed to fetch doc content:", error);
            docLoadError.value = error.response?.data?.error || t("docs.load_doc_failed");
            selectedDocContent.value = null;
            docToc.value = [];
        }
    }

    function extractDocToc(htmlContent) {
        if (!htmlContent) {
            return [];
        }
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(htmlContent, "text/html");
            return Array.from(doc.querySelectorAll("h2, h3"))
                .map((heading) => ({
                    id: heading.id,
                    text: heading.textContent?.trim() || "",
                    level: heading.tagName === "H2" ? 2 : 3,
                }))
                .filter((entry) => entry.id && entry.text);
        } catch {
            return [];
        }
    }

    function scrollToHeading(id) {
        const prose = docsProse.value;
        if (!prose || typeof prose.querySelector !== "function") {
            return;
        }
        if (!id || !/^[a-z0-9-]+$/.test(id)) {
            return;
        }
        const target = prose.querySelector(`#${id}`);
        if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    function onReticulumFrameLoad() {
        const frame = docsFrame.value;
        if (frame && frame.style) {
            frame.style.opacity = "1";
        }
    }

    async function switchVersion(version) {
        try {
            await window.api.post(apiPath("/docs/switch"), { version });
            if (isUnmounted) {
                return;
            }
            showVersions.value = false;
            selectedReticulumPath.value = null;
            fetchStatus();
            // Reload the docs frame if in reticulum tab. The sandboxed
            // frame is cross-origin, so remount it via the cache-bust key
            // instead of contentWindow.location.
            if (activeTab.value === "reticulum") {
                reticulumDocsCacheBust.value += 1;
            }
        } catch (error) {
            console.error("Failed to switch docs version:", error);
        }
    }

    async function deleteVersion(version) {
        if (!(await DialogUtils.confirm(t("docs.confirm_delete_version", { version })))) {
            return;
        }

        try {
            await window.api.delete(apiPath(`/docs/version/${encodeURIComponent(version)}`));
            if (isUnmounted) {
                return;
            }
            fetchStatus();
            ToastUtils.success(`Version ${version} deleted`);
        } catch (error) {
            console.error("Failed to delete docs version:", error);
            ToastUtils.error("Failed to delete version: " + (error.response?.data?.error || error.message));
        }
    }

    async function handleZipUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        const defaultName = `upload-${Date.now()}`;
        const version = await DialogUtils.prompt(t("docs.prompt_version_name"), defaultName);
        // Reset input so the same file can be chosen again after cancel.
        event.target.value = "";
        if (version === null || !String(version).trim()) {
            return;
        }

        const formData = new FormData();
        formData.append("file", file);

        try {
            await docsApi.postUpload(encodeURIComponent(String(version).trim()), formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });
            if (isUnmounted) {
                return;
            }
            fetchStatus();
            reticulumDocsCacheBust.value = Date.now();
            ToastUtils.success(t("docs.upload_success"));
        } catch (error) {
            console.error("Failed to upload docs zip:", error);
            const message = error.response?.data?.error || error.message || "";
            DialogUtils.alert(t("docs.failed_upload_alert", { message }), "error");
        }
    }

    async function exportDocs() {
        window.location.href = apiPath("/docs/export");
    }

    async function exportReticulumDocs() {
        window.location.href = apiPath("/docs/export/reticulum");
    }

    async function setLanguage(langCode) {
        showLanguages.value = false;
        selectedReticulumPath.value = null;
        reticulumDocsLang.value = langCode;
        reticulumDocsCacheBust.value += 1;
    }

    function debounceSearch() {
        if (searchTimeout) clearTimeout(searchTimeout);
        if (!searchQuery.value) {
            searchSeq += 1;
            searchResults.value = [];
            isSearching.value = false;
            return;
        }
        searchTimeout = setTimeout(() => {
            performSearch();
        }, 400);
    }

    async function performSearch() {
        if (!searchQuery.value) return;
        const seq = ++searchSeq;
        isSearching.value = true;
        searchError.value = null;
        try {
            const response = await docsApi.getSearch({
                params: {
                    q: searchQuery.value,
                    lang: currentLang.value,
                },
            });
            if (isUnmounted || seq !== searchSeq) {
                return;
            }
            searchResults.value = Array.isArray(response.data?.results) ? response.data.results : [];
        } catch (error) {
            if (isUnmounted || seq !== searchSeq) {
                return;
            }
            console.error("Search failed:", error);
            searchResults.value = [];
            searchError.value = error.response?.data?.error || t("docs.search_failed");
        } finally {
            if (!isUnmounted && seq === searchSeq) {
                isSearching.value = false;
            }
        }
    }

    function clearSearch() {
        if (searchTimeout) {
            clearTimeout(searchTimeout);
            searchTimeout = null;
        }
        searchSeq += 1;
        searchQuery.value = "";
        searchResults.value = [];
        searchError.value = null;
        isSearching.value = false;
    }

    function applyDocumentationRouteQuery() {
        const q = reticulumDocsQueryParam.value;
        if (q === undefined || q === null || q === "") {
            return;
        }
        const raw = Array.isArray(q) ? q[0] : q;
        if (typeof raw !== "string" || !raw.trim()) {
            return;
        }
        let path = raw.trim();
        try {
            path = decodeURIComponent(path);
        } catch {
            return;
        }
        path = path.replace(/^\/?(?:reticulum-docs\/)?/, "");
        if (!path) {
            return;
        }
        activeTab.value = "reticulum";
        selectedReticulumPath.value = path;
    }

    let exposedSetupState = null;

    function navigateTo(path) {
        if (path.startsWith("/meshchatx-docs/")) {
            activeTab.value = "meshchatx";
            const docPath = path.replace("/meshchatx-docs/", "");
            const selectFn = exposedSetupState?.selectDoc;
            if (typeof selectFn === "function") {
                void selectFn(docPath);
            } else {
                void selectDoc(docPath);
            }
        } else {
            activeTab.value = "reticulum";
            const cleanPath = path.replace("/reticulum-docs/", "");
            selectedReticulumPath.value = cleanPath;
        }
        clearSearch();
    }

    function highlightMatch(text) {
        // Escape HTML entities in text to prevent XSS
        const escapedText = (text || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
        if (!searchQuery.value) return escapedText;

        const query = searchQuery.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        // eslint-disable-next-line security/detect-non-literal-regexp -- query is escaped above
        const regex = new RegExp(`(${query})`, "gi");
        return escapedText.replace(regex, '<span class="bg-sem-info/15 text-sem-info px-0.5 rounded-sm">$1</span>');
    }

    function handleDocClick(event) {
        const link = event.target.closest("a");
        if (!link) return;

        const href = link.getAttribute("href");
        if (!href) return;

        // If it's an external link, let the browser handle it (it will open in a new tab due to target="_blank" from renderer)
        if (href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("/")) {
            return;
        }

        // If it's a hash link, use the smooth scroll helper
        if (href.startsWith("#")) {
            event.preventDefault();
            scrollToHeading(href.substring(1));
            return;
        }

        // If it's a relative link to another markdown file
        if (href.endsWith(".md") || href.endsWith(".txt")) {
            event.preventDefault();

            // Resolve relative path
            const currentPath = selectedDocPath.value || "";
            const parts = currentPath.split("/");
            parts.pop(); // remove current filename

            const hrefParts = href.split("/");
            for (const part of hrefParts) {
                if (part === "..") {
                    parts.pop();
                } else if (part !== ".") {
                    parts.push(part);
                }
            }

            const newPath = parts.join("/");
            selectDoc(newPath);

            // Scroll to top
            if (docContentScroller.value) {
                docContentScroller.value.scrollTop = 0;
            }
        }
    }

    watch(reticulumDocsQueryParam, () => {
        applyDocumentationRouteQuery();
    });

    onBeforeUnmount(() => {
        isUnmounted = true;
        docSelectSeq += 1;
        docsListSeq += 1;
        searchSeq += 1;
        if (statusInterval) {
            clearInterval(statusInterval);
            statusInterval = null;
        }
        if (searchTimeout) {
            clearTimeout(searchTimeout);
            searchTimeout = null;
        }
    });

    onMounted(() => {
        isUnmounted = false;
        exposedSetupState = getCurrentInstance()?.setupState ?? null;
        fetchStatus();
        fetchMeshChatXDocs();
        statusInterval = setInterval(() => {
            if (typeof document !== "undefined" && document.hidden) {
                return;
            }
            fetchStatus();
        }, 2000);
        applyDocumentationRouteQuery();
    });

    return {
        fetchStatus,
        dismissError,
        fetchMeshChatXDocs,
        setMeshchatxDocsLang,
        selectDoc,
        extractDocToc,
        scrollToHeading,
        onReticulumFrameLoad,
        switchVersion,
        deleteVersion,
        handleZipUpload,
        exportDocs,
        exportReticulumDocs,
        setLanguage,
        debounceSearch,
        performSearch,
        clearSearch,
        applyDocumentationRouteQuery,
        navigateTo,
        highlightMatch,
        handleDocClick,
        route,
        t,
        meshchatxLogoUrl,
        reticulumLogoUrl,
        status,
        showLanguages,
        showVersions,
        searchQuery,
        searchResults,
        isSearching,
        activeTab,
        meshchatxDocs,
        docSections,
        docLanguages,
        defaultDocsLanguage,
        reticulumDocsLang,
        meshchatxDocsLang,
        docToc,
        meshchatxListError,
        docLoadError,
        manifestWarning,
        searchError,
        selectedDocPath,
        selectedDocContent,
        selectedReticulumPath,
        reticulumDocsCacheBust,
        languages,
        docsProse,
        docsFrame,
        docContentScroller,
        currentLang,
        selectedDocTitle,
        localDocsUrl,
        allLanguages,
        reticulumDocsQueryParam,
        visibleDocSections,
        firstDocPath,
    };
}
