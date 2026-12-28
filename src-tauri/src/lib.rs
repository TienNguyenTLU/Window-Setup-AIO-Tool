use serde_json::{json, Value};
use std::{
    collections::HashSet,
    env,
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        RwLock,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager, State};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const LOCAL_CATALOG: &str = include_str!("../../catalog/catalog.local.json");
const DEFAULT_CATALOG_URL: &str =
    "https://raw.githubusercontent.com/Windows-Setup-AIO/catalog/main/catalog.json";

struct AppState {
    catalog: RwLock<Value>,
    http: reqwest::Client,
    batch_running: AtomicBool,
    cancel_install: AtomicBool,
    log_seq: AtomicU64,
}

impl AppState {
    fn new(catalog: Value) -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_default();
        Self {
            catalog: RwLock::new(catalog),
            http,
            batch_running: AtomicBool::new(false),
            cancel_install: AtomicBool::new(false),
            log_seq: AtomicU64::new(0),
        }
    }

    fn get_catalog(&self) -> Value {
        self.catalog
            .read()
            .map(|c| c.clone())
            .unwrap_or_else(|e| e.into_inner().clone())
    }

    fn set_catalog(&self, value: Value) {
        if let Ok(mut guard) = self.catalog.write() {
            *guard = value;
        }
    }

    fn next_log_id(&self) -> String {
        let seq = self.log_seq.fetch_add(1, Ordering::Relaxed);
        format!("{}-{seq}", now_millis())
    }
}

fn new_command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

fn ps(script: &str) -> Result<String, String> {
    let output = new_command("powershell.exe")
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
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        if stderr.is_empty() {
            Err(String::from_utf8_lossy(&output.stdout).trim().to_string())
        } else {
            Err(stderr)
        }
    }
}

fn ps_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

fn native_run(program: &str, args: &[&str]) -> Result<String, String> {
    let output = new_command(program)
        .args(args)
        .output()
        .map_err(|e| e.to_string())?;
    if output.status.success() || output.status.code() == Some(3010) {
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let detail = if !stderr.is_empty() {
            stderr
        } else if !stdout.is_empty() {
            stdout
        } else {
            format!("exit code {:?}", output.status.code())
        };
        Err(detail)
    }
}

fn command_in_path(exe: &str) -> bool {
    if let Some(paths) = env::var_os("PATH") {
        for dir in env::split_paths(&paths) {
            if dir.join(exe).is_file() {
                return true;
            }
        }
    }
    if exe.eq_ignore_ascii_case("winget.exe") {
        if let Some(local) = env::var_os("LOCALAPPDATA") {
            let alias = PathBuf::from(local)
                .join("Microsoft")
                .join("WindowsApps")
                .join(exe);
            if alias.is_file() {
                return true;
            }
        }
    }
    false
}

fn char_slice(s: &str, start_char: usize, end_char: Option<usize>) -> &str {
    let mut byte_start = s.len();
    let mut byte_end = s.len();
    for (ci, (bi, _)) in s.char_indices().enumerate() {
        if ci == start_char {
            byte_start = bi;
        }
        if let Some(ec) = end_char {
            if ci == ec {
                byte_end = bi;
                break;
            }
        }
    }
    if byte_start >= byte_end {
        return "";
    }
    &s[byte_start..byte_end]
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
    let Some(id_byte) = header.find("Id") else {
        return Vec::new();
    };
    let Some(version_byte) = header.find("Version") else {
        return Vec::new();
    };
    if version_byte <= id_byte {
        return Vec::new();
    }
    let id_start = header[..id_byte].chars().count();
    let version_start = header[..version_byte].chars().count();
    let source_start = header
        .find("Source")
        .filter(|&sb| sb > version_byte)
        .map(|sb| header[..sb].chars().count());

    lines
        .iter()
        .skip(separator + 1)
        .filter_map(|line| {
            if line.contains("<additional entries truncated") {
                return None;
            }
            let name = char_slice(line, 0, Some(id_start)).trim();
            let id = char_slice(line, id_start, Some(version_start)).trim();
            let version = char_slice(line, version_start, source_start).trim();
            let source = source_start
                .map(|start| char_slice(line, start, None).trim())
                .unwrap_or("");
            if name.is_empty() || id.is_empty() {
                return None;
            }
            Some(json!({
                "id": id,
                "name": name,
                "version": if version.is_empty() { "Unknown" } else { version },
                "source": if source.is_empty() { "winget" } else { source }
            }))
        })
        .collect()
}

