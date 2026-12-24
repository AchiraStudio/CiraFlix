# CiraFlix implementation plan

Last updated: 2026-12-24

## Status

| Milestone | State |
| --- | --- |
| M1 Foundation | Done on Windows. Android project not generated yet (see [Android](#android)). |
| Releases and auto-update (added before M2) | Built. See [Releases](#releases-and-auto-update). |
| M2 Streaming providers | Done on Windows. Neither player has been tried on Android. |
| M3 TMDB and discovery | Done on Windows |
| M4 Playback | Done on Windows. Android parts are built but untested on a device. |
| M5 Personalization | Done on Windows. Untested on an Android device. |
| M6 Polish (and a pass over M1 to M5) | Done on Windows. Android parts are untested on a device. |
| M7 Accounts and sync, M8 Smart library | See [future-plans.md](future-plans.md). M8 is done on Windows; M7 is partly complete. |

## Audit (2026-12-23)

**Repository:** started with only `cinelite.md`, `vidrift.md` and `.ui-reference/`. No code, no git.

**UI references:** six images, kept outside git. What we take from them is recorded in [DESIGN.md](DESIGN.md).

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
- **Both open ad pop-ups on click** and load ad scripts from changing domains. VidRift probes with `window.open` on the first click and stops playing if it gets nothing back.
- **Player frames can see Tauri's bridge but cannot use it.** From inside each frame, the app's commands and the window commands were refused.
- CineLite tries several servers and took up to about a minute to start.
- Availability differs per title: VidRift had no copy of Big Buck Bunny, Night of the Living Dead, Metropolis or Nosferatu.

### Constraints and risks

| Risk | Detail | When to resolve |
| --- | --- | --- |
| Android playback | Untested on a device. `PlayerWebChromeClient.kt` answers player pop-ups with a window that loads nothing (without one VidRift says "Remove sandboxing to enable playback") and gives video real full screen. The navigation guard there also has to let the player frames through. | Before calling Android supported |
| Ads | Blocked by default (owner's decision): `adblock.js` gives players a dead window and limits their scripts, and native code refuses new windows. It is how these sources are paid for, so they may change their checks to defeat it; the Settings switch is the fallback. | Retest when a source changes |
| No sandbox | VidRift refuses to play inside a sandboxed iframe, so the ad blocker works from inside the frame instead. | Accepted |
| IPC exposure on Android | Current WebViews report the sender's origin, so Tauri refuses frames. Very old ones do not, and there a frame may be able to call app commands, including the ones that read and erase the library or delete a signed-in account. No command returns a token. | Test from inside a frame on a device |
| Health checks | "Reachable" means the server answers, not that a title will play. | Accepted |
| Legal and distribution | Neither document states that the sources are licensed. Distributing the app could carry copyright liability, and Google Play would likely reject it. | Owner's decision |

### Spec items that need adjusting

- **Trending searches:** TMDB has no such endpoint. Show trending titles instead.
- **Recently Added:** TMDB has no "added to source" feed, and neither source lists its catalogue. Use recent release date, labelled as such.
- **TMDB key:** the app ships with the project's read token so nobody has to set one up (owner's decision). It comes from the `TMDB_READ_TOKEN` repository secret at build time, is never in the source, and is scrambled in the binary. That is obfuscation: a determined person can still recover it. The fix is a small proxy server that holds the key, so it never ships. A user can use their own token instead. CineLite's script bundle contains a key; it is not ours and is not used. TMDB requires attribution, shown in About.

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
  metadata/     TMDB types, shaping and query hooks     (M3)
  playback/     watch progress and episode order        (M4)
  library/      saved titles, history, recommendations  (M5)
  account/      sign-in state and sync scheduling       (M7)
src-tauri/      commands, window guards, token vault, TMDB, SQLite, account and sync
supabase/       database migration and server function  (M7)
```

Folders are created when they get real code.

### Provider interface

`src/providers/types.ts`: a provider builds the embed address for a title, lists the messages to send once the page loads, turns the page's messages into player events, and, if it can be driven from outside, offers controls. A message is accepted only from the player's own frame and origin.

To add a source: implement `Provider`, list it in `providers/index.ts` and add its origin to `frame-src` and `connect-src`. A test fails if the CSP is missing one.

### Decisions

- **react-router** for navigation. Its history integration is what makes Android's back button work. Tabs replace each other, so back goes tab, then Home, then exit.
- **The library is SQLite, on the native side.** The web layer sends typed changes (`library_apply`), never SQL, and keeps an in-memory copy it updates at once; saves run one at a time. A batch is one transaction. Progress from before M5 is moved over on first launch.
- **Migrations** are a numbered list in `src-tauri/src/library.rs`, tracked with `PRAGMA user_version`. Only ever add to the list. An app older than its database refuses to open it rather than damage it.
- **Settings and search history stay in `localStorage`**, validated on load. The theme has to be read before the first paint, and neither needs queries.
- **TMDB requests go through Rust**, which holds the token and only forwards a fixed set of read paths. TanStack Query caches the answers in the web layer.
- **A user's own token is kept by the OS:** Windows Credential Manager, or AES-GCM under an Android Keystore key.
- **Source status is checked from the webview**, the same network path the player uses.
- **CSP is closed** except for the two players, TMDB images and YouTube trailers.
- **Accounts are handled natively** (`src-tauri/src/account.rs`), so tokens never reach the web layer. SQLite stays the source the app reads; changes are queued in an outbox and exchanged in batches, and the server keeps the later change.
- **Every control does something.** A row or button appears only when there is something behind it.
- **Android back closes what is open over a screen** (dialog, menu, dropdown, episode panel, update card). The listener is registered only while something is open, so the system keeps its own back behaviour otherwise (`src/platform/back.ts`).
- **Long lists use `content-visibility`**, not a windowing library: off-screen cards and credits are not drawn.

### Recommendations

Worked out on the device (`src/library/recommend.ts`); TMDB holds no profile of the viewer. Up to eight recent titles act as seeds, weighted by what was done with them (favorite, watched, watching, watchlist, only viewed) and fading over about two months. Candidates come from each seed's TMDB recommendations and similar titles, then are ranked by how often they recur and how well their genres and era match. Favorite actors and directors are those appearing in two or more seeds. "Not interested" and already known titles are left out. Resetting the profile ignores activity from before that moment.

Marking an episode watched keeps the viewer's place: something part watched stays at the front of Continue Watching, otherwise the following episode is queued. Unmarking forgets that episode only.

### Player controls

The player screen offers only what the active source can do. With VidRift: play/pause and seek from the keyboard (after one click inside the player), audio track, resume, next episode with its countdown. With CineLite: resume and progress; its own controls do the rest. Timeline, volume, speed, subtitles and picture-in-picture are the players' own controls.

## Milestones

### M1 Foundation (done)

- [x] Tauri 2 + Rust + React + TypeScript + Vite + Tailwind
- [x] Windows build and NSIS installer
- [x] Light, dark and system themes; accent, glass strength and motion settings
- [x] Shared components, error boundary, toasts
- [x] Floating navigation: auto-hide, mouse / swipe / keyboard reveal, pin option
- [x] Back navigation, `Ctrl+1..6` shortcuts
- [ ] Android: run `scripts/setup-android.ps1`, then build and test on a device

### M2 Providers (done on Windows)

- [x] Live-test both embeds inside the app
- [x] Provider interface, VidRift and CineLite implementations
- [x] Settings: default source, server status, check again, test playback
- [x] TMDB token verification and secure storage
- [ ] Try both players on a real Android device

### M3 TMDB and discovery (done)

- [x] Rust TMDB client with a built-in token; API notes are in the local `tmdb.md`
- [x] Home: rotating hero, Continue watching, trending, popular, top rated, new, upcoming, genre and people rows
- [x] Discover: views and filters kept in the address, infinite grid
- [x] Search: films, series and people, recent searches, trending
- [x] Title pages with seasons, episodes, cast, crew, trailer, recommendations; person pages with filmography
- [x] Themed dropdowns, right-click menu, tooltips, dialogs, scrollbars and form elements

### M4 Playback (done on Windows)

- [x] Resume and progress for both sources, Continue watching
- [x] Next and previous episode, episode panel, automatic next episode
- [x] Full screen, keyboard shortcuts, offline notice, offer of the other source
- [x] Playback settings: quality, subtitles, audio, autoplay, auto next, resume, skip intro
- [x] Android pop-up window and video full screen (built by CI, untested on a device)
- [x] Ad blocker for both players, with a switch (Windows tested; Android untested on a device)

### M5 Personalization (done on Windows)

- [x] SQLite with migrations: watchlist, favorites, watched, history, progress, collections
- [x] Library screen with filtering and sorting; add from title pages, cards and the right-click menu
- [x] Local recommendation rows on Home, with "Not interested"
- [x] Settings: recommendations switch, clear history, reset profile, storage and cache
- [x] Mark single episodes watched or not watched from the title page
- [x] Finishing an episode no longer wipes the place already reached in the next one
- [x] A library that cannot be opened says so, instead of looking empty
- [ ] Try the library on a real Android device

### M6 Polish (done on Windows)

- [x] Entrance motion for dialogs, menus, dropdowns and the episode panel; bottom sheets on phones
- [x] Player: loading cover with the title's artwork
- [x] Android back closes overlays
- [x] Home banner turns with a sideways swipe
- [x] Phone title pages show episode descriptions
- [x] Fewer re-renders as grid pages arrive; off-screen cards and credits are not drawn
- [x] Keyboard focus ring on cards stays visible; larger banner dots
- [x] Search: year filter for films and series
- [x] Discover: series lists are labelled "On the air" and "Airing today"
- [ ] Android: performance, safe areas, gestures and back button on a real device
- [ ] Screen reader pass

How it was checked (2026-12-24): unit tests, type check, lint, `cargo test`, `clippy`; the frontend driven in headless Edge at desktop and phone sizes, both themes, with a stand-in for the native side and sample data; a debug build of the desktop app for the database changes and the content security policy. The players were stubbed, so nothing here retests live playback.

Known limits:

- The player's own header does not hide during playback: the source's iframe takes the pointer, so there would be no way to bring it back. Full screen hides it.
- TMDB search has no sorting and no filter beyond year. Discover has both.
- "Recommended collections": TMDB offers no such list.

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
