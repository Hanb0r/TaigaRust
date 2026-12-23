fn main() {
    // webview2-com-sys 0.39.1 exposes both libraries on its native search
    // path. Resolve the loader symbols before its GNU DLL import library.
    if std::env::var("TARGET").unwrap() == "x86_64-pc-windows-gnu" {
        println!("cargo:rustc-link-lib=static:+whole-archive,+verbatim=WebView2LoaderStatic.lib");
    }
    println!("cargo:rerun-if-changed=web");
    println!("cargo:rerun-if-changed=assets");
    tauri_build::build();
}
