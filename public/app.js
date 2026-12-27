import { posterAddress } from './cover.js';
import { pause } from './motion.js';
import { candidates, choose, isShorter } from './picker.js';
import { createReel, stripPosterSize } from './reel.js';
import { createReveal } from './reveal.js';
import { formatRuntime } from './words.js';

const $ = (id) => document.getElementById(id);
const screen = $('screen');
const reel = createReel($('strip'));
const reveal = createReveal(screen, $('foot'));
const stillness = matchMedia('(prefers-reduced-motion: reduce)');

const MAX_PRELOAD = 100;
const HOLD_MS = 420; // on the pick in black and white, before the colour comes

let films = [];
let hasMissingDetails = false;
const given = new Set();

// The main button does one of four jobs, depending on where the visitor is.
let onMainClick = null;
function setMainButton(label, action) {
  $('main').textContent = label;
  $('main').hidden = false;
  onMainClick = action;
}

function setBusy(busy) {
  // Kept focusable while busy, so a keyboard user doesn't lose their place.
  $('main').setAttribute('aria-disabled', String(busy));
  $('shorter').disabled = busy;
}

function showHeadline(text, detail = '') {
  $('headline').textContent = text;
  $('detail').textContent = detail;
}

function showNote(text) {
  $('note').textContent = text;
  reveal.fit(); // on a phone, the note and the title share the space
}

async function load() {
  setBusy(true);
  $('main').hidden = true;
  showHeadline('Loading the list');
  try {
    const response = await fetch('/api/films');
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.films?.length) {
      throw new Error(body.error ?? `The app’s server had a problem (error ${response.status}).`);
    }
    films = body.films;
    hasMissingDetails = body.incomplete;
  } catch (error) {
    // fetch reports a lost connection as a TypeError, in words meant for developers.
    const offline = error instanceof TypeError;
    showHeadline('The list didn’t load', offline ? 'Check your connection, then try again.' : error.message);
    setMainButton('Try again', load);
    setBusy(false);
    return;
  }
  showHeadline('');
  reel.rest(films);
  preloadPosters();
  $('count').textContent = films.length === 1 ? '1 film' : `${films.length} films`;
  if (hasMissingDetails) showNote('Some posters and runtimes didn’t load, so ‘Shorter film’ may miss a few.');
  setMainButton('Pick a film', spin);
  $('shorter-option').hidden = false;
  screen.dataset.state = 'rest';
  setBusy(false);
}

// Fetches posters ahead of the first spin, up to a limit so a huge list stays light.
function preloadPosters() {
  for (const film of films.filter(({ poster }) => poster).slice(0, MAX_PRELOAD)) {
    new Image().src = posterAddress(film, stripPosterSize());
  }
}

async function spin() {
  const shorterOnly = $('shorter').checked;
  const options = candidates(films, given, shorterOnly);
  if (options.length === 0) {
    showNote(hasMissingDetails
      ? 'No more films known to be under 2 hours, but some runtimes didn’t load. Reload the page in a minute to get them.'
      : 'No films under 2 hours left that you haven’t had. Untick ‘Shorter film’ to keep going.');
    return;
  }

  const winner = choose(options);
  const still = stillness.matches;
  given.add(winner);
  setBusy(true);
  screen.dataset.state = 'spin';
  $('spoken').textContent = '';
  await reveal.hide(still);
  $('count').textContent = '';
  showNote('');

  const ready = reveal.prepare(winner);
  await reel.spin({ pool: shorterOnly ? films.filter(isShorter) : films, winner, still });
  await Promise.all([ready, still || pause(HOLD_MS)]);
  await reveal.show(still);

  if (given.size < films.length) {
    setMainButton('Reroll', spin);
  } else {
    showNote('That was the last one. You’ve been given every film on the list.');
    setMainButton('Start over', startOver);
    $('shorter-option').hidden = true;
  }
  $('spoken').textContent = [winner.title, winner.year, formatRuntime(winner.runtime)].filter(Boolean).join(', ');
  screen.dataset.state = 'landed';
  setBusy(false);
}

function startOver() {
  given.clear();
  $('shorter').checked = false;
  $('shorter-option').hidden = false;
  spin();
}

// Film grain: a square of random specks, repeated.
function drawGrain() {
  const canvas = document.createElement('canvas');
  const paint = canvas.getContext('2d');
  canvas.width = 256;
  canvas.height = 256;
  const specks = paint.createImageData(256, 256);
  for (let at = 0; at < specks.data.length; at += 4) {
    specks.data.fill(Math.random() < 0.5 ? 0 : 255, at, at + 3);
    specks.data[at + 3] = Math.random() ** 2 * 46;
  }
  paint.putImageData(specks, 0, 0);
  document.querySelector('.grain').style.backgroundImage = `url(${canvas.toDataURL()})`;
}

$('main').addEventListener('click', () => {
  if ($('main').getAttribute('aria-disabled') !== 'true') onMainClick();
});
$('shorter').addEventListener('change', () => showNote(''));
new ResizeObserver(reveal.fit).observe(screen);
document.fonts.ready.then(reveal.fit);

drawGrain();
load();
