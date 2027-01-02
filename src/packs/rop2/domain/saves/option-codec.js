// @ts-check
/** Option-save record codec. */
import { OPTION_SAVE_BYTES } from './shared.js';
import { OPTION_SAVE_FIELDS } from './item-option-fields.js';
import { asRecordBytes, writeField, readField } from './codec.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

/* ------------------------------------------------ "sob" option file codec -- */

/**
 * Serialise the 12-byte "sob" record (OptMenu_saveFile 0x46690): seven
 * option bytes, the 4-byte/30-ending _switchEnd bank, then _iDidAgreeSmsCnt.
 * Fails closed on the CURRENT RoP1-shaped profile (5 options / 3-byte bank)
 * — the wiring job widens the pack-2 envelope to the RoP2 layout
  * (registry `endings { bankBytes: 4, maxId: 29 }`).
 * @param {Rop2OptionProfile} profile profile ({ options[7], endings[4], smsAgreeCount })
 * @returns {Uint8Array} the 12-byte "sob" record
 */
export function encodeOptionSave(profile) {
  if (profile === null || typeof profile !== 'object') {
    throw new TypeError('encodeOptionSave: profile object required');
  }
  const { options, endings } = profile;
  if (!Array.isArray(options) || options.length !== 7) {
    throw new RangeError(`encodeOptionSave: RoP2 "sob" persists SEVEN option bytes (OptMenu_saveFile @0x466b0 loop cmp r3,#7), got ${Array.isArray(options) ? options.length : typeof options} — widen the pack-2 profile options layout (spec-port/saveload.md Step 1/4)`);
  }
  if (!Array.isArray(endings) || endings.length !== 4) {
    throw new RangeError(`encodeOptionSave: RoP2 _switchEnd is the 4-byte/30-ending bank (@0x466cc memcpy 4), got ${Array.isArray(endings) ? endings.length : typeof endings}`);
  }
  const bytes = new Uint8Array(OPTION_SAVE_BYTES);
  for (const field of OPTION_SAVE_FIELDS) writeField(bytes, field, (/** @type {any} */ (profile))[field.name]);
  return bytes;
}

/** Deserialize the 12-byte "sob" record → { options[7], endings[4], smsAgreeCount }.
 * @param {Rop2RecordBytes} bytes the 12-byte "sob" record
 * @returns {Rop2OptionProfile} decoded profile fields
 */
export function decodeOptionSave(bytes) {
  const src = asRecordBytes(bytes, OPTION_SAVE_BYTES, 'decodeOptionSave');
  /** @type {any} */
  const out = {};
  for (const field of OPTION_SAVE_FIELDS) out[field.name] = readField(src, field);
  return out;
}

/**
 * Defaults the native seeds when "sob" is ABSENT (GameData_SaveEndSwitch
 * 0x416a8..0x41710 / OptMenu_setFirst): opt0 = 1 in on/off mode else 3
 * (volume mode, _isSndVolOnOffMode), opt1 = opt2 = 1, opt3 = 4 (speed),
 * opt4 = 0, opt5 = 1, opt6 = 0, ending bank cleared, sms consent 0.
 * @param {boolean} [isSndVolOnOffMode] volume on/off-mode flag
 * @returns {Rop2OptionProfile} seeded default profile
 */
export function defaultOptionSave(isSndVolOnOffMode = false) {
  return {
    options: [isSndVolOnOffMode ? 1 : 3, 1, 1, 4, 0, 1, 0],
    endings: [0, 0, 0, 0],
    smsAgreeCount: 0,
  };
}
