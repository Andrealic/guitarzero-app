import { useText } from '@/i18n';

/** The page on song rights is in public/, like the privacy policy, readable without the app. */
export function RightsLink({ className = 'ui-caption' }: { className?: string }) {
  const { t } = useText();
  return <p className={className}><a href="rights.html">{t.rights.link}</a></p>;
}
