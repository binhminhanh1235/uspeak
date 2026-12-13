import { describe, expect, it } from 'vitest';
import { resolveStickyLessonMedia, tokenizeSentenceFallback } from '../shared/schema';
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

  it('reconciles partial tokens with sentence.en without dropping any words', () => {
    const tr1 = tokenizeSentenceFallback(
      'Excuse me, could you point me toward the international departures gate?',
      [
        { text: 'Excuse me,', meaning: 'Xin lỗi', ipa: '/ɪkˈskjuːz miː/' },
        { text: 'point me toward', meaning: 'chỉ giúp mình về hướng', ipa: '/pɔɪnt miː təˈwɔːrd/' },
        { text: 'departures gate?', meaning: 'cổng khởi hành', ipa: '/dɪˈpɑːr.tʃərz ɡeɪt/' }
      ]
    );
    expect(tr1.map((t) => t.text).join(' ')).toBe(
      'Excuse me, could you point me toward the international departures gate?'
    );
    expect(tr1.find((t) => t.text === 'point me toward')?.ipa).toBe('/pɔɪnt miː təˈwɔːrd/');

    // Word-boundary safety: "to" should not match inside "toward" or "in" inside "window"
    const boundary = tokenizeSentenceFallback('Point me toward a window seat in the cabin.', [
      { text: 'to', meaning: 'đến' },
      { text: 'in', meaning: 'ở trong' }
    ]);
    expect(boundary.map((t) => t.text).join(' ')).toBe('Point me toward a window seat in the cabin.');
    expect(boundary.find((t) => t.text === 'in')?.meaning).toBe('ở trong');
    expect(boundary.some((t) => t.text === 'to')).toBe(false);

    // Trailing punctuation not included in curated token should attach cleanly
    const punct = tokenizeSentenceFallback('Yes, indeed!', [{ text: 'Yes', meaning: 'Vâng' }]);
    expect(punct.map((t) => t.text)).toEqual(['Yes,', 'indeed!']);
  });

  it('preserves 100% of words across all 6 starter lessons when tokenized', () => {
    for (const lesson of STARTER_LESSONS) {
      for (const s of lesson.sentences) {
        const tokens = tokenizeSentenceFallback(s.en, s.tokens);
        expect(tokens.map((t) => t.text).join(' ')).toBe(s.en.trim());
      }
    }
  });

  it('keeps sticky lesson media across null-media sentences and collapses only when lesson has zero media', () => {
    const airport = STARTER_LESSONS.find((l) => l.id === 'lesson-06-airport-travel')!;
    expect(resolveStickyLessonMedia(airport.sentences, 0)?.type).toBe('diagram');
    expect(resolveStickyLessonMedia(airport.sentences, 1)?.type).toBe('diagram');
    expect(resolveStickyLessonMedia(airport.sentences, 2)?.type).toBe('diagram');

    const ted = STARTER_LESSONS.find((l) => l.id === 'lesson-01-building-myself')!;
    // s4 & s5 have media: null -> should stick to s3's compare diagram; s6 switches to cycle diagram
    expect((resolveStickyLessonMedia(ted.sentences, 3) as any)?.diagram?.layout).toBe('compare');
    expect((resolveStickyLessonMedia(ted.sentences, 4) as any)?.diagram?.layout).toBe('compare');
    expect((resolveStickyLessonMedia(ted.sentences, 5) as any)?.diagram?.layout).toBe('cycle');

    // Lesson with zero media returns null
    const coffee = STARTER_LESSONS.find((l) => l.id === 'lesson-04-coffee-smalltalk')!;
    expect(resolveStickyLessonMedia(coffee.sentences, 0)).toBeNull();
    expect(resolveStickyLessonMedia(coffee.sentences, 2)).toBeNull();

    // Forward fallback if first sentence has media: null but later sentence has media
    const laterMediaLesson = [
      { id: 'a', en: 'First.', vi: 'Một.', media: null },
      { id: 'b', en: 'Second.', vi: 'Hai.', media: { type: 'image' as const, url: 'https://example.com/a.png' } }
    ];
    expect(resolveStickyLessonMedia(laterMediaLesson, 0)?.type).toBe('image');
  });

  it('blocks SVG XSS bypass vectors and data:image/svg+xml URLs while preserving valid diagrams', () => {
    const payloads = [
      '<svg/onload=alert(1)><rect width="10" height="10"/></svg>',
      '<svg><script href="https://evil.example/x.js"/></svg>',
      '<svg><scri<script></script>pt>alert(1)</script></svg>',
      '<svg><a href="&#x6a;avascript:alert(1)"><rect width="10" height="10"/></a></svg>',
      '<svg><iframe src="https://evil.example"></iframe></svg>',
      '<svg><use href="data:image/svg+xml;base64,PHN2Zz4="/></svg>',
      '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>',
      '<svg><rect style="background:url(javascript:alert(1))" width="10" height="10"/></svg>'
    ];

    for (const svg of payloads) {
      const clean = sanitizeSvg(svg);
      expect(clean.toLowerCase()).not.toMatch(/<script|on[a-z]+\s*=|javascript:|<iframe|<foreignobject|<use/);

      const res = validateLesson({
        id: 'sec-02-svg-bypass',
        title: 'XSS Probe',
        topic: 'tech',
        sentences: [{ id: 's1', en: 'Hello.', vi: 'Xin chào.', media: { type: 'svg', svg } }]
      });
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.code === 'UNSAFE_SVG')).toBe(true);
    }

    const svgDataUrlRes = validateLesson({
      id: 'sec-02-data-svg-url',
      title: 'Data SVG URL',
      topic: 'tech',
      sentences: [
        {
          id: 's1',
          en: 'Hello.',
          vi: 'Xin chào.',
          media: { type: 'image', url: 'data:image/svg+xml,<svg onload=alert(1)>' }
        }
      ]
    });
    expect(svgDataUrlRes.valid).toBe(false);
    expect(svgDataUrlRes.errors.some((e) => e.code === 'INVALID_IMAGE_URL')).toBe(true);

    const legitSvg =
      '<svg viewBox="0 0 200 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g1"><stop offset="0%" stop-color="#fff"/><stop offset="100%" stop-color="#000"/></linearGradient></defs><rect x="10" y="10" width="80" height="40" fill="url(#g1)"/><text x="20" y="35">Hello</text></svg>';
    const cleanLegit = sanitizeSvg(legitSvg);
    expect(cleanLegit).toContain('<linearGradient id="g1">');
    expect(cleanLegit).toContain('<rect x="10" y="10" width="80" height="40" fill="url(#g1)"');
    expect(cleanLegit).toContain('<text x="20" y="35">Hello</text>');
  });
});
