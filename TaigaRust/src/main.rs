#![cfg_attr(
    not(any(debug_assertions, feature = "ui-test", test)),
    windows_subsystem = "windows"
)]
use anyhow::{Context, Result, bail, ensure};
use serde_json::{Value as V, json};
use std::{
    collections::HashMap,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::{
        Arc, LazyLock, Mutex,
        atomic::{AtomicU64, Ordering},
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
mod backup;
#[cfg(all(target_arch = "x86_64", target_os = "windows", target_env = "gnu"))]
mod webview2_loader;
mod detector;
mod feeds;
mod shiki;
mod statistics;
mod taskbar;
mod torrent_download;
mod updater;
#[cfg(feature = "ui-test")]
mod ui_test;
type Query = HashMap<String, String>;
#[cfg(test)]
static DIR: LazyLock<PathBuf> =
    LazyLock::new(|| std::env::temp_dir().join(format!("taiga-tests-{}", std::process::id())));
#[cfg(all(feature = "ui-test", not(test)))]
static DIR: LazyLock<PathBuf> = LazyLock::new(|| {
    std::env::temp_dir().join(format!("taiga-ui-{}-{}", std::process::id(), now()))
});
#[cfg(not(any(test, feature = "ui-test")))]
static DIR: LazyLock<PathBuf> =
    LazyLock::new(|| PathBuf::from(std::env::var_os("APPDATA").unwrap()).join("TaigaRust"));
static DB: Mutex<V> = Mutex::new(V::Null);
static REV: AtomicU64 = AtomicU64::new(1);
static NOW: Mutex<Vec<detector::Tracking>> = Mutex::new(Vec::new());
#[derive(Default)]
struct GenreJob {
    running: bool,
    pending: Option<bool>,
    result: V,
}
static GENRE_JOB: LazyLock<Mutex<GenreJob>> = LazyLock::new(|| Mutex::new(GenreJob::default()));
static HTTP: LazyLock<ureq::Agent> = LazyLock::new(|| http_builder().build());
fn http_builder() -> ureq::AgentBuilder {
    ureq::AgentBuilder::new()
        .user_agent(concat!("TaigaRust/", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(22))
        .tls_connector(Arc::new(native_tls::TlsConnector::new().unwrap()))
}
fn db() -> std::sync::MutexGuard<'static, V> {
    DB.lock().unwrap_or_else(|e| e.into_inner())
}
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs()
}
fn s(x: &V) -> &str {
    x.as_str().unwrap_or_default()
}
fn n(x: &V) -> i64 {
    x.as_f64().unwrap_or_default() as i64
}
fn arr(x: &V) -> &[V] {
    x.as_array().map(Vec::as_slice).unwrap_or_default()
}
fn find(x: &V, key: &str, id: i64) -> Option<usize> {
    arr(x).iter().position(|a| n(&a[key]) == id)
}
fn next(x: &V) -> i64 {
    arr(x).iter().map(|a| n(&a["id"])).max().unwrap_or(0) + 1
}
fn merge(a: &mut V, b: &V) {
    if let Some(obj) = b.as_object() {
        for (k, v) in obj {
            a[k] = v.clone()
        }
    }
}
fn language(value: &V) -> &'static str {
    match value.as_str() {
        Some("en" | "english") => "en",
        _ => "ru",
    }
}

fn glass_opacity(value: &V) -> i64 {
    value.as_i64().unwrap_or(75).clamp(20, 100)
}

fn load() -> Result<V> {
    load_from(&DIR)
}

fn load_from(data_dir: &Path) -> Result<V> {
    let path = data_dir.join("library.json");
    let has_profile = path.exists();
    let mut d: V = if has_profile {
        serde_json::from_slice(&fs::read(path)?)?
    } else {
        json!({"items":[],"feeds":[],"releases":[],"activity":[]})
    };
    for k in ["items", "feeds", "releases", "activity"] {
        ensure!(d[k].is_array(), "Повреждена база данных")
    }
    feeds::upgrade_library_feeds(d["feeds"].as_array_mut().unwrap());
    let mut settings = json!({"theme":"dark","start_status":"PLANNED","title_language":"ru","detect_enabled":true,"auto_add_detected":false,"auto_scrobble":false,"watch_folders":[],"torrent_dir":data_dir.join("torrents"),"torrent_auto_open":false,"torrent_refresh_minutes":20});
    for key in feeds::NETWORK_KEYS {
        settings[key] = json!("");
    }
    settings["auto_push_shikimori"] = json!(true);
    settings["auto_check_updates"] = json!(true);
    settings["minimize_to_tray"] = json!(false);
    settings["close_to_tray"] = json!(true);
    settings["frosted_glass"] = json!(true);
    // Load only supported preferences and the account's display settings.
    if let Some(saved) = d["settings"].as_object() {
        for (key, value) in saved {
            if matches!(
                key.as_str(),
                "minimize_to_tray" | "close_to_tray" | "frosted_glass" | "auto_check_updates"
            )
                && !value.is_boolean()
            {
                continue;
            }
            if settings.get(key).is_some() || key.starts_with("shikimori_") {
                settings[key] = value.clone();
            }
        }
    }
    settings[torrent_download::KEY] =
        torrent_download::restore(&d["settings"][torrent_download::KEY], has_profile, data_dir);
    settings["glass_opacity"] = json!(glass_opacity(&d["settings"]["glass_opacity"]));
    settings["title_language"] = json!(language(&settings["title_language"]));
    d["settings"] = settings;
    d["settings"]["rutracker_configured"] = json!(d["rutracker_jackett"].is_array());
    Ok(d)
}
fn update(f: impl FnOnce(&mut V) -> Result<V>) -> Result<V> {
    let mut guard = db();
    ensure!(!updater::restarting(), "TaigaRust");
    let mut d = guard.clone();
    let result = f(&mut d)?;
    save_database(&DIR, &d)?;
    *guard = d;
    REV.fetch_add(1, Ordering::Relaxed);
    Ok(result)
}

