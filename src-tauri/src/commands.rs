use crate::{
    catalog::DEFAULT_CATALOG_URL,
    sys::{
        command_in_path, dir_size, installed_by_winget, installed_ids_lower, is_valid_host,
        list_installed_apps_blocking, native_run, ps, ps_quote,
    },
    types::{
        ActionResult, BatchInstallRequest, Catalog, CleanCacheOptions, CleanCacheResult,
        InstallHistoryEntry, InstallProgressEvent, InstallResult, InstalledApp, LogEvent,
        NetworkAdapter, NetworkStatus, PackageItem, QueueCompleteEvent, SyncCatalogResult,
        SystemStatus, TempScanResult,
    },
    AppState,
};
use serde_json::Value;
use std::{env, fs, path::Path, process::Command, sync::atomic::Ordering};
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
            let _ = state.db.insert_install_history(
                &pkg.id,
                &used_source,
                "success",
                Some("Installed"),
            );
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
            .map(|e| {
                let last_line = e.lines().last().unwrap_or(e);
                format!(" ({last_line})")
            })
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

fn tweak_command(app: &AppHandle, tweak_id: &str, revert: bool, check: bool) -> ActionResult {
    let data = app.state::<AppState>().get_catalog();
    let Some(tweak) = data.tweaks.iter().find(|t| t.id == tweak_id) else {
        return ActionResult {
            success: false,
            message: "Tweak not found.".into(),
        };
    };
    if check {
        let cmd = tweak.check_command.as_deref().unwrap_or("");
        if cmd.is_empty() {
            return ActionResult {
                success: false,
                message: "No check command defined.".into(),
            };
        }
        let applied = ps(cmd)
            .map(|s| s.eq_ignore_ascii_case("true") || s.eq_ignore_ascii_case("1"))
            .unwrap_or(false);
        return ActionResult {
            success: applied,
            message: if applied { "Applied" } else { "Not applied" }.into(),
        };
    }
    let cmd = if revert {
        tweak.revert_command.as_deref()
    } else {
        Some(tweak.command.as_str())
    };
    let Some(cmd) = cmd else {
        return ActionResult {
            success: false,
            message: "This tweak has no automatic revert command.".into(),
        };
    };
    match ps(cmd) {
        Ok(_) => ActionResult {
            success: true,
            message: if revert {
                "Tweak reverted."
            } else {
                "Tweak applied."
            }
            .into(),
        },
        Err(e) => ActionResult {
            success: false,
            message: e,
        },
    }
}

#[tauri::command]
pub fn get_catalog(state: State<'_, AppState>) -> Catalog {
    state.get_catalog()
}

