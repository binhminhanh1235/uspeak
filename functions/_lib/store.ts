import { getStore } from '@edgeone/pages-blob';
import {
  DEFAULT_FALLBACK_TOPIC,
  Lesson,
  LessonIndexEntry,
  StudyState,
  TopicInfo,
  TopicSummary,
  toLessonIndexEntry
} from '../../shared/schema';
import { STARTER_LESSONS } from '../../shared/starter-lessons';
import { isCoreTopic, mergeTopicsWithLessons, validateTopicInput } from '../../shared/topics';
import { findSvgThreats, sanitizeSvg, validateLesson } from '../../shared/validator';

const ALLOWED_MEDIA_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml'
]);

let storeLock: Promise<void> = Promise.resolve();
function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = storeLock.then(fn, fn);
  storeLock = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export interface StoredMedia {
  id: string;
  mimeType: string;
  dataBase64?: string;
  svg?: string;
  createdAt: string;
}

const memoryLessons = new Map<string, Lesson>();
const memoryTopics = new Map<string, TopicInfo>();
const memoryDeletedLessonIds = new Set<string>();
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
    if (!memoryDeletedLessonIds.has(lesson.id)) {
      memoryLessons.set(lesson.id, lesson);
    }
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

interface GistPayloadData {
  lessons: Lesson[];
  topics: TopicInfo[];
  deletedLessonIds: string[];
}

