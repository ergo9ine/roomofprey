// @ts-check
/** NPC switch bank geometry and packing. */
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

/**
 * Raw `_switchNPC 0xa1360` bank geometry, byte-for-byte from the binary:
 *  - `GameData_getMapSwitchNpc 0x40448`: `cmp r0,#0x31 0x40448 / subgt #0x32
 *    0x4044c / mov r3,#0x14 0x40454 / mul` — map slot × 20; the s8 fold is
 *    the SAME shape as getMapSwitchDoor 0x404f8 (backdrop image id, ≥0x32
 *    shifted by 50).
 *  - `GameData_setSwitchNpc 0x4046c` (op33-motion tail 0x3afc8, m =
 *    s8(Map_getMapBackImgIdx 0x5d2a0)): row = getMapSwitchNpc(m) + npcId,
 *    tail `b GameData_setSwitch 0x3ff58` — 2-bit MSB-first rows
 *    (`ldrb [bank,id>>2]` shifted `6-2*(id&3)`), the same packing charBytes
 *    uses. 251 bytes = 1004 rows (slot 0..49 + 4 rows).
 *  - Reader: `GameData_setNpcObjectIdx 0x41d30` ← `Map_loadMap 0x61050` —
 *    the ENTRY REPLAY re-issues rows base..base+Map_getAniObjCnt−1 as NPC
 *    object motions (`getSwitchNpc 0x40428` in the loop); skipped entirely
 *    when the folded slot > 50 (0x41d48 `cmp #0x32 / ble`). The
 *    `getSwitchNpc 0x4041c` helper itself has ZERO callers in the binary.
 */
export const NPC_ROWS_PER_MAP = 0x14; // mov r3,#0x14 @0x40454
const NPC_BANK_BYTES = 0xfb;   // memcpy width @0x418b0 (mov r2,#0xfb)

/** s8-folded map slot of a backdrop image id (getMapSwitchNpc 0x40448).
 * @param {number} imageIdByte backdrop image id byte
 * @returns {number} s8-folded map slot
 */
export function mapNpcSwitchSlot(imageIdByte) {
  const m = ((imageIdByte & 0xff) << 24) >> 24; // ldrb then lsl#24/asr#24 (s8)
  return m > 0x31 ? m - 0x32 : m;
}

/** Pack {row, value(0..3)} entries into the 251-byte raw bank (memset-zero
 *  base, 2-bit MSB-first rows — GameData_setSwitch 0x3ff58). Throws on any
 *  row past the bank (0..1003) or a value outside 0..3: fail closed, never a
 *  silent truncation of a legal native write.
 * @param {ReadonlyArray<Rop2NpcEntry>} entries {row, value} rows to pack
 * @returns {number[]} the 251-byte raw bank
 */
export function packNpcSwitchBank(entries) {
  const bank = new Array(NPC_BANK_BYTES).fill(0);
  for (const { row, value } of entries) {
    if (!Number.isInteger(row) || row < 0 || row >= NPC_BANK_BYTES * 4) {
      throw new RangeError(`packNpcSwitchBank: row ${row} outside 0..${NPC_BANK_BYTES * 4 - 1}`);
    }
    if (!Number.isInteger(value) || value < 0 || value > 3) {
      throw new RangeError(`packNpcSwitchBank: row ${row} value ${value} outside 0..3 (2-bit store @0x3ff58)`);
    }
    const shift = 6 - 2 * (row & 3);
    bank[row >> 2] = (bank[row >> 2] & ~(3 << shift) | ((value & 3) << shift)) & 0xff;
  }
  return bank;
}
