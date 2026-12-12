# CLAUDE.md

Map of MeshCore network nodes. Node.js/Express backend (ESM), plain-JS frontend (ES modules, no framework or bundler) on Leaflet and MapLibre GL, and an Expo app. Node data comes from `map.meshcore.io`, cached in Redis by `meshcore-profiles/cronjobs`.

One codebase serves two sites, chosen by request host (`apps/web/config/sites.js`, shared settings in `packages/core/src/sites.js`):
- `mapa.meshcorepolska.org` - Polish, default region `pl`.
- `map.meshcoreprofiles.com` - global, default region `all`, default language English.

## Layout and commands

- npm workspaces, Node.js 26+. Web paths below are relative to `apps/web`; `apps/`, `packages/`, `global/`, `locales/` and `tools/` are relative to the repo root.
- `packages/core` is shared plain-ESM logic without DOM or Leaflet dependencies. The browser imports it as `/core/<file>.js`, Node.js and the app as `@meshcore-map/core/*`.
- Shared map links (what the tools put into an address and how it is read back) live in `packages/core/src/links.js`; the website and the app both go through it.
- Pages carry only the translations `apps/web/utils/clientBundle.js` picks; a new app-only locale file or a namespace needed by `/embed` goes there.
- From the root: `npm test` (core, web and app tests; app tests cover only modules free of React Native; web tests must not need Redis, MongoDB or a listening port), `npm run lint`.
- The web release version (`x.y.z+YYYYMMDD`) lives in the root `package.json`, the app's in `apps/mobile/app.json`.
- `.env` sits in the repo root and is documented in `.env.example`. Scripts reading environment variables import `loadEnv.js` first.
- Production: PM2 process `mcmap` (`ecosystem.config.js`), deployed with `npm run update`.
- `npm run indexnow` (manual, after a deploy) submits the sitemaps of both domains to IndexNow with the key file `apps/web/public/<key>.txt`; it calls an external service, so it needs explicit user authorization.
- App development: `npm run mobile:dev` forwards Metro to every phone connected over adb (`global/tools/adb-wifi.js --reverse`) and starts it, so JS changes reach a development build live; `npm run mobile:install` builds and installs the development build (needed after native changes: Kotlin, `app.json`, config plugins, native dependencies); `npm run mobile:wifi` switches a phone on the cable to adb over Wi-Fi, which frees its USB port; `npm run mobile:deps` checks dependency versions against Expo; `npm run mobile:bundle` verifies Android bundling.
- `npm run mobile:release-notes [-- <version>]` (`global/tools/play-release-notes.js`) writes the Google Play release notes of the app version from `locales/{en,pl}/mobile/appChangelog.json` to `locales/changelogs/<version>.txt`.

## `global` submodule

Shared verbatim by every MeshCore backend repo (`cronjobs`, `meshcoreprofiles.com`, `flasher.meshcoreprofiles.com`, `meshcorepolska.org`, this one), possibly at different commits, so treat changes there as changes to a shared library. Its `services/axios.js` takes the User-Agent from this repo's `package.json`.

## Backend

