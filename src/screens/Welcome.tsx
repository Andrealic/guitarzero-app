import { useState } from 'react';
import { go } from '@/router';
import { actions, useStore } from '@/state/store';
import { Icon, Pick } from '@/ui/Icon';
import { Bar, Button, Choice, Chip } from '@/ui/kit';
import { DeviceSetup } from './Setup';

const LEVELS: [string, string][] = [
  ['Starting from zero', 'I have never played'],
  ['A few open chords', 'E minor, A minor, C, G'],
  ['Chord changes in time', 'Verse and chorus of easy songs'],
  ['Whole songs', 'I want cleaner sound and more speed'],
];
export const GOALS: [number, string][] = [[5, 'One loop, a few laps'], [10, 'One passage done well'], [20, 'A lesson and a song'], [30, 'A full practice session']];

export function Welcome() {
  const { level, goalMinutes } = useStore();
  const [step, setStep] = useState(0);
  const done = () => {
    actions.set({ onboarded: true });
    go('home');
  };

  if (step === 0) {
    return (
      <main className="page" style={{ height: '100%' }}>
        <div className="full" style={{ height: '100%', padding: 32, gap: 22 }}>
          <svg width={360} height={270} viewBox="0 20 320 250" aria-hidden="true">
            <defs><radialGradient id="glow"><stop offset="0" stopColor="var(--accent)" stopOpacity={0.45} /><stop offset="1" stopColor="var(--accent)" stopOpacity={0} /></radialGradient></defs>
            <circle cx={160} cy={150} r={130} fill="url(#glow)" />
            {[96, 118, 140, 162, 184, 206].map((y) => <line key={y} x1={0} x2={320} y1={y} y2={y} stroke="#E9D8C8" strokeOpacity={0.35} strokeWidth={1.4} />)}
            <ellipse cx={160} cy={150} rx={138} ry={52} fill="none" stroke="var(--accent)" strokeWidth={2} transform="rotate(-22 160 150)" />
            <path d="M160 232C124 196 101 163 101 134 101 111 127 101 160 101s59 10 59 33c0 29-23 62-59 98z" fill="var(--accent)" />
            <path d="M137 135h46M137 154h46M137 173h46" stroke="var(--ink)" strokeWidth={7} strokeLinecap="round" />
          </svg>
          <div className="row brand" style={{ padding: 0 }}><Pick lines="var(--ink)" color="var(--accent)" />Plectrum</div>
          <h1 style={{ fontSize: 44 }}>Learn guitar through the songs you love</h1>
          <p style={{ maxWidth: 520, fontSize: 17 }}>Pick a song, loop the hard bars, and speed up when they are clean. One passage at a time.</p>
          <Button big onClick={() => setStep(1)}>Get started</Button>
        </div>
      </main>
    );
  }

  return (
    <main className="page" style={{ height: '100%' }}>
      <div className="content narrow">
        <div className="row">
          <Button kind="quiet" onClick={() => setStep(step - 1)}>Back</Button>
          <div className="grow"><Bar value={step / 3} /></div>
          <span className="small">{step} of 3</span>
        </div>
        {step === 1 && (
          <>
            <div className="stack tight"><h1>What can you already play?</h1><p>This decides which song we suggest first.</p></div>
            <div className="stack" role="radiogroup" aria-label="Level">{LEVELS.map(([title, body], i) => <Choice key={title} title={title} body={body} checked={level === i} onSelect={() => actions.set({ level: i })} />)}</div>
            <h3>Which guitar do you have?</h3>
            <div className="row"><Chip on>Classical</Chip><Chip disabled>Electric · coming soon</Chip></div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="stack tight"><h1>How long can you play each day?</h1><p>Only time spent playing counts. A day joins your streak when you reach the goal.</p></div>
            <div className="stack" role="radiogroup" aria-label="Daily goal">{GOALS.map(([m, body]) => <Choice key={m} title={`${m} minutes`} body={body} checked={goalMinutes === m} onSelect={() => actions.set({ goalMinutes: m })} />)}</div>
          </>
        )}
        {step === 3 && (
          <>
            <div className="stack tight"><h1>Set up camera and microphone</h1><p>Use the ones in your Mac, or your iPhone. You can change them later.</p></div>
            <DeviceSetup />
          </>
        )}
        <div className="row">
          <Button big onClick={() => (step === 3 ? done() : setStep(step + 1))}>{step === 3 ? 'Start playing' : 'Continue'}</Button>
          {step === 3 && <Button kind="quiet" onClick={done}><Icon name="next" size={16} />Skip for now</Button>}
        </div>
      </div>
    </main>
  );
}
