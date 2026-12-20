// @ts-check
/** RoP5 shared 960x640 design-space transform and title version helpers.
 *
 * Extracted from legacy `title-paint.js` as the single canonical viewport
 * scaling and title-version contract shared by `host/boot.js`,
 * `host/session.js`, `host/title-router.js`, and `host/cfl-ui-bridge.js`.
 * @module render/rop5/surface
 */

import { getRoP5Text } from '../core/tables.js';
import { ROP5_FONT_SLOTS } from './typography.js';

/** Canonical Pack-5 design framebuffer size (`1_43.bin` header 960x640). */
export const ROP5_DESIGN_SURFACE = Object.freeze({ width: 960, height: 640 });

const TITLE_APP_VERSION_FALLBACK = '1.0.0';
const TITLE_VERSION_TABLE_PLACEHOLDER = 'v 20';

/**
 * Execute `fn` on `ctx2d` under a uniform scale mapping canonical
 * `(designW x designH)` design space onto the live backing canvas
 * `(canvas.width x canvas.height)`. Falls back to identity when `ctx2d`
 * lacks `setTransform` or backing canvas dimensions (unit mock contexts).
 * @template T
 * @param {any} ctx2d
 * @param {number} designW
 * @param {number} designH
 * @param {() => T} fn
 * @returns {T}
 */
export function rop5WithDesignTransform(ctx2d, designW, designH, fn) {
  const cw = ctx2d?.canvas?.width;
  const ch = ctx2d?.canvas?.height;
  const canTransform = typeof ctx2d?.setTransform === 'function'
    && Number.isFinite(cw) && cw > 0
    && Number.isFinite(ch) && ch > 0
    && Number.isFinite(designW) && designW > 0
    && Number.isFinite(designH) && designH > 0;
  if (!canTransform) return fn();
  ctx2d.save();
  try {
    ctx2d.setTransform(cw / designW, 0, 0, ch / designH, 0, 0);
    return fn();
  } finally {
    ctx2d.restore();
  }
}

/** @param {any} rows @returns {DataView | null} */
function rowsDataView(rows) {
  if (!rows) return null;
  if (rows instanceof DataView) return rows;
  if (ArrayBuffer.isView(rows)) return new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  if (rows instanceof ArrayBuffer) return new DataView(rows);
  if (Array.isArray(rows)) return new DataView(new Uint8Array(rows).buffer);
  return null;
}

/** @param {any} tables @param {number} row @returns {string | null} */
function readSet39Text(tables, row) {
  const sheet = tables?.sheets?.SET_39;
  if (!sheet || sheet.stride !== 4) return null;
  const dv = rowsDataView(sheet.rows);
  if (!dv) return null;
  const rawCount = Number(sheet.count);
  const count = Number.isInteger(rawCount) ? rawCount : Math.floor(dv.byteLength / 4);
  if (row < 0 || row >= count || row * 4 + 4 > dv.byteLength) return null;
  try {
    const off = dv.getUint32(row * sheet.stride, true);
    const text = getRoP5Text(tables, 'pool', off);
    return typeof text === 'string' ? text : null;
  } catch {
    return null;
  }
}

/**
 * Resolve the canonical title version string (`DrawTitleGameVer` 0x177940):
 * explicit `appVersion`/`version` wins, a non-placeholder SET_39 join
 * (rows 267 + 1) is preserved, and the shipped `'v 20'`/empty/missing
 * placeholder falls back to `'1.0.0'` unless `useAppVersion: false`.
 * @param {any} tables
 * @param {string | { appVersion?: string, version?: string, useAppVersion?: boolean }} [opts]
 * @returns {string}
 */
export function rop5TitleVersionText(tables, opts = {}) {
  const rawAppVersion = typeof opts === 'string' ? opts : (opts?.appVersion ?? opts?.version);
  const appVersion = typeof rawAppVersion === 'string' ? rawAppVersion.trim() : '';
  if (appVersion) return appVersion;
  const prefix = readSet39Text(tables, 267);
  const suffix = readSet39Text(tables, 1);
  const joined = prefix === null || suffix === null ? '' : `${prefix}${suffix}`;
  if (joined.trim() !== '' && joined !== TITLE_VERSION_TABLE_PLACEHOLDER) return joined;
  if (typeof opts === 'object' && opts?.useAppVersion === false) {
    return joined.trim() !== '' ? joined : TITLE_VERSION_TABLE_PLACEHOLDER;
  }
  return TITLE_APP_VERSION_FALLBACK;
}

/**
 * Form 53/54 `reg 23` (`pnlVersion`) version text descriptor (`DrawTitleGameVer` 0x177940).
 * @param {number} reg
 * @param {{ x?: number, y?: number, w?: number, h?: number } | null} rect
 * @param {any} tables
 * @param {string | { appVersion?: string, version?: string, useAppVersion?: boolean }} [opts]
 */
export function rop5TitleVersionDrawCall(reg, rect, tables, opts = {}) {
  const x = Number.isFinite(rect?.x) ? Number(rect?.x) : 10;
  const y = Number.isFinite(rect?.y) ? Number(rect?.y) : 5;
  const w = Number.isFinite(rect?.w) && Number(rect?.w) > 0 ? Number(rect?.w) : 940;
  const h = Number.isFinite(rect?.h) && Number(rect?.h) > 0 ? Number(rect?.h) : 32;
  return {
    kind: 'panel-text',
    reg,
    role: 'pnlVersion',
    rect: { x, y, w, h },
    text: rop5TitleVersionText(tables, opts),
    fontSlot: 1,
    fontSize: ROP5_FONT_SLOTS.slot1.size,
    lineHeight: ROP5_FONT_SLOTS.slot1.height,
    align: 'center',
    valign: 'middle',
    fill: '#adbdb2',
    outline: '#edefee',
  };
}
