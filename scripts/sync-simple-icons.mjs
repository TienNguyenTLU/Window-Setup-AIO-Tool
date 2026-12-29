import fs from "node:fs";
import path from "node:path";

const CATALOG_PATH = path.resolve("catalog/catalog.local.json");
const OUT_PATH = path.resolve("catalog/app-icons.local.json");
const ICONS_JSON_URL = "https://raw.githubusercontent.com/simple-icons/simple-icons/develop/data/simple-icons.json";
const ICON_SVG_BASE = "https://cdn.jsdelivr.net/npm/simple-icons@latest/icons";

// Explicit package id -> Simple Icons slug mappings
const SLUG_OVERRIDES = {
  vscode: "visualstudiocode",
  "vs-code": "visualstudiocode",
  chrome: "googlechrome",
  edge: "microsoftedge",
  firefox: "firefoxbrowser",
  brave: "brave",
  opera: "opera",
  vivaldi: "vivaldi",
  git: "git",
  "github-desktop": "github",
  "nodejs-lts": "nodedotjs",
  node: "nodedotjs",
  nodejs: "nodedotjs",
  python: "python",
  "python-3": "python",
  "docker-desktop": "docker",
  docker: "docker",
  postman: "postman",
  insomnia: "insomnia",
  dbeaver: "dbeaver",
  "android-studio": "androidstudio",
  "intellij-idea": "intellijidea",
  "intellij-idea-community": "intellijidea",
  pycharm: "pycharm",
  "pycharm-community": "pycharm",
  webstorm: "webstorm",
  rider: "rider",
  datagrip: "datagrip",
  goland: "goland",
  "windows-terminal": "windowsterminal",
  powershell: "powershell",
  wsl: "linux",
  ubuntu: "ubuntu",
  "7zip": "7zip",
  winrar: "winrar",
  notepadplusplus: "notepadplusplus",
  "notepad++": "notepadplusplus",
  "sublime-text": "sublimetext",
  vlc: "vlcmediaplayer",
  obs: "obsstudio",
  "obs-studio": "obsstudio",
  spotify: "spotify",
  discord: "discord",
  telegram: "telegram",
  slack: "slack",
  zoom: "zoom",
  teams: "microsoftteams",
  whatsapp: "whatsapp",
  skype: "skype",
  signal: "signal",
  steam: "steam",
  "epic-games": "epicgames",
  "epic-games-launcher": "epicgames",
  "ea-app": "ea",
  ubisoft: "ubisoft",
  "ubisoft-connect": "ubisoft",
  battlenet: "battledotnet",
  "battle-net": "battledotnet",
  gog: "gogdotcom",
  "gog-galaxy": "gogdotcom",
  "nvidia-app": "nvidia",
  "nvidia-geforce-experience": "nvidia",
  "amd-adrenalin": "amd",
  "msi-afterburner": "msi",
  bitwarden: "bitwarden",
  keepassxc: "keepassxc",
  "1password": "1password",
  everything: "searchengineland",
  powertoys: "windows",
  rufus: "windows",
  wireguard: "wireguard",
  tailscale: "tailscale",
  cloudflare: "cloudflare",
  "cloudflare-warp": "cloudflare",
  wireshark: "wireshark",
  putty: "putty",
  winscp: "winscp",
  filezilla: "filezilla",
  qbittorrent: "qbittorrent",
  blender: "blender",
  gimp: "gimp",
  inkscape: "inkscape",
  figma: "figma",
  audacity: "audacity",
  handbrake: "handbrake",
  ffmpeg: "ffmpeg",
  notion: "notion",
  obsidian: "obsidian",
  libreoffice: "libreoffice",
  "onlyoffice": "onlyoffice",
  "adobe-reader": "adobeacrobatreader",
  "acrobat-reader": "adobeacrobatreader",
  ollama: "ollama",
  "lm-studio": "huggingface",
  cursor: "cursor",
  claude: "anthropic",
  chatgpt: "openai",
  go: "go",
  golang: "go",
  rust: "rust",
  rustup: "rust",
  dotnet: "dotnet",
  "dotnet-sdk": "dotnet",
  java: "openjdk",
  jdk: "openjdk",
  cmake: "cmake",
  neovim: "neovim",
  vim: "vim",
  warp: "warp",
  termius: "termius",
  anydesk: "anydesk",
  teamviewer: "teamviewer",
  parsec: "parsec",
  sharex: "sharex",
  greenshot: "greenshot",
  flameshot: "flameshot",
  syncthing: "syncthing",
  nextcloud: "nextcloud",
  onedrive: "microsoftonedrive",
  googledrive: "googledrive",
  dropbox: "dropbox",
  virtualbox: "virtualbox",
  vmware: "vmware",
  "vmware-workstation": "vmware",
};

function normalizeSlug(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\+/g, "plus")
    .replace(/\./g, "dot")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.text();
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  console.log(`Fetching Simple Icons index from ${ICONS_JSON_URL}...`);
  const raw = await fetchJson(ICONS_JSON_URL);
  const allIcons = Array.isArray(raw) ? raw : raw.icons ?? [];

  // Build lookup maps by slug and normalized title
  const bySlug = new Map();
  for (const icon of allIcons) {
    const slug = icon.slug || normalizeSlug(icon.title);
    bySlug.set(slug, { slug, title: icon.title, hex: icon.hex });
  }

  const matched = new Map(); // slug -> { slug, hex }
  const packageToSlug = new Map(); // pkg.id -> slug

  for (const pkg of catalog.packages) {
    const idLower = pkg.id.toLowerCase();
    const candidates = [
      SLUG_OVERRIDES[idLower],
      normalizeSlug(pkg.id),
      normalizeSlug(pkg.name),
      normalizeSlug(pkg.id.replace(/-(desktop|lts|community|app|launcher|browser|client)$/i, "")),
      normalizeSlug(pkg.name.replace(/\s+(Desktop|LTS|Community|Browser|App|Launcher|Editor|Client)$/i, "")),
    ].filter(Boolean);

    let found = null;
    for (const c of candidates) {
      if (bySlug.has(c)) {
        found = bySlug.get(c);
        break;
      }
    }
    if (found) {
      packageToSlug.set(idLower, found.slug);
      matched.set(found.slug, found);
    }
  }

  console.log(`Matched ${packageToSlug.size}/${catalog.packages.length} packages (${matched.size} unique icons). Downloading SVGs...`);

  const svgCache = new Map();
  const slugs = [...matched.keys()];
  const BATCH = 12;
  for (let i = 0; i < slugs.length; i += BATCH) {
    const slice = slugs.slice(i, i + BATCH);
    await Promise.all(
      slice.map(async (slug) => {
        const svg = await fetchText(`${ICON_SVG_BASE}/${slug}.svg`);
        if (svg) svgCache.set(slug, svg.trim());
      }),
    );
  }

  const entries = [];
  for (const [pkgId, slug] of packageToSlug.entries()) {
    const meta = matched.get(slug);
    const svg = svgCache.get(slug);
    if (!meta || !svg) continue;
    entries.push({
      key: pkgId,
      slug,
      hex: meta.hex,
      svg,
    });
  }

  entries.sort((a, b) => a.key.localeCompare(b.key));
  fs.writeFileSync(OUT_PATH, JSON.stringify(entries, null, 2), "utf8");
  console.log(`Saved ${entries.length} icons to ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
