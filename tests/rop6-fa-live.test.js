/** P6-FA round 2 unit proofs (pack 6, 회색도시 2) — the V-FA mustFix items.
 *
 *  Every byte claim is a THEATER vaddr (`libmyst2.theater.5579f076.arm32`).
 *  Record: `.analysis/rop6/audit/FA1-field-art.md` (section 11).
 *   - MF2: the cover fixture holds EVERY shipped (subtype, speed) pair (static census of
 *     the op167/op168 sites), not a grid that missed three of them.
 *   - MF3: the device loads a field's art and the cover art synchronously, inside the
 *     frame that first needs it (__InitSlmObject_byResource @0x203a5c: AddItemForLoading(2)
 *     @0x203aaa + LoadItems(2) @0x203ab4; cGameImageSet::GetImage @0x24badc ->
 *     ReqImageLoadToSmartLoader @0x2427f0: AddItemForLoading(1) @0x242804 + LoadItems(1)
 *     @0x24280c). The port streams it, so the loop HOLDS the ShowField moment and the cover
 *     lane until the host reports the art resident (the ShowField moment with no budget,
 *     P6-C04; the cover lane budgeted, named); the host paints no field before its art is
 *     complete (the play entry's directly applied field).
 *   - MF4: HitTest @0x203e54 tests the LIVE object — the visible byte [obj+0x10]
 *     (@0x203e5a) and the areas of the live action index (GetAreaData @0x24de60 reads
 *     [spr+4] @0x24de68) — so op122/123/124 change what a finger can hit (4121: map 4 uid
 *     12 loses its area; 6054: map 6 uid 14 gains one).
 *   - F10 (new): HitTest probes __GetCollistionArea idx 0, 1, 2 (`mov r1,r4` @0x203e9c
 *     before `adds r4,#1` @0x203ea2) = cut bytes +9, +10, +11 (@0x24de9a-@0x24de9c); the
 *     port probed only +10/+11.
 *  Each device-outcome assertion comes first in its test, so the same file run on the
 *  pre-fix tree fails on the device outcome (record section 11 shows both runs).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop, rop6FieldRecord, ROP6_FIELD_HOLD_FRAMES } from '../src/game/rop6/boot.js';
import { createRoP6GameSwitch } from '../src/game/rop6/save.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { parseRoP6Field, parseRoP6SlmIndex, createRoP6FieldView, roP6FieldSceneOps, roP6FieldHitTest, roP6FieldSpriteAreas } from '../src/render/rop6/field.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const readA6 = (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => readA6(rel);
const SURFACE = { width: 1280, height: 768 };
const COVER_FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-cover', 'theater-cover-traces.json'), 'utf8'));
const encOp = (d) => (d.op === 'sprite' ? `S${d.set}/${d.data}@${d.x},${d.y}` : (d.rect ? `F${d.rect.join(',')}` : 'F*'));
const s16le = (a, o) => { const v = a[o] | (a[o + 1] << 8); return v >= 0x8000 ? v - 0x10000 : v; };
const s8v = (v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : (v & 0xff));

let BOOT = null;
async function realBoot() {
  if (!BOOT) BOOT = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return BOOT;
}
let BLOCKS = null;
function corpusBlocks() {
  if (!BLOCKS) {
    BLOCKS = new Map();
    const file = parseRoP6ScriptFile(readA6('blobs/script000.png/container.bin'), { decompress: (p, n) => decompressLzmaAlone(p, n) });
    for (const c of file.chunks) {
      if (c.index === 0) continue;
      for (const b of parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index }).blocks) BLOCKS.set(b.id, b);
    }
  }
  return BLOCKS;
}
let IDS = null;
const slmIds = () => { if (!IDS) IDS = Array.from(parseRoP6SlmIndex(readA6('blobs/slm.png/0.bin')).ids); return IDS; };
const slmOf = (map) => {
  const i = slmIds().indexOf(map);
  assert.ok(i >= 0, `map ${map} has a record in 0.bin`);
  return readA6(`blobs/slm.png/1_${i}.bin`);
};
const SETS = new Map();
const setOf = (n) => {
  if (!SETS.has(n)) {
    try { SETS.set(n, parseRoP6SpriteSet(readA6(`blobs/sprite.png/1_${n}.bin`), n)); } catch { SETS.set(n, null); }
  }
  return SETS.get(n);
};
/** The host's set map for the given maps (every sprite child's set + the ring set 135). */
function spritesFor(...maps) {
  const m = new Map([[135, setOf(135)]]);
  for (const map of maps) for (const c of parseRoP6Field(slmOf(map), map).children) if (c.type === 3 && Number.isInteger(c.setNo)) m.set(c.setNo, setOf(c.setNo));
  return m;
}
/** The player's verbs for the parks a block raises (no verdict is ever resolved here). */
function answerWaits(loop, r) {
  const w = (r && r.waits) || [];
  if (w.includes('text')) loop.advanceText();
  else if (w.includes('choice')) loop.answerChoice(0);
  else if (w.includes('itempop')) loop.closePopup();
  else if (w.includes('printpopup')) loop.resolvePrintPopup();
  else if (w.includes('mono')) loop.resolveMono();
}
function playToDone(loop, blk, max = 4000) {
  loop.startBlock(blk);
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    answerWaits(loop, r);
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}
const centerOf = (rect, cam) => ({ x: rect.x + (rect.w >> 1) - cam.x, y: rect.y + (rect.h >> 1) - cam.y });
const synthCmdP = (op, fwd, args) => {
  const h = new Uint8Array(8 + fwd);
  h[0] = op & 0xff; h[1] = (op >> 8) & 0xff; h[2] = fwd;
  for (let i = 0; i < args.length; i += 1) h[8 + i] = args[i] & 0xff;
  return h;
};
function syntheticBoot(sceneCmds) {
  const parts = [];
  let prevFwd = 0;
  const push = (h) => { h[3] = prevFwd; prevFwd = h[2]; parts.push(h); };
  push(synthCmdP(1, 4, [1000 & 0xff, (1000 >> 8) & 0xff, 0, 0])); // block 1000
  for (const c of sceneCmds) push(c);
  const len = parts.reduce((a, p) => a + p.length, 0);
  const stream = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  return {
    chunks: new Map([[1, { stream: ranges, bank: 0 }], [2, { stream, bank: len }]]),
    gameSwitch: createRoP6GameSwitch({}),
    entry: { note: 'synthetic p6-FA cover wiring (real op layout, constructed order)' },
    ctx2dOf: () => null,
  };
}

