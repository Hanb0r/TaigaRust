# TaigaRust Project Context

TaigaRust 3.2.4 for Windows x64. See the root README for setup in English and `TaigaRust/README.md` for the Russian guide.

## 1. Purpose

TaigaRust is a single-user Windows desktop app for managing a local anime library, linking Shikimori, and finding Russian-language releases.

- Search Shikimori anime and seasonal charts.
- Add titles and edit status, progress, score, and notes.
- Sync manually or automatically send watched episodes to Shikimori.
- Play the next local episode from a library card or the title details and track progress.
- Detect playback from supported player and streaming browser window titles.
- Mark episodes watched automatically or manually.
- Search RSS, Nyaa, AniLiberty, RuTor, and RuTracker.
- Save `.torrent` files or open validated magnet links in a torrent client.
- Import JSON or MyAnimeList XML and export the local library.
- Configure themes, watch folders, the torrent folder, and RSS filters.

Shikimori accounts share the local library. Switching accounts can restore locally deleted entries from the server.

Typical workflows:

1. Run `TaigaRust.exe`, open Search and Seasons, search Shikimori, and add anime with a status.
2. Open Library, filter by status/title/genre or change sort order, then edit progress/score/notes.
3. Create a Shikimori OAuth app, sign in under Settings, and run pull, push, or full sync.
4. Enable detection, play media in a supported player with an informative window title, and confirm the match.
5. Open an anime card, select Find Torrents, then open a result page or download a `.torrent`.
6. Import JSON/MAL XML, review the list, then optionally push local changes to Shikimori.

## 2. Stack

### Languages and Versions

- Backend: Rust `edition = "2024"`, package `taigarust` `3.2.4` in `TaigaRust/Cargo.toml`.
- Frontend: plain HTML/CSS/JavaScript, no npm project or framework.

### Rust Dependencies in `TaigaRust/Cargo.toml`

Direct runtime dependencies:

- `anyhow = 1`: errors and context.
- `serde_json = 1`: generic JSON storage and API values.
- `regex = 1`: window titles, names, and RuTor HTML.
- `ureq = 2.12` with `native-tls`, `json`, `gzip`: synchronous HTTP.
- `native-tls = 0.2`: HTTP agent TLS connector.
- `url = 2`: URLs, query parameters, form encoding.
- `roxmltree = 0.20`: RSS/XML and MAL XML.
- `scraper = 0.22`: RuTracker HTML.
- `windows-sys = 0.59` supports DPAPI, windows, processes, shell launches and the taskbar. `Win32_System_Registry` enables the `ShellExecuteExW` bindings.
- `serde_bencode = 0.2`: downloaded BitTorrent file validation.
- `tauri = 2` with `wry`, `image-ico`, `custom-protocol`: window, WebView2, IPC.

Dev/build dependencies:

- `tiny_http = 0.12`: local HTTP servers for Shikimori and Jackett tests.
- `tauri-build = 2`: `build.rs`.

`TaigaRust/Cargo.lock` pins `tauri 2.13.1`, `tauri-build 2.8.1`, `ureq 2.12.1`, `scraper 0.22.0`, `roxmltree 0.20.0`, `serde_bencode 0.2.5`, `windows-sys 0.59.0`, `tiny_http 0.12.0`, and transitive Tauri/Wry/WebView2 dependencies.

### Tauri and WebView

`TaigaRust/tauri.conf.json`: Tauri 2, `frontendDist: "web"`, `withGlobalTauri: true`, product `TaigaRust`, ID `app.taigarust.desktop`, version `3.2.4`, bundling disabled (`active: false`). `main.rs` creates the main window programmatically. No windows are declared in config.

Wry requires Microsoft Edge WebView2 Runtime. Profile: `%APPDATA%\TaigaRust\webview2`. JavaScript uses Tauri IPC without a local HTTP listener. Distribute only `TaigaRust.exe`. The loader is statically linked, so no adjacent `WebView2Loader.dll` is needed.

### Frontend

- `web/index.html`: static markup for four screens.
- `web/app.js`: state, navigation, rendering, forms, IPC, inline SVG icons.
- `web/styles.css`: themes, layout, cards, modals, release table, responsive rules.

No external frontend libraries.

### External APIs and Services

- Shikimori REST: `https://shikimori.io/api/...`.
- GitHub Releases for TaigaRust updates via `https://api.github.com/repos/Hanb0r/TaigaRust/releases/latest`.
- Shikimori GraphQL genres: `https://shikimori.io/api/graphql`.
- Shikimori OAuth: `https://shikimori.io/oauth/token`.
- Nyaa RSS: `https://nyaa.si/?page=rss&c=1_0&f=0&q=...`.
- AniLiberty release search: `https://anilibria.top/api/v1/app/search/releases` plus release RSS.
- RuTor HTML search: `https://rutor.info`. Downloads: `https://d.rutor.info`.
- RuTracker public HTML search: `http://rutracker.ru`.
- Jackett: user-configured local RuTracker Torznab endpoint only.
- Windows ShellExecute/DPAPI/EnumWindows and Microsoft Edge WebView2 Runtime.

Source review found no embedded API keys or passwords. DPAPI encrypts the user’s Shikimori Client Secret and tokens in the session. The library is plaintext JSON.

## 3. Project Structure

### Application source

- `.gitignore` excludes the optional toolchain, build products, generated schemas, local data, exports, backups and logs.

- `TaigaRust/src/main.rs`: entry point, JSON store, IPC router, library, settings, Tauri window, background jobs.
- `TaigaRust/src/updater.rs` handles release checks, verified downloads, the Windows update helper and offline fixtures.
- `TaigaRust/src/backup.rs`: MAL XML/JSON import and export.
- `TaigaRust/src/detector.rs`: Windows enumeration, filename parser, playback monitor.
- `TaigaRust/src/feeds.rs`: RSS/HTML/Jackett search, filters, release storage, torrent downloads.
- `TaigaRust/src/shiki.rs`: Shikimori REST/GraphQL/OAuth, DPAPI, sync.
- `TaigaRust/src/taskbar.rs`: manages Windows taskbar and notification area icons.
- `TaigaRust/src/ui_test.rs`: feature-gated real WebView2 window test.
- `TaigaRust/web/index.html`: static UI shell.
- `TaigaRust/web/app.js`: frontend code.
- `TaigaRust/web/styles.css`: styles.
- `TaigaRust/tests/webview.js`: browser UI test.
- `TaigaRust/assets/`: `TaigaRust.ico`, RC file, theme icons embedded by Rust via `include_bytes!`.
- `TaigaRust/gen/schemas/`: generated Tauri capabilities/ACL schemas outside the application API.
- `TaigaRust/Cargo.toml`: package, dependencies, `ui-test` feature.
- `TaigaRust/Cargo.lock`: pinned dependency graph.
- `TaigaRust/tauri.conf.json`: Tauri/WebView/CSP/product ID.
- `TaigaRust/build.rs`: rebuild on `web`/`assets` changes, invoke `tauri_build`.
- `TaigaRust/build.ps1`: release checks, optional UI test, EXE copy.
- `TaigaRust/README.md`: launch, Shikimori, genres, storage, build.

Tauri embeds `web/` in `main.rs`. `app.js` calls the sole command `request`, which dispatches `/api/...` to `main.rs`, `updater.rs`, `shiki.rs`, `feeds.rs`, `backup.rs`, and `detector.rs`. `build.rs` tells Cargo to watch `web` and `assets`.

### Support Directory: `RustTools`

