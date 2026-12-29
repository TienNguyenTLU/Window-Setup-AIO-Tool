use crate::{
    sys::{installed_by_winget, list_installed_apps_blocking, native_run},
    types::{
        ActionResult, AppQuery, BatchInstallRequest, CategoryCount, InstallProgressEvent,
        InstallResult, InstalledApp, InstalledAppsPage, PackageItem, QueueCompleteEvent,
    },
    AppState,
};
use serde_json::json;
use std::{
    collections::{BTreeMap, HashSet},
    sync::atomic::{AtomicBool, Ordering},
};
use tauri::{AppHandle, Emitter, Manager, State};

fn emit_progress(app: &AppHandle, package_id: &str, status: &str, progress: i32, message: &str) {
    let _ = app.emit(
        "aio:install-progress",
        InstallProgressEvent {
            package_id: package_id.to_string(),
            status: status.to_string(),
            progress,
            message: message.to_string(),
        },
    );
}

fn run_package(app: &AppHandle, pkg: &PackageItem, override_source: Option<&str>) -> bool {
    let preferred = override_source
        .or(pkg.preferred_source.as_deref())
        .unwrap_or("winget");
    let mut used_source = preferred.to_string();
    let mut success = false;
    let mut last_error: Option<String> = None;

    if preferred.eq_ignore_ascii_case("winget") {
        if let Some(wid) = pkg.winget_id.as_deref() {
            used_source = "winget".to_string();
            AppState::emit_log(
                app,
                format!("[WinGet] Installing {}…", pkg.name),
                "info",
                Some(&pkg.id),
            );
            match native_run(
                "winget.exe",
                &[
                    "install",
                    "--id",
                    wid,
                    "--exact",
                    "--silent",
                    "--accept-package-agreements",
                    "--accept-source-agreements",
                ],
            ) {
                Ok(_) => success = true,
                Err(e) => last_error = Some(format!("WinGet: {e}")),
            }
        }
    }

    if !success {
        if let Some(cid) = pkg.choco_id.as_deref() {
            used_source = "choco".to_string();
            AppState::emit_log(
                app,
                format!("[Chocolatey] Installing {}…", pkg.name),
                "info",
                Some(&pkg.id),
            );
            match native_run("choco.exe", &["install", cid, "-y", "--no-progress"]) {
                Ok(_) => success = true,
                Err(e) => last_error = Some(format!("Chocolatey: {e}")),
            }
        }
    }

    if success {
        if let Some(state) = app.try_state::<AppState>() {
            let _ = state
                .db
                .insert_install_history(&pkg.id, &used_source, "success", Some("Installed"));
        }
        AppState::emit_log(
            app,
            format!("[Installer] Installed {}.", pkg.name),
            "success",
            Some(&pkg.id),
        );
    } else {
        let detail = last_error
            .as_deref()
            .map(|e| format!(" ({})", e.lines().last().unwrap_or(e)))
            .unwrap_or_default();
        if let Some(state) = app.try_state::<AppState>() {
            let _ = state.db.insert_install_history(
                &pkg.id,
                &used_source,
                "failed",
                last_error.as_deref(),
            );
        }
        AppState::emit_log(
            app,
            format!("[Installer] Could not install {}.{detail}", pkg.name),
            "error",
            Some(&pkg.id),
        );
    }
    success
}

fn installed_ids_lower_cached(state: &AppState, force_refresh: bool) -> HashSet<String> {
    let apps = if !force_refresh {
        if let Some(cached) = state.get_apps_cache() {
            cached
        } else {
            let fresh = list_installed_apps_blocking();
            state.set_apps_cache(fresh.clone());
            fresh
        }
    } else {
        let fresh = list_installed_apps_blocking();
        state.set_apps_cache(fresh.clone());
        fresh
    };
    apps.into_iter()
        .map(|app| app.id.to_ascii_lowercase())
        .collect()
}

