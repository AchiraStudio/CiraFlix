use tauri::{plugin::TauriPlugin, Runtime, Url};

/// What the app frames: the players, their Cloudflare check and trailers.
/// Android reports iframe navigations to the same guard as the window's own, so
/// these have to pass there.
const FRAME_HOSTS: [&str; 4] = [
    "embed.vidrift.net",
    "embed.cinelite.st",
    "challenges.cloudflare.com",
    "www.youtube-nocookie.com",
];

/// Keeps the main window on the app's own pages. The streaming players are
/// third-party iframes that may not be sandboxed, so one could otherwise
/// replace the whole app with another site.
pub fn navigation_guard<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("navigation-guard")
        .on_navigation(|_webview, url| {
            is_app_url(url, cfg!(debug_assertions))
                || (cfg!(target_os = "android") && is_frame_url(url))
        })
        .build()
}

fn is_frame_url(url: &Url) -> bool {
    match url.scheme() {
        "https" => url
            .host_str()
            .is_some_and(|host| FRAME_HOSTS.contains(&host)),
        "blob" => true,
        _ => matches!(url.as_str(), "about:blank" | "about:srcdoc"),
    }
}

fn is_app_url(url: &Url, dev: bool) -> bool {
    match (url.scheme(), url.host_str()) {
        ("tauri", Some("localhost")) => true,
        ("http" | "https", Some("tauri.localhost")) => true,
        ("http", Some("localhost")) => dev && url.port() == Some(1420),
        _ => url.as_str() == "about:blank",
    }
}

/// Used only with the ad blocker off. The window that opens is a bare webview with
/// no access to the app; only web pages (and the blank page the player probes
/// with) may load.
#[cfg(desktop)]
pub fn allows_popup(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https") || url.as_str() == "about:blank"
}

#[cfg(all(test, desktop))]
mod tests {
    use super::*;

    fn allowed(url: &str, dev: bool) -> bool {
        is_app_url(&Url::parse(url).unwrap(), dev)
    }

    #[test]
    fn allows_the_bundled_app() {
        assert!(allowed("http://tauri.localhost/settings", false));
        assert!(allowed("tauri://localhost/index.html", false));
    }

    #[test]
    fn allows_the_dev_server_only_in_debug() {
        assert!(allowed("http://localhost:1420/", true));
        assert!(!allowed("http://localhost:1420/", false));
        assert!(!allowed("http://localhost:8080/", true));
    }

    #[test]
    fn blocks_everything_else() {
        assert!(!allowed("https://example.com/", false));
        assert!(!allowed("https://tauri.localhost.example.com/", false));
        assert!(!allowed("data:text/html,hi", false));
    }

    #[test]
    fn android_frames_are_limited_to_the_players_and_trailers() {
        let frame = |url| is_frame_url(&Url::parse(url).unwrap());
        assert!(frame("https://embed.vidrift.net/embed/movie/1"));
        assert!(frame("about:blank"));
        assert!(!frame("https://ads.example/offer"));
        assert!(!frame("https://embed.vidrift.net.example.com/"));
        assert!(!frame("http://embed.vidrift.net/"));
        assert!(!frame("intent://open"));
    }

    #[test]
    fn popups_are_limited_to_web_pages() {
        let popup = |url| allows_popup(&Url::parse(url).unwrap());
        assert!(popup("https://ads.example/offer"));
        assert!(popup("about:blank"));
        assert!(!popup("file:///C:/Windows/win.ini"));
        assert!(!popup("data:text/html,hi"));
        assert!(!popup("ms-settings:privacy"));
    }
}
