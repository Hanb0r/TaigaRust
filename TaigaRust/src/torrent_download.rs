use super::*;
use std::{
    ffi::{OsString, c_void},
    os::windows::ffi::{OsStrExt, OsStringExt},
    path::{Component, Prefix},
    process::Command,
};
use windows::{
    Win32::{
        Foundation::{ERROR_CANCELLED, HWND},
        System::Com::{
            CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
            CoTaskMemFree, CoUninitialize,
        },
        UI::Shell::{
            ASSOCF, ASSOCSTR_EXECUTABLE, AssocQueryStringW, FOLDERID_Downloads,
            FOLDERID_ProgramFiles, FOLDERID_ProgramFilesX86, FOS_FORCEFILESYSTEM,
            FOS_PATHMUSTEXIST, FOS_PICKFOLDERS, FileOpenDialog, IFileOpenDialog, IShellItem,
            KF_FLAG_DONT_VERIFY, SHCreateItemFromParsingName, SHGetIDListFromObject,
            SHGetKnownFolderPath, SHOpenFolderAndSelectItems, SIGDN_FILESYSPATH,
        },
    },
    core::{GUID, HRESULT, PCWSTR, PWSTR, w},
};

pub const KEY: &str = "torrent_download_dir";
const UNAVAILABLE: &str = "Папка загрузок не найдена или недоступна";
const PICK_FAILED: &str = "Не удалось выбрать папку загрузок";
const OPEN_FAILED: &str = "Не удалось открыть папку загрузок";
const QBIT_MISSING: &str = "Не найдена установленная программа qBittorrent";
const QBIT_FAILED: &str = "Не удалось передать загрузку в qBittorrent";

fn take_shell_path(value: PWSTR) -> PathBuf {
    // These Shell APIs allocate a NUL-terminated string with the COM task allocator.
    unsafe {
        let path = PathBuf::from(OsString::from_wide(value.as_wide()));
        CoTaskMemFree(Some(value.0.cast()));
        path
    }
}

fn known_folder(id: &GUID) -> Option<PathBuf> {
    unsafe { SHGetKnownFolderPath(id, KF_FLAG_DONT_VERIFY, None) }
        .ok()
        .map(take_shell_path)
}

pub fn default_dir(data_dir: &Path) -> PathBuf {
    known_folder(&FOLDERID_Downloads).unwrap_or_else(|| data_dir.join("Downloads"))
}

pub fn configured(settings: &V) -> Option<&Path> {
    settings[KEY]
        .as_str()
        .filter(|s| !s.is_empty())
        .map(Path::new)
}

fn local_absolute(path: &Path) -> bool {
    path.is_absolute()
        && matches!(
            path.components().next(),
            Some(Component::Prefix(prefix))
                if matches!(prefix.kind(), Prefix::Disk(_) | Prefix::VerbatimDisk(_))
        )
        && path
            .to_str()
            .is_some_and(|s| !s.chars().any(char::is_control))
}

fn validate(path: &Path) -> Result<()> {
    ensure!(local_absolute(path), UNAVAILABLE);
    // Opening the directory for enumeration also rejects inaccessible directories and files.
    fs::read_dir(path).context(UNAVAILABLE)?;
    Ok(())
}

pub fn restore(saved: &V, has_profile: bool, data_dir: &Path) -> V {
    if let Some(path) = saved.as_str().map(Path::new).filter(|p| local_absolute(p)) {
        // Keep valid paths when a drive is unplugged or a folder is temporarily inaccessible.
        json!(path)
    } else if has_profile {
        V::Null
    } else {
        json!(default_dir(data_dir))
    }
}

fn apply_selection(settings: &mut V, selected: &Path) -> Result<()> {
    validate(selected)?;
    settings[KEY] = json!(selected);
    Ok(())
}

struct Apartment;

impl Apartment {
    fn enter() -> windows::core::Result<Self> {
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()? };
        Ok(Self)
    }
}

impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() };
    }
}

fn shell_item(path: &Path) -> windows::core::Result<IShellItem> {
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    unsafe { SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None) }
}

