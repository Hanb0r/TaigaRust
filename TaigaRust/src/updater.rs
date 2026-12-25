//! GitHub is the trust boundary for both the release and its SHA-256.
//! This verifies the transferred bytes, not an independent publisher signature.
use serde_json::{Value as V, json};
use std::{
    env,
    fs::{self, File, OpenOptions},
    io::{self, BufRead, BufReader, Read, Seek, Write},
    os::windows::{
        fs::{MetadataExt, OpenOptionsExt},
        process::CommandExt,
    },
    path::{Path, PathBuf},
    process::{self, Command, Stdio},
    sync::{
        Arc, LazyLock, Mutex, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{Duration, Instant, SystemTime},
};
use url::Url;

const CURRENT: &str = env!("CARGO_PKG_VERSION");
const API: &str = "https://api.github.com/repos/Hanb0r/TaigaRust/releases/latest";
const RELEASES: &str = "https://github.com/Hanb0r/TaigaRust/releases";
const MAX_ASSET: u64 = 128 * 1024 * 1024;
const MAX_JSON: u64 = 1024 * 1024;
const INSTALL_ENABLED: bool = !cfg!(any(debug_assertions, test, feature = "ui-test"));
type Result<T> = std::result::Result<T, &'static str>;

fn version(tag: &str) -> Result<[u64; 3]> {
    let mut parts = tag.strip_prefix('v').unwrap_or(tag).split('.');
    let mut numbers = [0; 3];
    for number in &mut numbers {
        let part = parts.next().ok_or("invalid_release")?;
        if part.len() > 20 || !part.bytes().all(|c| c.is_ascii_digit()) {
            return Err("invalid_release");
        }
        *number = part.parse().map_err(|_| "invalid_release")?;
    }
    if parts.next().is_some() {
        return Err("invalid_release");
    }
    Ok(numbers)
}

#[derive(Clone, Debug)]
struct Asset {
    url: String,
    size: u64,
    digest: String,
}

fn asset(data: &V, tag: &str) -> Result<Asset> {
    let mut files = data
        .as_array()
        .ok_or("invalid_release")?
        .iter()
        .filter(|file| file["name"] == "TaigaRust.exe");
    let file = files.next().ok_or("missing_asset")?;
    if files.next().is_some() || file["state"] != "uploaded" {
        return Err("missing_asset");
    }
    // Require an exact string, including the repository, tag and file name.
    let url = format!("{RELEASES}/download/{tag}/TaigaRust.exe");
    if file["browser_download_url"] != url {
        return Err("invalid_url");
    }
    let size = file["size"]
        .as_u64()
        .filter(|n| (1..=MAX_ASSET).contains(n))
        .ok_or("size")?;
    let digest = file["digest"]
        .as_str()
        .and_then(|s| s.strip_prefix("sha256:"))
        .filter(|s| s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()))
        .ok_or("no_digest")?
        .to_ascii_lowercase();
    Ok(Asset { url, size, digest })
}

#[derive(Debug)]
struct Release {
    version: String,
    page: String,
    published: String,
    notes: String,
    newer: bool,
    asset: Result<Asset>,
}

fn parse_release(bytes: &[u8]) -> Result<Option<Release>> {
    let data: V = serde_json::from_slice(bytes).map_err(|_| "invalid_release")?;
    if data["draft"] == true || data["prerelease"] == true {
        return Ok(None);
    }
    if data["draft"] != false || data["prerelease"] != false {
        return Err("invalid_release");
    }
    let tag = data["tag_name"].as_str().ok_or("invalid_release")?;
    let newer = version(tag)? > version(CURRENT)?;
    let page = format!("{RELEASES}/tag/{tag}");
    if data["html_url"] != page {
        return Err("invalid_url");
    }
    let published = data["published_at"].as_str().ok_or("invalid_release")?;
    if !regex::Regex::new(
        r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\dZ$",
    )
    .unwrap()
    .is_match(published)
        || !data["assets"].is_array()
    {
        return Err("invalid_release");
    }
    let notes = match data.get("body") {
        Some(V::String(s)) => s.clone(),
        Some(V::Null) => String::new(),
        _ => return Err("invalid_release"),
    };
    Ok(Some(Release {
        version: tag.trim_start_matches('v').to_owned(),
        newer,
        page,
        published: published.to_owned(),
        notes,
        asset: asset(&data["assets"], tag),
    }))
}

fn redirect(location: &str) -> Result<String> {
    if location.len() > 8192
        || location.contains(['\\', '#'])
        || location.bytes().any(|b| b.is_ascii_control() || b == b' ')
    {
        return Err("invalid_url");
    }
    let url = Url::parse(location).map_err(|_| "invalid_url")?;
    let host = url.host_str().ok_or("invalid_url")?;
    if !matches!(
        host,
        "release-assets.githubusercontent.com" | "objects.githubusercontent.com"
    ) || !location.starts_with(&format!("https://{host}/"))
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err("invalid_url");
    }
    Ok(url.into())
}

fn agent() -> Result<ureq::Agent> {
    // No shared cookies, auth headers, tracker proxies or automatic redirects.
    let tls = native_tls::TlsConnector::new().map_err(|_| "network")?;
    Ok(ureq::AgentBuilder::new()
        .user_agent(concat!("TaigaRust/", env!("CARGO_PKG_VERSION")))
        .tls_connector(Arc::new(tls))
        .redirects(0)
        .timeout_connect(Duration::from_secs(10))
        .timeout_read(Duration::from_secs(20))
        .build())
}

fn read_error(err: io::Error) -> &'static str {
    match err.kind() {
        io::ErrorKind::TimedOut | io::ErrorKind::WouldBlock => "timeout",
        io::ErrorKind::UnexpectedEof => "size",
        _ => "network",
    }
}

