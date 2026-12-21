import { useAccount } from '@/account/auth';
import { Button, Card, CardButton, Progress } from '@/design/components';
import { useText } from '@/i18n';
import { findPiece, suggestedSong } from '@/music/catalog';
import { nextLesson } from '@/music/course';
import { go } from '@/router';
import { firstSpeed, nextStep, pieceProgress, stepKey } from '@/state/progress';
import { useStore } from '@/state/store';
import { SongDisc } from '@/ui/SongDisc';
import { PrivacyLink } from '@/ui/PrivacyLink';
import { useToday } from '@/ui/Streak';
import { Strings } from '@/ui/Strings';
import { CoachChat } from './CoachChat';
import { openStep } from './Song';

export function Home() {
  const { language, t, say } = useText();
  const s = useStore();
  const account = useAccount();
  const today = useToday();
  const minutesToday = today.seconds / 60;
  const resume = findPiece(s.lastPieceId) ?? null;
  const song = resume ?? suggestedSong(s.level);
  const lesson = nextLesson(s.lessons);
  const step = song ? nextStep(song, s.steps) : null;

  return (
    <div className="content">
      <header className="hero">
        <Strings height={150} />
        <div><p>{t.home.hello(new Date().getHours(), account.status === 'in' ? account.firstName : '')}</p><h1>{t.home.title}</h1></div>
        <span className="ui-caption">{t.home.strum}</span>
      </header>
      <div className="columns">
        <div className="stack" style={{ gap: 16 }}>
          {song && (
            <Card tone="brand" padding="lg" style={{ gap: 20 }}>
              <div className="row" style={{ gap: 20 }}>
                <SongDisc colors={song.colors} size={104} spin />
                <div className="grow stack tight">
                  <span className="ui-eyebrow accent">{resume ? t.home.resume : t.home.startHere}</span>
                  <h2>{say(song.title)}</h2>
                  {step && <p>{t.home.next(say(step.title))}</p>}
                </div>
              </div>
              <Progress value={pieceProgress(song, s.steps)} />
              <div className="row"><Button icon="play" onClick={() => step && openStep(song, step, firstSpeed(s.steps[stepKey(song.id, step.id)]?.stars ?? 0))}>{t.home.play}</Button><Button variant="ghost" onClick={() => go(`song/${song.id}`)}>{t.home.allSteps}</Button></div>
            </Card>
          )}
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <CardButton onClick={() => go('progress')}>
              <span className="ui-caption">{t.home.today}</span>
              <h2>{t.home.minutesOf(Math.floor(minutesToday), s.goalMinutes)}</h2>
              <Progress value={minutesToday / s.goalMinutes} tone="reward" />
              <span className="ui-caption">{t.progress.left(today.left)}</span>
            </CardButton>
            <CardButton onClick={() => go(lesson ? `lesson/${lesson.unit.id}/${lesson.lesson.id}` : 'course')}>
              <span className="ui-caption">{t.home.nextLesson}</span>
              <h2>{lesson ? say(lesson.lesson.title) : t.home.courseDone}</h2>
              {lesson && <span className="ui-caption">{`${t.minutes(lesson.lesson.minutes)} · ${say(lesson.unit.title)}`}</span>}
            </CardButton>
          </div>
        </div>
        <CoachChat context={{ language, resume, suggested: song, minutesToday, goalMinutes: s.goalMinutes }} />
      </div>
      <PrivacyLink className="ui-caption center" />
    </div>
  );
}
