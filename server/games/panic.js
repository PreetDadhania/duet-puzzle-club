// Panic Panel: your orders are for controls on your partner's screen. Shout!
const A = ['Turbo', 'Quantum', 'Disco', 'Ninja', 'Hyper', 'Cosmic', 'Glitch', 'Mega', 'Pixel', 'Banana', 'Zombie', 'Laser'];
const B = ['Noodle', 'Reactor', 'Llama', 'Toaster', 'Portal', 'Waffle', 'Drone', 'Cactus', 'Booster', 'Panda', 'Magnet', 'Socks'];
const pick = (n) => Math.floor(Math.random() * n);

function newOrder(p, s, to, now, extra = 0) {
  // Mostly aimed at the partner; sometimes at your own panel to keep you sharp.
  const target = Math.random() < 0.8 ? 1 - to : to;
  const other = s.orders[1 - to];
  let index;
  do index = pick(p.size); while (other && other.target === target && other.index === index);
  const c = s.panels[target][index];
  let want;
  do want = c.type === 'button' ? 1 : pick(c.type === 'switch' ? 2 : 4) + (c.type === 'dial' ? 1 : 0);
  while (c.type !== 'button' && want === c.value);
  const text = c.type === 'button' ? `SMASH the ${c.name}!` : c.type === 'switch' ? `Turn ${c.name} ${want ? 'ON' : 'OFF'}!` : `Set ${c.name} to ${want}!`;
  s.orders[to] = { id: ++s.count, target, index, want, text, total: p.time + extra, expires: now + p.time + extra };
}

export default {
  id: 'panic',
  name: 'Panic Panel',
  generate(level, r) {
    const size = level <= 25 ? 4 : level <= 60 ? 6 : 8;
    const names = r.shuffle(A.flatMap((a) => B.map((b) => `${a} ${b}`))).slice(0, size * 2);
    const panels = [0, 1].map((seat) => names.slice(seat * size, (seat + 1) * size).map((name) => {
      const type = ['button', 'switch', 'dial'][r.int(3)];
      return { name, type, value: type === 'dial' ? 1 : 0 };
    }));
    return { n: 3, size, panels, goal: 8 + Math.floor(level / 6), lives: level <= 30 ? 6 : level <= 70 ? 5 : 4, time: Math.max(6000, 15000 - level * 90) };
  },
  public: (p) => ({ n: 3, goal: p.goal, maxLives: p.lives }),
  start(p) {
    const s = { panels: structuredClone(p.panels), orders: [null, null], count: 0, done: 0, lives: p.lives, dead: null };
    for (const seat of [0, 1]) newOrder(p, s, seat, Date.now(), 8000);
    return s;
  },
  move(p, s, { index, value }, seat) {
    const c = s.panels[seat][index];
    if (s.dead || !Number.isInteger(index) || !c || !Number.isInteger(value)) return;
    if (c.type !== 'button' && c.value === value) return;
    if (c.type !== 'button') c.value = value;
    const to = s.orders.findIndex((o) => o.target === seat && o.index === index && o.want === value);
    if (to >= 0) { s.done++; newOrder(p, s, to, Date.now()); }
    else if (--s.lives <= 0) s.dead = 'lives';
  },
  // Returns true when something changed. While a player is away, clocks stand still.
  tick(p, s, now, pausedFor) {
    if (pausedFor) { s.orders.forEach((o) => (o.expires += pausedFor)); return false; }
    let changed = false;
    s.orders.forEach((o, seat) => {
      if (s.dead || now < o.expires) return;
      changed = true;
      if (--s.lives <= 0) s.dead = 'lives';
      else newOrder(p, s, seat, now);
    });
    return changed;
  },
  solved: (p, s) => !s.dead && s.done >= p.goal,
  hint(p, s, seat, names) {
    const o = s.orders[seat];
    o.expires += 5000; o.total += 5000;
    return { text: `${o.text} It is on ${names[o.target]}'s panel (+5 seconds).`, move: { seat: o.target, data: { index: o.index, value: o.want } } };
  },
};
