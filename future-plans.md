# CiraFlix — Future Plans & Product Roadmap

> **Status:** Proposed roadmap  
> **Scope:** Post-M6 development  
> **Product direction:** Build CiraFlix into a personal entertainment ecosystem—not just a movie and TV streaming interface.

This document captures the proposed roadmap beyond the current M1–M6 implementation milestones. It is a planning document, not a commitment that every feature will ship. Priorities should be revisited as provider capabilities, platform requirements, and user feedback become clearer.

---

## 1. Product vision

CiraFlix should help users discover, organize, and keep track of the movies and series they care about. Their library, viewing progress, preferences, and recommendations should feel like one coherent experience across Windows and Android.

The product should be:

- **Personal:** A useful library built around each user's tastes and viewing habits.
- **Portable:** Optional account-based sync across devices, without making an account mandatory.
- **Reliable:** Playback and recovery behavior should be predictable, with clear communication when a streaming provider cannot perform an action.
- **Private and secure:** User data should be protected, exportable, and deletable.
- **Discoverable:** Help users find something worth watching through search, filters, recommendations, and curated collections.
- **Platform-aware:** Windows and Android should share product behavior while respecting their different navigation, storage, playback, and authentication conventions.

### Product principles

1. **Guest mode remains available.** Users should be able to use the core app without creating an account.
2. **Local-first, cloud-optional.** SQLite remains the responsive local data store. Cloud sync is an additional capability, not a prerequisite for using the app.
3. **Provider capabilities must be explicit.** VidRift and CineLite do not expose identical player controls. The app must not promise controls that the active provider cannot support.
4. **No secrets in the client.** OAuth client secrets, database service-role keys, and other privileged credentials must never be embedded in desktop or Android binaries.
5. **Privacy by design.** Collect only the data needed for a feature, explain what syncs, and provide export and account deletion.
6. **Ship in testable increments.** Each milestone should have acceptance criteria and platform-specific validation.

---

## 2. Current project baseline

The existing project plan identifies these milestones:

| Milestone | Area | Current status |
|---|---|---|
| M1 | Foundation and app architecture | Completed |
| M2 | Streaming provider integration | Completed on Windows |
| M3 | TMDB metadata and discovery | Completed |
| M4 | Playback experience | Completed on Windows |
| M5 | Personalization | Completed on Windows |
| M6 | Polish and release readiness | Completed on Windows |
| M7 | Accounts and cloud sync | Partly complete (2026-12-24): accounts and sync work on Windows |
| M8 | Smart library | Completed on Windows (2026-12-24) |

Android builds in CI but no part of it has been run on a device. Details are in [plan.md](plan.md).

A Supabase project holds accounts and synced libraries. Its schema is in `supabase/migrations/` and its one server function in `supabase/functions/`.

### Known validation gaps

Before expanding the product substantially:

- Test playback on physical Android devices.
- Test Android update installation and signing-key verification on real devices.
- Validate Android deep links, app lifecycle behavior, orientation changes, and returning from external authentication.
- Test provider failures, buffering, subtitle behavior, and playback recovery on both platforms.
- Confirm the app's distribution model and streaming-source integrations are compatible with applicable law, platform policies, and provider terms.

The repository README notes that VidRift and CineLite are third-party, ad-supported sources and do not state that their content is licensed. This is a material product and distribution risk. Do not assume that integrating a source makes its content authorized. Review the relevant terms and obtain appropriate legal guidance before public distribution, especially through app stores.

---

## 3. Proposed roadmap overview

| Milestone | Theme | Priority | Main outcome |
|---|---|---:|---|
| M7 | Accounts and Cloud Sync | High | Optional identity, profiles, and secure cross-device sync |
| M8 | Smart Library | High | Complete watchlist, history, collections, and progress tracking |
| M9 | Discovery 2.0 | Medium | Better filters, mood discovery, franchises, and watch orders |
| M10 | Personal Insights | Medium | Viewing statistics and yearly recap |
| M11 | Social Features | Medium | Shared lists, invitations, and collaborative voting |
| M12 | AI Discovery | Medium | Natural-language discovery and smarter recommendations |
| M13 | Integrations and Ecosystem | Later | Trakt and other user-authorized integrations |
| M14 | Playback and Reliability 2.0 | Ongoing | More robust playback UX within provider limitations |

