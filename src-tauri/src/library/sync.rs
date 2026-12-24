//! What this device still has to send to the account, and how what comes back is
//! merged in. Only used while signed in. No networking here.
//!
//! Every synced thing is a `Record`: a kind, a key, and the row's columns as
//! JSON. A change is noted by which keys it touches; the record is then read
//! from the row, and a missing row is a deletion.

use super::{write, Change};
use rusqlite::{params, params_from_iter, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Record {
    pub kind: String,
    pub key: String,
    pub data: Value,
    /// When the change was made, in server time once it leaves the device.
    pub at: i64,
    pub deleted: bool,
}

struct Kind {
    /// Also the table's name.
    name: &'static str,
    /// The columns that identify a row; their values joined by `:` are the key.
    keys: &'static [&'static str],
    /// The other columns, as a JSON object.
    data: &'static str,
}

/// In the order rows must be created: each may refer to the ones before it.
const KINDS: [Kind; 8] = [
    Kind {
        name: "title",
        keys: &["type", "id"],
        data: "json_object('title', title, 'poster', poster, 'backdrop', backdrop, 'year', year,
                           'rating', rating, 'genres', genres, 'runtime', runtime)",
    },
    Kind {
        name: "collection",
        keys: &["id"],
        data: "json_object('name', name, 'at', at, 'description', description,
                           'archived', json(CASE archived WHEN 0 THEN 'false' ELSE 'true' END))",
    },
    Kind {
        name: "mark",
        keys: &["kind", "type", "id"],
        data: "json_object('at', at)",
    },
    Kind {
        name: "progress",
        keys: &["type", "id", "season", "episode"],
        data: "json_object('position', position, 'duration', duration, 'at', at)",
    },
    Kind {
        name: "view",
        keys: &["type", "id"],
        data: "json_object('at', at)",
    },
    Kind {
        name: "item",
        keys: &["collection", "type", "id"],
        data: "json_object('at', at, 'position', position)",
    },
    Kind {
        name: "note",
        keys: &["type", "id"],
        data: "json_object('rating', rating, 'body', body,
                           'spoiler', json(CASE spoiler WHEN 0 THEN 'false' ELSE 'true' END), 'at', at)",
    },
    Kind {
        name: "setting",
        keys: &["name"],
        data: "json_object('value', value, 'at', at)",
    },
];

fn rank(name: &str) -> Option<usize> {
    KINDS.iter().position(|kind| kind.name == name)
}

/// `column = ?1 AND column = ?2 …` for a kind's key.
fn matching(kind: &Kind) -> String {
    let parts: Vec<String> = kind
        .keys
        .iter()
        .enumerate()
        .map(|(i, column)| format!("{column} = ?{}", i + 1))
        .collect();
    parts.join(" AND ")
}

fn split<'a>(kind: &Kind, key: &'a str) -> Option<Vec<&'a str>> {
    let parts: Vec<&str> = key.split(':').collect();
    (parts.len() == kind.keys.len()).then_some(parts)
}

pub fn get(db: &Connection, name: &str) -> rusqlite::Result<Option<String>> {
    db.query_row("SELECT value FROM sync WHERE name = ?1", [name], |row| {
        row.get(0)
    })
    .optional()
}

pub fn set(db: &Connection, name: &str, value: &str) -> rusqlite::Result<()> {
    db.execute(
        "INSERT OR REPLACE INTO sync (name, value) VALUES (?1, ?2)",
        [name, value],
    )?;
    Ok(())
}

/// Changes are only tracked once an account has this library.
pub fn tracking(db: &Connection) -> rusqlite::Result<bool> {
    Ok(get(db, "user")?.is_some())
}

fn keys_where(
    db: &Connection,
    sql: &str,
    values: &[&dyn rusqlite::ToSql],
) -> rusqlite::Result<Vec<String>> {
    db.prepare(sql)?
        .query_map(values, |row| row.get(0))?
        .collect()
}

/// Every key of a kind, or those matching a condition.
fn all(
    db: &Connection,
    name: &'static str,
    condition: &str,
) -> rusqlite::Result<Vec<(&'static str, String)>> {
    let kind = &KINDS[rank(name).expect("a known kind")];
    let key = kind.keys.join(" || ':' || ");
    let keys = keys_where(db, &format!("SELECT {key} FROM {name} {condition}"), &[])?;
    Ok(keys.into_iter().map(|key| (name, key)).collect())
}