fn save_database(data_dir: &Path, d: &V) -> Result<()> {
    let tmp = data_dir.join("library.tmp");
    let mut out = fs::File::create(&tmp)?;
    serde_json::to_writer(&mut out, d)?;
    out.sync_all()?;
    drop(out);
    fs::rename(tmp, data_dir.join("library.json"))?;
    Ok(())
}
fn log(d: &mut V, msg: String) {
    let a = d["activity"].as_array_mut().unwrap();
    a.insert(0, json!({"message":msg,"ts":now()}));
    a.truncate(100)
}
fn counts(d: &V) -> V {
    let mut c = json!({});
    for a in arr(&d["items"]) {
        let k = s(&a["list_status"]);
        c[k] = json!(n(&c[k]) + 1)
    }
    c
}
fn genre_names(a: &V) -> impl Iterator<Item = &str> {
    arr(&a["genres"])
        .iter()
        .filter_map(V::as_str)
        .map(str::trim)
        .filter(|g| !g.is_empty())
}

#[derive(Default)]
struct GenreFilter {
    selected: std::collections::BTreeSet<String>,
    any: bool,
}

impl GenreFilter {
    fn parse(q: &Query) -> Result<Self> {
        let names: Vec<String> = match q.get("genres") {
            Some(raw) => serde_json::from_str(raw).context("Неверный список жанров")?,
            None => q.get("genre").cloned().into_iter().collect(),
        };
        Ok(Self {
            selected: names
                .iter()
                .map(|name| name.trim().to_lowercase())
                .filter(|name| !name.is_empty())
                .collect(),
            any: q
                .get("genre_mode")
                .is_some_and(|mode| mode.trim().eq_ignore_ascii_case("any")),
        })
    }

    fn matches(&self, mut names: impl Iterator<Item = String>) -> bool {
        if self.selected.is_empty() {
            true
        } else if self.any {
            names.any(|name| self.selected.contains(&name))
        } else {
            self.selected.is_subset(&names.collect())
        }
    }
}

fn library(d: &V, q: &Query) -> Result<V> {
    let filter = |k: &str| q.get(k).map_or("", String::as_str).trim().to_lowercase();
    let query = filter("q");
    let genre_filter = GenreFilter::parse(q)?;
    let mut genres = std::collections::BTreeMap::new();
    for name in arr(&d["items"]).iter().flat_map(genre_names) {
        genres.entry(name.to_lowercase()).or_insert(name);
    }
    let mut items: Vec<_> = arr(&d["items"])
        .iter()
        .filter(|a| {
            q.get("status")
                .is_none_or(|v| v == "ALL" || v == s(&a["list_status"]))
                && genre_filter.matches(genre_names(a).map(str::to_lowercase))
                && (query.is_empty()
                    || ["title", "title_english", "title_native"]
                        .iter()
                        .map(|k| s(&a[*k]))
                        .chain(arr(&a["synonyms"]).iter().filter_map(V::as_str))
                        .any(|title| title.to_lowercase().contains(&query)))
        })
        .collect();
    let sort = q.get("sort").map(String::as_str);
    match sort {
        Some("title") => {
            let english = d["settings"]["title_language"] == "en";
            items.sort_by_cached_key(|a| {
                let alt = s(&a["title_english"]);
                let title = s(&a["title"]);
                if !alt.is_empty() && (english || title.is_empty()) {
                    alt
                } else {
                    title
                }
                .trim()
                .to_lowercase()
            });
        }
        v => {
            let key = match v {
                Some("progress") => "progress",
                Some("score") => "score",
                Some("added") => "added_at",
                _ => "updated_at",
            };
            items.sort_by_key(|a| n(&a[key]))
        }
    }
    let descending = match q.get("order").map(String::as_str) {
        Some("asc") => false,
        Some("desc") => true,
        _ => sort != Some("title"),
    };
    if descending {
        items.reverse();
    }
    let genres: Vec<_> = genres.into_values().collect();
    Ok(json!({"items":items,"counts":counts(d),"genres":genres}))
}

