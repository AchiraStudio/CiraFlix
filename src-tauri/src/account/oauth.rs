//! Google and GitHub sign-in: OAuth with PKCE in the system browser. The browser
//! comes back to a listener on this device, and the one-time code it carries is
//! useless without the verifier that never left the app. No password is typed
//! into CiraFlix.

use super::{Api, Failure};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    io::{ErrorKind, Read, Write},
    net::{TcpListener, TcpStream},
    time::{Duration, Instant},
};
use tauri::AppHandle;

/// Fixed, because the address has to be on the project's list of allowed redirects.
const PORT: u16 = 47813;
const PATIENCE: Duration = Duration::from_secs(180);

pub fn sign_in(app: &AppHandle, api: &Api, provider: &str) -> Result<Value, String> {
    let listener = TcpListener::bind(("127.0.0.1", PORT)).map_err(|_| {
        "A sign-in is already waiting. Finish it in the browser, or try again shortly."
    })?;
    with(api, provider, listener, PATIENCE, |url| {
        open_browser(app, url)
    })
}

pub(super) fn with(
    api: &Api,
    provider: &str,
    listener: TcpListener,
    patience: Duration,
    open: impl FnOnce(&str) -> Result<(), String>,
) -> Result<Value, String> {
    if !matches!(provider, "google" | "github") {
        return Err("Unknown sign-in provider.".into());
    }
    let mut random = [0u8; 32];
    getrandom::fill(&mut random).map_err(|error| error.to_string())?;
    let verifier = URL_SAFE_NO_PAD.encode(random);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let port = listener
        .local_addr()
        .map_err(|error| error.to_string())?
        .port();

    open(&format!(
        "{}/auth/v1/authorize?provider={provider}&redirect_to=http%3A%2F%2F127.0.0.1%3A{port}%2Fcallback\
         &code_challenge={challenge}&code_challenge_method=s256",
        api.base
    ))?;
    let code = wait_for_code(&listener, patience)?;

    let body = json!({ "auth_code": code, "code_verifier": verifier });
    // Android keeps an app in the background off the network, and the browser is
    // still in front at this point, so there the exchange waits for the return.
    let wait = if cfg!(target_os = "android") {
        patience
    } else {
        Duration::ZERO
    };
    until_reached(wait, || {
        api.request("/auth/v1/token?grant_type=pkce", None, Some(&body))
    })
    .map_err(|failure| failure.message)
}

/// Tries again for as long as the server cannot be reached at all.
fn until_reached(
    patience: Duration,
    mut attempt: impl FnMut() -> Result<Value, Failure>,
) -> Result<Value, Failure> {
    let deadline = Instant::now() + patience;
    loop {
        match attempt() {
            Err(failure) if failure.status == 0 && Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(500));
            }
            result => return result,
        }
    }
}

fn open_browser(app: &AppHandle, url: &str) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        tauri_plugin_android_bridge::open_url(app, url)
    }
    #[cfg(windows)]
    {
        let _ = app;
        // Passes the address as one argument, with no shell to interpret its `&`.
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .spawn()
            .map(drop)
            .map_err(|error| format!("Could not open your browser: {error}"))
    }
    #[cfg(not(any(windows, target_os = "android")))]
    {
        let _ = (app, url);
        Err("This sign-in is not available on this system yet.".into())
    }
}

