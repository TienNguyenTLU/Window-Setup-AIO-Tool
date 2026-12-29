use crate::{
    sys::{dir_size, ps},
    types::{CleanCacheOptions, CleanCacheResult, TempScanResult},
};
use std::{env, fs, path::Path};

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
