/** [p6-TLC] Continue and saves around talent interrogations (record
 *  `.analysis/rop6/audit/TLC1-talent-continue.md`).
 *
 *  THE BYTES (THEATER libmyst2.theater.5579f076.arm32):
 *  - op116 = Save(save,2,-1,-1) (`mov r2,#-1` @0x19b990, `movs r1,#2`
 *    @0x19b994, `bl Save` @0x19b99c); Save case 2 (@0x1f0cb0) =
 *    SaveAData(3)+SaveAData(6) ONLY — no D write. No in-interrogation SCRIPT
 *    save touches the D file (census: zero op114/115/117/118 in any talent-op
 *    block); a device Continue after one resumes the last op114's D.
 *  - The device suspend lane saves nothing (HandleAppSuspend @0x149398 calls
 *    NotifySuspend @0x18faec with no Save bl; IngameMain::NotifySuspend
 *    @0x1c7728 only sets [+0x17] and pauses IngameEvent).
 *  - Band 243000 is a dead stub (AND[] -> always 243003 fade/End; taps are
 *    camera moves only) and no device D-save ever holds Map+8=243 (no op114
 *    after the 267005@6/267013@58 op73(243,267014); in-session op116s are
 *    A-only). The port must not invent a 243 leg (TLC-F1/F2).
 *
 *  Every walk here is REAL play: the loop's player verbs answer text /
 *  choice / popups and the talent presses; no verdict is resolved by the
 *  harness (trap #4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { createRoP6SlmResolver } from '../src/render/rop6/field.js';
import {
  readRoP6Save,
  serializeRoP6Save,
  createRoP6GameSwitch,
  ROP6_SAVE_NS,
} from '../src/game/rop6/save.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
const field = (m) => {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
};
const boot = (gs = null) => createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE, ...(gs ? { gameSwitch: gs } : {}) });

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

function hostLoop(b, opts = {}) {
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, ...opts });
  for (const m of opts.preload ?? []) loop.preloadFieldBytes(field(m), m);
  const lf = loop.loadFieldBytes(field(1), 1);
  assert.ok(!lf.refusal && lf.fieldNo === 1, `field 1 shows up front (${JSON.stringify(lf)})`);
  return loop;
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

/** Press TRUE at every open question (a failing walk reaches a bad end). */
function driveTalent(loop, { max = 60000, until = null } = {}) {
  let cur = null;
  let presses = 0;
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { pressed: false };
    }
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      assert.equal(loop.talentPress(0).status, 'pressed');
      cur.pressed = true;
      presses += 1;
    }
    if (until && until(r, presses)) break;
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return { r, presses };
}

const KEY_WRONG_8 = { 361: 0, 371: 0, 381: 0, 391: 0, 394: 0, 397: 1 }; // TL1 §4: the wrong path -> 8398 -> 8356

/** TL's map-8 wrong path (loadDefOffset(8000) + 8350), with an optional live
 *  Map+8 arm AFTER the scene starts (simulates the band-267 hop geometry). */
async function playMap8Wrong({ storage = null, arm = null, maxTicks = 6000 } = {}) {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true, storage });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8350).status, 'running');
  if (arm) {
    const ro = loop.continueSaved({ id: arm, sub: -1 }, { restoreOnly: true });
    assert.deepEqual({ restored: ro.restored, map: ro.map }, { restored: true, map: arm }, 'the arm restores live Map+8 (LoadDData @0x1f0398)');
  }
  let cur = null;
  const presses = [];
  let r = null;
  for (let i = 0; i < maxTicks; i += 1) {
    r = loop.tick();
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      const ans = KEY_WRONG_8[cur.T];
      if (ans !== undefined) { presses.push({ T: cur.T, ans }); loop.talentPress(ans); cur.pressed = true; }
    }
    if (loop.lastSave && loop.lastSave.saved) break;
    if (r.status === 'refused' || r.status === 'seam') break;
  }
  return { loop, presses, r };
}

test('tlc: REAL band-267 walk — 267005@1 op114 stores {267,-1}; the session op116 carries it, never the live {243,-1} (TLC-F1)', async () => {
  const storage = memStorage();
  const loop = hostLoop(await boot(), { storage, talentUi: true, preload: [267, 243] });
  const ro = loop.continueSaved({ id: 267, sub: -1 }, { restoreOnly: true });
  assert.equal(ro.restored, true, 'live Map+8 = 267 (the pre-session arm)');
  assert.equal(loop.startBlock(267005).status, 'running');
  const { r, presses } = driveTalent(loop, { until: () => !!(loop.lastSave && loop.lastSave.saved && loop.lastSave.block !== 267005) });
  assert.ok(loop.lastSave && loop.lastSave.saved, `an op116 landed in-session (${JSON.stringify(loop.lastSave)})`);
  assert.ok(loop.lastSave.block >= 267351 && loop.lastSave.block <= 267463, `...inside the session (block ${loop.lastSave.block})`);
  assert.deepEqual(loop.lastSave.map, { id: 267, sub: -1 }, 'the op116 carried the STORED leg (F1), not the live Map+8 = 243');
  assert.deepEqual(readRoP6Save(storage).map, { id: 267, sub: -1 }, 'the envelope on disk carries [267,-1]');
  assert.ok(presses >= 1, `the walk pressed (${presses})`);
  assert.equal(loop.gameSwitch().getSwitchEvent(1036), 1, '267014@3 set 1036 in the live store (RS-F5-flag instance: the port envelope carries it though no device D could — pinned, save lane owns the flag half)');
  assert.notEqual(r.status, 'refused', 'no named stop on the walk');
});

