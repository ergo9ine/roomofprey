/** [p6-RS] RS1 proofs: what the device saves as the resume position and what
 *  Continue restores (record .analysis/rop6/audit/RS1-resume.md).
 *
 *  THE BYTES (THEATER libmyst2.theater.5579f076.arm32):
 *  - GameUtilSave::SaveDData @0x1efe64 writes the Map singleton's [Map+8]
 *    (the current map, @0x1eff7a/@0x1eff7c) and [Map+0xc] (the inner-field
 *    parent, -1 otherwise, @0x1eff8c/@0x1eff8e) as 2 x Int32ToByte_LE;
 *    LoadDData @0x1f0260 restores them (@0x1f0398/@0x1f03b2). No script PC,
 *    no def offset, no camera, no armed slot is saved.
 *  - Both Continue legs call StartGame(newGame 0) (EpisodeMenu @0x1d9a10,
 *    MainMenu @0x1e2d4e): no map arm (@0x1c8ea0-a2), Load case 1 restores
 *    the D file, SetIngameState(5) -> LoadIngameState @0x1c8cfe ->
 *    Map::ShowField @0x1c9084 shows Map+8 and arms ITS band, then
 *    RunMapFirstScript(0) @0x1c90d6 fires the band script.
 *  So a game saved on map 20 resumes ON MAP 20 at band 20000 — never on
 *  map 1, and never at the port's saved block.
 *
 *  Every walk here is REAL play: the loop's player verbs answer text /
 *  choice / popups; no verdict is resolved by the harness (trap #4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop, ROP6_FIELD_HOLD_FRAMES } from '../src/game/rop6/boot.js';
import { createRoP6SlmResolver } from '../src/render/rop6/field.js';
import { createRoP6Stepper, createRoP6TickClock, ROP6_FRAME_PERIOD_MS } from '../src/game/rop6/stepper.js';
import { ROP6_OPCODES } from '../src/game/rop6/opcodes.js';
import {
  readRoP6Save,
  serializeRoP6Save,
  installRoP6Save,
  createRoP6GameSwitch,
  rop6EncodeMapTail,
  rop6DecodeMapTail,
  ROP6_MAP_TAIL_BYTES,
  ROP6_SAVE_NS,
  rop6SaveSlotView, // [P6-C09] v1 projection of one episode's D file (record keys moved into dFiles)
  readRoP6SaveContinueEpis,
  rop6ContinueStamp,
  makeRoP6MapRecord, // [P6-C02] C1/C10: a MapSet record to dirty + clear
} from '../src/game/rop6/save.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
// [p6-ID] the record FILE for a map id comes from the ONE resolver (0.bin
// child index i carries map id ids[i]; index != id from 312).
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
const field = (m) => {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
};

/** A fresh boot per walk: the loop plays on the BOOT's store (the app passes
 *  the resumed store to createRoP6Boot), so a reload = a new boot over the
 *  restored store, exactly like app.js's resume hunk. */
const boot = (gs = null) => createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE, ...(gs ? { gameSwitch: gs } : {}) });

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

/** The player's hands: text / choice row 0 / popups. Never a verdict. */
function drive(loop, { max = 4000, until = null } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (until && until(r)) break;
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

/** The app's play creation: field 1 shown up front, the frontier resident. */
function hostLoop(b, opts = {}) {
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, ...opts });
  for (const m of [0, ...(opts.preload ?? [])]) loop.preloadFieldBytes(field(m), m);
  const lf = loop.loadFieldBytes(field(1), 1);
  assert.ok(!lf.refusal && lf.fieldNo === 1, `field 1 shows up front (${JSON.stringify(lf)})`);
  return loop;
}

/** REAL PLAY to a save on map 20: mission row 24's Start (SET_16 row 24 word
 *  +8 = 1020, the TRUE arm) fires 1020 raw, its ChangeMap(20) crosses to map
 *  20 at the scene end, the band 20000 runs and its op114 autosaves there. */
