import { DiagramLayout, Lesson } from './schema';

export interface ValidationIssue {
  code: string;
  field: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

const SLUG_REGEX = /^[a-z0-9][a-z0-9-_]{1,80}$/;
const ALLOWED_LAYOUTS: DiagramLayout[] = ['steps', 'mindmap', 'compare', 'cycle'];

export const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'title',
  'desc',
  'clippath',
  'mask',
  'pattern',
  'marker',
  'symbol'
]);

const STRIP_WITH_CONTENT_TAGS = new Set([
  'script',
  'style',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'use',
  'a',
  'animate',
  'set',
  'image'
]);

export const ALLOWED_SVG_ATTRS = new Set([
  'xmlns',
  'xmlns:xlink',
  'viewbox',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'dx',
  'dy',
  'd',
  'points',
  'transform',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'font-size',
  'font-family',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'class',
  'id',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'clip-path',
  'mask',
  'marker-end',
  'marker-start',
  'marker-mid',
  'preserveaspectratio',
  'style',
  'href',
  'xlink:href',
  'aria-label',
  'aria-hidden',
  'role'
]);

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);?/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&(colon|tab|newline|lt|gt|quot|apos|amp);/gi, (m, name) => {
      switch (name.toLowerCase()) {
        case 'colon': return ':';
        case 'tab': return '\t';
        case 'newline': return '\n';
        case 'lt': return '<';
        case 'gt': return '>';
        case 'quot': return '"';
        case 'apos': return "'";
        case 'amp': return '&';
        default: return m;
      }
    });
}