fn needs_genre_refresh(a: &V) -> bool {
    // The old REST loader marked both incomplete and empty genre lists as checked.
    n(&a["service_id"]) > 0 && (a["genres_checked"] == true || genre_names(a).next().is_none())
}

fn apply_genres(d: &mut V, mut fetched: HashMap<i64, V>, refresh_all: bool) -> usize {
    let mut matched = 0;
    for a in d["items"].as_array_mut().unwrap() {
        if (refresh_all || needs_genre_refresh(a))
            && let Some(genres) = fetched.remove(&n(&a["service_id"]))
        {
            a["genres"] = genres;
            a.as_object_mut().unwrap().remove("genres_checked");
            matched += 1;
        }
    }
    matched
}

fn enrich_genres(refresh_all: bool) -> Result<V> {
    // Take one snapshot so skipped IDs are retried only on the next run.
    let ids: Vec<_> = arr(&db()["items"])
        .iter()
        .filter(|a| {
            if refresh_all {
                n(&a["service_id"]) > 0
            } else {
                needs_genre_refresh(a)
            }
        })
        .map(|a| n(&a["service_id"]))
        .collect();
    let mut matched = 0;
    for batch in ids.chunks(50) {
        let fetched = shiki::genres_batch(batch)?;
        if !fetched.is_empty() {
            update(|d| {
                matched += apply_genres(d, fetched, refresh_all);
                Ok(V::Null)
            })?;
        }
    }
    Ok(json!({"processed":ids.len(),"matched":matched}))
}