The order can change. In particular, M8 can be developed locally before M7 cloud sync, and M14 reliability work should continue throughout the roadmap.

---

# M7 — Accounts, Profiles & Cloud Sync

**Priority:** High  
**Goal:** Let users securely access their personal CiraFlix data across Windows and Android while preserving guest mode.

**Status: partly complete, 2026-12-24.** Accounts and sync work on Windows. Nothing here has run on Android.

Done:

- Optional accounts with email and password, or Google or GitHub (Windows). Guests are unaffected. Both have been tried in the desktop app; the same email address opens the same account.
- Sync of saved titles, marks, progress, history, collections and their order, ratings, notes, hidden titles, and playback and recommendation preferences. Appearance stays on each device.
- Local-first: changes are queued while offline and sent later. The later change wins, and deletions are kept as markers so they do not come back.
- A device that already has a library asks whether to add it to the account or replace it.
- Row Level Security on one table of records (instead of the tables suggested in 7.5). Only the refresh token is stored, in the system's credential vault, and tokens never reach the web layer.
- Sign out (this device, the others, or all), with or without removing the library; change password; delete the account; export the library to Downloads (desktop).
- A list of signed-in devices with sign-out for each. It takes effect on the device's next request, not when its access token expires.
- A storage limit per account: 100,000 records or 25 MB.
- A privacy page (`docs/privacy.html`) and, in the app, what an account stores.
- A Profile tab: name and picture, what follows you, signed-in devices and security. Guests sign in there, and the choice about an existing library is made there. On Windows the sign-in tab closes itself when the browser allows it, and CiraFlix comes back to the front.

Checked: 43 isolation, session and limit tests against the real project, two devices syncing through the real service, and sign-up, sync, restart, export and deletion in the desktop app.

Open, before this milestone can be called complete:

- **Google and GitHub on Android:** built, with the same loopback redirect as Windows and a `ciraflix://return` link back to the app. Not yet confirmed on a device.
- **Email verification and password reset:** both need an SMTP service. Until then addresses are not verified and a forgotten password cannot be recovered.
- **Android:** not yet compiled or run with these changes.
- **Not built:** profiles (whether one account has several is still an open decision), and anything that limits how many accounts are created beyond Supabase's own rate limits.

## 7.1 Authentication

Support:

- Guest mode with no sign-in requirement.
- Email-based sign-in and account creation.
- Email verification.
- Password reset or passwordless email link, depending on the selected auth provider.
- Google sign-in.
- GitHub sign-in.
- Sign out from the current device.
- View and revoke other active sessions.
- Account deletion.

Google and GitHub authentication should use OAuth Authorization Code with PKCE. Native authentication should open the system browser and return to the app through verified deep links or platform-appropriate callback handling. Do not collect a user's Google or GitHub password inside CiraFlix.

## 7.2 Recommended backend direction

Evaluate **Supabase** as the initial backend:

- Supabase Auth for identity and OAuth providers.
- PostgreSQL for cloud user data.
- Row Level Security (RLS) for user-owned records.
- Server-side functions only where privileged operations are required.
- Database migrations checked into the repository.

Supabase is a proposed choice, not a hard dependency. Compare operational cost, data residency, Android/desktop SDK support, backup strategy, and long-term portability before committing.

**Never ship the Supabase service-role key or any privileged backend secret in the app.** The client should use only public project configuration and user-scoped authentication. Enforce ownership and authorization on the server, not only in React or Rust client code.

## 7.3 Data to synchronize

Initial sync scope:

- Watchlist entries.
- Favorites.
- Watched movies and episodes.
- Episode and movie playback progress.
- Continue Watching state.
- Custom collections and collection ordering.
- User preferences.
- Recommendation preferences and hidden titles.

