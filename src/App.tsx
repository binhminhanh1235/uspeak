import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  DEFAULT_FALLBACK_TOPIC,
  Lesson,
  LessonLevel,
  LessonToken,
  SavedVocabItem,
  SentenceMedia,
  StudyState,
  TopicInfo,
  normalizeWordKey,
  resolveStickyLessonMedia,
  tokenizeSentenceFallback
} from '../shared/schema';
import { STARTER_LESSONS } from '../shared/starter-lessons';
import { DAY_MS, DEFAULT_EASE_FACTOR, SrsRating, computeNextReview } from '../shared/srs';
import { getThemeById, pickRandomNextTheme } from '../shared/themes';
import { isCoreTopic, mergeTopicsWithLessons, validateTopicInput } from '../shared/topics';
import { BottomControlBar } from './components/BottomControlBar';
import { DynamicMediaArea } from './components/DynamicMediaArea';
import { LibrarySheet, LibraryTab } from './components/LibrarySheet';
import { MediaLightbox } from './components/MediaLightbox';
import { ActiveTokenLookup, TokenPopover } from './components/TokenPopover';
import { TopicQuickPicker } from './components/TopicQuickPicker';
import { TranscriptArea } from './components/TranscriptArea';
import { VocabNotesDrawer } from './components/VocabNotesDrawer';
import { computeTokenSpans, createKaraokeFallbackTicker, findTokenIndexForChar } from './lib/audio/karaoke';
import { DEFAULT_MUSIC_TRACKS, MusicTrack, musicController } from './lib/audio/music-ducking';
import { OptionalVoiceClipper } from './lib/audio/shadowing';
import { estimateSpeechMs, getEnglishVoices, speakText, stopSpeech } from './lib/audio/tts';
import { acquireWakeLock, releaseWakeLock, updateMediaSession } from './lib/device/media-session';
import {
  DEFAULT_STUDY_STATE,
  DEFAULT_USER_SETTINGS,
  UserSettings,
  idbDeleteLessons,
  idbLoadDeletedLessonIds,
  idbLoadSettings,
  idbLoadStudyState,
  idbSaveCustomTopics,
  idbSaveDeletedLessonIds,
  idbSaveLesson,
  idbSaveLessons,
  idbSaveSettings,
  idbSaveStudyState
} from './lib/storage/idb';
import {
  loadLessonsUnified,
  reconcileStudyState,
  syncBatchLessonsToCloud,
  syncDeleteLessonsToCloud,
  syncDeleteTopicToCloud,
  syncStudyStateToCloud,
  syncUpsertLessonToCloud,
  syncUpsertTopicToCloud
} from './lib/storage/sync';

