# Windows Quick Setup Tool (AIO-Tool) — Project Overview

## 1. Tổng quan dự án

**Tên dự án:** Windows Quick Setup Tool (AIO-Tool)

**Mục tiêu:** Ứng dụng All-in-One (AIO) dạng portable giúp kỹ thuật viên và người dùng nhanh chóng thiết lập môi trường Windows sau khi cài lại hệ điều hành: cài runtime, phần mềm, preset môi trường và các tinh chỉnh Windows cơ bản.

**Hình thức phân phối:** Portable `.exe`, không yêu cầu installer; khi khởi chạy tự yêu cầu quyền Administrator (UAC) để thực hiện các tác vụ hệ thống.

---

## 2. Mục tiêu sản phẩm

- **Thiết lập nhanh:** giảm tối đa thao tác thủ công sau khi cài Windows.
- **Dễ sử dụng:** giao diện hiện đại, trực quan cho cả người dùng phổ thông và kỹ thuật viên.
- **Tự động hóa:** tự động cài đặt phần mềm, runtime và Windows Tweaks.
- **Cập nhật độc lập:** danh mục phần mềm được tách khỏi mã nguồn và cập nhật từ GitHub.
- **Offline-friendly:** có local cache để tiếp tục hoạt động khi mất mạng.
- **Portable:** chạy trực tiếp từ một file `.exe`.
- **An toàn:** tác vụ hệ thống chạy ở Main Process, Renderer chỉ giao tiếp qua secure IPC.

---

## 3. Kiến trúc tổng thể

```text
┌──────────────────────────────────────────────┐
│              Electron Main Process           │
│                                              │
│  - OS / System Operations                   │
│  - child_process.spawn                       │
│  - Winget / Chocolatey / PowerShell          │
│  - IPC Handler                               │
│  - Catalog Sync / Cache                      │
└──────────────────────┬───────────────────────┘
                       │
                contextBridge
                       │
┌──────────────────────▼───────────────────────┐
│             Preload Script / IPC             │
│                                              │
│  - Expose safe APIs                          │
│  - ipcRenderer                               │
│  - Validate / forward requests               │
└──────────────────────┬───────────────────────┘
                       │
┌──────────────────────▼───────────────────────┐
│             Next.js Renderer                 │
│                                              │
│  - App Router                                │
│  - Static Export                             │
│  - TypeScript                                │
│  - Tailwind CSS                              │
│  - shadcn/ui / Radix UI                     │
│  - Zustand / React Context                   │
│  - Application UI                            │
└──────────────────────────────────────────────┘
```

### Luồng xử lý cơ bản

```text
User → Next.js UI → Preload/IPC → Electron Main → Winget / Chocolatey / PowerShell / Windows APIs
```

---

## 4. Technology Stack

### 4.1. Desktop Shell & Backend

| Thành phần | Công nghệ |
|---|---|
| Runtime | Node.js 20+ LTS |
| Desktop Framework | Electron |
| Main Process | Electron Main Process |
| Preload | Electron Preload Script |
| IPC | `contextBridge`, `ipcRenderer`, `ipcMain` |
| OS Process | Node.js `child_process.spawn` |
| Package Manager | Winget / Chocolatey |
| System Automation | PowerShell |
| Packaging | electron-builder |
| Distribution | Portable `.exe` |
| Permission | Windows UAC / Administrator Manifest |

### 4.2. Renderer

| Thành phần | Công nghệ |
|---|---|
| Framework | Next.js |
| Router | App Router |
| Build mode | Static Export (`output: 'export'`) |
| Language | TypeScript |
| CSS | Tailwind CSS |
| UI | shadcn/ui |
| Primitives | Radix UI |
| Icons | Lucide React |
| Theme | next-themes |
| State | Zustand hoặc React Context API |

---

## 5. Core Features

### 5.1. Visual C++ Runtime Manager

Hỗ trợ cài đặt nhanh các Microsoft Visual C++ Redistributable:

- 2005
- 2008
- 2010
- 2012
- 2013
- 2015–2022
- x86 và x64

Luồng xử lý:

```text
Detect installed runtime
        │
        ├── Existing equivalent → Skip
        │
        └── Missing → Silent Install
```

Có thể sử dụng tham số silent tùy installer như `/silent` hoặc `/q`.

### 5.2. Software & Development Environment Manager

Danh mục chính:

