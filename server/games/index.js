import { rng } from './rng.js';
import trail from './trail.js';
import sudoku from './sudoku.js';
import merge from './merge.js';
import quilt from './quilt.js';
import weave from './weave.js';
import secret from './secret.js';
import defuse from './defuse.js';
import laser from './laser.js';
import vault from './vault.js';
import panic from './panic.js';
import neon from './neon.js';

export const GAMES = { defuse, panic, neon, vault, laser, trail, sudoku, merge, quilt, weave, secret };
export const LEVELS = 100;
export const TROPHIES = [10, 25, 50, 90, 100];

const cache = new Map();
export function puzzle(gameId, level, variant = '') {
  // Random games get a fresh puzzle per attempt and are not cached.
  if (variant) return GAMES[gameId].generate(level, rng(`${gameId}:${level}:${variant}`));
  const key = `${gameId}:${level}`;
  if (!cache.has(key)) cache.set(key, GAMES[gameId].generate(level, rng(key)));
  return cache.get(key);
}
