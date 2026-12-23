use std::cell::RefCell;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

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
            let copy = CopyIcon(small);
            if !copy.is_null() {
                SendMessageW(hwnd.0, WM_SETICON, ICON_BIG as usize, copy as isize);
                TASKBAR.set(Some(OwnedIcon(copy)));
            }
        }
    })
}