// ---------------------------------------------------------------------------
// MF2: the cover fixture vs the shipped operands
// ---------------------------------------------------------------------------

test('fa cover (MF2): the fixture holds EVERY shipped (subtype, speed) pair — 85 pairs over 1,566 op167/op168 sites (static census)', () => {
  const pairs = new Map();
  let sites = 0;
  for (const b of corpusBlocks().values()) {
    b.commands.forEach((cmd, i) => {
      if (cmd.op !== 167 && cmd.op !== 168) return;
      const a = s16le(cmd.args, 0); // s16@8 (@0x19b458 / @0x19b440)
      const speed = s16le(cmd.args, 2); // s16@10 (@0x19b45c / @0x19b444)
      const sub = cmd.op === 167 ? s8v(a) : s8v(a + 10); // CoverIn `sxtb` @0x1a69b2; CoverOut `adds r6,#0xa` @0x1a6932 + sxtb @0x1a6956
      const k = `${sub}:${speed}`;
      if (!pairs.has(k)) pairs.set(k, []);
      pairs.get(k).push(`${b.id}[${i}]`);
      sites += 1;
    });
  }
  assert.equal(sites, 1566, 'op167 808 + op168 758 sites');
  assert.equal(pairs.size, 85, 'distinct shipped (subtype, speed) pairs');
  assert.deepEqual([...new Set([...pairs.keys()].map((k) => +k.split(':')[1]))].sort((x, y) => x - y), [1, 2, 4, 6, 8, 10, 11, 12], 'shipped speeds');
  const missing = [...pairs.keys()].filter((k) => !COVER_FIXTURE.combos[k]);
  assert.deepEqual(missing.map((k) => `${k}@${pairs.get(k).join('+')}`), [], 'every shipped pair has its THEATER trace');
  const never = Object.keys(COVER_FIXTURE.combos).filter((k) => !pairs.has(k));
  assert.equal(never.length, 26, 'the fixture also keeps 26 grid pairs no script ships (extra checks, not claims)');
  assert.equal(Object.keys(COVER_FIXTURE.combos).length, 111);
});

