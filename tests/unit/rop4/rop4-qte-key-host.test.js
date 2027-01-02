// Consolidated unit suite (1 source file): tests/unit/rop4/rop4-qte-key-host.test.js
import { createUmRand, umRand4 } from '../../../src/packs/rop4/domain/rng.js';
import { bootHost, ROOT, waitFor } from '../../helpers/rop4-host-stub.js';
import { idleSlotSeed } from '../../helpers/rop4-idle-seed.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

/** Pack-4 QTE keys on the live app host (startRoP4 on the DOM stub; P4-C15, U-B03-3).
 *
 *  The phone's '5' key is the numeral 0x1000, never the OK key 0x10: SDKCanvas::translateCode @0x61824 indexes the shipped table
 *  @0xe4bb4 with code + 0x10 (`add r4,r4,#0x10` @0x61848, `ldr r4,[r3,r4,lsl #2]` @0x61860); '5' (0x35) reads 0x1000 at index 0x45, the
 *  fire key (-5) reads 0x10 at index 0x0b. EventMgr::KeyPressed @0x847c8 hands every press to QTE::keyPressed @0xc5068 while a QTE lives
 *  ([ev+0xba], @0x847d4-@0x847e4). The tap kinds 0 / 4 resolve in phase 1 (`ldrsb r3,[r0,#0x5d]; cmp r3,#1` @0xc50a8-@0xc50ac) through
 *  QTE::isPressRightKey @0xc49ec (`strb r0,[r4,#0x6e]` @0xc5140): 0x10 always wins in touch mode ([+0x72] := 1, `strb r5,[r4,#0x72]`
 *  @0xc562c; `cmp r1,#0x10` @0xc4a00), a numeral only on its own target (UM_getKeyValue @0xd28cc is floor-log2: 0x1000 -> 12, 12 - 7 = 5,
 *  `sub r0,r0,#7; cmp r0,r2` @0xc4a68-@0xc4a6c). The target is UM_Rand(0, 13) (`mov r1,#0xd; mov r0,r5(0); bl UM_Rand` @0xc56bc-@0xc56c4,
 *  `strb r0,[r4,#0x5a]` @0xc56cc), the UtilMgr::UM_Rand @0xd286c LCG of src/game/rop4/umrand4.js: the test seeds the page's generator so
 *  the first draw is known (seed 0 -> 0, seed 12 -> 5).
 *
 *  The QTE is the crafted op38 of tests/fixtures/rop4-minigame-ui/vectors.json `qteRoundTrip` (kind 4, da 12 -> F12 op36(1),
 *  db 13 -> F13 op36(0)): `menuByte4` reads 1 after the WIN arm, 0 after the LOSE arm, 2 (the sentinel) when neither ran.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */


const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-minigame-ui', 'vectors.json'), 'utf8')).qteRoundTrip;
const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();
const host = () => env.host();

const CHUNKS = 14;
const funcs = [];
for (let id = 0; id < CHUNKS; id += 1) {
  let hex = '11';
  if (id === 0) hex = v.op38.funcHex;
  else if (id === v.winMarker.chunk) hex = v.winMarker.funcHex;
  else if (id === v.loseMarker.chunk) hex = v.loseMarker.funcHex;
  funcs.push({ id, hex });
}
const conds = funcs.map(({ id }) => ({ id, hex: id.toString(16).padStart(2, '0') }));
const qteMap = (id) => ({
  id, imageId: 0, doors: [],
  functions: { count: CHUNKS, chunks: funcs }, conditions: { count: CHUNKS, chunks: conds }, strings: { count: 0, entries: [] },
});
/** Park the crafted QTE in a fresh room (nothing queued, the sentinel marker 2), seed UM_Rand, and publish the park (the frame mounts). */
function park(id, seed) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.game.menuByte4 = 2;
  s.mapsById.set(id, qteMap(id));
  s.loadMap(id);
  assert.equal(s.wait, 'qte', 'op38 parks the qte wait');
  umRand4.seed(seed);
  host().syncSurfaces({});
}
/** The window: the object's own intro frames run until phase 1 ([+0x5d] == 1). */
async function openWindow() {
  await waitFor(() => host().surfaces().qte, 'the QTE object mounted on the event frame');
  let q = await host().qtePump(1);
  for (let i = 0; i < 120 && q.phase !== 1; i += 1) q = await host().qtePump(1);
  assert.equal(q.phase, 1, 'the object opened its window');
  return q;
}
async function verdictSince(mark) {
  for (let i = 0; i < 120 && boot().session.wait === 'qte'; i += 1) await host().qtePump(1);
  await waitFor(() => boot().session.wait === null, 'the verdict released the park and its marker chunk ran', 5000);
  const out = boot().session.effects.slice(mark).filter((e) => e?.type === 'qteVerdict');
  assert.equal(out.length, 1, 'exactly one finish');
  return [out[0].win, out[0].event];
}
/** A key event through the document listeners in registration order: the pack-4 capture lane is registered before the bubble-phase
 *  QTE feed (rop4SurfaceKey), which is the browser's capture-then-bubble order on `document`; stopPropagation ends the walk. */
