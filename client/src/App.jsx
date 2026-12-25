import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { GAMES } from './boards.jsx';
import Chat from './Chat.jsx';
import { fx, play as sound } from './fx.js';

const socket = io();
const TROPHIES = [[10, '🥉', 'Bronze'], [25, '🥈', 'Silver'], [50, '🥇', 'Gold'], [90, '💎', 'Diamond'], [100, '🏆', 'Legend']];
const saved = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function App() {
  const [me, setMe] = useState(null);
  const [room, setRoom] = useState(null);
  const [online, setOnline] = useState(socket.connected);
  const [tab, setTab] = useState('games');
  const [pick, setPick] = useState(null);
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useState(saved.get('theme') || 'dark');
  const timer = useRef();
  const [audio, setAudio] = useState(saved.get('sound') !== false);
  useEffect(() => { fx.on = audio; saved.set('sound', audio); }, [audio]);

  const say = (text) => {
    setToast(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 2200);
  };
  const send = (event, data) => new Promise((done) => {
    socket.timeout(8000).emit(event, data, (err, res) => {
      const out = err ? { error: 'No connection. Try again.' } : res;
      if (out.error) { say(out.error); sound('error'); }
      done(out);
    });
  });
  const seated = (res) => {
    if (res.error) return;
    saved.set('seat', res);
    setMe(res);
  };
  const exit = () => { socket.emit('leave'); saved.set('seat', null); setMe(null); setRoom(null); setPick(null); };

  useEffect(() => { document.documentElement.dataset.theme = theme; saved.set('theme', theme); }, [theme]);
  useEffect(() => {
    // Runs on first load and after every reconnect, so a locked phone rejoins by itself.
    const resume = async () => {
      setOnline(true);
      const s = saved.get('seat');
      if (!s) return;
      const res = await send('resume', s);
      if (res.error === 'Session expired') exit(); else seated(res);
    };
    const offline = () => setOnline(false);
    socket.on('connect', resume);
    socket.on('disconnect', offline);
    socket.on('room', setRoom);
    socket.on('react', (e) => { say(`Partner: ${e}`); sound('chat'); });
    if (socket.connected) resume();
    return () => ['connect', 'disconnect', 'room', 'react'].forEach((ev) => socket.off(ev));
  }, []);

  const inGame = me && room?.session;
  return (
    <main style={{ '--accent': GAMES[room?.session?.gameId || pick]?.color || '#8f7bff' }}>
      {!online && <div className="banner">Reconnecting…</div>}
      {me && room && <Chat socket={socket} seat={me.seat} names={room.players.map((p) => p.name)} send={send} />}
      {toast && <div className="toast" role="status">{toast}</div>}
      {!me || !room ? <Lobby send={send} seated={seated} />
        : inGame ? <Play room={room} seat={me.seat} send={send} />
        : (
          <>
            <Header room={room} />
            {tab === 'games' && (pick
              ? <Levels room={room} id={pick} back={() => setPick(null)} start={(level) => send('start', { gameId: pick, level })} />
              : <Home room={room} open={setPick} />)}
            {tab === 'trophies' && <Trophies room={room} />}
            {tab === 'room' && (
              <section className="card center">
                <p className="muted">Room code</p>
                <h1 className="code">{room.code}</h1>
                <p className="muted">Send this code and your password to your partner.</p>
                <button className="primary" onClick={() => navigator.clipboard?.writeText(room.code).then(() => say('Code copied'))}>Copy code</button>
                <button className="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀️ Light mode' : '🌙 Dark mode'}</button>
                <button className="ghost" onClick={() => setAudio(!audio)}>{audio ? '🔊 Sound and vibration on' : '🔇 Sound and vibration off'}</button>
                <button className="ghost" onClick={exit}>Leave room</button>
                <p className="muted">To install: open your browser menu and choose “Add to Home screen”.</p>
              </section>
            )}
            <nav>
              {[['games', '🎮', 'Games'], ['trophies', '🏆', 'Trophies'], ['room', '🔑', 'Room']].map(([k, i, label]) => (
                <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{i}</span>{label}</button>
              ))}
            </nav>
          </>
        )}
    </main>
  );
}

