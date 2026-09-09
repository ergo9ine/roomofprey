// Pack-4 battle lane: the shipped EventMgr routines (libroomofprey4.arm32) replayed step by step under Unicorn
// (tools/rop-audit/rop4-battle-cpu.py -> tests/fixtures/rop4-parity-battle/vectors.json); the port
// (src/game/rop4/battle4.js) must reproduce the battle window of the EventMgr object and the leaf-call log after every step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { loadBattleVectors, makeBattle, snapshot, crc } from './helpers/rop4-battle-env.js';

const V = loadBattleVectors();
const FULL = process.env.ROP4_BATTLE_FULL && existsSync(process.env.ROP4_BATTLE_FULL)
  ? JSON.parse(readFileSync(process.env.ROP4_BATTLE_FULL, 'utf8')) : null;
const only = process.env.ROP4_BATTLE_ONLY === undefined ? null : Number(process.env.ROP4_BATTLE_ONLY);

const hexBytes = (h) => Buffer.from(h, 'hex');

const COMPS = [0, 1, 2, 3, 4, 5, 6, 0xf, 0x10];

function applyEnv(t, st, sc) {
  const [x, y, w, h, s10, s14] = sc.view;
  t.view.w16(2, x); t.view.w16(4, y); t.view.w16(6, w); t.view.w16(8, h); t.view.w16(0xa, s10); t.view.w16(0xe, s14);
  t.st.cvar = st.cv >>> 0;
  t.st.scene = st.scene;
  t.st.comps = Object.fromEntries(COMPS.map((c, i) => [c, (st.comps >> i) & 1]));
  t.st.sel = st.sel;
  t.st.efont = st.efont;
  t.st.maxf = sc.maxf;
}

function runStep(t, st, sc) {
  applyEnv(t, st, sc);
  for (const [off, hex] of st.pokes ?? []) {
    if (off >= 0x10000) t.gd.copy(off - 0x10000, hexBytes(hex)); else t.b.m.copy(off, hexBytes(hex));
  }
  const a = st.a ?? [];
  switch (st.k) {
    case 'start': t.b.battleStart(...a); return null;
    case 'two': return t.b.setTextBoxBattleTwo(...a);
    case 'end': t.b.battleEnd(a[0]); return null;
    case 'calc': return t.b.calcBattleParam(a[0]);
    case 'gmot': t.b.setBattleGaugeMot(); return null;
    case 'inittb': t.b.initBattleTextBox(); return null;
    case 'rel': t.b.releaseBattle(); return null;
    case 'frame': t.b.postRender(); return null;
    case 'back': t.b.drawBattleBack(); return null;
    case 'check': t.b.loadEyePlay(a[0]); return null;
    case 'sprend': t.b.uiOnSpriteEndFrame(a[0], a[1]); return null;
    default: throw new Error(`unknown step ${st.k}`);
  }
}

V.scenarios.forEach((sc, si) => {
  if (only !== null && si !== only) return;
  test(`pack 4 battle scenario #${si}: ${sc.steps.length} steps match the native EventMgr`, () => {
    const log = [];
    const t = makeBattle(log);
    // the scene-start state the oracle boots (EventMgr::EventMgr + InitValue): see tools/rop-audit/rop4_battle_guest.py boot_em
    t.b.m.copy(0, Buffer.from(sc.boot ?? V.boot, 'hex'));
    sc.steps.forEach((st, i) => {
      log.length = 0;
      const ret = runStep(t, st, sc);
      const snap = snapshot(t.b, t.gd);
      const want = sc.recs[i];
      const where = `scenario #${si} step ${i} (${st.k} ${JSON.stringify(st.a ?? [])})`;
      if (crc(snap) !== want[0] && FULL) {
        const w = Buffer.from(FULL.scenarios[si][i].snap, 'hex');
        const d = [];
        for (let j = 0; j < w.length; j += 1) if (w[j] !== snap[j]) d.push(`+${j}: native ${w[j]} port ${snap[j]}`);
        assert.fail(`${where}: window differs: ${d.slice(0, 16).join('; ')}`);
      }
      assert.equal(crc(snap), want[0], `${where}: battle window crc`);
      const lg = Buffer.from(JSON.stringify(log));
      if (crc(lg) !== want[1] && FULL) {
        const wl = FULL.scenarios[si][i].log;
        const n = Math.max(wl.length, log.length);
        for (let j = 0; j < n; j += 1) {
          if (JSON.stringify(wl[j]) !== JSON.stringify(log[j])) assert.fail(`${where}: log[${j}] native ${JSON.stringify(wl[j])} port ${JSON.stringify(log[j])}`);
        }
      }
      assert.equal(crc(lg), want[1], `${where}: leaf-call log crc`);
      assert.equal(log.length, want[2], `${where}: leaf-call count`);
      if (want[3] !== null) assert.equal(ret, want[3] & 1 ? 1 : 0, `${where}: return value`);
    });
  });
});

