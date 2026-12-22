// @ts-check
/** GAME-PACK registry: one descriptor per playable series entry (see
 * docs/MULTI_GAME.md).
 *
 * The registry is the single source of per-game specifics the shared engine
 * reads: asset/scenario data base, boot JSON set, opcode-width geometry,
 * ending count + profile-bank layout, minigame bounds, audio name templates,
 * storage namespace, sprite/font/catalog grammar ids. Every game-1 value is
 * the exact existing RoP1 constant or path (defaults keep the current build
 * byte-identical); games 2..4 are evidence-backed placeholders — RoP2 values
 * reference .analysis/rop2/PORT_PLAN.md and stay `playable: false` until the
 * porting phases land. Nothing here loads data or touches the DOM.
 *
 * Split (backwards-compatible): the import-free runtime state (series list,
 * shared pack defaults, selector URL contract, active-pack slot) lives in
 * src/game/active-pack.js, and each pack's spec lives in
 * src/game/packs/rop{1..4}-pack.js. This module re-exports every symbol it
 * historically exported and adds the registered-pack lookup
 * (REGISTERED_PACKS / SERIES_PACKS / getGamePack /
 * resolveGamePackFromSearch), so existing `game/registry.js` imports keep
 * working field-for-field while shared-shell code can import
 * `game/active-pack.js` without pulling any Pack 2/3/4 opcode graph.
 *
 * Import discipline (cycle guard): this module imports only
 * src/game/active-pack.js and the per-pack spec modules under
 * src/game/packs/ (which in turn import their pure constant sources:
 * script.js, profile.js, maps.js, minigames/constants.js, the pure
 * data/decision module render/native-hud.js, the import-free Pack 3 HUD
 * leaf packs/rop3/resources/hud-descriptor.js, and the Pack 2/3/4 opcode
 * tables) and is imported by the host/vm; it must NEVER import vm.js,
 * storage/saves.js, app.js, or pack renderers.
 */

import {
  SERIES_LIST,
  SERIES_GAME_IDS,
  DEFAULT_GAME_ID,
  placeholderPack,
  getPackOrientation,
  parseGameSelection,
  setActiveGamePack,
  getActiveGamePack,
} from './active-pack.js';
import { ROP1_PACK } from './packs/rop1-pack.js';
import { ROP2_PACK } from './packs/rop2-pack.js';
import { ROP3_PACK } from './packs/rop3-pack.js';
import { ROP4_PACK } from './packs/rop4-pack.js';

export {
  SERIES_LIST,
  SERIES_GAME_IDS,
  DEFAULT_GAME_ID,
  ROP1_PACK,
  ROP2_PACK,
  ROP3_PACK,
  ROP4_PACK,
  getPackOrientation,
  parseGameSelection,
  setActiveGamePack,
  getActiveGamePack,
};

/** Series entries 5 and 6 (selector only). Their hosts live in their own
 * boot modules and src/app.js routes `?game=5|6` by selector id
 * (startRoP5 / startRoP6), so these descriptors deliberately carry ONLY the
 * placeholder's fields (orientation landscape from each APK manifest, no
 * dataBase/bootFiles/hud, default storage) plus three display fields that
 * differ from the placeholder: `title` (the product name), `subtitle` and
 * `playable: true`. Every other getActiveGamePack() field for 5/6 stays
 * field-for-field what the placeholder was, and no GAME-PACK grammar field
 * is invented. The series calls them 검은방 5 / 검은방 6; their product
 * names are 회색도시 / 회색도시 2. */
export const ROP5_PACK = Object.freeze({
  ...placeholderPack(5),
  title: '회색도시',
  subtitle: '검은방 시리즈',
  playable: true,
});

export const ROP6_PACK = Object.freeze({
  ...placeholderPack(6),
  title: '회색도시 2',
  subtitle: '검은방 시리즈',
  playable: true,
});

const REGISTERED_PACKS = new Map(
  [ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK].map((pack) => [pack.id, pack]),
);

/** Registered packs in series order (selector source). Unregistered series
 * ids are not listed; only placeholder-resolved on demand. */
export const SERIES_PACKS = Object.freeze(
  SERIES_GAME_IDS.map((id) => REGISTERED_PACKS.get(id) ?? placeholderPack(id)),
);

/**
 * @param {number} id
 * @returns {Readonly<Record<string, any>> | null}
 */
export function getGamePack(id) {
  if (!Number.isInteger(id)) return null;
  return REGISTERED_PACKS.get(id) ?? placeholderPack(id);
}

export function resolveGamePackFromSearch(search = '') {
  return getGamePack(parseGameSelection(search).gameId) ?? ROP1_PACK;
}
