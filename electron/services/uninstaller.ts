import { spawn } from "node:child_process";
import { StreamCallbacks } from "./powershell";

export interface InstalledAppItem {
  id: string;
  name: string;
  version: string;
  source?: string;
}

/**
 * List installed applications using winget list
 */
export async function listInstalledApps(): Promise<InstalledAppItem[]> {
  return new Promise((resolve) => {
    try {
      const proc = spawn("winget.exe", ["list", "--disable-interactivity"], {
        windowsHide: true,
      });

      let stdout = "";
      proc.stdout?.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });

      proc.on("close", () => {
        const items = parseWingetListOutput(stdout);
        resolve(items);
      });

      proc.on("error", () => {
        resolve([]);
      });
    } catch {
      resolve([]);
    }
  });
}

/**
 * Parse output lines from winget list
 */
function parseWingetListOutput(output: string): InstalledAppItem[] {
  const lines = output.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  // Find header and separator
  const sepIndex = lines.findIndex((l) => l.startsWith("---") || l.includes("-------"));
  if (sepIndex <= 0) return [];

  const header = lines[sepIndex - 1];
  const idIdx = header.indexOf("Id");
  const verIdx = header.indexOf("Version");
  const srcIdx = header.indexOf("Source");

  if (idIdx === -1 || verIdx === -1) return [];

  const results: InstalledAppItem[] = [];

  for (let i = sepIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes("<additional entries truncated")) continue;
    if (line.length < verIdx) continue;

    const name = line.substring(0, idIdx).trim();
    const id = line.substring(idIdx, verIdx).trim();
    const version = (srcIdx > -1 ? line.substring(verIdx, srcIdx) : line.substring(verIdx)).trim();
    const source = srcIdx > -1 && line.length > srcIdx ? line.substring(srcIdx).trim() : "";

    if (name && id) {
      results.push({
        id,
        name,
        version: version || "Unknown",
        source: source || undefined,
      });
    }
  }

  return results;
}

/**
 * Run winget uninstall
 */
export function runUninstallApp(
  idOrName: string,
  callbacks?: StreamCallbacks
): {
  promise: Promise<number | null>;
  cancel: () => void;
} {
  const args = [
    "uninstall",
    "--id",
    idOrName,
    "--silent",
    "--accept-source-agreements",
    "--disable-interactivity",
  ];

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
        // ignore
      }
    },
  };
}
