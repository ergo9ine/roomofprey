// @ts-check
/**
 * Pack-neutral UI surface adapter contract helpers (`E10` §2.2,
 * `PORT_COMPLETION_PLAN` §3.2).
 *
 * Promotes the proven uniform adapter helpers from `src/ui/rop2/host/contract.js`
 * (`makePublisher`, `callSeam`, `clientPointer`, `jsonCap`, `bankText`) so
 * Packs 2–6 never need cross-pack imports.
 */

export const SURFACE_ADAPTER_LIFECYCLE = Object.freeze([
  'mount',
  'tick',
  'paint',
  'handlePointer',
  'handleClientPointer',
  'handleKey',
  'dismiss',
  'unmount',
  'status',
]);

/**
 * Dataset / diagnostic publisher: `ctx.publish` wins; else `canvas.dataset`; else silent.
 * @param {{ publish?: (key: string, value: string) => void, canvas?: { dataset?: Record<string, string | undefined> } }} [ctx]
 * @returns {(key: string, value: unknown) => void}
 */
export function makePublisher(ctx = {}) {
  if (typeof ctx.publish === 'function') {
    return (key, value) => { (/** @type {(key: string, value: string) => void} */ (ctx.publish))(key, String(value)); };
  }
  const dataset = ctx.canvas?.dataset;
  if (dataset) {
    return (key, value) => {
      try {
        dataset[key] = String(value);
      } catch {
        /* expected: detached or read-only dataset node */
      }
    };
  }
  return () => {};
}

/** Optional guarded session-seam invocation. @param {Record<string, any> | null | undefined} session @param {string} name @param {...any[]} args @returns {any} */
export function callSeam(session, name, ...args) {
  if (!session || typeof session[name] !== 'function') return null;
  return session[name](...args);
}

/** Map client coordinates through `ctx.mapper.toLogical` into logical pointer handling. @param {{mapper?: {toLogical?: (clientX: number, clientY: number) => ({x: number, y: number} | null | undefined)}}} ctx @param {(x: number, y: number) => any} handlePointer @returns {(clientX: number, clientY: number) => any} */
export function clientPointer(ctx, handlePointer) {
  return (clientX, clientY) => {
    const p = ctx.mapper?.toLogical?.(clientX, clientY);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    return handlePointer(p.x, p.y);
  };
}

/** Serialize diagnostic state with a hard character cap. @param {unknown} value @param {number} [limit] @returns {string} */
export function jsonCap(value, limit = 900) {
  /** @type {string | undefined} */ let s;
  try {
    s = JSON.stringify(value);
  } catch {
    /* expected: circular or non-JSON diagnostic value */
    s = String(value);
  }
  if (typeof s !== 'string') s = String(s);
  return s.length > limit ? `${s.slice(0, limit)}…` : s;
}

/** Look up one non-empty entry from a content text bank (`null` when absent). @param {{textBanks?: Record<string, {entries?: Record<string, unknown>}> | null | undefined} | null | undefined} content @param {string} bankName @param {string} id @returns {string | null} */
export function bankText(content, bankName, id) {
  const v = content?.textBanks?.[bankName]?.entries?.[id];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/**
 * Verify an adapter object implements all 9 uniform lifecycle methods.
 * @param {unknown} adapter
 * @returns {boolean}
 */
export function validateSurfaceAdapter(adapter) {
  if (!adapter || typeof adapter !== 'object') return false;
  return SURFACE_ADAPTER_LIFECYCLE.every((name) => typeof (/** @type {Record<string, unknown>} */ (adapter))[name] === 'function');
}
