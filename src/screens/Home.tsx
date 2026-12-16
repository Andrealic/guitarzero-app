import { findPiece, suggestedSong } from '@/music/catalog';
import { nextLesson } from '@/music/course';
import { go } from '@/router';
import { dayKey, nextStep, pieceProgress, secondsByDay, streak } from '@/state/progress';
import { useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';
import { Bar, Button, plural } from '@/ui/kit';
import { SongDisc } from '@/ui/SongDisc';
import { CoachChat } from './CoachChat';
import { openStep } from './Song';

export function Home() {
  const s = useStore();
  const today = new Date();
  const minutesToday = (secondsByDay(s.sessions)[dayKey(today)] ?? 0) / 60;
  const resume = findPiece(s.lastPieceId) ?? null;
  const song = resume ?? suggestedSong(s.level);
  const lesson = nextLesson(s.lessons);
  const days = streak(s.sessions, s.goalMinutes, today);

  return (
    <div className="content">
      <h1>What are we playing today?</h1>
      <div className="columns">
        <div className="stack" style={{ gap: 16 }}>
          {song && (
            <div className="card warm" style={{ padding: 24, gap: 18 }}>
              <div className="row" style={{ gap: 20 }}>
                <SongDisc colors={song.colors} size={104} />
                <div className="grow">
                  <span className="eyebrow accent">{resume ? 'CONTINUE' : 'START HERE'}</span>
                  <h2>{song.title}</h2>
                  <p>Next: {nextStep(song, s.steps).title}</p>
                </div>
              </div>
              <Bar value={pieceProgress(song, s.steps)} />
              <div className="row"><Button icon="play" onClick={() => openStep(song, nextStep(song, s.steps))}>Play</Button><Button kind="quiet" onClick={() => go(`song/${song.id}`)}>All steps</Button></div>
            </div>
          )}
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <button type="button" className="card" onClick={() => go('progress')}>
              <span className="small">Today</span>
              <h2>{Math.floor(minutesToday)} of {s.goalMinutes} min</h2>
              <Bar value={minutesToday / s.goalMinutes} />
              <span className="row small" style={{ gap: 6 }}><Icon name="flame" size={17} color="var(--accent)" fill />{days ? `${plural(days, 'day')} in a row` : 'No streak yet'}</span>
            </button>
            <button type="button" className="card" onClick={() => go(lesson ? `lesson/${lesson.unit.id}/${lesson.lesson.id}` : 'course')}>
              <span className="small">Next lesson</span>
              <h2>{lesson ? lesson.lesson.title : 'Course complete'}</h2>
              {lesson && <span className="small">{lesson.lesson.minutes} min · {lesson.unit.title}</span>}
            </button>
          </div>
        </div>
        <CoachChat context={{ resume, suggested: song, minutesToday, goalMinutes: s.goalMinutes }} />
      </div>
    </div>
  );
}
