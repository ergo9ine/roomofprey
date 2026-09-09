/** P6-AS step-5 H-BC1 proofs: the session lists exactly the
 *  device-hittable sprites (BC-sprite-taps + AV6 gate 30/30, re-derived).
 *
 *  The device dispatches touches to type 3 (Sprite) AND type 4 (Trigger) —
 *  both share EventableBase's event lane verbatim (vtbl words 25/26 =
 *  0x1ad579/0x1ad58d identical @0x933b58/@0x933be0, re-read this round;
 *  IsHasEvent = bit12 @0x1ad57c AND sn>=0 @0x1ad584-86; Base::HitTest =
 *  -1 stub @0x1acf54). Of 279 firing sprites, 44 ship no cut-0 area, so
 *  Sprite::HitTest @0x1adfd4 returns -1 for every tap: device-untappable,
 *  pinned in ROP6_SPRITE_NEVER_HIT, never listed, uid-tap refused.
 *  Census rule (own code, reducer + AH areas fn, no BC-owned code):
 *  firing (bit12 + sn>=0) + !frameDraw + set ships + cut-0 area rects > 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP6Boot,
  createRoP6PlayLoop,
  rop6FieldRecord,
  ROP6_SPRITE_NEVER_HIT,
} from '../src/game/rop6/boot.js';
import { parseRoP6Field, roP6FieldSpriteAreas } from '../src/render/rop6/field.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { decodeRoP6File } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const rd = (p) => new Uint8Array(fs.readFileSync(p));

const SLM_DIR = path.join(ASSETS6, 'blobs', 'slm.png');
const SPRITE_DIR = path.join(ASSETS6, 'blobs', 'sprite.png');
const SLM_BY_UID = new Map();
for (const f of fs.readdirSync(SLM_DIR)) {
  if (!/^1_\d+\.bin$/.test(f)) continue;
  const raw = fs.readFileSync(path.join(SLM_DIR, f));
  if (raw.length > 0x10) SLM_BY_UID.set(raw.readUInt16LE(0x0e), new Uint8Array(raw));
}
const SET_CACHE = new Map();
function spriteSet(setNo) {
  if (!SET_CACHE.has(setNo)) {
    try { SET_CACHE.set(setNo, parseRoP6SpriteSet(rd(path.join(SPRITE_DIR, `1_${setNo}.bin`)), setNo)); }
    catch { SET_CACHE.set(setNo, null); }
  }
  return SET_CACHE.get(setNo);
}
function slmIndex() {
  const dv = new DataView(rd(path.join(SLM_DIR, '0.bin')).buffer);
  const n = dv.getUint32(0, true);
  const ids = [];
  for (let i = 0; i < n; i += 1) ids.push(dv.getUint32(4 + i * 4, true));
  return { n, ids };
}

function spriteCensus() {
  const { n, ids } = slmIndex();
  let firing = 0; let exact = 0; let runtime = 0; let frameDraw = 0; let setMissing = 0;
  const never = [];
  const firingIds = new Set();
  for (let i = 0; i < n; i += 1) {
    const p = parseRoP6Field(rd(path.join(SLM_DIR, `1_${i}.bin`)), ids[i]);
    for (const c of p.children) {
      if (c.type !== 3 || c.scriptNum === null) continue;
      if ((c.flags & 0x1000) === 0 || c.scriptNum < 0) continue;
      firing += 1;
      firingIds.add(`${ids[i]}:${c.uid}`);
      if (c.frameDraw) { frameDraw += 1; continue; }
      const set = spriteSet(c.setNo);
      if (!set) { setMissing += 1; continue; }
      const areas = roP6FieldSpriteAreas(
        { kind: 'sprite', frameDraw: false, setNo: c.setNo, motion: c.motion, real: { x: 0, y: 0 } },
        new Map([[c.setNo, set]]), 100);
      if (areas.rects.length === 0) { never.push(`${ids[i]}:${c.uid}`); continue; }
      if (areas.approx === 'runtime-frame') runtime += 1;
      else exact += 1;
    }
  }
  const key = (s) => { const [f, u] = s.split(':').map(Number); return f * 100000 + u; };
  never.sort((a, b) => key(a) - key(b));
  return { n, firing, exact, runtime, frameDraw, setMissing, never, firingIds };
}

test('spritetap: own census re-derives 279 firing = 195 exact + 40 runtime-frame + 44 never-hit', () => {
  const c = spriteCensus();
  assert.equal(c.n, 542, '0.bin u32@0');
  assert.equal(c.firing, 279, 'bit12 AND sn>=0');
  assert.equal(c.exact, 195, 'single-cut rows with a cut-0 area');
  assert.equal(c.runtime, 40, 'multi-cut rows, exact for the drawn frame');
  assert.equal(c.frameDraw, 0, 'bit8 clear on every firing sprite');
  assert.equal(c.setMissing, 0, 'every firing sprite set ships');
  assert.deepEqual(c.never, [...ROP6_SPRITE_NEVER_HIT], 'the pinned never-hit set re-derives exactly');
});

test('spritetap: the session lists exactly the 235 hittable sprites; triggers unchanged (2245)', () => {
  const { n, ids } = slmIndex();
  const listedSprites = new Set();
  let triggers = 0;
  for (let i = 0; i < n; i += 1) {
    const rec = rop6FieldRecord(rd(path.join(SLM_DIR, `1_${i}.bin`)), ids[i]);
    const p = parseRoP6Field(rd(path.join(SLM_DIR, `1_${i}.bin`)), ids[i]);
    for (const o of rec.objects) {
      // match on (uid, scriptNo): uids collide across kinds (field 86 ships
      // trigger uid2/sn20 at 268 AND sprite uid2/sn-1 at 1512 — only the
      // trigger lists, first in table order like the device walk @0x1aaf58).
      const c = p.children.find((k) => k.uid === o.uid && k.scriptNum === o.scriptNo);
      if (c && c.type === 3) listedSprites.add(`${ids[i]}:${o.uid}`);
      else triggers += 1;
    }
  }
  const c = spriteCensus();
  const expectSprites = new Set([...c.firingIds].filter((k) => !ROP6_SPRITE_NEVER_HIT.includes(k)));
  assert.equal(listedSprites.size, 235, `session lists 235 sprites (${listedSprites.size})`);
  assert.deepEqual([...listedSprites].sort(), [...expectSprites].sort(), 'listed == firing minus pinned never-hit');
  assert.equal(triggers, 2245, `trigger lane unchanged (${triggers})`);
});

test('spritetap: map 69 lists uid2 (sn 20) + uid3 (sn 30); never-hit uid refuses', async () => {
  const rec = rop6FieldRecord(SLM_BY_UID.get(69), 69);
  assert.equal(rec.band, 69000, 'u32@+0x20');
  const byUid = new Map(rec.objects.map((o) => [o.uid, o.scriptNo]));
  assert.equal(byUid.get(2), 20, 'uid2 sprite fires sn 20');
  assert.equal(byUid.get(3), 30, 'uid3 trigger still fires sn 30');
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadFieldBytes(SLM_BY_UID.get(69), 69);
  const tap = loop.fieldTap({ objectId: 2 });
  assert.equal(tap.refusal, undefined, `uid2 tap refuses: ${tap.refusal}`);
  assert.equal(tap.fired, 69020, '20 + band 69000 (RunEventScript @0x1aca80 -> @0x177990)');
  loop.loadFieldBytes(SLM_BY_UID.get(6), 6);
  const no = loop.fieldTap({ objectId: 14 });
  assert.ok(no.refusal, 'never-hit 6:14 stays unfireable (unknown-object refusal)');
});

const CORPUS = decodeRoP6File(
  rd(path.join(ASSETS6, 'blobs', 'script000.png', 'container.bin')),
  { decompress: (p) => decompressLzmaAlone(p) });
const BY_ID = new Map();
for (const c of CORPUS.chunks) for (const b of c.blocks) BY_ID.set(b.id, b);
const u32 = (a) => (a[0] | (a[1] << 8) | (a[2] << 16) | (a[3] << 24)) >>> 0;

test('spritetap: chain links pinned in script bytes (69020 -var6-> 69028 -bit247-> 69029 -g21[110,150)-> op72(70))', () => {
  const b20 = BY_ID.get(69020);
  const legs = b20.commands.filter((c) => c.op === 3).map((c) => u32(c.args));
  assert.ok(legs.includes(69028), '69020 op3 -> 69028 ships');
  const cmds = b20.commands;
  const at = cmds.findIndex((c) => c.op === 3 && u32(c.args) === 69028);
  const gate = cmds[at - 1];
  assert.equal(gate.op, 11, 'the 69028 leg is elif-gated');
  assert.equal(gate.args[2] | (gate.args[3] << 8), 6, '... on var6');
  assert.equal(gate.args[4] | (gate.args[5] << 8), 22, '... == (subop 22)');
  assert.equal(gate.args[6] | (gate.args[7] << 8), 1, '... == 1');
  const b28 = BY_ID.get(69028);
  assert.ok(b28.commands.some((c) => c.op === 3 && u32(c.args) === 69029), '69028 op3 -> 69029 ships');
  const b29 = BY_ID.get(69029);
  const op72 = b29.commands.filter((c) => c.op === 72);
  assert.equal(op72.length, 1, 'one op72 in 69029');
  assert.equal(op72[0].args[0] | (op72[0].args[1] << 8), 70, 'ChangeMap(70,-1)');
  const conds = b29.commands.filter((c) => c.op === 10 || c.op === 11);
  assert.deepEqual(
    conds.map((c) => [c.args[2] | (c.args[3] << 8), c.args[4] | (c.args[5] << 8), c.args[6] | (c.args[7] << 8)]),
    [[21, 21, 150], [21, 21, 110]],
    'IF g21>=150 / ELIF g21>=110 (op72 lives in the [110,150) leg)');
  const rst = BY_ID.get(69002).commands.find((c) => c.op === 22);
  assert.equal(rst.args[0] | (rst.args[1] << 8), 21, '69002 assigns global[21]');
  assert.equal(u32([rst.args[4], rst.args[5], rst.args[6], rst.args[7]]), 0, '... = 0 (reset)');
  for (const [id, add] of [[69203, 90], [69201, 45]]) {
    const acc = BY_ID.get(id).commands.find((c) => c.op === 20);
    assert.equal(acc.args[0] | (acc.args[1] << 8), 21, `${id} adds to global[21]`);
    assert.equal(u32([acc.args[8], acc.args[9], acc.args[10], acc.args[11]]), add, `... += ${add}`);
  }
  let setters257 = 0; let setters247 = 0;
  for (const c of CORPUS.chunks) for (const b of c.blocks) for (const cm of b.commands) {
    if (cm.op !== 195) continue;
    const a = cm.args;
    for (let k = 0; a[k] !== undefined && a[k + 1] !== undefined; k += 2) {
      const v = (a[k] | (a[k + 1] << 8)) | 0;
      if (v === 65535) break;
      if (((v << 16) >> 16) === 257) setters257 += 1;
      if (((v << 16) >> 16) === 247) setters247 += 1;
    }
  }
  assert.ok(setters257 > 0, 'bit 257 has natural setters (prior play)');
  assert.ok(setters247 > 0, 'bit 247 has natural setters (69041-49)');
});

test('spritetap: LIVE — uid2 tap opens the op72(70) chain to map 70 hub 70000', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const mapEvents = [];
  const drive = () => {
    for (let i = 0; i < 30000; i += 1) {
      const r = loop.tick();
      for (const e of loop.events()) {
        if (e.k === 'map') {
          mapEvents.push(e.args?.[0]);
          const bb = SLM_BY_UID.get(e.args?.[0]);
          if (bb) loop.loadFieldBytes(bb, e.args?.[0]);
        }
      }
      const waits = loop.waits();
      if (waits.includes('choice')) loop.answerChoice(0);
      if (waits.includes('text')) loop.advanceText();
      else if (waits.includes('printpopup')) loop.resolvePrintPopup();
      else if (waits.includes('itempop')) loop.closePopup();
      if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') return r;
    }
    assert.fail('drive timed out');
    return null;
  };
  for (const acc of [69203, 69201]) { // g21 = 90 + 45 = 135 (bit247 clear -> the adds run)
    loop.startBlock(acc);
    const r = drive();
    assert.equal(r.status, 'done', `accumulator ${acc} drains (${r.status})`);
  }
  b.gameSwitch.setSwitchEvent(257, 1); // prior play (ladder var6)
  b.gameSwitch.setSwitchEvent(247, 1); // prior play (69028 IF)
  loop.loadFieldBytes(SLM_BY_UID.get(69), 69);
  const tap = loop.fieldTap({ objectId: 2 });
  assert.equal(tap.fired, 69020, 'the tap fires 69020 (its sole entry)');
  const r = drive();
  assert.equal(r.status, 'done', `chain drains (${r.status})`);
  assert.ok(mapEvents.includes(70), `op72(70) executed (map events ${JSON.stringify(mapEvents)})`);
  assert.equal(loop.block, 70000, 'map 70 shows and its hub fires');
  const path = loop.crossState().path;
  assert.ok(path.includes('field-tap:2:69020'), 'cross log opens with the uid2 tap');
  assert.ok(path.includes('map-first:70000'), 'cross log ends with map 70 hub fire');
});
