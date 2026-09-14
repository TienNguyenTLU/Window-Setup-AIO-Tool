import { app, BrowserWindow, protocol } from "electron";
import path from "node:path";
import fs from "node:fs";
import { registerAllIPC } from "./ipc";

// Register custom privileged scheme for loading Next.js static exports
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      allowServiceWorkers: true,
      corsEnabled: true,
    },
  },
]);

// isDev is only true if NOT packaged AND NODE_ENV is not explicitly production
const isDev = !app.isPackaged && process.env.NODE_ENV !== "production";
let mainWindow: BrowserWindow | null = null;

// Ensure single application instance
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};

function setupAppProtocol() {
  protocol.handle("app", async (request) => {
    try {
      const parsed = new URL(request.url);
      let pathname = decodeURIComponent(parsed.pathname);

      if (pathname === "/" || pathname === "") {
        pathname = "/index.html";
      }

      const cleanRelPath = pathname.replace(/^\/+/, "");

      // Determine candidate paths for out/ directory
      const candidates = [
        path.join(__dirname, "../out", cleanRelPath),
        path.join(app.getAppPath(), "out", cleanRelPath),
        path.join(process.cwd(), "out", cleanRelPath),
      ];

      let targetPath: string | null = null;

      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
          const stat = fs.statSync(candidate);
          if (stat.isDirectory()) {
            const indexInside = path.join(candidate, "index.html");
            if (fs.existsSync(indexInside)) {
              targetPath = indexInside;
              break;
            }
          } else {
            targetPath = candidate;
            break;
          }
        }
      }

      if (!targetPath) {
        for (const candidate of candidates) {
          const withIndex = path.join(candidate, "index.html");
          if (fs.existsSync(withIndex)) {
            targetPath = withIndex;
            break;
          }
        }
      }

      if (!targetPath || !fs.existsSync(targetPath)) {
        console.warn(`[app protocol 404] File not found: ${request.url}`);
        return new Response("Not Found", { status: 404 });
      }

      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      const buffer = fs.readFileSync(targetPath);

      return new Response(buffer, {
        status: 200,
        headers: { "Content-Type": contentType },
      });
    } catch (err) {
      console.error("[app protocol error]", err);
      return new Response("Internal Server Error", { status: 500 });
    }
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 980,
    minHeight: 660,
    title: "Windows Quick Setup Tool",
    backgroundColor: "#090D16",
    autoHideMenuBar: !isDev,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  registerAllIPC();

  if (isDev && process.env.ELECTRON_START_URL) {
    mainWindow.loadURL(process.env.ELECTRON_START_URL);
  } else if (isDev) {
    mainWindow.loadURL("http://localhost:3000");
  } else {
    mainWindow.loadURL("app://aio/index.html");
  }

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: "detach" });
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  setupAppProtocol();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
