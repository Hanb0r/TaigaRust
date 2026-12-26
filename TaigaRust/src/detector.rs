use super::*;
use regex::Regex;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use windows::Foundation::TypedEventHandler;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as MediaSession,
    GlobalSystemMediaTransportControlsSessionManager as MediaManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as MediaStatus,
};
use windows::Win32::Storage::Packaging::Appx::GetApplicationUserModelId;
use windows::Win32::System::WinRT::{RO_INIT_MULTITHREADED, RoInitialize, RoUninitialize};
use windows_sys::Win32::{Foundation::*, System::Threading::*, UI::WindowsAndMessaging::*};
const BROWSERS: &[&str] = &["chrome", "msedge", "firefox", "brave", "browser"];
unsafe extern "system" fn window(hwnd: HWND, data: LPARAM) -> BOOL {
    unsafe {
        if IsWindowVisible(hwnd) == 0
            || GetWindowLongW(hwnd, GWL_EXSTYLE) & WS_EX_TOOLWINDOW as i32 != 0
        {
            return 1;
        }
        let mut buf = [0u16; 2048];
        let len = GetWindowTextW(hwnd, buf.as_mut_ptr(), 2048);
        if len < 2 {
            return 1;
        }
        let title = String::from_utf16_lossy(&buf[..len as usize]);
        let mut pid = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h.is_null() {
            return 1;
        }
        let mut size = 2048;
        let ok = QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut size);
        if ok == 0 {
            CloseHandle(h);
            return 1;
        }
        let exe = String::from_utf16_lossy(&buf[..size as usize]).to_lowercase();
        let name = exe
            .rsplit('\\')
            .next()
            .unwrap_or("")
            .trim_end_matches(".exe");
        if [
            "vlc",
            "mpv",
            "mpvnet",
            "mpc-hc",
            "mpc-hc64",
            "mpc-be",
            "mpc-be64",
            "potplayer",
            "potplayermini64",
            "potplayermini",
            "kodi",
            "smplayer",
            "zplayer",
            "microsoft.media.player",
            "videoplaybackui",
            "wmplayer",
        ]
        .contains(&name)
            || (BROWSERS.contains(&name)
                && ["crunchyroll", "netflix", "wink", "кинопоиск", "hidive"]
                    .iter()
                    .any(|k| title.to_lowercase().contains(k)))
        {
            let mut app_id = [0u16; 256];
            let mut app_id_len = app_id.len() as u32;
            let app_id_result = GetApplicationUserModelId(
                windows::Win32::Foundation::HANDLE(h),
                &mut app_id_len,
                Some(windows::core::PWSTR(app_id.as_mut_ptr())),
            );
            let app_id = (app_id_result.0 == 0 && app_id_len > 1)
                .then(|| String::from_utf16_lossy(&app_id[..app_id_len as usize - 1]));
            (*(data as *mut Vec<V>)).push(json!({"name":name,"title":title,
                "window":[pid,hwnd as usize],"exe":exe,"app_id":app_id}));
        }
        CloseHandle(h);
        1
    }
}
fn playback_windows() -> Vec<V> {
    let mut out = Vec::new();
    unsafe {
        EnumWindows(Some(window), &mut out as *mut _ as isize);
    }
    out
}
pub fn players() -> Vec<V> {
    playback_windows()
        .into_iter()
        .map(|p| json!({"name":p["name"],"title":p["title"],"window":p["window"]}))
        .collect()
}
macro_rules! re {
    ($r:literal) => {{
        static R: LazyLock<Regex> = LazyLock::new(|| Regex::new($r).unwrap());
        &*R
    }};
}
pub fn parse(name: &str) -> V {
    let raw = name.rsplit(['\\', '/']).next().unwrap_or(name);
    let group = re!(r"^\[([^\]]+)\]").captures(raw).map(|c| c[1].to_owned());
    let resolution = re!(r"(?i)(480|720|1080|1440|2160)p")
        .find(raw)
        .map(|m| m.as_str());
    let clean=re!(r"(?i)\.(mkv|avi|mp4|webm|mov|m4v)\b.*|[ \-–]+(vlc|mpv|potplayer|crunchyroll|netflix|hidive|кинопоиск)\b.*|\[[^\]]*\]|\([^)]*(?:\d{3,4}p|web-dl|x26[45])[^)]*\)").replace_all(raw," ").replace(['.','_']," ");
    let clean = clean.trim();
    let cap=re!(r"(?i)(?:\bs(\d{1,2})\s*e|(?:^|[\s\-])(?:episode|ep|e|серия|серии)\s*#?\s*|\s+[-–—]\s*|\s+#)(\d{1,4})(?:v\d+)?\b").captures(clean);
    let mut title = clean;
    let mut season = None;
    let mut episode = None;
    if let Some(c) = cap {
        title = &clean[..c.get(0).unwrap().start()];
        season = c.get(1).and_then(|v| v.as_str().parse::<i64>().ok());
        episode = c[2].parse::<i64>().ok()
    } else if let Some(c) = re!(r"(?i)\s+(\d{1,3})(?:v\d+|\s*серия)?$").captures(clean) {
        if c[1].len() > 1 || clean.ends_with("серия") {
            episode = c[1].parse().ok();
            title = &clean[..c.get(0).unwrap().start()]
        }
    }
    let special = episode == Some(0)
        || re!(r"(?i)\b(?:ova|oad|ona-special|specials?|sp\d*|ncop|nced|спешл)\b").is_match(clean);
    json!({"title":title.trim_matches([' ','-','–']),"episode":episode,"season":season,"is_special":special,"resolution":resolution,"group":group})
}
fn norm(t: &str) -> String {
    t.to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect()
}
fn aliases(a: &V) -> impl Iterator<Item = String> + '_ {
    [&a["title"], &a["title_english"], &a["title_native"]]
        .into_iter()
        .chain(arr(&a["synonyms"]))
        .map(|v| norm(s(v)))
        .filter(|t| !t.is_empty())
}

