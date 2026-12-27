use serde_json::{json, Value};
use std::{
    fs,
    path::Path,
    process::Command,
    sync::atomic::{AtomicBool, Ordering},
};
use tauri::{AppHandle, Emitter, Manager};

static CANCEL_INSTALL: AtomicBool = AtomicBool::new(false);
const LOCAL_CATALOG: &str = include_str!("../../catalog/catalog.local.json");

fn ps(script: &str) -> Result<String, String> {
    let output = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            script,
        ])
        .output()
        .map_err(|e| e.to_string())?;
    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).trim().to_string())
    }
}

fn ps_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}
fn native_success(program: &str, args: &[&str]) -> bool {
    Command::new(program)
        .args(args)
        .status()
        .map(|s| s.success() || s.code() == Some(3010))
        .unwrap_or(false)
}
fn parse_winget_list(output: &str) -> Vec<Value> {
    let lines: Vec<&str> = output
        .lines()
        .map(str::trim_end)
        .filter(|line| !line.trim().is_empty())
        .collect();
    let Some(separator) = lines
        .iter()
        .position(|line| line.trim_start().starts_with("---"))
    else {
        return Vec::new();
    };
    if separator == 0 {
        return Vec::new();
    }
    let header = lines[separator - 1];
    let Some(id_start) = header.find("Id") else {
        return Vec::new();
    };
    let Some(version_start) = header.find("Version") else {
        return Vec::new();
    };
    let source_start = header.find("Source");
    lines.iter().skip(separator + 1).filter_map(|line| {
        if line.contains("<additional entries truncated") || line.len() <= id_start { return None; }
        let name = line.get(..id_start).unwrap_or("").trim();
        let id = line.get(id_start..version_start).unwrap_or("").trim();
        let version = line.get(version_start..source_start.unwrap_or(line.len())).unwrap_or("").trim();
        let source = source_start.and_then(|start| line.get(start..)).unwrap_or("").trim();
        if name.is_empty() || id.is_empty() { return None; }
        Some(json!({"id":id,"name":name,"version":if version.is_empty(){"Unknown"}else{version},"source":if source.is_empty(){"winget"}else{source}}))
    }).collect()
}
fn installed_by_winget(id: &str) -> bool {
    Command::new("winget.exe")
        .args(["list", "--disable-interactivity", "--exact", "--id", id])
        .output()
        .map(|output| {
            parse_winget_list(&String::from_utf8_lossy(&output.stdout))
                .iter()
                .any(|item| {
                    item["id"]
                        .as_str()
                        .is_some_and(|found| found.eq_ignore_ascii_case(id))
                })
        })
        .unwrap_or(false)
}
fn catalog(app: &AppHandle) -> Value {
    let cached = app
        .path()
        .app_data_dir()
        .ok()
        .map(|p| p.join("catalog.cache.json"));
    if let Some(path) = cached {
        if let Ok(data) = fs::read_to_string(path) {
            if let Ok(v) = serde_json::from_str(&data) {
                return v;
            }
        }
    }
    serde_json::from_str(LOCAL_CATALOG).unwrap_or_else(
        |_| json!({"version":"1.0.0","categories":[],"packages":[],"tweaks":[],"presets":[]}),
    )
}
fn emit_log(app: &AppHandle, text: impl Into<String>, level: &str, package_id: Option<&str>) {
    let mut entry = json!({"id": format!("{}", chrono_like_now()), "timestamp": "", "level": level, "text": text.into()});
    if let Some(id) = package_id {
        entry["packageId"] = json!(id);
    }
    let _ = app.emit("aio:log", entry);
}
fn chrono_like_now() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}
fn emit_progress(app: &AppHandle, id: &str, status: &str, progress: i32, message: &str) {
    let _ = app.emit(
        "aio:install-progress",
        json!({"packageId":id,"status":status,"progress":progress,"message":message}),
    );
}
fn run_package(app: &AppHandle, pkg: &Value) -> bool {
    let id = pkg["id"].as_str().unwrap_or("");
    let name = pkg["name"].as_str().unwrap_or(id);
    let preferred = pkg["preferredSource"].as_str().unwrap_or("winget");
    let winget = pkg["wingetId"].as_str();
    let choco = pkg["chocoId"].as_str();
    let mut success = false;
    if preferred == "winget" {
        if let Some(wid) = winget {
            emit_log(
                app,
                format!("[WinGet] Installing {name}…"),
                "info",
                Some(id),
            );
            success = native_success(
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
            );
        }
    }
    if !success {
        if let Some(cid) = choco {
            emit_log(
                app,
                format!("[Chocolatey] Installing {name}…"),
                "info",
                Some(id),
            );
            success = native_success("choco.exe", &["install", cid, "-y", "--no-progress"]);
        }
    }
    if success {
        emit_log(
            app,
            format!("[Installer] Installed {name}."),
            "success",
            Some(id),
        );
    } else {
        emit_log(app, format!("[Installer] Could not install {name}. Check package manager availability and logs."), "error", Some(id));
    }
    success
}