async function mintMap20() {
  const b = await boot();
  const storage = memStorage();
  const loop = hostLoop(b, { storage, preload: [20] });
  const se = loop.startEpisode({ epiNum: 0, goalIdx: 24 });
  assert.equal(se.refusal, null, 'row 24 arms (type-0 row)');
  assert.equal(se.goal.firstScript, 1020, 'SET_16 row 24 word+8 = 1020');
  const mf = loop.mapFirstScript();
  assert.deepEqual({ fired: mf.fired, via: mf.via }, { fired: 1020, via: 'map-first-slot' }, 'the slot fires RAW');
  const r = drive(loop);
  assert.equal(r.status, 'done', `the map-20 hub drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.equal(loop.fieldState().fieldNo, 20, 'the play is ON MAP 20');
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the band’s op114 autosaved on map 20');
  return { b, storage, loop };
}

test('rs: the D-tail Map leg is 8 bytes = 2 x i32LE [Map+8][Map+0xc] (SaveDData @0x1eff7c/@0x1eff8e); decode is fail-closed', () => {
  assert.equal(ROP6_MAP_TAIL_BYTES, 8);
  const enc = rop6EncodeMapTail({ id: 20, sub: -1 });
  assert.deepEqual([...enc], [0x14, 0, 0, 0, 0xff, 0xff, 0xff, 0xff], 'Int32ToByte_LE x2: 20 then -1');
  assert.deepEqual(rop6DecodeMapTail(enc), { id: 20, sub: -1 });
  assert.deepEqual(rop6DecodeMapTail(rop6EncodeMapTail({ id: 169, sub: 4 })), { id: 169, sub: 4 }, 'an inner-field pair round-trips verbatim');
  assert.deepEqual(rop6DecodeMapTail(rop6EncodeMapTail({ id: -0x80000000, sub: 0x7fffffff })), { id: -0x80000000, sub: 0x7fffffff }, 'the i32 extremes');
  assert.throws(() => rop6EncodeMapTail({ id: 1.5, sub: -1 }), /map tail id 1.5 is not an i32/);
  assert.throws(() => rop6EncodeMapTail({ id: 2 ** 31, sub: -1 }), /is not an i32/);
  assert.throws(() => rop6EncodeMapTail(null), /map tail id undefined/);
  assert.equal(rop6DecodeMapTail(new Uint8Array(7)), null, 'short -> null');
  assert.equal(rop6DecodeMapTail(new Uint8Array(9)), null, 'long -> null');
  assert.equal(rop6DecodeMapTail([1, 2, 3, 4, 5, 6, 7, 8]), null, 'not bytes -> null');
});

test('rs: the envelope carries `map`; a pre-RS envelope and a corrupt leg both read map = null (never a throw)', () => {
  const gs = createRoP6GameSwitch();
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 1, { map: { id: 20, sub: -1 } }));
  assert.equal(env.map, 'FAAAAP////8=', 'base64 of the 8 native bytes');
  assert.deepEqual(installRoP6Save(env).map, { id: 20, sub: -1 });
  const old = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 1, {}));
  assert.equal('map' in old, false, 'no leg passed -> no key (a pre-RS writer)');
  assert.equal(installRoP6Save(old).map, null, 'a pre-RS envelope installs with map null');
  assert.equal(installRoP6Save({ ...env, map: 'FAAAAP//' }).map, null, '6 bytes -> null');
  // [p6-INV] V-K-INV must-fix: an `inv` with illegal base64 fails closed like map/vars (null = fresh-empty), never a throw
  assert.equal(installRoP6Save({ ...env, inv: '....' }).inv, null, 'illegal base64 inv -> null, no throw');
  assert.equal(installRoP6Save({ ...env, inv: 'AAAA' }).inv, null, 'a short inv -> null');
  assert.equal(installRoP6Save({ ...env, map: '!!!!' }).map, null, 'bad base64 -> null, no throw');
  const st = memStorage();
  assert.deepEqual(readRoP6Save(st).map, null, 'no save -> map null');
  st.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(env));
  assert.deepEqual(readRoP6Save(st).map, { id: 20, sub: -1 }, 'readRoP6Save passes the leg through');
  st.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(old));
  const r = readRoP6Save(st);
  assert.ok(r.gs, 'the old envelope still LOADS (flags, A file)');
  assert.equal(r.map, null, '...with no Map leg (the host names the legacy resume)');
});

test('rs: REAL PLAY on map 20 autosaves the Map leg {20,-1}; the device Continue on a FRESH loop shows map 20 and fires band 20000; a field tap there fires in band 20000', async () => {
  const { b, storage, loop } = await mintMap20();
  assert.deepEqual(loop.mapTail(), { id: 20, sub: -1 }, 'Map+8 = 20 (ChangeMap @0x1b022c), Map+0xc = -1');
  assert.deepEqual(loop.lastSave.map, { id: 20, sub: -1 }, 'the op114 write carried the leg');
  const saved = readRoP6Save(storage);
  assert.deepEqual(saved.map, { id: 20, sub: -1 }, 'the envelope on disk carries [Map+8, Map+0xc]');
  // A reload: a NEW boot + loop over the restored store, field 1 shown up
  // front (the app's play creation), map 20 resident (the app warms it).
  void b;
  const b2 = await boot(saved.gs);
  const loop2 = hostLoop(b2, { storage, preload: [20] });
  assert.equal(loop2.fieldState().fieldNo, 1, 'before Continue the port shows field 1 (the HT finding’s symptom)');
  const c = loop2.continueSaved(saved.map);
  assert.equal(c.refusal, undefined, `the continue fires (${JSON.stringify(c)})`);
  assert.equal(c.fired, 20000, 'RunMapFirstScript fires the BAND of the saved map (slot -1 -> RunEventScript(0,0) + [Event+4])');
  assert.equal(c.via, 'map-first-band', 'the band leg (slot -1), not a slot');
  assert.equal(c.fieldNo, 20, 'Map::ShowField showed Map+8 = 20');
  assert.equal(c.band, 20000, 'the shown record’s band (+0x20) armed while unlocked');
  assert.deepEqual(loop2.fieldSwap(), { fieldNo: 20, band: 20000 }, 'the ShowField swap is observable');
  assert.equal(loop2.block, 20000);
  const r = drive(loop2);
  assert.equal(r.status, 'done', 'the band drains by player verbs');
  const objs = loop2.fieldState().objects;
  assert.ok(objs.length >= 1, `map 20 carries eventables (${objs.length})`);
  const t = loop2.fieldTap({ objectId: objs[0].uid });
  assert.equal(t.fired, 20000 + objs[0].scriptNo, 'a field tap THERE adds the RESTORED band 20000 (map 1’s 2000 is gone)');
});

test('rs: Continue fires the saved MAP’s band, never the port’s saved block — a 2013 autosave on map 1 resumes at hub 2000', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = hostLoop(b, { storage });
  loop.startEpisode({ epiNum: 0, goalIdx: -1 }); // entry-new's FALSE arm: hub map 1 (@0x1c79ca-da), slot -1
  loop.startBlock(2013);
  drive(loop, { until: () => loop.lastSave && loop.lastSave.saved });
  assert.equal(loop.lastSave.block, 2013, 'op114 at 2013@1 autosaved');
  const saved = readRoP6Save(storage);
  const pos = JSON.parse(new TextDecoder().decode(saved.vm));
  assert.equal(pos.block, 2013, 'the port position blob says 2013 (the legacy resume target)');
  assert.deepEqual(saved.map, { id: 1, sub: -1 }, 'Map+8 = 1 (the hub arm), Map+0xc = -1');
  const loop2 = hostLoop(await boot(saved.gs), { storage });
  const c = loop2.continueSaved(saved.map);
  assert.deepEqual({ fired: c.fired, fieldNo: c.fieldNo, band: c.band }, { fired: 2000, fieldNo: 1, band: 2000 },
    'the device re-shows map 1 and fires ITS band 2000 — no script position is in the D file');
});

test('rs: continueSaved refuses BY NAME what the port cannot show, holds for a missing record, and restoreOnly only restores Map+8', async () => {
  const b = await boot();
  const loop = hostLoop(b);
  assert.equal(loop.continueSaved(null).refusal, 'rop6-continue-no-map-tail');
  assert.equal(loop.continueSaved({ id: 3 }).refusal, 'rop6-continue-no-map-tail');
  assert.match(loop.continueSaved({ id: 20, sub: 4 }).refusal, /^rop6-continue-inner-field-unmodelled:20\/4 /);
  assert.match(loop.continueSaved({ id: -1, sub: -1 }).refusal, /^rop6-continue-map-negative:-1 /);
  assert.deepEqual(loop.mapTail(), { id: -1, sub: -1 }, 'refusals leave Map+8 alone (unarmed: -1, Map::Init @0x1c780e)');
  const p = loop.continueSaved({ id: 20, sub: -1 });
  assert.deepEqual(p, { pending: true, map: 20 }, 'record 20 not resident -> pending (the host lands the fetch)');
  assert.equal(loop.fieldState().fieldNo, 1, 'nothing showed yet');
  assert.deepEqual(loop.mapTail(), { id: 20, sub: -1 }, 'but Map+8 is restored (LoadDData ran)');
  const ro = loop.continueSaved({ id: 1, sub: -1 }, { restoreOnly: true });
  assert.deepEqual(ro, { restored: true, map: 1, resident: true }, 'restoreOnly: the shown field 1 counts as resident');
  loop.preloadFieldBytes(field(20), 20);
  const c = loop.continueSaved({ id: 20, sub: -1 });
  assert.equal(c.fired, 20000, 'once resident the same tail fires the band');
});

test('rs: every save write carries the Map leg (op114 autosave, manual save, doSave) and loadManual re-shows the SAVED map', async () => {
  const { b, storage, loop } = await mintMap20();
  assert.deepEqual(readRoP6Save(storage).map, { id: 20, sub: -1 }, 'op114');
  const m = loop.saveManual({ netOk: true });
  assert.equal(m.saved, true);
  assert.deepEqual(readRoP6Save(storage).map, { id: 20, sub: -1 }, 'the manual Save writes the op114 payload incl. the leg');
  assert.equal(loop.doSave({ via: 'rs-test' }).saved, true);
  assert.deepEqual(readRoP6Save(storage).map, { id: 20, sub: -1 }, 'doSave (the DC flush) carries it too');
  // The in-game Load (Load case 1 + state 6 ShowField): a fresh loop on map 1
  // loads the store and the re-show is map 20, band 20000.
  void b;
  const loop3 = hostLoop(await boot(), { storage, preload: [20] });
  const ld = loop3.loadManual({ confirm: true });
  assert.equal(ld.loaded, true);
  assert.equal(ld.installed, true);
  assert.equal(ld.firstScript.fired, 20000, 'state 6 ShowField fires the SAVED map’s band');
  assert.equal(loop3.fieldState().fieldNo, 20, 'LoadDData restored Map+8 before the re-show (@0x1f0398)');
});

test('rs: mapTail IS the live Map words: -1 unarmed (Map::Init), then the StartGame arm, then ChangeMap', async () => {
  const b = await boot();
  const loop = hostLoop(b, { preload: [4] });
  assert.deepEqual(loop.mapTail(), { id: -1, sub: -1 }, 'no arm yet: Map::Init @0x1c780e stores -1 (the host’s field-1 show arms nothing)');
  loop.startEpisode({ epiNum: 0, goalIdx: 1 }); // the TRUE arm: Map+8 = 0 (@0x1c79d4-da)
  assert.deepEqual(loop.mapTail(), { id: 0, sub: -1 }, 'the goal arm stores Map+8 = 0');
  loop.mapFirstScript(); // 1011 raw: ChangeMap(4)
  drive(loop, { until: () => loop.fieldState().fieldNo === 4 });
  assert.deepEqual(loop.mapTail(), { id: 4, sub: -1 }, 'ChangeMap(4) -> Map+8 = 4');
});

test('rs: an UNARMED write (a hub-time A-lane save: options/ScreenRate) carries the STORED Map leg forward verbatim, and keeps a pre-RS save legacy — only an armed Map+8 is written', async () => {
  // Save @0x1f0c20 writes the D file only in cases 0/1, whose 4 callers are
  // all in-scene (SetSwitchClear @0x198c96, SetThreadFunc @0x19b9de/@0x19b97e,
  // SaveNetCB @0x1c9eb8); the options/ScreenRate saves pass case 3
  // (@0x1cb9f2 / @0x1cf6d8) and never rewrite the Map words.
  const OPT = [1, 1, 0, 1, 50, 60, 100, 0, 0];
  // (a) a pre-RS envelope on disk stays pre-RS through an unarmed write.
  const st1 = memStorage();
  st1.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, {})));
  const l1 = hostLoop(await boot(), { storage: st1 });
  assert.equal(l1.saveOpt(OPT).saved, true);
  assert.equal('map' in rop6SaveSlotView(JSON.parse(st1.getItem(`${ROP6_SAVE_NS}save`))), false, 'no Map leg is invented (the field-1 show is not Map+8)');
  assert.equal(readRoP6Save(st1).map, null, '...so its Continue stays the named legacy lane');
  // (b) an RS envelope's leg survives an unarmed write verbatim.
  const st2 = memStorage();
  st2.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 } })));
  const l2 = hostLoop(await boot(), { storage: st2 });
  assert.equal(l2.saveOpt(OPT).saved, true);
  assert.deepEqual(readRoP6Save(st2).map, { id: 20, sub: -1 }, 'the stored [Map+8, Map+0xc] = 20/-1 carried forward');
  // (c) once armed, the live Map+8 is what a write carries.
  l2.startEpisode({ epiNum: 0, goalIdx: -1 }); // the hub arm: Map+8 = 1
  assert.equal(l2.doSave({ via: 'rs-test' }).saved, true);
  assert.deepEqual(readRoP6Save(st2).map, { id: 1, sub: -1 }, 'an armed Map+8 is written');
});

test('rs: ROP6_FIELD_HOLD_FRAMES is 600 guest ticks = ~20 s at SetGameFps(30) (THEATER @0x1923c8) — the port-only overdue-report threshold (P6-C04: it never fires) ([p6-INT5] VD reconciliation: RS kept 300 until VD re-derived; VD1 re-pins 600 x 33 ms = 19.8 s)', () => {
  assert.equal(ROP6_FIELD_HOLD_FRAMES, 600);
  assert.equal(ROP6_FRAME_PERIOD_MS, 33, 'one guest tick = cNixSystem::SetFps 1000/30 (idiv @0x297a5c) = 33 ms');
  assert.equal(ROP6_FIELD_HOLD_FRAMES * ROP6_FRAME_PERIOD_MS, 19800, '600 x 33 ms = 19.8 s');
});

// ---- THEATER blob reader (the stepper suite's PT_LOAD map + THUMB-2 branch decode) ----
const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const TDV = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
const TSEGS = (() => {
  const phoff = TDV.getUint32(0x1c, true);
  const phentsize = TDV.getUint16(0x2a, true);
  const segs = [];
  for (let i = 0; i < TDV.getUint16(0x2c, true); i += 1) {
    const o = phoff + i * phentsize;
    if (TDV.getUint32(o, true) === 1) segs.push({ va: TDV.getUint32(o + 0x8, true), off: TDV.getUint32(o + 0x4, true), filesz: TDV.getUint32(o + 0x10, true) });
  }
  return segs;
})();
const Tat = (va, n) => {
  for (const s of TSEGS) if (va >= s.va && va + n <= s.va + s.filesz) return Buffer.from(TBIN.subarray(s.off + (va - s.va), s.off + (va - s.va) + n));
  throw new Error(`T VA ${va.toString(16)}+${n} unmapped`);
};
const hex = (va, n) => Tat(va, n).toString('hex');
/** THUMB-2 BL / B.W (T4) target at `pc`, or null. */
const branchAt = (pc) => {
  const w1 = Tat(pc, 2).readUInt16LE(0);
  const w2 = Tat(pc + 2, 2).readUInt16LE(0);
  if ((w1 & 0xf800) !== 0xf000 || ((w2 & 0xd000) !== 0xd000 && (w2 & 0xd000) !== 0x9000)) return null;
  const S = (w1 >> 10) & 1;
  let imm = (S << 24) | ((~(((w2 >> 13) & 1) ^ S) & 1) << 23) | ((~(((w2 >> 11) & 1) ^ S) & 1) << 22) | ((w1 & 0x3ff) << 12) | ((w2 & 0x7ff) << 1);
  if (S) imm -= 1 << 25;
  return (pc + 4 + imm) >>> 0;
};

test('rs: the in-script Load leg that re-shows the restored map (Load + ChangeMap(-1,-1)) is T op118 @0x19b8fc, NOT op115 — SetThreadFunc dispatch re-derived (V-RS mustFix 2)', () => {
  // Level 1: ldrh r7,[cmd] @0x19925a; sub.w r3,r7,#0x3d @0x199284; cmp r3,#0xbf; tbh [pc,r3,lsl #1] @0x19928e (table @0x199292).
  assert.equal(hex(0x19925a, 2), '1788', 'ldrh r7,[r2] @0x19925a (the u16 opcode)');
  assert.equal(hex(0x199284, 4), 'a7f13d03', 'sub.w r3,r7,#0x3d @0x199284');
  assert.equal(hex(0x19928e, 4), 'dfe813f0', 'tbh [pc,r3,lsl #1] @0x19928e');
  const level1 = (op) => 0x199292 + 2 * Tat(0x199292 + 2 * (op - 0x3d), 2).readUInt16LE(0);
  assert.deepEqual([114, 115, 116].map(level1), [0x199526, 0x199526, 0x199526], 'ops 114-116 enter the shared leg @0x199526');
  assert.deepEqual([117, 118].map(level1), [0x199858, 0x199858], 'ops 117/118 enter @0x199858 (u8 operand fetch)');
  assert.equal(branchAt(0x199862), 0x198d9c, '@0x199858 fetches the u8 operand (bl 0x198d9c @0x199862) into ip ...');
  assert.equal(hex(0x19986a, 4), '844660e6', '... mov ip,r0 @0x19986a; b 0x199530 @0x19986c (the shared level 2)');
  // Level 2 @0x199530: sub.w r3,r7,#0x3e; cmp r3,#0xbe; adr r1,#8 (= 0x199544); ldr.w r2,[r1,r3,lsl #2]; add r1,r2; bx r1.
  assert.equal(hex(0x199530, 4), 'a7f13e03', 'sub.w r3,r7,#0x3e @0x199530');
  assert.equal(hex(0x19953a, 10), '02a151f8232011440847', 'adr r1,#8; ldr.w r2,[r1,r3,lsl #2]; add r1,r2; bx r1 @0x19953a');
  const level2 = (op) => (0x199544 + Tat(0x199544 + 4 * (op - 0x3e), 4).readUInt32LE(0)) & ~1;
  assert.equal(level2(115), 0x19b9ac, 'op115 -> 0x19b9ac');
  assert.equal(level2(118), 0x19b8fc, 'op118 -> 0x19b8fc');
  // op115 @0x19b9ac: Load(save, 1, -1, -1) and return — no ChangeMap, no loading view.
  assert.equal(hex(0x19b9b0, 6), '4ff0ff320121', 'mov.w r2,#-1; movs r1,#1 @0x19b9b0-b4');
  assert.equal(hex(0x19b9ba, 2), '1346', 'mov r3,r2 @0x19b9ba');
  assert.equal(branchAt(0x19b9bc), 0x1f0d08, 'bl GameUtilSave::Load @0x19b9bc');
  assert.equal(branchAt(0x19b9c0), 0x199270, 'b.w the common return @0x19b9c0 (nothing else)');
  // op118 @0x19b8fc: ShowLoadingView; Load(save, 2, [GS+0xa], ip); ChangeMap(-1,-1) unless the IE slot is null; CloseLoadingView.
  assert.equal(branchAt(0x19b90a), 0x18fce0, 'bl cGameManager::ShowLoadingView @0x19b90a');
  assert.equal(hex(0x19b912, 2), '0221', 'movs r1,#2 @0x19b912 (Load case 2)');
  assert.equal(hex(0x19b928, 4), '92f90a20', 'ldrsb.w r2,[r2,#0xa] @0x19b928 ([GS+0xa], the episode)');
  assert.equal(branchAt(0x19b92c), 0x1f0d08, 'bl GameUtilSave::Load @0x19b92c');
  assert.equal(hex(0x19b938, 8), '20b14ff0ff310a46', 'cbz r0 @0x19b938; mov.w r1,#-1; mov r2,r1 (map = sub = -1)');
  assert.equal(branchAt(0x19b940), 0x1b020c, 'bl IngameEvent::ChangeMap(-1,-1) @0x19b940');
  assert.equal(branchAt(0x19b946), 0x18fd40, 'bl cGameManager::CloseLoadingView @0x19b946');
  // The port's opcode table agrees, and neither op ships a command.
  assert.equal(ROP6_OPCODES[115].g2, '0x19b9ac');
  assert.equal(ROP6_OPCODES[118].g2, '0x19b8fc');
  assert.deepEqual([ROP6_OPCODES[115].cnt, ROP6_OPCODES[118].cnt], [0, 0], 'op115 and op118 ship 0 commands');
});

/** [p6-RS] V-RS mustFix 1: the hold in WALL time. The merged host's display
 *  loop (app.js frame(): `due = rop6TkStepper.step(ts)`, then one
 *  rop6TkTickBody -> play.tick() per granted tick, with the loop's clock =
 *  createRoP6TickClock) driven at `hz` from rAF-like timestamps, over REAL
 *  play: row 24's Start fires 1020 raw, whose ChangeMap(20) owes the ShowField
 *  moment at once; map 20's record never lands, so the moment holds; after
 *  ROP6_FIELD_HOLD_FRAMES ticks it is reported overdue (and still fires
 *  nothing). Returns the display-clock times of the first held tick and the
 *  report. */
async function holdUnderStepper(hz) {
  const loop = hostLoop(await boot(), { now: createRoP6TickClock().now });
  assert.equal(loop.startEpisode({ epiNum: 0, goalIdx: 24 }).refusal, null);
  assert.equal(loop.mapFirstScript().fired, 1020, 'row 24 fires 1020 raw');
  const stepper = createRoP6Stepper();
  let first = null;
  let ticks = 0;
  for (let f = 0; f < 100000; f += 1) {
    const ts = 1000 + (f * 1000) / hz;
    const due = stepper.step(ts);
    for (let i = 0; i < due; i += 1) {
      const r = loop.tick();
      ticks += 1;
      const w = r.waits || [];
      if (w.includes('text')) loop.advanceText();
      else if (w.includes('choice')) loop.answerChoice(0);
      else if (w.includes('itempop')) loop.closePopup();
      else if (w.includes('printpopup')) loop.resolvePrintPopup();
      if (r.holdField === 20 && !first) first = { ts, tick: ticks, frames: r.holdFrames };
      if (r.status === 'seam' && r.refusal && r.refusal.kind === 'load') {
        return { first, report: { ts, tick: ticks, map: r.holdField, frames: r.holdFrames, name: r.refusal.name }, path: loop.crossState().path, staleFires: loop.crossState().staleFires, arm: loop.ingameArm() };
      }
      assert.ok(r.status !== 'done' && r.status !== 'seam' && r.status !== 'refused', `the walk holds before it ends (${r.status} at ${r.block})`);
    }
  }
  throw new Error(`no overdue report at ${hz} Hz`);
}

test('rs: [P6-C04] a ShowField moment whose record never lands is REPORTED overdue after 600 guest ticks = 19.8 s of WALL time at 30 / 60 / 120 / 144 Hz under the TK stepper, and fires NOTHING (no stale band, the arm still owed)', async () => {
  const expectMs = ROP6_FIELD_HOLD_FRAMES * ROP6_FRAME_PERIOD_MS; // 19800
  for (const hz of [30, 60, 120, 144]) {
    const h = await holdUnderStepper(hz);
    assert.ok(h.first, `${hz} Hz: the owed ShowField moment for map 20 holds (record absent)`);
    assert.equal(h.first.frames, 1, `${hz} Hz: the hold is observed from its first tick`);
    assert.deepEqual({ map: h.report.map, name: h.report.name, frames: h.report.frames }, { map: 20, name: 'rop6-field-load-timeout:20:record', frames: ROP6_FIELD_HOLD_FRAMES + 1 }, `${hz} Hz: reported on held tick 601`);
    assert.equal(h.report.tick - h.first.tick, ROP6_FIELD_HOLD_FRAMES, `${hz} Hz: exactly ${ROP6_FIELD_HOLD_FRAMES} ticks separate the first held tick and the report`);
    assert.deepEqual(h.path, ['map-first-slot:1020'], `${hz} Hz: nothing fired after 1020`);
    assert.equal(h.staleFires, 0, `${hz} Hz: no record-less fire`);
    assert.equal(h.arm, 1, `${hz} Hz: the moment is still owed`);
    const wall = h.report.ts - h.first.ts;
    assert.ok(Math.abs(wall - expectMs) <= 1000 / hz + 1e-6, `${hz} Hz: the report came ${wall.toFixed(1)} ms of display-clock time after the first held tick = ${expectMs} ms within one display frame (${(1000 / hz).toFixed(1)} ms)`);
  }
});

// [p6-INT3] RB x RS: RB's lifecycle leg (PH-14) writes "exactly what an op114
// opening that block writes" — and every op114 write carries RS's D-tail Map leg.
// Without the leg, a hide-time save turned the next Continue into the named
// legacy lane (rop6ResumeLane legacy:no-map-tail) and resumed the saved BLOCK.
test('int3: RB\'s lifecycle save carries the Map leg — armed (the live Map+8) and unarmed (the STORED words carried forward)', async () => {
  // (a) armed: play on map 20 (op114 saved there), a field tap fires a band-20000
  // block, the page hides: the block-START write carries {20,-1}.
  const { storage, loop } = await mintMap20();
  const objs = loop.fieldState().objects;
  const t = loop.fieldTap({ objectId: objs[0].uid });
  assert.equal(t.fired, 20000 + objs[0].scriptNo, 'a block fired after the op114 save');
  const ls = loop.lifecycleSave({ via: 'int3-test' });
  assert.equal(ls.saved, true, `the lifecycle leg wrote the block START (${JSON.stringify(ls)})`);
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`)));
  assert.equal(JSON.parse(new TextDecoder().decode(Uint8Array.from(Buffer.from(env.vm, 'base64')))).via, 'lifecycle', 'the stored position is the lifecycle write');
  assert.deepEqual(readRoP6Save(storage).map, { id: 20, sub: -1 }, 'the lifecycle write carries [Map+8 = 20, Map+0xc = -1]');
  // (b) unarmed: a fresh process over an RS envelope on map 20 starts a block
  // (no ChangeMap yet, Map+8 unarmed): the write carries the stored words forward.
  const st2 = memStorage();
  st2.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 } })));
  const l2 = hostLoop(await boot(), { storage: st2 });
  l2.startBlock(2009);
  l2.tick();
  assert.deepEqual(l2.mapTail(), { id: -1, sub: -1 }, 'nothing armed Map+8 in this process');
  const ls2 = l2.lifecycleSave({ via: 'int3-test' });
  assert.equal(ls2.saved, true, `the lifecycle leg wrote (${JSON.stringify(ls2)})`);
  assert.deepEqual(readRoP6Save(st2).map, { id: 20, sub: -1 }, 'the stored Map leg is carried forward verbatim (mapLegForWrite\'s rule)');
});

