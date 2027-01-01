// @ts-check
/** Game 3 pack spec (RoP3). Split out of src/game/registry.js;
 * registry.js re-exports ROP3_PACK so existing imports keep working
 * field-for-field. Importing this module pulls the Pack-3 opcode graph,
 * so shared-shell code must import src/game/active-pack.js instead.
 */

import { basePack } from '../active-pack.js';
import { ROP3_HUD_DESCRIPTOR } from '../../platform/classic/hud-descriptors.js';
import {
  CONDITION_CODE_MAX_ROP3,
  CONDITION_WIDTHS_ROP3,
  FUNCTION_OPCODE_MAX_ROP3,
  FUNCTION_WIDTHS_ROP3,
} from '../../platform/classic/opcode-tables.js';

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
  // src/platform/classic/hud-descriptors.js; td/T_D_IG page 0 + i/MGR_GUI).
  hud: ROP3_HUD_DESCRIPTOR,
}));