Optional later sync:

- Search history.
- Personal notes and ratings.
- Viewing statistics snapshots.
- Per-title preferred streaming source, where appropriate.

Avoid syncing sensitive or unnecessary device information. Document exactly what is stored remotely.

## 7.4 Local-first synchronization

Keep SQLite as the local source for fast UI access.

Expected behavior:

1. The app reads and writes local data immediately.
2. Local changes are recorded in a sync queue.
3. When connectivity is available, queued changes are uploaded.
4. Remote changes are downloaded and merged.
5. Sync state is visible to the user when useful.
6. If sync fails, local data remains usable and the app retries safely.

Design sync operations to be idempotent. Use stable record IDs, timestamps or version counters, tombstones for deletions, and explicit conflict rules. Do not rely on device clocks alone to determine the winner of every conflict.

### Conflict policy proposal

- Watch progress: use the most recently updated valid progress, with safeguards against replacing a nearly completed position with an old value.
- Watchlist and favorites: merge additions and removals using per-record state/version information.
- Collections: synchronize collection metadata and item ordering with explicit conflict handling.
- Preferences: latest confirmed update wins, with the option to surface conflicts for important settings.
- Deletions: propagate tombstones so deleted records do not reappear on another device.

## 7.5 Suggested initial data model

All user-owned tables must enforce ownership through server-side RLS policies.

| Table | Purpose |
|---|---|
| `profiles` | Public app profile and account preferences |
| `devices` | User-authorized device/session metadata |
| `watchlist` | Saved movies and series |
| `watch_history` | Completed or watched items |
| `watch_progress` | Movie and episode progress |
| `favorites` | Favorite titles and people |
| `collections` | User-created collections |
| `collection_items` | Titles and ordering within collections |
| `user_preferences` | Syncable app and discovery preferences |
| `hidden_titles` | Titles excluded from recommendations |

Use TMDB IDs plus media type as external metadata identifiers, but keep CiraFlix's own stable IDs for local and cloud records. Plan for deleted or changed TMDB metadata.

## 7.6 Security and privacy requirements

- OAuth Authorization Code + PKCE.
- System-browser authentication for native apps.
- Secure refresh-token storage using Windows Credential Manager and Android Keystore-backed storage where supported.
- Short-lived access tokens and refresh-token rotation.
- Server-enforced RLS for every user-owned table.
- Server-side validation of record ownership.
- Rate limiting and abuse protection.
- Session revocation and sign out from all devices.
- Account deletion and personal-data export.
- No privileged API keys or OAuth client secrets in the application bundle.
- Clear privacy policy and data-retention documentation.
- Safe handling of deep-link callback parameters and authentication codes.

## 7.7 Guest-to-account migration

A guest should be able to create or sign into an account and choose to merge local data.

Migration must:

- Preserve local data if the network fails.
- Detect duplicates.
- Avoid overwriting newer cloud data without a defined rule.
- Explain what will be merged.
- Be retryable without duplicating records.

### M7 acceptance criteria

- Guest mode still works without an account.
- Email, Google, and GitHub sign-in work on supported platforms.
- Authentication uses PKCE and a system-browser flow where applicable.
- Tokens are stored using platform-secure storage.
- RLS prevents one user from reading or changing another user's records.
- Watchlist and progress sync between at least one Windows and one Android test device.
- Offline edits sync after reconnection.
- Sign-out, session revocation, export, and account deletion are tested.
- Guest data can be migrated without data loss.

---

# M8 — Smart Library

**Priority:** High  
**Goal:** Turn the Library into a complete personal media organizer.

**Status: completed on Windows, 2026-12-24.** Not yet run on an Android device.

- Filters by title, type, status (unwatched, in progress, completed), genre and release year; sorting by date added, title, year, TMDB rating, your rating and runtime.
- Collections with a description, your own order, duplication and archiving. The first three titles in your order are the cover.
- History by title, or every film and episode by day, with removal of one entry and correction of a playback position.
- Private rating (1 to 10) and note per title, with a spoiler flag.

