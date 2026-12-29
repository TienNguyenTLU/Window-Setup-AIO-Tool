use super::{unix_secs, Database};
use crate::types::AppIcon;
use rusqlite::params;

impl Database {
    /// Seeds `app_icons` from the bundled Simple Icons snapshot if empty.
    pub fn seed_icons_if_empty(&self, icons: &[AppIcon]) -> Result<bool, String> {
        let count: i64 = {
            let conn = self.conn.lock().map_err(|e| e.to_string())?;
            conn.query_row("SELECT COUNT(*) FROM app_icons", [], |row| row.get(0))
                .map_err(|e| e.to_string())?
        };
        if count > 0 || icons.is_empty() {
            return Ok(false);
        }
        self.upsert_icons(icons)?;
        Ok(true)
    }

    pub fn upsert_icons(&self, icons: &[AppIcon]) -> Result<usize, String> {
        let now = unix_secs();
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        {
            let mut stmt = tx
                .prepare(
                    "INSERT INTO app_icons (key, slug, hex, svg, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5)
                     ON CONFLICT(key) DO UPDATE SET
                       slug = excluded.slug,
                       hex = excluded.hex,
                       svg = excluded.svg,
                       updated_at = excluded.updated_at",
                )
                .map_err(|e| e.to_string())?;
            for icon in icons {
                stmt.execute(params![icon.key, icon.slug, icon.hex, icon.svg, now])
                    .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(icons.len())
    }

    pub fn get_all_icons(&self) -> Result<Vec<AppIcon>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT key, slug, hex, svg FROM app_icons ORDER BY key ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok(AppIcon {
                    key: row.get(0)?,
                    slug: row.get(1)?,
                    hex: row.get(2)?,
                    svg: row.get(3)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::bundled_icons;

    #[test]
    fn icons_seed_and_load() {
        let db = Database::open_in_memory().unwrap();
        let bundled = bundled_icons();
        assert!(!bundled.is_empty());
        assert!(db.seed_icons_if_empty(&bundled).unwrap());
        assert!(!db.seed_icons_if_empty(&bundled).unwrap());

        let loaded = db.get_all_icons().unwrap();
        assert_eq!(loaded.len(), bundled.len());
        assert!(loaded.iter().any(|i| i.svg.starts_with("<svg")));
    }
}
