# CiraFlix implementation plan

Last updated: 2026-12-23

## Status

| Milestone | State |
| --- | --- |
| M1 Foundation | Done on Windows. Android project not generated yet (see [Android](#android)). |
| Releases and auto-update (added before M2) | Built. See [Releases](#releases-and-auto-update). |
| M2 Streaming providers | Not started |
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

### Capability matrix (from the docs, not yet tested live)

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

Consequence: a fully custom CiraFlix player is possible with VidRift. With CineLite, its own controls must stay, with our chrome limited to back, title and episode. The UI will read capability flags and never offer a control the active source cannot perform.

### Constraints and risks

| Risk | Detail | When to resolve |
| --- | --- | --- |
| Embedding from the app origin | The app runs at `tauri.localhost`. VidRift says it checks the embedding page on some visits; CineLite loads Cloudflare Turnstile. Either could refuse or degrade. | Live test first thing in M2 |
| Ads | CineLite loads a Monetag pop-under script. `ads=0` is honoured only for CineLite parents and `localhost`, so a dev build may look clean while release does not. VidRift states "a single ad". | M4: decide pop-up handling |
| No sandbox | VidRift refuses to play inside a sandboxed iframe, so ad scripts cannot be restricted that way. The Rust navigation guard stops top-level redirects on desktop only. | M4 |
| IPC exposure on Android | Tauri cannot tell iframe requests from the window's own on Android. Keep native commands minimal and harmless, and test from inside a provider frame. | M4, before any command writes data |
| Health checks | Fetching a VidRift `/embed/*` URL by script returns 403, so status checks must use the site root, from Rust (no CORS). A reachable site does not prove a title will play. | M2 |
| Legal and distribution | Neither document states that the sources are licensed. Distributing the app could carry copyright liability, and Google Play would likely reject it. | Owner's decision |

### Spec items that need adjusting

- **Trending searches:** TMDB has no such endpoint. Show trending titles instead.
- **Recently Added:** TMDB has no "added to source" feed, and neither source lists its catalogue. Use recent release date, labelled as such.
- **TMDB key:** you need your own (free) TMDB API read token. CineLite's script bundle contains a key; it is not ours and will not be used. TMDB also requires attribution in the About screen.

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
  metadata/     TMDB client and query hooks             (M3)
  playback/     player screen, controls                 (M4)
  database/ recommendations/                            (M5)
src-tauri/      commands, navigation guard; later health checks, TMDB, SQLite
```

Folders are created when they get real code.

### Provider interface (planned for M2)

```ts
interface Provider {
  id: 'vidrift' | 'cinelite'
  name: string
  origin: string
  capabilities: ReadonlySet<Capability>
  playback(request: PlayRequest): { kind: 'iframe'; src: string }
  parseEvent(event: MessageEvent): PlayerEvent | null   // checks origin
  command(command: PlayerCommand): unknown | null       // null = unsupported
}
```

Resolution (`playback`) is separate from rendering, so a future source that returns a direct stream adds a new `kind`, not a new UI.

### Decisions

- **react-router** for navigation. Its history integration is what makes Android's back button work. Tabs replace each other, so back goes tab, then Home, then exit.
- **Settings in `localStorage`** for now, with per-field validation. They move to SQLite in M5.
- **Libraries are added when used.** TanStack Query arrives in M3, SQLite in M5.
- **TMDB requests will go through Rust** (M3), so caching and retries live in one place.
- **CSP is closed.** `frame-src` for the two players is added in M4, image hosts in M3.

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

### M2 Providers

- [ ] Live-test both embeds inside the app (the go / no-go for everything else)
- [ ] Provider interface, VidRift and CineLite implementations, unit tests for URLs and event parsing
- [ ] Settings: active source, status, refresh, retry, clear errors

### M3 TMDB and discovery

- [ ] Token entry, Rust TMDB client, caching, pagination
- [ ] Home hero and rows, Discover with TMDB filters, Search, details, seasons, people

### M4 Playback

- [ ] Player screen driven by capability flags, resume, next episode, error and offline states
- [ ] Pop-up and IPC hardening

### M5 Personalization

- [ ] SQLite with migrations: watchlist, favourites, history, progress, collections
- [ ] Local recommendations, controls to clear them

### M6 Polish

- [ ] Android performance, virtualized lists, accessibility and consistency audit

## Releases and auto-update

- [x] GitHub Actions release on push to `main`, `yyyy-mm-revision` versions
- [x] Desktop: Tauri updater, signed, silent NSIS install
- [x] Android: local plugin `src-tauri/plugins/apk-installer` using PackageInstaller
- [x] Compact update dialog, checks on launch and every 30 minutes of use
- [x] Custom title bar on desktop
- [ ] The player must set `watching` in `src/stores/session.ts` (M4), or the dialog could appear during playback
- [x] Windows update tested end to end (local 0.1.0 to published 2026-12-1: silent install, reopened)
- [ ] Test install and update on a real Android device

Decisions: the update commands take no arguments, and the Android release URL is fixed in native code, so a third-party frame cannot redirect an install. Windows snap-layout hover on the maximize button is not available with a custom title bar.

## Android

CI builds and signs the APK; it has not been run on a device. `scripts/setup-android.ps1` installs the toolchain and runs `tauri android init`. It is only needed for local Android development, and needs Windows Developer Mode and acceptance of Google's SDK licenses.

To check on a real device: safe-area insets (`env()` support varies between Android WebViews), swipe reveal against gesture navigation, the back button, and blur performance.
