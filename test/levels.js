import assert from 'node:assert';
import { GAMES, puzzle } from '../server/games/index.js';
import { trace } from '../server/games/laser.js';

for (const id of Object.keys(GAMES)) {
  const t = Date.now();
  let slowest = 0;
  for (let level = 1; level <= 100; level++) {
    const s = Date.now();
    const p = puzzle(id, level);
    slowest = Math.max(slowest, Date.now() - s);
    assert(p.n >= 3);
    const state = GAMES[id].start(p);
    if (id === 'laser') { const t = trace(p, p.solution); assert(t.hit && t.lit.length === p.crystals.length, `laser ${level} unsolvable`); }
    assert(!GAMES[id].solved(p, state), `${id} ${level} starts solved`);
  }
  // Following the hints alone must finish every level of the turn puzzles.
  if (!GAMES[id].tick) for (let level = 1; level <= 100; level++) {
    const p = puzzle(id, level, GAMES[id].random ? 'test' : ''), s = GAMES[id].start(p);
    for (let k = 0; !GAMES[id].solved(p, s); k++) {
      assert(k < 400, `${id} ${level}: hints do not finish`);
      const { move } = GAMES[id].hint(p, s, 0, ['A', 'B']);
      if (!move) continue;
      const error = GAMES[id].move(p, s, move.data, move.seat);
      assert(!error, `${id} ${level}: bad hint (${error})`);
    }
  }
  console.log(`${id}: 100 levels ok, hints verified, ${Date.now() - t}ms (slowest ${slowest}ms)`);
}
