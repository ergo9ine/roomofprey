/** Page entry (public/index.html's only script; docs/MULTI_GAME.md §5).
 *
 * Front door of the 검은방 series: a URL that carries no canonical game
 * choice (bare URL, `?select=...`, or a `game` value that is not 1..99 -
 * see shouldShowFrontDoor) shows the series chooser. The chooser's whole
 * module graph is this file, src/ui/game-select.js and the import-free
 * display list src/game/series-list.js: no engine module, no registry, no
 * game data; at run time it uses no fetch, XHR, IndexedDB or game storage
 * (its only storage access is getItem('roomofprey.series.last')). The game
 * host (src/app.js) is imported only for a URL that names its game
 * (`?game=1..99`, or `?inspect=1` which keeps booting pack 1 for the
 * diagnostics kit). Choosing an entry is a plain `?game=N` navigation, so
 * the chosen game boots on a fresh page exactly like a direct link.
 *
 * Timing: app.js is loaded with a dynamic import after this module runs, so
 * DOMContentLoaded fires BEFORE the game boots; the data-inspect / data-pack
 * attributes and the game's DOM appear when that import has finished
 * (roughly a second later, depending on the network). Automation must poll
 * for them rather than read them at DOMContentLoaded.
 */
import { SERIES_LIST } from './game/series-list.js';
import { mountSeriesSelector, shouldShowFrontDoor } from './ui/game-select.js';

if (shouldShowFrontDoor(location.search)) {
  mountSeriesSelector({ packs: SERIES_LIST, search: location.search });
} else {
  await import('./app.js');
}
