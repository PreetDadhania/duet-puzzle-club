import { useEffect, useRef, useState } from 'react';
import { play } from './fx.js';

const ZONES = ['#ff8a7a', '#ffc457', '#5fd6b5', '#7aa8ff', '#c99bff', '#ff9bd2', '#a8d86e', '#6fd3ee', '#d9b38c'];
const grid = (n) => ({ gridTemplateColumns: `repeat(${n}, 1fr)`, '--n': n });
const cellAt = (e) => {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-cell]');
  return el ? Number(el.dataset.cell) : null;
};

function Trail({ puzzle: p, state, turn, seat, move }) {
  const drawing = useRef(false);
  const last = useRef(null);
  const head = state.path[state.path.length - 1];
  const xy = (c) => [(c % p.n) + 0.5, Math.floor(c / p.n) + 0.5];
  // Dragging only extends; tapping an earlier cell rewinds.
  const drag = (e) => {
    const c = cellAt(e);
    if (!drawing.current || c === null || c === last.current || turn !== seat) return;
    last.current = c;
    if (!state.path.includes(c)) move({ cell: c });
  };
  return (
    <div className="board trail" style={grid(p.n)} onPointerMove={drag}
      onPointerUp={() => (drawing.current = false)} onPointerCancel={() => (drawing.current = false)}>
      {Array.from({ length: p.n * p.n }, (_, i) => (
        <div key={i} data-cell={i} className={`cell ${state.path.includes(i) ? 'on' : ''} ${i === head ? 'head' : ''}`}
          onPointerDown={(e) => {
            e.target.releasePointerCapture?.(e.pointerId);
            drawing.current = true; last.current = i;
            if (i !== head) move({ cell: i });
          }}>
          {p.numbers[i] && <span className={`num p${(p.numbers[i] - 1) % 2}`}>{p.numbers[i]}</span>}
        </div>
      ))}
      <svg viewBox={`0 0 ${p.n} ${p.n}`}>
        <polyline points={state.path.map((c) => xy(c).join(',')).join(' ')} />
        {p.walls.map((w) => {
          const [a, b] = w.split('-').map(Number);
          const [x, y] = xy(a);
          return b === a + 1
            ? <line key={w} x1={x + 0.5} x2={x + 0.5} y1={y - 0.5} y2={y + 0.5} />
            : <line key={w} x1={x - 0.5} x2={x + 0.5} y1={y + 0.5} y2={y + 0.5} />;
        })}
      </svg>
    </div>
  );
}

function Sudoku({ puzzle: p, state, seat, move }) {
  const [sel, setSel] = useState(null);
  const [bw, bh] = p.box;
  const clash = (i) => state.grid[i] && state.grid.some((v, j) => {
    if (i === j || v !== state.grid[i]) return false;
    const [x, y, a, b] = [i % p.n, Math.floor(i / p.n), j % p.n, Math.floor(j / p.n)];
    return x === a || y === b || (Math.floor(x / bw) === Math.floor(a / bw) && Math.floor(y / bh) === Math.floor(b / bh));
  });
  return (
    <>
      <div className="board sudoku" style={grid(p.n)}>
        {state.grid.map((v, i) => (
          <button key={i} data-cell={i} onClick={() => !p.givens[i] && setSel(i)}
            className={`cell ${p.givens[i] ? 'given' : p.owner[i] === seat ? 'mine' : 'theirs'} ${sel === i ? 'sel' : ''} ${clash(i) ? 'bad' : ''} ${(i % p.n) % bw === bw - 1 && i % p.n < p.n - 1 ? 'br' : ''} ${Math.floor(i / p.n) % bh === bh - 1 && i < p.n * (p.n - 1) ? 'bb' : ''}`}>
            {v || ''}
          </button>
        ))}
      </div>
      <div className="pad" style={grid(p.n === 6 ? 7 : 5)}>
        {Array.from({ length: p.n + 1 }, (_, v) => (
          <button key={v} disabled={sel === null} onClick={() => move({ cell: sel, value: (v + 1) % (p.n + 1) })}>
            {v === p.n ? '⌫' : v + 1}
          </button>
        ))}
      </div>
    </>
  );
}

