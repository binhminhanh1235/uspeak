import { Lesson, StudyState, TopicInfo } from '../../../shared/schema';
import { STARTER_LESSONS } from '../../../shared/starter-lessons';
import {
  OutboxEntry,
  enqueueOutbox,
  idbDeleteLessons,
  idbGetAllLessons,
  idbLoadCustomTopics,
  idbLoadDeletedLessonIds,
  idbSaveCustomTopics,
  idbSaveDeletedLessonIds,
  idbSaveLessons,
  idbSaveStudyState,
  loadOutbox,
  removeOutboxEntry
} from './idb';

export interface SyncResult {
  ok: boolean;
  status?: number;
}

export async function safeJsonFetch<T = any>(url: string, options?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, options);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !contentType.includes('application/json')) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function mergeRemoteLessons(
  localLessons: Lesson[],
  remoteLessons: Lesson[],
  deletedIds: string[],
  pendingLessonKeys: Set<string>
): { merged: Lesson[]; toDeleteLocalIds: string[] } {
  const lessonMap = new Map<string, Lesson>();
  for (const l of localLessons) {
    if (l?.id) lessonMap.set(l.id, l);
  }

  const remoteDeletedSet = new Set(deletedIds);
  const toDeleteLocalIds: string[] = [];

  for (const delId of remoteDeletedSet) {
    if (lessonMap.has(delId) && !pendingLessonKeys.has(delId)) {
      lessonMap.delete(delId);
      toDeleteLocalIds.push(delId);
    }
  }

  for (const rl of remoteLessons) {
    if (!rl?.id) continue;
    if (remoteDeletedSet.has(rl.id) && !pendingLessonKeys.has(rl.id)) continue;
    const existing = lessonMap.get(rl.id);
    if (existing) {
      if (pendingLessonKeys.has(rl.id)) continue;
      const tLocal = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const tRemote = new Date(rl.updatedAt || rl.createdAt || 0).getTime();
      if (tRemote > tLocal) lessonMap.set(rl.id, rl);
    } else {
      lessonMap.set(rl.id, rl);
    }
  }

  return { merged: Array.from(lessonMap.values()), toDeleteLocalIds };
}

