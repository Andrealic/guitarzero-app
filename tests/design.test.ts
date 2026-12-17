import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'vitest';
import { contrast, parseColor, type Rgba } from '../src/design/contrast';
import { PICK_PATH } from '../src/ui/mascotShape';

type Scheme = 'light' | 'dark';

const css = readFileSync('src/design/tokens.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const declared = Object.fromEntries([...css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

/** The two halves of light-dark(a, b), split at the comma outside any brackets. */
function halves(inner: string): [string, string] {
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '(') depth++;
    else if (inner[i] === ')') depth--;
    else if (inner[i] === ',' && depth === 0) return [inner.slice(0, i).trim(), inner.slice(i + 1).trim()];
  }
  throw new Error(`light-dark() without two values: ${inner}`);
}

/** The colour a token comes to in one theme, following var() and light-dark(). */
function resolve(name: string, scheme: Scheme, seen: string[] = []): string {
  assert.ok(!seen.includes(name), `${[...seen, name].join(' → ')} goes round in a circle`);
  const value = declared[name];
  assert.ok(value, `${name} is not declared in tokens.css`);
  const picked = value.startsWith('light-dark(') ? halves(value.slice('light-dark('.length, -1))[scheme === 'light' ? 0 : 1] : value;
  const reference = /^var\((--[\w-]+)\)$/.exec(picked);
  return reference ? resolve(reference[1], scheme, [...seen, name]) : picked;
}

function color(name: string, scheme: Scheme): Rgba {
  const parsed = parseColor(resolve(name, scheme));
  assert.ok(parsed, `${name} in the ${scheme} theme is not a colour: ${resolve(name, scheme)}`);
  return parsed;
}

const SURFACES = ['bg', 'bg-subtle', 'surface', 'surface-raised', 'surface-hover', 'surface-sunken'];
const TONES = ['brand', 'success', 'danger', 'info', 'reward', 'coach'];

/** [text, background, least contrast]. 4.5 for text, 3 for what only needs to be seen. */
const PAIRS: [string, string, number][] = [
  ...SURFACES.flatMap((bg) => [['text-strong', bg, 7], ['text', bg, 7], ['text-muted', bg, 4.5]] as [string, string, number][]),
  ...TONES.flatMap((tone) => [
    ['on-fill', tone, 4.5],
    [`${tone}-text`, 'bg', 4.5],
    [`${tone}-text`, 'surface', 4.5],
    [`${tone}-text`, `${tone}-tint`, 4.5],
    ['text', `${tone}-tint`, 4.5],
    ['text-muted', `${tone}-tint`, 4.5],
    ['text-strong', `${tone}-tint`, 7],
  ] as [string, string, number][]),
  // Neutral badges, and the days of the week
  ['text-muted', 'track', 4.5],
  ['text', 'track', 7],
  ['focus', 'bg', 3],
  ['focus', 'surface', 3],
  // The day number on the streak flame. Only the edge of a second digit reaches the shade, and the number is large and bold.
  ...['flame', 'flame-inner', 'flame-core', 'flame-blue', 'flame-blue-inner', 'flame-blue-core'].map((bg) => ['on-fill', bg, 4.5] as [string, string, number]),
  ['on-fill', 'flame-shade', 3],
  ['on-fill', 'flame-blue-shade', 3],
  ['text-strong', 'flame-off', 4.5],
  ['text-strong', 'flame-off-inner', 4.5],
];

test('every colour role is a colour in both themes', () => {
  for (const name of Object.keys(declared).filter((n) => n.startsWith('--color-'))) {
    for (const scheme of ['light', 'dark'] as const) color(name, scheme);
  }
});

test('text stands out from what it sits on, in both themes', () => {
  const weak = PAIRS.flatMap(([fg, bg, least]) => (['light', 'dark'] as const).flatMap((scheme) => {
    const ratio = contrast(color(`--color-${fg}`, scheme), color(`--color-${bg}`, scheme));
    return ratio < least ? [`${scheme}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${least}`] : [];
  }));
  assert.deepEqual(weak, []);
});

test('the colour roles do not mix the palette into components', () => {
  // Raw palette steps belong in tokens.css. Elsewhere they would skip the theme.
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(css|tsx?)$/.test(f) && !f.endsWith('tokens.css')).map((f) => `src/${f}`);
  const raw = files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/var\(--(?:orange|gold|green|blue|purple|red|slate)-\d+\)/g)].map((m) => `${f}: ${m[0]}`));
  assert.deepEqual(raw, []);
});

test('every var() names a custom property that exists', () => {
  const files = ['src', 'styleguide'].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(css|tsx?|html)$/.test(f)).map((f) => `${dir}/${f}`));
  const sources = files.map((f) => [f, readFileSync(f, 'utf8')] as const);
  // Declared in a stylesheet, or set from code: style={{ '--at': … }} or setProperty('--at', …).
  const names = new Set(sources.flatMap(([, text]) => [...text.matchAll(/(--[\w-]+)\s*:/g), ...text.matchAll(/['"`](--[\w-]+)['"`]/g)].map((m) => m[1])));
  // A name that ends in a dash is finished in code, as in `var(--color-${tone})`.
  const missing = sources.flatMap(([f, text]) => [...text.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]).filter((n) => !n.endsWith('-') && !names.has(n)).map((n) => `${f}: ${n}`));
  assert.deepEqual([...new Set(missing)], []);
});

test('the interface takes its colours from the tokens', () => {
  // Song artwork brings its own colours from the song files. Everything drawn by the app uses a colour role.
  const files = ['src/App.tsx', ...['src/ui', 'src/screens', 'src/practice', 'src/design'].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((f) => `${dir}/${f}`))]
    .filter((f) => /\.(css|tsx?)$/.test(f) && f !== 'src/design/tokens.css');
  const written = files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(\s*[\d.]/gi)].map((m) => `${f}: ${m[0]}`));
  assert.deepEqual(written, []);
});

test('the favicons draw the mascot, in the brand colours', () => {
  // A favicon cannot read the tokens, so it writes their colours out: they must stay the same.
  for (const file of ['index.html', 'styleguide/index.html']) {
    const href = /<link rel="icon" href="data:image\/svg\+xml,([^"]+)"/.exec(readFileSync(file, 'utf8'))?.[1];
    assert.ok(href, `${file} has no drawn favicon`);
    const svg = decodeURIComponent(href).toLowerCase();
    assert.ok(svg.includes(PICK_PATH.toLowerCase()), `${file}: the favicon is not the mascot's pick`);
    for (const role of ['brand', 'on-fill']) assert.ok(svg.includes(resolve(`--color-${role}`, 'light').toLowerCase()), `${file}: the favicon has no --color-${role}`);
  }
});
