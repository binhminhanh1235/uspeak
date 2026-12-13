import { SavedVocabItem } from './schema';

export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export const DEFAULT_EASE_FACTOR = 2.5;
export const MIN_EASE_FACTOR = 1.3;
export const DAY_MS = 86_400_000;

const RATING_QUALITY: Record<SrsRating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5
};

/**
 * Resolve next review timestamp in ms, supporting legacy items without nextReviewAt.
 */
export function getEffectiveNextReviewMs(item: SavedVocabItem): number {
  if (item.nextReviewAt) {
    const parsed = Date.parse(item.nextReviewAt);
    if (!Number.isNaN(parsed)) return parsed;
  }

  if (!item.lastReviewedAt) {
    return 0;
  }

  const lastMs = Date.parse(item.lastReviewedAt);
  if (Number.isNaN(lastMs)) return 0;

  if (item.mastered) {
    const days = Math.max(3, (item.reviewCount || 1) * 3);
    return lastMs + days * DAY_MS;
  }

  return lastMs + 0.5 * DAY_MS;
}

export function isCardDue(item: SavedVocabItem, nowMs = Date.now()): boolean {
  if (item.repetitions === 0 && item.intervalDays === 0 && item.lastReviewedAt) {
    return true;
  }
  return getEffectiveNextReviewMs(item) <= nowMs;
}

/**
 * Compute updated SavedVocabItem after an SM-2 review rating.
 */
export function computeNextReview(
  item: SavedVocabItem,
  rating: SrsRating,
  nowMs = Date.now()
): SavedVocabItem {
  const q = RATING_QUALITY[rating];
  const prevEf = typeof item.easeFactor === 'number' ? item.easeFactor : DEFAULT_EASE_FACTOR;
  const prevReps = typeof item.repetitions === 'number' ? item.repetitions : 0;
  const prevInterval = typeof item.intervalDays === 'number' ? item.intervalDays : 0;

  const rawEf = prevEf + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  const nextEf = Math.max(MIN_EASE_FACTOR, Number(rawEf.toFixed(2)));

  let repetitions = prevReps;
  let intervalDays = prevInterval;
  let nextMs = nowMs;
  let mastered = item.mastered;

  if (rating === 'again') {
    repetitions = 0;
    intervalDays = 0;
    nextMs = nowMs + 10 * 60_000;
    mastered = false;
  } else if (rating === 'hard') {
    repetitions = prevReps + 1;
    intervalDays = prevReps === 0 ? 0.5 : Math.max(1, Math.round(prevInterval * 1.2));
    nextMs = nowMs + intervalDays * DAY_MS;
    mastered = false;
  } else if (rating === 'good') {
    repetitions = prevReps + 1;
    if (prevReps === 0) intervalDays = 1;
    else if (prevReps === 1) intervalDays = 6;
    else intervalDays = Math.max(1, Math.round(prevInterval * nextEf));
    nextMs = nowMs + intervalDays * DAY_MS;
    mastered = repetitions >= 3 && intervalDays >= 6;
  } else {
    repetitions = prevReps + 1;
    if (prevReps === 0) intervalDays = 4;
    else intervalDays = Math.max(2, Math.round(prevInterval * nextEf * 1.3));
    nextMs = nowMs + intervalDays * DAY_MS;
    mastered = true;
  }

  return {
    ...item,
    mastered,
    reviewCount: (item.reviewCount || 0) + 1,
    lastReviewedAt: new Date(nowMs).toISOString(),
    easeFactor: nextEf,
    intervalDays,
    repetitions,
    nextReviewAt: new Date(nextMs).toISOString()
  };
}

/**
 * Pure non-mutating sort: due/overdue items first, then future items by earliest nextReviewAt.
 */
export function sortVocabBySrs(items: SavedVocabItem[], nowMs = Date.now()): SavedVocabItem[] {
  return [...items].sort((a, b) => {
    const aDue = isCardDue(a, nowMs);
    const bDue = isCardDue(b, nowMs);

    if (aDue !== bDue) return aDue ? -1 : 1;

    if (aDue && bDue) {
      const aReviewed = Boolean(a.lastReviewedAt);
      const bReviewed = Boolean(b.lastReviewedAt);
      if (aReviewed !== bReviewed) return aReviewed ? -1 : 1;

      if (aReviewed && bReviewed) {
        return getEffectiveNextReviewMs(a) - getEffectiveNextReviewMs(b);
      }

      const aSaved = Date.parse(a.savedAt) || 0;
      const bSaved = Date.parse(b.savedAt) || 0;
      return bSaved - aSaved;
    }

    return getEffectiveNextReviewMs(a) - getEffectiveNextReviewMs(b);
  });
}

export function formatIntervalLabel(intervalDays: number, isAgain = false): string {
  if (isAgain || intervalDays <= 0) return '10 phút';
  if (intervalDays < 1) {
    const hours = Math.max(1, Math.round(intervalDays * 24));
    return `${hours} giờ`;
  }
  const rounded = Math.round(intervalDays);
  if (rounded < 14) return `${rounded} ngày`;
  if (rounded < 30) return `${Math.round(rounded / 7)} tuần`;
  return `${Math.round(rounded / 30)} tháng`;
}

export function previewRatingIntervals(
  item: SavedVocabItem,
  nowMs = Date.now()
): { again: string; hard: string; good: string } {
  const hardNext = computeNextReview(item, 'hard', nowMs);
  const goodNext = computeNextReview(item, 'good', nowMs);
  return {
    again: formatIntervalLabel(0, true),
    hard: formatIntervalLabel(hardNext.intervalDays || 0.5),
    good: formatIntervalLabel(goodNext.intervalDays || 1)
  };
}

export function formatDueStatus(
  item: SavedVocabItem,
  nowMs = Date.now()
): { label: string; tone: 'due' | 'soon' | 'scheduled' } {
  if (!item.lastReviewedAt && !item.nextReviewAt) {
    return { label: 'Mới lưu • Cần ôn', tone: 'due' };
  }

  const nextMs = getEffectiveNextReviewMs(item);
  const diffMs = nextMs - nowMs;

  if (diffMs <= 0 || (item.repetitions === 0 && item.intervalDays === 0 && item.lastReviewedAt)) {
    if (!item.lastReviewedAt) {
      return { label: 'Mới lưu • Cần ôn', tone: 'due' };
    }
    const overdueDays = Math.floor(Math.max(0, -diffMs) / DAY_MS);
    if (overdueDays >= 1) {
      return { label: `Quá hạn ${overdueDays} ngày`, tone: 'due' };
    }
    return { label: 'Cần ôn ngay', tone: 'due' };
  }

  if (diffMs < DAY_MS - 60_000) {
    const hours = Math.max(1, Math.round(diffMs / 3_600_000));
    return { label: `Ôn sau ${hours} giờ`, tone: 'soon' };
  }

  const days = Math.max(1, Math.round(diffMs / DAY_MS));
  return { label: `Ôn sau ${days} ngày`, tone: 'scheduled' };
}