fn next_episode(a: &V) -> i64 {
    let total = n(&a["total_episodes"]);
    let progress = n(&a["progress"]).max(0);
    if total > 0 && progress >= total {
        1
    } else {
        progress.saturating_add(1)
    }
}

fn folder_keys(folder: &str) -> Vec<String> {
    let mut keys = vec![norm(folder)];
    let tags = re!(r"\[[^\]]*\]|\([^)]*\)");
    if tags.is_match(folder) {
        keys.push(norm(&tags.replace_all(folder, "")));
    }
    keys
}

#[cfg(test)]
fn matches_folder(folder: &str, names: &[String]) -> bool {
    folder_keys(folder).iter().any(|key| names.contains(key))
}

pub fn availability(roots: &V, items: &mut [V]) {
    let mut wanted = HashMap::<String, Vec<(usize, i64)>>::new();
    for (i, a) in items.iter_mut().enumerate() {
        let ep = next_episode(a);
        a["next_episode"] = json!(ep);
        a["has_next_episode"] = json!(false);
        if !arr(roots).is_empty() {
            for name in aliases(a) {
                wanted.entry(name).or_default().push((i, ep));
            }
        }
    }
    scan(roots, &wanted, |i, _| {
        items[i]["has_next_episode"] = json!(true)
    });
}

fn episode_file(roots: &V, names: &[String], ep: i64) -> Option<PathBuf> {
    let wanted = names
        .iter()
        .map(|name| (name.clone(), vec![(0, ep)]))
        .collect();
    let mut found = None;
    scan(roots, &wanted, |_, path| found = Some(path));
    found
}

// Resolve each request once, preserving root priority and filename order.
fn scan(
    roots: &V,
    wanted: &HashMap<String, Vec<(usize, i64)>>,
    mut found: impl FnMut(usize, PathBuf),
) {
    let mut done = std::collections::HashSet::new();
    for root in arr(roots) {
        let Ok(dirs) = fs::read_dir(s(root)) else {
            continue;
        };
        let mut matches = HashMap::<usize, PathBuf>::new();
        for dir in dirs.flatten() {
            let requests: Vec<_> = folder_keys(&dir.file_name().to_string_lossy())
                .iter()
                .filter_map(|key| wanted.get(key))
                .flatten()
                .filter(|(i, _)| !done.contains(i))
                .copied()
                .collect();
            if requests.is_empty() || !dir.file_type().is_ok_and(|t| t.is_dir()) {
                continue;
            }
            let Ok(files) = fs::read_dir(dir.path()) else {
                continue;
            };
            for file in files.flatten() {
                let path = file.path();
                let Some(name) = path.file_name().and_then(|v| v.to_str()) else {
                    continue;
                };
                if !re!(r"(?i)\.(mkv|mp4|avi|webm|mov)$").is_match(name)
                    || !file.file_type().is_ok_and(|t| t.is_file())
                {
                    continue;
                }
                let mut parsed = parse(name);
                // A bare number is unambiguous inside a matched series directory.
                if re!(r"(?i)^\d{1,4}\.(mkv|mp4|avi|webm|mov)$").is_match(name) {
                    parsed = parse(&format!("Episode {name}"));
                }
                if parsed["episode"].is_number()
                    && parsed["is_special"] == false
                    && !re!(r"(?i)\b(ova|oad|specials?|sp)\d*\b").is_match(name)
                {
                    for &(i, ep) in &requests {
                        if parsed["episode"] == ep && matches.get(&i).is_none_or(|old| &path < old)
                        {
                            matches.insert(i, path.clone());
                        }
                    }
                }
            }
        }
        for (i, path) in matches {
            done.insert(i);
            found(i, path);
        }
    }
}

const MIN_WATCH_SECS: u64 = 1200;
const MAX_SAMPLE_GAP: Duration = Duration::from_secs(8);
const TICKS_PER_SECOND: f64 = 10_000_000.0;

#[derive(Clone, Copy)]
struct PlaybackSample {
    observed: Instant,
    updated: i64,
    position: i64,
    rate: f64,
    revision: u64,
}

#[derive(Default)]
struct WatchProgress {
    elapsed: Duration,
    credited_through: Option<Instant>,
    completed: bool,
}