fn response(result: std::result::Result<ureq::Response, ureq::Error>) -> Result<ureq::Response> {
    let r = match result {
        Ok(r) | Err(ureq::Error::Status(_, r)) => r,
        Err(ureq::Error::Transport(t)) => {
            use std::error::Error;
            if let Some(io) = t.source().and_then(|e| e.downcast_ref::<io::Error>()) {
                return Err(read_error(io::Error::from(io.kind())));
            }
            return Err("network");
        }
    };
    match r.status() {
        200 | 301 | 302 | 303 | 307 | 308 => Ok(r),
        403 if r.header("X-RateLimit-Remaining") == Some("0")
            || r.header("Retry-After").is_some() =>
        {
            Err("rate_limit")
        }
        429 => Err("rate_limit"),
        408 | 504 => Err("timeout"),
        _ => Err("http"),
    }
}

fn latest(r: ureq::Response) -> Result<Option<Release>> {
    if r.status() != 200 {
        return Err("invalid_url");
    }
    let mut bytes = Vec::new();
    r.into_reader()
        .take(MAX_JSON + 1)
        .read_to_end(&mut bytes)
        .map_err(read_error)?;
    if bytes.len() as u64 > MAX_JSON {
        return Err("invalid_release");
    }
    parse_release(&bytes)
}

fn fetch() -> Result<Option<Release>> {
    let r = agent()?
        .get(API)
        .timeout(Duration::from_secs(20))
        .set("Accept", "application/vnd.github+json")
        .call();
    latest(response(r)?)
}

fn asset_response(
    asset: &Asset,
    mut get: impl FnMut(&str) -> Result<ureq::Response>,
) -> Result<ureq::Response> {
    let mut url = asset.url.clone();
    for _ in 0..=3 {
        let r = get(&url)?;
        if r.status() == 200 {
            if let Some(len) = r.header("Content-Length")
                && len.parse::<u64>() != Ok(asset.size)
            {
                return Err("size");
            }
            return Ok(r);
        }
        url = redirect(r.header("Location").ok_or("invalid_url")?)?;
    }
    Err("invalid_url")
}

fn temporary() -> Result<File> {
    // Keep an exclusive handle throughout. Windows removes even interrupted
    // downloads on process exit, including when a user declines and quits.
    use windows_sys::Win32::Security::Cryptography::{
        BCRYPT_USE_SYSTEM_PREFERRED_RNG, BCryptGenRandom,
    };
    let mut nonce = [0; 16];
    // SAFETY: the OS writes exactly the size of the nonce buffer.
    if unsafe {
        BCryptGenRandom(
            std::ptr::null_mut(),
            nonce.as_mut_ptr(),
            nonce.len() as u32,
            BCRYPT_USE_SYSTEM_PREFERRED_RNG,
        )
    } < 0
    {
        return Err("permission");
    }
    let path = env::temp_dir().join(format!(
        "taigarust-{:032x}.part",
        u128::from_le_bytes(nonce)
    ));
    OpenOptions::new()
        .create_new(true)
        .read(true)
        .write(true)
        .share_mode(0)
        .custom_flags(0x04000000) // FILE_FLAG_DELETE_ON_CLOSE
        .open(path)
        .map_err(|_| "permission")
}

fn receive(
    asset: &Asset,
    mut reader: impl Read,
    file: &mut File,
    mut progress: impl FnMut(u64),
) -> Result<()> {
    let mut written = 0;
    let mut buf = [0; 64 * 1024];
    loop {
        let n = reader.read(&mut buf).map_err(read_error)?;
        if n == 0 {
            break;
        }
        written += n as u64;
        if written > asset.size || written > MAX_ASSET {
            return Err("size");
        }
        file.write_all(&buf[..n]).map_err(|_| "permission")?;
        progress(written);
    }
    if written != asset.size {
        return Err("size");
    }
    file.sync_all().map_err(|_| "permission")?;
    if verify::sha256(file).map_err(|_| "digest")? != asset.digest {
        return Err("digest");
    }
    verify::pe_x64(file).map_err(|_| "invalid_exe")
}

fn download(asset: &Asset) -> Result<File> {
    let agent = agent()?;
    let start = Instant::now();
    let r = asset_response(asset, |url| {
        let remaining = Duration::from_secs(180)
            .checked_sub(start.elapsed())
            .ok_or("timeout")?;
        response(
            agent
                .get(url)
                .set("Accept-Encoding", "identity")
                .timeout(remaining)
                .call(),
        )
    })?;
    let mut file = temporary()?;
    receive(asset, r.into_reader(), &mut file, |count| {
        let mut job = job();
        job.downloaded = count;
        job.revision += 1;
    })?;
    Ok(file)
}

struct Updater {
    phase: &'static str,
    error: &'static str,
    release: Option<Release>,
    download: Option<File>,
    downloaded: u64,
    revision: u64,
}

enum Work {
    Check,
    Download(Asset),
    Install(Asset, File),
}

impl Updater {
    fn new() -> Self {
        Self {
            phase: "idle",
            error: "",
            release: None,
            download: None,
            downloaded: 0,
            revision: 0,
        }
    }

    fn snapshot(&self) -> V {
        let r = self.release.as_ref();
        let asset = r.and_then(|r| r.asset.as_ref().ok());
        json!({
            "revision": self.revision, "state": self.phase, "error": self.error,
            "current_version": CURRENT, "latest_version": r.map(|r| &r.version),
            "published_at": r.map(|r| &r.published), "body": r.map(|r| &r.notes),
            "html_url": r.map_or(RELEASES, |r| r.page.as_str()),
            "downloaded": self.downloaded, "total": asset.map_or(0, |a| a.size),
            "can_install": INSTALL_ENABLED && asset.is_some() && self.error.is_empty()
                && matches!(self.phase, "available" | "ready")
        })
    }

    fn set(&mut self, phase: &'static str, error: &'static str) {
        self.phase = phase;
        self.error = error;
        self.revision += 1;
    }

