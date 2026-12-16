import { useState } from 'react';
import { SONG_ERRORS, SONGS } from '@/music/catalog';
import { go } from '@/router';
import { pieceProgress } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Bar, Chip, RoundButton } from '@/ui/kit';
import { SongDisc } from '@/ui/SongDisc';

export function Songs() {
  const { favorites, steps } = useStore();
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = SONGS.filter((s) => (!onlyFavorites || favorites.includes(s.id)) && `${s.title} ${s.artist}`.toLowerCase().includes(q));
  return (
    <div className="content">
      <h1>Songs</h1>
      {SONG_ERRORS.map((e) => <div key={e} className="card alert" role="alert"><h3>A song file has a mistake</h3><p>{e}</p></div>)}
      <div className="row wrap">
        <input className="field" style={{ maxWidth: 340 }} type="search" aria-label="Search songs" placeholder="Title or artist" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Chip on={!onlyFavorites} onClick={() => setOnlyFavorites(false)}>All</Chip>
        <Chip on={onlyFavorites} onClick={() => setOnlyFavorites(true)}>Favourites</Chip>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))' }}>
        {list.map((s) => {
          const liked = favorites.includes(s.id);
          return (
            <div key={s.id} className="card" style={{ position: 'relative' }}>
              <button type="button" className="row" style={{ gap: 16 }} onClick={() => go(`song/${s.id}`)}>
                <SongDisc colors={s.colors} size={76} />
                <span className="grow" style={{ paddingRight: 40 }}><h3 style={{ fontSize: 18 }}>{s.title}</h3><span className="small">{s.artist} · {s.level}<br />{s.summary}</span></span>
              </button>
              <Bar value={pieceProgress(s, steps)} />
              <div style={{ position: 'absolute', right: 14, top: 14 }}><RoundButton icon="heart" label={liked ? 'Remove from favourites' : 'Add to favourites'} on={liked} fill={liked} onClick={() => actions.toggleFavorite(s.id)} /></div>
            </div>
          );
        })}
      </div>
      {list.length === 0 && <p>{q ? `No song matches “${query.trim()}”.` : onlyFavorites ? 'Use the heart on a song to keep it here.' : 'The songs folder is empty.'}</p>}
      <p className="small">Add your own: put a file in the <b>songs</b> folder of the project. CUSTOMIZE.md explains the format.</p>
    </div>
  );
}
