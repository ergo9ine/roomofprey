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
 * Import discipline (cycle guard): this module may import pure constant
 * sources (script.js, profile.js, maps.js, minigames/constants.js, the
 * import-free series-list.js, the pure data/decision module
 * render/native-hud.js, and the import-free Pack 3 HUD leaf
 * packs/rop3/resources/hud-descriptor.js) and is imported by the host/vm;
 * it must NEVER import vm.js, storage/saves.js, app.js, or pack renderers.
 */

import {
  CONDITION_CODE_MAX,
  CONDITION_WIDTHS,
  FUNCTION_OPCODE_MAX,
  FUNCTION_WIDTHS,
} from './script.js';
import { ENDING_BANK_BYTES, ENDING_MAX_ID } from './profile.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../resources/maps.js';
import { MINIGAME_IDS } from '../minigames/constants.js';
import {
  ROP1_HUD_DESCRIPTOR,
  ROP2_HUD_DESCRIPTOR,
} from '../render/native-hud.js';
import { ROP3_HUD_DESCRIPTOR } from '../packs/rop3/resources/hud-descriptor.js';
import {
  CONDITION_CODE_MAX_ROP2,
  CONDITION_WIDTHS_ROP2,
  FUNCTION_OPCODE_MAX_ROP2,
  FUNCTION_WIDTHS_ROP2,
} from '../packs/rop2/core/opcode.js';
import {
  CONDITION_CODE_MAX_ROP3,
  CONDITION_WIDTHS_ROP3,
  FUNCTION_OPCODE_MAX_ROP3,
  FUNCTION_WIDTHS_ROP3,
} from '../packs/rop3/core/opcode.js';
import {
  CONDITION_CODE_MAX_ROP4,
  CONDITION_WIDTHS_ROP4,
  FUNCTION_OPCODE_MAX_ROP4,
  FUNCTION_WIDTHS_ROP4,
} from '../packs/rop4/core/opcode.js';
import { SERIES_LIST } from './series-list.js';

/** The chooser's display list (import-free, so the front door never loads
 * this module's graph; mirrored against the packs below by
 * tests/game-select.test.js). */
export { SERIES_LIST };

/** Series entry order used by the selector (검은방 1..6), derived from the
 * chooser's display list so there is exactly one list of ids. */
export const SERIES_GAME_IDS = Object.freeze(SERIES_LIST.map((entry) => entry.id));

export const DEFAULT_GAME_ID = 1;