// ---------------------------------------------------------------------------
// MF3: the art holds
// ---------------------------------------------------------------------------

test('fa art (MF3): the ShowField moment WAITS for the target field art — 3110 ChangeMap(16) holds until map 16 is resident; a screen tap meanwhile reaches no field', async () => {
  const b = await realBoot();
  let ready16 = false;
  const asked = new Set();
  const artReady = (req) => { asked.add(req.kind === 'field' ? `field:${req.map}` : req.kind); return req.kind !== 'field' || req.map !== 16 || ready16; };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, artReady });
  assert.equal(loop.loadFieldBytes(slmOf(134), 134).refusal ?? null, null, 'map 134 shown (3110 is its first script)');
  assert.equal(loop.preloadFieldBytes(slmOf(16), 16).refusal ?? null, null, 'map 16 record resident (the RECORD hold is not under test)');
  const c20 = corpusBlocks().get(3110).commands[20];
  assert.equal(c20.op, 73, '3110 command 20 is op73 ChangeMap');
  assert.equal(s16le(c20.args, 0), 16, 'to map 16');
  loop.startBlock(3110);
  let r = null;
  let held = null;
  for (let i = 0; i < 4000 && !held; i += 1) {
    r = loop.tick();
    if (r.holdField === 16 && r.holdArt) held = r;
    else answerWaits(loop, r);
  }
  assert.ok(held, `the moment held for map 16's art (last tick ${JSON.stringify(r && { status: r.status, block: r.block, holdField: r.holdField })})`);
  assert.equal(loop.fieldState().fieldNo, 134, 'no swap while the art is absent: the old field stays shown (the device frame is blocked in the load)');
  for (let i = 0; i < 5; i += 1) {
    r = loop.tick();
    assert.equal(r.holdField, 16);
    assert.equal(r.holdArt, true);
  }
  const tap = loop.fieldScreenTap(640, 384);
  assert.match(String(tap.refusal), /^rop6-screen-tap-held:16/, 'a tap during the load runs no InputProc on the old field');
  assert.deepEqual(loop.holdField(), { map: 16, frames: held.holdFrames + 5, art: true });
  ready16 = true;
  loop.tick();
  assert.equal(loop.fieldState().fieldNo, 16, 'the art landed: ShowField swaps to map 16 on that tick');
  assert.equal(loop.holdField(), null);
  const st = loop.artState();
  assert.equal(st.holds.field, held.holdFrames + 5, `every held tick counted (${JSON.stringify(st)})`);
  assert.equal(st.late.field, 0, 'never late');
  assert.ok(asked.has('field:16'), 'the loop asked the host for map 16');
});

