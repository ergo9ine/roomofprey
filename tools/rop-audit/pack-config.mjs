// Audit scopes are responsibilities, not claims that the corresponding surface
// already matches. The native census is evidence to investigate, not a pass list.

/** Canonical Pack-1 modular host entrypoint (Wave 4 host cutover). */
export const ROP1_HOST_ENTRY = 'src/packs/rop1/index.js';
/** Directory holding the extracted Pack-1 host lanes. */
export const ROP1_HOST_DIR = 'src/packs/rop1/adapters';
/**
 * Sorted modular Pack-1 host corpus: the descriptor, every
 * `src/packs/rop1/adapters/*.js` lane, and the canonical index entrypoint.
 */
export const ROP1_HOST_FILES = Object.freeze([
  'src/packs/rop1/descriptor.js',
  'src/packs/rop1/adapters/audio.js',
  'src/packs/rop1/adapters/boot.js',
  'src/packs/rop1/adapters/choice-terminal.js',
  'src/packs/rop1/adapters/chrome-frame.js',
  'src/packs/rop1/adapters/dialogue-reveal.js',
  'src/packs/rop1/adapters/frame-loop.js',
  'src/packs/rop1/adapters/input-router.js',
  'src/packs/rop1/adapters/keyboard-router.js',
  'src/packs/rop1/adapters/menus-secondary.js',
  'src/packs/rop1/adapters/minigames.js',
  'src/packs/rop1/adapters/minimap-hud.js',
  'src/packs/rop1/adapters/options-saves.js',
  'src/packs/rop1/adapters/room-paint.js',
  'src/packs/rop1/adapters/session-actions.js',
  'src/packs/rop1/adapters/session.js',
  'src/packs/rop1/adapters/stack.js',
  'src/packs/rop1/adapters/state.js',
  'src/packs/rop1/adapters/title-front.js',
  'src/packs/rop1/adapters/world-input.js',
  'src/packs/rop1/index.js',
]);

/** Fresh mutable copy of the sorted Pack-1 modular host corpus. */
export function rop1HostCorpus() {
  return [...ROP1_HOST_FILES];
}

export const COMMON_DIMENSIONS = Object.freeze([
  'vm-functions', 'vm-conditions', 'room-draw', 'map-effects', 'cursor-input',
  'hud-chrome', 'title-startup', 'secondary-menu', 'dialogue-text', 'choice-select',
  'items-inventory', 'notebook-minimap', 'minigames', 'saves-profile', 'audio',
  'endings-gameover', 'timer-clock', 'opening-intro', 'resources-content',
  'host-lifecycle', 'viewport-fit',
]);

