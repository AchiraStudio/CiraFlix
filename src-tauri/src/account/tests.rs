use super::*;
use crate::library::{apply, Change};

fn device() -> Library {
    Library::memory()
}

fn send(library: &Library, changes: Value) {
    let changes: Vec<Change> = serde_json::from_value(changes).unwrap();
    library.with(|db| apply(db, &changes)).unwrap();
}

/// The library as comparable JSON, without the parts that stay on one device.
fn contents(library: &Library) -> Value {
    let snapshot = library.with(library::snapshot).unwrap();
    let mut value = serde_json::to_value(snapshot).unwrap();
    for list in value.as_object_mut().unwrap().values_mut() {
        list.as_array_mut().unwrap().sort_by_key(Value::to_string);
    }
    value
}

fn title(id: i64) -> Value {
    json!({ "op": "title", "type": "movie", "id": id, "title": format!("Film {id}"), "poster": "/p.jpg",
            "backdrop": null, "year": 2001, "rating": 7.5, "genres": "28", "runtime": 100 })
}

fn episode(number: i64, at: i64) -> Value {
    json!({ "op": "progress", "type": "tv", "id": 9, "season": 1, "episode": number, "position": 30.5, "duration": 100.0, "at": at })
}

/// One of every kind of thing that syncs.
fn everything() -> Value {
    json!([
        title(1),
        { "op": "title", "type": "tv", "id": 9, "title": "Show", "poster": null, "backdrop": null, "year": null, "rating": null },
        { "op": "mark", "kind": "watchlist", "type": "movie", "id": 1, "at": 10, "on": true },
        episode(1, 11), episode(2, 12),
        { "op": "view", "type": "movie", "id": 1, "at": 13 },
        { "op": "collection", "id": "3f0e", "name": "Rainy", "description": "Wet", "archived": true, "at": 14 },
        { "op": "item", "collection": "3f0e", "type": "movie", "id": 1, "at": 15, "on": true, "position": 0.0 },
        { "op": "note", "type": "movie", "id": 1, "rating": 8, "body": "Good", "spoiler": true, "at": 16 },
        { "op": "setting", "name": "autoplay", "value": "false", "at": 17 },
    ])
}

/// What one device would upload, fed straight into another: the server only stores it.
fn carry(from: &Library, to: &Library) -> usize {
    let records = from.with(|db| sync::pending(db, 0, 500)).unwrap();
    let count = records.len();
    let records = serde_json::from_value(serde_json::to_value(&records).unwrap()).unwrap();
    to.with(|db| sync::absorb(db, records, 0)).unwrap();
    from.with(|db| db.execute("DELETE FROM outbox", []))
        .unwrap();
    count
}

#[test]
fn changes_are_only_tracked_once_an_account_has_the_library() {
    let library = device();
    send(&library, everything());
    assert_eq!(library.with(|db| sync::waiting(db)).unwrap(), 0);
    start(&library, "user", false).unwrap();
    assert_eq!(library.with(|db| sync::waiting(db)).unwrap(), 10);
}

#[test]
fn every_kind_of_record_and_its_deletion_reaches_another_device() {
    let (a, b) = (device(), device());
    start(&a, "user", false).unwrap();
    start(&b, "user", true).unwrap();
    send(&a, everything());
    carry(&a, &b);
    assert_eq!(contents(&a), contents(&b));

    send(
        &a,
        json!([
            { "op": "mark", "kind": "watchlist", "type": "movie", "id": 1, "at": 20, "on": false },
            { "op": "forget", "type": "tv", "id": 9, "season": 1, "episode": 2 },
            { "op": "note", "type": "movie", "id": 1, "rating": null, "body": "", "spoiler": false, "at": 21 },
            { "op": "deleteCollection", "id": "3f0e" },
        ]),
    );
    // The collection and the item inside it are both told about.
    assert_eq!(carry(&a, &b), 5);
    assert_eq!(contents(&a), contents(&b));

    send(&a, json!([{ "op": "clearAll" }]));
    carry(&a, &b);
    let cleared = contents(&b);
    for list in ["titles", "progress", "views"] {
        assert_eq!(cleared[list], json!([]), "{list}");
    }
    assert_eq!(
        cleared["settings"].as_array().unwrap().len(),
        1,
        "preferences stay"
    );
}

