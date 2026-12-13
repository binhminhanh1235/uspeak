import { afterEach, describe, expect, it, vi } from 'vitest';
import { STARTER_LESSONS } from '../shared/starter-lessons';
import {
  syncDeleteLessonsToCloud,
  syncDeleteTopicToCloud,
  syncUpsertLessonToCloud,
  syncUpsertTopicToCloud
} from '../src/lib/storage/sync';

describe('Cloud sync result handling (UI-01)', () => {
  const originalFetch = globalThis.fetch;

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
});
