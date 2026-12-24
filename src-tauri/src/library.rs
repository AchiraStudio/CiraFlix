//! The library: watchlist, favourites, history, progress and collections, kept
//! in SQLite on this device. The web layer sends typed changes, never SQL.

use rusqlite::{params, Connection, Row};
use serde::{Deserialize, Serialize};
use std::{
    path::Path,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::State;

pub mod sync;

/// Each entry upgrades the database by one version. Only ever append.
const MIGRATIONS: &[&str] = &[
    "
    CREATE TABLE title (
        type     TEXT    NOT NULL CHECK (type IN ('movie', 'tv')),
        id       INTEGER NOT NULL,
        title    TEXT    NOT NULL,
        poster   TEXT,
        backdrop TEXT,
        year     INTEGER,
        rating   REAL,
        PRIMARY KEY (type, id)
    );
    CREATE TABLE mark (
        kind TEXT    NOT NULL CHECK (kind IN ('watchlist', 'favorite', 'watched', 'hidden')),
        type TEXT    NOT NULL,
        id   INTEGER NOT NULL,
        at   INTEGER NOT NULL,
        PRIMARY KEY (kind, type, id),
        FOREIGN KEY (type, id) REFERENCES title (type, id)
    );
    CREATE TABLE progress (
        type     TEXT    NOT NULL,
        id       INTEGER NOT NULL,
        season   INTEGER NOT NULL,
        episode  INTEGER NOT NULL,
        position REAL    NOT NULL,
        duration REAL    NOT NULL,
        at       INTEGER NOT NULL,
        PRIMARY KEY (type, id, season, episode),
        FOREIGN KEY (type, id) REFERENCES title (type, id)
    );
    CREATE INDEX progress_at ON progress (at);
    CREATE TABLE view (
        type TEXT    NOT NULL,
        id   INTEGER NOT NULL,
        at   INTEGER NOT NULL,
        PRIMARY KEY (type, id),
        FOREIGN KEY (type, id) REFERENCES title (type, id)
    );
    CREATE TABLE collection (
        id   TEXT    PRIMARY KEY,
        name TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
        at   INTEGER NOT NULL
    );
    CREATE TABLE item (
        collection TEXT    NOT NULL REFERENCES collection (id) ON DELETE CASCADE,
        type       TEXT    NOT NULL,
        id         INTEGER NOT NULL,
        at         INTEGER NOT NULL,
        PRIMARY KEY (collection, type, id),
        FOREIGN KEY (type, id) REFERENCES title (type, id)
    );
",
    "
    ALTER TABLE title ADD COLUMN genres TEXT;
    ALTER TABLE title ADD COLUMN runtime INTEGER;
    ALTER TABLE collection ADD COLUMN description TEXT NOT NULL DEFAULT '';
    ALTER TABLE collection ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE item ADD COLUMN position REAL;
    CREATE TABLE note (
        type    TEXT    NOT NULL,
        id      INTEGER NOT NULL,
        rating  INTEGER CHECK (rating BETWEEN 1 AND 10),
        body    TEXT    NOT NULL CHECK (length(body) <= 4000),
        spoiler INTEGER NOT NULL,
        at      INTEGER NOT NULL,
        PRIMARY KEY (type, id),
        FOREIGN KEY (type, id) REFERENCES title (type, id)
    );
",
    "
    CREATE TABLE setting (
        name  TEXT    PRIMARY KEY,
        value TEXT    NOT NULL,
        at    INTEGER NOT NULL
    );
    CREATE TABLE outbox (
        kind    TEXT    NOT NULL,
        key     TEXT    NOT NULL,
        data    TEXT    NOT NULL,
        deleted INTEGER NOT NULL,
        at      INTEGER NOT NULL,
        PRIMARY KEY (kind, key)
    );
    CREATE TABLE sync (
        name  TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
",
];

/// Recently viewed pages kept.
const VIEW_LIMIT: u32 = 200;

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Title {
    r#type: String,
    id: i64,
    title: String,
    poster: Option<String>,
    backdrop: Option<String>,
    year: Option<i64>,
    rating: Option<f64>,
    /// TMDB genre ids, comma separated.
    genres: Option<String>,
    /// Minutes: the film, or one episode.
    runtime: Option<i64>,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Mark {
    kind: String,
    r#type: String,
    id: i64,
    at: i64,
}

/// Films use season and episode 0.
#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Progress {
    r#type: String,
    id: i64,
    season: i64,
    episode: i64,
    position: f64,
    duration: f64,
    at: i64,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Viewed {
    r#type: String,
    id: i64,
    at: i64,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Collection {
    id: String,
    name: String,
    at: i64,
    #[serde(default)]
    description: String,
    #[serde(default)]
    archived: bool,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Item {
    collection: String,
    r#type: String,
    id: i64,
    at: i64,
    /// Where the viewer moved it to; unmoved items have none.
    position: Option<f64>,
}

/// What the viewer thinks of a title. Private to them.
#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Note {
    r#type: String,
    id: i64,
    rating: Option<i64>,
    body: String,
    spoiler: bool,
    at: i64,
}

/// A preference that follows the account. The value is JSON.
#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Setting {
    name: String,
    value: String,
    at: i64,
}

#[derive(Serialize, Debug, Default)]
pub struct Snapshot {
    titles: Vec<Title>,
    marks: Vec<Mark>,
    progress: Vec<Progress>,
    views: Vec<Viewed>,
    collections: Vec<Collection>,
    items: Vec<Item>,
    notes: Vec<Note>,
    settings: Vec<Setting>,
}

#[derive(Deserialize, Debug)]
#[serde(tag = "op", rename_all = "camelCase")]
pub enum Change {
    /// Adds a title or refreshes it, keeping what a sparser update lacks.
    Title(Title),
    Mark {
        #[serde(flatten)]
        mark: Mark,
        on: bool,
    },
    Progress(Progress),
    /// Drops a title's watch progress, or one episode's when it is named.
    Forget {
        r#type: String,
        id: i64,
        season: Option<i64>,
        episode: Option<i64>,
    },
    View(Viewed),
    /// Creates a collection or renames it.
    Collection(Collection),
    DeleteCollection {
        id: String,
    },
    Item {
        #[serde(flatten)]
        item: Item,
        on: bool,
    },
    /// Writes a rating and note, or removes the record when both are empty.
    Note(Note),
    Setting(Setting),
    /// Progress, watched marks and viewed pages. Lists stay.
    ClearHistory,
    ClearAll,
}

pub struct Library(Result<Mutex<Connection>, String>);

impl Library {
    /// A library that cannot be opened reports why on use instead of stopping the app.
    pub fn open(path: &Path) -> Self {
        Library(open(path).map(Mutex::new))
    }

    #[cfg(test)]
    pub(crate) fn memory() -> Self {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch("PRAGMA foreign_keys = ON;")
            .unwrap();
        migrate(&mut connection).unwrap();
        Library(Ok(Mutex::new(connection)))
    }

    pub fn unavailable(reason: String) -> Self {
        Library(Err(reason))
    }

    pub(crate) fn with<T>(
        &self,
        work: impl FnOnce(&mut Connection) -> rusqlite::Result<T>,
    ) -> Result<T, String> {
        let connection = self.0.as_ref().map_err(Clone::clone)?;
        let mut connection = connection
            .lock()
            .map_err(|_| "The library is stuck".to_string())?;
        work(&mut connection).map_err(|error| error.to_string())
    }
}

fn open(path: &Path) -> Result<Connection, String> {
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder).map_err(|error| error.to_string())?;
    }
    let mut connection = Connection::open(path).map_err(|error| error.to_string())?;
    connection
        .execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")
        .map_err(|error| error.to_string())?;
    migrate(&mut connection)?;
    Ok(connection)
}

fn migrate(connection: &mut Connection) -> Result<(), String> {
    let text = |error: rusqlite::Error| error.to_string();
    let version: u32 = connection
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(text)?;
    if version as usize > MIGRATIONS.len() {
        return Err("This library was saved by a newer CiraFlix. Update the app.".into());
    }
    for (next, sql) in (1u32..).zip(MIGRATIONS).skip(version as usize) {
        let transaction = connection.transaction().map_err(text)?;
        transaction.execute_batch(sql).map_err(text)?;
        transaction
            .pragma_update(None, "user_version", next)
            .map_err(text)?;
        transaction.commit().map_err(text)?;
    }
    Ok(())
}

fn rows<T>(
    connection: &Connection,
    sql: &str,
    read: impl FnMut(&Row) -> rusqlite::Result<T>,
) -> rusqlite::Result<Vec<T>> {
    connection.prepare(sql)?.query_map([], read)?.collect()
}

pub(crate) fn snapshot(connection: &mut Connection) -> rusqlite::Result<Snapshot> {
    Ok(Snapshot {
        titles: rows(
            connection,
            "SELECT type, id, title, poster, backdrop, year, rating, genres, runtime FROM title",
            |r| {
                Ok(Title {
                    r#type: r.get(0)?,
                    id: r.get(1)?,
                    title: r.get(2)?,
                    poster: r.get(3)?,
                    backdrop: r.get(4)?,
                    year: r.get(5)?,
                    rating: r.get(6)?,
                    genres: r.get(7)?,
                    runtime: r.get(8)?,
                })
            },
        )?,
        marks: rows(connection, "SELECT kind, type, id, at FROM mark", |r| {
            Ok(Mark {
                kind: r.get(0)?,
                r#type: r.get(1)?,
                id: r.get(2)?,
                at: r.get(3)?,
            })
        })?,
        progress: rows(
            connection,
            "SELECT type, id, season, episode, position, duration, at FROM progress",
            |r| {
                Ok(Progress {
                    r#type: r.get(0)?,
                    id: r.get(1)?,
                    season: r.get(2)?,
                    episode: r.get(3)?,
                    position: r.get(4)?,
                    duration: r.get(5)?,
                    at: r.get(6)?,
                })
            },
        )?,
        views: rows(connection, "SELECT type, id, at FROM view", |r| {
            Ok(Viewed {
                r#type: r.get(0)?,
                id: r.get(1)?,
                at: r.get(2)?,
            })
        })?,
        collections: rows(
            connection,
            "SELECT id, name, at, description, archived FROM collection",
            |r| {
                Ok(Collection {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    at: r.get(2)?,
                    description: r.get(3)?,
                    archived: r.get(4)?,
                })
            },
        )?,
        items: rows(
            connection,
            "SELECT collection, type, id, at, position FROM item",
            |r| {
                Ok(Item {
                    collection: r.get(0)?,
                    r#type: r.get(1)?,
                    id: r.get(2)?,
                    at: r.get(3)?,
                    position: r.get(4)?,
                })
            },
        )?,
        notes: rows(
            connection,
            "SELECT type, id, rating, body, spoiler, at FROM note",
            |r| {
                Ok(Note {
                    r#type: r.get(0)?,
                    id: r.get(1)?,
                    rating: r.get(2)?,
                    body: r.get(3)?,
                    spoiler: r.get(4)?,
                    at: r.get(5)?,
                })
            },
        )?,
        settings: rows(connection, "SELECT name, value, at FROM setting", |r| {
            Ok(Setting {
                name: r.get(0)?,
                value: r.get(1)?,
                at: r.get(2)?,
            })
        })?,
    })
}

/// Everything that belongs to whoever uses this device, preferences included.
pub(crate) fn wipe(db: &Connection) -> rusqlite::Result<()> {
    write(db, &Change::ClearAll)?;
    db.execute("DELETE FROM setting", [])?;
    Ok(())
}

pub(crate) fn has_data(db: &Connection) -> rusqlite::Result<bool> {
    db.query_row(
        "SELECT EXISTS (SELECT 1 FROM title) OR EXISTS (SELECT 1 FROM collection)",
        [],
        |row| row.get(0),
    )
}

pub(crate) fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.as_millis() as i64)
}