fn queue_genres(refresh_all: bool) {
    // Keep the WebView integration tests offline.
    if cfg!(any(test, feature = "ui-test")) && !refresh_all {
        return;
    }
    let mut job = GENRE_JOB.lock().unwrap();
    job.pending = Some(refresh_all || job.pending == Some(true));
    if job.running {
        return;
    }
    job.running = true;
    thread::spawn(|| {
        loop {
            let refresh_all = {
                let mut job = GENRE_JOB.lock().unwrap();
                let Some(refresh_all) = job.pending.take() else {
                    job.running = false;
                    break;
                };
                refresh_all
            };
            let result = match enrich_genres(refresh_all) {
                Ok(result) => result,
                Err(error) => json!({"error":error.to_string()}),
            };
            let mut job = GENRE_JOB.lock().unwrap();
            if refresh_all || result.get("error").is_some() || result["processed"] != 0 {
                job.result = result;
            }
        }
    });
}
fn status(st: &str) -> Result<&str> {
    ensure!(
        matches!(
            st,
            "PLANNED" | "COMPLETED" | "DROPPED" | "ON_HOLD" | "WATCHING"
        ),
        "Недопустимый статус"
    );
    Ok(st)
}
fn dirty(a: &mut V) {
    a["dirty"] = json!(true);
    a["updated_at"] = json!(now())
}
fn add(mut a: V, st: &str) -> Result<V> {
    status(st)?;
    update(|d| {
        let list = &mut d["items"];
        if let Some(i) = find(list, "service_id", n(&a["service_id"])) {
            return Ok(json!({"item":list[i],"existing":true}));
        }
        a["id"] = json!(next(list));
        a["added_at"] = json!(now());
        a["list_status"] = json!(st);
        a["progress"] = json!(if st == "COMPLETED" {
            n(&a["total_episodes"])
        } else {
            0
        });
        a["score"] = json!(0);
        a["changed"] = json!({"list_status":true});
        if st == "COMPLETED" {
            a["changed"]["progress"] = json!(true);
        }
        dirty(&mut a);
        list.as_array_mut().unwrap().push(a.clone());
        log(d, format!("Добавлено — {}", s(&a["title"])));
        Ok(json!({"item":a}))
    })
}
fn item(id: i64) -> Result<V> {
    let d = db();
    Ok(d["items"][find(&d["items"], "id", id).context("Тайтл не найден")?].clone())
}
fn edit(id: i64, op: &str, b: &V) -> Result<V> {
    let meta = if op == "refresh" {
        Some(shiki::details(n(&item(id)?["service_id"]))?)
    } else {
        None
    };
    let mut watched = None;
    let result = update(|d| {
        let i = find(&d["items"], "id", id).context("Тайтл не найден")?;
        if op == "delete" {
            let a = d["items"].as_array_mut().unwrap().remove(i);
            log(d, format!("Удалено локально — {}", s(&a["title"])));
            return Ok(json!({"ok":true}));
        }
        let previous = d["items"][i]["progress"].clone();
        let mut advanced = false;
        let a = &mut d["items"][i];
        if let Some(v) = meta {
            if v.get("genres").is_some() {
                a.as_object_mut().unwrap().remove("genres_checked");
            }
            merge(a, &v)
        } else {
            let before = a.clone();
            if op == "edit" {
                status(s(&b["list_status"]))?;
                for k in ["progress", "total_episodes", "score"] {
                    ensure!(
                        b[k].as_u64()
                            .is_some_and(|x| x <= if k == "score" { 100 } else { 100000 }),
                        "Неверное число"
                    );
                    a[k] = b[k].clone()
                }
                a["notes"] = json!(s(&b["notes"]));
                a["list_status"] = b["list_status"].clone();
            } else {
                let total = n(&a["total_episodes"]);
                if op == "resolve" {
                    let ep = n(&b["episode"]);
                    ensure!(
                        ep > n(&a["progress"])
                            && (total <= 0 || ep <= total)
                            && (b.get("service_id").is_none()
                                || b["service_id"] == a["service_id"]),
                        "Серия уже отмечена или данные тайтла изменились"
                    );
                }
                let p = if op == "resolve" {
                    n(&b["episode"])
                } else {
                    n(&a["progress"]) + n(&b["delta"]).clamp(-1, 1)
                };
                let p = p.clamp(0, if total > 0 { total } else { 100000 });
                a["progress"] = json!(p);
                if p > 0 && p == total {
                    a["list_status"] = json!("COMPLETED")
                } else if p > 0 || a["list_status"] == "COMPLETED" {
                    a["list_status"] = json!("WATCHING")
                }
            }
            for key in ["list_status", "progress", "score", "notes"] {
                if before[key] != a[key] && !(key == "notes" && s(&before[key]) == s(&a[key])) {
                    a["changed"][key] = json!(true);
                    dirty(a);
                }
            }
            advanced = n(&a["progress"]) > n(&before["progress"]);
        }
        let a = a.clone();
        if advanced {
            statistics::record_increase(d, &a, &previous, b.get("entered_progress"));
        }
        if advanced
            && n(&a["service_id"]) > 0
            && d["settings"]["auto_push_shikimori"] == true
            && !arr(&d["session"]).is_empty()
        {
            watched = Some(d["settings"]["shikimori_user"].clone());
        }
        log(d, format!("{} • {} эп.", s(&a["title"]), n(&a["progress"])));
        Ok(json!({"item":a}))
    })?;
    if let Some(user) = watched {
        shiki::auto_push(&result["item"], user);
    }
    Ok(result)
}
fn prepare_folder(path: &str, settings: &V) -> Result<()> {
    ensure!(!path.trim().is_empty(), "Сначала укажите папку просмотра");
    let p = Path::new(path);
    if arr(&settings["watch_folders"]).iter().any(|v| s(v).trim() == path) {
        ensure!(p.is_dir(), "Папка не найдена или недоступна: {path}");
    } else {
        ensure!(
            p == *DIR || p == Path::new(s(&settings["torrent_dir"])),
            "Сначала сохраните папку в настройках"
        );
        fs::create_dir_all(p)?;
    }
    Ok(())
}