#[tauri::command]
pub async fn sync_catalog(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SyncCatalogResult, String> {
    let current = state.get_catalog();
    let url = env::var("AIO_REMOTE_CATALOG_URL").unwrap_or_else(|_| DEFAULT_CATALOG_URL.into());
    let response = match state.http.get(url).send().await {
        Ok(res) => res,
        Err(_) => {
            return Ok(SyncCatalogResult {
                updated: false,
                catalog: current,
                message: "Offline. Using the bundled catalog.".into(),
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
        Ok(remote) if crate::catalog::is_valid_catalog(&remote) => {
            if remote.version != current.version {
                if let Ok(dir) = app.path().app_data_dir() {
                    let _ = fs::create_dir_all(&dir);
                    if let Ok(json_text) = serde_json::to_string(&remote) {
                        if fs::write(dir.join("catalog.cache.json"), json_text).is_ok() {
                            state.set_catalog(remote.clone());
                            return Ok(SyncCatalogResult {
                                updated: true,
                                catalog: remote,
                                message: "Catalog updated.".into(),
                            });
                        }
                    }
                }
                Ok(SyncCatalogResult {
                    updated: false,
                    catalog: current,
                    message: "Could not save catalog cache.".into(),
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
pub async fn get_system_status() -> SystemStatus {
    tauri::async_runtime::spawn_blocking(|| {
        let winget_available = command_in_path("winget.exe");
        let choco_available = command_in_path("choco.exe");
        let script = concat!(
            "[PSCustomObject]@{",
            "isAdmin=([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator);",
            "osVersion=[System.Environment]::OSVersion.VersionString;",
            "powershellVersion=$PSVersionTable.PSVersion.ToString()",
            "} | ConvertTo-Json -Compress"
        );
        let parsed = ps(script)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .unwrap_or_default();
        SystemStatus {
            is_admin: parsed["isAdmin"].as_bool().unwrap_or(false),
            winget_available,
            choco_available,
            os_version: parsed["osVersion"]
                .as_str()
                .unwrap_or("Windows")
                .to_string(),
            powershell_version: parsed["powershellVersion"].as_str().map(str::to_string),
        }
    })
    .await
    .unwrap_or(SystemStatus {
        is_admin: false,
        winget_available: false,
        choco_available: false,
        os_version: "Windows".into(),
        powershell_version: None,
    })
}

#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only HTTP and HTTPS links are allowed.".into());
    }
    Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", &url])
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_installed_package_ids(app: AppHandle) -> Vec<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let data = app.state::<AppState>().get_catalog();
        let installed = installed_ids_lower();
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
    tauri::async_runtime::spawn_blocking(move || {
        let data = app.state::<AppState>().get_catalog();
        let Some(pkg) = data.packages.iter().find(|p| p.id == package_id).cloned() else {
            return InstallResult {
                success: false,
                already_installed: false,
                message: "Package not found.".into(),
            };
        };
        if let Some(wid) = pkg.winget_id.as_deref() {
            if installed_by_winget(wid) {
                return InstallResult {
                    success: true,
                    already_installed: true,
                    message: "Already installed.".into(),
                };
            }
        }
        let ok = run_package(&app, &pkg, preferred_source.as_deref());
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

        struct BatchGuard<'a>(&'a std::sync::atomic::AtomicBool);
        impl Drop for BatchGuard<'_> {
            fn drop(&mut self) {
                self.0.store(false, Ordering::SeqCst);
            }
        }
        let _guard = BatchGuard(&state.batch_running);

        state.cancel_install.store(false, Ordering::SeqCst);
        let data = state.get_catalog();
        let total = request.package_ids.len();
        let mut success = 0u32;
        let mut failed = 0u32;

        AppState::emit_log(
            &app,
            format!("[Queue] Starting {total} package installs."),
            "info",
            None,
        );

        let mut installed_lower = installed_ids_lower();

        for (index, id) in request.package_ids.iter().enumerate() {
            if state.cancel_install.load(Ordering::SeqCst) {
                AppState::emit_log(&app, "[Queue] Installation cancelled.", "info", None);
                break;
            }
            let Some(pkg) = data.packages.iter().find(|p| &p.id == id) else {
                failed += 1;
                emit_progress(&app, id, "failed", 0, "Package not found");
                continue;
            };
            let pct = (((index + 1) * 100) / total.max(1)) as i32;
            emit_progress(&app, id, "installing", pct, "Installing…");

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
pub async fn apply_tweak(app: AppHandle, tweak_id: String) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || tweak_command(&app, &tweak_id, false, false))
        .await
        .unwrap_or_else(|e| ActionResult {
            success: false,
            message: e.to_string(),
        })
}

#[tauri::command]
pub async fn revert_tweak(app: AppHandle, tweak_id: String) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || tweak_command(&app, &tweak_id, true, false))
        .await
        .unwrap_or_else(|e| ActionResult {
            success: false,
            message: e.to_string(),
        })
}

#[tauri::command]
pub async fn check_tweak(app: AppHandle, tweak_id: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || tweak_command(&app, &tweak_id, false, true).success)
        .await
        .unwrap_or(false)
}

#[tauri::command]
pub async fn get_network_status() -> NetworkStatus {
    tauri::async_runtime::spawn_blocking(|| {
        let output = ps(concat!(
            "Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object { ",
            "$a=$_; ",
            "$d=(Get-DnsClientServerAddress -InterfaceIndex $a.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses; ",
            "[PSCustomObject]@{name=$a.Name;interfaceAlias=$a.InterfaceAlias;status=$a.Status;dnsServers=@($d | Where-Object { $_ })} ",
            "} | ConvertTo-Json -Compress"
        ))
        .unwrap_or_default();
        let raw_list: Vec<Value> = serde_json::from_str::<Value>(&output)
            .map(|v| {
                if let Some(a) = v.as_array() {
                    a.clone()
                } else {
                    vec![v]
                }
            })
            .unwrap_or_default();
        let all_adapters: Vec<NetworkAdapter> = raw_list
            .into_iter()
            .filter_map(|v| serde_json::from_value(v).ok())
            .collect();
        let active_adapter = all_adapters.first().cloned();
        NetworkStatus {
            active_adapter,
            all_adapters,
        }
    })
    .await
    .unwrap_or(NetworkStatus {
        active_adapter: None,
        all_adapters: Vec::new(),
    })
}

#[tauri::command]
pub async fn set_dns(
    interface_alias: String,
    primary_dns: String,
    secondary_dns: Option<String>,
) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let alias = ps_quote(&interface_alias);
        let mut servers = vec![ps_quote(&primary_dns)];
        if let Some(s) = secondary_dns {
            servers.push(ps_quote(&s));
        }
        match ps(&format!(
            "Set-DnsClientServerAddress -InterfaceAlias {alias} -ServerAddresses ({}) -ErrorAction Stop; Clear-DnsClientCache",
            servers.join(",")
        )) {
            Ok(_) => ActionResult {
                success: true,
                message: "DNS servers updated.".into(),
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
pub async fn reset_dns(interface_alias: String) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        match ps(&format!(
            "Set-DnsClientServerAddress -InterfaceAlias {} -ResetServerAddresses -ErrorAction Stop; Clear-DnsClientCache",
            ps_quote(&interface_alias)
        )) {
            Ok(_) => ActionResult {
                success: true,
                message: "DNS restored to automatic.".into(),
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
pub async fn flush_dns() -> ActionResult {
    tauri::async_runtime::spawn_blocking(|| match native_run("ipconfig.exe", &["/flushdns"]) {
        Ok(_) => ActionResult {
            success: true,
            message: "DNS cache flushed.".into(),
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
pub async fn renew_ip() -> ActionResult {
    tauri::async_runtime::spawn_blocking(|| {
        let _ = native_run("ipconfig.exe", &["/release"]);
        match native_run("ipconfig.exe", &["/renew"]) {
            Ok(_) => ActionResult {
                success: true,
                message: "IP address renewed.".into(),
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
pub async fn reset_winsock() -> ActionResult {
    tauri::async_runtime::spawn_blocking(|| {
        let w = native_run("netsh.exe", &["winsock", "reset"]);
        let ip = native_run("netsh.exe", &["int", "ip", "reset"]);
        match (w, ip) {
            (Ok(_), Ok(_)) => ActionResult {
                success: true,
                message: "Network stack reset. Restart Windows to finish.".into(),
            },
            (Err(e), _) | (_, Err(e)) => ActionResult {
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
pub async fn test_ping(host: String) -> Option<i32> {
    if !is_valid_host(&host) {
        return None;
    }
    tauri::async_runtime::spawn_blocking(move || {
        ps(&format!(
            "(Test-Connection -ComputerName {} -Count 1 -ErrorAction Stop).ResponseTime",
            ps_quote(&host)
        ))
        .ok()?
        .trim()
        .parse()
        .ok()
    })
    .await
    .ok()?
}

#[tauri::command]
pub async fn list_installed_apps() -> Vec<InstalledApp> {
    tauri::async_runtime::spawn_blocking(list_installed_apps_blocking)
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn uninstall_app(app_id: String) -> ActionResult {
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
            Ok(_) => ActionResult {
                success: true,
                message: format!("Uninstalled {app_id}."),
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
pub async fn scan_temp_caches() -> TempScanResult {
    tauri::async_runtime::spawn_blocking(|| {
        let temp = env::temp_dir();
        let sys = Path::new("C:\\Windows\\Temp");
        let winget = dir_size(&temp.join("WinGet"), &[]);
        let choco = dir_size(&temp.join("chocolatey"), &[]);
        let user_other = dir_size(&temp, &["WinGet", "chocolatey"]);
        let system = dir_size(sys, &[]);
        let total = user_other + winget + choco + system;
        TempScanResult {
            user_temp_bytes: (user_other + winget + choco) as f64,
            system_temp_bytes: system as f64,
            winget_cache_bytes: winget as f64,
            choco_cache_bytes: choco as f64,
            recycle_bin_bytes: 0.0,
            total_bytes: total as f64,
        }
    })
    .await
    .unwrap_or(TempScanResult {
        user_temp_bytes: 0.0,
        system_temp_bytes: 0.0,
        winget_cache_bytes: 0.0,
        choco_cache_bytes: 0.0,
        recycle_bin_bytes: 0.0,
        total_bytes: 0.0,
    })
}

#[tauri::command]
pub async fn clean_temp_caches(options: CleanCacheOptions) -> CleanCacheResult {
    tauri::async_runtime::spawn_blocking(move || {
        let temp = env::temp_dir();
        let mut ok = true;
        let mut freed = 0u64;
        let mut cleaned_paths = Vec::new();

        let targets = [
            (options.clean_user_temp, true, temp.clone()),
            (
                options.clean_sys_temp,
                true,
                Path::new("C:\\Windows\\Temp").to_path_buf(),
            ),
            (options.clean_winget, false, temp.join("WinGet")),
            (options.clean_choco, false, temp.join("chocolatey")),
        ];

        for (enabled, children_only, path) in targets {
            if !enabled || !path.exists() {
                continue;
            }
            if children_only {
                let mut removed_any = false;
                if let Ok(entries) = fs::read_dir(&path) {
                    for e in entries.flatten() {
                        let Ok(ft) = e.file_type() else {
                            continue;
                        };
                        let entry_path = e.path();
                        let size = if ft.is_dir() && !ft.is_symlink() {
                            dir_size(&entry_path, &[])
                        } else if ft.is_file() {
                            e.metadata().map(|m| m.len()).unwrap_or(0)
                        } else {
                            0
                        };
                        let res = if ft.is_dir() && !ft.is_symlink() {
                            fs::remove_dir_all(&entry_path)
                        } else {
                            fs::remove_file(&entry_path)
                        };
                        if res.is_ok() {
                            freed += size;
                            removed_any = true;
                        }
                    }
                }
                if removed_any {
                    cleaned_paths.push(path.to_string_lossy().to_string());
                }
            } else {
                let size = dir_size(&path, &[]);
                if fs::remove_dir_all(&path).is_ok() {
                    freed += size;
                    cleaned_paths.push(path.to_string_lossy().to_string());
                } else {
                    ok = false;
                }
            }
        }

        if options.empty_recycle_bin {
            ok &= ps("Clear-RecycleBin -Force -ErrorAction SilentlyContinue").is_ok();
        }

        CleanCacheResult {
            success: ok,
            freed_bytes: freed as f64,
            cleaned_paths,
            message: if ok {
                "Cache cleanup completed."
            } else {
                "Some cache folders could not be removed."
            }
            .into(),
        }
    })
    .await
    .unwrap_or_else(|e| CleanCacheResult {
        success: false,
        freed_bytes: 0.0,
        cleaned_paths: Vec::new(),
        message: e.to_string(),
    })
}

#[tauri::command]
pub fn run_disk_cleanup() -> bool {
    Command::new("cleanmgr.exe")
        .args(["/d", "C:"])
        .spawn()
        .is_ok()
}

#[tauri::command]
pub async fn create_restore_point(description: Option<String>) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let desc = ps_quote(
            description
                .as_deref()
                .unwrap_or("Windows Utility Checkpoint"),
        );
        match ps(&format!(
            "Enable-ComputerRestore -Drive 'C:\\' -ErrorAction SilentlyContinue; Checkpoint-Computer -Description {desc} -RestorePointType APPLICATION_INSTALL -ErrorAction Stop"
        )) {
            Ok(_) => ActionResult {
                success: true,
                message: "Restore point created.".into(),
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
pub fn open_restore_gui() -> bool {
    Command::new("rstrui.exe").spawn().is_ok()
}

#[tauri::command]
pub async fn get_setting(app: AppHandle, key: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<AppState>()
            .db
            .get_setting(&key)
            .ok()
            .flatten()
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
