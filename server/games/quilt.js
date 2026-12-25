// Quilt: cut the grid into rectangles, one number each, matching its area.
const sizeFor = (l) => (l <= 15 ? 5 : l <= 40 ? 6 : l <= 65 ? 7 : l <= 85 ? 8 : 9);

export const cellsOf = (n, a, b) => {
  const [x1, x2] = [a % n, b % n].sort((p, q) => p - q);
  const [y1, y2] = [Math.floor(a / n), Math.floor(b / n)].sort((p, q) => p - q);
  const out = [];
  for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) out.push(y * n + x);
  return out;
};

function partition(n, maxArea, r) {
  const taken = Array(n * n).fill(false), rects = [];
  for (let i = 0; i < n * n; i++) {
    if (taken[i]) continue;
    const options = [];
    for (let h = 1; h <= n - Math.floor(i / n); h++)
      for (let w = 1; w <= n - (i % n); w++) {
        if (w * h > maxArea) continue;
        const cells = cellsOf(n, i, i + (h - 1) * n + w - 1);
        if (cells.every((c) => !taken[c])) options.push(cells);
      }
    const big = options.filter((o) => o.length > 1);
    const pool = big.length ? big : options;
    const pick = pool[r.int(pool.length)];
    pick.forEach((c) => (taken[c] = true));
    rects.push(pick);
  }
  return rects;
}

function countSolutions(n, clues) {
  const options = clues.map(({ cell, area }) => {
    const list = [];
    for (let h = 1; h <= area; h++) {
      const w = area / h;
      if (!Number.isInteger(w) || w > n || h > n) continue;
      for (let y = 0; y + h <= n; y++)
        for (let x = 0; x + w <= n; x++) {
          const cells = cellsOf(n, y * n + x, (y + h - 1) * n + x + w - 1);
          if (cells.includes(cell) && !clues.some((o) => o.cell !== cell && cells.includes(o.cell))) list.push(cells);
        }
    }
    return list;
  });
  const taken = Array(n * n).fill(false);
  let found = 0, nodes = 0;
  (function go() {
    if (found > 1 || ++nodes > 20000) return;
    const first = taken.indexOf(false);
    if (first < 0) return void found++;
    for (const list of options)
      for (const cells of list) {
        if (!cells.includes(first) || cells.some((c) => taken[c])) continue;
        cells.forEach((c) => (taken[c] = true));
        go();
        cells.forEach((c) => (taken[c] = false));
      }
  })();
  return nodes > 20000 ? 2 : found;
}

export default {
  id: 'quilt',
  name: 'Quilt',
  generate(level, r) {
    const n = sizeFor(level);
    const maxArea = level <= 40 ? 6 : 8;
    let best;
    for (let tries = 0; tries < 60; tries++) {
      const rects = partition(n, maxArea, r);
      if (rects.some((c) => c.length < 2) && tries < 40) continue;
      const clues = rects.map((cells) => ({ cell: cells[r.int(cells.length)], area: cells.length }));
      best = { n, clues, solution: rects };
      if (countSolutions(n, clues) === 1) break;
    }
    return best;
  },
  public: ({ solution, ...rest }) => rest,
  start: () => ({ rects: {} }), // clue index -> cells
  // Even-numbered clues belong to seat 0, odd to seat 1.
  move(p, s, { from, to }, seat) {
    const ok = (v) => Number.isInteger(v) && v >= 0 && v < p.n * p.n;
    if (!ok(from) || !ok(to)) return 'Invalid cell';
    const cells = cellsOf(p.n, from, to);
    if (from === to) {
      const hit = Object.keys(s.rects).find((k) => s.rects[k].includes(from));
      if (hit !== undefined) {
        if (hit % 2 !== seat) return "That patch is your partner's";
        delete s.rects[hit];
        return;
      }
    }
    const inside = p.clues.flatMap((c, i) => (cells.includes(c.cell) ? [i] : []));
    if (inside.length !== 1) return 'A patch needs exactly one number';
    const k = inside[0];
    if (k % 2 !== seat) return "That number is your partner's";
    if (p.clues[k].area !== cells.length) return `This patch needs ${p.clues[k].area} cells`;
    if (Object.entries(s.rects).some(([j, o]) => +j !== k && o.some((c) => cells.includes(c)))) return 'Patches cannot overlap';
    s.rects[k] = cells;
  },
  solved: (p, s) => Object.values(s.rects).reduce((sum, c) => sum + c.length, 0) === p.n * p.n,
  hint(p, s, seat, names) {
    const same = (a, b) => a && a.length === b.length && a.every((c) => b.includes(c));
    const wrong = Object.keys(s.rects).map(Number).find((k) => !same(s.rects[k], p.solution[k]));
    if (wrong !== undefined) {
      const cell = s.rects[wrong][0];
      return { text: `${names[wrong % 2]}: remove the glowing patch.`, cells: s.rects[wrong], move: { seat: wrong % 2, data: { from: cell, to: cell } } };
    }
    let k = p.clues.findIndex((_, i) => i % 2 === seat && !s.rects[i]);
    if (k < 0) k = p.clues.findIndex((_, i) => !s.rects[i]);
    const cells = p.solution[k];
    return { text: `${names[k % 2]}: sew the glowing patch.`, cells, move: { seat: k % 2, data: { from: cells[0], to: cells.at(-1) } } };
  },
};
