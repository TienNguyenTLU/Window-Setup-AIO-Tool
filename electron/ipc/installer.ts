import { ipcMain } from "electron";
import { loadActiveCatalog } from "../services/cache";
import {
  isWingetAvailable,
  runWingetInstall,
  installWinget,
} from "../services/winget";
import {
  isChocolateyAvailable,
  runChocoInstall,
  installChocolatey,
} from "../services/chocolatey";
import {
  detectInstalledCatalogPackages,
  checkSinglePackageInstalled,
} from "../services/installed";
import {
  InstallBatchRequest,
  InstallStatus,
  LogEntry,
  PackageModel,
  PackageSource,
} from "../../app/types/aio";

let activeProcessCancel: (() => void) | null = null;
let isCancelled = false;

export function registerInstallerIPC(): void {
  ipcMain.handle("installer:cancel", async () => {
    isCancelled = true;
    if (activeProcessCancel) {
      activeProcessCancel();
      activeProcessCancel = null;
    }
    return true;
  });

  ipcMain.handle("installer:get-installed", async () => {
    return detectInstalledCatalogPackages();
  });

  ipcMain.handle(
    "installer:check-installed",
    async (_event, wingetId: string) => {
      return checkSinglePackageInstalled(wingetId);
    }
  );

  ipcMain.handle(
    "installer:install-package",
    async (
      event,
      packageId: string,
      preferredSource?: PackageSource
    ): Promise<{ success: boolean; alreadyInstalled?: boolean; message?: string }> => {
      isCancelled = false;
      const catalog = loadActiveCatalog();
      const pkg = catalog.packages.find((p) => p.id === packageId);
      if (!pkg) {
        sendLog(event, `[Installer] Gói '${packageId}' không tồn tại trong danh mục.`, "error");
        return { success: false, message: "Gói không tồn tại" };
      }

      // Check if package is already installed on machine
      if (pkg.wingetId) {
        const alreadyInstalled = await checkSinglePackageInstalled(pkg.wingetId);
        if (alreadyInstalled) {
          sendLog(
            event,
            `[Installer] ℹ️ Thông báo: Phần mềm '${pkg.name}' đã được cài đặt sẵn trên máy tính của bạn.`,
            "warn",
            pkg.id
          );
          sendProgress(event, pkg.id, "skipped", 100, "Đã tồn tại trên máy");
          return {
            success: true,
            alreadyInstalled: true,
            message: `Phần mềm '${pkg.name}' đã được cài đặt sẵn trên máy.`,
          };
        }
      }

      const ok = await executePackageInstall(event, pkg, preferredSource);
      return { success: ok };
    }
  );

  ipcMain.handle(
    "installer:install-batch",
    async (event, request: InstallBatchRequest): Promise<boolean> => {
      isCancelled = false;
      const catalog = loadActiveCatalog();
      const total = request.packageIds.length;
      let successCount = 0;
      let failedCount = 0;

      sendLog(
        event,
        `[Queue] Bắt đầu cài đặt hàng loạt ${total} gói phần mềm...`,
        "info"
      );

      for (let i = 0; i < total; i++) {
        if (isCancelled) {
          sendLog(event, "[Queue] Quá trình cài đặt đã bị người dùng hủy bỏ.", "warn");
          break;
        }

        const pkgId = request.packageIds[i];
        const pkg = catalog.packages.find((p) => p.id === pkgId);

        if (!pkg) {
          failedCount++;
          sendProgress(event, pkgId, "failed", 0, "Không tìm thấy thông tin gói");
          continue;
        }

        // Check if already installed on machine
        if (pkg.wingetId && !request.forceFallback) {
          const alreadyInstalled = await checkSinglePackageInstalled(pkg.wingetId);
          if (alreadyInstalled) {
            sendLog(
              event,
              `[Queue] ℹ️ Gói '${pkg.name}' đã tồn tại trên máy tính. Bỏ qua để tránh ghi đè.`,
              "warn",
              pkgId
            );
            sendProgress(event, pkgId, "skipped", 100, "Đã tồn tại trên máy (Bỏ qua)");
            successCount++;
            continue;
          }
        }

        sendProgress(event, pkgId, "installing", Math.round(((i + 1) / total) * 100), `Đang cài đặt (${i + 1}/${total})`);

        const ok = await executePackageInstall(event, pkg);
        if (ok) {
          successCount++;
          sendProgress(event, pkgId, "success", 100, "Cài đặt hoàn tất");
        } else {
          failedCount++;
          sendProgress(event, pkgId, "failed", 100, "Cài đặt thất bại");
        }
      }

      event.sender.send("aio:queue-complete", {
        total,
        success: successCount,
        failed: failedCount,
      });

      sendLog(
        event,
        `[Queue] Hoàn thành hàng đợi: ${successCount} thành công, ${failedCount} thất bại.`,
        successCount > 0 && failedCount === 0 ? "success" : "warn"
      );

      return failedCount === 0;
    }
  );
}

