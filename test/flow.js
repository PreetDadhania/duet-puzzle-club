// Two real clients play levels 1-10 of every game and check the shared trophy.
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { puzzle, GAMES } from '../server/games/index.js';
import { neighbours } from '../server/games/rng.js';

const server = spawn('node', ['server/index.js'], { env: { ...process.env, PORT: '4111', MONGODB_URI: '' }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1000));

const client = () => {
  const s = io('http://localhost:4111', { transports: ['websocket'] });
  s.on('room', (room) => (s.room = room));
  return s;
};
import { fits } from '../server/games/vault.js';
const send = (s, e, d = {}) => s.timeout(5000).emitWithAck(e, d);
const settle = () => new Promise((r) => setTimeout(r, 30));

function solveMerge(p) {
  const dead = new Set();
  return (function go(cells) {
    if (cells.filter(Boolean).length === 1) return [];
    const key = cells.join();
    if (dead.has(key)) return null;
    for (let from = 0; from < cells.length; from++)
      for (const to of neighbours(from, p.n)) {
        if (!cells[from] || cells[from] !== cells[to]) continue;
        const next = [...cells];
        next[to] *= 2; next[from] = 0;
        const rest = go(next);
        if (rest) return [{ from, to }, ...rest];
      }
    dead.add(key);
    return null;
  })(p.cells);
}

async function solveDefuse(a, b) {
  const [bomb, book] = a.room.session.puzzle.role === 'defuser' ? [a, b] : [b, a];
  const view = bomb.room.session.puzzle, manual = book.room.session.puzzle;
  assert(!manual.serial && !view.modules.some((m) => m.rules || m.columns || m.table || m.notes), 'views must be separate');
  for (const [i, v] of view.modules.entries()) {
    const m = manual.modules[i];
    const press = async (value) => assert(!(await send(bomb, 'move', { module: i, value })).error);
    if (v.type === 'wires') {
      let cut = null;
      for (const rule of m.rules) {
        const color = rule.match(/(?:there is no|or more|wire is) (\w+)/)?.[1];
        const ok = rule.startsWith('Otherwise') || (rule.includes('there is no') ? !v.wires.includes(color)
          : rule.includes('2 or more') ? v.wires.filter((w) => w === color).length >= 2 : v.wires.at(-1) === color);
        if (ok) { const n = rule.match(/number (\d)/); cut = n ? n[1] - 1 : v.wires.indexOf(color); break; }
      }
      await press(cut);
    } else if (v.type === 'symbols') {
      const fits = m.columns.filter((c) => v.symbols.every((s) => c.includes(s)));
      assert.equal(fits.length, 1, 'exactly one column fits');
      for (const s of fits[0].filter((s) => v.symbols.includes(s))) await press(v.symbols.indexOf(s));
    } else if (v.type === 'code') {
      const digits = v.lamps.map((c) => m.table.find((t) => t[0] === c)[1]);
      if (m.notes.length > 1 && Number(view.serial.at(-1)) % 2) digits.reverse();
      for (const d of digits) await press(d);
    } else {
      const up = m.notes[0].split(': ')[1].split('. All')[0].split(', ');
      const want = v.lamps.map((c) => (up.includes(c) ? 1 : 0));
      if (m.notes.length > 1 && /[AEIOU]/.test(view.serial)) { want[0] ^= 1; want[4] ^= 1; }
      for (let k = 0; k < 5; k++) if (want[k]) await press(k);
      await press(9);
    }
  }
}

// Uses only the clues the two players can see, so it also checks the code is unique.
async function solveVault(a, b) {
  const clues = [...a.room.session.puzzle.clues, ...b.room.session.puzzle.clues], L = a.room.session.puzzle.n;
  const found = Array.from({ length: 10 ** L }, (_, i) => String(i).padStart(L, '0')).filter((s) => clues.every((c) => fits(c, Array.from(s, Number))));
  assert.equal(found.length, 1, 'clues must give one code');
  assert(!(await send(a, 'move', { guess: found[0] })).error);
}

// Panic Panel and Neon Storm are played live from what is on screen.
async function playLive(a, b) {
  for (let k = 0; k < 2000; k++) {
    await settle();
    const s = a.room.session;
    assert(!s.state.dead, 'live game lost');
    if (s.solved) return;
    if (s.gameId === 'panic') {
      const o = s.state.orders[0];
      await send([a, b][o.target], 'move', { index: o.index, value: o.want });
    } else for (const t of s.state.targets) {
      for (const seat of t.kind === 'duo' ? [0, 1] : t.kind === 'virus' ? [] : [Number(t.kind[1])]) await send([a, b][seat], 'move', { cell: t.cell });
    }
  }
}

