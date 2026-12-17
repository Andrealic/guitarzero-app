import { Button } from '@/design/components';
import { useText } from '@/i18n';
import { go } from '@/router';

export function Missing({ what, back }: { what: 'lesson' | 'shapes' | 'song' | 'exercise'; back: 'songs' | 'course' }) {
  const { t } = useText();
  return <div className="content narrow"><h1>{t.missing[what]}</h1><div><Button onClick={() => go(back)}>{t.missing.back[back]}</Button></div></div>;
}
