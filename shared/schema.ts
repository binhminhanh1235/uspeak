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

export function tokenizeSentenceFallback(en: string, existingTokens?: LessonToken[]): LessonToken[] {
  if (Array.isArray(existingTokens) && existingTokens.length > 0) {
    return existingTokens;
  }
  const parts = en.trim().split(/\s+/).filter(Boolean);
  return parts.map((word) => ({
    text: word,
    meaning: 'Nhấn giữ để xem hoặc lưu từ này',
    ipa: undefined,
    pos: undefined
  }));
}
