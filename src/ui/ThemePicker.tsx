import { Select } from '@/design/components';
import { isScheme, useScheme } from '@/design/theme';
import { useText } from '@/i18n';
import { actions, useStore } from '@/state/store';

/** Light, dark, or the same as the system. Sits next to the language. */
export function ThemePicker() {
  const { t } = useText();
  const { theme } = useStore();
  const scheme = useScheme();
  const chosen = isScheme(theme) ? theme : 'system';
  const options = (['system', 'light', 'dark'] as const).map((id) => ({ value: id, label: t.themes[id] }));
  return (
    <Select
      variant="row" label={t.theme} title={t.theme} options={options} value={chosen}
      icon={chosen === 'system' ? 'contrast' : scheme === 'dark' ? 'moon' : 'sun'} iconFill={chosen === 'system'}
      onChange={(id) => actions.set({ theme: id === 'system' ? null : id })}
    />
  );
}
