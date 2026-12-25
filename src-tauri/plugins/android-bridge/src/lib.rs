//! The Android side of CiraFlix: self-updates, secret storage, opening the
//! browser for sign-in and the ad blocker's switch. The plugin
//! grants no permissions, so only the app's Rust code can call it, never the web
//! layer. The release URL is also fixed in the Kotlin code.
#![cfg(target_os = "android")]

use serde::{Deserialize, Serialize};
use tauri::{
    ipc::Channel,
    plugin::{Builder, PluginHandle, TauriPlugin},
    AppHandle, Manager, Runtime,
};

struct Bridge<R: Runtime>(PluginHandle<R>);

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

#[derive(Serialize)]
struct AdBlockingArgs {
    enabled: bool,
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("android-bridge")
        .setup(|app, api| {
            let handle =
                api.register_android_plugin("com.ciraflix.bridge", "AndroidBridgePlugin")?;
            app.manage(Bridge(handle));
            Ok(())
        })
        .build()
}

/// Blocks on the network, so call it off the main thread.
pub fn check<R: Runtime>(app: &AppHandle<R>) -> Result<Release, String> {
    app.state::<Bridge<R>>()
        .0
        .run_mobile_plugin("check", ())
        .map_err(|error| error.to_string())
}

/// Blocks until the install fails or Android replaces the app.
pub fn install<R: Runtime, T: Serialize>(app: &AppHandle<R>, on_progress: Channel<T>) -> Result<(), String> {
    app.state::<Bridge<R>>()
        .0
        .run_mobile_plugin::<()>("install", InstallArgs { on_progress })
        .map_err(|error| error.to_string())
}

#[derive(Serialize)]
struct UrlArgs<'a> {
    url: &'a str,
}

/// Opens an address in the system browser.
pub fn open_url<R: Runtime>(app: &AppHandle<R>, url: &str) -> Result<(), String> {
    app.state::<Bridge<R>>()
        .0
        .run_mobile_plugin::<()>("openUrl", UrlArgs { url })
        .map_err(|error| error.to_string())
}

#[derive(Serialize)]
struct SecretArgs<'a> {
    name: &'a str,
    value: &'a str,
}

#[derive(Serialize)]
struct SecretName<'a> {
    name: &'a str,
}

#[derive(Deserialize)]
struct Secret {
    value: Option<String>,
}

pub fn save_secret<R: Runtime>(app: &AppHandle<R>, name: &str, value: &str) -> Result<(), String> {
    app.state::<Bridge<R>>()
        .0
        .run_mobile_plugin::<()>("saveSecret", SecretArgs { name, value })
        .map_err(|error| error.to_string())
}

pub fn read_secret<R: Runtime>(app: &AppHandle<R>, name: &str) -> Result<Option<String>, String> {
    app.state::<Bridge<R>>()
        .0
        .run_mobile_plugin::<Secret>("readSecret", SecretName { name })
        .map(|secret| secret.value)
        .map_err(|error| error.to_string())
}

pub fn remove_secret<R: Runtime>(app: &AppHandle<R>, name: &str) -> Result<(), String> {
    app.state::<Bridge<R>>()
        .0
        .run_mobile_plugin::<()>("removeSecret", SecretName { name })
        .map_err(|error| error.to_string())
}

pub fn set_ad_blocking<R: Runtime>(app: &AppHandle<R>, enabled: bool) -> Result<(), String> {
    app.state::<Bridge<R>>()
        .0
        .run_mobile_plugin::<()>("setAdBlocking", AdBlockingArgs { enabled })
        .map_err(|error| error.to_string())
}

#[derive(Serialize)]
struct TapArgs {
    x: f64,
    y: f64,
}

/// Touches the webview at a point given in screen pixels.
pub fn tap<R: Runtime>(app: &AppHandle<R>, x: f64, y: f64) -> Result<(), String> {
    app.state::<Bridge<R>>()
        .0
        .run_mobile_plugin::<()>("tap", TapArgs { x, y })
        .map_err(|error| error.to_string())
}