export function hasDangerousCssOrUri(val: string): boolean {
  const decoded = decodeHtmlEntities(val);
  const compact = decoded.replace(/[\s\u0000-\u001f\u007f]+/g, '').toLowerCase();
  const hasExternalOrJsUrl = /url\s*\(\s*['"]?\s*(?!#)/i.test(decoded);
  return (
    compact.includes('javascript:') ||
    compact.includes('vbscript:') ||
    compact.includes('data:image/svg+xml') ||
    hasExternalOrJsUrl ||
    compact.includes('expression(')
  );
}

export function findSvgThreats(rawSvg: string): string[] {
  if (!rawSvg || typeof rawSvg !== 'string') return [];
  const decoded = decodeHtmlEntities(rawSvg);
  const compact = decoded.replace(/[\s\u0000-\u001f\u007f]+/g, '').toLowerCase();
  const threats: string[] = [];

  if (/<\s*script\b/i.test(decoded)) threats.push('<script>');
  if (/<\s*foreignobject\b/i.test(decoded)) threats.push('<foreignObject>');
  if (/<\s*iframe\b/i.test(decoded)) threats.push('<iframe>');
  if (/<\s*(object|embed)\b/i.test(decoded)) threats.push('<object>/<embed>');
  if (/<\s*use\b/i.test(decoded)) threats.push('<use>');
  if (/<\s*style\b/i.test(decoded)) threats.push('<style>');
  if (/<\s*a\b/i.test(decoded)) threats.push('<a>');
  if (/(?:<[^>]*[\s/]|[\s/])on[a-z]+\s*=/i.test(decoded)) threats.push('event handler (on*)');
  if (compact.includes('javascript:') || compact.includes('vbscript:')) threats.push('javascript:/vbscript: URI');
  if (compact.includes('data:image/svg+xml')) threats.push('data:image/svg+xml URI');
  if (/url\s*\(\s*['"]?\s*(?!#)/i.test(decoded) || compact.includes('expression(')) threats.push('CSS url()/expression()');

  return threats;
}

function sanitizeSvgAttrs(rawAttrs: string): string {
  if (!rawAttrs || !rawAttrs.trim()) return '';
  const kept: string[] = [];
  const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const name = match[1];
    const lower = name.toLowerCase();
    if (lower.startsWith('on')) continue;
    if (!ALLOWED_SVG_ATTRS.has(lower)) continue;

    const val = match[2] ?? match[3] ?? match[4] ?? '';
    if (lower === 'href' || lower === 'xlink:href') {
      const trimmed = decodeHtmlEntities(val).trim();
      if (!trimmed.startsWith('#')) continue;
    } else if (lower === 'style') {
      if (hasDangerousCssOrUri(val)) continue;
    } else if (hasDangerousCssOrUri(val)) {
      continue;
    }

    const escaped = val.replace(/"/g, '&quot;');
    kept.push(`${name}="${escaped}"`);
  }
  return kept.length ? ' ' + kept.join(' ') : '';
}

export function sanitizeSvg(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== 'string') return '';
  let out = rawSvg;

  // Strip dangerous container tags along with their inner content (loop handles nested obfuscation)
  let prev = '';
  const stripRegex = new RegExp(
    `<\\s*(${Array.from(STRIP_WITH_CONTENT_TAGS).join('|')})\\b[^>]*>[\\s\\S]*?<\\/\\s*\\1\\s*>|<\\s*(${Array.from(STRIP_WITH_CONTENT_TAGS).join('|')})\\b[^>]*\\/?>`,
    'gi'
  );
  while (out !== prev) {
    prev = out;
    out = out.replace(stripRegex, '');
  }

  // Filter remaining tags against strict allowlist and sanitize their attributes
  out = out.replace(/<\/?\s*([a-zA-Z][\w:-]*)([^>]*)>/g, (full, tagName: string, rawAttrs: string) => {
    const lower = tagName.toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(lower)) return '';
    const isClosing = full.trimStart().startsWith('</');
    if (isClosing) return `</${tagName}>`;
    const selfClosing = /\/\s*>$/.test(full);
    const cleanedAttrs = rawAttrs.replace(/\/\s*$/, '');
    const safeAttrs = sanitizeSvgAttrs(cleanedAttrs);
    return `<${tagName}${safeAttrs}${selfClosing ? ' /' : ''}>`;
  });

  return out.trim();
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const decoded = decodeHtmlEntities(url);
  const trimmed = decoded.trim();
  const compact = trimmed.replace(/[\s\u0000-\u001f\u007f]+/g, '').toLowerCase();
  if (compact.startsWith('javascript:') || compact.startsWith('vbscript:') || compact.startsWith('//')) {
    return false;
  }
  if (/^data:/i.test(compact)) {
    return /^data:image\/(png|jpeg|webp|gif);base64,/i.test(compact);
  }
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/api/media/') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//'))
  );
}

export function validateLesson(
  input: unknown,
  existingIds?: Set<string>,
  isUpdate = false
): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (!input || typeof input !== 'object') {
    return {
      valid: false,
      errors: [{ code: 'INVALID_OBJECT', field: 'lesson', message: 'Lesson phải là một JSON object hợp lệ.' }],
      warnings
    };
  }

  const lesson = input as Partial<Lesson>;

  if (!lesson.id || typeof lesson.id !== 'string' || !SLUG_REGEX.test(lesson.id)) {
    errors.push({
      code: 'INVALID_ID',
      field: 'id',
      message: 'id phải là slug kebab-case/snake_case từ 2-80 ký tự (vd: "lesson-01-building-myself").'
    });
  } else if (existingIds) {
    if (!isUpdate && existingIds.has(lesson.id)) {
      errors.push({
        code: 'DUPLICATE_ID',
        field: 'id',
        message: `Lesson id "${lesson.id}" đã tồn tại. Dùng update_lesson hoặc đổi id khác.`
      });
    }
    if (isUpdate && !existingIds.has(lesson.id)) {
      errors.push({
        code: 'NOT_FOUND',
        field: 'id',
        message: `Không tìm thấy lesson "${lesson.id}" để cập nhật.`
      });
    }
  }

  if (!lesson.title || typeof lesson.title !== 'string' || lesson.title.trim().length < 2) {
    errors.push({
      code: 'INVALID_TITLE',
      field: 'title',
      message: 'title không được để trống.'
    });
  }

  if (!lesson.topic || typeof lesson.topic !== 'string' || lesson.topic.trim().length < 2) {
    errors.push({
      code: 'INVALID_TOPIC',
      field: 'topic',
      message: 'topic không được để trống (vd: "ted", "mindset", "tech", "daily", "business", "travel").'
    });
  }

  if (!Array.isArray(lesson.sentences) || lesson.sentences.length === 0) {
    errors.push({
      code: 'EMPTY_SENTENCES',
      field: 'sentences',
      message: 'sentences phải là mảng có ít nhất 1 câu.'
    });
  } else {
    if (lesson.sentences.length > 60) {
      errors.push({
        code: 'TOO_MANY_SENTENCES',
        field: 'sentences',
        message: 'Mỗi bài tối đa 60 câu để giữ trải nghiệm di động mượt mà.'
      });
    }

    const seenSentenceIds = new Set<string>();
    lesson.sentences.forEach((s, idx) => {
      const prefix = `sentences[${idx}]`;
      if (!s || typeof s !== 'object') {
        errors.push({ code: 'INVALID_SENTENCE', field: prefix, message: 'Câu phải là object.' });
        return;
      }
      if (!s.id || typeof s.id !== 'string') {
        errors.push({ code: 'MISSING_SENTENCE_ID', field: `${prefix}.id`, message: 'Thiếu id cho câu.' });
      } else if (seenSentenceIds.has(s.id)) {
        errors.push({ code: 'DUPLICATE_SENTENCE_ID', field: `${prefix}.id`, message: `Trùng id câu "${s.id}".` });
      } else {
        seenSentenceIds.add(s.id);
      }

      if (!s.en || typeof s.en !== 'string' || !s.en.trim()) {
        errors.push({ code: 'MISSING_EN', field: `${prefix}.en`, message: 'Thiếu nội dung tiếng Anh (en).' });
      }
      if (!s.vi || typeof s.vi !== 'string' || !s.vi.trim()) {
        errors.push({ code: 'MISSING_VI', field: `${prefix}.vi`, message: 'Thiếu bản dịch tiếng Việt (vi).' });
      }

      if (s.media) {
        const m = s.media as any;
        if (m.type === 'image') {
          if (!m.url || typeof m.url !== 'string' || !isSafeMediaUrl(m.url)) {
            errors.push({
              code: 'INVALID_IMAGE_URL',
              field: `${prefix}.media.url`,
              message: 'Media image cần url hợp lệ (https://, /api/media/, hoặc data:image/).'
            });
          }
        } else if (m.type === 'diagram') {
          const hasDiagramObj = m.diagram && typeof m.diagram === 'object';
          const hasUrl = typeof m.url === 'string' && isSafeMediaUrl(m.url);
          if (!hasDiagramObj && !hasUrl) {
            errors.push({
              code: 'INVALID_DIAGRAM',
              field: `${prefix}.media`,
              message: 'Media diagram cần object `diagram` hoặc `url` ảnh.'
            });
          } else if (hasDiagramObj) {
            if (!ALLOWED_LAYOUTS.includes(m.diagram.layout)) {
              errors.push({
                code: 'INVALID_DIAGRAM_LAYOUT',
                field: `${prefix}.media.diagram.layout`,
                message: `layout phải thuộc: ${ALLOWED_LAYOUTS.join(', ')}.`
              });
            }
            if (!Array.isArray(m.diagram.nodes) || m.diagram.nodes.length < 2 || m.diagram.nodes.length > 8) {
              errors.push({
                code: 'INVALID_DIAGRAM_NODES',
                field: `${prefix}.media.diagram.nodes`,
                message: 'diagram.nodes cần từ 2 đến 8 node.'
              });
            }
          }
        } else if (m.type === 'svg') {
          if (!m.svg || typeof m.svg !== 'string' || !m.svg.trim().toLowerCase().includes('<svg')) {
            errors.push({
              code: 'INVALID_SVG',
              field: `${prefix}.media.svg`,
              message: 'Media svg phải chứa thẻ <svg> hợp lệ.'
            });
          } else {
            const threats = findSvgThreats(m.svg);
            if (threats.length > 0) {
              errors.push({
                code: 'UNSAFE_SVG',
                field: `${prefix}.media.svg`,
                message: `SVG chứa thành phần không an toàn: ${threats.join(', ')}.`
              });
            }
          }
        } else {
          errors.push({
            code: 'UNKNOWN_MEDIA_TYPE',
            field: `${prefix}.media.type`,
            message: 'media.type phải là "image", "diagram" hoặc "svg".'
          });
        }
      }

      if (!Array.isArray(s.tokens) || s.tokens.length === 0) {
        warnings.push({
          code: 'MISSING_TOKENS',
          field: `${prefix}.tokens`,
          message: `Câu ${idx + 1} chưa có tokens tra từ chi tiết (app sẽ tự tách từ cơ bản).`
        });
      } else {
        s.tokens.forEach((t, tIdx) => {
          if (!t.text || !t.meaning) {
            errors.push({
              code: 'INVALID_TOKEN',
              field: `${prefix}.tokens[${tIdx}]`,
              message: 'Mỗi token cần có `text` và `meaning`.'
            });
          } else if (!t.ipa) {
            warnings.push({
              code: 'MISSING_IPA',
              field: `${prefix}.tokens[${tIdx}].ipa`,
              message: `Token "${t.text}" chưa có phiên âm IPA.`
            });
          }
        });
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}
