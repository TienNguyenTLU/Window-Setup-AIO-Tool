"use client";

import React, { useState, useMemo } from "react";
import {
  Globe,
  Code2,
  Gamepad2,
  MessageSquare,
  Wrench,
  Briefcase,
  Cpu,
  Layers,
  Bot,
} from "lucide-react";

interface AppIconProps {
  id: string;
  name: string;
  category?: string;
  className?: string;
}

interface IconMetadata {
  simpleIcons?: string;
  devicon?: string;
  vectorLogoZone?: string;
  domain?: string;
}

// Multi-source metadata lookup
const APP_ICON_METADATA: Record<string, IconMetadata> = {
  // AI & Machine Learning
  ollama: { simpleIcons: "ollama", domain: "ollama.com" },
  "lm-studio": { domain: "lmstudio.ai" },
  "cursor-ai": { simpleIcons: "cursor", domain: "cursor.com" },
  "windsurf-ide": { domain: "codeium.com" },
  "claude-desktop": { simpleIcons: "anthropic", domain: "claude.ai" },
  "chatgpt-desktop": { domain: "openai.com" },
  "jan-ai": { domain: "jan.ai" },
  "chatbox-ai": { domain: "chatboxai.app" },
  "cherry-studio": { domain: "cherry-ai.com" },
  gpt4all: { domain: "nomic.ai" },
  "nvidia-cuda": { simpleIcons: "nvidia", vectorLogoZone: "nvidia", domain: "nvidia.com" },
  anaconda3: { simpleIcons: "anaconda", devicon: "anaconda", domain: "anaconda.com" },
  miniconda3: { simpleIcons: "anaconda", devicon: "anaconda", domain: "docs.conda.io" },
  "jupyterlab-desktop": { simpleIcons: "jupyter", devicon: "jupyter", domain: "jupyter.org" },
  upscayl: { domain: "upscayl.org" },
  pinokio: { domain: "pinokio.computer" },

  // Browsers
  "google-chrome": { simpleIcons: "googlechrome", devicon: "chrome", vectorLogoZone: "google_chrome", domain: "google.com" },
  chrome: { simpleIcons: "googlechrome", devicon: "chrome", vectorLogoZone: "google_chrome", domain: "google.com" },
  firefox: { simpleIcons: "firefox", devicon: "firefox", vectorLogoZone: "mozilla_firefox", domain: "mozilla.org" },
  "mozilla-firefox": { simpleIcons: "firefox", devicon: "firefox", vectorLogoZone: "mozilla_firefox", domain: "mozilla.org" },
  edge: { domain: "microsoft.com" },
  "microsoft-edge": { domain: "microsoft.com" },
  brave: { simpleIcons: "brave", domain: "brave.com" },
  opera: { simpleIcons: "opera", devicon: "opera", domain: "opera.com" },
  "opera-gx": { simpleIcons: "opera", devicon: "opera", domain: "opera.com" },
  vivaldi: { simpleIcons: "vivaldi", domain: "vivaldi.com" },
  "tor-browser": { simpleIcons: "torbrowser", domain: "torproject.org" },

  // Development
  vscode: { simpleIcons: "vscodium", devicon: "vscode", domain: "code.visualstudio.com" },
  "visual-studio-code": { simpleIcons: "vscodium", devicon: "vscode", domain: "code.visualstudio.com" },
  "vs-community-2022": { devicon: "visualstudio", domain: "visualstudio.microsoft.com" },
  "intellij-idea-community": { simpleIcons: "intellijidea", devicon: "intellij", domain: "jetbrains.com" },
  "intellij-idea-ultimate": { simpleIcons: "intellijidea", devicon: "intellij", domain: "jetbrains.com" },
  "pycharm-community": { simpleIcons: "pycharm", devicon: "pycharm", domain: "jetbrains.com" },
  webstorm: { simpleIcons: "webstorm", devicon: "webstorm", domain: "jetbrains.com" },
  "android-studio": { simpleIcons: "androidstudio", devicon: "androidstudio", domain: "developer.android.com" },
  dbeaver: { simpleIcons: "dbeaver", devicon: "dbeaver", domain: "dbeaver.io" },
  postman: { simpleIcons: "postman", devicon: "postman", vectorLogoZone: "getpostman", domain: "postman.com" },
  "docker-desktop": { simpleIcons: "docker", devicon: "docker", vectorLogoZone: "docker", domain: "docker.com" },
  docker: { simpleIcons: "docker", devicon: "docker", vectorLogoZone: "docker", domain: "docker.com" },
  git: { simpleIcons: "git", devicon: "git", vectorLogoZone: "git-scm", domain: "git-scm.com" },
  "nodejs-lts": { simpleIcons: "nodedotjs", devicon: "nodejs", vectorLogoZone: "nodejs", domain: "nodejs.org" },
  nodejs: { simpleIcons: "nodedotjs", devicon: "nodejs", vectorLogoZone: "nodejs", domain: "nodejs.org" },
  python: { simpleIcons: "python", devicon: "python", vectorLogoZone: "python", domain: "python.org" },
  golang: { simpleIcons: "go", devicon: "go", vectorLogoZone: "golang", domain: "go.dev" },
  rust: { simpleIcons: "rust", devicon: "rust", vectorLogoZone: "rust-lang", domain: "rust-lang.org" },
  neovim: { simpleIcons: "neovim", devicon: "neovim", domain: "neovim.io" },
  "github-desktop": { simpleIcons: "github", devicon: "github", vectorLogoZone: "github", domain: "desktop.github.com" },

  // Gaming
  steam: { simpleIcons: "steam", domain: "steampowered.com" },
  "epic-games": { simpleIcons: "epicgames", domain: "epicgames.com" },
  playnite: { domain: "playnite.link" },
  discord: { simpleIcons: "discord", vectorLogoZone: "discordapp", domain: "discord.com" },

  // Communication
  telegram: { simpleIcons: "telegram", vectorLogoZone: "telegram", domain: "telegram.org" },
  zalo: { domain: "zalo.me" },
  teams: { domain: "teams.microsoft.com" },
  "microsoft-teams": { domain: "teams.microsoft.com" },
  zoom: { simpleIcons: "zoom", domain: "zoom.us" },

  // Utilities
  winrar: { domain: "win-rar.com" },
  "7zip": { simpleIcons: "7zip", domain: "7-zip.org" },
  peazip: { domain: "peazip.github.io" },
  teamviewer: { simpleIcons: "teamviewer", domain: "teamviewer.com" },
  anydesk: { simpleIcons: "anydesk", domain: "anydesk.com" },
  "vlc-media-player": { simpleIcons: "vlcmediaplayer", domain: "videolan.org" },
  spotify: { simpleIcons: "spotify", domain: "spotify.com" },
  "obs-studio": { simpleIcons: "obsstudio", domain: "obsproject.com" },
  unikey: { domain: "unikey.org" },

  // Office
  libreoffice: { simpleIcons: "libreoffice", domain: "libreoffice.org" },
  notion: { simpleIcons: "notion", domain: "notion.so" },
  figma: { simpleIcons: "figma", devicon: "figma", domain: "figma.com" },
  blender: { simpleIcons: "blender", devicon: "blender", domain: "blender.org" },
  unity: { simpleIcons: "unity", devicon: "unity", domain: "unity.com" },
  "acrobat-reader": { domain: "adobe.com" },
  obsidian: { domain: "obsidian.md" },

  // Runtimes
  "dotnet-desktop-8": { simpleIcons: "dotnet", devicon: "dot-net", domain: "dotnet.microsoft.com" },
  "temurin-jdk-21": { devicon: "java", domain: "adoptium.net" },
  directx: { domain: "microsoft.com" },
  "vcredist-aio": { domain: "microsoft.com" },
};

