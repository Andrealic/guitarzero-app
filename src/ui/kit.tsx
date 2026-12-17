import { Stars as StarRow } from '@/design/components';
import { useText } from '@/i18n';

/** Stars with their words. The other components come from the design system in src/design, which holds no words. */
export function Stars({ n, size = 16 }: { n: number; size?: number }) {
  const { t } = useText();
  return <StarRow n={n} size={size} label={t.stars(n)} />;
}
