import { describe, expect, it } from 'vitest';
import { createWheelOverscrollTracker, resolveSwipeDirection } from '../src/lib/device/gestures';

describe('uSpeak Lesson Switch Gestures (TikTok/Reels direction)', () => {
  it('resolves swipe direction on short content (atTop && atBottom)', () => {
    expect(resolveSwipeDirection(-80, 5, true, true)).toBe('next');
    expect(resolveSwipeDirection(80, -5, true, true)).toBe('prev');
    expect(resolveSwipeDirection(-40, 0, true, true)).toBeNull();
    expect(resolveSwipeDirection(40, 0, true, true)).toBeNull();
  });

  it('respects scroll edges on overflowing content', () => {
    expect(resolveSwipeDirection(80, 0, true, false)).toBe('prev');
    expect(resolveSwipeDirection(-80, 0, true, false)).toBeNull();

    expect(resolveSwipeDirection(-80, 0, false, true)).toBe('next');
    expect(resolveSwipeDirection(80, 0, false, true)).toBeNull();

    expect(resolveSwipeDirection(-80, 0, false, false)).toBeNull();
    expect(resolveSwipeDirection(80, 0, false, false)).toBeNull();
  });

  it('ignores horizontal-dominant swipes', () => {
    expect(resolveSwipeDirection(-70, 100, true, true)).toBeNull();
    expect(resolveSwipeDirection(70, -100, true, true)).toBeNull();
  });

  it('accumulates wheel overscroll with cooldown and direction reset', () => {
    const tracker = createWheelOverscrollTracker({
      threshold: 110,
      cooldownMs: 700,
      idleResetMs: 240
    });

    // Scroll down at bottom -> next
    expect(tracker.handleWheel(50, 0, false, true, true, 1000)).toBeNull();
    expect(tracker.handleWheel(40, 0, false, true, true, 1040)).toBeNull();
    expect(tracker.handleWheel(30, 0, false, true, true, 1080)).toBe('next');

    // Inertia during 700ms cooldown is ignored
    expect(tracker.handleWheel(150, 0, false, true, true, 1200)).toBeNull();
    expect(tracker.handleWheel(150, 0, false, true, true, 1600)).toBeNull();

    // After cooldown, scroll up at top -> prev
    expect(tracker.handleWheel(-60, 0, false, true, true, 1900)).toBeNull();
    expect(tracker.handleWheel(-60, 0, false, true, true, 1940)).toBe('prev');
  });

  it('ignores pinch-zoom (ctrlKey), horizontal wheel, and mid-content scrolling', () => {
    const tracker = createWheelOverscrollTracker({ threshold: 100 });

    expect(tracker.handleWheel(200, 0, true, true, true, 1000)).toBeNull();
    expect(tracker.handleWheel(50, 80, false, true, true, 1100)).toBeNull();

    // Scrolling inside content resets accumulation
    expect(tracker.handleWheel(80, 0, false, true, true, 1200)).toBeNull();
    expect(tracker.handleWheel(80, 0, false, false, false, 1250)).toBeNull();
    expect(tracker.handleWheel(50, 0, false, true, true, 1300)).toBeNull();
  });
});