fn open(path: &str) -> Result<V> {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    let w: Vec<u16> = path.encode_utf16().chain([0]).collect();
    ensure!(
        unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                std::ptr::null(),
                w.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                1,
            )
        } as usize
            > 32,
        "Не удалось открыть"
    );
    Ok(json!({"ok":true}))
}
fn route(method: &str, path: &str, q: Query, raw: &str) -> Result<V> {
    let b: V = if raw.is_empty() || path.starts_with("/api/import/") {
        json!({})
    } else {
        serde_json::from_str(raw)?
    };
    let parts: Vec<_> = path.trim_start_matches("/api/").split('/').collect();
    let id = |v: &str| -> Result<i64> {
        let i = v.parse()?;
        ensure!(i > 0);
        Ok(i)
    };
    match (method, parts.as_slice()) {
        ("GET", ["status"]) => Ok(json!({"version":env!("CARGO_PKG_VERSION")})),
        (_, ["update", action]) => updater::route(method, action, &b),
        ("GET", ["bootstrap"]) => {
            let d = db();
            Ok(
                json!({"version":env!("CARGO_PKG_VERSION"),"data_dir":*DIR,"counts":counts(&d),"settings":d["settings"],"activity":d["activity"],"players":detector::players(),"now_playing":detector::now_playing(&d),"update":updater::status()}),
            )
        }
        ("GET", ["events"]) => {
            let now = detector::now_playing(&db());
            let genres = GENRE_JOB.lock().unwrap();
            Ok(
                json!({"revision":REV.load(Ordering::Relaxed),"now":now,"update":updater::status(),
                "genres":{"running":genres.running,"result":genres.result}}),
            )
        }
        ("GET", ["statistics"]) => {
            let starts: [u64; 12] = serde_json::from_str(q.get("months").context("months")?)?;
            ensure!(starts.windows(2).all(|pair| pair[0] < pair[1]));
            Ok(statistics::summary(&db(), starts, now()))
        }
        ("GET", ["library"]) => {
            let (mut result, roots) = {
                let d = db();
                (library(&d, &q)?, d["settings"]["watch_folders"].clone())
            };
            detector::availability(&roots, result["items"].as_array_mut().unwrap());
            Ok(result)
        }
        ("POST", ["library", "enrich-genres"]) => {
            queue_genres(b["all"] == true);
            Ok(json!({"queued":true}))
        }
        ("GET", ["library", v]) => Ok(json!({"item":item(id(v)?)?})),
        ("GET", ["library", v, "next-file"]) => detector::local_episode(id(v)?, None),
        ("POST", ["library", v, "play"]) => detector::local_episode(id(v)?, Some(&b)),
        ("PUT", ["library", v]) => edit(id(v)?, "edit", &b),
        ("DELETE", ["library", v]) => edit(id(v)?, "delete", &b),
        ("POST", ["library", v, op @ ("progress" | "refresh")]) => edit(id(v)?, op, &b),
        ("POST", ["library", "from-service"]) => {
            add(shiki::details(n(&b["service_id"]))?, s(&b["list_status"]))
        }
        ("GET", ["anime", "details", v]) => Ok(shiki::linked(shiki::details(id(v)?)?)),
        ("GET", ["anime", "genres"]) => shiki::genre_catalog(),
        ("GET", ["anime", op]) => shiki::search(op, q),
        ("POST", ["sync", "shikimori", op]) => shiki::account(op, b),
        ("POST", ["sync", "shikimori"]) => shiki::account("sync", b),
        ("PUT", ["settings"]) => update(|d| {
            let settings = &mut d["settings"];
            for (k, v) in b.as_object().context("settings")? {
                ensure!(
                    !k.starts_with("shikimori")
                        && k != torrent_download::KEY
                        && settings.get(k).is_some()
                );
                if matches!(
                    k.as_str(),
                    "auto_push_shikimori" | "minimize_to_tray" | "close_to_tray"
                        | "frosted_glass" | "auto_check_updates"
                ) {
                    ensure!(v.is_boolean());
                }
                if feeds::NETWORK_KEYS.contains(&k.as_str()) {
                    feeds::validate_network_setting(k, v)?;
                }
                settings[k] = match k.as_str() {
                    "title_language" => json!(language(v)),
                    "glass_opacity" => json!(glass_opacity(v)),
                    _ => v.clone(),
                };
            }
            Ok(json!({"settings":settings}))
        }),
        ("POST", ["system", "open-url"]) => {
            let u = url::Url::parse(s(&b["url"]))?;
            ensure!(matches!(u.scheme(), "https" | "http"));
            open(u.as_str())
        }
        ("POST", ["settings", "torrent-download-folder", "open"]) => {
            torrent_download::open_download_folder()
        }
        ("POST", ["system", "open-folder"]) => {
            let path = s(&b["path"]);
            let settings = db()["settings"].clone();
            prepare_folder(path, &settings)?;
            open(path)
        }
        ("POST", ["export", "save"]) => backup::export(s(&b["format"])),
        ("POST", ["import", kind]) => {
            let result = backup::import(kind, raw)?;
            queue_genres(false);
            Ok(result)
        }
        ("GET", ["players"]) => Ok(json!({"items":detector::players()})),
        ("POST", ["detector", "test"]) => Ok(detector::analyze(s(&b["filename"]))),
        ("POST", ["detector", "dismiss"]) => {
            detector::dismiss();
            Ok(json!({}))
        }
        ("POST", ["detector", "resolve"]) => detector::resolve(n(&b["anime_id"]), n(&b["episode"])),
        _ => feeds::route(method, &parts, &q, b),
    }
}
fn theme_icon(theme: &str) -> &'static [u8] {
    match theme {
        "ocean" => include_bytes!("../assets/themes/ocean.ico"),
        "forest" => include_bytes!("../assets/themes/forest.ico"),
        "sakura" => include_bytes!("../assets/themes/sakura.ico"),
        "sand" => include_bytes!("../assets/themes/sand.ico"),
        "dark" | "light" => include_bytes!("../assets/themes/dark.ico"),
        "amethyst" => include_bytes!("../assets/themes/amethyst.ico"),
        "ruby" => include_bytes!("../assets/themes/ruby.ico"),
        "graphite" => include_bytes!("../assets/themes/graphite.ico"),
        _ => include_bytes!("../assets/TaigaRust.ico"),
    }
}
fn native_theme(name: &str) -> tauri::Theme {
    match name {
        "light" | "sand" | "sakura" => tauri::Theme::Light,
        _ => tauri::Theme::Dark,
    }
}

