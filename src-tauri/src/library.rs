//! The library: watchlist, favourites, history, progress and collections, kept
//! in SQLite on this device. The web layer sends typed changes, never SQL.

use rusqlite::{params, Connection, Row};
use serde::{Deserialize, Serialize};
use std::{path::Path, sync::Mutex};
use tauri::State;

/// Each entry upgrades the database by one version. Only ever append.
const MIGRATIONS: &[&str] = &["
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
"];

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
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Item {
    collection: String,
    r#type: String,
    id: i64,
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
    /// Drops a title's watch progress.
    Forget {
        r#type: String,
        id: i64,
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

    pub fn unavailable(reason: String) -> Self {
        Library(Err(reason))
    }

    fn with<T>(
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

fn snapshot(connection: &mut Connection) -> rusqlite::Result<Snapshot> {
    Ok(Snapshot {
        titles: rows(
            connection,
            "SELECT type, id, title, poster, backdrop, year, rating FROM title",
            |r| {
                Ok(Title {
                    r#type: r.get(0)?,
                    id: r.get(1)?,
                    title: r.get(2)?,
                    poster: r.get(3)?,
                    backdrop: r.get(4)?,
                    year: r.get(5)?,
                    rating: r.get(6)?,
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
        collections: rows(connection, "SELECT id, name, at FROM collection", |r| {
            Ok(Collection {
                id: r.get(0)?,
                name: r.get(1)?,
                at: r.get(2)?,
            })
        })?,
        items: rows(
            connection,
            "SELECT collection, type, id, at FROM item",
            |r| {
                Ok(Item {
                    collection: r.get(0)?,
                    r#type: r.get(1)?,
                    id: r.get(2)?,
                    at: r.get(3)?,
                })
            },
        )?,
    })
}

/// All of the changes, or none of them.
fn apply(connection: &mut Connection, changes: &[Change]) -> rusqlite::Result<()> {
    let db = connection.transaction()?;
    for change in changes {
        match change {
            Change::Title(t) => db.execute(
                "INSERT INTO title (type, id, title, poster, backdrop, year, rating)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                 ON CONFLICT (type, id) DO UPDATE SET
                    title = excluded.title,
                    poster = coalesce(excluded.poster, poster),
                    backdrop = coalesce(excluded.backdrop, backdrop),
                    year = coalesce(excluded.year, year),
                    rating = coalesce(excluded.rating, rating)",
                params![t.r#type, t.id, t.title, t.poster, t.backdrop, t.year, t.rating],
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
            Change::Forget { r#type, id } => db.execute(
                "DELETE FROM progress WHERE type = ?1 AND id = ?2",
                params![r#type, id],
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
                "INSERT INTO collection (id, name, at) VALUES (?1, ?2, ?3)
                 ON CONFLICT (id) DO UPDATE SET name = excluded.name",
                params![c.id, c.name, c.at],
            )?,
            Change::DeleteCollection { id } => {
                db.execute("DELETE FROM collection WHERE id = ?1", params![id])?
            }
            Change::Item { item: i, on: true } => db.execute(
                "INSERT OR REPLACE INTO item (collection, type, id, at) VALUES (?1, ?2, ?3, ?4)",
                params![i.collection, i.r#type, i.id, i.at],
            )?,
            Change::Item { item: i, on: false } => db.execute(
                "DELETE FROM item WHERE collection = ?1 AND type = ?2 AND id = ?3",
                params![i.collection, i.r#type, i.id],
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
                     DELETE FROM item; DELETE FROM collection; DELETE FROM title;",
                )?;
                0
            }
        };
    }
    db.commit()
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