function Merge({ puzzle: p, state, move }) {
  const [sel, setSel] = useState(null);
  const down = useRef(null);
  useEffect(() => setSel(null), [state.turn]);
  const up = (e) => {
    const to = cellAt(e), from = down.current;
    down.current = null;
    if (to === null || from === null) return;
    if (to !== from) { move({ from, to }); return setSel(null); }
    if (sel === null || sel === to) return setSel(sel === to || !state.cells[to] ? null : to);
    move({ from: sel, to });
    setSel(null);
  };
  return (
    <div className="board merge" style={grid(p.n)} onPointerUp={up}>
      {state.cells.map((v, i) => (
        <div key={i} data-cell={i} className={`cell ${v ? `tile t${Math.log2(v) % 6}` : ''} ${sel === i ? 'sel' : ''}`}
          onPointerDown={(e) => { e.target.releasePointerCapture?.(e.pointerId); down.current = i; }}>
          {v || ''}
        </div>
      ))}
    </div>
  );
}

function Quilt({ puzzle: p, state, seat, move }) {
  const [drag, setDrag] = useState(null);
  const owner = {};
  Object.entries(state.rects).forEach(([k, cells]) => cells.forEach((c) => (owner[c] = Number(k))));
  const inDrag = (i) => {
    if (!drag) return false;
    const [a, b] = drag, x = i % p.n, y = Math.floor(i / p.n);
    const xs = [a % p.n, b % p.n], ys = [Math.floor(a / p.n), Math.floor(b / p.n)];
    return x >= Math.min(...xs) && x <= Math.max(...xs) && y >= Math.min(...ys) && y <= Math.max(...ys);
  };
  return (
    <div className="board quilt" style={grid(p.n)}
      onPointerMove={(e) => { const c = cellAt(e); if (drag && c !== null && c !== drag[1]) setDrag([drag[0], c]); }}
      onPointerUp={() => { if (drag) move({ from: drag[0], to: drag[1] }); setDrag(null); }}
      onPointerCancel={() => setDrag(null)}>
      {Array.from({ length: p.n * p.n }, (_, i) => {
        const k = p.clues.findIndex((c) => c.cell === i);
        return (
          <div key={i} data-cell={i} className={`cell ${inDrag(i) ? 'sel' : ''}`}
            style={owner[i] === undefined ? null : { background: ZONES[owner[i] % ZONES.length] }}
            onPointerDown={(e) => { e.target.releasePointerCapture?.(e.pointerId); setDrag([i, i]); }}>
            {k >= 0 && <span className={`num p${k % 2} ${k % 2 === seat ? '' : 'dim'}`}>{p.clues[k].area}</span>}
          </div>
        );
      })}
    </div>
  );
}

function Weave({ puzzle: p, state, turn, seat, move }) {
  const [trace, setTrace] = useState([]);
  const drawing = useRef(false);
  const used = {};
  state.found.forEach((f) => f.cells.forEach((c) => (used[c] = f.slot)));
  const near = (a, b) => Math.abs((a % p.n) - (b % p.n)) + Math.abs(Math.floor(a / p.n) - Math.floor(b / p.n)) === 1;
  const extend = (c) => setTrace((t) => {
    if (c === null || c === undefined || used[c] !== undefined) return t;
    if (t.length > 1 && t[t.length - 2] === c) return t.slice(0, -1);
    return !t.includes(c) && near(t[t.length - 1], c) ? [...t, c] : t;
  });
  const end = () => {
    if (drawing.current && trace.length > 2) move({ cells: trace });
    drawing.current = false;
    setTrace([]);
  };
  return (
    <>
      <p className="word">{trace.map((c) => p.letters[c]).join('') || '\u00a0'}</p>
      <div className="board weave" style={grid(p.n)} onPointerMove={(e) => drawing.current && extend(cellAt(e))}
        onPointerUp={end} onPointerCancel={end}>
        {p.letters.map((l, i) => (
          <div key={i} data-cell={i} className={`cell ${trace.includes(i) ? 'sel' : ''}`}
            style={used[i] === undefined ? null : { background: ZONES[used[i] % ZONES.length], color: '#1d1740' }}
            onPointerDown={(e) => {
              e.target.releasePointerCapture?.(e.pointerId);
              if (used[i] !== undefined || turn !== seat) return;
              drawing.current = true;
              setTrace([i]);
            }}>{l}</div>
        ))}
      </div>
      <div className="row">
        {p.slots.map((slot, i) => {
          const f = state.found.find((x) => x.slot === i);
          return (
            <button key={i} className="ghost slot" disabled={!f} onClick={() => move({ remove: i })}>
              {f ? `${f.word} ✕` : `${slot.first || '_'} ${'_ '.repeat(slot.length - 1)}`}
            </button>
          );
        })}
      </div>
    </>
  );
}

