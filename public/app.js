import { candidates, choose, formatRuntime, isShorter } from './picker.js';
import { createReel } from './reel.js';
import { createSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const sound = createSound();
const reel = createReel($('reel'), $('strip'), { onTick: sound.tick, onLand: sound.land });
const stillness = matchMedia('(prefers-reduced-motion: reduce)');

const MAX_PRELOAD = 100;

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

function showHeadline(text, detail = '', url = null) {
  $('headline').textContent = text;
  $('detail').textContent = detail;
  $('link').hidden = !url;
  if (url) $('link').href = url;
}

function showNote(text) {
  $('note').textContent = text;
}

async function load() {
  setBusy(true);
  $('main').hidden = true;
  showHeadline('Loading the list');
  try {
    const response = await fetch('/api/films');
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.films?.length) {
      throw new Error(body.error ?? `The app's server had a problem (error ${response.status}).`);
    }
    films = body.films;
    hasMissingDetails = body.incomplete;
  } catch (error) {
    // fetch reports a lost connection as a TypeError, in words meant for developers.
    const offline = error instanceof TypeError;
    showHeadline("The list didn't load", offline ? 'Check your connection, then try again.' : error.message);
    setMainButton('Try again', load);
    setBusy(false);
    return;
  }
  reel.rest(films);
  preloadPosters();
  showHeadline(films.length === 1 ? '1 film on the list' : `${films.length} films on the list`);
  if (hasMissingDetails) showNote("Some covers and runtimes didn't load, so 'Shorter film' may miss a few.");
  setMainButton('Pick a film', spin);
  setBusy(false);
}

// Fetches covers ahead of the first spin, up to a limit so a huge list stays light.
function preloadPosters() {
  for (const film of films.filter(({ poster }) => poster).slice(0, MAX_PRELOAD)) new Image().src = film.poster;
}

async function spin() {
  const shorterOnly = given.size > 0 && $('shorter').checked;
  const options = candidates(films, given, shorterOnly);
  if (options.length === 0) {
    showNote(hasMissingDetails
      ? "No more films known to be under 2 hours, but some runtimes didn't load. Reload the page in a minute to get them."
      : "No films under 2 hours left that you haven't had. Untick 'Shorter film' to keep going.");
    return;
  }

  const winner = choose(options);
  given.add(winner);
  setBusy(true);
  showNote('');
  showHeadline('');
  await reel.spin({
    pool: shorterOnly ? films.filter(isShorter) : films,
    winner,
    still: stillness.matches,
  });

  const detail = [winner.year, formatRuntime(winner.runtime)].filter(Boolean).join(' · ');
  showHeadline(winner.title, detail, winner.url);
  if (given.size < films.length) {
    setMainButton('Reroll', spin);
    $('shorter-option').hidden = false;
  } else {
    showNote("That was the last one. You've been given every film on the list.");
    setMainButton('Start over', startOver);
    $('shorter-option').hidden = true;
  }
  setBusy(false);
}

function startOver() {
  given.clear();
  $('shorter').checked = false;
  spin();
}

function showSound() {
  $('sound').textContent = sound.on ? 'Sound on' : 'Sound off';
}

$('main').addEventListener('click', () => {
  if ($('main').getAttribute('aria-disabled') === 'true') return;
  sound.wake();
  onMainClick();
});
$('shorter').addEventListener('change', () => showNote(''));
$('sound').addEventListener('click', () => {
  sound.toggle();
  showSound();
});

showSound();
load();
