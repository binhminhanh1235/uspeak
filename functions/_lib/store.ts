import { getStore } from '@edgeone/pages-blob';
import {
  CORE_TOPICS,
  Lesson,
  LessonIndexEntry,
  StudyState,
  toLessonIndexEntry
} from '../../shared/schema';
import { STARTER_LESSONS } from '../../shared/starter-lessons';
import { sanitizeSvg, validateLesson } from '../../shared/validator';

export interface StoredMedia {
  id: string;
  mimeType: string;
  dataBase64?: string;
  svg?: string;
  createdAt: string;
}

const memoryLessons = new Map<string, Lesson>();
const memoryMedia = new Map<string, StoredMedia>();
let memoryStudyState: StudyState = {
  savedLessonIds: [],
  vocab: [],
  notesByLesson: {},
  updatedAt: new Date(0).toISOString()
};
let initialized = false;

function ensureMemorySeeded() {
  if (initialized) return;
  for (const lesson of STARTER_LESSONS) {
    memoryLessons.set(lesson.id, lesson);
  }
  initialized = true;
}

// ---------------------------------------------------------------------------
// Tier 2: EdgeOne Pages Blob Storage Adapter
// ---------------------------------------------------------------------------
let cachedBlobStore: any = null;

function getBlobStore(context: any = {}) {
  if (cachedBlobStore) return cachedBlobStore;
  try {
    const env = context?.env || (typeof globalThis !== 'undefined' ? (globalThis as any) : {});
    const storeName = env.EDGEONE_BLOB_STORE || env.BLOB_STORE || 'uspeak';
    const projectId = env.EDGEONE_PROJECT_ID || env.PROJECT_ID || '';
    const token = env.EDGEONE_BLOB_TOKEN || env.BLOB_TOKEN || '';

    if (projectId && token) {
      cachedBlobStore = getStore({
        name: storeName,
        projectId,
        token,
        consistency: 'strong'
      });
    } else {
      cachedBlobStore = getStore(storeName);
    }
    return cachedBlobStore;
  } catch {
    return null;
  }
}

async function blobGetJson<T>(key: string, context: any = {}): Promise<T | null> {
  const store = getBlobStore(context);
  if (!store) return null;
  try {
    const data = await store.get(key, { type: 'json', consistency: 'strong' });
    return data ?? null;
  } catch {
    return null;
  }
}

async function blobSetJson(key: string, value: unknown, context: any = {}): Promise<boolean> {
  const store = getBlobStore(context);
  if (!store) return false;
  try {
    await store.setJSON(key, value);
    return true;
  } catch {
    return false;
  }
}

async function blobDeleteKey(key: string, context: any = {}): Promise<boolean> {
  const store = getBlobStore(context);
  if (!store) return false;
  try {
    await store.delete(key);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Tier 3: GitHub Gist Fallback Sync
// ---------------------------------------------------------------------------
const GIST_FILENAME = 'uspeak-lessons.json';
const GIST_DESCRIPTION = 'uSpeak Bilingual Lessons & Study Sync';

function makeGistHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github.v3+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'User-Agent': 'uSpeak-App/1.0'
  };
}

export function resolveEnvConfig(context: any = {}) {
  const env = context?.env || (typeof globalThis !== 'undefined' ? (globalThis as any) : {});
  const req: Request | undefined = context?.request;

  let githubToken = (env.GITHUB_TOKEN || env.GIST_TOKEN || '').trim();
  let gistId = (env.GIST_ID || '').trim();
  const mcpSecret = (env.MCP_SECRET || env.ADMIN_SECRET || '').trim();

  if (req?.headers) {
    const hToken = req.headers.get('x-gist-token') || req.headers.get('x-github-token');
    const hGistId = req.headers.get('x-gist-id');
    if (hToken) githubToken = hToken.trim();
    if (hGistId) gistId = hGistId.trim();
  }

  return {
    githubToken,
    gistId,
    mcpSecret,
    hasGist: Boolean(githubToken && gistId)
  };
}

