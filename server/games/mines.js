// Twin Mines: co-op minesweeper with shared lives. No level needs a guess.
const sizeFor = (l) => (l <= 20 ? 6 : l <= 45 ? 7 : l <= 75 ? 8 : 9);

export const around = (i, n) => {
  const out = [], x = i % n, y = Math.floor(i / n);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if ((dx || dy) && x + dx >= 0 && x + dx < n && y + dy >= 0 && y + dy < n) out.push((y + dy) * n + x + dx);
  return out;
};

function open(n, mines, shown, cell) {
  const stack = [cell];
  while (stack.length) {
    const c = stack.pop();
    if (shown[c] !== undefined) continue;
    shown[c] = around(c, n).filter((d) => mines.has(d)).length;
    if (!shown[c]) stack.push(...around(c, n));
  }
}

// Plays the board using only logic (single clues and subset pairs).
export function logical(n, mines, start) {
  const shown = {}, flagged = new Set();
  open(n, mines, shown, start);
  for (;;) {
    if (Object.keys(shown).length === n * n - mines.size) return true;
    const rules = Object.keys(shown).map(Number).map((c) => {
      const near = around(c, n);
      return { cells: near.filter((d) => shown[d] === undefined && !flagged.has(d)), need: shown[c] - near.filter((d) => flagged.has(d)).length };
    }).filter((q) => q.cells.length);
    const safe = new Set(), bad = new Set();
    for (const a of rules) {
      if (a.need === 0) a.cells.forEach((c) => safe.add(c));
      if (a.need === a.cells.length) a.cells.forEach((c) => bad.add(c));
      for (const b of rules) {
        if (a === b || !a.cells.every((c) => b.cells.includes(c))) continue;
        const rest = b.cells.filter((c) => !a.cells.includes(c)), need = b.need - a.need;
        if (need === 0) rest.forEach((c) => safe.add(c));
        if (need === rest.length) rest.forEach((c) => bad.add(c));
      }
    }
    if (!safe.size && !bad.size) return false;
    bad.forEach((c) => flagged.add(c));
    safe.forEach((c) => open(n, mines, shown, c));
  }
}

export default {
  id: 'mines',
  name: 'Twin Mines',
  generate(level, r) {
    const n = sizeFor(level);
    let count = Math.round(n * n * (0.11 + 0.08 * (level / 100)));
    for (let tries = 1; ; tries++) {
      const start = r.int(n * n);
      const banned = new Set([start, ...around(start, n)]);
      const mines = r.shuffle([...Array(n * n).keys()].filter((c) => !banned.has(c))).slice(0, count);
      if (logical(n, new Set(mines), start)) return { n, start, mines, lives: level <= 30 ? 3 : level <= 70 ? 2 : 1 };
      if (tries % 400 === 0) count--;
    }
  },
  public: (p) => ({ n: p.n, count: p.mines.length, maxLives: p.lives }),
  start(p) {
    const shown = {};
    open(p.n, new Set(p.mines), shown, p.start);
    return { shown, flags: [], hits: [], lives: p.lives, turn: 0 };
  },
  turn: (p, s) => s.turn,
  // Opening a cell uses your turn; either player may flag at any time.
  move(p, s, { cell, flag }, seat) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= p.n * p.n) return 'Invalid cell';
    if (!s.lives) return 'Out of lives. Press Restart.';
    if (s.shown[cell] !== undefined || s.hits.includes(cell)) return;
    if (flag) {
      s.flags = s.flags.includes(cell) ? s.flags.filter((c) => c !== cell) : [...s.flags, cell];
      return;
    }
    if (seat !== s.turn) return "It is your partner's turn";
    if (s.flags.includes(cell)) return 'Remove the flag first';
    if (p.mines.includes(cell)) { s.hits.push(cell); s.lives--; }
    else {
      open(p.n, new Set(p.mines), s.shown, cell);
      s.flags = s.flags.filter((c) => s.shown[c] === undefined);
    }
    s.turn = 1 - s.turn;
  },
  solved: (p, s) => Object.keys(s.shown).length === p.n * p.n - p.mines.length,
};