const TOPICS = {
  'vm-functions': ['Function VM', 'Every function opcode, operand width/sign, default arm, skip/stop/hold rules, queue order and resume. Locate every native dispatcher arm; corpus reachability distinguishes shipped effects from model-only differences. Do not assume another pack shares the table.'],
  'vm-conditions': ['Condition VM and state banks', 'Every condition opcode, nested branch/stream traversal, triggers, switch packing and accessors, event dispatch and busy rules. Audit both ordinary values and native bound/default arms.'],
  'room-draw': ['Room painting', 'Background placement, object/sprite kinds, draw sorting, camera projection, clipping, fog/masks, foreground, particles and cursor/badge ordering. Follow the actual native draw callees to the graphics leaf; wide-part centring cannot be inferred from a caller comment.'],
  'map-effects': ['Map and camera effects', 'All fades, covers, colour operations, shutters, iris, shake, camera motion/zoom and their update/hold/completion state machines. Inspect caller arguments and the actual host paint path, including skip.'],
  'cursor-input': ['World input and cursor', 'Every native key and touch press/move/release/cancel path, selection rectangles, clamps, scrolling, collision, object/door/edge priority. Browser keyboard aliases are adaptations, not missing native mechanics.'],
  'hud-chrome': ['HUD and framing', 'HUD art, softkeys, selected item, actor badge, notifications, bars and their visibility/order/coordinates. Trace native display dimensions live. Timer artwork belongs here; clock rules belong to timer-clock.'],
  'title-startup': ['Boot and title', 'Startup/load frame state machine, logos, title animation cadence, title menu every row, hit rectangles, save-dependent states, new-game/continue/back, audio triggers. Compare title drawing and actual input routing, not just strings.'],
  'secondary-menu': ['Menus, options and help', 'Enumerate the full menu tree from native dispatch: system/options/sound/help/quit/data-delete/network rows and every leaf, popup, scrolling, paging and return. Classify retired external services and deliberate web adaptations separately. Do not add a ranking service or perform purchases.'],
  'dialogue-text': ['Dialogue and font', 'Text records, encodings, font/glyph selection, metrics, wrapping, per-mode budgets, paging, typewriter, waits, advance/skip, faces, names and paint geometry. Follow host consumers of VM text state.'],
  'choice-select': ['Choices', 'Every choice mode: labels, boxes/colours, selection cursor, keyboard/touch rectangles, timers, accept/cancel, quest/switch writes and continuation. Confirm that the live host does not auto-answer.'],
  'items-inventory': ['Inventory and item use', 'Bag limits/order/persistence, acquisition popups, item detail, equip/use/refuse/merge/disassemble/transfer and target routing. Trace each native action through its web host seam and VM.'],
  'notebook-minimap': ['Notebook, collection and minimap', 'Keyword/character/mission lists and detail pages, all collection children, minimap data/layout/markers/visit bank and all paging/unlock/return paths. An existing fail-closed placeholder is still a missing surface.'],
  'minigames': ['Every minigame', 'Enumerate native IDs and shared bodies from all dispatch tables. Compare initialization, answer/random sources, input, per-frame rules, every painter/popup, wins/losses, timers and VM return. Name unchecked IDs explicitly. Re-check host mounting and recorded-canvas claims against original words; passing model tests alone do not prove the game is playable.'],
  'saves-profile': ['Save/load and profile', 'Native record layouts and actual writers/readers; quicksave/manual slots/checkpoints/continue, inventory and switch lanes, profile/collection persistence, slot purchase gates, reset/new-game and gameover restore. Trace every saved field into its restored live consumer.'],
  'audio': ['Audio and vibration', 'Native track namespaces, counts, bounds, BGM/SFX start/stop/loop, volume options, pause/focus/resume and vibration. Browser autoplay/haptics constraints are disclosed adaptations, not native matches.'],
  'endings-gameover': ['All endings, death and credits', 'Enumerate all ending IDs and all known routes; terminal scenes, unlock and collection writes, ending/death presentation, credits data/timing/skip, save prompt, title return and replay. Distinguish corpus-unreachable, purchase-gated, synthetic-state, and actual player-input routes. Never unlock a purchase gate to claim normal reachability.'],
  'timer-clock': ['All clocks', 'Every timer: elapsed/countdown, start/rearm/pause/resume/reset/save, frame vs wall-clock time, menu/overlay/minigame/QTE interactions, warning thresholds and zero-expiry event ordering/teardown. Audit the host frame pump, not only helpers.'],
  'opening-intro': ['Opening sequence', 'Trace new game through logos/cinematic/initial dialogue to first playable room from actual assets and scripts. Compare frame order, duration, input gating, flash colours/alpha, sprite anchors, sound and transition. Do not assume previous title/opening fixes are still correct.'],
  'resources-content': ['Resource and content coverage', 'Enumerate extracted maps/scripts/images/sprites/text/audio against original tables and used records. Check decoder signs, endian, palettes, compression, anchors/rotation/scale; follow one real native callee chain per decoder. Report missing/replaced art/text and per-corpus unknown IDs.'],
  'host-lifecycle': ['Host integration', 'Trace every VM wait/effect into the pack host lanes under src/packs/ropN/host/: mount/pump/input/teardown, map changes, restart/load, focus, overlay priority, hidden timers and async resource races. A headless auto-drain helper is not necessarily the player route.'],
  'viewport-fit': ['Display and touch scaling', 'Read this APK native/DEX display geometry; compare logical dimensions, canvas CSS/DPR, transforms, letterbox, scrolling, resize and pointer inverse mapping. Do not infer pack 4 landscape rules from the portrait packs.'],
  'battle-qte': ['Battle and QTE', 'Enumerate every battle/QTE mechanic and dispatcher arm; random source, timers, hit regions, press/hold/release/cancel, art, verdict events, teardown, scene return and corpus reachability. Re-check the live host: any-tap-wins or absent mounting are not acceptable substitutes.'],
};

const BINARIES = Object.freeze({
  1: '.analysis/rop4/native/libroomofprey1.arm32',
  2: '.analysis/rop2/native/assets/guest/libroomofprey2.arm32',
  3: '.analysis/rop3/native/guest3.arm32',
  4: '.analysis/rop4/native/libroomofprey4.arm32',
});

export function auditPackConfig(pack) {
  if (!Number.isInteger(pack) || !BINARIES[pack]) throw new RangeError('pack must be 1, 2, 3, or 4');
  const keys = pack === 4 ? [...COMMON_DIMENSIONS, 'battle-qte'] : [...COMMON_DIMENSIONS];
  const hostDir = `src/packs/rop${pack}/adapters/`;
  const hostPaths = pack === 1
    ? `${ROP1_HOST_ENTRY} and the lanes under ${ROP1_HOST_DIR}/`
    : `src/packs/rop${pack}/index.js and the lanes under ${hostDir}`;
  return {
    pack,
    binary: BINARIES[pack],
    ...(pack === 1 ? { host_entry: ROP1_HOST_ENTRY, host_files: [...ROP1_HOST_FILES] } : {}),
    dimensions: keys.map((key) => ({
      key,
      title: TOPICS[key][0],
      brief: `${TOPICS[key][1].replaceAll('src/packs/ropN/host/', hostDir)}\nPrimary paths: ${hostPaths}, src/game/rop${pack}/, src/render/rop${pack}/, src/ui/rop${pack}/, and shared src/resources/, src/render/, src/ui/ modules. Locate other actual owners as needed. Read relevant entries of tests/fixtures/rop${pack}-surface-census/surfaces.json, then verify them; COMPARED means inspected in the past, not matched. Review .analysis/rop${pack}/audit/ and the latest fix records; old findings may already be fixed. Record exact native symbols/addresses and current file:line evidence.`,
    })),
  };
}
