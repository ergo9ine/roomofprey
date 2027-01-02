// @ts-check
/** Game 2 pack spec (RoP2). Split out of src/game/registry.js;
 * registry.js re-exports ROP2_PACK so existing imports keep working
 * field-for-field. Importing this module pulls the Pack-2 opcode graph,
 * so shared-shell code must import src/game/active-pack.js instead.
 */

import { basePack } from '../active-pack.js';
import { ROP2_HUD_DESCRIPTOR } from '../../platform/classic/native-hud.js';
import {
  CONDITION_CODE_MAX_ROP2,
  CONDITION_WIDTHS_ROP2,
  FUNCTION_OPCODE_MAX_ROP2,
  FUNCTION_WIDTHS_ROP2,
} from '../../platform/classic/opcode-tables.js';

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
  // read its own RoP1 constants for this pack — Rop2GameSession overrides).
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
