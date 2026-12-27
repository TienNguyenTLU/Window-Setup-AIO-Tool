"use client";

import { useAioStore } from "../stores/use-aio-store";
import {
  Boxes, Cpu, Globe2, Code2, Gamepad2, MessageCircle, Wrench, BriefcaseBusiness,
  Bot, SlidersHorizontal, Wifi, PackageMinus, Sparkles, ShieldCheck, HardDrive,
} from "lucide-react";

const categoryIcons: Record<string, typeof Boxes> = {
  All: Boxes, Runtimes: Cpu, Browsers: Globe2, Development: Code2, Gaming: Gamepad2,
  Communication: MessageCircle, Utilities: Wrench, Office: BriefcaseBusiness,
  "AI & Machine Learning": Bot,
};

const tools = [
  { name: "Tinh chỉnh Windows", icon: SlidersHorizontal },
  { name: "Mạng & DNS", icon: Wifi },
  { name: "Gỡ ứng dụng", icon: PackageMinus },
  { name: "Dọn dẹp hệ thống", icon: HardDrive },
];

export function CategorySidebar() {
  const { catalog, activeCategory, setActiveCategory, systemStatus, selectedPackageIds } = useAioStore();
  const categories = ["All", ...(catalog?.categories ?? [])];
  const isCatalogSection = categories.includes(activeCategory);

  const navButton = (route: string, Icon: typeof Boxes, count?: number, label = route) => {
    const active = activeCategory === route || (route === "All" && isCatalogSection);
    return (
      <button key={route} onClick={() => setActiveCategory(route)}
        aria-current={active ? "page" : undefined}
        className={`group flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${active ? "bg-sky-700 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white"}`}>
        <Icon aria-hidden="true" className={`h-[17px] w-[17px] shrink-0 ${active ? "text-white" : "text-slate-400 group-hover:text-sky-700 dark:group-hover:text-sky-300"}`} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {typeof count === "number" && <span className={`rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}>{count}</span>}
      </button>
    );
  };

  return (
    <aside className="flex w-[248px] shrink-0 flex-col border-r border-slate-200 bg-white px-3.5 py-5 dark:border-slate-800 dark:bg-slate-950/70">
      <div className="mb-8 flex items-center gap-3 px-2">
        <div className="grid h-10 w-10 place-items-center rounded-[14px] bg-sky-700 text-white shadow-sm shadow-sky-900/15">
          <Sparkles aria-hidden="true" className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold tracking-tight text-slate-950 dark:text-white">Windows Setup</p>
          <p className="mt-0.5 text-[11px] text-slate-500">AIO Tool · v{catalog?.version ?? "1.0.0"}</p>
        </div>
      </div>

      <nav aria-label="Điều hướng chính" className="flex-1 space-y-6 overflow-y-auto">
        <section>
          <h2 className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.13em] text-slate-400">Ứng dụng</h2>
          <div className="space-y-1">
            {navButton("All", Boxes, catalog?.packages.length ?? 0, "Cài đặt ứng dụng")}
            {isCatalogSection && <div className="ml-3 space-y-0.5 border-l border-slate-200 py-1 pl-3 dark:border-slate-800">
              {categories.map((name) => {
                const Icon = categoryIcons[name] ?? Boxes;
                const count = name === "All" ? catalog?.packages.length : catalog?.packages.filter((pkg) => pkg.category === name).length;
                const active = activeCategory === name;
                return <button key={name} onClick={() => setActiveCategory(name)} aria-current={active ? "page" : undefined}
                  className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${active ? "bg-sky-50 font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-200" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-white"}`}>
                  <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 flex-1 truncate">{name === "All" ? "Tất cả phần mềm" : name}</span><span className="text-[10px] tabular-nums text-slate-400">{count ?? 0}</span>
                </button>;
              })}
            </div>}
          </div>
        </section>
        <section>
          <h2 className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.13em] text-slate-400">Công cụ Windows</h2>
          <div className="space-y-1">{tools.map(({ name, icon: Icon }, index) => navButton(["Tweaks", "Network", "Uninstall", "Cleaner"][index], Icon, index === 0 ? catalog?.tweaks.length : undefined, name))}</div>
        </section>
      </nav>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Trạng thái thiết bị</span>
          <span className={`h-2 w-2 rounded-full ${systemStatus ? "bg-emerald-500" : "bg-amber-400"}`} />
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck aria-hidden="true" className={`h-3.5 w-3.5 ${systemStatus?.isAdmin ? "text-emerald-600" : "text-amber-600"}`} />
          {systemStatus ? (systemStatus.isAdmin ? "Quyền quản trị viên" : "Chưa có quyền quản trị") : "Đang kiểm tra hệ thống…"}
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
          <span>{systemStatus?.wingetAvailable ? "WinGet sẵn sàng" : "WinGet chưa có"}</span>
          <span>{selectedPackageIds.length} đã chọn</span>
        </div>
      </div>
    </aside>
  );
}
