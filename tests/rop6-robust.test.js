/** [p6-RB] A LONG PHONE SESSION MUST NOT DIE — unit proofs for the PH1
 *  phone-reality risks this track fixes (record:
 *  .analysis/rop6/audit/RB1-robustness.md; risk ids from PH1-phone-reality.md):
 *   PH-01 the cross budget counts only UNATTENDED fires (a real self-loop still
 *         stops BY NAME; a long honest session never does; the verifier's
 *         per-scene `chases` keeps its meaning);
 *   PH-14 lifecycleSave writes the block-START store, only when newer, never
 *         over a foreign save; the lifecycle edges pause/resume the media;
 *         its lock refusal cites THEATER Save @0x1f0c20 (verify:RB mustFix 2);
 *   PH-06 the safe storage (denied / null / quota / throwing reads);
 *   PH-10 the per-key fetch backoff (+ online reset); the connection notice
 *         never sticks on a one-shot failure (verify:RB mustFix 1);
 *   PH-11 the frame-fault recorder;
 *   PH-09 the capped audio call log with O(1) totals.
 *  Real shipped bytes wherever a loop runs (blocks 1013 = op1,op72,op2 and
 *  4040 = the map-4 item pickup, both from script000).
 *
 *  BY NAME ONLY: node --test tests/rop6-robust.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP6Boot,
  createRoP6PlayLoop,
  ROP6_PLAY_CROSS_BUDGET,
  ROP6_PLAY_PLAYER_VERBS,
} from '../src/game/rop6/boot.js';
import { readRoP6Save, serializeRoP6Save, ROP6_SAVE_NS, rop6SaveSlotView } from '../src/game/rop6/save.js';
import { createRoP6AudioController } from '../src/game/rop6/audio.js';
import {
  createRoP6SafeStorage,
  createRoP6FetchGate,
  createRoP6FrameFaults,
  createRoP6GuestStop,
  createRoP6Lifecycle,
  createRoP6RobustHost,
  pauseRoP6Media,
  resumeRoP6Media,
  paintRoP6Notice,
  paintRoP6Refusal,
  rop6HttpError,
  rop6IsQuotaError,
  RoP6BackoffError,
  ROP6_RB_BACKOFF,
  ROP6_RB_NOTICE_ORDER,
  ROP6_RB_NOTICE_TEXT,
} from '../src/game/rop6/robust.js';
import { createRoP6Stepper } from '../src/game/rop6/stepper.js'; // [p6-INT2] the TK guest clock rides the RB lifecycle edges
import { createRoP6Transfer } from '../src/ui/rop6/transfer.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS6 = path.join(HERE, '..', 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const SAVE_KEY = `${ROP6_SAVE_NS}save`;

let bootP = null;
const boot = () => { bootP ??= createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE }); return bootP; };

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

/** Block 1013 (script000: op1 marker, op72 ChangeMap, op2 end) with its OWN id
 *  armed as the band: every scene end owes a ShowField fire of the band
 *  (RunMapFirstScript @0x177a28 slot -1 -> the offset as the absolute id), and
 *  with no record loaded the loop fires 1013 again — a real self-referencing
 *  chain with NO player verb anywhere. */
async function selfLoop(extra = {}) {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage(), ...extra });
  loop.loadDefOffset(1013, false);
  const st = loop.startBlock(1013);
  assert.equal(st.status, 'running', 'block 1013 ships and starts');
  return loop;
}

// ---------------------------------------------------------------------------
// PH-01 — the cross budget
// ---------------------------------------------------------------------------

test('PH-01: a real unattended self-loop (block 1013 re-fired by its own band) still stops BY NAME after 401 consecutive fires, and holds', async () => {
  const loop = await selfLoop();
  let r = null;
  let frames = 0;
  for (; frames < 5000; frames += 1) {
    r = loop.tick();
    if (r.status === 'refused') break;
  }
  assert.equal(r.status, 'refused', `the self-loop stopped (frames=${frames})`);
  assert.equal(r.refusal.name, 'rop6-play-cross-budget', 'stopped BY NAME (the verifier classifies it as cross-budget)');
  assert.match(r.refusal.why, /401 consecutive cross chases with no player verb/);
  const cs = loop.crossState();
  assert.equal(cs.unattended, ROP6_PLAY_CROSS_BUDGET + 1, 'exactly budget+1 unattended fires');
  assert.equal(cs.crosses, ROP6_PLAY_CROSS_BUDGET + 1);
  assert.deepEqual(cs.path.slice(-2), ['show-field:1013', 'show-field:1013'], 'the chain IS the ShowField self-fire');
  // It holds: more ticks fire nothing and stay refused (never spins).
  for (let i = 0; i < 60; i += 1) assert.equal(loop.tick().refusal?.name, 'rop6-play-cross-budget');
  assert.equal(loop.crossState().crosses, ROP6_PLAY_CROSS_BUDGET + 1, 'no fire while stopped');
  // A player verb ends the chain; the band spins on for another 401 and stops again.
  loop.qteTouch('press', 0, 0); // no QTE armed: a byte-faithful no-op — but the player touched the screen
  assert.equal(loop.crossState().unattended, 0, 'the verb reset the unattended count');
  let again = null;
  for (let i = 0; i < 5000; i += 1) {
    again = loop.tick();
    if (again.status === 'refused') break;
  }
  assert.equal(again.refusal?.name, 'rop6-play-cross-budget', 'the same named stop, after a fresh 401');
  assert.equal(loop.crossState().crosses, 2 * (ROP6_PLAY_CROSS_BUDGET + 1));
});

test('PH-01: a long honest session never trips it — 1,500 fires in ONE scene run with a player touch every 50 frames keep ticking; the per-scene `chases` passes 400', async () => {
  const loop = await selfLoop();
  let maxUnattended = 0;
  for (let i = 1; i <= 1500; i += 1) {
    const r = loop.tick();
    assert.notEqual(r.status, 'refused', `frame ${i} was refused (${r.refusal?.name})`);
    maxUnattended = Math.max(maxUnattended, loop.crossState().unattended);
    if (i % 50 === 0) loop.qteTouch('press', 0, 0);
  }
  const cs = loop.crossState();
  assert.ok(cs.crosses >= 1400, `${cs.crosses} fires in one scene run (the old budget stopped at 401)`);
  assert.ok(cs.chases > ROP6_PLAY_CROSS_BUDGET, `chases=${cs.chases}: the OLD per-scene count would have stopped the live host`);
  assert.equal(cs.chases, cs.crosses, 'chases keeps its per-scene meaning (reset only by startBlock/startEpisode)');
  assert.ok(maxUnattended <= 50, `the budget's count never exceeded the verb spacing (${maxUnattended})`);
});

test('PH-01: every ROP6_PLAY_PLAYER_VERBS entry ends the unattended chain; tick/autosave/doSave/lifecycleSave/loadFieldBytes/crossState and the minigame frame pump do not', async () => {
  const ARGS = {
    advanceText: [], answerChoice: [0], closePopup: [], resolvePrintPopup: [], releaseSeamPark: ['costume'],
    setSkip: [0], changeAutoMode: [0], openBacklog: [], setStaffWord: [5], setStaff: [5], resolveMono: [],
    qteTouch: ['press', 0, 0], talentPress: [0], talentRetry: [], talentSwipe: [0, 120], minigameInput: ['digit', 1], // [p6-INT3] TL x RB: + talentSwipe (34 -> 35 verbs)
    fieldTap: [{ objectId: 1 }], fieldScreenTap: [10, 10], fieldPan: [0, 0], mapFirstScript: [], startEpisode: [{}],
    openIngameMenu: [4], closeIngameMenu: [],
    invenUse: [0, -1], invenPass: [0, -1, 0], invenMerge: [0, 1], invenMergePopClose: [], invenClose: [], setItemUseFlag: [1], useSpecificItem: [-1],
    saveManual: [{ netOk: false }], loadManual: [{ confirm: false }], saveOpt: [[1, 1, 0, 1, 50, 60, 100, 0, 0]], setHintReadByGetIdx: [0], netPopupChoice: [0],
  };
  assert.deepEqual(Object.keys(ARGS).sort(), [...ROP6_PLAY_PLAYER_VERBS].sort(), 'the table covers every listed verb');
  for (const name of ROP6_PLAY_PLAYER_VERBS) {
    const loop = await selfLoop();
    for (let i = 0; i < 6; i += 1) loop.tick();
    const before = loop.crossState().unattended;
    assert.ok(before >= 3, `${name}: the chain is live before the verb (${before})`);
    try { loop[name](...ARGS[name]); } catch { /* the reset happens before the verb runs */ }
    const after = loop.crossState().unattended;
    // A verb may fire one cross itself (mapFirstScript fires the band) — at most 1.
    assert.ok(after < before && after <= 1, `${name}: unattended ${before} -> ${after}`);
  }
  const loop = await selfLoop();
  for (let i = 0; i < 6; i += 1) loop.tick();
  const u = loop.crossState().unattended;
  loop.minigameInput('tick'); // the host's per-frame OnDraw pump
  loop.minigameInput(function snapshot() { return this; }); // the host's read-only snapshot
  loop.autosave({ auto: true });
  loop.doSave({ via: 'test' });
  loop.lifecycleSave({ via: 'test' });
  loop.loadFieldBytes(new Uint8Array(0), 1);
  loop.crossState();
  assert.equal(loop.crossState().unattended, u, 'none of the host/engine calls is a player verb');
  loop.tick();
  assert.ok(loop.crossState().unattended >= u, 'tick never resets it');
});

test('PH-01: startBlock/startEpisode keep their per-scene resets of `chases` (the route verifier reads it) and reset the unattended count', async () => {
  const loop = await selfLoop();
  for (let i = 0; i < 30; i += 1) loop.tick();
  assert.ok(loop.crossState().chases >= 20);
  loop.startEpisode({ epiNum: 0 }); // the CONTINUE lane (episode only): a menu entry resets the scene count
  assert.equal(loop.crossState().chases, 0, 'startEpisode naming an episode resets chases (unchanged behaviour)');
  assert.equal(loop.crossState().unattended, 0);
  for (let i = 0; i < 10; i += 1) loop.tick();
  loop.startBlock(1013);
  const cs = loop.crossState();
  assert.deepEqual([cs.chases, cs.unattended, cs.crosses, cs.path.length, cs.pathDropped], [0, 0, 0, 0, 0], 'startBlock starts everything fresh');
  assert.equal(ROP6_PLAY_CROSS_BUDGET, 400, 'the budget number is unchanged (rop6-vm pins route == loop budget)');
});

test('PH-01: crossLogCap keeps the newest cap..2cap path entries for the live host (pathDropped counts the rest); no cap = the full path the verifier indexes', async () => {
  const capped = await selfLoop({ crossLogCap: 16 });
  const full = await selfLoop();
  for (let i = 0; i < 150; i += 1) { capped.tick(); full.tick(); }
  const c = capped.crossState();
  const f = full.crossState();
  assert.equal(c.crosses, f.crosses, 'the cap changes nothing but the kept path');
  assert.ok(c.path.length >= 16 && c.path.length <= 32, `kept ${c.path.length}`);
  assert.equal(c.pathDropped + c.path.length, c.crosses, 'every fire is accounted for');
  assert.deepEqual(c.path, f.path.slice(-c.path.length), 'the kept entries are the newest, in order');
  assert.equal(f.path.length, f.crosses, 'uncapped: the full path');
  assert.equal(f.pathDropped, 0);
});

