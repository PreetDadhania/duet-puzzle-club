// Duo Sudoku: 6x6 for levels 1-50, 9x9 for levels 51-100. One solution each.
const shape = (n) => (n === 6 ? [3, 2] : [3, 3]); // box width, height

function makeUnits(n) {
  const [bw, bh] = shape(n);
  return [...Array(n * n).keys()].map((i) => {
    const x = i % n, y = Math.floor(i / n);
    return [y, n + x, 2 * n + Math.floor(y / bh) * (n / bw) + Math.floor(x / bw)];
  });
}

// Backtracking with "fewest candidates first"; counts solutions up to `limit`.
function search(n, grid, limit, r) {
  const units = makeUnits(n), used = Array(3 * n).fill(0), full = (1 << n) - 1;
  grid.forEach((v, i) => v && units[i].forEach((u) => (used[u] |= 1 << (v - 1))));
  let found = 0, result = null, nodes = 0;
  (function go() {
    let best = -1, bestMask = 0, bestCount = 99;
    for (let i = 0; i < n * n; i++) {
      if (grid[i]) continue;
      const [a, b, c] = units[i];
      const mask = full & ~(used[a] | used[b] | used[c]);
      let count = 0;
      for (let m = mask; m; m &= m - 1) count++;
      if (count < bestCount) { best = i; bestMask = mask; bestCount = count; if (count < 2) break; }
    }
    if (best < 0) { found++; result = [...grid]; return; }
    if (++nodes > 200000) { found = limit; return; }
    const digits = [];
    for (let d = 0; d < n; d++) if (bestMask & (1 << d)) digits.push(d);
    if (r) r.shuffle(digits);
    for (const d of digits) {
      if (found >= limit) return;
      grid[best] = d + 1;
      units[best].forEach((u) => (used[u] |= 1 << d));
      go();
      units[best].forEach((u) => (used[u] &= ~(1 << d)));
      grid[best] = 0;
    }
  })();
  return { found, result };
}

export default {
  id: 'sudoku',
  name: 'Duo Sudoku',
  generate(level, r) {
    const n = level <= 50 ? 6 : 9;
    const target = n === 6 ? Math.round(24 - ((level - 1) / 49) * 13) : Math.round(46 - ((level - 51) / 49) * 20);
    const solution = search(n, Array(n * n).fill(0), 1, r).result;
    const givens = [...solution];
    let filled = n * n;
    for (const i of r.shuffle([...Array(n * n).keys()])) {
      if (filled <= target) break;
      const keep = givens[i];
      givens[i] = 0;
      if (search(n, [...givens], 2).found !== 1) givens[i] = keep;
      else filled--;
    }
    // Empty cells are dealt alternately to the two players.
    let k = 0;
    const owner = givens.map((v) => (v ? -1 : k++ % 2));
    return { n, box: shape(n), givens, owner, solution };
  },
  public: ({ solution, ...rest }) => rest,
  start: (p) => ({ grid: [...p.givens] }),
  move(p, s, { cell, value }, seat) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= p.n * p.n) return 'Invalid cell';
    if (!Number.isInteger(value) || value < 0 || value > p.n) return 'Invalid number';
    if (p.givens[cell]) return 'That number is fixed';
    if (p.owner[cell] !== seat) return "That cell is your partner's";
    s.grid[cell] = value;
  },
  solved: (p, s) => s.grid.every((v, i) => v === p.solution[i]),
  hint(p, s, seat, names) {
    const bad = (i) => !p.givens[i] && s.grid[i] !== p.solution[i];
    let cell = s.grid.findIndex((_, i) => bad(i) && p.owner[i] === seat);
    if (cell < 0) cell = s.grid.findIndex((_, i) => bad(i));
    const value = p.solution[cell], who = p.owner[cell];
    return { text: `${names[who]}: put ${value} in the glowing cell.`, cells: [cell], move: { seat: who, data: { cell, value } } };
  },
};