Optional local GNU Rust toolchain, MinGW and test caches. This directory is ignored and is unnecessary for a standard Cargo build.

## 4. Architecture

### Entry Point

`src/main.rs::main()` checks `--enrich-genres` and calls `run(genres_only)`. `run()` creates the data directory, holds `app.lock` via `try_lock`, loads `library.json` into global JSON `DB`, starts background genre enrichment, and creates the Tauri window.

Normal startup errors use Windows `MessageBoxW`. `--enrich-genres` prints errors to the console and calls `exit(1)`.

### Backend

One Rust process: `DB` is a global `Mutex<V>`, `REV` is the revision, `NOW` tracks the detected window, and `GENRE_JOB` tracks genre enrichment. Shared `HTTP: LazyLock<ureq::Agent>` uses `TaigaRust/3.2.4`, a 22-second timeout, and `native-tls`.

### Frontend

`DOMContentLoaded` calls `init()` in `web/app.js`. It loads `/api/bootstrap`, applies the theme, polls `/api/events` every 2.5s, and opens Library. `go(page)` shows `page-library`, `page-discover`, `page-torrents`, or `page-settings`.

### Frontend/Backend API

`web/app.js::api()` serializes the body to `raw` and calls:

```text
window.__TAURI__.core.invoke('request', { path, method, raw })
```

`main.rs::request()` runs `dispatch()` in `tauri::async_runtime::spawn_blocking` to keep network/file I/O off the WebView2 event loop. `dispatch()` requires `/api/`, caps raw bodies at 32 MB, parses the query, and calls `route()`.

Main routes:

- `GET /api/status` returns the application version over Tauri IPC.
- `GET /api/update/status`, `POST /api/update/check`, `POST /api/update/download` and `POST /api/update/install` return update snapshots. Bootstrap and events include `update` with its own revision, state, release details, byte counts, install eligibility and error code.
- `/api/bootstrap`, `/api/events`
- `/api/library`, `/api/library/:id`, `/api/library/:id/progress`, `/api/library/:id/refresh`, `/api/library/enrich-genres`
- `GET /api/library` computes `next_episode` and `has_next_episode` per item. `GET /api/library/:id/next-file` returns `{episode, available, active}`.
- `POST /api/library/:id/play` accepts an optional `episode` to guard against stale progress. The backend resolves the file, rejects duplicate sessions per title and returns `{ok: true}` on launch.
- `/api/anime/search`, `/api/anime/season`, `/api/anime/genres`, `/api/anime/details/:id`
- `/api/sync/shikimori`, `/api/sync/shikimori/login`, `/api/sync/shikimori/logout`
- `/api/settings`, `/api/players`, `/api/detector/test`, `/api/detector/dismiss`, `/api/detector/resolve`
- `/api/feeds`, `/api/feeds/:id`, `/api/feeds/:id/fetch`, `/api/feeds/fetch-all`
- `/api/releases`, `/api/releases/:id/download`, `/api/library/:id/torrents`
- `/api/rutracker`, `/api/export/save`, `/api/import/json`, `/api/import/mal`
- `/api/system/open-url`, `/api/system/open-folder`

Tauri returns `Result<V, String>`. Frontend `api()` catches errors, typically shown via `toast()`. Feed errors go to `feeds.last_error`; combined search returns source failures as `warnings`.

### Storage

`%APPDATA%\TaigaRust\library.json` is written atomically via `library.tmp`, `sync_all()`, and `rename`. Also used: `app.lock`, configured `torrents` folder, and separate `webview2` profile folder.

### Background Jobs

- `NOW` holds active sessions. Local tracking checks windows every 250 ms and `detector::monitor()` polls external players every 3s. Bootstrap and events return the newest visible local session first, then external playback.
- After `edit()` saves a progress increase, including a qualifying 600-second playback session, `shiki::auto_push()` starts a background thread if enabled and signed in. It uses the shared sync path for that title only, including its other pending edits. Success clears unchanged drafts. Errors leave progress dirty for retry. Both outcomes update activity and `REV`.
- `feeds::monitor()` wakes every 30s and refreshes enabled feeds at the configured 5–720-minute interval.
- `queue_genres()` starts one worker thread, coalesces requests, and prioritizes `refresh_all`.
- In tests, `queue_genres(false)` skips network access for offline UI testing.

### Windows Integration

- `detector.rs`: `EnumWindows`, `GetWindowTextW`, `GetWindowThreadProcessId`, `OpenProcess`, `QueryFullProcessImageNameW`, `CloseHandle`.
- `shiki.rs::protect()`: current-user DPAPI via `CryptProtectData`/`CryptUnprotectData`.
- `main.rs::open()`: `ShellExecuteW` for URLs, folders, magnets.
- `taskbar.rs::refresh()` reads the small icon, copies it with `CopyIcon`, sets `ICON_BIG`, and frees its copy.
- `desktop()` centers a 1320×840 window (min 980×640), sets the native theme, blocks new WebView windows, and allows navigation only to `http://tauri.localhost` without a port.

## 5. Backend

### `TaigaRust/src/main.rs`

Startup, JSON store, settings, library, IPC router, Tauri window, genre jobs.

- `DIR`, `DB`, `REV`, `NOW`, `GENRE_JOB`, `HTTP`: runtime globals and configuration.
- `load()`: initializes defaults, validates `items/feeds/releases/activity`, upgrades legacy Nyaa feeds, retains supported settings.
- `update()`: serializes a JSON copy to a temp file, syncs it, replaces `library.json`, increments revision.
- `library()` filters by status, names/synonyms and genres. `order=asc|desc` defaults to ascending for title and descending for progress, score, added and updated.
- `add()`, `item()`, `edit()`: add/read/edit/delete/refresh titles.
- `dirty()`: marks local edits for Shikimori push.
- `needs_genre_refresh()`, `apply_genres()`, `enrich_genres()`, `queue_genres()`: genre enrichment in batches of 50 IDs.
- `route()`: maps HTTP-like frontend paths to modules.
- `request()`: sole Tauri command and IPC boundary.
- `theme_icon()`, `native_theme()`, `desktop()`: Windows window setup.
- `run()`: data directory, lock file, database load, operating mode.

Shikimori-derived records add local `id`, `list_status`, `progress`, `score`, `notes`, `added_at`, `updated_at`, `dirty`, `changed`. Statuses: `PLANNED`, `COMPLETED`, `DROPPED`, `ON_HOLD`, `WATCHING`. Scores: 0–100.

`library_tests` covers genre filtering/sorting, retries for empty/incomplete genres, and one-time legacy genre marker migration.

### `TaigaRust/src/updater.rs`

- A mutex reserves one check, download or install at a time. Manual operations run on the IPC blocking pool. A startup thread checks at most once per 12 hours using the profile's `update-check.timestamp`. Automatic checks never download or install. Test profiles disable updater operations. Debug builds disable downloads and installation.
- The fixed latest-release endpoint uses native TLS, a 20-second timeout, a 1 MiB JSON limit and no redirects. Drafts and prereleases are ignored. The tag must be numerically newer than `CARGO_PKG_VERSION`. The backend constructs and matches the exact GitHub page and download URLs. It accepts no frontend download URL or credentials. Only HTTPS redirects to `release-assets.githubusercontent.com` and `objects.githubusercontent.com` are allowed, up to three hops.
- Downloads have a 180-second budget. An exclusive temporary file is deleted on close. Verification checks the exact byte count, Windows CNG SHA-256 and AMD64 PE32+ executable headers, sections and entry point. Missing or invalid digests permit only a manual GitHub fallback. HTTPS and a digest supplied by GitHub do not provide independent publisher code signing.
- Installation requires a verified handle and explicit confirmation of that version. Rust pins `current_exe()` at startup. A hidden system Windows PowerShell process receives a fixed command, paths and hashes as environment data, and the verified bytes over stdin. It checks a new sibling file before acknowledging readiness. TaigaRust drains active database writes and requests Tauri exit. The helper waits for the original process, checks the old image, moves it to a unique backup, moves the replacement into place, rechecks it under a read lock and launches without elevation. A failed move or launch restores the old file when possible. Successful launch triggers backup cleanup. The helper never operates on profile or library data.

