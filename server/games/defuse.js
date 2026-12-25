// Defuse Duo: one player sees the bomb, the other sees the manual. Talk fast.
const COLORS = ['red', 'blue', 'yellow', 'green', 'white'];
const SYMBOLS = ['☀', '☂', '☯', '♞', '⚓', '✈', '⚙', '☘', '♫', '⚡', '✿', '☾', '♜', '✂', '⚑', '☕', '♛', '✎'];

const pickOne = (a, r) => a[r.int(a.length)];
const sample = (a, k, r) => r.shuffle([...a]).slice(0, k);

function wires(level, r) {
  const count = level <= 30 ? 4 : level <= 70 ? 5 : 6;
  const list = Array.from({ length: count }, () => pickOne(COLORS, r));
  const rules = [];
  let answer = null;
  const ruleCount = level <= 40 ? 2 : 3;
  const colors = sample(COLORS, ruleCount, r);
  for (const c of colors) {
    const kind = r.int(3);
    const need = kind === 0 ? `there is no ${c} wire` : kind === 1 ? `there are 2 or more ${c} wires` : `the last wire is ${c}`;
    const match = kind === 0 ? !list.includes(c) : kind === 1 ? list.filter((x) => x === c).length >= 2 : list.at(-1) === c;
    // The colour to cut must be on every bomb this rule can apply to.
    const target = kind === 0 ? null : c;
    const pos = 1 + r.int(count);
    const text = target ? `If ${need}, cut the first ${target} wire.` : `If ${need}, cut wire number ${pos}.`;
    rules.push(text);
    if (answer === null && match) answer = target ? list.indexOf(target) : pos - 1;
  }
  const fallback = 1 + r.int(count);
  rules.push(`Otherwise, cut wire number ${fallback}.`);
  return { type: 'wires', view: { wires: list }, manual: { rules }, answer: [answer ?? fallback - 1] };
}

function symbols(level, r) {
  const show = sample(SYMBOLS, 4, r);
  const rest = SYMBOLS.filter((s) => !show.includes(s));
  const columns = [r.shuffle([...show, ...sample(rest, 2, r)])];
  const extra = level <= 30 ? 2 : level <= 70 ? 3 : 4;
  // Decoy columns hold at most 3 of the shown symbols, so only one column fits.
  for (let i = 0; i < extra; i++) columns.push(r.shuffle([...sample(show, level > 50 ? 3 : 2, r), ...sample(rest, level > 50 ? 3 : 4, r)]));
  const right = columns[0];
  const answer = [...show].sort((a, b) => right.indexOf(a) - right.indexOf(b)).map((s) => show.indexOf(s));
  return { type: 'symbols', view: { symbols: show }, manual: { columns: r.shuffle(columns) }, answer };
}

function code(level, r, serial) {
  const length = level <= 35 ? 3 : level <= 75 ? 4 : 5;
  const lamps = Array.from({ length }, () => pickOne(COLORS, r));
  const digits = sample([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], COLORS.length, r);
  const table = COLORS.map((c, i) => [c, digits[i]]);
  let answer = lamps.map((c) => digits[COLORS.indexOf(c)]);
  const notes = ['Each lamp colour stands for a digit. Enter them left to right.'];
  if (level > 15) {
    notes.push('If the last digit of the serial number is odd, enter them right to left.');
    if (Number(serial.at(-1)) % 2) answer = answer.reverse();
  }
  return { type: 'code', view: { lamps }, manual: { table, notes }, answer };
}

function switches(level, r, serial) {
  const lamps = Array.from({ length: 5 }, () => pickOne(COLORS, r));
  const up = sample(COLORS, 2 + r.int(2), r);
  const notes = [`Switch UP under these lamp colours: ${up.join(', ')}. All others stay DOWN.`];
  let answer = lamps.map((c) => (up.includes(c) ? 1 : 0));
  if (level > 45) {
    notes.push('If the serial number contains a vowel, flip the first and last switches.');
    if (/[AEIOU]/.test(serial)) { answer[0] ^= 1; answer[4] ^= 1; }
  }
  return { type: 'switches', view: { lamps }, manual: { notes }, answer };
}

