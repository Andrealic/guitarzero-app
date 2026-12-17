import { Select } from '@/design/components';
import { LANGUAGE_IDS, LANGUAGES, useText, type Language } from '@/i18n';
import { actions } from '@/state/store';

/** Each language in its own words. */
const OPTIONS = LANGUAGE_IDS.map((id) => ({ value: id, label: LANGUAGES[id], lang: id }));

export function LanguagePicker() {
  const { language, t } = useText();
  return <Select<Language> variant="row" icon="globe" label={t.language} title={t.language} options={OPTIONS} value={language} onChange={(id) => actions.set({ language: id })} />;
}
