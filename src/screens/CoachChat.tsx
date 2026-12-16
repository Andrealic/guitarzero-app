import { useEffect, useRef, useState } from 'react';
import { coach, type CoachContext, type CoachReply } from '@/coach';
import { useText } from '@/i18n';
import { go } from '@/router';
import { Avatar, Chip, RoundButton } from '@/ui/kit';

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
    const reply = await coach.reply(message, context);
    setMessages((m) => [...m, { from: 'coach', ...reply }]);
    setBusy(false);
  };

  const all: Message[] = [{ from: 'coach', ...coach.greeting(context) }, ...messages];
  return (
    <section className="card chat" aria-label={t.coach}>
      <div className="row between"><h2>{t.coach}</h2>{coach.demo && <span className="tag">{t.chat.demo}</span>}</div>
      <div className="log" ref={log} aria-live="polite">
        {all.map((m, i) => m.from === 'me' ? <div key={i} className="bubble me">{m.text}</div> : (
          <div key={i} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
            <Avatar />
            <div className="stack" style={{ gap: 8, alignItems: 'flex-start' }}>
              <div className="bubble">{m.text}</div>
              {m.action && <Chip className="on" onClick={() => go(m.action!.href)}>{m.action.label}</Chip>}
            </div>
          </div>
        ))}
        {busy && <span className="small">{t.chat.busy}</span>}
      </div>
      <div className="row wrap" style={{ gap: 8 }}>{coach.suggestions(context.language).map((s) => <Chip key={s} onClick={() => void send(s)}>{s}</Chip>)}</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input className="field" aria-label={t.chat.label} placeholder={t.chat.placeholder} value={text} onChange={(e) => setText(e.target.value)} />
        <RoundButton icon="send" label={t.chat.send} solid type="submit" />
      </form>
    </section>
  );
}