### `TaigaRust/src/backup.rs`

Local library import/export.

- `xml()` escapes XML values.
- `to_xml()` emits minimal MyAnimeList XML with statuses, episodes, scores 0–10, and notes.
- `export()` saves JSON or XML to Desktop, or to `DIR` in UI tests.
- `parse_xml()` reads `<anime>` and maps MAL statuses to TaigaRust.
- `import()` accepts JSON arrays, JSON objects with `items`/`anime`, or MAL XML. It updates existing records by `service_id`, marks them dirty, and logs activity.

`roundtrip` verifies XML escaping and basic field recovery.

### `TaigaRust/src/detector.rs`

Local playback and window detection.

- `availability()` and `local_episode()` scan `watch_folders` in order. Immediate series folders match normalized titles or aliases, optionally ignoring bracketed tags. MKV, MP4, AVI, WebM and MOV files may use bare episode numbers. Specials are excluded.
- The next episode is progress + 1. Completed titles offer episode 1 for replay without resetting progress.
- `ShellExecuteExW` opens the default player. `track()` waits up to 5 seconds for a newly matching non-browser window and follows its `window: [pid, hwnd]`. The regular detector skips automatic handling of local sessions.
- Local playback saves progress at 600 seconds of matching window time, independent of detector settings. External matches use the same threshold when auto-scrobbling is enabled. Pauses count. Closing or changing the window ends tracking.

- `window()` filters visible windows by process executable and title.
- `players()` lists VLC, mpv/mpvnet, MPC-HC/BE, PotPlayer, Kodi, SMPlayer, Zoom Player, and Chrome/Edge/Firefox/Brave/Browser windows with known streaming titles.
- `parse()` extracts leading group, resolution, season, episode, and special/OVA flag.
- `analyze()` normalizes title, compares local title/title_english/title_native/synonyms, and returns candidates, best, ambiguous, and `would_scrobble`.
- `resolve()` validates the episode and saves manual progress. `now_playing()` derives `scrobbled` from library progress.
- `monitor()` reads `detect_enabled`, `auto_add_detected`, `auto_scrobble`, polls windows every 3s, searches Shikimori for new titles as needed, and updates `NOW`.

`detection` covers `S02E03`, special `00`, OVA, and titles where a lone digit is not an episode.

### `TaigaRust/src/feeds.rs`

Torrent/RSS/HTML workflows, filters, and local releases. See §7.

Functions: `rss_entries()`, `aniliberty_entries()`, `rutor_entries()`, `parse_rutor()`, `rutracker_url()`, `parse_rutracker()`, `rutracker_direct_entries()`, `parse_rutracker_html()`, `validated_magnet()`, `entries()`, `fetch()`, `releases()`, `download()`, `save()`, `route()`.

`fetch()` updates `last_fetch`/`last_error`, deduplicates by `feed_id + guid`, updates dynamic fields, inserts new records, and caps storage at 3000 releases. `releases()` returns up to 150 results sorted by seeders, applies Russian audio/match filters, and checks watch folders for local files.

### `TaigaRust/src/shiki.rs`

Shikimori API, OAuth, genres, discovery, DPAPI, sync.

- `request()`: GET/JSON POST/PATCH, Bearer token, up to three attempts for 429 or GET/GraphQL 5xx.
- `media()`: REST anime to flat JSON with title, cover, episodes, season, format, score.
- `details()`: also fetches GraphQL genres, related, similar.
- `genres_batch()`, `parse_genres()`: GraphQL `animes(ids: ..., limit: 50)`.
- `search()` requests popularity order for both search and seasonal pages via `/api/animes` and returns full air dates. Mapped all-mode filters use comma-separated REST IDs. Multi-genre any mode and unmapped selections use GraphQL labels per page and Library’s matcher. Pagination follows the unfiltered REST page size.
- `protect()`: Windows DPAPI session encryption/decryption.
- `save()`: encrypted session and account display settings.
- `exchange()`: OAuth code or refresh token exchange.
- `auth()`: refreshes token 30s before expiry.
- `pull()`: imports server rates, skipping dirty local records.
- `account()` handles login/logout and manual sync. `sync()` shares rate lookup and push logic with automatic updates.

Tests cover genre preservation on REST refresh, GraphQL parsing, full loopback OAuth/sync, dirty drafts, and DPAPI roundtrip.

### `TaigaRust/src/taskbar.rs`

Windows taskbar and tray icons. `install()` subclasses the main window. `refresh()` updates the themed tray icon via `Shell_NotifyIconW` on the main thread. Left-click or Open restores focus. The Russian/English menu follows `title_language`. Exit removes the icon and quits. Hiding the window keeps playback tracking and RSS refresh running. `OwnedIcon` manages only its own HICON copy and leaves borrowed handles intact.

### `TaigaRust/src/ui_test.rs`

Requires `ui-test`. `exercise()` starts a test thread. `check()` waits for bootstrap, runs `tests/webview.js` via `eval`, waits up to 36s for `window.testResult`, then exits 0/1.

## 6. Frontend

### `TaigaRust/web/app.js`

`state` holds page, settings, counts, library, filters, discovery, torrents, now playing, sync/genre job, activity.

Main functions:

- `init()`, `connectEvents()`, `go()`: startup, polling, navigation.
- `api()`: Tauri IPC via `request`.
- `applyLanguage()` and `t()` switch all four screens, dialogs and playback UI immediately. English prefers `title_english` and falls back to `title`. Russian prefers `title`. Title sorting follows the same preference.
- `applyTheme()`, `themePicker()`, `selectTheme()`: dark, light, ocean, forest, sakura, sand, graphite.
- `loadLibrary()`, `renderLibrary()`, `libraryCard()`: library, cards, sort, status, progress bar.
- `playNext()` launches from cards when a file is available. `openAnime()` shows missing files or active sessions and requires saving pending edits before playback.
- Library and Discover share a searchable multi-select genre picker with independent selections, all/any modes and reset. Discover merges Library names with the cached Shikimori anime genre catalog.
- `changeSort()` handles the dropdown and ↑/↓ button in Library and Discover. `sortedDiscoverItems()` orders all loaded pages by popularity, score, episodes, title or air date, including after Show More.
- `openAnime()`, `saveAnime()`, `refreshAnime()`, `deleteAnime()`, `bump()`: modal editing.
- `loadSeason()`, `loadSearch()`, `renderDiscover()`, `openDiscoverDetails()`, `addFromService()`: Shikimori catalog.
- `loadFeeds()`, `saveFeed()`, `fetchFeed()`, `fetchAllFeeds()`, `deleteFeed()`: RSS feeds.
- `loadReleases()`, `renderReleases()`, `downloadRelease()`: results and downloads/magnets.
- `renderSettings()`, `saveSettingFromEl()`, `saveRuTracker()`, `saveWatchFolders()`: settings.
- `acceptUpdate()` ignores stale snapshots. `renderUpdate()` updates the bilingual Settings card and displays release notes as plain text. `notifyUpdate()` links to the card. `requestUpdate()`, `confirmUpdate()` and `openUpdatePage()` handle actions, confirmation and the official GitHub fallback.
- `loginShikimori()`, `logoutShikimori()`, `runSync()`: manual sync.
- `testParser()`, `refreshPlayers()`, `handleNowPlaying()`, `resolveCandidate()`: detector.
- `handleNowPlaying()` uses `/api/events` → `now.playing` for the title, episode, `elapsed_seconds`, `threshold_seconds` and `scrobbled`. The banner updates every 2.5s, shows elapsed time against 10:00 or a counted confirmation, and hides when tracking ends.
- `saveExport()`, `importFile()`: export/import.

