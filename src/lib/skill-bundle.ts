export function generateMcpConfig(origin: string, secret?: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const endpoint = secret ? `${cleanOrigin}/mcp/${secret}` : `${cleanOrigin}/mcp`;
  return JSON.stringify(
    {
      mcpServers: {
        uspeak: {
          type: 'http',
          url: endpoint
        }
      }
    },
    null,
    2
  );
}

export const USPEAK_SKILL_MARKDOWN = `---
name: uspeak-creator
description: Tạo bài học song ngữ EN-VI, tách cụm từ IPA và sơ đồ infographic trực tiếp vào uSpeak qua MCP.
---

# uSpeak Lesson Creator

1. Gọi \`get_lesson_spec\` để lấy schema, danh sách topic và cấu trúc diagram.
   (Tuỳ chọn: gọi \`list_topics\` / \`upsert_topic\` / \`delete_topic\` để quản lý chủ đề, hoặc \`get_saved_vocabulary\` để tạo bài ôn tập từ các từ đã lưu.)
2. Chuyển chủ đề / bài viết / transcript thành 4-12 câu văn nói tự nhiên:
   - \`en\`: câu tiếng Anh ngắn gọn, tự nhiên.
   - \`vi\`: bản dịch tiếng Việt mượt mà theo ngữ cảnh.
   - \`tokens\`: tách thành cụm từ/collocations có nghĩa (\`"focused on"\`, \`"building myself"\`), kèm \`ipa\`, \`pos\`, \`meaning\`.
   - \`media\`: gắn \`diagram\` (\`steps\`, \`mindmap\`, \`compare\`, \`cycle\`) cho câu mang ý chính; đặt \`media: null\` cho câu hội thoại thuần để giao diện tự thu gọn về 0px.
3. Gọi \`validate_lesson\` kiểm tra lỗi -> gọi \`create_lesson\` (hoặc \`batch_create_lessons\`) để lưu.`;
