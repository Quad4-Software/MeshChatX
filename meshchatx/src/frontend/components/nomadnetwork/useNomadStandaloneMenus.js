// SPDX-License-Identifier: 0BSD

import DownloadUtils from "../../js/DownloadUtils";
import ToastUtils from "../../js/ToastUtils";
import { openAppContextMenuUnlessTextSelection } from "../../js/contextMenuUtils.js";

import { isFailedPageContent } from "../../js/nomadnet/nomadPageFormat.js";

export function useNomadStandaloneMenus(options = {}) {
    let exposedSetupState;
    let addFavourite;
    let isCancelledPageContent;
    let isFavourite;
    let removeFavourite;
    let parseNomadnetworkUrl;
    let reloadNodePage;
    let showPageSource;

    const {
        props,
        t,
        resolveNomadBrowserTabActions,
        selectedNode,
        nodePagePath,
        nodePageContent,
        standaloneContextMenu,
    } = options;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
        addFavourite = o.addFavourite;
        isCancelledPageContent = o.isCancelledPageContent;
        isFavourite = o.isFavourite;
        removeFavourite = o.removeFavourite;
        parseNomadnetworkUrl = o.parseNomadnetworkUrl;
        reloadNodePage = o.reloadNodePage;
        showPageSource = o.showPageSource;
    }
    __syncBindings();

    async function toggleFavouriteFromContext() {
        if (props.isPrivate) {
            ToastUtils.info(t("nomadnet.private_browsing_hint"));
            return false;
        }
        if (!selectedNode.value?.destination_hash) {
            ToastUtils.warning(t("nomadnet.context_menu_page_unavailable"));
            return false;
        }
        const wasFavourite = isFavourite(selectedNode.value.destination_hash);
        const ok = wasFavourite ? await removeFavourite(selectedNode.value) : await addFavourite(selectedNode.value);
        if (!ok) {
            ToastUtils.error(t("nomadnet.context_menu_favourite_failed"));
            return false;
        }
        ToastUtils.success(wasFavourite ? t("nomadnet.favourite_removed") : t("nomadnet.favourite_added"));
        return true;
    }

    async function downloadPageToDisk() {
        if (
            !nodePageContent.value ||
            !nodePagePath.value ||
            isFailedPageContent(nodePageContent.value) ||
            isCancelledPageContent(nodePageContent.value)
        ) {
            ToastUtils.warning(t("nomadnet.download_page_unavailable"));
            return false;
        }
        const parsed = parseNomadnetworkUrl(nodePagePath.value);
        // parsed.path may carry backtick field data (`key=val`); the
        // download filename must come from the path portion only.
        const pathPart = String(parsed?.path || nodePagePath.value || "").split("`")[0];
        const segments = pathPart.split("/").filter(Boolean);
        const filename = segments.length > 0 ? segments[segments.length - 1] : "nomad-page.txt";
        try {
            const blob = new Blob([nodePageContent.value], {
                type: "text/plain;charset=utf-8",
            });
            await DownloadUtils.downloadFile(filename, blob);
            ToastUtils.success(t("nomadnet.download_page_started"));
            return true;
        } catch (error) {
            console.error("nomad page download failed", error);
            ToastUtils.error(t("nomadnet.download_page_failed"));
            return false;
        }
    }

    function onPageContextMenu(event) {
        openAppContextMenuUnlessTextSelection(
            event,
            (ev) => {
                if (props.embedded && resolveNomadBrowserTabActions()) {
                    resolveNomadBrowserTabActions().openContextMenu(ev);
                    return;
                }
                openStandaloneContextMenu(ev);
            },
            {
                touchPrefersNative: true,
            }
        );
    }

    function onCrashTabContextMenu(coords) {
        const ev = {
            clientX: coords.clientX,
            clientY: coords.clientY,
        };
        if (props.embedded && resolveNomadBrowserTabActions()) {
            resolveNomadBrowserTabActions().openContextMenu(ev);
            return;
        }
        openStandaloneContextMenu(ev);
    }

    function openStandaloneContextMenu(event) {
        standaloneContextMenu.value = {
            show: true,
            justOpened: true,
            x: event.clientX,
            y: event.clientY,
        };
        setTimeout(() => {
            standaloneContextMenu.value.justOpened = false;
        }, 50);
    }

    function closeStandaloneContextMenu() {
        standaloneContextMenu.value.show = false;
    }

    async function runStandaloneContextAction(actionFn) {
        try {
            await actionFn();
        } catch (error) {
            console.error("nomad page context menu action failed", error);
            ToastUtils.error(t("nomadnet.context_menu_action_failed"));
        } finally {
            closeStandaloneContextMenu();
        }
    }

    function onStandaloneContextViewSource() {
        runStandaloneContextAction(() => showPageSource());
    }

    function onStandaloneContextReload() {
        runStandaloneContextAction(() => (exposedSetupState?.reloadNodePage ?? reloadNodePage)());
    }

    function onStandaloneContextFavorite() {
        runStandaloneContextAction(() => toggleFavouriteFromContext());
    }

    function onStandaloneContextDownloadPage() {
        runStandaloneContextAction(() => downloadPageToDisk());
    }
    return {
        toggleFavouriteFromContext,
        downloadPageToDisk,
        onPageContextMenu,
        onCrashTabContextMenu,
        openStandaloneContextMenu,
        closeStandaloneContextMenu,
        runStandaloneContextAction,
        onStandaloneContextViewSource,
        onStandaloneContextReload,
        onStandaloneContextFavorite,
        onStandaloneContextDownloadPage,
        __syncBindings,
    };
}