All backend calls use `api()`/Tauri IPC without local `fetch()`.

### `TaigaRust/web/index.html`

Four static pages:

1. `#page-library`: status tabs, search, sort, genre picker, cards.
2. `#page-discover`: seasonal charts and search, season/year/genre/sort, cards, Show More.
3. `#page-torrents`: feeds, library-only/Russian-audio-only filters, release table.
4. `#page-settings`: dynamic cards for Shikimori, interface, detector, torrents, data, updates and log.

Shared elements: sidebar, sync-pill, now-playing banner, modal-root, toasts. Inline `onclick/onchange/oninput` call global functions in `app.js`.

### `TaigaRust/web/styles.css`

Dependency-free CSS with seven theme palettes and styles for sidebar, toolbar, tabs, genre picker, cards, now-playing banner, torrent table, settings cards, modals, and toasts. Narrow layouts retain 1120px and 900px breakpoints. Settings cards flow down one column by default and switch to 2, 3 and 4 columns at 960, 1500 and 2200 CSS px. Cards stay intact with 16px gaps. From 1600px pages and the banner fill the workspace, poster grids use 184px minimums, release titles share space 2:1 with anime names, and dialogs center within the scrollable overlay. At 2200px poster and feed minimums increase to 200px and 380px. Reduced motion disables nonessential animation.

## 7. Torrent Search

### Connection settings

Settings → Torrents accepts an unauthenticated HTTP proxy (`torrent_proxy`, e.g. `http://127.0.0.1:2080`) for RSS, tracker searches and .torrent downloads. SOCKS is disabled in the pinned build. Invalid proxy URLs are rejected. Local Jackett and Shikimori keep their own connections.

`mirror_aniliberty`, `mirror_rutor` and `mirror_rutracker` accept HTTP(S) origins without credentials, paths, query strings or fragments. Empty fields restore defaults. RuTor mirrors serve /download/{id} on the mirror itself. Direct RuTracker topics must match the configured origin and pass path and ID checks. Jackett and auto-open allowlists are unchanged.

Russian source warnings omit URLs and TLS diagnostics. Partial results remain available. If every source fails, the message suggests checking connectivity, VPN, proxy or mirrors.

### Shared Logic and Nyaa

`feeds::nyaa_anime_feed()` builds Nyaa RSS with `c=1_0` and `q`. At load, `upgrade_library_feeds()` replaces legacy `c=1_2` URLs only for anime-linked feeds without extra query parameters or fragments.

`rss_entries()` downloads up to 16 MB, parses RSS/Atom/RDF with `roxmltree`, processes up to 500 `item/entry` nodes, reads title/link/enclosure/guid/size/seeders, and applies include/exclude/min_seeders/exclude_batch. Generic RSS gets anime ID from the feed or an unambiguous `detector::analyze(title)` match.

Specialized search requires an anime-linked feed with prefix `https://nyaa.si/?page=rss&c=1_0&f=0&q=`. Ordinary user RSS uses only the generic XML parser.

### AniLiberty

`aniliberty_entries()` searches JSON at `https://anilibria.top/api/v1/app/search/releases?query=...`. It selects by Shikimori ID or, when absent, an exact `name.main` match to the local title. It then fetches `https://anilibria.top/api/v1/anime/torrents/rss/release/{id}`.

All results get `source = "AniLiberty"`, `russian_audio = true`, and the release page URL. The audio flag is trusted for AniLiberty results.

### RuTor

`rutor_entries()` searches `https://rutor.info/search/0/10/000/0/{title}` and passes HTML to `parse_rutor()`.

`parse_rutor()` checks for RuTor-like HTML, matches `<tr>` and `/torrent/{id}/...` via regex, reads seeders from a green `<span>`, parses `TB/GB/MB/KB` sizes, recognizes dub markers (`L1/L2`, `D`, `P1/P2`, `ДБ`, `МВО`, `ДВО`, `ГР`, certain groups), and builds `https://d.rutor.info/download/{id}`. It skips leechers.

### Direct RuTracker Search

`rutracker_direct_url()` builds `http://rutracker.ru/tracker.php` with `f=1343`, `nm`, `allw=1`, `o=10`, `s=2`. `rutracker_direct_entries()` uses a browser-like User-Agent, 15s timeout, and `redirects(0)`.

`parse_rutracker_html()` uses `scraper` and requires `#tor-tbl`, `tr.hl-tr`, and category `tracker.php?f=1343`. Fields:

- Title: `a.tLink`.
- Size: `td.nowrap > u`, converted to GiB.
- Seeders: `td.seedmed b`.
- Leechers: `td.leechmed b`.
- Date: `td[title='Добавлен'] u`.
- Magnet: `a[href^="magnet:"]` via `validated_magnet()`.
- Topic URL: `rutracker_topic()`.

`rutracker_topic()` allows only `rutracker.org`, `rutracker.net`, `rutracker.nl`, `rutracker.ru` with `/forum/viewtopic.php` or `/viewtopic.php` and positive `t`.

### Jackett

`entries()` tries direct RuTracker first. On failure it calls `rutracker_entries()` only if Jackett is configured.

`rutracker_url()` accepts HTTP on `localhost`, `127.0.0.1`, or `[::1]`, with a Torznab path for the RuTracker/RuTracker-RU indexer. The API key comes from a separate field or `apikey` query. `shiki::protect(..., true)` wraps the URL and key before storage.

Jackett gets `t=search` and `q=...`. `parse_rutracker()` parses RSS `<channel><item>`, finds the topic in `comments/guid/link`, and reads `torznab:attr name="seeders"` and `<size>`. Results provide topic pages in place of `torrent_url` and usually lack magnets.

### Queries, Fallback, and Limits

For a linked Nyaa feed, `entries()` queries Nyaa, AniLiberty, RuTor, and RuTracker concurrently. It merges successes, returns source errors as `warnings`, and fails the fetch if all sources fail. Jackett requires encrypted config and direct RuTracker failure.

`matches_feed()` applies required terms, exclusions, minimum seeders, and batch/complete/«полный сезон» exclusions. With `russian_audio` enabled, `matches_audio()` accepts explicit `russian_audio == true` or title markers recognized by `has_russian_audio()`.

Markers include Russian/RUS/рус with dub/audio/озвучка/дубляж, language brackets `[RUS(...)]`, and studio names. Tests reject `Russian Subs`, `RUS SUB`, `Русские субтитры`, and `Dual Audio`. Detection uses title heuristics without inspecting media tracks.

Size/seeders/leechers:

- Nyaa/generic RSS: XML `size` and `seeders` when present.
- AniLiberty: RSS fields plus forced russian_audio.
- RuTor: size and seeders, no leechers.
- Direct RuTracker: size, seeders, leechers, published.
- Jackett: size and seeders, no leechers.

