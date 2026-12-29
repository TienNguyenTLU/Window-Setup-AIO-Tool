use super::{unix_secs, Database};
use crate::types::{InstallHistoryEntry, LogEvent};
use rusqlite::{params, OptionalExtension};

impl Database {
    pub fn get_setting(&self, key: &str) -> Result<Option<String>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT value FROM settings WHERE key = ?1",
            params![key],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO settings (key, value, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![key, value, unix_secs()],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn insert_log(
        &self,
        timestamp: &str,
        level: &str,
        text: &str,
        package_id: Option<&str>,
    ) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO activity_logs (timestamp, level, text, package_id) VALUES (?1, ?2, ?3, ?4)",
            params![timestamp, level, text, package_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }

    pub fn get_recent_logs(&self, limit: u32) -> Result<Vec<LogEvent>, String> {
        let capped = limit.clamp(1, 500) as i64;
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, timestamp, level, text, package_id
                 FROM activity_logs
                 ORDER BY id DESC
                 LIMIT ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![capped], |row| {
                let id: i64 = row.get(0)?;
                Ok(LogEvent {
                    id: id.to_string(),
                    timestamp: row.get(1)?,
                    level: row.get(2)?,
                    text: row.get(3)?,
                    package_id: row.get(4)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn clear_logs(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM activity_logs", [])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn insert_install_history(
        &self,
        package_id: &str,
        source: &str,
        status: &str,
        message: Option<&str>,
    ) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO install_history (package_id, source, status, message, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![package_id, source, status, message, unix_secs()],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_install_history(&self, limit: u32) -> Result<Vec<InstallHistoryEntry>, String> {
        let capped = limit.clamp(1, 500) as i64;
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, package_id, source, status, message, created_at
                 FROM install_history
                 ORDER BY id DESC
                 LIMIT ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![capped], |row| {
                let id: i64 = row.get(0)?;
                let created_at: i64 = row.get(5)?;
                Ok(InstallHistoryEntry {
                    id: id as f64,
                    package_id: row.get(1)?,
                    source: row.get(2)?,
                    status: row.get(3)?,
                    message: row.get(4)?,
                    created_at: created_at as f64,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_roundtrip_and_upsert() {
        let db = Database::open_in_memory().unwrap();
        assert_eq!(db.get_setting("theme").unwrap(), None);
        db.set_setting("theme", "dark").unwrap();
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("dark"));
        db.set_setting("theme", "light").unwrap();
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("light"));
    }

    #[test]
    fn logs_insert_list_and_clear() {
        let db = Database::open_in_memory().unwrap();
        db.insert_log("10:00:00Z", "info", "first", None).unwrap();
        db.insert_log("10:00:01Z", "success", "second", Some("vscode"))
            .unwrap();
        let logs = db.get_recent_logs(10).unwrap();
        assert_eq!(logs.len(), 2);
        assert_eq!(logs[0].text, "second");
        assert_eq!(logs[0].package_id.as_deref(), Some("vscode"));
        assert_eq!(logs[1].text, "first");
        db.clear_logs().unwrap();
        assert!(db.get_recent_logs(10).unwrap().is_empty());
    }

    #[test]
    fn install_history_records_entries() {
        let db = Database::open_in_memory().unwrap();
        db.insert_install_history("vscode", "winget", "success", Some("Installed"))
            .unwrap();
        let history = db.get_install_history(10).unwrap();
        assert_eq!(history.len(), 1);
        assert_eq!(history[0].package_id, "vscode");
        assert_eq!(history[0].source, "winget");
        assert_eq!(history[0].status, "success");
    }
}