async function executePackageInstall(
  event: Electron.IpcMainInvokeEvent,
  pkg: PackageModel,
  overrideSource?: PackageSource
): Promise<boolean> {
  let [wingetOk, chocoOk] = await Promise.all([
    isWingetAvailable(),
    isChocolateyAvailable(),
  ]);

  const sourcePreference: PackageSource =
    overrideSource || pkg.preferredSource || "winget";

  sendLog(
    event,
    `------------------------------------------------------------\n` +
      `[Install] Chuẩn bị cài đặt: ${pkg.name} (${pkg.id})\n` +
      `[Install] Nguồn ưu tiên: ${sourcePreference} | Winget ID: ${pkg.wingetId || "N/A"} | Choco ID: ${pkg.chocoId || "N/A"}`
  );

  // Try Primary Source (Winget)
  if (sourcePreference === "winget" && pkg.wingetId) {
    if (!wingetOk) {
      sendLog(
        event,
        `[Winget] ⚙️ Phát hiện máy tính chưa có WinGet CLI. Đang tự động tải và cài đặt WinGet...`,
        "info",
        pkg.id
      );
      await installWinget({
        onStdout: (data) => sendLog(event, data.trim(), "info", pkg.id),
        onStderr: (data) => sendLog(event, data.trim(), "warn", pkg.id),
      });
      wingetOk = await isWingetAvailable();
    }

    if (wingetOk) {
      sendLog(event, `[Winget] Khởi chạy cài đặt: ${pkg.wingetId}...`);
      const success = await attemptWinget(event, pkg);
      if (success) return true;
      sendLog(event, `[Winget] Cài đặt thất bại với Winget. Thử nguồn dự phòng...`, "warn");
    } else {
      sendLog(event, `[Winget] Không thể tự động cài đặt WinGet trên hệ thống này. Thử nguồn dự phòng...`, "warn");
    }
  }

  // Fallback or Choco Primary
  if (pkg.chocoId) {
    if (!chocoOk) {
      sendLog(
        event,
        `[Chocolatey] ⚙️ Phát hiện máy tính chưa có Chocolatey. Đang tự động cài đặt Chocolatey qua PowerShell...`,
        "info",
        pkg.id
      );
      await installChocolatey({
        onStdout: (data) => sendLog(event, data.trim(), "info", pkg.id),
        onStderr: (data) => sendLog(event, data.trim(), "warn", pkg.id),
      });
      chocoOk = await isChocolateyAvailable();
    }

    if (chocoOk) {
      sendLog(event, `[Chocolatey] Khởi chạy cài đặt: ${pkg.chocoId}...`);
      const success = await attemptChoco(event, pkg);
      if (success) return true;
    } else {
      sendLog(event, `[Chocolatey] Không thể tự động cài đặt Chocolatey trên hệ thống này.`, "warn");
    }
  }

  sendLog(event, `[Install] Không thể cài đặt gói ${pkg.name}. Đã thử mọi nguồn khả dụng.`, "error");
  return false;
}

function attemptWinget(
  event: Electron.IpcMainInvokeEvent,
  pkg: PackageModel
): Promise<boolean> {
  if (!pkg.wingetId) return Promise.resolve(false);

  return new Promise((resolve) => {
    const { promise, cancel } = runWingetInstall({
      packageId: pkg.wingetId!,
      silentArgs: pkg.silentArgs,
      callbacks: {
        onStdout: (data) => sendLog(event, data.trim(), "info", pkg.id),
        onStderr: (data) => sendLog(event, data.trim(), "warn", pkg.id),
      },
    });

    activeProcessCancel = cancel;

    promise
      .then((code) => {
        activeProcessCancel = null;
        if (code === 0 || code === 3010) {
          // 3010 = reboot required, but installation succeeded
          if (code === 3010) {
            sendLog(event, `[Winget] Cài đặt thành công (Yêu cầu khởi động lại máy để hoàn tất).`, "warn", pkg.id);
          } else {
            sendLog(event, `[Winget] Cài đặt thành công gói ${pkg.name}!`, "success", pkg.id);
          }
          resolve(true);
        } else {
          sendLog(event, `[Winget] Trình cài đặt thoát với mã lỗi: ${code}`, "error", pkg.id);
          resolve(false);
        }
      })
      .catch((err) => {
        activeProcessCancel = null;
        sendLog(event, `[Winget Exception] ${err?.message || err}`, "error", pkg.id);
        resolve(false);
      });
  });
}

function attemptChoco(
  event: Electron.IpcMainInvokeEvent,
  pkg: PackageModel
): Promise<boolean> {
  if (!pkg.chocoId) return Promise.resolve(false);

  return new Promise((resolve) => {
    const { promise, cancel } = runChocoInstall({
      packageId: pkg.chocoId!,
      silentArgs: pkg.silentArgs,
      callbacks: {
        onStdout: (data) => sendLog(event, data.trim(), "info", pkg.id),
        onStderr: (data) => sendLog(event, data.trim(), "warn", pkg.id),
      },
    });

    activeProcessCancel = cancel;

    promise
      .then((code) => {
        activeProcessCancel = null;
        if (code === 0 || code === 3010) {
          sendLog(event, `[Chocolatey] Cài đặt thành công gói ${pkg.name}!`, "success", pkg.id);
          resolve(true);
        } else {
          sendLog(event, `[Chocolatey] Trình cài đặt thoát với mã lỗi: ${code}`, "error", pkg.id);
          resolve(false);
        }
      })
      .catch((err) => {
        activeProcessCancel = null;
        sendLog(event, `[Chocolatey Exception] ${err?.message || err}`, "error", pkg.id);
        resolve(false);
      });
  });
}

function sendLog(
  event: Electron.IpcMainInvokeEvent,
  text: string,
  level: "info" | "warn" | "error" | "success" = "info",
  packageId?: string
) {
  if (!text.trim()) return;
  const entry: LogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toLocaleTimeString(),
    level,
    text,
    packageId,
  };
  event.sender.send("aio:log", entry);
}

function sendProgress(
  event: Electron.IpcMainInvokeEvent,
  packageId: string,
  status: InstallStatus,
  progress: number,
  message?: string
) {
  event.sender.send("aio:install-progress", {
    packageId,
    status,
    progress,
    message,
  });
}
