//! Optional accounts and sync, on CiraFlix's Supabase project. Everything here
//! runs natively: tokens never reach the web layer, and only the refresh token
//! is kept, in the system's credential vault. Guests never touch this.

use crate::library::{self, sync, Library};
use crate::secrets::{self, Secret};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    sync::{Mutex, MutexGuard, OnceLock},
    time::{Duration, Instant},
};
use tauri::{async_runtime::spawn_blocking, AppHandle, Manager};

#[cfg(desktop)]
mod oauth;

/// Public by design: the key only says which app is calling. What a signed-in
/// user may read or change is decided on the server, by Row Level Security. The
/// secret key exists only there.
const URL: &str = "https://ehqyyfxehwpawqixampv.supabase.co";
const PUBLISHABLE_KEY: &str = "sb_publishable_d2ZYdAwAdM9LQ9kp8Mu8vQ_ziC7nS5e";

/// How a device appears in the account's list of signed-in devices.
const AGENT: &str = if cfg!(target_os = "android") {
    "CiraFlix (Android)"
} else {
    "CiraFlix (Windows)"
};

/// Records sent or received per request; the server refuses larger batches.
const BATCH: u32 = 500;

#[derive(Debug)]
pub struct Failure {
    /// The server's HTTP status, or 0 when it was not reached.
    status: u16,
    message: String,
}

impl Failure {
    fn local(message: impl ToString) -> Self {
        Self {
            status: 0,
            message: message.to_string(),
        }
    }
}

impl From<Failure> for String {
    fn from(failure: Failure) -> Self {
        failure.message
    }
}

struct Api {
    base: &'static str,
    agent: ureq::Agent,
}

impl Api {
    fn new(base: &'static str) -> Self {
        let agent = ureq::Agent::config_builder()
            .timeout_global(Some(Duration::from_secs(30)))
            .https_only(base.starts_with("https:"))
            .user_agent(AGENT)
            // The body of an error says what went wrong, so it has to be read.
            .http_status_as_error(false)
            .build()
            .into();
        Self { base, agent }
    }

