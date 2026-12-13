import { describe, expect, it } from 'vitest';
import { STARTER_LESSONS } from '../shared/starter-lessons';
import {
  filterAndSortLessons,
  mergeTopicsWithLessons,
  parseImportPayload,
  slugifyTopic,
  validateTopicInput
} from '../shared/topics';

describe('Topics & Lesson Management Helpers', () => {
  it('slugifies Vietnamese topic names cleanly', () => {
    expect(slugifyTopic('Giao tiếp Công sở')).toBe('giao-tiep-cong-so');
    expect(slugifyTopic('  IELTS & Speaking 2026!  ')).toBe('ielts-speaking-2026');
    expect(slugifyTopic('Đời sống hàng ngày')).toBe('doi-song-hang-ngay');
  });

  it('validates topic input and sets defaults', () => {
    const bad = validateTopicInput({ title: '   ' });
    expect(bad.valid).toBe(false);

    const ok = validateTopicInput({ title: 'AI Engineering', emoji: '🤖' });
    expect(ok.valid).toBe(true);
    expect(ok.topic?.slug).toBe('ai-engineering');
    expect(ok.topic?.isCore).toBe(false);
  });

  it('merges core topics, custom overrides, and auto-discovered lesson topics', () => {
    const customLessons = [
      ...STARTER_LESSONS,
      {
        ...STARTER_LESSONS[0],
        id: 'custom-podcast-01',
        title: 'Podcast Shadowing',
        topic: 'podcast-extra'
      }
    ];

    const summary = mergeTopicsWithLessons(
      [
        { slug: 'ted', title: 'TED Talks Pro', emoji: '🎤', description: 'Updated' },
        { slug: 'ielts', title: 'IELTS Speaking', emoji: '🎯', description: 'Band 8.0' }
      ],
      customLessons
    );

    const ted = summary.find((t) => t.slug === 'ted');
    expect(ted?.title).toBe('TED Talks Pro');
    expect(ted?.isCore).toBe(true);
    expect(ted?.count).toBe(STARTER_LESSONS.filter((l) => l.topic === 'ted').length);

    const ielts = summary.find((t) => t.slug === 'ielts');
    expect(ielts?.isCore).toBe(false);
    expect(ielts?.count).toBe(0);

    const discovered = summary.find((t) => t.slug === 'podcast-extra');
    expect(discovered).toBeDefined();
    expect(discovered?.count).toBe(1);
    expect(discovered?.isCore).toBe(false);
  });

  it('filters and sorts lessons across topic, saved, level, tag, hasMedia, and query', () => {
    const techLesson = STARTER_LESSONS.find((l) => l.topic === 'tech')!;
    const savedIds = new Set([STARTER_LESSONS[0].id, techLesson.id]);
    const res = filterAndSortLessons(STARTER_LESSONS, {
      savedOnly: true,
      savedIds,
      topic: 'tech',
      hasMediaOnly: true,
      sortBy: 'title'
    });
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe(techLesson.id);

    const byTitle = filterAndSortLessons(STARTER_LESSONS, { sortBy: 'title' });
    expect(byTitle.length).toBe(STARTER_LESSONS.length);
    expect(byTitle[0].title.localeCompare(byTitle[1].title, 'vi')).toBeLessThanOrEqual(0);
  });

  it('parses single lesson, lesson array, and export bundle payloads', () => {
    const single = parseImportPayload(STARTER_LESSONS[0]);
    expect(single.lessons).toHaveLength(1);
    expect(single.errors).toHaveLength(0);

    const bundle = parseImportPayload({
      version: 1,
      topics: [{ title: 'Podcasts', emoji: '🎧', description: 'Audio' }],
      lessons: [STARTER_LESSONS[0], { id: 'bad' }]
    });
    expect(bundle.topics).toHaveLength(1);
    expect(bundle.lessons).toHaveLength(1);
    expect(bundle.errors.length).toBeGreaterThan(0);
  });
});
