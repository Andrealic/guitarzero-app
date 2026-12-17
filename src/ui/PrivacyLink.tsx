import { useText } from '@/i18n';

/**
 * The privacy policy is a page of its own in public/, readable without the app.
 * A relative address, so it works from any folder the app is served in.
 */
export function PrivacyLink({ className = 'ui-caption' }: { className?: string }) {
  const { t } = useText();
  return <p className={className}><a href="privacy.html">{t.privacy}</a></p>;
}
