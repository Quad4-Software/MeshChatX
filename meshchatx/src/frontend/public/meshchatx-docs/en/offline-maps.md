# Maps and offline archives

MeshChatX is offline-first. New installs start with `map_offline_enabled` on, so the map does not contact a remote tile server or geocoder until you choose Online Mode. The bundled low-zoom starter archive still gives you a world map while offline.

## Online Mode and internet prompts

The connectivity button in the map toolbar switches between Offline Mode and Online Mode.

![Map overview with connectivity, search, and controls](../assets/guides/offline-maps/01-map-overview-dark.webp)

When you switch to Online Mode, MeshChatX shows an **Internet connection required** prompt before the first remote request. The prompt names the destination host, such as `s3.quad4.io`. Choose **Confirm** to continue. Choose **Cancel** to keep Offline Mode active.

![Internet confirmation before online map tiles load](../assets/guides/offline-maps/02-online-confirm-dark.webp)

The prompt appears again when you change to a different remote tile server while Online Mode is active. Loopback and LAN addresses do not prompt. A local server such as `http://127.0.0.1:8080` or an address on your own network is treated as local map infrastructure.

## Tile sources and renderer

Open the map layers control to choose a preset or enter a custom tile server. The online presets are:

- Quad4 Planet PMTiles at `s3.quad4.io`
- OpenStreetMap raster tiles
- OpenFreeMap vector tiles
- Carto raster tiles

A custom URL can be a raster tile template, a PMTiles URL, or another endpoint supported by the selected source type. Tile templates use placeholders such as `{z}`, `{x}`, and `{y}`.

The renderer setting offers **Auto**, **GPU**, **CPU**, and **Raster**. Auto picks the normal vector path when the device supports it. CPU helps on systems with broken or blocked graphics acceleration. Raster uses raster tiles directly. If the map is blank after changing renderer, reload the map once and check the browser console for WebGL errors.

## Coordinate search offline

Coordinate search works without the geocoder. Paste coordinates into the search box in one of these formats:

- WGS84 latitude and longitude
- UTM
- MGRS
- Plus Code

MeshChatX uses the local coordinate parser. If the WASM parser fails to load, a JavaScript fallback handles the same formats. The map moves to the coordinate without making a network request.

## Place search and reverse geocoding

Place search uses the configured geocoder. The default server is `geocoder.quad4.io`. Results use OpenStreetMap data.

Before a remote place search or reverse lookup, MeshChatX asks for confirmation and names the geocoder host. Cancel leaves the search unresolved and makes no request. Entering coordinates still works offline. When you cancel reverse geocoding for coordinates, the map still jumps to those coordinates with a plain coordinate label.

You can point the geocoder setting at another server with the same `/api` and `/reverse` layout. A loopback or LAN geocoder does not prompt.

## Export an offline region

Use the map export tool when you need tiles for a region you will visit without coverage.

1. Switch to Online Mode and confirm the prompt if the tile source is remote.
2. Open the export tool.
3. Draw or adjust the region.
4. Choose the zoom range carefully. Higher zoom levels grow quickly in tile count and download time.
5. Start the export.

MeshChatX asks before downloading remote tiles for the export. Cancel stops the export before the request starts. The result is a local `.mbtiles` archive in map storage.

Large regions can take hours and can place heavy load on a public tile service. Prefer the smallest area and zoom range that covers your route. If an export fails, check free disk space first, then check that the tile server allows bulk download.

## Load local MBTiles and PMTiles

Two local archive formats are supported. Put files in the map storage directory shown in the Offline panel under map tools, or upload them through that panel.

### MBTiles

Raster tiles in a SQLite container. MBTiles works well for small regions and low zooms. The bundled starter archive covers the whole world at low zoom.

### PMTiles

A single-file archive read through HTTP range requests. MeshChatX reads only the byte ranges it needs, even from a multi-hundred-GB file. Raster archives in PNG, JPEG, WebP, and AVIF work. Vector MVT archives render with the same Protomaps light style as the online planet basemap. Icon sprites are skipped offline. Text labels degrade quietly when no glyph data is available.

Useful sources:

- Download a regional extract or the whole planet from <https://maps.protomaps.com>.
- Use a Geofabrik-derived build from <https://download.geofabrik.de> when one is available.
- Build your own extract with the `pmtiles` CLI:

```bash
pmtiles extract planet.pmtiles region.pmtiles --bbox=24,59,32,70
```

Keep the file under a few hundred MB for a phone. A desktop or home server can use a larger regional file or the full planet archive.

To activate an archive, place it in the map storage directory or upload it in the Offline panel, select it in the file list, and keep Offline Mode on. The backend serves the file through `/api/v1/map/pmtiles/<name>` with byte ranges, ETag, and Last-Modified validators. The file name is checked against the archive directory before any bytes are read.

## Troubleshooting

- **The map stays offline after confirming the prompt.** Check the connectivity button again. Cancel leaves Offline Mode active by design.
- **A local tile server still prompts.** Check the host. Loopback, `.local`, and private LAN addresses skip the prompt. A public DNS name that points to a LAN address is treated as remote.
- **Tiles load but place search fails.** The tile server and geocoder are separate settings. Confirm the geocoder prompt, or point the geocoder at a local server.
- **A PMTiles file does not appear.** Check the extension, then put the file in the directory shown in the Offline panel and refresh the list.
- **Vector labels are missing offline.** The archive may not include matching glyph or sprite data. The map still renders geometry.
