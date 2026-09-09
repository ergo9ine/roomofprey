// The battle lane (ops 58 / 59 / 60) and the QTE (op 38) on the native event frame: src/ui/rop4/eventpresenter.js over
// src/ui/rop4/eventmgr.js + battlehost.js / qtehost.js (the objects themselves are replayed against the shipped code under Unicorn by
// tests/rop4-parity-battle.test.js and tests/rop4-parity-qte.test.js). This file proves the frame wiring: the intro timeline, the op 58
// text box through the shipped text machine, BattleEnd, and the QTE window / verdicts - with the real staged art (every sprite def and
// image container is loaded from public/assets4).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createEventPresenter } from '../src/ui/rop4/eventpresenter.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { createUmRand } from '../src/game/rop4/umrand4.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(root, String(p).replace(/^\//, '')), 'utf8'));
const scenario = loadRoP4Scenario(await fetchJson('assets4/scenario.json'));
const sceneStrings = (id) => {
  const map = scenario.byScene.get(id);
  return (sid) => {
    const e = map.strings.entries.find((x) => x.id === sid);
    if (!e?.hex) return null;
    const b = Uint8Array.from(e.hex.match(/../g), (h) => parseInt(h, 16));
    const z = b.indexOf(0);
    return z < 0 ? b : b.subarray(0, z);
  };
};

async function open(sinks = {}, strings = () => null) {
  let t = 0;
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => t, font: null });
  assert.deepEqual(pres.missing, [], 'every art of the TALK pages is staged');
  const step = (n = 1) => { let ops = []; for (let i = 0; i < n; i += 1) { t += 25; ops = pres.step(); } return ops; };
  return { pres, step, begin: () => pres.begin({ view: pres.viewFor(324, 240), getString: strings, sinks }) };
}

// [P4-C32] DrawTextBackGround's Block B as the original draws it on an op 58 frame (B-S12 design Appendix B: the shipped game under
// unicorn, scene 86 F0's tokens): fillRect(0, 202, 360, 38) + UI_DrawSingleComponent(4) = drawRegion(df1897_0 child 0, 400 x 42 at
// (218, 181), anchor 0x12, alpha 255, mode 3)
const BAR = { op: 'fill', x: 0, y: 202, w: 360, h: 38, rgb: 0 };
const COMP4 = { op: 'region', rec: 'df1897_0', child: 0, sx: 0, sy: 0, w: 400, h: 42, t: 0, x: 218, y: 181, anchor: 0x12, alpha: 255, mode: 3 };
const isBar = (o) => isDeepStrictEqual(o, BAR);
const isComp4 = (o) => isDeepStrictEqual(o, COMP4);

test('battle intro on the event frame: state 0 for 10 draws, state 1 for 10 (faces slide in), then the hold of op 60 releases', async () => {
  const { pres, step, begin } = await open({ getParam0: () => 5, setParam0() {} });
  const tok = [8, 6, 0, 8, 5]; // scene 86, op 60 F0
  await pres.prepare(60, tok);
  begin();
  pres.battleStart(tok);
  const bt = pres.battle;
  assert.equal(bt.active, true);
  assert.equal(bt.busy, 0);
  assert.equal(pres.em.op, 60);
  const states = [];
  for (let f = 0; f < 24; f += 1) { step(); states.push([bt.busy, bt.bt.m.s8(0x31b), pres.em.op]); }
  // DrawBattle @0x89604: timer 10 -> 9 .. 1 (state 0), the 10th draw arms state 1 / timer 10, again 10 draws -> state 2
  assert.deepEqual(states.slice(0, 9).map((s) => s[0]), new Array(9).fill(0));
  assert.deepEqual(states[8], [0, 1, 60]);
  assert.deepEqual(states[9], [1, 10, 60]);
  assert.deepEqual(states[18], [1, 1, 60]);
  assert.equal(states[19][0], 2);
  assert.equal(states[19][2], 60, 'the op 60 hold sees +0x320 > 1 on the next frame (TickMovie @0x86e2c)');
  assert.equal(states[20][2], -1, 'released');
  // the frame draws sprites for both faces once state 1 runs
  const ops = pres.step();
  assert.ok(ops.filter((o) => o.op === 'region' || o.op === 'region2').length > 30, 'faces + gauge + chrome');
});

test('a skip raised during the intro releases the op 60 hold (MovieSkip case 60 @0x86a64) and keeps the battle drawing', async () => {
  const { pres, step, begin } = await open({ getParam0: () => 5 });
  const tok = [8, 6, 0, 8, 5];
  await pres.prepare(60, tok);
  begin();
  pres.battleStart(tok);
  step(3);
  pres.key('release', 0x40000); // EventMgr::KeyReleased: the skip flag +0x7c5
  step(2);
  assert.equal(pres.em.op, -1, 'MovieSkip returned 1 (+0x320 <= 1)');
  assert.ok(pres.battle.busy <= 1, 'the intro itself keeps running');
  assert.equal(pres.battle.active, true);
});

