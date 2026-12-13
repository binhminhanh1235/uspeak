import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_LESSONS } from '../shared/starter-lessons';
import { enqueueOutbox, loadOutbox, saveOutbox } from '../src/lib/storage/idb';
import {
  flushOutbox,
  mergeRemoteLessons,
  syncDeleteLessonsToCloud,
  syncDeleteTopicToCloud,
  syncUpsertLessonToCloud,
  syncUpsertTopicToCloud
} from '../src/lib/storage/sync';

describe('Cloud sync result handling (UI-01)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k)
    };
    saveOutbox([]);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('returns ok: false on HTTP 545 during lesson PUT', async () => {
    globalThis.fetch = vi.fn(async () => new Response('Edge error', { status: 545 })) as any;
    const res = await syncUpsertLessonToCloud(STARTER_LESSONS[0], true);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(545);
  });

  it('treats DELETE 404 as ok: true (already deleted on server)', async () => {
    globalThis.fetch = vi.fn(async () => new Response('Not found', { status: 404 })) as any;
    const res = await syncDeleteLessonsToCloud(['missing-lesson']);
    expect(res.ok).toBe(true);
    expect(res.status).toBe(404);

    const topicRes = await syncDeleteTopicToCloud('missing-topic', 'daily');
    expect(topicRes.ok).toBe(true);
    expect(topicRes.status).toBe(404);
  });

  it('returns ok: false when fetch throws a network error', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('Network down');
    }) as any;
    const res = await syncUpsertTopicToCloud({ slug: 'tech', title: 'Tech', emoji: '💻', description: '' });
    expect(res.ok).toBe(false);
  });

  it('removes server-deleted lessons unless pending in outbox, and preserves local-only lessons', () => {
    const l1 = { ...STARTER_LESSONS[0], id: 'l-deleted-on-server' };
    const l2 = { ...STARTER_LESSONS[0], id: 'l-pending-edit' };
    const l3 = { ...STARTER_LESSONS[0], id: 'l-local-only' };
    const r4 = { ...STARTER_LESSONS[0], id: 'l-remote-new' };

    const { merged, toDeleteLocalIds } = mergeRemoteLessons(
      [l1, l2, l3],
      [r4],
      ['l-deleted-on-server', 'l-pending-edit'],
      new Set(['l-pending-edit'])
    );

    expect(toDeleteLocalIds).toEqual(['l-deleted-on-server']);
    expect(merged.map((l) => l.id).sort()).toEqual(['l-local-only', 'l-pending-edit', 'l-remote-new']);
  });

  it('dedupes outbox entries (delete supersedes upsert) and flushes when online', async () => {
    enqueueOutbox({ kind: 'upsertLesson', key: 'l-1', payload: STARTER_LESSONS[0], ts: '2026-01-01T00:00:00Z' });
    enqueueOutbox({ kind: 'deleteLesson', key: 'l-1', ts: '2026-01-01T00:01:00Z' });
    expect(loadOutbox()).toHaveLength(1);
    expect(loadOutbox()[0].kind).toBe('deleteLesson');

    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })) as any;
    const flushed = await flushOutbox();
    expect(flushed.flushed).toBe(1);
    expect(flushed.remaining).toBe(0);
    expect(loadOutbox()).toHaveLength(0);
  });
});