impl WatchProgress {
    fn credit(&mut self, start: Instant, end: Instant, interval: Duration) {
        if self.credited_through.is_some_and(|last| start < last) {
            return;
        }
        self.credited_through = Some(end);
        self.elapsed = (self.elapsed + interval).min(Duration::from_secs(MIN_WATCH_SECS));
    }

    fn complete(&mut self) -> bool {
        if self.completed || self.elapsed < Duration::from_secs(MIN_WATCH_SECS) {
            return false;
        }
        self.completed = true;
        true
    }
}

#[derive(Default)]
struct PlaybackClock {
    previous: Option<PlaybackSample>,
}

impl PlaybackClock {
    fn sample(&mut self, current: Option<PlaybackSample>, progress: &mut WatchProgress) {
        let previous = self.previous;
        self.previous = current;
        let (Some(previous), Some(current)) = (previous, current) else {
            return;
        };
        if previous.revision != current.revision || previous.rate != current.rate {
            return;
        }
        if previous.updated == current.updated {
            // Repeated snapshots do not confirm any new playback.
            self.previous = Some(previous);
            return;
        }
        let observed = current
            .observed
            .saturating_duration_since(previous.observed);
        let reported = (current.updated - previous.updated) as f64 / TICKS_PER_SECOND;
        let advanced =
            (current.position - previous.position) as f64 / TICKS_PER_SECOND / current.rate;
        // Reject stale baselines and discontinuities. The allowance is for
        // timestamp jitter, and never increases the duration credited.
        if observed > MAX_SAMPLE_GAP
            || reported <= 0.0
            || reported > MAX_SAMPLE_GAP.as_secs_f64()
            || advanced <= 0.0
            || reported > observed.as_secs_f64() + 3.0
            || advanced > reported + 0.050
        {
            return;
        }
        let interval = Duration::from_secs_f64(advanced.min(reported));
        progress.credit(previous.observed, current.observed, interval);
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
struct Episode {
    id: i64,
    service_id: i64,
    number: i64,
}

static WATCH_PROGRESS: LazyLock<Mutex<HashMap<Episode, WatchProgress>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

impl Episode {
    fn new(item: &V, number: i64) -> Self {
        Self {
            id: n(&item["id"]),
            service_id: n(&item["service_id"]),
            number,
        }
    }

    fn observe(self, clock: &mut PlaybackClock, sample: Option<PlaybackSample>, auto: bool) {
        let completed = {
            let mut episodes = WATCH_PROGRESS.lock().unwrap();
            let progress = episodes.entry(self).or_default();
            clock.sample(sample, progress);
            sample.is_some() && auto && progress.complete()
        };
        if completed {
            let _ = edit(
                self.id,
                "resolve",
                &json!({
                    "episode": self.number, "service_id": self.service_id,
                }),
            );
        }
    }

    fn elapsed(self) -> u64 {
        WATCH_PROGRESS
            .lock()
            .unwrap()
            .get(&self)
            .map_or(0, |progress| progress.elapsed.as_secs())
    }
}

struct Runtime;

impl Runtime {
    fn initialize() -> Option<Self> {
        unsafe { RoInitialize(RO_INIT_MULTITHREADED).ok()? };
        Some(Self)
    }
}

impl Drop for Runtime {
    fn drop(&mut self) {
        unsafe { RoUninitialize() };
    }
}

struct ObservedSession {
    session: MediaSession,
    playback_changed: i64,
    media_changed: i64,
}

impl Drop for ObservedSession {
    fn drop(&mut self) {
        let _ = self
            .session
            .RemovePlaybackInfoChanged(self.playback_changed);
        let _ = self
            .session
            .RemoveMediaPropertiesChanged(self.media_changed);
    }
}

struct MediaPlayback {
    session: Option<ObservedSession>,
    revision: Arc<AtomicU64>,
    manager: MediaManager,
    _runtime: Runtime,
}

impl MediaPlayback {
    fn connect() -> Option<Self> {
        let runtime = Runtime::initialize()?;
        Some(Self {
            session: None,
            revision: Arc::default(),
            manager: MediaManager::RequestAsync().ok()?.join().ok()?,
            _runtime: runtime,
        })
    }

    fn sample(
        &mut self,
        player: &V,
        matches_title: impl Fn(&str) -> bool,
    ) -> Option<PlaybackSample> {
        let mut sessions = self
            .manager
            .GetSessions()
            .ok()?
            .into_iter()
            .filter(|session| {
                session.SourceAppUserModelId().is_ok_and(|id| {
                    let id = id.to_string_lossy();
                    !id.is_empty()
                        && ["exe", "app_id", "name"]
                            .iter()
                            .any(|key| id.eq_ignore_ascii_case(s(&player[key])))
                })
            });
        let session = sessions.next()?;
        if sessions.next().is_some() {
            return None;
        }
        if !self
            .session
            .as_ref()
            .is_some_and(|observed| observed.session == session)
        {
            let revision = self.revision.clone();
            let playback_changed = session
                .PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| {
                    revision.fetch_add(1, Ordering::SeqCst);
                    Ok(())
                }))
                .ok()?;
            let revision = self.revision.clone();
            let media_changed =
                match session.MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| {
                    revision.fetch_add(1, Ordering::SeqCst);
                    Ok(())
                })) {
                    Ok(token) => token,
                    Err(_) => {
                        let _ = session.RemovePlaybackInfoChanged(playback_changed);
                        return None;
                    }
                };
            self.session = Some(ObservedSession {
                session: session.clone(),
                playback_changed,
                media_changed,
            });
            self.revision.fetch_add(1, Ordering::SeqCst);
        }
        let revision = self.revision.load(Ordering::SeqCst);
        let title = session
            .TryGetMediaPropertiesAsync()
            .ok()?
            .join()
            .ok()?
            .Title()
            .ok()?;
        if title.is_empty() || !matches_title(&title.to_string_lossy()) {
            return None;
        }
        let playback = session.GetPlaybackInfo().ok()?;
        if playback.PlaybackStatus().ok()? != MediaStatus::Playing {
            return None;
        }
        let rate = playback
            .PlaybackRate()
            .and_then(|rate| rate.Value())
            .unwrap_or(1.0);
        let timeline = session.GetTimelineProperties().ok()?;
        let updated = timeline.LastUpdatedTime().ok()?.UniversalTime;
        let position = timeline.Position().ok()?.Duration;
        if !rate.is_finite()
            || rate <= 0.0
            || updated <= 0
            || position < 0
            || self.revision.load(Ordering::SeqCst) != revision
        {
            return None;
        }
        Some(PlaybackSample {
            observed: Instant::now(),
            updated,
            position,
            rate,
            revision,
        })
    }
}

