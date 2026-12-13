import { useRef } from 'preact/hooks';
import { SentenceMedia } from '../../shared/schema';
import { sanitizeSvgDom } from '../lib/sanitize-svg-dom';
import { DiagramRenderer } from './DiagramRenderer';

interface DynamicMediaAreaProps {
  media?: SentenceMedia | null;
  onOpenLightbox: (media: SentenceMedia) => void;
  onSwipePrevLesson: () => void;
  onSwipeNextLesson: () => void;
}

export function DynamicMediaArea({
  media,
  onOpenLightbox,
  onSwipePrevLesson,
  onSwipeNextLesson
}: DynamicMediaAreaProps) {
  const swipeStartRef = useRef<{ y: number; x: number; moved: boolean } | null>(null);

  const onPointerDown = (e: PointerEvent) => {
    swipeStartRef.current = { y: e.clientY, x: e.clientX, moved: false };
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!swipeStartRef.current) return;
    if (Math.abs(e.clientY - swipeStartRef.current.y) > 12) {
      swipeStartRef.current.moved = true;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !media) return;

    const dy = e.clientY - start.y;
    const dx = Math.abs(e.clientX - start.x);

    // Swipe Up = Previous Lesson, Swipe Down = Next Lesson
    if (Math.abs(dy) > 56 && Math.abs(dy) > dx * 1.3) {
      if (dy < 0) onSwipePrevLesson();
      else onSwipeNextLesson();
      return;
    }

    if (!start.moved && Math.abs(dy) < 10) {
      onOpenLightbox(media);
    }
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
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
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
