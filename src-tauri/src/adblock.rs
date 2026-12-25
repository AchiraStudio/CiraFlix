//! The built-in ad blocker. The work inside the players is done by `adblock.js`;
//! this side refuses real new windows and holds the on/off setting.

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::AppHandle;

pub const SCRIPT: &str = include_str!("adblock.js");

/// On until the settings say otherwise.
static ENABLED: AtomicBool = AtomicBool::new(true);

#[cfg(desktop)]
pub fn enabled() -> bool {
    ENABLED.load(Ordering::Relaxed)
}

#[tauri::command]
pub fn set_ad_blocking(app: AppHandle, enabled: bool) -> Result<(), String> {
    ENABLED.store(enabled, Ordering::Relaxed);
    // Android opens pop-ups from its own code, which keeps its own copy.
    #[cfg(target_os = "android")]
    tauri_plugin_android_bridge::set_ad_blocking(&app, enabled)?;
    let _ = app;
    Ok(())
}

/// Taps the screen for someone using a remote, which cannot click inside the
/// player's frame. Does nothing on desktop.
#[tauri::command]
pub fn player_tap(app: AppHandle, x: f64, y: f64) -> Result<(), String> {
    #[cfg(target_os = "android")]
    tauri_plugin_android_bridge::tap(&app, x, y)?;
    let _ = (app, x, y);
    Ok(())
}
