import { useRef } from 'preact/hooks';
import { SentenceMedia } from '../../shared/schema';
import { createWheelOverscrollTracker, resolveSwipeDirection } from '../lib/device/gestures';
import { sanitizeSvgDom } from '../lib/sanitize-svg-dom';
import { DiagramRenderer } from './DiagramRenderer';

interface DynamicMediaAreaProps {
  media?: SentenceMedia | null;
  canSwitchLesson?: boolean;
  onOpenLightbox: (media: SentenceMedia) => void;
  onSwipePrevLesson: () => void;
  onSwipeNextLesson: () => void;
}

export function DynamicMediaArea({
  media,
  canSwitchLesson = true,
  onOpenLightbox,
  onSwipePrevLesson,
  onSwipeNextLesson
}: DynamicMediaAreaProps) {
  const swipeStartRef = useRef<{
    source: 'touch' | 'mouse';
    y: number;
    x: number;
    moved: boolean;
  } | null>(null);
  const wheelTrackerRef = useRef(createWheelOverscrollTracker());

  const beginDrag = (source: 'touch' | 'mouse', x: number, y: number) => {
    swipeStartRef.current = { source, y, x, moved: false };
  };

  const moveDrag = (source: 'touch' | 'mouse', x: number, y: number) => {
    const start = swipeStartRef.current;
    if (!start || start.source !== source) return;
    if (Math.abs(y - start.y) > 10 || Math.abs(x - start.x) > 10) {
      start.moved = true;
    }
  };

  const endDrag = (source: 'touch' | 'mouse', x: number, y: number) => {
    const start = swipeStartRef.current;
    if (!start || start.source !== source) return;
    swipeStartRef.current = null;
    if (!media) return;

    const dy = y - start.y;
    const dx = x - start.x;

    // TikTok/Reels style: Swipe Up = Next Lesson, Swipe Down = Previous Lesson
    if (canSwitchLesson) {
      const dir = resolveSwipeDirection(dy, dx, true, true, 56);
      if (dir === 'next') {
        onSwipeNextLesson();
        return;
      }
      if (dir === 'prev') {
        onSwipePrevLesson();
        return;
      }
    }

    if (!start.moved && Math.abs(dy) < 10 && Math.abs(dx) < 10) {
      onOpenLightbox(media);
    }
  };

  const cancelDrag = () => {
    swipeStartRef.current = null;
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 1) {
      beginDrag('touch', e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 1) {
      moveDrag('touch', e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    const t = e.changedTouches[0];
    if (t) endDrag('touch', t.clientX, t.clientY);
    else cancelDrag();
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    beginDrag('mouse', e.clientX, e.clientY);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    moveDrag('mouse', e.clientX, e.clientY);
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    endDrag('mouse', e.clientX, e.clientY);
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    cancelDrag();
  };

  const onWheel = (e: WheelEvent) => {
    if (!canSwitchLesson) return;
    const dir = wheelTrackerRef.current.handleWheel(e.deltaY, e.deltaX, e.ctrlKey, true, true);
    if (dir === 'next') onSwipeNextLesson();
    else if (dir === 'prev') onSwipePrevLesson();
  };

  const hasMedia = Boolean(media);

  return (
    <section
      className={`dynamic-media-area ${hasMedia ? 'has-media' : 'collapsed'}`}
      data-testid="dynamic-media-area"
      aria-hidden={!hasMedia}
    >
      {media && (
        <div
          className="media-frame"
          role="button"
          tabIndex={0}
          aria-label="Chạm để phóng to sơ đồ hoặc vuốt lên xuống để chuyển bài"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={cancelDrag}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onWheel={onWheel}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenLightbox(media);
            }
          }}
        >
          <div className="media-stage">
            {media.type === 'image' && (
              <img src={media.url} alt={media.caption || 'Minh họa bài học'} className="media-img" loading="eager" />
            )}

            {media.type === 'diagram' && media.diagram && <DiagramRenderer diagram={media.diagram} />}

            {media.type === 'diagram' && !media.diagram && media.url && (
              <img src={media.url} alt={media.caption || 'Sơ đồ bài học'} className="media-img" loading="eager" />
            )}

            {media.type === 'svg' && (
              <div
                className="media-svg"
                dangerouslySetInnerHTML={{ __html: sanitizeSvgDom(media.svg) }}
              />
            )}

            <span className="media-zoom-badge" aria-hidden="true">
              ⤢ Pinch to zoom
            </span>
          </div>

          {media.caption && <div className="media-caption">{media.caption}</div>}
        </div>
      )}
    </section>
  );
}
