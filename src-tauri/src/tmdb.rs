//! All TMDB traffic goes through here, so the token stays out of the web layer:
//! no command returns it, and `tmdb_get` can only read from TMDB.

use serde::Serialize;
use std::{collections::BTreeMap, sync::OnceLock, time::Duration};
use tauri::{async_runtime::spawn_blocking, ipc::Response, AppHandle};

use crate::secrets::{self, Secret};

const API: &str = "https://api.themoviedb.org/3/";

/// The parts of the API the app reads.
const SECTIONS: [&str; 8] = [
    "configuration",
    "discover",
    "genre",
    "movie",
    "person",
    "search",
    "trending",
    "tv",
];

include!(concat!(env!("OUT_DIR"), "/token.rs"));

fn built_in() -> Option<String> {
    let bytes: Vec<u8> = SEALED.iter().zip(MASK).map(|(a, b)| a ^ b).collect();
    String::from_utf8(bytes).ok().filter(|t| !t.is_empty())
}

/// The user's own token wins over the built-in one.
fn token(app: &AppHandle) -> Result<String, Failure> {
    match secrets::read(app, Secret::TmdbToken) {
        Ok(Some(own)) => Ok(own),
        Ok(None) => {
            built_in().ok_or_else(|| Failure::fatal("no-token", "No TMDB token is set up."))
        }
        // A broken vault must not take the built-in token down with it.
        Err(error) => built_in().ok_or_else(|| Failure::fatal("vault", error)),
    }
}

/// `kind` lets the interface choose what to say and whether to try again.
#[derive(Debug, Serialize)]
pub struct Failure {
    kind: &'static str,
    message: String,
    retry: bool,
}

impl Failure {
    fn fatal(kind: &'static str, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
            retry: false,
        }
    }

    fn passing(kind: &'static str, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
            retry: true,
        }
    }
}

/// A read access token is a JWT: three base64url parts. The much shorter v3 API
/// key is the usual mistake, and this catches it before any request.
fn looks_like_token(token: &str) -> bool {
    let parts: Vec<&str> = token.split('.').collect();
    parts.len() == 3
        && parts.iter().all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        })
}

/// Only plain paths inside the sections above: no hosts, queries or `..`.
fn allowed_path(path: &str) -> bool {
    let mut segments = path.split('/');
    let first = segments.next().unwrap_or_default();
    SECTIONS.contains(&first)
        && segments.all(|s| {
            !s.is_empty()
                && s.bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
        })
}

fn agent() -> &'static ureq::Agent {
    static AGENT: OnceLock<ureq::Agent> = OnceLock::new();
    AGENT.get_or_init(|| {
        ureq::Agent::config_builder()
            .timeout_global(Some(Duration::from_secs(15)))
            .https_only(true)
            .build()
            .into()
    })
}

fn request(token: &str, path: &str, query: &BTreeMap<String, String>) -> Result<String, Failure> {
    let mut call = agent()
        .get(format!("{API}{path}"))
        .header("Authorization", format!("Bearer {token}"))
        .header("Accept", "application/json");
    for (key, value) in query {
        call = call.query(key, value);
    }
    // Transport errors are replaced, not forwarded, so a header can never leak into a message.
    let unreachable = || {
        Failure::passing(
            "offline",
            "Could not reach TMDB. Check your connection and try again.",
        )
    };
    match call.call() {
        Ok(mut response) => response
            .body_mut()
            .read_to_string()
            .map_err(|_| unreachable()),
        Err(ureq::Error::StatusCode(401 | 403)) => Err(Failure::fatal(
            "rejected",
            "TMDB rejected the access token.",
        )),
        Err(ureq::Error::StatusCode(404)) => {
            Err(Failure::fatal("not-found", "TMDB has no entry for this."))
        }
        Err(ureq::Error::StatusCode(code)) => Err(Failure::passing(
            "server",
            format!("TMDB answered with error {code}. Try again in a moment."),
        )),
        Err(_) => Err(unreachable()),
    }
}

fn verify(token: &str) -> Result<(), String> {
    request(token, "configuration", &BTreeMap::new())
        .map(drop)
        .map_err(|failure| failure.message)
}

/// Network and vault calls block, so they run off the main thread.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    spawn_blocking(work).await.map_err(|e| e.to_string())?
}

/// Reads one TMDB resource and hands its JSON to the interface untouched.
#[tauri::command]
pub async fn tmdb_get(
    app: AppHandle,
    path: String,
    query: BTreeMap<String, String>,
) -> Result<Response, Failure> {
    if !allowed_path(&path) {
        return Err(Failure::fatal(
            "invalid",
            "That is not a TMDB resource the app reads.",
        ));
    }
    spawn_blocking(move || request(&token(&app)?, &path, &query))
        .await
        .map_err(|e| Failure::passing("server", e.to_string()))?
        .map(Response::new)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    own_token: bool,
    built_in: bool,
}

#[tauri::command]
pub async fn tmdb_status(app: AppHandle) -> Result<Status, String> {
    blocking(move || {
        Ok(Status {
            own_token: secrets::read(&app, Secret::TmdbToken)?.is_some(),
            built_in: built_in().is_some(),
        })
    })
    .await
}

/// Saves the user's own token, only once TMDB has accepted it.
#[tauri::command]
pub async fn tmdb_save_token(app: AppHandle, token: String) -> Result<(), String> {
    blocking(move || {
        let token = token.trim();
        if !looks_like_token(token) {
            return Err(
                "That is not a read access token. Copy \"API Read Access Token\", not \"API Key\"."
                    .into(),
            );
        }
        verify(token)?;
        secrets::save(&app, Secret::TmdbToken, token)
    })
    .await
}

/// Checks whichever token is in use.
#[tauri::command]
pub async fn tmdb_verify_token(app: AppHandle) -> Result<(), String> {
    blocking(move || verify(&token(&app).map_err(|failure| failure.message)?)).await
}

#[tauri::command]
pub async fn tmdb_remove_token(app: AppHandle) -> Result<(), String> {
    blocking(move || secrets::remove(&app, Secret::TmdbToken)).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognises_the_shape_of_a_read_access_token() {
        assert!(looks_like_token("eyJh.eyJz_dWIi.sig-_123"));
        assert!(!looks_like_token("0123456789abcdef0123456789abcdef"));
        assert!(!looks_like_token("two.parts"));
        assert!(!looks_like_token("a..c"));
        assert!(!looks_like_token("a.b c.d"));
        assert!(!looks_like_token(""));
    }

    #[test]
    fn reads_only_known_parts_of_the_api() {
        for path in [
            "movie/27205",
            "tv/1399/season/2",
            "trending/all/week",
            "search/multi",
        ] {
            assert!(allowed_path(path), "{path}");
        }
        for path in [
            "",
            "account/1",
            "authentication/session/new",
            "movie/../account",
            "movie/1?api_key=x",
            "movie//1",
            "/movie/1",
            "https://example.com",
        ] {
            assert!(!allowed_path(path), "{path}");
        }
    }

    #[test]
    fn a_scrambled_token_reads_back() {
        // Empty unless the build was given a token.
        match built_in() {
            Some(token) => assert!(looks_like_token(&token)),
            None => assert!(SEALED.is_empty()),
        }
    }
}
