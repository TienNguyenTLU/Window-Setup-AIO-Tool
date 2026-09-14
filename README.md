# Windows Quick Setup Tool (AIO-Tool)

<div align="center">

![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-0078D4?logo=windows&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-44.x-47848F?logo=electron&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16.x%20(Static%20Export)-black?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.x-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-38B2AC?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

**🚀 Ứng dụng All-in-One (AIO) dạng Portable giúp kỹ thuật viên và người dùng tự động hóa thiết lập máy tính Windows sau khi cài lại hệ điều hành.**

[Tính năng](#-tính-năng-nổi-bật) • [Công nghệ](#-công-nghệ-sử-dụng) • [Hướng dẫn cài đặt](#-hướng-dẫn-cài-đặt--phát-triển) • [Đóng gói Portable](#-đóng-gói-ứng-dụng-portable) • [Cấu trúc dự án](#-cấu-trúc-thư-mục)

</div>

---

## 🌟 Tính Năng Nổi Bật

### 1. 📦 Cài Đặt Phần Mềm Đa Nguồn (Multi-Source Package Installation)
- **Hỗ trợ kép WinGet & Chocolatey**: Tự động ưu tiên nguồn cài đặt tốt nhất (Primary: WinGet, Fallback: Chocolatey).
- **Tự động Bootstrap Package Manager**: Nếu máy tính mới cài lại Windows chưa có sẵn WinGet hoặc Chocolatey, ứng dụng sẽ **tự động tải và cài đặt ngầm** trước khi tiến hành cài phần mềm.
- **Phát hiện phần mềm đã có**: Quét nhanh hệ thống để phát hiện các phần mềm đã cài đặt sẵn (`winget list`), gắn huy hiệu "Đã cài đặt" và tự động bỏ qua trong hàng đợi cài đặt để tránh ghi đè hoặc xung đột.
- **Danh mục ứng dụng phong phú**:
  - 🤖 **AI & Machine Learning**: Ollama, LM Studio, Cursor AI, Windsurf AI, Claude Desktop, ChatGPT, Jan AI, Chatbox, Cherry Studio, GPT4All, NVIDIA CUDA Toolkit, Anaconda, Miniconda, JupyterLab, Upscayl, Pinokio.
  - 🌐 **Trình duyệt (Browsers)**: Google Chrome, Mozilla Firefox, Microsoft Edge, Brave, Opera, Opera GX, Vivaldi, Tor Browser.
  - 💻 **Lập trình & IDEs**: VS Code, Visual Studio 2022 Community, IntelliJ IDEA, PyCharm, WebStorm, Android Studio, DBeaver, Postman, Docker Desktop, Git, Node.js LTS, Python, Go, Rust, Neovim.
  - 🎮 **Gaming & Giải trí**: Steam, Epic Games Launcher, Playnite, Discord, VLC Media Player, Spotify, OBS Studio.
  - 💬 **Liên lạc (Communication)**: Telegram Desktop, Zalo, Microsoft Teams, Zoom, Skype.
  - 🛠️ **Tiện ích & Hệ thống**: WinRAR, 7-Zip, PeaZip, TeamViewer, AnyDesk, UniKey, Rufus, Everything.
  - 📄 **Văn phòng**: LibreOffice, Notion, Figma, Blender, Unity, Adobe Acrobat Reader, Obsidian.
  - ⚙️ **Runtimes cốt lõi**: Visual C++ Redistributables All-in-One (2005 - 2022), DirectX End-User Runtimes, .NET Desktop Runtime 8, Eclipse Temurin JDK 21.

### 2. 🎨 Hệ Thống Biểu Tượng Đa Nguồn (Multi-Source Icon Cascade)
Tự động tìm kiếm và hiển thị logo thương hiệu chính hãng với cơ chế Swap thông minh khi gặp lỗi:
1. **Simple Icons CDN**: Vector SVG chính thức từ `https://cdn.simpleicons.org/{slug}`.
2. **Devicon CDN**: Vector SVG dành riêng cho công nghệ lập trình & AI.
3. **VectorLogoZone**: Vector SVG chất lượng cao.
4. **Domain Favicon HD (128px)**: Lấy trực tiếp từ domain chính thức của ứng dụng qua Google Favicon Service.
5. **Custom Local SVG / Lucide Fallback**: Dự phòng an toàn tuyệt đối khi offline.

### 3. ⚡ Preset Profiles Thông Minh
Cài đặt trọn bộ môi trường chỉ với 1 click:
- **Full-Stack Web Dev**: VS Code, Git, Node.js, Python, Docker, DBeaver, Chrome, Postman, 7-Zip.
- **AI & Machine Learning PC**: Ollama, Cursor AI, Windsurf, LM Studio, NVIDIA CUDA, Miniconda, Claude, JupyterLab, Upscayl.
- **Gamer Essentials**: Steam, Epic Games, Playnite, Discord, OBS, VC++ Runtimes, DirectX, 7-Zip.
- **Văn Phòng & Kết Nối**: Chrome, Zalo, Teams, Telegram, WinRAR, UniKey, Acrobat Reader.

### 4. 🛠️ Tinh Chỉnh Windows (Windows Tweaks)
- Hiển thị phần mở rộng của file (`.exe`, `.txt`).
- Hiển thị tệp tin và thư mục ẩn.
- Khôi phục Menu chuột phải cổ điển (Classic Context Menu) của Windows 10 trên Windows 11.
- Tắt tính năng Hibernate để giải phóng dung lượng file `hiberfil.sys` trên ổ `C:`.
- Mở khóa sơ đồ nguồn điện hiệu năng cao **Ultimate Performance**.
- Kích hoạt **WSL2 & Virtual Machine Platform** cho Docker / Linux.

### 5. 🌐 Cấu Hình Mạng & DNS (Network & DNS Setup)
- **Cấu hình DNS nhanh**: Cloudflare (`1.1.1.1`), Google (`8.8.8.8`), AdGuard (Chặn quảng cáo & mã độc), Quad9 (`9.9.9.9`), OpenDNS và DNS Tự động (DHCP).
- **Kiểm tra Ping thời gian thực**: Đo độ trễ (latency ms) tới từng DNS Server để chọn máy chủ nhanh nhất.
- **Hỗ trợ Custom DNS**: Tùy chỉnh DNS Primary và Secondary theo ý muốn.
- **Bộ công cụ sửa lỗi mạng**:
  - Xóa bộ nhớ đệm DNS (`ipconfig /flushdns`).
  - Xin cấp lại địa chỉ IP (`ipconfig /renew`).
  - Khôi phục TCP/IP Stack & Winsock (`netsh winsock reset`).

### 6. 🗑️ Gỡ Cài Đặt Phần Mềm (Uninstall Manager)
- Quét toàn bộ danh sách phần mềm đã cài đặt trên máy qua WinGet.
- Bộ lọc tìm kiếm nhanh theo tên hoặc Package ID.
- Gỡ cài đặt yên lặng (`silent uninstall`) trực tiếp với hộp thoại xác nhận an toàn.

### 7. 🧹 Dọn Dẹp Hệ Thống & Khôi Phục (Cleaner & System Restore)
- **Dọn dẹp rác & bộ nhớ tạm**: Xóa an toàn thư mục tạm `%TEMP%`, `C:\Windows\Temp`, bộ nhớ đệm tải về WinGet, cache Chocolatey và làm sạch Thùng rác (Recycle Bin).
- **Windows Disk Cleanup (`cleanmgr.exe`)**: Khởi chạy nhanh công cụ dọn ổ đĩa sâu của Windows để dọn dẹp các bản cập nhật Windows Update cũ, `Windows.old`, DirectX shader cache,... (giải phóng từ vài GB đến hàng chục GB).
- **Tạo Điểm Khôi Phục Hệ Thống (System Restore Point)**: Tạo checkpoint bảo vệ hệ thống qua PowerShell trước khi cài đặt phần mềm hoặc tinh chỉnh, kèm nút mở nhanh `rstrui.exe` khi cần rollback.

### 8. 💻 Terminal Console Tích Hợp
- Trực quan hóa dòng lệnh với log thời gian thực.
- Thích ứng hoàn hảo với giao diện **Sáng (Light Mode)** và **Tối (Dark Mode)**.
- Cơ chế tạm dừng tự động cuộn thông minh khi lăn chuột lên xem log cũ kèm nút "Xuống cuối".
- Hỗ trợ sao chép toàn bộ log và chuyển đổi kích thước (176px, 256px, 384px).

---

## 🛠️ Công Nghệ Sử Dụng

| Thành phần | Công nghệ | Mô tả |
|---|---|---|
| **Desktop Shell** | Electron 44.x | Nền tảng desktop native đa tiến trình |
| **Frontend UI** | Next.js 16.x | Render giao diện với cơ chế Static Export (`output: 'export'`) |
| **Ngôn ngữ** | TypeScript 5.x | Type safety toàn diện cho cả Main & Renderer Process |
| **CSS & Styling** | Tailwind CSS v4 | Giao diện hiện đại, hỗ trợ class-based Dark/Light theme mượt mà |
| **Phông chữ** | Inter (Google Fonts) | Tối ưu hiển thị sắc nét tiếng Việt và ký tự hệ thống |
| **Icons** | Lucide React + Simple Icons CDN | Biểu tượng hiện đại kèm logo SVG chính hãng |
| **State Management** | Zustand | Quản lý trạng thái hàng đợi cài đặt, logs và theme |
| **OS Automation** | PowerShell & Node Child Process | Thực thi script hệ thống, registry tweaks và quản lý dịch vụ |
| **Package Managers** | WinGet CLI & Chocolatey | Nguồn cài đặt phần mềm an toàn, tự động |
| **Packaging** | electron-builder | Đóng gói bản Portable `.exe` x64 với UAC Administrator Manifest |

---

## 🚀 Hướng Dẫn Cài Đặt & Phát Triển

### Yêu Cầu Hệ Thống
- Hệ điều hành: **Windows 10 / 11** (64-bit).
- Môi trường: **Node.js 20+ LTS** và **npm**.
- Quyền: Administrator (để thực thi các tác vụ cài đặt phần mềm và Registry).

### Cài Đặt Dependencies
```powershell
git clone https://github.com/TienNguyenTLU/Window-Setup-AIO-Tool.git
cd Window-Setup-AIO-Tool
npm install
```

### Chạy Môi Trường Phát Triển (Dev Mode)
Chạy đồng thời Next.js dev server và Electron:
```powershell
npm run dev
```

### Kiểm Tra Lint & TypeScript
```powershell
npm run lint
npx tsc --noEmit
```

### Chạy Bản Production Thử Nghiệm
Biên dịch Static Export và chạy Electron trên dữ liệu thật:
```powershell
npm run build
npm run start:electron
```

---

## 📦 Đóng Gói Ứng Dụng Portable

Để đóng gói ứng dụng thành một file thực thi duy nhất **Portable `.exe`** không cần cài đặt:

```powershell
# Tạo bản thư mục win-unpacked để test nhanh:
npm run pack

# Đóng gói file Portable .exe hoàn chỉnh:
npm run dist
```

File thực thi đầu ra sẽ nằm tại thư mục:
`dist-release\win-unpacked\Windows Quick Setup Tool.exe`

---

## 📂 Cấu Trúc Thư Mục

```text
Windows-Setup-AIO/
├── app/                        # Next.js Renderer Process
│   ├── components/             # React UI Components
│   │   ├── app-card.tsx        # Thẻ hiển thị ứng dụng
│   │   ├── app-icon.tsx        # Bộ giải quyết icon đa nguồn (Multi-Source)
│   │   ├── category-sidebar.tsx# Thanh điều hướng phân cấp (Dropdown)
│   │   ├── desktop-cleaner-view.tsx # Module Dọn dẹp rác & Restore Point
│   │   ├── network-view.tsx    # Module Cấu hình Mạng & DNS
│   │   ├── preset-card.tsx     # Thẻ Presets cài nhanh
│   │   ├── progress-bar.tsx    # Thanh tiến trình cài đặt
│   │   ├── terminal-log.tsx    # Terminal Console thời gian thực
│   │   ├── tweaks-view.tsx     # Module Tinh chỉnh Windows
│   │   └── uninstall-view.tsx  # Module Gỡ cài đặt phần mềm
│   ├── stores/                 # Zustand Store (useAioStore)
│   ├── types/                  # TypeScript Types & Interfaces (aio.ts)
│   ├── globals.css             # Tailwind v4 theme styles
│   ├── layout.tsx              # Root layout & Inter font configuration
│   └── page.tsx                # Trang điều hướng chính
├── catalog/                    # Danh mục phần mềm & tweaks
│   └── catalog.local.json      # Offline catalog data
├── electron/                   # Electron Main Process & Native Services
│   ├── ipc/                    # IPC Main Handlers (Catalog, Installer, Network, Tweaks, Cleaner, Uninstaller)
│   ├── services/               # OS Services (PowerShell, WinGet, Chocolatey, Network, Cleaner, Cache)
│   ├── main.ts                 # Electron Entry Point & Custom Protocol
│   └── preload.ts              # Secure Preload contextBridge APIs
├── public/                     # Static Assets & Fallback Catalog
├── scripts/                    # Build scripts (build-electron.mjs)
├── electron-builder.yml        # Cấu hình đóng gói Portable x64
├── next.config.ts              # Cấu hình Next.js Static Export
├── package.json                # Scripts & Dependencies
└── tsconfig.json               # Cấu hình TypeScript
```

---

## 🔒 An Toàn & Bảo Mật
- **Không nhúng mã độc**: Mọi phần mềm đều được cài đặt trực tiếp từ kho chính thức của **Microsoft WinGet Community Repository** và **Chocolatey**.
- **Chế độ Sandbox & Secure IPC**: Renderer UI hoạt động ở chế độ tách biệt (`contextIsolation: true`, `nodeIntegration: false`) và chỉ giao tiếp với Main Process qua các API an toàn được định nghĩa trong `preload.ts`.
- **Điểm khôi phục (Restore Point)**: Hỗ trợ tạo bản lưu hệ thống trước khi thực hiện các thay đổi Registry hoặc cài đặt diện rộng.

---

## 📄 Bản Quyền (License)
Dự án được phân phối dưới giấy phép **MIT License**. Xem file [LICENSE](LICENSE) để biết thêm chi tiết.
