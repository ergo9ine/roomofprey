/**
 * [p6-PH2] PH-05 for the two boot-time LZMA-alone containers (the xlsx tables
 * and script000): their payloads are found WITHOUT decoding (the container
 * framing only), decompressed in the decode worker (./../../render/rop6/
 * decode-client.js -> decompressLzmaAlone, the same function), and then
 * REPLAYED into the unchanged parsers (`parseRoP6Tables`, `rop6DecodeScript`)
 * through their `decompress` hook: the hook answers the worker's bytes for a
 * payload it knows (matched by byte offset AND length) and decodes anything
 * else in-process exactly as before. So the parse — and every check in it —
 * is the shipped one; only where the LZMA runs moved. Record:
 * .analysis/rop6/audit/PH2-boot-reality.md §3.
 */
import { parseFttContainer } from '../../../platform/primitives/ftt-container.js';
import { parseRoP6ScriptFile } from '../core/script.js';
import { decompressLzmaAlone } from '../../../platform/primitives/lzma.js';

const ROP6_PH2_CODEC_LZMA = 6;

/** LZMA leaves of the xlsx tables container (its chunk tree is the ftt tree; readLeaf passes bytes[at+12, at+12+csize)). */
export function rop6Ph2XlsxPayloads(bytes) {
  let parsed;
  try { parsed = parseFttContainer(bytes, { name: 'xlsx.png' }); } catch { return []; }
  const out = [];
  const walk = (list) => {
    for (const e of list) {
      if (e.file && e.file.codec === ROP6_PH2_CODEC_LZMA && e.file.payloadAt + e.file.compSize <= bytes.length) {
        out.push(bytes.subarray(e.file.payloadAt, e.file.payloadAt + e.file.compSize));
      } else if (e.children) walk(e.children);
    }
  };
  walk(parsed.entries);
  return out;
}

/** LZMA chunks of script000 (the framed file with no decompress: LZMA chunks keep payload, stream=null). */
export function rop6Ph2ScriptPayloads(bytes) {
  let file;
  try { file = parseRoP6ScriptFile(bytes, { decompress: null }); } catch { return []; }
  return file.chunks.filter((c) => c.flag === ROP6_PH2_CODEC_LZMA && c.stream === null).map((c) => c.payload);
}

/**
 * Decompress `payloads` in the decoder; resolves a replay hook
 * `decompress(payload)` for the unchanged parser + its stats.
 */
export async function rop6Ph2Predecompress(decoder, payloads) {
  const byOffset = new Map();
  const st = { payloads: payloads.length, inBytes: 0, outBytes: 0, hits: 0, misses: 0, mode: decoder && typeof decoder.mode === 'function' ? decoder.mode() : 'none' };
  if (decoder && payloads.length) {
    const items = payloads.map((p, i) => ({ key: i, bytes: p }));
    for (const p of payloads) st.inBytes += p.length;
    const outs = await decoder.alone(items);
    for (const o of outs) {
      const p = payloads[o.key];
      byOffset.set(p.byteOffset, { length: p.length, out: o.out });
      st.outBytes += o.out.length;
    }
    st.mode = decoder.mode();
  }
  const decompress = (payload) => {
    const hit = payload instanceof Uint8Array ? byOffset.get(payload.byteOffset) : null;
    if (hit && hit.length === payload.length) {
      st.hits += 1;
      byOffset.delete(payload.byteOffset); // each payload is decoded once; free the copy
      return hit.out;
    }
    st.misses += 1;
    return decompressLzmaAlone(payload);
  };
  return { decompress, stats: st };
}
