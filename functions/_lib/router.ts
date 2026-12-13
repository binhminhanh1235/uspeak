import {
  batchCreateLessonsInStore,
  checkSecretAuthorized,
  createOrUpdateLessonInStore,
  deleteLessonFromStore,
  deleteTopicFromStore,
  getAllLessonsFromStore,
  getAllLessonsWithTombstonesFromStore,
  getLessonByIdFromStore,
  getLessonIndexFromStore,
  getMediaFromStore,
  getStudyStateFromStore,
  getTopicsSummary,
  resolveEnvConfig,
  saveMediaToStore,
  saveStudyStateToStore,
  upsertTopicInStore
} from './store';
import { getLessonSpec } from '../../shared/starter-lessons';
import { isCardDue, sortVocabBySrs } from '../../shared/srs';
import { validateLesson } from '../../shared/validator';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version, Last-Event-ID, X-MCP-Secret, X-Admin-Secret, X-Gist-Token, X-Gist-Id',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, MCP-Protocol-Version'
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

export function corsOptionsResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS
  });
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function parseJsonBody(request: Request): Promise<{ ok: true; data: any } | { ok: false }> {
  try {
    const data = await request.json();
    if (!data || typeof data !== 'object') return { ok: false };
    return { ok: true, data };
  } catch {
    return { ok: false };
  }
}

// ---------------------------------------------------------------------------
// MCP JSON-RPC 2.0 Zero-Dependency Server (13 Tools)
// ---------------------------------------------------------------------------
export const MCP_TOOLS_MANIFEST = [
  {
    name: 'get_lesson_spec',
    description:
      'Trả về đặc tả cấu trúc bài học uSpeak, các loại diagram (steps/mindmap/compare/cycle), quy tắc tách cụm từ IPA và 1 bài mẫu. Agent nên gọi trước khi tạo bài.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'validate_lesson',
    description: 'Kiểm tra lesson JSON (errors & warnings) mà không ghi dữ liệu.',
    inputSchema: {
      type: 'object',
      properties: { lesson: { type: 'object', description: 'Lesson JSON object' } },
      required: ['lesson']
    }
  },
  {
    name: 'create_lesson',
    description: 'Validate và lưu một bài học mới vào uSpeak (hỗ trợ diagram/svg/image và collocation tokens).',
    inputSchema: {
      type: 'object',
      properties: { lesson: { type: 'object', description: 'Lesson JSON object' } },
      required: ['lesson']
    }
  },
  {
    name: 'batch_create_lessons',
    description: 'Tạo hoặc cập nhật hàng loạt nhiều bài học cùng lúc.',
    inputSchema: {
      type: 'object',
      properties: {
        lessons: {
          type: 'array',
          items: { type: 'object' },
          description: 'Danh sách các Lesson JSON object'
        }
      },
      required: ['lessons']
    }
  },
  {
    name: 'update_lesson',
    description: 'Cập nhật bài học hiện có theo id, tự động tăng version.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Slug id của bài học' },
        lesson: { type: 'object', description: 'Nội dung bài học mới' }
      },
      required: ['id', 'lesson']
    }
  },
  {
    name: 'get_lesson',
    description: 'Đọc chi tiết một bài học theo id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Slug id của bài học' } },
      required: ['id']
    }
  },
  {
    name: 'list_lessons',
    description: 'Lọc danh sách bài học theo topic, tag, level hoặc hasMedia.',
    inputSchema: {
      type: 'object',
      properties: {
        topic: { type: 'string' },
        tag: { type: 'string' },
        level: { type: 'string' },
        hasMedia: { type: 'boolean' }
      }
    }
  },
  {
    name: 'delete_lesson',
    description: 'Xoá một bài học theo id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Slug id cần xoá' } },
      required: ['id']
    }
  },
  {
    name: 'list_topics',
    description: 'Danh sách các chủ đề hiện có (bao gồm chủ đề tuỳ chỉnh) và số lượng bài học mỗi chủ đề.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'upsert_topic',
    description: 'Tạo chủ đề tuỳ chỉnh mới hoặc cập nhật tên/emoji/mô tả của chủ đề hiện có (bao gồm cả chủ đề gốc).',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'Optional kebab-case slug (tự tạo từ title nếu bỏ trống)' },
        title: { type: 'string', description: 'Tên hiển thị của chủ đề' },
        emoji: { type: 'string', description: 'Emoji đại diện (vd: 🎯)' },
        description: { type: 'string', description: 'Mô tả ngắn cho chủ đề' }
      },
      required: ['title']
    }
  },
  {
    name: 'delete_topic',
    description: 'Xoá một chủ đề tuỳ chỉnh (không xoá được 6 chủ đề gốc) và tự động chuyển các bài học sang chủ đề thay thế.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'Slug chủ đề tuỳ chỉnh cần xoá' },
        reassignTo: { type: 'string', description: 'Slug chủ đề nhận bài học (mặc định: "daily")' }
      },
      required: ['slug']
    }
  },
  {
    name: 'upload_media',
    description: 'Lưu ảnh base64 hoặc SVG sạch lên storage và trả về URL /api/media/{id} để gắn vào câu.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Optional slug id cho media' },
        mimeType: { type: 'string', description: 'image/png, image/jpeg, image/webp, hoặc image/svg+xml' },
        dataBase64: { type: 'string', description: 'Chuỗi base64 của ảnh' },
        svg: { type: 'string', description: 'Mã SVG thô (sẽ được sanitize)' }
      },
      required: ['mimeType']
    }
  },
  {
    name: 'get_saved_vocabulary',
    description:
      'Lấy danh sách từ vựng & ghi chú mà người dùng đã lưu trên uSpeak (sắp xếp theo ưu tiên SM-2: từ sắp quên/đến hạn lên đầu) để AI agent tạo bài ôn tập cá nhân hoá.',
    inputSchema: {
      type: 'object',
      properties: {
        onlyUnmastered: { type: 'boolean', description: 'Chỉ lấy từ chưa thuộc' },
        onlyDue: { type: 'boolean', description: 'Chỉ lấy các từ đã đến hạn ôn tập SM-2' }
      }
    }
  }
];