// ---------------------------------------------------------------------------
// PH-14 — the lifecycle save (block-start state)
// ---------------------------------------------------------------------------

const vmOf = (env) => JSON.parse(Buffer.from(rop6SaveSlotView(env).vm, 'base64').toString('utf8'));

test('PH-14: lifecycleSave writes the store AS IT STOOD WHEN THE BLOCK FIRED (block 4040, the map-4 item pickup, changes its store mid-block) — never the mid-block store', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(4040);
  const d0 = rop6SaveSlotView(serializeRoP6Save(loop.gameSwitch())).d; // the store at the block's start
  assert.equal(loop.itemState().slots.length, 0, 'nothing held when 4040 starts');
  // Play the block by taps to its item-pickup popup: the item is granted
  // mid-block, before the block's op114 (the network park after the popup).
  let parked = false;
  for (let i = 0; i < 3000 && !parked; i += 1) {
    const r = loop.tick();
    const w = r.waits || [];
    if (w.includes('itempop')) parked = true;
    else if (w.includes('text')) loop.advanceText();
  }
  assert.ok(parked, 'parked on 4040’s item popup');
  assert.equal(loop.block, 4040, 'still inside 4040');
  assert.equal(loop.crossState().crosses, 0, 'no fire since the block started');
  assert.equal(loop.lastSave, null, 'the block’s op114 has not run yet');
  assert.ok(loop.itemState().slots.length > 0, 'the item is held (a mid-block store)');
  const s = loop.lifecycleSave({ via: 'visibilitychange' });
  assert.equal(s.saved, true);
  assert.equal(s.block, 4040);
  assert.equal(s.via, 'visibilitychange');
  const env = rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY)));
  assert.equal(env.d, d0, 'the D payload is the block-START store');
  assert.equal(env.inv, undefined, 'no inventory carried: the pickup is NOT in the save (a reload re-runs 4040 and grants it once)');
  const pos = vmOf(env);
  assert.equal(pos.block, 4040);
  assert.equal(pos.via, 'lifecycle');
  // The reload path reads it like any autosave.
  const back = readRoP6Save(storage);
  assert.ok(back.gs, 'readRoP6Save installs it');
  assert.equal(back.inv ?? null, null, 'the restored inventory is the pre-pickup one');
  assert.equal(JSON.parse(new TextDecoder().decode(back.vm)).block, 4040);
  // Nothing newer since: the next hide is a no-op.
  assert.match(loop.lifecycleSave().skip, /^rop6-life-up-to-date/);
  // The block goes on: its own op114 lands (with the item) and outranks the snapshot.
  const lifeSave = loop.lastSave;
  loop.closePopup();
  for (let i = 0; i < 200 && loop.lastSave === lifeSave; i += 1) loop.tick();
  assert.notEqual(loop.lastSave, lifeSave, 'the op114 autosave landed');
  assert.equal(loop.lastSave.saved, true);
  assert.equal(loop.lastSave.block, 4040);
  assert.ok(rop6SaveSlotView(JSON.parse(storage.getItem(SAVE_KEY))).inv, 'the op114 save carries the item');
  assert.match(loop.lifecycleSave().skip, /^rop6-life-up-to-date/, 'an op114 inside the block wins over its start snapshot');
});

test('PH-14: an op114 that landed after the block started wins (up-to-date); a save another writer landed is never overwritten; lock and no-storage refuse by name', async () => {
  const b = await boot();
  // 2013's first command after its op1 marker is an op114.
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2013);
  for (let i = 0; i < 200 && !loop.lastSave; i += 1) loop.tick();
  assert.equal(loop.lastSave?.saved, true, 'the op114 autosave landed');
  const stored = storage.getItem(SAVE_KEY);
  assert.match(loop.lifecycleSave().skip, /^rop6-life-up-to-date/);
  assert.equal(storage.getItem(SAVE_KEY), stored, 'untouched');

  const s2 = memStorage();
  const l2 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: s2 });
  l2.startBlock(4040);
  for (let i = 0; i < 20; i += 1) l2.tick();
  s2.setItem(SAVE_KEY, 'written-by-an-import');
  assert.match(l2.lifecycleSave().skip, /^rop6-life-foreign-save/);
  assert.equal(s2.getItem(SAVE_KEY), 'written-by-an-import', 'the foreign save survives');

  const s3 = memStorage();
  const l3 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: s3 });
  assert.match(l3.lifecycleSave().skip, /^rop6-life-no-block/, 'nothing started yet');
  l3.startBlock(4040);
  l3.setSaveLock(1);
  assert.match(l3.lifecycleSave().refusal, /^rop6-save-locked/, 'the +0x36 lock suppresses it like every Save');
  l3.setSaveLock(0);
  assert.equal(l3.lifecycleSave().saved, true);

  const l4 = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: null });
  l4.startBlock(4040);
  assert.equal(l4.lifecycleSave().refusal, 'rop6-save-no-storage');
});

