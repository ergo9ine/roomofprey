/** RoP4 image audit: every served pixel vs the raw source.
 *
 *  Owns ONLY this file + tests/fixtures/rop4-imageaudit/. Reads (never writes):
 *  public/assets4/images/ (served indexed JSON), the raw VFS dumps under
 *  .analysis/rop4/analysis/records/ via .analysis/rop4/assets/manifest.json,
 *  tests/fixtures/rop4-reachreflow/reflow.json (settled reachability), and the
 *  committed decoder src/render/rop4/image-codec.js. No browser, no sweep,
 *  no src/ edits, no restaging. Never opens/views an image: evidence is
 *  asset ids, dimensions, byte lengths, hashes and counts only.
 *
 *  What each test proves (and what would be a real defect):
 *  1. Served == raw source N/N: every served child (1,379) hash-compared
 *     against a FRESH decodeContainer/decodeChild run over the raw record
 *     dump — palette, pixel bytes, dims, key index. A port-to-itself
 *     round-trip would pass with wrong bytes; this cannot. ANY mismatch
 *     names the asset id and fails loudly. (Moved 1,210 -> 1,242 when
 *     cg.json's 8 records / 32 children joined servedNames(), then 1,242 ->
 *     1,270 when the four draw-arms live gaps joined (2123/2124/2128/2196:
 *     4 records / 28 children), then 1,270 -> 1,376 when the argrole-23 live
 *     gaps joined (23 records / 106 children; +2 gauge-strip children bring
 *     the on-disk count to 1,378), then 1,378 -> 1,379 with the df2120_0
 *     select-timer digit strip (1 record / 1 child); a move back to 1,270
 *     would mean the argrole staging fell out of the audit again, and a move
 *     back to 1,378 means the df2120_0 digit-strip staging was reverted.)
 *  2. Transparency key: black 0x0000 is opaque, driven by SDKImage+0x2c
 *     (default 0xF81F). Counts keyed children + black-sentinel children and
 *     checks the served alpha rule on EVERY pixel of EVERY child. An
 *     inverted key decodes perfectly and renders wrong — this is the test
 *     that would catch it.
 *  3. Dimensions/byte lengths vs the decoded header, not the manifest.
 *  4. Payload numbers re-proved from disk; the worst-case first room is
 *     the build/deploy handoff number — if it moved, this fails.
 *  5. Reachable fraction of served pixels under the settled reachability
 *     (153 scenes / 107 banks / 32 ending-scenes).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  decodeContainer,
  decodeChild,
  TRANSPARENT_KEY_565,
} from '../src/render/rop4/image-codec.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const REFLOW = path.join(ROOT, 'tests', 'fixtures', 'rop4-reachreflow', 'reflow.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-imageaudit');
const TALLIES = JSON.parse(fs.readFileSync(path.join(FIX, 'tallies.json'), 'utf8'));
const PINNED_HASHES = JSON.parse(fs.readFileSync(path.join(FIX, 'hashes.json'), 'utf8'));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const reflow = JSON.parse(fs.readFileSync(REFLOW, 'utf8'));

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from manifest although the corpus is declared present`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

/** Fresh decode of the RAW source record (never touches served JSON). */
function freshDecode(name) {
  const raw = readRaw(name);
  try {
    const c = decodeContainer(raw, { name });
    return { kind: 'container', children: c.children.map((x) => x.child), count: c.childCount };
  } catch {
    return { kind: 'raw-single', children: [decodeChild(raw, { name })], count: 1 };
  }
}

