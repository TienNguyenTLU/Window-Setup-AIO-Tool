import { ipcMain } from "electron";
import {
  scanTempCaches,
  cleanTempCaches,
  launchDiskCleanup,
  createRestorePoint,
  openSystemRestoreGui,
} from "../services/cleaner";
import { LogEntry } from "../../app/types/aio";

export function registerCleanerIPC(): void {
  ipcMain.handle("cleaner:scan-temp", async () => {
    return scanTempCaches();
  });

  ipcMain.handle(
    "cleaner:clean-temp",
    async (
      event,
      options: {
        cleanUserTemp?: boolean;
        cleanSysTemp?: boolean;
        cleanWinGet?: boolean;
        cleanChoco?: boolean;
        emptyRecycleBin?: boolean;
      }
    ): Promise<boolean> => {
      sendLog(event, `[Cleaner] Bắt đầu dọn dẹp bộ nhớ đệm và rác hệ thống...`, "info");

      const success = await cleanTempCaches(options, {
        onStdout: (data) => sendLog(event, data.trim(), "info"),
        onStderr: (data) => sendLog(event, data.trim(), "warn"),
      });

      return success;
    }
  );

  ipcMain.handle("cleaner:run-disk-cleanup", async (event): Promise<boolean> => {
    sendLog(event, "[Disk Cleanup] Đang khởi chạy Windows Disk Cleanup (cleanmgr.exe)...", "info");
    const ok = launchDiskCleanup();
    if (ok) {
      sendLog(event, "[Disk Cleanup] ✅ Đã mở công cụ Windows Disk Cleanup trên màn hình.", "success");
    } else {
      sendLog(event, "[Disk Cleanup] ❌ Không thể khởi chạy cleanmgr.exe", "error");
    }
    return ok;
  });

  ipcMain.handle(
    "cleaner:create-restore-point",
    async (event, description: string = "AIO-Tool Setup Checkpoint"): Promise<boolean> => {
      const ok = await createRestorePoint(description, {
        onStdout: (data) => sendLog(event, data.trim(), "info"),
        onStderr: (data) => sendLog(event, data.trim(), "warn"),
      });
      return ok;
    }
  );

  ipcMain.handle("cleaner:open-restore-gui", async (event): Promise<boolean> => {
    sendLog(event, "[Restore Point] Đang mở giao diện Windows System Restore (rstrui.exe)...", "info");
    const ok = openSystemRestoreGui();
    if (ok) {
      sendLog(event, "[Restore Point] ✅ Đã mở cửa sổ khôi phục hệ thống Windows.", "success");
    } else {
      sendLog(event, "[Restore Point] ❌ Không thể mở rstrui.exe", "error");
    }
    return ok;
  });
}

function sendLog(
  event: Electron.IpcMainInvokeEvent,
  text: string,
  level: "info" | "warn" | "error" | "success" = "info"
) {
  if (!text.trim()) return;
  const entry: LogEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toLocaleTimeString(),
    level,
    text,
  };
  event.sender.send("aio:log", entry);
}
