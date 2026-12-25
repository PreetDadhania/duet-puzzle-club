// Vault Hack: crack the code. Each player holds half of the clues.
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

export function fits(c, d) {
  if (c.type === 'even') return d[c.a] % 2 === c.v;
  if (c.type === 'over') return d[c.a] > c.v === c.yes;
  if (c.type === 'bigger') return d[c.a] > d[c.b];
  if (c.type === 'sum') return d[c.a] + d[c.b] === c.v;
  if (c.type === 'diff') return Math.abs(d[c.a] - d[c.b]) === c.v;
  if (c.type === 'has') return d.includes(c.v) === c.yes;
  return d.reduce((x, y) => x + y, 0) === c.v; // total
}

function makeClue(code, r) {
  const L = code.length, a = r.int(L), b = (a + 1 + r.int(L - 1)) % L, v = r.int(10);
  const type = ['even', 'over', 'bigger', 'sum', 'diff', 'has', 'total', 'sum', 'diff'][r.int(9)];
  if (type === 'even') return { type, a, v: code[a] % 2, text: `The ${ORD[a]} digit is ${code[a] % 2 ? 'odd' : 'even'}.` };
  if (type === 'over') {
    const k = 2 + r.int(6), yes = code[a] > k;
    return { type, a, v: k, yes, text: `The ${ORD[a]} digit is ${yes ? 'more than' : 'not more than'} ${k}.` };
  }
  if (type === 'bigger') {
    if (code[a] === code[b]) return null;
    const [x, y] = code[a] > code[b] ? [a, b] : [b, a];
    return { type, a: x, b: y, text: `The ${ORD[x]} digit is bigger than the ${ORD[y]}.` };
  }
  if (type === 'sum') return { type, a, b, v: code[a] + code[b], text: `The ${ORD[a]} and ${ORD[b]} digits add up to ${code[a] + code[b]}.` };
  if (type === 'diff') return { type, a, b, v: Math.abs(code[a] - code[b]), text: `The ${ORD[a]} and ${ORD[b]} digits differ by ${Math.abs(code[a] - code[b])}.` };
  if (type === 'has') {
    const yes = code.includes(v);
    return { type, v, yes, text: yes ? `There is a ${v} somewhere in the code.` : `There is no ${v} in the code.` };
  }
  const total = code.reduce((x, y) => x + y, 0);
  return { type, v: total, text: `All the digits add up to ${total}.` };
}

export default {
  id: 'vault',
  name: 'Vault Hack',
  random: true,
  generate(level, r) {
    const L = level <= 20 ? 3 : level <= 60 ? 4 : 5;
    const code = Array.from({ length: L }, () => r.int(10));
    let left = Array.from({ length: 10 ** L }, (_, i) => String(i).padStart(L, '0'));
    let digits = left.map((s) => Array.from(s, Number));
    const clues = [];
    for (let tries = 0; digits.length > 1 && tries < 4000; tries++) {
      const clue = makeClue(code, r);
      if (!clue) continue;
      const next = digits.filter((d) => fits(clue, d));
      if (next.length < digits.length) { digits = next; clues.push(clue); }
    }
    // Very rarely clues stall; pin the remaining positions.
    for (let a = 0; digits.length > 1; a++) {
      clues.push({ type: 'over', a, v: code[a] - 1, yes: true, text: `The ${ORD[a]} digit is more than ${code[a] - 1}.` },
        { type: 'over', a, v: code[a], yes: false, text: `The ${ORD[a]} digit is not more than ${code[a]}.` });
      digits = digits.filter((d) => d[a] === code[a]);
    }
    return { n: L, code, clues, tries: level <= 40 ? 6 : level <= 75 ? 5 : 4 };
  },
  public: (p, seat) => ({ n: p.n, tries: p.tries, clues: p.clues.filter((_, i) => i % 2 === seat) }),
  start: () => ({ guesses: [], known: {}, turn: 0, dead: null }),
  turn: (p, s) => s.turn,
  move(p, s, { guess }, seat) {
    if (s.dead) return 'The vault is locked. Try again.';
    if (seat !== s.turn) return "It is your partner's turn";
    if (typeof guess !== 'string' || !new RegExp(`^\\d{${p.n}}$`).test(guess)) return `Enter ${p.n} digits`;
    const d = Array.from(guess, Number);
    const exact = d.filter((v, i) => v === p.code[i]).length;
    let shared = 0;
    for (let v = 0; v < 10; v++) shared += Math.min(d.filter((x) => x === v).length, p.code.filter((x) => x === v).length);
    s.guesses.push({ guess, exact, near: shared - exact, seat });
    s.turn = 1 - s.turn;
    if (exact < p.n && s.guesses.length >= p.tries) s.dead = 'guesses';
  },
  solved: (p, s) => s.guesses.at(-1)?.exact === p.n,
  hint(p, s) {
    const a = p.code.findIndex((_, i) => s.known[i] === undefined);
    if (a < 0) return { text: `The code is ${p.code.join('')}.`, move: { seat: s.turn, data: { guess: p.code.join('') } } };
    s.known[a] = p.code[a];
    return { text: `The ${ORD[a]} digit is ${p.code[a]}.` };
  },
};