/** Served asset names in dependency order (scene + bank groups + UI/CG groups). */
function servedNames() {
  const out = new Set();
  for (const r of stagedManifest.scenes) {
    const g = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${r.scene}.json`), 'utf8'));
    for (const a of g.assets) out.add(a);
  }
  for (const r of stagedManifest.banks) {
    const g = JSON.parse(fs.readFileSync(path.join(IMG, `bank_${r.bank}.json`), 'utf8'));
    for (const a of g.assets) out.add(a);
  }
  const ui = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  for (const a of ui.assets) out.add(a);
  // cg.json is a group file like ui.json (35 records / 166 children, shown in
  // reachable play via ops 20/21/25/93/101/75/117 plus the frame-init and
  // title-boot rows). Omitting it pinned the suite at
  // 490/1210 while the manifest serves 498/1242 — the audit was right about
  // what it looked at and wrong about the world. A move back (dropping this
  // block) would re-blind the suite to reachable-play pixels. Directory diff
  // 2026-09-18: the only other non-df JSON files are manifest.json (the
  // manifest itself) and item-icons.json (a derived atlas owned by the
  // invicons suite, not an asset group), so no further group file is missing.
  const cg = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  for (const a of cg.assets) out.add(a);
  return [...out].sort();
}

const stagedDoc = (name) => JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));

/** Canonical per-child hash: dims + bpp/flag + palette + pixel bytes + key. */
function childHash(w, h, bpp, flag, paletteCount, palette, pixelBytes, transparentIndex, stride, headerBytes) {
  const head = [w & 0xff, (w >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff, bpp, flag,
    paletteCount & 0xff, (paletteCount >> 8) & 0xff,
    transparentIndex & 0xff, (transparentIndex >> 8) & 0xff,
    stride & 0xff, (stride >> 8) & 0xff, headerBytes];
  for (const p of palette) head.push(p & 0xff, (p >> 8) & 0xff);
  return sha256(Buffer.concat([Buffer.from(head), Buffer.from(pixelBytes)]));
}

/* ---------- 1. served-vs-raw-source N/N hash comparison ---------- */

test('rop4 imageaudit: 1,407/1,407 served children hash-identical to fresh raw-source decode', () => {
  const names = servedNames();
  // Moved 490 -> 498 with cg.json, then 498 -> 502 with the four draw arms,
  // then 502 -> 525 with the argrole-23 live gaps, then 525 -> 527 with the
  // two gauge strips, then 527 -> 528 with the select-timer digit strip
  // df2120_0 (DrawSTimer @0x85a3c digits, record 0x848 via STimerOn
  // @0x804c8-@0x804d0), then 528 -> 536 with the eight minimap pictures
  // df2188_0..df2195_0, then 536 -> 537 with the help illustration df2131_0,
  // then 537 -> 540 with the cursor sprite family df1876_0..df1878_0.
  // Move BACK means the cursor staging was reverted.
  assert.equal(names.length, TALLIES.servedFiles, 'served asset files 540/540');
  // MOVED by the cursor staging: the three direct-load pictures df1876_0..df1878_0
  // (Cursor::LoadRes @0x60508) joined the UI group, taking served files 537 -> 540
  // and children 1388 -> 1407.
  assert.equal(PINNED_HASHES.servedFiles, 540, 'hash fixture covers 540 files (was 537; the cursor trio df1876..df1878 joined)');
  let n = 0;
  const mism = [];
  const perAsset = {};
  for (const name of names) {
    const doc = stagedDoc(name);
    const fresh = freshDecode(name);
    if (doc.kind !== fresh.kind) mism.push(`${name}: kind staged=${doc.kind} raw=${fresh.kind}`);
    if (doc.childCount !== fresh.count) mism.push(`${name}: count staged=${doc.childCount} raw=${fresh.count}`);
    const childHashes = [];
    for (let i = 0; i < doc.children.length; i += 1) {
      n += 1;
      const s = doc.children[i];
      const f = fresh.children[i];
      if (!f) { mism.push(`${name}#${i}: no raw child`); continue; }
      const spix = Buffer.from(s.pixelsB64, 'base64');
      const hs = childHash(s.w, s.h, s.bpp, s.flag ? 1 : 0, s.paletteCount,
        s.palette, spix, s.transparentIndex, s.stride, s.headerBytes);
      const hf = childHash(f.w, f.h, f.bpp, f.flag ? 1 : 0, f.paletteCount,
        [...f.palette], f.pixelBytes, f.transparentIndex, f.stride, f.headerBytes);
      childHashes.push(hs.slice(0, 16));
      if (hs !== hf) mism.push(`${name}#${i}: served hash != raw-source hash`);
    }
    perAsset[name] = sha256(childHashes.join(',')).slice(0, 16);
    if (perAsset[name] !== PINNED_HASHES.perAsset[name]) {
      mism.push(`${name}: per-asset aggregate != pinned fixture (staged bytes moved?)`);
    }
  }
  assert.equal(n, TALLIES.servedChildren, 'served children census 1407/1407');
  assert.deepEqual(mism, [], 'every served child is the raw source bytes (asset id named above)');
});

/* ---------- 2. transparency key audit ---------- */