fn list_installed_apps_blocking() -> Vec<Value> {
    new_command("winget.exe")
        .args(["list", "--disable-interactivity"])
        .output()
        .map(|output| parse_winget_list(&String::from_utf8_lossy(&output.stdout)))
        .unwrap_or_default()
}

fn installed_ids_lower() -> HashSet<String> {
    list_installed_apps_blocking()
        .iter()
        .filter_map(|item| item["id"].as_str().map(|s| s.to_ascii_lowercase()))
        .collect()
}

fn installed_by_winget(id: &str) -> bool {
    new_command("winget.exe")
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

fn load_initial_catalog(app: &AppHandle) -> Value {
    if let Ok(dir) = app.path().app_data_dir() {
        let cached = dir.join("catalog.cache.json");
        if let Ok(data) = fs::read_to_string(cached) {
            if let Ok(v) = serde_json::from_str(&data) {
                return v;
            }
        }
    }
    serde_json::from_str(LOCAL_CATALOG).unwrap_or_else(
        |_| json!({"version":"1.0.0","categories":[],"packages":[],"tweaks":[],"presets":[]}),
    )
}

fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

fn now_timestamp() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let day_secs = secs % 86_400;
    let h = day_secs / 3_600;
    let m = (day_secs % 3_600) / 60;
    let s = day_secs % 60;
    format!("{h:02}:{m:02}:{s:02}Z")
}

