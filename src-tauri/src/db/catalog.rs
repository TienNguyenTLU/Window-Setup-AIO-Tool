use super::Database;
use crate::types::{
    Catalog, CategoryCount, PackageItem, PackagePage, PackageQuery, PresetItem, TweakItem,
};
use rusqlite::{params, OptionalExtension};

impl Database {
    /// Adds bundled tweaks that are missing from an existing local catalog.
    pub fn insert_missing_tweaks(&self, tweaks: &[TweakItem]) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        for tweak in tweaks {
            conn.execute(
                "INSERT OR IGNORE INTO tweaks
                 (id, title, description, category, command, revert_command, check_command,
                  requires_admin, reboot_required, risk, sort_order)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
                         (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM tweaks))",
                params![
                    tweak.id,
                    tweak.title,
                    tweak.description,
                    tweak.category,
                    tweak.command,
                    tweak.revert_command,
                    tweak.check_command,
                    tweak.requires_admin as i64,
                    tweak.reboot_required as i64,
                    tweak.risk,
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    /// Seeds catalog tables from `catalog` if no packages exist yet.
    pub fn seed_catalog_if_empty(&self, catalog: &Catalog) -> Result<bool, String> {
        let has_data: bool = {
            let conn = self.conn.lock().map_err(|e| e.to_string())?;
            let count: i64 = conn
                .query_row("SELECT COUNT(*) FROM packages", [], |row| row.get(0))
                .map_err(|e| e.to_string())?;
            count > 0
        };
        if has_data {
            return Ok(false);
        }
        self.save_catalog(catalog, true)?;
        Ok(true)
    }

    /// Saves a full catalog in a single transaction.
    /// When `preserve_custom_presets` is true, user-created presets (`is_custom = 1`) are kept.
    pub fn save_catalog(
        &self,
        catalog: &Catalog,
        preserve_custom_presets: bool,
    ) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;

        let categories_json =
            serde_json::to_string(&catalog.categories).map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO catalog_meta (id, version, updated_at, categories_json)
             VALUES (1, ?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET
               version = excluded.version,
               updated_at = excluded.updated_at,
               categories_json = excluded.categories_json",
            params![catalog.version, catalog.updated_at, categories_json],
        )
        .map_err(|e| e.to_string())?;

        tx.execute("DELETE FROM packages", [])
            .map_err(|e| e.to_string())?;
        {
            let mut stmt = tx
                .prepare(
                    "INSERT INTO packages
                     (id, name, category, description, winget_id, choco_id, preferred_source, silent_args, sort_order)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                )
                .map_err(|e| e.to_string())?;
            for (i, pkg) in catalog.packages.iter().enumerate() {
                stmt.execute(params![
                    pkg.id,
                    pkg.name,
                    pkg.category,
                    pkg.description,
                    pkg.winget_id,
                    pkg.choco_id,
                    pkg.preferred_source,
                    pkg.silent_args,
                    i as i64
                ])
                .map_err(|e| e.to_string())?;
            }
        }

        tx.execute("DELETE FROM tweaks", [])
            .map_err(|e| e.to_string())?;
        {
            let mut stmt = tx
                .prepare(
                    "INSERT INTO tweaks
                     (id, title, description, category, command, revert_command, check_command, requires_admin, reboot_required, risk, sort_order)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                )
                .map_err(|e| e.to_string())?;
            for (i, tweak) in catalog.tweaks.iter().enumerate() {
                stmt.execute(params![
                    tweak.id,
                    tweak.title,
                    tweak.description,
                    tweak.category,
                    tweak.command,
                    tweak.revert_command,
                    tweak.check_command,
                    tweak.requires_admin as i64,
                    tweak.reboot_required as i64,
                    tweak.risk,
                    i as i64
                ])
                .map_err(|e| e.to_string())?;
            }
        }

        if preserve_custom_presets {
            tx.execute("DELETE FROM presets WHERE is_custom = 0", [])
                .map_err(|e| e.to_string())?;
        } else {
            tx.execute("DELETE FROM presets", [])
                .map_err(|e| e.to_string())?;
        }
        {
            let mut stmt = tx
                .prepare(
                    "INSERT INTO presets
                     (id, name, description, packages_json, tweaks_json, is_custom, sort_order)
                     VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)
                     ON CONFLICT(id) DO UPDATE SET
                       name = excluded.name,
                       description = excluded.description,
                       packages_json = excluded.packages_json,
                       tweaks_json = excluded.tweaks_json,
                       sort_order = excluded.sort_order
                     WHERE presets.is_custom = 0",
                )
                .map_err(|e| e.to_string())?;
            for (i, preset) in catalog.presets.iter().enumerate() {
                let pkgs_json =
                    serde_json::to_string(&preset.packages).map_err(|e| e.to_string())?;
                let tweaks_json =
                    serde_json::to_string(&preset.tweaks).map_err(|e| e.to_string())?;
                stmt.execute(params![
                    preset.id,
                    preset.name,
                    preset.description,
                    pkgs_json,
                    tweaks_json,
                    i as i64
                ])
                .map_err(|e| e.to_string())?;
            }
        }

        tx.commit().map_err(|e| e.to_string())
    }

