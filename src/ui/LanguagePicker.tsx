import { LANGUAGE_IDS, LANGUAGES, useText, type Language } from '@/i18n';
import { actions } from '@/state/store';
import { Icon } from './Icon';

export function LanguagePicker() {
  const { language, t } = useText();
  return (
    <label className="language" title={t.language}>
      <Icon name="globe" />
      <select aria-label={t.language} value={language} onChange={(e) => actions.set({ language: e.target.value as Language })}>
        {LANGUAGE_IDS.map((id) => <option key={id} value={id} lang={id}>{LANGUAGES[id]}</option>)}
      </select>
    </label>
  );
}