fn emit_log(app: &AppHandle, text: impl Into<String>, level: &str, package_id: Option<&str>) {
    let id = app
        .try_state::<AppState>()
        .map(|s| s.next_log_id())
        .unwrap_or_else(|| format!("{}", now_millis()));
    let mut entry = json!({
        "id": id,
        "timestamp": now_timestamp(),
        "level": level,
        "text": text.into()
    });
    if let Some(pkg_id) = package_id {
        entry["packageId"] = json!(pkg_id);
    }
    let _ = app.emit("aio:log", entry);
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
    let mut last_error: Option<String> = None;

    if preferred == "winget" {
        if let Some(wid) = winget {
            emit_log(app, format!("[WinGet] Installing {name}…"), "info", Some(id));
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
        if let Some(cid) = choco {
            emit_log(
                app,
                format!("[Chocolatey] Installing {name}…"),
                "info",
                Some(id),
            );
            match native_run("choco.exe", &["install", cid, "-y", "--no-progress"]) {
                Ok(_) => success = true,
                Err(e) => last_error = Some(format!("Chocolatey: {e}")),
            }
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
        let detail = last_error
            .map(|e| {
                let first = e.lines().last().unwrap_or(&e);
                format!(" ({first})")
            })
            .unwrap_or_default();
        emit_log(
            app,
            format!("[Installer] Could not install {name}.{detail}"),
            "error",
            Some(id),
        );
    }
    success
}

fn dir_size(path: &Path, skip_names: &[&str]) -> u64 {
    let Ok(entries) = fs::read_dir(path) else {
        return 0;
    };
    let mut total = 0u64;
    for entry in entries.flatten() {
        let Ok(ft) = entry.file_type() else {
            continue;
        };
        if ft.is_symlink() {
            continue;
        }
        if !skip_names.is_empty() {
            let name = entry.file_name();
            if skip_names
                .iter()
                .any(|skip| name.eq_ignore_ascii_case(skip))
            {
                continue;
            }
        }
        if ft.is_dir() {
            total += dir_size(&entry.path(), &[]);
        } else if ft.is_file() {
            total += entry.metadata().map(|m| m.len()).unwrap_or(0);
        }
    }
    total
}

fn tweak_command(app: &AppHandle, tweak_id: &str, revert: bool, check: bool) -> Value {
    let data = app.state::<AppState>().get_catalog();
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
fn get_catalog(state: State<'_, AppState>) -> Value {
    state.get_catalog()
}

#[tauri::command]
async fn sync_catalog(app: AppHandle, state: State<'_, AppState>) -> Result<Value, String> {
    let current = state.get_catalog();
    let url = env::var("AIO_REMOTE_CATALOG_URL").unwrap_or_else(|_| DEFAULT_CATALOG_URL.into());
    let response = match state.http.get(url).send().await {
        Ok(res) => res,
        Err(_) => {
            return Ok(
                json!({"updated":false,"catalog":current,"message":"Offline. Using the bundled catalog."}),
            );
        }
    };
    if !response.status().is_success() {
        return Ok(json!({
            "updated": false,
            "catalog": current,
            "message": format!("Catalog server returned HTTP {}.", response.status())
        }));
    }
    match response.json::<Value>().await {
        Ok(remote) if remote["version"].is_string() && remote["packages"].is_array() => {
            if remote["version"] != current["version"] {
                if let Ok(dir) = app.path().app_data_dir() {
                    let _ = fs::create_dir_all(&dir);
                    if fs::write(dir.join("catalog.cache.json"), remote.to_string()).is_ok() {
                        state.set_catalog(remote.clone());
                        return Ok(
                            json!({"updated":true,"catalog":remote,"message":"Catalog updated."}),
                        );
                    }
                }
                Ok(
                    json!({"updated":false,"catalog":current,"message":"Could not save catalog cache."}),
                )
            } else {
                Ok(
                    json!({"updated":false,"catalog":current,"message":"Catalog is already current."}),
                )
            }
        }
        _ => Ok(json!({"updated":false,"catalog":current,"message":"Remote catalog is invalid."})),
    }
}

#[tauri::command]
async fn get_system_status() -> Value {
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
        json!({
            "isAdmin": parsed["isAdmin"].as_bool().unwrap_or(false),
            "wingetAvailable": winget_available,
            "chocoAvailable": choco_available,
            "osVersion": parsed["osVersion"].as_str().unwrap_or("Windows"),
            "powershellVersion": parsed["powershellVersion"].as_str()
        })
    })
    .await
    .unwrap_or_else(|_| {
        json!({
            "isAdmin": false,
            "wingetAvailable": false,
            "chocoAvailable": false,
            "osVersion": "Windows",
            "powershellVersion": Value::Null
        })
    })
}

#[tauri::command]
async fn clean_temp_cache() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let temp = env::temp_dir();
        let mut cleaned = Vec::new();
        let mut freed_bytes = 0u64;
        for name in ["WinGet", "chocolatey"] {
            let path = temp.join(name);
            if path.exists() {
                let size = dir_size(&path, &[]);
                if fs::remove_dir_all(&path).is_ok() {
                    freed_bytes += size;
                    cleaned.push(path.to_string_lossy().to_string());
                }
            }
        }
        json!({
            "freedBytes": freed_bytes,
            "cleanedPaths": cleaned,
            "success": true,
            "message": format!("Cleaned {} temporary folders.", cleaned.len())
        })
    })
    .await
    .unwrap_or_else(|_| {
        json!({"freedBytes":0,"cleanedPaths":[],"success":false,"message":"Cleanup task failed."})
    })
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
async fn get_installed_package_ids(app: AppHandle) -> Vec<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let data = app.state::<AppState>().get_catalog();
        let installed = installed_ids_lower();
        data["packages"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|pkg| {
                pkg["wingetId"]
                    .as_str()
                    .is_some_and(|id| installed.contains(&id.to_ascii_lowercase()))
            })
            .filter_map(|pkg| pkg["id"].as_str().map(str::to_owned))
            .collect()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
