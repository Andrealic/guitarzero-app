import { useEffect, useRef } from 'react';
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
import { Icon, Pick, type IconName } from './ui/Icon';

const NAV: [string, string, IconName][] = [['home', 'Home', 'home'], ['songs', 'Songs', 'songs'], ['course', 'Course', 'course'], ['tuner', 'Tuner', 'tuner'], ['progress', 'Progress', 'progress'], ['guide', 'Guide', 'help'], ['setup', 'Camera & mic', 'setup']];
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
  const page = useRef<HTMLElement>(null);
  const path = route.join('/');
  useEffect(() => {
    page.current?.scrollTo(0, 0);
  }, [path]);

  if (!onboarded) return <Welcome />;
  if (route[0] === 'practice') return <PracticeScreen key={path} pieceId={route[1]} stepId={route[2]} arrangementId={route[3]} />;
  const current = PARENT[route[0]] ?? (route[0] || 'home');
  return (
    <div className="shell">
      <nav className="side" aria-label="Sections">
        <div className="brand"><Pick lines="var(--ink)" color="var(--accent)" /><span>Plectrum</span></div>
        {NAV.map(([id, label, icon]) => <a key={id} href={`#/${id}`} title={label} aria-current={id === current ? 'page' : undefined}><Icon name={icon} /><span>{label}</span></a>)}
      </nav>
      <main className="page" ref={page}>{screen(route)}</main>
    </div>
  );
}
