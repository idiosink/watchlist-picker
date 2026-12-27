import assert from 'node:assert/strict';
import test from 'node:test';
import { colourFrom } from '../server/colour.js';
import { poster } from './helpers/fakes.js';

const BLACK = [16, 14, 12];
const WHITE = [250, 250, 248];
const CREAM_TYPE = [246, 240, 224];
const DARK_TYPE = [21, 19, 15];

const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
function brightness(colour) {
  const [r, g, b] = colour.map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [light, dark] = [brightness(a), brightness(b)].toSorted((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('takes the colour that stands out, not the black or white around it', () => {
  const { ground, darkType } = colourFrom(poster([0.6, BLACK], [0.25, [200, 40, 30]], [0.15, WHITE]));
  const [r, g, b] = rgb(ground);
  assert.ok(r > 2 * g && r > 2 * b, `${ground} is red`);
  assert.equal(darkType, false);
});

test('a yellow poster gets a light ground with dark type, since dark yellow looks like mud', () => {
  const { ground, darkType } = colourFrom(poster([0.7, [240, 200, 20]], [0.3, BLACK]));
  assert.equal(darkType, true);
  assert.ok(brightness(rgb(ground)) > 0.3, `${ground} is light`);
});

test('a black and white poster has no colour to give', () => {
  assert.equal(colourFrom(poster([0.5, BLACK], [0.3, [128, 128, 128]], [0.2, WHITE])), null);
});

test('type is readable on the ground of any poster', () => {
  for (let hue = 0; hue < 360; hue += 15) {
    const wave = (shift) => Math.round(127.5 + 110 * Math.cos(((hue - shift) * Math.PI) / 180));
    const { ground, darkType } = colourFrom(poster([0.5, [wave(0), wave(120), wave(240)]], [0.5, BLACK]));
    const ratio = contrast(rgb(ground), darkType ? DARK_TYPE : CREAM_TYPE);
    assert.ok(ratio >= 4.5, `hue ${hue}: ${ratio.toFixed(1)} on ${ground}`);
  }
});

test('refuses something that is not a picture', () => {
  assert.throws(() => colourFrom(Buffer.from('<html>busy</html>')));
});