function key(type, k, code = k) {
  const ev = {
    type, key: k, code, repeat: false, target: null, stopped: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  for (const fn of [...(env.docListeners.get(type) ?? [])]) {
    if (ev.stopped) break;
    fn(ev);
  }
  return ev;
}
const press = (k, code) => { key('keydown', k, code); key('keyup', k, code); };

test('Continue lands at room idle (the stored run of tests/helpers/rop4-idle-seed.js)', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  assert.equal(host().surfaces().qte, null);
});

test('U-B03-3: a QTE whose event frame cannot be built ends like an unanswered window (db), never a hung park', async () => {
  // the QTE sprite image (QTE::init @0xc56ec: SP_LoadSpriteRes(def 2180, image 2174)) is not served: the frame's preparation throws
  const real = globalThis.fetch;
  globalThis.fetch = async (url, ...rest) => (String(url).includes('df2174_0') ? { ok: false, status: 404 } : real(url, ...rest));
  try {
    const mark = boot().session.effects.length;
    park(140, 0);
    await waitFor(() => boot().session.wait !== 'qte', 'the failed mount released the park', 5000);
    assert.match(canvas.dataset.rop4TapError ?? '', /^event-frame:/, 'the failure is published');
    await waitFor(() => boot().session.wait === null, 'the db arm ran', 5000);
    const out = boot().session.effects.slice(mark).filter((e) => e?.type === 'qteVerdict');
    assert.deepEqual(out.map((e) => [e.win, e.event]), [[false, v.op38.db]], 'one finish, on db');
    assert.equal(boot().session.game.menuByte4, 0, 'the LOSE marker chunk ran');
    assert.equal(host().surfaces().qte, null, 'no QTE object');
  } finally {
    globalThis.fetch = real;
  }
});

test('U-B03-3 [A-01]: an obsolete QTE mount failure after a DUR replacement never auto-loses the replacement QTE', async () => {
  // GameData::DrawTimer DUR arm @0x92908 calls EventMgr::FreeQTE @0x8482c (clears [em+0xba]/[em+0xbc] @0x84858-@0x8485c) and dispatches the
  // expiry event; EventMgr::Process @0x8ad30-@0x8ad98 polls only the current QTE object. If QTE A's async sprite preparation fails after DUR
  // freed A and started QTE B, the stale catch must not resolve QTE B, and `finally` replays the queued sync to mount QTE B.
  const real = globalThis.fetch;
  let blocked = false;
  let complete = null;
  const pending = new Promise((resolve) => { complete = resolve; });
  globalThis.fetch = async (url, ...rest) => {
    if (!blocked && String(url).includes('df2174_0')) { blocked = true; return pending; }
    return real(url, ...rest);
  };
  try {
    const s = boot().session;
    s.funcQueue.length = 0;
    if (s.wait !== null) s.wait = null;
    s.game.menuByte4 = 2;
    const chunks = funcs.map((f) => {
      if (f.id === 0) return { id: 0, hex: '2c3c0000263c3204010809' }; // op44 (timer start) + op38 QTE A (da=8, db=9)
      if (f.id === 3) return { id: 3, hex: v.op38.funcHex }; // DUR expiry event 3 -> op38 QTE B (da=12, db=13)
      return f;
    });
    s.mapsById.set(145, {
      id: 145, imageId: 0, doors: [],
      functions: { count: CHUNKS, chunks }, conditions: { count: CHUNKS, chunks: conds }, strings: { count: 0, entries: [] },
    });
    s.loadMap(145);
    assert.equal(s.wait, 'qte', 'QTE A parked');
    const first = s.qte;
    delete canvas.dataset.rop4TapError;
    host().syncSurfaces({});
    await waitFor(() => blocked, 'QTE A preparation suspended on df2174_0', 5000);
    // Advance the chapter clock across the DUR threshold (@0x92908 -> FreeQTE @0x8482c + expiry event 3)
    s.tick(10000);
    s.game.insTimer4.durSs = 59;
    s.game.insTimer4.expiryEvt = 3;
    s.tick(12000);
    assert.equal(s.qte, null, 'DUR freed QTE A');
    boot().runToIdle({ holdOnDialogue: true, holdOnSelect: true });
    assert.equal(s.wait, 'qte', 'event 3 parked replacement QTE B');
    assert.notEqual(s.qte, first, 'QTE B is a distinct QTE instance');
    const second = s.qte;
    const mark = s.effects.length;
    umRand4.seed(0);
    host().syncSurfaces({}); // queued while QTE A's mount is still in flight (rop4EventSyncAgain)
    globalThis.fetch = real;
    complete({ ok: false, status: 404 });
    await waitFor(() => (canvas.dataset.rop4TapError ?? '').startsWith('event-frame:'), 'stale failure recorded', 5000);
    await waitFor(() => canvas.dataset.rop4Event === 'qte:38' && host().surfaces().qte !== null, 'replayed sync mounted QTE B', 5000);
    assert.equal(s.wait, 'qte', 'QTE B remains parked');
    assert.equal(s.qte, second, 'same replacement QTE B');
    assert.deepEqual(s.effects.slice(mark).filter((e) => e?.type === 'qteVerdict'), [], 'stale failure emitted no verdict for QTE B');
    assert.equal(s.game.menuByte4, 2, 'neither marker chunk ran');
    // Finish QTE B cleanly so the session returns to idle for the remaining scenarios
    await openWindow();
    press('Enter', 'Enter');
    assert.deepEqual(await verdictSince(mark), [true, v.op38.da]);
  } finally {
    globalThis.fetch = real;
  }
});

