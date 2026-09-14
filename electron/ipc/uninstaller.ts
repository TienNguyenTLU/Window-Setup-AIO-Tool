import { ipcMain } from "electron";
import { listInstalledApps, runUninstallApp } from "../services/uninstaller";
import { LogEntry } from "../../app/types/aio";

export function registerUninstallerIPC(): void {
  ipcMain.handle("uninstaller:list", async () => {
    return listInstalledApps();
  });

  ipcMain.handle(
    "uninstaller:uninstall",
    async (event, appIdOrName: string): Promise<boolean> => {
      sendLog(event, `[Uninstaller] ⏳ Bắt đầu gỡ cài đặt phần mềm: ${appIdOrName}...`, "info");

      return new Promise((resolve) => {
        const { promise } = runUninstallApp(appIdOrName, {
          onStdout: (data) => sendLog(event, data.trim(), "info"),
          onStderr: (data) => sendLog(event, data.trim(), "warn"),
        });

        promise
          .then((code) => {
            if (code === 0 || code === 3010) {
              sendLog(
                event,
                `[Uninstaller] ✅ Gỡ cài đặt thành công phần mềm: ${appIdOrName}!`,
                "success"
              );
              resolve(true);
            } else {
              sendLog(
                event,
                `[Uninstaller] ❌ Gỡ cài đặt thất bại (Mã lỗi: ${code})`,
                "error"
              );
              resolve(false);
            }
          })
          .catch((err) => {
            sendLog(
              event,
              `[Uninstaller Exception] ${err?.message || err}`,
              "error"
            );
            resolve(false);
          });
      });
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