// [p6-INT3] CT x RS: the device Continue's LoadDData restores the countdown from
// the same D file as the Map words (LoadTimerData @0x1b3a90 inside LoadDData
// @0x1f0378). The host (app.js rop6RsFire / the episode restore) loads the carry
// on the device lane; this pins the loop-level composition it relies on: the
// ShowField moment's band fire pauses the restored slot but never clears it, and
// the HUD's first draw resumes it to its RAW expiry fire.
test('int3: a countdown carry loaded on the device Continue survives the ShowField band fire, resumes with the HUD and fires its script RAW', async () => {
  const CARRY = { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 6700], show: [0, 0, 1], script: [-1, -1, 340015] };
  // RS's proven map-20 Continue (REAL play saved there; the reload = a new boot over the
  // restored store, map 20 resident), with the countdown carry loaded first like the host.
  const { storage } = await mintMap20();
  const saved = readRoP6Save(storage);
  const loop = hostLoop(await boot(saved.gs), { storage, preload: [20] });
  assert.deepEqual(loop.timerLoad(CARRY), { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] }, 'LoadTimerData: whole seconds, paused');
  const c = loop.continueSaved(saved.map);
  assert.equal(c.fired, 20000, 'the device continue fired map 20\'s band');
  const s0 = loop.timerState().slots[2];
  assert.deepEqual({ armed: s0.armed, paused: s0.paused, totalMs: s0.totalMs }, { armed: true, paused: true, totalMs: 6000 }, 'the band fire paused the restored slot and kept it');
  const r = drive(loop);
  assert.equal(r.status, 'done', 'the band drains by player verbs');
  assert.equal(loop.timerHudDraw().resumed, true, 'the HUD\'s first draw resumes it (@0x1af7a2)');
  let fired = null;
  for (let n = 0; n < 400 && !fired; n += 1) { loop.tick(); fired = loop.timerState().fired; if (!fired) loop.timerHudDraw(); }
  assert.ok(fired && fired.script === 340015, `the restored countdown expires and fires 340015 (${JSON.stringify(fired)})`);
  assert.ok(loop.crossState().path.includes('timer:2:340015'), 'RAW, from slot 2');
});

// [p6-INT3] TL x RS: TL's lane continues the save its wrong path writes (the 8356 bad
// end's op116 autosave at the fired leg 8398, inside the map-8 interrogation) and pinned
// the PRE-RS resume: the saved block, whose first talent op (8398[1] op146) finds no
// form and stops BY NAME (rop6-talent-no-form, TL1 §6; TL's own rop6-talent-ui test
// models Continue as readPosition -> startBlock). RS's device Continue never resumes the
// saved block: LoadDData restores Map+8 (@0x1f0398) and the state-5 ShowField fires that
// map's BAND (RunMapFirstScript @0x1c90d6).
// [p6-INT5] TLC F1: the op116 write is A-only on device (Save case 2 @0x1f0cb0, no D
// write), so it carries the STORED Map leg forward — never the live Map+8. The INT3
// flow ran on fresh storage (no stored leg), which TLC turns into map = null; the
// device-true flow always has an earlier op114 (no player reaches map 8's
// interrogation without one), so this seeds the last op114's envelope first (map
// {1,-1}, the SET_15 episode 0 hub the intent arms below). TL's harness enters 8350
// caller-named (?block=8350&offset=8000, no ChangeMap), so the live Map+8 is the one
// the hub Continue's intent armed first (app.js rop6HubContinue -> startEpisode({
// episode }): SET_15 episode 0's hub map 1, RS-F6) — and the op116 carries the same
// {1,-1} as the STORED leg (stored-vs-live discrimination is TLC's own suite).
// Composed, as the host runs them: the save this play writes continues the
// DEVICE way (map 1's band shows map 21, whose band runs to done — no interrogation
// resumes, so no talent op runs without its form); the same envelope without its Map
// leg (what this play wrote before RS) takes the legacy lane and keeps TL's named stop.
async function tlWrongPathBadEndSave() {
  const storage = memStorage();
  // [p6-INT5] the last op114's envelope (device-true seed; TLC F1 carries its Map leg forward through the op116)
  // [P6-C09] that op114 envelope is episode 0's D file (the hub Continue intent below arms episode 0, so the
  // op116's K lane names episode 0 and the stored Map leg it carries forward is d_000's).
  const seedGs = createRoP6GameSwitch();
  seedGs.setCurEpisodeIdx(0);
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(seedGs, new Uint8Array(0), 1, { map: { id: 1, sub: -1 } })));
  const loop = hostLoop(await boot(), { storage, talentUi: true });
  assert.equal(loop.startEpisode({ episode: 0 }).hubMap, 1, 'the hub Continue intent arms SET_15 episode 0\'s hub map 1 (RS-F6)');
  assert.equal(loop.loadDefOffset(8000, false), null, 'TL\'s caller-named mid-band entry: offset 8000 (8482[1] op74) ...');
  assert.equal(loop.startBlock(8350).status, 'running', '... then 8350, with no ChangeMap');
  const KEY_WRONG = { 361: 0, 371: 0, 381: 0, 391: 0, 394: 0, 397: 1 }; // TL1 §4, by each question's TRUE-leg script
  let cur = null;
  for (let i = 0; i < 40000 && !(loop.lastSave && loop.lastSave.saved); i += 1) {
    const r = loop.tick();
    assert.ok(!['refused', 'seam', 'done'].includes(r.status), `the wrong path plays on (${r.status} ${JSON.stringify(r.refusal ?? null)})`);
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open' && KEY_WRONG[cur.T] !== undefined) {
      loop.talentPress(KEY_WRONG[cur.T]);
      cur.pressed = true;
    }
  }
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the bad end autosaved');
  return storage;
}

