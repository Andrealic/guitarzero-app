import assert from 'node:assert/strict';
import { test } from 'vitest';
import { initialsOf, profileOf } from '../src/account/profile';
import { en } from '../src/i18n/en';
import { it } from '../src/i18n/it';

test('a Google account gives the name, the first name and the picture', () => {
  const p = profileOf({ full_name: 'Ada Lovelace', given_name: 'Ada', avatar_url: 'https://lh3.googleusercontent.com/a/x', picture: 'https://other' });
  assert.deepEqual(p, { name: 'Ada Lovelace', firstName: 'Ada', avatar: 'https://lh3.googleusercontent.com/a/x' });
});

test('without given_name the first name comes from the full name, and picture stands in for avatar_url', () => {
  assert.deepEqual(profileOf({ name: '  Grace Brewster Hopper ', picture: 'https://p' }), { name: 'Grace Brewster Hopper', firstName: 'Grace', avatar: 'https://p' });
});

test('an email account, no metadata, or odd values give an empty profile', () => {
  const empty = { name: '', firstName: '', avatar: '' };
  assert.deepEqual(profileOf(undefined), empty);
  assert.deepEqual(profileOf({ email: 'a@b.c', email_verified: true }), empty);
  assert.deepEqual(profileOf({ full_name: 42, avatar_url: 'http://insecure', picture: 'javascript:alert(1)' }), empty);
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
