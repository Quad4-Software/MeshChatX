// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import * as announcesApi from "../../js/api/announces.js";
import * as favouritesApi from "../../js/api/favourites.js";
import { apiPath } from "../../js/constants";
import { isUnknownNodeDisplayName, resolveFavouriteUpsertDisplayName } from "../../js/nomadUnknownNodeName.js";

export function useNomadFavourites(options = {}) {
    let exposedSetupState;

    const { props, t, nodes, updateNodeFromAnnounce, nodeDetailAbortController, selectedNode, favourites } = options;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
    }
    __syncBindings();

    function onDestinationPathClick(path) {
        ToastUtils.info(
            `${path.hops} ${path.hops === 1 ? t("app.hop") : t("app.hops_plural")} away via ${path.next_hop_interface}`
        );
    }

    async function getFavourites() {
        try {
            const response = await favouritesApi.listFavourites({
                params: {
                    aspect: "nomadnetwork.node",
                },
            });
            favourites.value = response.data.favourites;
        } catch (e) {
            // do nothing if failed to load favourites
            console.log(e);
        }
    }

    function isUnknownNodeName(name) {
        return isUnknownNodeDisplayName(name, t("nomadnet.unknown_node"));
    }

    function resolveNodeForHash(destinationHash) {
        const hash = (destinationHash || "").trim();
        if (!hash) {
            return null;
        }
        const cached = nodes.value[hash];
        const favourite = favourites.value.find((f) => f.destination_hash === hash);
        const favouriteName = favourite?.custom_display_name || favourite?.display_name || "";
        if (cached) {
            const cachedName = cached.custom_display_name || cached.display_name || "";
            if (isUnknownNodeName(cachedName) && favouriteName && !isUnknownNodeName(favouriteName)) {
                return {
                    ...cached,
                    display_name: favouriteName,
                    custom_display_name: favourite?.custom_display_name || favouriteName,
                };
            }
            return cached;
        }
        if (favouriteName && !isUnknownNodeName(favouriteName)) {
            return {
                ...favourite,
                display_name: favouriteName,
                aspect: favourite.aspect || "nomadnetwork.node",
            };
        }
        const selectedHash = selectedNode.value?.destination_hash;
        if (selectedHash && Object.is(selectedHash, hash)) {
            const existingName = selectedNode.value.custom_display_name || selectedNode.value.display_name;
            if (existingName && !isUnknownNodeName(existingName)) {
                return selectedNode.value;
            }
        }
        return {
            destination_hash: hash,
            display_name: t("nomadnet.unknown_node"),
            aspect: "nomadnetwork.node",
        };
    }

    function isFavourite(destinationHash) {
        return (
            favourites.value.find((favourite) => {
                return favourite.destination_hash === destinationHash;
            }) != null
        );
    }

    function identifiesOnConnect(destinationHash) {
        const favourite = favourites.value.find((f) => f.destination_hash === destinationHash);
        return Boolean(favourite?.identify_on_connect);
    }

    async function addFavourite(node) {
        if (props.isPrivate) {
            return false;
        }
        try {
            const existing = favourites.value.find((favourite) => favourite.destination_hash === node.destination_hash);
            const displayName = resolveFavouriteUpsertDisplayName(node, existing, t("nomadnet.unknown_node"));
            await window.api.post(apiPath("/favourites/add"), {
                destination_hash: node.destination_hash,
                display_name: displayName,
                aspect: "nomadnetwork.node",
            });
            await getFavourites();
            return true;
        } catch (e) {
            console.log(e);
            return false;
        }
    }

    async function removeFavourite(node) {
        if (props.isPrivate) {
            return false;
        }
        try {
            await window.api.delete(apiPath(`/favourites/${node.destination_hash}`));
            await getFavourites();
            return true;
        } catch (e) {
            console.log(e);
            return false;
        }
    }

    async function onBulkRemoveFavourites(hashes) {
        if (!Array.isArray(hashes) || hashes.length === 0) {
            return;
        }
        let removed = 0;
        for (const h of hashes) {
            try {
                await window.api.delete(apiPath(`/favourites/${h}`));
                removed += 1;
            } catch (e) {
                console.log(e);
            }
        }
        await getFavourites();
        if (removed > 0) {
            ToastUtils.success(
                t("nomadnet.bulk_remove_favourites_done", {
                    count: removed,
                })
            );
        }
    }

    async function onBulkAddFavouritesFromAnnounces(nodes) {
        if (!Array.isArray(nodes) || nodes.length === 0) {
            return;
        }
        let added = 0;
        for (const node of nodes) {
            if (isFavourite(node.destination_hash)) {
                continue;
            }
            try {
                const displayName = resolveFavouriteUpsertDisplayName(node, null, t("nomadnet.unknown_node"));
                await window.api.post(apiPath("/favourites/add"), {
                    destination_hash: node.destination_hash,
                    display_name: displayName,
                    aspect: "nomadnetwork.node",
                });
                added += 1;
            } catch (e) {
                console.log(e);
            }
        }
        await getFavourites();
        if (added > 0) {
            ToastUtils.success(
                t("nomadnet.bulk_add_favourites_done", {
                    count: added,
                })
            );
        }
    }

    async function getNomadnetworkNodeAnnounce(destinationHash) {
        try {
            if (nodeDetailAbortController.value) {
                nodeDetailAbortController.value.abort();
            }
            nodeDetailAbortController.value = new AbortController();
            const response = await announcesApi.listAnnounces({
                params: {
                    destination_hash: destinationHash,
                    limit: 1,
                },
                signal: nodeDetailAbortController.value.signal,
            });
            const nodeAnnounces = response.data.announces;
            for (const nodeAnnounce of nodeAnnounces) {
                (exposedSetupState?.updateNodeFromAnnounce ?? updateNodeFromAnnounce)(nodeAnnounce);
            }
        } catch (e) {
            if (window.api.isCancel?.(e)) return;
            console.log(e);
        }
    }
    return {
        onDestinationPathClick,
        getFavourites,
        isUnknownNodeName,
        resolveNodeForHash,
        isFavourite,
        identifiesOnConnect,
        addFavourite,
        removeFavourite,
        onBulkRemoveFavourites,
        onBulkAddFavouritesFromAnnounces,
        getNomadnetworkNodeAnnounce,
        __syncBindings,
    };
}