Limits, on purpose:

- History keeps one line per film or episode (the last time it was played), not one per viewing. A full viewing log belongs with M10's statistics.
- A series shows as completed only when you mark it watched; finishing its last episode does not do that yet.
- There is no separate poster upload for a collection: the order decides the cover.
- Titles saved before this milestone have no genre or runtime until the Library looks them up, 40 per visit.

## Features

### Watchlist and favorites

- Add and remove movies and series.
- Separate watchlist and favorites.
- Sort by date added, release date, title, rating, and runtime.
- Filter by movie, series, genre, release year, and status.
- Show whether a title is unwatched, in progress, or completed.

### Custom collections

- Create collections with a title, description, poster, and custom ordering.
- Add movies and series to multiple collections.
- Reorder collection items.
- Duplicate, rename, archive, and delete collections.
- Optional collection visibility and sharing controls in a later social milestone.

Example collections:

- Weekend Watchlist
- Mind-Bending Movies
- Favorite Sci-Fi
- Films to Rewatch
- Currently Following

### Viewing history

- View watched movies and episodes chronologically.
- Mark titles or episodes as watched/unwatched.
- Correct inaccurate progress.
- Remove individual history entries.
- Show the last watched episode and season for series.

### Continue Watching

- Resume from saved progress.
- Remove a title from Continue Watching.
- Handle completed titles cleanly.
- Avoid showing stale or invalid progress.
- Retain episode context for series.

### Personal notes and ratings

- Private notes attached to a title.
- Personal rating separate from TMDB's rating.
- Optional spoiler warning for notes.
- Ability to edit and delete notes.

### M8 acceptance criteria

- All core library features work offline.
- Library data survives app restart and app updates.
- Progress and history remain consistent after marking titles watched/unwatched.
- Collections support stable ordering and duplicate prevention.
- If M7 is complete, changes sync correctly between devices.

---

# M9 — Discovery 2.0

**Priority:** Medium  
**Goal:** Make discovery more expressive and useful than basic trending and genre browsing.

**Already in the app:** Discover filters by genre, year, rating, language and type, sorted by TMDB and kept in the address; "Not interested" hides titles from recommendations, with one button to show them all again.

## Features

### Advanced filters

Combine filters such as:

- Genre and subgenre.
- Release year or date range.
- TMDB rating and vote count.
- Runtime range.
- Language and region.
- Movie or series.
- Streaming availability metadata, only where a reliable data source exists.
- Watched, unwatched, watchlisted, or hidden state.

Filters should be composable and restorable when navigating back from a title.

### Mood-based discovery

Offer curated mood entry points such as:

- Relaxing.
- Mind-bending.
- Emotional.
- Disturbing.
- Funny.
- Adventurous.
- Suspenseful.
- Thought-provoking.

Mood classifications should be transparent and editable where possible. Do not present subjective mood labels as objective TMDB facts.

### Franchise Explorer

- Show related movies, sequels, prequels, and spin-offs when metadata supports the relationship.
- Display franchise or collection groupings.
- Link to cast, crew, and related titles.
- Clearly distinguish confirmed metadata relationships from inferred groupings.

### Watch Order Guide

Offer available viewing orders:

- Release order.
- Chronological order.
- Custom order.
- Franchise or collection order when metadata supports it.

Explain that chronological order can be subjective or incomplete for some franchises.

### Actor and director exploration

- Expand person pages with filmography filters.
- Browse works by release date, popularity, and role.
- Jump from a title to its cast and crew.
- Explore related people and collaborations.

### Hidden titles

Allow users to hide titles they do not want to see in recommendations or discovery results. Provide a settings page to review and restore hidden titles.

### M9 acceptance criteria

- Filters can be combined and cleared predictably.
- Discovery state is retained during navigation.
- Mood labels are clearly presented as editorial or app-generated categories.
- Franchise and watch-order relationships have provenance and do not invent metadata.
- Hidden titles are excluded from personalized surfaces.