test('tlc: simulated hop on band 8 — live Map+8 = 243 mid-session, the 8356 op116 still carries the stored {8,-1} (TLC-F1)', async () => {
  const storage = memStorage();
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 8, sub: -1 } })));
  const { loop, presses } = await playMap8Wrong({ storage, arm: 243 });
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the bad end autosaved');
  assert.deepEqual(loop.mapTail(), { id: 243, sub: -1 }, 'live Map+8 stayed 243 through the session (no ChangeMap inside)');
  assert.deepEqual(loop.lastSave.map, { id: 8, sub: -1 }, 'the op116 carried the STORED leg, not the live one');
  assert.deepEqual(readRoP6Save(storage).map, { id: 8, sub: -1 }, 'the envelope on disk carries [8,-1]');
  assert.ok(presses.length >= 6, `the wrong path pressed six times (${presses.length})`);
});

test('tlc: op114 keeps the live rule — an armed Map+8 wins over the stored leg', async () => {
  const storage = memStorage();
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 267, sub: -1 } })));
  const loop = hostLoop(await boot(), { storage });
  loop.continueSaved({ id: 8, sub: -1 }, { restoreOnly: true });
  assert.equal(loop.startBlock(267005).status, 'running');
  drive(loop, { until: () => !!(loop.lastSave && loop.lastSave.saved) });
  assert.ok(loop.lastSave && loop.lastSave.saved, '267005@1 op114 landed');
  assert.deepEqual(loop.lastSave.map, { id: 8, sub: -1 }, 'op114 (D case 0 @0x1f0c82) writes the LIVE Map+8');
});

test('tlc: op116 with no stored leg writes NO leg — never invents one (the legacy lane and TL’s stop survive)', async () => {
  const { loop } = await playMap8Wrong({ storage: memStorage(), arm: 8 });
  assert.ok(loop.lastSave && loop.lastSave.saved, 'the bad end autosaved');
  assert.equal(loop.lastSave.map, null, 'no Map leg on a Map-less op116 (lastMap = 8 armed but ignored)');
  const pos = loop.readPosition();
  // [P6-C01] the pre-C01 build wrote the fired leg's position here; an
  // op116 is Save(2) @0x19b994-0x19b99c (A{3,6} only), which writes no D
  // span — position included — so a Map-less first save carries none.
  assert.equal(pos.block, null, 'no position is written by an A-only op116 (Save(2) writes no D span)');
});

test('tlc: lifecycleSave skips BY NAME while a talent form lives, and proceeds once it dies (TLC-F2)', async () => {
  const storage = memStorage();
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true, storage });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8351).status, 'running');
  drive(loop, { max: 2000, until: () => loop.talentView().alive });
  assert.equal(loop.talentView().alive, true, 'the form is live (op142 ran)');
  const s1 = loop.lifecycleSave();
  assert.equal(s1.saved, false);
  assert.match(s1.skip, /^rop6-life-talent-live /, `named skip (${s1.skip})`);
  assert.equal(storage.getItem(`${ROP6_SAVE_NS}save`), null, 'nothing was written (the device suspend lane saves nothing)');
  assert.equal(loop.startBlock(8354).status, 'running');
  drive(loop, { max: 2000, until: () => !loop.talentView().alive });
  assert.equal(loop.talentView().alive, false, 'op153 SetDead killed the form');
  const s2 = loop.lifecycleSave();
  assert.equal(s2.saved, true, `the write proceeds once the form is dead (${JSON.stringify(s2)})`);
});

