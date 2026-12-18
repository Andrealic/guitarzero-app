import { useEffect, useRef, useState } from 'react';
import { useAccount } from '@/account/auth';
import { AnalysisError, analyseLap, analysisStatus, waitForAnalysis, type Code } from '@/account/lapAnalysis';
import { FREE_UNTIL } from '@/coach/launch';
import { encodeWav } from '@/data/wav';
import { Badge, Button, Callout, Card } from '@/design/components';
import { useText } from '@/i18n';
import { policyAccepted } from '@/state/policy';
import { useStore } from '@/state/store';
import { GoogleSignIn } from '@/ui/GoogleSignIn';
import { Mascot } from '@/ui/Mascot';
import { PolicyPrompt } from '@/ui/PolicyGate';
import { DAILY_ANALYSES, freeOn, type AiReview } from './lapRequest';
import type { AiReviewLap } from './usePractice';

type State =
  | { kind: 'idle' }
  /** The player pressed the button and has to sign in or accept the policy first. */
  | { kind: 'ask' }
  | { kind: 'busy' }
  | { kind: 'done'; review: AiReview }
  | { kind: 'error'; code: Code };

/**
 * The advanced analysis of the last lap, asked by the player: its sound goes to
 * our Edge Function, which asks the AI provider. Nothing is sent before the
 * player presses the button, is signed in and has accepted the privacy policy.
 */
export function AiReviewPanel({ getLap }: { getLap: () => AiReviewLap | null }) {
  // Taken once: the sound of the lap as it was when the review opened.
  const [lap] = useState(getLap);
  const { t: text } = useText();
  const t = text.aiReview;
  const account = useAccount();
  const { policyAccepted: accepted } = useStore();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [left, setLeft] = useState<number | null>(null);
  /** A job of this lap still running on the server after the wait ran out: the next try waits for it. */
  const pending = useRef<string | null>(null);
  const signedIn = account.status === 'in';
  const consented = policyAccepted(accepted);

  useEffect(() => {
    if (!signedIn || !consented) return;
    let live = true;
    analysisStatus().then((n) => live && setLeft(n), (e: unknown) => console.warn('Could not read the analyses left today', e));
    return () => {
      live = false;
    };
  }, [signedIn, consented]);

  // A build without accounts has no server to ask.
  if (account.status === 'off' || account.status === 'loading') return null;
  if (!lap) return <Callout tone="info" icon="mic" title={t.title}>{t.noSound}</Callout>;

  const run = async () => {
    setState({ kind: 'busy' });
    try {
      const job = pending.current;
      pending.current = null;
      const review = job ? await waitForAnalysis(job) : await analyseLap(lap.request, encodeWav(lap.samples, lap.sampleRate), lap.seconds);
      setState({ kind: 'done', review });
    } catch (e) {
      if (e instanceof AnalysisError && e.jobId) pending.current = e.jobId;
      if (!(e instanceof AnalysisError)) console.warn('The lap analysis failed', e);
      setState({ kind: 'error', code: e instanceof AnalysisError ? e.code : 'failed' });
    }
    analysisStatus().then(setLeft, () => undefined);
  };

  const press = () => (signedIn && consented ? void run() : setState({ kind: 'ask' }));
  const free = freeOn(new Date().toISOString().slice(0, 10), FREE_UNTIL);
  const asking = state.kind === 'ask' || (state.kind === 'error' && (state.code === 'signin' || state.code === 'consent'));

  const body = (() => {
    if (asking && !signedIn) {
      return (
        <div className="stack" style={{ gap: 8 }}>
          <p>{t.signIn}</p>
          <p className="ui-caption">{t.signInNote}</p>
          <GoogleSignIn />
          <Button variant="ghost" onClick={() => setState({ kind: 'idle' })}>{t.cancel}</Button>
        </div>
      );
    }
    if (asking && !consented) return <PolicyPrompt onAccept={() => void run()} onDecline={() => setState({ kind: 'idle' })} decline={t.cancel} />;
    if (state.kind === 'busy') return <div className="row" role="status"><Mascot size={40} mood="listening" /><p>{t.busy}</p></div>;
    if (state.kind === 'done') return <Result review={state.review} />;
    return (
      <>
        <p className="ui-caption">{t.intro}</p>
        {lap.request.silenced && <p className="ui-caption">{t.silenced}</p>}
        {state.kind === 'error' && <Callout tone="danger" icon="alert" role="alert">{t.errors[state.code]}</Callout>}
        {left === 0 && state.kind !== 'error' && <Callout tone="info">{t.errors.daily}</Callout>}
        <div className="row wrap" style={{ gap: 8 }}>
          <Button onClick={press} disabled={left === 0}>{t.analyze}</Button>
          {left !== null && <span className="ui-caption">{t.left(left, DAILY_ANALYSES)}</span>}
        </div>
        <p className="ui-caption">{t.sends}</p>
      </>
    );
  })();

  return (
    <Card padding="md" className="stack ai-review" style={{ gap: 12 }}>
      <div className="row between wrap"><h3>{t.title}</h3><span className="row" style={{ gap: 6 }}>{free && <Badge tone="reward">{text.launch.freeUntil(FREE_UNTIL)}</Badge>}<Badge tone="coach">{t.badge}</Badge></span></div>
      {body}
    </Card>
  );
}

function Result({ review }: { review: AiReview }) {
  const { t: { aiReview: t } } = useText();
  return (
    <div className="stack" style={{ gap: 10 }}>
      <p><b>{review.summary}</b></p>
      <h4>{t.heard}</h4>
      {review.findings.length === 0 ? <p>{t.nothing}</p> : (
        <ul className="stack ai-findings" style={{ gap: 8 }}>
          {review.findings.map((f, i) => (
            <li key={i} className="stack tight">
              <span className="row wrap" style={{ gap: 6 }}><b>{t.kinds[f.kind] ?? t.kinds.other}</b><span className="ui-caption">{t.where(f.bar, f.string)}</span><Badge tone={f.confidence === 'high' ? 'danger' : 'info'}>{t.confidence[f.confidence]}</Badge></span>
              <span>{f.heard}</span>
              {f.advice && <span>{f.advice}</span>}
            </li>
          ))}
        </ul>
      )}
      {review.tryNext && <p><b className="accent">{t.tip}</b> {review.tryNext}</p>}
      {review.goingWell && <p><b className="good">{t.goingWell}</b> {review.goingWell}</p>}
      <p className="ui-caption">{t.caution}</p>
    </div>
  );
}
