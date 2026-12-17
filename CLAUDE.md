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
- Every endpoint lives under `/api/v1`. The public ones are listed in the README. `/api/v1/nodes` serves the cached set as it is; `cronjobs` drops the upstream contact links (`l`), because the website and the app build the contact link, QR code and "Add contact" button from the node (`packages/core/src/contact.js`). The server compresses it (`utils/nodeBundles.js`, handlers in `utils/nodeHandlers.js`). `/api/v1/health` answers 503 once the cached nodes stop being refreshed. Download progress is measured against `X-Data-Length` (the decoded size), never `Content-Length`.
- The frontend never calls the upstream radio presets API directly; `/api/v1/radio-presets` reads what `cronjobs` stores in Redis.
- `/api/v1/repeater-stats` has CORS `*` and is used by meshcorepolska.org.
- `POST /api/v1/tester-signup` (sites with `testerSignup`, now the Polish one; banner and dialog in `public/js/tester-signup.js`) saves signups for the MeshCore Flasher closed alpha (its own Turnstile widget, `TESTERS_TURNSTILE_SITEKEY`/`TESTERS_TURNSTILE_SECRET`) into `global/database/models/flasherTesterSignup.model.js`, shared with meshcorepolska.org and the flasher; the flasher's `tools/notify-testers.js` invites them.
- `config/features.js` toggles features for both web and app.

## i18n and CSS

- A site's default language has no URL prefix (`poland`: `en` lives under `/en`; `global`: `pl` under `/pl`).
- `locales/{pl,en}/*.json` feed the web and the app; both languages must keep identical files and keys. The app-only files (`mobile.json`, `onboarding.json`, `location.json`, `offlineAreas.json`, `appChangelog.json`) live in `locales/{pl,en}/mobile/`, which the server does not load and the website must not use; `changelog.json` is the site's. A namespace is its file name, wherever the file lies.
- Namespaces follow features, keys are nested camelCase (`settings:showScale.label`, `.desc`); suffixes: `title` (heading), `Tooltip`, `AriaLabel`, `desc`. Texts are whole sentences with `{{placeholders}}`, never glued from fragments. Plurals use i18next suffixes (`_one`, `_few`, `_many`, `_other`) picked by a numeric `count`; pass a formatted number under another name. `packages/core/test/locales.test.js` checks parity, plural forms and the keys written out in the sources.
- Register new CSS files in `views/partials/stylesheets.ejs`; load order matters.

## Frontend

