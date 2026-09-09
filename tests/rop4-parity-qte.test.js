// Pack-4 QTE parity: every scenario of tests/fixtures/rop4-parity-qte/vectors.json was recorded by running the shipped
// QTE routines (libroomofprey4.arm32: QTE::QTE @0xc5788, QTE::init @0xc55cc, QTE::Touch_Proc @0xc5154, QTE::keyPressed
// @0xc5068, QTE::proc @0xc5560 -> incFrm @0xc5238, QTE::draw @0xc4a7c, getProcEvtNum @0xc49d0) under Unicorn
// (tools/rop-audit/rop4-qte-cpu.py); the port (src/game/rop4/qte4.js) replays the same per-frame inputs and must reproduce
// the object bytes, the leaf calls (sprite draws, UM_Rand arguments, TimerPause), the proc return and the verdict event.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Qte4, umGetKeyValue, touchIsInRegion } from '../src/game/rop4/qte4.js';
import { createUmRand } from '../src/game/rop4/umrand4.js';
import { loadQteVectors, loadSeqs, makeQteEnv, makeQteGfx, qteSnapshot, crc } from './helpers/rop4-qte-env.js';

const vec = loadQteVectors();
const seqs = loadSeqs();
const only = process.env.ROP4_QTE_IDX === undefined ? null : Number(process.env.ROP4_QTE_IDX);
const KINDS = ['tap', 'mash', 'hold', 'timing', 'tap+shake', 'mash+shake', 'hold+shake', 'timing+shake'];
const logHash = (log) => crc(Buffer.from(JSON.stringify(log)));

function replay(sc) {
  const log = [];
  const env = makeQteEnv(sc, seqs, log);
  const g = makeQteGfx();
  const q = new Qte4(env, ...sc.cam);
  log.length = 0;
  q.init(sc.a, sc.b, sc.kind, sc.x, sc.da, sc.db);
  const out = [];
  let steps = 0;
  const take = (ret = null, ev = null) => {
    const snap = qteSnapshot(q);
    const rec = [crc(snap), logHash(log), log.length, ret, ev];
    out.push({ rec, snap, log: log.slice() });
    log.length = 0;
  };
  q.draw(g);
  take();
  for (const st of sc.steps) {
    for (const pk of sc.pokes) if (pk.at === steps) q.m.copy(pk.off, Buffer.from(pk.hex, 'hex'));
    steps += 1;
    env.gameData.w8(0x18b8, st.gd);
    env.touchInitAll();
    if (st.key !== null && st.key !== undefined) q.keyPressed(st.key);
    if (st.touch) env.setTouch(st.touch);
    q.touchProc();
    const ret = ((q.proc() & 0xff) << 24) >> 24;
    if (ret !== -1) { take(ret, q.getProcEvtNum()); break; }
    q.draw(g);
    take(ret, null);
  }
  return out;
}

for (const [i, sc] of vec.scenarios.entries()) {
  if (only !== null && only !== i) continue;
  const label = `${sc.kind >= 0 && sc.kind <= 7 ? KINDS[sc.kind] : `odd kind ${sc.kind}`} / ${sc.strategy} scenario #${i}`;
  test(`pack 4 QTE ${label}: ${sc.frames.length} frames match the native object`, () => {
    const got = replay(sc);
    assert.equal(got.length, sc.frames.length, `frame count (verdict at frame ${sc.frames.length - 1} natively)`);
    for (let f = 0; f < sc.frames.length; f += 1) {
      assert.deepEqual(got[f].rec, sc.frames[f], `frame ${f}: [objectCrc, logCrc, logLen, procRet, evt]`);
    }
  });
}

test('pack 4 QTE: the scenario set exercises every kind and both verdicts', () => {
  const seen = new Map();
  for (const sc of vec.scenarios) {
    const last = sc.frames[sc.frames.length - 1];
    if (last[3] === null) continue;
    const k = `${sc.kind}:${last[3]}`;
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  for (let kind = 0; kind <= 7; kind += 1) {
    assert.ok(seen.has(`${kind}:1`), `kind ${kind} wins in the vectors`);
    assert.ok(seen.has(`${kind}:0`), `kind ${kind} loses in the vectors`);
  }
});

test('QTE helpers: UM_getKeyValue @0xd28cc and Touch_IsInRegion @0x97e24', () => {
  assert.equal(umGetKeyValue(0), 0);
  assert.equal(umGetKeyValue(1), 0);
  assert.equal(umGetKeyValue(2), 1);
  assert.equal(umGetKeyValue(0x80), 7);
  assert.equal(umGetKeyValue(0x10000), 16);
  assert.equal(umGetKeyValue(-5), 0);
  assert.equal(touchIsInRegion(0, 0, 0, 0, 360, 240), true);
  assert.equal(touchIsInRegion(360, 240, 0, 0, 360, 240), true);
  assert.equal(touchIsInRegion(361, 240, 0, 0, 360, 240), false);
  assert.equal(touchIsInRegion(-1, 5, 0, 0, 360, 240), false);
  void createUmRand;
});

// ---- the key masks QTE::keyPressed receives: SDKCanvas::translateCode @0x61824 (table @0xe4bb4, index = wipi code + 16) ----
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import nodePath from 'node:path';
import { QTE_KEYS } from '../src/ui/rop4/qtehost.js';

test('QTE keys: the browser key masks of the host are the entries of the shipped translateCode table (arrows UP 1 / DOWN 2 / LEFT 4 / RIGHT 8)', () => {
  const bin = readFileSync(nodePath.join(nodePath.dirname(fileURLToPath(import.meta.url)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  const entry = (code) => bin.readUInt32LE(0xe4bb4 + 4 * (code + 16));
  assert.equal(bin.readUInt32LE(0x61858), 0xe59f2010, 'translateCode: ldr r2,[pc,#0x10] (the table base literal)');
  assert.equal(entry(-1), QTE_KEYS.up, 'DPAD_UP -> -1 (MainActivity.toWipiKey) -> 0x1');
  assert.equal(entry(-2), QTE_KEYS.down);
  assert.equal(entry(-3), QTE_KEYS.left);
  assert.equal(entry(-4), QTE_KEYS.right);
  assert.equal(entry(-5), QTE_KEYS.ok);
  assert.equal(entry(35), QTE_KEYS.pound);
  assert.equal(entry(42), QTE_KEYS.star);
  for (let d = 0; d <= 9; d += 1) assert.equal(entry(48 + d), QTE_KEYS.digit(d), `digit ${d}`);
  // isPressRightKey @0xc49ec: the required key 10..13 answers the masks 8 / 2 / 4 / 1
  const q = new Qte4({ rand: () => 0, frameRect: () => ({ x: 0, y: 0, w: 1, h: 1 }), gameData: { u8: () => 0 } }, 0, 0, 1, 1);
  q.m.w8(0x72, 0);
  for (const [req, mask] of [[10, QTE_KEYS.right], [11, QTE_KEYS.down], [12, QTE_KEYS.left], [13, QTE_KEYS.up]]) {
    q.m.w8(0x5a, req);
    assert.equal(q.isPressRightKey(mask), 1, `required ${req} <- mask 0x${mask.toString(16)}`);
  }
});
