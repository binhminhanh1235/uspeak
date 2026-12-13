import { useState } from 'preact/hooks';
import { CORE_TOPICS, Lesson } from '../../shared/schema';
import { USPEAK_SKILL_MARKDOWN, generateMcpConfig } from '../lib/skill-bundle';

interface LibrarySheetProps {
  isOpen: boolean;
  lessons: Lesson[];
  currentLessonId: string;
  savedLessonIds: string[];
  onClose: () => void;
  onSelectLesson: (lessonId: string) => void;
  onRefreshLessons: () => Promise<void>;
}

export function LibrarySheet({
  isOpen,
  lessons,
  currentLessonId,
  savedLessonIds,
  onClose,
  onSelectLesson,
  onRefreshLessons
}: LibrarySheetProps) {
  const [filter, setFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [showMcpPanel, setShowMcpPanel] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState('');

  if (!isOpen) return null;

  const savedSet = new Set(savedLessonIds);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-uspeak-app.pages.dev';
  const mcpUrl = `${origin}/mcp`;

  const filtered = lessons.filter((l) => {
    if (filter === 'saved' && !savedSet.has(l.id)) return false;
    if (filter !== 'all' && filter !== 'saved' && l.topic !== filter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        l.title.toLowerCase().includes(q) ||
        l.topic.toLowerCase().includes(q) ||
        (l.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(`✓ Đã copy ${label}`);
      setTimeout(() => setCopiedMsg(''), 1800);
    } catch {}
  };

  return (
    <div className="library-overlay" role="dialog" aria-modal="true" aria-label="Thư viện bài học" data-testid="library-sheet">
      <div className="library-header">
        <button type="button" className="top-icon-btn" onClick={onClose} aria-label="Quay lại bài học">
          ←
        </button>
        <h2 className="library-title">{showMcpPanel ? 'Kết nối AI / MCP' : 'Thư viện Bài học'}</h2>
        <button
          type="button"
          className={`mcp-toggle-pill ${showMcpPanel ? 'active' : ''}`}
          onClick={() => setShowMcpPanel((v) => !v)}
          data-testid="library-mcp-toggle"
        >
          {showMcpPanel ? '📚 Bài học' : '🤖 AI / MCP'}
        </button>
      </div>

      {!showMcpPanel ? (
        <div className="library-content">
          <div className="library-search-row">
            <input
              type="search"
              className="library-search"
              placeholder="Tìm bài học hoặc chủ đề..."
              value={query}
              onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            />
            <button type="button" className="refresh-btn" onClick={onRefreshLessons} title="Đồng bộ bài mới từ server">
              ↻
            </button>
          </div>

          <div className="topic-chips">
            <button
              type="button"
              className={`topic-chip ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Tất cả ({lessons.length})
            </button>
            <button
              type="button"
              className={`topic-chip ${filter === 'saved' ? 'active' : ''}`}
              onClick={() => setFilter('saved')}
            >
              ★ Đã lưu ({savedLessonIds.length})
            </button>
            {CORE_TOPICS.map((t) => (
              <button
                key={t.slug}
                type="button"
                className={`topic-chip ${filter === t.slug ? 'active' : ''}`}
                onClick={() => setFilter(t.slug)}
              >
                {t.emoji} {t.slug}
              </button>
            ))}
          </div>

          <div className="lesson-list">
            {filtered.map((lesson) => {
              const isCurrent = lesson.id === currentLessonId;
              const isSaved = savedSet.has(lesson.id);
              const hasMedia = lesson.sentences.some((s) => Boolean(s.media));
              return (
                <button
                  key={lesson.id}
                  type="button"
                  className={`lesson-card ${isCurrent ? 'current' : ''}`}
                  onClick={() => {
                    onSelectLesson(lesson.id);
                    onClose();
                  }}
                  data-testid={`library-item-${lesson.id}`}
                >
                  <div className="lesson-card-top">
                    <span className="lesson-topic-badge">{lesson.topic}</span>
                    <div className="lesson-badges">
                      {hasMedia && <span className="lesson-meta-pill">📊 Sơ đồ</span>}
                      {isSaved && <span className="lesson-star-pill">★</span>}
                    </div>
                  </div>
                  <div className="lesson-card-title">{lesson.title}</div>
                  <div className="lesson-card-meta">
                    <span>{lesson.sentences.length} câu</span>
                    <span>•</span>
                    <span>{lesson.level || 'intermediate'}</span>
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="drawer-empty">Không tìm thấy bài học phù hợp.</div>
            )}
          </div>
        </div>
      ) : (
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
    </div>
  );
}
