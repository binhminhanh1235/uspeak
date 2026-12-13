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
