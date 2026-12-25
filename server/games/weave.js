// Word Weave: hidden words snake through the grid and use every letter once.
import { neighbours } from './rng.js';
import { randomPath } from './trail.js';
import { WORDS } from './words.js';

const sizeFor = (l) => (l <= 25 ? 4 : l <= 65 ? 5 : 6);

function lengths(total, max, r) {
  for (;;) {
    const out = [];
    let left = total;
    while (left >= 3) {
      const len = Math.min(left, 3 + r.int(max - 2));
      out.push(len);
      left -= len;
    }
    if (!left) return out;
  }
}

export default {
  id: 'weave',
  name: 'Word Weave',
  generate(level, r) {
    const n = sizeFor(level);
    const path = randomPath(n, r);
    const used = new Set();
    const letters = Array(n * n);
    let at = 0;
    const solution = lengths(n * n, Math.min(8, 4 + Math.ceil(level / 25)), r).map((len) => {
      let word;
      do word = WORDS[len][r.int(WORDS[len].length)];
      while (used.has(word));
      used.add(word);
      const cells = path.slice(at, (at += len));
      cells.forEach((c, i) => (letters[c] = word[i]));
      return { word, cells };
    });
    return { n, letters, solution };
  },
  // Each player gets the first letter of different words and must share the clues.
  public: (p, seat) => ({
    n: p.n,
    letters: p.letters,
    slots: p.solution.map((w, i) => ({ length: w.word.length, first: i % 2 === seat ? w.word[0] : null })),
  }),
  start: () => ({ found: [], turn: 0 }), // found: { slot, word, cells }
  turn: (p, s) => s.turn,
  move(p, s, { cells, remove }, seat) {
    if (Number.isInteger(remove)) {
      s.found = s.found.filter((f) => f.slot !== remove); // either player may undo
      return;
    }
    if (seat !== s.turn) return "It is your partner's turn";
    if (!Array.isArray(cells) || cells.length < 3 || cells.length > p.n * p.n || new Set(cells).size !== cells.length) return 'Trace 3 or more letters';
    if (cells.some((c, i) => !Number.isInteger(c) || c < 0 || c >= p.n * p.n || (i && !neighbours(cells[i - 1], p.n).includes(c)))) return 'Letters must connect';
    if (s.found.some((f) => f.cells.some((c) => cells.includes(c)))) return 'Some letters are already used';
    const word = cells.map((c) => p.letters[c]).join('');
    const slot = p.solution.findIndex((w, i) => w.word === word && !s.found.some((f) => f.slot === i));
    if (slot < 0) return `${word} is not one of the hidden words`;
    s.found.push({ slot, word, cells });
    s.turn = 1 - s.turn;
  },
  solved: (p, s) => s.found.length === p.solution.length,
  hint(p, s) {
    const i = p.solution.findIndex((_, k) => !s.found.some((f) => f.slot === k));
    const { cells } = p.solution[i];
    const block = s.found.find((f) => f.cells.some((c) => cells.includes(c)));
    if (block) return { text: `Undo ${block.word}: it uses letters another word needs.`, cells: block.cells, move: { seat: 0, data: { remove: block.slot } } };
    return { text: 'A hidden word starts on the glowing letters.', cells: cells.slice(0, 2), move: { seat: s.turn, data: { cells } } };
  },
};
