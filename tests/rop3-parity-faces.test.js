// [rop3-parity-faces] The op49/op50 dialogue face machine + the name box,
// replayed against the Unicorn run of guest3.arm32
// (tools/rop-audit/rop3-faces-cpu.py): EventMgr_setTextBoxWithFace @0x43c04,
// setTextBoxCenterFace @0x43b74, releaseFaceAll @0x43618,
// releaseAllFaceData @0x436e0, setTalkerMotion @0x417ec, PauseText @0x41a78,
// drawNormalFace @0x48494 (+ setBright @0x483e8) and drawNameBox @0x46f88,
// over EVERY face-bearing script chunk of public/assets3/maps.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP3FaceState, rop3FaceSetWithFace, rop3FaceSetCenter, rop3FaceReleaseAll, rop3FaceReleaseAllData,
  rop3FaceTalkerMotion, rop3FacePause, rop3FaceDraw, rop3FaceNameBoxArgs, rop3NameBoxPlan, rop3RealCharImgIdx,
  rop3FaceResourceNames,
} from '../src/render/rop3/faces.js';
import { rop3OpenTextBox, rop3TextBoxTick, rop3TextBoxKey, rop3TextBoxWidth, ROP3_TALK_SPEED } from '../src/render/rop3/textbox.js';
import { parseSpriteRecord3, getMaxFrame3 } from '../src/resources/rop3/sprites.js';
import { drawSpriteCell3 } from '../src/render/rop3/sprite.js';
import { containerImages3 } from '../src/render/rop3/room.js';
import { rop3BattleStart } from '../src/render/rop3/battle.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { rop3RealCharImgIdx as vmRealCharImgIdx } from '../src/game/rop3/vm-rop3.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = resolve(ROOT, 'tests/fixtures/rop3-parity-faces/native-vectors.json');
const SPRITES = resolve(ROOT, 'public/assets3/sprites.json');
const skip = !existsSync(FIX) || !existsSync(SPRITES);

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const u8 = (v) => v & 0xff;
const LCD_W = 240;
const LCD_H = 400;

function loadMaxFrame() {
  const sp = JSON.parse(readFileSync(SPRITES, 'utf8'));
  const recs = {};
  for (let f = 0; f < 12; f += 1) {
    const name = rop3FaceResourceNames(f).sprite; // EventMgr_loadFace @0x43aac: 09/10 keep their own SPR
    const e = sp.sprites.find((x) => x.name === name && typeof x.payloadHex === 'string');
    recs[f] = parseSpriteRecord3(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), e.name);
  }
  return (face, action) => getMaxFrame3(recs[face], action, 0);
}

