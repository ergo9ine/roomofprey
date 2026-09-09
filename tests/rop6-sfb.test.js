/** [p6-SFB] Small-fixes bundle — unit proofs (record: .analysis/rop6/audit/SFB1-small-fixes.md).
 *
 *  Each test below FAILED on the int3 base (0c83de65) and passes with the fix:
 *   H-RB-3 the form fetch retries a fetch failure (online drop + next-use re-ask);
 *   H-RB-5 the DC transfer write legs guard a null storage handle [p6-INT4: + a memory session];
 *   H-RB-6 the op114 lock refusal cites THEATER Save, not the ORIGINAL blob's;
 *   INT2(a) the MG drain tolerates motion parks that clear on the next ticks;
 *   INT2(b) field residency is marked ON LANDING, never before the fetch;
 *   INT2(c) the mission-location feed completes (retrying index + ensure-on-open);
 *   DP the title raster falls back when getContext returns null.
 *  App.js is verified by shape (like tests/rop6-screens.test.js) where the code
 *  lives in the startRoP6 closure; browser lanes prove the behaviour live.
 *
 *  Suite by name: node --test tests/rop6-sfb.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { ROP6_SAVE_NS } from '../src/game/rop6/save.js';
import { ROP6_VM_SEAM_KINDS } from '../src/game/rop6/vm.js';
import { createRoP6SlmResolver } from '../src/render/rop6/field.js';
import { rop6MissionLocationForField } from '../src/ui/rop6/mission.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const NATIVE = path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const BOOT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop6', 'boot.js'), 'utf8');

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    clear: () => m.clear(),
  };
}

let bootP = null;
const boot = () => { bootP ??= createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE }); return bootP; };

/** Minimal ELF reader (the mustFix-2 shape in tests/rop6-robust.test.js): PT_LOAD
 *  map + .dynsym functions, for citing guest bytes without guessing. */
function readGuest(file) {
  const B = fs.readFileSync(path.join(NATIVE, file));
  assert.equal(B.subarray(0, 4).toString('latin1'), '\x7fELF', `${file} is an ELF`);
  const segs = [];
  for (let i = 0, po = B.readUInt32LE(0x1c); i < B.readUInt16LE(0x2c); i += 1) {
    const e = po + i * B.readUInt16LE(0x2a);
    if (B.readUInt32LE(e) === 1) segs.push({ o: B.readUInt32LE(e + 4), v: B.readUInt32LE(e + 8), m: B.readUInt32LE(e + 20) });
  }
  const off = (va) => {
    const s = segs.find((x) => x.v <= va && va < x.v + x.m);
    if (!s) throw new Error(`0x${va.toString(16)} is in no PT_LOAD`);
    return s.o + (va - s.v);
  };
  const funcs = [];
  const sh = [];
  for (let i = 0, so = B.readUInt32LE(0x20); i < B.readUInt16LE(0x30); i += 1) {
    const e = so + i * B.readUInt16LE(0x2e);
    sh.push({ t: B.readUInt32LE(e + 4), of: B.readUInt32LE(e + 16), sz: B.readUInt32LE(e + 20), link: B.readUInt32LE(e + 24) });
  }
  for (const s of sh.filter((x) => x.t === 11)) {
    const str = sh[s.link];
    for (let e = s.of; e < s.of + s.sz; e += 16) {
      const nm = B.readUInt32LE(e);
      const val = B.readUInt32LE(e + 4);
      if (!nm || !val || (B[e + 12] & 0xf) !== 2) continue;
      const p = str.of + nm;
      funcs.push({ name: B.subarray(p, B.indexOf(0, p)).toString('latin1'), val, addr: val & ~1, size: B.readUInt32LE(e + 8) });
    }
  }
  return {
    hw: (va) => B.readUInt16LE(off(va)),
    hex: (va, n) => B.subarray(off(va), off(va) + n).toString('hex'),
    sym: (name) => funcs.find((f) => f.name === name) ?? null,
    funcAt: (va) => funcs.filter((f) => f.addr <= va && va < f.addr + Math.max(2, f.size)).sort((x, y) => y.addr - x.addr)[0] ?? null,
  };
}

