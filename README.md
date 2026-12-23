# TaigaRust

A Windows x64 anime library manager with a Russian interface. Track episodes, play local files, browse seasonal anime and sync your list with Shikimori.

[Инструкция на русском](TaigaRust/README.md)

## Run on Windows 10 or 11

1. Open **Releases** on this GitHub repository. Under **Assets** in the latest release, download **`TaigaRust.exe`**.
2. Make sure [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) is installed. If it’s missing, install the Evergreen Runtime.
3. Save the single standalone executable wherever you like and double-click it. The interface and WebView2 loader are built in. There’s no separate DLL to download.

To update, close the previous version and run `TaigaRust.exe`. If `%APPDATA%\TaigaRust\library.json` is missing, TaigaRust copies the previous version’s library and settings there. The original file stays in place. WebView2 uses a fresh profile in `%APPDATA%\TaigaRust\webview2\`.

To back up your library, close TaigaRust and copy `%APPDATA%\TaigaRust\library.json`. Keep the file and any exports private. Titles, notes and activity are stored in plain text.

## Sync with Shikimori (optional)

1. In **Settings (Настройки) → Аккаунт Shikimori**, select **Создать приложение** to open [Shikimori’s OAuth applications](https://shikimori.io/oauth/applications). Sign in and create a free application for your own use.
2. Give it a name, set **Redirect URI** to `urn:ietf:wg:oauth:2.0:oob` and enable the `user_rates` permission. Save the application.
3. Copy its **Client ID** and **Client Secret** into TaigaRust. Select **Открыть Shikimori** and authorize access in your browser.
4. Paste the returned code into **Код авторизации** and click **Войти**. Keep the secret and authorization code private.
5. Choose **Загрузить из Shikimori** to pull your list first. Local edits are preserved. **Полная синхронизация** pulls the list and then uploads local changes.

All accounts share one local library. Check the connected account before sending changes. By default, increasing episode progress also sends pending changes for that title. Turn off **Автоотправка прогресса** for manual sync only.

## Build from source

On Windows x64, install Rust with Cargo and a compatible linker, such as Visual Studio Build Tools with **Desktop development with C++** and a Windows SDK. From the repository root in PowerShell, run

```powershell
cd TaigaRust
cargo build --release
```

Run `target\release\taigarust.exe`. The frontend is bundled during compilation. The adjacent `RustTools\` directory is an optional local GNU toolchain and is excluded from Git.

For distribution, close TaigaRust and run `.\build.ps1` from `TaigaRust\`. It runs locked release tests, remaps local compiler paths and copies the release to `TaigaRust.exe`. Check the binary for local paths before uploading it to GitHub Releases.
