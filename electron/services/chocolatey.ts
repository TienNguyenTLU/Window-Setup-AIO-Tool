import { spawn } from "node:child_process";
import fs from "node:fs";
import { runPowerShellScript, StreamCallbacks } from "./powershell";

export interface ChocoInstallOptions {
  packageId: string;
  silentArgs?: string;
  callbacks?: StreamCallbacks;
}

const CHOCO_DEFAULT_PATH = "C:\\ProgramData\\chocolatey\\bin\\choco.exe";

/**
 * Gets path to choco executable if available
 */
export function getChocoExecutablePath(): string | null {
  if (fs.existsSync(CHOCO_DEFAULT_PATH)) {
    return CHOCO_DEFAULT_PATH;
  }
  return null;
}

/**
 * Ensure chocolatey directory is present in process.env.PATH
 */
export function refreshChocoPath(): void {
  const chocoBin = "C:\\ProgramData\\chocolatey\\bin";
  if (fs.existsSync(chocoBin)) {
    const currentPath = process.env.PATH || "";
    if (!currentPath.toLowerCase().includes("chocolatey\\bin")) {
      process.env.PATH = `${chocoBin};${currentPath}`;
    }
  }
}

/**
 * Checks whether Chocolatey CLI is available on the machine
 */
export async function isChocolateyAvailable(): Promise<boolean> {
  refreshChocoPath();
  if (getChocoExecutablePath()) {
    return true;
  }

  return new Promise((resolve) => {
    try {
      const proc = spawn("choco.exe", ["--version"], { windowsHide: true });
      proc.on("error", () => resolve(false));
      proc.on("close", (code) => resolve(code === 0));
    } catch {
      resolve(false);
    }
  });
}

/**
 * Automatically install Chocolatey via official PowerShell script
 */
export async function installChocolatey(callbacks?: StreamCallbacks): Promise<boolean> {
  callbacks?.onStdout?.("[Chocolatey Bootstrap] Bắt đầu tải và cài đặt Chocolatey Package Manager...");
  
  const script = `
    $ErrorActionPreference = 'Stop'
    [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072
    Set-ExecutionPolicy Bypass -Scope Process -Force
    Invoke-Expression ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))
  `;

  try {
    const code = await runPowerShellScript(script, callbacks);
    refreshChocoPath();
    const available = await isChocolateyAvailable();
    if (code === 0 || available) {
      callbacks?.onStdout?.("[Chocolatey Bootstrap] ✅ Cài đặt Chocolatey thành công!");
      return true;
    }
    callbacks?.onStderr?.(`[Chocolatey Bootstrap] ❌ Cài đặt thất bại (Exit code: ${code})`);
    return false;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    callbacks?.onStderr?.(`[Chocolatey Bootstrap Error] ${errorMsg}`);
    return false;
  }
}

/**
 * Run Chocolatey install command with streaming logs
 */
export function runChocoInstall({
  packageId,
  silentArgs,
  callbacks,
}: ChocoInstallOptions): {
  promise: Promise<number | null>;
  cancel: () => void;
} {
  refreshChocoPath();
  const exePath = getChocoExecutablePath() || "choco.exe";
  const args = ["install", packageId, "-y", "--no-progress"];

  if (silentArgs) {
    args.push("--install-arguments", silentArgs);
  }

  const proc = spawn(exePath, args, {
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