/** A minimal ELF32-LE guest reader (PT_LOAD map + .dynsym), for byte claims. */
function readGuest(file) {
  const B = fs.readFileSync(path.join(HERE, '..', '.analysis', 'rop6', 'native', 'assets', 'guest', file));
  const segs = [];
  for (let i = 0, ph = B.readUInt32LE(0x1c); i < B.readUInt16LE(0x2c); i += 1) {
    const e = ph + i * B.readUInt16LE(0x2a);
    if (B.readUInt32LE(e) === 1) segs.push({ o: B.readUInt32LE(e + 4), v: B.readUInt32LE(e + 8), m: B.readUInt32LE(e + 16) });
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
  for (const s of sh.filter((x) => x.t === 11)) { // SHT_DYNSYM
    const str = sh[s.link];
    for (let e = s.of; e < s.of + s.sz; e += 16) {
      const nm = B.readUInt32LE(e);
      const val = B.readUInt32LE(e + 4);
      if (!nm || !val || (B[e + 12] & 0xf) !== 2) continue; // functions only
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

test('PH-14 (verify:RB mustFix 2): the lifecycle lock refusal cites GameUtilSave::Save on the THEATER blob — @0x1f0c20 (ldrb [+0x36] @0x1f0c26, the locked return @0x1f0c32), re-read from the bytes; never the ORIGINAL blob\'s @0x19c83e', async () => {
  const T = readGuest('libmyst2.theater.5579f076.arm32');
  const O = readGuest('libmyst2.original.4a6c17d3.arm32');
  const SAVE = '_ZN12GameUtilSave4SaveEaaa'; // GameUtilSave::Save(signed char, signed char, signed char)
  assert.equal(T.sym(SAVE).val, 0x1f0c21, 'THEATER .dynsym: Save @0x1f0c20 (THUMB, +1)');
  assert.equal(O.sym(SAVE).val, 0x19c839, 'ORIGINAL .dynsym: Save @0x19c838 — the blob the old cite came from');
  // THEATER: push.w {r4-r8,lr} @0x1f0c20; ldrb.w r1,[r0,#0x36] @0x1f0c26;
  // cbz r1 -> @0x1f0c36 @0x1f0c30; pop.w {r4-r8,pc} @0x1f0c32 (the locked return).
  assert.equal(T.hex(0x1f0c20, 4), '2de9f041');
  const [l1, l2] = [T.hw(0x1f0c26), T.hw(0x1f0c28)];
  assert.deepEqual([l1 & 0xfff0, l1 & 0xf, l2 >> 12, l2 & 0xfff], [0xf890, 0, 1, 0x36], 'LDRB.W r1, [r0, #0x36] @0x1f0c26 (r0 = the GameUtilSave this)');
  const cbz = T.hw(0x1f0c30);
  assert.equal(cbz & 0xfd00, 0xb100, 'CBZ @0x1f0c30');
  assert.equal(cbz & 7, 1, 'tests r1 (the +0x36 byte)');
  assert.equal(0x1f0c30 + 4 + ((((cbz >> 9) & 1) << 6) | (((cbz >> 3) & 0x1f) << 1)), 0x1f0c36, 'zero -> @0x1f0c36 (the save body)');
  assert.deepEqual([T.hw(0x1f0c32), T.hw(0x1f0c34)], [0xe8bd, 0x81f0], 'POP.W {r4-r8,pc} @0x1f0c32: nonzero returns void (the lock)');
  // The OLD cite: @0x19c83e is that ldrb on the ORIGINAL blob only; on THEATER it is another function.
  assert.equal(O.hex(0x19c83e, 4), '90f83610');
  assert.equal(T.hex(0x1f0c26, 4), '90f83610');
  assert.notEqual(T.hex(0x19c83e, 4), '90f83610');
  assert.match(T.funcAt(0x19c83e).name, /^_ZN18GameEffectObj_BlurD[12]Ev$/, 'THEATER @0x19c83e = GameEffectObj_Blur::~GameEffectObj_Blur+0x2e (D1/D2 alias one body)');
  // The refusal string names exactly the THEATER addresses, each inside Save.
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(4040);
  loop.setSaveLock(1);
  const r = loop.lifecycleSave().refusal;
  assert.match(r, /^rop6-save-locked:\+0x36 /);
  const cited = [...r.matchAll(/@0x([0-9a-f]+)/g)].map((m) => Number.parseInt(m[1], 16));
  assert.deepEqual(cited, [0x1f0c20, 0x1f0c26, 0x1f0c32], `cites ${r}`);
  for (const va of cited) assert.equal(T.funcAt(va).name, SAVE, `0x${va.toString(16)} lies in THEATER Save`);
  assert.doesNotMatch(r, /0x19c8/, 'no ORIGINAL-blob address');
});

test('PH-14: createRoP6Lifecycle — one hide per stay in the background (visibilitychange / pagehide / freeze), one show on return (visible / pageshow / resume); stale sessions detach', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const seen = [];
  let current = true;
  const life = createRoP6Lifecycle({ doc, win, onHide: (v) => seen.push(`hide:${v}`), onShow: (v) => seen.push(`show:${v}`), isCurrent: () => current });
  win.dispatchEvent(new Event('pageshow')); // initial load: not hidden -> no show
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pagehide'));
  doc.dispatchEvent(new Event('freeze'));
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  doc.dispatchEvent(new Event('resume'));
  win.dispatchEvent(new Event('pagehide'));
  win.dispatchEvent(new Event('pageshow'));
  assert.deepEqual(seen, ['hide:visibilitychange', 'show:visibilitychange', 'hide:pagehide', 'show:pageshow']);
  assert.deepEqual(life.state(), { hidden: false, hides: 2, shows: 2 });
  current = false;
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(seen.length, 4, 'a stale session detaches instead of acting');
});

test('PH-14: pause touches only the playing media and resume restarts exactly those', () => {
  const el = (paused) => ({ paused, plays: 0, pause() { this.paused = true; }, play() { this.paused = false; this.plays += 1; return Promise.resolve(); } });
  const a = el(false);
  const b = el(true);
  const c = el(false);
  const paused = pauseRoP6Media([a, b, c, null]);
  assert.deepEqual(paused, [a, c]);
  assert.deepEqual([a.paused, b.paused, c.paused], [true, true, true]);
  assert.equal(resumeRoP6Media(paused), 2);
  assert.deepEqual([a.paused, b.paused, c.paused], [false, true, false], 'the element that was not playing stays paused');
  assert.equal(b.plays, 0);
});

test('PH-14: the host bundle — hide runs play.lifecycleSave + pauses, show resumes; published on rop6Life', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const store = memStorage();
  Object.defineProperty(win, 'localStorage', { get: () => store });
  const canvas = { width: 390, height: 234, dataset: {} };
  const host = createRoP6RobustHost({ win, doc, canvas });
  const saves = [];
  const play = { lifecycleSave: (o) => { saves.push(o.via); return { saved: true, block: 4040 }; } };
  const media = [{ paused: false, pause() { this.paused = true; }, play() { this.paused = false; } }, { paused: true, pause() {}, play() { throw new Error('never resumed'); } }];
  host.attach({ getPlay: () => play, media: () => media });
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pagehide'));
  assert.deepEqual(saves, ['visibilitychange'], 'one save per hide');
  assert.equal(canvas.dataset.rop6Life, 'hidden:visibilitychange:saved:4040:paused1');
  assert.equal(media[0].paused, true);
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(canvas.dataset.rop6Life, 'visible:visibilitychange:resumed1');
  assert.equal(media[0].paused, false);
  const noPlay = createRoP6RobustHost({ win, doc, canvas: { width: 1, height: 1, dataset: {} } });
  noPlay.attach({ getPlay: () => null, media: () => [] });
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(noPlay.lifecycle().hides, 1);
});

test('PH-14: a block-start snapshot that throws never breaks the fire, and the lifecycle save NAMES it (never a silent skip, never an older block\'s state)', async () => {
  const b = await boot();
  const gs = b.gameSwitch;
  const keep = gs.epiStates;
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  let armed = true;
  // one-shot fault in the snapshot's serialisation (serializeRoP6Save reads gs.epiStates)
  Object.defineProperty(gs, 'epiStates', { configurable: true, enumerable: true, get() { if (armed) { armed = false; throw new Error('rb-snap-broken'); } return keep; } });
  let started;
  try {
    started = loop.startBlock(4040);
  } finally {
    Object.defineProperty(gs, 'epiStates', { configurable: true, enumerable: true, writable: true, value: keep });
  }
  assert.equal(armed, false, 'the snapshot met the fault');
  assert.equal(started.block, 4040, 'the block still fired');
  const r = loop.lifecycleSave();
  assert.equal(r.saved, false);
  assert.equal(r.refusal, 'rop6-life-snapshot-failed:rb-snap-broken', 'named, never rop6-life-no-block');
  assert.equal(storage.getItem(SAVE_KEY), null, 'nothing written');
  for (let i = 0; i < 5; i += 1) loop.tick();
  assert.notEqual(loop.status, 'refused', 'the loop runs on');
  loop.startBlock(4040); // the next fire snapshots normally again
  assert.equal(loop.lifecycleSave().saved, true);
});

test('PH-14: a resume the browser refuses (async rejection / synchronous throw) is reported, never swallowed — the host publishes rop6LifeRefused and warns; a throwing lifecycle save is published and logged', async () => {
  const seen = [];
  const rej = { id: 'rop6-snd-1:0', paused: true, play: () => Promise.reject(new DOMException('needs a gesture', 'NotAllowedError')) };
  const thr = { id: 'rop6-snd-2:0', paused: true, play: () => { throw new Error('sync-refused'); } };
  const ok = { id: 'rop6-bgm', paused: true, play() { this.paused = false; return Promise.resolve(); } };
  assert.equal(resumeRoP6Media([rej, thr, ok], (el, e) => seen.push(`${el.id}:${e.name}`)), 2, 'a synchronous throw is not counted as a resume');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(seen.sort(), ['rop6-snd-1:0:NotAllowedError', 'rop6-snd-2:0:Error']);

  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const warned = [];
  const logged = [];
  win.console = { warn: (m) => warned.push(m), error: (m) => logged.push(m) };
  const store = memStorage();
  Object.defineProperty(win, 'localStorage', { get: () => store });
  const canvas = { width: 390, height: 234, dataset: {} };
  const host = createRoP6RobustHost({ win, doc, canvas });
  const el = { id: 'rop6-snd-1:0', paused: false, pause() { this.paused = true; }, play: () => Promise.reject(new DOMException('needs a gesture', 'NotAllowedError')) };
  host.attach({ getPlay: () => ({ lifecycleSave: () => { throw new Error('rb-life-broken'); } }), media: () => [el] });
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(canvas.dataset.rop6Life, 'hidden:visibilitychange:error:rb-life-broken:paused1');
  assert.equal(canvas.dataset.rop6FrameErr, '1:lifecycle-save:rb-life-broken', 'the throwing save is published');
  assert.equal(logged.length, 1, 'and logged (console.error)');
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(canvas.dataset.rop6Life, 'visible:visibilitychange:resumed1');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(canvas.dataset.rop6LifeRefused, '1:rop6-snd-1:0:NotAllowedError');
  assert.equal(warned.length, 1);
  assert.match(warned[0], /refused \(NotAllowedError: needs a gesture\) — it stays paused$/);
  assert.equal(el.paused, true, 'the refused element stays paused, and the oracle says so');
});

// ---------------------------------------------------------------------------
// PH-06 — storage
// ---------------------------------------------------------------------------

test('PH-06: a throwing localStorage getter (SecurityError), a lazily-throwing store and a null store all give a NULL handle + storage-denied — never a throw', () => {
  const denied = createRoP6SafeStorage(() => { throw new DOMException('The operation is insecure.', 'SecurityError'); });
  assert.equal(denied.handle(), null);
  assert.equal(denied.notice(), 'storage-denied');
  assert.match(denied.describe(), /^denied:SecurityError:The operation is insecure\./);
  const lazy = createRoP6SafeStorage(() => ({ getItem() { throw new DOMException('no', 'SecurityError'); }, setItem() {} }));
  assert.equal(lazy.handle(), null, 'the probe read catches a store that throws on first use');
  const none = createRoP6SafeStorage(() => null);
  assert.equal(none.handle(), null);
  assert.equal(none.notice(), 'storage-denied');
  assert.equal(none.state().reason, 'storage-null');
});

test('PH-06 [p6-INT4] INT4b(b): a quota write fails the session OVER to a seeded memory store — the save LANDS there (saved:true, persistent:false, refusal storage-full), the notice says storage-full and never clears; the origin is never retried', async () => {
  const b = await boot();
  let full = true;
  const inner = memStorage();
  inner.setItem('roomofprey6.keep', 'old'); // a pre-existing key the failover must seed
  const store = {
    getItem: (k) => { if (k === 'poison') throw new Error('read-broken'); return inner.getItem(k); },
    setItem: (k, v) => { if (full) throw new DOMException('quota', 'QuotaExceededError'); inner.setItem(k, v); },
    removeItem: (k) => inner.removeItem(k),
    key: (i) => inner.key(i),
    get length() { return inner.length; },
  };
  const safe = createRoP6SafeStorage(() => store);
  const h = safe.handle();
  assert.ok(h, 'a working-but-full store is available');
  assert.equal(h.getItem('poison'), null, 'a throwing read is a missing key');
  assert.equal(safe.state().readFails, 1);
  assert.equal(safe.notice(), null, 'no notice before the first failure');
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: h });
  loop.startBlock(2013); // op114 is its first command
  for (let i = 0; i < 200 && !loop.lastSave; i += 1) loop.tick();
  assert.equal(loop.lastSave?.saved, true, 'the failing save LANDED (in memory — the player keeps playing)');
  assert.equal(loop.lastSave.persistent, false);
  assert.equal(loop.lastSave.refusal, 'storage-full');
  assert.equal(safe.notice(), 'storage-full');
  assert.match(safe.describe(), /^memory:storage-full:w\d+\/f\d+:write:QuotaExceededError\/r1$/);
  assert.ok(rop6IsQuotaError(new DOMException('q', 'QuotaExceededError')));
  assert.equal(h.getItem('roomofprey6.keep'), 'old', 'the memory copy was seeded from the readable store');
  assert.ok(h.getItem(SAVE_KEY), 'the save reads back through the handle');
  full = false; // the origin has room again — the session must NOT go back (nothing silent, nothing lost)
  assert.equal(loop.autosave({ auto: true }).saved, true);
  assert.equal(loop.lastSave.persistent, false);
  assert.equal(loop.lastSave.refusal, 'storage-full');
  assert.equal(safe.notice(), 'storage-full', 'a memory session stays loud (it still persists nothing)');
  assert.equal(inner.getItem(SAVE_KEY), null, 'no later write touched the origin store');
  assert.equal(h.length, 2, 'seed + save, both in memory');
  h.removeItem(SAVE_KEY);
  assert.equal(h.key(1), null);
});

test('PH-06 [p6-INT4] INT4b: only QUOTA fails over — a non-quota write error is still RECORDED + RE-THROWN (the save names rop6-save-write-failed, the notice says storage-failed, no memory session starts)', async () => {
  const b = await boot();
  const inner = memStorage();
  const store = {
    getItem: (k) => inner.getItem(k),
    setItem: () => { throw new DOMException('disk gone', 'InvalidStateError'); },
    removeItem: (k) => inner.removeItem(k),
    key: (i) => inner.key(i),
    get length() { return inner.length; },
  };
  const safe = createRoP6SafeStorage(() => store);
  const h = safe.handle();
  assert.ok(h);
  assert.throws(() => h.setItem('k', 'v'), /disk gone/);
  assert.equal(safe.notice(), 'storage-failed');
  assert.match(safe.describe(), /^failed:w0\/f1:write:InvalidStateError$/);
  assert.equal(safe.state().memoryRefusal, null, 'no failover on a non-quota error');
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: h });
  loop.startBlock(2013);
  assert.equal(loop.autosave({ auto: true }).saved, false);
  assert.match(loop.lastSave.refusal, /^rop6-save-write-failed:disk gone/);
  assert.equal(loop.lastSave.persistent, undefined, 'a refused save carries no persistence claim');
});

test('PH-06 [p6-INT4] INT4b(a): the boot-installed memory store (rop6Ph2Memory) is a WORKING session that stays LOUD — handle up, notice storage-denied, every save lands session-only (saved:true, persistent:false, refusal storage-denied)', async () => {
  const b = await boot();
  const mem = memStorage();
  mem.rop6Ph2Memory = true; // the marker PH2's installer sets on its in-memory store
  const safe = createRoP6SafeStorage(() => mem);
  const h = safe.handle();
  assert.ok(h, 'the memory session is available (the game boots and plays)');
  assert.equal(h.rop6MemoryRefusal, 'storage-denied');
  assert.equal(safe.notice(), 'storage-denied');
  assert.match(safe.describe(), /^memory:storage-denied:w0\/f0$/);
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: h });
  loop.startBlock(2013); // op114 is its first command
  for (let i = 0; i < 200 && !loop.lastSave; i += 1) loop.tick();
  assert.equal(loop.lastSave?.saved, true);
  assert.equal(loop.lastSave.persistent, false);
  assert.equal(loop.lastSave.refusal, 'storage-denied');
  const exp = loop.doSave({ via: 'test' });
  assert.equal(exp.saved, true);
  assert.equal(exp.persistent, false);
  assert.equal(exp.refusal, 'storage-denied');
  assert.equal(safe.notice(), 'storage-denied', 'landed writes never silence a memory session');
  assert.ok(mem.getItem(SAVE_KEY), 'the saves landed in the memory store');
  const fresh = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: h });
  fresh.startBlock(4040);
  const life = fresh.lifecycleSave();
  assert.equal(life.saved, true);
  assert.equal(life.persistent, false);
  assert.equal(life.refusal, 'storage-denied');
});

