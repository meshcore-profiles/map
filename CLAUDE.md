# CLAUDE.md

Map of MeshCore network nodes. Node.js/Express backend (ESM), plain-JS frontend (ES modules, no framework or bundler) on MapLibre GL JS, and an Expo app. Node data comes from `map.meshcore.io`, cached in Redis by `meshcore-profiles/cronjobs`.

One codebase serves two sites, chosen by request host (`apps/web/config/sites.js`, shared settings in `packages/core/src/sites.js`):
- `mapa.meshcorepolska.org` - Polish, default region `pl`.
- `map.meshcoreprofiles.com` - global, default region `all`, default language English.

## Layout and commands

- npm workspaces, Node.js 26+. Web paths below are relative to `apps/web`; `apps/`, `packages/`, `global/`, `locales/` and `tools/` are relative to the repo root.
- `packages/core` is shared plain-ESM logic without DOM or map library dependencies. The browser imports it as `/core/<file>.js`, Node.js and the app as `@meshcore-map/core/*`.
- Shared map links (what the tools put into an address and how it is read back) live in `packages/core/src/links.js`; the website and the app both go through it.
- Pages carry only the translations `apps/web/utils/clientBundle.js` picks; a new app-only locale file or a namespace needed by `/embed` goes there.
- From the root: `npm test` (core, web and app tests; app tests cover only modules free of React Native; web tests must not need Redis, MongoDB or a listening port), `npm run lint`.
- The web release version (`x.y.z+YYYYMMDD`) lives in the root `package.json`, the app's in `apps/mobile/app.json`.
- `.env` sits in the repo root and is documented in `.env.example`. Scripts reading environment variables import `loadEnv.js` first.
- Production: PM2 process `mcmap` (`ecosystem.config.js`), deployed with `npm run update`.
- `npm run indexnow` (manual, after a deploy) submits the sitemaps of both domains to IndexNow with the key file `apps/web/public/<key>.txt`; it calls an external service, so it needs explicit user authorization.
- App development: `npm run mobile:dev` gives phones on adb live JS changes; native changes (Kotlin, `app.json`, config plugins, native dependencies) need `npm run mobile:install`. `npm run mobile:bundle` verifies Android bundling.
- `npm run mobile:release-notes [-- <version>]` (`global/tools/play-release-notes.js`) writes the Google Play release notes of the app version from `locales/{en,pl}/mobile/appChangelog.json` to `locales/changelogs/<version>.txt`.

## `global` submodule

Shared verbatim by every MeshCore backend repo (`cronjobs`, `meshcoreprofiles.com`, `flasher.meshcoreprofiles.com`, `meshcorepolska.org`, this one), possibly at different commits, so treat changes there as changes to a shared library. Its `services/axios.js` takes the User-Agent from this repo's `package.json`.

## Backend

- Middleware order in `index.js` matters: site resolution and the language prefix come before `languageNegotiation`, which must run before `language`.
- SEO is shared by all MeshCore sites and lives in `global`: `utils/seo.js` (`createSeo`, `ORGANIZATIONS`: the only place for organization data and JSON-LD), `views/seo-head.ejs` (the only set of title/meta/canonical/OG/Twitter/JSON-LD tags), `utils/sitemap.js`, `utils/robots.js`, `middleware/noindex.js` (all of `/api`), plus the `middleware/timeout.js` and `middleware/rateLimit.js` factories. Never rebuild any of this locally. Here `apps/web/utils/seo.js` only adapts view locals. `robots.txt` (`routes/Index.js`) allows crawlers only the endpoints needed to render the map (`/api/v1/nodes`, `/api/v1/radio-presets`); a new endpoint required at startup needs its own `allow` entry.
- Every endpoint lives under `/api/v1`. The public ones are listed in the README. `/api/v1/nodes` serves the cached set as it is; `cronjobs` drops the upstream contact links (`l`), because the website and the app build the contact link, QR code and "Add contact" button from the node (`packages/core/src/contact.js`). The server compresses it (`utils/nodeBundles.js`, handlers in `utils/nodeHandlers.js`). `/api/v1/health` answers 503 once the cached nodes stop being refreshed. Download progress is measured against `X-Data-Length` (the decoded size), never `Content-Length`.
- The frontend never calls the upstream radio presets API directly; `/api/v1/radio-presets` reads what `cronjobs` stores in Redis.
- `/api/v1/repeater-stats` has CORS `*` and is used by meshcorepolska.org.
- The MeshCore Flasher closed alpha signup (form and `/api/v1/tester-signup`) was removed; its styles (`components/tester.css`) are kept on purpose.
- `#play-banner` in `views/index.ejs` advertises the map app (`playBanner`) or, on a site without it, MeshCore Flasher (`flasherPlayBanner`, off until that app is public on Google Play).
- `config/features.js` toggles features for both web and app.