/** One chunk through the port, in the harness's frame protocol. */
function replay(seq, texts, names, maxFrame) {
  const st = createRoP3FaceState();
  rop3FaceReleaseAll(st);
  const pdir = { last: -1, side: 0 };
  let mf = seq.start;
  const runs = [];
  const nameText = (src) => (src.kind === 'char' ? names[`char:${src.id}`] : names[`text:${src.bank}:${src.index}`]);
  for (const [op, ...operands] of seq.ops) {
    const slotsOf = (bd) => [...st.slots.slice(0, 7), ...st.slots.slice(9, 16), st.d8, st.be, bd];
    if (op === 51) {
      rop3FaceReleaseAllData(st);
      // bytes 6..8 of a released slot are uninitialised stack natively (@0x43704-0x43714): unread
      runs.push([op, operands, -1, [[...st.slots.slice(0, 6), ...st.slots.slice(9, 15)]]]);
      continue;
    }
    const ti = (runs.length + seq.n) % texts.length;
    // EventMgr_initTextBox @0x48b8c: +0xd8 = 0, +0xbd = 0xff
    st.d8 = 0;
    let bd = 0xff;
    let textOp = op;
    if (op === 49 || op === 50) {
      bd = u8(operands[0]);
      const args = { face: rop3RealCharImgIdx(operands[0]), raw: s8(operands[0]), motion: s8(operands[1]), cx: LCD_W >> 1 };
      if (op === 49) rop3FaceSetWithFace(st, args); else rop3FaceSetCenter(st, args);
    } else {
      bd = u8(op === 52 ? operands[1] : operands[0]);
      const sid = s8(bd);
      if (pdir.last === -1) { pdir.side = 1; pdir.last = sid; } else if (pdir.last !== sid) { pdir.side = pdir.side - 1 !== 0 ? 1 : 0; pdir.last = sid; }
    }
    const tb = rop3OpenTextBox({ raw: texts[ti], op: textOp, mode: 0, maxLines: 3, width: rop3TextBoxWidth({ mode: 0, op: textOp, textAuto: false, battleFace: false }, LCD_W) });
    const frames = [];
    let afterFull = 0;
    for (let f = 0; f < 80; f += 1) {
      const frame = mf;
      mf += 1; // the harness spends the frame whose tickMovie finds the box closed
      if (tb.closed) break;
      const rec = [];
      const r = rop3TextBoxTick(tb, {
        beforeDraw: (t) => {
          if ((op === 49 || op === 50) && bd !== 0xff) {
            for (const c of rop3FaceDraw(st, {
              frame, cy: LCD_H >> 1, speaker: bd, typing: t.cursor < t.pageLen, paused: t.pauseState === 1,
              speed: t.speed, speedCount: t.speedCount, talkSpeed2: ROP3_TALK_SPEED[2], maxFrame,
            })) {
              if (c.kind === 'bright') rec.push(['bright', c.face, c.level]);
              else rec.push(['sp', c.face, c.action, c.cell, c.x, c.y, c.flags, c.ret]);
            }
          }
        },
      });
      // drawTextFrame (after the walk's setTalkerMotion / PauseText): the name box
      for (const v of r.looks ?? []) rop3FaceTalkerMotion(st, v);
      if (r.pauseHit) rop3FacePause(st, true);
      const nb = rop3FaceNameBoxArgs(st, { op, speaker: bd, pdirSide: pdir.side });
      if (nb) {
        const plan = rop3NameBoxPlan({ ...nb, boxY: LCD_H - 0x4b, lcdW: LCD_W, artW: 77, artH: 22, heroChar: 0 });
        rec.push(['nbEff', plan.art.x, plan.art.y, 16, plan.art.mode, 0, 5, 9]);
        const t = plan.text;
        rec.push(['nbText', t.x, t.y, nameText(t.source), t.outline, t.anchor, t.source.flag, t.color]);
      }
      const row = [frame, tb.cursor, tb.pageLen, tb.pauseState, rec, slotsOf(bd), [...st.bright], 0];
      let press = false;
      if (tb.pauseState === 1) press = true;
      else if (tb.cursor >= tb.pageLen) { afterFull += 1; press = afterFull >= 4; }
      if (press) {
        const k = rop3TextBoxKey(tb);
        if (k === 'unpause') rop3FacePause(st, false);
        row[7] = 1;
      }
      frames.push(row);
    }
    runs.push([op, operands, ti, frames]);
  }
  return runs;
}

test('rop3 faces: getRealCharImgIdx @0x41590 (>200 +0x38, >100 -100, >50 -50, s8 % 12)', () => {
  const native = (c) => { c &= 0xff; if (c > 200) c = (c + 0x38) & 0xff; else if (c > 100) c -= 100; else if (c > 50) c -= 50; return s8(c) % 12; };
  for (let c = 0; c < 256; c += 1) {
    assert.equal(rop3RealCharImgIdx(c), native(c), `char ${c}`);
    assert.equal(vmRealCharImgIdx(c), native(c), `vm-rop3 char ${c}`);
  }
  assert.equal(rop3RealCharImgIdx(101), 1);
  assert.equal(rop3RealCharImgIdx(203), 3);
  assert.equal(rop3RealCharImgIdx(55), 5);
});

