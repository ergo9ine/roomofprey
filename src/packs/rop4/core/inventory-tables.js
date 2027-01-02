// @ts-check
/**
 * The CSV tables the Item object reads ([_cGVar+0xa8] CSVData +0x24 item rows, +0x28 merge rows, +0x2c disassemble rows; see
 * src/game/rop4/itemobj4.js), built from the served catalog (`public/assets4/content.json`: items[], recipes[], disassembly[]).
 * tests/rop4-parity-inventory-tables.test.js pins every row against the tables the shipped game loads (Unicorn dump,
 * tests/fixtures/rop4-parity-inventory/tables.json).
 *
 * `encode(text)` turns a catalog string into the CP949 bytes of the native char* (name / description), the same encoder the HUD's collect
 * popup uses (createCp949Encoder over the native MX font).
 */

/**
 * @param {any} v
 * @returns {any}
 */
const s8 = (v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);

/**
 * @param {any} content
 * @param {any} encode
 * @returns {any}
 */
export function createInvTables4(content, encode) {
  const items = content?.items ?? [];
  const recipes = content?.recipes ?? [];
  const disassembly = content?.disassembly ?? [];
  const names = new Map();
  /**
   * @param {any} id
   * @param {any} key
   * @returns {any}
   */
  const bytes = (id, key) => {
    const k = `${id}:${key}`;
    if (!names.has(k)) names.set(k, Uint8Array.from(encode(String(items[id]?.[key] ?? ''))));
    return names.get(k);
  };
  return {
    /** Item row `id` (16 bytes: bytes 0..3 merge recipe indices, +4 disassemble row, +8 name, +0xc description). */
    /**
     * @param {any} id
     * @returns {any}
     */
    itemRow(id) {
      const it = items[id];
      if (!it) throw new RangeError(`rop4 item tables: item ${id} is outside the catalog (${items.length})`);
      return { mix: it.mix.map(s8), type: s8(it.disAsm), name: bytes(id, 'name'), desc: bytes(id, 'dsc') };
    },
    /** Merge row `i` (8 bytes): [in0, in1, result0, result1] as s16 (-1 = none). */
    /**
     * @param {any} i
     * @returns {any}
     */
    mergeRow(i) {
      const r = recipes[i];
      if (!r) throw new RangeError(`rop4 item tables: merge row ${i} is outside the table (${recipes.length})`);
      return [r.in0, r.in1, r.result0, r.result1 === null || r.result1 === undefined ? -1 : r.result1];
    },
    /** Disassemble row `i` (6 bytes): three s16 outputs, -1 padded. */
    /**
     * @param {any} i
     * @returns {any}
     */
    disRow(i) {
      const r = disassembly[i];
      if (!r) throw new RangeError(`rop4 item tables: disassemble row ${i} is outside the table (${disassembly.length})`);
      const out = [-1, -1, -1];
      r.outputs.forEach((/** @type {any} */ v, /** @type {any} */ k) => { out[k] = v; });
      return out;
    },
  };
}
