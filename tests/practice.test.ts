import assert from 'node:assert/strict';
import { test } from 'vitest';
import { stageLayers } from '../src/practice/layers';

// User test #14: between laps the rating covered the stage for the whole count-in.
test('the count-in between laps shows the count and leaves the stage in view', () => {
  const between = stageLayers('playing', 'countIn', 0);
  assert.deepEqual(between, { countingIn: true, asking: true, question: 'bar' });
});

test('the first count-in has nothing to rate', () => {
  assert.deepEqual(stageLayers('playing', 'countIn', null), { countingIn: true, asking: false, question: null });
});

test('a stopped lap asks over the stage; playing asks nothing', () => {
  assert.deepEqual(stageLayers('rate', 'play', 2), { countingIn: false, asking: true, question: 'cover' });
  assert.deepEqual(stageLayers('playing', 'play', null), { countingIn: false, asking: false, question: null });
});
