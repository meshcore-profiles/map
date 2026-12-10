# MeshCore Map 🗺️
Interactive map of MeshCore network nodes. A single codebase serves two public sites, chosen by the domain it runs under (see [config/sites.js](config/sites.js)):

- [mapa.meshcorepolska.org](https://mapa.meshcorepolska.org) - Polish version, shows only nodes from Poland by default.
- [map.meshcoreprofiles.com](https://map.meshcoreprofiles.com) - global version (MeshCore Map), shows nodes from the whole world by default, interface defaults to English.

The project consists of a frontend (HTML, CSS, ESM) and a backend (Node.js, ESM).
The backend fetches node data from the public `map.meshcore.io` API and keeps it in the process memory and in Redis, while daily network stats snapshots are stored in MongoDB.

## Highlights
- i18n implemented (currently available in Polish and English).
- Sharing a selected node or contact via a direct link, and copying their data (name, public key) to the clipboard.
- Instantly adding a client, repeater, or room server as a contact in the MeshCore app.
- Searching nodes by name and public key, with keyboard support.
- Data transferred in a compact MessagePack format; the default view for the Polish version only fetches nodes from Poland.
- A choice of multiple basemaps - raster (OpenStreetMap, OpenTopoMap, CyclOSM, Humanitarian OSM) and vector (OpenFreeMap), plus Esri Hybrid, MapTiler and CartoDB when the relevant API keys are configured.
- Analytical tools: distance measurement, drawing a route between nodes by name or key, terrain analysis (elevation profile and optical line of sight between two points), and a layer showing a node's theoretical radio coverage in every direction.

## Roadmap
The `meshcoreprofiles.com` service already serves the global node map at `map.meshcoreprofiles.com`. Planned next is integration with user profiles:

- Users who submit data about their companion or repeater will get their own profile.
- Selected profile information will be shown directly on the map, making it easy to see who owns a given node.
- Repeater owners will be able to upload photos of their devices, which will then be publicly displayed on the site.

A test version of the configurator is currently available only to members of the [MeshCore Polska Discord](https://meshcorepolska.org/discord) server (the `/konfigurator` command by `Sefi#6347`). [See an example profile](https://sefinek.net/meshcore-pl/kontakty/6a43efd454feb8be5679e0a6).

## Requirements
- Node.js >= 26.0.0
- MongoDB
- Redis
- Internet access to fetch source data

## Installation
```bash
git clone --recurse-submodules https://github.com/meshcore-profiles/map.git mapa.meshcorepolska.org
cd mapa.meshcorepolska.org
npm install
cp .env.example .env
```

Then fill in the MongoDB (`MONGODB_URL`) and Redis (`REDIS_HOST`, `REDIS_PASSWD`) credentials in the created `.env` file.
The `SITE_MODE` variable lets you force the Polish (`poland`) or global (`global`) version regardless of the domain - by default (`auto`) it's chosen based on the request host.

Set `ESRI_API_KEY` to an ArcGIS Location Platform API key with the Basemap styles privilege to enable Esri Hybrid (World Imagery with vector labels). Roads and their labels appear from Leaflet zoom 12; borders and place labels retain the provider's zoom ranges. Restrict the key to your site's referrers. On the website the default basemap is the first available of Esri Hybrid (`ESRI_API_KEY`), MapTiler Hybrid (`MAPTILER_API_KEY`), CartoDB Dark (`CARTO_API_KEY`), OpenStreetMap and OpenFreeMap (the last two need no key); if a map fails, the next one in that order is shown. The mobile app defaults to OpenFreeMap, the only map it can save for offline use; it gets its own keys (`*_MOBILE`) and shows Esri and CARTO online only. Every visitor can enter their own Esri, MapTiler or CARTO key in the settings (it replaces the server's key). A user's explicit basemap selection is preserved.

Start the server with:
```bash
npm start
```

The map will be available by default at `http://127.0.0.1:8080`.

## Links

A route can be put into a link, for example by a script:

```
https://map.meshcoreprofiles.com/?route=a1b2,c3d4,e5f6
```

`route` lists the nodes in order, separated by commas: names, public keys or the start of a key (the path of the MeshCore app can be pasted as it is). For a prefix, repeaters and room servers come first; a short one may fit several of them, so longer prefixes are more reliable. Names must be URL-encoded and cannot contain a comma or `>`. Only nodes of the region shown by the site are found.

`measure=52.1537,19.3250;53.2712,16.4711` does the same for a distance measurement between positions. The address bar of the map follows the drawn route and the open measurement, so it can be copied at any time.

## API
The node endpoints answer in MessagePack, compressed with Brotli or gzip when the client accepts it. `X-Data-Length` holds the decoded size, and `ETag` allows revalidation.

- `GET /api/v1/nodes?region=<pl|all>` - the node set.
- `GET /api/v1/repeater-stats?region=<pl|all>` - node counts.
- `GET /api/v1/stats/history?region=<pl|all>&days=<1-365|all>` - daily node counts; `days` defaults to 90.
- `GET /api/v1/health` - for uptime monitors: `503` once the node data stops being refreshed.

`region` is required: `pl` returns the nodes located in Poland, `all` every available node. A missing or unknown value is answered with `400`.

```text
GET /api/v1/nodes?region=all
```

## Credits
This project is built on top of [map.meshcore.io](https://github.com/meshcore-dev/map.meshcore.io) by [recrof](https://github.com/recrof) (Rastislav Vysoký).

Elevation data served by the Sefinek API comes from [GEDTM30](https://codeberg.org/openlandmap/GEDTM30) by OpenLandMap (Ho & Hengl, [doi:10.5281/zenodo.14900181](https://doi.org/10.5281/zenodo.14900181)), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## License
Since [map.meshcore.io](https://github.com/meshcore-dev/map.meshcore.io) is MIT licensed, this project is available under the same license. See the [LICENSE](LICENSE) file for details.