- Browsers
- Development
- Office
- Graphics
- Gaming
- Utilities
- Runtimes

Các package được định nghĩa trong catalog thay vì hard-code trong UI. Ví dụ Development có Node.js, Python, Git, Docker, Go, VS Code.

### 5.3. Multi-Source Package Installation

**Primary:** Winget  
**Fallback:** Chocolatey

```text
Install Package
      │
      ▼
Preferred Source
      │
      ├── Success → Done
      │
      └── Failed / unavailable
                │
                ▼
          Fallback Source
                │
                ├── Success → Done
                └── Failed → Error
```

### 5.4. Preset Profiles

Các preset đề xuất:

- **Office PC:** browser, Office, PDF reader, utilities, compression tools.
- **Web Development:** Git, Node.js, Python, VS Code, Docker, browser, development utilities.
- **Graphics:** graphics software, browser, utilities, compression tools.
- **Gaming:** game launcher, browser, runtime, GPU utilities, compression tools.

Preset nên được khai báo bằng data, ví dụ:

```json
{
  "id": "web-dev",
  "name": "Máy Web Dev",
  "packages": ["git", "nodejs", "python", "vscode", "docker"]
}
```

### 5.5. Auto-Clean

Sau phiên cài đặt có thể dọn dẹp cache/temp liên quan đến package manager, ví dụ:

```text
%TEMP%\WinGet
%TEMP%\chocolatey
```

Chỉ dọn các path đã được kiểm soát, tránh ảnh hưởng dữ liệu không liên quan.

---

## 6. Windows Tweaks

Mỗi tweak nên có ID, title, description, command/script, trạng thái hiện tại, thông tin reboot và metadata rủi ro.

### 6.1. Show File Extensions

```powershell
Set-ItemProperty `
  -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' `
  -Name 'HideFileExt' `
  -Value 0
```

### 6.2. Show Hidden Files

Bật hiển thị file/thư mục ẩn trong Windows Explorer.

### 6.3. Classic Context Menu

Khôi phục menu chuột phải kiểu Windows 10 trên Windows 11.

### 6.4. Hibernate

```text
Enable Hibernate
Disable Hibernate
```

Tắt Hibernate có thể giải phóng dung lượng của `hiberfil.sys`.

### 6.5. Ultimate Performance

Kích hoạt power plan **Ultimate Performance**.

### 6.6. Virtualization / Developer Features

Hỗ trợ bật:

- WSL2
- Hyper-V
- Virtual Machine Platform

Các tweak yêu cầu restart phải được hiển thị rõ trên UI.

---

## 7. App Catalog Repository

Nguyên tắc cốt lõi:

> **Application code và application catalog được tách biệt.**

Catalog được lưu trong public GitHub repository, ví dụ:

```text
repository/
├── catalog.json
└── icons/
    ├── vscode.svg
    ├── nodejs.svg
    └── ...
```

### 7.1. Catalog Cache & Sync

```text
Application Start
       │
       ▼
Load Local Catalog
       │
       ▼
Render UI Immediately
       │
       ▼
Check Remote Catalog
       │
       ├── New Version → Validate + Save Cache
       │
       └── Error/Offline → Continue with Cache
```

Yêu cầu:

- Đọc cache ngay khi startup.
- UI không phụ thuộc request mạng.
- Remote check chạy background.
- So sánh version.
- Validate dữ liệu trước khi ghi cache.
- Remote unavailable không làm ứng dụng unusable.

---

## 8. Catalog Schema

Ví dụ `catalog.json`:

```json
{
  "version": "1.2.0",
  "updatedAt": "2026-09-14",
  "categories": ["Runtimes", "Browsers", "Development", "Utilities"],
  "packages": [
    {
      "id": "vcredist-aio",
      "name": "Visual C++ All-in-One",
      "category": "Runtimes",
      "icon": "https://raw.githubusercontent.com/.../icons/vcredist.svg",
      "wingetId": "abbodi1406.vcredist",
      "chocoId": "vcredist-all",
      "preferredSource": "winget"
    },
    {
      "id": "vscode",
      "name": "Visual Studio Code",
      "category": "Development",
      "icon": "https://raw.githubusercontent.com/.../icons/vscode.svg",
      "wingetId": "Microsoft.VisualStudioCode",
      "chocoId": "vscode",
      "preferredSource": "winget"
    }
  ],
  "tweaks": [
    {
      "id": "show-extensions",
      "title": "Hiển thị phần mở rộng file",
      "command": "Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name 'HideFileExt' -Value 0"
    }
  ]
}
```

