// Laser Relay: turn your mirrors so the beam collects every crystal and hits the target.
const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // east, south, west, north
const BOUNCE = [[3, 2, 1, 0], [1, 0, 3, 2]]; // "/" and "\"

export function trace(p, rot) {
  const path = [];
  let x = 0, y = p.row, dir = 0;
  for (let k = 0; k < p.n * p.n * 4; k++) {
    if (x < 0 || y < 0 || x >= p.n || y >= p.n) break;
    const cell = y * p.n + x;
    path.push(cell);
    const m = p.mirrors.indexOf(cell);
    if (m >= 0) dir = BOUNCE[rot[m]][dir];
    x += STEP[dir][0];
    y += STEP[dir][1];
  }
  const hit = path.at(-1) === p.exit.cell && dir === p.exit.dir;
  return { path, hit, lit: p.crystals.filter((c) => path.includes(c)) };
}

function attempt(n, turns, r) {
  const row = r.int(n);
  let x = 0, y = row, dir = 0;
  const mirrors = [], solution = [], path = [], straight = [];
  for (let k = 0; k < n * n * 2; k++) {
    if (x < 0 || y < 0 || x >= n || y >= n) break;
    const cell = y * n + x;
    if (mirrors.includes(cell)) return null;
    if (mirrors.length < turns && !path.includes(cell) && r() < 0.42) {
      const rot = r.int(2);
      mirrors.push(cell); solution.push(rot);
      dir = BOUNCE[rot][dir];
    } else straight.push(cell);
    path.push(cell);
    x += STEP[dir][0];
    y += STEP[dir][1];
  }
  if (x >= 0 && y >= 0 && x < n && y < n) return null;
  if (mirrors.length < turns) return null;
  return { row, mirrors, solution, path, straight: straight.filter((c) => !mirrors.includes(c)), exit: { cell: path.at(-1), dir } };
}

export default {
  id: 'laser',
  name: 'Laser Relay',
  generate(level, r) {
    const n = level <= 15 ? 5 : level <= 40 ? 6 : level <= 70 ? 7 : 8;
    const turns = 2 + Math.floor(level / 10);
    let a = null;
    while (!a || a.straight.length < 2) a = attempt(n, turns, r);
    const crystals = r.shuffle([...new Set(a.straight)]).slice(0, Math.min(5, 1 + Math.floor(level / 18)));
    const free = r.shuffle([...Array(n * n).keys()].filter((c) => !a.path.includes(c)));
    const decoys = free.slice(0, Math.floor(level / 12));
    const mirrors = [...a.mirrors, ...decoys];
    const solution = [...a.solution, ...decoys.map(() => r.int(2))];
    const order = r.shuffle(mirrors.map((_, i) => i));
    const owner = [];
    order.forEach((i, k) => (owner[i] = k % 2));
    const p = { n, real: a.mirrors.length, row: a.row, exit: a.exit, mirrors, owner, crystals, solution };
    const done = (rot) => { const t = trace(p, rot); return t.hit && t.lit.length === crystals.length; };
    let start;
    do start = mirrors.map(() => r.int(2));
    while (done(start));
    p.initial = start;
    return p;
  },
  public: ({ solution, initial, ...rest }) => rest,
  start: (p) => ({ rot: [...p.initial], ...trace(p, p.initial) }),
  move(p, s, { cell }, seat) {
    const m = p.mirrors.indexOf(cell);
    if (m < 0) return;
    if (p.owner[m] !== seat) return "That mirror is your partner's";
    s.rot[m] ^= 1;
    Object.assign(s, trace(p, s.rot));
  },
  solved: (p, s) => s.hit && s.lit.length === p.crystals.length,
  hint(p, s, seat, names) {
    // Only mirrors on the planned route matter; decoys can stay as they are.
    const m = p.mirrors.findIndex((_, i) => i < p.real && s.rot[i] !== p.solution[i]);
    const who = p.owner[m];
    return { text: `${names[who]}: turn the glowing mirror.`, cells: [p.mirrors[m]], move: { seat: who, data: { cell: p.mirrors[m] } } };
  },
};
