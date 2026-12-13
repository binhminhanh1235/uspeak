import { Lesson, StudyState, TopicInfo } from '../../../shared/schema';
import { DEFAULT_THEME_ID, ThemeId } from '../../../shared/themes';

const DB_NAME = 'uspeak-db';
const DB_VERSION = 1;
const STORE_LESSONS = 'lessons';
const STORE_META = 'meta';
const KEY_STUDY_STATE = 'study_state';
const KEY_SETTINGS = 'user_settings';
const KEY_TOPICS = 'custom_topics';
const KEY_DELETED_IDS = 'deleted_lesson_ids';
const LS_THEME_KEY = 'uspeak_theme_id';
const LS_SETTINGS_KEY = 'uspeak_settings_v1';
const LS_STATE_KEY = 'uspeak_study_state_v1';
const LS_TOPICS_KEY = 'uspeak_topics_v1';
const LS_DELETED_IDS_KEY = 'uspeak_deleted_lessons_v1';

export interface UserSettings {
  themeId: ThemeId;
  ttsEnabled: boolean;
  ttsRate: number;
  ttsVoiceURI: string;
  musicEnabled: boolean;
  musicTrackId: string;
  musicVolume: number;
  loopSentence: boolean;
  shadowingMode: boolean;
  blindListening: boolean;
  savedOnlyMode: boolean;
  autoNextLesson: boolean;
  activeTopic: string;
  lastLessonId: string;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  themeId: DEFAULT_THEME_ID,
  ttsEnabled: true,
  ttsRate: 1.0,
  ttsVoiceURI: '',
  musicEnabled: false,
  musicTrackId: 'exodus',
  musicVolume: 0.18,
  loopSentence: false,
  shadowingMode: false,
  blindListening: false,
  savedOnlyMode: false,
  autoNextLesson: false,
  activeTopic: 'all',
  lastLessonId: 'lesson-01-building-myself'
};