test('PH-06: a removal that fails is RECORDED and RE-THROWN (a removal never looks like it landed — the transfer legs see it as before) and published; key/length failures read as missing and count', () => {
  const m = new Map();
  const store = {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: () => { throw new DOMException('remove broken', 'InvalidStateError'); },
    clear: () => { throw new DOMException('clear broken', 'InvalidStateError'); },
    key: () => { throw new Error('key broken'); },
    get length() { throw new Error('length broken'); },
  };
  const safe = createRoP6SafeStorage(() => store);
  const h = safe.handle();
  assert.ok(h);
  assert.throws(() => h.removeItem('roomofprey6.pos'), /remove broken/);
  assert.throws(() => h.clear(), /clear broken/);
  assert.equal(h.key(0), null);
  assert.equal(h.length, 0);
  assert.equal(safe.state().removeFails, 2);
  assert.equal(safe.state().readFails, 2);
  assert.equal(safe.describe(), 'ok:w0/f0/r2/x2:clear:InvalidStateError', 'published on rop6Storage (the last removal failure)');
  h.setItem('k', 'v');
  assert.equal(safe.notice(), null, 'a removal failure is no save failure');
});

// ---------------------------------------------------------------------------
// PH-10 — the fetch gate
// ---------------------------------------------------------------------------

test('PH-10: 60 s of per-frame retries against a dead link make 7 requests (backoff 500 ms x 2^(n-1), cap 30 s) instead of 3,601; online reopens at once; a success clears', async () => {
  let t = 0;
  const gate = createRoP6FetchGate({ now: () => t });
  let requests = 0;
  const dead = async () => { requests += 1; throw new TypeError('Failed to fetch'); };
  let calls = 0;
  let blocked = 0;
  for (let f = 0; f <= 3600; f += 1) {
    t = f * (1000 / 60);
    calls += 1;
    try { await gate.run('blobs/sprite.png/1_81.bin', dead); } catch (e) { if (e instanceof RoP6BackoffError) blocked += 1; }
  }
  assert.equal(calls, 3601);
  assert.equal(requests, 7, 'requests at ~0, 0.5, 1.5, 3.5, 7.5, 15.5, 31.5 s (the 8th is due at 61.5 s)');
  assert.equal(blocked, calls - requests, 'every other frame answered WITHOUT a request');
  assert.deepEqual([1, 2, 3, 6, 7, 8, 20].map((n) => gate.delayOf(n)), [500, 1000, 2000, 16000, 30000, 30000, 30000]);
  assert.equal(ROP6_RB_BACKOFF.capMs, 30000);
  assert.equal(gate.notice(), 'offline');
  gate.reset(); // the `online` event
  await gate.run('blobs/sprite.png/1_81.bin', async () => new Uint8Array(1));
  assert.equal(requests, 7);
  assert.equal(gate.failing(), 0);
  assert.equal(gate.notice(), null);
  assert.match(gate.describe(), /^req8\/fail7\/blk3594\/open0$/);
});

test('PH-10: an HTTP error backs off as `http` (notice fetch-failed, not offline); the host bundle resets every key on the online event', async () => {
  const gate = createRoP6FetchGate({ now: () => 0 });
  await assert.rejects(gate.run('a', async () => { throw rop6HttpError(404, 'gone'); }), /gone/);
  assert.equal(gate.entry('a').kind, 'http');
  assert.equal(gate.notice(), 'fetch-failed');
  await assert.rejects(gate.run('a', async () => 1), RoP6BackoffError);
  const doc = new EventTarget();
  const win = new EventTarget();
  Object.defineProperty(win, 'localStorage', { get: () => memStorage() });
  const host = createRoP6RobustHost({ win, doc, canvas: { width: 10, height: 10, dataset: {} }, now: () => 0 });
  await assert.rejects(host.net.run('k', async () => { throw new TypeError('offline'); }));
  assert.equal(host.net.may('k'), false);
  win.dispatchEvent(new Event('online'));
  assert.equal(host.net.may('k'), true, 'online re-opens the key');
});

// verify:RB mustFix 1 — the connection notice must never stick. A ONE-SHOT
// site (rop6FetchForm app.js:25629 caches 'refused'; the boot prefetches
// :25415/:25447/:25452) asks for its key once: before the fix its failed
// entry was cleared only by a successful re-request that never comes, so
// 'offline' stayed painted for the session after the link returned.
const lostLink = async () => { throw new TypeError('Failed to fetch'); };

test('PH-10 (verify:RB mustFix 1): a ONE-SHOT fetch that failed while the link was down never pins the notice after the online event — reset() forgets every failed key; a key that fails again re-enters with a fresh backoff', async () => {
  let t = 0;
  const gate = createRoP6FetchGate({ now: () => t });
  await assert.rejects(gate.run('blobs/gameui.png/1_5.bin', lostLink), TypeError); // one-shot (the verifier's stuck key)
  await assert.rejects(gate.run('blobs/sprite.png/1_81.bin', lostLink), TypeError); // a per-frame site
  assert.equal(gate.notice(), 'offline');
  t = 2000;
  gate.reset(); // the `online` event
  assert.equal(gate.notice(), null, 'the one-shot key no longer pins the connection notice');
  assert.equal(gate.failing(), 0, 'every failed key is forgotten');
  assert.equal(gate.entry('blobs/gameui.png/1_5.bin'), null);
  assert.equal(gate.may('blobs/gameui.png/1_5.bin'), true, 'open: a later ask is a real request');
  assert.equal(await gate.run('blobs/sprite.png/1_81.bin', async () => 1), 1, 'the per-frame site asks again at once and recovers');
  assert.equal(gate.notice(), null);
  assert.equal(gate.describe(), 'req3/fail2/blk0/open0');
  await assert.rejects(gate.run('blobs/sprite.png/1_81.bin', lostLink), TypeError);
  assert.equal(gate.entry('blobs/sprite.png/1_81.bin').n, 1, 'a key that fails again after the reset starts a fresh backoff (500 ms)');
  assert.equal(gate.entry('blobs/sprite.png/1_81.bin').next, 2000 + 500);
  assert.equal(gate.notice(), 'offline', 'and raises the notice again');
});

test('PH-10 (verify:RB mustFix 1): with NO online event a failed key stops counting toward the notice once the host has not asked for it for cap + base (30.5 s) — a one-shot failure clears; a site that keeps asking keeps it up; a blocked ask and a retry in flight are asks', async () => {
  let t = 0;
  const now = () => t;
  // (1) a one-shot site: asked once at t=0, never again.
  const g1 = createRoP6FetchGate({ now });
  await assert.rejects(g1.run('blobs/gameui.png/1_5.bin', lostLink), TypeError);
  t = 30500;
  assert.equal(g1.notice(), 'offline', 'live through the window (cap + base after the last ask)');
  t = 30501;
  assert.equal(g1.notice(), null, 'idle after it: the one-shot failure no longer pins the notice');
  assert.equal(g1.failing(), 1, 'the key is still failed (nothing asked again) — not forgotten');
  assert.equal(g1.describe(), 'req1/fail1/blk0/open1/idle1', 'the oracle names the idle key');
  await assert.rejects(g1.run('blobs/gameui.png/1_5.bin', lostLink), TypeError); // asked again (due) and failed again
  assert.equal(g1.notice(), 'offline', 'a key asked again is live again');
  assert.equal(g1.describe(), 'req2/fail2/blk0/open1');
  assert.equal(g1.idleMs, ROP6_RB_BACKOFF.capMs + ROP6_RB_BACKOFF.baseMs, 'the window = the longest backoff + one base step');
  // (2) a per-frame site against a dead link: 120 s at 60 Hz, the notice on EVERY frame.
  const g2 = createRoP6FetchGate({ now });
  let down = 0;
  for (let f = 0; f <= 7200; f += 1) {
    t = f * (1000 / 60);
    try { await g2.run('blobs/sprite.png/1_81.bin', lostLink); } catch { /* backing off or failed: the site retries next frame */ }
    if (g2.notice() !== 'offline') down += 1;
  }
  assert.equal(down, 0, 'a site that keeps asking keeps the notice up on every frame');
  // (3) blocked asks are asks: failures at 0 / 0.5 / 1.5 / 3.5 / 7.5 / 15.5 s
  // (next = 31.5 s), then BLOCKED asks every 100 ms up to 20 s, then none.
  const g3 = createRoP6FetchGate({ now });
  let blocked = 0;
  for (t = 0; t <= 20000; t += 100) {
    try { await g3.run('k3', lostLink); } catch (e) { if (e instanceof RoP6BackoffError) blocked += 1; }
  }
  assert.equal(g3.entry('k3').n, 6);
  assert.equal(g3.entry('k3').next, 31500);
  assert.ok(blocked > 0);
  t = 20000 + 30500;
  assert.equal(g3.notice(), 'offline', 'the last BLOCKED ask (20 s) keeps it live — not the last failure (15.5 s)');
  t = 20000 + 30501;
  assert.equal(g3.notice(), null);
  // (4) a retry in flight is the host still asking: failed at 0, a retry
  // starts at 1 s and hangs until 45 s (a slow link), then fails.
  t = 0;
  const g4 = createRoP6FetchGate({ now });
  await assert.rejects(g4.run('k4', lostLink), TypeError);
  t = 1000;
  let failRetry = null;
  const retry = g4.run('k4', () => new Promise((_, rej) => { failRetry = rej; }));
  t = 40000;
  assert.equal(g4.notice(), 'offline', 'in flight 39 s after its ask: still live');
  t = 45000;
  failRetry(new TypeError('Failed to fetch'));
  await assert.rejects(retry, TypeError);
  assert.equal(g4.entry('k4').n, 2);
  t = 45000 + 30500;
  assert.equal(g4.notice(), 'offline', 'the failure is an ask: live for the window after it');
  t = 45000 + 30501;
  assert.equal(g4.notice(), null);
  // ... and a retry in flight that succeeds clears the key.
  t = 0;
  const g5 = createRoP6FetchGate({ now });
  await assert.rejects(g5.run('k5', lostLink), TypeError);
  t = 1000;
  let land = null;
  const ok = g5.run('k5', () => new Promise((res) => { land = res; }));
  t = 60000;
  assert.equal(g5.notice(), 'offline', 'in flight: live');
  land(7);
  assert.equal(await ok, 7);
  assert.equal(g5.notice(), null);
  assert.equal(g5.failing(), 0);
});

test('PH-10 (verify:RB mustFix 1): the host bundle clears rop6Notice after a one-shot failure — at once on the online event, and without one when the key goes idle; rop6Net names the idle key', async () => {
  let t = 0;
  const mk = () => {
    const doc = new EventTarget();
    const win = new EventTarget();
    Object.defineProperty(win, 'localStorage', { get: () => memStorage() });
    const canvas = { width: 390, height: 234, dataset: {} };
    return { win, canvas, host: createRoP6RobustHost({ win, doc, canvas, now: () => t }) };
  };
  const { ctx } = mockCtx();
  const a = mk();
  await assert.rejects(a.host.net.run('blobs/gameui.png/1_5.bin', lostLink), TypeError);
  assert.equal(a.host.paint(ctx), 'offline');
  assert.equal(a.canvas.dataset.rop6Notice, 'offline');
  t = 5000;
  a.win.dispatchEvent(new Event('online'));
  assert.equal(a.host.paint(ctx), null, 'the online event clears it at the next paint');
  assert.equal(a.canvas.dataset.rop6Notice, '');
  assert.equal(a.canvas.dataset.rop6Net, 'req1/fail1/blk0/open0');
  t = 0;
  const b = mk();
  await assert.rejects(b.host.net.run('blobs/gameui.png/1_5.bin', lostLink), TypeError);
  t = 30500;
  assert.equal(b.host.paint(ctx), 'offline');
  t = 30501;
  assert.equal(b.host.paint(ctx), null, 'no online event: idle after cap + base');
  assert.equal(b.canvas.dataset.rop6Notice, '');
  assert.equal(b.canvas.dataset.rop6Net, 'req1/fail1/blk0/open1/idle1');
});

