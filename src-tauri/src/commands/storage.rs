use crate::{
    types::{ActionResult, AppIcon, InstallHistoryEntry, LogEvent},
    AppState,
};
use tauri::{AppHandle, Manager};

#[tauri::command]
pub async fn get_setting(app: AppHandle, key: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<AppState>().db.get_setting(&key).ok().flatten()
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
pub async fn set_setting(app: AppHandle, key: String, value: String) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        match app.state::<AppState>().db.set_setting(&key, &value) {
            Ok(_) => ActionResult {
                success: true,
                message: "Setting saved.".into(),
            },
            Err(e) => ActionResult {
                success: false,
                message: e,
            },
        }
    })
    .await
    .unwrap_or_else(|e| ActionResult {
        success: false,
        message: e.to_string(),
    })
}

#[tauri::command]
pub async fn get_recent_logs(app: AppHandle, limit: Option<u32>) -> Vec<LogEvent> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<AppState>()
            .db
            .get_recent_logs(limit.unwrap_or(100))
            .unwrap_or_default()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub async fn clear_logs(app: AppHandle) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || match app.state::<AppState>().db.clear_logs() {
        Ok(_) => ActionResult {
            success: true,
            message: "Logs cleared.".into(),
        },
        Err(e) => ActionResult {
            success: false,
            message: e,
        },
    })
    .await
    .unwrap_or_else(|e| ActionResult {
        success: false,
        message: e.to_string(),
    })
}

#[tauri::command]
pub async fn get_install_history(app: AppHandle, limit: Option<u32>) -> Vec<InstallHistoryEntry> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<AppState>()
            .db
            .get_install_history(limit.unwrap_or(100))
            .unwrap_or_default()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub async fn get_app_icons(app: AppHandle) -> Vec<AppIcon> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<AppState>()
            .db
            .get_all_icons()
            .unwrap_or_default()
    })
    .await
    .unwrap_or_default()
}