### Magnet and Downloads

`validated_magnet()` allows up to 8192 bytes without control characters, requires the `magnet` scheme, disallows host/path/fragment, and requires a valid BitTorrent v1 `xt=urn:btih:` hash of 40 hex or 32 Base32 characters. `download()` allows magnets only for `source == "RuTracker"` and opens them via `ShellExecuteW`.

For `.torrent`, `download()` fetches the URL and validates a bencoded dict containing `info.name`, `info.piece length`, and `announce` or `announce-list`. It saves `TaigaRust-{id}-{timestamp}.torrent` in `settings.torrent_dir`. Auto-open requires `torrent_auto_open == true` and both initial and final URLs to use HTTPS on `nyaa.si`, `anidex.info`, or `subsplease.org`.

Code-confirmed limits:

- The default direct RuTracker endpoint uses unencrypted HTTP. An HTTPS mirror can be configured.
- Direct RuTracker and RuTor HTML depend on external page structure.
- Generic RSS formats for size/seeders/guid vary.
- Russian-audio filtering uses heuristics without verifying audio tracks.
- `renderReleases()` shows size and seeders and omits parsed RuTracker leechers.
- Storage cap: 3000 releases. `/api/releases` cap: 150 per response.
- AniLiberty/RuTor/RuTracker search requires a matching Nyaa RSS URL.

## 8. Data Storage

### Format and Location

Single JSON file: `%APPDATA%\TaigaRust\library.json`. `load()` validates root arrays `items`, `feeds`, `releases`, `activity`. Other keys: `settings`, encrypted `session` and `rutracker_jackett`, optional migration `history`.

`load()` defaults:

- `theme: dark`
- `frosted_glass: true` (Settings → Interface → Frosted Glass). The switch updates `body.frosted` immediately across all seven themes and respects reduced motion. Bootstrap and settings saves request Windows Acrylic, then Mica, or None when disabled. If DWM declines, CSS still blurs panels over an opaque page.
- `glass_opacity: 75` (integer, clamped to 20–100 on load and save). Settings → Interface → Glass opacity previews in 5% steps across all seven themes and saves on change. Turning off Frosted Glass disables the slider and preserves its value.
- `start_status: PLANNED`
- `title_language: ru` (default). Settings offers Русский (`ru`) and English (`en`). The removed `romaji` value maps to `ru`, legacy `english` to `en`. The next database write persists the normalized value.
- `minimize_to_tray: false` and `close_to_tray: true` (Settings → Interface).
- `detect_enabled: true`
- `auto_add_detected: false`
- `auto_scrobble: false`
- `auto_push_shikimori: true` (toggle in Settings → Shikimori)
- `auto_check_updates: true` (Settings → Updates). Load and save validate a boolean. The preference uses the existing settings store.
- `watch_folders: []`
- `torrent_dir: %APPDATA%\TaigaRust\torrents`
- `torrent_auto_open: false`
- `torrent_refresh_minutes: 20`
- `torrent_proxy`, `mirror_aniliberty`, `mirror_rutor`, `mirror_rutracker` default to empty strings.

`load()` retains known settings and `shikimori_*` keys only. `rutracker_configured` reflects the presence of the `rutracker_jackett` array.

### Main Fields

- Item: `id`, `service_id`, `title`, `title_english`, `title_native`, `synonyms`, `genres`, `cover`, `total_episodes`, `progress`, `score`, `list_status`, `notes`, Shikimori metadata, `added_at`, `updated_at`, `dirty`, `changed`.
- Feed: `id`, `name`, `url`, `enabled`, `anime_id`, `filters`, `last_fetch`, `last_error`.
- Release: `id`, `feed_id`, `guid`, `title`, `source`, `anime_id`, `episode`, `is_special`, `size`, `seeders`, optional `leechers`, `published`, `torrent_url`, `page_url`, `downloaded`. `has_local` is computed on read.
- Activity: `message`, `ts`, last 100 events.
- Session: OAuth session as a DPAPI byte array.
- `rutracker_jackett`: local URL and key as a DPAPI byte array.

### Migrations

After acquiring the profile lock, `migrate_library()` copies the previous version’s library through `library.tmp` only if `%APPDATA%\TaigaRust\library.json` is missing. It leaves the original and the old WebView2 profile untouched. Tests use isolated profiles. `feeds::upgrade_library_feeds()` upgrades legacy URLs. `needs_genre_refresh()`/`apply_genres()` migrate legacy REST genres.

### Backup and Import/Export

For a full backup, README recommends closing the app and copying `library.json`. UI export saves JSON/MAL XML to Desktop or the UI test data dir. Import upserts by Shikimori ID and marks records dirty for push.

### Sensitive Data

Current-user Windows DPAPI protects the Shikimori session and Jackett config. Library, activity, notes, torrent metadata, and other data are plaintext in `library.json`. Keep `library.json`, backups, DPAPI blobs, local Jackett API key, Client Secret, access/refresh tokens, and WebView2 profile data private.

## 9. Build and Run

Use PowerShell. Run the initial directory change from the project root and subsequent commands from `TaigaRust`.

### Standard Windows build

Use Rust with Cargo and a compatible Windows x64 linker and SDK. From the repository root run `cd TaigaRust`, then `cargo build --release`. The output is `target\release\taigarust.exe`. Use the release script below for distribution. A plain Cargo build can include local compiler paths.

### Optional local GNU toolchain

If Cargo is absent from PATH and a local RustTools installation exists, the release script configures it automatically. For manual commands from TaigaRust use

```powershell
$tools = (Resolve-Path '..\RustTools').Path
$env:RUSTUP_HOME = Join-Path $tools 'rustup'
$env:CARGO_HOME = Join-Path $tools 'cargo'
$toolchain = Join-Path $env:RUSTUP_HOME 'toolchains\stable-x86_64-pc-windows-gnu'
$env:PATH = "$tools\mingw64\bin;$toolchain\lib\rustlib\x86_64-pc-windows-gnu\bin\self-contained;$env:CARGO_HOME\bin;$env:PATH"
```

### Checks and Tests

```powershell
cargo check --locked
cargo test --locked
cargo fmt -- --check
```

See §10 for test results and §11 for formatting issues.

### Debug Build and Run

```powershell
cargo build --locked
cargo run --locked
```

Run the existing debug EXE:

```powershell
& '.\target\debug\taigarust.exe'
```

Fill missing genres without opening a window:

```powershell
& '.\target\debug\taigarust.exe' --enrich-genres | Out-Host
```

### Release Build

Close TaigaRust and run the following from `TaigaRust`.

```powershell
.\build.ps1
```

Remaps compiler source paths for the project, user profile and configured Cargo home. Runs `cargo test --locked --release`, then `cargo build --locked --release`, checks imports when objdump is available and copies `target\release\taigarust.exe` to `TaigaRust.exe`. On x64 GNU, `build.rs` links the static archive from `webview2-com-sys =0.39.1` with MSVC runtime support in `src/webview2_loader.rs`. Recheck that ABI on upgrades. MSVC links statically by default.

Real WebView2 UI test:

```powershell
.\build.ps1 -TestUI
```

Runs `cargo run --locked --release --features ui-test`. The feature uses a temp profile for the window and library. Run with the production app closed.

### Distribution

Publish a stable GitHub release with a `vMAJOR.MINOR.PATCH` tag that matches the built version. Upload exactly one Windows x64 `TaigaRust.exe` asset with that casing, at most 128 MiB. Verify the API reports `uploaded`, the correct size and a matching `sha256:` digest. Keep the executable standalone.

