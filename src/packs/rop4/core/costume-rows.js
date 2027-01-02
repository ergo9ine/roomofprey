// @ts-check
/**
 * CSV 12 (the costume table: `CSVData::LoadCsvData(12)` 0x4f8bc -> `Set_Costume` 0x4e554, 54 rows = 9 characters x 6 slots, pitch
 * 0x14: +0 / +1 two id bytes, +4 / +8 / +0xc / +0x10 four C strings) behind `host.services.costumeRows`. The rows are built from the
 * served content bundle (public/assets4/content.json `costumes`: setName, body, accessory, head = the four strings in record order) and
 * every text is handed out as its stored CP949 bytes (src/resources/rop4/cp949enc.js; the `text` draw op carries them).
 * Slot 0 of a character is the default set ("기본"), slots 1..5 the five sets the costume pages list.
 */
import { encodeCp949 } from '../../../platform/primitives/cp949.js';

export const ROP4_COSTUME_ROWS = 54;
const FIELDS = ['setName', 'body', 'accessory', 'head'];

/** @param {any} content the loaded content bundle (loadRoP4Content): `costumes` rows in record order */
export function createCostumeRows(content) {
  const rows = content.costumes ?? [];
  const cache = new Map();
  return {
    count: rows.length,
    /** The C string at row offset +4 (field 1) / +8 (2) / +0xc (3) / +0x10 (4) of row `i` as CP949 bytes. */
    /**
     * @param {any} i
     * @param {any} field
     * @returns {any}
     */
    text(i, field) {
      const r = rows[i];
      if (!r) throw new RangeError(`rop4 csv: costume row ${i} is outside the table (${rows.length})`);
      if (!(field >= 1 && field <= 4)) throw new RangeError(`rop4 csv: costume text field ${field}`);
      const key = i * 8 + field;
      if (!cache.has(key)) cache.set(key, encodeCp949(r[FIELDS[field - 1]] ?? ''));
      return cache.get(key);
    },
  };
}