export default {
  id: 'defuse',
  name: 'Defuse Duo',
  random: true, // a new bomb on every attempt, so answers cannot be memorised
  generate(level, r) {
    const serial = 'ABEKMRTUXZ'[r.int(10)] + 'ABEKMRTUXZ'[r.int(10)] + '-' + (100 + r.int(900));
    const count = level <= 10 ? 1 : level <= 30 ? 2 : level <= 60 ? 3 : level <= 85 ? 4 : 5;
    const makers = [wires, symbols, code, switches];
    const order = r.shuffle([...makers]);
    const modules = Array.from({ length: count }, (_, i) => order[i % order.length](level, r, serial));
    const time = count * (level <= 50 ? 75 : 60) + 30 - Math.floor(level / 5);
    return { n: 3, serial, modules, time, maxStrikes: level <= 60 ? 3 : 2, defuser: (level - 1) % 2 };
  },
  public(p, seat) {
    const defuser = seat === p.defuser;
    return {
      role: defuser ? 'defuser' : 'expert', serial: defuser ? p.serial : null, maxStrikes: p.maxStrikes,
      modules: p.modules.map((m) => ({ type: m.type, ...(defuser ? m.view : m.manual) })),
    };
  },
  start: (p) => ({ deadline: Date.now() + p.time * 1000, done: p.modules.map(() => false), entry: p.modules.map(() => []), strikes: 0, dead: null }),
  move(p, s, { module, value }, seat) {
    if (s.dead) return 'The bomb is gone. Try again.';
    if (Date.now() >= s.deadline) { s.dead = 'time'; return; }
    if (seat !== p.defuser) return 'Only the defuser can touch the bomb';
    const m = p.modules[module];
    if (!Number.isInteger(module) || !m || s.done[module]) return;
    if (!Number.isInteger(value) || value < 0 || value > 9) return 'Invalid';
    const entry = s.entry[module];
    const strike = () => {
      s.entry[module] = [];
      if (++s.strikes >= p.maxStrikes) s.dead = 'strikes';
    };
    if (m.type === 'wires') {
      if (value >= m.view.wires.length || entry.includes(value)) return;
      entry.push(value);
      if (value === m.answer[0]) s.done[module] = true;
      else if (++s.strikes >= p.maxStrikes) s.dead = 'strikes';
    } else if (m.type === 'symbols') {
      if (value > 3 || entry.includes(value)) return;
      if (m.answer[entry.length] !== value) return strike();
      entry.push(value);
      s.done[module] = entry.length === 4;
    } else if (m.type === 'code') {
      entry.push(value);
      if (entry.length === m.answer.length) {
        if (entry.every((v, i) => v === m.answer[i])) s.done[module] = true;
        else strike();
      }
    } else {
      // switches: 0-4 toggle, 9 confirms
      const on = m.answer.map((_, i) => (entry.includes(i) ? 1 : 0));
      if (value < 5) s.entry[module] = entry.includes(value) ? entry.filter((v) => v !== value) : [...entry, value];
      else if (value === 9) {
        if (on.every((v, i) => v === m.answer[i])) s.done[module] = true;
        else if (++s.strikes >= p.maxStrikes) s.dead = 'strikes';
      }
    }
  },
  solved: (p, s) => !s.dead && s.done.every(Boolean),
  hint(p, s) {
    const i = s.done.indexOf(false), m = p.modules[i], entry = s.entry[i];
    let value, text;
    if (m.type === 'wires') { value = m.answer[0]; text = `cut wire ${value + 1}`; }
    else if (m.type === 'symbols') { value = m.answer[entry.length]; text = `press ${m.view.symbols[value]}`; }
    else if (m.type === 'code') { value = m.answer[entry.length]; text = `the next digit is ${value}`; }
    else {
      const k = m.answer.findIndex((v, j) => v !== (entry.includes(j) ? 1 : 0));
      value = k < 0 ? 9 : k;
      text = k < 0 ? 'press Confirm' : `flip switch ${k + 1}`;
    }
    return { text: `Module ${i + 1}: ${text}. (cost: 15 seconds)`, penalty: 15000, move: { seat: p.defuser, data: { module: i, value } } };
  },
};