Scan the final `TaigaRust/TaigaRust.exe` for local paths and credentials before attaching it to GitHub Releases. Distribute this file alone. Users need Microsoft Edge WebView2 Runtime. Never upload the working directory as a release archive.

### GitHub Actions

- **Windows CI** runs `node --check web/app.js`, `cargo check --locked`, and `cargo test --locked` on pushes to `main` and pull requests targeting `main`. The same lightweight checks run on manual dispatch with `full_build` left at its default of `false`. These runs report passing checks in the job summary and skip the release build and executable upload. CI requires `contents: read`.
- Manually dispatch **Windows CI** with `full_build: true` to run the same checks and then execute `.\build.ps1`, verify the standalone executable, and upload it.
- **Windows Release** runs when a new `v*` tag is pushed. It accepts only `vMAJOR.MINOR.PATCH` with plain decimal components and no leading zeros. The build compares the version with Cargo's `[package].version` and `tauri.conf.json` before compiling. Update both metadata files and the package version in `Cargo.lock` together for future releases.
- Both workflows use `windows-2022` x64, Rust `1.100.1-x86_64-pc-windows-gnu` (minimal rustup profile), and MSYS2 `MINGW64` GCC and binutils. The action selects the MinGW linker explicitly and puts its tools and Rust's self-contained GNU tools on PATH. It uses the hosted Node.js, caches only Cargo registry downloads keyed by `Cargo.lock`, and resolves locked dependencies online as needed. Full builds explicitly run `cargo fetch --locked --target x86_64-pc-windows-gnu` before the checks. The app uses the locked WebView2 SDK archive. The workflows skip the interactive WebView2 test and its runtime installation. Running the distributed app still requires Microsoft Edge WebView2 Runtime.
- **Windows Release** always runs `node --check web/app.js`, `cargo check --locked`, `cargo test --locked`, and `.\build.ps1`. Both release and manual full CI builds verify the x64 EXE, its system imports and its size, report its size and SHA-256 in the job summary, and upload just `TaigaRust.exe` in the `TaigaRust-windows-x64` workflow artifact.
- A separate publishing job on `ubuntu-24.04` uses `GITHUB_TOKEN` with `contents: write`. It rechecks the EXE checksum and the tag's commit, rejects an existing release or draft, and uses GitHub CLI to create a draft for the existing tag. It publishes only after GitHub reports exactly one uploaded `TaigaRust.exe` with the expected size and matching `sha256:` asset digest.

To test CI after the workflow files are on `main`, open **Actions → Windows CI → Run workflow** and select `main`. Leave `full_build` unchecked for the lightweight checks or enable it for executable verification. For a full run, compare the summary hash with `Get-FileHash -Algorithm SHA256 .\TaigaRust.exe` after extracting the artifact.

To publish the next stable release, verify CI on its commit and confirm the planned version has no existing tag or release. From that commit in PowerShell, enter the new version without the `v` prefix:

```powershell
$version = Read-Host 'New stable version'
git tag -a "v$version" -m "TaigaRust $version"
if ($LASTEXITCODE -eq 0) { git push origin "refs/tags/v$version" }
```

Check **Actions → Windows Release** and compare the published executable's GitHub digest with the build summary. Version 3.2.4 already has a published release. Release dispatch is tag-push only.

Hosted runs and live release digest generation have not been verified. GitHub updates its runner images and MSYS2 updates its packages, so the pinned Rust version and lockfile do not guarantee byte-for-byte identical builds. GitHub adds its own source links to release pages. If publication fails after draft creation, inspect the draft. Remove it only if it belongs to the failed run and you intend to rerun that release workflow.

## 10. Testing

### Rust Unit Tests

`cargo test --locked` ran 45 tests. 44 passed, 0 failed and 1 live tracker test was ignored.

- Thirteen updater tests cover numeric comparisons, release JSON and eligibility, asset and redirect validation, size, SHA-256 vectors, synthetic PE images, HTTP failures, loopback timeouts, startup throttling, operation exclusion and confirmation. The Windows helper waits for a disposable process to exit and swaps temporary text fixtures. Tests force a failed move and simulate successful and failed launches to check rollback and cleanup.

- `backup::tests::roundtrip`: basic MAL XML export/import.
- `detector::tests::detection`: season/episode/special parser.
- `detector::tests::playback_banner_tracks_library_progress_and_session_lifetime`: elapsed time, saved progress, dismissal and idle state.
- Five local playback tests cover folder names, tagged folders, a second watch root, relaunch after cancellation, and the watch threshold and episode selection.
- `library_tests::glass_opacity_limits` checks defaults, invalid values and bounds.
- `library_tests::language_migration` checks current, legacy and invalid language values.
- `library_tests::genre_filter_and_sort_orders` covers genre filters, defaults and both directions for every criterion.
- `library_tests::sort_direction_reverses_ties_and_missing_scores` checks exact reversal with tied and missing scores.
- `library_tests::watch_folder_must_be_saved_and_exist` checks saved folder validation.
- `library_tests::retry_empty_genres_and_preserve_local_changes`: enrichment retry preserves dirty/local fields.
- `library_tests::migrate_incomplete_rest_genres_once`: one-time migration of incomplete legacy genre markers.
- Five torrent network tests cover proxy parsing and loopback routing, tracker mirrors, AniLiberty API/RSS links and clean failure messages.
- `feeds::tests::validates_magnet_and_extracts_from_html`: magnet validation and RuTracker HTML.
- `feeds::tests::rutracker_queries_local_jackett_and_keeps_topic_links`: loopback Jackett, query/key, topic URL retention.
- `feeds::tests::russian_trackers_return_dubbed_releases`: ignored, requires live RuTor/AniLiberty.
- `feeds::tests::widens_only_legacy_library_queries`: scoped Nyaa URL migration.
- `feeds::tests::russian_audio_requires_an_audio_or_language_marker`: positive and negative audio markers.
- `shiki::tests::rest_metadata_preserves_current_genres`: REST refresh preserves GraphQL genres.
- `shiki::tests::discover_genre_queries` and `discover_genre_matching` cover REST query parameters and all/any filtering with bilingual labels.
- `shiki::tests::graphql_genres`: GraphQL parsing and schema/response errors.
- `shiki::tests::sync_on_loopback`: OAuth, pull, manual sync with auto-push disabled, background push failure and recovery, activity, revision, unrelated drafts, logout.
- `shiki::tests::drafts`: pull preserves dirty local records.
- `shiki::tests::credentials`: DPAPI encrypt/decrypt roundtrip.

After §9 setup, run `cargo test --locked` or target a test with `cargo test --locked feeds::tests::russian_audio_requires_an_audio_or_language_marker`.

### WebView2 UI Test

The updater scenarios use mocked actions and events, real isolated settings writes and bilingual UI controls. They cover available and current versions, notification navigation, safe notes, missing digests, rate limits, progress, cancellation, confirmation and all seven themes. They never download an update or replace an executable.

`tests/webview.js` covers bootstrap, default sort/genre filter, import, progress edits, all themes, parser, feed creation/deletion, catalog search with `window.testCatalog`, bulk import of 673 records, genre filters, XML/JSON export, and genre refresh settings. Requires `ui-test`, usually via `.\build.ps1 -TestUI`.

### Coverage Gaps

