"use client";

import React from "react";
import {
  Globe,
  Code2,
  Gamepad2,
  MessageSquare,
  Wrench,
  Briefcase,
  Cpu,
  Layers,
  Box,
} from "lucide-react";

interface AppIconProps {
  id: string;
  name: string;
  category?: string;
  className?: string;
  size?: number;
}

export function AppIcon({ id, name, category, className = "w-9 h-9" }: AppIconProps) {
  const lowerId = id.toLowerCase();
  const lowerName = name.toLowerCase();

  // Chrome
  if (lowerId.includes("chrome") || lowerName.includes("chrome")) {
    return (
      <div className={`${className} rounded-xl bg-white dark:bg-slate-800 p-1.5 shadow-sm border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 48 48" className="w-full h-full">
          <circle cx="24" cy="24" r="20" fill="#4285F4" />
          <path d="M24 4a20 20 0 0 1 17.3 10H24z" fill="#EA4335" />
          <path d="M41.3 14A20 20 0 0 1 34 39.3L24 24z" fill="#FBBC05" />
          <path d="M34 39.3A20 20 0 0 1 6.7 34L17.3 24z" fill="#34A853" />
          <circle cx="24" cy="24" r="9" fill="#FFFFFF" />
          <circle cx="24" cy="24" r="7" fill="#1A73E8" />
        </svg>
      </div>
    );
  }

  // Firefox
  if (lowerId.includes("firefox") || lowerName.includes("firefox")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-purple-900 via-orange-600 to-amber-400 p-1.5 shadow-sm flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 24 24" className="w-full h-full text-white" fill="currentColor">
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm4.5 14.5a6.5 6.5 0 0 1-9-1 6.3 6.3 0 0 1 1-8.5 7.5 7.5 0 0 0 .5 3.5 4.5 4.5 0 0 0 5 4.5 3.5 3.5 0 0 0 2.5 1.5z"/>
        </svg>
      </div>
    );
  }

  // Edge
  if (lowerId.includes("edge") || lowerName.includes("edge")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-teal-500 via-cyan-500 to-blue-600 p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white font-bold`}>
        <Globe className="w-5 h-5 text-white" />
      </div>
    );
  }

  // Brave
  if (lowerId.includes("brave") || lowerName.includes("brave")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white`}>
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M12 2L4 5v6c0 5.55 3.84 10.74 8 12 4.16-1.26 8-6.45 8-12V5l-8-3zm0 4.2c1.8 0 3.3 1.5 3.3 3.3 0 1.2-.7 2.3-1.8 2.8v1.7h-3v-1.7c-1.1-.5-1.8-1.6-1.8-2.8 0-1.8 1.5-3.3 3.3-3.3z" />
        </svg>
      </div>
    );
  }

  // Opera / Opera GX
  if (lowerId.includes("opera") || lowerName.includes("opera")) {
    const isGx = lowerId.includes("gx") || lowerName.includes("gx");
    return (
      <div className={`${className} rounded-xl ${isGx ? "bg-slate-900 border border-rose-500" : "bg-rose-600"} p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white`}>
        <span className={`font-black text-base ${isGx ? "text-rose-500" : "text-white"}`}>O</span>
      </div>
    );
  }

  // Steam
  if (lowerId.includes("steam") || lowerName.includes("steam")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-b from-[#171a21] via-[#1b2838] to-[#2a475e] p-1.5 shadow-sm border border-slate-700/60 flex items-center justify-center shrink-0 text-white`}>
        <Gamepad2 className="w-5 h-5 text-cyan-400" />
      </div>
    );
  }

  // Epic Games
  if (lowerId.includes("epic") || lowerName.includes("epic")) {
    return (
      <div className={`${className} rounded-xl bg-slate-950 p-1.5 shadow-sm border border-slate-700/60 flex items-center justify-center shrink-0 text-white font-black text-xs`}>
        EPIC
      </div>
    );
  }

  // Discord
  if (lowerId.includes("discord") || lowerName.includes("discord")) {
    return (
      <div className={`${className} rounded-xl bg-[#5865F2] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white`}>
        <MessageSquare className="w-5 h-5" />
      </div>
    );
  }

  // Telegram
  if (lowerId.includes("telegram") || lowerName.includes("telegram")) {
    return (
      <div className={`${className} rounded-xl bg-[#2AABEE] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white`}>
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.37.74-.56 2.92-1.27 4.86-2.11 5.83-2.52 2.77-1.16 3.35-1.36 3.73-1.37.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06-.01.19-.03.3z" />
        </svg>
      </div>
    );
  }

  // Zalo
  if (lowerId.includes("zalo") || lowerName.includes("zalo")) {
    return (
      <div className={`${className} rounded-xl bg-[#0068FF] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white font-bold text-xs`}>
        Zalo
      </div>
    );
  }

  // Teams
  if (lowerId.includes("teams") || lowerName.includes("teams")) {
    return (
      <div className={`${className} rounded-xl bg-[#464EB8] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white font-bold text-xs`}>
        T
      </div>
    );
  }

  // VS Code
  if (lowerId.includes("vscode") || lowerName.includes("visual studio code")) {
    return (
      <div className={`${className} rounded-xl bg-[#007ACC] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white`}>
        <Code2 className="w-5 h-5" />
      </div>
    );
  }

  // Visual Studio IDE
  if (lowerId.includes("visualstudio") || lowerName.includes("visual studio 20")) {
    return (
      <div className={`${className} rounded-xl bg-[#5C2D91] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white font-bold text-xs`}>
        VS
      </div>
    );
  }

  // JetBrains (IntelliJ, PyCharm, WebStorm)
  if (lowerId.includes("intellij") || lowerId.includes("pycharm") || lowerId.includes("webstorm") || lowerId.includes("jetbrains")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-rose-500 via-purple-600 to-amber-500 p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white font-mono font-bold text-[10px]`}>
        JB
      </div>
    );
  }

  // Docker
  if (lowerId.includes("docker") || lowerName.includes("docker")) {
    return (
      <div className={`${className} rounded-xl bg-[#1D63ED] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white`}>
        <Box className="w-5 h-5" />
      </div>
    );
  }

  // Git
  if (lowerId.includes("git") && !lowerId.includes("digital")) {
    return (
      <div className={`${className} rounded-xl bg-[#F05032] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white font-bold text-xs`}>
        Git
      </div>
    );
  }

  // Node.js
  if (lowerId.includes("node") || lowerName.includes("node")) {
    return (
      <div className={`${className} rounded-xl bg-[#339933] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white font-bold text-[11px]`}>
        JS
      </div>
    );
  }

  // Python
  if (lowerId.includes("python") || lowerName.includes("python")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-[#3776AB] to-[#FFD438] p-1.5 shadow-sm flex items-center justify-center shrink-0 text-slate-900 font-bold text-xs`}>
        Py
      </div>
    );
  }

  // DBeaver
  if (lowerId.includes("dbeaver") || lowerName.includes("dbeaver")) {
    return (
      <div className={`${className} rounded-xl bg-[#382923] p-1.5 shadow-sm border border-amber-800/40 flex items-center justify-center shrink-0 text-amber-200 font-bold text-xs`}>
        DB
      </div>
    );
  }

  // WinRAR / PeaZip / 7-Zip
  if (lowerId.includes("winrar") || lowerId.includes("peazip") || lowerId.includes("7zip")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-blue-700 to-indigo-600 p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white font-mono font-bold text-xs`}>
        ZIP
      </div>
    );
  }

  // TeamViewer / AnyDesk
  if (lowerId.includes("teamviewer") || lowerId.includes("anydesk")) {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 p-1.5 shadow-sm flex items-center justify-center shrink-0 text-white`}>
        <Wrench className="w-5 h-5" />
      </div>
    );
  }

  // Category fallback
  switch (category) {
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
        <div className={`${className} rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-900/60 p-1.5 flex items-center justify-center shrink-0 text-purple-600 dark:text-purple-400`}>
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
