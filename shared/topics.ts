import {
  CORE_TOPICS,
  Lesson,
  LessonSortKey,
  TopicInfo,
  TopicSummary
} from './schema';
import { ValidationIssue, validateLesson } from './validator';

export const CORE_TOPIC_SLUGS = new Set(CORE_TOPICS.map((t) => t.slug));
const TOPIC_SLUG_REGEX = /^[a-z0-9][a-z0-9-_]{1,40}$/;

export function isCoreTopic(slug: string): boolean {
  return CORE_TOPIC_SLUGS.has(slug.trim().toLowerCase());
}

export function slugifyTopic(input: string): string {
  const normalized = (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
    .replace(/-$/g, '');

  if (normalized.length < 2) {
    return `topic-${Date.now().toString(36)}`;
  }
  return normalized;
}

export function validateTopicInput(input: unknown): {
  valid: boolean;
  topic?: TopicInfo;
  errors: ValidationIssue[];
} {
  const errors: ValidationIssue[] = [];
  if (!input || typeof input !== 'object') {
    return {
      valid: false,
      errors: [{ code: 'INVALID_TOPIC_OBJECT', field: 'topic', message: 'Topic phải là JSON object hợp lệ.' }]
    };
  }

  const raw = input as Partial<TopicInfo>;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title || title.length > 60) {
    errors.push({
      code: 'INVALID_TOPIC_TITLE',
      field: 'title',
      message: 'Tên chủ đề cần từ 1 đến 60 ký tự.'
    });
  }

  const rawSlug = typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim() : title;
  const slug = slugifyTopic(rawSlug);
  if (!TOPIC_SLUG_REGEX.test(slug)) {
    errors.push({
      code: 'INVALID_TOPIC_SLUG',
      field: 'slug',
      message: 'Slug chủ đề không hợp lệ.'
    });
  }

  const emoji = typeof raw.emoji === 'string' && raw.emoji.trim() ? raw.emoji.trim().slice(0, 8) : '📚';
  const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 160) : '';

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    topic: {
      slug,
      title,
      emoji,
      description,
      isCore: isCoreTopic(slug),
      updatedAt: new Date().toISOString()
    },
    errors: []
  };
}

export function mergeTopicsWithLessons(savedTopics: TopicInfo[], lessons: Lesson[]): TopicSummary[] {
  const map = new Map<string, TopicSummary>();

  for (const t of CORE_TOPICS) {
    map.set(t.slug, {
      ...t,
      count: 0,
      isCore: true
    });
  }

  for (const t of savedTopics) {
    if (!t?.slug) continue;
    const slug = t.slug.trim().toLowerCase();
    const existing = map.get(slug);
    if (existing) {
      map.set(slug, {
        ...existing,
        title: t.title?.trim() || existing.title,
        emoji: t.emoji?.trim() || existing.emoji,
        description: typeof t.description === 'string' ? t.description : existing.description,
        updatedAt: t.updatedAt || existing.updatedAt,
        isCore: true
      });
    } else {
      map.set(slug, {
        slug,
        title: t.title?.trim() || slug,
        emoji: t.emoji?.trim() || '📚',
        description: t.description || '',
        updatedAt: t.updatedAt,
        count: 0,
        isCore: false
      });
    }
  }

  for (const l of lessons) {
    const slug = (l.topic || 'daily').trim();
    if (!map.has(slug)) {
      map.set(slug, {
        slug,
        title: slug,
        emoji: '📚',
        description: 'Chủ đề mở rộng',
        count: 0,
        isCore: isCoreTopic(slug)
      });
    }
    map.get(slug)!.count += 1;
  }

  return Array.from(map.values());
}

export interface LessonFilterOptions {
  topic?: string;
  savedOnly?: boolean;
  savedIds?: Set<string>;
  level?: string;
  tag?: string;
  hasMediaOnly?: boolean;
  query?: string;
  sortBy?: LessonSortKey;
}

export function filterAndSortLessons(lessons: Lesson[], options: LessonFilterOptions): Lesson[] {
  const {
    topic,
    savedOnly = false,
    savedIds,
    level,
    tag,
    hasMediaOnly = false,
    query = '',
    sortBy = 'newest'
  } = options;

  const q = query.trim().toLowerCase();
  const useSaved = savedOnly || topic === 'saved';

  const filtered = lessons.filter((l) => {
    if (useSaved && savedIds && !savedIds.has(l.id)) return false;
    if (topic && topic !== 'all' && topic !== 'saved' && l.topic !== topic) return false;
    if (level && level !== 'all' && (l.level || 'intermediate') !== level) return false;
    if (tag && tag !== 'all' && !(l.tags || []).includes(tag)) return false;
    if (hasMediaOnly && !l.sentences.some((s) => Boolean(s.media))) return false;
    if (q) {
      const inTitle = l.title.toLowerCase().includes(q);
      const inTopic = l.topic.toLowerCase().includes(q);
      const inTags = (l.tags || []).some((t) => t.toLowerCase().includes(q));
      const inSentences = l.sentences.some(
        (s) => s.en.toLowerCase().includes(q) || s.vi.toLowerCase().includes(q)
      );
      if (!inTitle && !inTopic && !inTags && !inSentences) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (sortBy) {
      case 'title':
        return a.title.localeCompare(b.title, 'vi');
      case 'topic': {
        const cmp = a.topic.localeCompare(b.topic, 'vi');
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'vi');
      }
      case 'sentences':
        return b.sentences.length - a.sentences.length;
      case 'newest':
      default: {
        const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return tb - ta;
      }
    }
  });

  return sorted;
}

export function parseImportPayload(raw: unknown): {
  lessons: Lesson[];
  topics: TopicInfo[];
  errors: string[];
} {
  const lessons: Lesson[] = [];
  const topics: TopicInfo[] = [];
  const errors: string[] = [];

  if (!raw || typeof raw !== 'object') {
    return { lessons, topics, errors: ['Dữ liệu JSON không hợp lệ (cần object hoặc mảng).'] };
  }

  let rawLessons: unknown[] = [];
  let rawTopics: unknown[] = [];

  if (Array.isArray(raw)) {
    rawLessons = raw;
  } else {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.lessons) || Array.isArray(obj.topics)) {
      rawLessons = Array.isArray(obj.lessons) ? obj.lessons : [];
      rawTopics = Array.isArray(obj.topics) ? obj.topics : [];
    } else if ('id' in obj && 'sentences' in obj) {
      rawLessons = [obj];
    } else {
      return {
        lessons,
        topics,
        errors: ['JSON không đúng định dạng Lesson, Lesson[], hoặc { lessons, topics }.']
      };
    }
  }

  rawTopics.forEach((t, idx) => {
    const res = validateTopicInput(t);
    if (res.valid && res.topic) {
      topics.push(res.topic);
    } else {
      errors.push(`Topic[${idx}]: ${res.errors.map((e) => e.message).join('; ')}`);
    }
  });

  rawLessons.forEach((item, idx) => {
    const res = validateLesson(item, undefined, false);
    if (res.valid) {
      const l = item as Lesson;
      lessons.push({
        ...l,
        level: l.level || 'intermediate',
        tags: Array.isArray(l.tags) ? l.tags : [],
        updatedAt: l.updatedAt || new Date().toISOString()
      });
    } else {
      const label = (item as any)?.id || `#${idx + 1}`;
      errors.push(`Bài "${label}": ${res.errors.map((e) => e.message).join('; ')}`);
    }
  });

  return { lessons, topics, errors };
}
