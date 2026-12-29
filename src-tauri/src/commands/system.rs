use crate::{
    sys::{command_in_path, ps, ps_quote},
    types::{ActionResult, QuickTweakState, SystemStatus},
    AppState,
};
use serde_json::Value;
use std::process::Command;
use tauri::{AppHandle, Manager};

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
pub fn relaunch_as_admin(app: AppHandle) -> ActionResult {
    let exe = match std::env::current_exe() {
        Ok(p) => p,
        Err(e) => {
            return ActionResult {
                success: false,
                message: format!("Could not determine executable path: {e}"),
            };
        }
    };
    let quoted = ps_quote(&exe.to_string_lossy());
    match ps(&format!("Start-Process -FilePath {quoted} -Verb RunAs")) {
        Ok(_) => {
            app.exit(0);
            ActionResult {
                success: true,
                message: "Relaunching with administrator privileges…".into(),
            }
        }
        Err(e) => ActionResult {
            success: false,
            message: if e.trim().is_empty() {
                "Elevation cancelled by user.".into()
            } else {
                e
            },
        },
    }
}

#[tauri::command]
pub async fn get_quick_tweak_state() -> QuickTweakState {
    tauri::async_runtime::spawn_blocking(|| {
        let script = concat!(
            "$legacy = Test-Path 'HKCU:\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32'; ",
            "$endTaskVal = (Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced\\TaskbarDeveloperSettings' -Name 'TaskbarEndTask' -ErrorAction SilentlyContinue).TaskbarEndTask; ",
            "[PSCustomObject]@{legacyContextMenu=[bool]$legacy;taskbarEndTask=($endTaskVal -eq 1)} | ConvertTo-Json -Compress"
        );
        let parsed = ps(script)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .unwrap_or_default();
        QuickTweakState {
            legacy_context_menu: parsed["legacyContextMenu"].as_bool().unwrap_or(false),
            taskbar_end_task: parsed["taskbarEndTask"].as_bool().unwrap_or(false),
        }
    })
    .await
    .unwrap_or(QuickTweakState {
        legacy_context_menu: false,
        taskbar_end_task: false,
    })
}

#[tauri::command]
pub async fn set_legacy_context_menu(enabled: bool) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let script = if enabled {
            "New-Item -Path 'HKCU:\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32' -Value '' -Force | Out-Null; Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 300; if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer.exe }"
        } else {
            "Remove-Item -Path 'HKCU:\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}' -Recurse -Force -ErrorAction SilentlyContinue; Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 300; if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer.exe }"
        };
        match ps(script) {
            Ok(_) => ActionResult {
                success: true,
                message: if enabled {
                    "Legacy right-click menu enabled."
                } else {
                    "Default Windows 11 right-click menu restored."
                }
                .into(),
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
pub async fn set_taskbar_end_task(enabled: bool) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let val = if enabled { 1 } else { 0 };
        let script = format!(
            "$p = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced\\TaskbarDeveloperSettings'; New-Item -Path $p -Force | Out-Null; Set-ItemProperty -Path $p -Name 'TaskbarEndTask' -Type DWord -Value {val} -Force"
        );
        match ps(&script) {
            Ok(_) => ActionResult {
                success: true,
                message: if enabled {
                    "Enabled 'End task' on taskbar right-click."
                } else {
                    "Disabled 'End task' on taskbar right-click."
                }
                .into(),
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
