import { useEffect, useRef, useState } from 'preact/hooks';
import { DEFAULT_MUSIC_TRACKS, MusicTrack } from '../lib/audio/music-ducking';

interface BottomControlBarProps {
  isPlaying: boolean;
  isLessonSaved: boolean;
  savedOnlyMode: boolean;
  ttsEnabled: boolean;
  ttsRate: number;
  ttsVoiceURI: string;
  voices: SpeechSynthesisVoice[];
  loopSentence: boolean;
  blindListening: boolean;
  autoNextLesson: boolean;
  shadowingMode: boolean;
  shadowingGapMsLeft: number;
  shadowingGapTotalMs: number;
  isRecordingClip: boolean;
  hasRecordedClip: boolean;
  musicEnabled: boolean;
  musicTrackId: string;
  musicVolume: number;
  onTogglePlay: () => void;
  onRestartOrPrev: () => void;
  onToggleSaveLesson: () => void;
  onToggleSavedOnlyMode: () => void;
  onToggleTts: () => void;
  onChangeRate: (rate: number) => void;
  onChangeVoice: (voiceURI: string) => void;
  onToggleLoop: () => void;
  onToggleBlind: () => void;
  onToggleAutoNext: () => void;
  onToggleShadowing: () => void;
  onToggleRecordClip: () => void;
  onPlayRecordedClip: () => void;
  onToggleMusic: () => void;
  onSelectMusicTrack: (track: MusicTrack) => void;
  onChangeMusicVolume: (vol: number) => void;
}

const RATES = [0.75, 1.0, 1.25, 1.5];

