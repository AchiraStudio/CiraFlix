//! A TMDB token the user enters themselves lives in the operating system's
//! vault: Windows Credential Manager (encrypted for the signed-in user) or the
//! Android Keystore. It is never written to the app's own files or sent back to
//! the web layer. The app's built-in token is handled in `tmdb.rs`.

#[cfg(windows)]
mod vault {
    use keyring::{Entry, Error};
    use tauri::AppHandle;

    fn entry() -> Result<Entry, String> {
        Entry::new("com.ciraflix.app", "tmdb-read-token").map_err(describe)
    }

    fn describe(error: Error) -> String {
        format!("Windows Credential Manager: {error}")
    }

    pub fn read(_app: &AppHandle) -> Result<Option<String>, String> {
        match entry()?.get_password() {
            Ok(token) => Ok(Some(token)),
            Err(Error::NoEntry) => Ok(None),
            Err(error) => Err(describe(error)),
        }
    }

    pub fn save(_app: &AppHandle, token: &str) -> Result<(), String> {
        entry()?.set_password(token).map_err(describe)
    }

    pub fn remove(_app: &AppHandle) -> Result<(), String> {
        match entry()?.delete_credential() {
            Ok(()) | Err(Error::NoEntry) => Ok(()),
            Err(error) => Err(describe(error)),
        }
    }
}

#[cfg(target_os = "android")]
mod vault {
    pub use tauri_plugin_android_bridge::{
        read_secret as read, remove_secret as remove, save_secret as save,
    };
}

pub use vault::{read, remove, save};