test('fa art (MF3, P6-C04): the art hold has NO budget — 2 x ROP6_FIELD_HOLD_FRAMES held ticks keep map 134 shown (artLate 0), held tick 601 reports rop6-field-load-timeout:16:art, an art verdict reports rop6-field-load-failed:16:art, and the art landing swaps to 16 on that tick', async () => {
  const b = await realBoot();
  let ready16 = false;
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, artReady: (req) => req.kind !== 'field' || req.map !== 16 || ready16 });
  loop.loadFieldBytes(slmOf(134), 134);
  loop.preloadFieldBytes(slmOf(16), 16);
  loop.startBlock(3110);
  let held = 0;
  let report = null;
  let r = null;
  for (let i = 0; i < 6000 && held < 2 * ROP6_FIELD_HOLD_FRAMES; i += 1) {
    r = loop.tick();
    if (r.holdArt && r.holdField === 16) {
      held += 1;
      if (!report && r.status === 'seam') report = { held, name: r.refusal.name, part: r.refusal.part, recoverable: r.refusal.recoverable };
    } else answerWaits(loop, r);
  }
  assert.equal(held, 2 * ROP6_FIELD_HOLD_FRAMES, 'held twice the old budget');
  assert.deepEqual(report, { held: ROP6_FIELD_HOLD_FRAMES + 1, name: 'rop6-field-load-timeout:16:art', part: 'art', recoverable: true });
  assert.equal(loop.fieldState().fieldNo, 134, 'never shown without its art (the device frame is inside the synchronous load)');
  assert.deepEqual(loop.artState().late, { field: 0, cover: 0 }, 'no late, art-less swap');
  assert.equal(loop.artState().holds.field, 2 * ROP6_FIELD_HOLD_FRAMES);
  assert.deepEqual(loop.holdField(), { map: 16, frames: 2 * ROP6_FIELD_HOLD_FRAMES, art: true, overdue: true });
  assert.deepEqual(loop.fieldLoadFailed(16, { part: 'art', why: 'set 77: HTTP 404' }), { recorded: true, map: 16, part: 'art', held: true });
  r = loop.tick();
  assert.equal(r.refusal.name, 'rop6-field-load-failed:16:art');
  assert.deepEqual(loop.holdField().failed, { part: 'art', why: 'set 77: HTTP 404' });
  assert.equal(loop.fieldLoadState(16).art, 'failed');
  ready16 = true;
  loop.tick();
  assert.equal(loop.fieldState().fieldNo, 16, 'the art landed: ShowField swaps to map 16 on that tick');
  assert.deepEqual(loop.crossState().path.slice(-1), ['map-first:3111']);
  assert.equal(loop.fieldLoadState(16).failure, null, 'the landing ended the verdict');
  assert.equal(loop.artState().late.field, 0);
  assert.equal(loop.artState().shownVia, 'moment');
  assert.equal(loop.crossState().staleFires, 0, 'never the round-6 stale band');
});

test('fa art (MF3-verb): a VERB ShowField fire waits for the target art — mapFirstScript returns named-pending (no swap, no fire) until the host reports resident', async () => {
  const b = await realBoot();
  let ready16 = false;
  const artReady = (req) => (req.kind !== 'field' || req.map !== 16 || ready16);
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, artReady });
  assert.equal(loop.loadFieldBytes(slmOf(134), 134).refusal ?? null, null, 'map 134 shown');
  assert.equal(loop.preloadFieldBytes(slmOf(16), 16).refusal ?? null, null, 'map 16 record resident (the RECORD hold is not under test)');
  loop.startBlock(3110);
  let held = null;
  let r = null;
  for (let i = 0; i < 4000 && !held; i += 1) {
    r = loop.tick();
    if (r.holdField === 16 && r.holdArt) held = r;
    else answerWaits(loop, r);
  }
  assert.ok(held, 'the tick holds for map 16 art (lastMap is armed)');
  // the verb fire (the episode-continue entry): must not swap or fire while the art is absent
  const chases0 = loop.crossState().chases;
  const v1 = loop.mapFirstScript();
  assert.equal(v1.pending, true, 'the verb waits: named-pending while the art is absent');
  assert.equal(v1.map, 16, 'pending names the owed map');
  assert.equal(loop.fieldState().fieldNo, 134, 'no swap on a pending verb fire (the old field stays shown)');
  assert.equal(loop.crossState().chases, chases0, 'no fire on a pending verb fire (the arm is unconsumed)');
  const v2 = loop.mapFirstScript();
  assert.equal(v2.pending, true, 'a second poll still waits (side-effect-free)');
  assert.equal(loop.crossState().chases, chases0, 'polling consumes nothing');
  ready16 = true;
  const v3 = loop.mapFirstScript();
  assert.equal(v3.pending ?? null, null, 'the art landed: the verb fires');
  assert.equal(loop.fieldState().fieldNo, 16, 'swapped to map 16');
  assert.equal(loop.crossState().staleFires, 0, 'never the round-6 stale band');
});