- Live GitHub release metadata, CDN delivery and a real two-version restart remain unverified. PowerShell policy, write permissions or file locks can prevent replacement. Rollback ends at successful process creation. A later crash, power loss or persistent lock may require manual recovery from a sibling `.bak` or cleanup of a `.tmp` file.

- No full automated UI test without WebView2.
- Offline tracker fixtures are synthetic. Existing loopback tests leave external network contracts unverified.
- No test of real `.torrent` downloads or Windows magnet association.
- No dedicated tests for second-instance locking, DPAPI across Windows users, or recovery from corrupt `library.json`.

## 11. Known Issues

Code/test-confirmed observations only. External outages alone do not count as app defects.

1. **Rust formatting fails `rustfmt --check`.**
   - Location — `TaigaRust/src/feeds.rs`, including `rutracker_topic`, `validated_magnet`, `parse_rutracker_html`, `entries`, `download`, and a test fixture.
   - Effect — `cargo fmt -- --check` returns a diff and exit code 1.
   - Likely cause — These sections were saved unformatted.
   - Check — Run `cargo fmt -- --check`. Run `cargo fmt` only with separate permission to edit source.

2. **Direct RuTracker defaults to HTTP.**
   - Location — `feeds.rs::rutracker_direct_url()` uses the configured origin, defaulting to `http://rutracker.ru/tracker.php`.
   - Effect — Search depends on HTTP availability and can be blocked or redirected.
   - Likely cause — The code intentionally specifies a public HTTP URL.
   - Check — Inspect `rutracker_direct_url()` in a unit test or source. Verify the HTML parser and fallback before changing the URL.

3. **UI omits leechers.**
   - Location — `parse_rutracker_html()` sets `leechers`, and `web/app.js::renderReleases()` displays only size and seeders.
   - Effect — Direct RuTracker leechers are invisible.
   - Likely cause — The table lacks a leechers column.
   - Check — Use a fixture with `td.leechmed b` and inspect `renderReleases()` markup.

4. **Bootstrap omits some frontend fields.**
   - Location — `web/app.js::init()` reads `b.sync_running` and `b.import_progress`, `renderSettings()` reads `b.last_sync`, and `main.rs::route("GET", ["bootstrap"])` returns only version/data_dir/counts/settings/activity/players/now_playing/update.
   - Effect — These branches receive no bootstrap values. `state.syncRunning` tracks active sync separately.
   - Likely cause — Frontend compatibility with an older API.
   - Check — Call `/api/bootstrap` via UI IPC or a temporary diagnostic and compare keys against `app.js` reads.

## 12. Development Rules

- Read this file before each task, then inspect only relevant files.
- Library/IPC/settings: `TaigaRust/src/main.rs`. Updater: `src/updater.rs`. Shikimori: `src/shiki.rs`. Torrent/RSS: `src/feeds.rs`. Detector: `src/detector.rs`. Backup/import: `src/backup.rs`. Windows icon: `src/taskbar.rs`.
- Screens and UI calls: `TaigaRust/web/index.html` and `web/app.js`. Styles: `web/styles.css`.
- Keep `Cargo.toml` and `Cargo.lock` in sync. Understand the generator before editing generated `gen/schemas/*` by hand.
- Removing `Cargo.lock`, `build.rs`, `tauri.conf.json`, `assets/` or `tests/webview.js` requires an explicit reason and build verification.
- Before changing torrent search, back up affected files and check Nyaa, AniLiberty, RuTor, direct RuTracker, Jackett fallback, Russian-audio filtering, torrent bencode, and magnet validation separately.
- Weakening `validated_magnet()`, URL allowlists, bencode validation, the 16 MB limit, the 32 MB IPC body cap, or the local-only Jackett endpoint requires security review.
- After Rust changes, run `cargo check --locked` and relevant `cargo test --locked`. After search changes, run all `feeds` tests.
- For **minor UI-only tweaks** (CSS styling, spacing, layout, static labels, or icons in `web/styles.css` or `web/index.html` without Rust or complex `web/app.js` logic changes), skip `cargo test --locked` and `.\build.ps1 -TestUI`; just run `cargo build --locked --release` and copy `target\release\taigarust.exe` to `TaigaRust.exe`. Run full `cargo test --locked` and `.\build.ps1 -TestUI` only after substantial UI logic or backend changes.
- Before UI changes, inspect all four pages, modals, narrow layout, themes, and loading/error states. Inspect file contents.
- Keep `library.json`, backups, `session`, `rutracker_jackett`, Jackett API key, Shikimori Client Secret/tokens, WebView2 profile, logs, and personal data private.
- Report the ignored live tracker test as passed only after running it with network access.
- Close the production app before `build.ps1` or release EXE copy, which uses the release target and copies artifacts into `TaigaRust/`.

## 13. Status Log

### Date and Version

- Context created 2026-12-23.
- Version `3.2.4` in `TaigaRust/Cargo.toml`, the application entry in `Cargo.lock`, `tauri.conf.json`, and the UI fallback.
- Windows x64. The release script supports a system toolchain or an optional adjacent GNU toolchain.

### Feature Status

- Search & Seasons now gives the native Season and Year selects the same 16 px visible inner insets and chevrons as sort and genre. Each select gained 6 px in Edge and retained its 39 px height and 10 px gap. Russian and English before-and-after screenshots verified the rendered spacing. Headless comparisons across all seven themes, both glass settings, and four widths confirmed there was no toolbar overflow and the existing dropdown and three toolbar treatments were preserved. Node syntax, locked Cargo check and tests, and the offline GNU release build passed with the app closed. Debug and release each passed 44 tests and ignored one live tracker test. Both 3.2.4 executables match by SHA-256 `8674C026AFB0FF84A45D0699AA00CD7AD092BC93CF3C78B4E9AB208E2ECD9D0A`. The heavy WebView2 test was skipped.

- Library and Search & Seasons dropdowns use matching chevrons and 16 px visible inner insets. Sort remains a native select with its original height and is 4 px narrower than the previous styling. Genre trigger width and height are unchanged. Before-and-after Edge screenshots verified the rendered spacing in Library, Search, and Seasons. Headless comparisons covered seven themes, both languages, both glass settings, four viewport widths, and open and closed genre panels. Node syntax, locked Cargo check and tests, and the offline GNU release build passed with the app closed. Debug and release each passed 44 tests and ignored one live tracker test. Both 3.2.4 EXEs match by SHA-256 `83F4098484BDADFE4A3C86A05CC9E823CB893E276B0F3D29A39CA86F19AB03C6`. The heavy WebView2 test was skipped.

- Frosted Glass clears the toolbar fill and blur on Library, Search & Seasons, and Torrents while retaining the transparent layout border. Library and Search & Seasons sort and genre dropdowns are 10 px wider. CSS anchor positioning keeps wrapped genre panels inside the toolbar on supported runtimes. Headless Edge passed 896 toolbar comparisons and 112 Settings and shared-component comparisons at 956, 1016, 1296, and 1896 px across all seven themes, both languages, both glass settings, and open and closed genre panels where applicable. Torrents checkbox, label, and counter geometry matched the baseline. With the app closed and the offline GNU toolchain, Node syntax, locked Cargo check, locked Cargo tests, and the release build script passed. Debug and release each passed 44 tests and ignored one live tracker test. Both EXEs report 3.2.4 and match by SHA-256 `4BA456636041FEDFACBC5EE342CB3E148B59D5D4A7FFC834F63B7180D8D4B1B3`. MinGW emitted the existing nonfatal .drectve warning. The heavy WebView2 test was skipped.

