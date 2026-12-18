import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const page = readFileSync('public/privacy.html', 'utf8');

/** One language part of the page: the article with that lang. */
function part(lang: string): string {
  const found = page.match(new RegExp(`<article[^>]*\\blang="${lang}"[^>]*>([\\s\\S]*?)</article>`));
  assert.ok(found, `no part with lang="${lang}"`);
  return found[1];
}

/** The controller and the address to write to, in both languages. */
const CONTACT = ['GuitarZero', 'mailto:infoguitarzero@gmail.com'];

test('the privacy page works without JavaScript', () => {
  assert.doesNotMatch(page, /<script/i);
  assert.doesNotMatch(page, /\son[a-z]+\s*=/i);
});

test('the privacy page has an English and an Italian part', () => {
  assert.match(part('en'), /<h1>Privacy policy<\/h1>/);
  assert.match(part('it'), /<h1>Informativa sulla privacy<\/h1>/);
  assert.match(page, /href="#it"/);
  assert.match(page, /href="#en"/);
});

test('the privacy page names the controller and its address in both languages, with no placeholder left', () => {
  for (const lang of ['en', 'it']) {
    const text = part(lang);
    for (const w of CONTACT) assert.ok(text.includes(w), `${lang}: ${w}`);
    assert.doesNotMatch(text, /<mark>\[/, `${lang}: placeholder left`);
  }
});

test('the privacy page names the region and asks consent for sharing sessions and sound', () => {
  for (const [lang, words] of Object.entries({ en: ['Ireland', 'art. 6(1)(a)', 'Save my sessions and their sound', 'within one month', 'OpenAI', '90 seconds', 'art. 6(1)(b)'], it: ['Irlanda', 'lett. a', 'Salva le mie sessioni e il loro suono', 'entro un mese', 'OpenAI', '90 secondi', 'lett. b'] })) {
    const text = part(lang);
    for (const w of words) assert.ok(text.includes(w), `${lang}: ${w}`);
  }
});

test('the privacy page states the retention, the delete button and the authority', () => {
  for (const [lang, words] of Object.entries({ en: ['24 months', '"Delete account"'], it: ['24 mesi', '"Elimina account"'] })) {
    const text = part(lang);
    for (const w of [...words, 'Garante per la protezione dei dati personali']) assert.ok(text.includes(w), `${lang}: ${w}`);
  }
});

test('the policy version the app asks to accept is the date of the page', async () => {
  const { POLICY_VERSION } = await import('../src/state/policy');
  const [year, month, day] = POLICY_VERSION.split('-').map(Number);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  assert.ok(part('en').includes(`Effective date: ${day} ${months[month - 1]} ${year}`), 'raise POLICY_VERSION when the policy changes');
});