test('int3: TL x RS — the wrong path\'s bad-end save continues the DEVICE way (the saved Map+8\'s band, never the interrogation block 8398, so no talent op runs without its form); without its Map leg (a pre-RS save) the legacy lane keeps TL\'s named stop', async () => {
  const storage = await tlWrongPathBadEndSave();
  const raw = storage.getItem(`${ROP6_SAVE_NS}save`);
  const saved = readRoP6Save(storage);
  // [P6-C01] the bad-end save is an op116 = Save(2) @0x19b994-0x19b99c
  // (A{3,6} only, no SaveDFile): the stored position rides the D span, so
  // it stays the seeded envelope's (empty) one — the pre-C01 expectation
  // (positioned at 8398) encoded the port's old full-envelope rewrite.
  assert.equal(saved.vm.length, 0, 'the op116 (A-only) save keeps the stored position verbatim (Save(2) writes no D span)');
  assert.deepEqual(saved.map, { id: 1, sub: -1 }, 'the op116 write carries the STORED Map leg {1,-1} forward (TLC F1; the seeded op114 envelope)');
  // (a) the device Continue: a new boot over the restored store, the hub Continue's intent,
  // then RS's continue; map 21's record resident (the host's frontier fetch lands it).
  const loop = hostLoop(await boot(saved.gs), { storage, talentUi: true, preload: [21] });
  loop.startEpisode({ episode: 0 });
  const c = loop.continueSaved(saved.map);
  assert.deepEqual({ fired: c.fired, via: c.via, map: c.map, band: c.band }, { fired: 2000, via: 'map-first-band', map: 1, band: 2000 }, 'the saved map 1 is shown and ITS band fires — never the saved block 8398');
  const texts = [];
  let r = null;
  for (let i = 0; i < 4000; i += 1) {
    r = loop.tick();
    if ((r.waits || []).includes('text')) {
      const p = loop.published && loop.published.print;
      if (p && p.text) texts.push(String(p.text));
      loop.advanceText();
    }
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  assert.equal(r.status, 'done', `the band chain drains by the player's taps — no stop (${JSON.stringify(r.refusal ?? null)})`);
  assert.deepEqual(loop.crossState().path, ['map-first-band:2000', 'map-first:21000'], 'map 1\'s band shows map 21 and its band 21000 runs');
  assert.equal(loop.fieldState().fieldNo, 21, 'the player stands on map 21');
  assert.equal(texts.some((t) => t.indexOf('엔딩 04') >= 0), false, `the bad end does not replay (${texts.length} lines)`);
  assert.equal(loop.talentView().alive, false, 'no Talent form was invented');
  // (b) the same envelope WITHOUT its Map leg: the host's lane is the NAMED legacy one
  // (readRoP6Save().map === null -> legacy:no-map-tail), which resumes the saved block
  // after the same hub Continue intent: TL's named stop, unchanged.
  const env = rop6SaveSlotView(JSON.parse(raw)); // [P6-C09] a v1-shaped (pre-RS) envelope; it migrates at read time
  delete env.map;
  // [P6-C01] a pre-RS envelope's position was written by the old
  // full-envelope saves; model that stored position directly (the op116
  // above no longer writes one — Save(2) @0x19b99c is A-only).
  env.vm = Buffer.from(JSON.stringify({ block: 8398, frame: 0 }), 'utf8').toString('base64');
  const pre = memStorage();
  pre.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(env));
  const legacy = readRoP6Save(pre);
  assert.equal(legacy.map, null, 'a pre-RS envelope reads map = null');
  const lg = hostLoop(await boot(legacy.gs), { storage: pre, talentUi: true });
  lg.startEpisode({ episode: 0 });
  assert.equal(lg.startBlock(JSON.parse(new TextDecoder().decode(legacy.vm)).block).status, 'running');
  let lr = null;
  for (let i = 0; i < 4000; i += 1) {
    lr = lg.tick();
    if ((lr.waits || []).includes('text')) lg.advanceText();
    if (lr.status !== 'running' && lr.status !== 'busy') break;
  }
  assert.equal(lr.status, 'refused', 'the legacy resume stops');
  assert.deepEqual({ name: lr.refusal.name, op: lr.refusal.op, block: lr.refusal.block }, { name: 'rop6-talent-no-form', op: 146, block: 8398 }, 'BY NAME at 8398[1] op146 (TL1 §6)');
  assert.equal(lg.talentView().alive, false, 'no form was invented');
});

test('kinv: Continue restores the carried inventory EXACTLY (LoadDData Item::LoadInven THEATER @0x19e75c from @0x1f03b8; ids verbatim + (b==1)?1:0); absent inv keeps live/loading', async () => {
  // (a) REAL PLAY earns item 1 at 4041 (InsertItem by play) and the REAL manual-save leg writes it.
  const b = await boot();
  const storage = memStorage();
  const loop = hostLoop(b, { storage, preload: [20] });
  loop.startBlock(4041);
  const r = drive(loop);
  assert.equal(r.status, 'done', `4041 drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  const earned = loop.itemState();
  assert.deepEqual(earned.slots, [1], 'real play holds item 1 (the InsertItem popup fired)');
  // Arm the cursor (the equipped/selected state): the device does NOT persist
  // it (the 27 B span is 9 x (i16 id + u8 flag) only) and resets it on every
  // Continue (Item::InitCursorValue THEATER @0x19e1fc: [0x2a]=0xff, [0x29]=0,
  // [0x28]=0xff, from LoadIngameState case 5 @0x1c8d08).
  const arm = loop.useSpecificItem(1);
  assert.equal(arm.armed, true, 'item 1 arms (held, slotted)');
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'the manual save lands');
  const rawEnv = rop6SaveSlotView(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`)));
  assert.equal(typeof rawEnv.inv, 'string', 'the envelope carries inv');
  assert.equal(rawEnv.inv.length, 36, '27 B -> 36 chars (the K-PERF F-G6R probe value)');
  const saved = readRoP6Save(storage);
  assert.equal(saved.inv.length, 27, 'the reader passes the 27 native bytes through');
  // (b) reload + device Continue WITH the carry: the same items come back, the arm is reset, the band fires.
  const loop2 = hostLoop(await boot(saved.gs), { storage, preload: [20] });
  assert.deepEqual(loop2.itemState().slots, [], 'a reload starts fresh-empty');
  const c = loop2.continueSaved({ id: 20, sub: -1 }, { inv: saved.inv });
  assert.equal(c.refusal, undefined, `the continue fires (${JSON.stringify(c)})`);
  assert.equal(c.fired, 20000, 'the saved map’s band fires');
  assert.equal(c.fieldNo, 20, 'Map::ShowField showed Map+8 = 20');
  assert.deepEqual(loop2.itemState().slots, earned.slots, 'THE CARRY: the same items after Continue');
  assert.deepEqual(loop2.itemState().first, earned.first, 'the same first-flags after Continue');
  assert.deepEqual(loop2.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 }, 'the arm is RESET on Continue (InitCursorValue), never carried');
  // (c) old saves without inv keep loading: an absent carry keeps the live slots
  // (fresh-empty on a reload; untouched on a same-process Continue — the RS/SF2 keep-live precedent).
  const loop3 = hostLoop(await boot(saved.gs), { storage, preload: [20] });
  const c3 = loop3.continueSaved({ id: 20, sub: -1 });
  assert.equal(c3.fired, 20000, 'a pre-AO envelope (no inv) still fires the band — never a throw');
  assert.deepEqual(loop3.itemState().slots, [], '...with empty slots on a fresh reload');
  const keep = loop.continueSaved({ id: 20, sub: -1 });
  assert.equal(keep.fired, 20000, 'the same-process Continue fires too');
  assert.deepEqual(loop.itemState().slots, [1], '...and keeps the live items (no inv key = no wipe)');
  // (d) restoreOnly (the episode leg) restores Map+8 AND the carry, and resets the cursor.
  const loop4 = hostLoop(await boot(saved.gs), { storage });
  const ro = loop4.continueSaved({ id: 1, sub: -1 }, { restoreOnly: true, inv: saved.inv });
  assert.deepEqual(ro, { restored: true, map: 1, resident: true }, 'restoreOnly: the shown field 1 counts as resident');
  assert.deepEqual(loop4.itemState().slots, [1], 'restoreOnly restores the carry (LoadDData runs before the episode fireStart)');
  assert.deepEqual(loop4.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 }, 'restoreOnly resets the arm (case 5 runs on every StartGame(0) Continue)');
});

test('kinv: an A-lane options write carries the stored inv + vars spans forward (OptionMenu case 3 @0x1cb9f2 writes A only — the D file keeps its spans); a pre-AO envelope stays span-less', async () => {
  // Stage a with-items save (map 20, bank slot0 = 5, slot0 item 31 first) and
  // boot fresh over it — the hub ScreenRate/options write must not wipe what
  // the next Continue restores (K-PERF F-G6R's second half).
  const bank = new Int32Array(32); bank[0] = 5;
  const inv = new Uint8Array(27);
  const dv = new DataView(inv.buffer);
  dv.setInt16(0, 31, true); inv[2] = 1;
  for (let s = 1; s < 9; s += 1) { dv.setInt16(s * 3, -1, true); inv[s * 3 + 2] = 0; }
  const st = memStorage();
  st.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 }, vars: bank, inv })));
  const loop = hostLoop(await boot(), { storage: st });
  assert.deepEqual(loop.itemState().slots, [], 'the fresh boot holds nothing live');
  assert.equal(loop.saveOpt([1, 1, 0, 1, 50, 60, 100, 0, 0]).saved, true, 'the options write lands');
  const after = readRoP6Save(st);
  assert.deepEqual(after.map, { id: 20, sub: -1 }, 'the Map leg rides forward (the RS precedent)');
  assert.equal(after.vars[0], 5, 'the script bank rides forward (the D span is untouched by an A-lane write)');
  assert.equal(after.inv.length, 27, 'the Item span rides forward');
  assert.equal(new DataView(after.inv.buffer, after.inv.byteOffset, after.inv.byteLength).getInt16(0, true), 31, 'slot 0 is still item 31');
  // The T37 net-leg shape ({auto:false, via:'net-leg'} — Save(7)+Save(6)
  // @0x19a330-ish, A only) carries the spans forward too (a boot-login
  // exchange over a progress file must not wipe them).
  const stN = memStorage();
  stN.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 }, vars: bank, inv })));
  const loopN = hostLoop(await boot(), { storage: stN });
  assert.equal(loopN.doSave({ auto: false, via: 'net-leg' }).saved, true, 'the net-leg write lands');
  const afterN = readRoP6Save(stN);
  assert.deepEqual(afterN.map, { id: 20, sub: -1 }, 'net-leg: the Map leg rides forward');
  assert.equal(afterN.vars[0], 5, 'net-leg: the script bank rides forward');
  assert.equal(afterN.inv.length, 27, 'net-leg: the Item span rides forward');
  // ...and the carried spans still Continue device-true on a fresh loop.
  const loop2 = hostLoop(await boot(after.gs), { storage: st, preload: [20] });
  const c = loop2.continueSaved(after.map, { inv: after.inv });
  assert.equal(c.fired, 20000, 'the saved map’s band fires');
  assert.deepEqual(loop2.itemState().slots, [31], 'Continue restores the carried-forward span');
  // A pre-AO envelope stays span-less through the same write (never an invented span).
  const st2 = memStorage();
  st2.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 20, sub: -1 } })));
  const l2 = hostLoop(await boot(), { storage: st2 });
  assert.equal(l2.saveOpt([1, 1, 0, 1, 50, 60, 100, 0, 0]).saved, true);
  const env2 = rop6SaveSlotView(JSON.parse(st2.getItem(`${ROP6_SAVE_NS}save`)));
  assert.equal('inv' in env2, false, 'no inv is invented (a pre-AO writer)');
  assert.equal('vars' in env2, false, 'no bank is invented (a pre-SF2 writer)');
});

// ---------------------------------------------------------------------------
// [P6-C09] THE CONTINUE LEGS OPEN PER-EPISODE D FILES. EpisodeMenu Continue
// loads the SELECTED ROW's file; MainMenu Continue / in-game Load load the
// K-lane episode's file. Native oracle (THEATER, file offset = vaddr).
// ---------------------------------------------------------------------------

