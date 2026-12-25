// Neon Storm: fast reflex co-op. Smash your colour, dodge viruses, hit duo orbs together.
const pick = (n) => Math.floor(Math.random() * n);

function spawn(p, s, now) {
  const free = [...Array(p.n * p.n).keys()].filter((c) => !s.targets.some((t) => t.cell === c));
  if (!free.length) return;
  const roll = Math.random();
  const kind = roll < p.virus ? 'virus' : roll < p.virus + 0.12 ? 'duo' : `p${pick(2)}`;
  const life = kind === 'duo' ? p.life * 1.6 : p.life;
  s.targets.push({ id: ++s.count, cell: free[pick(free.length)], kind, taps: [], total: life, expires: now + life });
}

export default {
  id: 'neon',
  name: 'Neon Storm',
  generate(level) {
    return {
      n: level <= 30 ? 4 : 5, goal: 15 + Math.floor(level / 3), lives: level <= 30 ? 7 : level <= 70 ? 5 : 4,
      life: Math.max(1700, 3600 - level * 20), gap: Math.max(520, 1100 - level * 6), virus: 0.12 + level * 0.0016,
    };
  },
  start: (p) => ({ targets: [], count: 0, score: 0, lives: p.lives, next: Date.now() + 6000, dead: null }),
  move(p, s, { cell }, seat) {
    const t = s.targets.find((x) => x.cell === cell);
    if (s.dead || !t) return;
    const remove = () => (s.targets = s.targets.filter((x) => x !== t));
    if (t.kind === 'virus') { remove(); if (--s.lives <= 0) s.dead = 'lives'; return; }
    if (t.kind === 'duo') {
      if (!t.taps.includes(seat)) t.taps.push(seat);
      if (t.taps.length === 2) { s.score += 3; remove(); }
      return;
    }
    if (t.kind === `p${seat}`) { s.score++; remove(); }
  },
  tick(p, s, now, pausedFor) {
    if (pausedFor) { s.targets.forEach((t) => (t.expires += pausedFor)); s.next += pausedFor; return false; }
    if (s.dead) return false;
    let changed = false;
    for (const t of s.targets.filter((x) => now >= x.expires)) {
      changed = true;
      if (t.kind !== 'virus' && --s.lives <= 0) s.dead = 'lives';
    }
    s.targets = s.targets.filter((t) => now < t.expires);
    if (!s.dead && now >= s.next) { spawn(p, s, now); s.next = now + p.gap; changed = true; }
    return changed;
  },
  solved: (p, s) => !s.dead && s.score >= p.goal,
  // The hint here is a power-up: everything on screen stays longer.
  hint(p, s) {
    s.targets.forEach((t) => { t.expires += 3000; t.total += 3000; });
    s.next += 2500;
    return { text: 'Time freeze! Everything stays 3 seconds longer.' };
  },
};