/**
 * Generate candidate icon URLs in prioritized order:
 * 1. Simple Icons CDN
 * 2. Devicon CDN (original & plain)
 * 3. VectorLogoZone SVG
 * 4. High-resolution Domain Favicon (Google S2 Service - 128px)
 */
function buildCandidateUrls(id: string, name: string): string[] {
  const lowerId = id.toLowerCase();
  const lowerName = name.toLowerCase();

  // Find metadata
  let meta = APP_ICON_METADATA[lowerId];
  if (!meta) {
    for (const [k, v] of Object.entries(APP_ICON_METADATA)) {
      if (lowerId.includes(k) || lowerName.includes(k)) {
        meta = v;
        break;
      }
    }
  }

  const urls: string[] = [];

  // Source 1: Simple Icons CDN
  if (meta?.simpleIcons) {
    urls.push(`https://cdn.simpleicons.org/${meta.simpleIcons}`);
  }

  // Source 2: Devicon CDN (Original & Plain)
  if (meta?.devicon) {
    urls.push(`https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/${meta.devicon}/${meta.devicon}-original.svg`);
    urls.push(`https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/${meta.devicon}/${meta.devicon}-plain.svg`);
  }

  // Source 3: VectorLogoZone
  if (meta?.vectorLogoZone) {
    urls.push(`https://www.vectorlogo.zone/logos/${meta.vectorLogoZone}/${meta.vectorLogoZone}-icon.svg`);
  }

  // Source 4: High-res Domain Favicon (128px)
  if (meta?.domain) {
    urls.push(`https://www.google.com/s2/favicons?domain=${meta.domain}&sz=128`);
  }

  return urls;
}