test('fa art (MF3): the cover lane draws no wipe frame before the cover art is resident — THEATER frame 0 is the first frame drawn', async () => {
  const b = await realBoot();
  let coverReady = false;
  const cmds = [synthCmdP(167, 4, [3, 0, 6, 0]), synthCmdP(2, 0, [])]; // CoverIn (3,6): 85 shipped sites
  const loop = createRoP6PlayLoop({ boot: syntheticBoot(cmds), tables: b.tables, surface: SURFACE, artReady: (req) => req.kind !== 'cover' || coverReady });
  loop.startBlock(1000);
  const views = [];
  for (let i = 0; i < 14; i += 1) {
    if (i === 5) coverReady = true;
    loop.tick();
    views.push(loop.coverView().ops.map(encOp).join(' '));
  }
  assert.deepEqual(views.slice(0, 5), ['', '', '', '', ''], 'no wipe frame while the cover art is absent');
  const exp = COVER_FIXTURE.combos['3:6'].frames.map((f) => f.split('|')[0]);
  for (let f = 0; f < 7; f += 1) assert.equal(views[5 + f], exp[f], `tick ${5 + f} = THEATER (3,6) frame ${f}`);
  assert.equal(loop.artState().holds.cover, 5, 'the five held ticks are counted');
});

// ---------------------------------------------------------------------------
// MF4 + F10: the tap surface follows the LIVE object; HitTest probes three area slots
// ---------------------------------------------------------------------------

test('fa tap (MF4): 4121 retargets map 4 uid 12 to data 1 (no cut-0 area) — the finger can no longer hit it: its old area and the uid tap fire nothing', async () => {
  const b = await realBoot();
  const sprites = spritesFor(4);
  const cmd = corpusBlocks().get(4121).commands[18];
  assert.deepEqual([cmd.op, s16le(cmd.args, 0), s16le(cmd.args, 2), s16le(cmd.args, 4)], [122, 12, 5, 1], '4121[18] = op122 uid 12, a 5 (timed cross-fade), b = s16@12 = 1');
  // record state: uid 12 (the record motion's cut 0) has an area and fires 4120 (the item-2 pickup, PP)
  const loopA = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  loopA.loadFieldBytes(slmOf(4), 4);
  const o12 = loopA.fieldView().objects.find((o) => o.uid === 12 && o.kind === 'sprite');
  const area = roP6FieldSpriteAreas(o12, sprites, 100).rects[0];
  assert.ok(area, 'record state: uid 12 has a cut-0 area');
  const pA = centerOf(area, loopA.fieldView().cam);
  const tA = loopA.fieldScreenTap(pA.x, pA.y);
  assert.equal(tA.objectId, 12);
  assert.equal(tA.fired, 4120, 'record state: the tap fires 4120');
  // after 4121 played by the player's verbs
  const loopB = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  loopB.loadFieldBytes(slmOf(4), 4);
  const r = playToDone(loopB, 4121);
  assert.equal(r.status, 'done', '4121 plays to done');
  const pB = centerOf(area, loopB.fieldView().cam);
  const tB = loopB.fieldScreenTap(pB.x, pB.y);
  assert.notEqual(tB.objectId, 12, `the old area no longer resolves uid 12 (${JSON.stringify({ objectId: tB.objectId, fired: tB.fired, refusal: tB.refusal })})`);
  const uB = loopB.fieldTap({ objectId: 12 });
  assert.match(String(uB.refusal), /unknown-object:12/, 'the uid tap refuses too');
  assert.equal(loopB.objMotion(12).motion, 1);
  const live = loopB.fieldLiveObject(loopB.fieldView().objects.find((o) => o.uid === 12 && o.kind === 'sprite'));
  assert.equal(live.motion, 1, 'the live action index is b');
  assert.deepEqual(roP6FieldSpriteAreas(live, sprites, 100).rects, [], 'data 1 cut 0 names no area (slots +9/+10/+11 = 0xff)');
  assert.ok(!loopB.liveEventables().some((o) => o.uid === 12), 'the live eventable list drops uid 12');
  const op12 = loopB.sceneView().fieldOps.find((o) => o.uid === 12);
  assert.equal(op12 && op12.motion, 1, 'and the scene paints the same live object (data 1)');
});

