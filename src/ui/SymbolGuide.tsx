import { useState } from 'react';
import { previewCount, previewNotes } from '@/audio/engine';
import { Button } from './kit';
import { SYMBOLS, type SymbolGroup } from './symbols';

/** Pick a sign to see it large, read what it means and hear it. */
export function SymbolGuide({ groups }: { groups: SymbolGroup[] }) {
  const [id, setId] = useState(() => SYMBOLS.find((s) => s.group === groups[0])!.id);
  const current = SYMBOLS.find((s) => s.id === id)!;
  const hear = () => {
    if (current.sound === 'count') void previewCount();
    else if (current.sound) void previewNotes(current.sound.midis, current.sound.gap);
  };
  return (
    <div className="symbols">
      <div className="stack" style={{ gap: 18 }}>
        {groups.map((g) => (
          <section key={g} className="stack" style={{ gap: 8 }}>
            <h3>{g}</h3>
            <div className="symbol-grid">
              {SYMBOLS.filter((s) => s.group === g).map((s) => (
                <button key={s.id} type="button" aria-pressed={s.id === id} onClick={() => setId(s.id)}><span className="drawing">{s.drawing}</span>{s.name}</button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <aside className="card symbol-detail" aria-live="polite">
        <div className="drawing">{current.drawing}</div>
        <span className="eyebrow accent">{current.group.toUpperCase()}</span>
        <h2>{current.name}</h2>
        <p>{current.text}</p>
        {current.sound && <div><Button kind="outline" icon="play" onClick={hear}>Hear it</Button></div>}
      </aside>
    </div>
  );
}