test('P6-C09 R1: the Continue legs open per-episode D files (THEATER guest bytes)', () => {
  // EpisodeMenu Continue -> StartGame(new 0, 0, epi = ldr [this+0x278] (the SELECTED row), -1, b6 = 1)
  assert.equal(hex(0x1d99fe, 22), '0122d5f878324ff0ff318de8060000210a46eff71cfa', 'EpisodeMenu @0x1d99fe: movs r2,#1; ldr.w r3,[r5,#0x278]; mov.w r1,#-1; stm sp,{r1,r2}; movs r1,#0; mov r2,r1; bl StartGame');
  // MainMenu Continue -> StartGame(new 0, 0, epi = ldrsh [GS+0xa], -1, b6 = 0)
  assert.equal(hex(0x1e2d3a, 24), '00214ff0ff32e3581b68b3f90a3000920a460191e6f77df8', 'MainMenu @0x1e2d3a: ldrsh r3,[r3,#0xa] = [GS+0xa]; str r2,[sp]; str r1,[sp,#4] (b6 = 0)');
  // StartGame's Load: r1 = sxtb(new ^ 1), r2 = b6 ? uxtb(epi) : 0xff, r3 = -1
  assert.equal(hex(0x1c8eb8, 32), '234b87f00107eab2e3581868b8f1000f00d1ff2279b252b24ff0ff3327f018ff', 'StartGame Load @0x1c8eb8: epi rides only when b6 != 0');
  // Load case 1: InitNonSaveGameData(0); LoadAData(3) (K -> [GS+0xa]); epi != -1 -> SetCurEpisodeIdx(epi); LoadDFile(11, ldrsb [GS+0xa])
  assert.equal(hex(0x1f0dd2, 58), '13 4d 00 21 7d 44 2d 68 28 68 01 92 b3 f7 fd fa 03 21 20 46 ff f7 79 fe 01 9a 53 1c 03 d0 28 68 11 46 b0 f7 8c fb 2b 68 20 46 0b 21 93 f9 0a 20 03 b0 bd e8 30 40 ff f7 00 bb'.replace(/ /g, ''), 'Load case 1 @0x1f0dd2');
  assert.equal(hex(0x1a26c4, 8), '01 46 38 46 fe f7 22 ff'.replace(/ /g, ''), 'LoadKData ends in SetCurEpisodeIdx @0x1a26c8');
  assert.equal(hex(0x1a251a, 4), 'b6f90a10', 'SaveKData stores ldrsh [GS+0xa] @0x1a251a');
  // LoadDData order: GameSwitch payload, script bank, timer, Map words, Item span
  assert.equal(hex(0x1f035c, 4), 'b4f7fcfd', 'GameSwitch::LoadDData @0x1f035c');
  assert.equal(hex(0x1f036a, 4), '9ef76ffc', 'cflScript::LoadScpVariable @0x1f036a');
  assert.equal(hex(0x1f0378, 4), 'c3f78afb', 'EventTimer::LoadTimerData @0x1f0378');
  assert.equal(hex(0x1f0398, 2), 'b860', 'Map+8 @0x1f0398');
  assert.equal(hex(0x1f03b8, 4), 'aef7d0f9', 'Item::LoadInven @0x1f03b8');
});

/** episode 0's real play (map 20, op114 autosave) then episode 1's manual checkpoint with a marker flag */
async function twoEpisodeStore() {
  const { storage, loop } = await mintMap20();
  const se = loop.startEpisode({ epiNum: 1 });
  assert.equal(se.refusal, null, 'episode 1 arms');
  assert.ok(Number.isInteger(se.hubMap), 'episode 1 has a hub map');
  // a marker no script played here reads (the mint plays map 20's band; episode 1 plays nothing)
  loop.gameSwitch().setSwitchEvent(10007, 1);
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'the case-0 write of episode 1');
  return { storage, loop, hubMap: se.hubMap };
}

test('P6-C09 R2: REAL PLAY — two episodes, two Continue files, each Continue restores its own state', async () => {
  const { storage, hubMap } = await twoEpisodeStore();
  assert.deepEqual(readRoP6SaveContinueEpis(storage), [0, 1], 'both episodes own a D file');
  assert.deepEqual(readRoP6Save(storage, { epi: 0 }).map, { id: 20, sub: -1 }, 'episode 0 keeps its map-20 checkpoint');
  assert.deepEqual(readRoP6Save(storage, { epi: 1 }).map, { id: hubMap, sub: -1 }, 'episode 1 has its own hub checkpoint');
  assert.equal(readRoP6Save(storage).epi, 1, 'the K lane names the last written episode');
  const d1 = JSON.stringify(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`)).dFiles.d_001);
  // A reload boots over the K episode's record (the device loads no D file at boot).
  const b2 = await boot(readRoP6Save(storage).gs);
  const loop2 = hostLoop(b2, { storage, preload: [20] });
  assert.equal(loop2.gameSwitch().getSwitchEvent(10007), 1, 'the boot installed the K episode (1) record');
  // EpisodeMenu Continue on row 0 = Load(1, 0): LoadDFile(11, 0) -> GameSwitch::LoadDData of d_000
  const rd0 = readRoP6Save(storage, { epi: 0 });
  assert.equal(rd0.hasD, true);
  const ld = loop2.loadSavedD(rd0.dBytes, { epi: 0 });
  assert.equal(ld.loaded, true, JSON.stringify(ld));
  assert.equal(loop2.gameSwitch().getSwitchEvent(10007), 0, 'episode 1\'s marker is gone: this is episode 0\'s file');
  assert.deepEqual([...loop2.gameSwitch().events], [...rd0.gs.events], 'the whole 0x4e3-byte event table is the file\'s');
  assert.equal(loop2.gameSwitch().epiNum, 0, 'SetCurEpisodeIdx(row) @0x1f0df4');
  const c = loop2.continueSaved(rd0.map, { inv: rd0.inv });
  assert.equal(c.fired, 20000, 'episode 0\'s own map-20 band fires, as the RS map-20 Continue');
  // a later case-0 write rewrites episode 0's file only
  assert.equal(loop2.saveManual({ netOk: true }).saved, true);
  const raw = JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`));
  assert.equal(JSON.stringify(raw.dFiles.d_001), d1, 'episode 1\'s file is byte-identical');
  assert.equal(raw.epi.n, 0, 'the K lane follows the written episode');
});

test('P6-C09 R3: the lifecycle leg rewrites only its own episode\'s file', async () => {
  const { storage } = await mintMap20();
  const mint = JSON.stringify(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`)).dFiles.d_000);
  const loop = hostLoop(await boot(readRoP6Save(storage).gs), { storage, preload: [20] });
  assert.equal(loop.startEpisode({ epiNum: 1 }).refusal, null);
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'episode 1 writes d_001');
  loop.startBlock(2009);
  loop.tick(); // the fired block's START snapshot
  const ls = loop.lifecycleSave({ via: 'p6-c09' });
  assert.equal(ls.saved, true, JSON.stringify(ls));
  const raw = JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`));
  assert.equal(JSON.stringify(raw.dFiles.d_000), mint, 'episode 0\'s file is byte-identical to the mint\'s');
  assert.equal(JSON.parse(Buffer.from(raw.dFiles.d_001.vm, 'base64').toString('utf8')).via, 'lifecycle', 'episode 1\'s file is the lifecycle write');
  assert.deepEqual(readRoP6SaveContinueEpis(storage), [0, 1]);
});

test('P6-C09 R4: loadSavedD refuses a truncated payload by name (live store untouched) and skips an absent file', async () => {
  const { storage } = await mintMap20();
  const rd = readRoP6Save(storage, { epi: 0 });
  const loop = hostLoop(await boot(), { storage });
  const before = [...loop.gameSwitch().events];
  const bad = loop.loadSavedD(rd.dBytes.subarray(0, 10), { epi: 0 });
  assert.equal(bad.loaded, false);
  assert.match(bad.refusal, /^rop6-continue-d-corrupt:/);
  assert.deepEqual([...loop.gameSwitch().events], before, 'a refused payload never half-writes the live store');
  assert.equal(loop.gameSwitch().epiNum, -1, 'and does not move the episode word');
  assert.equal(loop.loadSavedD(new Uint8Array(0)).skip, 'rop6-continue-no-d-file');
  assert.equal(loop.loadSavedD(null).skip, 'rop6-continue-no-d-file');
});

// ---------------------------------------------------------------------------
// [P6-C02] Same-process Continue = Load case 1 @0x1f0dd2 (SP-08): one checkpoint
// install (InitNonSaveGameData(0), the K install, SetCurEpisodeIdx(row), the
// selected D file or InitDData), and StartGame(new=1) = Load case 0 (U1).
// ---------------------------------------------------------------------------

const KEY = `${ROP6_SAVE_NS}save`;
const C02_CARRY = { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 6700], show: [0, 0, 1], script: [-1, -1, 340015] };
/** Item::SaveInven's 27-byte shape: ids first-flagged, the rest (-1, 0). */
const invOf = (...ids) => {
  const b = new Uint8Array(27);
  const dv = new DataView(b.buffer);
  for (let s = 0; s < 9; s += 1) { dv.setInt16(s * 3, s < ids.length ? ids[s] : -1, true); b[s * 3 + 2] = s < ids.length ? 1 : 0; }
  return b;
};
const idsOf = (inv) => {
  const out = [];
  if (!inv) return out;
  const dv = new DataView(inv.buffer, inv.byteOffset, inv.byteLength);
  for (let s = 0; s < 9; s += 1) { const id = dv.getInt16(s * 3, true); if (id === -1) break; out.push(id); }
  return out;
};

test('P6-C02 C1: InitSaveDGameData @0x1a4354 / InitNonSaveGameData @0x1a43dc mirrored on the store (THEATER bytes)', () => {
  assert.equal(hex(0x1a43de, 4), '41f60232');
  assert.equal(hex(0x1a43ea, 4), 'c0f20302');
  assert.equal(hex(0x1a43fe, 4), '83f83650');
  assert.equal(hex(0x1a4402, 6), '4ff0ff33a352');
  assert.equal(hex(0x1a4408, 4), '4ff4bc72');
  assert.equal(branchAt(0x1a4412), 0x1a4308);
  assert.equal(hex(0x1a4416, 2), '06b9');
  assert.equal(branchAt(0x1a441c), 0x1a2368);
  assert.equal(branchAt(0x1a442c), 0x1a2f0c);
  assert.equal(hex(0x1a2f0e, 2), '0124');
  assert.equal(hex(0x1a2f16, 6), '00224ff0ff33');
  assert.equal(branchAt(0x1a2f1e), 0x1a2e60);
  assert.equal(branchAt(0x1a2f2e), 0x1a2e60);
  assert.equal(hex(0x1a4362, 4), '4ff0ff33');
  assert.equal(hex(0x1a436a, 4), 'a4f83033');
  assert.equal(hex(0x1a4372, 4), 'c4f83433');
  assert.equal(hex(0x1a435e, 4), '40f2e342');
  assert.equal(hex(0x1a4380, 2), 'bc22');
  assert.equal(hex(0x1a438c, 4), '0222ff21');
  assert.equal(hex(0x1a439a, 8), '85f86e6085f86f60');
  assert.equal(branchAt(0x1a43a2), 0x1a4308);
  assert.equal(hex(0x1a43a8, 2), '0121');
  assert.equal(branchAt(0x1a43aa), 0x1a366c);
  assert.equal(hex(0x1a43b0, 4), '40f2ef22');
  assert.equal(branchAt(0x1a43be), 0x1a29f4);
  assert.equal(branchAt(0x1a43d0), 0x1ab43c);
  assert.equal(hex(0x1ab43e, 6), '052300214371');
  const gs = createRoP6GameSwitch({ charCount: 3 });
  gs.setCurEpisodeIdx(2);
  gs.headSlot = 4; gs.headSeq = 9; gs.setSwitchEvent(1004, 1); gs.sideBlock[0] = 7;
  gs.flags68.set([3, 9]); gs.flags6a.set([1, 1]);
  gs.mapRecords.push(makeRoP6MapRecord(7));
  gs.block1a1a[0] = 1; gs.block1ab1[0] = 1; gs.tailSlot = 6; gs.tailBlock.fill(0); gs.block1952.fill(0);
  gs.goalStates[0] = 0x40; gs.challengeInD[100] = 5; gs.charPositions = new Int32Array([1, 2, 3]);
  gs.talent = 0; gs.bigGoal[2] = 24; gs.bigGoal[1] = 7;
  gs.setClearGoalState(5, 1); gs.setEpiState(2, 2); gs.costume.buy[0] = 3;
  const wearBefore = [...gs.costume.wear];
  gs.initSaveDGameData();
  assert.equal(gs.headSlot, -1);
  assert.equal(gs.headSeq, -1);
  assert.ok(gs.events.every((v) => v === 0), 'events memset 0 @0x1a4376');
  assert.ok(gs.sideBlock.every((v) => v === 0), 'sideBlock memset 0 @0x1a4388');
  assert.deepEqual([...gs.flags68, ...gs.flags6a], [255, 255, 0, 0]);
  assert.equal(gs.mapRecords.length, 0);
  assert.ok(gs.block1a1a.every((v) => v === 0) && gs.block1ab1.every((v) => v === 0));
  assert.equal(gs.tailSlot, -1);
  assert.ok(gs.tailBlock.every((v) => v === 0xff) && gs.block1952.every((v) => v === 0xff));
  assert.ok(gs.goalStates.every((v) => v === 0) && gs.challengeInD.every((v) => v === 0));
  assert.deepEqual([...gs.charPositions], [0, 0, 0]);
  assert.equal(gs.talent, 5, 'InitTalentData strb #5 @0x1ab442');
  assert.equal(gs.bigGoal[2], -1, 'only [GS+0xa]\'s word @0x1a36bc');
  assert.equal(gs.bigGoal[1], 7);
  assert.equal(gs.getClearGoalState(5), 1, 'K lane untouched');
  assert.equal(gs.getEpiState(2), 2, 'episode states untouched');
  assert.equal(gs.costume.buy[0], 3, 'script-cos untouched (r1 = 1 only in InitNonSaveGameData)');
  gs.tailSlot = 6; gs.mapRecords.push(makeRoP6MapRecord(9));
  gs.initNonSaveGameData(false);
  assert.equal(gs.tailSlot, -1);
  assert.equal(gs.mapRecords.length, 0);
  assert.equal(gs.costume.buy[0], 3, 'no cos loop on r1 = 0 (cbnz r6 @0x1a4416)');
  gs.initNonSaveGameData(true);
  assert.ok([...gs.costume.buy].every((v) => v === -1), 'ReturnScriptCosData per char @0x1a442c');
  assert.deepEqual([...gs.costume.wear], wearBefore, 'wear unchanged');
});