    // Reserve the entire operation under one lock, then do I/O without it.
    fn begin(&mut self, action: &str, body: &V) -> Result<Work> {
        if matches!(self.phase, "checking" | "downloading" | "installing") {
            return Err("busy");
        }
        if action == "check" && *body == json!({}) {
            self.release = None;
            self.download = None;
            self.downloaded = 0;
            self.set("checking", "");
            return Ok(Work::Check);
        }
        if !INSTALL_ENABLED {
            return Err("disabled");
        }
        self.transfer(action, body)
    }

    fn transfer(&mut self, action: &str, body: &V) -> Result<Work> {
        if !self.error.is_empty() {
            return Err(self.error);
        }
        let release = self
            .release
            .as_ref()
            .filter(|r| r.newer)
            .ok_or("invalid_release")?;
        let asset = release.asset.clone()?;
        match (action, self.phase) {
            ("download", "available") if *body == json!({}) => {
                self.set("downloading", "");
                Ok(Work::Download(asset))
            }
            ("install", "ready")
                if *body == json!({"confirmed":true, "version": release.version}) =>
            {
                let file = self.download.take().ok_or("install")?;
                self.set("installing", "");
                Ok(Work::Install(asset, file))
            }
            _ => Err("invalid_release"),
        }
    }

    fn checked(&mut self, result: Result<Option<Release>>) {
        match result {
            Err(code) => self.set("error", code),
            Ok(release) => {
                self.release = release;
                match &self.release {
                    Some(r) if r.newer => match r.asset {
                        Ok(_) if INSTALL_ENABLED && RUNNING.get().is_none() => {
                            self.set("available", "permission")
                        }
                        Ok(_) => self.set("available", ""),
                        Err("no_digest") => self.set("available", "no_digest"),
                        Err(code) => self.set("error", code),
                    },
                    _ => self.set("up_to_date", ""),
                }
            }
        }
    }
}

static JOB: LazyLock<Mutex<Updater>> = LazyLock::new(|| Mutex::new(Updater::new()));
static RESTART: AtomicBool = AtomicBool::new(false);
static RUNNING: OnceLock<(PathBuf, File)> = OnceLock::new();

// Hold the original image until process exit, denying writes and renames.
// Failure to pin the image disables installation without preventing startup.
pub(super) fn pin_executable() {
    if !INSTALL_ENABLED {
        return;
    }
    if let Ok(path) = env::current_exe()
        && let Ok(file) = OpenOptions::new()
            .read(true)
            .share_mode(1) // FILE_SHARE_READ
            .custom_flags(0x00200000) // FILE_FLAG_OPEN_REPARSE_POINT
            .open(&path)
        && let Ok(info) = file.metadata()
        && info.is_file()
        && info.file_attributes() & 0x400 == 0
        && !info.permissions().readonly()
    {
        let _ = RUNNING.set((path, file));
    }
}

fn job() -> std::sync::MutexGuard<'static, Updater> {
    JOB.lock().unwrap_or_else(|e| e.into_inner())
}

pub(super) fn restarting() -> bool {
    RESTART.load(Ordering::Acquire)
}

pub(super) fn status() -> V {
    job().snapshot()
}

pub(super) fn route(method: &str, action: &str, body: &V) -> anyhow::Result<V> {
    if (method, action) == ("GET", "status") {
        return Ok(status());
    }
    anyhow::ensure!(
        method == "POST" && matches!(action, "check" | "download" | "install"),
        "invalid_release"
    );
    anyhow::ensure!(!cfg!(any(test, feature = "ui-test")), "disabled");
    let work = job().begin(action, body).map_err(anyhow::Error::msg)?;
    match work {
        Work::Check => {
            let result = fetch();
            job().checked(result);
        }
        Work::Download(asset) => match download(&asset) {
            Ok(file) => {
                let mut job = job();
                job.download = Some(file);
                job.set("ready", "");
            }
            Err(code) => job().set("error", code),
        },
        Work::Install(asset, file) => match install(&asset, file) {
            Ok(()) => {
                // Drain an active atomic database write before asking Tauri to exit.
                let _guard = crate::db();
                RESTART.store(true, Ordering::Release);
            }
            Err(code) => job().set("error", code),
        },
    }
    Ok(status())
}

// Keep the startup throttle separate from the library and credentials. Only
// touch a marker created by this updater, never truncate an existing path.
fn due(dir: &Path) -> io::Result<bool> {
    const MARKER: &[u8] = b"TaigaRust update check v1";
    let path = dir.join("update-check.timestamp");
    match File::create_new(&path) {
        Ok(mut f) => f.write_all(MARKER)?,
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {
            let mut file = OpenOptions::new()
                .read(true)
                .write(true)
                .custom_flags(0x00200000) // FILE_FLAG_OPEN_REPARSE_POINT
                .open(path)?;
            let info = file.metadata()?;
            if !info.is_file()
                || info.file_attributes() & 0x400 != 0
                || info.len() != MARKER.len() as u64
            {
                return Ok(false);
            }
            let mut magic = [0; MARKER.len()];
            file.read_exact(&mut magic)?;
            if magic != MARKER
                || info
                    .modified()?
                    .elapsed()
                    .is_ok_and(|d| d < Duration::from_secs(12 * 3600))
            {
                return Ok(false);
            }
            file.set_modified(SystemTime::now())?;
        }
        Err(e) => return Err(e),
    }
    Ok(true)
}

pub(super) fn startup() {
    if cfg!(any(test, feature = "ui-test")) {
        return;
    }
    thread::spawn(|| {
        if crate::db()["settings"]["auto_check_updates"] != true
            || !due(&crate::DIR).unwrap_or(false)
        {
            return;
        }
        {
            let mut job = job();
            if job.phase != "idle" || job.begin("check", &json!({})).is_err() {
                return;
            }
        }
        let result = fetch();
        job().checked(result);
    });
}

