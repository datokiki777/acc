import { useEffect, useState } from 'react';

import type { Palettes } from '../domain/palettes';
import type { ThemeMode } from '../types/domain';

export function useThemeEffect(theme: ThemeMode, palettes: Palettes): void {
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const effective = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
    const root = document.documentElement;
    root.dataset.theme = effective;
    root.dataset.palette = effective === 'dark' ? palettes.dark : palettes.light;
    root.style.colorScheme = effective;
    // The browser's status bar takes the colour of the top bar of the app (the header's own
    // colour), so it reads as one piece with the chosen palette.
    const bar = getComputedStyle(root).getPropertyValue('--color-nav').trim();
    if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar);
  }, [palettes.dark, palettes.light, systemDark, theme]);
}
