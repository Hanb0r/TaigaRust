use super::*;
use std::sync::mpsc;

fn inspect(window: &WebviewWindow, script: &str) -> Result<V> {
    let (tx, rx) = mpsc::channel();
    window.eval_with_callback(script, move |v| {
        let _ = tx.send(v);
    })?;
    Ok(serde_json::from_str(
        &rx.recv_timeout(Duration::from_secs(5))?,
    )?)
}

fn check(window: &WebviewWindow) -> Result<()> {
    for _ in 0..100 {
        if inspect(
            window,
            "typeof window.api==='function' && !!document.querySelector('#app-version')",
        )? == true
        {
            break;
        }
        thread::sleep(Duration::from_millis(100));
    }
    let status = inspect(
        window,
        "({url:location.href,api:typeof window.api,tauri:typeof window.__TAURI__,text:document.body?.innerText.slice(0,200)})",
    )?;
    println!("Startup: {status}");
    ensure!(status["api"] == "function");
    if std::env::var_os("TAIGA_TEST_CATALOG").is_some() {
        window.eval("window.testCatalog = true;")?;
    }
    window.eval(include_str!("../tests/webview.js"))?;
    for _ in 0..300 {
        thread::sleep(Duration::from_millis(120));
        let result = inspect(window, "window.testResult || null")?;
        if !result.is_null() {
            ensure!(result["ok"] == true, "{result}");
            println!("WebView2 checks: {result}");
            return Ok(());
        }
    }
    bail!("WebView2 test timeout")
}

pub fn exercise(window: WebviewWindow) {
    use tauri::Manager;
    thread::spawn(move || {
        let result = check(&window);
        if let Err(e) = &result {
            eprintln!("WebView2 test failed: {e:#}");
        }
        window.app_handle().exit(if result.is_ok() { 0 } else { 1 });
    });
}
