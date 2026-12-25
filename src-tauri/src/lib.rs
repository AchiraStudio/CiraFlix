mod account;
mod adblock;
mod commands;
mod library;
mod platform;
mod secrets;
mod tmdb;
mod update;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    let builder = builder.plugin(platform::navigation_guard());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_android_bridge::init());

    builder
        .setup(|app| {
            let library = match app.path().app_data_dir() {
                Ok(folder) => library::Library::open(&folder.join("library.db")),
                Err(error) => library::Library::unavailable(error.to_string()),
            };
            app.manage(library);
            app.manage(account::Account::default());

            // The window is built here rather than from config so that it can
            // be given a pop-up handler.
            let config = app.config().app.windows[0].clone();
            // Clipboard access lets the right-click menu's Paste work. Player
            // frames can't use it: they aren't granted `clipboard-read`.
            let window = tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?
                .enable_clipboard_access()
                .initialization_script_for_all_frames(adblock::SCRIPT);

            #[cfg(desktop)]
            let window = window.on_new_window(|url, _| {
                // With the blocker on, no new window of any kind is opened.
                if !adblock::enabled() && platform::allows_popup(&url) {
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
            library::library_load,
            library::library_apply,
            library::library_size,
            adblock::set_ad_blocking,
            adblock::player_tap,
            update::update_check,
            update::update_install,
            tmdb::tmdb_get,
            tmdb::tmdb_status,
            tmdb::tmdb_save_token,
            tmdb::tmdb_verify_token,
            tmdb::tmdb_remove_token,
            account::account_status,
            account::account_providers,
            account::account_sign_in,
            account::account_sign_in_with,
            account::account_start,
            account::account_sync,
            account::account_sign_out,
            account::account_sign_out_others,
            account::account_sessions,
            account::account_end_session,
            account::account_change_password,
            account::account_delete,
            account::account_export
        ])
        .run(tauri::generate_context!())
        .expect("error while running CiraFlix");
}
