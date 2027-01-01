// @ts-check
/** Game 4 pack spec (RoP4). Split out of src/game/registry.js;
 * registry.js re-exports ROP4_PACK so existing imports keep working
 * field-for-field. Importing this module pulls the Pack-4 opcode graph,
 * so shared-shell code must import src/game/active-pack.js instead.
 */

import { basePack } from '../active-pack.js';
import {
  CONDITION_CODE_MAX_ROP4,
  CONDITION_WIDTHS_ROP4,
  FUNCTION_OPCODE_MAX_ROP4,
  FUNCTION_WIDTHS_ROP4,
} from '../../platform/classic/opcode-tables.js';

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