test('rop3 faces: every face chunk replays the native face/name-box frames', { skip }, () => {
  const nv = JSON.parse(readFileSync(FIX, 'utf8'));
  const maxFrame = loadMaxFrame();
  let frames = 0;
  nv.seqs.forEach((seq, n) => {
    const runs = replay({ ...seq, n }, nv.texts, nv.names, maxFrame);
    if (seq.runs) {
      // structural diff first (readable failure) on the full-trace subset
      seq.runs.forEach((nr, k) => {
        const jr = runs[k];
        assert.equal(jr[0], nr[0]);
        if (nr[0] === 51) { assert.deepEqual(jr[3][0], nr[3][0], `seq ${n} op51 slots`); return; }
        assert.equal(jr[3].length, nr[3].length, `seq ${n} run ${k} frame count`);
        nr[3].forEach((row, i) => {
          const j = jr[3][i];
          assert.deepEqual(j.slice(0, 4), row.slice(0, 4), `seq ${n} run ${k} frame ${i} textbox`);
          assert.deepEqual(j[4], row[4], `seq ${n} run ${k} frame ${i} draws`);
          assert.deepEqual(j[5], row[5], `seq ${n} run ${k} frame ${i} slots`);
          assert.deepEqual(j[6], row[6], `seq ${n} run ${k} frame ${i} bright cache`);
          assert.equal(j[7], row[7], `seq ${n} run ${k} frame ${i} key`);
        });
      });
    }
    const sha = createHash('sha1').update(JSON.stringify(runs)).digest('hex');
    assert.equal(sha, seq.sha1, `seq ${n} (scene ${seq.scene} chunk ${seq.chunk}) trace sha1`);
    for (const r of runs) frames += r[3].length;
  });
  assert.ok(nv.seqs.length >= 700 && frames > 50000, `${nv.seqs.length} chunks / ${frames} frames`);
});

