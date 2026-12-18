const test = require('node:test');
const assert = require('node:assert/strict');
const { computeTimeline } = require('./timeline');

function plan(options) {
  return computeTimeline({ total: 20, ...options });
}

function rejected(options) {
  const result = plan(options);
  assert.ok(result.errors.length, JSON.stringify(options));
  assert.deepEqual(result.clips, []);
}

test('invalid totals and unsafe counts are rejected before allocation', () => {
  for (const total of [0, -1, 1.5, 601, NaN, Infinity]) rejected({ mode: 'count', total, count: 1 });
  for (const count of [0, -1, 1.5, 61, 1e15, Infinity, NaN]) rejected({ mode: 'count', count });
});

test('every supported count split has exact coverage and balanced durations', () => {
  for (let total = 1; total <= 600; total++) {
    for (let count = 1; count <= 60; count++) {
      const options = { mode: 'count', total, count };
      if (count > total * 2) {
        rejected(options);
        continue;
      }
      const result = plan(options);
      assert.deepEqual(result.errors, []);
      const ticks = result.clips.map((length) => Math.round(length * 100));
      assert.equal(ticks.length, count);
      assert.ok(Math.min(...ticks) >= 50);
      assert.ok(Math.max(...ticks) - Math.min(...ticks) <= 1);
      assert.equal(ticks.reduce((sum, value) => sum + value, 0), total * 100);
    }
  }
});

test('fixed lengths include an allowed remainder and enforce the cap including that remainder', () => {
  assert.deepEqual(plan({ mode: 'length', length: 4 }).clips, [4, 4, 4, 4, 4]);
  const uneven = plan({ mode: 'length', total: 5, length: 1.5 });
  assert.deepEqual(uneven.clips, [1.5, 1.5, 1.5, 0.5]);
  assert.match(uneven.warnings.join(' '), /last clip is 0.5s/);
  assert.equal(plan({ mode: 'length', total: 30, length: 0.5 }).clips.length, 60);
  rejected({ mode: 'length', total: 61, length: 1.01 });
  for (const length of [0, 0.49, 0.501, 21, 1e-12, NaN, Infinity]) rejected({ mode: 'length', length });
  rejected({ mode: 'length', total: 2, length: 1.51 });
});

test('custom clips validate the actual duration at hundredth-second precision', () => {
  const custom = (customClips) => ({ mode: 'custom', total: 2, customClips });
  const exact = plan(custom([0.57, 1.43]));
  assert.deepEqual(exact.errors, []);
  assert.deepEqual(exact.clips, [0.57, 1.43]);
  assert.match(plan(custom([0.57, 1.42])).warnings.join(' '), /0.01s under/);
  for (const clips of [[], [0.49], [1.001], [NaN], [Infinity], [0.57, 1.44]]) rejected(custom(clips));
  const fromCount = plan({ mode: 'count', count: 3 }).clips;
  assert.deepEqual(plan({ mode: 'custom', customClips: fromCount }).clips, fromCount);
  assert.equal(plan({ mode: 'custom', total: 30, customClips: Array(60).fill(0.5) }).clips.length, 60);
  rejected({ mode: 'custom', total: 31, customClips: Array(61).fill(0.5) });
});
