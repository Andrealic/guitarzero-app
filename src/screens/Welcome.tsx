import { useState } from 'react';
import { Button, Chip, Option, Progress } from '@/design/components';
import { useText } from '@/i18n';
import { go } from '@/router';
import { actions, useStore } from '@/state/store';
import { Pick } from '@/ui/Icon';
import { LanguagePicker } from '@/ui/LanguagePicker';
import { Strings } from '@/ui/Strings';
import { ThemePicker } from '@/ui/ThemePicker';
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
        <div className="corner"><ThemePicker /><LanguagePicker /></div>
        <div className="full" style={{ height: '100%', padding: 32, gap: 24 }}>
          <div className="welcome-strings"><Strings height={160} /></div>
          <svg className="emblem" width={360} height={270} viewBox="0 20 320 250" aria-hidden="true">
            <defs><radialGradient id="glow"><stop offset="0" stopColor="var(--color-brand)" stopOpacity={0.4} /><stop offset="1" stopColor="var(--color-brand)" stopOpacity={0} /></radialGradient></defs>
            <circle cx={160} cy={150} r={130} fill="url(#glow)" />
            <ellipse cx={160} cy={150} rx={138} ry={52} fill="none" stroke="var(--color-brand)" strokeWidth={3} transform="rotate(-22 160 150)" />
            <ellipse className="comet" cx={160} cy={150} rx={138} ry={52} pathLength={1} fill="none" stroke="var(--color-reward)" strokeWidth={5} strokeLinecap="round" transform="rotate(-22 160 150)" />
            <path d="M160 232C124 196 101 163 101 134 101 111 127 101 160 101s59 10 59 33c0 29-23 62-59 98z" fill="var(--color-brand)" />
            <path d="M137 135h46M137 154h46M137 173h46" stroke="var(--color-on-fill)" strokeWidth={7} strokeLinecap="round" />
          </svg>
          <div className="row brand" style={{ padding: 0 }}><Pick lines="var(--color-on-fill)" color="var(--color-brand)" size={30} />Plectrum</div>
          <h1 className="ui-display" style={{ maxWidth: 760 }}>{t.title}</h1>
          <p style={{ maxWidth: 520, fontSize: 18 }}>{t.body}</p>
          <Button size="lg" onClick={() => setStep(1)}>{t.start}</Button>
        </div>
      </main>
    );
  }

  return (
    <main className="page" style={{ height: '100%' }}>
      <div className="content narrow" key={step}>
        <div className="row">
          <Button variant="ghost" icon="back" onClick={() => setStep(step - 1)}>{t.back}</Button>
          <div className="grow"><Progress value={step / 3} size="lg" /></div>
          <span className="ui-caption ui-number">{t.step(step, 3)}</span>
        </div>
        {step === 1 && (
          <>
            <div className="stack tight"><h1>{t.levelTitle}</h1><p>{t.levelBody}</p></div>
            <div className="stack" role="radiogroup" aria-label={t.level}>{t.levels.map(({ title, body }, i) => <Option key={title} title={title} body={body} checked={level === i} onSelect={() => actions.set({ level: i })} />)}</div>
            <h3>{t.guitarTitle}</h3>
            <div className="row"><Chip selected>{t.classical}</Chip><Chip disabled>{t.electric}</Chip></div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="stack tight"><h1>{t.goalTitle}</h1><p>{t.goalBody}</p></div>
            <div className="stack" role="radiogroup" aria-label={t.goal}>{GOALS.map((m) => <Option key={m} title={t.goalMinutes(m)} body={t.goals[m]} checked={goalMinutes === m} onSelect={() => actions.set({ goalMinutes: m })} />)}</div>
          </>
        )}
        {step === 3 && (
          <>
            <div className="stack tight"><h1>{t.devicesTitle}</h1><p>{t.devicesBody}</p></div>
            <DeviceSetup />
          </>
        )}
        <div className="row">
          <Button size="lg" onClick={() => (step === 3 ? done() : setStep(step + 1))}>{step === 3 ? t.done : t.next}</Button>
          {step === 3 && <Button variant="ghost" icon="next" onClick={done}>{t.skip}</Button>}
        </div>
      </div>
    </main>
  );
}
