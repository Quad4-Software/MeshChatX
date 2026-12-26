// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import LiveTransport from "../../js/liveTransport.js";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { applyRelayShareLink, parseRelayUri } from "../../js/relayLinkUtils.js";

export function useAppProtocolLinks(options = {}) {
    const { router, t, composeNewMessage, syncPropagationNode, commandPalette, isSidebarCollapsed } = options;

    function handleProtocolLink(url) {
        try {
            const normalizedUrl = String(url || "").trim();
            if (!normalizedUrl) {
                return;
            }
            if (/^meshchatx:\/\/app\/messages\/?/i.test(normalizedUrl)) {
                router.push({
                    name: "messages",
                });
                return;
            }
            if (/^meshchatx:\/\/app\/call\/?/i.test(normalizedUrl)) {
                router.push({
                    name: "call",
                    query: {
                        tab: "phone",
                    },
                });
                return;
            }
            try {
                const u = new URL(normalizedUrl);
                const proto = u.protocol.toLowerCase();
                const host = u.hostname.toLowerCase();
                if ((proto === "meshchatx:" || proto === "meshchat:") && host === "docs") {
                    let rel = u.searchParams.get("reticulum") ?? u.searchParams.get("path") ?? "";
                    rel = String(rel).trim();
                    if (!rel && u.pathname && u.pathname !== "/") {
                        try {
                            rel = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
                        } catch {
                            rel = u.pathname.replace(/^\/+/, "");
                        }
                    }
                    if (rel) {
                        router.push({
                            name: "documentation",
                            query: {
                                reticulum: encodeURIComponent(rel),
                            },
                        });
                    } else {
                        router.push({
                            name: "documentation",
                        });
                    }
                    return;
                }
            } catch {
                /* not a valid URL, continue */
            }
            if (/^(meshchatx|meshchat):\/\/map\b/i.test(normalizedUrl)) {
                confirmProtocolLinkIngest(normalizedUrl, true);
                return;
            }
            if (/^(meshchatx|meshchat):\/\/relay\b/i.test(normalizedUrl)) {
                openRelayShareLink(normalizedUrl);
                return;
            }
            if (/^(meshchatx|meshchat):\/\//i.test(normalizedUrl)) {
                try {
                    const u = new URL(normalizedUrl);
                    const host = (u.hostname || "").toLowerCase();
                    if (host && !["map", "docs", "relay", "app"].includes(host)) {
                        ToastUtils.error(
                            t("messages.unknown_meshchatx_link", {
                                host,
                            })
                        );
                        return;
                    }
                } catch {
                    ToastUtils.error(t("messages.unknown_meshchatx_link_generic"));
                    return;
                }
            }
            if (/^lxm(a|f)?:\/\//i.test(normalizedUrl) && !/^lxmf:\/\/[0-9a-f]{32}\/?$/i.test(normalizedUrl)) {
                confirmProtocolLinkIngest(normalizedUrl, false);
            }

            // lxma://<hash>:<pubkey> or lxmf://<hash> or rns://<hash>
            const cleanUrl = normalizedUrl
                .replace(/^lxma:\/\//i, "")
                .replace(/^lxmf:\/\//i, "")
                .replace(/^rns:\/\//i, "");
            const hash = cleanUrl.split(":")[0].split("/")[0].replace("/", "");
            if (hash && /^[a-fA-F0-9]{32}$/.test(hash)) {
                router.push({
                    name: "messages",
                    params: {
                        destinationHash: hash,
                    },
                });
            }
        } catch (e) {
            console.error("Failed to handle protocol link:", e);
        }
    }

    function confirmProtocolLinkIngest(uri, isMap) {
        const scheme = isMap ? "" : (String(uri).match(/^lxm[af]?:\/\//i) || [""])[0].replace(/:\/\/$/i, "") || "lxm";
        const message = isMap
            ? t("app.confirm_ingest_map_link")
            : t("app.confirm_ingest_message_link", {
                  scheme,
                  size: Math.max(1, Math.round(String(uri).length / 1024)),
              });
        DialogUtils.confirm(message).then((confirmed) => {
            if (!confirmed) {
                return;
            }
            LiveTransport.send(
                JSON.stringify({
                    type: "lxm.ingest_uri",
                    uri,
                })
            );
        });
    }

    async function openRelayShareLink(uri) {
        const parsed = parseRelayUri(uri);
        if (!parsed) {
            ToastUtils.error(t("messages.relay_link_invalid"));
            return;
        }
        if (useConfigStore().config?.rrc_enabled === false) {
            ToastUtils.warning(t("messages.relay_link_disabled"));
            return;
        }
        try {
            const result = await applyRelayShareLink(parsed);
            await router.push({
                name: "relay-chat",
                query: {
                    hub: result.hub_hash,
                    ...(result.room
                        ? {
                              room: result.room,
                          }
                        : {}),
                },
            });
            ToastUtils.success(t("messages.relay_link_opened"));
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("messages.relay_link_failed"));
        }
    }

    function handleKeyboardShortcut(action) {
        switch (action) {
            case "nav_messages":
                router.push({
                    name: "messages",
                });
                break;
            case "nav_nomad":
                router.push({
                    name: "nomadnetwork",
                });
                break;
            case "nav_map":
                router.push({
                    name: "map",
                });
                break;
            case "nav_paper":
                router.push({
                    name: "paper-message",
                });
                break;
            case "nav_archives":
                router.push({
                    name: "archives",
                });
                break;
            case "nav_calls":
                router.push({
                    name: "call",
                });
                break;
            case "nav_settings":
                router.push({
                    name: "settings",
                });
                break;
            case "compose_message":
                composeNewMessage();
                break;
            case "sync_messages":
                syncPropagationNode();
                break;
            case "command_palette":
                commandPalette.value?.toggle();
                break;
            case "toggle_sidebar":
                isSidebarCollapsed.value = !isSidebarCollapsed.value;
                break;
        }
    }

    return {
        handleProtocolLink,
        confirmProtocolLinkIngest,
        openRelayShareLink,
        handleKeyboardShortcut,
    };
}
