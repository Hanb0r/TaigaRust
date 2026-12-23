//! MSVC ABI support needed by the x64 WebView2LoaderStatic.lib shipped
//! with webview2-com-sys 0.39.1 when linking with MinGW.
use std::ffi::c_void;
use std::sync::atomic::{AtomicI32, Ordering};
use windows_sys::Win32::Security::Cryptography::{
    BCRYPT_USE_SYSTEM_PREFERRED_RNG, BCryptGenRandom,
};

unsafe extern "C" {
    fn malloc(size: usize) -> *mut c_void;
    fn free(ptr: *mut c_void);
}

// The loader uses nothrow operator new and sized delete for scalar objects.
#[unsafe(export_name = "?nothrow@std@@3Unothrow_t@1@B")]
static NOTHROW: u8 = 0;

#[unsafe(export_name = "??2@YAPEAX_KAEBUnothrow_t@std@@@Z")]
extern "C" fn new_nothrow(size: usize, _: *const u8) -> *mut c_void {
    unsafe { malloc(size.max(1)) }
}

#[unsafe(export_name = "??3@YAXPEAX_K@Z")]
unsafe extern "C" fn delete_sized(ptr: *mut c_void, _: usize) {
    unsafe { free(ptr) }
}

// Seed the loader's stack cookie before main, including in the test harness.
#[unsafe(export_name = "__security_cookie")]
static mut COOKIE: u64 = 0;

#[used]
#[unsafe(link_section = ".CRT$XCU")]
static INIT_COOKIE: extern "C" fn() = init_cookie;

extern "C" fn init_cookie() {
    let mut bytes = [0; 8];
    let status = unsafe {
        BCryptGenRandom(
            std::ptr::null_mut(),
            bytes.as_mut_ptr(),
            6, // MSVC x64 cookies use 48 random bits.
            BCRYPT_USE_SYSTEM_PREFERRED_RNG,
        )
    };
    let cookie = u64::from_ne_bytes(bytes);
    if status < 0 || cookie == 0 {
        std::process::abort();
    }
    unsafe { COOKIE = cookie };
}

#[unsafe(export_name = "__security_check_cookie")]
extern "C" fn check_cookie(value: u64) {
    if value != unsafe { COOKIE } {
        std::process::abort();
    }
}

// MSVC compares each local static's guard against a TLS epoch. Keep the
// epoch at its initial value so every access takes the synchronized path.
#[unsafe(export_name = "_Init_thread_epoch")]
#[unsafe(link_section = ".tls$M")]
static EPOCH: i32 = i32::MIN;

#[unsafe(export_name = "_Init_thread_header")]
extern "C" fn init_header(guard: &AtomicI32) {
    while let Err(-1) = guard.compare_exchange(0, -1, Ordering::Acquire, Ordering::Acquire) {
        std::thread::yield_now();
    }
}

#[unsafe(export_name = "_Init_thread_footer")]
extern "C" fn init_footer(guard: &AtomicI32) {
    guard.store(i32::MIN + 1, Ordering::Release);
}
