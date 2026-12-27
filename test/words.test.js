import assert from 'node:assert/strict';
import test from 'node:test';
import { formatRuntime, nameList } from '../public/words.js';

test('runtimes read naturally', () => {
  assert.deepEqual([119, 120, 45, null].map(formatRuntime), ['1h 59m', '2h', '45m', 'Runtime unknown']);
});

test('names read as a sentence would list them, and a crowd is cut short', () => {
  const lists = [['Ann'], ['Ann', 'Bo'], ['Ann', 'Bo', 'Cy'], ['Ann', 'Bo', 'Cy', 'Di']];
  assert.deepEqual(lists.map(nameList), ['Ann', 'Ann and Bo', 'Ann, Bo and Cy', 'Ann, Bo and others']);
});

test('a name never splits over two lines', () => {
  assert.equal(nameList(["Peter O'Toole", 'Jean-Luc Godard']), 'Peter O’Toole and Jean‑Luc Godard');
});
