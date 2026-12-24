# CiraFlix

Movie and series app for Windows and Android. Tauri 2, Rust, React, TypeScript.

Browse and search films, series and people from TMDB, watch through two streaming sources, pick up where you stopped, keep a watchlist and collections, get recommendations, and optionally sync them across devices. Progress and what is left to do are in [plan.md](plan.md).

**Download:** [Windows installer](https://github.com/AchiraStudio/CiraFlix/releases/latest/download/CiraFlix-windows-x64-setup.exe) · [Android APK](https://github.com/AchiraStudio/CiraFlix/releases/latest/download/CiraFlix-android.apk) · [Website](https://achirastudio.github.io/CiraFlix/)

## Streaming sources

VidRift and CineLite are third-party embedded players. Pick the default in **Settings**, or switch from the player.

- **Both are paid for by ads.** CiraFlix blocks them by default; see below.
- A source may not carry a title. Switch source from the player.
- Keyboard shortcuts work with VidRift once you have clicked inside the player: `K` or space, arrow keys. `F` full screen, `N` next episode, `Esc` back.
- Neither states that its content is licensed. Check what applies where you are.
- Playback has been tested on Windows only.

## Ad blocker

On by default, with a switch under **Settings, Streaming source**. It works inside the two players:

- **Pop-ups:** the player is handed a window that goes nowhere, so nothing opens. VidRift refuses to play if opening a window simply fails.
- **Ad scripts:** a player page may run only its own scripts, Cloudflare's check and Google's cast library.
- **Redirects:** links and forms aimed at another window do nothing, and the app window cannot be sent to another site.

The browser may still download an ad script before refusing to run it. The sources can change their pages to get round this; if one stops playing, turn the switch off.

## Your library

Watchlist, favorites, watched titles and episodes, history, progress and collections are kept in a SQLite database on the device. Recommendations are worked out on the device from that library, using TMDB's related titles; turn them off, reset them or clear history under **Settings**. On desktop, **Settings, Storage** can export the library to a file.

## Accounts and sync

Optional. Without an account nothing leaves the device apart from requests to TMDB and the streaming sources.

With one (sign in on the **Profile** tab), these are stored on CiraFlix's Supabase project: your email address (and, if you sign in with Google or GitHub, the name and picture they send), saved titles, marks, watch progress, history and recently viewed titles, collections, ratings, notes, and playback and recommendation preferences. Appearance, search history and your TMDB token stay on the device. Other users cannot read your data; it is not encrypted against whoever runs the project.

Sign in with email and password, or on Windows with Google or GitHub. There is no password reset yet, and email addresses typed at sign-up are not verified. **Profile** lists signed-in devices and can sign each one out. An account holds up to 100,000 records or 25 MB. The full statement is on the [privacy page](https://achirastudio.github.io/CiraFlix/privacy.html). Deleting the account removes everything stored for it and leaves the library on your device.

The app contains only the project's address and publishable key, which are meant to be public: access is decided on the server by Row Level Security. The secret key is never in the app or this repository. To run your own, apply `supabase/migrations/` in order, deploy `supabase/functions/delete-account` with JWT verification off (it checks the token itself), and change the two constants at the top of `src-tauri/src/account.rs`. For Google and GitHub, enable both providers and add `http://127.0.0.1:47813/callback` to the allowed redirect URLs.

## TMDB

Film and series information comes from [TMDB](https://www.themoviedb.org/). Released builds include a read token, so there is nothing to set up. You can use your own instead under **Settings, Movie database**; it is stored in Windows Credential Manager or under the Android Keystore.

The included token is not in this repository. It is added at build time and scrambled in the binary, which stops casual reading but not a determined person.

To include a token in your own build, put `CIRAFLIX_TMDB_TOKEN=` followed by a TMDB API Read Access Token in a `.env` file at the repository root, or set that variable before building. Git ignores the file. Without it the app asks for one in Settings.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Releases

Every push to `main` that changes the app is built and published by `.github/workflows/release.yml`. Changes to Markdown or `docs/` alone do not release.

Releases are named `yyyy-mm-revision`, for example `2026-12-1`; the revision restarts each month. Inside the app and installers the same release is the semver `2026.12.1`.

Repository secrets used by the workflow:

| Secret | Contents |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Signs desktop updates |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` | Signs the APK (PKCS12, alias `ciraflix`) |
| `TMDB_READ_TOKEN` | The TMDB token built into releases |

**Back the signing keys up.** Installed apps only accept updates signed with them.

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
