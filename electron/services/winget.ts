import { spawn } from "node:child_process";
import { runPowerShellScript, StreamCallbacks } from "./powershell";

export interface WingetInstallOptions {
  packageId: string;
  silentArgs?: string;
  callbacks?: StreamCallbacks;
}

/**
 * Checks whether Winget CLI is available on the machine
 */
export async function isWingetAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const proc = spawn("winget.exe", ["--version"], { windowsHide: true });
      proc.on("error", () => resolve(false));
      proc.on("close", (code) => resolve(code === 0));
    } catch {
      resolve(false);
    }
  });
}

/**
 * Automatically install/bootstrap WinGet CLI via Microsoft App Installer
 */
export async function installWinget(callbacks?: StreamCallbacks): Promise<boolean> {
  callbacks?.onStdout?.("[WinGet Bootstrap] Đang tải và cài đặt Microsoft App Installer (WinGet)...");

  const script = `
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'

    $bundlePath = "$env:TEMP\\Microsoft.DesktopAppInstaller_8wekyb3d8bbwe.msixbundle"
    Write-Output "[WinGet Bootstrap] Đang tải gói cài đặt từ https://aka.ms/getwinget..."
    Invoke-WebRequest -Uri "https://aka.ms/getwinget" -OutFile $bundlePath

    Write-Output "[WinGet Bootstrap] Đang cài đặt gói AppX vào hệ thống..."
    Add-AppxPackage -Path $bundlePath

    if (Test-Path $bundlePath) {
      Remove-Item -Path $bundlePath -Force -ErrorAction SilentlyContinue
    }
    Write-Output "[WinGet Bootstrap] Hoàn tất tiến trình cài đặt."
  `;

  try {
    const code = await runPowerShellScript(script, callbacks);
    const available = await isWingetAvailable();
    if (code === 0 || available) {
      callbacks?.onStdout?.("[WinGet Bootstrap] ✅ Cài đặt WinGet thành công!");
      return true;
    }
    callbacks?.onStderr?.(`[WinGet Bootstrap] ❌ Cài đặt thất bại (Exit code: ${code})`);
    return false;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    callbacks?.onStderr?.(`[WinGet Bootstrap Error] ${errorMsg}`);
    return false;
  }
}

/**
 * Run winget install command with streaming logs
 */
export function runWingetInstall({
  packageId,
  silentArgs,
  callbacks,
}: WingetInstallOptions): {
  promise: Promise<number | null>;
  cancel: () => void;
} {
  const args = [
    "install",
    "--exact",
    "--id",
    packageId,
    "--silent",
    "--accept-package-agreements",
    "--accept-source-agreements",
    "--disable-interactivity",
  ];

  if (silentArgs) {
    args.push("--override", silentArgs);
  }

  const proc = spawn("winget.exe", args, {
    windowsHide: true,
  });

  proc.stdout?.on("data", (chunk: Buffer) => {
    callbacks?.onStdout?.(chunk.toString("utf8"));
  });

  proc.stderr?.on("data", (chunk: Buffer) => {
    callbacks?.onStderr?.(chunk.toString("utf8"));
  });

  const promise = new Promise<number | null>((resolve, reject) => {
    proc.on("error", (err) => reject(err));
    proc.on("close", (code) => resolve(code));
  });

  return {
    promise,
    cancel: () => {
      try {
        proc.kill();
      } catch {
        // ignore error on kill
      }
    },
  };
}