test('P6-C02 C2: an install INTO the live store writes the WHOLE K span; absent carries are fresh zeros (LoadKData @0x1a2688)', () => {
  assert.equal(branchAt(0x1a26c8), 0x1a1510);
  assert.equal(hex(0x1a26ce, 4), '4ff44872');
  assert.equal(hex(0x1a26d8, 4), 'a5f7a0ee');
  assert.equal(hex(0x1a2722, 2), '9922');
  assert.equal(hex(0x1a2736, 4), '40f2ef22');
  assert.equal(hex(0x1a2752, 2), '3f22');
  const saved = createRoP6GameSwitch();
  saved.setCurEpisodeIdx(0);
  const env = serializeRoP6Save(saved, new Uint8Array(0), 1, {});
  for (const k of ['bg', 'cg', 'sum', 'ext']) assert.equal(k in env, false, `${k} absent while all zero (the dirty rule)`);
  const live = createRoP6GameSwitch();
  live.bigGoal[3] = 7; live.setClearGoalState(5, 1); live.setSwitchSummary(9); live.extra[1][0] = 0x40; live.summaryMaxEpi = 4;
  installRoP6Save(JSON.parse(JSON.stringify(env)), { into: live, aSlots: ['k'] });
  assert.ok([...live.bigGoal].every((v) => v === 0), 'bigGoal 0x320 @0x1a26d8');
  assert.ok([...live.clearGoals].every((v) => v === 0), 'clear pool 0x2ef @0x1a2740');
  assert.ok([...live.summaryBits].every((v) => v === 0), 'summary 0x3f @0x1a275c');
  assert.ok(live.extra.every((pool) => [...pool].every((v) => v === 0)), 'extra 0x99 @0x1a2726');
  assert.equal(live.summaryMaxEpi, 4, 'GS+8 rides no lane');
  const live2 = createRoP6GameSwitch();
  live2.setClearGoalState(5, 1);
  installRoP6Save(JSON.parse(JSON.stringify(env)), { into: live2, aSlots: ['opt'] });
  assert.equal(live2.getClearGoalState(5), 1, 'without slot k the K span stays live');
  const dirty = createRoP6GameSwitch();
  dirty.setCurEpisodeIdx(0); dirty.setClearGoalState(8, 2);
  const live3 = createRoP6GameSwitch();
  installRoP6Save(JSON.parse(JSON.stringify(serializeRoP6Save(dirty, new Uint8Array(0), 1, {}))), { into: live3, aSlots: ['k'] });
  assert.equal(live3.getClearGoalState(8), 2, 'a present carry still installs');
});

test('P6-C02 C3: Load case 1 and its init leg (THEATER bytes)', () => {
  assert.equal(hex(0x1f0d16, 4), '34005e00');
  assert.equal(hex(0x1f0dd4, 2), '0021');
  assert.equal(branchAt(0x1f0dde), 0x1a43dc);
  assert.equal(hex(0x1f0de2, 2), '0321');
  assert.equal(branchAt(0x1f0de6), 0x1f0adc);
  assert.equal(branchAt(0x1f0df4), 0x1a1510);
  assert.equal(branchAt(0x1f0e08), 0x1f040c);
  assert.equal(branchAt(0x1f04d6), 0x1efd54);
  assert.equal(hex(0x1f04e2, 2), '0021');
  assert.equal(branchAt(0x1f049e), 0x1a0ecc);
  assert.equal(hex(0x1f04a6, 10), 'd0f10103304638bf0023');
  assert.equal(branchAt(0x1f04b0), 0x1f0260);
  assert.equal(hex(0x1f0274, 6), '002b40f0b580');
  assert.equal(branchAt(0x1f03e4), 0x1efe10);
  assert.equal(branchAt(0x1efe1a), 0x1a4354);
  assert.equal(branchAt(0x1efe24), 0x18ec34);
  assert.equal(hex(0x1efe2a, 4), '4ff0ff31');
  assert.equal(branchAt(0x1efe34), 0x1b36e4);
  assert.equal(branchAt(0x1efe40), 0x19e210);
  assert.equal(branchAt(0x1efe50), 0x1a6290);
  assert.equal(hex(0x18ec56, 2), '2024');
  assert.equal(hex(0x18ec74, 4), '46f8040f');
  assert.equal(hex(0x19e796, 2), '242d');
  assert.equal(hex(0x19e784, 2), '9880');
  assert.equal(branchAt(0x19e214), 0x19e1fc);
  assert.equal(hex(0x19e21c, 4), '84f82b30');
  assert.equal(branchAt(0x19e224), 0x19e184);
  assert.equal(hex(0x19e18e, 2), '242b');
  assert.equal(hex(0x19e190, 4), '4ff0ff34');
  assert.equal(hex(0x19e194, 4), '91719480');
  assert.equal(branchAt(0x1f035c), 0x1a4f58);
  assert.equal(branchAt(0x1f036a), 0x18ec4c);
  assert.equal(branchAt(0x1f0378), 0x1b3a90);
  assert.equal(branchAt(0x1f03b8), 0x19e75c);
  assert.equal(branchAt(0x1f03da), 0x1a6ba4);
});

test("P6-C02 C4: REAL PLAY: a same-process Continue restores the checkpoint's flags, bank and items (SP-08)", async () => {
  const { storage, loop } = await mintMap20();
  loop.gameSwitch().setSwitchEvent(1004, 1);
  loop.writeVar('global', 5, 2);
  assert.equal(loop.saveManual({ netOk: true }).saved, true, 'the checkpoint: Save(0) = SaveDFile(11, 0) @0x1f0c86-0x1f0c92');
  const cp = readRoP6Save(storage, { epi: 0 });
  assert.equal(cp.gs.getSwitchEvent(1004), 1);
  assert.equal(cp.vars[5], 2);
  assert.deepEqual(idsOf(cp.inv), [19, 20, 75], "the mint's real play holds items 19/20/75");
  loop.gameSwitch().setSwitchEvent(1004, 0);
  loop.writeVar('global', 5, 7);
  loop.restoreInventory(invOf(31));
  const raw = storage.getItem(KEY);
  loop.startEpisode({ episode: 0 });
  const ld = loop.loadCheckpoint();
  assert.deepEqual({ loaded: ld.loaded, init: ld.init, legacy: ld.legacy, epi: ld.epi, dName: ld.dName, vars: ld.vars, inv: ld.inv },
    { loaded: true, init: false, legacy: false, epi: 0, dName: 'd_000', vars: 'loaded', inv: 'loaded' });
  assert.equal(storage.getItem(KEY), raw, 'Load case 1 writes no file');
  assert.equal(loop.gameSwitch().getSwitchEvent(1004), 1, 'GameSwitch::LoadDData @0x1f035c');
  assert.deepEqual([...loop.gameSwitch().events], [...cp.gs.events]);
  assert.equal(loop.readVar('global', 5), 2, 'LoadScpVariable @0x1f036a: the live 7 is gone');
  assert.deepEqual(loop.itemState().slots, [19, 20, 75], 'Item::LoadInven @0x1f03b8: the live item 31 is gone');
  assert.deepEqual(ld.map, { id: 20, sub: -1 });
  assert.equal(loop.continueSaved(ld.map).fired, 20000, "then the ShowField moment fires map 20's band");
});

test('P6-C02 C5: a current record without vars/inv is the zero bank / empty inventory; a migrated v1 record keeps live; the in-game Load resets', async () => {
  const { storage, loop } = await mintMap20();
  for (let i = 0; i < 32; i += 1) loop.writeVar('global', i, 0);
  loop.restoreInventory(null);
  assert.equal(loop.saveManual({ netOk: true }).saved, true);
  const view = rop6SaveSlotView(JSON.parse(storage.getItem(KEY)), 0);
  assert.equal('vars' in view, false, 'an all-zero bank writes no vars key');
  assert.equal('inv' in view, false, 'an empty inventory writes no inv key');
  assert.equal(JSON.parse(storage.getItem(KEY)).dFiles.d_000.legacy, undefined, 'a record the current writer wrote');
  loop.writeVar('global', 5, 8);
  loop.restoreInventory(invOf(31));
  const ld = loop.loadCheckpoint({ epi: 0 });
  assert.deepEqual([ld.vars, ld.inv], ['zero', 'empty']);
  assert.equal(loop.readVar('global', 5), 0, 'LoadScpVariable writes all 32 words, 0x20 passes @0x18ec56');
  assert.deepEqual(loop.itemState().slots, [], 'LoadInven writes all 9 slots @0x19e796');
  const env = JSON.parse(storage.getItem(KEY));
  env.dFiles.d_000.legacy = 1;
  storage.setItem(KEY, JSON.stringify(env));
  loop.writeVar('global', 5, 8);
  loop.restoreInventory(invOf(31));
  const lg = loop.loadCheckpoint({ epi: 0 });
  assert.deepEqual([lg.legacy, lg.vars, lg.inv], [true, 'kept', 'kept']);
  assert.equal(loop.readVar('global', 5), 8, 'a migrated v1 record keeps the live bank');
  assert.deepEqual(loop.itemState().slots, [31], '... and the live items');
  const lm = loop.loadManual({ confirm: true });
  assert.equal(lm.loaded, true);
  assert.equal(loop.readVar('global', 5), 0, "the in-game Load resets a legacy record's absent tails");
  assert.deepEqual(loop.itemState().slots, []);
});

test('P6-C02 C6: the countdown comes from the same record; LoadTimerData @0x1f0378 runs on every Load (absent = every slot -1)', async () => {
  const { loop } = await mintMap20();
  assert.equal(loop.saveManual({ netOk: true }).saved, true);
  loop.timerLoad(C02_CARRY);
  assert.equal(loop.timerState().slots[2].armed, true);
  const a = loop.loadCheckpoint({ epi: 0 });
  assert.equal(a.timerCarried, false);
  assert.ok(loop.timerState().slots.every((s) => !s.armed), 'an absent countdown clears every slot');
  loop.timerLoad(C02_CARRY);
  assert.equal(loop.saveManual({ netOk: true }).saved, true);
  loop.startEpisode({ episode: 0 });
  assert.ok(loop.timerState().slots.every((s) => !s.armed), 'InitTimer(-1) at the entry');
  const b = loop.loadCheckpoint({ epi: 0 });
  assert.equal(b.timerCarried, true);
  assert.deepEqual(b.timer, { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] });
  const s2 = loop.timerState().slots[2];
  assert.deepEqual({ armed: s2.armed, paused: s2.paused, totalMs: s2.totalMs }, { armed: true, paused: true, totalMs: 6000 });
});

