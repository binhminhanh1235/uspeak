import { describe, expect, it } from 'vitest';
import { SavedVocabItem } from '../shared/schema';
import {
  DAY_MS,
  MIN_EASE_FACTOR,
  computeNextReview,
  formatDueStatus,
  isCardDue,
  previewRatingIntervals,
  sortVocabBySrs
} from '../shared/srs';

function makeCard(overrides: Partial<SavedVocabItem> = {}): SavedVocabItem {
  return {
    id: 'v-1',
    lessonId: 'lesson-01-building-myself',
    text: 'focused on',
    meaning: 'tập trung vào',
    mastered: false,
    savedAt: '2026-12-13T00:00:00.000Z',
    reviewCount: 0,
    ...overrides
  };
}

describe('uSpeak SM-2 Spaced Repetition', () => {
  const NOW = Date.parse('2026-12-13T10:00:00.000Z');

  it('progresses intervals 1d -> 6d -> 15d and marks mastered on 3rd good', () => {
    let card = makeCard();
    card = computeNextReview(card, 'good', NOW);
    expect(card.repetitions).toBe(1);
    expect(card.intervalDays).toBe(1);
    expect(card.mastered).toBe(false);
    expect(isCardDue(card, NOW)).toBe(false);

    card = computeNextReview(card, 'good', NOW + 1 * DAY_MS);
    expect(card.repetitions).toBe(2);
    expect(card.intervalDays).toBe(6);
    expect(card.mastered).toBe(false);

    card = computeNextReview(card, 'good', NOW + 7 * DAY_MS);
    expect(card.repetitions).toBe(3);
    expect(card.intervalDays).toBeGreaterThanOrEqual(14);
    expect(card.mastered).toBe(true);
  });

  it('resets repetitions and schedules 10 minutes on again', () => {
    const reviewed = makeCard({
      repetitions: 3,
      intervalDays: 14,
      mastered: true,
      reviewCount: 3
    });
    const reset = computeNextReview(reviewed, 'again', NOW);
    expect(reset.repetitions).toBe(0);
    expect(reset.intervalDays).toBe(0);
    expect(reset.mastered).toBe(false);
    expect(Date.parse(reset.nextReviewAt!) - NOW).toBe(10 * 60_000);
  });

  it('clamps easeFactor at MIN_EASE_FACTOR (1.3)', () => {
    let card = makeCard({ easeFactor: 1.35 });
    card = computeNextReview(card, 'again', NOW);
    card = computeNextReview(card, 'again', NOW + 600_000);
    expect(card.easeFactor).toBe(MIN_EASE_FACTOR);
  });

  it('handles legacy items without nextReviewAt', () => {
    const unreviewedLegacy = makeCard();
    expect(isCardDue(unreviewedLegacy, NOW)).toBe(true);
    expect(formatDueStatus(unreviewedLegacy, NOW)).toEqual({
      label: 'Mới lưu • Cần ôn',
      tone: 'due'
    });

    const masteredLegacy = makeCard({
      mastered: true,
      reviewCount: 1,
      lastReviewedAt: new Date(NOW - DAY_MS).toISOString()
    });
    expect(isCardDue(masteredLegacy, NOW)).toBe(false);
  });

  it('sorts due/overdue items ahead of future scheduled items', () => {
    const futureFar = makeCard({
      id: 'far',
      nextReviewAt: new Date(NOW + 5 * DAY_MS).toISOString(),
      lastReviewedAt: new Date(NOW - DAY_MS).toISOString()
    });
    const futureSoon = makeCard({
      id: 'soon',
      nextReviewAt: new Date(NOW + 1 * DAY_MS).toISOString(),
      lastReviewedAt: new Date(NOW - DAY_MS).toISOString()
    });
    const newDue = makeCard({
      id: 'new-due',
      savedAt: new Date(NOW - 60_000).toISOString()
    });
    const overdue = makeCard({
      id: 'overdue',
      lastReviewedAt: new Date(NOW - 3 * DAY_MS).toISOString(),
      nextReviewAt: new Date(NOW - 2 * DAY_MS).toISOString()
    });

    const sorted = sortVocabBySrs([futureFar, newDue, futureSoon, overdue], NOW);
    expect(sorted.map((x) => x.id)).toEqual(['overdue', 'new-due', 'soon', 'far']);
  });

  it('previews readable Vietnamese intervals for rating buttons', () => {
    const fresh = makeCard();
    expect(previewRatingIntervals(fresh, NOW)).toEqual({
      again: '10 phút',
      hard: '12 giờ',
      good: '1 ngày'
    });
  });
});
