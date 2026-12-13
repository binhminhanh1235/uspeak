import { LessonToken } from '../../../shared/schema';

export interface TokenSpan {
  index: number;
  start: number;
  end: number;
}

export function computeTokenSpans(en: string, tokens: LessonToken[]): TokenSpan[] {
  const spans: TokenSpan[] = [];
  let cursor = 0;
  const lower = en.toLowerCase();

  tokens.forEach((tok, index) => {
    const needle = tok.text.trim().toLowerCase();
    const found = needle ? lower.indexOf(needle, cursor) : -1;
    if (found >= 0) {
      spans.push({ index, start: found, end: found + needle.length });
      cursor = found + needle.length;
    } else {
      const approxLen = Math.max(1, tok.text.length);
      spans.push({ index, start: cursor, end: cursor + approxLen });
      cursor += approxLen + 1;
    }
  });
  return spans;
}

export function findTokenIndexForChar(spans: TokenSpan[], charIndex: number): number {
  for (let i = spans.length - 1; i >= 0; i--) {
    if (charIndex >= spans[i].start) return spans[i].index;
  }
  return 0;
}

export function createKaraokeFallbackTicker(
  en: string,
  tokens: LessonToken[],
  rate: number,
  onTokenIndex: (idx: number) => void
): () => void {
  if (tokens.length === 0) return () => {};
  const words = en.trim().split(/\s+/).filter(Boolean).length || 1;
  const wpm = 145 * Math.max(0.5, Math.min(2.0, rate));
  const totalMs = Math.max(1000, Math.round((words / wpm) * 60_000));
  const stepMs = Math.max(180, Math.round(totalMs / tokens.length));

  let current = 0;
  onTokenIndex(0);
  const timer = setInterval(() => {
    current += 1;
    if (current < tokens.length) {
      onTokenIndex(current);
    } else {
      clearInterval(timer);
    }
  }, stepMs);

  return () => clearInterval(timer);
}