test('rop3 faces: the name box sources resolve to the native strings (catalogs.json / t/T_GAME)', { skip }, async () => {
  const { loadRoP3Catalogs, getCharName } = await import('../src/resources/rop3/catalogs3.js');
  const nv = JSON.parse(readFileSync(FIX, 'utf8'));
  const cat = loadRoP3Catalogs(JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/catalogs.json'), 'utf8')));
  const banks = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/content.json'), 'utf8')).textBanks; // the host's t/T_GAME (rop3.pack3.contentJson)
  let n = 0;
  for (const [k, v] of Object.entries(nv.names)) {
    const [kind, a, b] = k.split(':');
    if (kind === 'char') {
      if (Number(a) >= 12) continue; // d/DI_00 has 12 rows (ids the corpus names: 0..11; 0x33..0x3d / >0x63 go to t/T_GAME)
      assert.equal(getCharName(cat, Number(a)), v, k);
    } else {
      if (Number(b) >= 14) continue; // t/T_GAME has 14 entries (drawNameBox reaches 0, 3..12)
      assert.equal(banks['t/T_GAME']?.entries?.[Number(b)], v, k);
    }
    n += 1;
  }
  assert.ok(n > 10);
  // the drawer per id (EventMgr_drawNameBox @0x47200-0x473fc)
  const src = (id) => rop3NameBoxPlan({ id, side: 0, boxY: 325, lcdW: 240, artW: 77, artH: 22, heroChar: 0 }).text.source;
  assert.deepEqual(src(0xca), { kind: 'char', id: 8, drawer: 'item', flag: 1 });
  assert.deepEqual(src(0x35), { kind: 'text', bank: 3, index: 6, drawer: 'hf', flag: -1 });
  assert.deepEqual(src(0x3d), { kind: 'text', bank: 3, index: 12, drawer: 'hf', flag: -1 });
  assert.deepEqual(src(101), { kind: 'text', bank: 3, index: 0, drawer: 'item', flag: 0 });
});

test('rop3 battle: every op44/45/46/47/87/88 window replays drawBattleFace / drawBattleText / drawBattleGra / drawBattleSelect', { skip: !existsSync(resolve(ROOT, 'tests/fixtures/rop3-parity-faces/battle-vectors.json')) }, async () => {
  const BV = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-faces/battle-vectors.json'), 'utf8'));
  const nv = JSON.parse(readFileSync(FIX, 'utf8'));
  const BT = await import('../src/render/rop3/battle.js');
  const maxFrame = loadMaxFrame();
  const [sx, sy, sw, sh] = BV.source.show;
  const nameText = (src) => (src.kind === 'char' ? nv.names[`char:${src.id}`] : nv.names[`text:${src.bank}:${src.index}`]);
  const CX = LCD_W >> 1;
  const CY = LCD_H >> 1;
  const gbm = [{ w: 74, h: 83 }, { w: 23, h: 65 }];
  let boxes = 0;
  BV.wins.forEach((w, n) => {
    const st = createRoP3FaceState();
    const bt = BT.rop3BattleState(st);
    let mf = w.start;
    let id = -1;
    let mode = 0;
    const runs = [];
    const eRow = () => [bt.e74, bt.e75, bt.e76, bt.e77, bt.e78, bt.e79, bt.e7a, bt.e7b, bt.e7c].map(s8);
    let tb = null;
    let lastPause = 0;
    const frame = (rows) => {
      const fno = mf;
      mf += 1;
      const rec = [];
      const env = {
        frame: fno, cx: CX, cy: CY, lcdW: LCD_W, lcdH: LCD_H, show: { y: sy, h: sh }, gbm, maxFrame, heroChar: 0,
      };
      const draw = (t) => {
        if (bt.e74) {
          const y = mode === 9 ? CY - 0x5d : LCD_H - 0x4b;
          rec.push(...BT.rop3BattleFace(st, {
            ...env, y, talking: id >= 0, typing: t ? t.cursor < t.pageLen : false, paused: t ? t.pauseState === 1 : false,
            cursor: t ? t.cursor : 0, start: t ? t.pageStart : 0, width: t ? t.width : 0,
          }));
        }
        if (bt.e75) rec.push(...BT.rop3BattleSelectDraw(st, env));
      };
      let r = null;
      if (tb && !tb.closed) r = rop3TextBoxTick(tb, { beforeDraw: draw });
      else draw(null);
      for (const v of r?.looks ?? []) rop3FaceTalkerMotion(st, v);
      for (const x of rec) if (x[0] === 'nbText') x[3] = nameText(x[3]);
      const row = [fno, tb ? tb.cursor : 0, tb ? tb.pageLen : 0, tb ? tb.pauseState : lastPause, rec, eRow(), [...st.slots], st.d8, mode, id, [...st.cell], st.loaded.map((v) => (v ? 1 : 0))];
      rows.push(row);
      return row;
    };
    w.ops.forEach((o, k) => {
      const [op, ...operands] = o;
      if (op === 47) { BT.rop3BattleStart(st); runs.push([47, [], -1, [eRow()]]); return; }
      if (op === 46) { BT.rop3BattleEnd(st); runs.push([46, [], -1, [eRow()]]); return; }
      const rows = [];
      if (op === 44 || op === 45) {
        const ti = (n + k) % BV.texts.length;
        const s = operands.map(s8);
        const set = op === 45
          ? BT.rop3BattleSolo(st, { a: s[0], b: s[1], c: s[2], d: s[3], e: s[4], cx: CX })
          : BT.rop3BattleTwo(st, { a: s[0], b: s[1], c: s[2], d: s[3], e: s[4], f: s[5], g: s[6], cx: CX });
        mode = set.mode;
        id = u8(operands[op === 45 ? 5 : 7]);
        tb = rop3OpenTextBox({ raw: BV.texts[ti], op, mode, maxLines: set.lines, width: rop3TextBoxWidth({ mode, op, textAuto: false, battleFace: set.narrow }, LCD_W) });
        let after = 0;
        for (let f = 0; f < 80; f += 1) {
          const row = frame(rows);
          let press = false;
          if (tb.pauseState === 1) press = true;
          else if (tb.cursor >= tb.pageLen) { after += 1; press = after >= 4; }
          if (press) { const kk = rop3TextBoxKey(tb); if (kk === 'close') id = -1; row.push(1); }
          if (id < 0) { lastPause = tb.pauseState; tb = null; break; } // initBattleTextBox @0x48b10 zeroes +0x90/+0x94/+0x98 (_iPauseState persists)
        }
        boxes += 1;
        runs.push([op, operands, ti, rows]);
      } else {
        BT.rop3BattleSelectOpen(st, { cx: CX });
        for (let f = 0; f < 5; f += 1) frame(rows);
        bt.e75 = 0;
        runs.push([op, operands, -1, rows]);
      }
    });
    // ce (+0xce, slot B byte 6) is op51-style stack garbage after a solo box's releaseAllFaceData: masked
    const mask = (rs) => rs.map(([op, ops, ti, rows]) => [op, ops, ti, rows.map((r) => (r.length >= 12 ? r.map((v, i) => (i === 6 ? v.map((b, j) => (j === 15 ? 0 : b)) : v)) : r))]);
    if (w.runs) {
      const J = mask(runs);
      mask(w.runs).forEach((nr, k) => {
        assert.equal(J[k][0], nr[0]);
        nr[3].forEach((row, i) => {
          const j = J[k][3][i];
          assert.ok(j, `win ${n} run ${k} frame ${i} missing`);
          if (row.length < 12) { assert.deepEqual(j, row, `win ${n} run ${k} e`); return; }
          for (let c = 0; c < row.length; c += 1) assert.deepEqual(j[c], row[c], `win ${n} run ${k} (op ${nr[0]}) frame ${i} col ${c}`);
          assert.equal(j.length, row.length, `win ${n} run ${k} frame ${i} key`);
        });
        assert.equal(J[k][3].length, nr[3].length, `win ${n} run ${k} frame count`);
      });
    }
    assert.equal(createHash('sha1').update(JSON.stringify(mask(runs))).digest('hex'), w.sha1, `win ${n} (scene ${w.scene}) trace sha1`);
    void sx; void sw;
  });
  assert.ok(boxes >= 143);
});

test('rop3 faces: the idle-animation frame counter under the real event loop (MainFrame_Process + tickEvent + Render, OK between frames)', { skip: !existsSync(resolve(ROOT, 'tests/fixtures/rop3-parity-faces/faceloop-vectors.json')) }, async () => {
  const LV = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-faces/faceloop-vectors.json'), 'utf8'));
  const { createRoP3EvtClock, rop3EvtClockStep, rop3EvtClockInitTextBox } = await import('../src/render/rop3/faces.js');
  const maxFrame = loadMaxFrame();
  let frames = 0;
  for (const c of LV.cases) {
    // the port's schedule (boot.js tickDialogueReveal / completeDialogueReveal)
    const st = createRoP3FaceState();
    rop3FaceReleaseAll(st);
    const clock = createRoP3EvtClock();
    clock.n = c.start;
    const rows = [];
    let k = 0;
    let tb = null;
    let fresh = false;
    let after = 0;
    let bd = 0xff;
    for (let guard = 0; guard < 400; guard += 1) {
      const n = rop3EvtClockStep(clock);
      if (!tb || tb.closed) { // the interpreter sets the next box after tickMovie
        if (k >= c.script.length) break;
        const [op, a, m, textId] = c.script[k]; k += 1; void textId;
        bd = a & 0xff;
        const args = { face: rop3RealCharImgIdx(a), raw: s8(a), motion: s8(m), cx: LCD_W >> 1 };
        if (op === 49) rop3FaceSetWithFace(st, args); else rop3FaceSetCenter(st, args);
        tb = rop3OpenTextBox({ raw: LV.texts[c.text], op, mode: 0, maxLines: 3, width: rop3TextBoxWidth({ mode: 0, op }, LCD_W) });
        tb.opcode = op;
        fresh = true;
      }
      const rec = [];
      const draw = (t, typingLen) => {
        for (const x of rop3FaceDraw(st, {
          frame: n, cy: LCD_H >> 1, speaker: bd, typing: t.cursor < typingLen, paused: t.pauseState === 1,
          speed: t.speed, speedCount: t.speedCount, talkSpeed2: ROP3_TALK_SPEED[2], maxFrame,
        })) if (x.kind === 'sprite') rec.push(['sp', x.face, x.action, x.cell, x.x, x.y, x.flags, x.ret]);
      };
      let cur;
      let pl;
      if (fresh) {
        fresh = false;
        draw({ cursor: 0, pauseState: tb.pauseState, speed: tb.speed, speedCount: tb.speedCount }, clock.stalePageLen);
        cur = 0; pl = clock.stalePageLen;
      } else {
        const r = rop3TextBoxTick(tb, { beforeDraw: (t) => draw(t, t.pageLen) });
        for (const v of r.looks ?? []) rop3FaceTalkerMotion(st, v);
        if (r.pauseHit) rop3FacePause(st, true);
        cur = tb.cursor; pl = tb.pageLen;
      }
      const row = [n, cur, pl, tb.pauseState, rec, [...st.slots.slice(0, 7), ...st.slots.slice(9, 16)], tb.opcode];
      let press = tb.pauseState === 1;
      if (!press && cur >= pl && pl > 0) { after += 1; press = after >= 3; }
      if (press) {
        after = 0;
        const kk = rop3TextBoxKey(tb);
        if (kk === 'unpause') rop3FacePause(st, false);
        if (kk === 'close') rop3EvtClockInitTextBox(clock, tb.pageLen);
        row.push(1);
      }
      rows.push(row);
    }
    const nat = c.rows.map((r) => r.map((v, i) => (i === 4 ? v.filter((x) => x[0] === 'sp') : v)));
    assert.equal(rows.length, nat.length, `case start ${c.start} text ${c.text}: frame count`);
    nat.forEach((r, i) => assert.deepEqual(rows[i], r, `case start ${c.start} text ${c.text} frame ${i}`));
    frames += rows.length;
  }
  assert.ok(frames > 500);
});

/** [P3-C21 refuted] Guard: the VM-opened battle select paints its faces at the
 *  NATIVE absolute anchor (native d8 = CX + the VM's CX-relative d8), i.e. the
 *  VM's cx:0 convention + boot.paintFaces' lcdW>>1 add must stay ONE-SIDED.
 *  A "fix" that also passes CX at the VM sites would double the anchor and this
 *  test fails loudly. */
function battleStubRenderer() {
  const log = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage(img, x, y) { log.push({ src: img?.__src, x, y }); },
  };
  return { log, renderer: { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16 }; } } };
}

