import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Badge, Button, Callout, Card, CardButton, Chip, Field, Flame, IconButton, Kbd, Option, Progress, SearchField, Segmented, Select, Stars, Stat, Stats, StepNode, Switch, type NodeState, type Tone } from '@/design/components';
import { contrast, parseColor, toHex } from '@/design/contrast';
import { applyTheme, readColor, type Scheme } from '@/design/theme';
import { GoalPanel } from '@/practice/GoalPanel';
import type { GoalMoment } from '@/state/progress';
import { Icon } from '@/ui/Icon';
import { Mascot } from '@/ui/Mascot';
import { MOODS, type Mood } from '@/ui/mascotShape';
import { SongDisc } from '@/ui/SongDisc';

/*
 * The living reference of the design system: every token and component, drawn by the real CSS.
 * A page for people who change the app, so its words stay here in English rather than in the language files.
 */

type Mode = Scheme | 'both';
const TONES: Tone[] = ['brand', 'success', 'danger', 'info', 'reward', 'coach'];
const TONE_USE: Record<Tone, string> = {
  brand: 'GuitarZero, and the next thing to do', success: 'Clean laps, in tune, done', danger: 'Mistakes and errors',
  info: 'Selection, links, fingers', reward: 'Stars and daily goals', coach: 'The coach and its demo',
};
const SURFACES = ['bg', 'bg-subtle', 'surface', 'surface-raised', 'surface-hover', 'surface-sunken', 'track', 'border', 'border-strong'];
const TEXTS = ['text-strong', 'text', 'text-muted', 'text-subtle'];
const INSTRUMENT = ['wood', 'nut', 'fret', 'string', 'inlay', 'finger'];
const FLAME = ['flame', 'flame-shade', 'flame-inner', 'flame-core', 'flame-blue', 'flame-blue-shade', 'flame-blue-inner', 'flame-blue-core', 'flame-off', 'flame-off-inner'];
/** The days in a row that reach each tier of the flame, as FLAME_DAYS in src/state/progress.ts. */
const TIERS = [{ tier: 0, days: 0, label: 'No streak' }, { tier: 1, days: 1, label: '1 day' }, { tier: 2, days: 3, label: '3 days' }, { tier: 3, days: 7, label: '7 days' }, { tier: 4, days: 15, label: '15 days' }, { tier: 5, days: 30, label: '30 days' }] as const;
const HUES = ['orange', 'gold', 'green', 'blue', 'purple', 'red'];
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const SLATE = [0, 50, 100, 200, 300, 350, 400, 500, 600, 700, 800, 850, 900, 925, 950, 1000];
/** The coach is the mascot: its size and mood at each moment, still because they are many here. */
const COACH: { moment: string; size: number; mood: Mood }[] = [
  { moment: 'Chat', size: 40, mood: 'neutral' },
  { moment: 'Writing', size: 40, mood: 'listening' },
  { moment: 'Looking at a lap', size: 56, mood: 'listening' },
  { moment: 'Clean lap', size: 48, mood: 'happy' },
  { moment: 'Try again', size: 48, mood: 'encouraging' },
];
/** Made-up days for the goal moment: an ordinary day, a new tier, and the blue fire. */
const MOMENTS: { label: string; moment: GoalMoment }[] = [
  { label: '2 days', moment: { day: '', from: 1, to: 2, share: 0.7, grew: false } },
  { label: 'New tier: 7 days', moment: { day: '', from: 6, to: 7, share: 0.4, grew: true } },
  { label: 'Blue: 30 days', moment: { day: '', from: 29, to: 30, share: 0.85, grew: true } },
];
const ROLES = [...SURFACES, ...TEXTS, 'on-fill', 'focus', ...INSTRUMENT, ...FLAME, ...TONES.flatMap((t) => [t, `${t}-lip`, `${t}-tint`, `${t}-border`, `${t}-text`])];