fn same_episode_title(window: &str, media: &str) -> bool {
    let a = parse(window);
    let b = parse(media);
    let title = norm(s(&a["title"]));
    !title.is_empty()
        && title == norm(s(&b["title"]))
        && a["episode"].is_number()
        && a["episode"] == b["episode"]
        && n(&a["season"]).max(1) == n(&b["season"]).max(1)
        && a["is_special"] == b["is_special"]
}

pub(super) struct Tracking {
    local_id: Option<i64>,
    started: Instant,
    playing: V,
    hidden: bool,
}

impl Tracking {
    fn snapshot(&self, library: &V) -> V {
        let mut p = self.playing.clone();
        let ep = n(&p["parsed"]["episode"]);
        if p["matched"].is_object() {
            if let Some(item) = arr(&library["items"]).iter().find(|a| {
                a["id"] == p["matched"]["id"] && a["service_id"] == p["matched"]["service_id"]
            }) {
                p["matched"] = item.clone();
            }
        }
        let counted =
            ep > 0 && p["parsed"]["is_special"] != true && n(&p["matched"]["progress"]) >= ep;
        p["elapsed_seconds"] = json!(Episode::new(&p["matched"], ep).elapsed());
        p["threshold_seconds"] = json!(MIN_WATCH_SECS);
        p["scrobbled"] = json!(counted);
        json!({"status":"playing","playing":p})
    }
}

// Prefer the most recently matched local window over background detection.
fn visible(sessions: &mut [Tracking]) -> Option<&mut Tracking> {
    sessions
        .iter_mut()
        .filter(|t| !t.hidden)
        .max_by_key(|t| (t.local_id.is_some(), t.started))
}

pub fn now_playing(library: &V) -> V {
    visible(&mut NOW.lock().unwrap()).map_or(V::Null, |t| t.snapshot(library))
}

pub fn dismiss() {
    if let Some(t) = visible(&mut NOW.lock().unwrap()) {
        t.hidden = true;
    }
}

struct Playback {
    episode: i64,
    stem: String,
    names: Vec<String>,
}

impl Playback {
    fn matches_player(&self, player: &V) -> bool {
        !BROWSERS.contains(&s(&player["name"])) && self.matches(s(&player["title"]))
    }

    fn matches(&self, title: &str) -> bool {
        let lower = title.to_lowercase();
        let filename = lower.rsplit(['\\', '/']).next().unwrap_or_default();
        let stem = re!(r"(?i)\.(mkv|mp4|avi|webm|mov)\b.*$").replace(filename, "");
        if stem == self.stem
            || stem
                .strip_prefix(&self.stem)
                .is_some_and(|tail| tail.starts_with(" - "))
        {
            return true;
        }
        let p = parse(title);
        p["episode"] == self.episode
            && p["is_special"] == false
            && self.names.contains(&norm(s(&p["title"])))
    }
}

// Register before ShellExecute so the normal detector cannot scrobble on launch.
static LOCAL: LazyLock<Mutex<HashMap<i64, Arc<Playback>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

struct Session(i64);

impl Session {
    fn start(id: i64, play: Arc<Playback>) -> Result<Self> {
        let mut local = LOCAL.lock().unwrap_or_else(|e| e.into_inner());
        ensure!(!local.contains_key(&id), "Просмотр уже запущен");
        local.insert(id, play);
        Ok(Self(id))
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        NOW.lock().unwrap().retain(|t| t.local_id != Some(self.0));
        LOCAL
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&self.0);
    }
}