### 8.1. Package Model

| Field | Ý nghĩa |
|---|---|
| `id` | ID nội bộ duy nhất |
| `name` | Tên hiển thị |
| `category` | Nhóm ứng dụng |
| `icon` | URL/icon asset |
| `wingetId` | Package ID trên Winget |
| `chocoId` | Package ID trên Chocolatey |
| `preferredSource` | Nguồn ưu tiên |

### 8.2. Tweak Model

| Field | Ý nghĩa |
|---|---|
| `id` | ID duy nhất |
| `title` | Tên hiển thị |
| `command` | Command/script thực thi |

Schema hoàn thiện nên bổ sung `description`, `type`, `requiresAdmin`, `rebootRequired`, `risk` và khả năng rollback khi phù hợp.

---

## 9. UI/UX Standards

### 9.1. Design Philosophy

- Fluent Design kết hợp Flat UI.
- Minimal và modern.
- Tối ưu cho Windows 10/11.
- Ưu tiên khả năng đọc và thao tác nhanh.

Layout đề xuất:

```text
┌───────────────────────────────────────────────────────────────┐
│ Header: Logo | Search | Theme | Settings                     │
├───────────────┬───────────────────────────────────────────────┤
│ Categories    │             Application Grid                  │
│ Presets       │  ┌────────┐ ┌────────┐ ┌────────┐            │
│ Filters       │  │  App 1 │ │  App 2 │ │  App 3 │            │
│               │  └────────┘ └────────┘ └────────┘            │
│               │  ┌────────┐ ┌────────┐ ┌────────┐            │
│               │  │  App 4 │ │  App 5 │ │  App 6 │            │
│               │  └────────┘ └────────┘ └────────┘            │
├───────────────┴───────────────────────────────────────────────┤
│ Progress / Queue                                               │
├───────────────────────────────────────────────────────────────┤
│ Terminal Output / Install Logs                                │
└───────────────────────────────────────────────────────────────┘
```

### 9.2. Application Cards

Mỗi card hiển thị:

- Icon.
- Tên ứng dụng.
- Category.
- Package source.
- Trạng thái cài đặt.
- Checkbox/selection control.
- Optional version information.

Trạng thái:

```text
Pending
Installing
Success
Failed
Skipped
```

### 9.3. Theme System

Hỗ trợ:

```text
Light
Dark
System
```

**Light Theme**

| Token | Value |
|---|---|
| Background | `#F8FAFC` |
| Card | `#FFFFFF` |
| Border | `#E2E8F0` |
| Text | `#0F172A` |

**Dark Theme**

| Token | Value |
|---|---|
| Background | `#090D16` |
| Card | `#131B2E` |
| Border | `#1E293B` |
| Text | `#F1F5F9` |

**Accent:** `#0078D4` (Windows Blue) hoặc `#6366F1` (Indigo).

---

## 10. Real-time Installation Console

AIO-Tool phải stream log theo thời gian thực:

```text
[09:32:01] Starting installation...
[09:32:02] Package: Microsoft.VisualStudioCode
[09:32:02] Source: winget
[09:32:03] Downloading...
[09:32:18] Installing...
[09:32:25] Installation completed.
```

Yêu cầu:

- Stream stdout/stderr từ `child_process.spawn`.
- IPC log từ Main Process → Renderer.
- Scroll được.
- Có thể thu gọn/mở rộng.
- Không block UI.
- Phân biệt normal / warning / error.

---

## 11. Installation Queue & Progress

Ví dụ:

```text
Selected packages: 8

1. Git
2. Node.js
3. Python
4. VS Code
5. Docker
6. Chrome
7. 7-Zip
8. VC++ Runtime
```

Công thức:

```text
Progress (%) = (Processed Packages / Total Selected Packages) × 100
```

Ví dụ:

```text
Processed = 4
Total = 8
Progress = 50%
```

UI nên hiển thị `Installing 4 / 8` và progress bar tương ứng.

---

## 12. Non-blocking Execution

Renderer không được thực hiện tác vụ OS nặng trực tiếp.

**Không nên:**

```text
Renderer → spawn installer
```

**Nên:**

```text
Renderer → IPC → Electron Main → spawn()
```

Main Process chịu trách nhiệm:

