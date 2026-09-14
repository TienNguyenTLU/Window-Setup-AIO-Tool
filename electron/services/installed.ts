import { spawn } from "node:child_process";
import { loadActiveCatalog } from "./cache";

let cachedInstalledWingetIds: Set<string> | null = null;
let lastCheckTime = 0;

/**
 * Fetches all installed package IDs by querying winget list once and caching for 60 seconds
 */
export async function getInstalledWingetIds(forceRefresh = false): Promise<Set<string>> {
  const now = Date.now();
  if (!forceRefresh && cachedInstalledWingetIds && now - lastCheckTime < 60000) {
    return cachedInstalledWingetIds;
  }

  return new Promise((resolve) => {
    const installedIds = new Set<string>();

    try {
      const proc = spawn("winget.exe", ["list", "--disable-interactivity"], {
        windowsHide: true,
      });

      let stdout = "";
      proc.stdout?.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });

      proc.on("error", () => {
        resolve(installedIds);
      });

      proc.on("close", () => {
        // Parse lines
        const lines = stdout.split(/\r?\n/);
        for (const line of lines) {
          // Lines generally have format: Name  Id  Version  Source
          // Let's match tokens
          const parts = line.trim().split(/\s{2,}/);
          if (parts.length >= 2) {
            const id = parts[1].trim();
            if (id && id !== "Id" && !id.startsWith("---")) {
              installedIds.add(id.toLowerCase());
            }
          }
        }

        cachedInstalledWingetIds = installedIds;
        lastCheckTime = Date.now();
        resolve(installedIds);
      });
    } catch {
      resolve(installedIds);
    }
  });
}

/**
 * Checks which catalog packages are already installed on this machine
 * Returns array of package.id that are currently installed
 */
export async function detectInstalledCatalogPackages(forceRefresh = false): Promise<string[]> {
  const installedWingetIds = await getInstalledWingetIds(forceRefresh);
  const catalog = loadActiveCatalog();
  const installedCatalogIds: string[] = [];

  for (const pkg of catalog.packages) {
    if (pkg.wingetId && installedWingetIds.has(pkg.wingetId.toLowerCase())) {
      installedCatalogIds.push(pkg.id);
    }
  }

  return installedCatalogIds;
}

/**
 * Checks if a specific package is installed via exact winget query
 */
export function checkSinglePackageInstalled(wingetId: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const proc = spawn("winget.exe", ["list", "--exact", "--id", wingetId], {
        windowsHide: true,
      });

      proc.on("error", () => resolve(false));
      proc.on("close", (code) => {
        // exit code 0 means package was found in installed list
        resolve(code === 0);
      });
    } catch {
      resolve(false);
    }
  });
}
