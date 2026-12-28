use crate::types::InstalledApp;
use std::{
    collections::HashSet,
    env, fs,
    path::{Path, PathBuf},
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Creates a Command that hides the console window on Windows.
pub fn new_command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

/// Executes a PowerShell snippet non-interactively without creating a console window.
pub fn ps(script: &str) -> Result<String, String> {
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

/// Single-quotes a string safely for PowerShell.
pub fn ps_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

/// Runs a native CLI command and treats exit code 0 or 3010 (reboot required) as success.
pub fn native_run(program: &str, args: &[&str]) -> Result<String, String> {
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

/// Checks whether an executable exists on PATH (plus WindowsApps alias for winget.exe).
pub fn command_in_path(exe: &str) -> bool {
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

/// Slices a UTF-8 string by Unicode scalar (char) offsets instead of byte offsets.
pub fn char_slice(s: &str, start_char: usize, end_char: Option<usize>) -> &str {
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

/// Parses `winget list` tabular output safely using character column offsets.
pub fn parse_winget_list(output: &str) -> Vec<InstalledApp> {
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
            Some(InstalledApp {
                id: id.to_string(),
                name: name.to_string(),
                version: if version.is_empty() {
                    "Unknown".to_string()
                } else {
                    version.to_string()
                },
                source: if source.is_empty() {
                    "winget".to_string()
                } else {
                    source.to_string()
                },
            })
        })
        .collect()
}

pub fn list_installed_apps_blocking() -> Vec<InstalledApp> {
    new_command("winget.exe")
        .args(["list", "--disable-interactivity"])
        .output()
        .map(|output| parse_winget_list(&String::from_utf8_lossy(&output.stdout)))
        .unwrap_or_default()
}

pub fn installed_ids_lower() -> HashSet<String> {
    list_installed_apps_blocking()
        .into_iter()
        .map(|app| app.id.to_ascii_lowercase())
        .collect()
}

pub fn installed_by_winget(id: &str) -> bool {
    new_command("winget.exe")
        .args(["list", "--disable-interactivity", "--exact", "--id", id])
        .output()
        .map(|output| {
            parse_winget_list(&String::from_utf8_lossy(&output.stdout))
                .iter()
                .any(|item| item.id.eq_ignore_ascii_case(id))
        })
        .unwrap_or(false)
}

/// Computes directory size recursively without following symlinks/junctions.
/// Direct children matching `skip_names` (case-insensitive) are excluded.
pub fn dir_size(path: &Path, skip_names: &[&str]) -> u64 {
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

pub fn is_valid_host(host: &str) -> bool {
    !host.is_empty()
        && host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || ".-:".contains(c))
}

pub fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

pub fn now_timestamp() -> String {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ps_quote_escapes_single_quotes() {
        assert_eq!(ps_quote("abc"), "'abc'");
        assert_eq!(ps_quote("O'Brien's PC"), "'O''Brien''s PC'");
    }

    #[test]
    fn char_slice_handles_utf8_names() {
        let s = "App™ Name  id.here";
        assert_eq!(char_slice(s, 0, Some(9)), "App™ Name");
        assert_eq!(char_slice(s, 11, None), "id.here");
        assert_eq!(char_slice(s, 50, Some(60)), "");
    }

    #[test]
    fn parse_winget_list_parses_unicode_rows() {
        let sample = "\
Name               Id                      Version   Source
------------------------------------------------------------
Visual Studio Code Microsoft.VisualStudio  1.95.0    winget
Phần mềm™ Test     Vendor.TestApp          2.0.1     winget
<additional entries truncated due to result limit>
";
        let apps = parse_winget_list(sample);
        assert_eq!(apps.len(), 2);
        assert_eq!(apps[0].id, "Microsoft.VisualStudio");
        assert_eq!(apps[0].version, "1.95.0");
        assert_eq!(apps[1].name, "Phần mềm™ Test");
        assert_eq!(apps[1].id, "Vendor.TestApp");
        assert_eq!(apps[1].version, "2.0.1");
        assert_eq!(apps[1].source, "winget");
    }

    #[test]
    fn parse_winget_list_handles_missing_header() {
        assert!(parse_winget_list("No installed package found").is_empty());
    }

    #[test]
    fn dir_size_skips_named_children() {
        let dir = tempfile::tempdir().expect("tempdir");
        fs::write(dir.path().join("root.bin"), vec![1u8; 100]).unwrap();
        let skip_dir = dir.path().join("WinGet");
        fs::create_dir(&skip_dir).unwrap();
        fs::write(skip_dir.join("cache.bin"), vec![2u8; 500]).unwrap();

        let total = dir_size(dir.path(), &[]);
        let without_winget = dir_size(dir.path(), &["WinGet"]);

        assert_eq!(total, 600);
        assert_eq!(without_winget, 100);
    }

    #[test]
    fn valid_host_rejects_injection() {
        assert!(is_valid_host("1.1.1.1"));
        assert!(is_valid_host("dns.google"));
        assert!(is_valid_host("::1"));
        assert!(!is_valid_host(""));
        assert!(!is_valid_host("1.1.1.1; whoami"));
        assert!(!is_valid_host("host name"));
    }

    #[test]
    fn timestamp_format_is_hh_mm_ss_z() {
        let ts = now_timestamp();
        assert_eq!(ts.len(), 9);
        assert!(ts.ends_with('Z'));
    }
}