fn set_backdrop(window: &WebviewWindow, enabled: bool) -> bool {
    use windows_sys::Win32::Foundation::HWND;

    // The manifest enables Foundation but not the windows-sys DWM bindings.
    #[link(name = "dwmapi.dll", kind = "raw-dylib")]
    unsafe extern "system" {
        fn DwmExtendFrameIntoClientArea(hwnd: HWND, margins: *const [i32; 4]) -> i32;
        fn DwmSetWindowAttribute(hwnd: HWND, attr: u32, value: *const i32, size: u32) -> i32;
    }
    const DWMWA_SYSTEMBACKDROP_TYPE: u32 = 38;
    const NONE: i32 = 1;
    const MICA: i32 = 2;
    const ACRYLIC: i32 = 3;

    let Ok(hwnd) = window.hwnd() else {
        return false;
    };
    // MARGINS consists of four consecutive signed ints (left, right, top, bottom).
    // SAFETY: DWM reads the array synchronously. Negative margins cover the entire client.
    let extend = |margin: i32| unsafe {
        DwmExtendFrameIntoClientArea(hwnd.0, &[margin; 4]) >= 0
    };
    // SAFETY: DWM reads one 32-bit backdrop enum for the duration of the call.
    let set = |kind: i32| unsafe {
        DwmSetWindowAttribute(
            hwnd.0,
            DWMWA_SYSTEMBACKDROP_TYPE,
            &kind,
            std::mem::size_of_val(&kind) as u32,
        ) >= 0
    };
    if enabled && (set(ACRYLIC) || set(MICA)) && extend(-1) {
        true
    } else {
        set(NONE);
        extend(0);
        false
    }
}

fn dispatch(method: &str, path: &str, raw: &str) -> Result<V> {
    ensure!(path.starts_with("/api/"), "Неизвестный запрос");
    let (path, params) = path.split_once('?').unwrap_or((path, ""));
    let query = url::form_urlencoded::parse(params.as_bytes())
        .into_owned()
        .collect();
    route(method, path, query, raw)
}

#[tauri::command]
async fn request(
    window: WebviewWindow,
    method: String,
    path: String,
    raw: String,
) -> Result<V, String> {
    if raw.len() > 32_000_000 {
        return Err("Размер данных превышает 32 МБ".to_owned());
    }
    if method == "POST" && path == "/api/settings/torrent-download-folder/choose" {
        let owner = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
        return tauri::async_runtime::spawn_blocking(move || torrent_download::choose(owner))
            .await
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string());
    }
    let changes = (method == "PUT" && path == "/api/settings")
        .then(|| serde_json::from_str::<V>(&raw).ok())
        .flatten();
    let theme_change = changes.as_ref().is_some_and(|v| v.get("theme").is_some());
    let backdrop = path == "/api/bootstrap"
        || changes.as_ref().is_some_and(|v| v.get("frosted_glass").is_some());
    // Blocking network and filesystem work must stay off the WebView2 event loop.
    let mut response = tauri::async_runtime::spawn_blocking(move || dispatch(&method, &path, &raw))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;
    if updater::restarting() {
        window.app_handle().exit(0);
    }
    if theme_change {
        let name = s(&response["settings"]["theme"]);
        let icon = tauri::image::Image::from_bytes(theme_icon(name)).map_err(|e| e.to_string())?;
        window.set_icon(icon).map_err(|e| e.to_string())?;
        taskbar::refresh(&window).map_err(|e| e.to_string())?;
        window
            .set_theme(Some(native_theme(name)))
            .map_err(|e| e.to_string())?;
    }
    if backdrop {
        let enabled = response["settings"]["frosted_glass"] == true;
        response["native_backdrop"] = json!(set_backdrop(&window, enabled));
    }
    Ok(response)
}

