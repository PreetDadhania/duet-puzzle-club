// Crown Court: one crown per row, column and colour zone; crowns never touch.
import { neighbours } from './rng.js';

const sizeFor = (l) => (l <= 10 ? 5 : l <= 30 ? 6 : l <= 55 ? 7 : l <= 80 ? 8 : 9);

function solve(n, zones, limit) {
  const found = [], cols = [];
  const usedCol = new Set(), usedZone = new Set();
  (function row(r) {
    if (found.length >= limit) return;
    if (r === n) return found.push([...cols]);
    for (let c = 0; c < n; c++) {
      const z = zones[r * n + c];
      if (usedCol.has(c) || usedZone.has(z) || (r && Math.abs(cols[r - 1] - c) < 2)) continue;
      usedCol.add(c); usedZone.add(z); cols[r] = c;
      row(r + 1);
      usedCol.delete(c); usedZone.delete(z);
    }
  })(0);
  return found;
}

function connectedWithout(zones, n, cell) {
  const z = zones[cell];
  const rest = [];
  zones.forEach((v, i) => v === z && i !== cell && rest.push(i));
  if (!rest.length) return false;
  const seen = new Set([rest[0]]), stack = [rest[0]];
  while (stack.length) {
    for (const j of neighbours(stack.pop(), n)) {
      if (j !== cell && zones[j] === z && !seen.has(j)) { seen.add(j); stack.push(j); }
    }
  }
  return seen.size === rest.length;
}

function attempt(n, r) {
  let cols;
  const all = [...Array(n).keys()];
  do cols = r.shuffle([...all]);
  while (cols.some((c, i) => i && Math.abs(c - cols[i - 1]) < 2));

  const zones = Array(n * n).fill(-1);
  const seeds = cols.map((c, row) => row * n + c);
  seeds.forEach((s, z) => (zones[s] = z));
  let left = n * n - n;
  while (left) {
    const edge = [];
    zones.forEach((z, i) => z >= 0 && neighbours(i, n).forEach((j) => zones[j] < 0 && edge.push([j, z])));
    const [cell, z] = edge[r.int(edge.length)];
    zones[cell] = z;
    left--;
  }

  // Reshape zones until only the intended solution survives.
  for (let step = 0; step < 300; step++) {
    const sols = solve(n, zones, 2);
    const other = sols.find((s) => s.some((c, row) => c !== cols[row]));
    if (!other) return zones;
    const cells = r.shuffle(other.map((c, row) => row * n + c).filter((i) => !seeds.includes(i)));
    let changed = false;
    for (const cell of cells) {
      const options = neighbours(cell, n).map((j) => zones[j]).filter((z) => z !== zones[cell]);
      if (!options.length || !connectedWithout(zones, n, cell)) continue;
      zones[cell] = options[r.int(options.length)];
      changed = true;
      break;
    }
    if (!changed) return null;
  }
  return null;
}

export default {
  id: 'crowns',
  name: 'Crown Court',
  generate(level, r) {
    const n = sizeFor(level);
    let zones = null;
    while (!zones) zones = attempt(n, r);
    return { n, zones };
  },
  start: (p) => ({ marks: Array(p.n * p.n).fill(0) }), // 0 empty, 1 cross, 2 crown
  // Each player controls every other colour zone.
  move(p, s, { cell }, seat) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= p.n * p.n) return 'Invalid cell';
    if (p.zones[cell] % 2 !== seat) return "That colour is your partner's";
    s.marks[cell] = (s.marks[cell] + 1) % 3;
  },
  solved(p, s) {
    const crowns = s.marks.flatMap((m, i) => (m === 2 ? [i] : []));
    if (crowns.length !== p.n) return false;
    const rows = new Set(), cols = new Set(), zones = new Set();
    for (const i of crowns) {
      const x = i % p.n, y = Math.floor(i / p.n);
      rows.add(y); cols.add(x); zones.add(p.zones[i]);
      if (crowns.some((j) => j !== i && Math.abs((j % p.n) - x) < 2 && Math.abs(Math.floor(j / p.n) - y) < 2)) return false;
    }
    return rows.size === p.n && cols.size === p.n && zones.size === p.n;
  },
};
