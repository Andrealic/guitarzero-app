import { useEffect, useRef, useState } from 'react';
import { capture } from '@/analytics';
import { coach, type CoachContext, type CoachReply } from '@/coach';
import { Badge, Button, Chip, Field, IconButton } from '@/design/components';
import { useText } from '@/i18n';
import { go } from '@/router';
import { Mascot } from '@/ui/Mascot';
import { PolicyGate } from '@/ui/PolicyGate';

type Message = { from: 'me'; text: string } | ({ from: 'coach' } & CoachReply);

export function CoachChat({ context }: { context: CoachContext }) {
  const { t } = useText();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy]);

  const send = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy) return;
    setText('');
    setMessages((m) => [...m, { from: 'me', text: message }]);
    setBusy(true);
    capture('coach_message_sent', { from_suggestion: coach.suggestions(context.language).includes(message), message_length: message.length });
    const reply = await coach.reply(message, context);
    setMessages((m) => [...m, { from: 'coach', ...reply }]);
    setBusy(false);
  };

  const all: Message[] = [{ from: 'coach', ...coach.greeting(context) }, ...messages];
  // The coach shows once, beside its latest words. While it answers, it listens beside the line that says so.
  const speaking = busy ? -1 : all.findLastIndex((m) => m.from === 'coach');
  // The logo blinks in the menu, so the coach here stays still.
  const mascot = <Mascot size={40} mood={busy ? 'listening' : 'neutral'} idle={false} />;
  return (
    <section className="ui-card chat" aria-label={t.coach}>
      <div className="row between wrap"><h2>{t.coach}</h2>{coach.demo && <Badge tone="coach">{t.chat.demo}</Badge>}</div>
      <PolicyGate>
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
      <div className="row wrap" style={{ gap: 8 }}>{coach.suggestions(context.language).map((s) => <Chip key={s} onClick={() => void send(s)}>{s}</Chip>)}</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <Field aria-label={t.chat.label} placeholder={t.chat.placeholder} value={text} onChange={(e) => setText(e.target.value)} />
        <IconButton icon="send" label={t.chat.send} variant="primary" type="submit" />
      </form>
      </PolicyGate>
    </section>
  );
}
