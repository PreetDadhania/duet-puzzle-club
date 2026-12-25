import express from 'express';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import bcrypt from 'bcryptjs';
import { connect, findRoom, saveRoom } from './store.js';
import { GAMES, LEVELS, TROPHIES, puzzle } from './games/index.js';

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e4 });
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');
app.get('/health', (_req, res) => res.send('ok'));
app.use(express.static(dist));
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));

const live = new Map(); // code -> { room, sockets: [id, id], session }
const attempts = new Map(); // ip -> { n, at }, slows password guessing

function tooMany(ip) {
  const now = Date.now();
  let a = attempts.get(ip);
  if (!a || now - a.at > 60000) attempts.set(ip, (a = { n: 0, at: now }));
  return ++a.n > 10;
}

const clean = (v, max) => String(v ?? '').trim().slice(0, max);

async function entry(code) {
  if (!live.has(code)) {
    const room = await findRoom(code);
    if (!room) return null;
    if (!live.has(code)) live.set(code, { room, sockets: [null, null], session: null });
  }
  return live.get(code);
}

// Built per seat: some games show each player different information.
function snapshot(e, seat) {
  const s = e.session;
  const game = s && GAMES[s.gameId];
  const p = s?.puzzle;
  return {
    code: e.room.code,
    players: e.room.players.map((pl, i) => ({ name: pl.name, online: !!e.sockets[i] })),
    progress: e.room.progress,
    session: s && {
      gameId: s.gameId, level: s.level, state: s.state, id: s.id,
      left: s.state.deadline ? Math.max(0, s.state.deadline - (s.endedAt || Date.now())) : null, solved: s.solved, trophy: s.trophy, now: Date.now(), hints: s.hints, hint: s.hint,
      seconds: Math.round(((s.endedAt || Date.now()) - s.startedAt) / 1000),
      puzzle: game.public ? game.public(p, seat) : p,
      turn: game.turn ? game.turn(p, s.state) : null,
    },
  };
}
function stop(s) {
  clearTimeout(s?.timer);
  clearInterval(s?.loop);
}

async function finish(e, s) {
  if (s.state.dead) { s.endedAt ||= Date.now(); stop(s); return; }
  if (s.solved || !GAMES[s.gameId].solved(s.puzzle, s.state)) return;
  s.solved = true;
  s.endedAt = Date.now();
  stop(s);
  const best = e.room.progress[s.gameId] || 0;
  if (s.level > best) {
    e.room.progress = { ...e.room.progress, [s.gameId]: s.level };
    if (TROPHIES.includes(s.level)) s.trophy = s.level;
    await saveRoom(e.room);
  }
}

// Countdown for the bomb.
function arm(e, s) {
  clearTimeout(s.timer);
  s.timer = setTimeout(() => {
    if (e.session !== s || s.solved || s.state.dead) return;
    s.state.dead = 'time';
    s.endedAt = Date.now();
    broadcast(e);
  }, s.state.deadline - Date.now());
}

const broadcast = (e) => e.sockets.forEach((id, i) => id && io.to(id).emit('room', snapshot(e, i)));

