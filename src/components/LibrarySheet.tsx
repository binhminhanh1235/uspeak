import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  DEFAULT_FALLBACK_TOPIC,
  Lesson,
  LessonLevel,
  LessonSortKey,
  TopicInfo,
  TopicSummary,
  UspeakExportBundle
} from '../../shared/schema';
import { STARTER_LESSONS } from '../../shared/starter-lessons';
import { filterAndSortLessons, parseImportPayload } from '../../shared/topics';
import { USPEAK_SKILL_MARKDOWN, generateMcpConfig } from '../lib/skill-bundle';
import { useFocusTrap } from '../lib/useFocusTrap';
import { LessonEditModal } from './LessonEditModal';
import { TopicsManagerTab } from './TopicsManagerTab';

export type LibraryTab = 'lessons' | 'topics' | 'mcp';

interface LibrarySheetProps {
  isOpen: boolean;
  initialTab?: LibraryTab;
  lessons: Lesson[];
  topics: TopicSummary[];
  activeTopic: string;
  currentLessonId: string;
  savedLessonIds: string[];
  onClose: () => void;
  onSelectLesson: (lessonId: string) => void;
  onSelectFeedTopic: (slug: string) => void;
  onToggleSaveLessonById: (lessonId: string) => void;
  onUpdateLessonMeta: (
    lessonId: string,
    patch: { title: string; topic: string; level: LessonLevel; tags: string[] }
  ) => Promise<boolean | void>;
  onDeleteLessons: (lessonIds: string[]) => Promise<boolean | void>;
  onBulkMoveTopic: (lessonIds: string[], targetTopic: string) => Promise<boolean | void>;
  onRestoreStarterLessons: () => Promise<number>;
  onImportBundle: (lessons: Lesson[], topics: TopicInfo[]) => Promise<void>;
  onUpsertTopic: (input: {
    slug?: string;
    title: string;
    emoji: string;
    description: string;
  }) => Promise<TopicInfo | null>;
  onDeleteTopic: (slug: string, reassignTo: string) => Promise<boolean | void>;
  onRefreshLessons: () => Promise<{ isOfflineFallback?: boolean } | void>;
}