async fn check_package_installed(winget_id: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || installed_by_winget(&winget_id))
        .await
        .unwrap_or(false)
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
    let data = app.state::<AppState>().get_catalog();
    let Some(mut pkg) = data["packages"]
        .as_array()
        .and_then(|a| a.iter().find(|p| p["id"] == package_id))
        .cloned()
    else {
        return json!({"success":false,"message":"Package not found."});
    };
    if let Some(wid) = pkg["wingetId"].as_str() {
        if installed_by_winget(wid) {
            return json!({"success":true,"alreadyInstalled":true,"message":"Already installed."});
        }
    }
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
    let state = app.state::<AppState>();
    if state
        .batch_running
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        emit_log(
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

    let mut installed_lower = installed_ids_lower();

    for (index, id) in ids.iter().enumerate() {
        if state.cancel_install.load(Ordering::SeqCst) {
            emit_log(&app, "[Queue] Installation cancelled.", "info", None);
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
        let winget_id = pkg["wingetId"].as_str();
        let already_installed =
            winget_id.is_some_and(|wid| installed_lower.contains(&wid.to_ascii_lowercase()));
        if already_installed {
            success += 1;
            emit_progress(&app, id, "skipped", 100, "Already installed");
            continue;
        }
        if run_package(&app, pkg) {
            success += 1;
            if let Some(wid) = winget_id {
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
        json!({"total":total,"success":success,"failed":failed}),
    );
    failed == 0
}

#[tauri::command]
fn cancel_installation(state: State<'_, AppState>) -> bool {
    state.cancel_install.store(true, Ordering::SeqCst);
    true
}

#[tauri::command]
async fn apply_tweak(app: AppHandle, tweak_id: String) -> Value {
    tauri::async_runtime::spawn_blocking(move || tweak_command(&app, &tweak_id, false, false))
        .await
        .unwrap_or_else(|e| json!({"success":false,"message":e.to_string()}))
}

#[tauri::command]
async fn revert_tweak(app: AppHandle, tweak_id: String) -> Value {
    tauri::async_runtime::spawn_blocking(move || tweak_command(&app, &tweak_id, true, false))
        .await
        .unwrap_or_else(|e| json!({"success":false,"message":e.to_string()}))
}

#[tauri::command]
async fn check_tweak(app: AppHandle, tweak_id: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        tweak_command(&app, &tweak_id, false, true)
            .as_bool()
            .unwrap_or(false)
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
async fn get_network_status() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let output = ps(concat!(
            "Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object { ",
            "$a=$_; ",
            "$d=(Get-DnsClientServerAddress -InterfaceIndex $a.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses; ",
            "[PSCustomObject]@{name=$a.Name;interfaceAlias=$a.InterfaceAlias;status=$a.Status;dnsServers=@($d | Where-Object { $_ })} ",
            "} | ConvertTo-Json -Compress"
        ))
        .unwrap_or_default();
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
    })
    .await
    .unwrap_or_else(|_| json!({"activeAdapter":Value::Null,"allAdapters":[]}))
}

#[tauri::command]
async fn set_dns(
    interface_alias: String,
    primary_dns: String,
    secondary_dns: Option<String>,
) -> Value {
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
            Ok(_) => json!({"success":true,"message":"DNS servers updated."}),
            Err(e) => json!({"success":false,"message":e}),
        }
    })
    .await
    .unwrap_or_else(|e| json!({"success":false,"message":e.to_string()}))
}

#[tauri::command]
async fn reset_dns(interface_alias: String) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        match ps(&format!(
            "Set-DnsClientServerAddress -InterfaceAlias {} -ResetServerAddresses -ErrorAction Stop; Clear-DnsClientCache",
            ps_quote(&interface_alias)
        )) {
            Ok(_) => json!({"success":true,"message":"DNS restored to automatic."}),
            Err(e) => json!({"success":false,"message":e}),
        }
    })
    .await
    .unwrap_or_else(|e| json!({"success":false,"message":e.to_string()}))
}