test("'5' in a QTE window is the numeral 0x1000: against target 0 it LOSES (db), it is never the always-right OK 0x10", async () => {
  assert.equal(createUmRand(0)(0, 13), 0, 'UM_Rand seeded 0 draws 0 first');
  const mark = boot().session.effects.length;
  park(141, 0);
  const q = await openWindow();
  assert.equal(q.key, 0, 'QTE::init drew the target [+0x5a] = 0 (@0xc56cc)');
  press('5', 'Digit5');
  assert.deepEqual(await verdictSince(mark), [false, v.op38.db], 'isPressRightKey(0x1000): 12 - 7 = 5 != 0 -> [+0x6e] = 0 -> db');
  assert.equal(boot().session.game.menuByte4, 0, 'the db dispatch ran the LOSE marker chunk');
});

test("'5' WINS the QTE whose target is 5, and Numpad5 is the same key", async () => {
  assert.equal(createUmRand(12)(0, 13), 5, 'UM_Rand seeded 12 draws 5 first');
  const mark = boot().session.effects.length;
  park(142, 12);
  const q = await openWindow();
  assert.equal(q.key, 5, 'the target [+0x5a] = 5');
  press('5', 'Numpad5');
  assert.deepEqual(await verdictSince(mark), [true, v.op38.da], 'UM_getKeyValue(0x1000) - 7 == 5 -> [+0x6e] = 1 -> da');
  assert.equal(boot().session.game.menuByte4, 1, 'the da dispatch ran the WIN marker chunk');
});

test('Enter stays the OK key 0x10: in touch mode it wins any target (@0xc49f4-@0xc4a04)', async () => {
  const mark = boot().session.effects.length;
  park(143, 0);
  const q = await openWindow();
  assert.equal(q.key, 0);
  press('Enter', 'Enter');
  assert.deepEqual(await verdictSince(mark), [true, v.op38.da]);
  assert.equal(boot().session.game.menuByte4, 1);
});

test("the other digits keep the surface feed: '0' is the numeral 0x80 and wins target 0 (UM_getKeyValue(0x80) - 7 = 0)", async () => {
  const mark = boot().session.effects.length;
  park(144, 0);
  const q = await openWindow();
  assert.equal(q.key, 0);
  press('0', 'Digit0');
  assert.equal(canvas.dataset.rop4QteKey, '0:0x80', 'rop4SurfaceKey fed the table mask (0x80 << 0)');
  assert.deepEqual(await verdictSince(mark), [true, v.op38.da]);
  assert.equal(boot().session.game.menuByte4, 1);
});
