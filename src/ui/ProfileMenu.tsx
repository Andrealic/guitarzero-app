import { useEffect, useRef, useState } from 'react';
import { type Account, accountsOn, useAccount } from '@/account/auth';
import { initialsOf } from '@/account/profile';
import { useText } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { LanguagePicker } from './LanguagePicker';
import { ThemePicker } from './ThemePicker';

/** The pages that live under the profile, not in the menu. */
const PROFILE_PAGES = ['guide', 'setup', 'account'] as const;
const PAGES: readonly (readonly [(typeof PROFILE_PAGES)[number], IconName])[] = [['guide', 'help'], ['setup', 'setup'], ['account', 'user']];
const LINKS = PAGES.filter(([id]) => id !== 'account' || accountsOn);

/** The settings, behind one button at the end of the menu. Closes on a click outside, on Escape, and on any choice. */
export function ProfileMenu({ current }: { current: string }) {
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

  const account = useAccount();
  const here = (PROFILE_PAGES as readonly string[]).includes(current);
  const signedIn = account.status === 'in' ? account : null;
  const who = signedIn ? signedIn.name || signedIn.email : '';
  const label = signedIn ? t.nav.signedIn(who) : t.nav.profile;
  return (
    <div className="profile" ref={box}>
      <button
        ref={button} type="button" className="ui-nav-item profile-button" title={label} aria-label={label}
        aria-expanded={open} aria-haspopup="true" aria-controls="profile-menu" data-here={here || undefined}
        onClick={() => setOpen(!open)}
      >
        {signedIn ? <><AccountBadge account={signedIn} /><span className="profile-name">{who}</span></> : <><Icon name="user" size={22} /><span>{t.nav.profile}</span></>}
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
        </div>
      )}
    </div>
  );
}

/** The signed-in player: their picture, or their initials when there is none or it does not load. */
function AccountBadge({ account }: { account: Extract<Account, { status: 'in' }> }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="account-badge" aria-hidden="true">
      {account.avatar && !broken
        ? <img src={account.avatar} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : initialsOf(account.name, account.email)}
    </span>
  );
}