#[tauri::command]
async fn flush_dns() -> Value {
    tauri::async_runtime::spawn_blocking(|| match native_run("ipconfig.exe", &["/flushdns"]) {
        Ok(_) => json!({"success":true,"message":"DNS cache flushed."}),
        Err(e) => json!({"success":false,"message":e}),
    })
    .await
    .unwrap_or_else(|e| json!({"success":false,"message":e.to_string()}))
}

#[tauri::command]
async fn renew_ip() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let _ = native_run("ipconfig.exe", &["/release"]);
        match native_run("ipconfig.exe", &["/renew"]) {
            Ok(_) => json!({"success":true,"message":"IP address renewed."}),
            Err(e) => json!({"success":false,"message":e}),
        }
    })
    .await
    .unwrap_or_else(|e| json!({"success":false,"message":e.to_string()}))
}

#[tauri::command]
async fn reset_winsock() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let w = native_run("netsh.exe", &["winsock", "reset"]);
        let ip = native_run("netsh.exe", &["int", "ip", "reset"]);
        match (w, ip) {
            (Ok(_), Ok(_)) => {
                json!({"success":true,"message":"Network stack reset. Restart Windows to finish."})
            }
            (Err(e), _) | (_, Err(e)) => json!({"success":false,"message":e}),
        }
    })
    .await
    .unwrap_or_else(|e| json!({"success":false,"message":e.to_string()}))
}

#[tauri::command]
async fn test_ping(host: String) -> Option<i64> {
    if host
        .chars()
        .any(|c| !(c.is_ascii_alphanumeric() || ".-:".contains(c)))
    {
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
async fn list_installed_apps() -> Vec<Value> {
    tauri::async_runtime::spawn_blocking(list_installed_apps_blocking)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn uninstall_app(app_id_or_name: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        native_run(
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
        .is_ok()
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
async fn scan_temp_caches() -> Value {
    tauri::async_runtime::spawn_blocking(|| {
        let temp = env::temp_dir();
        let sys = Path::new("C:\\Windows\\Temp");
        let winget = dir_size(&temp.join("WinGet"), &[]);
        let choco = dir_size(&temp.join("chocolatey"), &[]);
        let user_other = dir_size(&temp, &["WinGet", "chocolatey"]);
        let system = dir_size(sys, &[]);
        let total = user_other + winget + choco + system;
        json!({
            "userTempBytes": user_other + winget + choco,
            "systemTempBytes": system,
            "wingetCacheBytes": winget,
            "chocoCacheBytes": choco,
            "recycleBinBytes": 0,
            "totalBytes": total
        })
    })
    .await
    .unwrap_or_else(|_| {
        json!({
            "userTempBytes": 0,
            "systemTempBytes": 0,
            "wingetCacheBytes": 0,
            "chocoCacheBytes": 0,
            "recycleBinBytes": 0,
            "totalBytes": 0
        })
    })
}

#[tauri::command]
async fn clean_temp_caches(options: Value) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        let temp = env::temp_dir();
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
                            let Ok(ft) = e.file_type() else {
                                continue;
                            };
                            if ft.is_dir() && !ft.is_symlink() {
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
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
fn run_disk_cleanup() -> bool {
    Command::new("cleanmgr.exe")
        .args(["/d", "C:"])
        .spawn()
        .is_ok()
}

#[tauri::command]
async fn create_restore_point(description: Option<String>) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        let desc = ps_quote(
            description
                .as_deref()
                .unwrap_or("AIO-Tool Setup Checkpoint"),
        );
        ps(&format!(
            "Enable-ComputerRestore -Drive 'C:\\' -ErrorAction SilentlyContinue; Checkpoint-Computer -Description {desc} -RestorePointType APPLICATION_INSTALL"
        ))
        .is_ok()
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
fn open_restore_gui() -> bool {
    Command::new("rstrui.exe").spawn().is_ok()
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let initial_catalog = load_initial_catalog(app.handle());
            app.manage(AppState::new(initial_catalog));
            Ok(())
        })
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