test('the VM-opened battle select paints its faces at the NATIVE absolute anchor (no double CX)', async () => {
  const sprites = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/sprites.json'), 'utf8'));
  const ch01 = sprites.sprites.find((e) => e.name === 's/SPR_CH_01' && typeof e.payloadHex === 'string');
  assert.ok(ch01, 's/SPR_CH_01 staged');
  const rec = parseSpriteRecord3(Uint8Array.from(ch01.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_CH_01');
  for (const e76 of [9, 10]) {
    const { log, renderer } = battleStubRenderer();
    const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
    const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
    const s = boot.session;
    s.loadMap(2);
    rop3BattleStart(s.faces3);
    const bt = s.faces3.bt;
    bt.e76 = bt.mode = e76;
    s.faces3.slots[0] = 1; s.faces3.slots[1] = 0; s.faces3.slots[9] = -1;
    s.faces3.loaded[1] = true;
    s._executeSelect(87, [0, 11, 12, 13, 7], { id: 99 });
    let drawn = 0;
    for (let i = 0; i < 50 && drawn === 0; i += 1) {
      s.faces3.cell[1] = 0;
      log.length = 0;
      const audit = boot.paintBattleFrame({});
      drawn = audit?.drawn ?? 0;
      if (drawn === 0) await new Promise((r) => setTimeout(r, 5));
    }
    assert.ok(drawn > 0, `e76 ${e76}: the face art staged and painted`);
    const recCh = boot.pack3.manifest.recordByName.get('i/MGR_CH_01');
    const chSrc = new Set((recCh.imageIds || []).map((id) => boot.pack3.manifest.imageById.get(id).src));
    const blits = log.filter((b) => chSrc.has(b.src)).map((b) => [b.x, b.y]);
    const expected = drawSpriteCell3(rec, containerImages3((recCh.imageIds || []).map((id) => boot.pack3.manifest.imageById.get(id))), {
      action: 0, dir: 0, cell: 0, x: 120 + s.faces3.d8, y: 200, firstFrame: false,
    }).parts.map((p) => [p.left, p.top]);
    assert.deepEqual(blits, expected, `e76 ${e76}: face blits equal the CX-relative + CX anchor`);
    assert.equal(blits[0][0], e76 === 9 ? 140 : 95, `e76 ${e76}: first part x (140 for CX, 95 for CX+DX[1])`);
    assert.equal(blits[0][1], 115, `e76 ${e76}: first part y`);
    s.wait = null; s.select = null;
  }
});