fn pick_folder(
    owner: HWND,
    initial: &Path,
    english: bool,
) -> windows::core::Result<Option<PathBuf>> {
    // Keep creation, Show, and release of the dialog in the same STA.
    let _apartment = Apartment::enter()?;
    unsafe {
        let dialog: IFileOpenDialog =
            CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
        dialog.SetOptions(
            dialog.GetOptions()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST,
        )?;
        dialog.SetTitle(if english {
            w!("Choose download folder")
        } else {
            w!("Выберите папку загрузок")
        })?;
        if let Ok(folder) = shell_item(initial) {
            let _ = dialog.SetFolder(&folder);
        }
        match dialog.Show(Some(owner)) {
            Err(error) if error.code() == HRESULT::from_win32(ERROR_CANCELLED.0) => Ok(None),
            result => {
                result?;
                Ok(Some(take_shell_path(
                    dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?,
                )))
            }
        }
    }
}

pub fn choose(owner: isize) -> Result<V> {
    let settings = db()["settings"].clone();
    let default = default_dir(&DIR);
    let initial = configured(&settings)
        .filter(|p| p.is_dir())
        .unwrap_or(&default);
    let Some(path) = pick_folder(
        HWND(owner as *mut c_void),
        initial,
        language(&settings["title_language"]) == "en",
    )
    .context(PICK_FAILED)?
    else {
        return Ok(json!({"cancelled":true}));
    };
    update(|d| {
        let settings = &mut d["settings"];
        apply_selection(settings, &path)?;
        Ok(json!({"settings":settings}))
    })
}

fn open_configured<T>(settings: &V, explore: impl FnOnce(&Path) -> Result<T>) -> Result<T> {
    let path = configured(settings).context(UNAVAILABLE)?;
    validate(path)?;
    explore(path)
}

pub fn open_download_folder() -> Result<V> {
    let settings = db()["settings"].clone();
    open_configured(&settings, |path| {
        let _apartment = Apartment::enter().context(OPEN_FAILED)?;
        let folder = shell_item(path).context(OPEN_FAILED)?;
        // Pass a Shell item ID instead of a command line. With no selections,
        // Explorer opens the supplied folder itself.
        unsafe {
            let item = SHGetIDListFromObject(&folder).context(OPEN_FAILED)?;
            let result = SHOpenFolderAndSelectItems(item, None, 0);
            CoTaskMemFree(Some(item.cast()));
            result.context(OPEN_FAILED)?;
        }
        Ok(json!({"ok":true}))
    })
}

fn associated_qbittorrent() -> Option<PathBuf> {
    let mut buffer = vec![0u16; 32768];
    let mut len = buffer.len() as u32;
    unsafe {
        AssocQueryStringW(
            ASSOCF(0),
            ASSOCSTR_EXECUTABLE,
            w!(".torrent"),
            w!("open"),
            Some(PWSTR(buffer.as_mut_ptr())),
            &mut len,
        )
        .ok()
        .ok()?;
    }
    let end = buffer.iter().position(|&ch| ch == 0)?;
    let path = PathBuf::from(OsString::from_wide(&buffer[..end]));
    (local_absolute(&path)
        && path
            .file_name()
            .is_some_and(|name| name.eq_ignore_ascii_case("qbittorrent.exe"))
        && path.is_file())
    .then_some(path)
}

fn qbittorrent_exe() -> Option<PathBuf> {
    associated_qbittorrent().or_else(|| {
        [FOLDERID_ProgramFiles, FOLDERID_ProgramFilesX86]
            .iter()
            .filter_map(known_folder)
            .map(|dir| dir.join("qBittorrent").join("qbittorrent.exe"))
            .find(|path| path.is_file())
    })
}

fn add_command(exe: &Path, source: &str, save_path: &Path) -> Command {
    let mut save_arg = OsString::from("--save-path=");
    save_arg.push(save_path);
    // qBittorrent's parser may interpret any argument ending in ".torrent" as a file.
    if !save_path.to_string_lossy().ends_with(['\\', '/']) {
        save_arg.push("\\");
    }
    let mut command = Command::new(exe);
    // A nonempty save path selects per-torrent manual storage in the direct add path.
    // The GUI add dialog can replace that path when the client defaults to automatic management.
    command.arg(save_arg).arg("--skip-dialog=true").arg(source);
    command
}

