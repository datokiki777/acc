// The colour palettes the person can pick from. Each applies to one of the two looks: the day
// (light) look and the night (dark) look. Which look is showing follows the phone, unless the
// theme is pinned to one of them.

export const LIGHT_PALETTES = ['sky', 'sand', 'sage'] as const;
export const DARK_PALETTES = ['navy', 'graphite', 'charcoal'] as const;

export type LightPalette = (typeof LIGHT_PALETTES)[number];
export type DarkPalette = (typeof DARK_PALETTES)[number];

export interface Palettes {
  light: LightPalette;
  dark: DarkPalette;
}

export const DEFAULT_PALETTES: Palettes = { light: 'sky', dark: 'navy' };

export interface PaletteInfo {
  /** English name; also the translation key. */
  name: string;
  /** Page background, card and accent, for the small preview in the theme sheet. */
  preview: { background: string; surface: string; accent: string };
}

export const LIGHT_PALETTE_INFO: Record<LightPalette, PaletteInfo> = {
  sky: { name: 'Sky', preview: { background: '#c3d6ea', surface: '#e7eef6', accent: '#a8710c' } },
  sand: { name: 'Sand', preview: { background: '#ece2d0', surface: '#f6efe2', accent: '#a8710c' } },
  sage: { name: 'Sage', preview: { background: '#cfdacf', surface: '#edf2ec', accent: '#a8710c' } },
};

export const DARK_PALETTE_INFO: Record<DarkPalette, PaletteInfo> = {
  navy: { name: 'Navy', preview: { background: '#17263d', surface: '#2a4667', accent: '#ffc107' } },
  graphite: {
    name: 'Graphite',
    preview: { background: '#121417', surface: '#22262c', accent: '#ffc107' },
  },
  charcoal: {
    name: 'Warm charcoal',
    preview: { background: '#1a1714', surface: '#302a24', accent: '#ffc107' },
  },
};

export function parseLightPalette(value: unknown): LightPalette {
  return LIGHT_PALETTES.find((palette) => palette === value) ?? DEFAULT_PALETTES.light;
}

export function parseDarkPalette(value: unknown): DarkPalette {
  return DARK_PALETTES.find((palette) => palette === value) ?? DEFAULT_PALETTES.dark;
}