---

# M10 — Personal Insights

**Priority:** Medium  
**Goal:** Give users a useful, privacy-conscious overview of their viewing habits.

## Features

- Total movies watched.
- Total episodes watched.
- Estimated viewing time.
- Most-watched genres.
- Favorite actors and directors based on watched titles.
- Monthly and yearly activity.
- Most active viewing days or periods.
- Completed versus abandoned titles.
- Personal ratings overview.
- Yearly CiraFlix recap (“CiraFlix Wrapped”).

Statistics should be derived from the user's own history and clearly explain whether runtime is estimated or based on actual playback time. Do not imply that a title was fully watched merely because it was opened.

### Privacy

- Statistics remain private by default.
- No public profile or social sharing without explicit user action.
- Users can reset or delete their viewing history.
- If cloud sync is enabled, explain which statistics are computed locally and which are stored remotely.

### M10 acceptance criteria

- Statistics are reproducible from underlying history.
- Partial viewing is not counted as a completed title without a clear rule.
- Users can correct history and see statistics update.
- Recap data can be exported or shared only through an explicit action.

---

# M11 — Social Features

**Priority:** Medium  
**Goal:** Make it easier for users to decide what to watch together without compromising privacy.

## Features

### Shared collections

- Share a collection using a private invitation or link.
- Choose view-only or collaborative access.
- Revoke access.
- Show who added or removed an item where appropriate.

### Movie-night voting

- Create a movie-night session.
- Invite participants.
- Add candidate titles.
- Vote on a title.
- Apply filters such as runtime, genre, and content rating.

### Recommendations between friends

- Suggest a title to another user.
- Add a short note.
- Accept or dismiss a suggestion.
- Keep recommendations private unless explicitly shared.

### Watch Party — feasibility-dependent

A synchronized watch party may be explored only if the active streaming provider exposes reliable playback state and control APIs.

Potential capabilities:

- Shared room.
- Participant list.
- Host-controlled playback.
- Synchronized pause and seek.
- Text chat or reactions.

**Do not promise synchronized playback across VidRift and CineLite until their actual APIs and player controls have been verified.** A fallback could be a lightweight “watch together” room with a shared title, countdown, and chat, without claiming frame-accurate synchronization.

### M11 acceptance criteria

- Sharing is opt-in and revocable.
- Private collections remain private.
- Permissions are enforced server-side.
- Watch-party behavior is limited to verified provider capabilities.

---

# M12 — AI Discovery

**Priority:** Medium  
**Goal:** Let users describe what they want to watch naturally and receive explainable results.

## Natural-language search examples

- “Find a psychological thriller released after 2015, rated above 7, under two hours.”
- “I want a science-fiction movie that feels emotional but is not too slow.”
- “Show me highly rated mystery series with fewer than four seasons.”
- “Find something similar to this movie, but less violent.”

## Proposed behavior

1. Parse the user's request into structured filters and preferences.
2. Query available metadata sources.
3. Apply explicit constraints first.
4. Rank results using transparent relevance signals.
5. Explain briefly why each result matched.
6. Let users refine the search conversationally.

## Recommendation signals

Potential signals:

- Genres and keywords.
- Release era.
- Runtime.
- User ratings.
- Watch history.
- Favorites.
- Hidden titles.
- Similar titles and people.
- User-stated mood or intent.

Do not infer sensitive personal attributes. Do not send viewing history to an external AI service without clear disclosure and user consent. Provide a non-AI fallback for search and discovery.

### M12 acceptance criteria

- Parsed filters are visible and editable.
- Hard constraints are not silently ignored.
- Recommendations explain their matching signals.
- Users can disable AI features.
- Personal history is not sent to external services without explicit consent.

---

# M13 — Integrations and Ecosystem

**Priority:** Later  
**Goal:** Let users bring their existing media-tracking data into CiraFlix and take it elsewhere.

## Trakt integration

Potential capabilities:

- Import watch history.
- Import watchlists and ratings.
- Export supported CiraFlix activity.
- Optional ongoing synchronization.

