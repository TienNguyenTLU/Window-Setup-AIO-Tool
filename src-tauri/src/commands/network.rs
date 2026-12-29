use crate::{
    sys::{is_valid_host, native_run, ps, ps_quote},
    types::{ActionResult, NetworkAdapter, NetworkStatus},
};
use serde_json::Value;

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
