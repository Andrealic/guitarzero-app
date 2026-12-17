import { isScheme, useScheme } from '@/design/theme';
import { useText } from '@/i18n';
import { actions, useStore } from '@/state/store';
import { Icon } from './Icon';

/** Light, dark, or the same as the system. Sits next to the language. */
export function ThemePicker() {
  const { t } = useText();
  const { theme } = useStore();
  const scheme = useScheme();
  const chosen = isScheme(theme) ? theme : 'system';
  return (
    <label className="picker" title={t.theme}>
      <Icon name={chosen === 'system' ? 'contrast' : scheme === 'dark' ? 'moon' : 'sun'} fill={chosen === 'system'} />
      <select aria-label={t.theme} value={chosen} onChange={(e) => actions.set({ theme: isScheme(e.target.value) ? e.target.value : null })}>
        {(['system', 'light', 'dark'] as const).map((id) => <option key={id} value={id}>{t.themes[id]}</option>)}
      </select>
    </label>
  );
}
