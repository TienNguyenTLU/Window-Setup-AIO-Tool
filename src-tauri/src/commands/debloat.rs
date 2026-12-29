use crate::{
    sys::ps,
    types::{ActionResult, DebloatItem},
    AppState,
};
use tauri::AppHandle;

fn items_catalog() -> Vec<(DebloatItem, &'static str)> {
    vec![
        (
            DebloatItem {
                id: "onedrive".into(),
                name: "Microsoft OneDrive".into(),
                category: "Core Bloat".into(),
                description: "Stops OneDrive and runs its built-in uninstaller silently.".into(),
                risk: "medium".into(),
                requires_admin: true,
            },
            concat!(
                "Stop-Process -Name OneDrive -Force -ErrorAction SilentlyContinue; ",
                "$setup64 = Join-Path $env:SystemRoot 'SysWOW64\\OneDriveSetup.exe'; ",
                "$setup32 = Join-Path $env:SystemRoot 'System32\\OneDriveSetup.exe'; ",
                "if (Test-Path $setup64) { Start-Process $setup64 '/uninstall' -Wait } ",
                "elseif (Test-Path $setup32) { Start-Process $setup32 '/uninstall' -Wait } ",
                "else { throw 'OneDriveSetup.exe not found on this system.' }"
            ),
        ),
        (
            DebloatItem {
                id: "edge".into(),
                name: "Microsoft Edge".into(),
                category: "Core Bloat".into(),
                description: "Attempts to uninstall Microsoft Edge via its setup binary or WinGet. May be restricted by Windows edition/region.".into(),
                risk: "high".into(),
                requires_admin: true,
            },
            concat!(
                "$edgeSetup = Get-ChildItem -Path \"${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\" -Recurse -Filter 'setup.exe' -ErrorAction SilentlyContinue | Select-Object -First 1; ",
                "if ($edgeSetup) { Start-Process $edgeSetup.FullName -ArgumentList '--uninstall --system-level --verbose-logging --force-uninstall' -Wait } ",
                "else { winget.exe uninstall --id Microsoft.Edge --exact --silent --accept-source-agreements }"
            ),
        ),
        (
            DebloatItem {
                id: "xbox".into(),
                name: "Xbox Apps & Game Bar".into(),
                category: "Gaming".into(),
                description: "Removes Xbox App, Gaming Overlay, Identity Provider, and TCUI for current user.".into(),
                risk: "low".into(),
                requires_admin: false,
            },
            "Get-AppxPackage -Name '*Xbox*' | Remove-AppxPackage -ErrorAction SilentlyContinue; Get-AppxPackage -Name 'Microsoft.GamingApp' | Remove-AppxPackage -ErrorAction SilentlyContinue",
        ),
        (
            DebloatItem {
                id: "bing-bloat".into(),
                name: "Bing News, Weather, Sports & Finance".into(),
                category: "Consumer Apps".into(),
                description: "Removes preinstalled Microsoft Bing content apps.".into(),
                risk: "low".into(),
                requires_admin: false,
            },
            "foreach ($n in 'Microsoft.BingNews','Microsoft.BingWeather','Microsoft.BingSports','Microsoft.BingFinance','Microsoft.BingSearch') { Get-AppxPackage -Name $n | Remove-AppxPackage -ErrorAction SilentlyContinue }",
        ),
        (
            DebloatItem {
                id: "teams-personal".into(),
                name: "Microsoft Teams (Personal Chat)".into(),
                category: "Consumer Apps".into(),
                description: "Removes consumer Microsoft Teams preinstalled on Windows 11.".into(),
                risk: "low".into(),
                requires_admin: false,
            },
            "Get-AppxPackage -Name 'MSTeams' | Remove-AppxPackage -ErrorAction SilentlyContinue; Get-AppxPackage -Name 'MicrosoftTeams' | Remove-AppxPackage -ErrorAction SilentlyContinue",
        ),
        (
            DebloatItem {
                id: "phone-link".into(),
                name: "Phone Link".into(),
                category: "Consumer Apps".into(),
                description: "Removes Microsoft Your Phone / Phone Link app.".into(),
                risk: "low".into(),
                requires_admin: false,
            },
            "Get-AppxPackage -Name 'Microsoft.YourPhone' | Remove-AppxPackage -ErrorAction SilentlyContinue",
        ),
        (
            DebloatItem {
                id: "solitaire".into(),
                name: "Solitaire & Casual Games".into(),
                category: "Consumer Apps".into(),
                description: "Removes Microsoft Solitaire Collection.".into(),
                risk: "low".into(),
                requires_admin: false,
            },
            "Get-AppxPackage -Name 'Microsoft.MicrosoftSolitaireCollection' | Remove-AppxPackage -ErrorAction SilentlyContinue",
        ),
        (
            DebloatItem {
                id: "cortana".into(),
                name: "Cortana".into(),
                category: "Legacy".into(),
                description: "Removes legacy Cortana package if installed.".into(),
                risk: "low".into(),
                requires_admin: false,
            },
            "Get-AppxPackage -Name 'Microsoft.549981C3F5F10' | Remove-AppxPackage -ErrorAction SilentlyContinue",
        ),
        (
            DebloatItem {
                id: "feedback-hub".into(),
                name: "Feedback Hub & Get Help".into(),
                category: "Consumer Apps".into(),
                description: "Removes Windows Feedback Hub and Get Help apps.".into(),
                risk: "low".into(),
                requires_admin: false,
            },
            "foreach ($n in 'Microsoft.WindowsFeedbackHub','Microsoft.GetHelp','Microsoft.Getstarted') { Get-AppxPackage -Name $n | Remove-AppxPackage -ErrorAction SilentlyContinue }",
        ),
        (
            DebloatItem {
                id: "clipchamp".into(),
                name: "Clipchamp Video Editor".into(),
                category: "Consumer Apps".into(),
                description: "Removes preinstalled Clipchamp app.".into(),
                risk: "low".into(),
                requires_admin: false,
            },
            "Get-AppxPackage -Name 'Clipchamp.Clipchamp' | Remove-AppxPackage -ErrorAction SilentlyContinue",
        ),
    ]
}

#[tauri::command]
pub fn get_debloat_items() -> Vec<DebloatItem> {
    items_catalog().into_iter().map(|(item, _)| item).collect()
}

#[tauri::command]
pub async fn run_debloat_item(app: AppHandle, item_id: String) -> ActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let Some((item, script)) = items_catalog()
            .into_iter()
            .find(|(it, _)| it.id == item_id)
        else {
            return ActionResult {
                success: false,
                message: "Debloat item not found.".into(),
            };
        };

        AppState::emit_log(
            &app,
            format!("[Debloat] Removing {}…", item.name),
            "info",
            None,
        );

        match ps(script) {
            Ok(_) => {
                let msg = format!("Finished debloat action for {}.", item.name);
                AppState::emit_log(&app, format!("[Debloat] {msg}"), "success", None);
                ActionResult {
                    success: true,
                    message: msg,
                }
            }
            Err(e) => {
                AppState::emit_log(
                    &app,
                    format!("[Debloat] Failed for {}: {e}", item.name),
                    "error",
                    None,
                );
                ActionResult {
                    success: false,
                    message: e,
                }
            }
        }
    })
    .await
    .unwrap_or_else(|e| ActionResult {
        success: false,
        message: e.to_string(),
    })
}