#[tauri::command]
pub async fn get_installed_package_ids(app: AppHandle, force_refresh: Option<bool>) -> Vec<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let data = state.get_catalog();
        let installed = installed_ids_lower_cached(&state, force_refresh.unwrap_or(false));
        data.packages
            .iter()
            .filter(|pkg| {
                pkg.winget_id
                    .as_deref()
                    .is_some_and(|id| installed.contains(&id.to_ascii_lowercase()))
            })
            .map(|pkg| pkg.id.clone())
            .collect()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub async fn check_package_installed(winget_id: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || installed_by_winget(&winget_id))
        .await
        .unwrap_or(false)
}

#[tauri::command]
pub async fn install_package(
    app: AppHandle,
    package_id: String,
    preferred_source: Option<String>,
) -> InstallResult {
    let _ = app.emit(
        "aio:install-start",
        json!({ "packageIds": [package_id.clone()] }),
    );
    tauri::async_runtime::spawn_blocking(move || {
        let data = app.state::<AppState>().get_catalog();
        let Some(pkg) = data.packages.iter().find(|p| p.id == package_id).cloned() else {
            emit_progress(&app, &package_id, "failed", 100, "Package not found");
            return InstallResult {
                success: false,
                already_installed: false,
                message: "Package not found.".into(),
            };
        };
        emit_progress(
            &app,
            &package_id,
            "installing",
            0,
            "Preparing installation…",
        );
        if let Some(wid) = pkg.winget_id.as_deref() {
            if installed_by_winget(wid) {
                emit_progress(&app, &package_id, "skipped", 100, "Already installed");
                return InstallResult {
                    success: true,
                    already_installed: true,
                    message: "Already installed.".into(),
                };
            }
        }
        let ok = run_package(&app, &pkg, preferred_source.as_deref());
        emit_progress(
            &app,
            &package_id,
            if ok { "success" } else { "failed" },
            100,
            if ok {
                "Install complete"
            } else {
                "Install failed"
            },
        );
        InstallResult {
            success: ok,
            already_installed: false,
            message: if ok {
                "Installed successfully."
            } else {
                "Installation failed. Check logs for details."
            }
            .into(),
        }
    })
    .await
    .unwrap_or_else(|e| InstallResult {
        success: false,
        already_installed: false,
        message: e.to_string(),
    })
}

#[tauri::command]
pub async fn install_batch(app: AppHandle, request: BatchInstallRequest) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        if state
            .batch_running
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            AppState::emit_log(
                &app,
                "[Queue] Another batch install is already running.",
                "error",
                None,
            );
            return false;
        }

        struct BatchGuard<'a>(&'a AtomicBool);
        impl Drop for BatchGuard<'_> {
            fn drop(&mut self) {
                self.0.store(false, Ordering::SeqCst);
            }
        }
        let _guard = BatchGuard(&state.batch_running);

        state.cancel_install.store(false, Ordering::SeqCst);
        let data = state.get_catalog();
        let total = request.package_ids.len();
        let _ = app.emit(
            "aio:install-start",
            json!({ "packageIds": request.package_ids }),
        );
        let mut success = 0u32;
        let mut failed = 0u32;

        AppState::emit_log(
            &app,
            format!("[Queue] Starting {total} package installs."),
            "info",
            None,
        );

        let mut installed_lower = installed_ids_lower_cached(&state, true);

        for id in &request.package_ids {
            if state.cancel_install.load(Ordering::SeqCst) {
                AppState::emit_log(&app, "[Queue] Installation cancelled.", "info", None);
                break;
            }
            let Some(pkg) = data.packages.iter().find(|p| &p.id == id) else {
                failed += 1;
                emit_progress(&app, id, "failed", 0, "Package not found");
                continue;
            };
            emit_progress(&app, id, "installing", 0, "Preparing installation…");

            let already_installed = pkg
                .winget_id
                .as_deref()
                .is_some_and(|wid| installed_lower.contains(&wid.to_ascii_lowercase()));
            if already_installed {
                success += 1;
                emit_progress(&app, id, "skipped", 100, "Already installed");
                continue;
            }

            if run_package(&app, pkg, request.preferred_source.as_deref()) {
                success += 1;
                if let Some(wid) = pkg.winget_id.as_deref() {
                    installed_lower.insert(wid.to_ascii_lowercase());
                }
                emit_progress(&app, id, "success", 100, "Install complete");
            } else {
                failed += 1;
                emit_progress(&app, id, "failed", 100, "Install failed");
            }
        }

        let _ = app.emit(
            "aio:queue-complete",
            QueueCompleteEvent {
                total: total as u32,
                success,
                failed,
            },
        );
        failed == 0
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
pub fn cancel_installation(state: State<'_, AppState>) -> bool {
    state.cancel_install.store(true, Ordering::SeqCst);
    true
}

