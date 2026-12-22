/**
 * [p6-PH2] PH-05 (PH1-phone-reality.md §5.3): the pack-6 byte decodes that
 * froze the main thread for 4-8 s on a phone (title art LZMA 0.7/4.1/5.6 s at
 * 1x/4x/6x, its RGBA expansion, the xlsx tables, the 367-chunk script) run
 * HERE — inside a module Worker (`./decode-worker.js`) when the browser has
 * one, or in-process on the main thread when it does not (same object, same
 * functions: `./decode-client.js` picks). Record:
 * .analysis/rop6/audit/PH2-boot-reality.md §3.
 *
 * NOTHING here is a new decoder. The core only calls the existing,
 * engine-pinned readers, imported read-only:
 *  - `decodeFttEntry` / `parseFttContainer` / `decodeImageRgba`
 *    (`./ftt.js`, whose address map is the ORIGINAL blob: LzmaDecode
 *    @0x1fb565 via `./lzma.js` -> `../rop5/lzma.js` decodeLzmaRaw; the XOR
 *    fold @0x1e7db4; DecodePixels @0x1b75b5; THEATER: LzmaDecode @0x2977b5,
 *    fold movw/movt @0x284004/@0x284008, DecodePixels @0x241ded),
 *  - `decompressLzmaAlone` (`../../game/rop5/lzma.js`: the LZMA-alone
 *    payloads of the xlsx tables and script000 chunks).
 *
 * A container CHILD is handed over as its byte span (the 12-byte file chunk
 * header + payload, from a Range read or sliced from a whole container). The
 * core frames it as a one-child container (12-byte header, a root dir of one
 * entry at offset 0, the span) and runs the SAME `parseFttContainer` +
 * `decodeFttEntry`: every check (codec gate, 13-byte framing, props 0x00,
 * outSize, the fold, read-past-EOF) runs on the same payload bytes, so the
 * output is byte-identical to decoding the whole container (pinned on real
 * staged bytes by tests/rop6-boot-perf.test.js). The decoded child stays in
 * the core (LRU, `budgetBytes`); the main thread asks for single images out
 * of it (RGBA, transferred) instead of holding the 16 MB child itself.
 *
 * Protocol (structured-clone messages; `id` echoes back):
 *   {op:'child', key, name, span, want}       -> {outSize, codec, compSize, checksum, readBytes, data?}
 *   {op:'image', key, info, offset, byteLength, atlasBit12, name?, span?}
 *                                             -> {width, height, rgba, restored?}
 *   {op:'alone', items:[{key, bytes}]}         -> {items:[{key, out}]}
 *   {op:'drop', key?}                          -> {dropped}
 *   {op:'stats'}                               -> {stats}
 * A retry image carries `name` and `span`. The core uses `span` only after a
 * cache miss, in the same handle call, and sets `restored` to report whether
 * that decode ran. A cache hit sets `restored` false. No span keeps the
 * evicted error on a miss.
 * Errors answer {ok:false, error:{name, message, info}} — an `Ftt6Error` /
 * `LzmaError` keeps its name so the caller re-throws it by name.
 */
import { parseFttContainer, decodeFttEntry, decodeImageRgba } from '../../../platform/primitives/ftt-container.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { decompressLzmaAlone } from '../../../platform/primitives/lzma.js';

export const ROP6_DECODE_PROTOCOL = 1;
/** Decoded-child cache cap inside the core (the biggest single child is ~64.6 MB). */
export const ROP6_DECODE_BUDGET = 96 * 1024 * 1024;

const SYN_HEADER = 12 + 4 + 4; // ftt header + root dir tag + one offset

/** Frame one child chunk span as a one-child container (see header). */
export function rop6FrameChildSpan(span) {
  if (!(span instanceof Uint8Array) || span.length < 4) {
    throw new PackError('FTT_ERROR', `rop6-decode: child span ${span ? span.length : 'missing'} B`, { info: {} });
  }
  const syn = new Uint8Array(SYN_HEADER + span.length);
  // magic 'ftt\0', variant 1, totalSize (recorded, never gated by the reader)
  syn[0] = 0x66; syn[1] = 0x74; syn[2] = 0x74; syn[3] = 0x00;
  syn[4] = 1;
  const total = syn.length >>> 0;
  syn[8] = total & 0xff; syn[9] = (total >>> 8) & 0xff; syn[10] = (total >>> 16) & 0xff; syn[11] = (total >>> 24) & 0xff;
  // root dir: tag 0, b1 0, count 1; offset[0] = 0 -> the child starts at base 20
  syn[12] = 0; syn[13] = 0; syn[14] = 1; syn[15] = 0;
  syn.set(span, SYN_HEADER);
  return syn;
}

/** Decode one framed child span with the engine-pinned reader. */
export function rop6DecodeChildSpan(span, name) {
  const syn = rop6FrameChildSpan(span);
  const parsed = parseFttContainer(syn, { name });
  const entry = parsed.entries[0];
  return decodeFttEntry(syn, entry, { name });
}

function safeString(v, fallback) {
  try {
    return String(v);
  } catch {
    return fallback;
  }
}

function safeCloneInfo(raw) {
  if (!raw || typeof raw !== 'object') return {};
  try {
    const parsed = JSON.parse(JSON.stringify(raw));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    const out = {};
    try {
      for (const [k, v] of Object.entries(raw)) {
        if (v === null || typeof v === 'string' || typeof v === 'boolean') out[k] = v;
        else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
        else if (typeof v === 'bigint') out[k] = String(v);
      }
    } catch { /* fallback to partial/empty info */ }
    return out;
  }
}