test('fa tap (MF4): 6054 retargets map 6 uid 14 to data 2 (its cut 0 HAS an area) — a record-state never-hit sprite becomes tappable and fires its script', async () => {
  const b = await realBoot();
  const sprites = spritesFor(6);
  const cmd = corpusBlocks().get(6054).commands[14];
  assert.deepEqual([cmd.op, s16le(cmd.args, 0), s16le(cmd.args, 2), s16le(cmd.args, 4)], [122, 14, 0, 2], '6054[14] = op122 uid 14, a 0 (immediate: Show(1) + SetSpriteAction(2)), b 2');
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  loop.loadFieldBytes(slmOf(6), 6);
  const o14 = loop.fieldView().objects.find((o) => o.uid === 14 && o.kind === 'sprite');
  assert.ok(o14.eventFlag && o14.scriptNum >= 0, 'uid 14 is a firing sprite (bit12 + script >= 0)');
  assert.deepEqual(roP6FieldSpriteAreas(o14, sprites, 100).rects, [], 'record state: its cut 0 has no area (ROP6_SPRITE_NEVER_HIT 6:14)');
  assert.match(String(loop.fieldTap({ objectId: 14 }).refusal), /unknown-object:14/, 'record state: untappable');
  const r = playToDone(loop, 6054);
  assert.equal(r.status, 'done', '6054 plays to done');
  const set = sprites.get(o14.setNo);
  const fv = loop.fieldView();
  const shifted = { ...o14, motion: 2 };
  const areas = roP6FieldSpriteAreas(shifted, sprites, fv.zoom);
  assert.ok(set.spriteDatas.length > 2 && areas.rects.length > 0, 'data 2 cut 0 names an area');
  const p = centerOf(areas.rects[0], fv.cam);
  const t = loop.fieldScreenTap(p.x, p.y);
  assert.equal(t.objectId, 14, `the live area resolves uid 14 (${JSON.stringify({ objectId: t.objectId, fired: t.fired, refusal: t.refusal })})`);
  assert.equal(t.refusal ?? null, null, 'and fires');
  assert.equal(t.scriptNo, o14.scriptNum, 'its record script (GetScriptNumber @0x1ad58c)');
  assert.equal(loop.fieldLiveObject(o14).motion, 2);
  assert.ok(loop.liveEventables().some((o) => o.uid === 14), 'the live eventable list now holds uid 14');
});

test('fa tap (F10): HitTest probes cut area slots +9, +10, +11 in that order — map 23 uid 2 is hit inside its slot +9 area, which the port used to skip', async () => {
  const b = await realBoot();
  const sprites = spritesFor(23);
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  loop.loadFieldBytes(slmOf(23), 23);
  const fv = loop.fieldView();
  const o2 = fv.objects.find((o) => o.uid === 2 && o.kind === 'sprite');
  const c0 = sprites.get(o2.setNo).spriteDatas[o2.motion].cuts[0];
  assert.deepEqual([o2.setNo, c0.unknown9, c0.unknown10, c0.unknown11], [166, 0, 1, 255], 'set 166 data 0 cut 0: slot +9 = area 0, slot +10 = area 1');
  const base = o2.real || o2;
  const raw = sprites.get(166).areas[0].raw;
  const a0 = { x: base.x + (raw[0] | (raw[1] << 8)), y: base.y + (raw[2] | (raw[3] << 8)), w: raw[4] | (raw[5] << 8), h: raw[6] | (raw[7] << 8) };
  const p = centerOf(a0, fv.cam);
  assert.ok(p.x >= 0 && p.x < 1280 && p.y >= 0 && p.y < 768, `area 0 is on screen (${JSON.stringify(p)})`);
  const t = loop.fieldScreenTap(p.x, p.y);
  assert.equal(t.objectId, 2, `a tap inside area 0 hits uid 2 (${JSON.stringify({ objectId: t.objectId, refusal: t.refusal })})`);
  const areas = roP6FieldSpriteAreas(o2, sprites, fv.zoom);
  assert.deepEqual(areas.rects[0], a0, 'slot +9 (area 0) is probed first');
  assert.equal(areas.rects.length, 2, 'then slot +10 (area 1)');
});

