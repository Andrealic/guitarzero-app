import assert from 'node:assert/strict';
import { test } from 'vitest';
import { initialsOf, profileOf } from '../src/account/profile';
import { en } from '../src/i18n/en';
import { it } from '../src/i18n/it';

test('a Google account gives the name and the first name, never the picture', () => {
  const p = profileOf({ full_name: 'Ada Lovelace', given_name: 'Ada', avatar_url: 'https://lh3.googleusercontent.com/a/x' });
  assert.deepEqual(p, { name: 'Ada Lovelace', firstName: 'Ada' });
});

test('without given_name the first name comes from the full name', () => {
  assert.deepEqual(profileOf({ name: '  Grace Brewster Hopper ' }), { name: 'Grace Brewster Hopper', firstName: 'Grace' });
});

test('an email account, no metadata, or odd values give an empty profile', () => {
  const empty = { name: '', firstName: '' };
  assert.deepEqual(profileOf(undefined), empty);
  assert.deepEqual(profileOf({ email: 'a@b.c', email_verified: true }), empty);
  assert.deepEqual(profileOf({ full_name: 42, given_name: null }), empty);
});

test('initials come from the name, or from the email', () => {
  assert.equal(initialsOf('Ada Lovelace', 'ada@x.org'), 'AL');
  assert.equal(initialsOf('grace brewster hopper', ''), 'GB');
  assert.equal(initialsOf('', 'zoe@x.org'), 'Z');
  assert.equal(initialsOf('', ''), '');
});

test('the greeting has the name only when there is one', () => {
  assert.equal(en.home.hello(9, ''), 'Good morning.');
  assert.equal(en.home.hello(20, 'Ada'), 'Good evening, Ada.');
  assert.equal(it.home.hello(14, 'Ada'), 'Buon pomeriggio, Ada.');
});