- The Library toolbar in Frosted Glass mode clears the shared background color and backdrop filter while retaining its transparent 1 px border for layout. Headless Edge compared computed styles and geometry against the previous CSS at 956 px and 1296 px across all seven themes, both languages, glass enabled and disabled, and the genre dropdown open and closed (112 cases). The four controls and the Discover toolbar matched the baseline. The empty Library toolbar area had no fill, filter, visible border or outline. The app was closed for the offline GNU checks. Node syntax, locked Cargo check, locked Cargo tests and the release build script passed. Debug and release each passed 44 tests and ignored one live tracker test. The copied EXE matched the release target by SHA-256. MinGW emitted the existing nonfatal .drectve warning. The heavy WebView2 test was skipped.

- Version 3.2.4 release verification passed `node --check web/app.js`, `cargo check --locked`, `cargo test --locked`, and `.\build.ps1` with the offline GNU toolchain and the app closed. Debug and release each passed 44 tests, with one live tracker test ignored in each. The locked dependency versions were unchanged. Windows file and product metadata report 3.2.4. Status and bootstrap use `CARGO_PKG_VERSION`, which also supplies the installed-version baseline documented for the updater. The updater version comparison and no-downgrade tests passed. The copied EXE matched `target\release\taigarust.exe` with SHA-256 `5EF27C2B6F71D5DBC1E4B4C0594B1995A4BF9A89425DA1EA07DF834C0D8EDC87`. A targeted ASCII and UTF-16 executable scan found the 3.2.4 User-Agent and no local build paths or credential values matching the scanned patterns. MinGW emitted the existing nonfatal `.drectve` warning. `-TestUI` was skipped. The runtime IPC check was blocked before launch and no live update was performed.

- GitHub updater verification on 3.2.3 passed `node --check` for `web/app.js` and `tests/webview.js`, `cargo check --locked`, `cargo test --locked`, `.\build.ps1` and `.\build.ps1 -TestUI` with offline Cargo. Debug and release each passed 44 tests with 1 live tracker test ignored. WebView2 passed with mocked updates, both languages, seven themes and 674 records. The copied EXE and release target matched by SHA-256. The existing MinGW `.drectve` warning and unused monitor warnings in UI-test builds remain. No live update was performed.

- Sidebar navigation shows mounted pages immediately and defers refresh until after paint. Revision and filter keys reuse unchanged views. JS syntax, 40 simulated tab switches, locked tests (31 passed, one ignored), WebView2 (674 records, seven themes) and the locked release build passed. Copied EXE SHA-256 matched. Frame times unmeasured.

- Library, Discover and Settings animate column changes live during resize (190 ms FLIP, one check per frame, up to 40 visible cards). Glass and poster content-visibility stay active. Tab switches and reduced motion skip FLIP. JS syntax, simulated Edge resize (673 cards), locked tests (31 passed, one ignored), WebView2 (674 records, seven themes) and locked release build passed. Copied TaigaRust.exe matched SHA-256. Native drag FPS unmeasured.

- Settings layout passed 154 headless Edge checks with sample cards at 11 widths across seven themes with glass on and off. The locked release build passed and the copied TaigaRust.exe matched by SHA-256.

- Frosted backdrop fix (2026-12-24) uses a transparent WebView2 background, full-client DWM margins and a light viewport tint. Edge verified normal and ultrawide CSS sizing and opaque fallback. DWM reported Acrylic (3) before, during and after maximize. `cargo check --locked`, `cargo test --locked` and `.\build.ps1` passed (31 passed, one live test ignored in each suite). EXE hashes matched. The nonfatal `.drectve` warning remains.

- Glass opacity build passed `node --check web/app.js`, `cargo check --locked`, `cargo test --locked`, `.\build.ps1` and `.\build.ps1 -TestUI`. Debug and release each passed 31 tests with one live tracker test ignored. Headless Edge with mock IPC verified preview, save and toggle behavior in both languages across all seven themes. The copied EXE matched the release SHA-256. The existing linker warning about `.drectve` remains.

- Frosted Glass build passed `node --check web/app.js`, `cargo check --locked`, `cargo test --locked`, `.\build.ps1` and `.\build.ps1 -TestUI`. Debug and release each passed 30 tests with one live test ignored. WebView2 covered all seven themes and DWM reported Acrylic (3) on Windows 11. Windows 10 fallback was simulated only. The release EXE matched the copied file by SHA-256. MinGW still reports the nonfatal `.drectve` warning.

- Windows tray build passed offline locked checks, debug and release tests (30 passed, one live test ignored in each), `.\build.ps1` and `.\build.ps1 -TestUI`. The copied EXE matched the release SHA-256. Isolated Windows smoke tests verified both settings, bilingual menus, focus restoration, Exit and icon removal via simulated tray callbacks.

- Wide-screen CSS shipped in the rebuilt local release (copy SHA-256 verified). Headless Edge layout checks covered all seven themes at 11 widths from 900 to 3840px with sample content.
- Shikimori setup hints support text selection and one-click copying of the full application URL and Redirect URI.

- Tauri/WebView2 startup passed in the temporary UI test profile.
- Local JSON library, CRUD, statuses, progress, scores, genre filters: implemented and covered by unit/UI tests.
- Shikimori OAuth, manual sync and automatic watch progress push passed loopback tests. Live service unverified.
- Local playback and detection are implemented. Parser and playback unit tests passed. Real Windows player launch, window tracking and progress updates remain unverified end to end.
- Torrent search: parser/unit fixtures passed. Live tracker test intentionally ignored.
- Backup/import/export: XML roundtrip passed. No real user file imported.
- `.\build.ps1 -TestUI` passed with the offline catalog and all seven themes.

### Public release preparation

- Removed the obsolete UI patch, its JavaScript backup and the legacy migration helper. No standalone loader DLL was present.
- The source audit found only synthetic credential fixtures and generic example paths. JSON files were Tauri configuration and generated schemas. No library exports or log files were present. The audit excludes `RustTools/` and `TaigaRust/target/`.
- The previous executable embedded Cargo registry paths. The release script remaps compiler paths and the Cargo release profile strips MinGW symbols containing build directories. Keep binaries out of Git and check each release separately.
- Russian/English build verified with `node --check web/app.js`, `cargo check --locked`, `cargo test --locked` and `.\build.ps1`. Headless Edge with mock IPC passed switching, title fallback, genre selection and English bootstrap checks. Debug and release each passed 30 tests with one live tracker test ignored. MinGW emitted a nonfatal `corrupt .drectve at end of def file` warning. The rebuilt TaigaRust.exe matched the release SHA-256. The offline WebView2 test passed on all seven themes.
- Keep `Cargo.lock`, `tauri.conf.json`, bundled assets and tests in source control.

### Open Items

- Separate Git status/history could not be verified because `.git` is absent.
- Ignored live tracker test was unrun.
- Live Shikimori/Nyaa/AniLiberty/RuTor/RuTracker APIs and real magnet/torrent client association remain unverified.
- `rustfmt` cleanup remains open. See §11.

## 14. New Codex Chat Checklist

### Instructions

1. Read `PROJECT_CONTEXT.md` first.
2. Inspect only files relevant to the task.
3. Skip `target/` and binaries unless needed.
4. Edit code only on explicit request.
5. Keep any temporary edit backups outside the repository.
6. Run appropriate checks after edits (skip tests and `-TestUI` for minor CSS/HTML-only tweaks per §12).
7. Report:
   - Changed files
   - Work done
   - Checks passed
   - Items left unverified