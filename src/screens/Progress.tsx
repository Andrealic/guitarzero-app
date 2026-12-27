import { Button, Card, CardButton, Chip, Flame, Progress as Bar } from '@/design/components';
import { EmptyState } from '@/ui/EmptyState';
import { useText } from '@/i18n';
import { findPiece, SONGS } from '@/music/catalog';
import { speedAt } from '@/music/speeds';
import { go } from '@/router';
import { dayKey, FLAME_DAYS, flameTier, goalDays, nextFlame, pieceProgress, secondsByDay, shiftDay } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { StreakBall, useToday } from '@/ui/Streak';
import { GOALS } from './Welcome';
import { YourData } from './YourData';

export function Progress() {
  const { language, t, say } = useText();
  const s = useStore();
  const today = new Date();
  const days = secondsByDay(s.sessions);
  const metDays = goalDays(s.sessions, s.goalMinutes, today);
  const status = useToday();
  const tier = flameTier(status.days);
  const next = nextFlame(status.days);
  const fire = t.progress.fire;
  const monday = shiftDay(today, -((today.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  const weekMinutes = Math.round(week.reduce((sum, d) => sum + (days[dayKey(d)] ?? 0), 0) / 60);
  const stepOf = (pieceId: string, stepId: string) => findPiece(pieceId)?.steps.find((st) => st.id === stepId);
  const recent = s.sessions.filter((x) => x.laps > 0 && stepOf(x.pieceId, x.stepId)?.kind !== 'listen').slice(-8).reverse();

  return (
    <div className="content">
      <h1>{t.progress.title}</h1>
      <div className="columns">
        <div className="stack" style={{ gap: 16 }}>
          <Card padding="lg" style={{ gap: 20 }}>
            <div className="row wrap" style={{ gap: 26 }}><StreakBall today={status} size={132} /><div className="stack tight" style={{ flex: '1 1 180px' }}><h2>{t.progress.streak(status.days)}</h2><p>{t.progress.left(status.left)}</p><span className="ui-caption">{tier === 0 ? fire.light : next ? fire.next(next.missing, next.blue) : fire.top}</span></div></div>
            <div className="row between week">
              {week.map((d) => {
                const met = metDays.has(dayKey(d));
                return <span key={d.getTime()} role="img" aria-label={t.progress.day(d.toLocaleDateString(language, { weekday: 'long' }), met)} className="day" data-met={met || undefined} aria-current={dayKey(d) === dayKey(today) ? 'date' : undefined}>{d.toLocaleDateString(language, { weekday: 'narrow' })}</span>;
              })}
            </div>
            <span className="ui-caption">{t.progress.week(weekMinutes)}</span>
            <ol className="flame-steps" aria-label={fire.steps}>
              {FLAME_DAYS.map((days) => <li key={days} aria-current={flameTier(days) === tier ? 'step' : undefined}><Flame tier={flameTier(days)} lit={status.days >= days} size={44} />{fire.days(days)}</li>)}
            </ol>
          </Card>
          <Card><h3>{t.progress.goal}</h3><div className="row wrap" style={{ gap: 8 }}>{GOALS.map((g) => <Chip key={g} selected={g === s.goalMinutes} onClick={() => actions.set({ goalMinutes: g })}>{t.minutes(g)}</Chip>)}</div></Card>
          {SONGS.map((song) => {
            const p = pieceProgress(song, s.steps);
            return <CardButton key={song.id} onClick={() => go(`song/${song.id}`)}><span className="row between"><h3>{say(song.title)}</h3><h3 className="accent ui-number">{p.toLocaleString(language, { style: 'percent' })}</h3></span><Bar value={p} /></CardButton>;
          })}
        </div>
        <div className="stack">
          <h2>{t.progress.sessions}</h2>
          {recent.length === 0 ? <Card><EmptyState action={<Button onClick={() => go('songs')}>{t.progress.choose}</Button>}>{t.progress.empty}</EmptyState></Card> : (
            <Card padding="lg" style={{ gap: 16 }}>
              {recent.map((x) => {
                const step = stepOf(x.pieceId, x.stepId);
                const piece = findPiece(x.pieceId);
                return <div key={x.at} className="row">
                  <div className="grow"><h3>{step ? say(step.title) : t.freePlay}</h3><span className="ui-caption">{`${piece ? say(piece.title) : t.progress.removed} · ${t.minutes(Math.max(1, Math.round(x.seconds / 60)))}`}</span></div>
                  <div style={{ textAlign: 'right' }}><h3 className="accent">{x.bestTempo ? t.speeds[speedAt(x.bestTempo)] : '–'}</h3><span className="ui-caption">{t.progress.cleanLaps(x.clean, x.laps)}</span></div>
                </div>;
              })}
            </Card>
          )}
          <p className="ui-caption">{t.progress.saved}</p>
          <YourData />
        </div>
      </div>
    </div>
  );
}