export function AppIcon({ id, name, category, className = "w-9 h-9" }: AppIconProps) {
  const candidates = useMemo(() => buildCandidateUrls(id, name), [id, name]);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [allCandidatesFailed, setAllCandidatesFailed] = useState(false);

  const lowerId = id.toLowerCase();
  const lowerName = name.toLowerCase();

  const handleImageError = () => {
    if (candidateIndex < candidates.length - 1) {
      setCandidateIndex((prev) => prev + 1);
    } else {
      setAllCandidatesFailed(true);
    }
  };

  // If there are remote candidates and they haven't all failed, render active candidate
  if (candidates.length > 0 && !allCandidatesFailed) {
    const currentUrl = candidates[candidateIndex];

    return (
      <div className={`${className} rounded-xl bg-white dark:bg-slate-800/90 p-1.5 shadow-xs border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={currentUrl}
          src={currentUrl}
          alt={name}
          loading="lazy"
          className="w-5 h-5 object-contain"
          onError={handleImageError}
        />
      </div>
    );
  }

  // Custom Local SVGs for apps that have distinctive branding without reliable CDN
  // Edge
  if (lowerId.includes("edge") || lowerName.includes("edge")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-teal-500 via-cyan-500 to-blue-600 p-1.5 shadow-xs flex items-center justify-center shrink-0 text-white`}>
        <Globe className="w-5 h-5 text-white" />
      </div>
    );
  }

  // Zalo
  if (lowerId.includes("zalo") || lowerName.includes("zalo")) {
    return (
      <div className={`${className} rounded-xl bg-[#0068FF] p-1.5 shadow-xs flex items-center justify-center shrink-0 text-white font-bold text-xs`}>
        Zalo
      </div>
    );
  }

  // Teams
  if (lowerId.includes("teams") || lowerName.includes("teams")) {
    return (
      <div className={`${className} rounded-xl bg-[#464EB8] p-1.5 shadow-xs flex items-center justify-center shrink-0 text-white font-bold text-xs`}>
        T
      </div>
    );
  }

  // Visual Studio IDE
  if (lowerId.includes("visualstudio") || lowerName.includes("visual studio 20")) {
    return (
      <div className={`${className} rounded-xl bg-[#5C2D91] p-1.5 shadow-xs flex items-center justify-center shrink-0 text-white font-bold text-xs`}>
        VS
      </div>
    );
  }

  // WinRAR / PeaZip
  if (lowerId.includes("winrar") || lowerId.includes("peazip")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-blue-700 to-indigo-600 p-1.5 shadow-xs flex items-center justify-center shrink-0 text-white font-mono font-bold text-[10px]`}>
        ZIP
      </div>
    );
  }

  // Category Fallbacks
  switch (category) {
    case "AI & Machine Learning":
      return (
        <div className={`${className} rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-900/60 p-1.5 flex items-center justify-center shrink-0 text-purple-600 dark:text-purple-400`}>
          <Bot className="w-5 h-5" />
        </div>
      );
    case "Browsers":
      return (
        <div className={`${className} rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/60 p-1.5 flex items-center justify-center shrink-0 text-blue-600 dark:text-blue-400`}>
          <Globe className="w-5 h-5" />
        </div>
      );
    case "Development":
      return (
        <div className={`${className} rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900/60 p-1.5 flex items-center justify-center shrink-0 text-indigo-600 dark:text-indigo-400`}>
          <Code2 className="w-5 h-5" />
        </div>
      );
    case "Gaming":
      return (
        <div className={`${className} rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-900/60 p-1.5 flex items-center justify-center shrink-0 text-violet-600 dark:text-violet-400`}>
          <Gamepad2 className="w-5 h-5" />
        </div>
      );
    case "Communication":
      return (
        <div className={`${className} rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900/60 p-1.5 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400`}>
          <MessageSquare className="w-5 h-5" />
        </div>
      );
    case "Utilities":
      return (
        <div className={`${className} rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900/60 p-1.5 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400`}>
          <Wrench className="w-5 h-5" />
        </div>
      );
    case "Office":
      return (
        <div className={`${className} rounded-xl bg-orange-50 dark:bg-orange-950/60 border border-orange-200 dark:border-orange-900/60 p-1.5 flex items-center justify-center shrink-0 text-orange-600 dark:text-orange-400`}>
          <Briefcase className="w-5 h-5" />
        </div>
      );
    case "Runtimes":
      return (
        <div className={`${className} rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-900/60 p-1.5 flex items-center justify-center shrink-0 text-sky-600 dark:text-sky-400`}>
          <Cpu className="w-5 h-5" />
        </div>
      );
    default:
      return (
        <div className={`${className} rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1.5 flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-400`}>
          <Layers className="w-5 h-5" />
        </div>
      );
  }
}
