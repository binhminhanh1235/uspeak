import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { TopicSummary } from '../../shared/schema';
import { useFocusTrap } from '../lib/useFocusTrap';

interface TopicQuickPickerProps {
  isOpen: boolean;
  topics: TopicSummary[];
  activeTopic: string;
  totalLessons: number;
  savedOnlyMode: boolean;
  autoNextLesson: boolean;
  onToggleAutoNext: () => void;
  onSelectTopic: (slug: string) => void;
  onManageTopics: () => void;
  onClose: () => void;
}

function normalizeSearch(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();
}

export function TopicQuickPicker({
  isOpen,
  topics,
  activeTopic,
  totalLessons,
  savedOnlyMode,
  autoNextLesson,
  onToggleAutoNext,
  onSelectTopic,
  onManageTopics,
  onClose
}: TopicQuickPickerProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    setQuery('');
  }, [isOpen]);

  const normalizedQuery = normalizeSearch(query);

  const filteredTopics = useMemo(() => {
    if (!normalizedQuery) return topics;
    return topics.filter((t) => {
      const haystack = normalizeSearch(`${t.title} ${t.slug} ${t.description || ''}`);
      return haystack.includes(normalizedQuery);
    });
  }, [topics, normalizedQuery]);

  const sheetRef = useRef<HTMLDivElement>(null);
  useFocusTrap(isOpen, sheetRef);

  if (!isOpen) return null;

  const showAllOption =
    !normalizedQuery ||
    normalizeSearch('Tất cả chủ đề all').includes(normalizedQuery);

  return (
    <div
      ref={sheetRef}
      className="topic-picker-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-picker-title"
      data-testid="topic-quick-picker"
    >
      <div className="topic-picker-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="topic-picker-head">
          <div>
            <div id="topic-picker-title" className="topic-picker-title">Chọn chủ đề Feed</div>
            {savedOnlyMode && (
              <div className="topic-picker-sub">★ Đang bật chế độ chỉ học bài Đã lưu</div>
            )}
          </div>
          <button
            type="button"
            className="icon-close-sm"
            onClick={onClose}
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        <input
          type="search"
          className="topic-picker-search"
          placeholder="Tìm chủ đề..."
          value={query}
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          data-testid="topic-picker-search"
        />

        <div className="topic-picker-list">
          {showAllOption && (
            <button
              type="button"
              className={`topic-picker-item ${activeTopic === 'all' ? 'active' : ''}`}
              onClick={() => {
                onSelectTopic('all');
                onClose();
              }}
              data-testid="quick-topic-all"
            >
              <span className="topic-picker-emoji">🌐</span>
              <span className="topic-picker-name">Tất cả chủ đề</span>
              <span className="topic-picker-count">{totalLessons} bài</span>
            </button>
          )}

          {filteredTopics.map((t) => (
            <button
              key={t.slug}
              type="button"
              className={`topic-picker-item ${activeTopic === t.slug ? 'active' : ''}`}
              onClick={() => {
                onSelectTopic(t.slug);
                onClose();
              }}
              data-testid={`quick-topic-${t.slug}`}
            >
              <span className="topic-picker-emoji">{t.emoji}</span>
              <span className="topic-picker-name">{t.title}</span>
              <span className="topic-picker-count">{t.count} bài</span>
            </button>
          ))}

          {!showAllOption && filteredTopics.length === 0 && (
            <div className="topic-picker-empty">Không tìm thấy chủ đề phù hợp.</div>
          )}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={autoNextLesson}
          className={`topic-picker-toggle-row ${autoNextLesson ? 'active' : ''}`}
          onClick={onToggleAutoNext}
          data-testid="auto-next-toggle-picker"
        >
          <div className="topic-picker-toggle-text">
            <span className="topic-picker-toggle-title">⏭️ Tự động next bài</span>
            <span className="topic-picker-toggle-sub">
              Chuyển sang bài tiếp theo khi đọc hết bài
            </span>
          </div>
          <span className="pill-switch">
            <span className="pill-knob" />
          </span>
        </button>

        <button
          type="button"
          className="topic-picker-manage-btn"
          onClick={() => {
            onClose();
            onManageTopics();
          }}
          data-testid="quick-topic-manage-btn"
        >
          🏷️ Quản lý chủ đề &amp; Thư viện
        </button>
      </div>
    </div>
  );
}