export function LibrarySheet({
  isOpen,
  initialTab = 'lessons',
  lessons,
  topics,
  activeTopic,
  currentLessonId,
  savedLessonIds,
  onClose,
  onSelectLesson,
  onSelectFeedTopic,
  onToggleSaveLessonById,
  onUpdateLessonMeta,
  onDeleteLessons,
  onBulkMoveTopic,
  onRestoreStarterLessons,
  onImportBundle,
  onUpsertTopic,
  onDeleteTopic,
  onRefreshLessons
}: LibrarySheetProps) {
  const [activeTab, setActiveTab] = useState<LibraryTab>(initialTab);
  const [filterTopic, setFilterTopic] = useState<string>('all');
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [filterTag, setFilterTag] = useState<string>('all');
  const [hasMediaOnly, setHasMediaOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<LessonSortKey>('newest');
  const [query, setQuery] = useState('');

  const [showFilters, setShowFilters] = useState(false);
  const [showIoPanel, setShowIoPanel] = useState(false);
  const [showPasteJson, setShowPasteJson] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkMoveTarget, setBulkMoveTarget] = useState<string>(DEFAULT_FALLBACK_TOPIC);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);

  const [toastMsg, setToastMsg] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setConfirmDeleteId(null);
      setConfirmBulkDelete(false);
    }
  }, [isOpen, initialTab]);

  const savedSet = useMemo(() => new Set(savedLessonIds), [savedLessonIds]);

  const topicMap = useMemo(() => {
    const m = new Map<string, TopicSummary>();
    for (const t of topics) m.set(t.slug, t);
    return m;
  }, [topics]);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const l of lessons) {
      for (const tag of l.tags || []) {
        if (tag.trim()) s.add(tag.trim());
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [lessons]);

  const missingStarterCount = useMemo(() => {
    const existing = new Set(lessons.map((l) => l.id));
    return STARTER_LESSONS.filter((s) => !existing.has(s.id)).length;
  }, [lessons]);

  const filtered = useMemo(
    () =>
      filterAndSortLessons(lessons, {
        topic: filterTopic,
        savedIds: savedSet,
        level: filterLevel,
        tag: filterTag,
        hasMediaOnly,
        query,
        sortBy
      }),
    [lessons, filterTopic, savedSet, filterLevel, filterTag, hasMediaOnly, query, sortBy]
  );

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-uspeak-app.pages.dev';
  const mcpUrl = `${origin}/mcp`;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(`✓ Đã copy ${label}`);
      setTimeout(() => setCopiedMsg(''), 1800);
    } catch {}
  };

  const hasActiveAdvancedFilters =
    filterLevel !== 'all' || filterTag !== 'all' || hasMediaOnly || sortBy !== 'newest';

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExportJson = () => {
    const targetLessons =
      selectMode && selectedIds.size > 0
        ? lessons.filter((l) => selectedIds.has(l.id))
        : lessons;
    const bundle: UspeakExportBundle = {
      version: 1,
      exportedAt: new Date().toISOString(),
      topics: topics.map(({ slug, title, emoji, description, isCore, updatedAt }) => ({
        slug,
        title,
        emoji,
        description,
        isCore,
        updatedAt
      })),
      lessons: targetLessons
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uspeak-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`📤 Đã xuất ${targetLessons.length} bài học`);
  };

  const processImportedJsonText = async (rawText: string) => {
    try {
      const parsed = JSON.parse(rawText);
      const res = parseImportPayload(parsed);
      if (res.lessons.length === 0 && res.topics.length === 0) {
        showToast(res.errors[0] || 'Không tìm thấy bài học hợp lệ.');
        return;
      }
      await onImportBundle(res.lessons, res.topics);
      setShowPasteJson(false);
      setPasteText('');
      showToast(
        `📥 Đã nhập ${res.lessons.length} bài học${res.topics.length ? ` & ${res.topics.length} chủ đề` : ''}`
      );
    } catch {
      showToast('File hoặc chuỗi JSON không hợp lệ.');
    }
  };

  const handleFileChange = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    await processImportedJsonText(text);
    input.value = '';
  };

  const currentFilterTopicInfo =
    filterTopic !== 'all' && filterTopic !== 'saved' ? topicMap.get(filterTopic) : null;
  const sheetRef = useRef<HTMLDivElement>(null);
  useFocusTrap(isOpen && !editingLesson, sheetRef);

  return (
    <div
      ref={sheetRef}
      className="library-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Thư viện bài học"
      data-testid="library-sheet"
    >
      <div className="library-header">
        <button type="button" className="top-icon-btn" onClick={onClose} aria-label="Quay lại bài học">
          ←
        </button>

        <div className="library-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'lessons'}
            className={`library-tab-btn ${activeTab === 'lessons' ? 'active' : ''}`}
            onClick={() => setActiveTab('lessons')}
            data-testid="library-tab-lessons"
          >
            📚 Bài học
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'topics'}
            className={`library-tab-btn ${activeTab === 'topics' ? 'active' : ''}`}
            onClick={() => setActiveTab('topics')}
            data-testid="library-tab-topics"
          >
            🏷️ Chủ đề
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mcp'}
            className={`library-tab-btn ${activeTab === 'mcp' ? 'active' : ''}`}
            onClick={() => setActiveTab('mcp')}
            data-testid="library-mcp-toggle"
          >
            🤖 AI / MCP
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="library-toast" role="status" data-testid="library-toast">
          {toastMsg}
        </div>
      )}

      {activeTab === 'lessons' && (
        <div className="library-content">
          <div className="library-search-row">
            <input
              type="search"
              className="library-search"
              placeholder="Tìm bài học, câu, tag..."
              value={query}
              onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
              data-testid="library-search-input"
            />
            <button
              type="button"
              className={`refresh-btn ${showFilters || hasActiveAdvancedFilters ? 'active' : ''}`}
              onClick={() => setShowFilters((v) => !v)}
              title="Lọc & Sắp xếp"
              data-testid="library-filter-toggle"
            >
              ⚙️
            </button>
            <button
              type="button"
              className={`refresh-btn ${selectMode ? 'active' : ''}`}
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedIds(new Set());
                setConfirmBulkDelete(false);
              }}
              title="Chọn nhiều bài"
              data-testid="library-select-toggle"
            >
              ☑️
            </button>
            <button
              type="button"
              className={`refresh-btn ${showIoPanel ? 'active' : ''}`}
              onClick={() => setShowIoPanel((v) => !v)}
              title="Nhập / Xuất & Khôi phục"
              data-testid="library-io-toggle"
            >
              ⇅
            </button>
            <button
              type="button"
              className="refresh-btn"
              onClick={async () => {
                try {
                  const res = await onRefreshLessons();
                  if (res && res.isOfflineFallback) {
                    showToast('⚠️ Đang offline — hiển thị dữ liệu trên máy');
                  } else {
                    showToast('↻ Đã đồng bộ dữ liệu mới nhất');
                  }
                } catch {
                  showToast('⚠️ Không thể đồng bộ từ server');
                }
              }}
              title="Đồng bộ bài mới từ server"
            >
              ↻
            </button>
          </div>

          {showFilters && (
            <div className="library-panel-box" data-testid="library-filter-panel">
              <div className="filter-panel-row">
                <span className="filter-label">Trình độ:</span>
                <div className="filter-pills">
                  {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      className={`mini-toggle-btn ${filterLevel === lv ? 'active' : ''}`}
                      onClick={() => setFilterLevel(lv)}
                    >
                      {lv === 'all' ? 'Tất cả' : lv}
                    </button>
                  ))}
                </div>
              </div>

              <div className="filter-panel-split">
                <button
                  type="button"
                  className={`mini-toggle-btn ${hasMediaOnly ? 'active' : ''}`}
                  onClick={() => setHasMediaOnly((v) => !v)}
                  data-testid="filter-has-media-btn"
                >
                  📊 Chỉ bài có sơ đồ
                </button>

                <select
                  className="form-select compact"
                  value={sortBy}
                  onChange={(e) => setSortBy((e.target as HTMLSelectElement).value as LessonSortKey)}
                  aria-label="Sắp xếp bài học"
                  data-testid="library-sort-select"
                >
                  <option value="newest">Mới cập nhật</option>
                  <option value="title">Tên A-Z</option>
                  <option value="topic">Theo chủ đề</option>
                  <option value="sentences">Nhiều câu nhất</option>
                </select>
              </div>

              {allTags.length > 0 && (
                <div className="filter-tags-scroll">
                  <button
                    type="button"
                    className={`topic-chip ${filterTag === 'all' ? 'active' : ''}`}
                    onClick={() => setFilterTag('all')}
                  >
                    # Tất cả tag
                  </button>
                  {allTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className={`topic-chip ${filterTag === tag ? 'active' : ''}`}
                      onClick={() => setFilterTag(filterTag === tag ? 'all' : tag)}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {showIoPanel && (
            <div className="library-panel-box" data-testid="library-io-panel">
              <div className="io-btn-row">
                <button
                  type="button"
                  className="mini-toggle-btn"
                  onClick={handleExportJson}
                  data-testid="library-export-btn"
                >
                  📤 Xuất JSON
                </button>
                <button
                  type="button"
                  className="mini-toggle-btn"
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="library-import-file-btn"
                >
                  📥 Nhập file
                </button>
                <button
                  type="button"
                  className={`mini-toggle-btn ${showPasteJson ? 'active' : ''}`}
                  onClick={() => setShowPasteJson((v) => !v)}
                  data-testid="library-paste-json-toggle"
                >
                  📋 Dán JSON
                </button>
                {missingStarterCount > 0 && (
                  <button
                    type="button"
                    className="mini-toggle-btn active"
                    onClick={async () => {
                      const count = await onRestoreStarterLessons();
                      showToast(`↺ Đã khôi phục ${count} bài mẫu`);
                    }}
                    data-testid="library-restore-starters-btn"
                  >
                    ↺ Khôi phục ({missingStarterCount})
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />

              {showPasteJson && (
                <div className="io-paste-box">
                  <textarea
                    className="notes-textarea compact"
                    placeholder="Dán JSON của 1 bài học, mảng bài học, hoặc file backup { lessons, topics }..."
                    value={pasteText}
                    onInput={(e) => setPasteText((e.target as HTMLTextAreaElement).value)}
                    data-testid="library-paste-textarea"
                  />
                  <button
                    type="button"
                    className="copy-mini-btn"
                    onClick={() => processImportedJsonText(pasteText)}
                    data-testid="library-paste-submit"
                  >
                    Nhập dữ liệu
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="topic-chips">
            <button
              type="button"
              className={`topic-chip ${filterTopic === 'all' ? 'active' : ''}`}
              onClick={() => setFilterTopic('all')}
            >
              Tất cả ({lessons.length})
            </button>
            <button
              type="button"
              className={`topic-chip ${filterTopic === 'saved' ? 'active' : ''}`}
              onClick={() => setFilterTopic('saved')}
            >
              ★ Đã lưu ({savedLessonIds.length})
            </button>
            {topics.map((t) => (
              <button
                key={t.slug}
                type="button"
                className={`topic-chip ${filterTopic === t.slug ? 'active' : ''}`}
                onClick={() => setFilterTopic(t.slug)}
                data-testid={`library-topic-chip-${t.slug}`}
              >
                {t.emoji} {t.title} ({t.count})
              </button>
            ))}
          </div>

          {currentFilterTopicInfo && (
            <button
              type="button"
              className={`feed-topic-lock-banner ${activeTopic === currentFilterTopicInfo.slug ? 'active' : ''}`}
              onClick={() => {
                onSelectFeedTopic(currentFilterTopicInfo.slug);
                showToast(`✓ Feed chính đang lọc theo "${currentFilterTopicInfo.title}"`);
              }}
              data-testid="library-lock-feed-topic-btn"
            >
              {activeTopic === currentFilterTopicInfo.slug
                ? `✓ Feed chính đang học chủ đề ${currentFilterTopicInfo.emoji} ${currentFilterTopicInfo.title}`
                : `▶ Chỉ học chủ đề ${currentFilterTopicInfo.emoji} ${currentFilterTopicInfo.title} trên Feed chính`}
            </button>
          )}

          <div className="lesson-list">
            {filtered.map((lesson) => {
              const isCurrent = lesson.id === currentLessonId;
              const isSaved = savedSet.has(lesson.id);
              const isSelected = selectedIds.has(lesson.id);
              const isConfirmDel = confirmDeleteId === lesson.id;
              const hasMedia = lesson.sentences.some((s) => Boolean(s.media));
              const topicInfo = topicMap.get(lesson.topic);

              return (
                <div
                  key={lesson.id}
                  className={`lesson-card ${isCurrent ? 'current' : ''} ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    if (selectMode) {
                      toggleSelectId(lesson.id);
                    } else {
                      if (filterTopic !== 'all' && filterTopic !== 'saved') {
                        onSelectFeedTopic(filterTopic);
                      } else if (activeTopic !== 'all' && lesson.topic !== activeTopic) {
                        onSelectFeedTopic('all');
                      }
                      onSelectLesson(lesson.id);
                      onClose();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  data-testid={`library-item-${lesson.id}`}
                >
                  <div className="lesson-card-top">
                    <div className="lesson-card-topic-wrap">
                      {selectMode && (
                        <input
                          type="checkbox"
                          className="lesson-checkbox"
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelectId(lesson.id)}
                        />
                      )}
                      <span className="lesson-topic-badge">
                        {topicInfo ? `${topicInfo.emoji} ${topicInfo.title}` : lesson.topic}
                      </span>
                    </div>

                    <div className="lesson-card-actions" onClick={(e) => e.stopPropagation()}>
                      {hasMedia && <span className="lesson-meta-pill">📊</span>}
                      <button
                        type="button"
                        className={`lesson-icon-btn ${isSaved ? 'starred' : ''}`}
                        onClick={() => onToggleSaveLessonById(lesson.id)}
                        aria-label={isSaved ? 'Bỏ lưu bài học' : 'Lưu bài học'}
                        data-testid={`lesson-star-${lesson.id}`}
                      >
                        {isSaved ? '★' : '☆'}
                      </button>
                      <button
                        type="button"
                        className="lesson-icon-btn"
                        onClick={() => setEditingLesson(lesson)}
                        aria-label="Chỉnh sửa bài học"
                        data-testid={`lesson-edit-${lesson.id}`}
                      >
                        ✏️
                      </button>
                      {!isConfirmDel ? (
                        <button
                          type="button"
                          className="lesson-icon-btn"
                          onClick={() => setConfirmDeleteId(lesson.id)}
                          aria-label="Xoá bài học"
                          data-testid={`lesson-delete-${lesson.id}`}
                        >
                          🗑️
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="lesson-confirm-del-btn"
                          onClick={async () => {
                            const synced = await onDeleteLessons([lesson.id]);
                            setConfirmDeleteId(null);
                            showToast(
                              synced === false
                                ? '✓ Đã xoá trên máy (chưa đồng bộ được, sẽ thử lại)'
                                : `🗑️ Đã xoá "${lesson.title}"`
                            );
                          }}
                          data-testid={`lesson-confirm-delete-${lesson.id}`}
                        >
                          Xoá?
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="lesson-card-title">{lesson.title}</div>

                  <div className="lesson-card-meta">
                    <span>{lesson.sentences.length} câu</span>
                    <span>•</span>
                    <span>{lesson.level || 'intermediate'}</span>
                  </div>

                  {(lesson.tags || []).length > 0 && (
                    <div className="lesson-tags-row">
                      {(lesson.tags || []).slice(0, 5).map((tag) => (
                        <span key={tag} className="lesson-tag-chip">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="drawer-empty">Không tìm thấy bài học phù hợp.</div>
            )}
          </div>

          {selectMode && (
            <div className="bulk-action-bar" data-testid="library-bulk-bar">
              <div className="bulk-bar-top">
                <span className="bulk-count">{selectedIds.size} đã chọn</span>
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => {
                    if (selectedIds.size === filtered.length) {
                      setSelectedIds(new Set());
                    } else {
                      setSelectedIds(new Set(filtered.map((l) => l.id)));
                    }
                  }}
                >
                  {selectedIds.size === filtered.length && filtered.length > 0
                    ? 'Bỏ chọn tất cả'
                    : 'Chọn tất cả đang lọc'}
                </button>
              </div>

              <div className="bulk-bar-controls">
                <select
                  className="form-select compact"
                  value={bulkMoveTarget}
                  onChange={(e) => setBulkMoveTarget((e.target as HTMLSelectElement).value)}
                  aria-label="Chuyển tới chủ đề"
                >
                  {topics.map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.emoji} {t.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="copy-mini-btn"
                  disabled={selectedIds.size === 0}
                  onClick={async () => {
                    const ids = Array.from(selectedIds);
                    const synced = await onBulkMoveTopic(ids, bulkMoveTarget);
                    setSelectedIds(new Set());
                    setSelectMode(false);
                    showToast(
                      synced === false
                        ? '✓ Đã lưu trên máy (chưa đồng bộ được, sẽ thử lại)'
                        : `🏷️ Đã chuyển ${ids.length} bài sang "${bulkMoveTarget}"`
                    );
                  }}
                  data-testid="bulk-move-btn"
                >
                  Chuyển
                </button>
                {!confirmBulkDelete ? (
                  <button
                    type="button"
                    className="topic-act-btn danger"
                    disabled={selectedIds.size === 0}
                    onClick={() => setConfirmBulkDelete(true)}
                    data-testid="bulk-delete-btn"
                  >
                    Xoá
                  </button>
                ) : (
                  <button
                    type="button"
                    className="topic-act-btn danger-solid"
                    onClick={async () => {
                      const ids = Array.from(selectedIds);
                      const synced = await onDeleteLessons(ids);
                      setSelectedIds(new Set());
                      setSelectMode(false);
                      setConfirmBulkDelete(false);
                      showToast(
                        synced === false
                          ? '✓ Đã xoá trên máy (chưa đồng bộ được, sẽ thử lại)'
                          : `🗑️ Đã xoá ${ids.length} bài học`
                      );
                    }}
                    data-testid="bulk-delete-confirm-btn"
                  >
                    Xác nhận xoá ({selectedIds.size})
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'topics' && (
        <div className="library-content">
          <TopicsManagerTab
            topics={topics}
            activeTopic={activeTopic}
            onSelectTopicForFeed={(slug) => {
              onSelectFeedTopic(slug);
              onClose();
            }}
            onUpsertTopic={async (input) => {
              const res = await onUpsertTopic(input);
              if (res) showToast(`✓ Đã lưu chủ đề "${res.title}"`);
              return res;
            }}
            onDeleteTopic={async (slug, reassignTo) => {
              const synced = await onDeleteTopic(slug, reassignTo);
              showToast(
                synced === false
                  ? '✓ Đã xoá trên máy (chưa đồng bộ được, sẽ thử lại)'
                  : `🗑️ Đã xoá chủ đề "${slug}" & chuyển bài sang "${reassignTo}"`
              );
            }}
          />
        </div>
      )}

      {activeTab === 'mcp' && (
        <div className="mcp-panel" data-testid="mcp-connect-panel">
          <p className="mcp-intro">
            Kết nối AI Agent (Antigravity, Claude, Cursor) với uSpeak qua MCP để tự động tạo bài học song ngữ, tách cụm từ IPA và vẽ sơ đồ infographic chỉ trong 1 câu lệnh.
          </p>

          {copiedMsg && <div className="mcp-copied-toast">{copiedMsg}</div>}

          <div className="mcp-card">
            <div className="mcp-card-head">
              <span>1. Endpoint MCP (HTTP JSON-RPC 2.0)</span>
              <button type="button" className="copy-mini-btn" onClick={() => copyText(mcpUrl, 'MCP URL')}>
                Copy URL
              </button>
            </div>
            <code className="mcp-code-line">{mcpUrl}</code>
          </div>

          <div className="mcp-card">
            <div className="mcp-card-head">
              <span>2. Cấu hình mcpServers (1-click Copy)</span>
              <button
                type="button"
                className="copy-mini-btn"
                onClick={() => copyText(generateMcpConfig(origin), 'MCP Config')}
              >
                Copy JSON
              </button>
            </div>
            <pre className="mcp-code-block">{generateMcpConfig(origin)}</pre>
          </div>

          <div className="mcp-card">
            <div className="mcp-card-head">
              <span>3. Agent Skill (uspeak-creator/SKILL.md)</span>
              <button
                type="button"
                className="copy-mini-btn"
                onClick={() => copyText(USPEAK_SKILL_MARKDOWN, 'SKILL.md')}
              >
                Copy Skill
              </button>
            </div>
            <pre className="mcp-code-block small">{USPEAK_SKILL_MARKDOWN}</pre>
          </div>

          <details className="mcp-advanced">
            <summary>Tuỳ chọn bảo mật &amp; lưu trữ nâng cao (Không bắt buộc)</summary>
            <p>
              uSpeak hoạt động ngay ở chế độ Zero-Config (IndexedDB + EdgeOne Blob). Nếu triển khai công khai, bạn có thể đặt biến môi trường <code>MCP_SECRET</code>, hoặc <code>GITHUB_TOKEN</code> + <code>GIST_ID</code> trên EdgeOne Pages để đồng bộ dự phòng qua GitHub Gist.
            </p>
          </details>
        </div>
      )}

      <LessonEditModal
        lesson={editingLesson}
        topics={topics}
        onClose={() => setEditingLesson(null)}
        onSaveLesson={async (id, patch) => {
          const synced = await onUpdateLessonMeta(id, patch);
          showToast(
            synced === false
              ? '✓ Đã lưu trên máy (chưa đồng bộ được, sẽ thử lại)'
              : '✓ Đã cập nhật bài học'
          );
        }}
        onCreateTopicInline={onUpsertTopic}
      />
    </div>
  );
}
