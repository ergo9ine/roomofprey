// Event frame skip semantics against the native EventMgr (disassembly of libroomofprey4.arm32):
//  - EventMgr::PostRender @0x8a464 / PreRender @0x8a924 draw nothing while the skip flag +0x7c5 is up (or +0xbb == 0);
//  - the MovieSkip release (@0x86d54-0x86d78) never stores +0xca (opPrev);
//  - KeyReleased skip branch @0x86328-0x8646c calls InitBattleTextBox @0x81d2c for a battle text box (+0x319);
//  - InitTextBox @0x8579c stores 0 to ProcFrameCount (`str r5,[GOT 0xf1dc8 + 0xc]` @0x857d8);
//  - P4-C01 (CS-01): onFunction 104..107 (@0x8afb4..@0x8afc0 -> @0x8b420) = StopSkip @0x7e72c then SetSelect @0x874e4;
//    MovieSkip 0x68..0x6b (@0x86918..@0x86924 -> @0x8697c) = refuse; TickMovie select arm @0x86f68 decides.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEventPresenter } from '../src/ui/rop4/eventpresenter.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';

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

async function battleBox() {
  let t = 0;
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => t, font: null });
  const step = (n = 1) => { let ops = []; for (let i = 0; i < n; i += 1) { t += 25; ops = pres.step(); } return ops; };
  const tok = [8, 6, 0, 8, 5];
  await pres.prepare(60, tok);
  pres.begin({ view: pres.viewFor(324, 240), getString: sceneStrings(86), sinks: { getParam0: () => 5, setParam0() {} } });
  pres.battleStart(tok);
  step(22);
  pres.text(58, [0, 8, 6, 8, 0, 63, 0]);
  step(40);
  return { pres, step };
}

test('skip key on a battle text box runs InitBattleTextBox and the released op leaves +0xca alone', async () => {
  const { pres, step } = await battleBox();
  const em = pres.em;
  assert.equal(em.tb.f319, 1);
  assert.ok(em.tb.id >= 0, 'the box is open');
  em.opPrev = 0x77;
  em.frame.host.cVar.procCount = 37;
  pres.key('release', 0x40000);
  assert.equal(em.tb.id, -1, 'InitBattleTextBox @0x81d2c closed the box before the flag was raised');
  assert.equal(em.frame.host.cVar.procCount, 0, 'ProcFrameCount := 0 @0x81d80');
  assert.equal(em.skipping, true);
  step(3);
  assert.equal(em.op, -1, 'MovieSkip released the op');
  assert.equal(em.opPrev, 0x77, 'the MovieSkip release path does not store +0xca');
  assert.equal(em.battle.bt.m.s16(0xca), 0x77 & 0xffff);
});

test('PostRender draws nothing while the skip flag is up', async () => {
  const { pres, step } = await battleBox();
  const em = pres.em;
  const g = em.frame.host.gfx;
  const post = () => { g.reset(); em.postRender(g); return g.ops.length; };
  assert.equal(em.skipping, false);
  assert.ok(em.battle.active);
  step(1);
  assert.ok(post() > 0, 'a normal frame draws the battle arm');
  const timer = em.battle.bt.m.u8(0x31b);
  em.skipping = true;
  assert.equal(post(), 0, 'no battle arm, no DrawText');
  assert.equal(em.battle.bt.m.u8(0x31b), timer, 'DrawBattle did not advance its timer');
  em.skipping = false;
  assert.ok(post() > 0, 'the same call draws once the flag is down');
});

test('PreRender returns right after TickEvent while the skip flag is up (no text background, close-up, battle back)', async () => {
  const { pres } = await battleBox();
  const em = pres.em;
  const g = em.frame.host.gfx;
  let bg = 0;
  const orig = em.drawTextBackGround.bind(em);
  em.drawTextBackGround = (x) => { bg += 1; orig(x); };
  em.skipping = false;
  g.reset(); em.preRender(g);
  assert.equal(bg, 1);
  em.skipping = true;
  g.reset(); em.preRender(g);
  assert.equal(bg, 1, 'DrawTextBackGround is not reached');
});

