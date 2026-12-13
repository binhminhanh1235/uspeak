export type LessonSwipeDirection = 'next' | 'prev';

export function resolveSwipeDirection(
  dy: number,
  dx: number,
  atTop: boolean,
  atBottom: boolean,
  threshold = 64
): LessonSwipeDirection | null {
  if (Math.abs(dy) <= Math.abs(dx) * 1.15) return null;
  if (dy < -threshold && atBottom) return 'next';
  if (dy > threshold && atTop) return 'prev';
  return null;
}

export interface WheelOverscrollOptions {
  threshold?: number;
  cooldownMs?: number;
  idleResetMs?: number;
}

export function createWheelOverscrollTracker(opts?: WheelOverscrollOptions) {
  const threshold = opts?.threshold ?? 110;
  const cooldownMs = opts?.cooldownMs ?? 700;
  const idleResetMs = opts?.idleResetMs ?? 240;

  let accum = 0;
  let lastEventAt = 0;
  let lockedUntil = 0;

  return {
    handleWheel(
      deltaY: number,
      deltaX: number,
      ctrlKey: boolean,
      atTop: boolean,
      atBottom: boolean,
      now = Date.now()
    ): LessonSwipeDirection | null {
      if (ctrlKey || Math.abs(deltaY) < 1 || Math.abs(deltaX) > Math.abs(deltaY)) {
        return null;
      }
      if (now < lockedUntil) {
        return null;
      }

      const isOverscrollDown = deltaY > 0 && atBottom;
      const isOverscrollUp = deltaY < 0 && atTop;
      if (!isOverscrollDown && !isOverscrollUp) {
        accum = 0;
        return null;
      }

      if (
        now - lastEventAt > idleResetMs ||
        (accum > 0 && deltaY < 0) ||
        (accum < 0 && deltaY > 0)
      ) {
        accum = 0;
      }

      lastEventAt = now;
      accum += deltaY;

      if (accum >= threshold) {
        accum = 0;
        lockedUntil = now + cooldownMs;
        return 'next';
      }
      if (accum <= -threshold) {
        accum = 0;
        lockedUntil = now + cooldownMs;
        return 'prev';
      }
      return null;
    },
    reset() {
      accum = 0;
      lastEventAt = 0;
      lockedUntil = 0;
    }
  };
}