test('P6-C02 C7: no file for the episode runs InitDData; no envelope too; a corrupt record refuses with the live store untouched', async () => {
  const b = await boot();
  const storage = memStorage();
  const seed = createRoP6GameSwitch();
  seed.setCurEpisodeIdx(1); seed.setSwitchEvent(10007, 1);
  storage.setItem(KEY, JSON.stringify(serializeRoP6Save(seed, new Uint8Array(0), 1, { saveCase: 0, map: { id: 1, sub: -1 } })));
  const loop = hostLoop(b, { storage });
  const gs = loop.gameSwitch();
  gs.setSwitchEvent(1004, 1);
  loop.writeVar('global', 5, 9);
  loop.restoreInventory(invOf(31));
  loop.timerLoad(C02_CARRY);
  loop.setSaveLock(1);
  gs.talent = 0;
  const ld = loop.loadCheckpoint({ epi: 0 });
  assert.deepEqual({ loaded: ld.loaded, init: ld.init, installed: ld.installed, epi: ld.epi, dName: ld.dName, vars: ld.vars, inv: ld.inv, map: ld.map },
    { loaded: true, init: true, installed: true, epi: 0, dName: 'd_000', vars: 'init', inv: 'init', map: null });
  assert.equal(gs.epiNum, 0, 'K header 1 @0x1a26c8, then SetCurEpisodeIdx(0) @0x1f0df4');
  assert.ok(gs.events.every((v) => v === 0), 'InitDData cleared the events (d_001 is not read)');
  assert.equal(gs.getSwitchEvent(10007), 0);
  assert.equal(loop.readVar('global', 5), 0);
  assert.deepEqual(loop.itemState().slots, []);
  assert.ok(loop.timerState().slots.every((s) => !s.armed));
  assert.equal(loop.saveLockState(), 0, 'InitNonSaveGameData cleared the lock @0x1a43fe');
  assert.equal(gs.talent, 5);
  assert.equal(gs.bigGoal[0], -1);
  assert.equal(gs.bigGoal[1], 0);
  assert.equal(gs.tailSlot, -1);
  assert.deepEqual([...gs.flags68], [255, 255]);
  const bare = hostLoop(await boot(), { storage: memStorage() });
  bare.gameSwitch().setSwitchEvent(1004, 1);
  const bl = bare.loadCheckpoint();
  assert.deepEqual([bl.loaded, bl.init, bl.installed], [true, true, false]);
  assert.equal(bare.gameSwitch().getSwitchEvent(1004), 0);
  const { storage: st2, loop: l2 } = await mintMap20();
  const env = JSON.parse(st2.getItem(KEY));
  env.dFiles.d_000.d = env.dFiles.d_000.d.slice(0, 16);
  st2.setItem(KEY, JSON.stringify(env));
  l2.setSaveLock(1);
  l2.gameSwitch().setSwitchEvent(1004, 1);
  const evBefore = [...l2.gameSwitch().events];
  const epiBefore = l2.gameSwitch().epiNum;
  const bad = l2.loadCheckpoint({ epi: 0 });
  assert.equal(bad.loaded, false);
  assert.match(bad.refusal, /^rop6-load-read-failed:/);
  assert.deepEqual([...l2.gameSwitch().events], evBefore, 'a refused read changes nothing');
  assert.equal(l2.gameSwitch().epiNum, epiBefore);
  assert.equal(l2.saveLockState(), 1, 'InitNonSaveGameData did not run');
});

test("P6-C02 C8: the Load's K install is the whole K span; the lanes no Load reads stay live", async () => {
  const b = await boot();
  const storage = memStorage();
  const seed = createRoP6GameSwitch();
  seed.setCurEpisodeIdx(0);
  storage.setItem(KEY, JSON.stringify(serializeRoP6Save(seed, new Uint8Array(0), 1, { saveCase: 0, map: { id: 1, sub: -1 } })));
  const loop = hostLoop(b, { storage });
  const gs = loop.gameSwitch();
  gs.setClearGoalState(5, 1); gs.setSwitchSummary(9); gs.extra[1][0] = 0x40; gs.bigGoal[3] = 7;
  gs.setEpiState(2, 2); gs.summaryMaxEpi = 4; gs.netServer = 'LIVE';
  const ld = loop.loadCheckpoint({ epi: 0 });
  assert.equal(ld.init, false);
  assert.equal(gs.getClearGoalState(5), 0, 'clear pool @0x1a2740');
  assert.ok([...gs.summaryBits].every((v) => v === 0), 'summary @0x1a275c');
  assert.ok(gs.extra.every((pool) => [...pool].every((v) => v === 0)), 'extra @0x1a2726');
  assert.equal(gs.bigGoal[3], 0, 'bigGoal @0x1a26d8');
  assert.equal(gs.getEpiState(2), 2, 'GS+0x32554 rides no Load lane');
  assert.equal(gs.summaryMaxEpi, 4, 'GS+8 rides no Load lane');
  assert.equal(gs.netServer, 'LIVE', 'the bridge snapshot stays live');
  assert.equal(ld.srv, null);
});