export const DEFAULT_STUDY_STATE: StudyState = {
  savedLessonIds: [],
  vocab: [],
  notesByLesson: {},
  updatedAt: new Date(0).toISOString()
};

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_LESSONS)) {
          db.createObjectStore(STORE_LESSONS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGetAllLessons(): Promise<Lesson[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_LESSONS, 'readonly');
      const store = tx.objectStore(STORE_LESSONS);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbSaveLessons(lessons: Lesson[]): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_LESSONS, 'readwrite');
      const store = tx.objectStore(STORE_LESSONS);
      for (const l of lessons) {
        if (l?.id) store.put(l);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbSaveLesson(lesson: Lesson): Promise<void> {
  return idbSaveLessons([lesson]);
}

export async function idbDeleteLessons(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_LESSONS, 'readwrite');
      const store = tx.objectStore(STORE_LESSONS);
      for (const id of ids) {
        if (id) store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbLoadCustomTopics(): Promise<TopicInfo[]> {
  try {
    const lsRaw = localStorage.getItem(LS_TOPICS_KEY);
    if (lsRaw) {
      const parsed = JSON.parse(lsRaw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}

  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(KEY_TOPICS);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbSaveCustomTopics(topics: TopicInfo[]): Promise<void> {
  try {
    localStorage.setItem(LS_TOPICS_KEY, JSON.stringify(topics));
  } catch {}

  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put(topics, KEY_TOPICS);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbLoadDeletedLessonIds(): Promise<string[]> {
  try {
    const lsRaw = localStorage.getItem(LS_DELETED_IDS_KEY);
    if (lsRaw) {
      const parsed = JSON.parse(lsRaw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}

  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(KEY_DELETED_IDS);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbSaveDeletedLessonIds(ids: string[]): Promise<void> {
  const unique = Array.from(new Set(ids));
  try {
    localStorage.setItem(LS_DELETED_IDS_KEY, JSON.stringify(unique));
  } catch {}

  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put(unique, KEY_DELETED_IDS);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getInitialThemeIdSync(): ThemeId {
  try {
    const saved = localStorage.getItem(LS_THEME_KEY);
    if (saved) return saved as ThemeId;
  } catch {}
  return DEFAULT_THEME_ID;
}

export async function idbLoadSettings(): Promise<UserSettings> {
  const fallbackTheme = getInitialThemeIdSync();
  try {
    const lsRaw = localStorage.getItem(LS_SETTINGS_KEY);
    if (lsRaw) {
      const parsed = JSON.parse(lsRaw);
      return { ...DEFAULT_USER_SETTINGS, ...parsed, themeId: parsed.themeId || fallbackTheme };
    }
  } catch {}

  const db = await openDb();
  if (!db) return { ...DEFAULT_USER_SETTINGS, themeId: fallbackTheme };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(KEY_SETTINGS);
      req.onsuccess = () => {
        if (req.result) {
          resolve({ ...DEFAULT_USER_SETTINGS, ...req.result });
        } else {
          resolve({ ...DEFAULT_USER_SETTINGS, themeId: fallbackTheme });
        }
      };
      req.onerror = () => resolve({ ...DEFAULT_USER_SETTINGS, themeId: fallbackTheme });
    } catch {
      resolve({ ...DEFAULT_USER_SETTINGS, themeId: fallbackTheme });
    }
  });
}

export async function idbSaveSettings(settings: UserSettings): Promise<void> {
  try {
    localStorage.setItem(LS_THEME_KEY, settings.themeId);
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {}

  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put(settings, KEY_SETTINGS);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface OutboxEntry {
  kind: 'upsertLesson' | 'deleteLesson' | 'upsertTopic' | 'deleteTopic';
  key: string;
  payload?: any;
  ts: string;
}

const LS_OUTBOX_KEY = 'uspeak_outbox_v1';

export function loadOutbox(): OutboxEntry[] {
  try {
    const raw = localStorage.getItem(LS_OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOutbox(entries: OutboxEntry[]): void {
  try {
    localStorage.setItem(LS_OUTBOX_KEY, JSON.stringify(entries));
  } catch {}
}

export function enqueueOutbox(entry: OutboxEntry): void {
  const list = loadOutbox();
  const isLessonOp = entry.kind === 'upsertLesson' || entry.kind === 'deleteLesson';
  const isTopicOp = entry.kind === 'upsertTopic' || entry.kind === 'deleteTopic';
  const filtered = list.filter((item) => {
    if (item.key !== entry.key) return true;
    if (isLessonOp && (item.kind === 'upsertLesson' || item.kind === 'deleteLesson')) return false;
    if (isTopicOp && (item.kind === 'upsertTopic' || item.kind === 'deleteTopic')) return false;
    return item.kind !== entry.kind;
  });
  filtered.push(entry);
  saveOutbox(filtered);
}

export function removeOutboxEntry(kind: OutboxEntry['kind'], key: string): void {
  const list = loadOutbox();
  const next = list.filter((item) => !(item.kind === kind && item.key === key));
  if (next.length !== list.length) saveOutbox(next);
}

export async function idbLoadStudyState(): Promise<StudyState> {
  let lsState: StudyState | null = null;
  try {
    const lsRaw = localStorage.getItem(LS_STATE_KEY);
    if (lsRaw) {
      lsState = { ...DEFAULT_STUDY_STATE, ...JSON.parse(lsRaw) };
    }
  } catch {}

  const db = await openDb();
  if (!db) return lsState || { ...DEFAULT_STUDY_STATE };

  const idbState = await new Promise<StudyState | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(KEY_STUDY_STATE);
      req.onsuccess = () => {
        resolve(req.result ? { ...DEFAULT_STUDY_STATE, ...req.result } : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  if (lsState && idbState) {
    const tLs = new Date(lsState.updatedAt || 0).getTime();
    const tIdb = new Date(idbState.updatedAt || 0).getTime();
    return tIdb > tLs ? idbState : lsState;
  }
  return idbState || lsState || { ...DEFAULT_STUDY_STATE };
}

export async function idbSaveStudyState(state: StudyState): Promise<void> {
  try {
    localStorage.setItem(LS_STATE_KEY, JSON.stringify(state));
  } catch {}

  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put(state, KEY_STUDY_STATE);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