    /// A POST when there is a body, a GET otherwise.
    fn request(
        &self,
        path: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> Result<Value, Failure> {
        self.send(false, path, token, body)
    }

    fn send(
        &self,
        put: bool,
        path: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> Result<Value, Failure> {
        let url = format!("{}{path}", self.base);
        let bearer = token.map(|token| format!("Bearer {token}"));
        // Transport errors are replaced, not forwarded, so a token can never leak into a message.
        let unreachable = |_| {
            Failure::local("Could not reach the CiraFlix account service. Check your connection.")
        };
        let mut response = match body {
            Some(body) => {
                let mut call = if put {
                    self.agent.put(&url)
                } else {
                    self.agent.post(&url)
                };
                call = call
                    .header("apikey", PUBLISHABLE_KEY)
                    .header("Content-Type", "application/json");
                if let Some(bearer) = &bearer {
                    call = call.header("Authorization", bearer);
                }
                call.send(body.to_string()).map_err(unreachable)?
            }
            None => {
                let mut call = self.agent.get(&url).header("apikey", PUBLISHABLE_KEY);
                if let Some(bearer) = &bearer {
                    call = call.header("Authorization", bearer);
                }
                call.call().map_err(unreachable)?
            }
        };
        let status = response.status().as_u16();
        let text = response
            .body_mut()
            .with_config()
            .limit(32 * 1024 * 1024)
            .read_to_string()
            .map_err(|_| {
                Failure::local("The account service sent a reply that could not be read.")
            })?;
        let value: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
        if (200..300).contains(&status) {
            return Ok(value);
        }
        let message = ["msg", "message", "error_description"]
            .iter()
            .find_map(|field| value.get(field).and_then(Value::as_str))
            .map_or_else(
                || format!("The account service answered {status}."),
                str::to_string,
            );
        Err(Failure { status, message })
    }
}

#[derive(Deserialize)]
struct User {
    id: String,
    email: Option<String>,
    /// What Google or GitHub said about them. The user can edit it.
    #[serde(default)]
    user_metadata: Value,
    #[serde(default)]
    app_metadata: Value,
}

/// The only places a profile picture is loaded from; the content policy lists the same two.
const PICTURE_HOSTS: [&str; 2] = [
    "https://lh3.googleusercontent.com/",
    "https://avatars.githubusercontent.com/",
];

impl User {
    fn name(&self) -> Option<String> {
        ["full_name", "name", "user_name"]
            .iter()
            .filter_map(|field| self.user_metadata[field].as_str())
            .map(str::trim)
            .find(|name| !name.is_empty())
            // The vault has little room, and no screen has room for more.
            .map(|name| name.chars().take(80).collect())
    }

    fn picture(&self) -> Option<String> {
        let url = self.user_metadata["avatar_url"].as_str()?;
        let known = PICTURE_HOSTS.iter().any(|host| url.starts_with(host));
        (known && url.len() <= 300).then(|| url.to_string())
    }

    /// How they can sign in: "email", "google", "github".
    fn providers(&self) -> Vec<String> {
        let list = self.app_metadata["providers"].as_array();
        list.into_iter()
            .flatten()
            .filter_map(|provider| provider.as_str().map(str::to_string))
            .collect()
    }
}

#[derive(Deserialize)]
struct Tokens {
    access_token: String,
    refresh_token: String,
    expires_in: u64,
    user: User,
}

/// What goes into the vault.
#[derive(Serialize, Deserialize, Clone)]
struct Session {
    refresh_token: String,
    user_id: String,
    email: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    picture: Option<String>,
    #[serde(default)]
    providers: Vec<String>,
}

struct Access {
    user_id: String,
    token: String,
    until: Instant,
}

impl Access {
    fn new(tokens: &Tokens) -> Self {
        // A minute early, so a token never expires in the middle of a request.
        let lifetime = Duration::from_secs(tokens.expires_in.saturating_sub(60));
        Self {
            user_id: tokens.user.id.clone(),
            token: tokens.access_token.clone(),
            until: Instant::now() + lifetime,
        }
    }
}

pub struct Account {
    api: Api,
    access: Mutex<Option<Access>>,
    /// One sync, or sign-out, at a time.
    working: Mutex<()>,
}

impl Default for Account {
    fn default() -> Self {
        Self {
            api: Api::new(URL),
            access: Mutex::new(None),
            working: Mutex::new(()),
        }
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    // Nothing behind these is left half-changed by a panic.
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn saved_session(app: &AppHandle) -> Result<Option<Session>, String> {
    Ok(secrets::read(app, Secret::Session)?.and_then(|text| serde_json::from_str(&text).ok()))
}

impl Account {
    fn keep(&self, app: &AppHandle, tokens: &Tokens) -> Result<Session, String> {
        let session = Session {
            refresh_token: tokens.refresh_token.clone(),
            user_id: tokens.user.id.clone(),
            email: tokens.user.email.clone().unwrap_or_default(),
            name: tokens.user.name(),
            picture: tokens.user.picture(),
            providers: tokens.user.providers(),
        };
        let text = serde_json::to_string(&session).map_err(|error| error.to_string())?;
        secrets::save(app, Secret::Session, &text)?;
        Ok(session)
    }

    fn forget(&self, app: &AppHandle) -> Result<(), String> {
        *lock(&self.access) = None;
        secrets::remove(app, Secret::Session)
    }

    /// The signed-in session with a usable access token, refreshed if need be.
    fn access(&self, app: &AppHandle) -> Result<(Session, String), String> {
        // Held across the refresh: a refresh token works only once.
        let mut access = lock(&self.access);
        let session = saved_session(app)?.ok_or("You are signed out.")?;
        if let Some(current) = access.as_ref() {
            if current.user_id == session.user_id && current.until > Instant::now() {
                return Ok((session, current.token.clone()));
            }
        }
        let body = json!({ "refresh_token": session.refresh_token });
        match self
            .api
            .request("/auth/v1/token?grant_type=refresh_token", None, Some(&body))
        {
            Ok(value) => {
                let tokens: Tokens =
                    serde_json::from_value(value).map_err(|error| error.to_string())?;
                let session = self.keep(app, &tokens)?;
                *access = Some(Access::new(&tokens));
                Ok((session, tokens.access_token))
            }
            // The server no longer accepts it: signed out elsewhere, or the account is gone.
            // Unsent changes stay, for signing in again.
            Err(failure) if matches!(failure.status, 400 | 401 | 403) => {
                *access = None;
                secrets::remove(app, Secret::Session)?;
                Err("Your session ended. Sign in again to keep syncing.".into())
            }
            Err(failure) => Err(failure.message),
        }
    }

    /// Runs a request as the signed-in user. If the server says the session is
    /// over, refreshing confirms it and forgets it.
    fn signed_in<T>(
        &self,
        app: &AppHandle,
        request: impl Fn(&str) -> Result<T, Failure>,
    ) -> Result<T, String> {
        let (_, token) = self.access(app)?;
        match request(&token) {
            Err(failure) if matches!(failure.status, 401 | 403) => {
                *lock(&self.access) = None;
                let (_, token) = self.access(app)?;
                Ok(request(&token)?)
            }
            result => Ok(result?),
        }
    }
}

/// Makes this device's library part of an account: either added to what the
/// account has, or replaced by it.
fn start(library: &Library, user_id: &str, replace: bool) -> Result<(), String> {
    library.with(|db| {
        let tx = db.transaction()?;
        tx.execute_batch("DELETE FROM outbox; DELETE FROM sync;")?;
        if replace {
            library::wipe(&tx)?;
        } else {
            sync::seed(&tx)?;
        }
        sync::set(&tx, "user", user_id)?;
        tx.commit()
    })
}

#[derive(Deserialize)]
struct Pushed {
    now: i64,
    refused: Vec<sync::Record>,
}

#[derive(Deserialize)]
struct Pulled {
    now: i64,
    records: Vec<Numbered>,
}

#[derive(Deserialize)]
struct Numbered {
    #[serde(flatten)]
    record: sync::Record,
    seq: i64,
}

fn rpc<T: serde::de::DeserializeOwned>(
    api: &Api,
    name: &str,
    token: &str,
    body: Value,
) -> Result<T, Failure> {
    let value = api.request(&format!("/rest/v1/rpc/{name}"), Some(token), Some(&body))?;
    serde_json::from_value(value)
        .map_err(|_| Failure::local("The account service sent something unexpected."))
}

/// Takes what changed on the account, then sends what changed here. Returns
/// whether the library on this device was altered. The library is only locked
/// between requests, never during one.
fn exchange(api: &Api, library: &Library, token: &str) -> Result<bool, Failure> {
    let number = |name: &str| -> Result<i64, String> {
        library.with(|db| {
            Ok(sync::get(db, name)?
                .and_then(|v| v.parse().ok())
                .unwrap_or(0))
        })
    };
    let mut after = number("cursor").map_err(Failure::local)?;
    // Set by the first page: how far this device's clock is from the server's.
    let mut offset;

    let mut incoming = Vec::new();
    loop {
        let page: Pulled = rpc(api, "sync_pull", token, json!({ "after": after }))?;
        offset = page.now - library::now();
        let count = page.records.len();
        for numbered in page.records {
            after = numbered.seq;
            incoming.push(numbered.record);
        }
        if count < BATCH as usize {
            break;
        }
    }
    let mut changed = library
        .with(|db| {
            let tx = db.transaction()?;
            let taken = sync::absorb(&tx, incoming, offset)?;
            sync::set(&tx, "cursor", &after.to_string())?;
            tx.commit()?;
            Ok(taken > 0)
        })
        .map_err(Failure::local)?;

    loop {
        let stamped = offset;
        let batch = library
            .with(|db| sync::pending(db, stamped, BATCH))
            .map_err(Failure::local)?;
        if batch.is_empty() {
            break;
        }
        let reply: Pushed = rpc(api, "sync_push", token, json!({ "records": batch }))?;
        offset = reply.now - library::now();
        changed |= library
            .with(|db| {
                let tx = db.transaction()?;
                // Acknowledged first: a refused row must not look newer than what refused it.
                sync::acknowledge(&tx, &batch, stamped)?;
                let taken = sync::absorb(&tx, reply.refused, offset)?;
                tx.commit()?;
                Ok(taken > 0)
            })
            .map_err(Failure::local)?;
    }

    library
        .with(|db| sync::set(db, "synced", &library::now().to_string()))
        .map_err(Failure::local)?;
    Ok(changed)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// Absent when signed out.
    email: Option<String>,
    name: Option<String>,
    picture: Option<String>,
    providers: Vec<String>,
    /// This device's library belongs to the signed-in account and syncs.
    ready: bool,
    /// There is something here that joining an account would have to deal with.
    local_data: bool,
    synced_at: Option<i64>,
    /// Changes not yet sent.
    waiting: i64,
}

fn status(app: &AppHandle, library: &Library) -> Result<Status, String> {
    let session = saved_session(app)?;
    library.with(|db| {
        let owner = sync::get(db, "user")?;
        Ok(Status {
            ready: session
                .as_ref()
                .is_some_and(|s| owner.as_deref() == Some(&s.user_id)),
            email: session.as_ref().map(|s| s.email.clone()),
            name: session.as_ref().and_then(|s| s.name.clone()),
            picture: session.as_ref().and_then(|s| s.picture.clone()),
            providers: session.map(|s| s.providers).unwrap_or_default(),
            local_data: library::has_data(db)?,
            synced_at: sync::get(db, "synced")?.and_then(|v| v.parse().ok()),
            waiting: sync::waiting(db)?,
        })
    })
}

/// After signing in: an empty library simply takes the account's. Anything else
/// waits for the user to say whether to add it or replace it.
fn adopt(
    app: &AppHandle,
    account: &Account,
    library: &Library,
    value: Value,
) -> Result<Status, String> {
    let tokens: Tokens = serde_json::from_value(value).map_err(|_| {
        // Sign-up returns no session while an email address awaits confirmation.
        "Check your email to confirm the address, then sign in.".to_string()
    })?;
    let session = account.keep(app, &tokens)?;
    *lock(&account.access) = Some(Access::new(&tokens));
    let current = status(app, library)?;
    if current.ready || current.local_data {
        return Ok(current);
    }
    start(library, &session.user_id, true)?;
    status(app, library)
}

/// Ends the session and forgets what was waiting to be sent.
fn leave(app: &AppHandle, account: &Account, library: &Library, erase: bool) -> Result<(), String> {
    account.forget(app)?;
    library.with(|db| {
        let tx = db.transaction()?;
        tx.execute_batch("DELETE FROM outbox; DELETE FROM sync;")?;
        if erase {
            library::wipe(&tx)?;
        }
        tx.commit()
    })
}

/// Runs account work off the main thread.
async fn run<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&AppHandle, &Account, &Library) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    spawn_blocking(move || work(&app, &app.state::<Account>(), &app.state::<Library>()))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn account_status(app: AppHandle) -> Result<Status, String> {
    run(app, |app, _, library| status(app, library)).await
}

#[derive(Serialize, Default)]
pub struct Providers {
    google: bool,
    github: bool,
}

/// Which outside sign-ins the project has switched on. They need a browser to
/// return to the app, which only the desktop build can do.
#[tauri::command]
pub async fn account_providers(app: AppHandle) -> Result<Providers, String> {
    if !cfg!(desktop) {
        return Ok(Providers::default());
    }
    static KNOWN: OnceLock<(bool, bool)> = OnceLock::new();
    run(app, |_, account, _| {
        let (google, github) = match KNOWN.get() {
            Some(known) => *known,
            None => {
                let settings = account.api.request("/auth/v1/settings", None, None)?;
                let on = |name: &str| settings["external"][name].as_bool() == Some(true);
                *KNOWN.get_or_init(|| (on("google"), on("github")))
            }
        };
        Ok(Providers { google, github })
    })
    .await
}

#[tauri::command]
pub async fn account_sign_in(
    app: AppHandle,
    email: String,
    password: String,
    create: bool,
) -> Result<Status, String> {
    run(app, move |app, account, library| {
        let path = if create {
            "/auth/v1/signup"
        } else {
            "/auth/v1/token?grant_type=password"
        };
        let body = json!({ "email": email.trim(), "password": password });
        let value = account.api.request(path, None, Some(&body))?;
        adopt(app, account, library, value)
    })
    .await
}

#[tauri::command]
pub async fn account_sign_in_with(app: AppHandle, provider: String) -> Result<Status, String> {
    run(app, move |app, account, library| {
        #[cfg(desktop)]
        {
            let value = oauth::sign_in(&account.api, &provider);
            // The browser is in front by now. Coming forward is a courtesy, so a refusal is ignored.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            adopt(app, account, library, value?)
        }
        #[cfg(not(desktop))]
        {
            let _ = (app, account, library, provider);
            Err("This sign-in is not available on this device yet.".into())
        }
    })
    .await
}

#[tauri::command]
pub async fn account_start(app: AppHandle, replace: bool) -> Result<Status, String> {
    run(app, move |app, account, library| {
        let _working = lock(&account.working);
        let session = saved_session(app)?.ok_or("You are signed out.")?;
        start(library, &session.user_id, replace)?;
        status(app, library)
    })
    .await
}

#[derive(Serialize)]
pub struct Synced {
    /// The library on this device changed, so the screens need reading again.
    changed: bool,
    status: Status,
}

#[tauri::command]
pub async fn account_sync(app: AppHandle) -> Result<Synced, String> {
    run(app, |app, account, library| {
        let _working = lock(&account.working);
        let mut changed = false;
        if status(app, library)?.ready {
            changed = account.signed_in(app, |token| exchange(&account.api, library, token))?;
        }
        Ok(Synced {
            changed,
            status: status(app, library)?,
        })
    })
    .await
}

/// `everywhere` ends the account's sessions on all devices; `erase` also removes
/// the library from this one.
#[tauri::command]
pub async fn account_sign_out(app: AppHandle, everywhere: bool, erase: bool) -> Result<(), String> {
    run(app, move |app, account, library| {
        let _working = lock(&account.working);
        let token = account.access(app).map(|(_, token)| token);
        let ready = status(app, library)?.ready;
        if let Ok(token) = &token {
            // A last attempt to send what is waiting. Signing out goes ahead either way.
            if ready {
                let _ = exchange(&account.api, library, token);
            }
        }
        let scope = if everywhere { "global" } else { "local" };
        let ended = token.and_then(|token| {
            let path = format!("/auth/v1/logout?scope={scope}");
            account
                .api
                .request(&path, Some(&token), Some(&json!({})))
                .map_err(String::from)
        });
        // Signing out other devices has to have worked; this one can always be forgotten.
        if everywhere {
            ended?;
        }
        leave(app, account, library, erase)
    })
    .await
}

#[tauri::command]
pub async fn account_sign_out_others(app: AppHandle) -> Result<(), String> {
    run(app, |app, account, _| {
        let (_, token) = account.access(app)?;
        account.api.request(
            "/auth/v1/logout?scope=others",
            Some(&token),
            Some(&json!({})),
        )?;
        Ok(())
    })
    .await
}

/// One signed-in device.
#[derive(Serialize, Deserialize)]
pub struct Device {
    id: String,
    /// What the app that signed in called itself.
    agent: Option<String>,
    created: i64,
    active: i64,
    current: bool,
}

#[tauri::command]
pub async fn account_sessions(app: AppHandle) -> Result<Vec<Device>, String> {
    run(app, |app, account, _| {
        account.signed_in(app, |token| {
            rpc(&account.api, "my_sessions", token, json!({}))
        })
    })
    .await
}

#[tauri::command]
pub async fn account_end_session(app: AppHandle, id: String) -> Result<(), String> {
    run(app, move |app, account, _| {
        account.signed_in(app, |token| {
            rpc(&account.api, "end_session", token, json!({ "target": id }))
        })
    })
    .await
}

#[tauri::command]
pub async fn account_change_password(app: AppHandle, password: String) -> Result<(), String> {
    run(app, move |app, account, _| {
        let (_, token) = account.access(app)?;
        let body = json!({ "password": password });
        account
            .api
            .send(true, "/auth/v1/user", Some(&token), Some(&body))?;
        Ok(())
    })
    .await
}

/// Removes the account and everything synced to it. This device's library stays.
#[tauri::command]
pub async fn account_delete(app: AppHandle) -> Result<(), String> {
    run(app, |app, account, library| {
        let _working = lock(&account.working);
        let (_, token) = account.access(app)?;
        account.api.request(
            "/functions/v1/delete-account",
            Some(&token),
            Some(&json!({})),
        )?;
        leave(app, account, library, false)
    })
    .await
}

/// Writes the whole library to a file in Downloads and returns where.
#[tauri::command]
pub async fn account_export(app: AppHandle) -> Result<String, String> {
    run(app, |app, _, library| {
        let snapshot = library.with(library::snapshot)?;
        let text = serde_json::to_string_pretty(&snapshot).map_err(|error| error.to_string())?;
        let folder = app
            .path()
            .download_dir()
            .map_err(|error| error.to_string())?;
        let path = folder.join(format!("ciraflix-library-{}.json", library::now()));
        std::fs::write(&path, text).map_err(|error| error.to_string())?;
        Ok(path.display().to_string())
    })
    .await
}

#[cfg(test)]
mod tests;