fn desktop() -> Result<()> {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![request])
        .setup(|app| {
            let theme = s(&db()["settings"]["theme"]).to_owned();
            let window =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("TaigaRust")
                    .transparent(true)
                    .background_color(tauri::window::Color(0, 0, 0, 0))
                    .inner_size(1320., 840.)
                    .min_inner_size(980., 640.)
                    .center()
                    .data_directory(DIR.join("webview2"))
                    .theme(Some(native_theme(&theme)))
                    .icon(tauri::image::Image::from_bytes(theme_icon(&theme))?)?
                    .on_navigation(|url| {
                        url.scheme() == "http"
                            && url.host_str() == Some("tauri.localhost")
                            && url.port().is_none()
                    })
                    .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                    .build()?;
            taskbar::install(&window)?;
            taskbar::refresh(&window)?;
            updater::startup();
            #[cfg(feature = "ui-test")]
            ui_test::exercise(window);
            #[cfg(not(feature = "ui-test"))]
            {
                thread::spawn(detector::monitor);
                thread::spawn(feeds::monitor);
            }
            Ok(())
        })
        .run(tauri::generate_context!())?;
    Ok(())
}
#[cfg(not(any(test, feature = "ui-test")))]
fn migrate_library() -> Result<()> {
    let dest = DIR.join("library.json");
    if dest.try_exists()? {
        return Ok(());
    }
    // The previous profile inserted "Next" before the Rust suffix.
    let legacy = DIR.with_file_name("TaigaRust".replace("Rust", "NextRust"));
    let source = legacy.join("library.json");
    if source.try_exists()? {
        // Publish only a complete copy while holding the new profile's lock.
        let tmp = DIR.join("library.tmp");
        fs::copy(source, &tmp)?;
        fs::rename(tmp, dest)?;
    }
    Ok(())
}

fn run(genres_only: bool) -> Result<()> {
    if !genres_only {
        updater::pin_executable();
    }
    fs::create_dir_all(&*DIR)?;
    let lock = fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(false)
        .open(DIR.join("app.lock"))?;
    lock.try_lock().context("TaigaRust уже запущена")?;
    #[cfg(not(any(test, feature = "ui-test")))]
    migrate_library()?;
    *db() = load()?;
    if genres_only {
        println!("{}", enrich_genres(false)?);
        return Ok(());
    }
    queue_genres(false);
    desktop()
}
fn main() {
    let genres_only = std::env::args_os()
        .nth(1)
        .is_some_and(|v| v == "--enrich-genres");
    if let Err(e) = run(genres_only) {
        let msg = format!("TaigaRust — {e:#}");
        eprintln!("{msg}");
        if genres_only {
            std::process::exit(1);
        }
        let w: Vec<u16> = msg.encode_utf16().chain([0]).collect();
        unsafe {
            windows_sys::Win32::UI::WindowsAndMessaging::MessageBoxW(
                std::ptr::null_mut(),
                w.as_ptr(),
                std::ptr::null(),
                16,
            );
        }
    }
}

#[cfg(test)]
mod library_tests {
    use super::*;

    #[test]
    fn watch_folder_must_be_saved_and_exist() {
        let root = std::env::temp_dir();
        let missing = root.join(format!("taiga-missing-{}", std::process::id()));
        let settings = json!({"watch_folders": [missing, root]});
        prepare_folder(root.to_str().unwrap(), &settings).unwrap();
        assert!(prepare_folder(missing.to_str().unwrap(), &settings).is_err());
        assert!(!missing.exists());
        assert!(prepare_folder(" ", &settings).is_err());
        assert!(prepare_folder(root.to_str().unwrap(), &json!({})).is_err());
    }

    #[test]
    fn sort_direction_reverses_ties_and_missing_scores() {
        let d = json!({"items":[{"id":1,"score":70},{"id":2},{"id":3,"score":70}]});
        for (order, expected) in [("asc", [2, 1, 3]), ("desc", [3, 1, 2])] {
            let q = Query::from([("sort".into(), "score".into()), ("order".into(), order.into())]);
            let result = library(&d, &q).unwrap();
            let ids: Vec<_> = arr(&result["items"]).iter().map(|a| n(&a["id"])).collect();
            assert_eq!(ids, expected);
        }
    }

    #[test]
    fn glass_opacity_limits() {
        assert_eq!(glass_opacity(&V::Null), 75);
        assert_eq!(glass_opacity(&json!(42.5)), 75);
        assert_eq!(glass_opacity(&json!(-1)), 20);
        assert_eq!(glass_opacity(&json!(55)), 55);
        assert_eq!(glass_opacity(&json!(101)), 100);
    }

    #[test]
    fn language_migration() {
        for value in [V::Null, json!("romaji"), json!("ru"), json!("unsupported")] {
            assert_eq!(language(&value), "ru");
        }
        for value in [json!("english"), json!("en")] {
            assert_eq!(language(&value), "en");
        }
    }