test('op 58 BattleTwo: cells, the quarrel text box through the text machine, OK ends it with InitBattleTextBox; op 59 releases the battle', async () => {
  const { pres, step, begin } = await open({ getParam0: () => 5 }, sceneStrings(86));
  const tok = [8, 6, 0, 8, 5];
  await pres.prepare(60, tok);
  begin();
  pres.battleStart(tok);
  step(22);
  pres.text(58, [0, 8, 6, 8, 0, 63, 0]); // scene 86 F0 op 58
  const bt = pres.battle.bt;
  assert.equal(bt.m.s8(0x320), 3, '+0x320 := 3 @0x89e50');
  assert.equal(bt.m.u8(0x319), 1);
  assert.equal(pres.em.tb.mode, 10, 'SetTextBox(id, 0xa)');
  assert.equal(pres.em.tb.f319, 1, 'the text machine knows it is a battle box');
  assert.equal(pres.em.frame.UI_GetSceneIndex(), 2, 'TALK_QUARRAL');
  // [P4-C32] the line's frame: op 0x3a misses the bar table (b @0x84554) and reaches the tail @0x84688; a battle is up (+0x318) and no
  // quarrel select (+0x31a), so Block B draws the bar and comp 4 - first from PreRender (@0x8ab1c, the first draw of the event frame),
  // again from the PostRender battle arm after DrawBattleFace (@0x8a6c4), over the faces
  const f0 = step();
  const pairs = f0.map((o, i) => (isBar(o) && isComp4(f0[i + 1]) ? i : -1)).filter((i) => i >= 0);
  assert.equal(pairs.length, 2, 'Block B twice, as the original');
  assert.equal(pairs[0], 0, 'PreRender: under everything else of the frame');
  assert.ok(f0.slice(pairs[0] + 2, pairs[1]).filter((o) => o.op === 'region').length > 10, 'the faces between the two');
  step(40); // typed out
  assert.ok(pres.em.tb.cur >= pres.em.tb.plen, 'the line is complete');
  let released = false;
  for (let i = 0; i < 12 && !released; i += 1) {
    pres.key('press', 0x10);
    step();
    pres.key('release', 0x10);
    step(3);
    released = pres.em.op === -1;
  }
  assert.equal(released, true, 'KeyPressedInTextBox -> InitBattleTextBox @0x85964, TickMovie @0x86f20 releases');
  assert.equal(pres.em.tb.id, -1);
  const closed = step();
  assert.equal(closed.filter(isBar).length, 0, 'the box closed: IsTalkState @0x7e6c4 is 0 and op -1 is not 0x41 (return @0x8453c)');
  assert.equal(pres.battle.active, true, 'the faces and the gauge stay until BattleEnd');
  pres.battleEnd(1); // op 59 / the gauge win
  assert.equal(pres.battle.active, false);
  assert.equal(pres.battle.busy, -1, 'ReleaseBattle @0x80c88: +0x320 := 0xff');
  assert.equal(pres.battle.bt.m.s16(0x3b0), -1, 'the face slots are back to the template');
});

test('DrawTextBackGround @0x8450c: the battle tail (Block B @0x846a0-@0x84730) needs a battle (+0x318) and no quarrel select (+0x31a)', async () => {
  const { pres, step, begin } = await open({ getParam0: () => 5 }, sceneStrings(86));
  const tok = [8, 6, 0, 8, 5];
  await pres.prepare(60, tok);
  begin();
  pres.battleStart(tok);
  step(22);
  pres.text(58, [0, 8, 6, 8, 0, 63, 0]);
  step();
  const em = pres.em;
  const g = em.frame.host.gfx;
  const run = () => { g.reset(); em.drawTextBackGround(g); return JSON.parse(JSON.stringify(g.ops)); };
  assert.deepEqual(run(), [BAR, COMP4], 'op 0x3a, a box, a battle: the tail only');
  const select = em.select;
  em.select = { f31a: 1 };
  assert.deepEqual(run(), [], 'a quarrel select up: `bne` return @0x8469c');
  em.select = select;
  em.battle.bt.m.w8(0x318, 0);
  assert.deepEqual(run(), [], 'no battle: `beq` return @0x84690');
  em.battle.bt.m.w8(0x318, 1);
  const op = em.op;
  em.op = 0x42;
  assert.deepEqual(run(), [BAR, BAR, COMP4], 'a bar op: the bar @0x8460c falls into the tail');
  em.op = 0x4e;
  assert.deepEqual(run(), [{ op: 'fillBlend', x: 0, y: 0, w: 360, h: 240, mode: 3, argb: 0xff4b4a4a }, BAR, COMP4], 'op 0x4e: @0x84734, then the tail (@0x8477c)');
  const id = em.tb.id;
  em.tb.id = -1;
  em.op = 0x41;
  assert.deepEqual(run(), [BAR, BAR, COMP4], 'no box, op 0x41: the bar, then the tail');
  em.op = 0x3a;
  assert.deepEqual(run(), [], 'no box, any other op: return before the tail (@0x8453c)');
  em.tb.id = id;
  em.op = op;
  assert.deepEqual(run(), [BAR, COMP4]);
});