## i18n and CSS

- A site's default language has no URL prefix (`poland`: `en` lives under `/en`; `global`: `pl` under `/pl`).
- `locales/{pl,en}/*.json` feed the web and the app; both languages must keep identical files and keys. The app-only files (`mobile.json`, `onboarding.json`, `location.json`, `offlineAreas.json`, `appChangelog.json`) live in `locales/{pl,en}/mobile/`, which the server does not load and the website must not use; `changelog.json` is the site's. A namespace is its file name, wherever the file lies.
- Namespaces follow features, keys are nested camelCase (`settings:showScale.label`, `.desc`); suffixes: `title` (heading), `Tooltip`, `AriaLabel`, `desc`. Tooltip-only texts end with `Tooltip` (or sit under `tooltip(s)`), screen-reader-only ones with `AriaLabel`. Texts are whole sentences with `{{placeholders}}`, never glued from fragments. Plurals use i18next suffixes (`_one`, `_few`, `_many`, `_other`) picked by a numeric `count`; pass a formatted number under another name. `packages/core/test/locales.test.js` checks parity, plural forms and the keys written out in the sources.
- Register new CSS files in `views/partials/stylesheets.ejs`; load order matters.

## Frontend

- Entry: `public/js/map.js`. `views/index.ejs` injects `window.MAP_CONFIG`. `public/js/` modules expose `init*` factories that bind elements by ID.
- The import map and the `modulepreload` list of a page come from `utils/modules.js`, which reads the imports once at server start: a new package imported by name goes into its `IMPORT_MAP`, a new page entry into `ENTRIES`.
- Zoom levels in links, saved views, clustering and `basemap-config.js` are those of 256 px tiles, one above MapLibre's. Convert only through `public/js/map-view.js` and `packages/core/src/sites.js`; never pass `map.getZoom()` around.
- MapLibre blurs raster tiles near half zoom levels, and "@2x" ones at a display scaling between 100% and 200%: `showBasemap` sets `zoomSnap` (a third of a level, also the step of the wheel) and a denser canvas. Vector maps zoom freely.
- Our own shapes go through `public/js/overlays.js`: a basemap change replaces the whole style, and it puts them back in their order. Anything that must cover the nodes (points and labels of the tools) is a marker (`map-marks.js`), because markers lie above every layer.
- MapLibre writes `transform` and `opacity` of a marker element, so CSS transforms belong on a child. It also reports clicks on markers as map clicks: use `onBackgroundClick`.
- Only `show` of `public/js/node-view.js` opens node popups.
- Tools that pick a point on the map share one picker slot (`setPicker` in `map.js`).
- Nodes are drawn by `public/js/node-layer.js` over a Supercluster index (`cluster-index.js`), rebuilt on every change of the shown set. Markers exist only for what is in view: never keep one on a node, ask the layer (`reveal`). Nodes sharing a position stay a cluster at every zoom and spread out on a click.
- Desktop node popups lie between `#stats-bar` and `#fab-stack` (z-index in `css/map/maplibre.css`; `.maplibregl-canvas-container` is isolated, so the z-indexes of markers stay inside it). `panPopupIntoView` makes room for them, and `.node-qr` has a fixed size to keep popup height stable.
- Basemaps and their providers are configured in one object, `MAP_PROVIDERS` of `packages/core/src/basemap-config.js`; `BASEMAP_PRIORITY` sets the default and fallback (the app defaults to OpenFreeMap, the only map it can save for offline use). The MapTiler Hybrid style IDs are per site in `packages/core/src/sites.js` and are bundled into app builds.
- `MAP_PROVIDERS` flags (`permanentCache`, `offline`) follow the providers' terms; check the linked terms before changing one, and keep `ZASADY-DOSTAWCOW-MAP.md` in step: it holds only the terms, for any project, so nothing about this one belongs there. `basemap-config.js` has no comments on purpose. Terms that say nothing about a flag mean `false`; the exception is Humanitarian OSM, cached like CyclOSM (same operator, whose rules require a cache). Each `BASEMAP_PRIORITY` list needs a map without a key, so a refused key never leaves an empty screen. Where the app cannot turn tile prefetching off (anything without `modules/map-offline`, so iOS), providers with `forbidsPrefetch` are left out.
- The order of the providers and their maps in `MAP_PROVIDERS` is the order of the switcher (within a category) and of the key settings; it has nothing to do with `BASEMAP_PRIORITY`. Map names are saved as the user's choice, so do not rename them.
- `packages/core/src/opentopomap.json` is an adapted copy of the OpenTopoMap style (CC BY-SA: keep `metadata.changes` current). Its fonts must be ones the OpenFreeMap glyph server has, because the node layers of the app draw with the glyphs of the shown style. A new tile, sprite or glyph host also needs an entry in `TILE_HOSTS` (`index.js`).
- The globe and 3D terrain (`public/js/map-perspective.js`, website only) survive a basemap change, and changing the view never moves the map. The relief has its own switch, remembered per view. Heights are drawn to scale, never exaggerated, and only street maps get our shading (the others have their own). The bounds of a tilted map reach the horizon, so nothing may be drawn for all of `map.getBounds()`; `node-layer.js` limits its reach.
- In the 3D terrain view nodes stand as masts with their names (`public/js/node-masts.js`, `css/map/masts.css`): drawn with CSS on the ordinary markers, not as WebGL models, so clicks, focus and popups stay the same. The size of the icon and the place of the name are in both files; `public/js/node-names.js` (with `css/map/node-names.css`) decides which names fit, there and on a 2D map.
- The hover effect of a node (`css/map/node-hover.css`) animates only the registered property `--node-hover`, never `transform`: the masts follow the map through `transform`, so a transition there would lag behind it.
- Every choice of the "Appearance" settings is a `data-*` attribute of `<html>` styled in `css/components/appearance.css`; the script in the head of `views/index.ejs` applies the saved ones before the first paint. The accent color never overrides the mourning theme. It replaces every `--red*` variable, so errors, warnings and deletion use `--danger*` instead.
- The search for places (`packages/core/src/places.js`) uses the public Photon server, whose terms ask for fair use: wait for a pause in typing, and never send typed coordinates or node keys there (the center of the map goes rounded to 0.1 degree).
- The view, tilt and heading in a link (`parseCamera` in `packages/core/src/links.js`) are not saved as the visitor's own choice.
- The app shows CARTO, Esri and VersaTiles online only: their sources are `volatile`, and for a vector style `packages/core/src/vector-styles.js` also keeps its other documents out of the native cache (icons are dropped with the sprite).
- A failing map changes only what is shown in the session; the web and the app save a choice only after the map loads.
- GitHub Actions: the files in `.github/workflows` only hold triggers and inputs; the jobs are reusable workflows in `meshcore-profiles/.github` (`node-ci`, `mobile-build`, `mobile-release`, `assign-owner`), shared by every MeshCore repo, so a change there affects all of them and goes out first. The toolchain setup of every native build is its `setup-mobile` action. `mobile.yml` builds Android when the app or `packages/*/src` change, and iOS only when started by hand with its `ios` box ticked; `release.yml` adds the IPA the same way.
- Never hand-edit `public/vendor/**`: `npm run vendor` (`apps/web/scripts/vendor.js`) generates it from the exact versions in the `devDependencies` of `apps/web` (see `public/vendor/README.md`). CI fails when the files differ; `msgpackr` and `uqr` must be the same version in the app.

