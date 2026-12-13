import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LessonToken } from '../../shared/schema';
import { useFocusTrap } from '../lib/useFocusTrap';

export interface ActiveTokenLookup {
  lessonId: string;
  sentenceId: string;
  token: LessonToken;
  anchorRect: { top: number; left: number; bottom: number; width: number };
}

interface TokenPopoverProps {
  lookup: ActiveTokenLookup;
  isSaved: boolean;
  onSpeakToken: (text: string) => void;
  onToggleSave: (token: LessonToken) => void;
  onClose: () => void;
}

export function TokenPopover({
  lookup,
  isSaved,
  onSpeakToken,
  onToggleSave,
  onClose
}: TokenPopoverProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, cardRef);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const shellEl = typeof document !== 'undefined' ? document.querySelector('.app-shell') : null;
  const shellRect = shellEl ? shellEl.getBoundingClientRect() : { left: 0, right: vw, width: vw };
  const boundLeft = Math.max(0, shellRect.left);
  const boundRight = Math.min(vw, shellRect.right);
  const popWidth = Math.min(286, boundRight - boundLeft - 24);
  const centerX = lookup.anchorRect.left + lookup.anchorRect.width / 2;
  const left = Math.max(boundLeft + 12, Math.min(boundRight - popWidth - 12, centerX - popWidth / 2));

  const placeAbove = lookup.anchorRect.top > vh * 0.42;
  const initialTop = placeAbove
    ? Math.max(12, lookup.anchorRect.top - 180)
    : Math.min(vh - 210, lookup.anchorRect.bottom + 10);

  const [clampedTop, setClampedTop] = useState<number>(initialTop);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const cardH = el.getBoundingClientRect().height || 170;
    const preferredTop = placeAbove
      ? lookup.anchorRect.top - cardH - 10
      : lookup.anchorRect.bottom + 10;
    const safeTop = Math.max(12, Math.min(vh - cardH - 12, preferredTop));
    setClampedTop(safeTop);
  }, [lookup, placeAbove, vh]);

  const stylePos = {
    top: `${clampedTop}px`,
    left: `${left}px`,
    width: `${popWidth}px`
  };

  return (
    <div
      className="token-popover-backdrop"
      data-testid="token-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={cardRef}
        className="token-popover-card"
        style={stylePos}
        role="dialog"
        aria-modal="true"
        aria-label={`Tra từ ${lookup.token.text}`}
        data-testid="token-popover"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="token-popover-head">
          <div className="token-popover-word">
            <span>{lookup.token.text}</span>
            {lookup.token.pos && <span className="token-pos">({lookup.token.pos})</span>}
          </div>
          {lookup.token.ipa && <div className="token-ipa">{lookup.token.ipa}</div>}
        </div>

        <div className="token-meaning">{lookup.token.meaning}</div>

        <div className="token-popover-actions">
          <button
            type="button"
            className="token-action-btn"
            onClick={() => onSpeakToken(lookup.token.text)}
            data-testid="popover-speak-btn"
          >
            🔊 Phát âm
          </button>
          <button
            type="button"
            className={`token-action-btn primary ${isSaved ? 'saved' : ''}`}
            onClick={() => onToggleSave(lookup.token)}
            data-testid="popover-save-btn"
          >
            {isSaved ? '✓ Đã lưu' : '★ Lưu từ'}
          </button>
        </div>

        <div className="token-pause-pill">⏸ Tạm dừng tra từ (Tap &amp; Hold)</div>
      </div>
    </div>
  );
}