/// `%20` and `+` back to what they stand for.
fn decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut at = 0;
    while at < bytes.len() {
        let escaped = (bytes[at] == b'%')
            .then(|| text.get(at + 1..at + 3))
            .flatten()
            .and_then(|hex| u8::from_str_radix(hex, 16).ok());
        match escaped {
            Some(byte) => {
                out.push(byte);
                at += 3;
            }
            None => {
                out.push(if bytes[at] == b'+' { b' ' } else { bytes[at] });
                at += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// The app's mark, so the browser tab is recognisably CiraFlix.
const MARK: &str = include_str!("../../../app-icon.svg");

/// The page the browser is left on. Only fixed text goes in: nothing from the request.
fn page(title: &str, message: &str, done: bool) -> String {
    // Android leaves the browser in front, so there the page has to lead back.
    let android = cfg!(target_os = "android");
    let back = if android {
        r#"<a href="ciraflix://return">Return to CiraFlix</a>"#
    } else {
        ""
    };
    // Browsers allow either of these only some of the time, so the page still says what to do.
    let script = match (done, android) {
        (true, false) => "<script>setTimeout(() => window.close(), 1200)</script>",
        (true, true) => {
            "<script>setTimeout(() => location.href = 'ciraflix://return', 300)</script>"
        }
        (false, _) => "",
    };
    format!(
        r#"<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>CiraFlix: {title}</title><style>
:root {{ color-scheme: light dark; --bg:#ecf2f8; --card:#fff; --ink:#0c1521; --ink2:#3e4d62; --line:rgb(12 21 33/.11) }}
@media (prefers-color-scheme: dark) {{ :root {{ --bg:#090e15; --card:#121a26; --ink:#f2f6fc; --ink2:#b6c3d6; --line:rgb(255 255 255/.1) }} }}
* {{ box-sizing:border-box; margin:0 }}
body {{ min-height:100vh; display:grid; place-items:center; padding:24px; color:var(--ink); font:16px/1.6 system-ui,sans-serif;
  background: radial-gradient(60rem 40rem at 15% 0%, rgb(67 189 247/.28), transparent 70%),
              radial-gradient(50rem 36rem at 90% 100%, rgb(255 140 63/.22), transparent 70%), var(--bg) }}
main {{ width:100%; max-width:26rem; padding:40px 32px; text-align:center; background:var(--card); border:1px solid var(--line); border-radius:20px }}
svg {{ width:72px; height:72px }}
h1 {{ margin-top:20px; font-size:28px; line-height:1.2; letter-spacing:-.02em }}
p {{ margin-top:10px; color:var(--ink2) }}
a {{ display:inline-block; margin-top:24px; padding:12px 24px; border-radius:12px; background:#43bdf7; color:#0c1521; font-weight:600; text-decoration:none }}
</style></head><body><main>{MARK}<h1>{title}</h1><p>{message}</p>{back}</main>{script}</body></html>"#
    )
}

fn respond(mut stream: TcpStream, status: &str, title: &str, message: &str, done: bool) {
    let page = page(title, message, done);
    // The browser tab is a courtesy; failing to fill it changes nothing.
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}",
        page.len()
    );
}

fn wait_for_code(listener: &TcpListener, patience: Duration) -> Result<String, String> {
    listener
        .set_nonblocking(true)
        .map_err(|error| error.to_string())?;
    let deadline = Instant::now() + patience;
    loop {
        let mut stream = match listener.accept() {
            Ok((stream, _)) => stream,
            Err(error) if error.kind() == ErrorKind::WouldBlock => {
                if Instant::now() > deadline {
                    return Err("Sign-in was not finished in the browser.".into());
                }
                std::thread::sleep(Duration::from_millis(100));
                continue;
            }
            Err(error) => return Err(error.to_string()),
        };
        let mut head = [0u8; 4096];
        let read = stream
            .set_nonblocking(false)
            .and_then(|()| stream.set_read_timeout(Some(Duration::from_secs(2))))
            .and_then(|()| stream.read(&mut head))
            .unwrap_or(0);
        let text = String::from_utf8_lossy(&head[..read]).into_owned();
        let Some(query) = text
            .strip_prefix("GET /callback?")
            .and_then(|rest| rest.split(' ').next())
        else {
            // A favicon request, or something else that wandered in.
            respond(
                stream,
                "404 Not Found",
                "Nothing here",
                "You can close this tab.",
                false,
            );
            continue;
        };
        let value = |name: &str| {
            query.split('&').find_map(|pair| {
                pair.split_once('=')
                    .filter(|(key, _)| *key == name)
                    .map(|(_, value)| decode(value))
            })
        };
        if let Some(code) = value("code") {
            respond(
                stream,
                "200 OK",
                "Back to CiraFlix",
                if cfg!(target_os = "android") {
                    "Return to CiraFlix to finish signing in."
                } else {
                    "Your browser's part is done, and the app is finishing the sign-in. If this tab stays open, you can close it."
                },
                true,
            );
            return Ok(code);
        }
        respond(
            stream,
            "200 OK",
            "Sign-in did not finish",
            "Nothing changed. Close this tab and try again from CiraFlix.",
            false,
        );
        return Err(value("error_description").unwrap_or_else(|| "Sign-in was cancelled.".into()));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_unreachable_server_is_tried_again_and_a_refusal_is_not() {
        let mut calls = 0;
        let reached = until_reached(Duration::from_secs(5), || {
            calls += 1;
            if calls < 3 {
                Err(Failure::local("offline"))
            } else {
                Ok(Value::Null)
            }
        });
        assert!(reached.is_ok() && calls == 3);

        calls = 0;
        let refused = until_reached(Duration::from_secs(5), || {
            calls += 1;
            Err(Failure {
                status: 400,
                message: "used code".into(),
            })
        });
        assert!(refused.is_err() && calls == 1);
    }
}