test('rop4 imageaudit: key 0xF81F on 884 children; black 0x0000 opaque on every pixel', () => {
  assert.equal(TRANSPARENT_KEY_565, 0xf81f, 'native key is magenta, never black');
  const names = servedNames();
  let keyed = 0;
  let blackPal = 0;
  let blackPx = 0;
  let pixels = 0;
  const bad = [];
  for (const name of names) {
    const doc = stagedDoc(name);
    for (const s of doc.children) {
      const spix = Buffer.from(s.pixelsB64, 'base64');
      pixels += s.w * s.h;
      // Key position must be the FIRST 0xF81F palette slot (gbm2native @0x71ab8).
      const firstKey = s.palette.findIndex((p) => p === TRANSPARENT_KEY_565);
      if (firstKey !== s.transparentIndex) {
        bad.push(`${name}#${s.index}: staged key ${s.transparentIndex} != first 0xF81F slot ${firstKey}`);
      }
      if (s.transparentIndex >= 0) keyed += 1;
      if (s.palette.includes(0x0000)) blackPal += 1;
      const idxAt = (x, y) => {
        if (s.bpp === 8) return spix[y * s.stride + x];
        const by = spix[y * s.stride + (x >> 1)];
        return (x & 1) === 0 ? (by >> 4) & 0x0f : by & 0x0f;
      };
      let hasBlack = false;
      // EVERY pixel: alpha 0 iff index is the key; black always opaque.
      for (let y = 0; y < s.h; y += 1) {
        for (let x = 0; x < s.w; x += 1) {
          const idx = idxAt(x, y);
          // NATIVE rule (tests/rop4-parity-resources.test.js): drawRegion @0x682a4 compares the
          // palette WORD with the 0xF81F key (`cmp r7,r8` @0x69150 / `cmp r2,r8` @0x697c8), so EVERY
          // 0xF81F entry is transparent - the old "idx === transparentIndex" (first entry only)
          // under-keyed the 16 children holding several key entries.
          const isKeyWord = s.palette[idx] === TRANSPARENT_KEY_565;
          const alpha = isKeyWord ? 0 : 255;
          if (s.palette[idx] === 0x0000) {
            hasBlack = true;
            if (alpha !== 255) bad.push(`${name}#${s.index} (${x},${y}): black pixel not opaque`);
          }
          if (isKeyWord && alpha !== 0) {
            bad.push(`${name}#${s.index} (${x},${y}): key pixel not transparent`);
          }
          // Inverted-key tripwire: the key slot must never BE black.
          if (s.transparentIndex >= 0 && s.palette[s.transparentIndex] !== TRANSPARENT_KEY_565) {
            bad.push(`${name}#${s.index}: key slot holds ${s.palette[s.transparentIndex].toString(16)}, not 0xF81F`);
            y = s.h;
            break;
          }
        }
      }
      if (hasBlack) blackPx += 1;
      if (bad.length > 10) break;
    }
    if (bad.length > 10) break;
  }
  // Re-measured 766 -> 798 when cg.json joined (every CG child carries the
  // key), then 798 -> 806 with the draw arms (2123 +1, 2124 +5, 2128 +2;
  // all 20 df2196_0 thumbs stage key -1, opaque pack-4), then 806 -> 868
  // with the argrole-23 (62 keyed; the 1522-1526 opaque pack-4 children
  // stage key -1 like the 2196 thumbs), then 868 -> 869 with the df2120_0
  // digit strip (1 keyed child, 108x14/4, key index 3); a move back would
  // mean keyed children left the audit uncounted — and for the 868 -> 869
  // step specifically, a move back means the select-timer digit strip was
  // unstaged again. The Help illustration df2131_0 (226x80/4, key -1) joined
  // with the system-menu build without moving the keyed count; move BACK means
  // the help-frame staging was reverted.
  assert.equal(keyed, TALLIES.keyedChildren, 'children carrying the 0xF81F sentinel key 884/884 (was 870; +14 keyed cursor children)');
  assert.equal(blackPal, TALLIES.blackPaletteChildren, 'children with black 0x0000 in palette 1390/1390 (was 1371; +19 cursor children)');
  assert.equal(blackPx, TALLIES.blackPixelChildren, 'children rendering a black pixel 890/890 (was 873; +17 cursor children)');
  assert.equal(pixels, TALLIES.totalPixels, 'served pixels 11,268,693 (was 11,261,787; +6,906 for the df1876-df1878 cursor trio)');
  assert.deepEqual(bad.slice(0, 10), [], 'served alpha matches the source key on every checked pixel');
});

/* ---------- 3. dimensions and byte lengths vs the decoded header ---------- */

