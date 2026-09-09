#!/usr/bin/env node
/** Stage extra RoP4 sprite-definition resources (additive; never touches the
 *  shared defs/manifest.json): `node scripts/rop4-stage-sprite-defs-extra.mjs 2136 ...`.
 *  Same per-record proof and same asset JSON shape as scripts/rop4-stage.mjs
 *  (readRecord size+sha256 against the VFS manifest, parseRoP4SpriteDef
 *  exact-EOF). Default id list = the save/audit lane's defs:
 *   - 2136 = `QuickSave::Init @0xc6058` def (`mov r2,#0x850; add r2,r2,#8 @0xc6128/@0xc613c`),
 *     image base 2125 (`mov r3,#0x840; add r3,r3,#0xd @0xc612c/@0xc6130`).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP4SpriteDef, spriteDefActionActiveSeqs, spriteDefPresentableFrame } from '../src/render/rop4/spritedef.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const RECORDS = join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const DEST = join(ROOT, 'public', 'assets4', 'defs');
const ids = process.argv.slice(2).map(Number).filter(Number.isInteger);
const list = ids.length > 0 ? ids : [2136];

if (!existsSync(MANIFEST) || !existsSync(RECORDS)) {
  console.error('rop4-stage-sprite-defs-extra: source corpus missing (.analysis/rop4)');
  process.exit(2);
}
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const byName = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));
mkdirSync(DEST, { recursive: true });
for (const id of list) {
  const name = `df${id}_0`;
  const rec = byName.get(name);
  if (!rec) throw new Error(`${name} is not in the RoP4 manifest`);
  const file = join(RECORDS, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  const bytes = new Uint8Array(readFileSync(file));
  if (bytes.length !== rec.size) throw new Error(`${name} dump ${bytes.length} != manifest size ${rec.size}`);
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (sha !== rec.sha256) throw new Error(`${name} sha256 ${sha} != manifest ${rec.sha256}`);
  const def = parseRoP4SpriteDef(bytes);
  if (def.exactEof !== true || def.consumed !== bytes.length) throw new Error(`${name} not exact-EOF (${def.consumed}/${bytes.length})`);
  const presentable = spriteDefPresentableFrame(def, 0);
  const doc = {
    format: 'roomofprey4-spritedef-asset-v1',
    asset: name,
    record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
    kind: 'sprite-def',
    framing: 'raw sprite-definition resource bytes, exact-EOF via src/render/rop4/spritedef.js parseRoP4SpriteDef (SP_LoadSpriteRes @0xcb094 / helper @0xcaad0; relImages + s16 extents @0xd2818 @0xca02c/@0xca03c; 6/11-byte frames @0xcad98-9c)',
    payloadB64: Buffer.from(bytes).toString('base64'),
    parse: {
      relImgCount: def.relImgCount,
      relImages: [...def.relImages],
      actionCount: def.actionCount,
      consumed: def.consumed,
      exactEof: def.exactEof,
      action0ActiveSeqs: spriteDefActionActiveSeqs(def, 0),
      action0Presentable: presentable !== null,
      action0Child: presentable ? presentable.child : null,
      action0Extents: presentable ? [presentable.extentX, presentable.extentY] : null,
    },
  };
  writeFileSync(join(DEST, `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
  console.log(`staged ${name} (${rec.size} B, ${def.actionCount} actions)`);
}
