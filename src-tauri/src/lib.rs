mod commands;
mod platform;
mod secrets;
mod tmdb;
mod update;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // The navigation guard is desktop only: Android's WebView also reports iframe
    // navigations here, which would break the embedded players.
    #[cfg(desktop)]
    let builder = builder
        .plugin(platform::navigation_guard())
        .plugin(tauri_plugin_updater::Builder::new().build());

    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_android_bridge::init());

    builder
        .setup(|app| {
            // The window is built here rather than from config so that it can
            // be given a pop-up handler.
            let config = app.config().app.windows[0].clone();
            // Clipboard access lets the right-click menu's Paste work. Player
            // frames can't use it: they aren't granted `clipboard-read`.
            let window = tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?
                .enable_clipboard_access();

            #[cfg(desktop)]
            let window = window.on_new_window(|url, _| {
                if platform::allows_popup(&url) {
                    tauri::webview::NewWindowResponse::Allow
                } else {
                    tauri::webview::NewWindowResponse::Deny
                }
            });

            window.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            update::update_check,
            update::update_install,
            tmdb::tmdb_get,
            tmdb::tmdb_status,
            tmdb::tmdb_save_token,
            tmdb::tmdb_verify_token,
            tmdb::tmdb_remove_token
        ])
        .run(tauri::generate_context!())
        .expect("error while running CiraFlix");
}
