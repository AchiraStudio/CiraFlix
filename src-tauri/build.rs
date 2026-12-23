use std::collections::hash_map::RandomState;
use std::hash::BuildHasher;
use std::{env, fs, path::Path};

/// Release builds are given CiraFlix's TMDB token through this variable. It is
/// written into the binary scrambled with a fresh random mask, so it is not in
/// the source and does not show up in a string search. That is obfuscation, not
/// encryption: whoever takes the program apart can still recover it.
const TOKEN_VAR: &str = "CIRAFLIX_TMDB_TOKEN";

fn main() {
    println!("cargo:rerun-if-env-changed={TOKEN_VAR}");

    let token = env::var(TOKEN_VAR).unwrap_or_default();
    let random = RandomState::new();
    let mask: Vec<u8> = (0..token.trim().len())
        .map(|i| random.hash_one(i) as u8)
        .collect();
    let sealed: Vec<u8> = token
        .trim()
        .bytes()
        .zip(&mask)
        .map(|(byte, key)| byte ^ key)
        .collect();

    let out = Path::new(&env::var("OUT_DIR").expect("cargo sets OUT_DIR")).join("token.rs");
    fs::write(
        out,
        format!("const SEALED: &[u8] = &{sealed:?};\nconst MASK: &[u8] = &{mask:?};\n"),
    )
    .expect("could not write the generated token file");

    tauri_build::build()
}