- Khởi chạy command.
- Theo dõi process.
- Stream stdout/stderr.
- Xử lý exit code.
- Gửi progress/log về Renderer.

---

## 13. Security Model

### Renderer

Không truy cập trực tiếp:

- `child_process`
- Node.js filesystem APIs
- Registry
- PowerShell

### Preload

Sử dụng:

```ts
contextBridge.exposeInMainWorld(...)
```

Chỉ expose các API cần thiết, ví dụ:

```ts
window.aio.installPackage(...)
window.aio.applyTweak(...)
window.aio.onInstallLog(...)
```

### Main Process

Chịu trách nhiệm thực thi command và cần hạn chế việc biến input UI thành shell command tùy ý để tránh command injection. Catalog phải được validate trước khi chạy.

---

## 14. Packaging & Distribution

### Packaging Tool

```text
electron-builder
```

### Output

```text
Windows Quick Setup Tool.exe
```

### Distribution Flow

```text
Download EXE
      │
      ▼
Run
      │
      ▼
UAC
      │
      ▼
Application
```

Không yêu cầu Setup Wizard hay Uninstaller truyền thống.

### Administrator Manifest

Executable yêu cầu:

```text
requestedExecutionLevel: requireAdministrator
```

---

## 15. Build Configuration

Mục tiêu:

- Windows x64.
- Portable executable.
- Compression tối đa.
- Kích thước hợp lý.
- Không yêu cầu installer.

Ví dụ `electron-builder`:

```json
{
  "build": {
    "compression": "maximum",
    "win": {
      "target": [
        {
          "target": "portable",
          "arch": ["x64"]
        }
      ]
    }
  }
}
```

Manifest Administrator cần được cấu hình riêng để executable yêu cầu UAC.

---

## 16. Project Structure

```text
aio-tool/
├── electron/
│   ├── main.ts
│   ├── preload.ts
│   ├── ipc/
│   │   ├── installer.ts
│   │   ├── tweaks.ts
│   │   ├── catalog.ts
│   │   └── system.ts
│   └── services/
│       ├── winget.ts
│       ├── chocolatey.ts
│       ├── powershell.ts
│       └── cache.ts
│
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── components/
│   │   ├── app-card.tsx
│   │   ├── category-sidebar.tsx
│   │   ├── preset-card.tsx
│   │   ├── install-queue.tsx
│   │   ├── progress-bar.tsx
│   │   └── terminal-log.tsx
│   ├── hooks/
│   ├── stores/
│   └── types/
│
├── public/
│
├── catalog/
│   └── catalog.local.json
│
├── scripts/
│
├── package.json
├── next.config.ts
├── electron-builder.yml
├── tsconfig.json
└── README.md
```

---

## 17. Runtime Flow

### 17.1. Startup

```text
Application Start
       │
       ▼
Load Local Catalog
       │
       ▼
Initialize UI
       │
       ▼
Start Remote Catalog Check
       │
       ├── Updated → Validate + Save Cache
       │
       └── Failed → Continue with Local Cache
```

### 17.2. Package Installation

```text
User Selects Apps
       │
       ▼
Create Installation Queue
       │
       ▼
Main Process
       │
       ▼
Resolve Package Source
       │
       ├── Winget
       └── Chocolatey
       │
       ▼
spawn()
       │
       ├── stdout
       ├── stderr
       └── exitCode
       │
       ▼
IPC Events
       │
       ▼
Renderer
       ├── Progress
       ├── Status
       └── Terminal Log
```

### 17.3. Tweak Execution

```text
User enables Tweak
       │
       ▼
Validate Tweak
       │
       ▼
IPC
       │
       ▼
Main Process
       │
       ▼
PowerShell / Registry
       │
       ▼
Result
       │
       ▼
UI Status
```

---

## 18. Error Handling

Hệ thống phải xử lý tối thiểu:

### Network

- GitHub unavailable.
- Package download timeout.
- DNS failure.
- CDN unavailable.

### Package Manager

- Winget chưa có.
- Chocolatey chưa có.
- Package không tồn tại.
- Install failed.
- Checksum mismatch.

### Permission

- Không có Administrator.
- UAC bị từ chối.
- PowerShell policy chặn script.

### Runtime

- Installer exit code khác `0`.
- Process bị kill.
- Installer yêu cầu restart.
- Concurrent installation conflict.

