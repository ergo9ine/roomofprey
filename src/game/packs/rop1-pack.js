// @ts-check
/** Game 1 pack spec (검은방, RoP1): every value is the current engine
 * constant. Split out of src/game/registry.js; registry.js re-exports
 * ROP1_PACK so existing imports keep working field-for-field. Loading this
 * module also publishes ROP1_PACK as the default active pack (see
 * src/game/active-pack.js), preserving the historical game-1 default.
 */

import { basePack, setDefaultActivePack } from '../active-pack.js';
import {
  CONDITION_CODE_MAX,
  CONDITION_WIDTHS,
  FUNCTION_OPCODE_MAX,
  FUNCTION_WIDTHS,
} from '../../platform/classic/script.js';
import { ENDING_BANK_BYTES, ENDING_MAX_ID } from '../../platform/classic/profile.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../../resources/maps.js';
import { ROP1_MINIGAME_IDS } from '../../platform/classic/hud-descriptors.js';
import { ROP1_HUD_DESCRIPTOR } from '../../platform/classic/native-hud.js';

/** Game 1 = 검은방 (RoP1): every value is the current engine constant. */
export const ROP1_PACK = basePack(Object.freeze({
  id: 1,
  slug: 'rop1',
  title: '검은방',
  subtitle: '밀실탈출',
  playable: true,
  dataBase: 'assets/',
  logical: Object.freeze({ width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT }),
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
    ids: ROP1_MINIGAME_IDS,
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

setDefaultActivePack(ROP1_PACK);
