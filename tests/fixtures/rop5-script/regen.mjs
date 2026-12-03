// Regenerate tests/fixtures/rop5-script/corpus.json by running the REAL parser
// (src/game/rop5/script.js) over every stream in streams.bin. Usage:
//   node tests/fixtures/rop5-script/regen.mjs        # rewrites corpus.json
// Tests import buildCorpus() and deep-equal it against the committed file,
// so the corpus is always reproducible by running the parser. A second,
// independent implementation (the audit-time python walk) produced the same
// shared aggregates; see B-script.md "cross-check".
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const isHangul = (cp) => cp >= 0xac00 && cp <= 0xd7a3;

export function buildCorpus() {
  const meta = JSON.parse(readFileSync(join(HERE, 'streams.json'), 'utf8'));
  const blob = readFileSync(join(HERE, 'streams.bin'));
  const u8 = new Uint8Array(blob.buffer, blob.byteOffset, blob.length);
  const streamOf = (e) => u8.subarray(e.streamOff, e.streamOff + e.streamLen);

  const info = u8[0] | (u8[1] << 8) | (u8[2] << 16) | (u8[3] << 24);
  const last = meta[meta.length - 1];
  const fileSize = 702642;

  const perChunk = [];
  const globalHist = {};
  const firstOpHist = {};
  const lastOpHist = {};
  let totalCmds = 0;
  let totalBlocks = 0;
  let chunksWithDupIds = 0;
  let bankText = 0;
  let bankTable = 0;
  let op65attempt = 0;
  let op65resolved = 0;
  const textErrors = {};
  const wildTexts = [];
  const textSamples = [];
  let textsWithHangul = 0;
  let hangulChars = 0;
  let needsVmArgs = 0;
  let indirectArgs = 0;
  let extraNonempty = 0;
  const u16HighBit = {};

  for (let i = 1; i < meta.length; i++) {
    const e = meta[i];
    const s = streamOf(e);
    const { blocks } = parseRoP5Script(s, { bank: e.bank, count: e.hdrB, chunkIndex: e.i });
    const hist = {};
    const blocksums = [];
    const ids = new Set();
    let dup = false;
    let cmds = 0;
    let first = null;
    let lastCmd = null;
    for (const b of blocks) {
      if (ids.has(b.id)) dup = true;
      ids.add(b.id);
      const bh = {};
      for (const c of b.commands) {
        cmds++;
        hist[c.op] = (hist[c.op] ?? 0) + 1;
        globalHist[c.op] = (globalHist[c.op] ?? 0) + 1;
        bh[c.op] = (bh[c.op] ?? 0) + 1;
        if (!first) first = { op: c.op };
        lastCmd = { op: c.op };
        if (c.args.extra.length) extraNonempty++;
        for (const a of c.args.argv) {
          if (a.indirect) indirectArgs++;
          if (a.needsVm) needsVmArgs++;
          if (a.w === 'u16' && a.raw >= 0x8000) u16HighBit[c.op] = (u16HighBit[c.op] ?? 0) + 1;
          if (a.text !== null) {
            if (c.op === 65) { op65attempt++; op65resolved++; }
            let hang = 0;
            for (const ch of a.text) {
              const cp = ch.codePointAt(0);
              if (isHangul(cp)) { hang++; hangulChars++; }
            }
            if (hang > 0) textsWithHangul++;
            if (c.op === 65 && textSamples.length < 6) {
              textSamples.push({ chunk: e.i, at: c.at, off: a.raw, esc: a.text });
            }
          } else if (a.textError !== null) {
            if (c.op === 65) op65attempt++;
            textErrors[a.textError.kind] = (textErrors[a.textError.kind] ?? 0) + 1;
            wildTexts.push({ chunk: e.i, at: c.at, op: c.op, arg: a.i, off: a.raw, kind: a.textError.kind });
          } else if (c.op === 65 && a.i === 2) {
            op65attempt++;
          }
        }
      }
      const bs = { id: b.id, offset: b.offset, count: b.commands.length, firstOp: b.commands[0].op, lastOp: b.commands[b.commands.length - 1].op, hist: bh };
      blocksums.push(bs);
      firstOpHist[bs.firstOp] = (firstOpHist[bs.firstOp] ?? 0) + 1;
      lastOpHist[bs.lastOp] = (lastOpHist[bs.lastOp] ?? 0) + 1;
    }
    if (dup) chunksWithDupIds++;
    totalCmds += cmds;
    totalBlocks += blocks.length;
    const bankLen = s.length - e.bank;
    if (bankLen > 0) bankText++;
    else bankTable++;
    perChunk.push({
      chunk: e.i, cmds, blocks: blocks.length, hist, first, last: lastCmd, bankLen,
      blocksums, sha256: sha256(s),
    });
  }

  return {
    file: 'script000.png',
    fileSize,
    chunks: meta.length,
    chunk0: { info },
    footer: { offset: last.fileOff + 8 + last.srcLen, length: fileSize - (last.fileOff + 8 + last.srcLen) },
    perChunk,
    globalHist,
    totalCmds,
    totalBlocks,
    firstOpHist,
    lastOpHist,
    chunksWithDupIds,
    bankText,
    bankTable,
    textSamples,
    op65resolved: [op65attempt, op65resolved],
    textErrors,
    wildTexts,
    textsWithHangul,
    hangulChars,
    needsVmArgs,
    indirectArgs,
    extraNonempty,
    u16HighBit,
  };
}

const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const corpus = buildCorpus();
  writeFileSync(join(HERE, 'corpus.json'), JSON.stringify(corpus));
  console.log(`corpus.json: ${corpus.totalCmds} cmds, ${corpus.totalBlocks} blocks, ${corpus.perChunk.length} chunks`);
}
