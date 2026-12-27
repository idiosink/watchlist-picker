// Timing shared by the reel and the reveal.

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const mix = (from, to, share) => from + (to - from) * share;
export const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export function animate(ms, draw) {
  return new Promise((resolve) => {
    const start = performance.now();
    function frame(now) {
      const t = clamp((now - start) / ms, 0, 1);
      draw(t);
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

// Something heavy given a push and left to roll to a stop: how far it has gone,
// and how fast it is going each second, at any moment `t` from 0 to 1. `push` is
// the share of the time spent getting up to speed, and a higher `drag` slows it
// sooner.
const STEPS = 600;
export function roll({ distance, ms, push, drag }) {
  const pace = (t) => Math.min(1, t / push) ** 1.5 * (1 - t) ** drag;
  const covered = [0];
  for (let step = 1; step <= STEPS; step += 1) covered.push(covered.at(-1) + pace(step / STEPS));
  const whole = covered.at(-1);
  return {
    gone(t) {
      const step = Math.min(STEPS - 1, Math.floor(t * STEPS));
      return (mix(covered[step], covered[step + 1], t * STEPS - step) / whole) * distance;
    },
    speed: (t) => (pace(t) * STEPS * distance) / whole / (ms / 1000),
  };
}
