// Not As Advertised: loads the game folder (game/) on the engine (src/engine) and starts the shell.
import { loadGame, check } from './engine/load.js';
import { startShell } from './engine/ui/shell.js';

const read = async (path) => {
  const r = await fetch(`game/${path}`);
  if (!r.ok) throw new Error(`game/${path}: ${r.status}`);
  return r.text();
};

try {
  window.WavedashHook?.progress(0.2);
  const G = await loadGame(read);
  const problems = check(G);
  if (problems.length) console.warn('game folder:', problems);
  window.WavedashHook?.progress(0.8);
  document.getElementById('boot')?.remove();
  startShell(G, document.getElementById('stage'));
} catch (e) {
  console.error(e);
  const b = document.getElementById('boot');
  if (b) b.textContent = `Something broke while loading: ${e.message}`;
  window.WavedashHook?.ready();
}