#[tauri::command]
fn get_catalog(app: AppHandle) -> Value {
    catalog(&app)
}

#[tauri::command]
async fn sync_catalog(app: AppHandle) -> Value {
    let current = catalog(&app);
    let url = std::env::var("AIO_REMOTE_CATALOG_URL").unwrap_or_else(|_| {
        "https://raw.githubusercontent.com/Windows-Setup-AIO/catalog/main/catalog.json".into()
    });
    match reqwest::get(url).await {
        Ok(response) if response.status().is_success() => match response.json::<Value>().await {
            Ok(remote) if remote["version"].is_string() && remote["packages"].is_array() => {
                if remote["version"] != current["version"] {
                    if let Ok(dir) = app.path().app_data_dir() {
                        let _ = fs::create_dir_all(&dir);
                        if fs::write(dir.join("catalog.cache.json"), remote.to_string()).is_ok() {
                            return json!({"updated":true,"catalog":remote,"message":"Catalog updated."});
                        }
                    }
                    json!({"updated":false,"catalog":current,"message":"Could not save catalog cache."})
                } else {
                    json!({"updated":false,"catalog":current,"message":"Catalog is already current."})
                }
            }
            _ => json!({"updated":false,"catalog":current,"message":"Remote catalog is invalid."}),
        },
        Ok(response) => {
            json!({"updated":false,"catalog":current,"message":format!("Catalog server returned HTTP {}.", response.status())})
        }
        Err(_) => {
            json!({"updated":false,"catalog":current,"message":"Offline. Using the bundled catalog."})
        }
    }
}

#[tauri::command]
fn get_system_status() -> Value {
    let is_admin = ps("([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)").map(|s| s.eq_ignore_ascii_case("true")).unwrap_or(false);
    json!({"isAdmin":is_admin,"wingetAvailable":ps("Get-Command winget -ErrorAction Stop | Out-Null").is_ok(),"chocoAvailable":ps("Get-Command choco -ErrorAction Stop | Out-Null").is_ok(),"osVersion":ps("[System.Environment]::OSVersion.VersionString").unwrap_or_else(|_| "Windows".into()),"powershellVersion":ps("$PSVersionTable.PSVersion.ToString()")})
}

#[tauri::command]
fn clean_temp_cache() -> Value {
    let temp = std::env::temp_dir();
    let mut cleaned = Vec::new();
    for name in ["WinGet", "chocolatey"] {
        let path = temp.join(name);
        if path.exists() && fs::remove_dir_all(&path).is_ok() {
            cleaned.push(path.to_string_lossy().to_string());
        }
    }
    json!({"freedBytes":0,"cleanedPaths":cleaned,"success":true,"message":format!("Cleaned {} temporary folders.", cleaned.len())})
}

#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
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
fn get_installed_package_ids(app: AppHandle) -> Vec<String> {
    let data = catalog(&app);
    let installed: std::collections::HashSet<String> = list_installed_apps()
        .iter()
        .filter_map(|item| item["id"].as_str().map(str::to_owned))
        .collect();
    data["packages"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|pkg| {
            pkg["wingetId"]
                .as_str()
                .is_some_and(|id| installed.contains(id))
        })
        .filter_map(|pkg| pkg["id"].as_str().map(str::to_owned))
        .collect()
}
#[tauri::command]
fn check_package_installed(winget_id: String) -> bool {
    installed_by_winget(&winget_id)
}

