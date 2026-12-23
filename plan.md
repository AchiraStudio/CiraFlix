# CiraFlix implementation plan

Last updated: 2026-12-23

## Status

| Milestone | State |
| --- | --- |
| M1 Foundation | Done on Windows. Android project not generated yet (see [Android](#android)). |
| Releases and auto-update (added before M2) | Built. See [Releases](#releases-and-auto-update). |
| M2 Streaming providers | Done on Windows. Neither player has been tried on Android. |
| M3 TMDB and discovery | Not started |
| M4 Playback | Not started |
| M5 Personalization | Not started |
| M6 Polish | Not started |

## Audit (2026-12-23)

**Repository:** started with only `cinelite.md`, `vidrift.md` and `.ui-reference/`. No code, no git.

**UI references:** six images. What we take from them is recorded in [DESIGN.md](DESIGN.md).

**Toolchain:** Node 26, npm 11, Rust 1.100 (MSVC), Visual Studio 2022, WebView2. No JDK and no Android SDK.

## Source analysis

The most important finding: **both sources are embeddable web players, not APIs.** Neither document offers a catalogue, search, metadata, images or stream URLs. Therefore:

- TMDB supplies everything except video.
- A "provider" builds an iframe URL from a TMDB id and translates `postMessage` traffic.
- CiraFlix does not decode video. Formats and codecs are up to each embed page and the system WebView (both pages ship hls.js, so HLS is likely).
- We do not extract stream URLs from either site. Neither documents that, so it is not a supported capability.

### Capability matrix (from the docs)

| Capability | VidRift | CineLite |
| --- | --- | --- |
| Movie / TV by TMDB id | yes | yes |
| Anime by AniList id | yes | yes |
| Resume position | `vidrift:resume` message | `t=` URL option, or its own saved position |
| Progress events | every 5 s | about every 3.5 s |
| Play / pause from our UI | yes | only with `ui=channel` |
| Seek, volume, speed | yes (skip, resume, set) | no |
| Quality | list and select | starting preference only |
| Subtitles and audio from our UI | yes | no (inside its player) |
| Preferred subtitle language | `sub=` | no |
| Next episode | built in, or driven by us | episode list inside its player |
| Skip intro | `autoskip=1` | not documented |
| Hide its controls | `hide=` list | no |

Consequence: a fully custom CiraFlix player is possible with VidRift. With CineLite, its own controls must stay, with our chrome limited to back, title and episode. The player screen must never offer a control the active source cannot perform.

### Live test on Windows (2026-12-23)

- Both players load from `tauri.localhost`, play, and report progress.
- **Both open ad pop-ups on click.** VidRift probes with `window.open` on the first click and stops playing if it gets nothing back, which is Tauri's default. The app therefore allows web pop-ups. They open as bare windows with no bridge to the app. Blocking them, or faking the probe, would mean working around how the source is paid for.
- **Player frames can see Tauri's bridge but cannot use it.** From inside each frame, the app's commands and the window commands were refused.
- CineLite tries several servers and took up to about a minute to start.
- Availability differs per title: VidRift had no copy of Big Buck Bunny, Night of the Living Dead, Metropolis or Nosferatu.

### Constraints and risks

| Risk | Detail | When to resolve |
| --- | --- | --- |
| Android playback | Untested. Android WebView handles `window.open` differently: a pop-up may load over the player or the app, and VidRift's probe may fail. The navigation guard is desktop only. | Before calling Android supported |
| Ads | Pop-up ads come from third-party ad networks and can be unsavoury. CineLite honours `ads=0` only for its own sites and `localhost`; it is not spoofed. | Accepted: the price of these sources |
| No sandbox | VidRift refuses to play inside a sandboxed iframe, so ad scripts cannot be restricted that way. | Accepted |
| IPC exposure on Android | Tauri cannot tell iframe requests from the window's own on Android, so a frame there may be able to call app commands, including removing or replacing the saved TMDB token. No command returns it. | M4, test from inside a frame on a device |
| Health checks | "Reachable" means the server answers, not that a title will play. | Accepted |
| Legal and distribution | Neither document states that the sources are licensed. Distributing the app could carry copyright liability, and Google Play would likely reject it. | Owner's decision |

### Spec items that need adjusting

- **Trending searches:** TMDB has no such endpoint. Show trending titles instead.
- **Recently Added:** TMDB has no "added to source" feed, and neither source lists its catalogue. Use recent release date, labelled as such.
- **TMDB key:** each install needs its own (free) TMDB API read token, entered in Settings. Anything built into a public installer can be extracted, encrypted or not, so none is. CineLite's script bundle contains a key; it is not ours and will not be used. TMDB also requires attribution in the About screen.

## Architecture

```
src/
  app/          routes and destinations                 (M1)
  components/   ui/ primitives, navigation/             (M1)
  features/     one folder per screen                   (M1)
  settings/     schema, store, appearance               (M1)
  platform/     the only code that talks to Tauri       (M1)
  stores/ hooks/                                        (M1)
  providers/    vidrift, cinelite, registry             (M2)
  features/player/  the player screen                   (M2, grows in M4)
  metadata/     TMDB client and query hooks             (M3)
  database/ recommendations/                            (M5)
src-tauri/      commands, window guards, token vault, TMDB; later SQLite
```

Folders are created when they get real code.

### Provider interface

`src/providers/types.ts`: a provider builds the embed address for a title and turns the page's messages into `progress`, `unplayable` or `exit`. A message is accepted only from the player's own frame and origin. Controls (play, pause, seek) join the interface in M4, for the source that supports them.

To add a source: implement `Provider`, list it in `providers/index.ts` and add its origin to `frame-src` and `connect-src`. A test fails if the CSP is missing one.

### Decisions

- **react-router** for navigation. Its history integration is what makes Android's back button work. Tabs replace each other, so back goes tab, then Home, then exit.
- **Settings in `localStorage`** for now, with per-field validation. They move to SQLite in M5.
- **Libraries are added when used.** TanStack Query arrives in M3, SQLite in M5.
- **TMDB requests go through Rust**, so the token never reaches the web layer and caching lives in one place.
- **The token is kept by the OS:** Windows Credential Manager, or AES-GCM under an Android Keystore key.
- **Source status is checked from the webview**, the same network path the player uses.
- **CSP is closed** except for the two player origins. Image hosts are added in M3.

## Milestones

### M1 Foundation (done)

- [x] Tauri 2 + Rust + React + TypeScript + Vite + Tailwind
- [x] Windows build and NSIS installer
- [x] Light, dark and system themes; accent, glass strength and motion settings
- [x] Shared components, error boundary, toasts
- [x] Floating navigation: auto-hide, mouse / swipe / keyboard reveal, pin option
- [x] Back navigation, `Ctrl+1..5` shortcuts
- [x] Type check, lint, 13 frontend tests, 3 Rust tests, Clippy
- [ ] Android: run `scripts/setup-android.ps1`, then build and test on a device

### M2 Providers (done on Windows)

- [x] Live-test both embeds inside the app
- [x] Provider interface, VidRift and CineLite implementations, unit tests for URLs and event parsing
- [x] Settings: default source, server status, check again, test playback
- [x] Player screen: switch source, reload, messages for "no copy" and "nothing has played"
- [x] TMDB token entry, verification and secure storage (brought forward from M3)
- [ ] Try both players on a real Android device

### M3 TMDB and discovery

- [ ] Rust TMDB client, caching, pagination; API notes are in the local `tmdb.md`
- [ ] Home hero and rows, Discover with TMDB filters, Search, details, seasons, people

### M4 Playback

- [ ] Resume, next episode, VidRift controls, fullscreen, offline state
- [ ] Offer the other source when a title has no copy
- [ ] Android pop-up and IPC hardening

### M5 Personalization

- [ ] SQLite with migrations: watchlist, favourites, history, progress, collections
- [ ] Local recommendations, controls to clear them

### M6 Polish

- [ ] Android performance, virtualized lists, accessibility and consistency audit

## Releases and auto-update

- [x] GitHub Actions release on push to `main`, `yyyy-mm-revision` versions
- [x] Desktop: Tauri updater, signed, silent NSIS install
- [x] Android: local plugin `src-tauri/plugins/android-bridge` using PackageInstaller
- [x] Compact update dialog, checks on launch and every 30 minutes of use
- [x] Custom title bar on desktop
- [x] The player sets `watching`, so the dialog waits until you leave it
- [x] Windows update tested end to end (local 0.1.0 to published 2026-12-1: silent install, reopened)
- [ ] Test install and update on a real Android device

Decisions: the update commands take no arguments, and the Android release URL is fixed in native code, so a third-party frame cannot redirect an install. Windows snap-layout hover on the maximize button is not available with a custom title bar.

## Android

CI builds and signs the APK; it has not been run on a device. `scripts/setup-android.ps1` installs the toolchain and runs `tauri android init`. It is only needed for local Android development, and needs Windows Developer Mode and acceptance of Google's SDK licenses.

To check on a real device: safe-area insets (`env()` support varies between Android WebViews), swipe reveal against gesture navigation, the back button, and blur performance.
