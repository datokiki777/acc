import { useAppNavigation } from '../app/useAppNavigation';
import {
  DARK_PALETTES,
  DARK_PALETTE_INFO,
  LIGHT_PALETTES,
  LIGHT_PALETTE_INFO,
  type PaletteInfo,
} from '../domain/palettes';
import { useTranslation } from '../i18n/useTranslation';
import { useAppStore } from '../store/hooks';
import type { ThemeMode } from '../types/domain';
import { BottomSheet } from './BottomSheet';

const MODES: Array<{ value: ThemeMode; label: string }> = [
  { value: 'system', label: 'Auto' },
  { value: 'light', label: 'Day' },
  { value: 'dark', label: 'Night' },
];

/** Pick Auto / Day / Night, and which colour palette each of the two looks uses. */
export function ThemeSheet() {
  const t = useTranslation();
  const { requestClose } = useAppNavigation();
  const theme = useAppStore((state) => state.theme);
  const palettes = useAppStore((state) => state.palettes);
  const setTheme = useAppStore((state) => state.setTheme);
  const setLightPalette = useAppStore((state) => state.setLightPalette);
  const setDarkPalette = useAppStore((state) => state.setDarkPalette);

  return (
    <BottomSheet onClose={requestClose} title={t('Theme')}>
      <div aria-label={t('Theme')} className="segmented-control theme-mode-control" role="group">
        {MODES.map((mode) => (
          <button
            aria-pressed={theme === mode.value}
            className={theme === mode.value ? 'is-active' : undefined}
            key={mode.value}
            onClick={() => void setTheme(mode.value)}
            type="button"
          >
            {t(mode.label)}
          </button>
        ))}
      </div>
      <p className="theme-hint">
        {t('Auto follows your phone: the day and night colors switch with it.')}
      </p>
      <div className="theme-columns">
        <section aria-label={t('Day')} className="theme-column">
          <h3>
            <span aria-hidden="true">☀️</span> {t('Day')}
          </h3>
          {LIGHT_PALETTES.map((id) => (
            <PaletteOption
              info={LIGHT_PALETTE_INFO[id]}
              key={id}
              label={`${t('Day')}: ${t(LIGHT_PALETTE_INFO[id].name)}`}
              onSelect={() => void setLightPalette(id)}
              selected={palettes.light === id}
              title={t(LIGHT_PALETTE_INFO[id].name)}
            />
          ))}
        </section>
        <section aria-label={t('Night')} className="theme-column">
          <h3>
            <span aria-hidden="true">🌙</span> {t('Night')}
          </h3>
          {DARK_PALETTES.map((id) => (
            <PaletteOption
              info={DARK_PALETTE_INFO[id]}
              key={id}
              label={`${t('Night')}: ${t(DARK_PALETTE_INFO[id].name)}`}
              onSelect={() => void setDarkPalette(id)}
              selected={palettes.dark === id}
              title={t(DARK_PALETTE_INFO[id].name)}
            />
          ))}
        </section>
      </div>
    </BottomSheet>
  );
}

interface PaletteOptionProps {
  info: PaletteInfo;
  label: string;
  title: string;
  selected: boolean;
  onSelect: () => void;
}

function PaletteOption({ info, label, title, selected, onSelect }: PaletteOptionProps) {
  return (
    <button
      aria-label={label}
      aria-pressed={selected}
      className={selected ? 'palette-option is-selected' : 'palette-option'}
      onClick={onSelect}
      type="button"
    >
      <span
        aria-hidden="true"
        className="palette-preview"
        style={{ background: info.preview.background }}
      >
        <span className="palette-preview-card" style={{ background: info.preview.surface }}>
          <span className="palette-preview-dot" style={{ background: info.preview.accent }} />
        </span>
      </span>
      <span className="palette-name">{title}</span>
      {selected && (
        <svg aria-hidden="true" className="palette-check" viewBox="0 0 24 24">
          <path d="m5 13 4 4L19 7" />
        </svg>
      )}
    </button>
  );
}