// Static PowerShell only. Paths and digests travel as data, and the verified
// file travels over stdin. No writable script, command interpolation or UAC.
const HELPER: &str = r#"
$ErrorActionPreference = 'Stop'
function Check-Hash($file, $digest) {
    $file.Position = 0
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $hex = [BitConverter]::ToString($sha.ComputeHash($file)).Replace('-', '')
        if ($hex -ne $digest) { throw 'digest' }
    } finally { $sha.Dispose() }
}
function Move-Verified($source, $dest, $digest) {
    $stream = [IO.File]::Open($source, 'Open', 'Read', 'Read, Delete')
    try {
        Check-Hash $stream $digest
        [IO.File]::Move($source, $dest)
    } finally { $stream.Dispose() }
}
function Start-Image($path) {
    $start = [Diagnostics.ProcessStartInfo]::new()
    $start.FileName = $path
    $start.WorkingDirectory = [IO.Path]::GetDirectoryName($path)
    $start.UseShellExecute = $false
    foreach ($key in 'TG_APP','TG_OLD','TG_NEW','TG_SIZE','TG_PID','TG_EN') {
        $start.EnvironmentVariables.Remove($key)
    }
    $child = [Diagnostics.Process]::Start($start)
    if (!$child) { throw 'launch' }
    $child.Dispose()
}
function Replace-Image($path, $stage, $backup, $old, $new) {
    # Move never clobbers a different file at the destination.
    Move-Verified $path $backup $old
    $placed = $false
    try {
        Move-Verified $stage $path $new
        $placed = $true
        $lock = [IO.File]::Open($path, 'Open', 'Read', 'Read')
        try {
            Check-Hash $lock $new
            Start-Image $path
        } finally { $lock.Dispose() }
    } catch {
        if ($placed) { Move-Verified $path $stage $new }
        Move-Verified $backup $path $old
        throw
    }
    # Cleanup failure must not roll back or report a failed launch.
    try { Remove-Verified $backup $old } catch { }
}
function Remove-Verified($path, $digest) {
    if (![IO.File]::Exists($path)) { return }
    $file = [IO.File]::Open($path, 'Open', 'Read', 'Read, Delete')
    try {
        Check-Hash $file $digest
        [IO.File]::Delete($path)
    } finally { $file.Dispose() }
}
function Wait-Parent($parent) {
    if (!$parent.WaitForExit(60000)) { throw 'timeout' }
    $parent.Dispose()
}
function Report-Failure($backup) {
    Add-Type -AssemblyName System.Windows.Forms
    $message = if ($env:TG_EN -eq '1') { 'Update failed. Check the application and backup paths.' }
               else { 'Обновление не удалось. Проверьте путь к приложению и резервной копии.' }
    [void][Windows.Forms.MessageBox]::Show(($message + [Environment]::NewLine + $env:TG_APP + [Environment]::NewLine + $backup), 'TaigaRust')
}
"#;

const HANDOFF: &str = r#"
$path = $env:TG_APP
$prefix = [IO.Path]::Combine([IO.Path]::GetDirectoryName($path), '.taigarust-' + [Guid]::NewGuid().ToString('N'))
$stage = $prefix + '.tmp'
$backup = $prefix + '.bak'
$owned = $false
$accepted = $false
try {
    $parent = [Diagnostics.Process]::GetProcessById([int]$env:TG_PID)
    [void]$parent.Handle
    $pipe = [Console]::OpenStandardInput()
    $file = [IO.File]::Open($stage, 'CreateNew', 'ReadWrite', 'None')
    $owned = $true
    try {
        $left = [int]$env:TG_SIZE
        $buffer = [byte[]]::new(65536)
        while ($left -gt 0) {
            $count = $pipe.Read($buffer, 0, [Math]::Min($left, $buffer.Length))
            if ($count -le 0) { throw 'truncated' }
            $file.Write($buffer, 0, $count)
            $left -= $count
        }
        $file.Flush($true)
        Check-Hash $file $env:TG_NEW
        [Console]::Out.WriteLine('READY')
        if ($pipe.ReadByte() -ne 1) { throw 'cancelled' }
        $accepted = $true
        Wait-Parent $parent
    } finally { $file.Dispose() }
    Replace-Image $path $stage $backup $env:TG_OLD $env:TG_NEW
} catch {
    if ($accepted) { Report-Failure $backup }
    elseif ($_.Exception.GetBaseException() -is [UnauthorizedAccessException] -or
            $_.Exception.GetBaseException() -is [IO.IOException]) { [Console]::Out.WriteLine('PERMISSION') }
    exit 1
} finally {
    if ($owned -and [IO.File]::Exists($stage)) {
        if ($accepted) { Remove-Verified $stage $env:TG_NEW }
        else { [IO.File]::Delete($stage) }
    }
}
"#;

fn powershell(script: &str) -> io::Result<Command> {
    // Resolve the system executable without searching PATH or the app directory.
    use std::{ffi::OsString, os::windows::ffi::OsStringExt};
    #[link(name = "kernel32.dll", kind = "raw-dylib")]
    unsafe extern "system" {
        fn GetSystemDirectoryW(dir: *mut u16, len: u32) -> u32;
    }
    let mut buffer = [0; 32768];
    // SAFETY: the specified number of writable UTF-16 code units is available.
    let len = unsafe { GetSystemDirectoryW(buffer.as_mut_ptr(), buffer.len() as u32) } as usize;
    if len == 0 || len >= buffer.len() {
        return Err(io::Error::last_os_error());
    }
    let system = PathBuf::from(OsString::from_wide(&buffer[..len]));
    let mut cmd = Command::new(system.join(r"WindowsPowerShell\v1.0\powershell.exe"));
    cmd.current_dir(system)
        .creation_flags(0x08000000) // CREATE_NO_WINDOW
        .args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            script,
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    Ok(cmd)
}

