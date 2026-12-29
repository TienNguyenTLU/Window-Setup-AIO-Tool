use crate::{
    catalog::{is_valid_catalog, DEFAULT_CATALOG_URL},
    types::{
        ActionResult, Catalog, PackageItem, PackagePage, PackageQuery, PresetItem,
        SyncCatalogResult,
    },
    AppState,
};
use std::env;
use tauri::{AppHandle, Manager, State};

#[tauri::command]
pub fn get_catalog(state: State<'_, AppState>) -> Catalog {
    state.get_catalog()
}

#[tauri::command]
pub async fn query_packages(app: AppHandle, query: PackageQuery) -> Result<PackagePage, String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<AppState>().db.query_packages(&query))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn sync_catalog(state: State<'_, AppState>) -> Result<SyncCatalogResult, String> {
    let current = state.get_catalog();
    let url = env::var("AIO_REMOTE_CATALOG_URL").unwrap_or_else(|_| DEFAULT_CATALOG_URL.into());
    let response = match state.http.get(url).send().await {
        Ok(res) => res,
        Err(_) => {
            return Ok(SyncCatalogResult {
                updated: false,
                catalog: current,
                message: "Offline. Using the SQLite catalog.".into(),
            });
        }
    };
    if !response.status().is_success() {
        return Ok(SyncCatalogResult {
            updated: false,
            catalog: current,
            message: format!("Catalog server returned HTTP {}.", response.status()),
        });
    }
    match response.json::<Catalog>().await {
        Ok(remote) if is_valid_catalog(&remote) => {
            if remote.version != current.version {
                if state.db.save_catalog(&remote, true).is_ok() {
                    let merged = state.reload_catalog_from_db();
                    return Ok(SyncCatalogResult {
                        updated: true,
                        catalog: merged,
                        message: "Catalog updated in SQLite.".into(),
                    });
                }
                Ok(SyncCatalogResult {
                    updated: false,
                    catalog: current,
                    message: "Could not save catalog to SQLite.".into(),
                })
            } else {
                Ok(SyncCatalogResult {
                    updated: false,
                    catalog: current,
                    message: "Catalog is already current.".into(),
                })
            }
        }
        _ => Ok(SyncCatalogResult {
            updated: false,
            catalog: current,
            message: "Remote catalog is invalid.".into(),
        }),
    }
}

#[tauri::command]
pub async fn upsert_package(app: AppHandle, package: PackageItem) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        match state.db.upsert_package(&package) {
            Ok(_) => {
                state.reload_catalog_from_db();
                ActionResult {
                    success: true,
                    message: format!("Saved package '{}'.", package.name),
                }
            }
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
pub async fn delete_package(app: AppHandle, package_id: String) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        match state.db.delete_package(&package_id) {
            Ok(true) => {
                state.reload_catalog_from_db();
                ActionResult {
                    success: true,
                    message: format!("Deleted package '{package_id}'."),
                }
            }
            Ok(false) => ActionResult {
                success: false,
                message: "Package not found.".into(),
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
pub async fn upsert_preset(app: AppHandle, preset: PresetItem) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        match state.db.upsert_preset(&preset, true) {
            Ok(_) => {
                state.reload_catalog_from_db();
                ActionResult {
                    success: true,
                    message: format!("Saved preset '{}'.", preset.name),
                }
            }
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
pub async fn delete_preset(app: AppHandle, preset_id: String) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        match state.db.delete_preset(&preset_id) {
            Ok(true) => {
                state.reload_catalog_from_db();
                ActionResult {
                    success: true,
                    message: format!("Deleted preset '{preset_id}'."),
                }
            }
            Ok(false) => ActionResult {
                success: false,
                message: "Preset not found.".into(),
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