    #[test]
    fn genre_filter_and_sort_orders() {
        let mut d = json!({"items":[
            {"id":1,"title":"Я","title_english":"Alpha","genres":[" Драма "],"list_status":"WATCHING","score":70,"progress":7,"added_at":1,"updated_at":2},
            {"id":2,"title":"А","title_english":"Zulu","genres":["Комедия","драма"],"list_status":"PLANNED","score":90,"progress":3,"added_at":3,"updated_at":1},
            {"id":3,"title":"Б","genres":["Драма"],"list_status":"WATCHING","score":80,"progress":8,"added_at":2,"updated_at":3},
            {"id":4,"title":"В","list_status":"WATCHING","score":100}
        ]});
        let mut q = Query::from([("genre".into(), "ДРАМА".into())]);
        let ids = |d: &V, q: &Query| {
            arr(&library(d, q).unwrap()["items"])
                .iter()
                .map(|a| n(&a["id"]))
                .collect::<Vec<_>>()
        };
        assert_eq!(
            library(&d, &q).unwrap()["genres"],
            json!(["Драма", "Комедия"])
        );
        for (sort, ascending) in [
            ("title", [2, 3, 1]),
            ("updated", [2, 1, 3]),
            ("added", [1, 3, 2]),
            ("score", [1, 3, 2]),
            ("progress", [2, 1, 3]),
        ] {
            q.insert("sort".into(), sort.into());
            let mut descending = ascending;
            descending.reverse();
            let default = if sort == "title" { ascending } else { descending };
            assert_eq!(ids(&d, &q), default, "{sort} default");
            for (order, expected) in [("asc", ascending), ("desc", descending)] {
                q.insert("order".into(), order.into());
                assert_eq!(ids(&d, &q), expected, "{sort} {order}");
            }
            q.remove("order");
        }
        d["settings"]["title_language"] = json!("en");
        q.insert("sort".into(), "title".into());
        assert_eq!(ids(&d, &q), [1, 2, 3]);
        q.insert("status".into(), "WATCHING".into());
        q.insert("q".into(), "alpha".into());
        assert_eq!(ids(&d, &q), [1]);
        q.insert("genre".into(), "Комедия".into());
        assert!(ids(&d, &q).is_empty());
        q.remove("genre");
        q.insert(
            "genres".into(),
            json!([" драма ", "Комедия", "Драма"]).to_string(),
        );
        assert!(ids(&d, &q).is_empty());
        q.insert("genre_mode".into(), "any".into());
        assert_eq!(ids(&d, &q), [1]);
        q.remove("q");
        q.remove("status");
        assert_eq!(ids(&d, &q), [1, 2, 3]);
        q.insert("genre_mode".into(), "all".into());
        assert_eq!(ids(&d, &q), [2]);
        q.insert("genres".into(), "[]".into());
        assert_eq!(ids(&d, &q).len(), 4);
        q.insert("genres".into(), "oops".into());
        assert!(library(&d, &q).is_err());
    }

    #[test]
    fn retry_empty_genres_and_preserve_local_changes() {
        let mut d = json!({"items":[
            {"service_id":8,"genres_checked":true,"genres":[null," "],"updated_at":5,"dirty":true},
            {"service_id":9,"genres":["Драма"]},
            {"service_id":10,"genres_checked":true}
        ]});
        let fetched = HashMap::from([(8, json!(["Комедия"])), (9, json!(["Школа"]))]);
        assert_eq!(apply_genres(&mut d, fetched, false), 1);
        assert_eq!(
            d["items"][0],
            json!({"service_id":8,"genres":["Комедия"],"updated_at":5,"dirty":true})
        );
        assert_eq!(d["items"][1]["genres"], json!(["Драма"]));
        assert!(needs_genre_refresh(&d["items"][2]));
    }

    #[test]
    fn migrate_incomplete_rest_genres_once() {
        let mut d = json!({"items":[
            {"service_id":41226,"list_status":"COMPLETED","genres_checked":true,"genres":["Комедия"]},
            {"service_id":35860,"list_status":"COMPLETED","genres_checked":true,"genres":["Сёнен","Комедия","Школа"]}
        ]});
        let q = Query::from([
            ("status".into(), "COMPLETED".into()),
            ("genres".into(), json!(["Романтика"]).to_string()),
        ]);
        assert!(arr(&library(&d, &q).unwrap()["items"]).is_empty());
        let fetched = HashMap::from([
            (41226, json!(["Комедия", "Романтика"])),
            (35860, json!(["Сёнен", "Комедия", "Романтика", "Школа"])),
        ]);
        assert_eq!(apply_genres(&mut d, fetched.clone(), false), 2);
        assert_eq!(arr(&library(&d, &q).unwrap()["items"]).len(), 2);
        assert_eq!(apply_genres(&mut d, fetched, false), 0);
        let fetched = HashMap::from([(41226, json!(["Романтика", "Комедия", "Школа"]))]);
        assert_eq!(apply_genres(&mut d, fetched, true), 1);
        assert_eq!(
            d["items"][0]["genres"],
            json!(["Романтика", "Комедия", "Школа"])
        );
    }
}