#[tauri::command]
async fn install_package(
    app: AppHandle,
    package_id: String,
    preferred_source: Option<String>,
) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        install_package_blocking(app, package_id, preferred_source)
    })
    .await
    .unwrap_or_else(|e| json!({"success":false,"message":e.to_string()}))
}

fn install_package_blocking(
    app: AppHandle,
    package_id: String,
    preferred_source: Option<String>,
) -> Value {
    let data = catalog(&app);
    let Some(pkg) = data["packages"]
        .as_array()
        .and_then(|a| a.iter().find(|p| p["id"] == package_id))
        .cloned()
    else {
        return json!({"success":false,"message":"Package not found."});
    };
    if let Some(wid) = pkg["wingetId"].as_str() {
        if check_package_installed(wid.to_string()) {
            return json!({"success":true,"alreadyInstalled":true,"message":"Already installed."});
        }
    }
    let mut pkg = pkg;
    if let Some(source) = preferred_source {
        pkg["preferredSource"] = json!(source);
    }
    json!({"success":run_package(&app, &pkg)})
}

#[tauri::command]
async fn install_batch(app: AppHandle, request: Value) -> bool {
    tauri::async_runtime::spawn_blocking(move || install_batch_blocking(app, request))
        .await
        .unwrap_or(false)
}

