//! The secrets kept for the user live in the operating system's vault: Windows
//! Credential Manager (encrypted for the signed-in user) or the Android
//! Keystore. They are never written to the app's own files or sent back to the
//! web layer. The app's built-in TMDB token is handled in `tmdb.rs`.

#[derive(Clone, Copy)]
pub enum Secret {
    /// A TMDB token the user entered themselves.
    TmdbToken,
    /// The signed-in account's refresh token.
    Session,
}

#[cfg(windows)]
mod vault {
    use super::Secret;
    use keyring::{Entry, Error};
    use tauri::AppHandle;

    fn entry(secret: Secret) -> Result<Entry, String> {
        let name = match secret {
            Secret::TmdbToken => "tmdb-read-token",
            Secret::Session => "account-session",
        };
        Entry::new("com.ciraflix.app", name).map_err(describe)
    }

    fn describe(error: Error) -> String {
        format!("Windows Credential Manager: {error}")
    }

    pub fn read(_app: &AppHandle, secret: Secret) -> Result<Option<String>, String> {
        match entry(secret)?.get_password() {
            Ok(value) => Ok(Some(value)),
            Err(Error::NoEntry) => Ok(None),
            Err(error) => Err(describe(error)),
        }
    }

    pub fn save(_app: &AppHandle, secret: Secret, value: &str) -> Result<(), String> {
        entry(secret)?.set_password(value).map_err(describe)
    }

    pub fn remove(_app: &AppHandle, secret: Secret) -> Result<(), String> {
        match entry(secret)?.delete_credential() {
            Ok(()) | Err(Error::NoEntry) => Ok(()),
            Err(error) => Err(describe(error)),
        }
    }
}

#[cfg(target_os = "android")]
mod vault {
    use super::Secret;
    use tauri::AppHandle;
    use tauri_plugin_android_bridge as bridge;

    fn name(secret: Secret) -> &'static str {
        match secret {
            // The name earlier versions saved the token under.
            Secret::TmdbToken => "tmdb",
            Secret::Session => "session",
        }
    }

    pub fn read(app: &AppHandle, secret: Secret) -> Result<Option<String>, String> {
        bridge::read_secret(app, name(secret))
    }

    pub fn save(app: &AppHandle, secret: Secret, value: &str) -> Result<(), String> {
        bridge::save_secret(app, name(secret), value)
    }

    pub fn remove(app: &AppHandle, secret: Secret) -> Result<(), String> {
        bridge::remove_secret(app, name(secret))
    }
}

pub use vault::{read, remove, save};
