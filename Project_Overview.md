# Project Overview

## Kiến trúc

```mermaid
flowchart LR
  User[Người dùng] --> UI[Next.js / React UI]
  UI --> Bridge[TypeScript Tauri bridge]
  Bridge --> Invoke[Tauri invoke và events]
  Invoke --> Rust[Rust commands]
  Rust --> Catalog[Catalog JSON]
  Rust --> Windows[PowerShell / WinGet / Chocolatey / Windows]
  Windows --> Events[Log và tiến độ]
  Events --> UI
```

Next.js chạy ở chế độ static export để Tauri nạp thư mục `out/`. `app/lib/tauri-bridge.ts` ánh xạ hợp đồng trong `app/types/aio.ts` sang Rust commands. Các lệnh hệ thống nằm trong `src-tauri/src/lib.rs`.

## Các nhóm chức năng

- Catalog và đồng bộ catalog: đọc bản đóng gói, có thể cache bản remote trong app data.
- Cài phần mềm: WinGet ưu tiên, Chocolatey dự phòng; hàng đợi gửi log, tiến độ và tổng kết qua Tauri events.
- Windows tweaks: lấy lệnh từ catalog và chạy bằng PowerShell.
- Network: đọc adapter, đổi/reset DNS, renew IP, flush cache, reset Winsock và ping.
- Maintenance: liệt kê/gỡ phần mềm, dọn temp/cache, Windows Disk Cleanup và System Restore.

## Build và quyền

- `npm run dev` chạy Tauri cùng Next dev server.
- `npm run build` static-export giao diện và tạo NSIS setup executable.
- Windows manifest yêu cầu UAC administrator khi chạy ứng dụng.
- Build Windows cần Rust, WebView2, MSVC C++ Build Tools và Windows SDK.
