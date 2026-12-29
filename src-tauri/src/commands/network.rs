use crate::{
    sys::{is_valid_host, native_run, ps, ps_quote},
    types::{ActionResult, NetworkAdapter, NetworkCheckItem, NetworkDiagnoseResult, NetworkStatus},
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

#[tauri::command]
pub async fn diagnose_network() -> NetworkDiagnoseResult {
    tauri::async_runtime::spawn_blocking(|| {
        let script = concat!(
            "$adapter = Get-NetAdapter | Where-Object Status -eq 'Up' | Select-Object -First 1; ",
            "$gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1).NextHop; ",
            "$dns = if ($adapter) { @((Get-DnsClientServerAddress -InterfaceIndex $adapter.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses | Where-Object { $_ }) } else { @() }; ",
            "$gwPing = if ($gw) { try { (Test-Connection -ComputerName $gw -Count 1 -ErrorAction Stop).ResponseTime } catch { $null } } else { $null }; ",
            "$inetPing = try { (Test-Connection -ComputerName '1.1.1.1' -Count 1 -ErrorAction Stop).ResponseTime } catch { $null }; ",
            "$dnsOk = try { [bool](Resolve-DnsName -Name 'cloudflare.com' -Type A -ErrorAction Stop | Select-Object -First 1) } catch { $false }; ",
            "$httpOk = try { (Invoke-WebRequest -Uri 'https://www.msftconnecttest.com/connecttest.txt' -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop).StatusCode -eq 200 } catch { $false }; ",
            "[PSCustomObject]@{",
            "adapterName=if($adapter){$adapter.Name}else{$null};",
            "gateway=$gw;",
            "dnsServers=$dns;",
            "gwPing=$gwPing;",
            "inetPing=$inetPing;",
            "dnsOk=$dnsOk;",
            "httpOk=$httpOk",
            "} | ConvertTo-Json -Compress"
        );

        let parsed = ps(script)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .unwrap_or_default();

        let adapter_name = parsed["adapterName"].as_str().map(str::to_string);
        let gateway = parsed["gateway"].as_str().map(str::to_string);
        let dns_servers: Vec<String> = parsed["dnsServers"]
            .as_array()
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str().map(str::to_string))
                    .collect()
            })
            .unwrap_or_default();

        let gw_ok = parsed["gwPing"].as_i64().is_some();
        let inet_ok = parsed["inetPing"].as_i64().is_some();
        let dns_ok = parsed["dnsOk"].as_bool().unwrap_or(false);
        let http_ok = parsed["httpOk"].as_bool().unwrap_or(false);

        let checks = vec![
            NetworkCheckItem {
                id: "adapter".into(),
                label: "Active Adapter".into(),
                ok: adapter_name.is_some(),
                detail: adapter_name
                    .clone()
                    .unwrap_or_else(|| "No active network adapter found.".into()),
            },
            NetworkCheckItem {
                id: "gateway".into(),
                label: "Default Gateway Ping".into(),
                ok: gw_ok,
                detail: match (&gateway, parsed["gwPing"].as_i64()) {
                    (Some(g), Some(ms)) => format!("{g} responded in {ms} ms"),
                    (Some(g), None) => format!("{g} did not respond"),
                    _ => "No default gateway detected".into(),
                },
            },
            NetworkCheckItem {
                id: "internet".into(),
                label: "Internet Ping (1.1.1.1)".into(),
                ok: inet_ok,
                detail: match parsed["inetPing"].as_i64() {
                    Some(ms) => format!("1.1.1.1 responded in {ms} ms"),
                    None => "Ping to 1.1.1.1 timed out".into(),
                },
            },
            NetworkCheckItem {
                id: "dns".into(),
                label: "DNS Resolution".into(),
                ok: dns_ok,
                detail: if dns_ok {
                    format!(
                        "Resolved cloudflare.com (DNS: {})",
                        if dns_servers.is_empty() {
                            "DHCP".into()
                        } else {
                            dns_servers.join(", ")
                        }
                    )
                } else {
                    "Failed to resolve cloudflare.com".into()
                },
            },
            NetworkCheckItem {
                id: "http".into(),
                label: "HTTPS Connectivity".into(),
                ok: http_ok,
                detail: if http_ok {
                    "Connected to Microsoft connectivity test (HTTP 200)".into()
                } else {
                    "HTTPS connectivity check failed".into()
                },
            },
        ];

        let overall_ok = checks.iter().all(|c| c.ok);
        NetworkDiagnoseResult {
            overall_ok,
            checks,
            gateway,
            adapter_name,
            dns_servers,
        }
    })
    .await
    .unwrap_or_else(|e| NetworkDiagnoseResult {
        overall_ok: false,
        checks: vec![NetworkCheckItem {
            id: "error".into(),
            label: "Diagnose Failed".into(),
            ok: false,
            detail: e.to_string(),
        }],
        gateway: None,
        adapter_name: None,
        dns_servers: Vec::new(),
    })
}
