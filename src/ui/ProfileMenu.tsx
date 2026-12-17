import { useEffect, useRef, useState } from 'react';
import { accountsOn } from '@/account/auth';
import { useText } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { LanguagePicker } from './LanguagePicker';
import { calm } from './motion';
import { ThemePicker } from './ThemePicker';

/** The pages that live under the profile, not in the menu. */
const PROFILE_PAGES = ['guide', 'setup', 'account'] as const;
const PAGES: readonly (readonly [(typeof PROFILE_PAGES)[number], IconName])[] = [['guide', 'help'], ['setup', 'setup'], ['account', 'user']];
const LINKS = PAGES.filter(([id]) => id !== 'account' || accountsOn);

/** The settings, behind one button at the end of the menu. Closes on a click outside, on Escape, and on any choice. */
export function ProfileMenu({ current, onIntro }: { current: string; onIntro: () => void }) {
  const { t } = useText();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const here = (PROFILE_PAGES as readonly string[]).includes(current);
  return (
    <div className="profile" ref={box}>
      <button
        ref={button} type="button" className="ui-nav-item profile-button" title={t.nav.profile}
        aria-expanded={open} aria-haspopup="true" aria-controls="profile-menu" data-here={here || undefined}
        onClick={() => setOpen(!open)}
      >
        <Icon name="user" size={22} /><span>{t.nav.profile}</span>
      </button>
      {open && (
        <div id="profile-menu" className="ui-popover profile-menu">
          {LINKS.map(([id, icon]) => (
            <a key={id} className="ui-nav-item" href={`#/${id}`} aria-current={id === current ? 'page' : undefined} onClick={() => setOpen(false)}>
              <Icon name={icon} size={22} /><span>{t.nav[id]}</span>
            </a>
          ))}
          <hr />
          <LanguagePicker />
          <ThemePicker />
          {!calm() && <button type="button" className="ui-nav-item" onClick={() => { setOpen(false); onIntro(); }}><Icon name="play" size={22} /><span>{t.nav.intro}</span></button>}
        </div>
      )}
    </div>
  );
}
