# Windows Quick Setup Tool

Ứng dụng desktop Windows để chuẩn bị phần mềm và cấu hình hệ thống sau khi cài Windows. Giao diện dùng Next.js static export; desktop shell và các thao tác hệ thống chạy bằng Tauri 2 và Rust.

## Tính năng

- Cài phần mềm qua WinGet, có Chocolatey làm nguồn dự phòng.
- Catalog cục bộ với danh mục, presets và Windows tweaks.
- Tinh chỉnh Windows, cấu hình DNS, gỡ phần mềm và dọn cache.
- Hàng đợi cài đặt, log và trạng thái package trong giao diện.
- Giao diện sáng/tối và tìm kiếm theo tên, danh mục, mô tả.

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Giao diện | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Trạng thái | Zustand |
| Desktop | Tauri 2 |
| Tác vụ Windows | Rust gọi PowerShell, WinGet và Chocolatey |
| Đóng gói | Tauri NSIS setup executable |

## Chạy phát triển

Cài Node.js, Rust toolchain và Visual Studio Build Tools với workload C++ cùng Windows SDK. Trên Windows cần WebView2 Runtime.

```powershell
npm ci
npm run dev
```

## Build

```powershell
npm run build
```

Next.js xuất giao diện vào `out/`; Tauri build backend Rust và đóng gói ứng dụng vào `src-tauri/target/release/bundle/`.

## Sơ đồ thư mục

```text
app/
├── components/       # Màn hình và component React
├── lib/              # Cầu nối invoke/event cho Tauri
├── stores/           # Zustand state
├── types/            # Hợp đồng dữ liệu giao diện
├── page.tsx          # Dashboard chính
└── globals.css       # Design tokens và style toàn cục
catalog/
└── catalog.local.json
src-tauri/
├── capabilities/     # Quyền của cửa sổ Tauri
├── src/              # Rust commands và entry point
├── windows/          # Windows UAC manifest
└── tauri.conf.json   # Cửa sổ, build và bundle config
```

## Luồng gọi hệ thống

```text
Next.js component
  → app/lib/tauri-bridge.ts
  → Tauri invoke / event
  → src-tauri/src/lib.rs
  → PowerShell, WinGet, Chocolatey hoặc Windows API
```

Lệnh Tauri được khai báo tập trung trong `src-tauri/src/lib.rs`; API frontend được giữ trong `app/types/aio.ts`.
