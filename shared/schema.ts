export type TopicSlug = 'ted' | 'mindset' | 'tech' | 'daily' | 'business' | 'travel' | string;

export interface TopicInfo {
  slug: string;
  title: string;
  emoji: string;
  description: string;
  isCore?: boolean;
  updatedAt?: string;
}

export interface TopicSummary extends TopicInfo {
  count: number;
  isCore: boolean;
}

export type LessonSortKey = 'newest' | 'title' | 'topic' | 'sentences';

export interface UspeakExportBundle {
  version: 1;
  exportedAt: string;
  topics: TopicInfo[];
  lessons: Lesson[];
}

export const DEFAULT_FALLBACK_TOPIC = 'daily';

export const CORE_TOPICS: TopicInfo[] = [
  { slug: 'ted', title: 'TED & Inspiration', emoji: '🎙️', description: 'Bài nói truyền cảm hứng & tư duy' },
  { slug: 'mindset', title: 'Mindset & Focus', emoji: '🧠', description: 'Tập trung sâu, kỷ luật và thói quen' },
  { slug: 'tech', title: 'Tech & AI', emoji: '🤖', description: 'Công nghệ, AI Agents và kỹ thuật' },
  { slug: 'daily', title: 'Daily Life', emoji: '☕', description: 'Giao tiếp tự nhiên hàng ngày' },
  { slug: 'business', title: 'Work & Business', emoji: '💼', description: 'Phản hồi, họp hành và thuyết trình' },
  { slug: 'travel', title: 'Travel & Culture', emoji: '✈️', description: 'Du lịch, sân bay và khám phá' }
];

export type DiagramLayout = 'steps' | 'mindmap' | 'compare' | 'cycle';

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  icon?: string;
  column?: 'left' | 'right';
}

export interface DiagramData {
  title: string;
  subtitle?: string;
  layout: DiagramLayout;
  nodes: DiagramNode[];
  highlightIndex?: number;
}

export type SentenceMedia =
  | {
      type: 'image';
      url: string;
      caption?: string;
      aspectRatio?: string;
    }
  | {
      type: 'diagram';
      diagram?: DiagramData;
      url?: string;
      caption?: string;
    }
  | {
      type: 'svg';
      svg: string;
      caption?: string;
    };

export interface LessonToken {
  text: string;
  meaning: string;
  ipa?: string;
  pos?: string;
  note?: string;
}

export interface LessonSentence {
  id: string;
  en: string;
  vi: string;
  media?: SentenceMedia | null;
  tokens?: LessonToken[];
}

export type LessonLevel = 'beginner' | 'intermediate' | 'advanced';

export interface Lesson {
  id: string;
  title: string;
  topic: TopicSlug;
  level?: LessonLevel;
  tags?: string[];
  source?: string;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
  sentences: LessonSentence[];
}

export interface LessonIndexEntry {
  id: string;
  title: string;
  topic: string;
  level: LessonLevel;
  tags: string[];
  sentenceCount: number;
  hasMedia: boolean;
  source?: string;
  version: number;
  updatedAt: string;
}

export interface SavedVocabItem {
  id: string;
  lessonId: string;
  lessonTitle?: string;
  text: string;
  meaning: string;
  ipa?: string;
  pos?: string;
  mastered: boolean;
  savedAt: string;
  reviewCount: number;
  lastReviewedAt?: string;
  easeFactor?: number;
  intervalDays?: number;
  repetitions?: number;
  nextReviewAt?: string;
}

export interface StudyState {
  savedLessonIds: string[];
  vocab: SavedVocabItem[];
  notesByLesson: Record<string, string>;
  updatedAt: string;
}

export function toLessonIndexEntry(lesson: Lesson): LessonIndexEntry {
  const sentences = Array.isArray(lesson.sentences) ? lesson.sentences : [];
  return {
    id: lesson.id,
    title: lesson.title,
    topic: lesson.topic || 'daily',
    level: lesson.level || 'intermediate',
    tags: Array.isArray(lesson.tags) ? lesson.tags : [],
    sentenceCount: sentences.length,
    hasMedia: sentences.some((s) => Boolean(s.media)),
    source: lesson.source,
    version: lesson.version || 1,
    updatedAt: lesson.updatedAt || lesson.createdAt || new Date().toISOString()
  };
}

export function normalizeWordKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/^[^\w]+|[^\w]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitGapToTokens(segment: string): LessonToken[] {
  const parts = segment.trim().split(/\s+/).filter(Boolean);
  return parts.map((word) => ({
    text: word,
    meaning: 'Nhấn giữ để xem hoặc lưu từ này',
    ipa: undefined,
    pos: undefined
  }));
}

function findTokenMatch(lower: string, needleLower: string, fromIdx: number): number {
  if (!needleLower) return -1;
  const startsWord = /[a-z0-9]/.test(needleLower[0]);
  const endsWord = /[a-z0-9]/.test(needleLower[needleLower.length - 1]);
  let pos = fromIdx;
  while (pos < lower.length) {
    const idx = lower.indexOf(needleLower, pos);
    if (idx === -1) return -1;
    const end = idx + needleLower.length;
    const leftOk = !startsWord || idx === 0 || !/[a-z0-9]/.test(lower[idx - 1]);
    const rightOk = !endsWord || end === lower.length || !/[a-z0-9]/.test(lower[end]);
    if (leftOk && rightOk) return idx;
    pos = idx + 1;
  }
  return -1;
}

export function tokenizeSentenceFallback(en: string, existingTokens?: LessonToken[]): LessonToken[] {
  const text = (en || '').trim();
  if (!text) return [];
  if (!Array.isArray(existingTokens) || existingTokens.length === 0) {
    return splitGapToTokens(text);
  }

  const lower = text.toLowerCase();
  const result: LessonToken[] = [];
  let cursor = 0;
  let matchedCount = 0;

  const appendGap = (gap: string) => {
    if (!gap) return;
    let remaining = gap;
    if (result.length > 0 && !/^\s/.test(remaining)) {
      const m = remaining.match(/^([.,!?;:]+)(?=\s|$)/);
      if (m) {
        const last = result[result.length - 1];
        result[result.length - 1] = { ...last, text: last.text + m[1] };
        remaining = remaining.slice(m[1].length);
      }
    }
    const gapTokens = splitGapToTokens(remaining);
    if (gapTokens.length > 0) result.push(...gapTokens);
  };

  for (const tok of existingTokens) {
    const needle = (tok?.text || '').trim();
    if (!needle) continue;
    const found = findTokenMatch(lower, needle.toLowerCase(), cursor);
    if (found === -1) continue;
    appendGap(text.slice(cursor, found));
    result.push({ ...tok, text: text.slice(found, found + needle.length) });
    cursor = found + needle.length;
    matchedCount += 1;
  }

  if (matchedCount === 0) {
    return splitGapToTokens(text);
  }
  appendGap(text.slice(cursor));
  return result;
}

export function resolveStickyLessonMedia(
  sentences: LessonSentence[],
  activeIdx: number
): SentenceMedia | null {
  if (!Array.isArray(sentences) || sentences.length === 0) return null;
  const idx = Math.max(0, Math.min(activeIdx, sentences.length - 1));
  for (let i = idx; i >= 0; i--) {
    if (sentences[i]?.media) return sentences[i].media || null;
  }
  for (let i = idx + 1; i < sentences.length; i++) {
    if (sentences[i]?.media) return sentences[i].media || null;
  }
  return null;
}
