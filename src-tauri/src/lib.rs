mod commands;
mod platform;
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
    let builder = builder.plugin(tauri_plugin_apk_installer::init());

    builder
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            update::update_check,
            update::update_install
        ])
        .run(tauri::generate_context!())
        .expect("error while running CiraFlix");
}