## Mobile app

- Needs a dev build (Expo Go lacks MapLibre Native).
- The setup guide (`src/onboarding`) uses the global theme and its number of steps must not change on the way. The user starts node and offline map downloads explicitly there (only the small radio presets come by themselves). It can be opened again from the settings (`guideOpen`, not saved).
- The app reads the device's location only in the foreground and keeps the coordinates on the device (`settings.location`).
- The app works from its saved copy of the nodes and downloads again by age (`packages/core/src/nodes-refresh.js`); it keeps the copy when a set it fetched on its own is far smaller. Synchronization is `packages/core/src/nodes-sync.js` (one run at a time; a region without a saved copy becomes current only once its nodes are here), saving and replacing the copy `packages/core/src/nodes-store.js`.
- The app builds the node deletion `mailto:` itself (`packages/core/src/deletion.js`), without the Turnstile captcha used on the web. The recipient is re-checked in `public/js/node-deletion.js`.
- The app talks to the site of its region (`origin` in `packages/core/src/sites.js`): API, map Referer and shared links, so a key restricted by referrer must allow both. The map Referer goes to Esri and MapTiler only: OpenStreetMap forbids it from native apps, and CARTO gets the app's identity instead.
- The app gets only `ESRI_API_KEY_MOBILE`, `MAPTILER_API_KEY_MOBILE` and `CARTO_API_KEY_MOBILE` from `/api/v1/app-config`, with no fallback to the site's referrer-restricted keys. A domain-restricted key is refused on localhost.
- The local Expo module `modules/system-bars` hides the Android navigation bar. A swipe must bring it back to stay (never the transient behavior, which draws it over the content without insets), so panels pad by the real `insets.bottom`, measured in their own window (`OverlayModal` has its own `SafeAreaProvider`). The module also turns off the system's contrast backing, which otherwise adds up across dialog windows; `SystemBarShade` darkens the map behind the bar instead.
- `modules/gnss-status` (local Expo module, Android only) listens only while a location panel is shown in the foreground and keeps nothing.
- `modules/mouse-wheel` (local Expo module, Android only) passes on the scroll events no native view took, for zooming the map under the pointer (`packages/core/src/wheel-zoom.js`).
- `apps/mobile/android` is generated and `expo prebuild` wipes it: native changes go into config plugins (`apps/mobile/plugins`, listed in `app.json`) or a local module. A release build bundles again only for files Gradle knows of; folders outside `apps/mobile` that the bundle uses are listed in `global/mobile/plugins/withBundleInputs.mjs` and its `folders` option in `app.json`.
- `global/mobile` holds the components, animation helpers and config plugins shared with the MeshCore Flasher app (`@mobile/...`; they reach this app's `src` as `@app/...`): never build a local version of one, and check both apps after a change there. The rules and what an app has to provide are in `global/README.md`.
- Radio presets are saved on the device and only a usable list replaces the saved copy (`packages/core/src/radio-presets.js`).
- Keep both threads free: long work over the whole node set (decoding, search) runs in slices on the JS thread, node features are written as text once per node, and native work that takes a while stays off the UI thread and the queue shared by Expo modules.
- Offline areas are OpenFreeMap only (`packages/core/src/offline-areas.js`, limits of its terms in `basemap-config.js`). All saved areas share one pinned style and tile version (`src/data/offlineAreas.js`). The local Expo module `modules/map-offline` (Android only) puts them into the map database and caps parallel requests; it relies on internals of the MapLibre binding, so check it when upgrading that. It also turns off MapLibre's tile prefetching (the OpenStreetMap tile policy forbids it) and reports the stored tile sizes (`packages/core/src/map-cache.js` splits them by map) from a separate process: MapLibre bundles its own SQLite, so never open its database from the app's process.
- MeshCore must work in a crisis: the app never deletes cached map data on its own (no expiry, no periodic clearing). A map whose data may not stay on the device is not stored at all (online only) or not offered.
- A tool that needs a particular map (picking an offline area needs OpenFreeMap) shows it with `previewBasemap` of `screens/useBasemap.js`, which never replaces the saved choice.
- Animations follow the system scales: run them through `animate` of `@mobile/ui/motion`, and pass `motionDuration(ms)` to camera moves and other native transitions. Off means the transition or the animator scale is 0.
- Do not hardcode colors: use `useTheme()` (`packages/core/src/themes.js`, kept equal to `apps/web/public/css/themes/*.css` by a test) and `packages/core/src/colors.js`.
- Build styles from the tokens in `src/theme.js` (`radius`, `typography`, `control`, `card`, `surface`, `tint`).
- Vibration goes through `@mobile/ui/haptics`. `Touchable` and toasts already vibrate, so callers do not repeat it. A new kind of message vibration needs its own rhythm, not only another strength.
- Every message over the map is a `ui/Notice.js`: toasts through `useToast`, lasting ones as children of the screen's `ToastViewport`. Messages that can be closed are swiped away upward (`ui/SwipeUpDismiss.js`), without a close icon. `OverlayModal` has its own viewport, because a native modal covers the screen.
- Generated files: after changing `apps/web/public/icons/*.svg` run `npm run icons` (`src/ui/iconData.js`); marker badges come from `npm run badges`, and `mast.svg` (the lattice mast of the 3D view, one frame per heading) from `npm run mast`. The size and number of its frames are repeated in `css/map/masts.css` and `node-masts.js`.
- Developer tools (`components/DeveloperSection.js`, plain English, not translated) are shown in the settings of development builds only (`__DEV__`; there is no way to unlock them in a release, so users cannot send test crashes to Bugsnag).
- Privacy invariant: error reporting (`src/bugsnag.js`) requires user consent (given in the guide or the settings; no other prompt, so it is off for anyone who was not asked) and production, and strips user, device identity and breadcrumbs. Keep it that way. The key is built into the app by `app.config.mjs` (`BUGSNAG_API_KEY`: the root `.env`, else the environment; a secret in the release workflow), the server does not hand it out. `release.yml` uploads the Android source map.
