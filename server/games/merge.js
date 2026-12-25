// Twin Merge: join equal neighbouring tiles until one remains. Turns alternate.
import { neighbours } from './rng.js';

// Next merge from any position: follow the built-in solution, otherwise search.
function nextMove(p, cells) {
  const replay = [...p.cells], now = cells.join();
  for (const m of p.solution) {
    if (replay.join() === now) return m;
    replay[m.to] *= 2; replay[m.from] = 0;
  }
  let nodes = 0;
  const dead = new Set();
  const search = (board) => {
    if (board.filter(Boolean).length === 1) return true;
    const key = board.join();
    if (dead.has(key) || ++nodes > 20000) return false;
    for (let from = 0; from < board.length; from++)
      for (const to of neighbours(from, p.n)) {
        if (!board[from] || board[from] !== board[to]) continue;
        const copy = [...board];
        copy[to] *= 2; copy[from] = 0;
        if (search(copy)) return { from, to };
      }
    dead.add(key);
    return false;
  };
  return search(cells) || null;
}

export default {
  id: 'merge',
  name: 'Twin Merge',
  generate(level, r) {
    const n = level <= 10 ? 3 : level <= 35 ? 4 : level <= 70 ? 5 : 6;
    const tiles = Math.min(n * n - 1, 4 + Math.floor(level / 4));
    const top = 2 ** (Math.ceil(Math.log2(tiles)) + 1);
    // Built backwards from one tile by splitting, so it is always solvable.
    for (;;) {
      const cells = Array(n * n).fill(0);
      cells[r.int(n * n)] = top;
      let count = 1;
      const solution = [];
      while (count < tiles) {
        const options = [];
        cells.forEach((v, i) => v > 1 && neighbours(i, n).forEach((j) => !cells[j] && options.push([i, j, v])));
        if (!options.length) break;
        const max = Math.max(...options.map((o) => o[2]));
        const pool = r() < 0.7 ? options.filter((o) => o[2] === max) : options;
        const [i, j, v] = pool[r.int(pool.length)];
        cells[i] = cells[j] = v / 2;
        solution.unshift({ from: j, to: i });
        count++;
      }
      if (count === tiles) return { n, cells, solution };
    }
  },
  public: ({ solution, ...rest }) => rest,
  start: (p) => ({ cells: [...p.cells], turn: 0 }),
  turn: (p, s) => s.turn,
  move(p, s, { from, to }, seat) {
    if (seat !== s.turn) return "It is your partner's turn";
    if (!Number.isInteger(from) || !Number.isInteger(to)) return 'Invalid tiles';
    const a = s.cells[from], b = s.cells[to];
    if (!a || a !== b || !neighbours(from, p.n).includes(to)) return 'Pick two equal neighbouring tiles';
    s.cells[to] = a * 2;
    s.cells[from] = 0;
    s.turn = 1 - s.turn;
  },
  solved: (p, s) => s.cells.filter(Boolean).length === 1,
  hint(p, s) {
    const m = nextMove(p, s.cells);
    if (!m) return { text: 'This position looks stuck. Press Restart.' };
    return { text: 'Merge the two glowing tiles.', cells: [m.from, m.to], move: { seat: s.turn, data: m } };
  },
};
