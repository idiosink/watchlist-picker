import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReel, candidates, formatRuntime, isShorter } from '../public/picker.js';

const film = (title, runtime) => ({ title, runtime });
const short = film('Short', 119);
const exactly = film('Exactly two hours', 120);
const long = film('Long', 170);
const unknown = film('Unknown', null);
const all = [short, exactly, long, unknown];

test('shorter means under 120 minutes, and an unknown runtime never counts', () => {
  assert.deepEqual(all.filter(isShorter), [short]);
});

test('a film already given is never offered again', () => {
  assert.deepEqual(candidates(all, new Set([short, long]), false), [exactly, unknown]);
  assert.deepEqual(candidates(all, new Set([short]), true), []);
});

test('the reel keeps what is on screen, stops on the winner, and never shows a film twice in a row', () => {
  for (let run = 0; run < 200; run += 1) {
    const reel = buildReel({ lead: [long, short], pool: all, winner: exactly, stopAt: 30, length: 38 });
    assert.equal(reel.length, 38);
    assert.deepEqual(reel.slice(0, 2), [long, short]);
    assert.equal(reel[30], exactly);
    reel.slice(1).forEach((item, index) => assert.notEqual(item, reel[index], `repeat at ${index}`));
  }
});

test('on a longer list, the winner shows up once near where the reel stops', () => {
  const pool = Array.from({ length: 24 }, (_, index) => film(`Film ${index}`, 100));
  for (let run = 0; run < 200; run += 1) {
    const reel = buildReel({ lead: pool.slice(0, 15), pool, winner: pool[3], stopAt: 53, length: 61 });
    assert.equal(reel.slice(46).filter((item) => item === pool[3]).length, 1);
    for (let at = 15; at < 61; at += 1) assert.ok(!reel.slice(at - 7, at).includes(reel[at]), `repeat at ${at}`);
  }
});

test('the reel still fills when there is only one film to show', () => {
  assert.deepEqual(buildReel({ lead: [], pool: [short], winner: short, stopAt: 3, length: 5 }), Array(5).fill(short));
});

test('runtimes read naturally', () => {
  assert.deepEqual([119, 120, 45, null].map(formatRuntime), ['1h 59m', '2h', '45m', 'Runtime unknown']);
});
