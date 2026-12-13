import { useEffect, useRef, useState } from 'preact/hooks';
import { SentenceMedia } from '../../shared/schema';
import { sanitizeSvgDom } from '../lib/sanitize-svg-dom';
import { DiagramRenderer } from './DiagramRenderer';

interface MediaLightboxProps {
  media: SentenceMedia;
  onClose: () => void;
}

export function MediaLightbox({ media, onClose }: MediaLightboxProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const clampScale = (s: number) => Math.max(1, Math.min(4, s));

  const onPointerDown = (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist, scale };
      dragStartRef.current = null;
    } else if (pointersRef.current.size === 1) {
      dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const next = clampScale((dist / Math.max(1, pinchStartRef.current.dist)) * pinchStartRef.current.scale);
      setScale(next);
    } else if (pointersRef.current.size === 1 && dragStartRef.current && scale > 1) {
      setOffset({
        x: dragStartRef.current.ox + (e.clientX - dragStartRef.current.x),
        y: dragStartRef.current.oy + (e.clientY - dragStartRef.current.y)
      });
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    if (pointersRef.current.size === 0) dragStartRef.current = null;
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setScale((prev) => {
      const next = clampScale(prev + delta);
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handleDoubleClick = () => {
    if (scale > 1) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    } else {
      setScale(2);
    }
  };

  return (
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Phóng to hình ảnh / sơ đồ"
      data-testid="media-lightbox"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lightbox-toolbar">
        <span className="lightbox-zoom-pill">{Math.round(scale * 100)}%</span>
        <div className="lightbox-actions">
          <button
            type="button"
            className="lightbox-btn"
            onClick={() => setScale((s) => clampScale(s + 0.5))}
            aria-label="Phóng to"
          >
            +
          </button>
          <button
            type="button"
            className="lightbox-btn"
            onClick={() => {
              const next = clampScale(scale - 0.5);
              setScale(next);
              if (next === 1) setOffset({ x: 0, y: 0 });
            }}
            aria-label="Thu nhỏ"
          >
            −
          </button>
          <button type="button" className="lightbox-btn close" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>
      </div>

      <div
        className="lightbox-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onDblClick={handleDoubleClick}
      >
        <div
          className="lightbox-content"
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`
          }}
        >
          {media.type === 'image' && (
            <img src={media.url} alt={media.caption || 'Lesson media'} className="lightbox-img" />
          )}
          {media.type === 'diagram' && media.diagram && <DiagramRenderer diagram={media.diagram} />}
          {media.type === 'diagram' && !media.diagram && media.url && (
            <img src={media.url} alt={media.caption || 'Lesson diagram'} className="lightbox-img" />
          )}
          {media.type === 'svg' && (
            <div
              className="lightbox-svg"
              dangerouslySetInnerHTML={{ __html: sanitizeSvgDom(media.svg) }}
            />
          )}
        </div>
      </div>

      {media.caption && <div className="lightbox-caption">{media.caption}</div>}
    </div>
  );
}