test('P6-C02 C9: both host Continue legs take the one checkpoint install (app.js source)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const at = src.indexOf('const rop6RsContinue = (via, epi = null) => {');
  assert.ok(at > 0);
  const body = src.slice(at, src.indexOf('const rop6GameStartAudio', at));
  assert.ok(body.indexOf('rop6CheckpointLoad(epi)') > 0, 'Load case 1 runs first');
  assert.ok(body.indexOf('rop6CheckpointLoad(epi)') < body.indexOf('play.continueSaved('), '... before the Map+8 / ShowField leg');
  assert.match(src, /play\.loadCheckpoint\(/);
  for (const gone of ['play.loadSavedD(', 'play.restoreScriptVars(', 'play.restoreInventory(', 'rop6RsTimerLoad']) {
    assert.equal(src.indexOf(gone), -1, `${gone}: no host leg installs a piece of the D file on its own`);
  }
  assert.doesNotMatch(src, /continueSaved\(tail, \{[^}]*\binv\b/, 'the Item leg is not passed again at the fire');
});

test('P6-C02 C10 (U1): every StartGame(new=1) runs Load case 0 (InitNonSaveGameData(1) + InitDData); the Continue-shaped start does not', async () => {
  assert.equal(hex(0x1f0d7e, 26), '274b01217b441b681868b3f728fb204603b0bde83040fff73cb8');
  assert.equal(branchAt(0x1f0d88), 0x1a43dc);
  assert.equal(branchAt(0x1f0d94), 0x1efe10);
  assert.equal(hex(0x1c8eba, 4), '87f00107');
  assert.equal(hex(0x1c8ecc, 2), '79b2');
  assert.equal(branchAt(0x1c8ed4), 0x1f0d08);
  assert.equal(hex(0x1d995a, 12), 'dfe803f0316c645c04350400'); // modes 4 and 6 -> 0x1d9966
  assert.equal(hex(0x1d99ae, 2), '0121');
  assert.equal(branchAt(0x1d99b0), 0x1c8e4c);
  assert.equal(branchAt(0x1d9a10), 0x1c8e4c);
  const { loop } = await mintMap20();
  const gs = loop.gameSwitch();
  const dirty = () => { gs.setSwitchEvent(1004, 1); loop.writeVar('global', 5, 7); loop.restoreInventory(invOf(31)); loop.timerLoad(C02_CARRY); loop.setSaveLock(1); gs.mapRecords.push(makeRoP6MapRecord(7)); gs.goalStates[0] = 0x40; gs.costume.buy[0] = 3; };
  dirty();
  gs.setClearGoalState(5, 1);
  const c7 = gs.getChallengeCounter(7);
  const opt = [...gs.option];
  // Continue shape: StartGame(0) leaves D to Load case 1.
  const cont = loop.startEpisode({ epiNum: 0 });
  assert.equal(cont.refusal, null);
  assert.equal(cont.newGame, undefined, 'the Continue-shaped start runs no Load case 0');
  assert.equal(gs.getSwitchEvent(1004), 1);
  assert.equal(loop.readVar('global', 5), 7);
  // NewStart: StartGame(1, 0, epi, -1) -> Load(0) @0x1c8ed4.
  const se = loop.startEpisode({ epiNum: 0, goalIdx: -1 });
  assert.equal(se.refusal, null);
  assert.ok(se.newGame, 'Load case 0 ran (newGameLoad)');
  assert.equal(gs.headSlot, -1);
  assert.equal(gs.headSeq, -1);
  assert.ok(gs.events.every((v) => v === 0), 'InitSaveDGameData cleared the events @0x1a4376');
  assert.ok(gs.sideBlock.every((v) => v === 0), 'sideBlock @0x1a4388');
  assert.deepEqual([...gs.flags68, ...gs.flags6a], [255, 255, 0, 0], 'the map-20 pass chars are gone');
  assert.equal(gs.mapRecords.length, 0);
  assert.equal(gs.tailSlot, -1);
  assert.ok(gs.tailBlock.every((v) => v === 0xff) && gs.block1952.every((v) => v === 0xff));
  assert.ok(gs.block1a1a.every((v) => v === 0) && gs.block1ab1.every((v) => v === 0));
  assert.ok(gs.goalStates.every((v) => v === 0) && gs.challengeInD.every((v) => v === 0), 'the goal pool @0x1a43b8');
  assert.equal(gs.bigGoal[0], -1, "InitCurBigGoal(1) clears the new episode's word @0x1a36bc (the mint's op220 had set 24)");
  assert.equal(gs.charPositions.length, gs.charCount);
  assert.ok([...gs.charPositions].every((v) => v === 0), 'InitCharPosition @0x1a43be');
  assert.equal(gs.talent, 5, 'InitTalentData strb #5 @0x1ab442');
  for (let i = 0; i < 32; i += 1) assert.equal(loop.readVar('global', i), 0, `global ${i} zero (InitScpVariable @0x18ec34)`);
  assert.deepEqual(loop.itemState().slots, [], 'InitInven @0x19e184');
  assert.ok(loop.timerState().slots.every((s) => !s.armed), 'InitTimer(-1) @0x1b36e4');
  assert.equal(loop.saveLockState(), 0, 'InitNonSaveGameData cleared the lock @0x1a43fe');
  assert.ok([...gs.costume.buy].every((v) => v === -1), 'ReturnScriptCosData per char @0x1a442c (r1 = 1 @0x1f0d80)');
  assert.equal(gs.getClearGoalState(5), 1, 'K lane kept: Load case 0 has no LoadAData');
  assert.equal(gs.getChallengeCounter(7), c7, 'A lane kept');
  assert.deepEqual([...gs.option], opt, 'options kept');
  // Mission row: StartGame(1, 1, epi, row) -> Load(0) @0x1c8ed4 (the one new=1 site @0x1d99b0).
  dirty();
  const row = loop.startEpisode({ epiNum: 0, goalIdx: 24 });
  assert.equal(row.refusal, null);
  assert.ok(row.newGame, 'Load case 0 ran (newGameLoad)');
  assert.equal(gs.getSwitchEvent(1004), 0);
  assert.equal(loop.readVar('global', 5), 0);
  assert.deepEqual(loop.itemState().slots, []);
  // Refused start: nothing ran.
  dirty();
  const refused = loop.startEpisode({ goalIdx: -1 });
  assert.match(refused.refusal, /needs-epi/);
  assert.equal(gs.getSwitchEvent(1004), 1, 'a refused start changes nothing');
});

test('P6-C08 P1: SetSwitchClear @0x198c64 = SetEpiState, Save(0), T34, DeleteDFile(s16 epi, false), SetLastSaveEpiNumAndClear(0,-1,0,0) (THEATER bytes)', () => {
  assert.equal(hex(0x19aad0, 4), '4ff0ff31');
  assert.equal(branchAt(0x19aad4), 0x198c64);
  assert.equal(hex(0x19b5a4, 4), '4ff0ff31');
  assert.equal(branchAt(0x19b5a8), 0x198c64);
  assert.equal(hex(0x198c78, 4), 'b0f90a10');
  assert.equal(hex(0x198c7c, 4), '03220023');
  assert.equal(branchAt(0x198c80), 0x1a3c70);
  assert.equal(hex(0x198c8e, 2), '0021');
  assert.equal(hex(0x198c92, 4), '92f90a20');
  assert.equal(branchAt(0x198c96), 0x1f0c20);
  assert.equal(hex(0x198c9c, 2), '2221');
  assert.equal(branchAt(0x198c9e), 0x198bbc);
  assert.equal(hex(0x198ca6, 2), '0022');
  assert.equal(hex(0x198caa, 4), 'b3f90a10');
  assert.equal(branchAt(0x198cae), 0x1efa40);
  assert.equal(hex(0x198cc8, 2), '0021');
  assert.equal(hex(0x198ccc, 4), '4ff0ff32');
  assert.equal(hex(0x198cd0, 2), '0b46');
  assert.equal(branchAt(0x198cd2), 0x1a4224);
  assert.equal(hex(0x1efa44, 2), '1646');
  assert.equal(hex(0x1efa46, 2), '0121');
  assert.equal(branchAt(0x1efa4c), 0x1ef870);
  assert.equal(branchAt(0x1efa58), 0x1ef9cc);
  assert.equal(hex(0x1efa62, 2), '06b1');
  assert.equal(hex(0x1efa6a, 2), '0121');
  assert.equal(branchAt(0x1efa6c), 0x1ef81c);
  assert.equal(branchAt(0x1efa7a), 0x1ef9cc);
  assert.equal(hex(0x1f0c9e, 4), '20460421');
  assert.equal(branchAt(0x1f0ca2), 0x1f0830);
  assert.equal(branchAt(0x1f0a62), 0x1f0628);
});

test('P6-C08 P2: SaveLastDSaveInfo / LoadLastDSaveInfo / the GS+0x34258 record (THEATER bytes)', () => {
  assert.equal(hex(0x1a4226, 8), '44f25c25c0f20305');
  assert.equal(hex(0x1a4234, 2), '4251');
  assert.equal(hex(0x1a4236, 2), '51b1');
  assert.equal(hex(0x1a423a, 2), '51b2');
  assert.equal(branchAt(0x1a4242), 0x1efbcc);
  assert.equal(hex(0x1a4246, 8), '00280cbf03460123');
  assert.equal(hex(0x1a4250, 4), '44f26422');
  assert.equal(hex(0x1a4262, 4), '85f85832');
  assert.equal(hex(0x1a4266, 4), '85f86062');
  assert.equal(hex(0x1a426a, 4), '82e80300');
  assert.equal(hex(0x1a428a, 2), '4559');
  assert.equal(hex(0x1a428e, 2), '0d60');
  assert.equal(hex(0x1a4290, 4), '94f86012');
  assert.equal(hex(0x1a429e, 4), '94f85802');
  assert.equal(hex(0x1f064a, 4), 'b1f90a90');
  assert.equal(branchAt(0x1f0650), 0x1e5d8c);
  assert.equal(branchAt(0x1f065e), 0x1a3a84);
  assert.equal(hex(0x1f0664, 4), 'a0f10300');
  assert.equal(hex(0x1f0668, 4), 'd0f1000a');
  assert.equal(hex(0x1f066c, 4), '4aeb000a');
  assert.equal(hex(0x1f0672, 4), '07f803a0');
  assert.equal(branchAt(0x1f0678), 0x26ec30);
  assert.equal(branchAt(0x1f06a6), 0x1e5cd4);
  assert.equal(hex(0x1f06bc, 2), '0121');
  assert.equal(hex(0x1f06c0, 2), '5346');
  assert.equal(branchAt(0x1f06c2), 0x1a4224);
  assert.equal(hex(0x1f06e2, 2), 'bbb1');
  assert.equal(hex(0x1f0700, 2), '0021');
  assert.equal(hex(0x1f0704, 4), '4ff0ff32');
  assert.equal(hex(0x1f0708, 2), '0b46');
  assert.equal(branchAt(0x1f070a), 0x1a4224);
  assert.equal(branchAt(0x1f0722), 0x1e5d18);
  assert.equal(hex(0x1f0730, 4), '19f80390');
  assert.equal(branchAt(0x1f073e), 0x1e5d30);
  assert.equal(branchAt(0x1f0758), 0x1a151c);
  assert.equal(hex(0x1a151c, 8), 'c8298cbf00200120');
  assert.equal(hex(0x1f075e, 2), '98b9');
  assert.equal(branchAt(0x1f0782), 0x1a4224);
  assert.equal(hex(0x1f078c, 4), 'a9f1010e');
  assert.equal(hex(0x1f0792, 4), 'def10003');
  assert.equal(hex(0x1f0796, 4), '43eb0e03');
  assert.equal(hex(0x1f079e, 2), '0121');
  assert.equal(hex(0x1f07a2, 2), '5246');
  assert.equal(branchAt(0x1f07a4), 0x1a4224);
  assert.equal(hex(0x1f0b40, 4), 'd7f10107');
  assert.equal(hex(0x1f0b4e, 4), 'dfe808f0');
  assert.equal(hex(0x1f0b52, 8), '045f58514a433c35');
  assert.equal(0x1f0b52 + 2 * Tat(0x1f0b56, 1)[0], 0x1f0be6);
  assert.equal(hex(0x1f0bec, 2), '3b46');
  assert.equal(branchAt(0x1f0bee), 0x1f06d4);
  assert.equal(hex(0x1cf3ca, 2), '0521');
  assert.equal(branchAt(0x1cf3d6), 0x1f0d08);
  assert.equal(0x1f0d16 + 2 * Tat(0x1f0d20, 2).readUInt16LE(0), 0x1f0db6);
  assert.equal(hex(0x1f0db8, 2), '0421');
  assert.equal(branchAt(0x1f0dc0), 0x1f0adc);
});

test('P6-C08 P3: MainMenu::__Init shows Continue only on present; the start reads the live word (THEATER bytes)', () => {
  assert.equal(branchAt(0x1e33c2), 0x1a4274);
  assert.equal(hex(0x1e33c6, 2), '8346');
  assert.equal(hex(0x1e33ca, 4), '00f00b81');
  assert.equal(hex(0x1e35e4, 4), 'd4f83001');
  assert.equal(hex(0x1e35e8, 2), '5946');
  assert.equal(hex(0x1e33da, 4), '4ff47a72');
  assert.equal(branchAt(0x1e33f4), 0x1e25f4);
  assert.equal(hex(0x1e34e2, 4), 'c4f8dc12');
  assert.equal(hex(0x1e34e6, 2), '0121');
  assert.equal(hex(0x1e2842, 4), '4ff0ff31');
  assert.equal(hex(0x1e2854, 4), 'c4f8dc12');
  assert.equal(hex(0x1e2d44, 4), 'b3f90a30');
  assert.equal(branchAt(0x1e2d4e), 0x1c8e4c);
});

const clearAct0 = async (storage, { lock = false } = {}) => {
  const cb = await boot();
  const clr = createRoP6PlayLoop({ boot: cb, tables: cb.tables, surface: SURFACE, storage });
  if (lock) clr.setSaveLock(1);
  clr.loadDefOffset(0, false);
  assert.equal(clr.startEpisode({ epiNum: 0 }).refusal, null);
  clr.startBlock(30006);
  const r = drive(clr, { max: 6000 });
  assert.equal(r.status, 'done', 'the real act-close block 30006 plays out (op197 + op79)');
  return clr;
};

test('P6-C08 R1: REAL PLAY: clearing episode 0 deletes d_000 only; episode 1\'s file and the shared lanes survive; no Continue after a reload; episode 1 still continues', async () => {
  const { storage, loop } = await mintMap20();
  loop.startEpisode({ epiNum: 1 });
  loop.gameSwitch().setSwitchEvent(10007, 1);
  assert.equal(loop.saveManual({ netOk: true }).saved, true);
  const before = JSON.parse(storage.getItem(KEY));
  assert.deepEqual(Object.keys(before.dFiles).sort(), ['d_000', 'd_001']);
  const clr = await clearAct0(storage);
  assert.equal(clr.epiState(0), 3);
  const after = JSON.parse(storage.getItem(KEY));
  assert.deepEqual(Object.keys(after.dFiles), ['d_001']);
  assert.deepEqual(after.dFiles.d_001, before.dFiles.d_001);
  assert.deepEqual(readRoP6SaveContinueEpis(storage), [1], 'EpisodeMenu row 1 only, IsExistContinueFile @0x1dcdc6');
  assert.deepEqual([clr.lastChapterClear.epi, clr.lastChapterClear.dName, clr.lastChapterClear.removed], [0, 'd_000', true]);
  assert.equal(clr.continueSave(), null);
  const b2 = await boot(readRoP6Save(storage).gs);
  const l2 = hostLoop(b2, { storage });
  assert.equal(l2.continueSave(), null);
  const rec = l2.gameSwitch().getLastSaveEpiNumAndClear();
  assert.deepEqual([rec.present, rec.epi, rec.clear], [0, 0, 1], "LoadLastDSaveInfo @0x1f06d4: slot 4 = the clear's Save(0); IsExistContinueFile(0) false");
  const ld = l2.loadCheckpoint({ epi: 1 });
  assert.deepEqual([ld.loaded, ld.init, ld.dName], [true, false, 'd_001']);
  assert.equal(l2.gameSwitch().getSwitchEvent(10007), 1);
});

test('P6-C08 R2: under the +0x36 lock Save(0) is skipped, but DeleteDFile and the record clear still run; the lifecycle leg writes nothing back', async () => {
  const { storage } = await mintMap20();
  const before = JSON.parse(storage.getItem(KEY));
  const clr = await clearAct0(storage, { lock: true });
  assert.match(String(clr.lastSave.refusal), /^rop6-save-locked/);
  const after = JSON.parse(storage.getItem(KEY));
  assert.deepEqual(Object.keys(after.dFiles), []);
  assert.equal(after.a, before.a, 'no SaveAData under the lock @0x1f0c26-0x1f0c32');
  assert.deepEqual(after.epi, before.epi);
  assert.equal(clr.lastChapterClear.removed, false, 'the LAST (op79) clear finds no file: under the lock no Save rewrote d_000 between op197 and op79, so the second DeleteDFile @0x198cae is a no-file no-op (the first removed it)');
  assert.equal(clr.lastChapterClear.skip, 'rop6-delete-d-no-file');
  assert.equal(clr.lastChapterClear.saved, false);
  assert.equal(clr.continueSave(), null);
  const lf = clr.lifecycleSave();
  assert.equal(lf.saved, false);
  assert.match(String(lf.skip), /^rop6-life-up-to-date/);
  assert.deepEqual(Object.keys(JSON.parse(storage.getItem(KEY)).dFiles), [], 'the pre-clear block snapshot never resurrects d_000');
});

test('P6-C08 R3: a landed op114 and a landed lifecycle write are slot-4 writes: the record and the hub line follow them', async () => {
  const { storage, loop } = await mintMap20();
  const rec0 = loop.gameSwitch().getLastSaveEpiNumAndClear();
  assert.deepEqual([rec0.present, rec0.epi], [1, 0], 'the band op114 = Save(0)');
  loop.startEpisode({ epiNum: 1 });
  loop.startBlock(2009);
  const lf = loop.lifecycleSave();
  assert.equal(lf.saved, true);
  const back = readRoP6Save(storage).gs;
  assert.deepEqual([back.lastDSave.epi, back.lastDSave.flag], [1, 0]);
  assert.deepEqual(loop.gameSwitch().getLastSaveEpiNumAndClear(), { present: 1, epi: 1, clear: 0, ts: back.lastDSave.timestamp });
  assert.equal(loop.continueSave().epi, 1);
  assert.equal(loop.continueSave().stamp, rop6ContinueStamp(back.lastDSave.timestamp));
});

test('P6-C08 R4: the hub Continue starts on the live [GS+0xa] (app.js source)', () => {
  assert.equal(hex(0x1e2d44, 4), 'b3f90a30', 'MainMenu Continue: ldrsh.w r3,[r3,#0xa] — the StartGame epi');
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const at = src.indexOf('const rop6HubContinue = (epi) => {');
  assert.ok(at > 0);
  const body = src.slice(at, src.indexOf('const rop6EnterEpisode', at));
  assert.match(body, /const live = play\.gameSwitch\(\)\.epiNum;/);
  assert.match(body, /play\.startEpisode\(\{ episode: live \}\)/);
  assert.doesNotMatch(body, /startEpisode\(\{ episode: epi \}\)/);
});
