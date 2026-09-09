// Pack-4 minigames: the shipped MiniGame object (libroomofprey4.arm32) replayed frame by frame under Unicorn
// (tools/rop-audit/rop4-minigame-cpu.py -> tests/fixtures/rop4-parity-minigames/vectors.json); the port
// (src/game/rop4/minigame4/*) must reproduce the whole 0x358-byte object and the leaf-call log every frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { MiniGame4 } from '../src/game/rop4/minigame4/core.js';
import { loadVectors, loadSeqs, makeEnv, makeGfx, crc, fullSnapshot } from './helpers/rop4-minigame-env.js';

const V = loadVectors();
const SEQS = loadSeqs();
const FULL = process.env.ROP4_MINI_FULL && existsSync(process.env.ROP4_MINI_FULL)
  ? JSON.parse(readFileSync(process.env.ROP4_MINI_FULL, 'utf8')) : null;
const only = process.env.ROP4_MINI_IDX === undefined ? null : Number(process.env.ROP4_MINI_IDX);

const jsonLog = (log) => JSON.stringify(log);

function checkFrame(sc, si, fi, mg, env, log, want) {
  const snap = fullSnapshot(mg, env);
  const where = `idx ${sc.idx} scenario #${si} frame ${fi}`;
  const gotH = crc(snap);
  if (gotH !== want.h && FULL) {
    const w = Buffer.from(FULL.scenarios[si].frames[fi].snap, 'hex');
    const diffs = [];
    for (let i = 0; i < w.length; i += 1) if (w[i] !== snap[i]) diffs.push(`+0x${i.toString(16)}: native ${w[i]} port ${snap[i]}`);
    assert.fail(`${where}: object differs: ${diffs.slice(0, 12).join('; ')}`);
  }
  assert.equal(gotH, want.h, `${where}: object crc`);
  const gotL = crc(Buffer.from(jsonLog(log)));
  if (gotL !== want.l && FULL) {
    const wl = FULL.scenarios[si].frames[fi].log;
    const n = Math.max(wl.length, log.length);
    for (let i = 0; i < n; i += 1) {
      if (JSON.stringify(wl[i]) !== JSON.stringify(log[i])) assert.fail(`${where}: log[${i}] native ${JSON.stringify(wl[i])} port ${JSON.stringify(log[i])}`);
    }
  }
  assert.equal(gotL, want.l, `${where}: log crc`);
}

function replay(sc, si) {
  const log = [];
  const env = makeEnv(sc, V.gbm, SEQS, log);
  const g = makeGfx(log);
  const mg = new MiniGame4(env);
  log.length = 0;
  const str = sc.str === null ? null : Buffer.from(sc.str, 'hex');
  mg.initialize(sc.idx, str);
  checkFrame(sc, si, 0, mg, env, log, sc.frames[0]);
  log.length = 0;
  for (let i = 0; i < sc.steps.length; i += 1) {
    const st = sc.steps[i];
    for (const pk of sc.pokes ?? []) if (pk.at === i) mg.m.copy(pk.off, Buffer.from(pk.hex, 'hex'));
    env.setClock((env.now() + st.dt) >>> 0);
    env.popupScript.auto = st.popup ? st.popup[0] : -1;
    env.popupScript.touch = st.popup ? st.popup[1] : -1;
    env.touchInitAll();
    env.touch.dragFlag = 0;
    if (st.back) { env.setMenuGate(st.back[1]); mg.onReleasedComponent(st.back[0]); }
    const t = st.touch;
    if (t) {
      if (t.press) env.touch.press = { x: t.press[0], y: t.press[1] };
      if (t.release) env.touch.release = { x: t.release[0], y: t.release[1] };
      if (t.drag) env.touch.drag = { x: t.drag[0], y: t.drag[1] };
      if (t.dragStart) env.touch.dragStart = { x: t.dragStart[0], y: t.dragStart[1] };
      env.touch.dragFlag = t.dragFlag ?? 0;
      mg.checkTouchPoint();
    }
    mg.process();
    mg.render(g);
    checkFrame(sc, si, i + 1, mg, env, log, sc.frames[i + 1]);
    log.length = 0;
  }
}

const bodies = ['block', 'microscope', 'doorblock', 'synchro', 'keypad', 'lock'];
const bodyOf = (idx) => bodies[[0, 0, 1, 1, 2, 3, 3, 4, 4, 4, 5][idx]];

