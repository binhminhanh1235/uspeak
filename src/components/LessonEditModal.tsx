import { useEffect, useRef, useState } from 'preact/hooks';
import { Lesson, LessonLevel, TopicInfo, TopicSummary } from '../../shared/schema';
import { validateTopicInput } from '../../shared/topics';
import { useFocusTrap } from '../lib/useFocusTrap';

interface LessonEditModalProps {
  lesson: Lesson | null;
  topics: TopicSummary[];
  onClose: () => void;
  onSaveLesson: (
    lessonId: string,
    patch: { title: string; topic: string; level: LessonLevel; tags: string[] }
  ) => Promise<void>;
  onCreateTopicInline: (input: { title: string; emoji: string; description: string }) => Promise<TopicInfo | null>;
}

const LEVELS: { value: LessonLevel; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' }
];

export function LessonEditModal({
  lesson,
  topics,
  onClose,
  onSaveLesson,
  onCreateTopicInline
}: LessonEditModalProps) {
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('daily');
  const [level, setLevel] = useState<LessonLevel>('intermediate');
  const [tagsText, setTagsText] = useState('');
  const [showNewTopic, setShowNewTopic] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicEmoji, setNewTopicEmoji] = useState('🎯');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!lesson) return;
    setTitle(lesson.title || '');
    setTopic(lesson.topic || 'daily');
    setLevel(lesson.level || 'intermediate');
    setTagsText((lesson.tags || []).join(', '));
    setShowNewTopic(false);
    setNewTopicTitle('');
    setNewTopicEmoji('🎯');
    setErrorMsg('');
  }, [lesson]);

  const sheetRef = useRef<HTMLDivElement>(null);
  useFocusTrap(Boolean(lesson), sheetRef);

  useEffect(() => {
    if (!lesson) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [lesson, onClose]);

  if (!lesson) return null;

  const parsedTags = tagsText
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setErrorMsg('Tiêu đề cần ít nhất 2 ký tự.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      let targetTopic = topic;
      if (showNewTopic && newTopicTitle.trim()) {
        const val = validateTopicInput({ title: newTopicTitle.trim(), emoji: newTopicEmoji });
        if (!val.valid) {
          setErrorMsg(val.errors[0]?.message || 'Chủ đề mới không hợp lệ.');
          setSaving(false);
          return;
        }
        const created = await onCreateTopicInline({
          title: newTopicTitle.trim(),
          emoji: newTopicEmoji.trim() || '🎯',
          description: ''
        });
        if (created) {
          targetTopic = created.slug;
        }
      }

      await onSaveLesson(lesson.id, {
        title: trimmedTitle,
        topic: targetTopic,
        level,
        tags: parsedTags
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể lưu thay đổi bài học. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={sheetRef}
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-edit-title"
      data-testid="lesson-edit-modal"
    >
      <form className="modal-sheet" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-head">
          <h3 id="lesson-edit-title" className="modal-title">✏️ Chỉnh sửa bài học</h3>
          <button type="button" className="icon-close-sm" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        {errorMsg && <div className="modal-error">{errorMsg}</div>}

        <label className="form-field">
          <span className="form-label">Tiêu đề bài học</span>
          <input
            type="text"
            className="form-input"
            value={title}
            onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
            placeholder="Nhập tiêu đề bài học..."
            data-testid="edit-lesson-title-input"
          />
        </label>

        <div className="form-field">
          <div className="form-label-row">
            <span className="form-label">Chủ đề</span>
            <button
              type="button"
              className="inline-link-btn"
              onClick={() => setShowNewTopic((v) => !v)}
              data-testid="edit-lesson-new-topic-toggle"
            >
              {showNewTopic ? '← Chọn chủ đề có sẵn' : '+ Tạo chủ đề mới'}
            </button>
          </div>

          {!showNewTopic ? (
            <select
              className="form-select"
              value={topic}
              onChange={(e) => setTopic((e.target as HTMLSelectElement).value)}
              data-testid="edit-lesson-topic-select"
            >
              {topics.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.emoji} {t.title} ({t.slug})
                </option>
              ))}
            </select>
          ) : (
            <div className="inline-new-topic-row">
              <input
                type="text"
                className="form-input emoji-input"
                value={newTopicEmoji}
                onInput={(e) => setNewTopicEmoji((e.target as HTMLInputElement).value)}
                maxLength={6}
                aria-label="Emoji chủ đề mới"
              />
              <input
                type="text"
                className="form-input"
                value={newTopicTitle}
                onInput={(e) => setNewTopicTitle((e.target as HTMLInputElement).value)}
                placeholder="Tên chủ đề mới..."
                data-testid="edit-lesson-new-topic-title"
              />
            </div>
          )}
        </div>

        <div className="form-field">
          <span className="form-label">Trình độ</span>
          <div className="level-pills">
            {LEVELS.map((lv) => (
              <button
                key={lv.value}
                type="button"
                className={`mini-toggle-btn ${level === lv.value ? 'active' : ''}`}
                onClick={() => setLevel(lv.value)}
              >
                {lv.label}
              </button>
            ))}
          </div>
        </div>

        <label className="form-field">
          <span className="form-label">Tags (ngăn cách bằng dấu phẩy)</span>
          <input
            type="text"
            className="form-input"
            value={tagsText}
            onInput={(e) => setTagsText((e.target as HTMLInputElement).value)}
            placeholder="vd: shadowing, daily, idioms"
            data-testid="edit-lesson-tags-input"
          />
          {parsedTags.length > 0 && (
            <div className="lesson-tags-row">
              {parsedTags.map((tag) => (
                <span key={tag} className="lesson-tag-chip">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </label>

        <div className="modal-actions">
          <button type="button" className="modal-btn secondary" onClick={onClose}>
            Huỷ
          </button>
          <button
            type="submit"
            className="modal-btn primary"
            disabled={saving}
            data-testid="edit-lesson-save-btn"
          >
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>
    </div>
  );
}