async function executeMcpTool(name: string, args: any = {}, context: any = {}) {
  switch (name) {
    case 'get_lesson_spec':
      return { data: getLessonSpec() };
    case 'validate_lesson': {
      const all = await getAllLessonsFromStore(context);
      const existingIds = new Set(all.map((l) => l.id));
      const res = validateLesson(args.lesson, existingIds, false);
      return { isError: !res.valid, data: res };
    }
    case 'create_lesson': {
      const res = await createOrUpdateLessonInStore(args.lesson, false, context);
      return { isError: !res.ok, data: res };
    }
    case 'batch_create_lessons': {
      const res = await batchCreateLessonsInStore(args.lessons, context);
      return { isError: !res.ok, data: res };
    }
    case 'update_lesson': {
      const targetId = args.id || args.lesson?.id;
      const payload = { ...(args.lesson || {}), id: targetId };
      const res = await createOrUpdateLessonInStore(payload, true, context);
      return { isError: !res.ok, data: res };
    }
    case 'get_lesson': {
      const lesson = await getLessonByIdFromStore(args.id, context);
      if (!lesson) return { isError: true, data: { error: `Không tìm thấy bài học "${args.id}"` } };
      return { data: { lesson } };
    }
    case 'list_lessons': {
      const lessons = await getLessonIndexFromStore(args, context);
      return { data: { count: lessons.length, lessons } };
    }
    case 'delete_lesson': {
      const res = await deleteLessonFromStore(args.id, context);
      return { isError: !res.ok, data: res };
    }
    case 'list_topics': {
      const topics = await getTopicsSummary(context);
      return { data: { topics } };
    }
    case 'upsert_topic': {
      const res = await upsertTopicInStore(args, context);
      return { isError: !res.ok, data: res };
    }
    case 'delete_topic': {
      const res = await deleteTopicFromStore(args.slug, args.reassignTo, context);
      return { isError: !res.ok, data: res };
    }
    case 'upload_media': {
      const res = await saveMediaToStore(args, context);
      return { isError: !res.ok, data: res };
    }
    case 'get_saved_vocabulary': {
      const state = await getStudyStateFromStore(context);
      let vocab = sortVocabBySrs(state.vocab);
      const dueCount = vocab.filter((v) => isCardDue(v)).length;
      if (args.onlyUnmastered) vocab = vocab.filter((v) => !v.mastered);
      if (args.onlyDue) vocab = vocab.filter((v) => isCardDue(v));
      return {
        data: {
          count: vocab.length,
          dueCount,
          savedLessonIds: state.savedLessonIds,
          vocab,
          notesByLesson: state.notesByLesson
        }
      };
    }
    default:
      return { isError: true, data: { error: `Unknown MCP tool: ${name}` } };
  }
}

