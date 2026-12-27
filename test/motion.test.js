import assert from 'node:assert/strict';
import test from 'node:test';
import { roll } from '../public/motion.js';
import { SPIN } from '../public/reel.js';

const spin = roll(SPIN);
const moments = Array.from({ length: 1001 }, (_, at) => at / 1000);

test('the reel starts still, only moves forward, and stops exactly on the pick', () => {
  assert.equal(spin.gone(0), 0);
  assert.ok(Math.abs(spin.gone(1) - SPIN.distance) < 1e-9);
  moments.slice(1).forEach((t, at) => assert.ok(spin.gone(t) >= spin.gone(moments[at])));
  assert.equal(spin.speed(0), 0);
  assert.equal(spin.speed(1), 0);
});

// Sam found 9 posters a second dizzying, and chose about 4.
test('the reel never goes faster than is comfortable to watch', () => {
  const fastest = Math.max(...moments.map(spin.speed));
  assert.ok(fastest > 3 && fastest < 4.5, `${fastest.toFixed(1)} posters a second`);
});
