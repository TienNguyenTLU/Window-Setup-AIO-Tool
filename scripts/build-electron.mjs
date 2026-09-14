import esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const isWatch = process.argv.includes("--watch");
const isProduction = process.env.NODE_ENV === "production";

/** @type {import('esbuild').BuildOptions} */
const commonOptions = {
  platform: "node",
  target: "node20",
  format: "cjs",
  bundle: true,
  sourcemap: !isProduction,
  minify: isProduction,
  external: ["electron"],
  logLevel: "info",
};

async function build() {
  const mainOptions = {
    ...commonOptions,
    entryPoints: [path.join(rootDir, "electron/main.ts")],
    outfile: path.join(rootDir, "dist-electron/main.js"),
  };

  const preloadOptions = {
    ...commonOptions,
    entryPoints: [path.join(rootDir, "electron/preload.ts")],
    outfile: path.join(rootDir, "dist-electron/preload.js"),
  };

  if (isWatch) {
    const mainCtx = await esbuild.context(mainOptions);
    const preloadCtx = await esbuild.context(preloadOptions);
    await Promise.all([mainCtx.watch(), preloadCtx.watch()]);
    console.log("[esbuild] Watching electron files for changes...");
  } else {
    await Promise.all([
      esbuild.build(mainOptions),
      esbuild.build(preloadOptions),
    ]);
    console.log("[esbuild] Built electron main and preload successfully.");
  }
}

build().catch((err) => {
  console.error("[esbuild] Build failed:", err);
  process.exit(1);
});
