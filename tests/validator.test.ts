import { describe, expect, it } from 'vitest';
import { tokenizeSentenceFallback } from '../shared/schema';
import { STARTER_LESSONS } from '../shared/starter-lessons';
import { sanitizeSvg, validateLesson } from '../shared/validator';

describe('uSpeak Lesson Validator & Sanitizer', () => {
  it('validates all 6 starter lessons with zero errors', () => {
    expect(STARTER_LESSONS).toHaveLength(6);
    const seen = new Set<string>();
    for (const lesson of STARTER_LESSONS) {
      const res = validateLesson(lesson, seen, false);
      expect(res.valid).toBe(true);
      expect(res.errors).toEqual([]);
      seen.add(lesson.id);
    }
  });

  it('rejects unsafe SVG with script or event handlers and sanitizes raw SVG', () => {
    const dirty = '<svg onload="alert(1)"><script>evil()</script><circle cx="10" cy="10" r="5"/></svg>';
    const clean = sanitizeSvg(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onload=');
    expect(clean).toContain('<circle');

    const res = validateLesson({
      id: 'bad-svg-lesson',
      title: 'Bad SVG',
      topic: 'tech',
      sentences: [{ id: 's1', en: 'Hello.', vi: 'Xin chào.', media: { type: 'svg', svg: dirty } }]
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.code === 'UNSAFE_SVG')).toBe(true);
  });

  it('provides fallback tokenization when tokens are omitted', () => {
    const tokens = tokenizeSentenceFallback('Simple as that.');
    expect(tokens.map((t) => t.text)).toEqual(['Simple', 'as', 'that.']);
  });
});