function Secret({ puzzle: p, state, turn, seat, move }) {
  return (
    <>
      <p className="muted center">{turn === seat ? 'Walk one step. Listen to your partner!' : `Tap cells to warn your partner (${state.flags.length}/${p.flagLimit} flags)`} · Falls: {state.falls}</p>
      <div className="board" style={grid(p.n)}>
        {Array.from({ length: p.n * p.n }, (_, i) => (
          <button key={i} data-cell={i} className={`cell ${p.traps.includes(i) ? 'trap' : ''} ${state.boom === i ? 'bad' : ''}`} onClick={() => move({ cell: i })} aria-label={`cell ${i + 1}`}>
            {state.pos === i ? '🧭' : state.boom === i ? '💥' : state.flags.includes(i) ? '⚠️' : p.traps.includes(i) ? '🕳️' : i === p.goal ? '🏁' : ''}
          </button>
        ))}
      </div>
    </>
  );
}

function Vault({ puzzle: p, state, turn, seat, move }) {
  const [text, setText] = useState('');
  useEffect(() => setText(''), [state.guesses.length]);
  const press = (k) => setText((t) => (k === '⌫' ? t.slice(0, -1) : (t + k).slice(0, p.n)));
  return (
    <div>
      <div className="card">
        <strong>🔍 Your secret clues</strong>
        <ul className="clues">{p.clues.map((c) => <li key={c.text}>{c.text}</li>)}</ul>
        <p className="muted">Your partner has the other half. Share them!</p>
      </div>
      <div className="slots">{Array.from({ length: p.n }, (_, i) => <b key={i} className={state.known[i] !== undefined ? 'known' : ''}>{text[i] ?? state.known[i] ?? '?'}</b>)}</div>
      <p className="muted center">Attempts left: {p.tries - state.guesses.length}</p>
      {state.guesses.map((g, i) => <p key={i} className="guess"><b>{g.guess}</b><span>✅ {g.exact} in place · 🔄 {g.near} misplaced</span></p>)}
      <div className="keys five">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((k) => <button key={k} onClick={() => press(k)}>{k}</button>)}</div>
      <div className="row">
        <button className="ghost" onClick={() => press('⌫')}>⌫</button>
        <button className="primary" disabled={turn !== seat || text.length !== p.n} onClick={() => move({ guess: text })}>Crack it</button>
      </div>
    </div>
  );
}

// A bar that drains until the server's expiry time.
const Drain = ({ item, now }) => (
  <span className="drain"><i key={`${item.id}-${item.expires}`} style={{ animationDuration: `${item.total}ms`, animationDelay: `${item.expires - now - item.total}ms` }} /></span>
);

