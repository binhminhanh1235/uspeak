# uSpeak — Bilingual Listening & Shadowing PWA

Ứng dụng học song ngữ EN–VI và luyện **Shadowing** tối ưu cho di động, kế thừa kiến trúc offline-first, nhạc nền WebAudio Ducking và hệ sinh thái **MCP + Agent Skills** từ SpeakStack.

## Điểm nổi bật
- **Zero-Config Instant-Start**: Mở app vào thẳng bài học ngay, không màn hình đăng nhập hay cấu hình rườm rà.
- **Dynamic Height Media + Pinch-to-Zoom**: Hiển thị Infographic (`steps`, `mindmap`, `compare`, `cycle`), SVG hoặc ảnh; tự thu gọn `0px` khi câu không có media; chạm để phóng to toàn màn hình.
- **Tap & Hold Lookup (~300ms)**: Nhấn giữ từ/cụm từ để tự động tạm dừng, xem IPA + nghĩa ngữ cảnh, nghe phát âm, lưu vào Sổ từ vựng và tự động chạy tiếp khi đóng.
- **Smart Shadowing (`🎤`) & Nhạc nền Ducking (`🎵`)**: Tự nghỉ khoảng gap để nhại theo (kèm tuỳ chọn thu âm thử), nhạc nền `exodus.mp3` tự giảm âm lượng khi TTS đọc.
- **6 Theme WCAG AA/AAA**: Midnight Emerald, Nordic Slate, Warm Espresso, Paper Sepia, Crisp Daylight, Matcha Mist (đổi ngẫu nhiên không trùng lặp & tự lưu).
- **Sổ Từ vựng, Flashcard & Ghi chú**: Drawer vuốt từ cạnh phải, ôn nhanh Flashcard, ghi chú tự động lưu.

## Chạy cục bộ
```bash
npm install
npm run dev       # http://localhost:5173 (kèm /api/* và /mcp)
npm run verify    # Typecheck + Unit/MCP Tests + Vite Build
```

## Kết nối AI Agent (MCP + Skills)
- **MCP Endpoint**: `<origin>/mcp` (HTTP JSON-RPC 2.0 với 11 tools: `get_lesson_spec`, `validate_lesson`, `create_lesson`, `batch_create_lessons`, `update_lesson`, `get_lesson`, `list_lessons`, `delete_lesson`, `list_topics`, `upload_media`, `get_saved_vocabulary`).
- **Agent Skill**: [`.agents/skills/uspeak-creator/SKILL.md`](.agents/skills/uspeak-creator/SKILL.md).
- Có sẵn trang **🤖 AI / MCP** (bấm nút `←` ở góc trên trái) để copy nhanh cấu hình chỉ với 1 chạm.

## Deploy lên EdgeOne Pages
1. Kết nối repo GitHub `binhminhanh1235/uspeak` trên EdgeOne Pages Dashboard (Build command: `npm run build`, Output: `dist`).
2. Zero-Config: `@edgeone/pages-blob` tự động lưu dữ liệu bền vững. *(Tuỳ chọn: thêm `MCP_SECRET` để bảo vệ endpoint MCP hoặc `GITHUB_TOKEN` + `GIST_ID` để đồng bộ dự phòng qua Gist).*