export function Styleguide() {
  const [mode, setMode] = useState<Mode>(() => (window.innerWidth >= 1500 ? 'both' : 'light'));
  useLayoutEffect(() => applyTheme(mode === 'both' ? null : mode), [mode]);
  return (
    <>
      <header className="sg-top">
        <a className="sg-brand" href="../"><Mascot size={30} /><span>GuitarZero</span></a>
        <span className="sg-title">Design system</span>
        <Segmented label="Theme" value={mode} onChange={setMode} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'both', label: 'Side by side' }]} />
      </header>
      <section className="sg-intro">
        <h1 className="ui-display">Bright, round and easy to press</h1>
        <p>GuitarZero&apos;s interface takes its cue from playful learning apps: flat, saturated colour that always means the same thing, rounded type, and chunky controls that stand on a solid lip and sink when pressed. Everything here is drawn by the real tokens and components in <code>src/design</code>. <code>DESIGN.md</code> explains how to use them.</p>
        <ol className="sg-principles">
          <li><b>One colour, one meaning.</b> Orange acts, green confirms, red warns, blue selects, gold rewards, purple is the coach.</li>
          <li><b>Press, don&apos;t hover.</b> What can be pressed stands on a lip and goes down when pressed.</li>
          <li><b>Space before boxes.</b> Group with space first; a card only when things truly belong together.</li>
          <li><b>Few type styles.</b> One rounded family. Weight and size make the hierarchy.</li>
          <li><b>Both themes, always.</b> Every colour role has a light and a dark value, and its contrast is tested.</li>
        </ol>
      </section>
      <div className="sg-panes" data-mode={mode}>
        {(mode === 'both' ? (['light', 'dark'] as const) : [mode]).map((scheme) => <Pane key={scheme} scheme={scheme} />)}
      </div>
    </>
  );
}

