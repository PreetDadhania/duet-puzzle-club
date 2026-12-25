// Secret Map: each player sees only half the traps. Guide each other to the flag.
import { neighbours } from './rng.js';

const sizeFor = (l) => (l <= 20 ? 5 : l <= 45 ? 6 : l <= 70 ? 7 : 8);

function safeRoute(n, goal, r) {
  // Random self-avoiding walk from the top-left corner to the goal.
  for (;;) {
    const route = [0];
    while (route[route.length - 1] !== goal) {
      const next = neighbours(route[route.length - 1], n).filter((c) => !route.includes(c) && neighbours(c, n).filter((d) => route.includes(d)).length === 1);
      if (!next.length) break;
      route.push(next[r.int(next.length)]);
    }
    if (route[route.length - 1] === goal) return route;
  }
}

export default {
  id: 'secret',
  name: 'Secret Map',
  generate(level, r) {
    const n = sizeFor(level), goal = n * n - 1;
    const route = safeRoute(n, goal, r);
    const free = r.shuffle([...Array(n * n).keys()].filter((c) => !route.includes(c)));
    const count = Math.round(free.length * (0.4 + 0.5 * (level / 100)));
    const traps = free.slice(0, count).map((cell, i) => ({ cell, seat: i % 2 }));
    return { n, goal, traps, route, flagLimit: level <= 30 ? 8 : level <= 70 ? 5 : 3 };
  },
  public: (p, seat) => ({ n: p.n, goal: p.goal, flagLimit: p.flagLimit, traps: p.traps.filter((t) => t.seat === seat).map((t) => t.cell) }),
  start: () => ({ pos: 0, turn: 0, flags: [], falls: 0, boom: null }),
  turn: (p, s) => s.turn,
  // The player on turn walks one step; the other one can flag cells as warnings.
  move(p, s, { cell }, seat) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= p.n * p.n) return 'Invalid cell';
    if (seat !== s.turn) {
      if (s.flags.includes(cell)) s.flags = s.flags.filter((c) => c !== cell);
      else s.flags = [...s.flags, cell].slice(-p.flagLimit);
      return;
    }
    if (!neighbours(s.pos, p.n).includes(cell)) return 'Step to a neighbouring cell';
    s.turn = 1 - s.turn;
    s.boom = p.traps.some((t) => t.cell === cell) ? cell : null;
    if (s.boom === null) s.pos = cell;
    else { s.pos = 0; s.falls++; }
  },
  solved: (p, s) => s.pos === p.goal,
  hint(p, s) {
    // Shortest safe way to the flag from where the walker stands.
    const trap = new Set(p.traps.map((t) => t.cell)), from = new Map([[s.pos, null]]), queue = [s.pos];
    while (queue.length) {
      const c = queue.shift();
      for (const d of neighbours(c, p.n)) if (!trap.has(d) && !from.has(d)) { from.set(d, c); queue.push(d); }
    }
    let cell = p.goal;
    while (from.get(cell) !== s.pos) cell = from.get(cell);
    return { text: 'The glowing cell is a safe next step.', cells: [cell], move: { seat: s.turn, data: { cell } } };
  },
};
