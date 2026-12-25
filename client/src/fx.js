// Tiny synthesised sounds and vibration, no audio files.
let ctx;
export const fx = { on: true };
const TONES = {
  turn: [[660, 0.08], [880, 0.1]],
  chat: [[990, 0.07]],
  error: [[180, 0.16]],
  win: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]],
  boom: [[120, 0.25], [80, 0.35]],
  tick: [[1200, 0.03]],
};
const BUZZ = { turn: 40, chat: 25, error: [60, 40, 60], win: [50, 40, 50, 40, 120], boom: 400 };

// Browsers only allow audio after a touch, so wake it on the first one.
addEventListener('pointerdown', () => {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume();
});

export function play(name) {
  if (!fx.on) return;
  if (BUZZ[name]) navigator.vibrate?.(BUZZ[name]);
  if (!ctx) return;
  let at = ctx.currentTime;
  for (const [freq, len] of TONES[name]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = name === 'boom' || name === 'error' ? 'sawtooth' : 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.14, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + len);
    at += len * 0.8;
  }
}
