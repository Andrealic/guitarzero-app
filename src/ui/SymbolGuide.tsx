import { useState } from 'react';
import { previewCount, previewNotes } from '@/audio/engine';
import { Button } from '@/design/components';
import { useText } from '@/i18n';
import { SYMBOLS, type SymbolGroup, type SymbolInfo } from './symbols';

/** Pick a sign to see it large, read what it means and hear it. */
export function SymbolGuide({ groups }: { groups: SymbolGroup[] }) {
  const { t } = useText();
  const [id, setId] = useState<SymbolInfo['id']>(() => SYMBOLS.find((s) => s.group === groups[0])!.id);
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
            <h3>{t.symbolGroups[g]}</h3>
            <div className="symbol-grid">
              {SYMBOLS.filter((s) => s.group === g).map((s) => (
                <button key={s.id} type="button" aria-pressed={s.id === id} onClick={() => setId(s.id)}><span className="drawing">{s.drawing}</span>{t.symbols[s.id].name}</button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <aside className="ui-card symbol-detail" aria-live="polite">
        <div className="drawing">{current.drawing}</div>
        <span className="ui-eyebrow accent">{t.symbolGroups[current.group]}</span>
        <h2>{t.symbols[id].name}</h2>
        <p>{t.symbols[id].text}</p>
        {current.sound && <div><Button variant="secondary" icon="play" onClick={hear}>{t.hear}</Button></div>}
      </aside>
    </div>
  );
}
