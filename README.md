# CiraFlix

Movie and series app for Windows and Android. Tauri 2, Rust, React, TypeScript.

The current build is the foundation: shell, themes, navigation and automatic updates. There is no catalogue or playback yet; see [plan.md](plan.md).

**Download:** [Windows installer](https://github.com/AchiraStudio/CiraFlix/releases/latest/download/CiraFlix-windows-x64-setup.exe) · [Android APK](https://github.com/AchiraStudio/CiraFlix/releases/latest/download/CiraFlix-android.apk) · [Website](https://achirastudio.github.io/CiraFlix/)

## Releases

Every push to `main` that changes the app is built and published by `.github/workflows/release.yml`. Changes to Markdown or `docs/` alone do not release.

Releases are named `yyyy-mm-revision`, for example `2026-12-1`; the revision restarts each month. Inside the app and installers the same release is the semver `2026.12.1`.

Repository secrets used by the workflow:

| Secret | Contents |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Signs desktop updates |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` | Signs the APK (PKCS12, alias `ciraflix`) |

**Back these keys up.** Installed apps only accept updates signed with them.

## How updates work

The app checks on launch and after every 30 minutes of use, and never interrupts playback.

- **Windows:** the signed installer runs silently and reopens the app.
- **Android:** the APK is checked against its SHA-256 and the signing key. The first update asks permission to install apps. On Android 12 and newer, later updates are designed to apply without a dialog; open the app again afterwards. The Android path has not been tested on a device yet.

## Requirements

- Node 22.22 or newer
- Rust (stable, MSVC) and Visual Studio C++ build tools
- WebView2 (included with Windows 11)

## Commands

```bash
npm install
npm run tauri dev      # run the desktop app with hot reload
npm run tauri build    # installer in src-tauri/target/release/bundle/nsis/
npm run check          # type check, lint, frontend tests
```

```bash
cd src-tauri
cargo test
cargo clippy --all-targets -- -D warnings
```

## Android

Turn on Windows Developer Mode, then run this in your own terminal. It downloads about 5 GB and asks you to accept Google's SDK licenses.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-android.ps1
```