// ---------------------------------------------------------------------------
// PH-11 — the frame-fault recorder
// ---------------------------------------------------------------------------

test('PH-11: a caught frame fault is counted, published and logged (first sighting + every 100th), and the recorder never throws', () => {
  const logs = [];
  const f = createRoP6FrameFaults({ log: (m) => logs.push(m), every: 100 });
  for (let i = 0; i < 250; i += 1) f.record(new Error('boom'), 'tick');
  assert.equal(logs.length, 3, 'first + 100th + 200th');
  assert.match(logs[0], /frame fault caught \(tick, x1\).*boom/);
  f.record(new Error('other'), 'paint');
  assert.equal(logs.length, 4, 'a new message logs at once');
  assert.equal(f.describe(), '251:paint:other');
  const quiet = createRoP6FrameFaults({ log: () => { throw new Error('console gone'); } });
  assert.equal(quiet.record('x'), 1, 'a throwing logger never escapes');
  const canvas = { width: 10, height: 10, dataset: {} };
  const doc = new EventTarget();
  const win = new EventTarget();
  Object.defineProperty(win, 'localStorage', { get: () => memStorage() });
  const host = createRoP6RobustHost({ win, doc, canvas, log: () => {} });
  host.frameFault(new TypeError("Cannot read properties of null (reading 'putImageData')"), 'paint');
  assert.equal(canvas.dataset.rop6FrameErr, "1:paint:Cannot read properties of null (reading 'putImageData')");
});

