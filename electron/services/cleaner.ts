import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { runPowerShellScript, StreamCallbacks } from "./powershell";

export interface TempScanResult {
  userTempBytes: number;
  systemTempBytes: number;
  wingetCacheBytes: number;
  chocoCacheBytes: number;
  recycleBinBytes: number;
  totalBytes: number;
}

/**
 * Calculates size of a folder recursively
 */
function getDirSizeBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  try {
    const files = fs.readdirSync(dirPath);
    for (const file of files) {
      const fullPath = path.join(dirPath, file);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
          total += getDirSizeBytes(fullPath);
        } else {
          total += stat.size;
        }
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
  return total;
}

/**
 * Scan system temp directories and package caches
 */
export async function scanTempCaches(): Promise<TempScanResult> {
  const userTemp = os.tmpdir();
  const sysTemp = "C:\\Windows\\Temp";
  const wingetTemp = path.join(userTemp, "WinGet");
  const chocoTemp = path.join(userTemp, "chocolatey");

  const [userTempBytes, systemTempBytes, wingetCacheBytes, chocoCacheBytes] = [
    getDirSizeBytes(userTemp),
    getDirSizeBytes(sysTemp),
    getDirSizeBytes(wingetTemp),
    getDirSizeBytes(chocoTemp),
  ];

  const totalBytes = userTempBytes + systemTempBytes + wingetCacheBytes + chocoCacheBytes;

  return {
    userTempBytes,
    systemTempBytes,
    wingetCacheBytes,
    chocoCacheBytes,
    recycleBinBytes: 0,
    totalBytes,
  };
}

/**
 * Cleans system temp directories, caches, and empties recycle bin
 */
export async function cleanTempCaches(
  options: {
    cleanUserTemp?: boolean;
    cleanSysTemp?: boolean;
    cleanWinGet?: boolean;
    cleanChoco?: boolean;
    emptyRecycleBin?: boolean;
  },
  callbacks?: StreamCallbacks
): Promise<boolean> {
  callbacks?.onStdout?.("[System Cleaner] Bắt đầu dọn dẹp hệ thống và bộ nhớ đệm...");

  const commands: string[] = [];

  if (options.cleanUserTemp) {
    commands.push(`
      Write-Output "[Cleaner] Đang dọn dẹp thư mục tạm %TEMP%..."
      Get-ChildItem -Path $env:TEMP -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    `);
  }

  if (options.cleanSysTemp) {
    commands.push(`
      Write-Output "[Cleaner] Đang dọn dẹp C:\\Windows\\Temp..."
      Get-ChildItem -Path 'C:\\Windows\\Temp' -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    `);
  }

  if (options.cleanWinGet) {
    commands.push(`
      Write-Output "[Cleaner] Đang dọn cache cài đặt WinGet..."
      Remove-Item -Path "$env:TEMP\\WinGet" -Recurse -Force -ErrorAction SilentlyContinue
    `);
  }

  if (options.cleanChoco) {
    commands.push(`
      Write-Output "[Cleaner] Đang dọn cache Chocolatey..."
      Remove-Item -Path "$env:TEMP\\chocolatey" -Recurse -Force -ErrorAction SilentlyContinue
    `);
  }

  if (options.emptyRecycleBin) {
    commands.push(`
      Write-Output "[Cleaner] Đang làm sạch Thùng rác (Recycle Bin)..."
      Clear-RecycleBin -Force -ErrorAction SilentlyContinue
    `);
  }

  commands.push(`Write-Output "[Cleaner] ✅ Hoàn tất dọn dẹp rác hệ thống thành công!"`);

  const fullScript = commands.join("\n");
  const code = await runPowerShellScript(fullScript, callbacks);
  return code === 0;
}

/**
 * Launches Windows Disk Cleanup utility (cleanmgr.exe) for drive C:
 */
export function launchDiskCleanup(): boolean {
  try {
    const proc = spawn("cleanmgr.exe", ["/d", "C:"], {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
    });
    proc.unref();
    return true;
  } catch (err) {
    console.error("Failed to launch cleanmgr:", err);
    return false;
  }
}

/**
 * Creates a Windows System Restore Point using PowerShell Checkpoint-Computer
 */
export async function createRestorePoint(
  description: string = "AIO-Tool Checkpoint",
  callbacks?: StreamCallbacks
): Promise<boolean> {
  callbacks?.onStdout?.(`[Restore Point] Bắt đầu tạo điểm khôi phục hệ thống: "${description}"...`);

  const safeDesc = description.replace(/["'$`]/g, " ").trim() || "AIO-Tool Checkpoint";

  const script = `
    $ErrorActionPreference = 'Stop'
    Write-Output "[Restore Point] Đang kiểm tra và kích hoạt System Protection trên ổ C:..."
    Enable-ComputerRestore -Drive "C:\\" -ErrorAction SilentlyContinue

    Write-Output "[Restore Point] Đang thiết lập tần suất tạo Checkpoint..."
    Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore" -Name "SystemRestorePointCreationFrequency" -Value 0 -Force -ErrorAction SilentlyContinue

    Write-Output "[Restore Point] Đang gọi lệnh Checkpoint-Computer..."
    Checkpoint-Computer -Description "${safeDesc}" -RestorePointType "APPLICATION_INSTALL"
    Write-Output "[Restore Point] ✅ Đã tạo thành công điểm khôi phục hệ thống: ${safeDesc}!"
  `;

  try {
    const code = await runPowerShellScript(script, callbacks);
    if (code === 0) {
      return true;
    }
    callbacks?.onStderr?.(`[Restore Point] ❌ Không thể tạo Restore Point (Mã lỗi: ${code}). Hãy chắc chắn ứng dụng đang chạy với quyền Administrator.`);
    return false;
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    callbacks?.onStderr?.(`[Restore Point Error] ${errMsg}`);
    return false;
  }
}

/**
 * Opens native Windows System Restore GUI (rstrui.exe)
 */
export function openSystemRestoreGui(): boolean {
  try {
    const proc = spawn("rstrui.exe", [], {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
    });
    proc.unref();
    return true;
  } catch (err) {
    console.error("Failed to launch rstrui:", err);
    return false;
  }
}
