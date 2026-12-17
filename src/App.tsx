import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { previewNotes } from './audio/engine';
import { applyTheme, isScheme, readColor, useScheme } from './design/theme';
import { accountsOn } from './account/auth';
import { useText } from '@/i18n';
import { OPEN_STRINGS } from '@/music/theory';
import { PracticeScreen } from './practice/PracticeScreen';
import { useRoute } from './router';
import { Account } from './screens/Account';
import { Course } from './screens/Course';
import { Guide } from './screens/Guide';
import { Home } from './screens/Home';
import { Lesson } from './screens/Lesson';
import { Progress } from './screens/Progress';
import { Setup } from './screens/Setup';
import { Shapes } from './screens/Shapes';
import { Song } from './screens/Song';
import { Songs } from './screens/Songs';
import { Tuner } from './screens/Tuner';
import { Welcome } from './screens/Welcome';
import { useStore } from './state/store';
import { Icon } from './ui/Icon';
import { Intro } from './ui/Intro';
import { LanguagePicker } from './ui/LanguagePicker';
import { Mascot } from './ui/Mascot';
import { calm } from './ui/motion';
import { StreakLink } from './ui/Streak';
import { ThemePicker } from './ui/ThemePicker';

const NAV = [['home', 'home'], ['songs', 'songs'], ['course', 'course'], ['tuner', 'tuner'], ['progress', 'progress'], ['guide', 'help'], ['setup', 'setup'], ['account', 'user']] as const;
/** The account page only exists when the build has Supabase settings. */
const MENU = NAV.filter(([id]) => id !== 'account' || accountsOn);
/** Screens without their own menu entry light up the one they belong to. */
const PARENT: Record<string, string> = { song: 'songs', shapes: 'songs', lesson: 'course' };

function screen([name, a, b]: string[]) {
  switch (name) {
    case 'songs': return <Songs />;
    case 'song': return <Song key={a} id={a} />;
    case 'shapes': return <Shapes key={`${a}/${b}`} pieceId={a} stepId={b} />;
    case 'course': return <Course />;
    case 'lesson': return <Lesson unitId={a} lessonId={b} />;
    case 'tuner': return <Tuner />;
    case 'progress': return <Progress />;
    case 'guide': return <Guide />;
    case 'setup': return <Setup />;
    case 'account': return accountsOn ? <Account /> : <Home />;
    default: return <Home />;
  }
}

/** Reloading the page is not opening it: no intro then. */
const opened = () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type !== 'reload';

/** Keeps the page in the chosen theme, and the browser's own colour in step with it. */
function useTheme() {
  const { theme } = useStore();
  const scheme = useScheme();
  useLayoutEffect(() => applyTheme(isScheme(theme) ? theme : null), [theme]);
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', readColor('--color-bg'));
  }, [scheme]);
}

export function App() {
  useTheme();
  const [intro, setIntro] = useState<'playing' | 'leaving' | null>(() => (!calm() && opened() ? 'playing' : null));
  // The page waits under the intro and comes in when it leaves.
  return (
    <div className={intro === 'playing' ? 'app waiting' : 'app'}>
      <Pages onLogo={() => {
        if (calm()) return;
        setIntro('playing');
        // Together with the mascot's strum in the intro.
        window.setTimeout(() => void previewNotes([...OPEN_STRINGS], 0.06), 600);
      }} />
      {intro && <Intro leaving={intro === 'leaving'} onLeave={() => setIntro('leaving')} onDone={() => setIntro(null)} />}
    </div>
  );
}

function Pages({ onLogo }: { onLogo: () => void }) {
  const route = useRoute();
  const { onboarded } = useStore();
  const { language, t } = useText();
  const page = useRef<HTMLElement>(null);
  const path = route.join('/');
  useEffect(() => {
    page.current?.scrollTo(0, 0);
  }, [path]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  if (!onboarded) return <Welcome />;
  if (route[0] === 'practice') return <PracticeScreen key={path} pieceId={route[1]} stepId={route[2]} arrangementId={route[3]} />;
  const current = PARENT[route[0]] ?? (route[0] || 'home');
  return (
    <div className="shell">
      <nav className="side" aria-label={t.nav.label}>
        <button type="button" className="brand" title={t.nav.intro} onClick={onLogo}><Mascot size={34} /><span>Plectrum</span></button>
        <StreakLink />
        {/* On a phone the pages become a bar at the bottom; the rest stays at the top. */}
        <div className="side-links">
          {MENU.map(([id, icon]) => <a key={id} className="ui-nav-item" href={`#/${id}`} title={t.nav[id]} aria-current={id === current ? 'page' : undefined}><Icon name={icon} size={22} /><span>{t.nav[id]}</span></a>)}
        </div>
        <div className="side-end"><ThemePicker /><LanguagePicker /></div>
      </nav>
      <main className="page" ref={page}>{screen(route)}</main>
    </div>
  );
}
