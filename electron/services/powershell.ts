import { spawn, SpawnOptionsWithoutStdio } from "node:child_process";

export interface ExecutionResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

export interface StreamCallbacks {
  onStdout?: (data: string) => void;
  onStderr?: (data: string) => void;
}

/**
 * Execute a PowerShell script or command with standard bypass execution policy
 */
export function runPowerShell(
  command: string,
  callbacks?: StreamCallbacks,
  options?: SpawnOptionsWithoutStdio
): Promise<ExecutionResult> {
  return new Promise((resolve, reject) => {
    // Escape script to run through powershell.exe cleanly
    const args = [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      command,
    ];

    const proc = spawn("powershell.exe", args, {
      windowsHide: true,
      ...options,
    });

    let stdout = "";
    let stderr = "";

    proc.stdout?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stdout += text;
      callbacks?.onStdout?.(text);
    });

    proc.stderr?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stderr += text;
      callbacks?.onStderr?.(text);
    });

    proc.on("error", (err) => {
      reject(err);
    });

    proc.on("close", (code) => {
      resolve({ code, stdout, stderr });
    });
  });
}

/**
 * Convenience function to execute a PowerShell script returning the exit code
 */
export async function runPowerShellScript(
  command: string,
  callbacks?: StreamCallbacks,
  options?: SpawnOptionsWithoutStdio
): Promise<number | null> {
  const result = await runPowerShell(command, callbacks, options);
  return result.code;
}

