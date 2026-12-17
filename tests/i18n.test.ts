import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { test } from 'vitest';
import { DEMO_TEXT } from '../src/coach/demoText';
import { TEXTS } from '../src/i18n';
import { LANGUAGE_IDS, pickLanguage } from '../src/i18n/language';
import { parseSong } from '../src/music/parseSong';
import { STOPS } from '../src/practice/PracticeTour';
import { SYMBOLS } from '../src/ui/symbols';

/** Keys and list lengths of a dictionary. The type check covers missing keys, not shorter lists or empty texts. */
function shape(value: unknown, path = ''): string[] {
  if (typeof value === 'string') return [value.trim() ? path : `${path} is empty`];
  if (typeof value === 'function' || value instanceof RegExp) return [path];
  return Object.entries(value as object).flatMap(([key, v]) => shape(v, `${path}/${key}`)).sort();
}

test('the browser language decides, with English for the others', () => {
  assert.equal(pickLanguage(['it-IT', 'en-US']), 'it');
  assert.equal(pickLanguage(['IT']), 'it');
  assert.equal(pickLanguage(['de-DE', 'it', 'en']), 'it');
  assert.equal(pickLanguage(['en-GB', 'it']), 'en');
  assert.equal(pickLanguage(['ja']), 'en');
  assert.equal(pickLanguage([]), 'en');
});

test('every language has the same texts', () => {
  for (const id of LANGUAGE_IDS) {
    assert.deepEqual(shape(TEXTS[id]), shape(TEXTS.en), id);
    assert.deepEqual(shape(DEMO_TEXT[id]), shape(DEMO_TEXT.en), id);
  }
});

test('every suggested question gets an answer from the demo coach', () => {
  for (const id of LANGUAGE_IDS) for (const s of DEMO_TEXT[id].suggestions) assert.ok(DEMO_TEXT[id].answers.some((a) => a.match.test(s)), s);
});

test('every explained sign has a drawing', () => {
  assert.deepEqual(SYMBOLS.map((s) => s.id).sort(), Object.keys(TEXTS.en.symbols).sort());
});

test('every stop of the tour has its words and a place on the practice screen', () => {
  assert.deepEqual([...STOPS].sort(), Object.keys(TEXTS.en.tour.stops).sort());
  const screen = readFileSync('src/practice/PracticeScreen.tsx', 'utf8');
  for (const id of STOPS) if (id !== 'hello') assert.ok(screen.includes(`data-tour="${id}"`), id);
});

test('song texts: one for all languages, or one each', () => {
  const song = (title: unknown) => parseSong({
    id: 'x', title, artist: 'Nobody', summary: 'One bar', level: 'Easy', view: 'chords', bpm: 90,
    arrangements: [{ id: 'main', label: 'Main' }], sections: [{ id: 'a', name: 'A', bars: { main: [{ pulse: 'Em' }] } }],
    steps: [{ id: 'loop', kind: 'loop', title: 'Loop', subtitle: 'One bar', arrangement: 'main' }],
    hardSpots: [{ bar: 1, string: 'G', label: 'a', cause: 'b', fix: 'c' }],
  }, 'songs/x.json').title;
  assert.deepEqual(song('Ciao'), { en: 'Ciao', it: 'Ciao' });
  assert.deepEqual(song({ en: 'Hello', it: 'Ciao' }), { en: 'Hello', it: 'Ciao' });
  assert.deepEqual(song({ en: 'Hello' }), { en: 'Hello', it: 'Hello' });
  assert.throws(() => song({ it: 'Ciao' }), /songs\/x.json, title, en: expected some text/);
  assert.throws(() => song({ en: 'Hello', xx: '?' }), /title: unknown language "xx". Use: en, it/);
});

test('the songs in the repository are translated', () => {
  const visit = (v: unknown, path: string): void => {
    if (!v || typeof v !== 'object') return;
    if ('en' in v) return assert.deepEqual(Object.keys(v).sort(), [...LANGUAGE_IDS].sort(), path);
    for (const [key, child] of Object.entries(v)) visit(child, `${path}/${key}`);
  };
  for (const file of readdirSync('songs')) visit(JSON.parse(readFileSync(`songs/${file}`, 'utf8')), file);
});

const SPOKEN_PROPS = ['label', 'title', 'body', 'aria-label', 'placeholder', 'alt'];
const SAME_EVERYWHERE = /^(GuitarZero|BPM|Hz)$/;

/** Words written straight into a component, as text, in a condition or in a spoken attribute. */
function loose(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const report = (text: string) => { for (const word of text.match(/\p{L}{2,}/gu) ?? []) if (!SAME_EVERYWHERE.test(word)) found.push(`${file}: ${text.trim()}`); };
  const value = (n: ts.Node | undefined): void => {
    if (!n) return;
    if (ts.isStringLiteralLike(n)) report(n.text);
    else if (ts.isTemplateExpression(n)) { report(n.head.text); n.templateSpans.forEach((s) => { value(s.expression); report(s.literal.text); }); }
    else if (ts.isConditionalExpression(n)) { value(n.whenTrue); value(n.whenFalse); }
    else if (ts.isParenthesizedExpression(n)) value(n.expression);
    else if (ts.isBinaryExpression(n) && ['&&', '||', '??', '+'].includes(n.operatorToken.getText())) { value(n.left); value(n.right); }
  };
  const visit = (n: ts.Node): void => {
    if (ts.isJsxText(n)) report(n.text);
    else if (ts.isJsxExpression(n) && !ts.isJsxAttribute(n.parent)) value(n.expression);
    else if (ts.isJsxAttribute(n) && SPOKEN_PROPS.includes(n.name.getText())) value(n.initializer && ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer);
    ts.forEachChild(n, visit);
  };
  visit(source);
  return found;
}

test('components take their words from the language files', () => {
  // symbols.tsx draws chord names and string letters, the same in every language.
  const files = ['src', 'src/ui', 'src/screens', 'src/practice'].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith('.tsx') && f !== 'symbols.tsx').map((f) => `${dir}/${f}`));
  assert.ok(files.length > 20);
  assert.deepEqual(files.flatMap(loose), []);
});