- Entry: `public/js/map.js`. `views/index.ejs` injects `window.MAP_CONFIG`. `public/js/` modules expose `init*` factories that bind elements by ID.
- Only `show` of `public/js/node-view.js` opens node popups (`ensurePopup` removes Leaflet's click-to-open).
- Tools that pick a point on the map share one picker slot (`setPicker` in `map.js`).
- Nodes are drawn by `public/js/node-layer.js` over a Supercluster index (`cluster-index.js`), rebuilt on every change of the shown set. Markers exist only for what is in view: never keep one on a node, ask the layer (`reveal`). Nodes sharing a position stay a cluster at every zoom and spread out on a click.
- Desktop node popups use a custom `nodePopupPane` outside `mapPane`, between `#stats-bar` and `#fab-stack`, synced by `syncPopupPane`. Popups have `autoPan: false` (`panPopupIntoView` pans), and `.node-qr` has a fixed size to keep popup height stable.
- Basemaps and their providers are configured in `packages/core/src/basemap-config.js` (`WEB_BASEMAP_PRIORITY` and `APP_BASEMAP_PRIORITY` set the default and fallback; the app defaults to OpenFreeMap, the only map it can save for offline use). `MAP_PROVIDERS` flags (`permanentCache`, `offline`) follow the providers' terms; check the linked terms before changing one. Where the app cannot turn tile prefetching off (anything without `modules/map-offline`, so iOS), the providers with `forbidsPrefetch` are left out. A failing map changes only what is shown in the session; the web and the app save a choice only after the map loads. The app shows CARTO and Esri online only: their sources are `volatile`, and for a vector style `packages/core/src/vector-styles.js` also keeps its other documents out of the native cache (Esri icons are dropped with the sprite). The MapTiler Hybrid style IDs are per site in `packages/core/src/sites.js` and are bundled into app builds.
- Never hand-edit `public/vendor/**`; replace files following `public/vendor/README.md`.

## Mobile app

- Needs a dev build (Expo Go lacks MapLibre Native).
- The setup guide (`src/onboarding`) uses the global theme and its number of steps must not change on the way. The user starts node and offline map downloads explicitly there (only the small radio presets come by themselves). It can be opened again from the settings (`guideOpen`, not saved).
- The app reads the device's location only in the foreground and keeps the coordinates on the device (`settings.location`).
- The app works from its saved copy of the nodes and downloads again by age (`packages/core/src/nodes-refresh.js`); it keeps the copy when a set it fetched on its own is far smaller. Synchronization is `packages/core/src/nodes-sync.js` (one run at a time; a region without a saved copy becomes current only once its nodes are here), saving and replacing the copy `packages/core/src/nodes-store.js`.
- The app builds the node deletion `mailto:` itself (`packages/core/src/deletion.js`), without the Turnstile captcha used on the web. The recipient is re-checked in `public/js/node-deletion.js`.
- The app talks to the site of its region (`origin` in `packages/core/src/sites.js`): API, map Referer and shared links, so a key restricted by referrer must allow both.
- The app gets only `ESRI_API_KEY_MOBILE`, `MAPTILER_API_KEY_MOBILE` and `CARTO_API_KEY_MOBILE` from `/api/v1/app-config`, with no fallback to the site's referrer-restricted keys. A domain-restricted key is refused on localhost.
- The Android navigation bar is hidden by the local Expo module `modules/system-bars` (`ui/NavigationBarHider.js`: while a panel is open, per setting or in the guide). A swipe brings it back to stay (never the transient behavior, which draws it over the content without insets), so panels pad by the real `insets.bottom`, measured in their own window (`OverlayModal` has its own `SafeAreaProvider`). The module also turns off the system's contrast backing: otherwise every dialog window gets one and they add up; `SystemBarShade` darkens the map behind the bar instead.
- `modules/gnss-status` (local Expo module, Android only) listens only while a location panel is shown in the foreground and keeps nothing.
- `modules/mouse-wheel` (local Expo module, Android only) passes on the scroll events no native view took, for zooming the map under the pointer (`packages/core/src/wheel-zoom.js`).
- `apps/mobile/android` is generated and `expo prebuild` wipes it: native changes go into config plugins (`apps/mobile/plugins`, listed in `app.json`) or a local module. A release build bundles again only for files Gradle knows of; folders outside `apps/mobile` that the bundle uses are listed in `plugins/withBundleInputs.js`.
- Radio presets are saved on the device and only a usable list replaces the saved copy (`packages/core/src/radio-presets.js`).
- A failed map (other than a refusal), the app config and the nodes are retried, so a launch without a connection recovers by itself.
- Keep both threads free: long work over the whole node set (decoding, search) runs in slices on the JS thread, node features are written as text once per node, and native work that takes a while stays off the UI thread and the queue shared by Expo modules.
- Offline areas are OpenFreeMap only (`packages/core/src/offline-areas.js`, limits of its terms in `basemap-config.js`). All saved areas share one pinned style and tile version (`src/data/offlineAreas.js`). The local Expo module `modules/map-offline` (Android only) puts them into the map database and caps parallel requests; it relies on internals of the MapLibre binding, so check it when upgrading that. It also turns off MapLibre's tile prefetching (the OpenStreetMap tile policy forbids it) and reports the stored tile sizes (`packages/core/src/map-cache.js` splits them by map) from a separate process: MapLibre bundles its own SQLite, so never open its database from the app's process.
- MeshCore must work in a crisis: the app never deletes cached map data on its own (no expiry, no periodic clearing). A map whose data may not stay on the device is not stored at all (online only) or not offered.
- A tool that needs a particular map (picking an offline area needs OpenFreeMap) shows it with `previewBasemap` of `screens/useBasemap.js`, which never replaces the saved choice.
- Animations follow the system scales: run them through `animate` of `ui/motion.js`, and pass `motionDuration(ms)` to camera moves and other native transitions. Off means the transition or the animator scale is 0.
- Do not hardcode colors: use `useTheme()` (`packages/core/src/themes.js`, kept equal to `apps/web/public/css/themes/*.css` by a test) and `packages/core/src/colors.js`.
- Styles go above the components (`no-use-before-define`). Build them from the tokens in `src/theme.js` (`radius`, `typography`, `control`, `card`, `surface`, `tint`).
- Vibration goes through `ui/haptics.js`, a file identical with the flasher app's (`flasher.meshcoreprofiles.com/apps/mobile/src/ui/haptics.js`): `Touchable` does `tap` by default, toasts vibrate by status (so callers do not repeat it), `developer` and `crash` are special patterns. Touch feedback is `expo-haptics`; messages and the special ones use React Native's `Vibration` with a rhythm of their own each, so a new kind needs a new rhythm, not only another strength.
- Every message over the map is a `ui/Notice.js`: toasts through `useToast`, lasting ones as children of the screen's `ToastViewport`. Messages that can be closed are swiped away upward (`ui/SwipeUpDismiss.js`), without a close icon. `OverlayModal` has its own viewport, because a native modal covers the screen.
- Generated files: after changing `apps/web/public/icons/*.svg` run `npm run icons` (`src/ui/iconData.js`); marker badges come from `npm run badges`.
- Developer tools (`components/DeveloperSection.js`, plain English, not translated) are shown in the settings of development builds only (`__DEV__`; there is no way to unlock them in a release, so users cannot send test crashes to Bugsnag).
- Privacy invariant: error reporting (`src/bugsnag.js`) requires user consent (given in the guide or the settings; no other prompt, so it is off for anyone who was not asked) and production, and strips user, device identity and breadcrumbs. Keep it that way. The key is built into the app by `app.config.js` (`BUGSNAG_API_KEY`: the root `.env`, else the environment; a secret in the release workflow), the server does not hand it out. Each report names the commit, build number, local time with its zone, language and server; `release.yml` uploads the Android source map. The crash screen has the same layout and data as the flasher app's.
