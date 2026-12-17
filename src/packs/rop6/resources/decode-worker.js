/**
 * [p6-PH2] PH-05: the pack-6 decode Worker (module worker). It only wraps
 * `createRoP6DecodeCore` (./decode-core.js): the same engine-pinned readers
 * the main thread used to run, now off the main thread. Started by
 * `createRoP6DecodeClient` (./decode-client.js); announces itself with
 * {id: 0, ok: true, ready: true, protocol} once its imports evaluated, so a
 * worker that cannot load (no module workers, a failed import) is detected
 * by its `error` event before any request was handed to it.
 *
 * Budget: the client's `coreOpts.budgetBytes` is split per worker slot
 * (./decode-client.js) and reaches this core two ways, both honoured here:
 * the `budgetBytes` query parameter on the worker URL (read at startup,
 * before any request) and an `{op: 'init', coreOpts: {budgetBytes}}`
 * message the client posts right after `ready`, before it flushes its
 * queue. An init that arrives with a positive budget recreates the core
 * with that budget; the client only ever sends it before the first
 * request, so no resident child is lost.
 */
import { createRoP6DecodeCore, ROP6_DECODE_PROTOCOL } from './decode-core.js';

/** @param {unknown} v @returns {number | null} */
function budgetBytesOf(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

function budgetFromLocation() {
  try {
    const search = globalThis.location && globalThis.location.search;
    if (!search) return null;
    const params = new URLSearchParams(String(search));
    return budgetBytesOf(params.get('budgetBytes') ?? params.get('rop6BudgetBytes'));
  } catch {
    return null;
  }
}

/** @param {any} msg @returns {number | null} */
function budgetFromInit(msg) {
  const opts = msg && msg.coreOpts && typeof msg.coreOpts === 'object' ? msg.coreOpts : msg;
  return budgetBytesOf(opts && opts.budgetBytes);
}

let budgetBytes = budgetFromLocation();
let core = createRoP6DecodeCore(budgetBytes ? { budgetBytes } : {});
const scope = globalThis;
scope.onmessage = (event) => {
  const data = event && event.data;
  if (data && (data.op === 'init' || data.op === 'configure')) {
    const next = budgetFromInit(data);
    if (next) {
      budgetBytes = next;
      core = createRoP6DecodeCore({ budgetBytes: next });
    }
    scope.postMessage({ id: data.id ?? 0, ok: true, init: true, budgetBytes });
    return;
  }
  const { message, transfer } = core.handle(data);
  scope.postMessage(message, transfer);
};
scope.postMessage({ id: 0, ok: true, ready: true, protocol: ROP6_DECODE_PROTOCOL, budgetBytes });
