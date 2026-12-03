// @ts-check
/** Display list of the 검은방 series chooser (docs/MULTI_GAME.md §5).
 *
 * The page's front door (src/entry.js) must show the chooser BEFORE any game
 * is loaded, so the chooser reads only this tiny, import-free module - never
 * src/game/registry.js, whose import graph pulls the engine's constant
 * sources (script.js, profile.js, maps.js, native-hud.js, rop2/3/4 opcode
 * tables, ...). registry.js imports this list back (SERIES_GAME_IDS is derived
 * from it and SERIES_LIST is re-exported); the display fields below are kept
 * in step with the registry packs by tests/game-select.test.js ("series list
 * mirrors the registry packs"), so a change to a pack's title / subtitle /
 * orientation / playable flag that is not mirrored here fails that test.
 *
 * Fields (the subset of a GAME-PACK the chooser displays):
 *   id           series number, 1..6 (검은방 N)
 *   title        pack title (a product name such as 회색도시, or 검은방[ N])
 *   subtitle     series descriptor
 *   orientation  native android:screenOrientation lock ('portrait' | 'landscape')
 *   playable     the entry boots a game (false = coming-soon skeleton)
 */
export const SERIES_LIST = Object.freeze([
  Object.freeze({ id: 1, title: '검은방', subtitle: '밀실탈출', orientation: 'portrait', playable: true }),
  Object.freeze({ id: 2, title: '검은방 2', subtitle: '밀실탈출', orientation: 'portrait', playable: true }),
  Object.freeze({ id: 3, title: '검은방 3', subtitle: '밀실탈출', orientation: 'portrait', playable: true }),
  Object.freeze({ id: 4, title: '검은방 4', subtitle: '밀실탈출', orientation: 'landscape', playable: true }),
  Object.freeze({ id: 5, title: '회색도시', subtitle: '검은방 시리즈', orientation: 'landscape', playable: true }),
  Object.freeze({ id: 6, title: '회색도시 2', subtitle: '검은방 시리즈', orientation: 'landscape', playable: true }),
]);
