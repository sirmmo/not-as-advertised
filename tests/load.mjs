// Shared by the tests: the game folder loaded from disk, as the browser loads it over HTTP.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadGame } from '../src/engine/load.js';

export const root = fileURLToPath(new URL('..', import.meta.url));
let cached = null;
export const game = () => (cached ||= loadGame((p) => readFile(`${root}game/${p}`, 'utf8')));