    /// Loads the full catalog (meta, packages, tweaks, presets) from SQLite.
    pub fn load_catalog(&self) -> Result<Option<Catalog>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let meta: Option<(String, Option<String>, String)> = conn
            .query_row(
                "SELECT version, updated_at, categories_json FROM catalog_meta WHERE id = 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?;

        let Some((version, updated_at, categories_json)) = meta else {
            return Ok(None);
        };
        let categories: Vec<String> = serde_json::from_str(&categories_json).unwrap_or_default();

        let mut pkg_stmt = conn
            .prepare(
                "SELECT id, name, category, description, winget_id, choco_id, preferred_source, silent_args
                 FROM packages
                 ORDER BY sort_order ASC, name ASC",
            )
            .map_err(|e| e.to_string())?;
        let packages = pkg_stmt
            .query_map([], |row| {
                Ok(PackageItem {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    category: row.get(2)?,
                    description: row.get(3)?,
                    winget_id: row.get(4)?,
                    choco_id: row.get(5)?,
                    preferred_source: row.get(6)?,
                    silent_args: row.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut tweak_stmt = conn
            .prepare(
                "SELECT id, title, description, category, command, revert_command, check_command, requires_admin, reboot_required, risk
                 FROM tweaks
                 ORDER BY sort_order ASC, title ASC",
            )
            .map_err(|e| e.to_string())?;
        let tweaks = tweak_stmt
            .query_map([], |row| {
                Ok(TweakItem {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    description: row.get(2)?,
                    category: row.get(3)?,
                    command: row.get(4)?,
                    revert_command: row.get(5)?,
                    check_command: row.get(6)?,
                    requires_admin: row.get::<_, i64>(7)? != 0,
                    reboot_required: row.get::<_, i64>(8)? != 0,
                    risk: row.get(9)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut preset_stmt = conn
            .prepare(
                "SELECT id, name, description, packages_json, tweaks_json
                 FROM presets
                 ORDER BY is_custom ASC, sort_order ASC, name ASC",
            )
            .map_err(|e| e.to_string())?;
        let presets = preset_stmt
            .query_map([], |row| {
                let pkgs_json: String = row.get(3)?;
                let tweaks_json: String = row.get(4)?;
                Ok(PresetItem {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    description: row.get(2)?,
                    packages: serde_json::from_str(&pkgs_json).unwrap_or_default(),
                    tweaks: serde_json::from_str(&tweaks_json).unwrap_or_default(),
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        Ok(Some(Catalog {
            version,
            updated_at,
            categories,
            packages,
            tweaks,
            presets,
        }))
    }

    pub fn upsert_package(&self, pkg: &PackageItem) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO packages
             (id, name, category, description, winget_id, choco_id, preferred_source, silent_args, sort_order)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, COALESCE((SELECT MAX(sort_order) + 1 FROM packages), 0))
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               category = excluded.category,
               description = excluded.description,
               winget_id = excluded.winget_id,
               choco_id = excluded.choco_id,
               preferred_source = excluded.preferred_source,
               silent_args = excluded.silent_args",
            params![
                pkg.id,
                pkg.name,
                pkg.category,
                pkg.description,
                pkg.winget_id,
                pkg.choco_id,
                pkg.preferred_source,
                pkg.silent_args
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_package(&self, package_id: &str) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let affected = conn
            .execute("DELETE FROM packages WHERE id = ?1", params![package_id])
            .map_err(|e| e.to_string())?;
        Ok(affected > 0)
    }

    pub fn upsert_preset(&self, preset: &PresetItem, is_custom: bool) -> Result<(), String> {
        let pkgs_json = serde_json::to_string(&preset.packages).map_err(|e| e.to_string())?;
        let tweaks_json = serde_json::to_string(&preset.tweaks).map_err(|e| e.to_string())?;
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO presets
             (id, name, description, packages_json, tweaks_json, is_custom, sort_order)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, COALESCE((SELECT MAX(sort_order) + 1 FROM presets), 0))
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               description = excluded.description,
               packages_json = excluded.packages_json,
               tweaks_json = excluded.tweaks_json,
               is_custom = excluded.is_custom",
            params![
                preset.id,
                preset.name,
                preset.description,
                pkgs_json,
                tweaks_json,
                is_custom as i64
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_preset(&self, preset_id: &str) -> Result<bool, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let affected = conn
            .execute("DELETE FROM presets WHERE id = ?1", params![preset_id])
            .map_err(|e| e.to_string())?;
        Ok(affected > 0)
    }

    /// Queries packages with SQL-level category filtering, search, pagination, and category counts.
    pub fn query_packages(&self, query: &PackageQuery) -> Result<PackagePage, String> {
        let page_size = query.page_size.clamp(1, 200);
        let requested_page = query.page.max(1);
        let category = query
            .category
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("all"));
        let search_pattern = query
            .search
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| format!("%{s}%"));

        let conn = self.conn.lock().map_err(|e| e.to_string())?;

        let mut cat_stmt = conn
            .prepare(
                "SELECT category, COUNT(*)
                 FROM packages
                 GROUP BY category
                 ORDER BY category ASC",
            )
            .map_err(|e| e.to_string())?;
        let categories = cat_stmt
            .query_map([], |row| {
                Ok(CategoryCount {
                    name: row.get(0)?,
                    count: row.get::<_, i64>(1)? as u32,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let total: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM packages
                 WHERE (?1 IS NULL OR category = ?1)
                   AND (?2 IS NULL
                        OR name LIKE ?2
                        OR description LIKE ?2
                        OR id LIKE ?2
                        OR COALESCE(winget_id, '') LIKE ?2)",
                params![category, search_pattern],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;
        let total = total as u32;
        let total_pages = if total == 0 {
            1
        } else {
            total.div_ceil(page_size)
        };
        let page = requested_page.min(total_pages);
        let offset = ((page - 1) * page_size) as i64;

        let mut stmt = conn
            .prepare(
                "SELECT id, name, category, description, winget_id, choco_id, preferred_source, silent_args
                 FROM packages
                 WHERE (?1 IS NULL OR category = ?1)
                   AND (?2 IS NULL
                        OR name LIKE ?2
                        OR description LIKE ?2
                        OR id LIKE ?2
                        OR COALESCE(winget_id, '') LIKE ?2)
                 ORDER BY sort_order ASC, name ASC
                 LIMIT ?3 OFFSET ?4",
            )
            .map_err(|e| e.to_string())?;
        let items = stmt
            .query_map(
                params![category, search_pattern, page_size as i64, offset],
                |row| {
                    Ok(PackageItem {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        category: row.get(2)?,
                        description: row.get(3)?,
                        winget_id: row.get(4)?,
                        choco_id: row.get(5)?,
                        preferred_source: row.get(6)?,
                        silent_args: row.get(7)?,
                    })
                },
            )
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        Ok(PackagePage {
            items,
            total,
            page,
            page_size,
            total_pages,
            categories,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::bundled_catalog;

    #[test]
    fn catalog_seed_load_and_preserve_custom_presets() {
        let db = Database::open_in_memory().unwrap();
        let bundled = bundled_catalog();

        assert!(db.seed_catalog_if_empty(&bundled).unwrap());
        assert!(!db.seed_catalog_if_empty(&bundled).unwrap());

        let loaded = db.load_catalog().unwrap().expect("catalog should exist");
        assert_eq!(loaded.version, bundled.version);
        assert_eq!(loaded.packages.len(), bundled.packages.len());
        assert_eq!(loaded.tweaks.len(), bundled.tweaks.len());
        assert_eq!(loaded.presets.len(), bundled.presets.len());

        let custom = PresetItem {
            id: "my-custom".into(),
            name: "My Custom".into(),
            description: "Custom test preset".into(),
            packages: vec!["vscode".into(), "git".into()],
            tweaks: vec![],
        };
        db.upsert_preset(&custom, true).unwrap();
        db.save_catalog(&bundled, true).unwrap();

        let after_sync = db.load_catalog().unwrap().unwrap();
        assert!(after_sync.presets.iter().any(|p| p.id == "my-custom"));

        assert!(db.delete_preset("my-custom").unwrap());
        assert!(!db.delete_preset("my-custom").unwrap());
    }

    #[test]
    fn package_upsert_and_delete() {
        let db = Database::open_in_memory().unwrap();
        db.seed_catalog_if_empty(&bundled_catalog()).unwrap();

        let custom_pkg = PackageItem {
            id: "custom-app".into(),
            name: "Custom App".into(),
            category: "Utilities".into(),
            description: "Test custom package".into(),
            winget_id: Some("Vendor.CustomApp".into()),
            choco_id: None,
            preferred_source: Some("winget".into()),
            silent_args: None,
        };
        db.upsert_package(&custom_pkg).unwrap();

        let loaded = db.load_catalog().unwrap().unwrap();
        assert!(loaded.packages.iter().any(|p| p.id == "custom-app"));

        assert!(db.delete_package("custom-app").unwrap());
        let after_del = db.load_catalog().unwrap().unwrap();
        assert!(!after_del.packages.iter().any(|p| p.id == "custom-app"));
    }

    #[test]
    fn query_packages_paginates_and_filters_by_category() {
        let db = Database::open_in_memory().unwrap();
        let bundled = bundled_catalog();
        db.seed_catalog_if_empty(&bundled).unwrap();

        let page1 = db
            .query_packages(&PackageQuery {
                search: None,
                category: None,
                page: 1,
                page_size: 10,
            })
            .unwrap();
        assert_eq!(page1.items.len(), 10);
        assert_eq!(page1.total as usize, bundled.packages.len());
        assert!(page1.total_pages > 1);
        assert!(!page1.categories.is_empty());

        let first_cat = page1.categories[0].name.clone();
        let cat_page = db
            .query_packages(&PackageQuery {
                search: None,
                category: Some(first_cat.clone()),
                page: 1,
                page_size: 50,
            })
            .unwrap();
        assert_eq!(cat_page.total, page1.categories[0].count);
        assert!(cat_page.items.iter().all(|p| p.category == first_cat));
    }
}