/** @param {any} pack @returns {any} */
function basePack(pack) {
  return Object.freeze({
    logical: Object.freeze({ width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT }),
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

/** Game 1 = 검은방 (RoP1): every value is the current engine constant. */
export const ROP1_PACK = basePack(Object.freeze({
  id: 1,
  slug: 'rop1',
  title: '검은방',
  subtitle: '밀실탈출',
  playable: true,
  dataBase: 'assets/',
  bootFiles: Object.freeze([
    'manifest.json',
    'sprites.json',
    'maps.json',
    'font.json',
    'catalogs.json',
    'linked-text.json',
  ]),
  scenarioSource: 'mf-single',
  opcodes: Object.freeze({
    functionWidths: FUNCTION_WIDTHS,
    conditionWidths: CONDITION_WIDTHS,
    functionOpcodeMax: FUNCTION_OPCODE_MAX,
    conditionCodeMax: CONDITION_CODE_MAX,
    branchCountSigned: false,
    nulInclusiveStrings: false,
  }),
  endings: Object.freeze({ count: 18, bankBytes: ENDING_BANK_BYTES, maxId: ENDING_MAX_ID }),
  minigames: Object.freeze({
    ids: MINIGAME_IDS,
    maxId: 6,
    count: 7,
    families: Object.freeze(['wall', 'steam', 'slide', 'slate', 'lockA', 'lockB', 'lockC']),
  }),
  audio: Object.freeze({
    bgmPrefix: 'snd/_S_BG_',
    sfxPrefix: 'snd/_S_EFF_',
    pad: 2,
    extension: '.ogg',
  }),
  spriteGrammar: 'rop1',
  fontPack: 'rft',
  catalogLayout: 'rop1-rdi',
  // Bottom softkey/HUD layer source: EXACTLY today's p/_IMG_G_UI +
  // c/RPT_Touch constants (src/render/native-hud.js exports stay the
  // single source; the descriptor mirrors them field-for-field).
  hud: ROP1_HUD_DESCRIPTOR,
}));

/** Coming-soon skeleton: no data base, no fetch, boots nothing. Unknown
 * ids resolve to a placeholder so a hand-typed ?game=N shows the skeleton
 * instead of crashing or silently booting another game.
 * @param {any} id
 * @returns {any} */
function placeholderPack(id) {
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

/** RoP2 (game 2): evidence in .analysis/rop2/PORT_PLAN.md §2–§3. Now playable
 * at the pack level — the selector boots `?game=2` into the RoP2 first-room
 * render path (src/game/rop2/boot.js). The 78-opcode geometry is wired so the
 * shared `script.js` decoder runs RoP2 chunks with the native widths
 * (`native/funcwidths.json`, corpus-parity tested); behavioral opening drain /
 * minigames / per-sprite art land in the following phases. Values are proven
 * from the APK audit, never invented. */
export const ROP2_PACK = basePack(Object.freeze({
  id: 2,
  slug: 'rop2',
  title: '검은방 2',
  subtitle: '밀실탈출',
  playable: true,
  dataBase: 'assets2/',
  bootFiles: Object.freeze([
    'manifest.json',
    'maps.json',
    'sprites.json',
    'font.json',
  ]),
  scenarioSource: 'mf-plus-ms',
  // Per-game storage namespace (docs/MULTI_GAME.md §2): game 2 owns its own
  // keys; the RoP1 keys above stay byte-identical and are NEVER shared.
  storage: Object.freeze({
    profileKey: 'roomofprey2.profile',
    savePrefix: 'roomofprey2.save.',
    checkpointFormat: 'roomofprey2-checkpoint-v1',
    profileFormat: 'roomofprey2-profile-v1',
  }),
  opcodes: Object.freeze({
    functionWidths: FUNCTION_WIDTHS_ROP2,
    conditionWidths: CONDITION_WIDTHS_ROP2,
    functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP2,
    conditionCodeMax: CONDITION_CODE_MAX_ROP2,
    branchCountSigned: true,
    nulInclusiveStrings: true,
  }),
  // 30 endings (getOpenEndCnt @0x40234 loops exactly ids 0..29;
  // getSwitchEnd @0x40208 bit = id&7): 4-byte LSB bank, maxId 29.
  endings: Object.freeze({ count: 30, bankBytes: 4, maxId: 29 }),
  minigames: Object.freeze({
    maxId: 9,
    count: 10,
    families: Object.freeze(['balance', 'ana', 'puzzle', 'digi', 'clock', 'timing']),
    // GameData_setSwitchEvent tail @0x41c90 generates the persisted
    // Ana/Digi answers (_iAnalogKey_0/_iDigitKey_0) exactly when bit 50
    // latches; the minigame mount consumes them from the run state.
    answerEventBit: 50,
  }),
  // RoP2 chapter timer (`GameFrame_drawTimer @0x45108`): armed by op28 in
  // MINUTES (ms = minutes * 0xea60), expiry sets EVENT bit 44 (0x2c, NOT
  // RoP1's 110), turns the timer off, then dispatches condition chunk 13
  // (0xd, NOT RoP1's 11) with the native trigger -1/255 (vm.js must never
  // read its own RoP1 constants for this pack — RoP2GameSession overrides).
  timer: Object.freeze({
    msPerUnit: 60000,
    expiryEventBit: 44,
    expiryChunk: 13,
    expiryTrigger: 255,
    tickMs: 50, // synthetic room frame pace (MyTimer 20 fps, 0x68b4c `mov r0,#0x14`)
    timeResetGameOverIds: Object.freeze([3, 4, 5, 6, 7, 8, 9]),
    timeResetMap: 15, // GameFrame_freeGameOver @0x43778 `_mapToLoad := 15`
  }),
  // World input / hotspot dispatch triggers (EventMgr_OnEventMsgOkKey
  // @0x3f9e8 `mov r0,#2` — RoP1's inspect trigger 1 is NOT RoP2's OK key).
  triggers: Object.freeze({ entry: 255, ok: 2 }),
  spriteGrammar: 'rop2-sps',
  fontPack: 'hnf',
  catalogLayout: 'rop2-di',
  // Bottom softkey/HUD layer source: i/IMG_GUI (no touch-strip record) with
  // the disasm-proven band/menu/skip/quick-zone geometry + anchors, every
  // value cited in src/render/native-hud.js (GameFrame_drawGameBotUI
  // 0x44bb0 / GameFrame_drawUIBack 0x44424 / EventMgr_drawTextFrame 0x3c830
  // / GameFrame_checkTouchPoint 0x42e5c / MainFrame_checkPointSoftKey 0x5bb2c).
  hud: ROP2_HUD_DESCRIPTOR,
}));

/** RoP3 (game 3): evidence in .analysis/rop3/PORT_PLAN.md §2–§4, reuse matrix
 * in .analysis/rop34-port-readiness.md §2. Playable AT THE PACK LEVEL since
 * WAVE-1: the selector boots `?game=3` from `public/assets3/` through
 * src/game/rop3/boot.js (first-room render; host wiring is the following
 * job). `scenarioSource` is a DISTINCT id from game 2's 'mf-plus-ms' because
 * the RoP3 SCR framing is a 7-byte header [wCond][wFunc][d2][room][music]
 * [b5][b6] (RoP2: 8) — the app gate must never route game 3 into the RoP2
 * host. The 107-opcode / 19-code geometry is frozen native evidence
 * (`native/funcwidths-best3.json` 3736/3774 exact-EOF + 42 pins;
 * native/scope-walk3.json 2923/2923 cond exact-EOF); the RoP2 grammar flags
 * (signed branch counts, NUL-inclusive strings) carry over TRUE. Values are
 * proven from the APK audit, never invented. */
export const ROP3_PACK = basePack(Object.freeze({
  id: 3,
  slug: 'rop3',
  title: '검은방 3',
  subtitle: '밀실탈출',
  playable: true,
  dataBase: 'assets3/',
  bootFiles: Object.freeze([
    'manifest.json',
    'maps.json',
    'font.json',
  ]),
  scenarioSource: 'mf-plus-ms7',
  // Per-game storage namespace (docs/MULTI_GAME.md §2): game 3 owns its own
  // keys; games 1/2 stay byte-identical and are NEVER shared.
  storage: Object.freeze({
    profileKey: 'roomofprey3.profile',
    savePrefix: 'roomofprey3.save.',
    checkpointFormat: 'roomofprey3-checkpoint-v1',
    profileFormat: 'roomofprey3-profile-v1',
  }),
  opcodes: Object.freeze({
    functionWidths: FUNCTION_WIDTHS_ROP3,
    conditionWidths: CONDITION_WIDTHS_ROP3,
    functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP3,
    conditionCodeMax: CONDITION_CODE_MAX_ROP3,
    branchCountSigned: true,
    nulInclusiveStrings: true,
  }),
  // 30 endings (d/DI_05 = 30 rows; EndingMenu_Init setMenu(3,7,0x1e);
  // GameData_setSwitchEndOn guard id <= 0x1d), 4-byte LSB bank. The NEW
  // mission-switch cascade on unlock (setMissionSwitch 4/5/0xE + section==2
  // clearCnt) is the profile-schema job's extension, not a bank change.
  endings: Object.freeze({ count: 30, bankBytes: 4, maxId: 29 }),
  minigames: Object.freeze({
    maxId: 15,
    count: 16,
    families: Object.freeze([
      'rule', 'puzzle', 'grasp', 'release', 'press', 'digi', 'light', 'calendar', 'ana',
    ]),
    // MiniGame slot -> persisted switch bit, read statically from
    // libroomofprey3.arm32 (SUC @0xa8114 / FAIL @0xa8124; 0xff = no bit).
    // The request verb is op23 (id, flag -> interp+0xe/f, state 0x17), NOT
    // RoP2's op18/20 pair; battle ops 46/47 live outside this table.
    successSwitches: Object.freeze([51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]),
    failureSwitches: Object.freeze([0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]),
  }),
  audio: Object.freeze({
    bgmPrefix: 'snd/S_BG_',
    sfxPrefix: 'snd/S_EFF_',
    pad: 2,
    extension: '.ogg',
  }),
  spriteGrammar: 'rop3-sps3',
  fontPack: 'hnf',
  // d/DI_%02d — ZERO-PADDED group names (RoP2 used d/DI_%d), 11 groups with
  // new roles (goals 7, room titles 8, missions 9, timeline 10).
  catalogLayout: 'rop3-di02',
  // Audited Pack 3 HUD descriptor (pure, import-free leaf in
  // src/packs/rop3/resources/hud-descriptor.js; td/T_D_IG page 0 + i/MGR_GUI).
  hud: ROP3_HUD_DESCRIPTOR,
}));

/** RoP4 (game 4): evidence in .analysis/rop4/PORT_PLAN.md §2–§4.
 * Playable AT THE PACK LEVEL: the selector boots `?game=4` from
 * `public/assets4/` through the pack-4 host in src/app.js (title flow ->
 * new game -> scene 0 -> the 0 -> 48/163 funnel; the scene renderer,
 * dialogue layout and input layer are connected there). `scenarioSource`
 * is a DISTINCT id from games 1/2/3 because one Band-B asset holds a
 * whole scene ([w0][w1][w2][map:4] + cond/func/text banks, offset 7 —
 * the mf/ms split is merged, unlike every other pack), so the app gate
 * must never route game 4 into any other pack's host. The 121-opcode /
 * 19-code geometry is frozen native evidence (3920/3920 Band-B +
 * 1400/1400 Band-C exact-EOF; see src/game/rop4/opcode.js); the RoP2/RoP3
 * grammar flags (signed branch counts, NUL-inclusive strings) carry over
 * TRUE (ROP4_GEOMETRY). Values are proven from the APK audit, never
 * invented; everything still-unknown (audio decode, collection hub,
 * title captions, skip/menu rects) stays OUT of this descriptor. */
export const ROP4_PACK = basePack(Object.freeze({
  id: 4,
  slug: 'rop4',
  title: '검은방 4',
  subtitle: '밀실탈출',
  playable: true,
  // Native landscape lock (screenOrientation=0; the placeholder already
  // carried it) + the 400x240 landscape playfield (RoP3's portrait
  // 240x400 does NOT apply — never share geometry across packs).
  orientation: 'landscape',
  logical: Object.freeze({ width: 400, height: 240 }),
  dataBase: 'assets4/',
  // The ONLY staged pack-4 files (public/assets4/): scene banks are NOT
  // staged (no manifest/maps/sprites/font/scenario yet — that is the
  // staging job's, not this descriptor's, gap).
  bootFiles: Object.freeze([
    'content.json',
    'textbanks.json',
    'audio.json',
  ]),
  scenarioSource: 'rop4-scene-merged',
  // Per-game storage namespace (docs/MULTI_GAME.md §2): game 4 owns its
  // own keys; games 1/2/3 stay byte-identical and are NEVER shared.
  storage: Object.freeze({
    profileKey: 'roomofprey4.profile',
    savePrefix: 'roomofprey4.save.',
    checkpointFormat: 'roomofprey4-checkpoint-v1',
    profileFormat: 'roomofprey4-profile-v1',
  }),
  opcodes: Object.freeze({
    functionWidths: FUNCTION_WIDTHS_ROP4,
    conditionWidths: CONDITION_WIDTHS_ROP4,
    functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP4,
    conditionCodeMax: CONDITION_CODE_MAX_ROP4,
    branchCountSigned: true,
    nulInclusiveStrings: true,
  }),
  // 40 endings, NATIVE 11-byte 2-bit MSB record (memcpy len 0xB @0x8e2c4
  // into Common+0x01; maxId 39 stands via the @0x92f84 writer guard).
  // Matches src/game/rop4/state4.js ROP4_ENDING_LAYOUT exactly.
  endings: Object.freeze({ count: 40, bankBytes: 11, maxId: 39 }),
  minigames: Object.freeze({
    maxId: 10,
    count: 11,
    // MiniGame::Initialize `cmp r0,#0xa` (11 game indices) in 6
    // method-families (spec-minigames/census.md §6). QTE (op38) and
    // Battle (op59/60) are SEPARATE interactive systems outside
    // MiniGame and are NOT minigame slots.
    families: Object.freeze(['blockPuzzle', 'doorBlock', 'keyPad', 'lock', 'microScope', 'synchro']),
  }),
  // Single contiguous audio band (assets 1596..1682: 22 BGM id+0x63c then
  // SFX u8+0x652; see public/assets4/audio.json + src/resources/rop4/
  // audio.js, sibling-owned). Deliberately NOT the BGM/SFX prefix
  // template of packs 1-3 — the pack-4 host never passes this to
  // bgmAudio(); audio decode stays the sibling's job.
  audio: Object.freeze({
    bandBase: 1596,
    bgmMaxId: 21,
    sfxBase: 1618,
    trackCount: 87,
    extension: '.ogg',
  }),
  // Integer-asset-ID resource layer (no path strings in the guest):
  // container codec (src/render/rop4/image-codec.js), EFont binary
  // system (src/render/rop4/font.js + mxfont.js), 13 CSV row-tables
  // (src/resources/rop4/catalogs4.js).
  spriteGrammar: 'rop4-container',
  fontPack: 'efont',
  catalogLayout: 'rop4-csv',
  // HUD descriptor: the skip/menu button rects are data-driven layout
  // structs with NO audited immediates (src/game/rop4/input4.js
  // CONTROLS_ROP4) — null until pinned, exactly the RoP3 precedent.
  hud: null,
  // No timer/trigger block: RoP4 keys waits by opcode directly
  // (TickMovie @0x86ac8 latch +0xc8; spec-port/vm-runtime.md), NOT by
  // RoP2's slot/bit/chunk triple — porting that triple would invent
  // routing this pack never had.
}));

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

export function resolveGamePackFromSearch(search = '') {
  return getGamePack(parseGameSelection(search).gameId) ?? ROP1_PACK;
}

let activeGamePack = ROP1_PACK;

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

export function getActiveGamePack() {
  return activeGamePack;
}
