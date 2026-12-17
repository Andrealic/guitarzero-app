import { useState } from 'react';
import { Callout, Card, Chip, IconButton, Progress, SearchField } from '@/design/components';
import { useText } from '@/i18n';
import { SONG_ERRORS, SONGS } from '@/music/catalog';
import { go } from '@/router';
import { pieceProgress } from '@/state/progress';
import { actions, useStore } from '@/state/store';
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
      {SONG_ERRORS.map((e) => <Callout key={e} tone="danger" icon="alert" title={t.songs.fileError} role="alert"><p>{e}</p></Callout>)}
      <div className="row wrap">
        <SearchField className="search" aria-label={t.songs.search} placeholder={t.songs.searchHint} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Chip selected={!onlyFavorites} onClick={() => setOnlyFavorites(false)}>{t.songs.all}</Chip>
        <Chip selected={onlyFavorites} onClick={() => setOnlyFavorites(true)}>{t.songs.favourites}</Chip>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(420px, 100%), 1fr))' }}>
        {list.map((s) => {
          const liked = favorites.includes(s.id);
          return (
            // The song opens from anywhere on the card; the heart lies above.
            <Card key={s.id} className="song-card" data-interactive="">
              <button type="button" className="row" style={{ gap: 16 }} onClick={() => go(`song/${s.id}`)}>
                <SongDisc colors={s.colors} size={76} />
                <span className="grow" style={{ paddingRight: 44 }}><h3>{say(s.title)}</h3><span className="ui-caption">{s.artist} · {t.levels[s.level]}<br />{say(s.summary)}</span></span>
              </button>
              <Progress value={pieceProgress(s, steps)} />
              <IconButton className="like" icon="heart" shape="circle" size="sm" label={liked ? t.removeFavourite : t.addFavourite} pressed={liked} fill={liked} onClick={(e) => { if (!liked) throwSparks(e.currentTarget, 'ember'); actions.toggleFavorite(s.id); }} />
            </Card>
          );
        })}
      </div>
      {list.length === 0 && <p>{q ? t.songs.noMatch(query.trim()) : onlyFavorites ? t.songs.noFavourites : t.songs.empty}</p>}
      <p className="ui-caption">{t.songs.addYours}</p>
    </div>
  );
}