test('tlc: Continue of an in-session save WITH Map {8,-1} fires band 8000 — never position 8398, never the named stop', async () => {
  const st1 = memStorage();
  const { loop: wrong } = await playMap8Wrong({ storage: st1 });
  assert.ok(wrong.lastSave && wrong.lastSave.saved, 'the bad end autosaved');
  assert.equal(wrong.readPosition().block, null, 'no position: the bad-end op116 is A-only (Save(2) @0x19b99c writes no D span) [P6-C01]');
  // The RS-era envelope: the same flag store + position blob a map-8 op114's
  // Map leg rode with (F1: the op116 carried it instead of inventing one).
  const s1 = readRoP6Save(st1);
  assert.equal(s1.map, null, 'the fresh op116 wrote no leg (test 4 shape)');
  const st2 = memStorage();
  st2.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(s1.gs, s1.vm, 1, { map: { id: 8, sub: -1 } })));
  const saved = readRoP6Save(st2);
  assert.deepEqual(saved.map, { id: 8, sub: -1 }, 'the re-minted envelope carries [8,-1]');
  // A reload: a NEW boot + loop over the restored store, map 8 resident.
  const loop2 = hostLoop(await boot(saved.gs), { storage: st2, talentUi: true, preload: [8] });
  const c = loop2.continueSaved(saved.map);
  assert.equal(c.refusal, undefined, `the continue fires (${JSON.stringify(c)})`);
  assert.deepEqual({ fired: c.fired, via: c.via, fieldNo: c.fieldNo, band: c.band },
    { fired: 8000, via: 'map-first-band', fieldNo: 8, band: 8000 },
    'the device re-shows map 8 and fires ITS band — the saved position 8398 is not in the D file');
  const r = drive(loop2, { until: () => !!(loop2.lastSave && loop2.lastSave.saved) });
  assert.notEqual(r.status, 'refused', `no named stop on the replay (${JSON.stringify(r.refusal)})`);
  assert.deepEqual(loop2.lastSave.map, { id: 8, sub: -1 }, '8002@55 op114 re-saved the restored leg');
  const path6 = loop2.crossState().path.join('>');
  assert.ok(!path6.includes('8398'), `position 8398 never ran (${path6.slice(0, 200)})`);
});

test('tlc: band-267 Continue fires 267000 and replays INTO the session (267005 -> 267014 -> 267351 -> Q1); the case-B branch delta is RS-F5-flag, pinned and named', async () => {
  const storage = memStorage();
  const loop = hostLoop(await boot(), { storage, talentUi: true, preload: [267, 243] });
  loop.continueSaved({ id: 267, sub: -1 }, { restoreOnly: true });
  assert.equal(loop.startBlock(267005).status, 'running');
  driveTalent(loop, { until: () => !!(loop.lastSave && loop.lastSave.saved && loop.lastSave.block !== 267005) });
  const saved = readRoP6Save(storage);
  assert.deepEqual(saved.map, { id: 267, sub: -1 }, 'the session op116 carried {267,-1} (F1)');
  // [P6-C01] the op116 (Save(2), A-only) no longer leaks the live flag
  // 1036 into the D payload: the stored D keeps its checkpoint value 0,
  // exactly the device D the comment below describes. The 267005 replay
  // is then the device's 1036=1 path, so model that D explicitly (a
  // prior pass + op114 is what sets it on device).
  assert.equal(saved.gs.getSwitchEvent(1036), 0, 'flag 1036 stays out of the D payload after an A-only op116 (Save(2) @0x1f0cb0)');
  saved.gs.setSwitchEvent(1036, 1);
  const loop2 = hostLoop(await boot(saved.gs), { storage, talentUi: true, preload: [267, 243] });
  const c = loop2.continueSaved(saved.map);
  assert.deepEqual({ fired: c.fired, via: c.via, fieldNo: c.fieldNo, band: c.band },
    { fired: 267000, via: 'map-first-band', fieldNo: 267, band: 267000 },
    'the device re-shows map 267 and fires ITS band — never map 243’s dead stub');
  // 267000: IF var1 (1036) -> 267005; ELIF var0 (1945) -> 267003 (stub);
  // else -> 267002 (fresh intro). The replay store above carries 1036 = 1
  // (the device D a prior pass + op114 writes), so the port takes
  // 267005 -> 267014 -> 267351 -> Q1 267360. A device D
  // with 1036 = 0 (never tapped map-0’s scr81, first 267014 pass, fail path)
  // takes 267002/267003 instead and reaches the session via Talk -> 267013 —
  // same destination, different path (RS-F5-flag, save lane owns the flag
  // half, TLC1 §2). 1036 = 1 on the device (1081 tapped or a prior pass +
  // op114) takes 267005 too — identical.
  const r = drive(loop2, { max: 30000, until: () => { const v = loop2.talentView(); return loop2.block === 267360 && v && v.select && v.select.phase === 'open'; } });
  assert.notEqual(r.status, 'refused', `no named stop on the replay (${JSON.stringify(r.refusal)})`);
  assert.equal(loop2.block, 267360, `the replay reached Q1 (${loop2.crossState().path.slice(0, 6).join('>')})`);
  assert.equal(loop2.talentView().alive, true, 'the interrogation re-opened with a live form (title card played, stages reset)');
  assert.equal(loop2.talentView().select.phase, 'open', 'question 1 is open for the player');
  assert.ok(!loop2.crossState().path.join('>').includes('243000'), 'band 243000 never fired');
});
