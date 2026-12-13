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

export function sanitizeSvg(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== 'string') return '';
  return rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');
}

function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/api/media/') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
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
          } else if (/<script|on[a-z]+\s*=|javascript:/i.test(m.svg)) {
            errors.push({
              code: 'UNSAFE_SVG',
              field: `${prefix}.media.svg`,
              message: 'SVG không được chứa script, event handler hoặc javascript:.'
            });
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