Use official, user-authorized APIs and follow their current terms and rate limits. Avoid scraping or storing credentials directly.

## Additional integration ideas

- Calendar reminders for upcoming releases.
- Share a title or collection using native platform share sheets.
- Export library data as JSON or CSV.
- Import supported backup formats.
- Optional metadata-provider expansion if TMDB does not cover a needed use case.

### M13 acceptance criteria

- Users explicitly authorize each integration.
- Imported records are previewed before merge.
- Duplicate handling is deterministic.
- Users can disconnect an integration and understand what data remains.

---

# M14 — Playback and Reliability 2.0

**Priority:** Ongoing  
**Goal:** Improve the playback experience without pretending all providers expose the same capabilities.

**Already in the app:** a loading cover, a slow-start warning, an offline notice, one-tap switching to the other source, and controls that follow the active source. The capability matrix is in [plan.md](plan.md).

## Features to investigate

- Remember preferred provider per title, where a stable title mapping exists.
- Remember subtitle and audio preferences where supported.
- Customizable skip-intro and skip-credits intervals where supported.
- Clear loading, buffering, and error states.
- Better recovery after provider failure.
- Offer the alternate provider when the active provider fails.
- Better episode navigation and next-episode handling.
- More accurate playback progress reporting.
- Playback troubleshooting diagnostics that users can choose to share.

## Provider capability matrix

Maintain a capability matrix for VidRift and CineLite. For every player action, record whether it is:

- Fully supported.
- Partially supported.
- Unsupported.
- Platform-dependent.
- Not yet verified.

The UI should adapt to the active provider. Unsupported controls should be hidden or clearly disabled with an explanation—not displayed as if they work.

### M14 acceptance criteria

- Provider failures produce actionable error states.
- Switching providers does not corrupt local watch progress.
- Progress is saved only when a reliable position is available.
- Player controls reflect verified provider capabilities.
- Windows and Android playback behavior is tested separately.

---

## 4. Cross-platform experience

### Windows

- Desktop navigation optimized for mouse and keyboard.
- Hover interactions where useful.
- Window resizing and layout adaptation.
- Keyboard shortcuts for search, navigation, and playback where supported.
- Native share, file export, and secure credential storage.

### Android

- Touch-first navigation and gestures.
- System-browser OAuth with app-link/deep-link return.
- Android back-button behavior.
- Lifecycle-safe playback and progress saving.
- Secure token storage.
- Orientation and display cutout handling.
- Tested update flow and signing-key verification.

### Shared design system

- Maintain the frosted-glass visual identity.
- Light and dark themes.
- Consistent light-blue primary and orange accent colors.
- Accessible contrast and text sizing.
- Motion that respects reduced-motion preferences.
- Responsive layouts rather than simply scaling the desktop UI down.

---

## 5. Technical architecture direction

A possible high-level architecture:

```text
┌──────────────────────────────────────────────────────┐
│                  CiraFlix Client                      │
│                                                      │
│  React + TypeScript                                  │
│  Screens • Design System • Player UI • State         │
│                      │                               │
│  Rust + Tauri 2                                       │
│  Commands • Platform APIs • Secure Storage           │
│  SQLite • Sync Engine • Provider Adapters             │
└──────────────────────┬───────────────────────────────┘
                       │
          ┌────────────┴────────────┐
          │                         │
     Metadata Layer            Optional Cloud
       TMDB API                 Supabase Auth
                                PostgreSQL + RLS
                                Sync API
          │                         │
          └────────────┬────────────┘
                       │
              Streaming Providers
                 VidRift / CineLite
```

### Architectural recommendations

- Keep provider-specific code behind a provider adapter interface.
- Keep TMDB metadata access separate from streaming-source resolution.
- Keep local domain models independent from React view models.
- Use SQLite migrations for local schema evolution.
- Build sync as a separate service with a durable operation queue.
- Keep authentication and token storage in the Rust/platform layer where practical.
- Treat provider responses and remote metadata as untrusted input.
- Add structured logs with sensitive values redacted.
- Add integration tests for migrations, sync conflicts, provider errors, and account isolation.
- Keep secrets out of source control, build logs, crash reports, and release artifacts.

