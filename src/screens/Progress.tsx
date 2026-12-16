import { useText } from '@/i18n';
import { findPiece, SONGS } from '@/music/catalog';
import { speedAt } from '@/music/speeds';
import { go } from '@/router';
import { BLUE_FIRE_DAYS, dayKey, pieceProgress, secondsByDay, shiftDay } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Bar, Button, Chip } from '@/ui/kit';
import { StreakBall, useToday } from '@/ui/Streak';
import { GOALS } from './Welcome';

export function Progress() {
  const { language, t, say } = useText();
  const s = useStore();
  const today = new Date();
  const days = secondsByDay(s.sessions);
  const goal = s.goalMinutes * 60;
  const status = useToday();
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
          <div className="card" style={{ gap: 16 }}>
            <div className="row" style={{ gap: 26 }}><StreakBall today={status} size={132} /><div className="stack tight"><h2>{t.progress.streak(status.days)}</h2><p>{t.progress.left(status.left)}</p><span className="small">{t.progress.fire(BLUE_FIRE_DAYS)}</span></div></div>
            <div className="row between">
              {week.map((d) => {
                const met = (days[dayKey(d)] ?? 0) >= goal;
                return <span key={d.getTime()} role="img" aria-label={t.progress.day(d.toLocaleDateString(language, { weekday: 'long' }), met)} style={{ width: 42, height: 42, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 14, background: met ? 'var(--accent)' : 'var(--raised)', color: met ? 'var(--ink)' : 'var(--text-2)', outline: dayKey(d) === dayKey(today) ? '2px solid var(--accent)' : undefined }}>{d.toLocaleDateString(language, { weekday: 'narrow' })}</span>;
              })}
            </div>
            <span className="small">{t.progress.week(weekMinutes)}</span>
          </div>
          <div className="card"><h3>{t.progress.goal}</h3><div className="row wrap" style={{ gap: 8 }}>{GOALS.map((g) => <Chip key={g} on={g === s.goalMinutes} onClick={() => actions.set({ goalMinutes: g })}>{t.minutes(g)}</Chip>)}</div></div>
          {SONGS.map((song) => {
            const p = pieceProgress(song, s.steps);
            return <button key={song.id} type="button" className="card" onClick={() => go(`song/${song.id}`)}><span className="row between"><h3>{say(song.title)}</h3><h3 className="accent">{p.toLocaleString(language, { style: 'percent' })}</h3></span><Bar value={p} /></button>;
          })}
        </div>
        <div className="stack">
          <h2>{t.progress.sessions}</h2>
          {recent.length === 0 ? <div className="card"><p>{t.progress.empty}</p><div><Button onClick={() => go('songs')}>{t.progress.choose}</Button></div></div> : (
            <div className="card" style={{ gap: 14 }}>
              {recent.map((x) => {
                const step = stepOf(x.pieceId, x.stepId);
                const piece = findPiece(x.pieceId);
                return <div key={x.at} className="row">
                  <div className="grow"><h3>{step ? say(step.title) : t.freePlay}</h3><span className="small">{`${piece ? say(piece.title) : t.progress.removed} · ${t.minutes(Math.max(1, Math.round(x.seconds / 60)))}`}</span></div>
                  <div style={{ textAlign: 'right' }}><h3 className="accent">{x.bestTempo ? t.speeds[speedAt(x.bestTempo)] : '–'}</h3><span className="small">{t.progress.cleanLaps(x.clean, x.laps)}</span></div>
                </div>;
              })}
            </div>
          )}
          <p className="small">{t.progress.saved}</p>
        </div>
      </div>
    </div>
  );
}
