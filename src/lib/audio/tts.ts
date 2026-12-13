let cachedVoices: SpeechSynthesisVoice[] = [];
let duckingCallback: ((isActive: boolean) => void) | null = null;
let fallbackTimer: any = null;
let speechSeq = 0;

export function registerTtsDuckingHook(cb: (isActive: boolean) => void) {
  duckingCallback = cb;
}

export function estimateSpeechMs(text: string, rate = 1.0): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length || 1;
  const wpm = 145 * Math.max(0.5, Math.min(2.0, rate));
  return Math.max(1400, Math.round((words / wpm) * 60_000) + 350);
}

export function getEnglishVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }

    const loadVoices = () => {
      const allVoices = window.speechSynthesis.getVoices() || [];
      const enVoices = allVoices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
      const pool = enVoices.length > 0 ? enVoices : allVoices;

      const sorted = [...pool].sort((a, b) => {
        const score = (v: SpeechSynthesisVoice) => {
          const name = (v.name || '').toLowerCase();
          if (name.includes('natural') || name.includes('online')) return 5;
          if (
            name.includes('ava') ||
            name.includes('samantha') ||
            name.includes('enhanced') ||
            name.includes('premium')
          ) {
            return 4;
          }
          if (name.includes('google') || name.includes('siri')) return 3;
          if (v.lang && (v.lang.toLowerCase() === 'en-us' || v.lang.toLowerCase() === 'en-gb')) return 2;
          return 0;
        };
        return score(b) - score(a);
      });

      cachedVoices = sorted;
      resolve(cachedVoices);
    };

    const initial = window.speechSynthesis.getVoices();
    if (initial && initial.length > 0) {
      loadVoices();
    } else {
      window.speechSynthesis.onvoiceschanged = loadVoices;
      setTimeout(loadVoices, 200);
    }
  });
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  getEnglishVoices();
}

export function stopSpeech() {
  speechSeq += 1;
  if (fallbackTimer) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
  duckingCallback?.(false);
}

export async function speakText(
  text: string,
  options: {
    rate?: number;
    voiceURI?: string;
    onWordBoundary?: (charIndex: number) => void;
    onStart?: () => void;
    onEnd?: () => void;
  } = {}
) {
  if (!text.trim()) {
    options.onEnd?.();
    return;
  }

  stopSpeech();
  const mySeq = ++speechSeq;

  const rate = Math.max(0.5, Math.min(2.0, Number(options.rate) || 1.0));
  const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;

  if (!hasSpeech) {
    options.onStart?.();
    duckingCallback?.(true);
    fallbackTimer = setTimeout(() => {
      if (mySeq !== speechSeq) return;
      duckingCallback?.(false);
      options.onEnd?.();
    }, estimateSpeechMs(text, rate));
    return;
  }

  let voices = cachedVoices;
  if (!voices || voices.length === 0) {
    voices = await getEnglishVoices();
  }
  if (mySeq !== speechSeq) return;

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = rate;

  let selected: SpeechSynthesisVoice | null = null;
  if (options.voiceURI && voices.length > 0) {
    selected = voices.find((v) => v.voiceURI === options.voiceURI) || null;
  }
  if (!selected && voices.length > 0) {
    selected = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en')) || voices[0] || null;
  }
  if (selected) utterance.voice = selected;

  let started = false;
  let finished = false;
  const startOnce = () => {
    if (started || finished || mySeq !== speechSeq) return;
    started = true;
    duckingCallback?.(true);
    options.onStart?.();
  };
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    if (mySeq === speechSeq) {
      duckingCallback?.(false);
      options.onEnd?.();
    }
  };

  utterance.onstart = startOnce;

  utterance.onboundary = (event: SpeechSynthesisEvent) => {
    if (mySeq !== speechSeq) return;
    if (!started) startOnce();
    if (typeof event.charIndex === 'number') {
      options.onWordBoundary?.(event.charIndex);
    }
  };

  utterance.onend = finishOnce;
  utterance.onerror = finishOnce;

  // Safety timeout in case headless or mobile browser stalls onstart/onend
  const safetyMs = estimateSpeechMs(text, rate) + 3500;
  fallbackTimer = setTimeout(() => {
    if (!started) startOnce();
    finishOnce();
  }, safetyMs);

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    finishOnce();
  }
}
