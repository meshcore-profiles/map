# MeshCore Map 🗺️

MeshCore Map is an interactive map of MeshCore network nodes. Both versions share the same codebase. The domain determines which version the server displays (see [apps/web/config/sites.js](apps/web/config/sites.js)).

- [mapa.meshcorepolska.org](https://mapa.meshcorepolska.org) - The Polish version shows only nodes in Poland by default.
- [map.meshcoreprofiles.com](https://map.meshcoreprofiles.com) - The global version defaults to a worldwide view and an English interface.

MeshCore Map is also available on Android. You can browse downloaded maps and node data offline, which is especially useful in emergencies and on trips beyond cellular coverage.

<a href="https://play.google.com/store/apps/details?id=com.sefinek.meshcoremap">
  <img src="apps/web/public/images/google-play-badge-en.png" alt="Get MeshCore Map on Google Play" width="200">
</a>

The project includes a frontend (HTML, CSS, ESM) and a backend (Node.js, ESM).

A separate service, `meshcore-profiles/cronjobs`, fetches node data from the public `map.meshcore.io` API every 10 minutes. It stores two datasets in Redis, one for Poland and one for the entire world. Every day at midnight in Poland, the service calculates network statistics from the current data in Redis and saves the results in MongoDB under the previous day's date.

If you like this project, give the repository a star! ⭐

[MeshCore Poland community](https://meshcorepolska.org) | [Get in touch on the MeshCore Poland Discord server](https://meshcorepolska.org/discord)

> [!TIP]
> Have questions or want to hear about major changes and new features in my repositories?
> Join [my international Discord server](https://discord.gg/S7NDzCzQTg)! All discussions are in English.
> If you don't use Discord, you can also [ask a question on GitHub](https://github.com/meshcore-profiles/map/issues).


## Key features
- Choose between Polish and English in the multilingual interface (i18n).
- Share a direct link to a node or contact and copy the node's name and public key to the clipboard.
- Quickly add a companion, repeater, or room server to your contacts in the MeshCore app.
- Search for nodes by name or public key, and on the website also for places and coordinates. You can navigate the search results with the keyboard.
- Right-click (or long-press) the map on the website to check the coverage or terrain profile from that place, or to copy its coordinates.
- Download node data in the compact MessagePack format. By default, the Polish version downloads only data for nodes in Poland.
- Choose from raster basemaps (OpenStreetMap, OpenTopoMap, CyclOSM, Humanitarian OSM) and vector basemaps (OpenFreeMap, VersaTiles, OpenTopoMap for Europe). Esri Hybrid, MapTiler, and CartoDB are also available with the corresponding API keys.
- Switch the website between a 2D map, a globe, and 3D terrain, where nodes stand as masts with their names.
- Adjust the look of the website: a floating or pinned navigation bar, the accent color, the shape of corners, and opaque panels.
- Measure distances and plot routes between nodes by name or public key.
- Analyze the terrain between two points with an elevation profile and a line-of-sight assessment.
- View a map layer showing a node's theoretical radio coverage in all directions.

## Roadmap
The next step for the global node map (`map.meshcoreprofiles.com`) is to integrate user profiles from `meshcoreprofiles.com`.

- Users who submit data about their companion or repeater will get a profile.
- The map will display selected profile details so you can easily see who owns a node.
- Repeater owners will be able to share photos of their devices publicly on the site.

The test version of the configurator is currently available only to members of the [MeshCore Poland Discord server](https://meshcorepolska.org/discord). To try it, use the `/konfigurator` command created by `Sefi#6347`. [View a sample profile](https://sefinek.net/meshcore-pl/kontakty/6a43efd454feb8be5679e0a6).

## Requirements
- Node.js >= 26.0.0
- MongoDB
- Redis
- An internet connection to fetch data from the source

## Mobile builds
All toolchain versions (Node.js, the Temurin JDK and the Android SDK packages) are listed in [`.tool-versions`](.tool-versions), which the workflows and the Expo build read. Use that Node.js version with its bundled npm, set `JAVA_HOME` to that JDK and install those Android packages. The iOS workflow uses Xcode 27.2.

After changing a config plugin, run `npm exec -w apps/mobile -- expo prebuild --platform android --no-install` from the repository root. Expo regenerates `apps/mobile/android`, so keep native changes in plugins or local modules.

## Installation
```bash
git clone --recurse-submodules https://github.com/meshcore-profiles/map.git meshcore-map
cd meshcore-map
npm install
cp .env.example .env
```

In the new `.env` file, enter your connection details for MongoDB (`MONGODB_URL`) and Redis (`REDIS_HOST`, `REDIS_PASSWD`).
Set `SITE_MODE` to `poland` or `global` to force the Polish or global version regardless of the domain. In the default mode (`auto`), the server selects the version based on the hostname in the request.

### Basemaps

To enable Esri Hybrid (World Imagery with vector labels), set `ESRI_API_KEY` to an ArcGIS Location Platform API key with the "Basemap styles" privilege. In the key settings, use the `Referer` header to restrict requests to your site.

Roads and road names appear starting at zoom level 12 (the `zoom` value in the address of the map). The provider sets the zoom ranges for boundaries and place names.

By default, the web version selects the first available basemap in the following list. If it fails to load, the map tries the next one.

1. Esri Hybrid (`ESRI_API_KEY`)
2. MapTiler Hybrid (`MAPTILER_API_KEY`)
3. CartoDB Dark (`CARTO_API_KEY`)
4. OpenStreetMap (no key required)
5. OpenFreeMap (no key required)

The mobile app defaults to OpenFreeMap, the only basemap you can save for offline use. The app receives separate API keys (`*_MOBILE`) and displays Esri, CARTO, and VersaTiles basemaps only when online.

You can enter your own Esri, MapTiler, or CARTO API key in the settings to override the server's key for that provider. The map remembers your basemap selection.

[ZASADY-DOSTAWCOW-MAP.md](ZASADY-DOSTAWCOW-MAP.md) (in Polish) lists what each map provider allows and forbids.

### Starting the server

```bash
npm start
```

By default, the map is available at `http://127.0.0.1:8080`.

## Sharing routes and measurements

You can generate a route link like this one in a script.

```
https://map.meshcoreprofiles.com/?route=a1b2,c3d4,e5f6
```

List the nodes in route order in the `route` parameter, separated by commas. Identify each node by its name, public key, or public key prefix. You can also paste a path directly from the MeshCore app.

- Searches only include nodes in the selected region.
- Prefix searches prioritize repeaters and room servers. Longer prefixes are less likely to match multiple nodes.
- Node names cannot contain commas or the `>` character. Percent-encode each name before including it in a URL.

Use `measure=52.1537,19.3250;53.2712,16.4711` to share a distance measurement between two points in the same way. When you change the route or measurement points, the map updates the URL in your browser's address bar. You can copy it at any time.

## API
The server sends node data in MessagePack format and uses Brotli or gzip if the client supports compression. The `X-Data-Length` header gives the uncompressed data size, and `ETag` lets clients check whether their cached data is still current.

- `GET /api/v1/nodes?region=<pl|all>` - Returns the node dataset.
- `GET /api/v1/repeater-stats?region=<pl|all>` - Returns the node count.
- `GET /api/v1/stats/history?region=<pl|all>&days=<1-365|all>` - Returns daily node counts. The `days` parameter defaults to 90.
- `GET /api/v1/health` - Checks service availability. Returns `503` when node data stops updating.

The first three endpoints require the `region` parameter. Use `pl` for nodes in Poland or `all` for all available nodes. The server returns `400` if you omit the parameter or provide an unknown value.

```text
GET /api/v1/nodes?region=all
```

## Credits and sources
This project is based on [map.meshcore.io](https://github.com/meshcore-dev/map.meshcore.io) by [recrof](https://github.com/recrof) (Rastislav Vysoký).

The website and mobile app use icons from Feather, Gravity UI, and Qlementine Icons. See the [icon credits and licenses](apps/web/public/icons/THIRD_PARTY_LICENSES.txt).

The Sefinek API provides elevation data from the [GEDTM30](https://codeberg.org/openlandmap/GEDTM30) dataset developed by OpenLandMap (Ho and Hengl, [doi:10.5281/zenodo.14900181](https://doi.org/10.5281/zenodo.14900181)). The dataset is available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Licenses
Like [map.meshcore.io](https://github.com/meshcore-dev/map.meshcore.io), the web version of the map is available under the [MIT License](LICENSE). This license also covers the shared code in `packages/core/` and all other original project materials outside `apps/mobile/`. Third-party libraries and materials retain their respective licenses.

### Mobile app
The [MeshCore Map Non-Commercial License 1.0](apps/mobile/LICENSE) covers the app in `apps/mobile/`. Anyone can use the official version free of charge, including at work.

You may privately modify and test the code and prepare contributions to the project. You do not have to publish changes you make for personal use.

Educational institutions are the only organizations that may modify and test the app, and they may do so only as part of noncommercial classes. They may share modified code and builds with their staff and students free of charge without publishing the code or changing the app's name, icon, or identifier. They must restrict access to class participants, label the version as unofficial, include the license, and preserve author credits and third-party license notices.

During private testing and classes, you may not extract the project's keys or use them for other purposes. Unmodified integrations may automatically fetch, store, and use the keys within the app if the provider's terms allow it. If you modify an integration, replace the project's keys with your own keys approved for that use or disable the integration.

If you publish a fork, label it as unofficial and make the full source code available free of charge under the same license. The domain name, description, and promotional materials must not imply that the fork is an official release.

You may make a modified app publicly available as a free download on a platform such as GitHub. You may not publish it in app stores or app directories, including Google Play, the App Store, and F-Droid. Before publishing, you must also meet the following requirements.

- Change the app's name, icon, and identifier.
- Configure API keys specifically for the fork or let users supply their own. Otherwise, disable the integration. The fork must not fetch or use the official app's keys from any source, including `/api/v1/app-config`.
- Next to the download, provide a link to the source code for that exact version along with build instructions.
- In the "About" section, credit the original author (Sefinek), label the version as unofficial, and include the license and links to the original repository and the source code for this version.

You may not monetize the app or any modifications to it. This prohibition covers advertising, paid features, sponsorships, and fundraising to maintain a fork, even if the funds only cover hosting costs. Permitted activities include publishing independent ad-supported tutorials, receiving payment for internal IT support for the official version, and receiving general support for your work as a creator when that support is unrelated to the app.

If you violate the license terms, your rights under the license terminate automatically. Stop distributing the app and promptly correct the violation. For a first violation only, your rights are automatically reinstated if you fully correct the violation within 30 days of becoming aware of it. After that deadline or for any subsequent violation, you also need written confirmation of reinstatement from the copyright holders. See Section 7 of the [license](apps/mobile/LICENSE) for details.

Have an idea for improving the map? [Share it on GitHub](https://github.com/meshcore-profiles/map/issues) or [open a pull request](https://github.com/meshcore-profiles/map/pulls). By contributing changes to the mobile app, you agree to their use in free official releases under the terms of Section 6 of the license.
