// SPDX-License-Identifier: 0BSD

import LinkUtils from "../../js/LinkUtils";
import ToastUtils from "../../js/ToastUtils";
import Utils from "../../js/Utils";
import { startNomadDownload } from "../../js/nomadnet/nomadDownloadsManager.js";

export function useNomadNavigationUrl(options = {}) {
    const {
        props,
        t,
        currentRouter,
        nomadPageRoot,
        defaultNodePagePath,
        isPopoutMode,
        selectedNode,
        isShowingArchivedVersion,
        archivedAt,
        hasArchivesForCurrentPage,
        pageArchives,
        isArchiveDropdownOpen,
        pageDownloadIds,
        emptyNomadUrlInput,
        resolveNodeForHash,
        exposedSetupState,
        loadNodePage,
    } = options;
    const getExposedSetupState = options.getExposedSetupState ?? (() => exposedSetupState);
    const getDefaultNodePagePath = options.getDefaultNodePagePath ?? (() => defaultNodePagePath);
    const getResolveNodeForHash = options.getResolveNodeForHash ?? (() => resolveNodeForHash);
    const getIsPopoutMode = options.getIsPopoutMode ?? (() => isPopoutMode);
    function parseNomadnetworkUrl(url) {
        if (typeof url !== "string" || url === "") {
            return null;
        }
        // parse relative urls
        if (url.startsWith(":")) {
            // remove leading ":"
            var path = url.substring(1);

            // if page path is empty we should load default page path
            if (path === "") {
                path = getDefaultNodePagePath().value;
            }
            const queryIndex = path.indexOf("?");
            return {
                destination_hash: null,
                // node hash was not in provided url
                path: queryIndex >= 0 ? path.substring(0, queryIndex) : path,
                query: queryIndex >= 0 ? path.substring(queryIndex + 1) : null,
            };
        }

        // parse absolute urls such as 00000000000000000000000000000000:/page/index.mu
        if (url.includes(":")) {
            // parse destination hash and url
            const [destinationHash, ...relativeUrl] = url.split(":");

            // ensure destination is expected length and hex encoded
            if (/^[a-fA-F0-9]{32}$/.test(destinationHash)) {
                const joined = relativeUrl.join(":");
                const queryIndex = joined.indexOf("?");
                return {
                    // The backend echoes hashes lowercase; uppercase input
                    // would miss every download callback key.
                    destination_hash: destinationHash.toLowerCase(),
                    path: queryIndex >= 0 ? joined.substring(0, queryIndex) : joined,
                    query: queryIndex >= 0 ? joined.substring(queryIndex + 1) : null,
                };
            }
        }

        // parse relative page/file urls (e.g. /file/artifact`g=reticulum|r=lxmf)
        if (url.startsWith("/page/") || url.startsWith("/file/")) {
            const queryIndex = url.indexOf("?");
            return {
                destination_hash: null,
                path: queryIndex >= 0 ? url.substring(0, queryIndex) : url,
                query: queryIndex >= 0 ? url.substring(queryIndex + 1) : null,
            };
        }

        // parse node id only
        if (/^[a-fA-F0-9]{32}$/.test(url)) {
            return {
                destination_hash: url.toLowerCase(),
                path: getDefaultNodePagePath().value,
                query: null,
            };
        }

        // unsupported url
        return null;
    }

    async function onNodePageUrlClick(url, options = null, addToHistory = true, useCache = false, navOptions = {}) {
        let fieldData = [];
        if (options && typeof options === "object" && !Array.isArray(options)) {
            useCache = false;
            fieldData = options;
        } else if (options === "*") {
            useCache = false; // we want to send another request with the field data
            // Scope to this tab only. Inactive tabs stay mounted with v-show.
            const inputs = nomadPageRoot.value.querySelectorAll(".nodeContainer input, .nodeContainer textarea");
            const inputValues = {};
            for (const input of inputs) {
                if (input.type === "radio" || input.type === "checkbox") {
                    // Only add if the input is checked
                    if (input.checked) {
                        inputValues[input.name] = input.value;
                    }
                } else {
                    // For other input types, just get the value
                    inputValues[input.name || input.id || input.type] = input.value;
                }
            }
            fieldData = inputValues;
        } else if (options !== null && options !== "") {
            useCache = false;
            // split options into an array of names
            const validNames = options.split("|");

            // Select inputs within this tab's container only
            const inputs = nomadPageRoot.value.querySelectorAll(".nodeContainer input, .nodeContainer textarea");
            const inputValues = {};

            // Filter inputs by name and handle their values
            for (const input of inputs) {
                if (validNames.includes(input.name)) {
                    if (input.type === "radio" || input.type === "checkbox") {
                        // Only add if the input is checked
                        if (input.checked) {
                            inputValues[input.name] = input.value;
                        }
                    } else {
                        // For other input types, just get the value
                        inputValues[input.name] = input.value;
                    }
                }
            }
            fieldData = inputValues;
        }
        const httpHref = typeof url === "string" ? LinkUtils.httpUrlHrefOrNull(url.trim()) : null;
        if (httpHref) {
            window.open(httpHref, "_blank", "noopener,noreferrer");
            return;
        }

        // lxmf urls should open the conversation (not a Nomad node tab)
        const urlTrimmed = typeof url === "string" ? url.trim() : "";
        const normalizedLxmf = Utils.normalizeMeshchatHashHex(urlTrimmed);
        const lxmfLower = urlTrimmed.toLowerCase();
        if (normalizedLxmf.length === 32 && (lxmfLower.startsWith("lxmf@") || lxmfLower.startsWith("lxmf://"))) {
            const destinationHash = normalizedLxmf;
            const routeName = getIsPopoutMode().value ? "messages-popout" : "messages";
            await currentRouter().push({
                name: routeName,
                params: {
                    destinationHash: destinationHash,
                },
            });
            return;
        }

        // attempt to parse url
        const parsedUrl = parseNomadnetworkUrl(url);
        if (parsedUrl != null) {
            // reset archive states
            isShowingArchivedVersion.value = false;
            archivedAt.value = null;
            hasArchivesForCurrentPage.value = false;
            pageArchives.value = [];
            isArchiveDropdownOpen.value = false;

            // use parsed destination hash, or fallback to selected node destination hash
            const destinationHash = parsedUrl.destination_hash || selectedNode.value?.destination_hash || null;
            if (!destinationHash) {
                ToastUtils.warning(t("nomadnet.select_node_to_browse"));
                return;
            }

            // download file into the shared downloads manager so it
            // survives this tab closing
            if (parsedUrl.path.startsWith("/file/") || parsedUrl.path.startsWith("/media/")) {
                let filePath = parsedUrl.path;
                let fileData = parsedUrl.query;
                const pathBacktickIndex = filePath.indexOf("`");
                if (pathBacktickIndex >= 0) {
                    fileData = filePath.substring(pathBacktickIndex + 1);
                    filePath = filePath.substring(0, pathBacktickIndex);
                }
                const started = startNomadDownload({
                    destinationHash,
                    filePath,
                    data: fileData,
                    isPrivate: Boolean(props.isPrivate),
                });
                if (started?.id && !pageDownloadIds.value.includes(started.id)) {
                    pageDownloadIds.value.push(started.id);
                }
                if (started?.alreadyRunning) {
                    ToastUtils.info(t("nomadnet.download_already_running"));
                }
                emptyNomadUrlInput.value = "";
                return;
            }

            // update selected node, so relative urls work correctly when returned by the new node
            selectedNode.value = getResolveNodeForHash()(destinationHash);

            // navigate to node page
            emptyNomadUrlInput.value = "";
            (getExposedSetupState()?.loadNodePage ?? loadNodePage)(
                destinationHash,
                parsedUrl.path,
                fieldData,
                addToHistory,
                useCache,
                navOptions
            );
            return;
        }

        // unsupported url
        ToastUtils.warning(t("nomadnet.unsupported_url") + url);
    }

    return {
        parseNomadnetworkUrl,
        onNodePageUrlClick,
    };
}