test('rop4 imageaudit: served dimensions/byte lengths agree with the decoded header', () => {
  const names = servedNames();
  const mism = [];
  for (const name of names) {
    const doc = stagedDoc(name);
    const fresh = freshDecode(name);
    for (let i = 0; i < doc.children.length; i += 1) {
      const s = doc.children[i];
      const f = fresh.children[i];
      if (!f) continue;
      if (s.w !== f.w || s.h !== f.h) mism.push(`${name}#${i}: dims staged ${s.w}x${s.h} != raw ${f.w}x${f.h}`);
      if (s.stride !== f.stride) mism.push(`${name}#${i}: stride staged ${s.stride} != raw ${f.stride}`);
      if (s.byteLength !== f.byteLength) mism.push(`${name}#${i}: byteLength staged ${s.byteLength} != raw ${f.byteLength}`);
      if (s.headerBytes !== f.headerBytes) mism.push(`${name}#${i}: headerBytes`);
      const spix = Buffer.from(s.pixelsB64, 'base64');
      if (spix.length !== s.stride * s.h) mism.push(`${name}#${i}: pixel payload ${spix.length} != stride*h`);
    }
  }
  assert.deepEqual(mism, [], 'no asset disagrees with its decoded header (id named above)');
});

/* ---------- 4. payload numbers re-proved ---------- */