/** One theme of the whole reference. Colours are read back from the browser, so they show what is really drawn. */
function Pane({ scheme }: { scheme: Scheme }) {
  const pane = useRef<HTMLDivElement>(null);
  const [colors, setColors] = useState<Record<string, string>>({});
  useLayoutEffect(() => {
    const within = pane.current!;
    setColors(Object.fromEntries(ROLES.map((r) => [r, readColor(`--color-${r}`, within)])));
  }, [scheme]);
  const hex = (role: string) => {
    const parsed = colors[role] ? parseColor(colors[role]) : null;
    return parsed ? (parsed[3] < 1 ? colors[role] : toHex(parsed)) : '';
  };
  const ratio = (fg: string, bg: string) => {
    const [a, b] = [parseColor(colors[fg] ?? ''), parseColor(colors[bg] ?? '')];
    return a && b ? `${contrast(a, b).toFixed(1)}:1` : '';
  };

  return (
    <div ref={pane} className="sg-pane" style={{ colorScheme: scheme }}>
      <span className="ui-eyebrow">{scheme === 'light' ? 'Light theme' : 'Dark theme'}</span>

      <Section title="Colour roles" body="Components use these, never the palette. Each one switches with the theme.">
        <h3>Surfaces</h3>
        <div className="sg-swatches">{SURFACES.map((r) => <Swatch key={r} role={r} hex={hex(r)} />)}</div>
        <h3>Text</h3>
        <div className="sg-texts">
          {TEXTS.map((r) => <div key={r}><span style={{ color: `var(--color-${r})` }}>Aa</span><code>--color-{r}</code><small>{hex(r)} · {ratio(r, 'bg')} on bg</small></div>)}
        </div>
        <h3>Tones</h3>
        <div className="sg-tones">
          {TONES.map((t) => (
            <div key={t} className="sg-tone">
              <span className="sg-fill" style={{ background: `var(--color-${t})`, boxShadow: `0 4px 0 var(--color-${t}-lip)`, color: 'var(--color-on-fill)' }}>Aa</span>
              <span className="sg-tint" style={{ background: `var(--color-${t}-tint)`, borderColor: `var(--color-${t}-border)`, color: `var(--color-${t}-text)` }}>Aa</span>
              <div><code>--color-{t}</code><small>{TONE_USE[t]}</small><small>{hex(t)} · ink {ratio('on-fill', t)} · text {ratio(`${t}-text`, `${t}-tint`)}</small></div>
            </div>
          ))}
        </div>
        <h3>Instrument</h3>
        <div className="sg-swatches">{INSTRUMENT.map((r) => <Swatch key={r} role={r} hex={hex(r)} />)}</div>
        <h3>Flame</h3>
        <div className="sg-swatches">{FLAME.map((r) => <Swatch key={r} role={r} hex={hex(r)} />)}</div>
      </Section>

      <Section title="Palette" body="Ramps made in OKLCH, so a step has the same lightness in every hue. 950 is the tint for dark surfaces.">
        <div className="sg-ramps">
          {HUES.map((h) => <div key={h}><code>{h}</code>{STEPS.map((s) => <i key={s} title={`--${h}-${s}`} style={{ background: `var(--${h}-${s})` }} />)}</div>)}
          <div><code>slate</code>{SLATE.map((s) => <i key={s} title={`--slate-${s}`} style={{ background: `var(--slate-${s})` }} />)}</div>
        </div>
      </Section>

      <Section title="Type" body="Nunito, one family. Body text is 16px at 600; headings are 800 and 900.">
        <div className="sg-type">
          <div><code>display</code><span className="ui-display">Play it clean</span></div>
          <div><code>title · h1</code><h1>Learn guitar through songs</h1></div>
          <div><code>heading · h2</code><h2>Wonderwall</h2></div>
          <div><code>subheading · h3</code><h3>Loop the chorus slowly</h3></div>
          <div><code>body · p</code><p>Pick a song, loop the hard bars, and speed up when they are clean. One passage at a time.</p></div>
          <div><code>label</code><span style={{ font: 'var(--type-label)' }}>Start practising</span></div>
          <div><code>caption</code><span className="ui-caption">4 bars · 80 BPM · capo on fret 2</span></div>
          <div><code>micro · eyebrow</code><span className="ui-eyebrow">Next lesson</span></div>
        </div>
      </Section>

      <Section title="Shape, space and depth" body="Radius grows with size. Space is in steps of 4px. The lip is the solid edge under anything you can press.">
        <div className="sg-row">{['xs', 'sm', 'md', 'lg', 'xl', 'pill'].map((r) => <div key={r} className="sg-radius" style={{ borderRadius: `var(--radius-${r})` }}><code>{r}</code></div>)}</div>
        <div className="sg-space">{[1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map((s) => <div key={s}><code>{s}</code><i style={{ width: `var(--space-${s})` }} /><small>{s * 4}px</small></div>)}</div>
        <div className="sg-row">{['sm', 'md', 'lg'].map((l) => <div key={l} className="sg-lip" style={{ boxShadow: `0 var(--lip-${l}) 0 var(--color-border-strong)` }}><code>lip-{l}</code></div>)}</div>
      </Section>

      <Section title="Buttons" body="One primary button per view: the next thing to do. Secondary for the other choices, ghost for leaving.">
        <div className="sg-row">
          <Button icon="play">Start</Button>
          <Button variant="secondary">Choose a song</Button>
          <Button variant="success" icon="check">Clean</Button>
          <Button variant="ghost">Back</Button>
          <Button disabled>Not yet</Button>
        </div>
        <div className="sg-row"><Button size="sm" variant="secondary">Small</Button><Button>Medium</Button><Button size="lg">Get started</Button></div>
        <div className="sg-row">
          <IconButton icon="close" label="Leave" />
          <IconButton icon="metronome" label="Metronome on" pressed />
          <IconButton icon="sound" label="Guide guitar off" />
          <IconButton icon="heart" label="Favourite" pressed fill shape="circle" />
          <IconButton icon="send" label="Send" variant="primary" shape="circle" />
          <IconButton icon="pause" label="Pause" variant="primary" size="lg" />
          <IconButton icon="mic" label="Microphone" disabled />
        </div>
      </Section>

      <Section title="Choices" body="Blue marks what is selected, everywhere.">
        <Choices />
      </Section>

      <Section title="Fields">
        <div className="sg-grid">
          <SearchField aria-label="Search" placeholder="Search songs or artists" />
          <MicPicker />
          <Field aria-label="Message" placeholder="Ask the coach" />
        </div>
      </Section>

      <Section title="Feedback" body="Progress is thick and round. Callouts take the colour of their meaning.">
        <div className="sg-stack">
          <Progress value={0.62} label="Song progress" size="lg" />
          <Progress value={0.8} tone="success" label="Clean laps" />
          <Progress value={0.35} tone="reward" label="Daily goal" />
          <Progress value={0.5} tone="info" size="sm" />
        </div>
        <div className="sg-row">{TONES.map((t) => <Badge key={t} tone={t}>{t}</Badge>)}<Badge>neutral</Badge></div>
        <div className="sg-stack">
          <Callout tone="success" icon="check" title="Your microphone hears you well">Chords and notes come through clearly. Start whenever you like.</Callout>
          <Callout tone="danger" icon="alert" title="A song file has a mistake">songs/my-song.json, bar 4: expected 16 characters.</Callout>
          <Callout tone="coach" icon="info" title="The coach is a demo">Its advice is prepared in advance, not measured.</Callout>
        </div>
        <div className="sg-row">
          <Stars n={2} size={28} label="2 of 3 stars" />
          <Stats className="sg-stats"><Stat tone="reward" label="Laps" value="5" icon="star" /><Stat tone="success" label="Clean" value="4" icon="check" /><Stat tone="info" label="Best speed" value="Full" icon="metronome" /></Stats>
        </div>
      </Section>

      <Section title="Streak flame" body="The streak, drawn flat in layers. It lights on the first day, grows richer at 3, 7 and 15 days in a row, and burns blue from 30. With no streak it is unlit and grey. Until today's goal is met it waits, faded and still; then it brightens and flickers. The ring is today's goal.">
        <div className="sg-flames">
          <span />{TIERS.map(({ tier, label }) => <code key={tier}>{label}</code>)}
          <small>Lit</small>{TIERS.map(({ tier, days }) => <Flame key={tier} tier={tier} lit goal={tier ? 1 : 0.4} size={88}>{days}</Flame>)}
          <small>Waiting</small>{TIERS.map(({ tier, days }) => <Flame key={tier} tier={tier} goal={0.4} size={88}>{days}</Flame>)}
          <small>Small</small>{TIERS.map(({ tier }) => <Flame key={tier} tier={tier} lit size={40} />)}
        </div>
        <Ignite />
      </Section>

      <Section title="Goal moment" body="When a session meets today's goal, once a day and before the results: the ring closes, the old number leaves, and the flame lights up as the mascot cheers. A new tier draws it larger. With less movement it shows at once, lit and still, without confetti. DESIGN.md describes it.">
        <GoalReplay />
      </Section>

      <Section title="Containers" body="A card when things belong together. Tinted cards carry a tone; cards that do one thing are buttons.">
        <div className="sg-grid">
          <Card><h3>Today</h3><p>6 of 10 minutes</p><Progress value={0.6} tone="reward" /></Card>
          <CardButton><h3>Next lesson</h3><span className="ui-caption">Your first chord · 5 min</span></CardButton>
          <Card tone="brand"><span className="ui-eyebrow" style={{ color: 'var(--color-brand-text)' }}>Resume</span><h3>Smoke on the Water</h3></Card>
          <Card tone="success"><h3 style={{ color: 'var(--color-success-text)' }}>Got it!</h3><p>Every string rang.</p></Card>
        </div>
        <Card padding="none" className="ui-list">
          {[['done', 'Listen'], ['done', 'The chords'], ['next', 'Loop the verse'], ['todo', 'Whole song']].map(([state, title], i) => (
            <button key={title} type="button"><StepNode state={state as NodeState}>{i + 1}</StepNode><span style={{ flex: 1 }}><h3 style={{ color: state === 'next' ? 'var(--color-brand-text)' : undefined }}>{title}</h3><span className="ui-caption">Slowly at first</span></span>{state === 'done' && <Stars n={3 - i} label={`${3 - i} of 3 stars`} />}<Icon name="next" size={18} /></button>
          ))}
        </Card>
      </Section>

      <Section title="Small pieces">
        <div className="sg-row"><span className="sg-keys"><Kbd>Space</Kbd> play <Kbd>←</Kbd><Kbd>→</Kbd> move <Kbd>B</Kbd> back a bar</span></div>
        <div className="sg-row"><div className="ui-popover sg-popover"><h3>The score</h3><p>The notes come from the right. Play each one as it reaches the line.</p><div className="sg-row" style={{ justifyContent: 'flex-end' }}><Button variant="ghost" size="sm">Back</Button><Button size="sm">Next</Button></div></div></div>
      </Section>

      <Section title="Mascot" body="GuitarZero itself: the logo, the coach, and a character with moods. Its eyes carry the mood. Small sizes get bigger eyes, large ones a light in each eye. The last row is the coach, in the chat and over a lap.">
        <div className="sg-mascots">{[16, 24, 34, 56, 96].map((size) => <figure key={size}><Mascot size={size} /><figcaption><code>{size}</code></figcaption></figure>)}</div>
        <div className="sg-mascots">{MOODS.map((mood) => <figure key={mood}><Mascot size={96} mood={mood} extras /><figcaption><code>{mood}</code></figcaption></figure>)}</div>
        <div className="sg-mascots">{COACH.map(({ moment, size, mood }) => <figure key={moment}><Mascot size={size} mood={mood} idle={false} /><figcaption>{moment} <code>{size}</code></figcaption></figure>)}</div>
      </Section>

      <Section title="Patterns" body="How the pieces come together on real screens.">
        <Patterns />
      </Section>
    </div>
  );
}

function Section({ title, body, children }: { title: string; body?: string; children: ReactNode }) {
  return <section className="sg-section"><div><h2>{title}</h2>{body && <p className="ui-caption">{body}</p>}</div>{children}</section>;
}

function Swatch({ role, hex }: { role: string; hex: string }) {
  return <div className="sg-swatch"><i style={{ background: `var(--color-${role})` }} /><code>{role}</code><small>{hex}</small></div>;
}

/** Each tier lighting up, as in the goal moment and in the menu after it. */
function Ignite() {
  const [take, setTake] = useState(0);
  return (
    <>
      <div className="sg-row"><h3>Lighting up</h3><Button size="sm" variant="secondary" icon="loop" onClick={() => setTake((n) => n + 1)}>Replay</Button></div>
      <div className="sg-flames">
        <small>Ignite</small>{TIERS.map(({ tier, days }) => <Flame key={`${tier}/${take}`} tier={tier} lit ignite goal={tier ? 1 : 0.4} size={88}>{days}</Flame>)}
      </div>
    </>
  );
}

/** The whole moment, played on demand: it throws confetti and picks a chord. */
function GoalReplay() {
  const [pick, setPick] = useState(0);
  const [take, setTake] = useState(0);
  const play = () => setTake((n) => n + 1);
  return (
    <>
      <div className="sg-row">
        <Segmented label="Day" value={pick} onChange={(i) => { setPick(i); play(); }} options={MOMENTS.map(({ label }, i) => ({ value: i, label }))} />
        <Button icon="play" onClick={play}>Play the moment</Button>
      </div>
      <div className="sg-goal">
        {take ? <GoalPanel key={take} moment={MOMENTS[pick].moment} onContinue={play} /> : <span className="ui-caption">Press Play to see it, with sound.</span>}
      </div>
    </>
  );
}

function Choices() {
  const [level, setLevel] = useState(1);
  const [speed, setSpeed] = useState<'slow' | 'medium' | 'full'>('medium');
  const [mirror, setMirror] = useState(true);
  const [filter, setFilter] = useState('all');
  return (
    <>
      <div className="sg-row">
        <Chip selected={filter === 'all'} onClick={() => setFilter('all')}>All songs</Chip>
        <Chip selected={filter === 'fav'} onClick={() => setFilter('fav')}>Favourites</Chip>
        <Chip disabled>Electric</Chip>
        <Segmented label="Speed" value={speed} onChange={setSpeed} options={[{ value: 'slow', label: 'Slow', hint: '58 BPM' }, { value: 'medium', label: 'Medium', hint: '78 BPM' }, { value: 'full', label: 'Full', hint: '97 BPM' }]} />
      </div>
      <div className="sg-stack" role="radiogroup" aria-label="Level">
        {[['Starting from zero', 'I have never played'], ['A few open chords', 'E minor, A minor, C, G']].map(([title, body], i) => <Option key={title} title={title} body={body} checked={level === i} onSelect={() => setLevel(i)} />)}
      </div>
      <Switch checked={mirror} onChange={setMirror}>Mirror the picture</Switch>
    </>
  );
}

/** A select as a field, with a device that is gone, and as an entry of a menu. */
function MicPicker() {
  const [mic, setMic] = useState('default');
  const [language, setLanguage] = useState('en');
  return (
    <>
      <Select label="Microphone" value={mic} onChange={setMic} options={[{ value: 'default', label: 'The default microphone' }, { value: 'gone', label: 'Not connected', disabled: true }, { value: 'iphone', label: 'iPhone microphone' }, { value: 'usb', label: 'USB audio interface' }]} />
      <Select variant="row" icon="globe" label="Language" value={language} onChange={setLanguage} options={[{ value: 'en', label: 'English', lang: 'en' }, { value: 'it', label: 'Italiano', lang: 'it' }]} />
    </>
  );
}

function Patterns() {
  const [speed, setSpeed] = useState(80);
  const path: NodeState[] = ['done', 'done', 'next', 'todo', 'locked'];
  return (
    <div className="sg-patterns">
      <CardButton padding="lg">
        <div className="sg-row" style={{ gap: 'var(--space-4)', flexWrap: 'nowrap' }}>
          <SongDisc colors={['var(--color-brand)', 'var(--color-brand-lip)']} size={64} />
          <span style={{ flex: 1, minWidth: 0 }}><span className="ui-eyebrow" style={{ color: 'var(--color-brand-text)' }}>Start here</span><h2>Wonderwall</h2><span className="ui-caption">Next: loop the verse</span></span>
          <Stars n={1} size={20} label="1 of 3 stars" />
        </div>
        <Progress value={0.4} />
      </CardButton>

      <Card tone="reward" padding="lg">
        <div className="sg-row" style={{ flexWrap: 'nowrap' }}>
          <Flame tier={3} goal={0.6} size={64}>7</Flame>
          <span style={{ flex: 1 }}><h2>7 days</h2><span className="ui-caption" style={{ color: 'var(--color-text)' }}>4 minutes to today&apos;s goal</span></span>
        </div>
        <Progress value={0.6} tone="reward" size="lg" label="Today" />
      </Card>

      <div className="sg-path" aria-label="Course">
        {path.map((state, i) => <div key={i} style={{ marginLeft: `${[0, 56, 84, 56, 0][i]}px` }}><StepNode state={state} size="lg">{i + 1}</StepNode></div>)}
      </div>

      <Card padding="lg">
        <div className="sg-row" style={{ flexWrap: 'nowrap' }}>
          <IconButton icon="close" label="Leave" />
          <span style={{ flex: 1 }}><h3>Loop the verse</h3><span className="ui-caption">Wonderwall</span></span>
          <Segmented label="Speed" value={speed} onChange={setSpeed} options={[{ value: 60, label: 'Slow' }, { value: 80, label: 'Medium' }, { value: 100, label: 'Full' }]} />
          <IconButton icon="metronome" label="Metronome" pressed />
          <IconButton icon="play" label="Start" variant="primary" fill />
        </div>
        <div className="sg-rate">
          <h2>How was lap 2?</h2>
          <div className="sg-row" style={{ justifyContent: 'center' }}><Button variant="success" size="lg"><Kbd>1</Kbd>Clean</Button><Button variant="secondary" size="lg"><Kbd>2</Kbd>Try again</Button></div>
        </div>
      </Card>
    </div>
  );
}
