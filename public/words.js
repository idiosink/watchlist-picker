// How runtimes and names are written.

export function formatRuntime(minutes) {
  if (minutes === null) return 'Runtime unknown';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours}h`, rest && `${rest}m`].filter(Boolean).join(' ');
}

// Keeps a name on one line, and gives O'Toole a proper apostrophe.
const whole = (name) => name.replaceAll(' ', ' ').replaceAll('-', '‑').replaceAll("'", '’');

// "A", "A and B", "A, B and C", then "A, B and others".
export function nameList(names) {
  const shown = names.length > 3 ? [...names.slice(0, 2).map(whole), 'others'] : names.map(whole);
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown.join('');
}
