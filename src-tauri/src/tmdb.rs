//! All TMDB traffic goes through here so the token stays out of the web layer.
//! No command returns it. Browsing and search arrive with M3.

use std::time::Duration;
use tauri::{async_runtime::spawn_blocking, AppHandle};

use crate::secrets;

const CHECK_URL: &str = "https://api.themoviedb.org/3/authentication";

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

fn verify(token: &str) -> Result<(), String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(12)))
        .build()
        .into();
    let response = agent
        .get(CHECK_URL)
        .header("Authorization", format!("Bearer {token}"))
        .header("Accept", "application/json")
        .call();
    match response {
        Ok(_) => Ok(()),
        Err(ureq::Error::StatusCode(401 | 403)) => {
            Err("TMDB rejected this token. Check that it has not been revoked.".into())
        }
        Err(ureq::Error::StatusCode(code)) => Err(format!(
            "TMDB answered with error {code}. Try again in a moment."
        )),
        Err(_) => Err("Could not reach TMDB. Check your connection and try again.".into()),
    }
}

/// Network and vault calls block, so they run off the main thread.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    spawn_blocking(work).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn tmdb_has_token(app: AppHandle) -> Result<bool, String> {
    blocking(move || Ok(secrets::read(&app)?.is_some())).await
}

/// Saves the token only once TMDB has accepted it.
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
        secrets::save(&app, token)
    })
    .await
}

#[tauri::command]
pub async fn tmdb_verify_token(app: AppHandle) -> Result<(), String> {
    blocking(move || verify(&secrets::read(&app)?.ok_or("No token is saved on this device.")?))
        .await
}

#[tauri::command]
pub async fn tmdb_remove_token(app: AppHandle) -> Result<(), String> {
    blocking(move || secrets::remove(&app)).await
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
}