function errorOf(e) {
  let name = 'Error';
  let code = null;
  let message = 'Error';
  let info = {};
  try {
    if (e && e.name) name = safeString(e.name, 'Error');
  } catch { /* expected: hostile getter */ }
  try {
    if (e && typeof e.code === 'string' && e.code) code = e.code;
  } catch { /* expected: hostile getter */ }
  try {
    if (e && e.message !== undefined && e.message !== '') message = safeString(e.message, name);
    else message = safeString(e, name);
  } catch { /* expected: hostile getter */ }
  try {
    if (e && e.info && typeof e.info === 'object') info = safeCloneInfo(e.info);
  } catch { /* expected: hostile getter */ }
  return code ? { name, code, message, info } : { name, message, info };
}

export function createRoP6DecodeCore({ budgetBytes = ROP6_DECODE_BUDGET, now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) } = {}) {
  const kids = new Map(); // key -> {data, touched}
  let held = 0;
  let clock = 0;
  const stats = { child: 0, image: 0, alone: 0, evictions: 0, decodeMs: 0, held: 0 };

  const evict = (keep) => {
    if (held <= budgetBytes) return;
    const victims = [...kids.entries()].filter(([k]) => k !== keep).sort((a, b) => a[1].touched - b[1].touched);
    for (const [k, v] of victims) {
      if (held <= budgetBytes) break;
      kids.delete(k);
      held -= v.data.length;
      stats.evictions += 1;
    }
    stats.held = held;
  };

  function child({ key, name, span, want = false }) {
    const t0 = now();
    const dec = rop6DecodeChildSpan(span, name || key);
    stats.decodeMs += now() - t0;
    stats.child += 1;
    const meta = { outSize: dec.data.length, codec: dec.codec, compSize: dec.compSize, checksum: dec.checksum, readBytes: dec.readBytes };
    if (key) {
      const old = kids.get(key);
      if (old) held -= old.data.length;
      clock += 1;
      kids.set(key, { data: dec.data, touched: clock });
      held += dec.data.length;
      stats.held = held;
      evict(key);
    }
    if (want) {
      // keep the cached copy intact: the answer carries its own buffer (transferable)
      const data = key ? dec.data.slice() : dec.data;
      return { reply: { ...meta, data }, transfer: [data.buffer] };
    }
    return { reply: meta, transfer: [] };
  }

  /** One image out of a resident child, with optional span retry on a miss. */
  function image({ key, name, span, info, offset, byteLength, atlasBit12 = false }) {
    const hasSpan = span !== undefined;
    let restored = false;
    let k = kids.get(key);
    if (!k && hasSpan) {
      child({ key, name, span });
      restored = true;
      k = kids.get(key);
    }
    if (!k) {
      const e = new Error(`rop6-decode-evicted: child ${key} is not resident in the decoder`);
      e.name = 'Rop6DecodeEvicted';
      throw e;
    }
    clock += 1;
    k.touched = clock;
    const t0 = now();
    if (!(offset >= 0) || !(byteLength >= 0) || offset + byteLength > k.data.length) {
      throw new PackError('FTT_ERROR', `rop6-decode: image slice [${offset}, ${offset + byteLength}) outside child ${key} (${k.data.length} B)`, { info: {} });
    }
    const out = decodeImageRgba(info, k.data.subarray(offset, offset + byteLength), { atlasBit12: !!atlasBit12 });
    stats.decodeMs += now() - t0;
    stats.image += 1;
    const reply = { width: out.width, height: out.height, rgba: out.rgba };
    if (hasSpan) reply.restored = restored;
    return { reply, transfer: [out.rgba.buffer] };
  }

  function alone({ items }) {
    const t0 = now();
    const out = [];
    const transfer = [];
    for (const it of items || []) {
      const o = decompressLzmaAlone(it.bytes);
      out.push({ key: it.key, out: o });
      transfer.push(o.buffer);
    }
    stats.decodeMs += now() - t0;
    stats.alone += out.length;
    return { reply: { items: out }, transfer };
  }

  function drop({ key = null } = {}) {
    let dropped = 0;
    for (const [k, v] of [...kids.entries()]) {
      if (key === null || k === key || (key.endsWith('*') && k.startsWith(key.slice(0, -1)))) {
        kids.delete(k);
        held -= v.data.length;
        dropped += 1;
      }
    }
    stats.held = held;
    return { reply: { dropped }, transfer: [] };
  }

  /** One message in, one answer out (never throws). */
  function handle(msg) {
    const id = msg && msg.id;
    try {
      let r;
      switch (msg && msg.op) {
        case 'child': r = child(msg); break;
        case 'image': r = image(msg); break;
        case 'alone': r = alone(msg); break;
        case 'drop': r = drop(msg); break;
        case 'stats': r = { reply: { stats: { ...stats, resident: kids.size } }, transfer: [] }; break;
        case 'ping': r = { reply: { protocol: ROP6_DECODE_PROTOCOL }, transfer: [] }; break;
        default: throw Object.assign(new Error(`rop6-decode: unknown op ${String(msg && msg.op)}`), { name: 'Rop6DecodeError' });
      }
      return { message: { id, ok: true, ...r.reply }, transfer: r.transfer };
    } catch (e) {
      return { message: { id, ok: false, error: errorOf(e) }, transfer: [] };
    }
  }

  return { handle, has: (key) => kids.has(key), stats: () => ({ ...stats, resident: kids.size }) };
}
