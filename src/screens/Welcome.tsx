import { useState } from 'react';
import { useText } from '@/i18n';
import { go } from '@/router';
import { actions, useStore } from '@/state/store';
import { Icon, Pick } from '@/ui/Icon';
import { Bar, Button, Choice, Chip } from '@/ui/kit';
import { LanguagePicker } from '@/ui/LanguagePicker';
import { Strings } from '@/ui/Strings';
import { DeviceSetup } from './Setup';

/** Minutes a day. */
export const GOALS = [5, 10, 20, 30] as const;

export function Welcome() {
  const { t: { welcome: t } } = useText();
  const { level, goalMinutes } = useStore();
  const [step, setStep] = useState(0);
  const done = () => {
    actions.set({ onboarded: true });
    go('home');
  };

  if (step === 0) {
    return (
      <main className="page" style={{ height: '100%' }}>
        <div className="corner"><LanguagePicker /></div>
        <div className="full" style={{ height: '100%', padding: 32, gap: 22 }}>
          <div className="welcome-strings"><Strings height={160} /></div>
          <svg className="emblem" width={360} height={270} viewBox="0 20 320 250" aria-hidden="true">
            <defs><radialGradient id="glow"><stop offset="0" stopColor="var(--accent)" stopOpacity={0.45} /><stop offset="1" stopColor="var(--accent)" stopOpacity={0} /></radialGradient></defs>
            <circle cx={160} cy={150} r={130} fill="url(#glow)" />
            <ellipse cx={160} cy={150} rx={138} ry={52} fill="none" stroke="var(--accent)" strokeWidth={2} transform="rotate(-22 160 150)" />
            <ellipse className="comet" cx={160} cy={150} rx={138} ry={52} pathLength={1} fill="none" stroke="#fff1c9" strokeWidth={4} strokeLinecap="round" transform="rotate(-22 160 150)" />
            <path d="M160 232C124 196 101 163 101 134 101 111 127 101 160 101s59 10 59 33c0 29-23 62-59 98z" fill="var(--accent)" />
            <path d="M137 135h46M137 154h46M137 173h46" stroke="var(--ink)" strokeWidth={7} strokeLinecap="round" />
          </svg>
          <div className="row brand" style={{ padding: 0 }}><Pick lines="var(--ink)" color="var(--accent)" />Plectrum</div>
          <h1 style={{ fontSize: 44 }}>{t.title}</h1>
          <p style={{ maxWidth: 520, fontSize: 17 }}>{t.body}</p>
          <Button big onClick={() => setStep(1)}>{t.start}</Button>
        </div>
      </main>
    );
  }

  return (
    <main className="page" style={{ height: '100%' }}>
      <div className="content narrow" key={step}>
        <div className="row">
          <Button kind="quiet" onClick={() => setStep(step - 1)}>{t.back}</Button>
          <div className="grow"><Bar value={step / 3} /></div>
          <span className="small">{t.step(step, 3)}</span>
        </div>
        {step === 1 && (
          <>
            <div className="stack tight"><h1>{t.levelTitle}</h1><p>{t.levelBody}</p></div>
            <div className="stack" role="radiogroup" aria-label={t.level}>{t.levels.map(({ title, body }, i) => <Choice key={title} title={title} body={body} checked={level === i} onSelect={() => actions.set({ level: i })} />)}</div>
            <h3>{t.guitarTitle}</h3>
            <div className="row"><Chip on>{t.classical}</Chip><Chip disabled>{t.electric}</Chip></div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="stack tight"><h1>{t.goalTitle}</h1><p>{t.goalBody}</p></div>
            <div className="stack" role="radiogroup" aria-label={t.goal}>{GOALS.map((m) => <Choice key={m} title={t.goalMinutes(m)} body={t.goals[m]} checked={goalMinutes === m} onSelect={() => actions.set({ goalMinutes: m })} />)}</div>
          </>
        )}
        {step === 3 && (
          <>
            <div className="stack tight"><h1>{t.devicesTitle}</h1><p>{t.devicesBody}</p></div>
            <DeviceSetup />
          </>
        )}
        <div className="row">
          <Button big onClick={() => (step === 3 ? done() : setStep(step + 1))}>{step === 3 ? t.done : t.next}</Button>
          {step === 3 && <Button kind="quiet" onClick={done}><Icon name="next" size={16} />{t.skip}</Button>}
        </div>
      </div>
    </main>
  );
}
