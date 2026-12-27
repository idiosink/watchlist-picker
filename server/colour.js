import jpeg from 'jpeg-js';

// Works out the colour of the screen a poster is shown on: the poster's own
// strongest colour, muted like printed ink, and always readable under type.

const ACROSS = 24; // the poster is read as a 24 by 36 grid of squares
const DOWN = 36;
const GROUPS = 6; // of alike squares
const ROUNDS = 14; // enough for the groups to settle
const SPECK = 0.015; // a group smaller than this share of the poster is ignored
const GREY = 0.09; // less spread than this between a colour's channels counts as grey
const YELLOWS = [38, 78]; // hues, in degrees
const CREAM_TYPE = [241, 232, 212]; // --cream in public/style.css
const READABLE = 4.67; // contrast between type and ground; 4.5 is the accepted minimum

function readSquares(bytes) {
  const { width, height, data } = jpeg.decode(bytes, { useTArray: true, maxResolutionInMP: 1, maxMemoryUsageInMB: 32 });
  const totals = Array.from({ length: ACROSS * DOWN }, () => [0, 0, 0, 0]);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const total = totals[Math.floor((y * DOWN) / height) * ACROSS + Math.floor((x * ACROSS) / width)];
      const at = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) total[channel] += data[at + channel];
      total[3] += 1;
    }
  }
  return totals.filter((total) => total[3]).map(([r, g, b, count]) => [r / count, g / count, b / count]);
}

const best = (items, score) => items.toSorted((a, b) => score(b) - score(a))[0];

function average(colours) {
  return [0, 1, 2].map((channel) => colours.reduce((sum, colour) => sum + colour[channel], 0) / colours.length);
}

const difference = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

function nearest(centres, square) {
  let closest = 0;
  for (let at = 1; at < centres.length; at += 1) {
    if (difference(centres[at], square) < difference(centres[closest], square)) closest = at;
  }
  return closest;
}

// Starts each group from the colour least like the ones before it, so a small
// bright patch gets a group of its own.
function firstCentres(squares) {
  const centres = [average(squares)];
  while (centres.length < GROUPS) {
    const apart = squares.map((square) => difference(square, centres[nearest(centres, square)]));
    centres.push(squares[apart.indexOf(Math.max(...apart))]);
  }
  return centres;
}

// Sorts the squares into a few groups of alike colours (k-means), and gives each
// group's average colour and its share of the poster.
function groupColours(squares) {
  let centres = firstCentres(squares);
  let groups;
  for (let round = 0; round < ROUNDS; round += 1) {
    groups = centres.map(() => []);
    for (const square of squares) groups[nearest(centres, square)].push(square);
    centres = centres.map((centre, group) => (groups[group].length ? average(groups[group]) : centre));
  }
  return centres
    .map((colour, group) => ({ colour, share: groups[group].length / squares.length }))
    .filter(({ share }) => share > SPECK);
}

function toHsl([red, green, blue]) {
  const [r, g, b] = [red / 255, green / 255, blue / 255];
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const spread = high - low;
  const lightness = (high + low) / 2;
  if (!spread) return { hue: 0, saturation: 0, lightness, spread };
  let hue = (r - g) / spread + 4;
  if (high === r) hue = ((g - b) / spread + 6) % 6;
  else if (high === g) hue = (b - r) / spread + 2;
  return { hue: hue * 60, saturation: spread / (1 - Math.abs(2 * lightness - 1)), lightness, spread };
}

function fromHsl(hue, saturation, lightness) {
  const reach = saturation * Math.min(lightness, 1 - lightness);
  return [0, 8, 4].map((offset) => {
    const k = (offset + hue / 30) % 12;
    return Math.round(255 * (lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
}

// How bright a colour looks, by the web's accessibility formula.
function brightness(colour) {
  const [r, g, b] = colour.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const toHex = (colour) => `#${colour.map((value) => value.toString(16).padStart(2, '0')).join('')}`;

// From a poster's JPEG bytes: the ground colour, and whether type on it should be
// dark. Null for a poster with no colour in it.
export function colourFrom(bytes) {
  const groups = groupColours(readSquares(bytes)).map((group) => ({ ...group, ...toHsl(group.colour) }));
  // The colour there is most of, and the one that catches the eye; the more
  // colourful of the two wins, so a red title beats the white paper around it.
  const main = best(groups, ({ share, saturation }) => share * (0.35 + saturation));
  const bright = best(groups, ({ share, saturation, lightness }) => saturation * (1 - Math.abs(lightness - 0.52) * 1.5) * Math.sqrt(share));
  const chosen = main.spread > bright.spread ? main : bright;
  if (chosen.spread < GREY) return null;

  const { hue } = chosen;
  const saturation = Math.min(0.68, Math.max(0.36, chosen.saturation * 0.95));
  if (hue > YELLOWS[0] && hue < YELLOWS[1]) return { ground: toHex(fromHsl(hue, saturation, 0.6)), darkType: true };

  let lightness = 0.46;
  let ground;
  do {
    ground = fromHsl(hue, saturation, lightness);
    lightness -= 0.01;
  } while ((brightness(CREAM_TYPE) + 0.05) / (brightness(ground) + 0.05) < READABLE);
  return { ground: toHex(ground), darkType: false };
}