async function gistLoadAll(token: string, gistId: string): Promise<GistPayloadData | null> {
  if (!token || !gistId) return null;
  try {
    const res = await fetch(`https://api.github.com/gists/${gistId}`, {
      headers: makeGistHeaders(token)
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const file = data?.files?.[GIST_FILENAME];
    if (!file || !file.content) return { lessons: [], topics: [], deletedLessonIds: [] };
    const parsed = JSON.parse(file.content);
    return {
      lessons: Array.isArray(parsed.lessons) ? parsed.lessons : [],
      topics: Array.isArray(parsed.topics) ? parsed.topics : [],
      deletedLessonIds: Array.isArray(parsed.deletedLessonIds) ? parsed.deletedLessonIds : []
    };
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
              lessons,
              topics: Array.from(memoryTopics.values()),
              deletedLessonIds: Array.from(memoryDeletedLessonIds)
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
async function loadAllLessonsUnlocked(context: any = {}): Promise<Lesson[]> {
  const blobDeleted = await blobGetJson<string[]>('deleted_lesson_ids.json', context);
  if (Array.isArray(blobDeleted)) {
    memoryDeletedLessonIds.clear();
    for (const id of blobDeleted) {
      if (typeof id === 'string') memoryDeletedLessonIds.add(id);
    }
  }

  ensureMemorySeeded();

  const blobLessons = await blobGetJson<Lesson[]>('all_lessons.json', context);
  if (Array.isArray(blobLessons)) {
    memoryLessons.clear();
    for (const l of blobLessons) {
      if (l?.id && !memoryDeletedLessonIds.has(l.id)) memoryLessons.set(l.id, l);
    }
    initialized = true;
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

  const blobTopics = await blobGetJson<TopicInfo[]>('topics.json', context);
  if (Array.isArray(blobTopics)) {
    memoryTopics.clear();
    for (const t of blobTopics) {
      if (t?.slug) memoryTopics.set(t.slug, t);
    }
  }

  const { hasGist, githubToken, gistId } = resolveEnvConfig(context);
  if (hasGist) {
    const remote = await gistLoadAll(githubToken, gistId);
    if (remote) {
      for (const delId of remote.deletedLessonIds) {
        memoryDeletedLessonIds.add(delId);
        memoryLessons.delete(delId);
      }
      for (const t of remote.topics) {
        if (t?.slug) memoryTopics.set(t.slug, t);
      }
      for (const l of remote.lessons) {
        if (l?.id && !memoryDeletedLessonIds.has(l.id)) memoryLessons.set(l.id, l);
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

export async function getAllLessonsFromStore(context: any = {}): Promise<Lesson[]> {
  return withStoreLock(() => loadAllLessonsUnlocked(context));
}

export async function getAllLessonsWithTombstonesFromStore(
  context: any = {}
): Promise<{ lessons: Lesson[]; deletedLessonIds: string[] }> {
  return withStoreLock(async () => {
    const lessons = await loadAllLessonsUnlocked(context);
    return {
      lessons,
      deletedLessonIds: Array.from(memoryDeletedLessonIds)
    };
  });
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
    await blobSetJson('deleted_lesson_ids.json', Array.from(memoryDeletedLessonIds), context);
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

async function persistTopicsCollection(context: any = {}) {
  const targets: string[] = [];
  const topicsList = Array.from(memoryTopics.values());
  const blobSaved = await blobSetJson('topics.json', topicsList, context);
  if (blobSaved) targets.push('edgeone_blob');

  const { hasGist, githubToken, gistId } = resolveEnvConfig(context);
  if (hasGist) {
    const allCurrent = Array.from(memoryLessons.values());
    const saved = await gistSaveAll(githubToken, gistId, allCurrent);
    if (saved) targets.push('github_gist');
  }

  return { targets, isPersistent: targets.length > 0 };
}

export async function createOrUpdateLessonInStore(
  lessonInput: Lesson,
  isUpdate = false,
  context: any = {}
) {
  return withStoreLock(async () => {
    const all = await loadAllLessonsUnlocked(context);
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

  memoryDeletedLessonIds.delete(finalLesson.id);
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
  });
}

export async function batchCreateLessonsInStore(lessonsInput: Lesson[], context: any = {}) {
  return withStoreLock(async () => {
    if (!Array.isArray(lessonsInput) || lessonsInput.length === 0) {
      return {
        ok: false,
        errors: [{ code: 'EMPTY_BATCH', field: 'lessons', message: 'Cần ít nhất 1 bài học trong mảng lessons.' }],
        created: []
      };
    }

    const all = await loadAllLessonsUnlocked(context);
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
    memoryDeletedLessonIds.delete(finalLesson.id);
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
  });
}

export async function deleteLessonFromStore(id: string, context: any = {}) {
  return withStoreLock(async () => {
    await loadAllLessonsUnlocked(context);
    const existed = memoryLessons.delete(id);
    if (existed) {
      memoryDeletedLessonIds.add(id);
    }
    const allCurrent = Array.from(memoryLessons.values());

    await blobDeleteKey(`lessons/${id}.json`, context);
    await persistLessonsCollection(allCurrent, undefined, context);

    return { ok: existed, id };
  });
}

export async function getTopicsFromStore(context: any = {}): Promise<TopicSummary[]> {
  return withStoreLock(async () => {
    const all = await loadAllLessonsUnlocked(context);
    return mergeTopicsWithLessons(Array.from(memoryTopics.values()), all);
  });
}

export async function getTopicsSummary(context: any = {}): Promise<TopicSummary[]> {
  return getTopicsFromStore(context);
}

export async function upsertTopicInStore(topicInput: unknown, context: any = {}) {
  return withStoreLock(async () => {
    const validation = validateTopicInput(topicInput);
    if (!validation.valid || !validation.topic) {
      return { ok: false, errors: validation.errors };
    }

    const all = await loadAllLessonsUnlocked(context);
    memoryTopics.set(validation.topic.slug, validation.topic);
    const { targets, isPersistent } = await persistTopicsCollection(context);
    const topics = mergeTopicsWithLessons(Array.from(memoryTopics.values()), all);

    return {
      ok: true,
      topic: validation.topic,
      topics,
      targets,
      isPersistent
    };
  });
}

export async function deleteTopicFromStore(
  slug: string,
  reassignTo = DEFAULT_FALLBACK_TOPIC,
  context: any = {}
) {
  return withStoreLock(async () => {
    const cleanSlug = (slug || '').trim().toLowerCase();
    if (!cleanSlug) {
      return { ok: false, error: 'Thiếu slug chủ đề cần xoá.' };
    }
    if (isCoreTopic(cleanSlug)) {
      return {
        ok: false,
        error: 'Không thể xoá chủ đề gốc mặc định (chỉ có thể chỉnh sửa tên/emoji/mô tả).'
      };
    }

    await loadAllLessonsUnlocked(context);
    const targetSlug =
      reassignTo && reassignTo.trim() && reassignTo.trim().toLowerCase() !== cleanSlug
        ? reassignTo.trim().toLowerCase()
        : cleanSlug === DEFAULT_FALLBACK_TOPIC
          ? 'ted'
          : DEFAULT_FALLBACK_TOPIC;

    const now = new Date().toISOString();
    let reassignedCount = 0;
    for (const [id, lesson] of memoryLessons.entries()) {
      if (lesson.topic === cleanSlug) {
        memoryLessons.set(id, {
          ...lesson,
          topic: targetSlug,
          version: (lesson.version || 1) + 1,
          updatedAt: now
        });
        reassignedCount += 1;
      }
    }

    const existed = memoryTopics.delete(cleanSlug);
    if (reassignedCount > 0) {
      await persistLessonsCollection(Array.from(memoryLessons.values()), undefined, context);
    }
    const { targets, isPersistent } = await persistTopicsCollection(context);
    const topics = mergeTopicsWithLessons(
      Array.from(memoryTopics.values()),
      Array.from(memoryLessons.values())
    );

    return {
      ok: existed || reassignedCount > 0,
      deletedSlug: cleanSlug,
      reassignedTo: targetSlug,
      reassignedCount,
      topics,
      targets,
      isPersistent
    };
  });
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

  const mimeType = (input.mimeType || 'image/png').toLowerCase().split(';')[0].trim();
  const isSvg = mimeType === 'image/svg+xml' || Boolean(input.svg);

  if (!isSvg && !ALLOWED_MEDIA_MIMES.has(mimeType)) {
    return {
      ok: false,
      error: 'UNSUPPORTED_MIME',
      message: 'mimeType must be one of: image/png, image/jpeg, image/webp, image/gif, image/svg+xml'
    };
  }

  let record: StoredMedia;
  if (isSvg) {
    let rawSvg = input.svg || '';
    if (!rawSvg && input.dataBase64) {
      const rawB64 = input.dataBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
      try {
        rawSvg = atob(rawB64);
      } catch {
        return { ok: false, error: 'INVALID_BASE64', message: 'Chuỗi base64 SVG không hợp lệ.' };
      }
    }
    const threats = findSvgThreats(rawSvg);
    if (threats.length > 0) {
      return {
        ok: false,
        error: 'UNSAFE_SVG',
        message: `SVG chứa thành phần không an toàn: ${threats.join(', ')}.`
      };
    }
    const cleanSvg = sanitizeSvg(rawSvg);
    if (!cleanSvg.toLowerCase().includes('<svg')) {
      return { ok: false, error: 'INVALID_SVG', message: 'SVG không hợp lệ.' };
    }
    record = {
      id,
      mimeType: 'image/svg+xml',
      svg: cleanSvg,
      createdAt: new Date().toISOString()
    };
  } else {
    const raw = (input.dataBase64 || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!raw || raw.length > 2_800_000) {
      return { ok: false, error: 'Ảnh base64 trống hoặc vượt quá giới hạn 2MB.' };
    }
    try {
      atob(raw);
    } catch {
      return { ok: false, error: 'Chuỗi base64 không hợp lệ.' };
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

export async function saveStudyStateToStore(
  state: StudyState,
  context: any = {}
): Promise<{ ok: boolean; error?: string; state: StudyState }> {
  return withStoreLock(async () => {
    const fromBlob = await blobGetJson<StudyState>('study_state.json', context);
    if (fromBlob && Array.isArray(fromBlob.vocab)) {
      memoryStudyState = fromBlob;
    }

    const normalized: StudyState = {
      savedLessonIds: Array.isArray(state.savedLessonIds) ? state.savedLessonIds : [],
      vocab: Array.isArray(state.vocab) ? state.vocab : [],
      notesByLesson: state.notesByLesson && typeof state.notesByLesson === 'object' ? state.notesByLesson : {},
      updatedAt: state.updatedAt || new Date().toISOString()
    };

    const storedTime = new Date(memoryStudyState.updatedAt || 0).getTime();
    const incomingTime = new Date(normalized.updatedAt || 0).getTime();
    if (storedTime > incomingTime) {
      return { ok: false, error: 'STALE_STATE', state: memoryStudyState };
    }

    memoryStudyState = normalized;
    await blobSetJson('study_state.json', normalized, context);
    return { ok: true, state: normalized };
  });
}
