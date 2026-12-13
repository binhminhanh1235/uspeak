---
name: uspeak-creator
description: Tạo bài học song ngữ EN-VI, tách cụm từ IPA và sơ đồ infographic trực tiếp vào uSpeak qua MCP. Dùng khi người dùng yêu cầu tạo bài học, chuyển bài viết/video/từ vựng thành bài luyện nghe shadowing trên uSpeak.
---

# uSpeak Lesson Creator

Biến mọi chủ đề, bài viết, transcript hoặc danh sách từ vựng thành bài học song ngữ chuẩn trên uSpeak và lưu trực tiếp qua MCP.

## Quy trình thực hiện (Workflow)

1. **Lấy đặc tả & ngữ cảnh**:
   - Gọi `get_lesson_spec` để nắm schema, 6 topic cốt lõi (`ted`, `mindset`, `tech`, `daily`, `business`, `travel`) và 4 kiểu diagram.
   - *(Nếu tạo bài ôn tập cá nhân hoá)*: Gọi `get_saved_vocabulary` để lấy các từ người dùng đã lưu và chưa thuộc.
2. **Soạn nội dung song ngữ tự nhiên**:
   - Chia thành **4–12 câu** văn nói ngắn gọn, tự nhiên (`en`), đi kèm bản dịch tiếng Việt mượt mà theo ngữ cảnh (`vi`).
   - Chọn `id` dạng kebab-case duy nhất (vd: `ted-atomic-habits-01`).
3. **Tách cụm từ & IPA (`tokens`)**:
   - Ưu tiên tách theo **collocations / phrasal verbs** có nghĩa (vd: `"focused on"`, `"building myself"`) thay vì tách rời từng từ đơn. Xem chi tiết tại `references/tokenization-rules.md` nếu cần.
   - Mỗi token gồm `text`, `meaning` (nghĩa tiếng Việt theo ngữ cảnh), `ipa`, `pos`.
4. **Thiết kế Media động (`media`)**:
   - Gắn `media: { type: "diagram", diagram: { ... } }` (`steps`, `mindmap`, `compare`, `cycle`) cho 1–3 câu mang khái niệm cốt lõi. Xem mẫu tại `references/diagram-guide.md`.
   - Đặt `media: null` cho các câu hội thoại thuần để khu vực Media tự thu gọn về `0px`.
5. **Validate & Lưu**:
   - Gọi `validate_lesson` -> sửa nếu có `errors` -> gọi `create_lesson` (hoặc `batch_create_lessons` nếu tạo nhiều bài).
