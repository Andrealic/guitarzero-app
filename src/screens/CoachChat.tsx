import { useEffect, useRef, useState } from 'react';
import { accountsOn, useAccount } from '@/account/auth';
import { MAX_HISTORY, MAX_MESSAGE, type ChatTurn, type Code } from '@/account/coach';
import { chatCoach, FREE_UNTIL, freePeriod, type CoachContext, type CoachReply } from '@/coach';
import { dropDraft, keepDraft, takeDraft } from '@/coach/draft';
import { Badge, Button, Callout, Chip, Field, IconButton } from '@/design/components';
import { useText } from '@/i18n';
import { go } from '@/router';
import { policyAccepted } from '@/state/policy';
import { getState } from '@/state/store';
import { CoachFace } from '@/ui/CoachFace';
import { GoogleSignIn } from '@/ui/GoogleSignIn';
import { PolicyPrompt } from '@/ui/PolicyGate';

/** `offTopic`: the fixed answer to a question outside guitar and the app. It stays out of the history sent back. */
type Message = { from: 'me'; text: string } | ({ from: 'coach'; offTopic?: boolean } & CoachReply);

/** What stands between the player and the coach, in place of the field. */
type Gate =
  /** Not signed in: the invite to create an account, with the message that waits. */
  | { kind: 'invite'; message: string }
  /** Signed in, the privacy policy in force not accepted yet. */
  | { kind: 'consent'; message: string };

/** The turns the server reads: real answers only, the newest last. */
function historyOf(messages: Message[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  messages.forEach((m, i) => {
    const next = messages[i + 1];
    if (m.from === 'coach' ? m.offTopic : next?.from === 'coach' && next.offTopic) return;
    turns.push({ role: m.from === 'me' ? 'player' : 'coach', text: m.text });
  });
  return turns.slice(-MAX_HISTORY);
}

export function CoachChat({ context }: { context: CoachContext }) {
  const { t, language } = useText();
  const account = useAccount();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [gate, setGate] = useState<Gate | null>(null);
  const [problem, setProblem] = useState<Code | 'unavailable' | null>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy]);

  const send = async (raw: string) => {
    const message = raw.trim().slice(0, MAX_MESSAGE);
    if (!message || busy || account.status === 'loading') return;
    setProblem(null);
    if (!accountsOn || account.status === 'off') {
      setProblem('unavailable');
      return;
    }
    setText('');
    // The chat shows to everyone, but only an account can talk with the coach. The message waits across the Google page.
    if (account.status !== 'in') {
      keepDraft(message);
      setGate({ kind: 'invite', message });
      return;
    }
    // Nothing reaches the coach's AI provider before the player accepts the privacy policy.
    if (!policyAccepted(getState().policyAccepted)) {
      setGate({ kind: 'consent', message });
      return;
    }
    setGate(null);
    setMessages((m) => [...m, { from: 'me', text: message }]);
    setBusy(true);
    const answer = await chatCoach.reply(message, historyOf(messages), language);
    setBusy(false);
    if ('text' in answer) setMessages((m) => [...m, { from: 'coach', text: answer.text }]);
    else if ('offTopic' in answer) setMessages((m) => [...m, { from: 'coach', text: t.chat.offTopic, offTopic: true }]);
    else {
      // The message did not get an answer: it goes back to the field, to send again.
      setMessages((m) => m.slice(0, -1));
      if (answer.error === 'consent') setGate({ kind: 'consent', message });
      else if (answer.error === 'signin') {
        keepDraft(message);
        setGate({ kind: 'invite', message });
      }
      else {
        setText(message);
        setProblem(answer.error);
      }
    }
  };

  // Back from the Google page: the message that waited is sent, or offered again if sign-in did not finish.
  const sendNow = useRef(send);
  useEffect(() => {
    sendNow.current = send;
  });
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || account.status === 'loading') return;
    restored.current = true;
    const draft = takeDraft();
    if (!draft) return;
    if (account.status === 'in') void sendNow.current(draft);
    else if (account.status === 'out') {
      keepDraft(draft);
      setGate({ kind: 'invite', message: draft });
    }
  }, [account.status]);

  /** Back to the field, with the words the player wrote. */
  const later = (message: string) => {
    dropDraft();
    setText(message);
    setGate(null);
  };

  const all: Message[] = [{ from: 'coach', ...chatCoach.greeting(context) }, ...messages];
  // The coach shows once, beside its latest words. While it answers, it listens beside the line that says so.
  const speaking = busy ? -1 : all.findLastIndex((m) => m.from === 'coach');
  // The logo blinks in the menu, so the coach here stays still.
  const mascot = <CoachFace size={34} mood={busy ? 'listening' : 'neutral'} idle={false} />;
  return (
    <section className="ui-card chat" aria-label={t.coach}>
      <div className="row between wrap">
        <h2>{t.coach}</h2>
        <span className="row" style={{ gap: 6 }}>{freePeriod(new Date()) && <Badge tone="reward">{t.launch.freeUntil(FREE_UNTIL)}</Badge>}<Badge tone="coach">{t.chat.ai}</Badge></span>
      </div>
      <p className="ui-caption">{t.chat.aiNote}</p>
      <div className="log" ref={log} aria-live="polite">
        {all.map((m, i) => m.from === 'me' ? <div key={i} className="bubble me">{m.text}</div> : (
          <div key={i} className="said">
            {i === speaking && mascot}
            <div className="stack" style={{ gap: 8, alignItems: 'flex-start' }}>
              <div className="bubble">{m.text}</div>
              {m.action && <Button size="sm" variant="secondary" onClick={() => go(m.action!.href)}>{m.action.label}</Button>}
            </div>
          </div>
        ))}
        {busy && <div className="said">{mascot}<span className="ui-caption">{t.chat.busy}</span></div>}
      </div>
      {gate?.kind === 'consent' ? (
        <PolicyPrompt
          decline={t.policy.notNow}
          onAccept={() => { setGate(null); void send(gate.message); }}
          // Declining keeps the words in the field, and the coach on the screen.
          onDecline={() => later(gate.message)}
        />
      ) : gate?.kind === 'invite' ? (
        <div className="stack" style={{ gap: 12, alignItems: 'flex-start' }}>
          <h3>{t.chat.invite.title}</h3>
          <p>{t.chat.invite.body}</p>
          <GoogleSignIn cameBackFailed={account.status === 'out' && account.failed} />
          <Button variant="ghost" onClick={() => later(gate.message)}>{t.chat.invite.later}</Button>
        </div>
      ) : (
        <>
          {problem && <Callout tone={problem === 'spent' || problem === 'ended' || problem === 'unavailable' ? 'info' : 'danger'} icon="alert" role="alert">{problem === 'unavailable' ? t.chat.unavailable : t.chat.errors[problem]}</Callout>}
          <div className="row wrap" style={{ gap: 8 }}>{chatCoach.suggestions(language).map((s) => <Chip key={s} disabled={busy} onClick={() => void send(s)}>{s}</Chip>)}</div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
            <Field aria-label={t.chat.label} placeholder={t.chat.placeholder} value={text} maxLength={MAX_MESSAGE} onChange={(e) => setText(e.target.value)} />
            <IconButton icon="send" label={t.chat.send} variant="primary" type="submit" disabled={busy} />
          </form>
        </>
      )}
    </section>
  );
}