#[test]
fn a_newer_change_waiting_here_is_not_overwritten() {
    let library = device();
    start(&library, "user", false).unwrap();
    send(
        &library,
        json!([title(1), { "op": "mark", "kind": "favorite", "type": "movie", "id": 1, "at": 5, "on": true }]),
    );
    let now = library::now();
    let removal = |at| {
        vec![sync::Record {
            kind: "mark".into(),
            key: "favorite:movie:1".into(),
            data: json!({}),
            at,
            deleted: true,
        }]
    };
    let marks = |library: &Library| contents(library)["marks"].as_array().unwrap().len();

    assert_eq!(
        library
            .with(|db| sync::absorb(db, removal(now - 60_000), 0))
            .unwrap(),
        0
    );
    assert_eq!(marks(&library), 1);
    assert_eq!(
        library
            .with(|db| sync::absorb(db, removal(now + 60_000), 0))
            .unwrap(),
        1
    );
    assert_eq!(marks(&library), 0);
    assert_eq!(
        library.with(|db| sync::waiting(db)).unwrap(),
        1,
        "the title is still to be sent"
    );
}

#[test]
fn a_record_that_cannot_apply_does_not_stop_the_rest() {
    let library = device();
    let record = |kind: &str, key: &str, data: Value| sync::Record {
        kind: kind.into(),
        key: key.into(),
        data,
        at: 1,
        deleted: false,
    };
    let records = vec![
        record("mark", "watchlist:movie:404", json!({ "at": 1 })), // no such title
        record("nonsense", "x", json!({})),
        record(
            "title",
            "movie:1",
            json!({ "title": "Kept", "poster": null, "backdrop": null, "year": null, "rating": null, "genres": null, "runtime": null }),
        ),
    ];
    assert_eq!(library.with(|db| sync::absorb(db, records, 0)).unwrap(), 1);
    assert_eq!(contents(&library)["titles"][0]["title"], "Kept");
}

#[test]
fn replacing_starts_from_an_empty_library() {
    let library = device();
    send(&library, everything());
    start(&library, "user", true).unwrap();
    assert!(!library.with(|db| library::has_data(db)).unwrap());
    assert_eq!(library.with(|db| sync::waiting(db)).unwrap(), 0);
}

#[cfg(desktop)]
#[test]
fn browser_sign_in_exchanges_the_code_with_the_matching_verifier() {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    use sha2::{Digest, Sha256};
    use std::io::{Read, Write};
    use std::net::{TcpListener, TcpStream};
    use std::sync::mpsc;

    // Stands in for the account service's token endpoint.
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    let base: &'static str = format!("http://{}", server.local_addr().unwrap()).leak();
    let (sent, received) = mpsc::channel();
    std::thread::spawn(move || {
        let (mut stream, _) = server.accept().unwrap();
        let mut request = String::new();
        let mut chunk = [0u8; 4096];
        while !request.contains("code_verifier") || !request.ends_with('}') {
            let read = stream.read(&mut chunk).unwrap();
            request.push_str(std::str::from_utf8(&chunk[..read]).unwrap());
        }
        sent.send(request).unwrap();
        stream
            .write_all(
                b"HTTP/1.1 200 OK\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"ok\":true}",
            )
            .unwrap();
    });

    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let (asked, address) = mpsc::channel();
    let reply = oauth::with(
        &Api::new(base),
        "github",
        listener,
        Duration::from_secs(10),
        |url| {
            asked.send(url.to_string()).unwrap();
            // The browser: a stray request first, then the redirect back.
            std::thread::spawn(move || {
                for path in ["/favicon.ico", "/callback?code=abc123&state=x"] {
                    let mut browser = TcpStream::connect(("127.0.0.1", port)).unwrap();
                    write!(browser, "GET {path} HTTP/1.1\r\nHost: x\r\n\r\n").unwrap();
                    let _ = browser.read_to_end(&mut Vec::new());
                }
            });
            Ok(())
        },
    )
    .unwrap();

    assert_eq!(reply["ok"], true);
    let url = address.recv().unwrap();
    assert!(
        url.contains("provider=github") && url.contains(&format!("127.0.0.1%3A{port}%2Fcallback"))
    );
    let request = received.recv().unwrap();
    let body: Value = serde_json::from_str(&request[request.find('{').unwrap()..]).unwrap();
    assert_eq!(body["auth_code"], "abc123");
    let verifier = body["code_verifier"].as_str().unwrap();
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    assert!(url.contains(&format!("code_challenge={challenge}&")));
}

