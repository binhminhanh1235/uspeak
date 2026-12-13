import { Lesson, StudyState, TopicInfo } from '../../../shared/schema';
import { STARTER_LESSONS } from '../../../shared/starter-lessons';
import {
  idbGetAllLessons,
  idbLoadCustomTopics,
  idbLoadDeletedLessonIds,
  idbSaveCustomTopics,
  idbSaveLessons
} from './idb';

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

export async function loadLessonsUnified(): Promise<{
  lessons: Lesson[];
  topics: TopicInfo[];
  isOfflineFallback: boolean;
}> {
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

  const lessonMap = new Map<string, Lesson>();
  for (const l of localLessons) {
    if (l?.id) lessonMap.set(l.id, l);
  }

  const topicMap = new Map<string, TopicInfo>();
  for (const t of localTopics) {
    if (t?.slug) topicMap.set(t.slug, t);
  }

  const [remoteLessonsRes, remoteTopicsRes] = await Promise.all([
    safeJsonFetch<{ lessons: Lesson[] }>('/api/lessons?full=1'),
    safeJsonFetch<{ topics: (TopicInfo & { isCore?: boolean })[] }>('/api/topics')
  ]);

  let isOfflineFallback = true;

  if (remoteLessonsRes && Array.isArray(remoteLessonsRes.lessons)) {
    isOfflineFallback = false;
    for (const rl of remoteLessonsRes.lessons) {
      if (!rl?.id || deletedSet.has(rl.id)) continue;
      const existing = lessonMap.get(rl.id);
      if (existing) {
        const tLocal = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
        const tRemote = new Date(rl.updatedAt || rl.createdAt || 0).getTime();
        if (tRemote > tLocal) lessonMap.set(rl.id, rl);
      } else {
        lessonMap.set(rl.id, rl);
      }
    }
    await idbSaveLessons(Array.from(lessonMap.values()));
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

  const lessons = Array.from(lessonMap.values());
  const starterOrder = new Map(STARTER_LESSONS.map((l, idx) => [l.id, idx]));
  lessons.sort((a, b) => {
    const ia = starterOrder.get(a.id);
    const ib = starterOrder.get(b.id);
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia === undefined && ib !== undefined) return -1;
    if (ia !== undefined && ib === undefined) return 1;
    return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
  });

  return { lessons, topics: Array.from(topicMap.values()), isOfflineFallback };
}

let syncTimer: any = null;
export function syncStudyStateToCloud(state: StudyState) {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    fetch('/api/study-state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state })
    }).catch(() => {});
  }, 600);
}

export interface SyncResult {
  ok: boolean;
  status?: number;
}

export async function syncUpsertLessonToCloud(lesson: Lesson, isUpdate: boolean): Promise<SyncResult> {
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
    } else {
      const res = await fetch('/api/lessons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lesson })
      });
      return { ok: res.ok, status: res.status };
    }
  } catch {
    return { ok: false };
  }
}

export async function syncBatchLessonsToCloud(lessons: Lesson[]): Promise<SyncResult> {
  if (lessons.length === 0) return { ok: true };
  try {
    const res = await fetch('/api/lessons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessons })
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false };
  }
}

export async function syncDeleteLessonsToCloud(ids: string[]): Promise<SyncResult> {
  if (ids.length === 0) return { ok: true };
  const results = await Promise.allSettled(
    ids.map(async (id) => {
      const res = await fetch(`/api/lessons/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      // DELETE 404 means already absent on server
      return { ok: res.ok || res.status === 404, status: res.status };
    })
  );
  let lastStatus: number | undefined;
  for (const r of results) {
    if (r.status === 'rejected') return { ok: false };
    lastStatus = r.value.status;
    if (!r.value.ok) return { ok: false, status: r.value.status };
  }
  return { ok: true, status: lastStatus };
}

export async function syncUpsertTopicToCloud(topic: TopicInfo): Promise<SyncResult> {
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

export async function syncDeleteTopicToCloud(slug: string, reassignTo: string): Promise<SyncResult> {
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
