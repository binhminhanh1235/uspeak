import { useEffect, useRef } from 'preact/hooks';
import { LessonToken } from '../../shared/schema';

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const popWidth = Math.min(286, vw - 24);
  const centerX = lookup.anchorRect.left + lookup.anchorRect.width / 2;
  const left = Math.max(12, Math.min(vw - popWidth - 12, centerX - popWidth / 2));

  const placeAbove = lookup.anchorRect.top > vh * 0.42;
  const stylePos = placeAbove
    ? { bottom: `${Math.max(90, vh - lookup.anchorRect.top + 10)}px`, left: `${left}px`, width: `${popWidth}px` }
    : { top: `${Math.min(vh - 210, lookup.anchorRect.bottom + 10)}px`, left: `${left}px`, width: `${popWidth}px` };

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