pub fn add_to_qbittorrent(source: &str, save_path: &Path) -> Result<()> {
    validate(save_path)?;
    let exe = qbittorrent_exe().context(QBIT_MISSING)?;
    let mut child = add_command(&exe, source, save_path)
        .spawn()
        .context(QBIT_FAILED)?;
    // A client that is already running receives the add command via its single-instance IPC.
    // If a new GUI instance stays up, its own add dialog handles subsequent errors.
    let deadline = Instant::now() + Duration::from_millis(500);
    while Instant::now() < deadline {
        if let Some(status) = child.try_wait().context(QBIT_FAILED)? {
            ensure!(status.success(), QBIT_FAILED);
            break;
        }
        thread::sleep(Duration::from_millis(25));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::windows::fs::OpenOptionsExt;

    #[test]
    fn new_profiles_use_the_windows_downloads_folder() -> Result<()> {
        let profile = DIR.join("torrent-new-profile");
        let d = load_from(&profile)?;
        let expected =
            known_folder(&FOLDERID_Downloads).unwrap_or_else(|| profile.join("Downloads"));
        assert!(local_absolute(&expected));
        assert_eq!(configured(&d["settings"]), Some(expected.as_path()));
        assert_eq!(
            d["settings"]["torrent_dir"],
            json!(profile.join("torrents"))
        );
        Ok(())
    }

    #[test]
    fn selection_is_persisted_without_repurposing_legacy_settings() -> Result<()> {
        let profile = DIR.join("torrent-legacy-profile");
        let content = profile.join("Сезоны & фильмы");
        let metadata = profile.join("metadata");
        fs::create_dir_all(&content)?;
        let mut d = json!({
            "items":[], "feeds":[], "releases":[], "activity":[],
            "settings":{"torrent_dir":metadata,"torrent_auto_open":true,"title_language":"en"}
        });
        save_database(&profile, &d)?;
        d = load_from(&profile)?;
        assert_eq!(configured(&d["settings"]), None);
        apply_selection(&mut d["settings"], &content)?;
        save_database(&profile, &d)?;
        d = load_from(&profile)?;
        assert_eq!(configured(&d["settings"]), Some(content.as_path()));
        assert_eq!(d["settings"]["torrent_dir"], json!(metadata));
        assert_eq!(d["settings"]["title_language"], "en");
        assert_eq!(d["settings"]["torrent_auto_open"], true);
        fs::remove_dir(&content)?;
        assert_eq!(
            configured(&load_from(&profile)?["settings"]),
            Some(content.as_path())
        );
        fs::remove_file(profile.join("library.json"))?;
        fs::remove_dir(profile)?;
        Ok(())
    }

    #[test]
    fn selection_and_open_validate_the_exact_directory() -> Result<()> {
        let root = DIR.join("torrent-validation");
        fs::create_dir_all(&root)?;
        let missing = root.join("missing");
        let file = root.join("file");
        fs::write(&file, "")?;
        let mut settings = json!({});
        for bad in [
            Path::new("relative"),
            Path::new(r"\\server\share"),
            &missing,
            &file,
        ] {
            assert!(apply_selection(&mut settings, bad).is_err());
        }
        assert!(configured(&settings).is_none());
        assert!(open_configured::<()>(&settings, |_| panic!("Unexpected open")).is_err());
        apply_selection(&mut settings, &root)?;
        open_configured(&settings, |path| {
            assert_eq!(path, root);
            Ok(())
        })?;

        // Deny shared directory listing while the handle is held, without changing its ACL.
        let exclusive = fs::OpenOptions::new()
            .access_mode(1) // FILE_LIST_DIRECTORY
            .share_mode(0)
            .custom_flags(0x02000000) // FILE_FLAG_BACKUP_SEMANTICS
            .open(&root)?;
        assert_eq!(validate(&root).unwrap_err().to_string(), UNAVAILABLE);
        assert!(open_configured::<()>(&settings, |_| panic!("Unexpected open")).is_err());
        drop(exclusive);
        fs::remove_file(file)?;
        fs::remove_dir(&root)?;
        assert!(open_configured::<()>(&settings, |_| panic!("Unexpected open")).is_err());
        assert_eq!(
            add_to_qbittorrent("unused", &root).unwrap_err().to_string(),
            UNAVAILABLE
        );
        assert!(!root.exists());
        Ok(())
    }

    #[test]
    fn qbittorrent_arguments_keep_the_save_path_and_source_separate() {
        let path = Path::new(r"D:\Аниме и сериалы & фильмы");
        let exe = Path::new(r"C:\Program Files\qBittorrent\qbittorrent.exe");
        for source in [
            "magnet:?xt=urn:btih:0123456789012345678901234567890123456789&dn=Episode",
            r"C:\Metadata Folder\Taiga-1-1.torrent",
        ] {
            let cmd = add_command(exe, source, path);
            assert_eq!(cmd.get_program(), exe.as_os_str());
            let args: Vec<_> = cmd.get_args().collect();
            assert_eq!(
                args,
                [
                    r"--save-path=D:\Аниме и сериалы & фильмы\",
                    "--skip-dialog=true",
                    source
                ]
            );
        }
    }
}
