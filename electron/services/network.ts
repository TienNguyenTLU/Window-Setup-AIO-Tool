import { runPowerShell } from "./powershell";

export interface NetworkAdapterInfo {
  name: string;
  interfaceAlias: string;
  status: string;
  dnsServers: string[];
}

export interface NetworkStatus {
  activeAdapter: NetworkAdapterInfo | null;
  allAdapters: NetworkAdapterInfo[];
}

/**
 * Gets network adapters and their current DNS servers
 */
export async function getNetworkStatus(): Promise<NetworkStatus> {
  try {
    const psScript = `
      $adapters = Get-NetAdapter | Where-Object Status -eq 'Up'
      $results = @()
      foreach ($ad in $adapters) {
        $dns = (Get-DnsClientServerAddress -InterfaceIndex $ad.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses
        $results += [PSCustomObject]@{
          name = $ad.Name
          interfaceAlias = $ad.InterfaceAlias
          status = $ad.Status
          dnsServers = @($dns)
        }
      }
      $results | ConvertTo-Json -Compress
    `;

    const res = await runPowerShell(psScript);
    if (!res.stdout.trim()) {
      return { activeAdapter: null, allAdapters: [] };
    }

    const data = JSON.parse(res.stdout.trim());
    const adapters: NetworkAdapterInfo[] = Array.isArray(data) ? data : [data];

    return {
      activeAdapter: adapters.length > 0 ? adapters[0] : null,
      allAdapters: adapters,
    };
  } catch (err) {
    console.error("[getNetworkStatus error]", err);
    return { activeAdapter: null, allAdapters: [] };
  }
}

/**
 * Set custom DNS server addresses on network interface
 */
export async function setDnsServers(
  interfaceAlias: string,
  primaryDns: string,
  secondaryDns?: string
): Promise<{ success: boolean; message: string }> {
  try {
    const dnsList = secondaryDns ? `'${primaryDns}', '${secondaryDns}'` : `'${primaryDns}'`;
    const script = `Set-DnsClientServerAddress -InterfaceAlias '${interfaceAlias}' -ServerAddresses (${dnsList}) -ErrorAction Stop`;

    const res = await runPowerShell(script);
    if (res.code === 0) {
      // Auto flush DNS cache for immediate effect
      await runPowerShell("Clear-DnsClientCache; ipconfig /flushdns");
      return {
        success: true,
        message: `Đã đổi DNS sang ${primaryDns}${secondaryDns ? " & " + secondaryDns : ""} thành công.`,
      };
    } else {
      return {
        success: false,
        message: `Không thể đổi DNS: ${res.stderr || "Lỗi quyền hoặc giao diện mạng"}`,
      };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, message: msg };
  }
}

/**
 * Reset DNS to DHCP (Automatic from Router)
 */
export async function resetDnsToAutomatic(
  interfaceAlias: string
): Promise<{ success: boolean; message: string }> {
  try {
    const script = `Set-DnsClientServerAddress -InterfaceAlias '${interfaceAlias}' -ResetServerAddresses -ErrorAction Stop`;
    const res = await runPowerShell(script);
    if (res.code === 0) {
      await runPowerShell("Clear-DnsClientCache; ipconfig /flushdns");
      return {
        success: true,
        message: "Đã chuyển về DNS tự động (DHCP) từ nhà mạng thành công.",
      };
    } else {
      return {
        success: false,
        message: `Lỗi khi khôi phục DNS tự động: ${res.stderr}`,
      };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, message: msg };
  }
}

/**
 * Flush Windows DNS Resolver Cache
 */
export async function flushDnsCache(): Promise<{ success: boolean; message: string }> {
  try {
    const res = await runPowerShell("Clear-DnsClientCache; ipconfig /flushdns");
    return {
      success: res.code === 0,
      message: res.code === 0
        ? "Đã làm sạch bộ đệm phân giải DNS (DNS Cache) thành công."
        : `Lỗi: ${res.stderr}`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, message: msg };
  }
}

/**
 * Renew Network IP address (Release + Renew)
 */
export async function renewIpAddress(): Promise<{ success: boolean; message: string }> {
  try {
    await runPowerShell("ipconfig /release");
    const res = await runPowerShell("ipconfig /renew");
    return {
      success: res.code === 0,
      message: res.code === 0
        ? "Đã cấp lại địa chỉ IP mạng (Renew IP) thành công."
        : `Lỗi: ${res.stderr}`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, message: msg };
  }
}

/**
 * Reset Winsock and TCP/IP stack (requires restart)
 */
export async function resetNetworkStack(): Promise<{ success: boolean; message: string }> {
  try {
    await runPowerShell("netsh winsock reset; netsh int ip reset");
    return {
      success: true,
      message: "Đã khôi phục cài đặt gốc Winsock và TCP/IP. Khuyến nghị khởi động lại máy để áp dụng hoàn toàn.",
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, message: msg };
  }
}

/**
 * Measures ping round-trip latency to an IP in milliseconds
 */
export async function testPingLatency(host: string): Promise<number | null> {
  try {
    const res = await runPowerShell(`Test-Connection -ComputerName '${host}' -Count 1 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty ResponseTime`);
    const val = parseInt(res.stdout.trim(), 10);
    return isNaN(val) ? null : val;
  } catch {
    return null;
  }
}
