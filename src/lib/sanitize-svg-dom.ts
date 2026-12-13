import {
  ALLOWED_SVG_ATTRS,
  ALLOWED_SVG_TAGS,
  decodeHtmlEntities,
  hasDangerousCssOrUri,
  sanitizeSvg
} from '../../shared/validator';

/**
 * Client-side defense-in-depth SVG sanitizer using browser DOMParser('image/svg+xml').
 * Falls back to empty string on XML parse errors so malformed markup cannot execute.
 */
export function sanitizeSvgDom(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== 'string') return '';
  const preCleaned = sanitizeSvg(rawSvg);
  if (!preCleaned) return '';

  if (typeof DOMParser === 'undefined') {
    return preCleaned;
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(preCleaned, 'image/svg+xml');
    if (doc.querySelector('parsererror')) {
      return '';
    }
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg') {
      return '';
    }

    const walk = (el: Element) => {
      const children = Array.from(el.children);
      for (const child of children) {
        const tag = child.tagName.toLowerCase();
        if (!ALLOWED_SVG_TAGS.has(tag)) {
          child.remove();
          continue;
        }
        walk(child);
      }

      for (const attr of Array.from(el.attributes)) {
        const name = attr.name;
        const lower = name.toLowerCase();
        if (lower.startsWith('on') || !ALLOWED_SVG_ATTRS.has(lower)) {
          el.removeAttribute(name);
          continue;
        }
        if (lower === 'href' || lower === 'xlink:href') {
          if (!decodeHtmlEntities(attr.value).trim().startsWith('#')) {
            el.removeAttribute(name);
          }
          continue;
        }
        if (hasDangerousCssOrUri(attr.value)) {
          el.removeAttribute(name);
        }
      }
    };

    walk(root);
    return new XMLSerializer().serializeToString(root);
  } catch {
    return '';
  }
}