export function checkSecretAuthorized(context: any = {}, providedSecret = ''): boolean {
  const { mcpSecret } = resolveEnvConfig(context);
  if (!mcpSecret) return true;
  if (providedSecret && providedSecret === mcpSecret) return true;

  const req: Request | undefined = context?.request;
  if (req) {
    const auth = req.headers.get('authorization') || '';
    if (auth === `Bearer ${mcpSecret}` || auth === mcpSecret) return true;
    const headerSecret = req.headers.get('x-mcp-secret') || req.headers.get('x-admin-secret') || '';
    if (headerSecret === mcpSecret) return true;
    try {
      const url = new URL(req.url);
      if (url.searchParams.get('secret') === mcpSecret) return true;
    } catch {}
  }
  return false;
}

async function gistLoadAll(token: string, gistId: string): Promise<Lesson[] | null> {
  if (!token || !gistId) return null;
  try {
    const res = await fetch(`https://api.github.com/gists/${gistId}`, {
      headers: makeGistHeaders(token)
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const file = data?.files?.[GIST_FILENAME];
    if (!file || !file.content) return [];
    const parsed = JSON.parse(file.content);
    return Array.isArray(parsed.lessons) ? parsed.lessons : [];
  } catch {
    return null;
  }
}

async function gistSaveAll(token: string, gistId: string, lessons: Lesson[]): Promise<boolean> {
  if (!token || !gistId) return false;
  try {
    const payload = {
      description: GIST_DESCRIPTION,
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(
            {
              version: 1,
              updatedAt: new Date().toISOString(),
              index: lessons.map(toLessonIndexEntry),
              lessons
            },
            null,
            2
          )
        }
      }
    };
    const res = await fetch(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH',
      headers: makeGistHeaders(token),
      body: JSON.stringify(payload)
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Unified Store Operations (Blob -> Gist -> Memory)
// ---------------------------------------------------------------------------
export async function getAllLessonsFromStore(context: any = {}): Promise<Lesson[]> {
  ensureMemorySeeded();

  const blobLessons = await blobGetJson<Lesson[]>('all_lessons.json', context);
  if (Array.isArray(blobLessons) && blobLessons.length > 0) {
    for (const l of blobLessons) {
      if (l?.id) memoryLessons.set(l.id, l);
    }
  } else {
    const store = getBlobStore(context);
    if (store) {
      try {
        const existing = await store.get('all_lessons.json');
        if (existing === null) {
          await blobSetJson('all_lessons.json', STARTER_LESSONS, context);
          await blobSetJson('index/lessons.json', STARTER_LESSONS.map(toLessonIndexEntry), context);
        }
      } catch {}
    }
  }

  const { hasGist, githubToken, gistId } = resolveEnvConfig(context);
  if (hasGist) {
    const remote = await gistLoadAll(githubToken, gistId);
    if (Array.isArray(remote) && remote.length > 0) {
      for (const l of remote) {
        if (l?.id) memoryLessons.set(l.id, l);
      }
    }
  }

  const list = Array.from(memoryLessons.values());
  list.sort((a, b) => {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return tb - ta;
  });
  return list;
}

export async function getLessonIndexFromStore(
  filters: { topic?: string; tag?: string; level?: string; hasMedia?: boolean } = {},
  context: any = {}
): Promise<LessonIndexEntry[]> {
  const all = await getAllLessonsFromStore(context);
  let entries = all.map(toLessonIndexEntry);

  if (filters.topic && filters.topic !== 'all') {
    entries = entries.filter((e) => e.topic === filters.topic);
  }
  if (filters.tag && filters.tag !== 'all') {
    entries = entries.filter((e) => e.tags.includes(filters.tag!));
  }
  if (filters.level && filters.level !== 'all') {
    entries = entries.filter((e) => e.level === filters.level);
  }
  if (typeof filters.hasMedia === 'boolean') {
    entries = entries.filter((e) => e.hasMedia === filters.hasMedia);
  }
  return entries;
}

export async function getLessonByIdFromStore(id: string, context: any = {}): Promise<Lesson | null> {
  const all = await getAllLessonsFromStore(context);
  const found = all.find((l) => l.id === id);
  if (found) return found;

  const direct = await blobGetJson<Lesson>(`lessons/${id}.json`, context);
  if (direct && direct.id === id) {
    memoryLessons.set(direct.id, direct);
    return direct;
  }
  return null;
}

async function persistLessonsCollection(allLessons: Lesson[], singleLesson?: Lesson, context: any = {}) {
  const targets: string[] = [];
  const index = allLessons.map(toLessonIndexEntry);

  const blobSaved = await blobSetJson('all_lessons.json', allLessons, context);
  if (blobSaved) {
    await blobSetJson('index/lessons.json', index, context);
    if (singleLesson) {
      await blobSetJson(`lessons/${singleLesson.id}.json`, singleLesson, context);
    }
    targets.push('edgeone_blob');
  }

  const { hasGist, githubToken, gistId } = resolveEnvConfig(context);
  if (hasGist) {
    const saved = await gistSaveAll(githubToken, gistId, allLessons);
    if (saved) targets.push('github_gist');
  }

  const isPersistent = targets.includes('edgeone_blob') || targets.includes('github_gist');
  return { targets, isPersistent };
}

export async function createOrUpdateLessonInStore(
  lessonInput: Lesson,
  isUpdate = false,
  context: any = {}
) {
  const all = await getAllLessonsFromStore(context);
  const existingIds = new Set(all.map((l) => l.id));

  const validation = validateLesson(lessonInput, existingIds, isUpdate);
  if (!validation.valid) {
    return {
      ok: false,
      errors: validation.errors,
      warnings: validation.warnings
    };
  }

  const now = new Date().toISOString();
  const existing = memoryLessons.get(lessonInput.id);

  if (
    isUpdate &&
    existing &&
    lessonInput.version !== undefined &&
    existing.version !== undefined &&
    lessonInput.version < existing.version
  ) {
    return {
      ok: false,
      errors: [
        {
          code: 'VERSION_CONFLICT',
          field: 'version',
          message: `Phiên bản gửi lên (${lessonInput.version}) thấp hơn phiên bản hiện tại (${existing.version}).`
        }
      ],
      warnings: validation.warnings
    };
  }

  const finalLesson: Lesson = {
    ...lessonInput,
    level: lessonInput.level || 'intermediate',
    tags: Array.isArray(lessonInput.tags) ? lessonInput.tags : [],
    version: isUpdate && existing ? (existing.version || 1) + 1 : lessonInput.version || 1,
    createdAt: existing?.createdAt || lessonInput.createdAt || now,
    updatedAt: now
  };

  memoryLessons.set(finalLesson.id, finalLesson);
  const allCurrent = Array.from(memoryLessons.values());
  const { targets, isPersistent } = await persistLessonsCollection(allCurrent, finalLesson, context);

  const warnings = [...validation.warnings];
  if (!isPersistent) {
    targets.push('memory_ephemeral_only');
    warnings.push({
      code: 'EPHEMERAL_STORAGE_WARNING',
      field: 'storage',
      message:
        'Bài học chỉ lưu tạm trong RAM worker (chưa kết nối EdgeOne Blob hoặc GitHub Gist).'
    });
  }

  return {
    ok: true,
    lesson: finalLesson,
    indexEntry: toLessonIndexEntry(finalLesson),
    warnings,
    targets,
    isPersistent
  };
}

export async function batchCreateLessonsInStore(lessonsInput: Lesson[], context: any = {}) {
  if (!Array.isArray(lessonsInput) || lessonsInput.length === 0) {
    return {
      ok: false,
      errors: [{ code: 'EMPTY_BATCH', field: 'lessons', message: 'Cần ít nhất 1 bài học trong mảng lessons.' }],
      created: []
    };
  }

  const all = await getAllLessonsFromStore(context);
  const existingIds = new Set(all.map((l) => l.id));
  const created: LessonIndexEntry[] = [];
  const errors: any[] = [];
  const now = new Date().toISOString();

  for (const item of lessonsInput) {
    const isUpdate = Boolean(item?.id && existingIds.has(item.id));
    const val = validateLesson(item, existingIds, isUpdate);
    if (!val.valid) {
      errors.push({ id: item?.id, errors: val.errors });
      continue;
    }
    const existing = memoryLessons.get(item.id);
    const finalLesson: Lesson = {
      ...item,
      level: item.level || 'intermediate',
      tags: Array.isArray(item.tags) ? item.tags : [],
      version: isUpdate && existing ? (existing.version || 1) + 1 : item.version || 1,
      createdAt: existing?.createdAt || item.createdAt || now,
      updatedAt: now
    };
    memoryLessons.set(finalLesson.id, finalLesson);
    existingIds.add(finalLesson.id);
    created.push(toLessonIndexEntry(finalLesson));
  }

  const allCurrent = Array.from(memoryLessons.values());
  const { targets, isPersistent } = await persistLessonsCollection(allCurrent, undefined, context);

  return {
    ok: errors.length === 0,
    createdCount: created.length,
    errorCount: errors.length,
    created,
    errors,
    targets,
    isPersistent
  };
}

export async function deleteLessonFromStore(id: string, context: any = {}) {
  await getAllLessonsFromStore(context);
  const existed = memoryLessons.delete(id);
  const allCurrent = Array.from(memoryLessons.values());

  await blobDeleteKey(`lessons/${id}.json`, context);
  await persistLessonsCollection(allCurrent, undefined, context);

  return { ok: existed, id };
}

export async function getTopicsSummary(context: any = {}) {
  const all = await getAllLessonsFromStore(context);
  const map = new Map<
    string,
    { slug: string; title: string; emoji: string; description: string; count: number; isCore: boolean }
  >();

  for (const t of CORE_TOPICS) {
    map.set(t.slug, { ...t, count: 0, isCore: true });
  }

  for (const l of all) {
    if (!map.has(l.topic)) {
      map.set(l.topic, {
        slug: l.topic,
        title: l.topic,
        emoji: '📚',
        description: 'Chủ đề mở rộng',
        count: 0,
        isCore: false
      });
    }
    map.get(l.topic)!.count += 1;
  }

  return Array.from(map.values());
}

// ---------------------------------------------------------------------------
// Media Storage (Base64 Image / Sanitized SVG)
// ---------------------------------------------------------------------------
export async function saveMediaToStore(
  input: { id?: string; mimeType: string; dataBase64?: string; svg?: string },
  context: any = {}
) {
  const id = (input.id || `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`)
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  const mimeType = (input.mimeType || 'image/png').toLowerCase();
  const isSvg = mimeType.includes('svg') || Boolean(input.svg);

  let record: StoredMedia;
  if (isSvg) {
    const cleanSvg = sanitizeSvg(input.svg || '');
    if (!cleanSvg.toLowerCase().includes('<svg')) {
      return { ok: false, error: 'SVG không hợp lệ.' };
    }
    record = {
      id,
      mimeType: 'image/svg+xml',
      svg: cleanSvg,
      createdAt: new Date().toISOString()
    };
  } else {
    const raw = (input.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
    if (!raw || raw.length > 2_800_000) {
      return { ok: false, error: 'Ảnh base64 trống hoặc vượt quá giới hạn 2MB.' };
    }
    record = {
      id,
      mimeType,
      dataBase64: raw,
      createdAt: new Date().toISOString()
    };
  }

  memoryMedia.set(id, record);
  await blobSetJson(`media/${id}.json`, record, context);

  return {
    ok: true,
    id,
    mimeType: record.mimeType,
    url: `/api/media/${id}`
  };
}

export async function getMediaFromStore(id: string, context: any = {}): Promise<StoredMedia | null> {
  if (memoryMedia.has(id)) return memoryMedia.get(id)!;
  const fromBlob = await blobGetJson<StoredMedia>(`media/${id}.json`, context);
  if (fromBlob) {
    memoryMedia.set(id, fromBlob);
    return fromBlob;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Study State Sync (Saved Vocabulary & Notes for AI MCP Inspection)
// ---------------------------------------------------------------------------
export async function getStudyStateFromStore(context: any = {}): Promise<StudyState> {
  const fromBlob = await blobGetJson<StudyState>('study_state.json', context);
  if (fromBlob && Array.isArray(fromBlob.vocab)) {
    memoryStudyState = fromBlob;
  }
  return memoryStudyState;
}

export async function saveStudyStateToStore(state: StudyState, context: any = {}): Promise<{ ok: boolean; state: StudyState }> {
  const normalized: StudyState = {
    savedLessonIds: Array.isArray(state.savedLessonIds) ? state.savedLessonIds : [],
    vocab: Array.isArray(state.vocab) ? state.vocab : [],
    notesByLesson: state.notesByLesson && typeof state.notesByLesson === 'object' ? state.notesByLesson : {},
    updatedAt: state.updatedAt || new Date().toISOString()
  };
  memoryStudyState = normalized;
  await blobSetJson('study_state.json', normalized, context);
  return { ok: true, state: normalized };
}
