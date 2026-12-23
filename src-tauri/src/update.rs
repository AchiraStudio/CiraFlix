//! One update interface for the web layer; the work differs per platform.

use serde::Serialize;
use tauri::{ipc::Channel, AppHandle};

#[derive(Serialize)]
pub struct UpdateInfo {
    version: String,
    notes: String,
}

#[derive(Serialize)]
pub struct Progress {
    stage: &'static str,
    downloaded: u64,
    total: Option<u64>,
}

#[cfg(desktop)]
mod platform {
    use super::*;
    use tauri_plugin_updater::UpdaterExt;

    pub async fn check(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
        // A dev build must never replace itself with a release.
        if cfg!(debug_assertions) {
            return Ok(None);
        }
        let update = app
            .updater()
            .map_err(|e| e.to_string())?
            .check()
            .await
            .map_err(|e| e.to_string())?;
        Ok(update.map(|update| UpdateInfo {
            version: update.version,
            notes: update.body.unwrap_or_default(),
        }))
    }

    /// Downloads, verifies the signature and runs the installer silently.
    /// On Windows the process exits here and the installer reopens the app.
    pub async fn install(app: AppHandle, on_progress: Channel<Progress>) -> Result<(), String> {
        let update = app
            .updater()
            .map_err(|e| e.to_string())?
            .check()
            .await
            .map_err(|e| e.to_string())?
            .ok_or("No update is available any more")?;

        let mut downloaded = 0;
        update
            .download_and_install(
                |chunk, total| {
                    downloaded += chunk as u64;
                    // Progress is cosmetic: a closed channel must not stop the update.
                    let _ = on_progress.send(Progress {
                        stage: "download",
                        downloaded,
                        total,
                    });
                },
                || {
                    let _ = on_progress.send(Progress {
                        stage: "install",
                        downloaded: 0,
                        total: None,
                    });
                },
            )
            .await
            .map_err(|e| e.to_string())
    }
}

#[cfg(target_os = "android")]
mod platform {
    use super::*;
    use tauri::async_runtime::spawn_blocking;

    pub async fn check(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
        if cfg!(debug_assertions) {
            return Ok(None);
        }
        let release = spawn_blocking(move || tauri_plugin_android_bridge::check(&app))
            .await
            .map_err(|e| e.to_string())??;
        Ok(release.version.map(|version| UpdateInfo {
            version,
            notes: release.notes.unwrap_or_default(),
        }))
    }

    pub async fn install(app: AppHandle, on_progress: Channel<Progress>) -> Result<(), String> {
        spawn_blocking(move || tauri_plugin_android_bridge::install(&app, on_progress))
            .await
            .map_err(|e| e.to_string())?
    }
}

#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
    platform::check(app).await
}

#[tauri::command]
pub async fn update_install(app: AppHandle, on_progress: Channel<Progress>) -> Result<(), String> {
    platform::install(app, on_progress).await
}
