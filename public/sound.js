// Sounds are made here rather than loaded, so there are no audio files to license.

const KEY = 'sound';

function remembered() {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true; // storage is blocked in some private windows
  }
}

// A very short burst of noise, like a pawl on a wheel.
function createClick(context) {
  const length = Math.round(context.sampleRate * 0.018);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 6;
  return buffer;
}

export function createSound() {
  let on = remembered();
  let context = null;
  let click = null;

  // Browsers only allow sound after a click, so this runs from one.
  function wake() {
    if (!on) return;
    try {
      context ??= new AudioContext();
      click ??= createClick(context);
      context.resume().catch(() => {});
    } catch {
      context = null; // Some browsers turn sound off entirely. The spin still works.
    }
  }

  function tick() {
    if (!on || !context) return;
    const source = new AudioBufferSourceNode(context, { buffer: click });
    const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 2100, Q: 1.4 });
    source.connect(tone).connect(new GainNode(context, { gain: 0.5 })).connect(context.destination);
    source.start();
  }

  function land() {
    if (!on || !context) return;
    const now = context.currentTime;
    for (const [frequency, delay] of [[196, 0], [293.7, 0.07], [392, 0.14]]) {
      const note = new OscillatorNode(context, { type: 'triangle', frequency });
      const volume = new GainNode(context, { gain: 0 });
      volume.gain.setValueAtTime(0, now + delay);
      volume.gain.linearRampToValueAtTime(0.13, now + delay + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0005, now + delay + 1.3);
      note.connect(volume).connect(context.destination);
      note.start(now + delay);
      note.stop(now + delay + 1.4);
    }
  }

  return {
    wake,
    tick,
    land,
    get on() {
      return on;
    },
    toggle() {
      on = !on;
      try {
        localStorage.setItem(KEY, on ? 'on' : 'off');
      } catch {
        // Not remembered, but it still applies to this visit.
      }
      wake();
    },
  };
}
