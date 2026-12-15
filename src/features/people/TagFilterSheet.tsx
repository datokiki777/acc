import { BottomSheet } from '../../components/BottomSheet';
import { useAppNavigation } from '../../app/useAppNavigation';
import { TAG_COLORS } from '../../domain/tag-colors';
import { useTranslation } from '../../i18n/useTranslation';
import { useAppStore } from '../../store/hooks';

export function TagFilterSheet() {
  const t = useTranslation();
  const { requestClose } = useAppNavigation();
  const tagFilter = useAppStore((state) => state.tagFilter);
  const setTagFilter = useAppStore((state) => state.setTagFilter);

  const select = (value: string) => {
    void setTagFilter(value);
    requestClose();
  };

  return (
    <BottomSheet onClose={requestClose} title={t('Filter by tag')}>
      <div className="picker-options" role="listbox">
        <button
          aria-selected={tagFilter === ''}
          className={`picker-option tag-filter-all ${tagFilter === '' ? 'is-selected' : ''}`}
          onClick={() => select('')}
          role="option"
          type="button"
        >
          <span className="tag-filter-all-label">
            <span aria-hidden="true" className="tag-all-dots">
              {TAG_COLORS.map((color) => (
                <span key={color} style={{ background: color }} />
              ))}
            </span>
            <span className="picker-option-text">
              <span>{t('All')}</span>
            </span>
          </span>
          {tagFilter === '' ? (
            <svg aria-hidden="true" className="picker-check" viewBox="0 0 24 24">
              <path d="m5 13 4 4L19 7" />
            </svg>
          ) : (
            <span aria-hidden="true" className="tag-filter-ring" />
          )}
        </button>
        <div className="color-picker tag-filter-swatches" role="group" aria-label={t('Tag color')}>
          {TAG_COLORS.map((color) => (
            <button
              aria-label={`${t('Tag color')} ${color}`}
              aria-selected={color === tagFilter}
              className={color === tagFilter ? 'color-swatch is-selected' : 'color-swatch'}
              key={color}
              onClick={() => select(color)}
              role="option"
              style={{ background: color }}
              type="button"
            />
          ))}
        </div>
      </div>
    </BottomSheet>
  );
}