// ---------------------------------------------------------------------------
// H-RB-6 — the op114 lock refusal cites THEATER Save (was the ORIGINAL blob's)
// ---------------------------------------------------------------------------

test('H-RB-6: the op114 autosave lock refusal cites THEATER GameUtilSave::Save @0x1f0c20 (ldrb @0x1f0c26, locked return @0x1f0c32) — never the ORIGINAL blob address', async () => {
  const T = readGuest('libmyst2.theater.5579f076.arm32');
  const SAVE = '_ZN12GameUtilSave4SaveEaaa';
  assert.equal(T.sym(SAVE).val, 0x1f0c21, 'THEATER .dynsym: Save @0x1f0c20 (THUMB, +1)');
  assert.equal(T.hex(0x1f0c20, 4), '2de9f041', 'push.w @0x1f0c20');
  assert.equal(T.hex(0x1f0c26, 4), '90f83610', 'ldrb.w r1,[r0,#0x36] @0x1f0c26');
  assert.deepEqual([T.hw(0x1f0c32), T.hw(0x1f0c34)], [0xe8bd, 0x81f0], 'pop.w {r4-r8,pc} @0x1f0c32 (nonzero returns void)');
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(4040);
  loop.setSaveLock(1);
  const r = loop.autosave().refusal;
  assert.match(r, /^rop6-save-locked:\+0x36 /);
  const cited = [...r.matchAll(/@0x([0-9a-f]+)/g)].map((m) => Number.parseInt(m[1], 16));
  assert.deepEqual(cited, [0x1f0c20, 0x1f0c26, 0x1f0c32], `cites ${r}`);
  for (const va of cited) assert.equal(T.funcAt(va).name, SAVE, `0x${va.toString(16)} lies in THEATER Save`);
  assert.doesNotMatch(r, /0x19c8/, 'no ORIGINAL-blob address in the refusal');
  assert.match(r, /op114/, 'it names the op114 write it skips');
});

test('H-RB-6: the AS step-7 lock comment cites THEATER Save/InitNonSaveGameData (Save @0x1f0c26, clear @0x1a43fe)', () => {
  const T = readGuest('libmyst2.theater.5579f076.arm32');
  assert.equal(T.sym('_ZN10GameSwitch19InitNonSaveGameDataEb').val, 0x1a43dd, 'THEATER .dynsym: InitNonSaveGameData @0x1a43dc');
  assert.equal(T.hex(0x1a43fe, 4), '83f83650', 'strb.w r5,[r3,#0x36] @0x1a43fe (r5 = 0)');
  const hunk = BOOT_SRC.slice(BOOT_SRC.indexOf('[p6-AS step 7] H-CG1: the [GameUtilSave+0x36] lock byte'));
  const head = hunk.slice(0, 1200);
  assert.match(head, /THEATER Save @0x1f0c26-32/, 'the lock comment cites THEATER Save');
  assert.match(head, /@0x1a43fe/, 'the lock comment cites the THEATER clear site');
  assert.doesNotMatch(head, /0x19c83e/, 'no ORIGINAL Save address in the lock comment');
  assert.doesNotMatch(head, /@0x1535fa/, 'no ORIGINAL clear-site address in the lock comment');
});

// ---------------------------------------------------------------------------
// H-RB-5 — the DC transfer write legs guard a null storage handle
// ---------------------------------------------------------------------------

test('H-RB-5 [p6-INT4] INT4b(c): the DC files write + undo write legs throw rop6-transfer-no-host:storage on a null handle OR a memory session (never a raw TypeError)', () => {
  const filesWrite = APP.match(/write: \(rel, bytes\) => \{[^}]*ROP6_DC_FILES_PREFIX[^}]*\}/s);
  assert.ok(filesWrite, 'the DC files write leg exists');
  assert.match(filesWrite[0], /if \(!rop6DcStorage \|\| rop6DcMemory\(\)\) throw new Error\('rop6-transfer-no-host:storage'\);/, 'files write guards null + memory');
  const undoWrite = APP.match(/write: \(bytes\) => \{[^}]*ROP6_DC_UNDO_KEY[^}]*\}/s);
  assert.ok(undoWrite, 'the DC undo write leg exists');
  assert.match(undoWrite[0], /if \(!rop6DcStorage \|\| rop6DcMemory\(\)\) throw new Error\('rop6-transfer-no-host:storage'\);/, 'undo write guards null + memory');
});