V.scenarios.forEach((sc, si) => {
  if (only !== null && sc.idx !== only) return;
  test(`pack 4 minigame idx ${sc.idx} (${bodyOf(sc.idx)}) scenario #${si}: ${sc.steps.length} frames match the native object`, () => {
    replay(sc, si);
  });
});

// ---- native instruction words of the minigame hand-off (op 34 -> object -> verdict), libroomofprey4.arm32 (text file offset == address) ----
import { fileURLToPath } from 'node:url';
import nodePath from 'node:path';

const PINS = [
  [0x89810, 0xe59020f0], // FinishMiniGame entry
  [0x89840, 0xeb002124], // FinishMiniGame: bl GameData::TimerPause(gd, 1) (the timer resumes)
  [0x89848, 0xebffec05], // FinishMiniGame: bl FreeMiniGame
  [0x89850, 0xebffebe4], // FinishMiniGame: bl StopScript
  [0x89854, 0xe3560000], // FinishMiniGame: cmp r6,#0 (the win argument)
  [0x89860, 0xe5d420f6], // FinishMiniGame: ldrb r2,[r4,#0xf6] (lose -> d9)
  [0x89874, 0xe5d420f5], // FinishMiniGame: ldrb r2,[r4,#0xf5] (win -> d8)
  [0xafbb8, 0xe59f3054], // MiniGame::onReleasedComponent entry
  [0xafbbc, 0xe3510013], // onReleasedComponent: cmp r1,#0x13 (the HUD back button)
  [0xafbdc, 0xe5d337c4], // onReleasedComponent: ldrb [ev+0x7c4] (the menu gate)
  [0xafc00, 0xeb00665b], // onReleasedComponent: bl SoundMgr::PlaySound(0x656)
  [0xafc10, 0xeaff66fe], // onReleasedComponent: b FinishMiniGame(false) (no Result latch)
  [0xafc1c, 0xe5d0c00e], // MiniGame_Result entry (latch +0xe)
  [0xafc48, 0xeaff66f0], // MiniGame_Result: b FinishMiniGame
  [0x84864, 0xe92d4070], // FreeMiniGame entry
  [0x8b838, 0xe5d430d9], // op34 case: ldrb r3,[r4,#0xd9]
  [0x8b840, 0xe5c420f5], // op34 case: strb r2,[r4,#0xf5] (d8)
  [0x8b844, 0xe5c430f6], // op34 case: strb r3,[r4,#0xf6] (d9)
  [0x894d8, 0xe3a00fd6], // TickEvent op 34: new MiniGame (0x358)
  [0x89518, 0xeb00a46c], // TickEvent op 34: bl MiniGame_Initialize
  [0x89548, 0xeb0021e2], // TickEvent op 34: bl GameData::TimerPause(gd, 0) (the timer pauses)
  [0x8716c, 0xe5d437c5], // TickMovie[34] arm @0x8716c
];

test('minigame hand-off: the native instruction words the host contract is pinned to', () => {
  const bin = readFileSync(nodePath.join(nodePath.dirname(fileURLToPath(import.meta.url)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  for (const [addr, word] of PINS) assert.equal(bin.readUInt32LE(addr), word, `0x${addr.toString(16)}`);
});

test('minigame hand-off: MiniGame::onReleasedComponent gives the game up through FinishMiniGame(false) only for comp 0x13 and a menu gate <= 0', () => {
  const log = [];
  const sc = V.scenarios.find((s) => s.idx === 2);
  const env = makeEnv(sc, V.gbm, SEQS, log);
  const mg = new MiniGame4(env);
  mg.initialize(sc.idx, null);
  log.length = 0;
  for (const [comp, gate, fires] of [[0x13, 0, true], [0x13, 0x7f, false], [0x13, 0x80, true], [0x13, 1, false], [0x16, 0, false], [0x12, 0, false]]) {
    log.length = 0;
    env.setMenuGate(gate);
    mg.onReleasedComponent(comp);
    assert.deepEqual(log.filter((e) => e[0] === 'V'), fires ? [['V', 0]] : [], `comp 0x${comp.toString(16)} gate 0x${gate.toString(16)}`);
    if (fires) assert.deepEqual(log.filter((e) => e[0] === 'S'), [['S', 0x656, 1, 0]]);
  }
});