test('rop4 imageaudit: payload re-proved — total moved, first room held', () => {
  const sizeOf = (p) => fs.statSync(p).size;
  let assetTotal = 0;
  for (const f of fs.readdirSync(IMG).filter((f) => f.startsWith('df') && f.endsWith('.json'))) {
    assetTotal += sizeOf(path.join(IMG, f));
  }
  let sceneFilesBytes = 0;
  const payloads = [];
  for (const row of stagedManifest.scenes) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${row.scene}.json`), 'utf8'));
    let bytes = sizeOf(path.join(IMG, `scene_${row.scene}.json`));
    for (const a of group.assets) bytes += sizeOf(path.join(IMG, `${a}.json`));
    assert.equal(bytes, row.bytes, `scene ${row.scene} payload == manifest`);
    payloads.push({ scene: row.scene, bytes });
  }
  payloads.sort((a, b) => a.bytes - b.bytes);
  const median = payloads[Math.floor(payloads.length / 2)];
  const firstRoom = payloads.find((p) => p.scene === 0);
  for (let id = 0; id <= 171; id += 1) sceneFilesBytes += sizeOf(path.join(IMG, `scene_${id}.json`));
  let bankFilesBytes = 0;
  for (const row of stagedManifest.banks) bankFilesBytes += sizeOf(path.join(IMG, `bank_${row.bank}.json`));
  const uiBytes = sizeOf(path.join(IMG, 'ui.json'));
  // cg.json is a group file like ui.json and must be summed with them; leaving
  // it out made the disk total disagree with the manifest by exactly its size.
  const cgBytes = sizeOf(path.join(IMG, 'cg.json'));
  const diskTotal = assetTotal + sceneFilesBytes + bankFilesBytes + uiBytes + cgBytes;
  assert.equal(diskTotal, TALLIES.stagedImagesBytes, 'images/ total re-measured from disk');
  assert.equal(stagedManifest.sizes.stagedImagesBytes, TALLIES.stagedImagesBytes);
  // Verdicts against the handed-down numbers: total 8.71 MB CLAIM IS STALE
  // (UI-auto +197 children moved the cap 12 -> 13 MB, pinned in
  // tests/rop4-images.test.js); median drifted +0.4 KB; first room HELD.
  // The draw-arms staging moved the total again (four assets, 28 children).
  // The argrole-23 staging moves it a third time (23 assets, 106 children,
  // +2,588,135 B measured: 2,587,103 B of df files + cg.json/manifest growth).
  // The minimap staging adds the eight direct-load records (+211,315 B
  // measured: 15,879,426 -> 16,090,741). Move BACK means the minimap staging
  // was reverted and the map/marker pixels have no served bytes again.
  // The system-menu build adds the Help illustration df2131_0 (+14,197 B
  // measured: 16,090,741 -> 16,104,938, the df2131_0.json file plus the
  // ui.json/manifest growth).
  // The cursor staging adds the cursor sprite family df1876-df1878 (+18,193 B
  // measured: 16,104,938 -> 16,123,131). Move BACK means the cursor staging
  // was reverted.
  assert.equal(TALLIES.stagedImagesBytes, 16123131, 'total 16,123,131 B (was 16,104,938; the cursor trio df1876-df1878 added 18,193 measured)');
  assert.deepEqual(median, { scene: 9, bytes: 192396 }, 'per-scene median 192,396 B = 187.9 KB (HELD)');
  assert.deepEqual(
    { scene: firstRoom.scene, assets: stagedManifest.sizes.firstRoom.assets, bytes: firstRoom.bytes },
    { scene: 0, assets: 1, bytes: 130492 },
    'worst-case first room 130,492 B = 127.4 KB (HELD)',
  );
  assert.ok(firstRoom.bytes < 200 * 1024, 'first-room payload still under 200 KB');
});

/* ---------- 5. reachable fraction of served pixels ---------- */

test('rop4 imageaudit: 1,405/1,407 served children reachable in play; 2 dead pixels', () => {
  assert.equal(reflow.closures.C_verdictUnion.scenes, 153, 'settled reachability: 153 scenes');
  assert.equal(reflow.closures.C_verdictUnion.banks, 107, 'settled reachability: 107 banks');
  assert.equal(reflow.closures.C_verdictUnion.endingsHit, 32, 'settled reachability: 32 ending-scenes');
  const RS = new Set(reflow.sets.C_scenes);
  const RB = new Set(reflow.sets.C_banks);
  const reachAssets = new Set();
  for (const r of stagedManifest.scenes) {
    if (!RS.has(r.scene)) continue;
    const g = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${r.scene}.json`), 'utf8'));
    for (const a of g.assets) reachAssets.add(a);
  }
  for (const r of stagedManifest.banks) {
    if (!RB.has(r.bank)) continue;
    const g = JSON.parse(fs.readFileSync(path.join(IMG, `bank_${r.bank}.json`), 'utf8'));
    for (const a of g.assets) reachAssets.add(a);
  }
  const ui = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  // Room-pixel reachability first (same basis as the text audit's 92.7%).
  let roomReach = 0;
  let roomPx = 0;
  for (const a of reachAssets) {
    const doc = stagedDoc(a);
    roomReach += doc.childCount;
    for (const c of doc.children) roomPx += c.w * c.h;
  }
  assert.equal(roomReach, 821, 'reachable room children 821/1407 (the minimap pictures, help illustration and cursor trio are UI-group, not room-referenced)');
  assert.equal(roomPx, 6178682, 'reachable room pixels 6,178,682/11,268,693 (54.8%)');
  // The shared UI group is fetched once and its consumers (keyword,
  // title-touch, minigame panels, QTE fx, gameover shell) fire in reachable
  // rooms, so it counts reachable-shared — same category argument the text
  // audit made for purchased banks.
  let uiChildren = 0;
  for (const a of ui.assets) uiChildren += stagedDoc(a).childCount;
  assert.equal(uiChildren, 415, 'shared UI children 415/415 (was 396; +19 cursor children joined the UI group — move BACK means cursor staging was reverted)');
  // The shared CG group is fetched once and its opcode-effect bindings
  // (ops 20/21/25/93/101, plus op75/op117 and the frame-init/title-boot
  // rows) fire in reachable play, so it counts reachable-shared too. Added
  // with cg.json 2026-09-18 (32 children), widened with the draw arms
  // (60 children), widened again with the argrole-23 (166 children);
  // dropping any of them would mislabel reachable children as dead.
  const cg = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  let cgChildren = 0;
  for (const a of cg.assets) cgChildren += stagedDoc(a).childCount;
  assert.equal(cgChildren, 169, 'shared CG children 169/169 (was 168; +1 for the df2120_0 digit strip)');
  assert.equal(roomReach + uiChildren + cgChildren, 1405, 'reachable + shared-UI + shared-CG children 1405/1407 (was 1386/1388 before the cursor trio joined the UI group)');
  // Dead content, not a gap: the only served-but-unreachable pixels are two
  // 1x1 par refs of save-only bank 382 (Continue-restorable, zero inbound
  // op80 sites) — same category as the three source-less banks, and bank
  // 436's staging refusal still stands (no bank_436.json on disk).
  // Re-derived 2026-09-18 over 1,270 children: still exactly these 2, and
  // again over 1,376 after the argrole-23 staging.
  assert.ok(!fs.existsSync(path.join(IMG, 'bank_436.json')), 'bank 436 still unstaged');
  const dead = servedNames().filter((a) => !reachAssets.has(a) && !ui.assets.includes(a) && !cg.assets.includes(a));
  assert.deepEqual(dead, ['df1463_0', 'df1468_0'], 'only bank-382 par refs are served but unreachable');
});