#[tauri::command]
pub async fn list_installed_apps() -> Vec<InstalledApp> {
    tauri::async_runtime::spawn_blocking(list_installed_apps_blocking)
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn query_installed_apps(
    app: AppHandle,
    query: AppQuery,
    force_refresh: Option<bool>,
) -> InstalledAppsPage {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let refresh = force_refresh.unwrap_or(false);
        let (all_apps, was_cached) = if !refresh {
            if let Some(cached) = state.get_apps_cache() {
                (cached, true)
            } else {
                let fresh = list_installed_apps_blocking();
                state.set_apps_cache(fresh.clone());
                (fresh, false)
            }
        } else {
            let fresh = list_installed_apps_blocking();
            state.set_apps_cache(fresh.clone());
            (fresh, false)
        };

        let mut counts: BTreeMap<String, u32> = BTreeMap::new();
        for item in &all_apps {
            let key = if item.source.trim().is_empty() {
                "other".to_string()
            } else {
                item.source.to_ascii_lowercase()
            };
            *counts.entry(key).or_insert(0) += 1;
        }
        let categories: Vec<CategoryCount> = counts
            .into_iter()
            .map(|(name, count)| CategoryCount { name, count })
            .collect();

        let category_filter = query
            .category
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("all"))
            .map(str::to_ascii_lowercase);
        let search_filter = query
            .search
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_ascii_lowercase);

        let filtered: Vec<InstalledApp> = all_apps
            .into_iter()
            .filter(|item| {
                if let Some(cat) = category_filter.as_deref() {
                    if item.source.to_ascii_lowercase() != cat {
                        return false;
                    }
                }
                if let Some(q) = search_filter.as_deref() {
                    return item.name.to_ascii_lowercase().contains(q)
                        || item.id.to_ascii_lowercase().contains(q);
                }
                true
            })
            .collect();

        let page_size = query.page_size.clamp(1, 200);
        let total = filtered.len() as u32;
        let total_pages = if total == 0 {
            1
        } else {
            total.div_ceil(page_size)
        };
        let page = query.page.max(1).min(total_pages);
        let start = ((page - 1) * page_size) as usize;
        let end = (start + page_size as usize).min(filtered.len());
        let items = if start < filtered.len() {
            filtered[start..end].to_vec()
        } else {
            Vec::new()
        };

        InstalledAppsPage {
            items,
            total,
            page,
            page_size,
            total_pages,
            categories,
            cached: was_cached,
        }
    })
    .await
    .unwrap_or(InstalledAppsPage {
        items: Vec::new(),
        total: 0,
        page: 1,
        page_size: 25,
        total_pages: 1,
        categories: Vec::new(),
        cached: false,
    })
}

#[tauri::command]
pub async fn uninstall_app(app: AppHandle, app_id: String) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        match native_run(
            "winget.exe",
            &[
                "uninstall",
                "--id",
                &app_id,
                "--exact",
                "--silent",
                "--accept-source-agreements",
            ],
        ) {
            Ok(_) => {
                app.state::<AppState>().remove_cached_app(&app_id);
                ActionResult {
                    success: true,
                    message: format!("Uninstalled {app_id}."),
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
