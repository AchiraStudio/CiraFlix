fn main() {
    // No commands are exposed to the web layer; only the app's Rust code calls in.
    tauri_plugin::Builder::new(&[])
        .android_path("android")
        .build();
}
