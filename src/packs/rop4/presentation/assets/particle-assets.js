// @ts-check
/** RoP4 room particle assets (staged by scripts/rop4-stage-rest.mjs under
 *  public/assets4/rest): per par id the `ptb2` table df(1481 + id)_0 (raw record
 *  bytes) and the sprite definition df(1470 + id)_0; the pixel container
 *  df(1460 + id)_0 rides the room's own image group. */
import { loadRoP4SpriteDef } from '../render/sprite-def.js';
import { ROP4_PAR_TABLE_BASE, ROP4_PAR_DEF_BASE } from '../../domain/room-particles.js';

export const parTableUrl4 = (/** @type {any} */ id) => `/assets4/rest/data/df${ROP4_PAR_TABLE_BASE + id}_0.json`;

function b64ToBytes(/** @type {any} */ b64) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const rev = new Map();
  for (let i = 0; i < alphabet.length; i += 1) rev.set(alphabet[i], i);
  let padding = 0;
  if (b64.endsWith('==')) padding = 2;
  else if (b64.endsWith('=')) padding = 1;
  const out = new Uint8Array(((b64.length * 3) >> 2) - padding);
  let o = 0;
  for (let i = 0; i < b64.length; i += 4) {
    const triple = ((rev.get(b64[i]) ?? 0) << 18) | ((rev.get(b64[i + 1]) ?? 0) << 12)
      | ((rev.get(b64[i + 2]) ?? 0) << 6) | (rev.get(b64[i + 3]) ?? 0);
    if (o < out.length) { out[o] = (triple >> 16) & 0xff; o += 1; }
    if (o < out.length) { out[o] = (triple >> 8) & 0xff; o += 1; }
    if (o < out.length) { out[o] = triple & 0xff; o += 1; }
  }
  return out;
}

/**
 * @param {(url:string)=>Promise<object>} fetchJson pack-local JSON reader
 * @param {number[]} ids par ids (`placement.imgIdx`)
 * @returns {Promise<{tables: Map<number, Uint8Array>, defs: Map<number, object>}>}
 */
export async function loadParAssets4(/** @type {any} */ fetchJson, /** @type {any} */ ids) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 parassets: fetchJson must be a function');
  const tables = new Map();
  const defs = new Map();
  await Promise.all([...new Set(ids)].map(async (/** @type {any} */ id) => {
    const doc = await fetchJson(parTableUrl4(id));
    if (!doc || doc.kind !== 'raw' || typeof doc.payloadB64 !== 'string') throw new Error(`rop4 parassets: df${ROP4_PAR_TABLE_BASE + id}_0 is not a staged raw table`);
    const bytes = b64ToBytes(doc.payloadB64);
    if (typeof doc.record?.size === 'number' && bytes.length !== doc.record.size) {
      throw new Error(`rop4 parassets: df${ROP4_PAR_TABLE_BASE + id}_0 payload ${bytes.length} != record size ${doc.record.size}`);
    }
    tables.set(id, bytes);
    const def = await loadRoP4SpriteDef(fetchJson, `df${ROP4_PAR_DEF_BASE + id}_0`, { rest: true });
    defs.set(id, def.def);
  }));
  return { tables, defs };
}