test('a 0x141 != 0xff (game-over busy) or +0xbb == 0 frame draws nothing either', async () => {
  const { pres } = await battleBox();
  const em = pres.em;
  const g = em.frame.host.gfx;
  g.reset();
  em.busy = false;
  em.postRender(g);
  assert.equal(g.ops.length, 0);
  em.busy = true;
  em.battle.bt.m.w8(0x141, 0);
  em.postRender(g);
  assert.equal(g.ops.length, 0);
});

test('InitTextBox restarts ProcFrameCount', async () => {
  const { pres } = await battleBox();
  const em = pres.em;
  em.frame.host.cVar.procCount = 55;
  em.initTextBoxUi();
  assert.equal(em.frame.host.cVar.procCount, 0);
});

// P4-C01 (CS-01): onFunction 104..107 (@0x8afb4..@0x8afc0 -> @0x8b420) = StopSkip @0x7e72c then SetSelect @0x874e4;
// MovieSkip 0x68..0x6b (@0x86918..@0x86924) = refuse @0x8697c; TickMovie select arm @0x86f68.
const SCENE5_F6_TEXT = [0xff, 21];                 // op73 (0x49), shipped scene 5 F6
const SCENE5_F6_SELECT = [0, 0, 22, 23, 24, 50];   // op107 (0x6b): untimed, no variant, question 22, bars 23 / 24, group 50

async function skipIntoSelect() {
  let t = 0;
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => t, font: null });
  const step = (n = 1) => { let ops = []; for (let i = 0; i < n; i += 1) { t += 25; ops = pres.step(); } return ops; };
  pres.begin({ view: pres.viewFor(324, 240), getString: sceneStrings(5), sinks: {} });
  pres.text(0x49, SCENE5_F6_TEXT);
  step(3);
  const em = pres.em;
  assert.equal(em.tb.id, 21, 'the op73 box is up');
  pres.key('release', 0x40000);                     // KeyReleased @0x86334/@0x86338
  assert.equal(em.skipping, true);
  step(1);                                          // MovieSkip release @0x86d54-0x86d78 (flag untouched)
  assert.equal(em.op, -1);
  assert.equal(em.skipping, true);
  pres.select(0x6b, SCENE5_F6_SELECT);              // the script reaches op107 on the reused frame
  return { pres, em, step };
}

test('skip-then-select: StopSkip at the open, the box opens and answers', async () => {
  const { em, step } = await skipIntoSelect();
  assert.equal(em.op, 0x6b);
  assert.equal(em.skipping, false, 'StopSkip @0x7e72c cleared +0x7c5 (@0x8b424)');
  assert.equal(em.selecting, true);
  assert.doesNotThrow(() => step(12));
  assert.equal(em.op, 0x6b);
  assert.equal(em.select.state, 1);
  assert.equal(em.tb.id, 22);
  const g = em.frame.host.gfx;
  g.reset(); em.postRender(g);
  assert.equal(g.ops.filter((o) => o.op === 'text').length, 3, 'the question and two bars');
});

test('MovieSkip answers 0 for 0x68..0x6b without side effects', async () => {
  const { em } = await skipIntoSelect();
  const before = em.tb.id;
  for (const op of [0x68, 0x69, 0x6a, 0x6b]) {
    em.op = op;
    assert.equal(em.movieSkip(), false);
    assert.equal(em.tb.id, before);
  }
  em.op = 0x6b;
});

test('`#` on an open box is not a skip (@0x862e4 -> @0x86368)', async () => {
  const { pres, em, step } = await skipIntoSelect();
  step(12);
  pres.key('release', 0x40000);
  assert.equal(em.skipping, false);
  assert.equal(em.select.state, 1);
});

test('skip raised after the box closed: refuse, then the select arm releases', async () => {
  const { pres, em, step } = await skipIntoSelect();
  step(12);
  em.select.state = 4;
  const g = em.frame.host.gfx;
  g.reset(); em.postRender(g);                      // CloseEvtPopup @0x7ea84
  assert.equal(em.selecting, false);
  pres.key('release', 0x40000);                     // @0x86310 -> @0x86338
  assert.equal(em.skipping, true);
  assert.doesNotThrow(() => step(1));
  assert.equal(em.op, -1);
  assert.equal(em.opPrev, 0x6b, '@0x86df0 -> @0x86d40-0x86d48');
  assert.equal(em.skipping, true, 'the release path never writes +0x7c5');
});
