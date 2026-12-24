use std::collections::hash_map::RandomState;
use std::hash::BuildHasher;
use std::{env, fs, path::Path};

/// Release builds are given CiraFlix's TMDB token through this variable. It is
/// written into the binary scrambled with a fresh random mask, so it is not in
/// the source and does not show up in a string search. That is obfuscation, not
/// encryption: whoever takes the program apart can still recover it.
const TOKEN_VAR: &str = "CIRAFLIX_TMDB_TOKEN";

/// Builds on your own machine can keep it here instead. Git ignores the file.
const ENV_FILE: &str = "../.env";

fn from_env_file() -> Option<String> {
    let text = fs::read_to_string(ENV_FILE).ok()?;
    // Only when it exists: Cargo takes a missing file as always changed.
    println!("cargo:rerun-if-changed={ENV_FILE}");
    text.lines().find_map(|line| {
        let value = line.trim().strip_prefix(TOKEN_VAR)?.trim_start();
        Some(
            value
                .strip_prefix('=')?
                .trim()
                .trim_matches(['"', '\''])
                .to_string(),
        )
    })
}

fn main() {
    println!("cargo:rerun-if-env-changed={TOKEN_VAR}");

    let token = env::var(TOKEN_VAR)
        .ok()
        .filter(|token| !token.trim().is_empty())
        .or_else(from_env_file)
        .unwrap_or_default();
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