fn handoff(
    mut cmd: Command,
    path: &Path,
    mut current: File,
    asset: &Asset,
    mut file: File,
) -> Result<process::Child> {
    let info = fs::symlink_metadata(path).map_err(|_| "permission")?;
    if !info.is_file() || info.file_attributes() & 0x400 != 0 || info.permissions().readonly() {
        return Err("permission");
    }
    let old = verify::sha256(&mut current).map_err(|_| "permission")?;
    file.rewind().map_err(|_| "install")?;
    let mut child = cmd
        .env("TG_APP", path)
        .env("TG_OLD", old)
        .env("TG_NEW", &asset.digest)
        .env("TG_SIZE", asset.size.to_string())
        .env("TG_PID", process::id().to_string())
        .spawn()
        .map_err(|_| "install")?;
    let mut input = child.stdin.take().ok_or("install")?;
    let mut output = BufReader::new(child.stdout.take().ok_or("install")?);
    let size = asset.size;
    let (tx, rx) = std::sync::mpsc::channel();
    thread::spawn(move || {
        let written = io::copy(&mut file.take(size), &mut input);
        let mut line = String::new();
        // Close stdin on short reads/errors so the helper can abandon its stage.
        let pipe = if matches!(written, Ok(n) if n == size) {
            Some(input)
        } else {
            drop(input);
            None
        };
        let _ = output.read_line(&mut line);
        let _ = tx.send((line, pipe));
    });
    match rx.recv_timeout(Duration::from_secs(60)) {
        Ok((line, Some(mut pipe))) if line.trim() == "READY" => {
            pipe.write_all(&[1]).map_err(|_| "install")?;
            Ok(child)
        }
        Ok((line, _)) if line.trim() == "PERMISSION" => Err("permission"),
        Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
            let _ = child.kill();
            Err("install")
        }
        _ => Err("install"),
    }
}

