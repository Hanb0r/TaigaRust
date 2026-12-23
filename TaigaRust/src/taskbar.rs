use std::cell::{OnceCell, RefCell};
use tauri::{Manager, WebviewWindow};
use windows_sys::Win32::UI::WindowsAndMessaging::*;
use windows_sys::Win32::{Foundation::*, UI::Shell::*};
use windows_sys::core::w;

// Tauri updates ICON_SMALL. Windows also uses ICON_BIG for the taskbar.
// Only destroy our copy, never a handle owned by Tauri or by the shell.
struct OwnedIcon(HICON);
impl Drop for OwnedIcon {
    fn drop(&mut self) {
        unsafe {
            DestroyIcon(self.0);
        }
    }
}

thread_local! {
    static MAIN: OnceCell<WebviewWindow> = const { OnceCell::new() };
    static TASKBAR: RefCell<Option<OwnedIcon>> = const { RefCell::new(None) };
}

pub fn refresh(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    let app_window = window.clone();
    window.run_on_main_thread(move || {
        let Ok(hwnd) = app_window.hwnd() else { return };
        unsafe {
            let small = SendMessageW(hwnd.0, WM_GETICON, ICON_SMALL as usize, 0) as HICON;
            if small.is_null() {
                return;
            }
            sync_tray(hwnd.0);
            let copy = CopyIcon(small);
            if !copy.is_null() {
                SendMessageW(hwnd.0, WM_SETICON, ICON_BIG as usize, copy as isize);
                TASKBAR.set(Some(OwnedIcon(copy)));
            }
        }
    })
}

const TRAY: u32 = WM_APP + 0x541;
const MINIMIZED: u32 = TRAY + 1;
const OPEN: usize = 1;
const EXIT: usize = 2;

// Called on the window thread during setup. Keep Tauri's window procedure in the chain.
pub fn install(window: &WebviewWindow) -> anyhow::Result<()> {
    let hwnd = window.hwnd()?.0;
    unsafe {
        let recreated = RegisterWindowMessageW(w!("TaskbarCreated"));
        anyhow::ensure!(
            SetWindowSubclass(hwnd, Some(tray_proc), 1, recreated as usize) != 0,
            "Failed to install TaigaRust tray handler"
        );
    }
    MAIN.with(|main| main.set(window.clone()).ok());
    Ok(())
}

fn identity(hwnd: HWND) -> NOTIFYICONDATAW {
    NOTIFYICONDATAW {
        cbSize: size_of::<NOTIFYICONDATAW>() as u32,
        hWnd: hwnd,
        uID: 1,
        ..unsafe { std::mem::zeroed() }
    }
}

// Reuse Tauri's current themed icon. Re-add it if Explorer has restarted.
fn sync_tray(hwnd: HWND) -> bool {
    let mut data = identity(hwnd);
    unsafe {
        data.hIcon = SendMessageW(hwnd, WM_GETICON, ICON_SMALL as usize, 0) as HICON;
        if data.hIcon.is_null() {
            return false;
        }
        data.uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP;
        data.uCallbackMessage = TRAY;
        for (slot, unit) in data.szTip.iter_mut().zip("TaigaRust".encode_utf16()) {
            *slot = unit;
        }
        Shell_NotifyIconW(NIM_MODIFY, &data) != 0 || Shell_NotifyIconW(NIM_ADD, &data) != 0
    }
}

fn restore(window: &WebviewWindow) {
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

fn menu(hwnd: HWND) -> usize {
    let (open, exit) = if crate::db()["settings"]["title_language"] == "en" {
        (w!("Open TaigaRust"), w!("Exit"))
    } else {
        (w!("Открыть TaigaRust"), w!("Выход"))
    };
    unsafe {
        let mut pos = POINT { x: 0, y: 0 };
        if GetCursorPos(&mut pos) == 0 {
            return 0;
        }
        let menu = CreatePopupMenu();
        if menu.is_null() {
            return 0;
        }
        AppendMenuW(menu, MF_STRING, OPEN, open);
        AppendMenuW(menu, MF_STRING, EXIT, exit);
        SetForegroundWindow(hwnd);
        let command = TrackPopupMenu(
            menu,
            TPM_RETURNCMD | TPM_RIGHTBUTTON,
            pos.x,
            pos.y,
            0,
            hwnd,
            std::ptr::null(),
        );
        DestroyMenu(menu);
        PostMessageW(hwnd, WM_NULL, 0, 0);
        command as usize
    }
}

unsafe extern "system" fn tray_proc(
    hwnd: HWND,
    msg: u32,
    wp: WPARAM,
    lp: LPARAM,
    id: usize,
    recreated: usize,
) -> LRESULT {
    unsafe {
        match msg {
            WM_DESTROY => {
                Shell_NotifyIconW(NIM_DELETE, &identity(hwnd));
                RemoveWindowSubclass(hwnd, Some(tray_proc), id);
            }
            WM_SIZE if wp == SIZE_MINIMIZED as usize => {
                // Let Windows finish minimizing before hiding the taskbar button.
                PostMessageW(hwnd, MINIMIZED, 0, 0);
            }
            WM_CLOSE | MINIMIZED => {
                let key = if msg == WM_CLOSE {
                    "close_to_tray"
                } else {
                    "minimize_to_tray"
                };
                let enabled = crate::db()["settings"][key] == true;
                if enabled
                    && (msg == WM_CLOSE || IsIconic(hwnd) != 0)
                    && sync_tray(hwnd)
                    && MAIN.with(|main| main.get().is_some_and(|window| window.hide().is_ok()))
                {
                    return 0;
                }
            }
            TRAY if wp == 1 => {
                let command = match lp as u32 {
                    WM_LBUTTONUP | WM_LBUTTONDBLCLK => OPEN,
                    WM_RBUTTONUP => menu(hwnd),
                    _ => return 0,
                };
                MAIN.with(|main| {
                    if let Some(window) = main.get() {
                        match command {
                            OPEN => restore(window),
                            EXIT => {
                                Shell_NotifyIconW(NIM_DELETE, &identity(hwnd));
                                window.app_handle().exit(0);
                            }
                            _ => {}
                        }
                    }
                });
                return 0;
            }
            _ if recreated != 0 && msg as usize == recreated => {
                if !sync_tray(hwnd) {
                    MAIN.with(|main| main.get().map(restore));
                }
            }
            _ => {}
        }
        DefSubclassProc(hwnd, msg, wp, lp)
    }
}
