pub mod catalog;
pub mod commands;
pub mod db;
pub mod sys;
pub mod types;

use crate::{
    db::Database,
    types::{Catalog, InstalledApp, LogEvent},
};
use specta_typescript::Typescript;
use std::{
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        RwLock,
    },
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};
use tauri_specta::{collect_commands, Builder};

pub struct AppState {
    catalog: RwLock<Catalog>,
    apps_cache: RwLock<Option<Vec<InstalledApp>>>,
    pub db: Database,
    pub http: reqwest::Client,
    pub batch_running: AtomicBool,
    pub cancel_install: AtomicBool,
    log_seq: AtomicU64,
}

impl AppState {
    pub fn new(catalog: Catalog, db: Database) -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_default();
        Self {
            catalog: RwLock::new(catalog),
            apps_cache: RwLock::new(None),
            db,
            http,
            batch_running: AtomicBool::new(false),
            cancel_install: AtomicBool::new(false),
            log_seq: AtomicU64::new(0),
        }
    }

    pub fn get_apps_cache(&self) -> Option<Vec<InstalledApp>> {
        self.apps_cache.read().ok().and_then(|g| g.clone())
    }

    pub fn set_apps_cache(&self, apps: Vec<InstalledApp>) {
        if let Ok(mut guard) = self.apps_cache.write() {
            *guard = Some(apps);
        }
    }

    pub fn remove_cached_app(&self, app_id: &str) {
        if let Ok(mut guard) = self.apps_cache.write() {
            if let Some(list) = guard.as_mut() {
                list.retain(|a| !a.id.eq_ignore_ascii_case(app_id));
            }
        }
    }

    pub fn get_catalog(&self) -> Catalog {
        self.catalog
            .read()
            .map(|c| c.clone())
            .unwrap_or_else(|e| e.into_inner().clone())
    }

    pub fn set_catalog(&self, value: Catalog) {
        if let Ok(mut guard) = self.catalog.write() {
            *guard = value;
        }
    }

    pub fn reload_catalog_from_db(&self) -> Catalog {
        let loaded = self.db.load_catalog().ok().flatten().unwrap_or_default();
        self.set_catalog(loaded.clone());
        loaded
    }

    pub fn emit_log(
        app: &AppHandle,
        text: impl Into<String>,
        level: &str,
        package_id: Option<&str>,
    ) {
        let text = text.into();
        let timestamp = sys::now_timestamp();
        let id = if let Some(state) = app.try_state::<AppState>() {
            match state.db.insert_log(&timestamp, level, &text, package_id) {
                Ok(row_id) => row_id.to_string(),
                Err(_) => {
                    let seq = state.log_seq.fetch_add(1, Ordering::Relaxed);
                    format!("{}-{seq}", sys::now_millis())
                }
            }
        } else {
            format!("{}", sys::now_millis())
        };
        let _ = app.emit(
            "aio:log",
            LogEvent {
                id,
                timestamp,
                level: level.to_string(),
                text,
                package_id: package_id.map(str::to_string),
            },
        );
    }
}

pub fn create_specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new().commands(collect_commands![
        commands::get_catalog,
        commands::query_packages,
        commands::sync_catalog,
        commands::get_system_status,
        commands::open_external,
        commands::get_installed_package_ids,
        commands::check_package_installed,
        commands::install_package,
        commands::install_batch,
        commands::cancel_installation,
        commands::apply_tweak,
        commands::revert_tweak,
        commands::check_tweak,
        commands::get_network_status,
        commands::set_dns,
        commands::reset_dns,
        commands::flush_dns,
        commands::renew_ip,
        commands::reset_winsock,
        commands::test_ping,
        commands::diagnose_network,
        commands::list_installed_apps,
        commands::query_installed_apps,
        commands::uninstall_app,
        commands::scan_temp_caches,
        commands::clean_temp_caches,
        commands::run_disk_cleanup,
        commands::create_restore_point,
        commands::open_restore_gui,
        commands::relaunch_as_admin,
        commands::get_quick_tweak_state,
        commands::set_legacy_context_menu,
        commands::set_taskbar_end_task,
        commands::get_debloat_items,
        commands::run_debloat_item,
        commands::get_setting,
        commands::set_setting,
        commands::get_recent_logs,
        commands::clear_logs,
        commands::get_install_history,
        commands::get_app_icons,
        commands::upsert_package,
        commands::delete_package,
        commands::upsert_preset,
        commands::delete_preset,
    ])
}

pub fn run() {
    let builder = create_specta_builder();

    #[cfg(debug_assertions)]
    builder
        .export(Typescript::default(), "../src/lib/bindings.ts")
        .expect("failed to export TypeScript bindings");

    tauri::Builder::default()
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app)?;
            let fallback_catalog = catalog::load_initial_catalog(app.handle());
            let db = app
                .path()
                .app_data_dir()
                .ok()
                .map(|dir| dir.join("windows_utility.db"))
                .and_then(|path| Database::open(&path).ok())
                .unwrap_or_else(|| {
                    Database::open_in_memory().expect("failed to initialize fallback SQLite DB")
                });
            let _ = db.seed_catalog_if_empty(&fallback_catalog);
            let bundled_catalog = catalog::bundled_catalog();
            let _ = db.insert_missing_tweaks(&bundled_catalog.tweaks);
            let _ = db.seed_icons_if_empty(&catalog::bundled_icons());
            let initial_catalog = db.load_catalog().ok().flatten().unwrap_or(fallback_catalog);
            app.manage(AppState::new(initial_catalog, db));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn exports_typescript_bindings() {
        let out_path = "../src/lib/bindings.ts";
        let builder = create_specta_builder();
        builder
            .export(Typescript::default(), out_path)
            .expect("failed to export TypeScript bindings");
        let content = fs::read_to_string(out_path).expect("bindings.ts should exist");
        assert!(content.contains("getSystemStatus") || content.contains("get_system_status"));
        assert!(content.contains("scanTempCaches") || content.contains("scan_temp_caches"));
        assert!(content.contains("installBatch") || content.contains("install_batch"));
    }
}