- Middleware order in `index.js` matters: site resolution and the language prefix come before `languageNegotiation`, which must run before `language`.
- SEO is shared by all MeshCore sites and lives in `global`: `utils/seo.js` (`createSeo`, `ORGANIZATIONS`: the only place for organization data and JSON-LD), `views/seo-head.ejs` (the only set of title/meta/canonical/OG/Twitter/JSON-LD tags), `utils/sitemap.js`, `utils/robots.js`, `middlewares/noindex.js` (all of `/api`), plus the `middlewares/timeout.js` and `middlewares/rateLimit.js` factories. Never rebuild any of this locally. Here `apps/web/utils/seo.js` only adapts view locals. `robots.txt` (`routes/Index.js`) allows crawlers only the endpoints needed to render the map (`/api/v1/nodes`, `/api/v1/radio-presets`); a new endpoint required at startup needs its own `allow` entry.
- Every endpoint lives under `/api/v1`. The public ones are listed in the README. `/api/v1/nodes` serves the cached set as it is; `cronjobs` drops the upstream contact links (`l`), because the website and the app build the contact link, QR code and "Add contact" button from the node (`packages/core/src/contact.js`). It is compressed by the server (`utils/nodeBundles.js`, handlers in `utils/nodeHandlers.js`). `/api/v1/health` answers 503 once the cached nodes stop being refreshed. Progress is measured against `X-Data-Length` (the decoded size), never `Content-Length`. The app works from its saved copy, downloads again by age and keeps the copy when a set of its own accord is far smaller (`packages/core/src/nodes-refresh.js`). Reading, downloading, canceling and changing the region go through `packages/core/src/nodes-sync.js` (one run at a time; a region without a saved copy becomes current only once its nodes are here). What is saved on the device and what may replace it is `packages/core/src/nodes-store.js`.
- The frontend never calls the upstream radio presets API directly; `/api/v1/radio-presets` reads what `cronjobs` stores in Redis.
- `/api/v1/repeater-stats` has CORS `*` and is used by meshcorepolska.org.
- `POST /api/v1/tester-signup` (sites with `testerSignup`, now the Polish one; banner and dialog in `public/js/tester-signup.js`) saves signups for the MeshCore Flasher closed alpha (its own Turnstile widget, `TESTERS_TURNSTILE_SITEKEY`/`TESTERS_TURNSTILE_SECRET`) into `global/database/models/flasherTesterSignup.model.js`, shared with meshcorepolska.org and the flasher; the flasher's `tools/notify-testers.js` invites them.
- The app builds the node deletion `mailto:` itself (`packages/core/src/deletion.js`), without the Turnstile captcha used on the web. The recipient is re-checked in `public/js/node-deletion.js`.
- The app gets only `ESRI_API_KEY_MOBILE`, `MAPTILER_API_KEY_MOBILE` and `CARTO_API_KEY_MOBILE` from `/api/v1/app-config`, with no fallback to the site's referrer-restricted keys. A domain-restricted key is refused on localhost.
- `config/features.js` toggles features for both web and app.

## i18n and CSS

- A site's default language has no URL prefix (`poland`: `en` lives under `/en`; `global`: `pl` under `/pl`).
- `locales/{pl,en}/*.json` feed the web and the app; both languages must keep identical files and keys. The app-only files (`mobile.json`, `onboarding.json`, `location.json`, `offlineAreas.json`, `appChangelog.json`) live in `locales/{pl,en}/mobile/`, which the server does not load and the website must not use; `changelog.json` is the site's. A namespace is its file name, wherever the file lies.
- Namespaces follow features, keys are nested camelCase (`settings:showScale.label`, `.desc`); suffixes: `title` (heading), `Tooltip`, `AriaLabel`, `desc`. Texts are whole sentences with `{{placeholders}}`, never glued from fragments. Plurals use i18next suffixes (`_one`, `_few`, `_many`, `_other`) picked by a numeric `count`; pass a formatted number under another name. `packages/core/test/locales.test.js` checks parity, plural forms and the keys written out in the sources.
- Register new CSS files in `views/partials/stylesheets.ejs`; load order matters.

## Frontend

