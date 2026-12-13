import { useState } from 'preact/hooks';
import { DEFAULT_FALLBACK_TOPIC, TopicInfo, TopicSummary } from '../../shared/schema';
import { validateTopicInput } from '../../shared/topics';

interface TopicsManagerTabProps {
  topics: TopicSummary[];
  activeTopic: string;
  onSelectTopicForFeed: (slug: string) => void;
  onUpsertTopic: (input: { slug?: string; title: string; emoji: string; description: string }) => Promise<TopicInfo | null>;
  onDeleteTopic: (slug: string, reassignTo: string) => Promise<void>;
}

const EMOJI_PRESETS = ['📚', '🎯', '💡', '🗣️', '💼', '✈️', '🎬', '🎧', '🧠', '⚡', '🌱', '🔥'];

export function TopicsManagerTab({
  topics,
  activeTopic,
  onSelectTopicForFeed,
  onUpsertTopic,
  onDeleteTopic
}: TopicsManagerTabProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newEmoji, setNewEmoji] = useState('🎯');
  const [newDesc, setNewDesc] = useState('');
  const [createError, setCreateError] = useState('');

  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editEmoji, setEditEmoji] = useState('📚');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState('');

  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [reassignTarget, setReassignTarget] = useState<string>(DEFAULT_FALLBACK_TOPIC);

  const handleCreate = async (e: Event) => {
    e.preventDefault();
    const val = validateTopicInput({
      title: newTitle,
      emoji: newEmoji,
      description: newDesc
    });
    if (!val.valid) {
      setCreateError(val.errors[0]?.message || 'Chủ đề không hợp lệ.');
      return;
    }
    setCreateError('');
    const created = await onUpsertTopic({
      title: newTitle.trim(),
      emoji: newEmoji.trim() || '🎯',
      description: newDesc.trim()
    });
    if (created) {
      setNewTitle('');
      setNewDesc('');
    }
  };

  const startEdit = (t: TopicSummary) => {
    setDeletingSlug(null);
    setEditingSlug(t.slug);
    setEditTitle(t.title);
    setEditEmoji(t.emoji);
    setEditDesc(t.description || '');
    setEditError('');
  };

  const saveEdit = async (slug: string) => {
    const val = validateTopicInput({
      slug,
      title: editTitle,
      emoji: editEmoji.trim() || '📚',
      description: editDesc
    });
    if (!val.valid) {
      setEditError(val.errors[0]?.message || 'Chủ đề không hợp lệ.');
      return;
    }
    setEditError('');
    await onUpsertTopic({
      slug,
      title: editTitle.trim(),
      emoji: editEmoji.trim() || '📚',
      description: editDesc.trim()
    });
    setEditingSlug(null);
  };

  const startDelete = (t: TopicSummary) => {
    setEditingSlug(null);
    setDeletingSlug(t.slug);
    const fallback = t.slug === DEFAULT_FALLBACK_TOPIC ? 'ted' : DEFAULT_FALLBACK_TOPIC;
    setReassignTarget(fallback);
  };

  return (
    <div className="topics-manager" data-testid="topics-manager-tab">
      <form className="topic-create-card" onSubmit={handleCreate}>
        <div className="topic-create-title">+ Tạo chủ đề mới</div>
        {createError && <div className="modal-error">{createError}</div>}

        <div className="topic-emoji-grid">
          {EMOJI_PRESETS.map((em) => (
            <button
              key={em}
              type="button"
              className={`emoji-chip ${newEmoji === em ? 'active' : ''}`}
              onClick={() => setNewEmoji(em)}
            >
              {em}
            </button>
          ))}
        </div>

        <div className="inline-new-topic-row">
          <input
            type="text"
            className="form-input emoji-input"
            value={newEmoji}
            onInput={(e) => setNewEmoji((e.target as HTMLInputElement).value)}
            maxLength={6}
            aria-label="Emoji chủ đề"
          />
          <input
            type="text"
            className="form-input"
            value={newTitle}
            onInput={(e) => setNewTitle((e.target as HTMLInputElement).value)}
            placeholder="Tên chủ đề (vd: IELTS Speaking)..."
            data-testid="new-topic-title-input"
          />
        </div>

        <div className="topic-create-bottom">
          <input
            type="text"
            className="form-input"
            value={newDesc}
            onInput={(e) => setNewDesc((e.target as HTMLInputElement).value)}
            placeholder="Mô tả ngắn (tuỳ chọn)..."
          />
          <button type="submit" className="copy-mini-btn" data-testid="create-topic-submit-btn">
            + Tạo
          </button>
        </div>
      </form>

      <div className="topic-mgr-list">
        {topics.map((t) => {
          const isEditing = editingSlug === t.slug;
          const isDeleting = deletingSlug === t.slug;
          const isFeedActive = activeTopic === t.slug;
          const otherTopics = topics.filter((o) => o.slug !== t.slug);

          return (
            <div
              key={t.slug}
              className={`topic-mgr-card ${isFeedActive ? 'active' : ''}`}
              data-testid={`topic-mgr-card-${t.slug}`}
            >
              {!isEditing ? (
                <>
                  <div className="topic-mgr-top">
                    <div className="topic-mgr-identity">
                      <span className="topic-mgr-emoji">{t.emoji}</span>
                      <div>
                        <div className="topic-mgr-name-row">
                          <span className="topic-mgr-name">{t.title}</span>
                          <span className={`topic-kind-badge ${t.isCore ? 'core' : 'custom'}`}>
                            {t.isCore ? 'Mặc định' : 'Tuỳ chỉnh'}
                          </span>
                        </div>
                        <div className="topic-mgr-meta">
                          <code>{t.slug}</code> • <span>{t.count} bài học</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {t.description && <div className="topic-mgr-desc">{t.description}</div>}

                  <div className="topic-mgr-actions">
                    <button
                      type="button"
                      className={`topic-act-btn ${isFeedActive ? 'active' : ''}`}
                      onClick={() => onSelectTopicForFeed(t.slug)}
                      disabled={t.count === 0}
                      title={t.count === 0 ? 'Chưa có bài học nào trong chủ đề này' : 'Học chủ đề này'}
                      data-testid={`topic-learn-btn-${t.slug}`}
                    >
                      {isFeedActive ? '✓ Đang học' : '▶ Học'}
                    </button>
                    <button
                      type="button"
                      className="topic-act-btn"
                      onClick={() => startEdit(t)}
                      data-testid={`topic-edit-btn-${t.slug}`}
                    >
                      ✏️ Sửa
                    </button>
                    {!t.isCore && (
                      <button
                        type="button"
                        className="topic-act-btn danger"
                        onClick={() => startDelete(t)}
                        data-testid={`topic-delete-btn-${t.slug}`}
                      >
                        🗑️ Xoá
                      </button>
                    )}
                  </div>

                  {isDeleting && (
                    <div className="topic-delete-confirm" data-testid={`topic-delete-confirm-${t.slug}`}>
                      {t.count > 0 ? (
                        <div className="topic-reassign-box">
                          <span>Chuyển {t.count} bài học sang chủ đề:</span>
                          <select
                            className="form-select"
                            value={reassignTarget}
                            onChange={(e) => setReassignTarget((e.target as HTMLSelectElement).value)}
                          >
                            {otherTopics.map((o) => (
                              <option key={o.slug} value={o.slug}>
                                {o.emoji} {o.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="topic-reassign-box">Xoá chủ đề "{t.title}"?</div>
                      )}
                      <div className="topic-confirm-btns">
                        <button
                          type="button"
                          className="topic-act-btn"
                          onClick={() => setDeletingSlug(null)}
                        >
                          Huỷ
                        </button>
                        <button
                          type="button"
                          className="topic-act-btn danger-solid"
                          onClick={async () => {
                            await onDeleteTopic(t.slug, reassignTarget);
                            setDeletingSlug(null);
                          }}
                          data-testid={`topic-delete-confirm-btn-${t.slug}`}
                        >
                          Xác nhận xoá
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="topic-edit-inline">
                  {editError && <div className="modal-error">{editError}</div>}
                  <div className="inline-new-topic-row">
                    <input
                      type="text"
                      className="form-input emoji-input"
                      value={editEmoji}
                      onInput={(e) => setEditEmoji((e.target as HTMLInputElement).value)}
                      maxLength={6}
                    />
                    <input
                      type="text"
                      className="form-input"
                      value={editTitle}
                      onInput={(e) => setEditTitle((e.target as HTMLInputElement).value)}
                      placeholder="Tên chủ đề..."
                      data-testid={`topic-edit-title-${t.slug}`}
                    />
                  </div>
                  <input
                    type="text"
                    className="form-input"
                    value={editDesc}
                    onInput={(e) => setEditDesc((e.target as HTMLInputElement).value)}
                    placeholder="Mô tả chủ đề..."
                  />
                  <div className="topic-confirm-btns">
                    <button
                      type="button"
                      className="topic-act-btn"
                      onClick={() => setEditingSlug(null)}
                    >
                      Huỷ
                    </button>
                    <button
                      type="button"
                      className="copy-mini-btn"
                      onClick={() => saveEdit(t.slug)}
                      data-testid={`topic-edit-save-${t.slug}`}
                    >
                      Lưu
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