export async function handleMcpRequest(
  request: Request,
  context: any = {},
  routeSecret = ''
): Promise<Response> {
  if (request.method === 'OPTIONS') return corsOptionsResponse();

  if (!checkSecretAuthorized({ ...context, request }, routeSecret)) {
    return jsonResponse({ error: 'Unauthorized MCP secret' }, 401);
  }

  if (request.method === 'GET') {
    const accept = (request.headers.get('accept') || '').toLowerCase();
    if (accept.includes('text/event-stream')) {
      return new Response('Method Not Allowed: SSE stream not offered on stateless MCP endpoint', {
        status: 405,
        headers: { Allow: 'POST, OPTIONS', ...CORS_HEADERS }
      });
    }
    return jsonResponse({
      name: 'uspeak-mcp',
      version: '1.0.0',
      transport: 'HTTP JSON-RPC 2.0 (Stateless)',
      tools: MCP_TOOLS_MANIFEST.map((t) => t.name)
    });
  }

  if (request.method === 'DELETE') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET, POST, DELETE, OPTIONS', ...CORS_HEADERS }
    });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }

  const SUPPORTED_PROTOCOL_VERSIONS = new Set(['2024-11-05', '2025-03-26', '2025-06-18']);

  async function processSingleRpc(msg: any): Promise<{ status: number; payload: any | null }> {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      return {
        status: 400,
        payload: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }
      };
    }

    const { id, method, params } = msg;

    if (typeof method === 'string' && method.startsWith('notifications/')) {
      return { status: 204, payload: null };
    }

    switch (method) {
      case 'initialize': {
        const clientVer = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '';
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(clientVer) ? clientVer : '2024-11-05';
        return {
          status: 200,
          payload: {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion,
              capabilities: { tools: {} },
              serverInfo: { name: 'uspeak-mcp', version: '1.0.0' }
            }
          }
        };
      }
      case 'ping':
        return { status: 200, payload: { jsonrpc: '2.0', id, result: {} } };
      case 'tools/list':
        return { status: 200, payload: { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS_MANIFEST } } };
      case 'tools/call': {
        const toolName = params?.name;
        if (typeof toolName !== 'string' || !toolName.trim()) {
          return {
            status: 400,
            payload: { jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: 'Invalid params: missing tool name' } }
          };
        }
        const toolArgs = params?.arguments || {};
        const { isError, data } = await executeMcpTool(toolName, toolArgs, { ...context, request });
        return {
          status: 200,
          payload: {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
              isError: Boolean(isError)
            }
          }
        };
      }
      default:
        return {
          status: 200,
          payload: {
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32601, message: `Method not found: ${method}` }
          }
        };
    }
  }

  try {
    if (Array.isArray(body)) {
      if (body.length === 0) {
        return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }, 400);
      }
      const results = await Promise.all(body.map((item) => processSingleRpc(item)));
      const payloads = results.map((r) => r.payload).filter((p) => p !== null);
      if (payloads.length === 0) {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      return jsonResponse(payloads, 200);
    }

    const single = await processSingleRpc(body);
    if (single.payload === null) {
      return new Response(null, { status: single.status, headers: CORS_HEADERS });
    }
    return jsonResponse(single.payload, single.status);
  } catch (err: any) {
    return jsonResponse(
      { jsonrpc: '2.0', id: null, error: { code: -32603, message: err?.message || 'Internal error' } },
      500
    );
  }
}

