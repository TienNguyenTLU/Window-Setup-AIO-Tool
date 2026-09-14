import { ipcMain } from "electron";
import { loadActiveCatalog } from "../services/cache";
import { runPowerShell } from "../services/powershell";
import { LogEntry } from "../../app/types/aio";

export function registerTweaksIPC(): void {
  ipcMain.handle(
    "tweaks:apply",
    async (event, tweakId: string): Promise<{ success: boolean; message?: string }> => {
      const catalog = loadActiveCatalog();
      const tweak = catalog.tweaks.find((t) => t.id === tweakId);

      if (!tweak) {
        return { success: false, message: `Tweak ID '${tweakId}' không tồn tại trong danh mục.` };
      }

      const log = (text: string, level: "info" | "warn" | "error" | "success" = "info") => {
        const entry: LogEntry = {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date().toLocaleTimeString(),
          level,
          text,
        };
        event.sender.send("aio:log", entry);
      };

      log(`[Tweak] Bắt đầu áp dụng: ${tweak.title}`);

      try {
        const res = await runPowerShell(tweak.command, {
          onStdout: (out) => log(`[Tweak Out] ${out.trim()}`),
          onStderr: (err) => log(`[Tweak Err] ${err.trim()}`, "warn"),
        });

        if (res.code === 0) {
          log(`[Tweak] Áp dụng thành công: ${tweak.title}`, "success");
          return { success: true, message: `Đã áp dụng thành công: ${tweak.title}` };
        } else {
          log(`[Tweak] Lỗi khi thực thi: ${tweak.title} (Exit code: ${res.code})`, "error");
          return { success: false, message: `Lỗi thực thi (Code ${res.code}): ${res.stderr}` };
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        log(`[Tweak Exception] ${msg}`, "error");
        return { success: false, message: msg || "Lỗi không xác định khi áp dụng tinh chỉnh" };
      }
    }
  );

  ipcMain.handle(
    "tweaks:revert",
    async (event, tweakId: string): Promise<{ success: boolean; message?: string }> => {
      const catalog = loadActiveCatalog();
      const tweak = catalog.tweaks.find((t) => t.id === tweakId);

      if (!tweak) {
        return { success: false, message: `Tweak ID '${tweakId}' không tồn tại.` };
      }

      if (!tweak.revertCommand) {
        return { success: false, message: `Tinh chỉnh '${tweak.title}' không hỗ trợ khôi phục tự động.` };
      }

      const log = (text: string, level: "info" | "warn" | "error" | "success" = "info") => {
        const entry: LogEntry = {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date().toLocaleTimeString(),
          level,
          text,
        };
        event.sender.send("aio:log", entry);
      };

      log(`[Tweak] Khôi phục tinh chỉnh: ${tweak.title}`);

      try {
        const res = await runPowerShell(tweak.revertCommand, {
          onStdout: (out) => log(`[Tweak Out] ${out.trim()}`),
          onStderr: (err) => log(`[Tweak Err] ${err.trim()}`, "warn"),
        });

        if (res.code === 0) {
          log(`[Tweak] Đã hoàn tác: ${tweak.title}`, "success");
          return { success: true, message: `Đã hoàn tác: ${tweak.title}` };
        } else {
          log(`[Tweak] Lỗi hoàn tác: ${tweak.title}`, "error");
          return { success: false, message: `Lỗi hoàn tác: ${res.stderr}` };
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, message: msg || "Lỗi hoàn tác" };
      }
    }
  );
}
