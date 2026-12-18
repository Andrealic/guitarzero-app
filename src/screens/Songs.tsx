import { useState, type CSSProperties } from 'react';
import { Button, Callout, Card, Chip, IconButton, SearchField, Select } from '@/design/components';
import { useText } from '@/i18n';
import { SONG_ERRORS, SONGS } from '@/music/catalog';
import { filterChoices, isFiltered, matches, NO_FILTER, type SongFilter } from '@/music/filters';
import type { Genre, Level } from '@/music/types';
import { go } from '@/router';
import { songMastery } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { throwSparks } from '@/ui/sparks';
import { SongDisc } from '@/ui/SongDisc';
import { SongRing } from '@/ui/SongRing';
import { EmptyState } from '@/ui/EmptyState';
import { RightsLink } from '@/ui/RightsLink';

const CHOICES = filterChoices(SONGS);
/** Kept while the app is open, so the list looks the same when you come back from a song. */
let lastFilter: SongFilter = NO_FILTER;

export function Songs() {
  const { t, say } = useText();
  const { favorites, steps } = useStore();
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilterState] = useState(lastFilter);
  const setFilter = (change: Partial<SongFilter>) => setFilterState((f) => (lastFilter = { ...f, ...change }));
  const q = query.trim().toLowerCase();
  const list = SONGS.filter((s) => (!onlyFavorites || favorites.includes(s.id)) && matches(s, filter) && `${say(s.title)} ${s.artist}`.toLowerCase().includes(q));
  const filtered = isFiltered(filter);
  return (
    <div className="content">
      <h1>{t.songs.title}</h1>
      {SONG_ERRORS.map((e) => <Callout key={e} tone="danger" icon="alert" title={t.songs.fileError} role="alert"><p>{e}</p></Callout>)}
      <div className="row wrap">
        <SearchField className="search" aria-label={t.songs.search} placeholder={t.songs.searchHint} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Chip selected={!onlyFavorites} onClick={() => setOnlyFavorites(false)}>{t.songs.all}</Chip>
        <Chip selected={onlyFavorites} onClick={() => setOnlyFavorites(true)}>{t.songs.favourites}</Chip>
      </div>
      <div className="row wrap song-filters">
        <Select label={t.songs.genre} options={[{ value: '', label: t.songs.anyGenre }, ...CHOICES.genres.map((g) => ({ value: g, label: t.genres[g] }))]} value={filter.genre ?? ''} onChange={(v) => setFilter({ genre: (v || null) as Genre | null })} />
        <Select label={t.songs.level} options={[{ value: '', label: t.songs.anyLevel }, ...CHOICES.levels.map((l) => ({ value: l, label: t.levels[l] }))]} value={filter.level ?? ''} onChange={(v) => setFilter({ level: (v || null) as Level | null })} />
        <Select label={t.songs.decade} options={[{ value: '', label: t.songs.anyDecade }, ...CHOICES.decades.map((d) => ({ value: String(d), label: t.songs.decadeName(d) }))]} value={filter.decade === null ? '' : String(filter.decade)} onChange={(v) => setFilter({ decade: v ? Number(v) : null })} />
        <Chip selected={filter.noBarre} onClick={() => setFilter({ noBarre: !filter.noBarre })}>{t.songs.noBarre}</Chip>
        {filtered && <Button variant="ghost" size="sm" onClick={() => setFilter(NO_FILTER)}>{t.songs.clear}</Button>}
      </div>
      {(filtered || q || onlyFavorites) && <p className="ui-caption" aria-live="polite">{t.songs.shown(list.length, SONGS.length)}</p>}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(420px, 100%), 1fr))' }}>
        {list.map((s) => {
          const liked = favorites.includes(s.id);
          return (
            // The song opens from anywhere on the card; the heart lies above.
            <Card key={s.id} className="song-card" data-interactive="" style={{ '--song': s.colors[0] } as CSSProperties}>
              <button type="button" className="row" style={{ gap: 16 }} onClick={() => go(`song/${s.id}`)}>
                <SongRing value={songMastery(s, steps)} size={92}><SongDisc colors={s.colors} size={76} /></SongRing>
                <span className="grow" style={{ paddingRight: 44 }}>
                  <h3>{say(s.title)}</h3>
                  <span className="ui-caption">{[s.artist, s.year, s.genre && t.genres[s.genre], t.levels[s.level]].filter(Boolean).join(' · ')}<br />{say(s.summary)}</span>
                </span>
              </button>
              <IconButton className="like" icon="heart" shape="circle" size="sm" label={liked ? t.removeFavourite : t.addFavourite} pressed={liked} fill={liked} onClick={(e) => { if (!liked) throwSparks(e.currentTarget, 'ember'); actions.toggleFavorite(s.id); }} />
            </Card>
          );
        })}
      </div>
      {list.length === 0 && <EmptyState mood={q || filtered ? 'listening' : 'neutral'} action={filtered ? <Button variant="secondary" onClick={() => setFilter(NO_FILTER)}>{t.songs.clear}</Button> : undefined}>{q ? t.songs.noMatch(query.trim()) : onlyFavorites && !filtered ? t.songs.noFavourites : filtered ? t.songs.noFit : t.songs.empty}</EmptyState>}
      <p className="ui-caption">{t.songs.addYours}</p>
      <RightsLink />
    </div>
  );
}
