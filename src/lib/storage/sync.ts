import { Lesson, StudyState } from '../../../shared/schema';
import { STARTER_LESSONS } from '../../../shared/starter-lessons';
import { idbGetAllLessons, idbSaveLessons } from './idb';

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
  isOfflineFallback: boolean;
}> {
  let localLessons = await idbGetAllLessons();
  if (localLessons.length === 0) {
    localLessons = [...STARTER_LESSONS];
    await idbSaveLessons(localLessons);
  }

  const map = new Map<string, Lesson>();
  for (const l of localLessons) {
    if (l?.id) map.set(l.id, l);
  }

  const remote = await safeJsonFetch<{ lessons: Lesson[] }>('/api/lessons?full=1');
  let isOfflineFallback = true;

  if (remote && Array.isArray(remote.lessons) && remote.lessons.length > 0) {
    isOfflineFallback = false;
    for (const rl of remote.lessons) {
      if (!rl?.id) continue;
      const existing = map.get(rl.id);
      if (existing) {
        const tLocal = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
        const tRemote = new Date(rl.updatedAt || rl.createdAt || 0).getTime();
        if (tRemote >= tLocal) map.set(rl.id, rl);
      } else {
        map.set(rl.id, rl);
      }
    }
    const merged = Array.from(map.values());
    await idbSaveLessons(merged);
  }

  const lessons = Array.from(map.values());
  // Keep starter order or newest updated first
  const starterOrder = new Map(STARTER_LESSONS.map((l, idx) => [l.id, idx]));
  lessons.sort((a, b) => {
    const ia = starterOrder.get(a.id);
    const ib = starterOrder.get(b.id);
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia === undefined && ib !== undefined) return -1;
    if (ia !== undefined && ib === undefined) return 1;
    return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
  });

  return { lessons, isOfflineFallback };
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