/// All of the changes, or none of them.
pub(crate) fn apply(connection: &mut Connection, changes: &[Change]) -> rusqlite::Result<()> {
    let db = connection.transaction()?;
    let tracked = sync::tracking(&db)?;
    for change in changes {
        let touched = if tracked {
            sync::affected(&db, change)?
        } else {
            Vec::new()
        };
        write(&db, change)?;
        sync::record(&db, &touched, now())?;
    }
    db.commit()
}

/// One change, with nothing noted for the account.
fn write(db: &Connection, change: &Change) -> rusqlite::Result<()> {
    match change {
        Change::Title(t) => db.execute(
            "INSERT INTO title (type, id, title, poster, backdrop, year, rating, genres, runtime)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT (type, id) DO UPDATE SET
                title = excluded.title,
                poster = coalesce(excluded.poster, poster),
                backdrop = coalesce(excluded.backdrop, backdrop),
                year = coalesce(excluded.year, year),
                rating = coalesce(excluded.rating, rating),
                genres = coalesce(excluded.genres, genres),
                runtime = coalesce(excluded.runtime, runtime)",
            params![t.r#type, t.id, t.title, t.poster, t.backdrop, t.year, t.rating, t.genres, t.runtime],
        )?,
        Change::Mark { mark: m, on: true } => db.execute(
            "INSERT OR REPLACE INTO mark (kind, type, id, at) VALUES (?1, ?2, ?3, ?4)",
            params![m.kind, m.r#type, m.id, m.at],
        )?,
        Change::Mark { mark: m, on: false } => db.execute(
            "DELETE FROM mark WHERE kind = ?1 AND type = ?2 AND id = ?3",
            params![m.kind, m.r#type, m.id],
        )?,
        Change::Progress(p) => db.execute(
            "INSERT OR REPLACE INTO progress (type, id, season, episode, position, duration, at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![p.r#type, p.id, p.season, p.episode, p.position, p.duration, p.at],
        )?,
        Change::Forget {
            r#type,
            id,
            season,
            episode,
        } => db.execute(
            "DELETE FROM progress WHERE type = ?1 AND id = ?2
             AND (?3 IS NULL OR season = ?3) AND (?4 IS NULL OR episode = ?4)",
            params![r#type, id, season, episode],
        )?,
        Change::View(v) => {
            db.execute(
                "INSERT OR REPLACE INTO view (type, id, at) VALUES (?1, ?2, ?3)",
                params![v.r#type, v.id, v.at],
            )?;
            db.execute(
                "DELETE FROM view WHERE (type, id) NOT IN
                   (SELECT type, id FROM view ORDER BY at DESC LIMIT ?1)",
                params![VIEW_LIMIT],
            )?
        }
        Change::Collection(c) => db.execute(
            "INSERT INTO collection (id, name, at, description, archived) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT (id) DO UPDATE SET name = excluded.name,
                description = excluded.description, archived = excluded.archived",
            params![c.id, c.name, c.at, c.description, c.archived],
        )?,
        Change::DeleteCollection { id } => {
            db.execute("DELETE FROM collection WHERE id = ?1", params![id])?
        }
        Change::Item { item: i, on: true } => db.execute(
            "INSERT OR REPLACE INTO item (collection, type, id, at, position) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![i.collection, i.r#type, i.id, i.at, i.position],
        )?,
        Change::Item { item: i, on: false } => db.execute(
            "DELETE FROM item WHERE collection = ?1 AND type = ?2 AND id = ?3",
            params![i.collection, i.r#type, i.id],
        )?,
        Change::Note(n) if n.rating.is_none() && n.body.is_empty() => db.execute(
            "DELETE FROM note WHERE type = ?1 AND id = ?2",
            params![n.r#type, n.id],
        )?,
        Change::Note(n) => db.execute(
            "INSERT OR REPLACE INTO note (type, id, rating, body, spoiler, at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![n.r#type, n.id, n.rating, n.body, n.spoiler, n.at],
        )?,
        Change::Setting(s) => db.execute(
            "INSERT INTO setting (name, value, at) VALUES (?1, ?2, ?3)
             ON CONFLICT (name) DO UPDATE SET value = excluded.value, at = excluded.at
             WHERE excluded.at >= setting.at",
            params![s.name, s.value, s.at],
        )?,
        Change::ClearHistory => {
            db.execute_batch(
                "DELETE FROM progress; DELETE FROM view; DELETE FROM mark WHERE kind = 'watched';",
            )?;
            0
        }
        Change::ClearAll => {
            db.execute_batch(
                "DELETE FROM progress; DELETE FROM view; DELETE FROM mark;
                 DELETE FROM item; DELETE FROM collection; DELETE FROM note; DELETE FROM title;",
            )?;
            0
        }
    };
    Ok(())
}

#[tauri::command(async)]
pub fn library_load(library: State<'_, Library>) -> Result<Snapshot, String> {
    library.with(snapshot)
}

#[tauri::command(async)]
pub fn library_apply(library: State<'_, Library>, changes: Vec<Change>) -> Result<(), String> {
    library.with(|connection| apply(connection, &changes))
}

/// The space the library takes on disk, in bytes.
#[tauri::command(async)]
pub fn library_size(library: State<'_, Library>) -> Result<i64, String> {
    library.with(|connection| {
        connection.query_row(
            "SELECT page_count * page_size FROM pragma_page_count(), pragma_page_size()",
            [],
            |row| row.get(0),
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn memory() -> Connection {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch("PRAGMA foreign_keys = ON;")
            .unwrap();
        migrate(&mut connection).unwrap();
        connection
    }

    fn send(connection: &mut Connection, changes: serde_json::Value) -> rusqlite::Result<()> {
        let changes: Vec<Change> = serde_json::from_value(changes).unwrap();
        apply(connection, &changes)
    }

    fn film(poster: serde_json::Value) -> serde_json::Value {
        json!({ "op": "title", "type": "movie", "id": 1, "title": "Film", "poster": poster, "backdrop": null, "year": null, "rating": null })
    }

    #[test]
    fn stores_and_returns_what_the_app_sends() {
        let db = &mut memory();
        send(db, json!([
            film(json!("/p.jpg")),
            film(json!(null)),
            { "op": "mark", "kind": "watchlist", "type": "movie", "id": 1, "at": 5, "on": true },
            { "op": "progress", "type": "movie", "id": 1, "season": 0, "episode": 0, "position": 10.5, "duration": 100.0, "at": 6 },
            { "op": "view", "type": "movie", "id": 1, "at": 7 },
            { "op": "collection", "id": "c1", "name": "Rainy days", "at": 8 },
            { "op": "item", "collection": "c1", "type": "movie", "id": 1, "at": 9, "on": true },
        ]))
        .unwrap();
        let saved = snapshot(db).unwrap();
        assert_eq!(saved.titles[0].poster.as_deref(), Some("/p.jpg"));
        assert_eq!(
            (
                saved.marks.len(),
                saved.progress.len(),
                saved.views.len(),
                saved.items.len()
            ),
            (1, 1, 1, 1)
        );

        send(db, json!([{ "op": "clearHistory" }])).unwrap();
        let saved = snapshot(db).unwrap();
        assert_eq!(
            (saved.marks.len(), saved.progress.len(), saved.items.len()),
            (1, 0, 1)
        );

        send(db, json!([{ "op": "deleteCollection", "id": "c1" }])).unwrap();
        assert!(snapshot(db).unwrap().items.is_empty());
        send(db, json!([{ "op": "clearAll" }])).unwrap();
        assert!(snapshot(db).unwrap().titles.is_empty());
    }

    #[test]
    fn forgets_one_episode_or_the_whole_title() {
        let db = &mut memory();
        let episode = |number| json!({ "op": "progress", "type": "tv", "id": 2, "season": 1, "episode": number, "position": 1.0, "duration": 1.0, "at": 1 });
        send(db, json!([
            { "op": "title", "type": "tv", "id": 2, "title": "Show", "poster": null, "backdrop": null, "year": null, "rating": null },
            episode(1), episode(2), episode(3),
            { "op": "forget", "type": "tv", "id": 2, "season": 1, "episode": 2 },
        ]))
        .unwrap();
        assert_eq!(snapshot(db).unwrap().progress.len(), 2);
        send(db, json!([{ "op": "forget", "type": "tv", "id": 2 }])).unwrap();
        assert!(snapshot(db).unwrap().progress.is_empty());
    }

    #[test]
    fn upgrades_a_first_version_library_without_losing_it() {
        let mut db = Connection::open_in_memory().unwrap();
        db.execute_batch(MIGRATIONS[0]).unwrap();
        db.execute_batch(
            "INSERT INTO title (type, id, title) VALUES ('movie', 1, 'Old');
             INSERT INTO collection (id, name, at) VALUES ('c', 'Kept', 1);
             INSERT INTO item (collection, type, id, at) VALUES ('c', 'movie', 1, 2);
             PRAGMA user_version = 1;",
        )
        .unwrap();
        migrate(&mut db).unwrap();
        let saved = snapshot(&mut db).unwrap();
        assert_eq!(
            (saved.titles[0].title.as_str(), saved.titles[0].runtime),
            ("Old", None)
        );
        assert_eq!(
            (
                saved.collections[0].description.as_str(),
                saved.collections[0].archived
            ),
            ("", false)
        );
        assert_eq!(saved.items[0].position, None);
    }

    #[test]
    fn keeps_notes_until_both_the_rating_and_the_text_are_gone() {
        let db = &mut memory();
        let note = |rating: serde_json::Value, body: &str| json!({ "op": "note", "type": "movie", "id": 1, "rating": rating, "body": body, "spoiler": false, "at": 1 });
        send(
            db,
            json!([
                film(json!(null)),
                note(json!(8), "Good"),
                note(json!(null), "Still good")
            ]),
        )
        .unwrap();
        assert_eq!(snapshot(db).unwrap().notes[0].body, "Still good");
        assert!(send(db, json!([note(json!(11), "")])).is_err());
        send(db, json!([note(json!(null), "")])).unwrap();
        assert!(snapshot(db).unwrap().notes.is_empty());
    }

    #[test]
    fn a_bad_change_undoes_the_whole_batch() {
        let db = &mut memory();
        let failed = send(
            db,
            json!([
                film(json!(null)),
                { "op": "mark", "kind": "loved", "type": "movie", "id": 1, "at": 5, "on": true },
            ]),
        );
        assert!(failed.is_err());
        assert!(snapshot(db).unwrap().titles.is_empty());
    }

    #[test]
    fn migrating_twice_is_harmless_and_newer_files_are_refused() {
        let db = &mut memory();
        migrate(db).unwrap();
        db.pragma_update(None, "user_version", 99).unwrap();
        assert!(migrate(db).is_err());
    }
}