fn install_batch_blocking(app: AppHandle, request: Value) -> bool {
    CANCEL_INSTALL.store(false, Ordering::SeqCst);
    let data = catalog(&app);
    let ids = request["packageIds"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let total = ids.len();
    let mut success = 0;
    let mut failed = 0;
    emit_log(
        &app,
        format!("[Queue] Starting {total} package installs."),
        "info",
        None,
    );
    for (index, id) in ids.iter().enumerate() {
        if CANCEL_INSTALL.load(Ordering::SeqCst) {
            break;
        }
        let Some(id) = id.as_str() else {
            continue;
        };
        let pkg = data["packages"]
            .as_array()
            .and_then(|a| a.iter().find(|p| p["id"] == id));
        let Some(pkg) = pkg else {
            failed += 1;
            emit_progress(&app, id, "failed", 0, "Package not found");
            continue;
        };
        emit_progress(
            &app,
            id,
            "installing",
            (((index + 1) * 100) / total.max(1)) as i32,
            "Installing…",
        );
        let installed = pkg["wingetId"]
            .as_str()
            .map(|wid| check_package_installed(wid.to_string()))
            .unwrap_or(false);
        if installed {
            success += 1;
            emit_progress(&app, id, "skipped", 100, "Already installed");
            continue;
        }
        if run_package(&app, pkg) {
            success += 1;
            emit_progress(&app, id, "success", 100, "Install complete");
        } else {
            failed += 1;
            emit_progress(&app, id, "failed", 100, "Install failed");
        }
    }
    let _ = app.emit(
        "aio:queue-complete",
        json!({"total":total,"success":success,"failed":failed}),
    );
    failed == 0
}
#[tauri::command]
fn cancel_installation() -> bool {
    CANCEL_INSTALL.store(true, Ordering::SeqCst);
    true
}

fn tweak_command(app: &AppHandle, tweak_id: &str, revert: bool, check: bool) -> Value {
    let data = catalog(app);
    let Some(tweak) = data["tweaks"]
        .as_array()
        .and_then(|a| a.iter().find(|t| t["id"] == tweak_id))
    else {
        return json!({"success":false,"message":"Tweak not found."});
    };
    if check {
        let cmd = tweak["checkCommand"].as_str().unwrap_or("");
        return json!(ps(cmd)
            .map(|s| s.eq_ignore_ascii_case("true") || s.eq_ignore_ascii_case("1"))
            .unwrap_or(false));
    }
    let field = if revert { "revertCommand" } else { "command" };
    let Some(cmd) = tweak[field].as_str() else {
        return json!({"success":false,"message":"This tweak has no automatic revert command."});
    };
    match ps(cmd) {
        Ok(_) => {
            json!({"success":true,"message":if revert {"Tweak reverted."} else {"Tweak applied."}})
        }
        Err(e) => json!({"success":false,"message":e}),
    }
}
#[tauri::command]
fn apply_tweak(app: AppHandle, tweak_id: String) -> Value {
    tweak_command(&app, &tweak_id, false, false)
}
#[tauri::command]
fn revert_tweak(app: AppHandle, tweak_id: String) -> Value {
    tweak_command(&app, &tweak_id, true, false)
}
#[tauri::command]
fn check_tweak(app: AppHandle, tweak_id: String) -> bool {
    tweak_command(&app, &tweak_id, false, true)
        .as_bool()
        .unwrap_or(false)
}

#[tauri::command]
fn get_network_status() -> Value {
    let output = ps("Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object { $a=$_; $d=(Get-DnsClientServerAddress -InterfaceIndex $a.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses; [PSCustomObject]@{name=$a.Name;interfaceAlias=$a.InterfaceAlias;status=$a.Status;dnsServers=@($d)} } | ConvertTo-Json -Compress").unwrap_or_default();
    let adapters: Vec<Value> = serde_json::from_str::<Value>(&output)
        .map(|v| {
            if let Some(a) = v.as_array() {
                a.clone()
            } else {
                vec![v]
            }
        })
        .unwrap_or_default();
    json!({"activeAdapter":adapters.first().cloned().unwrap_or(Value::Null),"allAdapters":adapters})
}
#[tauri::command]
fn set_dns(interface_alias: String, primary_dns: String, secondary_dns: Option<String>) -> Value {
    let alias = ps_quote(&interface_alias);
    let mut servers = vec![ps_quote(&primary_dns)];
    if let Some(s) = secondary_dns {
        servers.push(ps_quote(&s));
    }
    match ps(&format!("Set-DnsClientServerAddress -InterfaceAlias {alias} -ServerAddresses ({}) -ErrorAction Stop; Clear-DnsClientCache",servers.join(","))) { Ok(_) => json!({"success":true,"message":"DNS servers updated."}),Err(e)=>json!({"success":false,"message":e}) }
}
#[tauri::command]
fn reset_dns(interface_alias: String) -> Value {
    match ps(&format!("Set-DnsClientServerAddress -InterfaceAlias {} -ResetServerAddresses -ErrorAction Stop; Clear-DnsClientCache",ps_quote(&interface_alias))) {Ok(_)=>json!({"success":true,"message":"DNS restored to automatic."}),Err(e)=>json!({"success":false,"message":e})}
}
#[tauri::command]
fn flush_dns() -> Value {
    match ps("Clear-DnsClientCache; ipconfig /flushdns") {
        Ok(_) => json!({"success":true,"message":"DNS cache flushed."}),
        Err(e) => json!({"success":false,"message":e}),
    }
}
#[tauri::command]
fn renew_ip() -> Value {
    let _ = ps("ipconfig /release");
    match ps("ipconfig /renew") {
        Ok(_) => json!({"success":true,"message":"IP address renewed."}),
        Err(e) => json!({"success":false,"message":e}),
    }
}
#[tauri::command]
fn reset_winsock() -> Value {
    match ps("netsh winsock reset; netsh int ip reset") {
        Ok(_) => {
            json!({"success":true,"message":"Network stack reset. Restart Windows to finish."})
        }
        Err(e) => json!({"success":false,"message":e}),
    }
}
#[tauri::command]
fn test_ping(host: String) -> Option<i64> {
    if host
        .chars()
        .any(|c| !(c.is_ascii_alphanumeric() || ".-:".contains(c)))
    {
        return None;
    }
    ps(&format!(
        "(Test-Connection -ComputerName {} -Count 1 -ErrorAction Stop).ResponseTime",
        ps_quote(&host)
    ))
    .ok()?
    .trim()
    .parse()
    .ok()
}

#[tauri::command]
fn list_installed_apps() -> Vec<Value> {
    Command::new("winget.exe")
        .args(["list", "--disable-interactivity"])
        .output()
        .map(|output| parse_winget_list(&String::from_utf8_lossy(&output.stdout)))
        .unwrap_or_default()
}
#[tauri::command]
fn uninstall_app(app_id_or_name: String) -> bool {
    native_success(
        "winget.exe",
        &[
            "uninstall",
            "--id",
            &app_id_or_name,
            "--exact",
            "--silent",
            "--accept-source-agreements",
        ],
    )
}

fn dir_size(path: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(path) else {
        return 0;
    };
    entries
        .flatten()
        .map(|e| {
            let p = e.path();
            if p.is_dir() {
                dir_size(&p)
            } else {
                e.metadata().map(|m| m.len()).unwrap_or(0)
            }
        })
        .sum()
}
#[tauri::command]
fn scan_temp_caches() -> Value {
    let temp = std::env::temp_dir();
    let sys = Path::new("C:\\Windows\\Temp");
    let user = dir_size(&temp);
    let system = dir_size(sys);
    let winget = dir_size(&temp.join("WinGet"));
    let choco = dir_size(&temp.join("chocolatey"));
    json!({"userTempBytes":user,"systemTempBytes":system,"wingetCacheBytes":winget,"chocoCacheBytes":choco,"recycleBinBytes":0,"totalBytes":user+system+winget+choco})
}
#[tauri::command]
fn clean_temp_caches(options: Value) -> bool {
    let temp = std::env::temp_dir();
    let mut ok = true;
    for (key, path) in [
        ("cleanUserTemp", temp.clone()),
        ("cleanSysTemp", Path::new("C:\\Windows\\Temp").to_path_buf()),
        ("cleanWinGet", temp.join("WinGet")),
        ("cleanChoco", temp.join("chocolatey")),
    ] {
        if options[key].as_bool().unwrap_or(false) && path.exists() {
            if key == "cleanUserTemp" || key == "cleanSysTemp" {
                if let Ok(entries) = fs::read_dir(path) {
                    for e in entries.flatten() {
                        if e.path().is_dir() {
                            let _ = fs::remove_dir_all(e.path());
                        } else {
                            let _ = fs::remove_file(e.path());
                        }
                    }
                }
            } else if fs::remove_dir_all(path).is_err() {
                ok = false;
            }
        }
    }
    if options["emptyRecycleBin"].as_bool().unwrap_or(false) {
        ok &= ps("Clear-RecycleBin -Force -ErrorAction SilentlyContinue").is_ok();
    }
    ok
}
#[tauri::command]
fn run_disk_cleanup() -> bool {
    Command::new("cleanmgr.exe")
        .args(["/d", "C:"])
        .spawn()
        .is_ok()
}
#[tauri::command]
fn create_restore_point(description: Option<String>) -> bool {
    let desc = ps_quote(
        description
            .as_deref()
            .unwrap_or("AIO-Tool Setup Checkpoint"),
    );
    ps(&format!("Enable-ComputerRestore -Drive 'C:\\' -ErrorAction SilentlyContinue; Checkpoint-Computer -Description {desc} -RestorePointType APPLICATION_INSTALL")).is_ok()
}
#[tauri::command]
fn open_restore_gui() -> bool {
    Command::new("rstrui.exe").spawn().is_ok()
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_catalog,
            sync_catalog,
            get_system_status,
            clean_temp_cache,
            open_external,
            get_installed_package_ids,
            check_package_installed,
            install_package,
            install_batch,
            cancel_installation,
            apply_tweak,
            revert_tweak,
            check_tweak,
            get_network_status,
            set_dns,
            reset_dns,
            flush_dns,
            renew_ip,
            reset_winsock,
            test_ping,
            list_installed_apps,
            uninstall_app,
            scan_temp_caches,
            clean_temp_caches,
            run_disk_cleanup,
            create_restore_point,
            open_restore_gui
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}