fn install(asset: &Asset, file: File) -> Result<()> {
    let (path, current) = RUNNING.get().ok_or("permission")?;
    let mut cmd = powershell(&format!("{HELPER}{HANDOFF}")).map_err(|_| "install")?;
    cmd.env(
        "TG_EN",
        if crate::db()["settings"]["title_language"] == "en" {
            "1"
        } else {
            "0"
        },
    );
    handoff(
        cmd,
        path,
        current.try_clone().map_err(|_| "permission")?,
        asset,
        file,
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    const SHA_ABC: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    fn release(tag: &str) -> V {
        json!({
            "tag_name":tag, "draft":false, "prerelease":false,
            "body":"<img src=x> Примечания", "published_at":"2026-12-10T00:00:00Z",
            "html_url":format!("{RELEASES}/tag/{tag}"),
            "assets":[{"name":"TaigaRust.exe", "state":"uploaded", "size":3,
                "digest":format!("sha256:{SHA_ABC}"),
                "browser_download_url":format!("{RELEASES}/download/{tag}/TaigaRust.exe")}]
        })
    }

    fn parse(value: V) -> Result<Option<Release>> {
        parse_release(value.to_string().as_bytes())
    }

    fn fixture_asset() -> Asset {
        parse(release("v99.0.0")).unwrap().unwrap().asset.unwrap()
    }

    #[test]
    fn numeric_versions_and_no_downgrade() {
        assert!(version("v3.10.0").unwrap() > version("3.9.0").unwrap());
        assert_eq!(version("3.10.0"), version("v3.10.0"));
        for tag in [
            "v",
            "v.1.1",
            "3.-2.1",
            "3.2.3-beta",
            "+3.2.1",
            "3.2.3.4",
            "3.1",
            "99.1.18446744073709551616",
        ] {
            assert!(version(tag).is_err(), "{tag}");
        }
        let mut job = Updater::new();
        for tag in [CURRENT, "v0.0.1"] {
            job.checked(parse(release(tag)));
            assert_eq!(job.phase, "up_to_date");
            assert!(!job.release.as_ref().unwrap().newer);
            assert!(job.transfer("download", &json!({})).is_err());
        }
    }

    #[test]
    fn published_release_and_unpublished_rejection() {
        let r = parse(release("v99.0.0")).unwrap().unwrap();
        assert_eq!(r.version, "99.0.0");
        assert_eq!(r.notes, "<img src=x> Примечания");
        assert_eq!(r.published, "2026-12-10T00:00:00Z");
        assert_eq!(r.page, format!("{RELEASES}/tag/v99.0.0"));
        assert_eq!(r.asset.unwrap().digest, SHA_ABC);
        for key in ["draft", "prerelease"] {
            let mut unpublished = release("99.0.0");
            unpublished[key] = json!(true);
            assert!(parse(unpublished).unwrap().is_none());
        }
        for key in [
            "tag_name",
            "body",
            "html_url",
            "draft",
            "prerelease",
            "published_at",
            "assets",
        ] {
            let mut invalid = release("99.0.0");
            invalid.as_object_mut().unwrap().remove(key);
            assert!(parse(invalid).is_err(), "{key}");
        }
        assert!(parse_release(b"not json").is_err());
    }

    #[test]
    fn exact_uploaded_asset_and_trusted_digest_required() {
        for (field, value, code) in [
            ("name", json!("taigarust.exe"), "missing_asset"),
            ("state", json!("open"), "missing_asset"),
            ("size", json!(0), "size"),
            ("size", json!(MAX_ASSET + 1), "size"),
            ("digest", V::Null, "no_digest"),
            ("digest", json!("sha1:abc"), "no_digest"),
            (
                "digest",
                json!(format!("sha256:{}", "x".repeat(64))),
                "no_digest",
            ),
            (
                "browser_download_url",
                json!("http://github.com/Hanb0r/TaigaRust/releases/download/99.0.0/TaigaRust.exe"),
                "invalid_url",
            ),
            (
                "browser_download_url",
                json!("https://github.com/other/TaigaRust/releases/download/99.0.0/TaigaRust.exe"),
                "invalid_url",
            ),
            (
                "browser_download_url",
                json!(format!("{RELEASES}/download/98.0.0/TaigaRust.exe")),
                "invalid_url",
            ),
        ] {
            let mut data = release("99.0.0");
            data["assets"][0][field] = value;
            let mut job = Updater::new();
            job.checked(parse(data));
            assert_eq!(job.error, code);
            if code == "no_digest" {
                assert_eq!(job.phase, "available");
            }
            assert!(job.release.unwrap().asset.is_err());
        }
        let mut data = release("99.0.0");
        data["assets"] = json!([]);
        assert_eq!(
            parse(data).unwrap().unwrap().asset.unwrap_err(),
            "missing_asset"
        );
    }

    fn redirect_response(location: &str) -> ureq::Response {
        format!("HTTP/1.1 302 Found\r\nLocation: {location}\r\n\r\n")
            .parse()
            .unwrap()
    }

    #[test]
    fn redirects_validated_before_each_request() {
        let asset = fixture_asset();
        for location in [
            "http://release-assets.githubusercontent.com/file",
            "https://github.com/other",
            "https://user:pass@objects.githubusercontent.com/file",
            "https://objects.githubusercontent.com:444/file",
            "https://objects.githubusercontent.com.evil.invalid/file",
            "https://objects.githubusercontent.com@evil.invalid/file",
            "https://objects.githubusercontent.com/file#fragment",
            "/local",
            "file:///C:/test",
        ] {
            let err = asset_response(&asset, |url| {
                assert_eq!(url, asset.url);
                Ok(redirect_response(location))
            })
            .unwrap_err();
            assert_eq!(err, "invalid_url");
        }
        let cdn = "https://release-assets.githubusercontent.com/file?signature=123";
        let result = asset_response(&asset, |url| {
            if url == asset.url {
                return Ok(redirect_response(cdn));
            }
            assert_eq!(url, cdn);
            Ok(ureq::Response::new(200, "OK", "abc").unwrap())
        });
        assert!(result.is_ok());
        assert_eq!(
            asset_response(&asset, |_| Ok(redirect_response(cdn))).unwrap_err(),
            "invalid_url"
        );
        assert_eq!(latest(redirect_response(cdn)).unwrap_err(), "invalid_url");
    }

    #[test]
    fn bounded_stream_exact_size_hash_and_structure() {
        let asset = fixture_asset();
        let mismatched = "HTTP/1.1 200 OK\r\nContent-Length: 4\r\n\r\nabcd";
        assert_eq!(
            asset_response(&asset, |_| Ok(mismatched.parse().unwrap())).unwrap_err(),
            "size"
        );
        for (bytes, error) in [
            ("ab", "size"),
            ("abcd", "size"),
            ("bad", "digest"),
            ("abc", "invalid_exe"),
        ] {
            let mut file = temporary().unwrap();
            let mut count = 0;
            assert_eq!(
                receive(&asset, bytes.as_bytes(), &mut file, |n| count = n),
                Err(error)
            );
            assert_eq!(file.metadata().unwrap().len(), count);
            assert!(count <= asset.size);
        }
    }

    #[test]
    fn offline_api_errors_and_limits() {
        let limited: ureq::Response = "HTTP/1.1 403 Forbidden\r\nX-RateLimit-Remaining: 0\r\n\r\n"
            .parse()
            .unwrap();
        assert_eq!(
            response(Err(ureq::Error::Status(403, limited))).unwrap_err(),
            "rate_limit"
        );
        for (status, error) in [
            (403, "http"),
            (429, "rate_limit"),
            (500, "http"),
            (404, "http"),
            (408, "timeout"),
        ] {
            let r = ureq::Response::new(status, "error", "").unwrap();
            assert_eq!(
                response(Err(ureq::Error::Status(status, r))).unwrap_err(),
                error
            );
        }
        let large = ureq::Response::new(200, "OK", &"x".repeat(MAX_JSON as usize + 1)).unwrap();
        assert_eq!(latest(large).unwrap_err(), "invalid_release");
        let bad = ureq::Response::new(200, "OK", "<html>").unwrap();
        assert_eq!(latest(bad).unwrap_err(), "invalid_release");
        // A bound loopback socket with no response produces a real client timeout.
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let endpoint = format!("http://{}/", server.local_addr().unwrap());
        let request = || {
            ureq::get(&endpoint)
                .timeout(Duration::from_millis(150))
                .call()
        };
        assert_eq!(response(request()).unwrap_err(), "timeout");
        drop(server);
        assert!(matches!(response(request()), Err("network" | "timeout")));
    }

    #[test]
    fn client_does_not_follow_redirects_automatically() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let endpoint = format!("http://{}/", server.local_addr().unwrap());
        let responder = thread::spawn(move || {
            let (mut client, _) = server.accept().unwrap();
            let mut reader = BufReader::new(&client);
            let mut line = String::new();
            while reader.read_line(&mut line).unwrap() > 0 && line != "\r\n" {
                line.clear();
            }
            client
                .write_all(b"HTTP/1.1 302 Found\r\nLocation: /other\r\nContent-Length: 0\r\n\r\n")
                .unwrap();
        });
        let r = response(
            agent()
                .unwrap()
                .get(&endpoint)
                .timeout(Duration::from_secs(3))
                .call(),
        )
        .unwrap();
        assert_eq!(r.status(), 302);
        assert_eq!(latest(r).unwrap_err(), "invalid_url");
        responder.join().unwrap();
    }

    #[test]
    fn confirmation_matches_only_a_ready_verified_version() {
        let mut job = Updater::new();
        job.checked(parse(release("v99.0.0")));
        let confirm = json!({"version":"99.0.0","confirmed":true});
        assert!(job.transfer("install", &confirm).is_err());
        assert!(
            job.transfer("download", &json!({"url":"https://evil.invalid"}))
                .is_err()
        );
        assert!(matches!(
            job.transfer("download", &json!({})),
            Ok(Work::Download(_))
        ));
        assert!(job.transfer("install", &confirm).is_err());
        job.set("ready", "");
        assert!(job.transfer("install", &confirm).is_err());
        // Stand in for a verified handle. No operation is executed by this test.
        job.download = Some(temporary().unwrap());
        for invalid in [
            json!({"version":"99.0.0","confirmed":false}),
            json!({"version":"98.0.0","confirmed":true}),
            json!({}),
        ] {
            assert!(job.transfer("install", &invalid).is_err());
        }
        assert!(matches!(
            job.transfer("install", &confirm),
            Ok(Work::Install(_, _))
        ));
        assert!(job.transfer("install", &confirm).is_err());
    }

    #[test]
    fn single_operation_and_test_profile_guards() {
        let mut job = Updater::new();
        assert!(
            job.begin("check", &json!({"url":"https://evil.invalid"}))
                .is_err()
        );
        assert!(job.begin("check", &json!({})).is_ok());
        for phase in ["checking", "downloading", "installing"] {
            job.set(phase, "");
            for action in ["check", "download", "install"] {
                assert!(matches!(job.begin(action, &json!({})), Err("busy")));
                assert_eq!(job.phase, phase);
            }
        }
        for action in ["check", "download", "install"] {
            assert!(route("POST", action, &json!({})).is_err());
        }
        assert_eq!(
            route("GET", "status", &V::Null).unwrap()["can_install"],
            false
        );
    }

    fn fixture_dir(name: &str) -> PathBuf {
        let path =
            env::temp_dir().join(format!("TaigaRust {} [тест] & $ % ' {name}", process::id()));
        fs::create_dir(&path).unwrap();
        path
    }

    #[test]
    fn startup_interval_is_persistent() {
        let dir = fixture_dir("interval");
        assert!(due(&dir).unwrap());
        assert!(!due(&dir).unwrap());
        let path = dir.join("update-check.timestamp");
        File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_modified(SystemTime::now() - Duration::from_secs(13 * 3600))
            .unwrap();
        assert!(due(&dir).unwrap());
        fs::remove_file(path).unwrap();
        fs::remove_dir(dir).unwrap();
    }

    #[test]
    fn windows_handoff_replacement_and_rollback() {
        // Text files only. A disposable process stands in for the running
        // app. Wait for its actual exit, but never start a replacement.
        let dir = fixture_dir("handoff");
        let path = dir.join("Файл [1] & ' $ !.txt");
        let asset = fixture_asset();
        for (mode, expected) in [
            ("launch", "abc"),
            ("launch-fails", "old"),
            ("move-fails", "old"),
        ] {
            File::create_new(&path).unwrap().write_all(b"old").unwrap();
            let mut file = File::create_new(dir.join("payload")).unwrap();
            file.write_all(b"abc").unwrap();
            let mut parent = powershell("[void][Console]::OpenStandardInput().ReadByte()")
                .unwrap()
                .spawn()
                .unwrap();
            let mocks = r#"
$env:TG_PID = $env:FIXTURE_PID
function Report-Failure($backup) { }
if ($env:CASE -eq 'move-fails') {
    function Wait-Parent($parent) {
        if (!$parent.WaitForExit(10000)) { throw 'timeout' }
        $file.Dispose()
        [IO.File]::Delete($stage)
    }
}
function Start-Image($path) {
    if ($env:CASE -ne 'launch' -or [IO.File]::ReadAllText($path) -ne 'abc') { throw 'failed' }
}
"#;
            let mut cmd = powershell(&format!("{HELPER}{mocks}{HANDOFF}")).unwrap();
            cmd.env("CASE", mode)
                .env("FIXTURE_PID", parent.id().to_string())
                .stderr(Stdio::inherit());
            let mut child = handoff(cmd, &path, File::open(&path).unwrap(), &asset, file).unwrap();
            assert!(parent.try_wait().unwrap().is_none());
            assert_eq!(fs::read_to_string(&path).unwrap(), "old");
            drop(parent.stdin.take());
            assert!(parent.wait().unwrap().success());
            assert_eq!(child.wait().unwrap().success(), mode == "launch", "{mode}");
            assert_eq!(fs::read_to_string(&path).unwrap(), expected, "{mode}");
            fs::remove_file(dir.join("payload")).unwrap();
            fs::remove_file(&path).unwrap();
        }
        fs::remove_dir(dir).unwrap();
    }
}

