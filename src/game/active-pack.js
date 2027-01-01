// @ts-check
/** Import-free runtime state for the active game pack.
 *
 * This module is the shared-shell boundary: the page front door
 * (src/entry.js), the platform host shell, and the runtime shell import it
 * without pulling any pack's opcode graph (Pack 2/3/4) or engine constant
 * source. It owns only the chooser's display list (re-exported from the
 * import-free series-list.js), the per-pack defaults every pack shares
 * (basePack / placeholderPack), the selector URL contract
 * (parseGameSelection), and the single active-pack slot the host publishes
 * at boot. Per-pack specs live in src/game/packs/rop{1..4}-pack.js;
 * src/game/registry.js re-exports everything here for backwards
 * compatibility and registers the packs.
 *
 * Import discipline: this module imports ONLY ./series-list.js. It must
 * NEVER import script.js, profile.js, maps.js, minigame constants, HUD
 * descriptors, pack opcode tables, vm.js, storage/saves.js, app.js, or any
 * pack renderer. src/game/packs/rop1-pack.js calls setDefaultActivePack()
 * on load (and registry.js imports that module), preserving the exact
 * default ROP1_PACK behavior whenever registry.js is imported.
 */

import { SERIES_LIST } from './series-list.js';

/** The chooser's display list (import-free, so the front door never loads
 * this module's graph; mirrored against the packs by
 * tests/game-select.test.js). */
export { SERIES_LIST };

/** Series entry order used by the selector (검은방 1..6), derived from the
 * chooser's display list so there is exactly one list of ids. */
export const SERIES_GAME_IDS = Object.freeze(SERIES_LIST.map((entry) => entry.id));

export const DEFAULT_GAME_ID = 1;

/** @param {any} pack @returns {any} */
export function basePack(pack) {
  return Object.freeze({
    logical: Object.freeze({ width: 240, height: 400 }),
    // Native android:screenOrientation on the single MainActivity (APK dex +
    // decoded-manifest audit, both decoders agree): games 1-3 are 1
    // (portrait), game 4 is 0 (landscape) — no sensor/user variant, no
    // resizeableActivity. configChanges=0x1db0 (keyboard|keyboardHidden|
    // orientation|screenSize|smallestScreenSize|screenLayout|density) means the activity absorbs rotation itself
    // and is never recreated, so the port mirrors the HARD per-title lock:
    // screen.orientation.lock reads this field, never a hardcoded value.
    // A future real game-4 pack just declares orientation: 'landscape'.
    orientation: 'portrait',
    storage: Object.freeze({
      profileKey: 'roomofprey.profile',
      savePrefix: 'roomofprey.save.',
      checkpointFormat: 'roomofprey-checkpoint-v1',
      profileFormat: 'roomofprey-profile-v1',
    }),
    ...pack,
  });
}

/** Coming-soon skeleton: no data base, no fetch, boots nothing. Unknown
 * ids resolve to a placeholder so a hand-typed ?game=N shows the skeleton
 * instead of crashing or silently booting another game.
 * @param {any} id
 * @returns {any} */
export function placeholderPack(id) {
  return basePack(Object.freeze({
    id,
    slug: `rop${Number.isInteger(id) ? id : 'unknown'}`,
    title: Number.isInteger(id) && id > 1 ? `검은방 ${id}` : '검은방',
    subtitle: '준비 중',
    playable: false,
    // FACT: game 4's manifest is screenOrientation=0 (landscape); the
    // placeholder carries the proven value so the host lock is correct
    // from day one.
    // [p6-DP] PH-02: games 5 and 6 are landscape too, read from their own APK
    // binary manifests (MainActivity android:screenOrientation, res 0x0101001e,
    // type 0x10): 회색도시_64bit_v5.apk AndroidManifest.xml (3,356 B) attr
    // @+0xbb8 data 6 = sensorLandscape; 회색도시2_64bit_v5.apk (2,696 B) attr
    // @+0x924 data 0 = landscape (= DC-bridge-host.md:433). Both hosts mount a
    // landscape frame (960x640 / 1280x768); a portrait lock put them in a
    // quarter of the screen. Games 1-3 (data 1) and 4 (data 0) are unchanged.
    orientation: id === 4 || id === 5 || id === 6 ? 'landscape' : 'portrait',
    dataBase: null,
    bootFiles: Object.freeze([]),
    hud: null,
  }));
}

/** Screen orientation the host hard-locks for a pack (the native
 * android:screenOrientation mirror): 'portrait' (games 1-3) or 'landscape'
 * (game 4). Unknown/missing values fall back to portrait, the series
 * default — the host must never hardcode an orientation of its own.
 * @param {{ orientation?: string } | null | undefined} pack
 * @returns {'portrait' | 'landscape'}
 */
export function getPackOrientation(pack) {
  return pack && pack.orientation === 'landscape' ? 'landscape' : 'portrait';
}

/** Selector URL contract (docs/MULTI_GAME.md §5): `?game=N` picks a pack
 * (parse default 1 for the engine), `?select=1` shows the series list. The
 * page-level front door (src/entry.js -> shouldShowFrontDoor) shows the
 * series chooser for a bare URL and for every non-canonical `game` value
 * BEFORE this is ever consulted, so in the browser this lenient parse only
 * sees `game` values matching /^[1-9][0-9]?$/ (or its own defaults when
 * app.js is loaded directly by a test/tool).
 * Pure over the raw location.search string; missing/invalid input falls
 * back to the RoP1 defaults so every direct import keeps behaving
 * identically.
 * @param {string} [search]
 * @returns {{ gameId: number, selector: boolean }}
 */
export function parseGameSelection(search = '') {
  let params;
  try {
    params = new URLSearchParams(typeof search === 'string' ? search : '');
  } catch {
    params = new URLSearchParams();
  }
  const raw = params.get('game');
  const parsed = raw === null || raw === '' ? DEFAULT_GAME_ID : Number(raw);
  const gameId = Number.isInteger(parsed) && parsed >= 1 ? parsed : DEFAULT_GAME_ID;
  return { gameId, selector: params.has('select') };
}

/** @type {any} */
let defaultActivePack = null;
/** @type {any} */
let activeGamePack = null;

/** Publish the fallback pack getActiveGamePack() resolves to before the
 * host boots a chosen pack. Called once by src/game/packs/rop1-pack.js on
 * load; when no pack is active yet it also initializes the active slot, so
 * importing registry.js keeps the exact historical ROP1 default.
 * @param {any} pack
 * @returns {void} */
export function setDefaultActivePack(pack) {
  defaultActivePack = pack;
  if (activeGamePack === null) {
    activeGamePack = pack;
  }
}

/** Boot-time context: the host resolves the pack once from the URL and
 * publishes it here; getActiveGamePack() never returns null (game-1 default).
 * @param {any} pack
 * @returns {any} */
export function setActiveGamePack(pack) {
  if (!pack || !Number.isInteger(pack.id)) {
    throw new TypeError('setActiveGamePack: registered pack required');
  }
  activeGamePack = pack;
  return activeGamePack;
}

/** @returns {any} */
export function getActiveGamePack() {
  return activeGamePack ?? defaultActivePack;
}