UI nên dịch lỗi kỹ thuật thành thông báo dễ hiểu, đồng thời vẫn giữ raw log để chẩn đoán.

---

## 19. Data & State Management

Có thể dùng **Zustand** để quản lý:

```text
catalog
selectedPackages
installationQueue
installationProgress
installationStatuses
logs
activeCategory
searchQuery
theme
```

Ví dụ:

```ts
type InstallStatus =
  | "pending"
  | "installing"
  | "success"
  | "failed"
  | "skipped";

interface InstallationItem {
  packageId: string;
  status: InstallStatus;
  progress?: number;
  message?: string;
}
```

---

## 20. Performance Requirements

- Startup nhanh.
- Render UI ngay từ local catalog.
- Renderer không bị block.
- Queue có kiểm soát concurrency.
- Log stream không làm UI lag.
- Cache catalog để giảm request mạng.
- Portable package có kích thước hợp lý.

---

## 21. Safety & Reliability Principles

1. Không thực thi command tùy ý từ input UI.
2. Validate catalog trước khi sử dụng.
3. Tách biệt package installation và system tweaks.
4. Hiển thị cảnh báo trước tweak có ảnh hưởng hệ thống.
5. Chỉ xóa file trong các cache/temp path đã xác định.
6. Log đầy đủ thao tác quan trọng.
7. Thông báo rõ tác vụ cần reboot.
8. Remote catalog lỗi không được làm mất local catalog.
9. Một package lỗi không được làm sập toàn bộ queue.
10. Trạng thái Main Process và Renderer phải được đồng bộ.

---

## 22. Roadmap

### Phase 1 — Foundation

- Electron + Next.js.
- Preload + IPC.
- Static export.
- Tailwind + shadcn/ui.
- Portable build đầu tiên.

### Phase 2 — Package Manager

- Winget integration.
- Chocolatey integration.
- `spawn()` + stdout/stderr streaming.
- Installation queue.
- Progress tracking.
- Error handling.

### Phase 3 — Catalog

- `catalog.json`.
- Local cache.
- GitHub sync.
- Version checking.
- Catalog validation.

### Phase 4 — UI/UX

- Application cards.
- Category navigation.
- Search/filter.
- Presets.
- Theme switcher.
- Terminal log.
- Installation dashboard.

### Phase 5 — Windows Tweaks

- Registry tweaks.
- PowerShell tweaks.
- Power plans.
- WSL2 / Hyper-V / VMP.
- Reboot detection.

### Phase 6 — Optimization & Release

- Auto-clean.
- Performance optimization.
- Security review.
- Packaging optimization.
- Portable `.exe` release.
- Documentation.

---

## 23. Definition of Done

- [ ] App chạy dạng Portable `.exe`.
- [ ] App yêu cầu Administrator bằng UAC.
- [ ] Renderer giao tiếp với Main bằng secure IPC.
- [ ] Winget installation hoạt động.
- [ ] Chocolatey fallback hoạt động.
- [ ] Real-time logs hoạt động.
- [ ] Installation queue hoạt động.
- [ ] Progress tracking hoạt động.
- [ ] Local catalog hoạt động offline.
- [ ] Remote catalog sync hoạt động.
- [ ] Preset profiles hoạt động.
- [ ] Windows Tweaks hoạt động và có thông báo rủi ro phù hợp.
- [ ] Auto-clean hoạt động.
- [ ] Light/Dark/System theme hoạt động.
- [ ] UI không bị block khi cài đặt.
- [ ] Package lỗi không làm hỏng toàn bộ queue.
- [ ] Portable build chạy được trên máy Windows sạch.

---

## 24. Kết luận

**Windows Quick Setup Tool (AIO-Tool)** là một công cụ hậu cài đặt Windows theo mô hình **portable, automation-first và catalog-driven**.

Kiến trúc cốt lõi:

```text
UI
 ↓
IPC
 ↓
System Automation
 ↓
Winget / Chocolatey / PowerShell / Registry
```

Mô hình **Decoupled App Catalog** cho phép cập nhật danh mục phần mềm độc lập với executable.

Mục tiêu trải nghiệm cuối cùng:

> **Download → Run as Administrator → Chọn preset hoặc phần mềm → Install → Finish**

Công cụ hướng tới trải nghiệm nhanh, trực quan, an toàn và phù hợp cho cả kỹ thuật viên lẫn người dùng Windows thông thường.