mod verify {
    use std::{
        fs::File,
        io::{self, Read, Seek, SeekFrom},
        ptr::{null, null_mut},
    };
    use windows_sys::Win32::Security::Cryptography::{
        BCRYPT_ALG_HANDLE, BCRYPT_HASH_HANDLE, BCRYPT_SHA256_ALGORITHM,
        BCryptCloseAlgorithmProvider, BCryptCreateHash, BCryptDestroyHash, BCryptFinishHash,
        BCryptHashData, BCryptOpenAlgorithmProvider,
    };

    struct Algorithm(BCRYPT_ALG_HANDLE);
    struct Hash(BCRYPT_HASH_HANDLE);

    impl Drop for Algorithm {
        fn drop(&mut self) {
            unsafe { BCryptCloseAlgorithmProvider(self.0, 0) };
        }
    }

    impl Drop for Hash {
        fn drop(&mut self) {
            unsafe { BCryptDestroyHash(self.0) };
        }
    }

    fn check(status: i32) -> io::Result<()> {
        if status < 0 {
            Err(io::Error::other(format!("BCrypt failed ({status:08x})")))
        } else {
            Ok(())
        }
    }

    pub(super) fn sha256(file: &mut File) -> io::Result<String> {
        file.rewind()?;
        // CNG allocates the hash object. The hash drops before its provider on every exit.
        let mut provider = null_mut();
        check(unsafe {
            BCryptOpenAlgorithmProvider(&mut provider, BCRYPT_SHA256_ALGORITHM, null(), 0)
        })?;
        let algorithm = Algorithm(provider);
        let mut handle = null_mut();
        check(unsafe {
            BCryptCreateHash(algorithm.0, &mut handle, null_mut(), 0, null_mut(), 0, 0)
        })?;
        let hash = Hash(handle);
        let mut chunk = [0; 64 * 1024];
        loop {
            let count = file.read(&mut chunk)?;
            if count == 0 {
                break;
            }
            // The input and output buffers remain live for each synchronous call.
            check(unsafe { BCryptHashData(hash.0, chunk.as_mut_ptr(), count as u32, 0) })?;
        }
        let mut digest = [0; 32];
        check(unsafe { BCryptFinishHash(hash.0, digest.as_mut_ptr(), 32, 0) })?;
        Ok(digest.iter().map(|b| format!("{b:02x}")).collect())
    }

