import { useState } from 'react';
import { useText } from '@/i18n';
import { SONG_ERRORS, SONGS } from '@/music/catalog';
import { go } from '@/router';
import { pieceProgress } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Bar, Chip, RoundButton } from '@/ui/kit';
import { throwSparks } from '@/ui/sparks';
import { SongDisc } from '@/ui/SongDisc';

export function Songs() {
  const { t, say } = useText();
  const { favorites, steps } = useStore();
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = SONGS.filter((s) => (!onlyFavorites || favorites.includes(s.id)) && `${say(s.title)} ${s.artist}`.toLowerCase().includes(q));
  return (
    <div className="content">
      <h1>{t.songs.title}</h1>
      {SONG_ERRORS.map((e) => <div key={e} className="card alert" role="alert"><h3>{t.songs.fileError}</h3><p>{e}</p></div>)}
      <div className="row wrap">
        <input className="field" style={{ maxWidth: 340 }} type="search" aria-label={t.songs.search} placeholder={t.songs.searchHint} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Chip on={!onlyFavorites} onClick={() => setOnlyFavorites(false)}>{t.songs.all}</Chip>
        <Chip on={onlyFavorites} onClick={() => setOnlyFavorites(true)}>{t.songs.favourites}</Chip>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))' }}>
        {list.map((s) => {
          const liked = favorites.includes(s.id);
          return (
            <div key={s.id} className="card" style={{ position: 'relative' }}>
              <button type="button" className="row" style={{ gap: 16 }} onClick={() => go(`song/${s.id}`)}>
                <SongDisc colors={s.colors} size={76} />
                <span className="grow" style={{ paddingRight: 40 }}><h3 style={{ fontSize: 18 }}>{say(s.title)}</h3><span className="small">{s.artist} · {t.levels[s.level]}<br />{say(s.summary)}</span></span>
              </button>
              <Bar value={pieceProgress(s, steps)} />
              <div style={{ position: 'absolute', right: 14, top: 14 }}><RoundButton icon="heart" label={liked ? t.removeFavourite : t.addFavourite} on={liked} fill={liked} onClick={(e) => { if (!liked) throwSparks(e.currentTarget, 'ember'); actions.toggleFavorite(s.id); }} /></div>
            </div>
          );
        })}
      </div>
      {list.length === 0 && <p>{q ? t.songs.noMatch(query.trim()) : onlyFavorites ? t.songs.noFavourites : t.songs.empty}</p>}
      <p className="small">{t.songs.addYours}</p>
    </div>
  );
}
