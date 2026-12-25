// Number Trail: one path through every cell, visiting numbers in order.
import { neighbours } from './rng.js';

const sizeFor = (l) => (l <= 12 ? 4 : l <= 30 ? 5 : l <= 55 ? 6 : l <= 80 ? 7 : 8);

// "Backbite" shuffling turns a simple zig-zag into a random full path.
export function randomPath(n, r) {
  let path = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) path.push(y * n + (y % 2 ? n - 1 - x : x));
  for (let k = 0; k < n * n * 40; k++) {
    if (r() < 0.5) path.reverse();
    const head = path[0];
    const options = neighbours(head, n).filter((c) => c !== path[1]);
    const i = path.indexOf(options[r.int(options.length)]);
    path = path.slice(0, i).reverse().concat(path.slice(i));
  }
  return path;
}

const edge = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export default {
  id: 'trail',
  name: 'Number Trail',
  generate(level, r) {
    const n = sizeFor(level);
    const path = randomPath(n, r);
    const count = Math.max(4, Math.round(n * n * (0.34 - 0.2 * (level / 100))));
    const numbers = {};
    for (let k = 0; k < count; k++) numbers[path[Math.round((k * (n * n - 1)) / (count - 1))]] = k + 1;
    // Walls (from level 20) never block the generated path.
    const used = new Set(path.slice(1).map((c, i) => edge(path[i], c)));
    const free = [];
    for (let c = 0; c < n * n; c++)
      for (const d of neighbours(c, n)) if (d > c && !used.has(edge(c, d))) free.push(edge(c, d));
    const walls = r.shuffle(free).slice(0, level < 20 ? 0 : Math.round((level - 10) / 8));
    return { n, numbers, walls, count, start: path[0], solution: path };
  },
  public: ({ solution, ...rest }) => rest,
  start: (p) => ({ path: [p.start] }),
  // Players swap at every number: seat 0 draws from 1, seat 1 from 2, and so on.
  turn(p, s) {
    const reached = s.path.filter((c) => p.numbers[c]).length;
    return (reached - 1) % 2;
  },
  move(p, s, { cell }, seat) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= p.n * p.n) return 'Invalid cell';
    const at = s.path.indexOf(cell);
    if (at >= 0) { s.path.length = at + 1; return; } // either player may rewind
    if (seat !== this.turn(p, s)) return "It is your partner's stretch";
    const head = s.path[s.path.length - 1];
    if (!neighbours(head, p.n).includes(cell)) return 'Move to a neighbouring cell';
    if (p.walls.includes(edge(head, cell))) return 'A wall is in the way';
    const num = p.numbers[cell];
    const reached = s.path.filter((c) => p.numbers[c]).length;
    if (num && num !== reached + 1) return `Reach ${reached + 1} first`;
    if (num === p.count && s.path.length !== p.n * p.n - 1) return 'Fill every cell before the last number';
    s.path.push(cell);
  },
  solved: (p, s) => s.path.length === p.n * p.n,
  hint(p, s) {
    let k = 0;
    while (k + 1 < s.path.length && s.path[k + 1] === p.solution[k + 1]) k++;
    if (k < s.path.length - 1) return { text: 'Wrong turn. Rewind to the glowing cell.', cells: [s.path[k]], move: { seat: 0, data: { cell: s.path[k] } } };
    const cell = p.solution[k + 1];
    return { text: 'Step onto the glowing cell.', cells: [cell], move: { seat: this.turn(p, s), data: { cell } } };
  },
};
