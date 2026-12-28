pub mod catalog;
pub mod commands;
pub mod db;
pub mod sys;
pub mod types;

use crate::{
    db::Database,
    types::{Catalog, LogEvent},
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
            db,
            http,
            batch_running: AtomicBool::new(false),
            cancel_install: AtomicBool::new(false),
            log_seq: AtomicU64::new(0),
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
        commands::list_installed_apps,
        commands::uninstall_app,
        commands::scan_temp_caches,
        commands::clean_temp_caches,
        commands::run_disk_cleanup,
        commands::create_restore_point,
        commands::open_restore_gui,
        commands::get_setting,
        commands::set_setting,
        commands::get_recent_logs,
        commands::clear_logs,
        commands::get_install_history,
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
            let initial_catalog = catalog::load_initial_catalog(app.handle());
            let db = app
                .path()
                .app_data_dir()
                .ok()
                .map(|dir| dir.join("windows_utility.db"))
                .and_then(|path| Database::open(&path).ok())
                .unwrap_or_else(|| {
                    Database::open_in_memory().expect("failed to initialize fallback SQLite DB")
                });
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