/// The records a change writes or removes. Asked before it is made, while
/// what it removes can still be found.
pub fn affected(db: &Connection, change: &Change) -> rusqlite::Result<Vec<(&'static str, String)>> {
    let one = |kind, key: String| Ok(vec![(kind, key)]);
    match change {
        Change::Title(t) => one("title", format!("{}:{}", t.r#type, t.id)),
        Change::Mark { mark: m, .. } => one("mark", format!("{}:{}:{}", m.kind, m.r#type, m.id)),
        Change::Progress(p) => one(
            "progress",
            format!("{}:{}:{}:{}", p.r#type, p.id, p.season, p.episode),
        ),
        Change::Forget {
            r#type,
            id,
            season,
            episode,
        } => {
            let keys = keys_where(
                db,
                "SELECT type || ':' || id || ':' || season || ':' || episode FROM progress
                 WHERE type = ?1 AND id = ?2
                 AND (?3 IS NULL OR season = ?3) AND (?4 IS NULL OR episode = ?4)",
                params![r#type, id, season, episode],
            )?;
            Ok(keys.into_iter().map(|key| ("progress", key)).collect())
        }
        Change::View(v) => one("view", format!("{}:{}", v.r#type, v.id)),
        Change::Collection(c) => one("collection", c.id.clone()),
        Change::DeleteCollection { id } => {
            let items = keys_where(
                db,
                "SELECT collection || ':' || type || ':' || id FROM item WHERE collection = ?1",
                params![id],
            )?;
            let mut keys: Vec<_> = items.into_iter().map(|key| ("item", key)).collect();
            keys.push(("collection", id.clone()));
            Ok(keys)
        }
        Change::Item { item: i, .. } => {
            one("item", format!("{}:{}:{}", i.collection, i.r#type, i.id))
        }
        Change::Note(n) => one("note", format!("{}:{}", n.r#type, n.id)),
        Change::Setting(s) => one("setting", s.name.clone()),
        Change::ClearHistory => Ok([
            all(db, "progress", "")?,
            all(db, "view", "")?,
            all(db, "mark", "WHERE kind = 'watched'")?,
        ]
        .concat()),
        // Preferences are not part of the library, so erasing it leaves them.
        Change::ClearAll => {
            let mut keys = Vec::new();
            for kind in KINDS.iter().filter(|kind| kind.name != "setting") {
                keys.extend(all(db, kind.name, "")?);
            }
            Ok(keys)
        }
    }
}

/// The row behind a key, as the account stores it.
fn read(db: &Connection, kind: &Kind, key: &str) -> rusqlite::Result<Option<Value>> {
    let Some(parts) = split(kind, key) else {
        return Ok(None);
    };
    let sql = format!(
        "SELECT {} FROM {} WHERE {}",
        kind.data,
        kind.name,
        matching(kind)
    );
    let text: Option<String> = db
        .query_row(&sql, params_from_iter(parts), |row| row.get(0))
        .optional()?;
    Ok(text.and_then(|text| serde_json::from_str(&text).ok()))
}

fn queue(
    db: &Connection,
    name: &str,
    key: &str,
    data: Option<Value>,
    at: i64,
) -> rusqlite::Result<()> {
    let deleted = data.is_none();
    db.execute(
        "INSERT OR REPLACE INTO outbox (kind, key, data, deleted, at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            name,
            key,
            data.unwrap_or_else(|| json!({})).to_string(),
            deleted,
            at
        ],
    )?;
    Ok(())
}

/// Notes, after a change, what now has to be sent.
pub fn record(db: &Connection, keys: &[(&'static str, String)], at: i64) -> rusqlite::Result<()> {
    for (name, key) in keys {
        let kind = &KINDS[rank(name).expect("a known kind")];
        queue(db, name, key, read(db, kind, key)?, at)?;
    }
    Ok(())
}

/// Queues the whole library, for merging it into an account. Each row keeps its
/// own age, so it never overrules something newer already there.
pub fn seed(db: &Connection) -> rusqlite::Result<()> {
    for kind in &KINDS {
        for (name, key) in all(db, kind.name, "")? {
            if let Some(data) = read(db, kind, &key)? {
                // Titles carry no age: whatever the account has wins.
                let at = data.get("at").and_then(Value::as_i64).unwrap_or(1);
                queue(db, name, &key, Some(data), at)?;
            }
        }
    }
    Ok(())
}

/// A request much larger than this can outlast the server's time limit.
const BATCH_BYTES: usize = 1_000_000;

/// The next batch to send, stamped in server time. Never empty while something waits.
pub fn pending(db: &Connection, offset: i64, limit: u32) -> rusqlite::Result<Vec<Record>> {
    let mut statement =
        db.prepare("SELECT kind, key, data, deleted, at FROM outbox ORDER BY at LIMIT ?1")?;
    let mut rows = statement.query([limit])?;
    let mut batch = Vec::new();
    let mut bytes = 0;
    while let Some(row) = rows.next()? {
        let data: String = row.get(2)?;
        bytes += data.len();
        if bytes > BATCH_BYTES && !batch.is_empty() {
            break;
        }
        batch.push(Record {
            kind: row.get(0)?,
            key: row.get(1)?,
            data: serde_json::from_str(&data).unwrap_or_else(|_| json!({})),
            deleted: row.get(3)?,
            at: row.get::<_, i64>(4)? + offset,
        });
    }
    Ok(batch)
}

pub fn waiting(db: &Connection) -> rusqlite::Result<i64> {
    db.query_row("SELECT count(*) FROM outbox", [], |row| row.get(0))
}

/// Drops what was sent, unless it changed again in the meantime.
pub fn acknowledge(db: &Connection, sent: &[Record], offset: i64) -> rusqlite::Result<()> {
    for record in sent {
        db.execute(
            "DELETE FROM outbox WHERE kind = ?1 AND key = ?2 AND at = ?3",
            params![record.kind, record.key, record.at - offset],
        )?;
    }
    Ok(())
}

/// The row's columns and key parts, as the change that writes it.
fn change_of(kind: &Kind, record: &Record) -> Option<Change> {
    let parts = split(kind, &record.key)?;
    let mut fields: Map<String, Value> = record.data.as_object()?.clone();
    for (column, part) in kind.keys.iter().zip(parts) {
        let value = match *column {
            // Collection ids are text; title ids and episode numbers are not.
            "id" if kind.name == "collection" => json!(part),
            "id" | "season" | "episode" => json!(part.parse::<i64>().ok()?),
            _ => json!(part),
        };
        fields.insert((*column).into(), value);
    }
    fields.insert("op".into(), json!(kind.name));
    fields.insert("on".into(), json!(true));
    serde_json::from_value(Value::Object(fields)).ok()
}

fn remove(db: &Connection, kind: &Kind, key: &str) -> rusqlite::Result<()> {
    if let Some(parts) = split(kind, key) {
        let sql = format!("DELETE FROM {} WHERE {}", kind.name, matching(kind));
        db.execute(&sql, params_from_iter(parts))?;
    }
    Ok(())
}

/// Merges records from the account. One with a newer change still waiting here
/// is left alone, to be sent. Returns how many were taken.
pub fn absorb(db: &Connection, mut records: Vec<Record>, offset: i64) -> rusqlite::Result<usize> {
    records.retain(|record| rank(&record.kind).is_some());
    // Rows are made in dependency order and removed in the reverse of it.
    records.sort_by_key(|record| {
        let at = rank(&record.kind).unwrap_or_default();
        (
            record.deleted,
            if record.deleted { KINDS.len() - at } else { at },
        )
    });

    let mut taken = 0;
    for record in records {
        let kind = &KINDS[rank(&record.kind).expect("retained")];
        let newer_here: bool = db.query_row(
            "SELECT EXISTS (SELECT 1 FROM outbox WHERE kind = ?1 AND key = ?2 AND at + ?3 > ?4)",
            params![record.kind, record.key, offset, record.at],
            |row| row.get(0),
        )?;
        if newer_here {
            continue;
        }
        // A failed statement undoes only itself, so one row that cannot be
        // applied (something it refers to is gone) does not stop the rest.
        let applied = if record.deleted {
            remove(db, kind, &record.key)
        } else {
            match change_of(kind, &record) {
                Some(change) => write(db, &change),
                None => continue,
            }
        };
        if applied.is_ok() {
            taken += 1;
            db.execute(
                "DELETE FROM outbox WHERE kind = ?1 AND key = ?2",
                [&record.kind, &record.key],
            )?;
        }
    }
    Ok(taken)
}