- Entry: `public/js/map.js`. `views/index.ejs` injects `window.MAP_CONFIG`. `public/js/` modules expose `init*` factories that bind elements by ID.
- Only `show` of `public/js/node-view.js` opens node popups (`ensurePopup` removes Leaflet's click-to-open). It briefly waits for the owner profile so the popup opens at its final width.
- Tools that pick a point on the map share one picker slot (`setPicker` in `map.js`).
- Nodes are drawn by `public/js/node-layer.js` over a Supercluster index (`cluster-index.js`), rebuilt on every change of the shown set. Markers exist only for what is in view: never keep one on a node, ask the layer (`reveal`). Nodes sharing a position stay a cluster at every zoom and spread out on a click.
- Desktop node popups use a custom `nodePopupPane` outside `mapPane`, between `#stats-bar` and `#fab-stack`, synced by `syncPopupPane`. Popups have `autoPan: false` (`panPopupIntoView` pans), and `.node-qr` has a fixed size to keep popup height stable.
- Basemaps and their providers are configured in `packages/core/src/basemap-config.js` (`WEB_BASEMAP_PRIORITY` and `APP_BASEMAP_PRIORITY` set the default and fallback; the app defaults to OpenFreeMap, the only map it can save for offline use). `MAP_PROVIDERS` flags (`permanentCache`, `offline`) follow the providers' terms; check the linked terms before changing one. Where the app cannot turn tile prefetching off (anything without `modules/map-offline`, so iOS), the providers with `forbidsPrefetch` are left out. A failing map changes only what is shown in the session; the web and the app save a choice only after the map loads. The app shows CARTO and Esri online only: their sources are `volatile`, and for a vector style `packages/core/src/vector-styles.js` also keeps its other documents out of the native cache (Esri icons are dropped with the sprite). The MapTiler Hybrid style IDs are per site in `packages/core/src/sites.js` and are bundled into app builds.
- Never hand-edit `public/vendor/**`; replace files following `public/vendor/README.md`.

## Mobile app

- Needs a dev build (Expo Go lacks MapLibre Native).
- On the first launch, `src/onboarding` guides the user through setup in the global theme. `SetupMap.js` is used to pick or preview the user's location and preview an offline area. During setup, the user starts node and offline map downloads explicitly (the small radio presets come by themselves). The number of setup steps must not change on the way. The guide can be opened again from the settings (`guideOpen`, not saved), where it can be closed at any step. The app reads the device's location only in the foreground and keeps the coordinates on the device in `settings.location`. The user can also pick a location on the map (`src/location`, `packages/core/src/home-location.js`). For field use, the app requests high-accuracy location updates. It uses the best available fix if the search ends before a precise one arrives (`packages/core/src/location-search.js`).
- The location panels show what the satellite receiver sees (`src/location/GnssDetails.js`) through the local Expo module `modules/gnss-status` (Android only). It listens only while such a panel is shown in the foreground and keeps nothing.
- The mouse wheel (an emulator, a device with a mouse) zooms the map under the pointer: the local Expo module `modules/mouse-wheel` (Android only) passes the scroll events no native view took, `src/screens/useMouseWheelZoom.js` moves the camera by `packages/core/src/wheel-zoom.js`.
- `apps/mobile/android` is generated and `expo prebuild` wipes it: native changes go into config plugins (`apps/mobile/plugins`, listed in `app.json`) or a local module. A release build bundles again only for files Gradle knows of; folders outside `apps/mobile` that the bundle uses are listed in `plugins/withBundleInputs.js`.
- Radio presets are saved on the device and refreshed at every launch, on return to the app and as they age (`packages/core/src/radio-presets.js`). Only a usable list replaces the saved copy.
- The wanted map is retried after failures other than a refusal (`screens/useBasemap.js`), and so are the app config and the nodes, so a launch without a connection recovers by itself.
- Keep both threads free: long work over the whole node set (decoding, search) runs in slices on the JS thread, node features are written as text once per node, and native work that takes a while stays off the UI thread and the queue shared by Expo modules.
- Offline areas are OpenFreeMap only (`packages/core/src/offline-areas.js`, limits of its terms in `basemap-config.js`). All saved areas share one pinned style and tile version (`src/data/offlineAreas.js`). The local Expo module `modules/map-offline` (Android only) puts them into the map database and caps parallel requests; it relies on internals of the MapLibre binding, so check it when upgrading that. It also turns off MapLibre's tile prefetching (the OpenStreetMap tile policy forbids it) and reports the stored tile sizes (`packages/core/src/map-cache.js` splits them by map) from a separate process: MapLibre bundles its own SQLite, so never open its database from the app's process.
- MeshCore must work in a crisis: the app never deletes cached map data on its own (no expiry, no periodic clearing). A map whose data may not stay on the device is not stored at all (online only) or not offered.
- A tool that needs a particular map (picking an offline area needs OpenFreeMap) shows it with `previewBasemap` of `screens/useBasemap.js`, which never replaces the saved choice.
- Do not hardcode colors: use `useTheme()` (`packages/core/src/themes.js`, kept equal to `apps/web/public/css/themes/*.css` by a test) and `packages/core/src/colors.js`.
- Styles go above the components (`no-use-before-define`). Build them from the tokens in `src/theme.js` (`radius`, `typography`, `control`, `card`, `surface`, `tint`).
- Every message over the map is a `ui/Notice.js`: toasts through `useToast`, lasting ones as children of the screen's `ToastViewport`. Messages that can be closed are swiped away upward (`ui/SwipeUpDismiss.js`), without a close icon. `OverlayModal` has its own viewport, because a native modal covers the screen.
- Generated files: after changing `apps/web/public/icons/*.svg` run `npm run icons` (`src/ui/iconData.js`); marker badges come from `npm run badges`.
- Developer tools (`apps/mobile/src/components/DeveloperSection.js`, plain English, not translated): unlocked by tapping the version at the bottom of the settings seven times (`settings.developer`, kept), they hold crash tests (render, button handler, timer, unhandled promise; in a release build with consent they reach Bugsnag, which also installs the global handler), toasts and an icon gallery.
- Privacy invariant: error reporting (`src/bugsnag.js`) requires user consent (asked once by `src/state/useErrorReporting.js`) and production, and strips user, device identity and breadcrumbs. Keep it that way.
