import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { app } from "electron";
import { CatalogSchema, CleanCacheResult } from "../../app/types/aio";
import { runPowerShell } from "./powershell";

/**
 * Resolves path to the packaged or development local catalog
 */
export function getLocalCatalogPath(): string {
  const candidates = [
    path.join(__dirname, "../catalog/catalog.local.json"),
    path.join(process.cwd(), "catalog", "catalog.local.json"),
    path.join(app.getAppPath(), "catalog", "catalog.local.json"),
    path.join(process.resourcesPath, "catalog", "catalog.local.json"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return candidates[0];
}

/**
 * Returns path to the cached remote catalog in user data
 */
export function getCachedCatalogPath(): string {
  const userData = app.getPath("userData");
  return path.join(userData, "catalog.cache.json");
}

/**
 * Loads the active catalog (cached remote version if present, otherwise local default)
 */
export function loadActiveCatalog(): CatalogSchema {
  const cachedPath = getCachedCatalogPath();
  if (fs.existsSync(cachedPath)) {
    try {
      const data = fs.readFileSync(cachedPath, "utf-8");
      return JSON.parse(data) as CatalogSchema;
    } catch {
      // Fallback to local catalog if cache is corrupted
    }
  }

  const localPath = getLocalCatalogPath();
  if (fs.existsSync(localPath)) {
    const data = fs.readFileSync(localPath, "utf-8");
    return JSON.parse(data) as CatalogSchema;
  }

  // Fallback empty schema
  return {
    version: "1.0.0",
    updatedAt: new Date().toISOString().split("T")[0],
    categories: [],
    packages: [],
    tweaks: [],
    presets: [],
  };
}

/**
 * Checks whether the current process is running with Administrator elevation
 */
export async function checkIsAdmin(): Promise<boolean> {
  try {
    const res = await runPowerShell(
      "([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)"
    );
    return res.stdout.trim().toLowerCase() === "true";
  } catch {
    return false;
  }
}

/**
 * Safely cleans package manager temporary directories:
 * - %TEMP%\WinGet
 * - %TEMP%\chocolatey
 */
export async function cleanTempDirectories(): Promise<CleanCacheResult> {
  const tempDir = os.tmpdir();
  const targetDirs = [
    path.join(tempDir, "WinGet"),
    path.join(tempDir, "chocolatey"),
  ];

  const freedBytes = 0;
  const cleanedPaths: string[] = [];

  for (const dir of targetDirs) {
    if (fs.existsSync(dir)) {
      try {
        const stats = fs.statSync(dir);
        if (stats.isDirectory()) {
          fs.rmSync(dir, { recursive: true, force: true });
          cleanedPaths.push(dir);
        }
      } catch (err) {
        console.warn(`[cleanTempDirectories] Failed to clean ${dir}:`, err);
      }
    }
  }

  return {
    freedBytes,
    cleanedPaths,
    success: true,
    message: cleanedPaths.length > 0
      ? `Đã dọn dẹp ${cleanedPaths.length} thư mục tạm.`
      : "Không có file rác cần xóa trong thư mục tạm.",
  };
}
