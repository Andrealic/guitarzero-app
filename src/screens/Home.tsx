import { useText } from '@/i18n';
import { findPiece, suggestedSong } from '@/music/catalog';
import { nextLesson } from '@/music/course';
import { go } from '@/router';
import { nextStep, pieceProgress } from '@/state/progress';
import { useStore } from '@/state/store';
import { Bar, Button } from '@/ui/kit';
import { SongDisc } from '@/ui/SongDisc';
import { useToday } from '@/ui/Streak';
import { Strings } from '@/ui/Strings';
import { CoachChat } from './CoachChat';
import { openStep } from './Song';

export function Home() {
  const { language, t, say } = useText();
  const s = useStore();
  const today = useToday();
  const minutesToday = today.seconds / 60;
  const resume = findPiece(s.lastPieceId) ?? null;
  const song = resume ?? suggestedSong(s.level);
  const lesson = nextLesson(s.lessons);

  return (
    <div className="content">
      <header className="hero">
        <Strings height={150} />
        <div><p>{t.home.hello(new Date().getHours())}</p><h1>{t.home.title}</h1></div>
        <span className="small">{t.home.strum}</span>
      </header>
      <div className="columns">
        <div className="stack" style={{ gap: 16 }}>
          {song && (
            <div className="card warm" style={{ padding: 24, gap: 18 }}>
              <div className="row" style={{ gap: 20 }}>
                <SongDisc colors={song.colors} size={104} spin />
                <div className="grow">
                  <span className="eyebrow accent">{resume ? t.home.resume : t.home.startHere}</span>
                  <h2>{say(song.title)}</h2>
                  <p>{t.home.next(say(nextStep(song, s.steps).title))}</p>
                </div>
              </div>
              <Bar value={pieceProgress(song, s.steps)} />
              <div className="row"><Button icon="play" onClick={() => openStep(song, nextStep(song, s.steps))}>{t.home.play}</Button><Button kind="quiet" onClick={() => go(`song/${song.id}`)}>{t.home.allSteps}</Button></div>
            </div>
          )}
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <button type="button" className="card" onClick={() => go('progress')}>
              <span className="small">{t.home.today}</span>
              <h2>{t.home.minutesOf(Math.floor(minutesToday), s.goalMinutes)}</h2>
              <Bar value={minutesToday / s.goalMinutes} />
              <span className="small">{t.progress.left(today.left)}</span>
            </button>
            <button type="button" className="card" onClick={() => go(lesson ? `lesson/${lesson.unit.id}/${lesson.lesson.id}` : 'course')}>
              <span className="small">{t.home.nextLesson}</span>
              <h2>{lesson ? say(lesson.lesson.title) : t.home.courseDone}</h2>
              {lesson && <span className="small">{`${t.minutes(lesson.lesson.minutes)} · ${say(lesson.unit.title)}`}</span>}
            </button>
          </div>
        </div>
        <CoachChat context={{ language, resume, suggested: song, minutesToday, goalMinutes: s.goalMinutes }} />
      </div>
    </div>
  );
}