/// Two devices and one throwaway account against the real project. Run with
/// `cargo test -- --ignored`; the account is deleted at the end.
#[test]
#[ignore = "talks to the live account service"]
fn two_devices_sync_through_the_real_service() {
    let api = Api::new(URL);
    let email = format!("ciraflix-test-{}@example.com", library::now());
    let body = json!({ "email": email, "password": format!("pw-{}-{}", library::now(), std::process::id()) });
    let tokens: Tokens =
        serde_json::from_value(api.request("/auth/v1/signup", None, Some(&body)).unwrap()).unwrap();
    let (token, user) = (tokens.access_token.as_str(), tokens.user.id.as_str());

    let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let sync = |library: &Library| exchange(&api, library, token).unwrap();
        // A guest with a library, merging it into a new account.
        let a = device();
        send(&a, everything());
        start(&a, user, false).unwrap();
        sync(&a);
        assert_eq!(a.with(|db| sync::waiting(db)).unwrap(), 0);

        // A second device takes the account's.
        let b = device();
        start(&b, user, true).unwrap();
        assert!(sync(&b), "something arrived");
        assert_eq!(contents(&a), contents(&b));

        // B edits and deletes while A is away.
        send(
            &b,
            json!([
                { "op": "mark", "kind": "watchlist", "type": "movie", "id": 1, "at": 30, "on": false },
                { "op": "forget", "type": "tv", "id": 9, "season": 1, "episode": 1 },
                { "op": "note", "type": "movie", "id": 1, "rating": 9, "body": "Better", "spoiler": false, "at": 31 },
            ]),
        );
        sync(&b);
        assert!(sync(&a));
        assert_eq!(contents(&a), contents(&b));
        assert!(
            !sync(&a) || contents(&a) == contents(&b),
            "a second pass changes nothing"
        );

        // Both change the same note; the later change wins on both.
        send(
            &a,
            json!([{ "op": "note", "type": "movie", "id": 1, "rating": 3, "body": "older", "spoiler": false, "at": 40 }]),
        );
        std::thread::sleep(Duration::from_millis(1100));
        send(
            &b,
            json!([{ "op": "note", "type": "movie", "id": 1, "rating": 4, "body": "newer", "spoiler": false, "at": 41 }]),
        );
        sync(&b);
        sync(&a);
        sync(&b);
        assert_eq!(contents(&a)["notes"][0]["body"], "newer");
        assert_eq!(contents(&a), contents(&b));
    }));

    api.request(
        "/functions/v1/delete-account",
        Some(token),
        Some(&json!({})),
    )
    .unwrap();
    outcome.unwrap();
}

#[test]
fn large_changes_go_in_smaller_requests() {
    let library = device();
    library.with(|db| sync::set(db, "user", "someone")).unwrap();
    let long = "x".repeat(600_000);
    let film = |id: i64| {
        json!({ "op": "title", "type": "movie", "id": id, "title": long, "poster": null,
                                 "backdrop": null, "year": null, "rating": null })
    };
    send(&library, json!([film(1), film(2)]));

    let batch = library.with(|db| sync::pending(db, 0, 500)).unwrap();
    assert_eq!(batch.len(), 1);
    library.with(|db| sync::acknowledge(db, &batch, 0)).unwrap();
    assert_eq!(
        library.with(|db| sync::pending(db, 0, 500)).unwrap().len(),
        1
    );
}

#[test]
fn a_profile_takes_only_what_it_can_show() {
    let user: User = serde_json::from_value(json!({
        "id": "u",
        "user_metadata": { "full_name": "  ", "name": "x".repeat(200), "avatar_url": "https://evil.example/a.png" },
        "app_metadata": { "providers": ["github", "google"] },
    }))
    .unwrap();
    assert_eq!(user.name().unwrap().len(), 80);
    assert_eq!(user.picture(), None);
    assert_eq!(user.providers(), ["github", "google"]);

    let url = "https://avatars.githubusercontent.com/u/1";
    let user: User =
        serde_json::from_value(json!({ "id": "u", "user_metadata": { "avatar_url": url } }))
            .unwrap();
    assert_eq!(user.picture().as_deref(), Some(url));
    assert_eq!(user.name(), None);
}
