export type ThemeId =
  | 'midnight-emerald'
  | 'nordic-slate'
  | 'warm-espresso'
  | 'paper-sepia'
  | 'crisp-daylight'
  | 'matcha-mist';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  style: string;
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  textMuted: string;
  highlightBg: string;
  accent: string;
  accentText: string;
  isDark: boolean;
}

export const DEFAULT_THEME_ID: ThemeId = 'midnight-emerald';

export const THEMES: ThemeDefinition[] = [
  {
    id: 'midnight-emerald',
    name: 'Midnight Emerald',
    style: 'Tối sâu (OLED), tập trung cao',
    bg: '#09090B',
    surface: '#18181B',
    surfaceElevated: '#222226',
    border: 'rgba(255, 255, 255, 0.09)',
    text: '#FAFAFA',
    textMuted: '#A1A1AA',
    highlightBg: 'rgba(34, 197, 94, 0.16)',
    accent: '#4ADE80',
    accentText: '#052E16',
    isDark: true
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    style: 'Xanh đen dịu mắt, học ban đêm',
    bg: '#0F172A',
    surface: '#1E293B',
    surfaceElevated: '#273549',
    border: 'rgba(148, 163, 184, 0.16)',
    text: '#F8FAFC',
    textMuted: '#94A3B8',
    highlightBg: 'rgba(56, 189, 248, 0.16)',
    accent: '#38BDF8',
    accentText: '#082F49',
    isDark: true
  },
  {
    id: 'warm-espresso',
    name: 'Warm Espresso',
    style: 'Tối tông ấm, giảm ánh sáng xanh',
    bg: '#1C1917',
    surface: '#292524',
    surfaceElevated: '#35302E',
    border: 'rgba(251, 191, 36, 0.14)',
    text: '#FAFAF9',
    textMuted: '#A8A29E',
    highlightBg: 'rgba(245, 158, 11, 0.18)',
    accent: '#FBBF24',
    accentText: '#451A03',
    isDark: true
  },
  {
    id: 'paper-sepia',
    name: 'Paper Sepia',
    style: 'Giả lập giấy sách, đọc lâu không chói',
    bg: '#F6F1E7',
    surface: '#EFE7D8',
    surfaceElevated: '#FAF6EE',
    border: 'rgba(44, 36, 30, 0.12)',
    text: '#2C241E',
    textMuted: '#6E6259',
    highlightBg: 'rgba(180, 83, 9, 0.12)',
    accent: '#B45309',
    accentText: '#FFFFFF',
    isDark: false
  },
  {
    id: 'crisp-daylight',
    name: 'Crisp Daylight',
    style: 'Sáng tối giản, học ban ngày',
    bg: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceElevated: '#F1F5F9',
    border: 'rgba(15, 23, 42, 0.10)',
    text: '#0F172A',
    textMuted: '#64748B',
    highlightBg: 'rgba(37, 99, 235, 0.10)',
    accent: '#2563EB',
    accentText: '#FFFFFF',
    isDark: false
  },
  {
    id: 'matcha-mist',
    name: 'Matcha Mist',
    style: 'Xanh lá dịu nhẹ, thư giãn thị giác',
    bg: '#F2F7F4',
    surface: '#FFFFFF',
    surfaceElevated: '#E7F1EB',
    border: 'rgba(20, 51, 38, 0.10)',
    text: '#143326',
    textMuted: '#527364',
    highlightBg: 'rgba(16, 185, 129, 0.14)',
    accent: '#059669',
    accentText: '#FFFFFF',
    isDark: false
  }
];

export const THEME_MAP: Record<ThemeId, ThemeDefinition> = THEMES.reduce(
  (acc, theme) => {
    acc[theme.id] = theme;
    return acc;
  },
  {} as Record<ThemeId, ThemeDefinition>
);

export function getThemeById(id?: string | null): ThemeDefinition {
  if (id && id in THEME_MAP) {
    return THEME_MAP[id as ThemeId];
  }
  return THEME_MAP[DEFAULT_THEME_ID];
}

export function pickRandomNextTheme(currentId: ThemeId): ThemeDefinition {
  const candidates = THEMES.filter((t) => t.id !== currentId);
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx] || THEMES[0];
}