async function play(id, level, a, b) {
  if (id === 'vault') await solveVault(a, b);
  if (id === 'panic' || id === 'neon') await playLive(a, b);
  const p = puzzle(id, level), who = [a, b];
  const ok = async (seat, data) => {
    const res = await send(who[seat], 'move', data);
    assert(!res.error, `${id} ${level}: ${res.error}`);
  };
  if (id === 'trail') {
    let reached = 1;
    for (const cell of p.solution.slice(1)) { await ok((reached - 1) % 2, { cell }); if (p.numbers[cell]) reached++; }
  }
  if (id === 'sudoku') for (let i = 0; i < p.n * p.n; i++) if (!p.givens[i]) await ok(p.owner[i], { cell: i, value: p.solution[i] });
  if (id === 'merge') { let seat = 0; for (const m of solveMerge(p)) { await ok(seat, m); seat = 1 - seat; } }
  if (id === 'quilt') for (let k = 0; k < p.clues.length; k++) await ok(k % 2, { from: p.solution[k][0], to: p.solution[k].at(-1) });
  if (id === 'weave') { let seat = 0; for (const w of p.solution) { await ok(seat, { cells: w.cells }); seat = 1 - seat; } }
  if (id === 'secret') { let seat = 0; for (const cell of p.route.slice(1)) { await ok(seat, { cell }); seat = 1 - seat; } }
  if (id === 'defuse') await solveDefuse(a, b);
  if (id === 'laser') for (const [i, cell] of p.mirrors.entries()) {
    await settle();
    if (a.room.session.solved) break;
    if (a.room.session.state.rot[i] !== p.solution[i]) await ok(p.owner[i], { cell });
  }
  await settle();
  assert(a.room.session.solved && b.room.session.solved, `${id} ${level} not solved`);
}

try {
  const a = client(), b = client(), c = client();
  const made = await send(a, 'create', { name: 'Asha', password: 'secret1' });
  assert(made.code);
  await settle();
  assert((await send(a, 'start', { gameId: 'merge', level: 1 })).error, 'cannot start alone');
  assert((await send(c, 'join', { name: 'X', code: made.code, password: 'wrong' })).error);
  assert.equal((await send(b, 'join', { name: 'Ravi', code: made.code, password: 'secret1' })).seat, 1);
  assert((await send(c, 'join', { name: 'Third', code: made.code, password: 'secret1' })).error, 'room is for two');
  assert((await send(a, 'start', { gameId: 'merge', level: 2 })).error, 'level locked');
  for (const id of Object.keys(GAMES)) {
    // Neon spawns in real time, so only one level is played here.
    const last = id === 'neon' ? 1 : 10;
    for (let level = 1; level <= last; level++) {
      assert(!(await send(a, 'start', { gameId: id, level })).error);
      await settle();
      await play(id, level, a, b);
    }
    if (id === 'secret') {
      const [x, y] = [a.room.session.puzzle.traps, b.room.session.puzzle.traps];
      assert(x.length && y.length && !x.some((c) => y.includes(c)), 'each player sees different traps');
    }
    if (last === 10) assert.equal(b.room.session.trophy, 10);
    assert.equal(b.room.progress[id], last);
    assert(!('solution' in b.room.session.puzzle), 'solution must stay on the server');
    console.log(`${id}: two players cleared levels 1-${last}`);
  }
  // Higher bombs use every rule, so check the manuals there too.
  for (let k = 0; k < 40; k++) {
    await send(a, 'start', { gameId: 'defuse', level: 11 });
    await settle();
    await solveDefuse(a, b);
    await settle();
    assert(a.room.session.solved, 'repeat bomb failed');
  }
  await send(a, 'start', { gameId: 'defuse', level: 1 });
  await settle();
  const before = a.room.session.left;
  for (let k = 0; k < 3; k++) assert(!(await send(a, 'hint')).error);
  assert((await send(a, 'hint')).error, 'only three hints');
  await settle();
  assert(b.room.session.hint.text && !('move' in b.room.session.hint) && b.room.session.left < before - 40000);
  let heard;
  b.once('chat', (list) => (heard = list));
  await send(a, 'chat', { text: 'hello' });
  await settle();
  assert.equal(heard.at(-1).text, 'hello');
  console.log('flow ok');
} finally {
  server.kill();
  setTimeout(() => process.exit(process.exitCode || 0), 100);
}