---

## 6. Suggested implementation order

A practical sequence that reduces risk:

### Before M7

1. ~~Finish M5 personalization and M6 polish.~~ Done on Windows.
2. Test Android on physical devices: playback, back button, gestures, safe areas, performance.
3. Test Android update installation and signing verification.
4. ~~Audit provider capabilities and document limitations.~~ Done; see [plan.md](plan.md).
5. Review streaming-source terms, licensing status, and distribution requirements.
6. ~~Add backup/export for local library data.~~ Export is on desktop. There is no import yet.

### M7

1. Choose and configure the backend.
2. Design schema and RLS policies.
3. Implement guest identity and account linking.
4. Implement email authentication.
5. Add Google OAuth.
6. Add GitHub OAuth.
7. Implement secure token storage and session revocation.
8. Implement local sync queue and conflict handling.
9. Add Windows-to-Android sync tests.
10. Add export and account deletion.

### M8–M10

1. Complete local library features.
2. Add cloud sync to library features.
3. Build advanced discovery.
4. Add insights and recap after history data is reliable.

### M11–M13

1. Add sharing and invitations.
2. Explore watch-party feasibility.
3. Add AI discovery behind an opt-in setting.
4. Add Trakt and other integrations based on user demand.

### M14

Continue playback reliability work in parallel with every milestone.

---

## 7. Quality gates for every milestone

A milestone should not be marked complete solely because the UI exists.

Each milestone should include:

- [ ] Windows build and runtime validation.
- [ ] Android build and runtime validation where applicable.
- [ ] Unit tests for core logic.
- [ ] Integration tests for storage, network, and provider boundaries.
- [ ] Error, empty, loading, and offline states.
- [ ] Accessibility and responsive-layout review.
- [ ] Security and privacy review for account or data features.
- [ ] Migration and backward-compatibility checks.
- [ ] Documentation updates.
- [ ] Release notes and known limitations.

For account and sync milestones, additionally require:

- [ ] Cross-account isolation tests.
- [ ] RLS policy tests.
- [ ] Token storage and refresh tests.
- [ ] Offline queue and retry tests.
- [ ] Conflict-resolution tests.
- [ ] Account export and deletion tests.

---

## 8. Definition of the long-term product

The long-term goal is for CiraFlix to become a user's personal entertainment hub:

- Discover films, series, actors, and directors.
- Track what they have watched and what they want to watch.
- Organize titles into personal collections.
- Continue watching across devices.
- Understand their own viewing habits.
- Find titles through filters or natural-language discovery.
- Share recommendations and collections with people they choose.
- Keep control of their own data.

The core experience must remain useful even if users never create an account, enable AI, connect Trakt, or use social features.

---

## 9. Open decisions

These decisions should be resolved before the relevant milestone begins:

1. **Backend:** Confirm Supabase or select an alternative after evaluating cost, security, portability, and platform support.
2. **Account identity:** Decide whether one account can contain multiple profiles, or whether profiles are a later feature.
3. **Guest migration:** Decide whether guest data is merged automatically or after a preview.
4. **Sync policy:** Finalize conflict rules for progress, collections, and deletions.
5. **Privacy:** Decide retention periods for search history, device metadata, and analytics.
6. **AI provider:** Select an optional provider and define exactly what user data may be sent.
7. **Social model:** Decide whether sharing requires CiraFlix accounts on both sides.
8. **Streaming sources:** Verify licensing, terms, technical stability, and distribution eligibility before committing to a public release strategy.
9. **Android updates:** Validate the actual update experience on supported Android versions and distribution channels.

---

*This roadmap is intentionally modular. Reprioritize based on testing, provider capabilities, legal/platform requirements, and user feedback. Security, privacy, playback reliability, and data integrity take precedence over feature count.*
