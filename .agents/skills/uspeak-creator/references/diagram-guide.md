# Diagram Guide for uSpeak

Dùng `media: { type: "diagram", caption: "...", diagram: { title, subtitle, layout, highlightIndex, nodes } }` để app tự render infographic đồng bộ 6 theme (không bao giờ chết link ảnh).

## 4 Layouts chuẩn
1. `steps`: Quy trình 2–5 bước tuần tự (`Self-Reflection` → `Focus & Discipline` → `Personal Growth`).
2. `mindmap`: `nodes[0]` là ý trung tâm, `nodes[1..N]` là các nhánh xung quanh.
3. `compare`: Chia 2 cột đối chiếu (`column: "left"` vs `column: "right"`).
4. `cycle`: Vòng lặp 3–4 bước lặp lại liên tục.

## Inline SVG (tuỳ chọn)
Nếu dùng `media: { type: "svg", svg: "<svg ...>...</svg>" }`, tuyệt đối không chứa `<script>`, `on*=` hoặc `javascript:`.
