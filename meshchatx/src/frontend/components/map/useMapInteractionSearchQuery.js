// SPDX-License-Identifier: 0BSD

import { fromLonLat } from "ol/proj";
import { ensureGeoCoordsReady, parseCoordinateQuery, isValidLatLon } from "../../js/mapGeoCoords.js";
import { confirmInternetAccess } from "../../js/internetAccessConfirm.js";
import {
    buildGeocoderSearchUrl,
    buildGeocoderReverseUrl,
    parseGeocoderResponse,
    fetchJsonWithRetry,
    DEFAULT_GEOCODER_BASE_URL,
    NOMINATIM_FETCH_TIMEOUT_MS,
    NOMINATIM_FETCH_RETRIES,
    NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
} from "../../js/mapTileNetwork";

export function useMapInteractionSearchQuery(options = {}) {
    const getExposedSetupState = options.getExposedSetupState ?? (() => options.exposedSetupState);
    const {
        checkApiConnection,
        currentCenter,
        currentZoom,
        emit,
        isDefaultOnlineUrl,
        isLocalUrl,
        isSearchFocused,
        isSearching,
        map,
        nominatimApiUrl,
        offlineEnabled,
        searchError,
        searchGeneration,
        searchQuery,
        searchResults,
        searchTimeout,
        t,
    } = options;

    async function performSearch() {
        if (!searchQuery.value || isSearching.value) return;

        // Take the lock before any await so concurrent Enter/clicks cannot double-fetch.
        const query = String(searchQuery.value);
        const gen = ++searchGeneration.value;
        isSearchFocused.value = true;
        isSearching.value = true;
        searchError.value = null;
        searchResults.value = [];

        try {
            await ensureGeoCoordsReady();
            if (gen !== searchGeneration.value) return;

            const parsed = parseCoordinateQuery(query, {
                hasRef: true,
                refLat: currentCenter.value?.[1] || 0,
                refLon: currentCenter.value?.[0] || 0,
            });
            if (parsed.ok && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon)) {
                let label = parsed.kind || "coordinates";
                if (!offlineEnabled.value) {
                    const confirmed = await confirmInternetAccess({
                        t,
                        action: t("internet_confirm.action_map_reverse_geocode"),
                        url: nominatimApiUrl.value || DEFAULT_GEOCODER_BASE_URL,
                    });
                    if (gen !== searchGeneration.value) return;
                    if (confirmed) {
                        const place = await lookupGeocoderReverse(parsed.lat, parsed.lon);
                        if (gen !== searchGeneration.value) return;
                        if (place) {
                            label = place;
                        }
                    }
                }
                (getExposedSetupState()?.selectSearchResult ?? selectSearchResult)({
                    display_name: label,
                    lat: parsed.lat,
                    lon: parsed.lon,
                    type: parsed.kind || "coords",
                });
                return;
            }

            const defaultNominatimUrl = DEFAULT_GEOCODER_BASE_URL;
            const isCustomLocal = isLocalUrl(nominatimApiUrl.value);
            const isDefaultOnline = isDefaultOnlineUrl(nominatimApiUrl.value);

            if (offlineEnabled.value) {
                if (isCustomLocal || (!isDefaultOnline && nominatimApiUrl.value !== defaultNominatimUrl)) {
                    const isAccessible = await checkApiConnection(nominatimApiUrl.value);
                    if (gen !== searchGeneration.value) return;
                    if (!isAccessible) {
                        searchError.value = t("map.search_offline_error");
                        return;
                    }
                } else {
                    searchError.value = t("map.search_offline_coord_hint");
                    return;
                }
            }

            const confirmed = await confirmInternetAccess({
                t,
                action: t("internet_confirm.action_map_search"),
                url: nominatimApiUrl.value || DEFAULT_GEOCODER_BASE_URL,
            });
            if (!confirmed) {
                return;
            }
            if (gen !== searchGeneration.value) return;

            const url = buildGeocoderSearchUrl(nominatimApiUrl.value, query, {
                limit: 8,
                lat: Number(currentCenter.value?.[1]),
                lon: Number(currentCenter.value?.[0]),
                zoom: currentZoom.value,
            });
            const result = await fetchJsonWithRetry(
                url,
                {},
                {
                    timeoutMs: NOMINATIM_FETCH_TIMEOUT_MS,
                    retries: NOMINATIM_FETCH_RETRIES,
                    retryBaseDelayMs: NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
                }
            );
            if (gen !== searchGeneration.value) return;

            if (!result.ok) {
                if (result.status === 503 || (result.error && result.error.name === "AbortError")) {
                    searchError.value = t("map.search_timeout_error");
                } else if (result.status) {
                    searchError.value = `${t("map.search_error")} (HTTP ${result.status})`;
                } else {
                    searchError.value = t("map.search_connection_error");
                }
                return;
            }

            const data = await result.response.json();
            if (gen !== searchGeneration.value) return;

            const places = parseGeocoderResponse(data);
            if (places.length > 0) {
                searchResults.value = places;
            } else {
                searchError.value = t("map.search_no_results");
            }
        } catch (e) {
            if (gen !== searchGeneration.value) return;
            console.error("Search error:", e);
            searchError.value = t("map.search_error") + ": " + (e.message || String(e));
        } finally {
            if (gen === searchGeneration.value) {
                isSearching.value = false;
            }
        }
    }

    async function lookupGeocoderReverse(lat, lon) {
        try {
            const url = buildGeocoderReverseUrl(nominatimApiUrl.value, lat, lon, 1);
            const result = await fetchJsonWithRetry(
                url,
                {},
                {
                    timeoutMs: NOMINATIM_FETCH_TIMEOUT_MS,
                    retries: NOMINATIM_FETCH_RETRIES,
                    retryBaseDelayMs: NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
                }
            );
            if (!result.ok) {
                return "";
            }
            const data = await result.response.json();
            return parseGeocoderResponse(data)[0]?.display_name || "";
        } catch {
            return "";
        }
    }

    function selectSearchResult(result) {
        if (!map.value) return;
        if (!isValidLatLon(result.lat, result.lon)) return;

        const view = map.value.getView();
        const center = fromLonLat([Number(result.lon), Number(result.lat)]);

        if (result.boundingbox && result.boundingbox.length === 4) {
            const [minLat, maxLat, minLon, maxLon] = result.boundingbox.map(parseFloat);
            if (isValidLatLon(minLat, minLon) && isValidLatLon(maxLat, maxLon)) {
                const extent = [...fromLonLat([minLon, minLat]), ...fromLonLat([maxLon, maxLat])];
                view.fit(extent, {
                    padding: [50, 50, 50, 50],
                    duration: 500,
                });
            } else {
                view.animate({
                    center: center,
                    zoom: Math.max(view.getZoom(), 15),
                    duration: 500,
                });
            }
        } else {
            view.animate({
                center: center,
                zoom: Math.max(view.getZoom(), 15),
                duration: 500,
            });
        }

        clearSearch();
        const label = (result.display_name || result.name || "").trim();
        if (label) {
            emit("update-title", label);
        }
    }

    function clearSearch() {
        searchQuery.value = "";
        searchResults.value = [];
        searchError.value = null;
        isSearchFocused.value = false;
        if (searchTimeout.value) {
            clearTimeout(searchTimeout.value);
            searchTimeout.value = null;
        }
    }

    return {
        performSearch,
        lookupGeocoderReverse,
        selectSearchResult,
        clearSearch,
    };
}