test('QTE (op 38) on the event frame: the window opens by the object frames, a press inside the view wins da, silence loses db', async () => {
  const verdicts = [];
  const mk = async () => {
    const o = await open({ rand: createUmRand(1234), timerRunning: () => false, timerPause() {}, qteVerdict: (v) => verdicts.push(v) });
    const tok = [50, 50, 0, 0, 5, 6]; // x 50 %, y 50 %, kind 0 (tap), aux 0, da 5, db 6
    await o.pres.prepare(38, tok);
    o.begin();
    o.pres.qteStart(tok);
    return o;
  };
  const a = await mk();
  assert.equal(a.pres.qte.active, true);
  const m = () => a.pres.qte.obj.m;
  assert.equal(m().s8(0x5d), 0, 'phase 0 (intro)');
  a.pres.pointer('press', 200, 120); // a press during the intro does nothing
  a.step(2);
  assert.equal(m().u8(0x6e), 0);
  let f = 0;
  while (m().s8(0x5d) !== 1 && f < 60) { a.step(); f += 1; }
  assert.equal(m().s8(0x5d), 1, 'the window');
  a.pres.pointer('press', 380, 120); // the 40 px strip right of the view: Touch_IsInRegion fails
  a.step(2);
  assert.equal(m().u8(0x6e), 0);
  assert.equal(verdicts.length, 0);
  a.pres.pointer('press', 200, 120);
  a.step(2);
  a.pres.pointer('release', 200, 120);
  a.step(30);
  assert.deepEqual(verdicts, [{ win: true, event: 5 }]);
  assert.equal(a.pres.qte.active, false, 'FreeQTE');

  const b = await mk();
  for (let i = 0; i < 400 && verdicts.length < 2; i += 1) b.step();
  assert.deepEqual(verdicts[1], { win: false, event: 6 }, 'the timeout loses: db');
});

test('QTE keys: the required key answers its translateCode mask (numeral / direction), the skip mask is ignored', async () => {
  const verdicts = [];
  const o = await open({ rand: createUmRand(99), timerRunning: () => false, timerPause() {}, qteVerdict: (v) => verdicts.push(v) });
  const tok = [50, 50, 0, 0, 5, 6];
  await o.pres.prepare(38, tok);
  o.begin();
  o.pres.qteStart(tok);
  const m = o.pres.qte.obj.m;
  const req = m.s8(0x5a);
  let f = 0;
  while (m.s8(0x5d) !== 1 && f < 60) { o.step(); f += 1; }
  o.pres.key('press', 0x40000); // '#': QTE::keyPressed returns at once
  o.step();
  assert.equal(m.u8(0x6e), 0);
  // touch mode (+0x72 != 0): the OK key / a tap (0x10) is always the right key; the wrong other key resolves the window as a loss
  const wrong = req > 9 ? 0x80 : 0x1;
  o.pres.key('press', wrong);
  o.step(30);
  assert.equal(verdicts.length, 1);
  assert.equal(verdicts[0].win, false, 'a wrong key in the window ends it with the lose event');
});

test('op 25 LoadEyePlay: the compare card draws on the event frame until its sprite ends (FreeEyePlay), then the hold of TickMovie 25 releases', async () => {
  const { pres, step, begin } = await open({});
  const tok = [8];
  await pres.prepare(25, tok);
  begin();
  pres.eyeStart(tok);
  const bt = pres.battle.bt;
  assert.equal(bt.m.u8(0xf7), 1, 'the latch');
  assert.equal(bt.m.u8(0x140), 0, '+0x3b0 == -1 never equals operand 8: the "no match" card');
  assert.equal(pres.em.op, 25);
  let frames = 0;
  let drew = 0;
  while (bt.m.u8(0xf7) !== 0 && frames < 200) {
    step();
    frames += 1;
    if (pres.step().some((o) => o.op === 'region' || o.op === 'region2')) drew += 1;
  }
  assert.equal(bt.m.u8(0xf7), 0, 'DrawEyePlay ended the card (frame > SP_GetMaxFrame)');
  assert.ok(drew > 4, 'the card painted while it lived');
  step(2);
  assert.equal(pres.em.op, -1, 'TickMovie 25 released');
  // a skip releases the op while the card keeps drawing (MovieSkip 25 @0x869ec returns +0xf7)
  const second = await open({});
  await second.pres.prepare(25, tok);
  second.begin();
  second.pres.eyeStart(tok);
  second.step(1);
  second.pres.key('release', 0x40000);
  second.step(2);
  assert.equal(second.pres.em.op, -1);
  assert.equal(second.pres.battle.eyeActive, true);
});
