// Regenerate tests/fixtures/rop5-scene/tags.json from shipped bytes.
// Usage: node tests/fixtures/rop5-scene/regen.mjs   # rewrites tags.json
// Provenance: op65 strings via the committed streams fixture (chunk/block/
// stroff), pool strings via the live pack (pool offsets). Control bytes
// are JSON-escaped (\\u0007); Korean text stays real UTF-8.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT_FIX = join(HERE, '..', 'rop5-script');

function loadOp65(pred) {
  const meta = JSON.parse(readFileSync(join(SCRIPT_FIX, 'streams.json'), 'utf8'));
  const blob = readFileSync(join(SCRIPT_FIX, 'streams.bin'));
  const u8 = new Uint8Array(blob.buffer, blob.byteOffset, blob.length);
  const out = [];
  for (const e of meta) {
    if (e.streamLen === 0) continue;
    const stream = u8.subarray(e.streamOff, e.streamOff + e.streamLen);
    let parsed;
    try {
      parsed = parseRoP5Script(stream, { bank: e.bank, count: e.hdrB, chunkIndex: e.i });
    } catch { continue; }
    for (const b of parsed.blocks) {
      for (const c of b.commands) {
        if (c.op !== 65) continue;
        for (const a of c.args.argv) {
          if (a.text === null || a.text === undefined) continue;
          const raw = Buffer.from(a.text, 'utf8');
          const hit = pred(raw, { chunk: e.i, block: b.id, stroff: a.raw });
          if (hit) out.push({ chunk: e.i, block: b.id, stroff: a.raw, text: a.text });
          if (out.length >= 8) return out;
        }
      }
    }
  }
  return out;
}

const has07 = (raw) => raw.includes(0x07);
const has0b = (raw) => raw.includes(0x0b);

// 1. first mid-line single-span string (no \n inside the span)
const single = loadOp65((raw) => {
  if (!has07(raw) || !has0b(raw) || raw.includes(0x0a)) return false;
  let depth = 0;
  for (const v of raw) {
    if (v === 0x07) depth += 1;
    else if (v === 0x0b) depth -= 1;
  }
  return depth === 0 && raw.filter((v) => v === 0x07).length === 1;
}).slice(0, 1);

// 2. first \n-bearing string with spans (the lag case across a break)
const multi = loadOp65((raw) => {
  if (!has07(raw)) return false;
  return raw.includes(0x0a);
}).slice(0, 1);

// 3. the nested-span string (chunk 2, stroff 4074)
const nested = loadOp65((raw, loc) => loc.chunk === 2 && loc.stroff === 4074).slice(0, 1);

// 4. the 0xEC-letter string (chunk 95, stroff 949)
const ecLetter = loadOp65((raw, loc) => loc.chunk === 95 && loc.stroff === 949).slice(0, 1);

// 5. first string with two sequential spans
const twoSpans = loadOp65((raw) => {
  if (raw.includes(0x0a)) return false;
  return raw.filter((v) => v === 0x07).length === 2 && raw.filter((v) => v === 0x0b).length === 2;
}).slice(0, 1);

// pool: the two unclosed spans + one closed pool span
const xlsx = await extractEntry(DEFAULT_PACK, 'xlsx.png');
const tables = parseRoP5Tables(new Uint8Array(xlsx.data.buffer, xlsx.data.byteOffset, xlsx.data.byteLength));
const pool = tables.pool;
const dec = new TextDecoder();
function poolStringAt(off) {
  let end = off;
  while (end < pool.length && pool[end] !== 0) end += 1;
  return dec.decode(pool.subarray(off, end));
}
const poolUnclosed = [219586, 247353].map((off) => ({ poolOff: off, text: poolStringAt(off) }));
let poolClosed = null;
{
  let start = 0;
  for (let i = 0; i <= pool.length && !poolClosed; i += 1) {
    if (i === pool.length || pool[i] === 0) {
      if (i > start) {
        const s = pool.subarray(start, i);
        let on = 0;
        let off = 0;
        for (const v of s) {
          if (v === 0x07) on += 1;
          else if (v === 0x0b) off += 1;
        }
        if (on === 1 && off === 1) poolClosed = { poolOff: start, text: dec.decode(s) };
      }
      start = i + 1;
    }
  }
}

// answer-text shape census (op104): \n and tag counts
const answerShape = { n: 0, withLF: 0, withTag: 0, maxLen: 0 };
{
  const meta = JSON.parse(readFileSync(join(SCRIPT_FIX, 'streams.json'), 'utf8'));
  const blob = readFileSync(join(SCRIPT_FIX, 'streams.bin'));
  const u8 = new Uint8Array(blob.buffer, blob.byteOffset, blob.length);
  for (const e of meta) {
    if (e.streamLen === 0) continue;
    const stream = u8.subarray(e.streamOff, e.streamOff + e.streamLen);
    let parsed;
    try {
      parsed = parseRoP5Script(stream, { bank: e.bank, count: e.hdrB, chunkIndex: e.i });
    } catch { continue; }
    for (const b of parsed.blocks) {
      for (const c of b.commands) {
        if (c.op !== 104) continue;
        for (const a of c.args.argv) {
          if (a.text === null || a.text === undefined) continue;
          const raw = Buffer.from(a.text, 'utf8');
          answerShape.n += 1;
          if (raw.includes(0x0a)) answerShape.withLF += 1;
          if (raw.includes(0x07)) answerShape.withTag += 1;
          if (raw.length > answerShape.maxLen) answerShape.maxLen = raw.length;
        }
      }
    }
  }
}

const tags = {
  kind: 'rop5.sceneTags',
  single: single[0],
  multi: multi[0],
  nested: nested[0],
  ecLetter: ecLetter[0],
  twoSpans: twoSpans[0],
  poolUnclosed,
  poolClosed,
  answerShape,
};
for (const [k, v] of Object.entries(tags)) {
  if (k !== 'kind' && k !== 'answerShape' && (v === undefined || (Array.isArray(v) && v.length === 0))) {
    throw new Error(`fixture miss: ${k}`);
  }
}
writeFileSync(join(HERE, 'tags.json'), `${JSON.stringify(tags, null, 2)}\n`, 'utf8');
console.log('wrote tags.json', JSON.stringify(answerShape));