async function sendUpsertLesson(lesson: Lesson, isUpdate: boolean): Promise<SyncResult> {
  try {
    if (isUpdate) {
      const res = await fetch(`/api/lessons/${encodeURIComponent(lesson.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lesson })
      });
      if (res.ok) return { ok: true, status: res.status };
      if (res.status === 404 || res.status === 400) {
        const postRes = await fetch('/api/lessons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lesson })
        });
        return { ok: postRes.ok, status: postRes.status };
      }
      return { ok: false, status: res.status };
    }
    const res = await fetch('/api/lessons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lesson })
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false };
  }
}

async function sendDeleteLesson(id: string): Promise<SyncResult> {
  try {
    const res = await fetch(`/api/lessons/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return { ok: res.ok || res.status === 404, status: res.status };
  } catch {
    return { ok: false };
  }
}

async function sendUpsertTopic(topic: TopicInfo): Promise<SyncResult> {
  try {
    const res = await fetch(`/api/topics/${encodeURIComponent(topic.slug)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic })
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false };
  }
}

async function sendDeleteTopic(slug: string, reassignTo: string): Promise<SyncResult> {
  try {
    const res = await fetch(
      `/api/topics/${encodeURIComponent(slug)}?reassignTo=${encodeURIComponent(reassignTo)}`,
      { method: 'DELETE' }
    );
    return { ok: res.ok || res.status === 404, status: res.status };
  } catch {
    return { ok: false };
  }
}

export async function flushOutbox(): Promise<{ flushed: number; remaining: number }> {
  const entries = loadOutbox();
  if (entries.length === 0) return { flushed: 0, remaining: 0 };

  let flushed = 0;
  for (const entry of entries) {
    let res: SyncResult = { ok: false };
    if (entry.kind === 'upsertLesson' && entry.payload) {
      res = await sendUpsertLesson(entry.payload as Lesson, true);
    } else if (entry.kind === 'deleteLesson') {
      res = await sendDeleteLesson(entry.key);
    } else if (entry.kind === 'upsertTopic' && entry.payload) {
      res = await sendUpsertTopic(entry.payload as TopicInfo);
    } else if (entry.kind === 'deleteTopic') {
      res = await sendDeleteTopic(entry.key, entry.payload?.reassignTo || 'daily');
    }
    if (res.ok) {
      removeOutboxEntry(entry.kind, entry.key);
      flushed += 1;
    }
  }
  return { flushed, remaining: loadOutbox().length };
}

export async function loadLessonsUnified(): Promise<{
  lessons: Lesson[];
  topics: TopicInfo[];
  isOfflineFallback: boolean;
}> {
  await flushOutbox().catch(() => {});

  const [rawLocalLessons, localTopics, deletedIds] = await Promise.all([
    idbGetAllLessons(),
    idbLoadCustomTopics(),
    idbLoadDeletedLessonIds()
  ]);

  const deletedSet = new Set(deletedIds);
  let localLessons = rawLocalLessons.filter((l) => l?.id && !deletedSet.has(l.id));

  if (localLessons.length === 0 && deletedSet.size === 0) {
    localLessons = [...STARTER_LESSONS];
    await idbSaveLessons(localLessons);
  }

  const topicMap = new Map<string, TopicInfo>();
  for (const t of localTopics) {
    if (t?.slug) topicMap.set(t.slug, t);
  }

  const [remoteLessonsRes, remoteTopicsRes] = await Promise.all([
    safeJsonFetch<{ lessons: Lesson[]; deletedLessonIds?: string[] }>('/api/lessons?full=1'),
    safeJsonFetch<{ topics: (TopicInfo & { isCore?: boolean })[] }>('/api/topics')
  ]);

  let isOfflineFallback = true;
  let finalLessons = localLessons;

  if (remoteLessonsRes && Array.isArray(remoteLessonsRes.lessons)) {
    isOfflineFallback = false;
    const pendingLessonKeys = new Set(
      loadOutbox()
        .filter((e) => e.kind === 'upsertLesson' || e.kind === 'deleteLesson')
        .map((e) => e.key)
    );
    const combinedDeleted = Array.from(
      new Set([
        ...deletedIds,
        ...(Array.isArray(remoteLessonsRes.deletedLessonIds) ? remoteLessonsRes.deletedLessonIds : [])
      ])
    );
    const { merged, toDeleteLocalIds } = mergeRemoteLessons(
      localLessons,
      remoteLessonsRes.lessons,
      combinedDeleted,
      pendingLessonKeys
    );
    finalLessons = merged;
    if (toDeleteLocalIds.length > 0) {
      await idbDeleteLessons(toDeleteLocalIds);
      await idbSaveDeletedLessonIds(combinedDeleted);
    }
    await idbSaveLessons(finalLessons);
  }

  if (remoteTopicsRes && Array.isArray(remoteTopicsRes.topics)) {
    for (const rt of remoteTopicsRes.topics) {
      if (!rt?.slug) continue;
      if (!rt.isCore || rt.updatedAt) {
        const existing = topicMap.get(rt.slug);
        if (!existing) {
          topicMap.set(rt.slug, {
            slug: rt.slug,
            title: rt.title,
            emoji: rt.emoji,
            description: rt.description,
            isCore: rt.isCore,
            updatedAt: rt.updatedAt
          });
        } else {
          const tLocal = new Date(existing.updatedAt || 0).getTime();
          const tRemote = new Date(rt.updatedAt || 0).getTime();
          if (tRemote > tLocal) {
            topicMap.set(rt.slug, {
              slug: rt.slug,
              title: rt.title,
              emoji: rt.emoji,
              description: rt.description,
              isCore: rt.isCore,
              updatedAt: rt.updatedAt
            });
          }
        }
      }
    }
    await idbSaveCustomTopics(Array.from(topicMap.values()));
  }

  const starterOrder = new Map(STARTER_LESSONS.map((l, idx) => [l.id, idx]));
  finalLessons.sort((a, b) => {
    const ia = starterOrder.get(a.id);
    const ib = starterOrder.get(b.id);
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia === undefined && ib !== undefined) return -1;
    if (ia !== undefined && ib === undefined) return 1;
    return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
  });

  return { lessons: finalLessons, topics: Array.from(topicMap.values()), isOfflineFallback };
}

let syncTimer: any = null;
let pendingStudyState: StudyState | null = null;
let lifecycleListenersBound = false;

function flushPendingStudyStateKeepalive() {
  if (!pendingStudyState) return;
  const toSend = pendingStudyState;
  pendingStudyState = null;
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  try {
    fetch('/api/study-state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: toSend }),
      keepalive: true
    }).catch(() => {});
  } catch {}
}

if (typeof window !== 'undefined' && !lifecycleListenersBound) {
  lifecycleListenersBound = true;
  window.addEventListener('online', () => {
    flushOutbox().catch(() => {});
  });
  window.addEventListener('pagehide', flushPendingStudyStateKeepalive);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushPendingStudyStateKeepalive();
    });
  }
}

export function syncStudyStateToCloud(state: StudyState, onConflict?: (serverState: StudyState) => void) {
  pendingStudyState = state;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    const toSend = pendingStudyState;
    pendingStudyState = null;
    syncTimer = null;
    if (!toSend) return;
    try {
      const res = await fetch('/api/study-state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: toSend })
      });
      if (res.status === 409) {
        const data = await res.json();
        if (data?.state) {
          await idbSaveStudyState(data.state);
          onConflict?.(data.state);
        }
      }
    } catch {}
  }, 600);
}

export async function reconcileStudyState(localState: StudyState): Promise<StudyState> {
  const remoteRes = await safeJsonFetch<{ state: StudyState }>('/api/study-state');
  if (!remoteRes?.state) return localState;

  const remote = remoteRes.state;
  const tLocal = new Date(localState.updatedAt || 0).getTime();
  const tRemote = new Date(remote.updatedAt || 0).getTime();

  if (tRemote > tLocal) {
    await idbSaveStudyState(remote);
    return remote;
  }

  const hasLocalData =
    localState.vocab.length > 0 ||
    localState.savedLessonIds.length > 0 ||
    Object.keys(localState.notesByLesson || {}).length > 0;

  if (tLocal > tRemote && hasLocalData) {
    try {
      const putRes = await fetch('/api/study-state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: localState })
      });
      if (putRes.status === 409) {
        const data = await putRes.json();
        if (data?.state) {
          await idbSaveStudyState(data.state);
          return data.state;
        }
      }
    } catch {}
  }

  return localState;
}

export async function syncUpsertLessonToCloud(lesson: Lesson, isUpdate: boolean): Promise<SyncResult> {
  const res = await sendUpsertLesson(lesson, isUpdate);
  if (res.ok) {
    removeOutboxEntry('upsertLesson', lesson.id);
    removeOutboxEntry('deleteLesson', lesson.id);
  } else {
    enqueueOutbox({
      kind: 'upsertLesson',
      key: lesson.id,
      payload: lesson,
      ts: new Date().toISOString()
    });
  }
  return res;
}

export async function syncBatchLessonsToCloud(lessons: Lesson[]): Promise<SyncResult> {
  if (lessons.length === 0) return { ok: true };
  try {
    const res = await fetch('/api/lessons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessons })
    });
    if (res.ok) {
      for (const l of lessons) removeOutboxEntry('upsertLesson', l.id);
      return { ok: true, status: res.status };
    }
    for (const l of lessons) {
      enqueueOutbox({ kind: 'upsertLesson', key: l.id, payload: l, ts: new Date().toISOString() });
    }
    return { ok: false, status: res.status };
  } catch {
    for (const l of lessons) {
      enqueueOutbox({ kind: 'upsertLesson', key: l.id, payload: l, ts: new Date().toISOString() });
    }
    return { ok: false };
  }
}

export async function syncDeleteLessonsToCloud(ids: string[]): Promise<SyncResult> {
  if (ids.length === 0) return { ok: true };
  let allOk = true;
  let lastStatus: number | undefined;
  for (const id of ids) {
    const res = await sendDeleteLesson(id);
    lastStatus = res.status;
    if (res.ok) {
      removeOutboxEntry('deleteLesson', id);
      removeOutboxEntry('upsertLesson', id);
    } else {
      allOk = false;
      enqueueOutbox({ kind: 'deleteLesson', key: id, ts: new Date().toISOString() });
    }
  }
  return { ok: allOk, status: lastStatus };
}

export async function syncUpsertTopicToCloud(topic: TopicInfo): Promise<SyncResult> {
  const res = await sendUpsertTopic(topic);
  if (res.ok) {
    removeOutboxEntry('upsertTopic', topic.slug);
    removeOutboxEntry('deleteTopic', topic.slug);
  } else {
    enqueueOutbox({
      kind: 'upsertTopic',
      key: topic.slug,
      payload: topic,
      ts: new Date().toISOString()
    });
  }
  return res;
}

export async function syncDeleteTopicToCloud(slug: string, reassignTo: string): Promise<SyncResult> {
  const res = await sendDeleteTopic(slug, reassignTo);
  if (res.ok) {
    removeOutboxEntry('deleteTopic', slug);
    removeOutboxEntry('upsertTopic', slug);
  } else {
    enqueueOutbox({
      kind: 'deleteTopic',
      key: slug,
      payload: { reassignTo },
      ts: new Date().toISOString()
    });
  }
  return res;
}