function Lobby({ send, seated }) {
  const [join, setJoin] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    seated(await send(join ? 'join' : 'create', Object.fromEntries(new FormData(e.target))));
    setBusy(false);
  };
  return (
    <section className="lobby">
      <div className="orbs"><i /><i /></div>
      <h1>Duet<br />Puzzle Club</h1>
      <p className="muted">Two players. One board. 1100 levels.</p>
      <form className="card" onSubmit={submit}>
        <div className="seg">
          <button type="button" className={!join ? 'on' : ''} onClick={() => setJoin(false)}>Create room</button>
          <button type="button" className={join ? 'on' : ''} onClick={() => setJoin(true)}>Join room</button>
        </div>
        <input name="name" placeholder="Your name" maxLength={16} required autoComplete="nickname" />
        {join && <input name="code" placeholder="Room code" maxLength={6} required autoCapitalize="characters" autoComplete="off" />}
        <input name="password" type="password" placeholder="Room password (4+ characters)" minLength={4} maxLength={64} required />
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : join ? 'Join partner' : 'Create room'}</button>
      </form>
    </section>
  );
}

const Header = ({ room }) => (
  <header>
    {[0, 1].map((i) => {
      const p = room.players[i];
      return (
        <div key={i} className={`player p${i} ${p?.online ? '' : 'off'}`}>
          <b>{p ? p.name[0].toUpperCase() : '?'}</b>
          <div><strong>{p?.name || 'Waiting…'}</strong><small>{p?.online ? 'online' : p ? 'away' : `code ${room.code}`}</small></div>
        </div>
      );
    })}
  </header>
);

const Home = ({ room, open }) => (
  <section className="tiles">
    {Object.entries(GAMES).sort((a, b) => !!b[1].hot - !!a[1].hot).map(([id, g]) => {
      const done = room.progress[id] || 0;
      return (
        <button key={id} className="tile-card" style={{ '--accent': g.color }} onClick={() => open(id)}>
          {g.hot && <em className="hot-tag">INTENSE</em>}
          <span className="icon">{g.icon}</span>
          <strong>{g.name}</strong>
          <small>{done} / 100 levels</small>
          <span className="bar"><i style={{ width: `${done}%` }} /></span>
        </button>
      );
    })}
  </section>
);