fn launch_player(path: &str) -> Result<Option<OwnedHandle>> {
    use windows_sys::Win32::UI::Shell::*;
    let path: Vec<u16> = path.encode_utf16().chain([0]).collect();
    unsafe {
        let mut info: SHELLEXECUTEINFOW = std::mem::zeroed();
        info.cbSize = size_of::<SHELLEXECUTEINFOW>() as u32;
        info.fMask = SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC;
        info.lpFile = path.as_ptr();
        info.nShow = SW_SHOWNORMAL;
        ensure!(ShellExecuteExW(&mut info) != 0, "Не удалось открыть");
        Ok((!info.hProcess.is_null()).then(|| OwnedHandle::from_raw_handle(info.hProcess)))
    }
}

fn track(
    play: &Playback,
    existing: &[V],
    process: Option<OwnedHandle>,
    mut windows: impl FnMut() -> Vec<V>,
    on_start: impl FnOnce(Instant, &V),
    mut on_sample: impl FnMut(&V),
) {
    // Single-instance players may hand off to another PID. Once matched,
    // follow only the visible episode window, never a resident launcher.
    let pid = process
        .as_ref()
        .map(|h| unsafe { GetProcessId(h.as_raw_handle()) })
        .unwrap_or(0);
    let launch = Instant::now();
    let window = loop {
        if let Some(p) = windows()
            .into_iter()
            .filter(|p| !existing.contains(&p["window"]) && play.matches_player(p))
            .max_by_key(|p| p["window"][0] == pid)
        {
            break p;
        }
        if launch.elapsed() >= Duration::from_secs(5)
            || process.as_ref().is_some_and(|h| unsafe {
                WaitForSingleObject(h.as_raw_handle(), 0) != WAIT_TIMEOUT
            })
        {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    };
    let started = Instant::now();
    on_start(started, &window);
    loop {
        on_sample(&window);
        thread::sleep(Duration::from_millis(250));
        if !windows()
            .iter()
            .any(|p| p["window"] == window["window"] && play.matches_player(p))
        {
            return;
        }
    }
}

pub fn local_episode(id: i64, request: Option<&V>) -> Result<V> {
    let a = item(id)?;
    let roots = db()["settings"]["watch_folders"].clone();
    let ep = next_episode(&a);
    let names: Vec<_> = aliases(&a).collect();
    let file = episode_file(&roots, &names, ep);
    let Some(body) = request else {
        return Ok(
            json!({"episode":ep,"available":file.is_some(),"active":LOCAL.lock().unwrap().contains_key(&id)}),
        );
    };
    ensure!(
        body.get("episode").is_none() || body["episode"] == ep,
        "Прогресс изменился. Откройте карточку заново"
    );
    let path = file.context("Серия не найдена в папках просмотра")?;
    let play = Arc::new(Playback {
        episode: ep,
        stem: path
            .file_stem()
            .context("Нет имени файла")?
            .to_string_lossy()
            .to_lowercase(),
        names,
    });
    let path = path.to_str().context("Неверный путь к файлу")?;
    let existing: Vec<_> = playback_windows()
        .into_iter()
        .filter(|p| play.matches_player(p))
        .map(|p| p["window"].clone())
        .collect();
    let session = Session::start(id, play.clone())?;
    let process = launch_player(path)?;
    thread::Builder::new().spawn(move || {
        let _session = session;
        let episode = Episode::new(&a, ep);
        let mut clock = PlaybackClock::default();
        let mut media = MediaPlayback::connect();
        track(
            &play,
            &existing,
            process,
            playback_windows,
            |started, window| {
                NOW.lock().unwrap().push(Tracking {
                    local_id: Some(id),
                    started,
                    hidden: false,
                    playing: json!({"filename":window["title"],"player":window["name"],
                    "parsed":{"title":a["title"],"episode":ep},"matched":a,"status":"matched"}),
                });
            },
            |window| {
                let sample = media
                    .as_mut()
                    .and_then(|media| media.sample(window, |title| play.matches(title)));
                episode.observe(&mut clock, sample, true);
            },
        );
    })?;
    Ok(json!({"ok":true}))
}

pub fn analyze(name: &str) -> V {
    let p = parse(name);
    let title = norm(s(&p["title"]));
    let season = n(&p["season"]);
    let ep = n(&p["episode"]);
    let mut candidates = vec![];
    let d = db();
    if !title.is_empty() {
        for a in arr(&d["items"]) {
            let mut score = 0;
            for t in aliases(a) {
                if (season <= 1 && title == t)
                    || (season > 1
                        && [
                            format!("{title}{season}"),
                            format!("{title}season{season}"),
                            format!("{title}{season}сезон"),
                        ]
                        .contains(&t))
                {
                    score = 100;
                    break;
                }
                if t.starts_with(&title) || title.starts_with(&t) {
                    score = 70
                }
            }
            if score > 0 {
                candidates.push((score, a))
            }
        }
    }
    candidates.sort_by_key(|x| std::cmp::Reverse(x.0));
    let best = candidates.first().filter(|v| v.0 == 100).map(|v| v.1);
    let amb =
        !candidates.is_empty() && (best.is_none() || candidates.get(1).is_some_and(|x| x.0 == 100));
    let options: Vec<_> = candidates
        .iter()
        .take(4)
        .map(|(score, a)| json!({"score":*score as f64/100.,"title":a["title"],"id":a["id"]}))
        .collect();
    let change = !amb
        && p["is_special"] == false
        && best.is_some_and(|a| {
            ep > n(&a["progress"])
                && (n(&a["total_episodes"]) == 0 || ep <= n(&a["total_episodes"]))
        });
    json!({"parsed":p,"candidates":options,"best":best,"ambiguous":amb,"would_scrobble":change,"score":if best.is_some(){1.0}else{0.0}})
}
pub fn resolve(id: i64, ep: i64) -> Result<V> {
    let a = item(id)?;
    ensure!(
        ep > n(&a["progress"]) && (n(&a["total_episodes"]) == 0 || ep <= n(&a["total_episodes"])),
        "Проверьте номер серии"
    );
    let res = edit(id, "resolve", &json!({"episode":ep}))?;
    if let Some(t) = visible(&mut NOW.lock().unwrap()) {
        if t.playing["parsed"]["episode"] == ep && t.playing["matched"].is_null() {
            t.playing["matched"] = res["item"].clone();
            t.playing["status"] = json!("matched");
        }
    }
    Ok(res)
}
pub fn monitor() {
    let mut prev = V::Null;
    let mut pending: Option<Episode> = None;
    let mut clock = PlaybackClock::default();
    let mut media = MediaPlayback::connect();
    loop {
        thread::sleep(Duration::from_secs(3));
        let st = db()["settings"].clone();
        let player = if st["detect_enabled"] == true {
            playback_windows()
                .into_iter()
                .find(|p| !parse(s(&p["title"]))["episode"].is_null())
                .unwrap_or(V::Null)
        } else {
            V::Null
        };
        if prev == player {
            if let Some(episode) = pending {
                let title = s(&player["title"]);
                let local = LOCAL.lock().unwrap().iter().any(|(&id, play)| {
                    (id == episode.id && episode.number == play.episode) || play.matches(title)
                });
                let sample = if local {
                    None
                } else {
                    media.as_mut().and_then(|media| {
                        media.sample(&player, |media_title| {
                            same_episode_title(title, media_title)
                        })
                    })
                };
                episode.observe(&mut clock, sample, st["auto_scrobble"] == true && !local);
            }
            continue;
        }
        prev = player;
        pending = None;
        clock = PlaybackClock::default();
        NOW.lock().unwrap().retain(|t| t.local_id.is_some());
        if prev.is_null() {
            continue;
        }
        let started = Instant::now();
        let name = s(&prev["title"]);
        let mut r = analyze(name);
        let p = &r["parsed"];
        let local = LOCAL.lock().unwrap().iter().any(|(&id, play)| {
            (id == n(&r["best"]["id"]) && p["episode"] == play.episode) || play.matches(name)
        });
        if local {
            continue;
        }
        if st["auto_add_detected"] == true
            && r["best"].is_null()
            && r["ambiguous"] == false
            && p["is_special"] == false
            && n(&p["season"]) <= 1
        {
            let title = s(&p["title"]);
            if let Ok(v) = shiki::search(
                "search",
                HashMap::from([("q".into(), title.into()), ("page".into(), "1".into())]),
            ) {
                let hits: Vec<_> = arr(&v["items"])
                    .iter()
                    .filter(|a| {
                        norm(s(&a["title"])) == norm(title)
                            || norm(s(&a["title_english"])) == norm(title)
                    })
                    .collect();
                if hits.len() == 1 && add(hits[0].clone(), "WATCHING").is_ok() {
                    r = analyze(name)
                }
            }
        }
        let state = if r["parsed"]["is_special"] == true {
            "special"
        } else if r["ambiguous"] == true {
            "ambiguous"
        } else if r["best"].is_object() {
            "matched"
        } else {
            "unknown"
        };
        if r["would_scrobble"] == true {
            pending = Some(Episode::new(&r["best"], n(&r["parsed"]["episode"])));
        }
        NOW.lock().unwrap().push(Tracking {
            local_id: None,
            started,
            hidden: false,
            playing: json!({"filename":name,"player":prev["name"],"parsed":r["parsed"],
                "matched":if state=="matched"{r["best"].clone()}else{V::Null},
                "candidates":r["candidates"],"status":state}),
        });
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn local_folder_names() {
        let a = json!({"title":"A-B", "title_english":"The Show", "title_native":"物語", "synonyms":["Ёжик!", ""]});
        let names: Vec<_> = aliases(&a).collect();
        for folder in [
            "A B",
            "[Group] THE_SHOW (2025)",
            "物語 [BD]",
            "ёжик [1080p]",
        ] {
            assert!(matches_folder(folder, &names));
        }
        assert!(!matches_folder("The Show 2 [BD]", &names));
        assert!(!matches_folder("...", &names));
    }

    #[test]
    fn local_episode_in_tagged_folder() -> Result<()> {
        let root =
            std::env::temp_dir().join(format!("taiga-tagged-{}-{}", std::process::id(), now()));
        fs::create_dir(&root)?;
        let dir = root.join("Honey Lemon Soda [WEB-DL 1080p]");
        fs::create_dir(&dir)?;
        let file = dir.join("Honey Lemon Soda - 06 [1080p AVC AAC].mkv");
        fs::write(&file, [])?;
        let names: Vec<_> = aliases(&json!({"title":"Honey Lemon Soda"})).collect();
        let found = episode_file(&json!([root]), &names, 6);
        let mut items = [
            json!({"title":"Honey Lemon Soda","progress":5}),
            json!({"title":"Other"}),
        ];
        availability(&json!([root]), &mut items);
        assert_eq!(items[0]["next_episode"], 6);
        assert_eq!(items[0]["has_next_episode"], true);
        assert_eq!(items[1]["has_next_episode"], false);
        fs::remove_dir_all(root)?;
        assert_eq!(found, Some(file));
        Ok(())
    }

    #[test]
    fn local_episode_in_second_root() -> Result<()> {
        let root = std::env::temp_dir().join(format!("taiga-{}-{}", std::process::id(), now()));
        fs::create_dir(&root)?;
        let dir = root.join("The-Show");
        fs::create_dir(&dir)?;
        let roots = json!([root.join("missing"), root]);
        let names = vec![norm("the show")];
        for name in [
            "Show OVA - 03.mkv",
            "Show - 03.ass",
            "Show - 02.mp4",
            "01.mov",
        ] {
            fs::write(dir.join(name), [])?;
        }
        fs::write(root.join("Show - 03.mkv"), [])?;
        assert_eq!(episode_file(&roots, &names, 3), None);
        assert_eq!(episode_file(&roots, &names, 1), Some(dir.join("01.mov")));
        let file = dir.join("[Group] Show S01E03 [1080p].MKV");
        fs::write(&file, [])?;
        assert_eq!(episode_file(&roots, &names, 3), Some(file));
        fs::remove_dir_all(root)?;
        Ok(())
    }

    #[test]
    fn cancelled_playback_allows_relaunch() -> Result<()> {
        let play = Arc::new(Playback {
            episode: 3,
            stem: "show - 03".into(),
            names: vec!["show".into()],
        });
        let stale = json!({"window":[1,2],"name":"vlc","title":"Show - 03.mkv"});
        let current = json!({"window":[3,4],"name":"mpv","title":"Show - 03.mkv"});
        for _ in 0..2 {
            let _session = Session::start(-1, play.clone())?;
            assert!(Session::start(-1, play.clone()).is_err());
            let mut frames =
                [vec![stale.clone(), current.clone()], vec![stale.clone()]].into_iter();
            let mut active = false;
            track(
                &play,
                &[json!([1, 2])],
                None,
                || frames.next().unwrap(),
                |_, p| {
                    assert_eq!(p, &current);
                    active = true;
                },
                |_| {},
            );
            assert!(active);
        }
        Ok(())
    }

    #[test]
    fn playback_banner_tracks_library_progress_and_session_lifetime() {
        let item = json!({"id":7,"service_id":77,"title":"Show","progress":2});
        WATCH_PROGRESS.lock().unwrap().insert(
            Episode::new(&item, 3),
            WatchProgress {
                elapsed: Duration::from_secs(255),
                ..WatchProgress::default()
            },
        );
        let mut library = json!({"items":[item]});
        let mut sessions = vec![Tracking {
            local_id: None,
            started: Instant::now() - Duration::from_secs(255),
            hidden: false,
            playing: json!({"parsed":{"episode":3},"matched":item}),
        }];
        let active = visible(&mut sessions).unwrap();
        let snapshot = active.snapshot(&library);
        let p = &snapshot["playing"];
        assert_eq!(p["matched"]["title"], "Show");
        assert_eq!(p["parsed"]["episode"], 3);
        assert_eq!(p["elapsed_seconds"], 255);
        assert_eq!(p["threshold_seconds"], 1200);
        assert_eq!(p["scrobbled"], false);
        active.started -= Duration::from_secs(1200);
        assert_eq!(active.snapshot(&library)["playing"]["elapsed_seconds"], 255);
        assert_eq!(active.snapshot(&library)["playing"]["scrobbled"], false);
        library["items"][0]["progress"] = json!(3);
        assert_eq!(active.snapshot(&library)["playing"]["scrobbled"], true);
        active.hidden = true;
        assert!(visible(&mut sessions).is_none());
        sessions.clear();
        assert!(visible(&mut sessions).is_none());
    }

    #[test]
    fn playback_threshold_and_episode() {
        assert_eq!(next_episode(&json!({"progress":4})), 5);
        assert_eq!(next_episode(&json!({"progress":4,"total_episodes":5})), 5);
        assert_eq!(next_episode(&json!({"progress":5,"total_episodes":5})), 1);
        let play = Playback {
            episode: 3,
            stem: "show - 03".into(),
            names: vec!["show".into()],
        };
        assert!(play.matches("Show - 03.mkv - VLC media player"));
        assert!(play.matches("Show S01E03 - mpv"));
        assert!(!play.matches("Show - 04.mkv"));
        assert!(!play.matches("Other - 03.mkv"));
        assert!(same_episode_title("Show S02E03.mkv - VLC", "Show S02E03"));
        assert!(!same_episode_title("Show S02E03", "Show S01E03"));
        assert!(!same_episode_title("Show - 03", "Show - 04"));
        assert!(!same_episode_title("Show - 03", "Show"));
    }

    fn sample(start: Instant, time: u64, position: i64) -> PlaybackSample {
        PlaybackSample {
            observed: start + Duration::from_secs(time),
            updated: (time as i64 + 1) * 10_000_000,
            position: position * 10_000_000,
            rate: 1.0,
            revision: 0,
        }
    }

    #[test]
    fn playback_completes_exactly_once_at_twenty_minutes() {
        let start = Instant::now();
        let mut clock = PlaybackClock::default();
        let mut progress = WatchProgress::default();
        for sec in 0..1200 {
            clock.sample(Some(sample(start, sec, sec as i64)), &mut progress);
            assert!(!progress.complete());
        }
        assert_eq!(progress.elapsed, Duration::from_secs(1199));
        let mut stopped = PlaybackClock::default();
        stopped.sample(None, &mut progress);
        assert!(!progress.complete());
        clock.sample(Some(sample(start, 1200, 1200)), &mut progress);
        assert!(progress.complete());
        clock.sample(Some(sample(start, 1201, 1201)), &mut progress);
        assert!(!progress.complete());
    }

    #[test]
    fn playback_excludes_pause_buffer_stop_and_seeks() {
        let start = Instant::now();
        let mut clock = PlaybackClock::default();
        let mut progress = WatchProgress::default();
        for (time, position) in [
            (0, Some(0)),
            (1, Some(1)),
            (2, None),
            (600, None), // Paused or stopped
            (601, Some(1)),
            (602, Some(1)),    // Buffering with a stalled position
            (603, Some(1201)), // Forward seek
            (604, Some(4)),    // Backward seek
            (605, Some(5)),
        ] {
            clock.sample(position.map(|p| sample(start, time, p)), &mut progress);
        }
        assert_eq!(progress.elapsed, Duration::from_secs(2));
        let mut resumed = sample(start, 606, 6);
        resumed.revision = 2; // The player paused and resumed between polls.
        clock.sample(Some(resumed), &mut progress);
        assert_eq!(progress.elapsed, Duration::from_secs(2));
        assert!(!progress.complete());
    }

    #[test]
    fn reopening_preserves_confirmed_time_and_episodes_stay_separate() {
        let start = Instant::now();
        let a = json!({"id":42,"service_id":420});
        let first = Episode::new(&a, 1);
        let second = Episode::new(&a, 2);
        let mut episodes: HashMap<Episode, WatchProgress> = HashMap::new();
        let mut watch = |episode, from, to, position| {
            let mut clock = PlaybackClock::default();
            let progress = episodes.entry(episode).or_default();
            for time in from..=to {
                clock.sample(
                    Some(sample(start, time, position + (time - from) as i64)),
                    progress,
                );
            }
            (progress.elapsed.as_secs(), progress.complete())
        };
        assert_eq!(watch(first, 0, 1199, 0), (1199, false));
        assert_eq!(watch(second, 1200, 1201, 0), (1, false));
        assert_eq!(watch(first, 1500, 1500, 1600), (1199, false));
        assert_eq!(watch(first, 1501, 1502, 1600), (1200, true));
        assert_eq!(watch(first, 1600, 1601, 1700), (1200, false));
        assert_eq!(watch(second, 1700, 1701, 5), (2, false));
    }

    #[test]
    fn playback_uses_viewing_seconds_at_other_rates_and_ignores_stale_samples() {
        let start = Instant::now();
        let mut clock = PlaybackClock::default();
        let mut progress = WatchProgress::default();
        let twice_speed = |time| PlaybackSample {
            rate: 2.0,
            ..sample(start, time, time as i64 * 2)
        };
        clock.sample(Some(twice_speed(0)), &mut progress);
        clock.sample(Some(twice_speed(0)), &mut progress);
        clock.sample(Some(twice_speed(1)), &mut progress);
        clock.sample(Some(twice_speed(20)), &mut progress);
        assert_eq!(progress.elapsed, Duration::from_secs(1));
        let mut overlapping = PlaybackClock::default();
        overlapping.sample(Some(twice_speed(0)), &mut progress);
        overlapping.sample(Some(twice_speed(1)), &mut progress);
        assert_eq!(progress.elapsed, Duration::from_secs(1));
    }
    #[test]
    fn detection() {
        let p = parse("[Group] Frieren S02E03 [1080p].mkv");
        assert_eq!(p["season"], 2);
        assert_eq!(p["episode"], 3);
        assert_eq!(p["title"], "Frieren");
        assert!(parse("My Hero Academia 5.mkv")["episode"].is_null());
        assert_eq!(parse("Hero - 00.mkv")["is_special"], true);
        assert_eq!(parse("Hero OVA - 03.mkv")["is_special"], true)
    }
}