function Panic({ puzzle: p, state, seat, now, move }) {
  const order = state.orders[seat];
  return (
    <div>
      <p className="muted center">{'❤️'.repeat(Math.max(0, state.lives))} · {state.done}/{p.goal} orders</p>
      <div className="card order"><small>SHOUT THIS OUT</small><h2>{order.text}</h2><Drain item={order} now={now} /></div>
      <div className="panel">
        {state.panels[seat].map((c, i) => (
          <div key={c.name} className="card">
            <strong>{c.name}</strong>
            {c.type === 'button' && <button className="smash" onClick={() => move({ index: i, value: 1 })}>SMASH</button>}
            {c.type === 'switch' && <div className="keys two">{[0, 1].map((v) => <button key={v} className={c.value === v ? 'lit' : ''} onClick={() => move({ index: i, value: v })}>{v ? 'ON' : 'OFF'}</button>)}</div>}
            {c.type === 'dial' && <div className="keys two">{[1, 2, 3, 4].map((v) => <button key={v} className={c.value === v ? 'lit' : ''} onClick={() => move({ index: i, value: v })}>{v}</button>)}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Neon({ puzzle: p, state, seat, now, move }) {
  return (
    <div>
      <p className="muted center">{'❤️'.repeat(Math.max(0, state.lives))} · Score {state.score}/{p.goal}</p>
      <p className="center">Yours: <b className={`dot p${seat}`} /> · Both: ⭐ · Never: 💀</p>
      <div className="board neon" style={grid(p.n)}>
        {Array.from({ length: p.n * p.n }, (_, i) => {
          const t = state.targets.find((x) => x.cell === i);
          return (
            <button key={i} className="cell" onPointerDown={() => t && move({ cell: i })} aria-label={`cell ${i + 1}`}>
              {t && <span key={t.id} className={`orb ${t.kind}`}>{t.kind === 'virus' ? '💀' : t.kind === 'duo' ? (t.taps.length ? '✨' : '⭐') : ''}<Drain item={t} now={now} /></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SYMBOL_STYLE = { fontVariantEmoji: 'text' };
const Lamp = ({ color }) => <span className={`lamp ${color}`}>{color}</span>;

function Module({ m, i, done, entry, role, move }) {
  const press = (value) => move({ module: i, value });
  const defuser = role === 'defuser';
  let body;
  if (m.type === 'wires') {
    body = defuser
      ? m.wires.map((c, k) => <button key={k} className={`wire ${c} ${entry.includes(k) ? 'cut' : ''}`} onClick={() => press(k)}><b>{k + 1}</b><i />{c}</button>)
      : <ol>{m.rules.map((t) => <li key={t}>{t}</li>)}</ol>;
  } else if (m.type === 'symbols') {
    body = defuser
      ? <div className="keys two">{m.symbols.map((s, k) => <button key={k} className={entry.includes(k) ? 'lit' : ''} style={SYMBOL_STYLE} onClick={() => press(k)}>{s}</button>)}</div>
      : <><p className="muted">Find the one column with all four symbols. Press them from top to bottom.</p>
          <div className="columns">{m.columns.map((c, k) => <div key={k}>{c.map((s) => <span key={s} style={SYMBOL_STYLE}>{s}</span>)}</div>)}</div></>;
  } else if (m.type === 'code') {
    body = defuser
      ? <><div className="lamps">{m.lamps.map((c, k) => <Lamp key={k} color={c} />)}</div>
          <p className="screen">{m.lamps.map((_, k) => entry[k] ?? '–').join(' ')}</p>
          <div className="keys five">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((v) => <button key={v} onClick={() => press(v)}>{v}</button>)}</div></>
      : <>{m.notes.map((t) => <p key={t}>{t}</p>)}<div className="lamps">{m.table.map(([c, d]) => <span key={c}><Lamp color={c} /> = <b>{d}</b></span>)}</div></>;
  } else {
    body = defuser
      ? <><div className="keys five">{m.lamps.map((c, k) => <div key={k}><Lamp color={c} /><button className={entry.includes(k) ? 'lit' : ''} onClick={() => press(k)}>{entry.includes(k) ? '▲' : '▼'}</button></div>)}</div>
          <button className="ghost" onClick={() => press(9)}>Confirm switches</button></>
      : m.notes.map((t) => <p key={t}>{t}</p>);
  }
  const title = { wires: 'Wires', symbols: 'Keypad', code: 'Code lock', switches: 'Switches' }[m.type];
  return (
    <div className={`card module ${done ? 'done' : ''}`}>
      <strong>{i + 1}. {title} {done && '✅'}</strong>
      {body}
    </div>
  );
}

function Defuse({ puzzle: p, state, left, move }) {
  const [ms, setMs] = useState(left);
  useEffect(() => {
    const end = Date.now() + left;
    setMs(left);
    if (state.dead || state.done.every(Boolean)) return;
    const t = setInterval(() => setMs(Math.max(0, end - Date.now())), 250);
    return () => clearInterval(t);
  }, [left, state]);
  const sec = Math.ceil(ms / 1000);
  useEffect(() => { if (sec > 0 && sec <= 10 && !state.dead) play('tick'); }, [sec]);
  return (
    <div>
      <div className={`fuse ${sec <= 20 ? 'hot' : ''}`}>
        <b>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</b>
        <span>{'✖'.repeat(state.strikes)}{'·'.repeat(Math.max(0, p.maxStrikes - state.strikes))}</span>
      </div>
      <p className="muted center">{p.role === 'defuser' ? `You have the bomb. Serial ${p.serial}. Describe what you see!` : 'You have the manual. Ask questions, then give orders!'}</p>
      {p.modules.map((m, i) => <Module key={i} i={i} m={m} role={p.role} done={state.done[i]} entry={state.entry[i]} move={move} />)}
    </div>
  );
}

function Laser({ puzzle: p, state, seat, move }) {
  const xy = (c) => [(c % p.n) + 0.5, Math.floor(c / p.n) + 0.5];
  const out = [[1, 0], [0, 1], [-1, 0], [0, -1]][p.exit.dir];
  const [ex, ey] = xy(p.exit.cell);
  const points = [[0, p.row + 0.5], ...state.path.map(xy)];
  return (
    <div className="laser">
      <div className="board" style={grid(p.n)}>
        {Array.from({ length: p.n * p.n }, (_, i) => {
          const m = p.mirrors.indexOf(i);
          return (
            <button key={i} data-cell={i} className={`cell ${m >= 0 ? (p.owner[m] === seat ? 'mirror mine' : 'mirror') : ''}`} onClick={() => m >= 0 && move({ cell: i })} aria-label={`cell ${i + 1}`}>
              {m >= 0 ? <span className={`glass r${state.rot[m]}`} /> : p.crystals.includes(i) ? <span className={state.lit.includes(i) ? 'gem lit' : 'gem'}>◆</span> : ''}
            </button>
          );
        })}
        <svg viewBox={`0 0 ${p.n} ${p.n}`}>
          <polyline points={points.map((q) => q.join(',')).join(' ')} />
          <circle cx={0.08} cy={p.row + 0.5} r={0.16} />
          <circle className={state.hit ? 'target hit' : 'target'} cx={ex + out[0] * 0.42} cy={ey + out[1] * 0.42} r={0.17} />
        </svg>
      </div>
      <p className="muted center">Crystals {state.lit.length}/{p.crystals.length} · {state.hit ? 'Target reached' : 'Target dark'}</p>
    </div>
  );
}

export const GAMES = {
  trail: { name: 'Number Trail', icon: '➰', color: '#ff6b81', Board: Trail,
    how: 'Draw one path through every cell, hitting the numbers in order. You take turns: the drawer changes at each number. Tap an earlier cell to rewind.' },
  sudoku: { name: 'Duo Sudoku', icon: '▦', color: '#3fd0b0', Board: Sudoku,
    how: 'Every row, column and box holds each number once. The empty cells are split between you: fill your highlighted ones.' },
  merge: { name: 'Twin Merge', icon: '⊕', color: '#8f7bff', Board: Merge,
    how: 'Drag a tile onto an equal neighbour (up, down, left, right) to combine them. Take turns until one tile is left. Stuck? Restart.' },
  quilt: { name: 'Quilt', icon: '▤', color: '#ff9bd2', Board: Quilt,
    how: 'Drag from corner to corner to sew rectangles. Each holds one number equal to its size. You sew only your colour of numbers. Tap your patch to remove it.' },
  weave: { name: 'Word Weave', icon: '🔤', color: '#6fd3ee', Board: Weave,
    how: 'Slide through neighbouring letters to find the hidden words; together they use every letter. You each know different first letters, so share them. Take turns. Tap a found word to undo it.' },
  secret: { name: 'Secret Map', icon: '🧭', color: '#a8d86e', Board: Secret,
    how: 'Reach the flag from the top-left. You see only half the traps. The walker takes one step while the partner flags dangers, then you swap. A trap sends you back.' },
  defuse: { name: 'Defuse Duo', icon: '⏱️', color: '#ff4d5e', Board: Defuse, hot: true,
    how: 'One of you sees the bomb, the other the manual. Talk or chat to solve every module before time runs out. Roles swap each level. Keep your screen to yourself.' },
  laser: { name: 'Laser Relay', icon: '🔺', color: '#35e0ff', Board: Laser, hot: true,
    how: 'Tap your glowing mirrors to steer the beam through every crystal into the ring target. Your partner controls the other mirrors.' },
  vault: { name: 'Vault Hack', icon: '🕵️', color: '#ffd23f', Board: Vault, hot: true,
    how: 'A clue mystery. You each get different clues about one secret code. Share them, reason it out, then take turns guessing before attempts run out.' },
  panic: { name: 'Panic Panel', icon: '🚨', color: '#ff7a1a', Board: Panic, hot: true,
    how: 'Your order is usually for a control on your partner’s screen. Shout it out and obey theirs, fast. Wrong taps and late orders cost a life.' },
  neon: { name: 'Neon Storm', icon: '⚡', color: '#d65bff', Board: Neon, hot: true,
    how: 'Smash orbs of your colour before they vanish. Star orbs need both of you. Never touch a skull.' },
};