export function BottomControlBar({
  isPlaying,
  isLessonSaved,
  savedOnlyMode,
  ttsEnabled,
  ttsRate,
  ttsVoiceURI,
  voices,
  loopSentence,
  blindListening,
  autoNextLesson,
  shadowingMode,
  shadowingGapMsLeft,
  shadowingGapTotalMs,
  isRecordingClip,
  hasRecordedClip,
  musicEnabled,
  musicTrackId,
  musicVolume,
  onTogglePlay,
  onRestartOrPrev,
  onToggleSaveLesson,
  onToggleSavedOnlyMode,
  onToggleTts,
  onChangeRate,
  onChangeVoice,
  onToggleLoop,
  onToggleBlind,
  onToggleAutoNext,
  onToggleShadowing,
  onToggleRecordClip,
  onPlayRecordedClip,
  onToggleMusic,
  onSelectMusicTrack,
  onChangeMusicVolume
}: BottomControlBarProps) {
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!audioMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setAudioMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setAudioMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [audioMenuOpen]);

  const gapPct =
    shadowingGapTotalMs > 0
      ? Math.max(0, Math.min(100, Math.round((shadowingGapMsLeft / shadowingGapTotalMs) * 100)))
      : 0;

  return (
    <div className="bottom-bar-wrap">
      {shadowingMode && (
        <div className="shadowing-strip" data-testid="shadowing-strip">
          <div className="shadowing-strip-info">
            <span className="shadowing-dot" />
            {shadowingGapMsLeft > 0 ? (
              <span>Lặp lại theo mẫu ({(shadowingGapMsLeft / 1000).toFixed(1)}s)</span>
            ) : (
              <span>Chế độ Shadowing đang bật</span>
            )}
          </div>
          <div className="shadowing-strip-actions">
            <button
              type="button"
              className={`shadow-mini-btn ${isRecordingClip ? 'recording' : ''}`}
              onClick={onToggleRecordClip}
              title="Thu âm thử câu của bạn"
            >
              {isRecordingClip ? '⏹ Dừng' : '🎙️ Thử giọng'}
            </button>
            {hasRecordedClip && !isRecordingClip && (
              <button type="button" className="shadow-mini-btn" onClick={onPlayRecordedClip}>
                ▶ Nghe lại
              </button>
            )}
          </div>
          {shadowingGapMsLeft > 0 && (
            <div className="shadowing-progress-track">
              <div className="shadowing-progress-fill" style={{ width: `${gapPct}%` }} />
            </div>
          )}
        </div>
      )}

      {audioMenuOpen && (
        <div
          ref={popoverRef}
          className="audio-popover"
          role="dialog"
          aria-label="Âm thanh & Luyện nghe"
          data-testid="audio-settings-popover"
        >
          <div className="audio-pop-header">
            <span>Âm thanh &amp; Luyện nghe</span>
            <button
              type="button"
              className="icon-close-sm"
              aria-label="Đóng cài đặt âm thanh"
              onClick={() => setAudioMenuOpen(false)}
            >
              ✕
            </button>
          </div>

          <div className="audio-pop-row">
            <label>Tốc độ đọc</label>
            <div className="rate-pills">
              {RATES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`rate-pill ${ttsRate === r ? 'active' : ''}`}
                  onClick={() => onChangeRate(r)}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>

          {voices.length > 0 && (
            <div className="audio-pop-row">
              <label>Giọng đọc</label>
              <select
                className="audio-select"
                value={ttsVoiceURI}
                onChange={(e) => onChangeVoice((e.target as HTMLSelectElement).value)}
              >
                <option value="">Tự động (Tốt nhất)</option>
                {voices.slice(0, 12).map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="audio-pop-toggles">
            <button
              type="button"
              className={`mini-toggle-btn ${loopSentence ? 'active' : ''}`}
              onClick={onToggleLoop}
            >
              🔁 Lặp câu hiện tại
            </button>
            <button
              type="button"
              className={`mini-toggle-btn ${blindListening ? 'active' : ''}`}
              onClick={onToggleBlind}
            >
              👁️ Nghe mờ dịch
            </button>
            <button
              type="button"
              className={`mini-toggle-btn full-span ${autoNextLesson ? 'active' : ''}`}
              onClick={onToggleAutoNext}
              aria-pressed={autoNextLesson}
              data-testid="auto-next-toggle-btn"
            >
              ⏭️ Tự động next bài: {autoNextLesson ? 'BẬT' : 'TẮT'}
            </button>
          </div>

          <div className="audio-pop-divider" />

          <div className="audio-pop-row">
            <div className="audio-music-head">
              <label>Nhạc nền tập trung</label>
              <button
                type="button"
                className={`mini-toggle-btn ${musicEnabled ? 'active' : ''}`}
                onClick={onToggleMusic}
              >
                {musicEnabled ? '🎵 Đang bật' : '🔇 Đang tắt'}
              </button>
            </div>
            <select
              className="audio-select"
              value={musicTrackId}
              onChange={(e) => {
                const id = (e.target as HTMLSelectElement).value;
                const found = DEFAULT_MUSIC_TRACKS.find((t) => t.id === id);
                if (found) onSelectMusicTrack(found);
              }}
            >
              {DEFAULT_MUSIC_TRACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <input
              type="range"
              min="0.05"
              max="0.6"
              step="0.02"
              value={musicVolume}
              onInput={(e) => onChangeMusicVolume(Number((e.target as HTMLInputElement).value))}
              aria-label="Âm lượng nhạc nền"
              className="music-slider"
            />
          </div>
        </div>
      )}

      <nav className="bottom-control-bar" aria-label="Điều khiển bài học" data-testid="bottom-control-bar">
        <button
          type="button"
          className={`saved-filter-pill ${savedOnlyMode ? 'active' : ''}`}
          onClick={onToggleSavedOnlyMode}
          aria-pressed={savedOnlyMode}
          title="Chỉ phát các bài đã lưu"
          data-testid="saved-only-toggle"
        >
          <span className="pill-star">★</span>
          <span className="pill-switch">
            <span className="pill-knob" />
          </span>
        </button>

        <button
          type="button"
          className="ctrl-btn"
          onClick={onRestartOrPrev}
          aria-label="Phát lại câu hoặc câu trước"
          title="Phát lại / Câu trước"
          data-testid="prev-btn"
        >
          ⏮
        </button>

        <button
          type="button"
          className={`ctrl-btn primary ${isPlaying ? 'playing' : ''}`}
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
          data-testid="play-pause-btn"
        >
          {isPlaying ? '⏸' : '▶'}
        </button>

        <button
          type="button"
          className={`ctrl-btn ${isLessonSaved ? 'star-saved' : ''}`}
          onClick={onToggleSaveLesson}
          aria-label={isLessonSaved ? 'Bỏ lưu bài học' : 'Lưu bài học'}
          title={isLessonSaved ? 'Đã lưu bài' : 'Lưu bài'}
          data-testid="save-lesson-btn"
        >
          {isLessonSaved ? '★' : '☆'}
        </button>

        <div className="tts-ctrl-group">
          <button
            type="button"
            className={`ctrl-btn ${ttsEnabled ? 'accent-on' : 'muted'}`}
            onClick={onToggleTts}
            aria-label={ttsEnabled ? 'Tắt đọc tự động' : 'Bật đọc tự động'}
            title="Bật/tắt TTS"
            data-testid="tts-toggle-btn"
          >
            {ttsEnabled ? '🔊' : '🔇'}
          </button>
          <button
            type="button"
            className="rate-chip-btn"
            onClick={() => setAudioMenuOpen((o) => !o)}
            aria-label="Cài đặt tốc độ, giọng đọc và nhạc nền"
            data-testid="audio-settings-btn"
          >
            {ttsRate}x
          </button>
        </div>

        <button
          type="button"
          className={`ctrl-btn ${shadowingMode ? 'shadow-on' : ''}`}
          onClick={onToggleShadowing}
          aria-label="Chế độ Shadowing"
          title="Chế độ Shadowing"
          data-testid="shadowing-toggle-btn"
        >
          🎤
        </button>
      </nav>
    </div>
  );
}
