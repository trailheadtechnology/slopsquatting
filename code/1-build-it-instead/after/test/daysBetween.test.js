import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cases } from '../cases.js';
import { daysBetween } from '../daysBetween.js';

test('the test time zone has a 23 hour day', () => {
  const hours = (new Date('2026-03-09T00:00') - new Date('2026-03-08T00:00')) / 3_600_000;
  assert.equal(hours, 23);
});

for (const [name, from, to, expected] of cases) {
  test(name, () => {
    assert.equal(daysBetween(new Date(from), new Date(to)), expected);
  });
}
