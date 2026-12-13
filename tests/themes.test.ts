import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME_ID, THEMES, getThemeById, pickRandomNextTheme } from '../shared/themes';

describe('uSpeak Themes', () => {
  it('defines all 6 WCAG themes with exact palette values', () => {
    expect(THEMES).toHaveLength(6);
    expect(getThemeById(DEFAULT_THEME_ID).bg).toBe('#09090B');
    expect(getThemeById('nordic-slate').accent).toBe('#38BDF8');
    expect(getThemeById('warm-espresso').accent).toBe('#FBBF24');
    expect(getThemeById('paper-sepia').bg).toBe('#F6F1E7');
    expect(getThemeById('crisp-daylight').accent).toBe('#2563EB');
    expect(getThemeById('matcha-mist').accent).toBe('#059669');
  });

  it('pickRandomNextTheme never repeats current theme', () => {
    for (const theme of THEMES) {
      for (let i = 0; i < 30; i++) {
        const next = pickRandomNextTheme(theme.id);
        expect(next.id).not.toBe(theme.id);
      }
    }
  });
});