// ---- native instruction words the port is pinned to (libroomofprey4.arm32, text file offset == address) ----
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ELF = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const PINS = [
  [0x83320, 0xe92d4ff0], // BattleStart entry
  [0x83330, 0xe5c0c318], // BattleStart: strb 1,[r0,#0x318]
  [0x83354, 0xebfff61b], // BattleStart: bl ReleaseAllFaceData
  [0x83400, 0xe5842394], // BattleStart: str r2,[r4,#0x394] (unconditional: both arms of the [0x3b0] == -1 test reach @0x833d4)
  [0x834b8, 0xe5c40320], // BattleStart: strb r0,[r4,#0x320]
  [0x898ac, 0xe5d037c5], // BattleEnd entry
  [0x898c8, 0x1a00000c], // BattleEnd: bne @0x89900 (skip flag: only the 4 / 5 stores are skipped)
  [0x898fc, 0xe5c03320], // BattleEnd: strb 4,[r0,#0x320]
  [0x89904, 0xebffebb7], // BattleEnd: bl StopScript
  [0x8990c, 0xebffdcdd], // BattleEnd: bl ReleaseBattle (unconditional: states 4 / 5 never reach DrawBattle)
  [0x80c90, 0xe5c05318], // ReleaseBattle: strb 0,[+0x318]
  [0x80ca0, 0xe5c43320], // ReleaseBattle: strb -1,[+0x320]
  [0x89604, 0xe92d47f0], // DrawBattle entry
  [0x8967c, 0x908ff103], // DrawBattle: state jump table
  [0x86be4, 0xea0000cd], // TickMovie[58]
  [0x86be8, 0xea0000ec], // TickMovie[59]
  [0x86bec, 0xea00008e], // TickMovie[60]
  [0x86860, 0xea000079], // MovieSkip[58] -> @0x86a4c
  [0x86864, 0xea000044], // MovieSkip[59] -> @0x8697c (stay)
  [0x86868, 0xea00007d], // MovieSkip[60] -> @0x86a64
  [0x86a64, 0xe5d00320], // MovieSkip case 60: ldrb r0,[r0,#0x320]
  [0x86a6c, 0x83a00000], // movhi r0,#0
  [0x86a70, 0x93a00001], // movls r0,#1  (+0x320 <= 1 -> the intro is skipped)
  [0x8a690, 0xe5d43320], // PostRender battle arm
  [0x89b44, 0xe59f3080], // CalcBattleParam entry
  [0x89bd4, 0xe92d4ff0], // SetTextBox_BattleTwo entry
  [0x7ec98, 0xe59f202c], // SetBattleGaugeMot
  [0x811ac, 0xe92d4ff0], // DrawBattleFace entry
  [0x802c4, 0xe92d41f0], // DrawBattleBack entry
  [0x7f318, 0xe59f303c], // DrawBattleGauge entry
  [0x7f200, 0xe92d41f0], // DrawBattleNameTag entry
  [0x7f28c, 0xe92d41f0], // DrawBattleComponent entry
  [0x8992c, 0xe92d47f0], // UI_OnSpriteEndFrame entry
  [0x89a28, 0xe35a000b], // UI_OnSpriteEndFrame battle arm: cmp sl,#0xb
  [0x89a5c, 0xeaffff92], // UI_OnSpriteEndFrame: b BattleEnd
  [0x80fbc, 0xe59f308c], // LoadEyePlay entry
  [0x81000, 0xe5c010f7], // LoadEyePlay: strb 1,[r0,#0xf7]
  [0x81010, 0xeb01281f], // LoadEyePlay: bl SP_LoadSpriteRes
  [0x81034, 0xe5c45140], // LoadEyePlay: strb r5,[r4,#0x140]
  [0x819e8, 0xe92d4ff0], // DrawEyePlay entry
  [0x81aa8, 0xeb01211f], // DrawEyePlay: bl SP_DrawSpriteEff
  [0x81b00, 0xeafffbba], // DrawEyePlay: b FreeEyePlay
  [0x809f0, 0xe59f3028], // FreeEyePlay entry
  [0x80a18, 0xe5c430f7], // FreeEyePlay: strb 0,[r4,#0xf7]
  [0x8a520, 0xe5d430f7], // PostRender: ldrb r3,[r4,#0xf7]
  [0x8a730, 0xebffdcac], // PostRender: bl DrawEyePlay
];

test('battle lane: the native instruction words the port is transliterated from', () => {
  const bin = readFileSync(ELF);
  for (const [addr, word] of PINS) {
    assert.equal(bin.readUInt32LE(addr), word, `0x${addr.toString(16)}`);
  }
});