test('fa field (MF4): the scene ops and the hit test read the live object (visible byte, action index), the record only seeds it', () => {
  const map = 23;
  const sprites = spritesFor(map);
  const view = createRoP6FieldView(slmOf(map), { fieldNo: map, viewW: 1280, viewH: 768, sprites });
  const o2 = view.objects.find((o) => o.uid === 2 && o.kind === 'sprite');
  const a = roP6FieldSpriteAreas(o2, sprites, view.zoom).rects[1];
  const fx = a.x + (a.w >> 1);
  const fy = a.y + (a.h >> 1);
  assert.equal((roP6FieldHitTest(view, fx, fy, { sprites }) || {}).uid, 2, 'record state: hit');
  const hide = (o) => (o.uid === 2 ? { visible: false } : null);
  assert.ok(!roP6FieldSceneOps(view, { sprites, live: hide }).some((o) => o.uid === 2), 'Show(0): no op');
  assert.notEqual((roP6FieldHitTest(view, fx, fy, { sprites, live: hide }) || {}).uid, 2, 'Show(0): no hit ([obj+0x10] @0x203e5a)');
  // a record-hidden child that a retarget shows (Show(1)) draws and hits
  const hiddenView = { ...view, objects: view.objects.map((o) => (o.uid === 2 && o.kind === 'sprite' ? { ...o, visible: false } : o)) };
  assert.ok(!roP6FieldSceneOps(hiddenView, { sprites }).some((o) => o.uid === 2), 'record-hidden: no op');
  const show = (o) => (o.uid === 2 ? { visible: true, motion: o.motion } : null);
  assert.ok(roP6FieldSceneOps(hiddenView, { sprites, live: show }).some((o) => o.uid === 2), 'Show(1): drawn');
  assert.equal((roP6FieldHitTest(hiddenView, fx, fy, { sprites, live: show }) || {}).uid, 2, 'Show(1): hit');
  // a live action index replaces the record motion in the op
  const set = sprites.get(o2.setNo);
  if (set.spriteDatas.length > 1) {
    const op = roP6FieldSceneOps(view, { sprites, live: (o) => (o.uid === 2 ? { motion: 1 } : null) }).find((o) => o.uid === 2);
    assert.equal(op.motion, 1, 'SetActionIndex(b): the op paints data b');
  }
});

test('fa tap (MF4): with every set resolved and no script change, the live eventable list IS the record list on all 542 maps', async () => {
  const b = await realBoot();
  const lazy = { get: (n) => setOf(n), has: (n) => !!setOf(n) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites: lazy });
  const ids = slmIds();
  let maps = 0;
  let listed = 0;
  for (let i = 0; i < ids.length; i += 1) {
    const bytes = readA6(`blobs/slm.png/1_${i}.bin`);
    const lf = loop.loadFieldBytes(bytes, ids[i]);
    assert.equal(lf.refusal ?? null, null, `map ${ids[i]} loads`);
    const rec = rop6FieldRecord(bytes, ids[i]);
    assert.deepEqual(loop.liveEventables(), rec.objects, `map ${ids[i]}: live list == record list`);
    maps += 1;
    listed += rec.objects.length;
  }
  assert.equal(maps, 542);
  assert.equal(listed, 2245 + 235, 'triggers 2245 + hittable sprites 235 (rop6-spritetap census)');
});
