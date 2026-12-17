import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isShortRun } from '../src/listings/short-runs.ts';

test('a sharp drop in results is a short run', () => {
  assert.equal(isShortRun(92, 522), true);
  assert.equal(isShortRun(33, 268), true);
});

test('normal ups and downs are not', () => {
  assert.equal(isShortRun(500, 522), false);
  assert.equal(isShortRun(261, 522), false);
  assert.equal(isShortRun(0, 10), false, 'too few tracked to judge');
});
