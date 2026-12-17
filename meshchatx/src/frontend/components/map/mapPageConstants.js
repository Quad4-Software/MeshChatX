// SPDX-License-Identifier: 0BSD

import { DEFAULT_TILE_SERVER_URL } from "../../js/mapTileProviders.js";
import { apiPath } from "../../js/constants";

export const DEFAULT_OSM_RASTER = DEFAULT_TILE_SERVER_URL;
export const OFFLINE_MB_TILES_URL = apiPath("/map/tiles/{z}/{x}/{y}.png");

export const MAX_EXPORT_TILES = 200000;

export const WORLD_MBTILES_BBOX = [-180, -85.051129, 180, 85.051129];

export const MAP_FEATURE_HIT_TOLERANCE = 15;