    pub(super) fn pe_x64(file: &mut File) -> io::Result<()> {
        let invalid = || io::Error::new(io::ErrorKind::InvalidData, "Invalid x64 PE executable");
        let word = |a: &[u8], i: usize| u16::from_le_bytes([a[i], a[i + 1]]);
        let dword =
            |a: &[u8], i: usize| u32::from_le_bytes([a[i], a[i + 1], a[i + 2], a[i + 3]]) as u64;
        let length = file.metadata()?.len();
        file.rewind()?;
        let mut dos = [0; 64];
        file.read_exact(&mut dos)?;
        let offset = dword(&dos, 60);
        if &dos[..2] != b"MZ" || offset < 64 || offset + 24 > length {
            return Err(invalid());
        }
        file.seek(SeekFrom::Start(offset))?;
        let mut header = [0; 24];
        file.read_exact(&mut header)?;
        let sections = word(&header, 6) as u64;
        let optional_size = word(&header, 20) as u64;
        if &header[..4] != b"PE\0\0"
            || word(&header, 4) != 0x8664 // AMD64
            || !(1..=96).contains(&sections)
            || word(&header, 22) & 0x2002 != 2 // executable, no DLL
            || optional_size < 112
        {
            return Err(invalid());
        }
        let mut optional = [0; 112];
        file.read_exact(&mut optional)?;
        let entry = dword(&optional, 16);
        let image_size = dword(&optional, 56);
        let headers = dword(&optional, 60);
        let table = offset + 24 + optional_size;
        if word(&optional, 0) != 0x20b // PE32+
            || !matches!(word(&optional, 68), 2 | 3) // Windows GUI or console
            || 112 + 8 * dword(&optional, 108) > optional_size
            || table + sections * 40 > headers
            || headers > length
            || entry < headers
            || entry >= image_size
        {
            return Err(invalid());
        }
        file.seek(SeekFrom::Start(table))?;
        let mut executable_entry = false;
        for _ in 0..sections {
            let mut section = [0; 40];
            file.read_exact(&mut section)?;
            let size = dword(&section, 8);
            let start = dword(&section, 12);
            let raw = dword(&section, 16);
            let position = dword(&section, 20);
            if start < headers
                || start + size.max(raw) > image_size
                || (raw != 0 && (position < headers || position + raw > length))
            {
                return Err(invalid());
            }
            // Entry must point at bytes on disk in an executable section.
            executable_entry |= dword(&section, 36) & 0x2000_0000 != 0
                && (start..start + raw).contains(&entry)
                && (size == 0 || entry < start + size);
        }
        executable_entry.then_some(()).ok_or_else(invalid)
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        use std::{fs::OpenOptions, io::Write, os::windows::fs::OpenOptionsExt};

        fn fixture(name: &str) -> File {
            let path = std::env::temp_dir().join(format!("taiga-{}-{name}", std::process::id()));
            OpenOptions::new()
                .create_new(true)
                .read(true)
                .write(true)
                .custom_flags(0x04000000) // FILE_FLAG_DELETE_ON_CLOSE
                .open(path)
                .unwrap()
        }

        #[test]
        fn sha256_known_answers() {
            let mut file = fixture("sha256");
            file.write_all(b"abc").unwrap();
            assert_eq!(
                sha256(&mut file).unwrap(),
                "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
            );
            file.rewind().unwrap();
            file.write_all(&vec![b'a'; 1_000_000]).unwrap();
            assert_eq!(
                sha256(&mut file).unwrap(),
                "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"
            );
        }

        #[test]
        fn pe_headers_sections_and_entry() {
            let mut file = fixture("pe");
            let mut image = [0u8; 1024];
            image[..2].copy_from_slice(b"MZ");
            image[60] = 128;
            image[128..134].copy_from_slice(b"PE\0\0\x64\x86");
            image[134] = 1;
            image[148] = 240;
            image[150] = 2;
            let opt = 152;
            let section = opt + 240;
            for (i, value) in [
                (opt, 0x20bu32),
                (opt + 16, 4096),
                (opt + 56, 8192),
                (opt + 60, 512),
                (opt + 68, 2),
                (opt + 108, 16),
                (section + 8, 512),
                (section + 12, 4096),
                (section + 16, 512),
                (section + 20, 512),
                (section + 36, 0x60000020),
            ] {
                image[i..i + 4].copy_from_slice(&value.to_le_bytes());
            }
            file.write_all(&image).unwrap();
            pe_x64(&mut file).unwrap();
            // Exercise the same streamed path as a successful real download.
            let asset = super::super::Asset {
                url: String::new(),
                size: image.len() as u64,
                digest: sha256(&mut file).unwrap(),
            };
            let mut staged = super::super::temporary().unwrap();
            super::super::receive(&asset, &image[..], &mut staged, |_| {}).unwrap();
            for (i, bad) in [
                (0, 0),
                (60, 1),
                (128, 0),
                (132, 0),
                (134, 0),
                (150, 0),
                (151, 0x20),
                (opt + 1, 1),
                (opt + 17, 0),
                (section + 21, 4),
                (section + 39, 0),
            ] {
                let mut corrupt = image;
                corrupt[i] = bad;
                file.rewind().unwrap();
                file.write_all(&corrupt).unwrap();
                assert!(pe_x64(&mut file).is_err(), "offset {i}");
            }
            file.rewind().unwrap();
            file.write_all(&image).unwrap();
            file.set_len(1023).unwrap();
            assert!(pe_x64(&mut file).is_err());
        }
    }
}
