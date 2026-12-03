// Regenerate tests/fixtures/rop5-ui/census.json by running the REAL parser
// (src/ui/rop5/forms.js) over the gameui container decoded from the pack.
// Usage:
//   node tests/fixtures/rop5-ui/regen.mjs        # rewrites census.json
// Tests import buildCensus() and deep-equal it against the committed file,
// so the census is always reproducible from shipped bytes. An independent
// implementation (the audit-time python walk) produced the same per-form
// aggregates; see F-ui.md "cross-check".
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';
import { decodeFttEntry, parseFttContainer } from '../../../src/platform/primitives/ftt-container.js';
import { parseRoP5Forms } from '../../../src/packs/rop5/ui/forms.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

export async function loadGameui(packPath = DEFAULT_PACK) {
  const { data } = await extractEntry(packPath, 'gameui.png');
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.length);
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const files = new Map();
  const walk = (list) => {
    for (const entry of list) {
      if (entry.file) files.set(entry.path, entry);
      else if (entry.children) walk(entry.children);
    }
  };
  walk(parsed.entries);
  const infoEntry = files.get('/0');
  if (!infoEntry) throw new Error('gameui /0 (info) missing');
  const info = decodeFttEntry(bytes, infoEntry, { name: 'gameui.png' }).data;
  const blobs = [];
  for (let i = 0; ; i += 1) {
    const entry = files.get(`/1/${i}`);
    if (!entry) break;
    blobs.push(decodeFttEntry(bytes, entry, { name: 'gameui.png' }).data);
  }
  return { entryBytes: bytes.length, entrySha: sha256(bytes), info, blobs };
}

function kindHistogram(form) {
  const hist = {};
  const visit = (control) => {
    hist[control.kind] = (hist[control.kind] ?? 0) + 1;
    for (const child of control.children) visit(child);
  };
  for (const child of form.children) visit(child);
  return hist;
}

function maxDepth(form) {
  let depth = -1;
  const visit = (control) => {
    if (control.depth > depth) depth = control.depth;
    for (const child of control.children) visit(child);
  };
  for (const child of form.children) visit(child);
  return depth;
}

export async function buildCensus(packPath = DEFAULT_PACK) {
  const { entryBytes, entrySha, info, blobs } = await loadGameui(packPath);
  const parsed = parseRoP5Forms(info, blobs);
  const forms = parsed.forms.map((form, i) => ({
    index: i,
    bytes: blobs[i].length,
    sha256: sha256(blobs[i]),
    header: form.header,
    topCount: form.children.length,
    registered: form.regOrder.length,
    maxDepth: maxDepth(form),
    kinds: kindHistogram(form),
  }));
  const intro = parsed.forms[43];
  const introRegs = intro.regOrder.map((control, regIndex) => ({
    regIndex,
    offset: control.offset,
    kind: control.kind,
    idWord: `0x${control.idWord.toString(16).padStart(8, '0')}`,
    x: control.x,
    y: control.y,
    w: control.w,
    h: control.h,
    depth: control.depth,
  }));
  return {
    container: { entryBytes, entrySha256: entrySha, infoBytes: info.length },
    count: parsed.count,
    forms,
    introRegs,
  };
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invoked) {
  const census = await buildCensus();
  writeFileSync(join(HERE, 'census.json'), `${JSON.stringify(census, null, 2)}\n`);
  console.error(`rop5-ui regen: ${census.count} forms, intro regs ${census.introRegs.length}`);
}
