//! Android half of the updater. The release URL is fixed in the Kotlin code, so
//! nothing passed from the web layer can choose what gets installed.
#![cfg(target_os = "android")]

use serde::{Deserialize, Serialize};
use tauri::{
    ipc::Channel,
    plugin::{Builder, PluginHandle, TauriPlugin},
    AppHandle, Manager, Runtime,
};

struct ApkInstaller<R: Runtime>(PluginHandle<R>);

#[derive(Deserialize)]
pub struct Release {
    pub version: Option<String>,
    pub notes: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct InstallArgs<T> {
    on_progress: Channel<T>,
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("apk-installer")
        .setup(|app, api| {
            let handle =
                api.register_android_plugin("com.ciraflix.apkinstaller", "ApkInstallerPlugin")?;
            app.manage(ApkInstaller(handle));
            Ok(())
        })
        .build()
}

/// Blocks on the network, so call it off the main thread.
pub fn check<R: Runtime>(app: &AppHandle<R>) -> Result<Release, String> {
    app.state::<ApkInstaller<R>>()
        .0
        .run_mobile_plugin("check", ())
        .map_err(|error| error.to_string())
}

/// Blocks until the install fails or Android replaces the app.
pub fn install<R: Runtime, T: Serialize>(app: &AppHandle<R>, on_progress: Channel<T>) -> Result<(), String> {
    app.state::<ApkInstaller<R>>()
        .0
        .run_mobile_plugin::<()>("install", InstallArgs { on_progress })
        .map_err(|error| error.to_string())
}