function Levels({ room, id, back, start }) {
  const done = room.progress[id] || 0;
  const next = useRef();
  useEffect(() => { next.current?.scrollIntoView({ block: 'center' }); }, []);
  const ready = room.players.length === 2 && room.players.every((p) => p.online);
  return (
    <section>
      <div className="bar-top"><button className="ghost" onClick={back}>← Games</button><h2>{GAMES[id].name}</h2></div>
      <p className="muted">{ready ? GAMES[id].how : 'Levels open when both players are online.'}</p>
      <div className="path">
        {Array.from({ length: 100 }, (_, i) => i + 1).map((l) => {
          const trophy = TROPHIES.find((t) => t[0] === l);
          return (
            <button key={l} ref={l === Math.min(done + 1, 100) ? next : null} disabled={l > done + 1 || !ready}
              className={l <= done ? 'done' : l === done + 1 ? 'next' : ''}
              style={{ transform: `translateX(${Math.round(Math.sin(l / 1.7) * 90)}px)` }} onClick={() => start(l)}>
              {l}{trophy && <em>{trophy[1]}</em>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

const Trophies = ({ room }) => (
  <section>
    <h2>Shared trophy shelf</h2>
    <p className="muted">Every trophy belongs to both of you.</p>
    {Object.entries(GAMES).map(([id, g]) => (
      <div key={id} className="card shelf" style={{ '--accent': g.color }}>
        <strong>{g.icon} {g.name}</strong>
        <div>
          {TROPHIES.map(([level, icon, label]) => (
            <figure key={level} className={(room.progress[id] || 0) >= level ? '' : 'locked'}>
              <span>{icon}</span><figcaption>{label}<br />Lv {level}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    ))}
  </section>
);

function Play({ room, seat, send }) {
  const s = room.session;
  const g = GAMES[s.gameId];
  const live = s.gameId === 'panic' || s.gameId === 'neon';
  // Make the hinted cells glow (re-applied after every render).
  useEffect(() => {
    document.querySelectorAll('.board [data-cell]').forEach((el) => el.classList.toggle('hinted', !!s.hint?.cells?.includes(Number(el.dataset.cell))));
  });
  const partner = room.players[1 - seat];
  const [seconds, setSeconds] = useState(s.seconds);
  const [help, setHelp] = useState(s.level === 1);
  useEffect(() => {
    setSeconds(s.seconds);
    if (s.solved) return;
    const from = Date.now() - s.seconds * 1000;
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 500);
    return () => clearInterval(t);
  }, [s.gameId, s.level, s.seconds, s.solved]);

  const ready = partner?.online;
  const status = !ready ? 'Waiting for your partner to return…'
    : s.gameId === 'defuse' ? (s.puzzle.role === 'defuser' ? 'Role: defuser' : 'Role: expert')
    : live ? 'Go go go!' : s.turn === null ? 'Solve your part together' : s.turn === seat ? 'Your turn' : `${partner.name}'s turn`;
  const start = (level) => send('start', { gameId: s.gameId, level });
  const dead = s.state.dead;
  useEffect(() => { if (s.turn === seat && !s.solved) sound('turn'); }, [s.turn]);
  useEffect(() => { if (s.solved) sound('win'); }, [s.solved]);
  useEffect(() => { if (dead) sound('boom'); }, [dead]);
  const trophy = TROPHIES.find((t) => t[0] === s.trophy);

  return (
    <section className="play">
      <div className="bar-top">
        <button className="ghost" onClick={() => send('quit')} aria-label="Back">←</button>
        <div><h2>{g.name}</h2><small className="muted">Level {s.level} · {clock(seconds)}</small></div>
        <button className="ghost" onClick={() => setHelp(!help)} aria-label="How to play">?</button>
      </div>
      {help && <p className="card muted">{g.how}</p>}
      <div className={`status ${s.turn === seat ? 'go' : ''}`}>{status}</div>
      <g.Board key={s.id} left={s.left} now={s.now} hint={s.hint} puzzle={s.puzzle} state={s.state} turn={s.turn} seat={seat} move={(m) => send('move', m)} />
      {s.hint && <p className="card hint-text">💡 {s.hint.text}</p>}
      <div className="row">
        <button className="ghost hint-btn" disabled={!s.hints} onClick={() => send('hint')}>💡 Hint ({s.hints})</button>
        <button className="ghost" onClick={() => start(s.level)}>↻ Restart</button>
        {['👍', '🤔', '🙈', '❤️'].map((e) => <button key={e} className="ghost" onClick={() => send('react', { emoji: e })}>{e}</button>)}
      </div>
      {dead && (
        <div className="modal">
          <div className="card center">
            <div className="big">💥</div>
            <h2>{{ time: 'Out of time!', strikes: 'Too many mistakes!', lives: 'Out of lives!', guesses: 'Vault locked!' }[dead]}</h2>
            <p className="muted">A fresh round is waiting.</p>
            <button className="primary" onClick={() => start(s.level)}>Try again</button>
            <button className="ghost" onClick={() => send('quit')}>Level map</button>
          </div>
        </div>
      )}
      {s.solved && (
        <div className="modal">
          <div className="card center">
            <div className="big">{trophy ? trophy[1] : '🎉'}</div>
            <h2>{trophy ? `${trophy[2]} trophy unlocked!` : 'Solved together!'}</h2>
            <p className="muted">Level {s.level} in {clock(s.seconds)}{trophy ? ' · awarded to both of you' : ''}</p>
            {s.level < 100 && <button className="primary" onClick={() => start(s.level + 1)}>Next level</button>}
            <button className="ghost" onClick={() => send('quit')}>Level map</button>
          </div>
        </div>
      )}
    </section>
  );
}