// ---------------------------------------------------------------------------
// REST API Router (/api/*)
// ---------------------------------------------------------------------------
export async function handleApiRequest(request: Request, context: any = {}): Promise<Response> {
  if (request.method === 'OPTIONS') return corsOptionsResponse();

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const ctx = { ...context, request };

  if (pathname === '/api/health' && method === 'GET') {
    const cfg = resolveEnvConfig(ctx);
    return jsonResponse({
      ok: true,
      app: 'uspeak',
      mcpProtected: Boolean(cfg.mcpSecret),
      hasGistSync: cfg.hasGist,
      timestamp: new Date().toISOString()
    });
  }

  if (pathname === '/api/topics') {
    if (method === 'GET') {
      const topics = await getTopicsSummary(ctx);
      return jsonResponse({ topics });
    }
    if (method === 'POST') {
      if (!checkSecretAuthorized(ctx)) return jsonResponse({ error: 'Unauthorized' }, 401);
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: 'Invalid JSON body' }, 400);
      const res = await upsertTopicInStore(parsed.data?.topic || parsed.data, ctx);
      return jsonResponse(res, res.ok ? 201 : 400);
    }
  }

  if (pathname.startsWith('/api/topics/')) {
    const slug = decodeURIComponent(pathname.slice('/api/topics/'.length));
    if (method === 'PUT') {
      if (!checkSecretAuthorized(ctx)) return jsonResponse({ error: 'Unauthorized' }, 401);
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: 'Invalid JSON body' }, 400);
      const res = await upsertTopicInStore({ ...(parsed.data?.topic || parsed.data), slug }, ctx);
      return jsonResponse(res, res.ok ? 200 : 400);
    }
    if (method === 'DELETE') {
      if (!checkSecretAuthorized(ctx)) return jsonResponse({ error: 'Unauthorized' }, 401);
      let reassignTo = url.searchParams.get('reassignTo') || undefined;
      if (!reassignTo) {
        try {
          const body: any = await request.json();
          if (body?.reassignTo) reassignTo = String(body.reassignTo);
        } catch {}
      }
      const res = await deleteTopicFromStore(slug, reassignTo, ctx);
      return jsonResponse(res, res.ok ? 200 : 400);
    }
  }

  if (pathname === '/api/lessons') {
    if (method === 'GET') {
      const full = url.searchParams.get('full') === '1';
      if (full) {
        const { lessons, deletedLessonIds } = await getAllLessonsWithTombstonesFromStore(ctx);
        return jsonResponse({ count: lessons.length, lessons, deletedLessonIds });
      }
      const topic = url.searchParams.get('topic') || undefined;
      const tag = url.searchParams.get('tag') || undefined;
      const level = url.searchParams.get('level') || undefined;
      const hasMediaParam = url.searchParams.get('hasMedia');
      const hasMedia = hasMediaParam === null ? undefined : hasMediaParam === 'true';
      const lessons = await getLessonIndexFromStore({ topic, tag, level, hasMedia }, ctx);
      return jsonResponse({ count: lessons.length, lessons });
    }

    if (method === 'POST') {
      if (!checkSecretAuthorized(ctx)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: 'Invalid JSON body' }, 400);
      const body = parsed.data;
      if (Array.isArray(body?.lessons)) {
        const res = await batchCreateLessonsInStore(body.lessons, ctx);
        return jsonResponse(res, res.ok ? 200 : 400);
      }
      const res = await createOrUpdateLessonInStore(body?.lesson || body, false, ctx);
      return jsonResponse(res, res.ok ? 201 : 400);
    }
  }

  if (pathname.startsWith('/api/lessons/')) {
    const id = decodeURIComponent(pathname.slice('/api/lessons/'.length));
    if (method === 'GET') {
      const lesson = await getLessonByIdFromStore(id, ctx);
      if (!lesson) return jsonResponse({ error: 'Lesson not found' }, 404);
      return jsonResponse({ lesson });
    }
    if (method === 'PUT') {
      if (!checkSecretAuthorized(ctx)) return jsonResponse({ error: 'Unauthorized' }, 401);
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: 'Invalid JSON body' }, 400);
      const payload = { ...(parsed.data?.lesson || parsed.data), id };
      const res = await createOrUpdateLessonInStore(payload, true, ctx);
      return jsonResponse(res, res.ok ? 200 : 400);
    }
    if (method === 'DELETE') {
      if (!checkSecretAuthorized(ctx)) return jsonResponse({ error: 'Unauthorized' }, 401);
      const res = await deleteLessonFromStore(id, ctx);
      return jsonResponse(res, res.ok ? 200 : 404);
    }
  }

  if (pathname === '/api/media' && method === 'POST') {
    if (!checkSecretAuthorized(ctx)) return jsonResponse({ error: 'Unauthorized' }, 401);
    const parsed = await parseJsonBody(request);
    if (!parsed.ok) return jsonResponse({ error: 'Invalid JSON body' }, 400);
    const res = await saveMediaToStore(parsed.data, ctx);
    return jsonResponse(res, res.ok ? 201 : 400);
  }

  if (pathname.startsWith('/api/media/')) {
    const id = decodeURIComponent(pathname.slice('/api/media/'.length));
    if (method === 'GET') {
      const media = await getMediaFromStore(id, ctx);
      if (!media) return jsonResponse({ error: 'Media not found' }, 404);
      if (media.svg) {
        return new Response(media.svg, {
          status: 200,
          headers: {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
            ...CORS_HEADERS
          }
        });
      }
      const bytes = base64ToUint8Array(media.dataBase64 || '');
      return new Response(bytes.buffer as ArrayBuffer, {
        status: 200,
        headers: {
          'Content-Type': media.mimeType || 'image/png',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
          ...CORS_HEADERS
        }
      });
    }
  }

  if (pathname === '/api/study-state') {
    if (method === 'GET') {
      const state = await getStudyStateFromStore(ctx);
      return jsonResponse({ state });
    }
    if (method === 'PUT') {
      if (!checkSecretAuthorized(ctx)) return jsonResponse({ error: 'Unauthorized' }, 401);
      const parsed = await parseJsonBody(request);
      if (!parsed.ok) return jsonResponse({ error: 'Invalid JSON body' }, 400);
      const res = await saveStudyStateToStore(parsed.data?.state || parsed.data, ctx);
      return jsonResponse(res, res.ok ? 200 : 409);
    }
  }

  return jsonResponse({ error: 'Not Found', path: pathname }, 404);
}
