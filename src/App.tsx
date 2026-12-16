import { useEffect, useRef } from 'react';
import { useText } from '@/i18n';
import { PracticeScreen } from './practice/PracticeScreen';
import { useRoute } from './router';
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
import { Icon, Pick } from './ui/Icon';
import { LanguagePicker } from './ui/LanguagePicker';

const NAV = [['home', 'home'], ['songs', 'songs'], ['course', 'course'], ['tuner', 'tuner'], ['progress', 'progress'], ['guide', 'help'], ['setup', 'setup']] as const;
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
    default: return <Home />;
  }
}

export function App() {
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
        <div className="brand"><Pick lines="var(--ink)" color="var(--accent)" /><span>Plectrum</span></div>
        {NAV.map(([id, icon]) => <a key={id} href={`#/${id}`} title={t.nav[id]} aria-current={id === current ? 'page' : undefined}><Icon name={icon} /><span>{t.nav[id]}</span></a>)}
        <LanguagePicker />
      </nav>
      <main className="page" ref={page}>{screen(route)}</main>
    </div>
  );
}