// [p6-INT2] re-pinned for the TK stepper (INT2 merge): TK turned the old rAF body into
// rop6TkTickBody (one guest tick) and the rAF callback into a presenter that runs 0..2
// granted ticks. RB's guard moved with the body; the outer callback now guards the
// stepper and each granted tick (H-RB-1) and re-arms unconditionally. Every property the
// pre-TK test pinned is pinned on the body it now lives in, and frame() is held to an
// allowlist (guarded calls + plain loop/counter lines), so the test is stricter, not looser.
test('PH-11/P6-C14: the production frame guards every stage, exits guest work at the first fault and keeps the host rAF chain armed', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'src', 'app.js'), 'utf8');
  const lines = src.split('\n');
  const indent = (l) => l.length - l.trimStart().length;
  const code = (a, b) => lines.slice(a, b).filter((l) => l.trim() && !l.trim().startsWith('//'));
  const GUARDED = /^try \{ .+ \} catch \(err\) \{ (?:rop6Rb\.frameFault|rop6GuestFault)\(err, '[a-z-]+'\); \}/; // [p6-HL] P6-C14: Pack-6 frame legs latch via rop6GuestFault (records + fatal stop)
  // (1) the guest-tick body
  const open = lines.findIndex((l) => l.includes('try { // [p6-RB] PH-11: the body is guarded'));
  assert.ok(open > 0, 'the tick-body guard is present');
  assert.equal(lines.filter((l) => l.includes('try { // [p6-RB] PH-11: the body is guarded')).length, 1, 'exactly one tick-body guard');
  assert.match(lines[open - 2], /^\s*const rop6TkTickBody = \(\) => \{$/, 'the guard is in the pack-6 guest-tick body (the old frame() body)');
  assert.match(lines[open - 1], /^\s*if \(!gate\.isCurrent\(token\)\) \{.*return false; \}$/, 'only the stale-session gate (which ends the loop on purpose) runs before the guard');
  const close = lines.findIndex((l, i) => i > open && l.includes('} catch (err) { rop6GuestFault(err, `frame:${mode}`); }')); // [p6-HL] P6-C14
  assert.ok(close > open, 'the guard closes with a published fault');
  const tail = lines.findIndex((l, i) => i > close && /^\s*return true;$/.test(l));
  assert.ok(tail > close, 'the tick body reports a live tick after the guard');
  assert.match(lines[tail + 1], /^\s*\};$/, '`return true` is the last statement of the tick body');
  assert.equal(indent(lines[open]), indent(lines[close]), 'the guard opens and closes at the body level');
  assert.equal(indent(lines[tail]), indent(lines[close]), '`return true` sits at the body level (inside no if/try)');
  const between = code(close + 1, tail);
  // Native onDrawFrame's catch-all returns immediately (@0x41f60..0x41f68).
  // The old assertion that both remaining painters ALWAYS run after the
  // guard was wrong. Pin both guards AND the exact stop boundaries instead.
  const STOP_RETURN = /^if \(rop6GuestStopped\(\)\) return true;$/;
  assert.equal(between.length, 4, 'exactly two guarded painters and two stop boundaries');
  for (const l of between) assert.ok(GUARDED.test(l.trim()) || STOP_RETURN.test(l.trim()), `guarded + published or stopped exit: ${l.trim().slice(0, 90)}`);
  assert.ok(STOP_RETURN.test(between[0].trim()) && between[1].includes('rop6Rb.paint(ctx2d)'), 'a body fault exits before notice paint');
  assert.ok(STOP_RETURN.test(between[2].trim()) && between[3].includes('rop6CouponPaintFrame()'), 'a notice fault exits before coupon paint');
  assert.ok(between.some((l) => l.includes('rop6CouponPaintFrame()')), 'the coupon/console paint call (EB) is one of them (H-RB-2)');
  assert.ok(between.some((l) => l.includes('rop6Rb.paint(ctx2d)')), 'the notice strip is one of them');
  // (2) the rAF callback: presents only; the stepper and each granted tick are guarded (H-RB-1)
  const fr = lines.findIndex((l, i) => i > tail && /^\s*const frame = \(ts\) => \{$/.test(l));
  assert.ok(fr > tail, 'the pack-6 rAF callback follows the tick body');
  assert.match(lines[fr + 1], /^\s*if \(!gate\.isCurrent\(token\)\) \{.*return; \}$/, 'only the stale-session gate runs before the guarded work');
  // [p6-HL] P6-C14: the stopped branch runs the host modal poll BEFORE any
  // guest work (device onDrawFrame exits @0x41e40-0x41e50 while failed/
  // maintenance holds) and then falls through to the ONE body-level re-arm
  // shared with the normal path, so frame() carries a single scheduling call
  // (the walk-6 RAF audit pins the app's top-level sites; no extra raw rAF).
  const frameEnd = lines.findIndex((l, i) => i > fr && /^\s*\};$/.test(l) && indent(l) === indent(lines[fr]));
  assert.ok(frameEnd > fr, 'frame() closes');
  const rearms = lines.map((l, i) => (i > fr && i < frameEnd && /^\s*raf = requestAnimationFrame\(frame\);$/.test(l) ? i : -1)).filter((i) => i > fr);
  assert.equal(rearms.length, 1, 'exactly one re-arm inside frame(): the P6-C14 stopped branch shares the final body-level scheduling call (the initial kick after frame() is outside)');
  const rearm = rearms[0];
  assert.match(lines[rearm + 1], /^\s*\};$/, 'the re-arm is the last statement of frame()');
  assert.equal(indent(lines[rearm]), indent(lines[fr + 1]), 'the re-arm sits at the body level (inside no if/try/loop)');
  const stopAt = lines.findIndex((l, i) => i > fr && /^\s*if \(rop6GuestStopped\(\)\) \{/.test(l));
  const owedAt = lines.findIndex((l, i) => i > fr && l.includes('rop6PumpOwedEntryFire()'));
  assert.ok(stopAt > fr && stopAt < owedAt && owedAt < rearm, 'the stopped branch precedes the owed-entry pump and the stepper, all before the shared re-arm');
  assert.match(lines[stopAt + 1].trim(), /^try \{ rop6DcPoll\(\); \} catch \(err\) \{ rop6Rb\.frameFault\(err, 'dc-poll'\); \}$/, 'the stopped branch only polls the DC host modal (never the guest tick)');
  assert.match(lines[stopAt + 2].trim(), /^\} else \{$/, 'every guest stage runs only in the else of the stopped branch');
  const body = code(fr + 2, rearm);
  const ALLOWED = [GUARDED, /^if \(rop6GuestStopped\(\)\) \{/, /^\} else \{$/, /^raf = requestAnimationFrame\(frame\);$/, /^return;$/, /^let due = 0;$/, /^for \(let i = 0; i < due && !rop6GuestStopped\(\); i \+= 1\) \{$/, /^if \(rop6GuestStopped\(\)\) break;$/, /^let live = true;$/, /^if \(!live\) return;$/, /^rop6TkRun \+= 1;$/, /^canvas\.dataset\.rop6Tick = `[^`]*`;$/, /^\}$/];
  for (const l of body) assert.ok(ALLOWED.some((re) => re.test(l.trim())), `every statement of frame() is guarded or a plain loop/counter line: ${l.trim().slice(0, 90)}`);
  for (const call of ['rop6TkStepper.step(', 'rop6TkTickBody()']) {
    const at = body.filter((l) => l.includes(call));
    assert.equal(at.length, 1, `${call} appears once in frame()`);
    assert.match(at[0].trim(), GUARDED, `${call} runs under a published guard`);
  }
  const polls = body.filter((l) => l.includes('rop6DcPoll()'));
  assert.equal(polls.length, 2, 'the DC poll runs per granted tick and once per stopped display frame (modal paint only)');
  for (const p of polls) assert.match(p.trim(), GUARDED, 'every DC poll runs under a published guard');
  assert.ok(body.some((l) => /^try \{ live = rop6TkTickBody\(\) !== false; \}/.test(l.trim())), 'the early exit reads a STALE tick body (false = its gate went stale), never a throw');
  assert.equal(body.filter((l) => /^if \(rop6GuestStopped\(\)\) break;$/.test(l.trim())).length, 2, 'both the DC poll and the guest body have immediate stop boundaries before the tick counter');
  assert.ok(body.find((l) => l.includes('rop6TkStepper.step(')).includes('if (!rop6GuestStopped())'), 'an owed-entry fault cannot resume the suspended stepper');
  assert.equal(body.filter((l) => /\breturn\b/.test(l)).length, 1, 'exactly one early exit inside frame() besides the gate: `if (!live) return` ends a stale session (the stopped branch now falls through to the shared re-arm)');
});

test('PH-14 [p6-INT2: RB x TK]: attach(onHide/onShow) — the TK guest clock rides the SAME deduped edges: hide suspends it first (no ticks while away, one suspend per stay), show resumes it with ONE re-anchor tick; a throwing hook is published (lifecycle-hook) and the save + media legs still run', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const logged = [];
  win.console = { warn: () => {}, error: (m) => logged.push(m) };
  const store = memStorage();
  Object.defineProperty(win, 'localStorage', { get: () => store });
  const canvas = { width: 390, height: 234, dataset: {} };
  const host = createRoP6RobustHost({ win, doc, canvas });
  const stepper = createRoP6Stepper();
  const order = [];
  const play = { lifecycleSave: (o) => { order.push(`save:${o.via}`); return { saved: true, block: 21000 }; } };
  const el = { paused: false, pause() { order.push('pause'); this.paused = true; }, play() { order.push('play'); this.paused = false; } };
  host.attach({
    getPlay: () => play,
    media: () => [el],
    onHide: (v) => { order.push(`hook-hide:${v}`); stepper.suspend(); },
    onShow: (v) => { order.push(`hook-show:${v}`); stepper.resume(); },
  });
  assert.equal(stepper.step(0), 1, 'the first frame anchors (one tick)');
  assert.equal(stepper.step(33), 1);
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pagehide')); // the same stay in the background: deduped
  doc.dispatchEvent(new Event('freeze'));
  assert.deepEqual(order, ['hook-hide:visibilitychange', 'save:visibilitychange', 'pause'], 'the clock stops first, then the block-start save and the media pause — once per stay');
  assert.equal(stepper.suspended, true);
  assert.equal(stepper.suspends, 1, 'one suspend per stay in the background');
  assert.equal(stepper.step(5000), 0, 'no guest ticks while away');
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  win.dispatchEvent(new Event('pageshow')); // deduped
  assert.deepEqual(order.slice(3), ['hook-show:visibilitychange', 'play'], 'one show: the clock resumes, then exactly the paused element');
  assert.equal(stepper.suspended, false);
  assert.equal(stepper.step(60000), 1, 'the return re-anchors with ONE tick, never a catch-up burst');
  assert.equal(stepper.step(60033), 1);
  assert.equal(canvas.dataset.rop6Life, 'visible:visibilitychange:resumed1');
  assert.deepEqual(logged, [], 'nothing faulted');
  // A hook that throws is published and logged; the save and the pause still run.
  const doc2 = new EventTarget();
  const win2 = new EventTarget();
  doc2.visibilityState = 'visible';
  win2.console = { warn: () => {}, error: (m) => logged.push(m) };
  Object.defineProperty(win2, 'localStorage', { get: () => memStorage() });
  const canvas2 = { width: 390, height: 234, dataset: {} };
  const host2 = createRoP6RobustHost({ win: win2, doc: doc2, canvas: canvas2 });
  const el2 = { paused: false, pause() { this.paused = true; }, play() { this.paused = false; } };
  const saves2 = [];
  host2.attach({ getPlay: () => ({ lifecycleSave: (o) => { saves2.push(o.via); return { saved: true, block: 4040 }; } }), media: () => [el2], onHide: () => { throw new Error('hook boom'); } });
  doc2.visibilityState = 'hidden';
  doc2.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(saves2, ['visibilitychange'], 'the save ran');
  assert.equal(el2.paused, true, 'the media pause ran');
  assert.equal(canvas2.dataset.rop6FrameErr, '1:lifecycle-hook:hook boom', 'the throwing hook is published');
  assert.equal(canvas2.dataset.rop6Life, 'hidden:visibilitychange:saved:4040:paused1');
  assert.ok(logged.some((m) => /lifecycle-hook/.test(m) && /hook boom/.test(m)), 'and logged');
});

test('PH-14 [p6-INT2: RB x TK; p6-HOLDS G8]: one owner per DOM event — the pack-6 host (startRoP6) adds no lifecycle listener of its own; RB\'s lifecycle (attach) carries the audio-host pause FIRST, then the TK stepper\'s suspend/resume, by explicit order', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'src', 'app.js'), 'utf8');
  const a = src.indexOf('async function startRoP6() {');
  const b = src.indexOf('async function startRoP5() {', a);
  assert.ok(a > 0 && b > a, 'startRoP6 is in app.js');
  const host = src.slice(a, b);
  for (const ev of ['visibilitychange', 'pagehide', 'pageshow', 'freeze', 'resume']) {
    assert.doesNotMatch(host, new RegExp(`addEventListener\\(\\s*'${ev}'`), `the pack-6 host adds no '${ev}' listener of its own (robust.js createRoP6Lifecycle owns it)`);
  }
  const attach = host.indexOf('rop6Rb.attach({');
  assert.ok(attach > 0, 'the lifecycle is attached');
  const call = host.slice(attach, host.indexOf('});', attach));
  assert.match(call, /onHide: \(\) => \{ if \(!INSPECT\) rop6AudioHost\.hide\(\); rop6TkStepper\.suspend\(\); \}/, 'hide pauses the audio host first, then suspends the guest clock (explicit order, not registration luck)');
  assert.match(call, /onShow: \(\) => \{ if \(rop6GuestStopped\(\)\) return; if \(!INSPECT\) rop6AudioHost\.resume\(\); rop6TkStepper\.resume\(\); \}/, 'show resumes the audio host first, then the clock — unless the guest is stopped (P6-C14: onDrawFrame stays exited while failed/maintenance)');
  assert.ok(call.indexOf('rop6AudioHost.hide()') < call.indexOf('rop6TkStepper.suspend()'), 'hide order: audio pause before clock suspend');
  assert.ok(call.indexOf('rop6AudioHost.resume()') < call.indexOf('rop6TkStepper.resume()'), 'show order: audio resume before clock resume');
  assert.doesNotMatch(host, /rop6AudioHost\.install\(\)/, 'the audio host installs no suspend listeners of its own (gesture unlock only)');
  const made = host.indexOf('const rop6TkStepper = createRoP6Stepper();');
  assert.ok(made > 0 && made < attach, 'the stepper exists before the lifecycle can call it');
});

test('PH-14: on hide a media lookup that throws and an element whose pause() throws are published (rop6FrameErr lifecycle-media / lifecycle-pause) and logged, never swallowed — the save runs and the other elements still pause', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  doc.visibilityState = 'visible';
  const logged = [];
  win.console = { warn: () => {}, error: (m) => logged.push(m) };
  const store = memStorage();
  Object.defineProperty(win, 'localStorage', { get: () => store });
  const canvas = { width: 390, height: 234, dataset: {} };
  const saves = [];
  const play = { lifecycleSave: (o) => { saves.push(o.via); return { saved: true, block: 2013 }; } };
  const lookupFails = createRoP6RobustHost({ win, doc, canvas });
  lookupFails.attach({ getPlay: () => play, media: () => { throw new Error('rb-media-lookup-broken'); } });
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(saves, ['visibilitychange'], 'the save still ran');
  assert.equal(canvas.dataset.rop6Life, 'hidden:visibilitychange:saved:2013:paused0');
  assert.equal(canvas.dataset.rop6FrameErr, '1:lifecycle-media:rb-media-lookup-broken', 'the failed lookup is published');
  assert.equal(logged.length, 1, 'and logged (console.error)');
  lookupFails.attach({ getPlay: () => null, media: () => [] }).detach(); // retire this bundle's listeners

  const doc2 = new EventTarget();
  doc2.visibilityState = 'visible';
  const canvas2 = { width: 390, height: 234, dataset: {} };
  const bad = { id: 'rop6-snd-9:0', get paused() { throw new Error('rb-paused-getter-broken'); }, pause() {} };
  const good = { id: 'rop6-snd-1:0', paused: false, pause() { this.paused = true; } };
  const pauseFails = createRoP6RobustHost({ win, doc: doc2, canvas: canvas2 });
  pauseFails.attach({ getPlay: () => play, media: () => [bad, good] });
  doc2.visibilityState = 'hidden';
  doc2.dispatchEvent(new Event('visibilitychange'));
  assert.equal(good.paused, true, 'the other element still paused');
  assert.equal(canvas2.dataset.rop6Life, 'hidden:visibilitychange:saved:2013:paused1');
  assert.equal(canvas2.dataset.rop6FrameErr, '1:lifecycle-pause:rb-paused-getter-broken', 'the throwing element is published');
  assert.equal(logged.length, 2, 'and logged');
  const reported = [];
  assert.deepEqual(pauseRoP6Media([bad, good, null], (el, e) => reported.push(`${el.id}:${e.message}`)), [], 'good is already paused; bad threw');
  assert.deepEqual(reported, ['rop6-snd-9:0:rb-paused-getter-broken'], 'pauseRoP6Media reports the element that threw');
  assert.deepEqual(pauseRoP6Media([bad], () => { throw new Error('reporter broken'); }), [], 'a throwing reporter never escapes');
});

test('PH-06: a refused boot that cannot be painted says why on the canvas dataset (rop6RefusalPaint) — never a silent black screen', () => {
  const noCtx = { width: 390, height: 234, dataset: {}, getContext: () => null };
  assert.equal(paintRoP6Refusal(noCtx, '회색도시 2 시작에 실패했습니다.', 'rop6-x'), false);
  assert.equal(noCtx.dataset.rop6RefusalPaint, 'no-2d-context');
  const noSize = { width: 0, height: 0, dataset: {}, getContext: () => mockCtx().ctx };
  assert.equal(paintRoP6Refusal(noSize, 't'), false);
  assert.equal(noSize.dataset.rop6RefusalPaint, 'no-size:0x0');
  const throws = { width: 390, height: 234, dataset: {}, getContext: () => ({ save() { throw new DOMException('canvas lost', 'InvalidStateError'); } }) };
  assert.equal(paintRoP6Refusal(throws, 't'), false, 'never a throw');
  assert.equal(throws.dataset.rop6RefusalPaint, 'error:InvalidStateError:canvas lost');
  const ok = { width: 390, height: 234, dataset: {}, getContext: () => mockCtx().ctx };
  assert.equal(paintRoP6Refusal(ok, 't', 'd'), true);
  assert.equal(ok.dataset.rop6RefusalPaint, undefined, 'a painted refusal leaves no reason');
  assert.equal(paintRoP6Refusal(null, 't'), false, 'no canvas at all: false, never a throw');
});

// ---------------------------------------------------------------------------
// PH-06 / PH-10 — the notice strip
// ---------------------------------------------------------------------------

function mockCtx() {
  const calls = [];
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      return (...a) => { calls.push([k, ...a]); };
    },
    set(t, k, v) { t[k] = v; calls.push([`set:${String(k)}`, v]); return true; },
  });
  return { ctx, calls };
}

test('PH-06/PH-10: the host paints the top-priority notice strip over the frame and publishes rop6Notice/rop6Storage/rop6Net only when they change', () => {
  const doc = new EventTarget();
  const win = new EventTarget();
  Object.defineProperty(win, 'localStorage', { get: () => { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  const writes = [];
  const dataset = new Proxy({}, { set(t, k, v) { writes.push(k); t[k] = v; return true; } });
  const canvas = { width: 390, height: 234, dataset };
  const host = createRoP6RobustHost({ win, doc, canvas });
  const { ctx, calls } = mockCtx();
  assert.equal(host.paint(ctx), 'storage-denied');
  assert.equal(dataset.rop6Notice, 'storage-denied');
  assert.match(dataset.rop6Storage, /^denied:SecurityError/);
  const text = calls.find((c) => c[0] === 'fillText');
  assert.equal(text[1], ROP6_RB_NOTICE_TEXT['storage-denied']);
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 0 && c[2] === 0 && c[3] === 390 && c[4] >= 16), 'a full-width strip at the top');
  const n = writes.length;
  host.paint(ctx);
  assert.equal(writes.length, n, 'unchanged keys are not rewritten every frame');
  assert.deepEqual(ROP6_RB_NOTICE_ORDER.slice(0, 2), ['storage-denied', 'storage-full']);
  for (const k of ROP6_RB_NOTICE_ORDER) {
    const s = ROP6_RB_NOTICE_TEXT[k];
    assert.ok(typeof s === 'string' && s.length > 4 && !s.includes(String.fromCharCode(0xfffd)), `${k} text is intact UTF-8 Hangul`);
  }
  assert.equal(paintRoP6Notice(null, 10, 10, 'offline'), false);
  assert.equal(paintRoP6Notice(ctx, 10, 10, 'no-such-notice'), false);
  const cv = { width: 390, height: 234, getContext: () => mockCtx().ctx };
  assert.equal(paintRoP6Refusal(cv, '회색도시 2 시작에 실패했습니다.', 'rop6-x'), true, 'a refused boot paints its message');
  assert.equal(paintRoP6Refusal({ width: 1, height: 1, getContext: () => null }, 't'), false, 'no context -> false, never a throw');
});

// ---------------------------------------------------------------------------
// PH-09 — the audio call log
// ---------------------------------------------------------------------------

test('PH-09: with callLogCap the controller keeps the newest cap..2cap calls while callCount/playStats keep the controller totals; no cap = the full ordered log', async () => {
  // [p6-INT6] aua x RB seam: aua's verified device-order execute logs stop + volume + play per call
  // (ChStopSound FIRST @T 0x18e638), not the RB-era volume + play; and the rop6Sound oracle now
  // publishes aua-filtered loop-fed plays, not playStats totals. Intent unchanged, counts moved.
  const b = await boot();
  const capped = createRoP6AudioController({ tables: b.tables, callLogCap: 8 });
  const full = createRoP6AudioController({ tables: b.tables });
  for (let i = 0; i < 100; i += 1) {
    const id = i % 2 === 0 ? 255 : 472;
    for (const c of [capped, full]) c.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id, target: 100, loop: 1, frames: 0 });
  }
  const log = capped.callsOf();
  assert.ok(log.length >= 8 && log.length <= 16, `kept ${log.length}`);
  assert.deepEqual(log, full.callsOf().slice(-log.length), 'the kept calls are the newest, in order');
  assert.equal(capped.callCount(), full.callsOf().length, 'the all-time count survives the cap');
  const ps = capped.playStats();
  const plays = full.callsOf().filter((c) => c.op === 'play');
  assert.equal(ps.count, plays.length);
  assert.deepEqual(ps.first, plays.slice(0, 2).map((p) => p.name), 'the FIRST two played names (the rop6Sound `n:a,b` shape)');
  assert.deepEqual(full.playStats(), ps);
  assert.equal(full.callsOf().length, 300, 'uncapped: the full ordered log (stop + volume + play per call)');
  assert.deepEqual(full.callsOf().slice(0, 3).map((c) => c.op), ['stop', 'volume', 'play'], 'device order per call: ChStopSound first @T 0x18e638');
});

// ---------------------------------------------------------------------------
// P6-C14 (HL-05/HL-06) — the guest-stop latch: fatal / maintenance / frame
// fault stop the guest for this owner; the first reason wins (device:
// failed @0x41c50 + storageMaintenance @0x432a2 both exit onDrawFrame
// @0x41e40-0x41e50; a thrown frame op latches failed @0x41f60).
// ---------------------------------------------------------------------------

test('P6-C14: the guest-stop latch keeps the first reason and a fresh latch starts unstopped', () => {
  const stop = createRoP6GuestStop();
  assert.equal(stop.stopped(), false);
  assert.equal(stop.reason(), null);
  assert.equal(stop.stop('fatal'), true, 'the first stop latches');
  assert.equal(stop.stop('maintenance'), false, 'a later reason never replaces the first');
  assert.equal(stop.stopped(), true);
  assert.equal(stop.reason(), 'fatal');
  const fresh = createRoP6GuestStop();
  assert.equal(fresh.stopped(), false, 'a new owner (restart) starts unstopped');
  assert.equal(fresh.stop('maintenance'), true);
  assert.equal(fresh.reason(), 'maintenance');
});

test('P6-C14: the robust host publishes the stop once (rop6GuestStop) and frame faults alone do not stop the guest', () => {
  const canvas = { width: 10, height: 10, dataset: {} };
  const doc = new EventTarget();
  const win = new EventTarget();
  Object.defineProperty(win, 'localStorage', { get: () => memStorage() });
  const host = createRoP6RobustHost({ win, doc, canvas, log: () => {} });
  assert.equal(host.guestStopped(), false);
  host.frameFault(new Error('boom'), 'tick');
  assert.equal(host.guestStopped(), false, 'recording a fault is not itself the stop — the Pack-6 frame legs latch it');
  assert.equal(host.stopGuest('frame-fault'), true);
  assert.equal(host.guestStopped(), true);
  assert.equal(canvas.dataset.rop6GuestStop, 'frame-fault');
  assert.equal(host.stopGuest('fatal'), false, 'first reason wins at the host too');
  assert.equal(canvas.dataset.rop6GuestStop, 'frame-fault');
});

test('P6-C14: startRoP6 wires the stop into tick, owed fire, fatal, maintenance and every pointer phase (HL-05/HL-06)', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'src', 'app.js'), 'utf8');
  const a = src.indexOf('async function startRoP6() {');
  const b = src.indexOf('async function startRoP5() {', a);
  assert.ok(a > 0 && b > a, 'startRoP6 is in app.js');
  const host = src.slice(a, b);
  assert.match(host, /const rop6GuestStopped = \(\) => rop6Rb\.guestStopped\(\);/, 'one stopped predicate for this owner');
  assert.match(host, /const rop6GuestInputAllowed = \(\) => !rop6GuestStopped\(\) && !rop6ModalActive\(\);/, 'one input predicate (stopped or modal blocks the game)');
  assert.match(host, /beginMaintenance: \(\) => \{ rop6DcMaintenance = true; rop6LatchGuestStop\('maintenance'\); \}/, 'transfer beginMaintenance latches');
  assert.match(host, /rop6LatchGuestStop\('fatal'\);[^\n]*\n\s+rop6DcTransfer\.reportFatal\(\{ stack: String\(stack \|\| message \|\| 'fatal'\) \}\);/, 'native fail stores failed @0x41c50 before invoking showFailure @0x41c58');
  assert.match(host, /if \(rop6GuestStopped\(\)\) \{ canvas\.dataset\.rop6EntryFire = `held:/, 'the owed entry fire is held, not dropped, while stopped');
  assert.match(host, /if \(rop6GuestStopped\(\)\) \{ \/\/ \[p6-HL\] P6-C14: onDrawFrame exits/, 'the guest tick body runs no guest work while stopped');
  for (const where of ['tick', 'paint', 'notice', 'coupon', 'owed-fire', 'stepper', 'dc-poll', 'tick-loop']) {
    assert.ok(host.includes(`rop6GuestFault(err, '${where}')`), `frame leg '${where}' latches through rop6GuestFault`);
  }
  assert.ok(host.includes('rop6GuestFault(err, `frame:${mode}`)'), 'the tick-body guard latches through rop6GuestFault');
  assert.match(host, /for \(const type of \['pointerdown', 'pointermove', 'pointerup', 'pointercancel'\]\) canvas\.addEventListener\(type, rop6ModalPointer, true\);/, 'the modal owns all four pointer phases in capture');
  assert.ok(host.includes('ev.stopImmediatePropagation();'), 'modal ownership stops the game handlers on the same canvas');
  assert.ok(host.includes('rop6GestureCancelHook = () => {'), 'opening a surface installs the gesture cancel');
  for (const down of ['rop6TqDown', 'rop6QxDown', 'rop6PpDown']) void down;
  assert.ok((host.match(/if \(!rop6GuestInputAllowed\(\)\)/g) || []).length >= 5, 'the down/input handlers check the predicate');
  // The two remaining canvas input lanes: the scratch pointer (armed only
  // inside the gated rop6PpDown) and the talent lane whose MOVE itself fires
  // play.talentSwipe.
  assert.match(host, /if \(!rop6GuestInputAllowed\(\)\) \{ rop6PpTrail = null; rop6QtDownFed = false; return; \}[\s\S]{0,160}?if \(rop6PpTrail\) rop6MgScratchDown\(rop6ToDesign\(rop6PpTrail\[0\]\), ev\.pointerId\);/, 'the scratch pointer never arms behind a modal/stop (its pp-down lane checks the predicate first)');
  assert.match(host, /if \(!rop6GuestInputAllowed\(\)\) \{ rop6TlDown = null; return; \}/, 'the talent lane never arms behind a modal/stop');
  assert.match(host, /!play\.talentView \|\| !rop6GuestInputAllowed\(\)\) return;/, 'a talent swipe-move never acts behind a modal/stop');
  assert.ok(host.includes('rop6TlDown = null; // [p6-HL] P6-C14: an armed talent swipe'), 'the gesture cancel disarms a pre-armed talent swipe');
  assert.ok(host.includes('if (rop6MgScratchPointer) rop6MgScratchPointer = null; // [p6-C24]'), 'the gesture cancel drops the live scratch pointer');
  // Media delivery: neither trusted-gesture resume nor focus resumes behind a stop.
  assert.match(host, /const rop6AudioGesture = \(e\) => \{ if \(e && e\.isTrusted === false\) return; if \(rop6Rb\.guestStopped\(\)\) return;/, 'gesture resume is stop-gated');
  assert.match(host, /window\.addEventListener\('focus', \(\) => \{ if \(rop6Rb\.guestStopped\(\)\) return;/, 'focus resume is stop-gated');
  // frame(): the stopped branch returns before the owed fire + stepper (PH-11
  // pins the exact shape); here the host-level ordering fact.
  const frAt = host.indexOf('const frame = (ts) => {');
  assert.ok(frAt > 0 && host.indexOf('if (rop6GuestStopped()) {', frAt) < host.indexOf('rop6PumpOwedEntryFire();', frAt), 'frame() exits before any guest pump work while stopped');
  assert.match(host, /stopped: rop6GuestStopped\(\), \/\/ \[p6-HL\] P6-C14/, 'the stopped state is observable for QA');
});

// The APK's catch-all returns from THIS frame after fail() (0x41f60..0x41f68),
// not just the next frame. Execute the production closures verbatim; drawing
// adapters are observed, while boot, shipped blocks, minigames, storage,
// lifecycle, transfer and the guest stepper are the real modules.
function rop6HostCode(from, to) {
  const src = fs.readFileSync(path.join(HERE, '..', 'src', 'app.js'), 'utf8');
  const app = src.slice(src.indexOf('async function startRoP6() {'), src.indexOf('async function startRoP5() {'));
  const a = app.indexOf(from);
  const b = app.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `production anchors: ${from} -> ${to}`);
  assert.equal(app.indexOf(from, a + from.length), -1, `unique production anchor: ${from}`);
  return app.slice(a, b);
}

function rop6HostClosure(code, name, scope) {
  return Function('scope', `with (scope) { ${code}\nreturn ${name}; }`)(scope);
}

function rop6BoundaryScope(play = null, storage = memStorage()) {
  const doc = new EventTarget();
  const win = new EventTarget();
  win.console = { error() {}, warn() {} };
  Object.defineProperty(win, 'localStorage', { value: storage });
  const canvas = { width: 1280, height: 768, dataset: {}, removeEventListener() {}, releasePointerCapture() {} };
  const rb = createRoP6RobustHost({ win, doc, canvas, log() {} });
  const scope = {
    document: doc, win, canvas, play, mode: 'play', gate: { isCurrent: () => true }, token: 1,
    rop6Rb: rb, rop6TkStepper: createRoP6Stepper(), rop6AudioHost: { hide() {}, resume() {} }, INSPECT: false,
    rop6GestureCancelHook: null, rop6DcTransfer: createRoP6Transfer(),
    rop6DcPaintInto() {}, rop6DcPublish() {},
    ctx2d: new Proxy({}, { get: () => () => {}, set: () => true }),
    rop6TkRun: 0, raf: 0, ROP6_FRAME_PERIOD_MS: 1000 / 30,
  };
  scope.rop6GuestStopped = () => rb.guestStopped();
  scope.rop6LatchGuestStop = rop6HostClosure(rop6HostCode('const rop6LatchGuestStop =', '    try {\n      titleHosts'), 'rop6LatchGuestStop', scope);
  scope.rop6GuestFault = rop6HostClosure(rop6HostCode('const rop6GuestFault =', '    try {\n      // Capture-phase'), 'rop6GuestFault', scope);
  return scope;
}

async function rop6TerminalKeypad() {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadDefOffset(0, false);
  loop.startBlock(9400);
  for (let i = 0; i < 400 && !loop.verdictState().minigame; i += 1) {
    loop.tick();
    if (loop.waits().includes('text')) loop.advanceText();
    if (loop.waits().includes('printpopup')) loop.resolvePrintPopup();
  }
  assert.equal(loop.verdictState().minigame?.game, 'keypad', 'the shipped block reaches its real keypad');
  loop.minigameInput('cancel');
  for (let i = 0; i < 10; i += 1) loop.minigameInput('tick');
  assert.ok(loop.verdictState().minigame, 'one native outro frame remains');
  return loop;
}

for (const stage of ['tick', 'paint']) {
  test(`P6-C14 fixer: a ${stage} fault ends the current frame before the real terminal keypad verdict`, async () => {
    const control = await rop6TerminalKeypad();
    const resolved = control.minigameInput('tick');
    assert.ok(resolved.resolved.some((r) => r.kind === 'minigame' && r.scp === 26), 'the next live frame really would deliver lose script 26');
    const loop = await rop6TerminalKeypad();
    const before = JSON.stringify(loop.verdictState().minigame);
    const scope = rop6BoundaryScope(loop);
    const fault = new Error(`terminal-keypad-${stage}`);
    if (stage === 'tick') scope.play = new Proxy(loop, { get: (o, key) => key === 'tick' ? () => { throw fault; } : Reflect.get(o, key) });
    const paints = [];
    const feeds = [];
    scope.paintPlayScene = () => { paints.push('scene'); if (stage === 'paint') throw fault; return 0; };
    scope.rop6BacklogOv = { plan: null };
    scope.rop6DsSet = (k, v) => { scope.canvas.dataset[k] = String(v); };
    scope.rop6MgFeed = (...args) => { feeds.push(args); return loop.minigameInput(...args); };
    scope.rop6MgSnapshot = () => null;
    scope.rop6MgWasLive = true;
    const code = rop6HostCode('const rop6TkTickBody =', '    // [p6-TK] THE rAF CALLBACK ONLY PRESENTS.');
    for (const [, name] of code.matchAll(/(?<![.\w])(rop6\w+)\s*\(/g)) if (!(name in scope)) scope[name] = () => null;
    const body = rop6HostClosure(code, 'rop6TkTickBody', scope);
    assert.equal(body(), true, 'the owner remains live for the host fatal surface');
    assert.equal(scope.rop6Rb.guestStop.reason(), 'frame-fault');
    assert.equal(paints.length, stage === 'tick' ? 0 : 1, 'no scene paint starts after the fault');
    assert.deepEqual(feeds, [], 'no terminal minigame frame or verdict delivery after the fault');
    assert.equal(JSON.stringify(loop.verdictState().minigame), before, 'the real keypad stays at its last good frame');
    assert.equal(scope.canvas.dataset.rop6FrameErr, `1:${stage}:terminal-keypad-${stage}`, 'only the injected fault is recorded');
  });
}

for (const stage of ['owed-fire', 'stepper', 'dc-poll', 'tick-loop', 'maintenance']) {
  test(`P6-C14 fixer: ${stage} stops all remaining guest work in the display frame and still re-arms`, () => {
    const scope = rop6BoundaryScope();
    const calls = [];
    scope.requestAnimationFrame = () => { calls.push('rearm'); return 1; };
    scope.rop6PumpOwedEntryFire = () => { calls.push('owed-fire'); if (stage === 'owed-fire') throw new Error(stage); };
    scope.rop6DcPoll = () => {
      calls.push('dc-poll');
      if (stage === 'dc-poll') throw new Error(stage);
      if (stage === 'maintenance') scope.rop6LatchGuestStop('maintenance');
    };
    scope.rop6TkTickBody = () => { calls.push('tick-loop'); if (stage === 'tick-loop') throw new Error(stage); return true; };
    scope.rop6TkStepper.step(0); // the next display frame would grant TWO catch-up ticks
    if (stage === 'stepper') scope.rop6TkStepper.step = () => { calls.push('stepper'); throw new Error(stage); };
    const frame = rop6HostClosure(rop6HostCode('const frame = (ts) => {', '\n    raf = requestAnimationFrame(frame);'), 'frame', scope);
    frame(70);
    assert.equal(scope.rop6Rb.guestStop.reason(), stage === 'maintenance' ? 'maintenance' : 'frame-fault');
    assert.equal(scope.rop6TkStepper.suspended, true, 'an owed-fire fault cannot undo the stop by resuming the stepper');
    assert.equal(calls.filter((c) => c === 'tick-loop').length, stage === 'tick-loop' ? 1 : 0, 'no subsequent guest tick');
    assert.equal(scope.rop6TkRun, 0, 'no successfully completed guest tick is published');
    assert.equal(calls.filter((c) => c === 'rearm').length, 1, 'the host UI remains scheduled');
    assert.equal(calls.at(-1), 'rearm');
  });
}

for (const reason of ['fatal', 'maintenance']) {
  test(`P6-C14 fixer: ${reason} preserves the previous real save on pagehide/freeze/visibility and never resumes media`, async () => {
    const b = await boot();
    const storage = memStorage();
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
    loop.startBlock(2009); loop.tick();
    assert.equal(loop.doSave({ via: 'pre-failure-checkpoint' }).saved, true);
    loop.startBlock(5133); loop.tick();
    const raw = storage.getItem(SAVE_KEY);
    const scope = rop6BoundaryScope(loop, storage);
    const calls = [];
    const audio = { paused: false, pause() { this.paused = true; calls.push('pause'); }, play() { calls.push('resume-media'); } };
    scope.rop6Rb.attach({ getPlay: () => { calls.push('getPlay'); return loop; }, media: () => [audio], onHide: () => calls.push('hide-guest'), onShow: () => calls.push('show-guest') });
    scope.rop6LatchGuestStop(reason);
    scope.win.dispatchEvent(new Event('pagehide'));
    scope.document.dispatchEvent(new Event('freeze'));
    scope.document.hidden = true;
    scope.document.dispatchEvent(new Event('visibilitychange'));
    scope.win.dispatchEvent(new Event('pageshow'));
    scope.document.dispatchEvent(new Event('resume'));
    assert.ok(storage.getItem(SAVE_KEY) === raw, 'canonical checkpoint bytes are unchanged');
    assert.deepEqual(calls, ['pause'], 'only host media safety pause runs; guest lookup/save/suspend/resume are skipped');
    assert.match(scope.canvas.dataset.rop6Life, /guest-stopped/);
  });
}

test('P6-C14 fixer: a guest stopped while hidden cannot resume the media saved by the preceding hide', () => {
  const scope = rop6BoundaryScope();
  let resumed = 0;
  const audio = { paused: false, pause() { this.paused = true; }, play() { resumed += 1; } };
  scope.rop6Rb.attach({ media: () => [audio] });
  scope.win.dispatchEvent(new Event('pagehide'));
  scope.rop6LatchGuestStop('fatal');
  scope.win.dispatchEvent(new Event('pageshow'));
  assert.equal(resumed, 0, 'the robust lifecycle itself guards media delivery, independently of the app hook');
});

for (const stage of ['notice', 'coupon']) {
  test(`P6-C14 fixer: the ${stage} frame fault keeps the intentional native catch-all latch (sonnet A-03)`, () => {
    const scope = rop6BoundaryScope();
    scope.mode = 'title';
    scope.paintTitle = () => null;
    const calls = [];
    scope.rop6Rb.paint = () => { calls.push('notice'); if (stage === 'notice') throw new Error(stage); };
    scope.rop6CouponPaintFrame = () => { calls.push('coupon'); if (stage === 'coupon') throw new Error(stage); };
    const body = rop6HostClosure(rop6HostCode('const rop6TkTickBody =', '    // [p6-TK] THE rAF CALLBACK ONLY PRESENTS.'), 'rop6TkTickBody', scope);
    assert.equal(body(), true);
    assert.equal(scope.rop6Rb.guestStop.reason(), 'frame-fault');
    assert.equal(scope.rop6DcTransfer.fatal.kind, 'fatal');
    assert.deepEqual(calls, stage === 'notice' ? ['notice'] : ['notice', 'coupon'], 'no stage follows the fault');
    assert.equal(scope.canvas.dataset.rop6FrameErr, `1:${stage}:${stage}`);
  });
}

for (const stopped of [false, true]) {
  test(`P6-C14 fixer: gesture takeover ${stopped ? 'after fatal clears owners without guest delivery' : 'on a live modal lifts once at the tracked point'}`, () => {
    const scope = rop6BoundaryScope();
    const calls = [];
    Object.assign(scope, {
      play: { qteTouch: (...args) => calls.push(args) }, rop6QxFinger: 73, rop6QxPoint: { x: 400, y: 320 }, rop6TqClaim: 73,
      rop6PpTrail: [{ x: 320, y: 250 }], rop6QtDownFed: true, pointerDown: {}, rop6TlDown: {}, rop6MgScratchPointer: { held: true, moves: 1 }, rop6Ep: { gesture: {} },
    });
    const released = [];
    scope.canvas.releasePointerCapture = (id) => released.push(id);
    if (stopped) scope.rop6Rb.stopGuest('fatal');
    const cancel = rop6HostClosure(rop6HostCode('rop6GestureCancelHook = () => {', '    // The set-225 art:'), 'rop6GestureCancelHook', scope);
    cancel(); cancel();
    assert.deepEqual(calls, stopped ? [] : [['release', 400, 320]], 'native queueTouch drops delivery after failed; live cancel uses the stored x/y');
    assert.deepEqual(released, [73], 'capture is released once even for duplicate modal notifications');
    for (const key of ['rop6QxFinger', 'rop6QxPoint', 'rop6TqClaim', 'rop6PpTrail', 'pointerDown', 'rop6TlDown']) assert.equal(scope[key], null, `${key} is cleared`);
    assert.equal(scope.rop6QtDownFed, false);
    assert.equal(scope.rop6MgScratchPointer, null, 'the live scratch pointer is dropped on cancel');
    assert.equal(scope.rop6Ep.gesture, null);
  });
}