io.on('connection', (socket) => {
  const ip = (socket.handshake.headers['x-forwarded-for'] || socket.handshake.address).split(',').pop().trim();
  let code = null, seat = null;

  // Every handler replies through `ack`, with { error } on failure.
  const on = (event, fn) => socket.on(event, async (data, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try { reply((await fn(data || {})) || {}); }
    catch (err) { console.error(event, err); reply({ error: 'Something went wrong. Try again.' }); }
  });

  function sit(e, i) {
    if (code && code !== e.room.code) leave();
    const old = e.sockets[i];
    code = e.room.code; seat = i;
    e.sockets[i] = socket.id;
    if (old && old !== socket.id) io.sockets.sockets.get(old)?.disconnect(true);
    socket.join(code);
    setImmediate(() => { broadcast(e); socket.emit('chat', e.chat || []); });
    return { code, seat, token: e.room.players[i].token };
  }

  function leave() {
    const e = live.get(code);
    if (e && e.sockets[seat] === socket.id) { e.sockets[seat] = null; broadcast(e); }
    socket.leave(code);
    code = seat = null;
  }

  on('create', async ({ name, password }) => {
    name = clean(name, 16); password = clean(password, 64);
    if (!name || password.length < 4) return { error: 'Enter your name and a password of 4+ characters' };
    if (tooMany(ip)) return { error: 'Too many tries. Wait a minute.' };
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let c;
    do c = Array.from({ length: 6 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
    while (await findRoom(c));
    const room = { code: c, passHash: await bcrypt.hash(password, 10), players: [{ name, token: crypto.randomUUID() }], progress: {} };
    await saveRoom(room);
    return sit(await entry(c), 0);
  });

  on('join', async ({ name, password, code: c }) => {
    name = clean(name, 16); password = clean(password, 64); c = clean(c, 6).toUpperCase();
    if (tooMany(ip)) return { error: 'Too many tries. Wait a minute.' };
    const e = await entry(c);
    if (!e || !(await bcrypt.compare(password, e.room.passHash))) return { error: 'Wrong room code or password' };
    // The same name gets its old seat back (for example on a new phone).
    let i = e.room.players.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
    if (i < 0) {
      if (!name) return { error: 'Enter your name' };
      if (e.room.players.length >= 2) return { error: 'This room already has two players. Use your original name.' };
      i = e.room.players.push({ name, token: crypto.randomUUID() }) - 1;
      await saveRoom(e.room);
    }
    return sit(e, i);
  });

  on('resume', async ({ code: c, token }) => {
    const e = await entry(clean(c, 6));
    const i = e ? e.room.players.findIndex((p) => p.token === token) : -1;
    return i < 0 ? { error: 'Session expired' } : sit(e, i);
  });

  on('leave', () => leave());

  const current = () => {
    const e = live.get(code);
    return e && e.sockets[seat] === socket.id ? e : null;
  };
  const together = (e) => e.sockets[0] && e.sockets[1];

  on('start', ({ gameId, level }) => {
    const e = current();
    if (!e) return { error: 'Join a room first' };
    if (!together(e)) return { error: 'Both players need to be online' };
    if (!Object.hasOwn(GAMES, gameId) || !Number.isInteger(level) || level < 1 || level > LEVELS) return { error: 'Unknown level' };
    if (level > (e.room.progress[gameId] || 0) + 1) return { error: 'That level is still locked' };
    const game = GAMES[gameId];
    const p = puzzle(gameId, level, game.random ? crypto.randomUUID() : '');
    stop(e.session);
    const s = { id: crypto.randomUUID(), gameId, level, puzzle: p, state: game.start(p), solved: false, trophy: null, startedAt: Date.now(), hints: 3, hint: null };
    e.session = s;
    if (s.state.deadline) arm(e, s);
    if (game.tick) {
      let last = Date.now();
      s.loop = setInterval(() => {
        const now = Date.now(), paused = together(e) ? 0 : now - last;
        last = now;
        // Nobody left in the room: drop the game.
        if (!e.sockets[0] && !e.sockets[1]) { stop(s); e.session = null; return; }
        if (game.tick(p, s.state, now, paused)) { finish(e, s); broadcast(e); }
      }, 200);
    }
    broadcast(e);
  });

  on('move', async (data) => {
    const e = current();
    const s = e?.session;
    if (!s || s.solved) return;
    if (!together(e)) return { error: 'Waiting for your partner' };
    const game = GAMES[s.gameId], p = s.puzzle;
    const error = game.move(p, s.state, data, seat);
    if (error) return { error };
    s.hint = null;
    await finish(e, s);
    broadcast(e);
  });

  on('hint', async () => {
    const e = current(), s = e?.session;
    if (!s || s.solved || s.state.dead) return;
    if (!together(e)) return { error: 'Waiting for your partner' };
    if (!s.hints) return { error: 'No hints left on this level' };
    const { move, penalty, ...hint } = GAMES[s.gameId].hint(s.puzzle, s.state, seat, e.room.players.map((pl) => pl.name));
    s.hints--;
    s.hint = hint;
    if (penalty) { s.state.deadline -= penalty; arm(e, s); }
    broadcast(e);
  });

  on('quit', () => { const e = current(); if (e) { stop(e.session); e.session = null; broadcast(e); } });

  // Chat lives in memory only: the last 50 messages per room.
  let lastChat = 0;
  on('chat', ({ text }) => {
    const e = current();
    text = clean(text, 200);
    if (!e || !text) return;
    if (Date.now() - lastChat < 300) return { error: 'Slow down a little' };
    lastChat = Date.now();
    e.chat = [...(e.chat || []), { id: crypto.randomUUID(), seat, text }].slice(-50);
    io.to(code).emit('chat', e.chat);
  });

  on('react', ({ emoji }) => {
    if (current() && ['👍', '🤔', '🎉', '🙈', '⏳', '❤️'].includes(emoji)) socket.to(code).emit('react', emoji);
  });

  socket.on('disconnect', () => code && leave());
});

await connect(process.env.MONGODB_URI);
const port = process.env.PORT || 4000;
server.listen(port, () => console.log(`Duet Puzzle Club on :${port}`));