export function App() {
  const [lessons, setLessons] = useState<Lesson[]>(STARTER_LESSONS);
  const [customTopics, setCustomTopics] = useState<TopicInfo[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [studyState, setStudyState] = useState<StudyState>(DEFAULT_STUDY_STATE);

  const [currentLessonId, setCurrentLessonId] = useState<string>(STARTER_LESSONS[0].id);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number>(0);
  const [replayNonce, setReplayNonce] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [karaokeTokenIdx, setKaraokeTokenIdx] = useState<number>(-1);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [libraryInitialTab, setLibraryInitialTab] = useState<LibraryTab>('lessons');
  const [topicPickerOpen, setTopicPickerOpen] = useState<boolean>(false);
  const [lightboxMedia, setLightboxMedia] = useState<SentenceMedia | null>(null);
  const [activeLookup, setActiveLookup] = useState<ActiveTokenLookup | null>(null);
  const [themeToast, setThemeToast] = useState<string>('');

  // Shadowing gap & optional clip
  const [shadowingGapMsLeft, setShadowingGapMsLeft] = useState<number>(0);
  const [shadowingGapTotalMs, setShadowingGapTotalMs] = useState<number>(0);
  const [isRecordingClip, setIsRecordingClip] = useState<boolean>(false);
  const [hasRecordedClip, setHasRecordedClip] = useState<boolean>(false);
  const clipperRef = useRef<OptionalVoiceClipper | null>(null);

  const wasPlayingBeforeLookupRef = useRef<boolean>(false);
  const playSessionRef = useRef<number>(0);
  const gapIntervalRef = useRef<any>(null);
  const loopTimerRef = useRef<any>(null);
  const edgeSwipeRef = useRef<{ x: number; y: number } | null>(null);

  const theme = useMemo(() => getThemeById(settings.themeId), [settings.themeId]);

  // Apply CSS variables to root
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--bg', theme.bg);
    root.style.setProperty('--surface', theme.surface);
    root.style.setProperty('--surface-elevated', theme.surfaceElevated);
    root.style.setProperty('--border', theme.border);
    root.style.setProperty('--text', theme.text);
    root.style.setProperty('--text-muted', theme.textMuted);
    root.style.setProperty('--highlight-bg', theme.highlightBg);
    root.style.setProperty('--accent', theme.accent);
    root.style.setProperty('--accent-text', theme.accentText);
    root.dataset.theme = theme.id;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme.bg);
  }, [theme]);

  // Initial load: settings, study state, lessons, voices, music cache
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [loadedSettings, loadedState, loadedLessons, enVoices] = await Promise.all([
          idbLoadSettings(),
          idbLoadStudyState(),
          loadLessonsUnified(),
          getEnglishVoices()
        ]);
        if (!mounted) return;
        setSettings(loadedSettings);
        setStudyState(loadedState);
        reconcileStudyState(loadedState).then((reconciled) => {
          if (mounted && reconciled !== loadedState) {
            setStudyState(reconciled);
          }
        }).catch(() => {});
        setCustomTopics(loadedLessons.topics);
        setLessons(loadedLessons.lessons);
        if (loadedLessons.lessons.length > 0) {
          const match = loadedLessons.lessons.find((l) => l.id === loadedSettings.lastLessonId);
          setCurrentLessonId(match ? match.id : loadedLessons.lessons[0].id);
        }
        setVoices(enVoices);
        musicController.warm();
      } catch {
        if (!mounted) return;
        setThemeToast('⚠️ Lỗi tải dữ liệu, đang dùng dữ liệu trên máy');
        setTimeout(() => setThemeToast(''), 2500);
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
      stopSpeech();
      musicController.stop();
      releaseWakeLock();
    };
  }, []);

  // Persist settings
  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      idbSaveSettings(next);
      return next;
    });
  }, []);

  // Persist study state
  const updateStudyState = useCallback((updater: (prev: StudyState) => StudyState) => {
    setStudyState((prev) => {
      const next = { ...updater(prev), updatedAt: new Date().toISOString() };
      idbSaveStudyState(next);
      syncStudyStateToCloud(next, (serverState) => {
        setStudyState(serverState);
      });
      return next;
    });
  }, []);

  const topicSummaries = useMemo(
    () => mergeTopicsWithLessons(customTopics, lessons),
    [customTopics, lessons]
  );

  const activeTopicInfo = useMemo(
    () => topicSummaries.find((t) => t.slug === settings.activeTopic) || null,
    [topicSummaries, settings.activeTopic]
  );

  // Active feed list (respecting activeTopic + Saved-Only toggle)
  const feedLessons = useMemo(() => {
    const byTopic =
      settings.activeTopic && settings.activeTopic !== 'all'
        ? lessons.filter((l) => l.topic === settings.activeTopic)
        : lessons;
    const topicPool = byTopic.length > 0 ? byTopic : lessons;
    if (!settings.savedOnlyMode) return topicPool;
    const saved = topicPool.filter((l) => studyState.savedLessonIds.includes(l.id));
    return saved.length > 0 ? saved : topicPool;
  }, [lessons, settings.activeTopic, settings.savedOnlyMode, studyState.savedLessonIds]);

  const currentLesson = useMemo(
    () =>
      feedLessons.find((l) => l.id === currentLessonId) ||
      lessons.find((l) => l.id === currentLessonId) ||
      feedLessons[0] ||
      lessons[0] ||
      STARTER_LESSONS[0],
    [feedLessons, lessons, currentLessonId]
  );

  const feedPositionIdx = useMemo(() => {
    const idx = feedLessons.findIndex((l) => l.id === currentLesson.id);
    return idx >= 0 ? idx : 0;
  }, [feedLessons, currentLesson.id]);

  const feedLessonsRef = useRef<Lesson[]>(feedLessons);
  feedLessonsRef.current = feedLessons;
  const autoNextLessonRef = useRef<boolean>(settings.autoNextLesson);
  autoNextLessonRef.current = settings.autoNextLesson;

  const activeSentence = currentLesson.sentences[activeSentenceIdx] || currentLesson.sentences[0];
  const displayMedia = useMemo(
    () => resolveStickyLessonMedia(currentLesson.sentences, activeSentenceIdx),
    [currentLesson.sentences, activeSentenceIdx]
  );
  const isLessonSaved = studyState.savedLessonIds.includes(currentLesson.id);
  const lessonVocabCount = useMemo(
    () => studyState.vocab.filter((v) => v.lessonId === currentLesson.id).length,
    [studyState.vocab, currentLesson.id]
  );
  const savedVocabKeys = useMemo(
    () => new Set(studyState.vocab.map((v) => normalizeWordKey(v.text))),
    [studyState.vocab]
  );

  const clearGapTimer = useCallback(() => {
    if (gapIntervalRef.current) {
      clearInterval(gapIntervalRef.current);
      gapIntervalRef.current = null;
    }
    setShadowingGapMsLeft(0);
    setShadowingGapTotalMs(0);
  }, []);

  const stopPlayback = useCallback(() => {
    playSessionRef.current += 1;
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    clearGapTimer();
    stopSpeech();
    setIsPlaying(false);
    setKaraokeTokenIdx(-1);
    releaseWakeLock();
  }, [clearGapTimer]);

  // Switch lesson cleanly
  const switchToLesson = useCallback(
    (targetId: string) => {
      stopPlayback();
      setCurrentLessonId(targetId);
      setActiveSentenceIdx(0);
      setActiveLookup(null);
      updateSettings({ lastLessonId: targetId });
    },
    [stopPlayback, updateSettings]
  );

  const handleNextLesson = useCallback(() => {
    if (feedLessons.length <= 1) return;
    const idx = feedLessons.findIndex((l) => l.id === currentLesson.id);
    const next = feedLessons[(idx + 1) % feedLessons.length];
    if (next) switchToLesson(next.id);
  }, [feedLessons, currentLesson.id, switchToLesson]);

  const handlePrevLesson = useCallback(() => {
    if (feedLessons.length <= 1) return;
    const idx = feedLessons.findIndex((l) => l.id === currentLesson.id);
    const prev = feedLessons[(idx - 1 + feedLessons.length) % feedLessons.length];
    if (prev) switchToLesson(prev.id);
  }, [feedLessons, currentLesson.id, switchToLesson]);

  // Playback engine: drives TTS + Karaoke + Shadowing Gap + Auto-advance
  useEffect(() => {
    if (!isPlaying || !activeSentence) {
      return;
    }

    const sessionId = ++playSessionRef.current;
    acquireWakeLock();

    const tokens = tokenizeSentenceFallback(activeSentence.en, activeSentence.tokens);
    const spans = computeTokenSpans(activeSentence.en, tokens);
    let stopFallbackTicker: (() => void) | null = null;
    let boundaryHeard = false;

    const advanceAfterSentence = () => {
      if (playSessionRef.current !== sessionId) return;
      stopFallbackTicker?.();
      setKaraokeTokenIdx(-1);

      const proceedNext = () => {
        if (playSessionRef.current !== sessionId) return;
        if (settings.loopSentence) {
          // Re-trigger same sentence
          setIsPlaying(false);
          if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
          loopTimerRef.current = setTimeout(() => {
            loopTimerRef.current = null;
            if (playSessionRef.current === sessionId) {
              setIsPlaying(true);
            }
          }, 60);
          return;
        }
        if (activeSentenceIdx < currentLesson.sentences.length - 1) {
          setActiveSentenceIdx((i) => i + 1);
        } else if (autoNextLessonRef.current && feedLessonsRef.current.length > 1) {
          const list = feedLessonsRef.current;
          const idx = list.findIndex((l) => l.id === currentLesson.id);
          const next = list[(idx + 1) % list.length];
          if (next) {
            setCurrentLessonId(next.id);
            setActiveSentenceIdx(0);
            setActiveLookup(null);
            updateSettings({ lastLessonId: next.id });
          } else {
            setActiveSentenceIdx(0);
            setIsPlaying(false);
            releaseWakeLock();
          }
        } else {
          // Auto-replay lesson from sentence 0 when Auto-Next is OFF
          setActiveSentenceIdx(0);
          setReplayNonce((n) => n + 1);
        }
      };

      if (settings.shadowingMode) {
        const gapMs = Math.round(estimateSpeechMs(activeSentence.en, settings.ttsRate) * 1.15);
        const startAt = Date.now();
        setShadowingGapTotalMs(gapMs);
        setShadowingGapMsLeft(gapMs);
        gapIntervalRef.current = setInterval(() => {
          if (playSessionRef.current !== sessionId) {
            clearGapTimer();
            return;
          }
          const left = Math.max(0, gapMs - (Date.now() - startAt));
          setShadowingGapMsLeft(left);
          if (left <= 0) {
            clearGapTimer();
            proceedNext();
          }
        }, 100);
      } else {
        setTimeout(proceedNext, 350);
      }
    };

    if (settings.ttsEnabled) {
      stopFallbackTicker = createKaraokeFallbackTicker(
        activeSentence.en,
        tokens,
        settings.ttsRate,
        (idx) => {
          if (!boundaryHeard && playSessionRef.current === sessionId) {
            setKaraokeTokenIdx(idx);
          }
        }
      );

      speakText(activeSentence.en, {
        rate: settings.ttsRate,
        voiceURI: settings.ttsVoiceURI,
        onWordBoundary: (charIdx) => {
          if (playSessionRef.current !== sessionId) return;
          boundaryHeard = true;
          setKaraokeTokenIdx(findTokenIndexForChar(spans, charIdx));
        },
        onEnd: advanceAfterSentence
      });
    } else {
      // Silent timed progression when TTS muted
      const ms = estimateSpeechMs(activeSentence.en, settings.ttsRate);
      stopFallbackTicker = createKaraokeFallbackTicker(
        activeSentence.en,
        tokens,
        settings.ttsRate,
        (idx) => {
          if (playSessionRef.current === sessionId) setKaraokeTokenIdx(idx);
        }
      );
      const t = setTimeout(advanceAfterSentence, ms);
      return () => {
        clearTimeout(t);
        stopFallbackTicker?.();
        clearGapTimer();
      };
    }

    return () => {
      stopFallbackTicker?.();
      clearGapTimer();
      stopSpeech();
    };
  }, [
    isPlaying,
    activeSentenceIdx,
    replayNonce,
    currentLesson.id,
    settings.ttsEnabled,
    settings.ttsRate,
    settings.ttsVoiceURI,
    settings.loopSentence,
    settings.shadowingMode
  ]);

  // MediaSession lockscreen/earbuds integration
  useEffect(() => {
    updateMediaSession(currentLesson.title, activeSentence?.en || '', {
      onPlay: () => setIsPlaying(true),
      onPause: () => stopPlayback(),
      onPrev: () => setActiveSentenceIdx((i) => Math.max(0, i - 1)),
      onNext: () =>
        setActiveSentenceIdx((i) => Math.min(currentLesson.sentences.length - 1, i + 1))
    });
  }, [currentLesson.title, activeSentence?.en, currentLesson.sentences.length, stopPlayback]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const hasEditModal = Boolean(
        typeof document !== 'undefined' && document.querySelector('[data-testid="lesson-edit-modal"]')
      );
      const hasAudioMenu = Boolean(
        typeof document !== 'undefined' && document.querySelector('[data-testid="audio-settings-popover"]')
      );

      if (e.code === 'Escape') {
        if (activeLookup) {
          handleCloseLookup();
        } else if (hasEditModal) {
          // Handled by LessonEditModal itself
          return;
        } else if (lightboxMedia) {
          setLightboxMedia(null);
        } else if (topicPickerOpen) {
          setTopicPickerOpen(false);
        } else if (hasAudioMenu) {
          return;
        } else if (drawerOpen) {
          setDrawerOpen(false);
        } else if (libraryOpen) {
          setLibraryOpen(false);
        }
        return;
      }

      const anyOverlayOpen = Boolean(
        activeLookup ||
          hasEditModal ||
          lightboxMedia ||
          topicPickerOpen ||
          hasAudioMenu ||
          drawerOpen ||
          libraryOpen ||
          target?.closest('[role="dialog"]')
      );
      if (anyOverlayOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (isPlaying) stopPlayback();
        else setIsPlaying(true);
      } else if (e.code === 'ArrowRight') {
        setActiveSentenceIdx((i) => Math.min(currentLesson.sentences.length - 1, i + 1));
      } else if (e.code === 'ArrowLeft') {
        setActiveSentenceIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isPlaying,
    stopPlayback,
    currentLesson.sentences.length,
    activeLookup,
    lightboxMedia,
    topicPickerOpen,
    drawerOpen,
    libraryOpen
  ]);

  const handleRandomTheme = () => {
    const next = pickRandomNextTheme(settings.themeId);
    updateSettings({ themeId: next.id });
    setThemeToast(next.name);
    setTimeout(() => setThemeToast(''), 1500);
  };

  const handleToggleMusic = () => {
    if (settings.musicEnabled) {
      musicController.stop();
      updateSettings({ musicEnabled: false });
    } else {
      const track =
        DEFAULT_MUSIC_TRACKS.find((t) => t.id === settings.musicTrackId) || DEFAULT_MUSIC_TRACKS[0];
      musicController.start(track, settings.musicVolume);
      updateSettings({ musicEnabled: true });
    }
  };

  const handleSelectMusicTrack = (track: MusicTrack) => {
    updateSettings({ musicTrackId: track.id, musicEnabled: true });
    musicController.start(track, settings.musicVolume);
  };

  const handleToggleSaveLessonById = useCallback(
    (targetId: string) => {
      updateStudyState((prev) => {
        const exists = prev.savedLessonIds.includes(targetId);
        return {
          ...prev,
          savedLessonIds: exists
            ? prev.savedLessonIds.filter((id) => id !== targetId)
            : [targetId, ...prev.savedLessonIds]
        };
      });
    },
    [updateStudyState]
  );

  const handleToggleSaveLesson = () => {
    handleToggleSaveLessonById(currentLesson.id);
  };

  const handleSelectFeedTopic = useCallback(
    (slug: string) => {
      updateSettings({ activeTopic: slug });
      const matching =
        slug === 'all' ? lessons : lessons.filter((l) => l.topic === slug);
      if (matching.length > 0 && !matching.some((l) => l.id === currentLessonId)) {
        switchToLesson(matching[0].id);
      }
    },
    [lessons, currentLessonId, switchToLesson, updateSettings]
  );

  const handleUpsertTopic = useCallback(
    async (input: { slug?: string; title: string; emoji: string; description: string }): Promise<TopicInfo | null> => {
      const val = validateTopicInput(input);
      if (!val.valid || !val.topic) return null;
      const savedTopic = val.topic;
      setCustomTopics((prev) => {
        const next = [...prev.filter((t) => t.slug !== savedTopic.slug), savedTopic];
        idbSaveCustomTopics(next);
        return next;
      });
      await syncUpsertTopicToCloud(savedTopic);
      return savedTopic;
    },
    []
  );

  const handleDeleteTopic = useCallback(
    async (slug: string, reassignTo: string): Promise<boolean> => {
      const cleanSlug = slug.trim().toLowerCase();
      if (isCoreTopic(cleanSlug)) return false;
      const target =
        reassignTo && reassignTo !== cleanSlug
          ? reassignTo
          : cleanSlug === DEFAULT_FALLBACK_TOPIC
            ? 'ted'
            : DEFAULT_FALLBACK_TOPIC;

      const now = new Date().toISOString();
      const updatedLessons: Lesson[] = [];
      setLessons((prev) => {
        const next = prev.map((l) => {
          if (l.topic !== cleanSlug) return l;
          const updated: Lesson = {
            ...l,
            topic: target,
            version: (l.version || 1) + 1,
            updatedAt: now
          };
          updatedLessons.push(updated);
          return updated;
        });
        if (updatedLessons.length > 0) idbSaveLessons(updatedLessons);
        return next;
      });

      setCustomTopics((prev) => {
        const next = prev.filter((t) => t.slug !== cleanSlug);
        idbSaveCustomTopics(next);
        return next;
      });

      if (settings.activeTopic === cleanSlug) {
        updateSettings({ activeTopic: target });
      }
      const res = await syncDeleteTopicToCloud(cleanSlug, target);
      return res.ok;
    },
    [settings.activeTopic, updateSettings]
  );

  const handleUpdateLessonMeta = useCallback(
    async (
      lessonId: string,
      patch: { title: string; topic: string; level: LessonLevel; tags: string[] }
    ): Promise<boolean> => {
      let updatedLesson: Lesson | null = null;
      const now = new Date().toISOString();
      setLessons((prev) =>
        prev.map((l) => {
          if (l.id !== lessonId) return l;
          updatedLesson = {
            ...l,
            title: patch.title,
            topic: patch.topic,
            level: patch.level,
            tags: patch.tags,
            version: (l.version || 1) + 1,
            updatedAt: now
          };
          return updatedLesson;
        })
      );
      if (updatedLesson) {
        await idbSaveLesson(updatedLesson);
        const res = await syncUpsertLessonToCloud(updatedLesson, true);
        return res.ok;
      }
      return true;
    },
    []
  );

  const handleBulkMoveTopic = useCallback(async (lessonIds: string[], targetTopic: string): Promise<boolean> => {
    const idSet = new Set(lessonIds);
    const now = new Date().toISOString();
    const changed: Lesson[] = [];
    setLessons((prev) =>
      prev.map((l) => {
        if (!idSet.has(l.id)) return l;
        const next: Lesson = {
          ...l,
          topic: targetTopic,
          version: (l.version || 1) + 1,
          updatedAt: now
        };
        changed.push(next);
        return next;
      })
    );
    if (changed.length > 0) {
      await idbSaveLessons(changed);
      const res = await syncBatchLessonsToCloud(changed);
      return res.ok;
    }
    return true;
  }, []);

  const handleDeleteLessons = useCallback(
    async (lessonIds: string[]): Promise<boolean> => {
      if (lessonIds.length === 0) return true;
      const delSet = new Set(lessonIds);
      const remaining = lessons.filter((l) => !delSet.has(l.id));
      const fallbackId = delSet.has(currentLessonId) ? remaining[0]?.id || '' : '';

      const existingDeleted = await idbLoadDeletedLessonIds();
      await idbSaveDeletedLessonIds([...existingDeleted, ...lessonIds]);
      await idbDeleteLessons(lessonIds);

      setLessons(remaining);

      if (fallbackId) {
        switchToLesson(fallbackId);
      }

      updateStudyState((prev) => ({
        ...prev,
        savedLessonIds: prev.savedLessonIds.filter((id) => !delSet.has(id))
      }));

      const res = await syncDeleteLessonsToCloud(lessonIds);
      return res.ok;
    },
    [lessons, currentLessonId, switchToLesson, updateStudyState]
  );

  const handleRestoreStarterLessons = useCallback(async (): Promise<number> => {
    const existingIds = new Set(lessons.map((l) => l.id));
    const missing = STARTER_LESSONS.filter((s) => !existingIds.has(s.id));
    if (missing.length === 0) return 0;

    const starterSet = new Set(missing.map((m) => m.id));
    const existingDeleted = await idbLoadDeletedLessonIds();
    await idbSaveDeletedLessonIds(existingDeleted.filter((id) => !starterSet.has(id)));
    await idbSaveLessons(missing);

    setLessons((prev) => [...prev, ...missing]);
    syncBatchLessonsToCloud(missing);
    return missing.length;
  }, [lessons]);

  const handleImportBundle = useCallback(
    async (importedLessons: Lesson[], importedTopics: TopicInfo[]) => {
      if (importedTopics.length > 0) {
        setCustomTopics((prev) => {
          const map = new Map(prev.map((t) => [t.slug, t]));
          for (const t of importedTopics) map.set(t.slug, t);
          const next = Array.from(map.values());
          idbSaveCustomTopics(next);
          return next;
        });
        for (const t of importedTopics) {
          syncUpsertTopicToCloud(t);
        }
      }

      if (importedLessons.length > 0) {
        const importedIds = new Set(importedLessons.map((l) => l.id));
        const existingDeleted = await idbLoadDeletedLessonIds();
        await idbSaveDeletedLessonIds(existingDeleted.filter((id) => !importedIds.has(id)));
        await idbSaveLessons(importedLessons);

        setLessons((prev) => {
          const map = new Map(prev.map((l) => [l.id, l]));
          for (const l of importedLessons) map.set(l.id, l);
          return Array.from(map.values());
        });
        syncBatchLessonsToCloud(importedLessons);
      }
    },
    []
  );

  // Tap & Hold Lookup -> Auto-Pause -> Save -> Auto-Resume
  const handleTokenHoldLookup = (lookup: ActiveTokenLookup) => {
    wasPlayingBeforeLookupRef.current = isPlaying;
    if (isPlaying) stopPlayback();
    setActiveLookup(lookup);
  };

  const handleCloseLookup = () => {
    setActiveLookup(null);
    if (wasPlayingBeforeLookupRef.current) {
      wasPlayingBeforeLookupRef.current = false;
      setIsPlaying(true);
    }
  };

  const handleToggleSaveToken = (token: LessonToken) => {
    const key = normalizeWordKey(token.text);
    updateStudyState((prev) => {
      const exists = prev.vocab.some((v) => normalizeWordKey(v.text) === key);
      if (exists) {
        return {
          ...prev,
          vocab: prev.vocab.filter((v) => normalizeWordKey(v.text) !== key)
        };
      }
      const nowIso = new Date().toISOString();
      const item: SavedVocabItem = {
        id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        lessonId: currentLesson.id,
        lessonTitle: currentLesson.title,
        text: token.text.replace(/[.,!?;:]+$/, ''),
        meaning: token.meaning,
        ipa: token.ipa,
        pos: token.pos,
        mastered: false,
        savedAt: nowIso,
        reviewCount: 0,
        easeFactor: DEFAULT_EASE_FACTOR,
        intervalDays: 0,
        repetitions: 0,
        nextReviewAt: nowIso
      };
      return {
        ...prev,
        vocab: [item, ...prev.vocab]
      };
    });
  };

  const handleToggleRecordClip = async () => {
    if (!clipperRef.current) clipperRef.current = new OptionalVoiceClipper();
    if (isRecordingClip) {
      const url = await clipperRef.current.stopRecording();
      setIsRecordingClip(false);
      if (url) setHasRecordedClip(true);
    } else {
      const ok = await clipperRef.current.startRecording();
      if (ok) setIsRecordingClip(true);
    }
  };

  // Right-edge swipe to open Drawer
  const onShellTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    if (t.clientX > window.innerWidth - 28) {
      edgeSwipeRef.current = { x: t.clientX, y: t.clientY };
    } else {
      edgeSwipeRef.current = null;
    }
  };

  const onShellTouchEnd = (e: TouchEvent) => {
    if (!edgeSwipeRef.current) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = edgeSwipeRef.current.x - t.clientX;
    const dy = Math.abs(edgeSwipeRef.current.y - t.clientY);
    edgeSwipeRef.current = null;
    if (dx > 48 && dy < 60) {
      setDrawerOpen(true);
    }
  };

  return (
    <div
      className="app-shell"
      onTouchStart={onShellTouchStart}
      onTouchEnd={onShellTouchEnd}
      data-testid="app-shell"
    >
      {/* 1. Top Bar */}
      <header className="top-bar" data-testid="top-bar">
        <div className="top-left">
          <button
            type="button"
            className="top-icon-btn"
            onClick={() => {
              setLibraryInitialTab('lessons');
              setLibraryOpen(true);
            }}
            aria-label="Mở thư viện bài học"
            data-testid="back-library-btn"
          >
            ←
          </button>
          <div className="top-title-stack">
            <h1 className="lesson-title" title={currentLesson.title} data-testid="lesson-title">
              {currentLesson.title}
            </h1>
            <button
              type="button"
              className={`top-topic-pill ${settings.activeTopic !== 'all' ? 'filtered' : ''}`}
              onClick={() => setTopicPickerOpen(true)}
              aria-label="Chọn chủ đề bài học"
              data-testid="top-topic-pill"
            >
              <span>
                {activeTopicInfo ? `${activeTopicInfo.emoji} ${activeTopicInfo.title}` : '🌐 Tất cả'}
              </span>
              <span className="top-topic-pos">
                {feedPositionIdx + 1}/{feedLessons.length}
                {settings.autoNextLesson ? ' · ⏭' : ''}
              </span>
              <span>▾</span>
            </button>
          </div>
        </div>

        <div className="top-right">
          <button
            type="button"
            className={`top-icon-btn music-btn ${settings.musicEnabled ? 'active' : ''}`}
            onClick={handleToggleMusic}
            aria-label={settings.musicEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
            title={settings.musicEnabled ? 'Nhạc nền: BẬT' : 'Nhạc nền: TẮT'}
            data-testid="music-toggle-btn"
          >
            🎵
          </button>
          <button
            type="button"
            className="top-icon-btn palette-btn"
            onClick={handleRandomTheme}
            aria-label="Đổi theme ngẫu nhiên"
            title={`Theme: ${theme.name}`}
            data-testid="theme-random-btn"
          >
            🎨
          </button>
          <button
            type="button"
            className="top-icon-btn drawer-btn"
            onClick={() => setDrawerOpen(true)}
            aria-label="Mở sổ từ vựng và ghi chú"
            data-testid="open-drawer-btn"
          >
            📖
            {lessonVocabCount > 0 && (
              <span className="vocab-badge" data-testid="vocab-badge">
                {lessonVocabCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {themeToast && (
        <div className="theme-toast" role="status" data-testid="theme-toast">
          🎨 {themeToast}
        </div>
      )}

      {/* 2. Dynamic Height Media Area & 3. Transcript Area (or Empty State) */}
      {!isLoading && lessons.length === 0 ? (
        <main className="empty-feed-state" data-testid="empty-feed-state">
          <div style={{ fontSize: '2.2rem', marginBottom: '8px' }}>📚</div>
          <h2 style={{ margin: '0 0 8px', fontSize: '1.1rem' }}>Chưa có bài học nào</h2>
          <p style={{ margin: '0 0 16px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Bạn có thể khôi phục 6 bài học mẫu hoặc mở Thư viện để thêm bài mới.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="token-action-btn primary"
              onClick={async () => {
                await handleRestoreStarterLessons();
              }}
              data-testid="restore-starter-cta"
            >
              ↺ Khôi phục bài mẫu
            </button>
            <button
              type="button"
              className="token-action-btn"
              onClick={() => {
                setLibraryInitialTab('lessons');
                setLibraryOpen(true);
              }}
            >
              📚 Mở thư viện
            </button>
          </div>
        </main>
      ) : (
        <>
          <DynamicMediaArea
            media={displayMedia}
            canSwitchLesson={feedLessons.length > 1}
            onOpenLightbox={(m) => setLightboxMedia(m)}
            onSwipePrevLesson={handlePrevLesson}
            onSwipeNextLesson={handleNextLesson}
          />

          <TranscriptArea
            lesson={currentLesson}
            activeSentenceIdx={activeSentenceIdx}
            replayNonce={replayNonce}
            activeKaraokeTokenIdx={karaokeTokenIdx}
            isPlaying={isPlaying}
            blindListening={settings.blindListening}
            activeLookup={activeLookup}
            savedVocabKeys={savedVocabKeys}
            canSwitchLesson={feedLessons.length > 1}
            onSelectSentence={(idx) => setActiveSentenceIdx(idx)}
            onTokenHoldLookup={handleTokenHoldLookup}
            onSwipePrevLesson={handlePrevLesson}
            onSwipeNextLesson={handleNextLesson}
          />
        </>
      )}

      {/* 4. Bottom Control Bar */}
      <BottomControlBar
        isPlaying={isPlaying}
        isLessonSaved={isLessonSaved}
        savedOnlyMode={settings.savedOnlyMode}
        ttsEnabled={settings.ttsEnabled}
        ttsRate={settings.ttsRate}
        ttsVoiceURI={settings.ttsVoiceURI}
        voices={voices}
        loopSentence={settings.loopSentence}
        blindListening={settings.blindListening}
        autoNextLesson={settings.autoNextLesson}
        shadowingMode={settings.shadowingMode}
        shadowingGapMsLeft={shadowingGapMsLeft}
        shadowingGapTotalMs={shadowingGapTotalMs}
        isRecordingClip={isRecordingClip}
        hasRecordedClip={hasRecordedClip}
        musicEnabled={settings.musicEnabled}
        musicTrackId={settings.musicTrackId}
        musicVolume={settings.musicVolume}
        onTogglePlay={() => {
          if (isPlaying) stopPlayback();
          else setIsPlaying(true);
        }}
        onRestartOrPrev={() => {
          if (activeSentenceIdx > 0) setActiveSentenceIdx((i) => i - 1);
          else setActiveSentenceIdx(0);
        }}
        onToggleSaveLesson={handleToggleSaveLesson}
        onToggleSavedOnlyMode={() => updateSettings({ savedOnlyMode: !settings.savedOnlyMode })}
        onToggleTts={() => updateSettings({ ttsEnabled: !settings.ttsEnabled })}
        onChangeRate={(rate) => updateSettings({ ttsRate: rate })}
        onChangeVoice={(voiceURI) => updateSettings({ ttsVoiceURI: voiceURI })}
        onToggleLoop={() => updateSettings({ loopSentence: !settings.loopSentence })}
        onToggleBlind={() => updateSettings({ blindListening: !settings.blindListening })}
        onToggleAutoNext={() => updateSettings({ autoNextLesson: !settings.autoNextLesson })}
        onToggleShadowing={() => updateSettings({ shadowingMode: !settings.shadowingMode })}
        onToggleRecordClip={handleToggleRecordClip}
        onPlayRecordedClip={() => clipperRef.current?.playLastClip()}
        onToggleMusic={handleToggleMusic}
        onSelectMusicTrack={handleSelectMusicTrack}
        onChangeMusicVolume={(vol) => {
          updateSettings({ musicVolume: vol });
          musicController.setVolume(vol);
        }}
      />

      {/* Token Tap & Hold Lookup Popover */}
      {activeLookup && (
        <TokenPopover
          lookup={activeLookup}
          isSaved={savedVocabKeys.has(normalizeWordKey(activeLookup.token.text))}
          onSpeakToken={(text) => speakText(text, { rate: settings.ttsRate, voiceURI: settings.ttsVoiceURI })}
          onToggleSave={(tok) => handleToggleSaveToken(tok)}
          onClose={handleCloseLookup}
        />
      )}

      {/* Right Slide-Over Drawer */}
      <VocabNotesDrawer
        isOpen={drawerOpen}
        lessonId={currentLesson.id}
        lessonTitle={currentLesson.title}
        vocab={studyState.vocab}
        notes={studyState.notesByLesson[currentLesson.id] || ''}
        onClose={() => setDrawerOpen(false)}
        onSpeakWord={(text) => speakText(text, { rate: settings.ttsRate, voiceURI: settings.ttsVoiceURI })}
        onToggleMastered={(id) =>
          updateStudyState((prev) => ({
            ...prev,
            vocab: prev.vocab.map((v) => {
              if (v.id !== id) return v;
              const nextMastered = !v.mastered;
              const nowMs = Date.now();
              return nextMastered
                ? {
                    ...v,
                    mastered: true,
                    intervalDays: Math.max(v.intervalDays || 0, 7),
                    nextReviewAt: new Date(nowMs + 7 * DAY_MS).toISOString()
                  }
                : {
                    ...v,
                    mastered: false,
                    nextReviewAt: new Date(nowMs).toISOString()
                  };
            })
          }))
        }
        onDeleteVocab={(id) =>
          updateStudyState((prev) => ({
            ...prev,
            vocab: prev.vocab.filter((v) => v.id !== id)
          }))
        }
        onReviewVocab={(id, rating: SrsRating) =>
          updateStudyState((prev) => ({
            ...prev,
            vocab: prev.vocab.map((v) => (v.id === id ? computeNextReview(v, rating) : v))
          }))
        }
        onChangeNotes={(val) =>
          updateStudyState((prev) => ({
            ...prev,
            notesByLesson: { ...prev.notesByLesson, [currentLesson.id]: val }
          }))
        }
      />

      {/* Topic Quick Picker */}
      <TopicQuickPicker
        isOpen={topicPickerOpen}
        topics={topicSummaries}
        activeTopic={settings.activeTopic}
        totalLessons={lessons.length}
        savedOnlyMode={settings.savedOnlyMode}
        autoNextLesson={settings.autoNextLesson}
        onToggleAutoNext={() => updateSettings({ autoNextLesson: !settings.autoNextLesson })}
        onSelectTopic={handleSelectFeedTopic}
        onManageTopics={() => {
          setLibraryInitialTab('topics');
          setLibraryOpen(true);
        }}
        onClose={() => setTopicPickerOpen(false)}
      />

      {/* Library & AI MCP Sheet */}
      <LibrarySheet
        isOpen={libraryOpen}
        initialTab={libraryInitialTab}
        lessons={lessons}
        topics={topicSummaries}
        activeTopic={settings.activeTopic}
        currentLessonId={currentLesson.id}
        savedLessonIds={studyState.savedLessonIds}
        onClose={() => setLibraryOpen(false)}
        onSelectLesson={switchToLesson}
        onSelectFeedTopic={handleSelectFeedTopic}
        onToggleSaveLessonById={handleToggleSaveLessonById}
        onUpdateLessonMeta={handleUpdateLessonMeta}
        onDeleteLessons={handleDeleteLessons}
        onBulkMoveTopic={handleBulkMoveTopic}
        onRestoreStarterLessons={handleRestoreStarterLessons}
        onImportBundle={handleImportBundle}
        onUpsertTopic={handleUpsertTopic}
        onDeleteTopic={handleDeleteTopic}
        onRefreshLessons={async () => {
          const res = await loadLessonsUnified();
          if (res.lessons.length > 0) setLessons(res.lessons);
          setCustomTopics(res.topics);
        }}
      />

      {/* Fullscreen Pinch-to-Zoom Lightbox */}
      {lightboxMedia && (
        <MediaLightbox media={lightboxMedia} onClose={() => setLightboxMedia(null)} />
      )}
    </div>
  );
}