// ---------------------------------------------------------------------------
// H-RB-3 — a form fetch that failed offline is asked again (online + next use)
// ---------------------------------------------------------------------------

test('H-RB-3: a FETCH-failed form refusal is marked (a parse refusal is not) and dropped on online, and the next use re-asks through the gate', () => {
  const fetchForm = APP.slice(APP.indexOf('const rop6FetchForm = (n) => {'), APP.indexOf('const rop6ToDesign = (p) => ({'));
  assert.ok(fetchForm.length > 200, 'rop6FetchForm found');
  assert.match(fetchForm, /rec\.st = 'refused'; rec\.why = refusalOf\(error\); rec\.fetchFailed = true;/, 'the fetch-failure leg marks fetchFailed');
  assert.doesNotMatch(fetchForm, /catch \(error\) \{ rec\.st = 'refused'; rec\.why = refusalOf\(error\); rec\.fetchFailed/, 'the parse leg stays a plain refusal');
  assert.match(fetchForm, /rop6Rb\.net\.may\(/, 'the next use re-asks once the gate allows the form key');
  const onlineHunk = APP.slice(APP.indexOf('rop6FormOnline'), APP.indexOf('rop6FormOnline') + 900);
  assert.match(onlineHunk, /window\.addEventListener\('online', rop6FormOnline\)/, 'an online listener is registered');
  assert.match(onlineHunk, /rop6FormBlobs\.delete\(n\)/, 'online drops the fetch-failed refusals so the prefetch refetches');
});

// ---------------------------------------------------------------------------
// INT2(b) — residency is marked ON LANDING, never before the fetch
// ---------------------------------------------------------------------------

test('INT2(b): rop6Resident.add runs only after a record landed and registered (a failed fetch is asked again)', () => {
  const lane = APP.slice(APP.indexOf('const rop6PreloadRecord = (m) => {'), APP.indexOf('const rop6PreloadFrontier = () => {'));
  assert.ok(lane.length > 200, 'rop6PreloadRecord found');
  const addAt = lane.indexOf('rop6Resident.add(m)');
  const thenAt = lane.indexOf('.then(');
  assert.ok(addAt > 0 && thenAt > 0 && addAt > thenAt, 'the mark sits in the landing leg, after the fetch');
  assert.match(lane, /if \(pr && !pr\.refusal\) \{[^}]*rop6Resident\.add\(m\)/, 'only a registered record is marked resident');
  assert.doesNotMatch(lane.slice(0, thenAt), /rop6Resident\.add/, 'nothing is marked before the fetch lands');
});

// ---------------------------------------------------------------------------
// INT2(c) — the mission-location feed completes (retrying index + ensure-on-open)
// ---------------------------------------------------------------------------

test('INT2(c): the slm resolver exposes its index bytes so the location feed shares the retrying lane', () => {
  const idx = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')));
  const res = createRoP6SlmResolver(idx);
  assert.ok(res.bytes instanceof Uint8Array, 'resolver.bytes is the 0.bin image');
  assert.equal(res.bytes.byteLength, idx.byteLength);
  assert.equal(res.bytes[0], idx[0]);
});

test('INT2(c): every shipped map DESC resolves through the resolver (453 non-empty; the feed inputs are complete)', () => {
  const idx = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin')));
  const res = createRoP6SlmResolver(idx);
  let nonEmpty = 0;
  let checked = 0;
  for (let id = 0; id <= 542; id += 1) {
    const f = res.fileOf(id);
    if (f.refusal) {
      assert.equal(id, 312, 'only map 312 has no record');
      continue;
    }
    const rec = new Uint8Array(fs.readFileSync(path.join(ASSETS6, f.path)));
    const text = rop6MissionLocationForField(rec, idx);
    assert.equal(typeof text, 'string', `map ${id} resolves to a string`);
    if (text) nonEmpty += 1;
    checked += 1;
  }
  assert.equal(checked, 542);
  assert.equal(nonEmpty, 453, '453 maps carry a DESC (RC3 F02 census)');
  assert.equal(rop6MissionLocationForField(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_5.bin'))), idx), '버려진 창고(2)');
});

test('INT2(c): the CE feed takes the index from the retrying resolver lane and ensures the current field on every feed', () => {
  const feed = APP.slice(APP.indexOf('[p6-CE] the mission location feed (H-CE10)'), APP.indexOf('[p6-AO] cSlm residency helpers'));
  assert.ok(feed.length > 500, 'the CE feed block found');
  assert.match(feed, /rop6SlmResolverAsk\(\)/, 'the index is ensured through the retrying resolver lane');
  assert.match(feed, /\.bytes\b/, 'the shared index bytes feed the resolver');
  assert.match(feed, /rop6SlmRecord\(m\)/, 'the current field record is ensured when the feed runs');
  const rsAt = APP.indexOf('rop6RsPending = { tail, via };');
  assert.ok(rsAt > 0, 'the RS pending lane exists');
  const rsLand = APP.slice(rsAt, rsAt + 1500);
  assert.match(rsLand, /rop6CeFieldBytes\.set\(tail\.id/, 'the RS-landed record feeds the location bytes');
});

// ---------------------------------------------------------------------------
// INT2(a) — the MG drain tolerates motion parks that clear on the next ticks
// ---------------------------------------------------------------------------

test('INT2(a): the MG drain classifies waits — motion parks wait, verdicts still throw', async () => {
  const mg = await import('./headless/rop6-mg-cases.mjs');
  assert.equal(typeof mg.rop6MgDrainStep, 'function', 'the drain decision is an exported pure function');
  assert.deepEqual([...mg.ROP6_MG_DRAIN_MOTION].sort(), [...ROP6_VM_SEAM_KINDS.motion].sort(), 'the tolerated set IS the loop motion set (vm.js)');
  assert.equal(mg.rop6MgDrainStep(['minigame']), 'minigame');
  assert.equal(mg.rop6MgDrainStep(['choice']), 'choice');
  assert.equal(mg.rop6MgDrainStep(['text']), 'text');
  assert.equal(mg.rop6MgDrainStep([]), 'empty');
  for (const k of ['camera', 'fieldzoom', 'field', 'camera2', 'flashlightcam', 'delay', 'talk', 'mono']) {
    assert.equal(mg.rop6MgDrainStep([k]), 'motion-wait', `${k} waits for the next ticks`);
  }
  assert.equal(mg.rop6MgDrainStep(['camera', 'fieldzoom']), 'motion-wait', 'a motion mix waits');
  assert.equal(mg.rop6MgDrainStep(['text', 'camera']), 'text', 'text still wins over motion');
  assert.equal(mg.rop6MgDrainStep(['qte']), 'unexpected', 'a verdict park still throws');
  assert.equal(mg.rop6MgDrainStep(['nope']), 'unexpected', 'an unknown wait still throws');
});

// ---------------------------------------------------------------------------
// DP — the title raster falls back when getContext returns null
// ---------------------------------------------------------------------------

test('DP: paintTitle falls back to a direct paint when the raster canvas gets no 2d context', () => {
  const paint = APP.slice(APP.indexOf('const paintTitle = () => {'), APP.indexOf('const paintPlayScene = () => {'));
  assert.ok(paint.length > 300, 'paintTitle found');
  assert.match(paint, /const c2 = cv\.getContext\('2d'\);/, 'the raster context is read');
  assert.match(paint, /if \(!c2\)/, 'a null raster context is tested (never dereferenced)');
  assert.match(paint, /titleHosts\.painters\.paint\(ctx2d, list\)/, 'the fallback paints the static list direct');
  assert.match(paint, /return \w+/, 'the fallback still returns the painter result for rop6Paint');
  void ROP6_SAVE_NS;
});
