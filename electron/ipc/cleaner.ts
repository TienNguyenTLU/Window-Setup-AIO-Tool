import { ipcMain } from "electron";
import {
  scanDesktop,
  cleanDesktopFiles,
  scanTempCaches,
  cleanTempCaches,
} from "../services/cleaner";
import { LogEntry } from "../../app/types/aio";

export function registerCleanerIPC(): void {
  ipcMain.handle("cleaner:scan-desktop", async () => {
    return scanDesktop();
  });

  ipcMain.handle(
    "cleaner:clean-desktop",
    async (
      event,
      filePaths: string[],
      action: "archive" | "delete"
    ): Promise<{ success: boolean; affectedCount: number; destinationFolder?: string }> => {
      sendLog(
        event,
        `[Cleaner] Bắt đầu dọn dẹp ${filePaths.length} mục trên Desktop (Chế độ: ${
          action === "archive" ? "Lưu trữ vào thư mục" : "Xóa"
        })...`,
        "info"
      );

      const res = await cleanDesktopFiles(filePaths, action);
      if (res.success) {
        sendLog(
          event,
          `[Cleaner] ✅ Đã xử lý ${res.affectedCount} mục trên Desktop.${
            res.destinationFolder ? ` Đã chuyển vào: ${res.destinationFolder}` : ""
          }`,
          "success"
        );
      } else {
        sendLog(event, `[Cleaner] ❌ Không thể xử lý các file Desktop.`, "error");
      }
      return res;
    }
  );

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
