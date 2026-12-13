import { useEffect, useRef, useState } from 'preact/hooks';
import {
  Lesson,
  LessonSentence,
  LessonToken,
  normalizeWordKey,
  tokenizeSentenceFallback
} from '../../shared/schema';
import {
  LessonSwipeDirection,
  createWheelOverscrollTracker,
  resolveSwipeDirection
} from '../lib/device/gestures';
import { ActiveTokenLookup } from './TokenPopover';

interface TranscriptAreaProps {
  lesson: Lesson;
  activeSentenceIdx: number;
  replayNonce?: number;
  activeKaraokeTokenIdx: number;
  isPlaying: boolean;
  blindListening: boolean;
  activeLookup: ActiveTokenLookup | null;
  savedVocabKeys: Set<string>;
  canSwitchLesson?: boolean;
  onSelectSentence: (idx: number) => void;
  onTokenHoldLookup: (lookup: ActiveTokenLookup) => void;
  onSwipePrevLesson: () => void;
  onSwipeNextLesson: () => void;
}

export function TranscriptArea({
  lesson,
  activeSentenceIdx,
  replayNonce = 0,
  activeKaraokeTokenIdx,
  isPlaying,
  blindListening,
  activeLookup,
  savedVocabKeys,
  canSwitchLesson = true,
  onSelectSentence,
  onTokenHoldLookup,
  onSwipePrevLesson,
  onSwipeNextLesson
}: TranscriptAreaProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const holdTimerRef = useRef<any>(null);
  const animTimerRef = useRef<any>(null);
  const prevNavRef = useRef<{ lessonId: string; idx: number; replayNonce: number }>({
    lessonId: lesson.id,
    idx: activeSentenceIdx,
    replayNonce
  });
  const [poppingEntry, setPoppingEntry] = useState<{ sentence: LessonSentence; key: string } | null>(null);
  const [pushingInIdx, setPushingInIdx] = useState<number | null>(null);
  const pointerOriginRef = useRef<{ x: number; y: number; triggered: boolean; moved: boolean } | null>(null);
  const overscrollRef = useRef<{
    active: boolean;
    source: 'touch' | 'mouse' | null;
    startX: number;
    startY: number;
    atTop: boolean;
    atBottom: boolean;
    moved: boolean;
  }>({
    active: false,
    source: null,
    startX: 0,
    startY: 0,
    atTop: false,
    atBottom: false,
    moved: false
  });
  const pullHintRef = useRef<LessonSwipeDirection | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const wheelTrackerRef = useRef(createWheelOverscrollTracker());
  const [pullHint, setPullHint] = useState<LessonSwipeDirection | null>(null);
  const [revealedBlindIds, setRevealedBlindIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setRevealedBlindIds(new Set());
  }, [lesson.id]);

  useEffect(() => {
    const prev = prevNavRef.current;
    if (animTimerRef.current) {
      clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }

    if (lesson.id !== prev.lessonId) {
      setPoppingEntry(null);
      setPushingInIdx(null);
      if (containerRef.current) containerRef.current.scrollTop = 0;
    } else if (activeSentenceIdx > prev.idx) {
      const poppedSentence = lesson.sentences[prev.idx];
      if (poppedSentence) {
        setPoppingEntry({ sentence: poppedSentence, key: `${lesson.id}-${prev.idx}-${Date.now()}` });
      }
      setPushingInIdx(null);
      if (containerRef.current) {
        containerRef.current.scrollTo?.({ top: 0, behavior: 'smooth' });
      }
      animTimerRef.current = setTimeout(() => {
        setPoppingEntry(null);
        animTimerRef.current = null;
      }, 280);
    } else if (replayNonce > prev.replayNonce && prev.idx === lesson.sentences.length - 1) {
      const poppedSentence = lesson.sentences[prev.idx];
      if (poppedSentence) {
        setPoppingEntry({ sentence: poppedSentence, key: `${lesson.id}-${prev.idx}-replay-${Date.now()}` });
      }
      setPushingInIdx(null);
      if (containerRef.current) {
        containerRef.current.scrollTo?.({ top: 0, behavior: 'smooth' });
      }
      animTimerRef.current = setTimeout(() => {
        setPoppingEntry(null);
        animTimerRef.current = null;
      }, 280);
    } else if (activeSentenceIdx < prev.idx) {
      setPoppingEntry(null);
      setPushingInIdx(activeSentenceIdx);
      if (containerRef.current) {
        containerRef.current.scrollTo?.({ top: 0, behavior: 'smooth' });
      }
      animTimerRef.current = setTimeout(() => {
        setPushingInIdx(null);
        animTimerRef.current = null;
      }, 240);
    }

    prevNavRef.current = { lessonId: lesson.id, idx: activeSentenceIdx, replayNonce };
    return () => {
      if (animTimerRef.current) {
        clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
    };
  }, [lesson.id, lesson.sentences, activeSentenceIdx, replayNonce]);

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleTokenPointerDown = (
    e: PointerEvent,
    sentenceId: string,
    token: LessonToken
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const targetEl = e.currentTarget as HTMLElement;
    pointerOriginRef.current = { x: e.clientX, y: e.clientY, triggered: false, moved: false };

    clearHoldTimer();
    holdTimerRef.current = setTimeout(() => {
      const rect = targetEl.getBoundingClientRect();
      if (pointerOriginRef.current) {
        pointerOriginRef.current.triggered = true;
      }
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(18);
        } catch {}
      }
      onTokenHoldLookup({
        lessonId: lesson.id,
        sentenceId,
        token,
        anchorRect: {
          top: rect.top,
          left: rect.left,
          bottom: rect.bottom,
          width: rect.width
        }
      });
    }, 300);
  };

  const handleTokenKeyDown = (
    e: KeyboardEvent,
    sentenceId: string,
    token: LessonToken,
    tIdx: number
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      const targetEl = e.currentTarget as HTMLElement;
      const rect = targetEl.getBoundingClientRect();
      onTokenHoldLookup({
        lessonId: lesson.id,
        sentenceId,
        token,
        anchorRect: {
          top: rect.top,
          left: rect.left,
          bottom: rect.bottom,
          width: rect.width
        }
      });
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const parent = (e.currentTarget as HTMLElement).parentElement;
      if (!parent) return;
      const items = Array.from(parent.querySelectorAll<HTMLElement>('.token-span'));
      const nextIdx = e.key === 'ArrowRight' ? tIdx + 1 : tIdx - 1;
      if (nextIdx >= 0 && nextIdx < items.length) {
        e.preventDefault();
        items[nextIdx].focus();
      }
    }
  };

  const handleTokenPointerMove = (e: PointerEvent) => {
    if (!pointerOriginRef.current) return;
    const dx = Math.abs(e.clientX - pointerOriginRef.current.x);
    const dy = Math.abs(e.clientY - pointerOriginRef.current.y);
    if (dx > 10 || dy > 10) {
      clearHoldTimer();
      pointerOriginRef.current.moved = true;
    }
  };

  const handleTokenPointerEnd = (e: PointerEvent, sentenceIdx: number) => {
    clearHoldTimer();
    const wasTriggered = pointerOriginRef.current?.triggered;
    const wasMoved = pointerOriginRef.current?.moved;
    pointerOriginRef.current = null;
    if (wasTriggered) {
      e.stopPropagation();
      return;
    }
    if (wasMoved || Date.now() < suppressClickUntilRef.current) {
      return;
    }
    // Quick tap selects sentence
    onSelectSentence(sentenceIdx);
  };

  // Overscroll / Pull-to-Switch handlers (touch + mouse drag + wheel)
  const setHint = (next: LessonSwipeDirection | null) => {
    if (pullHintRef.current !== next) {
      pullHintRef.current = next;
      setPullHint(next);
    }
  };

  const getScrollEdges = () => {
    const el = containerRef.current;
    if (!el) return { atTop: true, atBottom: true };
    return {
      atTop: el.scrollTop <= 1,
      atBottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 2
    };
  };

  const beginDrag = (source: 'touch' | 'mouse', x: number, y: number) => {
    const { atTop, atBottom } = getScrollEdges();
    overscrollRef.current = {
      active: true,
      source,
      startX: x,
      startY: y,
      atTop,
      atBottom,
      moved: false
    };
    setHint(null);
  };

  const moveDrag = (source: 'touch' | 'mouse', x: number, y: number) => {
    const state = overscrollRef.current;
    if (!state.active || state.source !== source) return;
    const dx = x - state.startX;
    const dy = y - state.startY;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      state.moved = true;
    }
    if (!canSwitchLesson) {
      setHint(null);
      return;
    }
    setHint(resolveSwipeDirection(dy, dx, state.atTop, state.atBottom, 64));
  };

  const endDrag = (source: 'touch' | 'mouse') => {
    const state = overscrollRef.current;
    if (!state.active || state.source !== source) return;
    const hint = pullHintRef.current;
    const moved = state.moved;
    overscrollRef.current.active = false;
    overscrollRef.current.source = null;
    setHint(null);
    if (moved || hint) {
      suppressClickUntilRef.current = Date.now() + 260;
    }
    if (hint === 'next') onSwipeNextLesson();
    else if (hint === 'prev') onSwipePrevLesson();
  };

  const cancelDrag = () => {
    overscrollRef.current.active = false;
    overscrollRef.current.source = null;
    setHint(null);
  };

  const handleContainerTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 1) {
      beginDrag('touch', e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleContainerTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 1) {
      moveDrag('touch', e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleContainerTouchEnd = () => {
    endDrag('touch');
  };

  const handleContainerPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    beginDrag('mouse', e.clientX, e.clientY);
  };

  const handleContainerPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    moveDrag('mouse', e.clientX, e.clientY);
  };

  const handleContainerPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    endDrag('mouse');
  };

  const handleContainerPointerCancel = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    cancelDrag();
  };

  const handleContainerWheel = (e: WheelEvent) => {
    if (!canSwitchLesson) return;
    const { atTop, atBottom } = getScrollEdges();
    const dir = wheelTrackerRef.current.handleWheel(
      e.deltaY,
      e.deltaX,
      e.ctrlKey,
      atTop,
      atBottom
    );
    if (dir === 'next') onSwipeNextLesson();
    else if (dir === 'prev') onSwipePrevLesson();
  };

  const toggleRevealBlind = (e: Event, sentenceId: string) => {
    if (!blindListening) return;
    e.stopPropagation();
    setRevealedBlindIds((prev) => {
      const next = new Set(prev);
      if (next.has(sentenceId)) next.delete(sentenceId);
      else next.add(sentenceId);
      return next;
    });
  };

  return (
    <div
      ref={containerRef}
      className="transcript-area"
      data-testid="transcript-area"
      onTouchStart={handleContainerTouchStart}
      onTouchMove={handleContainerTouchMove}
      onTouchEnd={handleContainerTouchEnd}
      onTouchCancel={cancelDrag}
      onPointerDown={handleContainerPointerDown}
      onPointerMove={handleContainerPointerMove}
      onPointerUp={handleContainerPointerUp}
      onPointerCancel={handleContainerPointerCancel}
      onWheel={handleContainerWheel}
    >
      {pullHint && (
        <div className="pull-switch-anchor" aria-hidden="true">
          <div className={`pull-switch-pill ${pullHint}`} data-testid="pull-switch-pill">
            {pullHint === 'next' ? '↑ Thả để sang bài tiếp theo' : '↓ Thả để lùi bài trước'}
          </div>
        </div>
      )}

      {activeSentenceIdx > 0 && (
        <div className="stack-progress-bar" data-testid="stack-progress-bar">
          <button
            type="button"
            className="stack-undo-btn"
            onClick={() => onSelectSentence(Math.max(0, activeSentenceIdx - 1))}
            data-testid="stack-undo-btn"
          >
            ↩ Câu trước
            <span className="stack-done-count">
              ({activeSentenceIdx}/{lesson.sentences.length} đã xong)
            </span>
          </button>
          <button
            type="button"
            className="stack-reset-btn"
            onClick={() => onSelectSentence(0)}
            data-testid="stack-reset-btn"
          >
            ↺ Từ đầu
          </button>
        </div>
      )}

      <div className="transcript-list sentence-stack">
        {poppingEntry && (
          <div
            key={poppingEntry.key}
            className="sentence-block sentence-popping-out"
            aria-hidden="true"
            data-testid="sentence-popping-out"
          >
            <div className="sentence-en">
              {tokenizeSentenceFallback(poppingEntry.sentence.en, poppingEntry.sentence.tokens).map(
                (tok, tIdx) => (
                  <span key={`pop-${tIdx}`} className="token-span">
                    {tok.text}{' '}
                  </span>
                )
              )}
            </div>
            <div className="sentence-vi">{poppingEntry.sentence.vi}</div>
          </div>
        )}

        {lesson.sentences.slice(activeSentenceIdx).map((sentence, offset) => {
          const sIdx = activeSentenceIdx + offset;
          const isActive = offset === 0;
          const isPushingIn = pushingInIdx === sIdx;
          const tokens = tokenizeSentenceFallback(sentence.en, sentence.tokens);
          const isViBlurred = blindListening && !revealedBlindIds.has(sentence.id);

          return (
            <div
              key={sentence.id}
              className={`sentence-block ${isActive ? 'active stack-top' : 'stack-upcoming'} ${
                isPushingIn ? 'sentence-pushing-in' : ''
              }`}
              data-testid={`sentence-${sentence.id}`}
              onClick={() => {
                if (Date.now() < suppressClickUntilRef.current) return;
                onSelectSentence(sIdx);
              }}
            >
              <div className="sentence-en">
                {tokens.map((tok, tIdx) => {
                  const isLookedUp =
                    activeLookup?.sentenceId === sentence.id && activeLookup?.token.text === tok.text;
                  const isKaraoke = isActive && isPlaying && tIdx === activeKaraokeTokenIdx;
                  const isSavedWord = savedVocabKeys.has(normalizeWordKey(tok.text));

                  return (
                      <span
                      key={`${sentence.id}-t-${tIdx}`}
                      role="button"
                      tabIndex={0}
                      aria-haspopup="dialog"
                      aria-label={`Tra từ ${tok.text}`}
                      className={`token-span ${isLookedUp ? 'lookup-active' : ''} ${
                        isKaraoke ? 'karaoke-active' : ''
                      } ${isSavedWord ? 'is-saved' : ''}`}
                      data-testid={`token-${sentence.id}-${tIdx}`}
                      onPointerDown={(e) => handleTokenPointerDown(e as any, sentence.id, tok)}
                      onPointerMove={(e) => handleTokenPointerMove(e as any)}
                      onPointerUp={(e) => handleTokenPointerEnd(e as any, sIdx)}
                      onPointerCancel={() => {
                        clearHoldTimer();
                        pointerOriginRef.current = null;
                      }}
                      onKeyDown={(e) => handleTokenKeyDown(e as any, sentence.id, tok, tIdx)}
                      onContextMenu={(e) => e.preventDefault()}
                    >
                      {tok.text}{' '}
                    </span>
                  );
                })}
              </div>

              <div
                className={`sentence-vi ${isViBlurred ? 'blind-blurred' : ''}`}
                role={blindListening ? 'button' : undefined}
                tabIndex={blindListening ? 0 : undefined}
                aria-expanded={blindListening ? !isViBlurred : undefined}
                onClick={(e) => toggleRevealBlind(e, sentence.id)}
                onKeyDown={(e) => {
                  if (blindListening && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    toggleRevealBlind(e as any, sentence.id);
                  }
                }}
                title={isViBlurred ? 'Chạm để hé lộ bản dịch' : undefined}
              >
                {sentence.vi}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
