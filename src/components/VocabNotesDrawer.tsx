import { useEffect, useRef, useState } from 'preact/hooks';
import { SavedVocabItem } from '../../shared/schema';
import { useFocusTrap } from '../lib/useFocusTrap';
import {
  SrsRating,
  formatDueStatus,
  isCardDue,
  previewRatingIntervals,
  sortVocabBySrs
} from '../../shared/srs';

interface VocabNotesDrawerProps {
  isOpen: boolean;
  lessonId: string;
  lessonTitle: string;
  vocab: SavedVocabItem[];
  notes: string;
  onClose: () => void;
  onSpeakWord: (text: string) => void;
  onToggleMastered: (id: string) => void;
  onDeleteVocab: (id: string) => void;
  onReviewVocab: (id: string, rating: SrsRating) => void;
  onChangeNotes: (notes: string) => void;
}

export function VocabNotesDrawer({
  isOpen,
  lessonId,
  lessonTitle,
  vocab,
  notes,
  onClose,
  onSpeakWord,
  onToggleMastered,
  onDeleteVocab,
  onReviewVocab,
  onChangeNotes
}: VocabNotesDrawerProps) {
  const [tab, setTab] = useState<'vocab' | 'notes'>('vocab');
  const [scope, setScope] = useState<'lesson' | 'all'>('lesson');
  const [flashcardOpen, setFlashcardOpen] = useState(false);
  const [cardIdx, setCardIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [srsFeedback, setSrsFeedback] = useState('');
  const [quickNote, setQuickNote] = useState('');
  const [localNotes, setLocalNotes] = useState(notes);
  const [savedToast, setSavedToast] = useState(false);
  const isComposingRef = useRef(false);
  const saveTimerRef = useRef<any>(null);
  const feedbackTimerRef = useRef<any>(null);

  useEffect(() => {
    setLocalNotes(notes);
  }, [notes, lessonId]);

  useEffect(() => {
    if (!isOpen) {
      setFlashcardOpen(false);
      setCardFlipped(false);
      setSrsFeedback('');
    }
  }, [isOpen]);

  const lessonVocab = vocab.filter((v) => v.lessonId === lessonId);
  const scopedVocab = scope === 'lesson' ? lessonVocab : vocab;
  const sortedVocab = sortVocabBySrs(scopedVocab);
  const dueVocab = sortedVocab.filter((v) => isCardDue(v));
  const dueCount = dueVocab.length;

  const flashcardDeck = dueVocab.length > 0 ? dueVocab : sortedVocab;
  const activeCard =
    flashcardDeck.length > 0 ? flashcardDeck[cardIdx % flashcardDeck.length] : undefined;
  const ratingPreviews = activeCard ? previewRatingIntervals(activeCard) : null;

  const handleRateCard = (rating: SrsRating) => {
    if (!activeCard) return;
    const intervals = previewRatingIntervals(activeCard);
    const label =
      rating === 'again'
        ? `Nhắc lại sau ${intervals.again}`
        : rating === 'hard'
        ? `Hẹn ôn lại sau ${intervals.hard}`
        : `Hẹn ôn lại sau ${intervals.good}`;

    const wasDueDeck = dueVocab.length > 0;
    onReviewVocab(activeCard.id, rating);
    setCardFlipped(false);
    setSrsFeedback(label);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setSrsFeedback(''), 1500);

    // If card graduates out of due deck (hard/good), keep index at current slot; if again, advance
    if (!wasDueDeck || rating === 'again') {
      setCardIdx((i) => i + 1);
    } else if (dueVocab.length <= 1) {
      setCardIdx(0);
    }
  };

  const commitNotes = (nextVal: string) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      onChangeNotes(nextVal);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1200);
    }, 280);
  };

  const backdropRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(isOpen, drawerRef);

  useEffect(() => {
    if (backdropRef.current) {
      (backdropRef.current as any).inert = !isOpen;
    }
  }, [isOpen]);

  const handleAppendQuickNote = (e: Event) => {
    e.preventDefault();
    const trimmed = quickNote.trim();
    if (!trimmed) return;
    const next = localNotes.trim() ? `${localNotes.trim()}\n• ${trimmed}` : `• ${trimmed}`;
    setLocalNotes(next);
    setQuickNote('');
    onChangeNotes(next);
    setTab('notes');
  };

  return (
    <div
      ref={backdropRef}
      className={`drawer-backdrop ${isOpen ? 'open' : ''}`}
      aria-hidden={!isOpen}
      data-testid="vocab-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        className={`vocab-drawer ${isOpen ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="vocab-drawer-title"
        data-testid="vocab-drawer"
      >
        <header className="drawer-header">
          <div>
            <div id="vocab-drawer-title" className="drawer-title">SỔ TỪ VỰNG &amp; GHI CHÚ</div>
            <div className="drawer-subtitle">{lessonTitle}</div>
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            aria-label="Đóng sổ từ vựng"
            data-testid="drawer-close-btn"
          >
            ✕
          </button>
        </header>

        <div className="drawer-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'vocab'}
            className={`drawer-tab ${tab === 'vocab' ? 'active' : ''}`}
            onClick={() => setTab('vocab')}
            data-testid="drawer-tab-vocab"
          >
            Từ vựng ({lessonVocab.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'notes'}
            className={`drawer-tab ${tab === 'notes' ? 'active' : ''}`}
            onClick={() => setTab('notes')}
            data-testid="drawer-tab-notes"
          >
            Ghi chú
          </button>
        </div>

        <div className="drawer-body">
          {tab === 'vocab' ? (
            <div className="drawer-vocab-pane">
              <div className="vocab-toolbar">
                <div className="scope-pills">
                  <button
                    type="button"
                    className={`scope-pill ${scope === 'lesson' ? 'active' : ''}`}
                    onClick={() => {
                      setScope('lesson');
                      setCardIdx(0);
                    }}
                  >
                    Bài này ({lessonVocab.length})
                  </button>
                  <button
                    type="button"
                    className={`scope-pill ${scope === 'all' ? 'active' : ''}`}
                    onClick={() => {
                      setScope('all');
                      setCardIdx(0);
                    }}
                  >
                    Tất cả ({vocab.length})
                  </button>
                </div>

                {sortedVocab.length > 0 && (
                  <button
                    type="button"
                    className={`flashcard-launch-btn ${flashcardOpen ? 'active' : ''}`}
                    onClick={() => {
                      setFlashcardOpen((v) => !v);
                      setCardIdx(0);
                      setCardFlipped(false);
                    }}
                    data-testid="flashcard-toggle-btn"
                  >
                    {flashcardOpen
                      ? 'Danh sách'
                      : dueCount > 0
                      ? `⚡ Ôn ngay (${dueCount})`
                      : '⚡ Ôn tất cả'}
                  </button>
                )}
              </div>

              {flashcardOpen && activeCard && ratingPreviews ? (
                <div className="flashcard-stage" data-testid="flashcard-stage">
                  {dueCount === 0 && (
                    <div className="srs-caught-up-banner" data-testid="srs-caught-up-banner">
                      ✓ Đã ôn hết thẻ đến hạn — đang ôn trước
                    </div>
                  )}

                  <div className="flashcard-meta-row">
                    <span className="flashcard-counter">
                      Thẻ {(cardIdx % flashcardDeck.length) + 1} / {flashcardDeck.length}
                      {dueCount > 0 ? ` • ${dueCount} cần ôn` : ''}
                    </span>
                    <button
                      type="button"
                      className="fc-speak-mini"
                      onClick={() => onSpeakWord(activeCard.text)}
                      aria-label={`Nghe phát âm ${activeCard.text}`}
                    >
                      🔊 Nghe
                    </button>
                  </div>

                  {srsFeedback && (
                    <div className="srs-feedback-toast" data-testid="srs-feedback-toast">
                      {srsFeedback}
                    </div>
                  )}

                  <div
                    className={`flashcard-box ${cardFlipped ? 'flipped' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => setCardFlipped((f) => !f)}
                    data-testid="flashcard-box"
                  >
                    {!cardFlipped ? (
                      <>
                        <div className="fc-word">{activeCard.text}</div>
                        {activeCard.ipa && <div className="fc-ipa">{activeCard.ipa}</div>}
                        <div className="fc-hint">Chạm để lật xem nghĩa</div>
                      </>
                    ) : (
                      <>
                        <div className="fc-meaning">{activeCard.meaning}</div>
                        <div className="fc-word-sm">{activeCard.text}</div>
                      </>
                    )}
                  </div>

                  <div className="flashcard-actions">
                    <button
                      type="button"
                      className="fc-btn again"
                      onClick={() => handleRateCard('again')}
                      data-testid="srs-btn-again"
                    >
                      <span>↻ Quên</span>
                      <span className="fc-btn-sub">{ratingPreviews.again}</span>
                    </button>
                    <button
                      type="button"
                      className="fc-btn hard"
                      onClick={() => handleRateCard('hard')}
                      data-testid="srs-btn-hard"
                    >
                      <span>🤔 Khó</span>
                      <span className="fc-btn-sub">{ratingPreviews.hard}</span>
                    </button>
                    <button
                      type="button"
                      className="fc-btn primary"
                      onClick={() => handleRateCard('good')}
                      data-testid="srs-btn-good"
                    >
                      <span>✓ Nhớ</span>
                      <span className="fc-btn-sub">{ratingPreviews.good}</span>
                    </button>
                  </div>
                </div>
              ) : sortedVocab.length === 0 ? (
                <div className="drawer-empty">
                  <div className="empty-icon">📖</div>
                  <p>Chưa có từ vựng nào được lưu.</p>
                  <p className="empty-sub">
                    Nhấn giữ (Tap &amp; Hold) vào một từ hoặc cụm từ trong bài học để tra nghĩa và lưu vào đây.
                  </p>
                </div>
              ) : (
                <div className="vocab-list" data-testid="vocab-list">
                  {sortedVocab.map((item) => {
                    const dueInfo = formatDueStatus(item);
                    return (
                      <div key={item.id} className={`vocab-card ${item.mastered ? 'mastered' : ''}`}>
                        <div className="vocab-card-main">
                          <div className="vocab-word-row">
                            <span className="vocab-word">{item.text}</span>
                            {item.ipa && <span className="vocab-ipa">{item.ipa}</span>}
                          </div>
                          <div className="vocab-meaning">{item.meaning}</div>
                          <span className={`srs-pill ${dueInfo.tone}`} data-testid={`srs-pill-${item.id}`}>
                            {dueInfo.label}
                          </span>
                        </div>
                        <div className="vocab-card-actions">
                          <button
                            type="button"
                            className="vocab-icon-btn speak"
                            onClick={() => onSpeakWord(item.text)}
                            aria-label={`Phát âm ${item.text}`}
                          >
                            🔊
                          </button>
                          <button
                            type="button"
                            className={`vocab-icon-btn star ${item.mastered ? 'done' : ''}`}
                            onClick={() => onToggleMastered(item.id)}
                            aria-label={item.mastered ? 'Đánh dấu chưa thuộc' : 'Đánh dấu đã thuộc'}
                            title={item.mastered ? 'Đã thuộc' : 'Đánh dấu đã thuộc'}
                          >
                            {item.mastered ? '✓' : '★'}
                          </button>
                          <button
                            type="button"
                            className="vocab-icon-btn del"
                            onClick={() => onDeleteVocab(item.id)}
                            aria-label={`Xoá ${item.text}`}
                            title="Xoá từ"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="drawer-notes-pane">
              <div className="notes-status-row">
                <span>Ghi chú bài học</span>
                <span className={`notes-saved-badge ${savedToast ? 'show' : ''}`}>
                  ✓ Đã tự động lưu
                </span>
              </div>
              <textarea
                className="notes-textarea"
                value={localNotes}
                placeholder="Ghi lại cấu trúc câu, cách diễn đạt hay hoặc ý chính của bài học..."
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellcheck={false}
                data-testid="notes-textarea"
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  isComposingRef.current = false;
                  const val = (e.target as HTMLTextAreaElement).value;
                  setLocalNotes(val);
                  commitNotes(val);
                }}
                onInput={(e) => {
                  const val = (e.target as HTMLTextAreaElement).value;
                  setLocalNotes(val);
                  if (!isComposingRef.current) commitNotes(val);
                }}
              />
            </div>
          )}
        </div>

        <form className="drawer-quick-note" onSubmit={handleAppendQuickNote}>
          <input
            type="text"
            value={quickNote}
            placeholder="Thêm ghi chú nhanh..."
            autoComplete="off"
            onInput={(e) => setQuickNote((e.target as HTMLInputElement).value)}
            data-testid="quick-note-input"
          />
          <button type="submit" className="quick-note-send" aria-label="Lưu ghi chú nhanh">
            ↵
          </button>
        </form>
      </aside>
    </div>
  );
}
