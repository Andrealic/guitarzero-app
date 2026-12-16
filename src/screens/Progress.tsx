import { findPiece, SONGS } from '@/music/catalog';
import { speedLabel } from '@/music/speeds';
import { go } from '@/router';
import { dayKey, pieceProgress, secondsByDay, shiftDay, streak } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';
import { Bar, Button, Chip, plural } from '@/ui/kit';
import { GOALS } from './Welcome';

export function Progress() {
  const s = useStore();
  const today = new Date();
  const days = secondsByDay(s.sessions);
  const goal = s.goalMinutes * 60;
  const count = streak(s.sessions, s.goalMinutes, today);
  const left = Math.ceil((goal - (days[dayKey(today)] ?? 0)) / 60);
  const monday = shiftDay(today, -((today.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  const weekMinutes = Math.round(week.reduce((sum, d) => sum + (days[dayKey(d)] ?? 0), 0) / 60);
  const stepOf = (pieceId: string, stepId: string) => findPiece(pieceId)?.steps.find((st) => st.id === stepId);
  const recent = s.sessions.filter((x) => x.laps > 0 && stepOf(x.pieceId, x.stepId)?.kind !== 'listen').slice(-8).reverse();

  return (
    <div className="content">
      <h1>Progress</h1>
      <div className="columns">
        <div className="stack" style={{ gap: 16 }}>
          <div className="card" style={{ gap: 16 }}>
            <div className="row"><Icon name="flame" size={34} color="var(--accent)" fill /><div><h2>{count ? `${plural(count, 'day')} in a row` : 'No streak yet'}</h2><p>{left > 0 ? `${plural(left, 'more minute', 'more minutes')} to reach today's goal` : "Today's goal is done"}</p></div></div>
            <div className="row between">
              {week.map((d, i) => {
                const met = (days[dayKey(d)] ?? 0) >= goal;
                return <span key={d.getTime()} role="img" aria-label={`${d.toLocaleDateString('en', { weekday: 'long' })}: ${met ? 'goal reached' : 'goal not reached'}`} style={{ width: 42, height: 42, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 14, background: met ? 'var(--accent)' : 'var(--raised)', color: met ? 'var(--ink)' : 'var(--text-2)', outline: dayKey(d) === dayKey(today) ? '2px solid var(--accent)' : undefined }}>{'MTWTFSS'[i]}</span>;
              })}
            </div>
            <span className="small">{plural(weekMinutes, 'minute')} played this week</span>
          </div>
          <div className="card"><h3>Daily goal</h3><div className="row wrap" style={{ gap: 8 }}>{GOALS.map(([g]) => <Chip key={g} on={g === s.goalMinutes} onClick={() => actions.set({ goalMinutes: g })}>{g} min</Chip>)}</div></div>
          {SONGS.map((song) => {
            const p = pieceProgress(song, s.steps);
            return <button key={song.id} type="button" className="card" onClick={() => go(`song/${song.id}`)}><span className="row between"><h3>{song.title}</h3><h3 className="accent">{Math.round(p * 100)}%</h3></span><Bar value={p} /></button>;
          })}
        </div>
        <div className="stack">
          <h2>Last sessions</h2>
          {recent.length === 0 ? <div className="card"><p>Play your first loop and it will show up here: clean laps, best speed and time.</p><div><Button onClick={() => go('songs')}>Choose a song</Button></div></div> : (
            <div className="card" style={{ gap: 14 }}>
              {recent.map((x) => (
                <div key={x.at} className="row">
                  <div className="grow"><h3>{stepOf(x.pieceId, x.stepId)?.title ?? 'Free play'}</h3><span className="small">{findPiece(x.pieceId)?.title ?? 'Removed song'} · {Math.max(1, Math.round(x.seconds / 60))} min</span></div>
                  <div style={{ textAlign: 'right' }}><h3 className="accent">{x.bestTempo ? speedLabel(x.bestTempo) : '–'}</h3><span className="small">{x.clean} of {x.laps} clean</span></div>
                </div>
              ))}
            </div>
          )}
          <p className="small">Progress is saved in this browser only. Clearing the site data erases it.</p>
        </div>
      </div>
    </div>
  );
}
