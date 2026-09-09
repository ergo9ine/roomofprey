/**
 * P5-C07 (G-MG-1): form-39 Montage controller + op241 dispatch.
 *
 * Native expectations are read from libmyst.original.arm32 this batch:
 * - Run @0x1672c4 (form 39 @0x1672d8) + SetMontageParam @0x165e48
 *   ([0x274]=p1, [0x270]=-1, [0x278]=p2, [0x27c]=p3).
 * - Correct vector at .rodata 0x27d9ad = 00 04 03 00 01 (memcmp
 *   @0x167156 in the AcceptionDlg Yes handler @0x1670f0, state==2).
 * - Selector counts face/hair/eye/nose/mouth = 3/6/5/4/4
 *   (@0x166c48/@0x166b8c/@0x166acc/@0x166a0c/@0x166948), wrap in
 *   __ChangeMotagePart @0x1668a0, step sound 51; OK 53 / Cancel 52 /
 *   Testimony 49 / Yes 54 / No 55; leaving edit state 0 plays 48.
 * - Shipped launcher block 131003 carries (11, 11, 12): Yes match OR
 *   mismatch fires 11, cancel-confirm fires 12.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP5Montage,
  roP5MontageAction,
  roP5MontageTick,
  roP5MontagePress,
  roP5MontagePaintOps,
  roP5MontageControls,
  roP5MontageSurface,
  roP5MontageControlAt,
  ROP5_MONTAGE_PARTS,
  ROP5_MONTAGE_CORRECT,
  ROP5_MONTAGE_STATE,
} from '../src/ui/rop5/mg-montage.js';
import { rop5MontageFormGeometry } from '../src/game/rop5/boot.js';
import { parseRoP5Tables } from '../src/game/rop5/tables.js';
import { minigameHost, readMinigameBytes, mgU16, mgU32 } from './helpers/rop5-minigame-host.js';
import {
  createRoP5Session,
  ROP5_VM_UNIMPLEMENTED,
  ROP5_VM_WAITS,
} from '../src/game/rop5/vm.js';
import { ROP5_OPCODES } from '../src/game/rop5/opcodes.js';

const PARAMS = { match: 11, mismatch: 11, cancel: 12 }; // block 131003

function opened(params = PARAMS) {
  // Native entry is immediate (OnConstruct -> state 1, no fade): the
  // helper just builds the form.
  return createRoP5Montage(params);
}
const act = (v, action) => roP5MontageAction(v, action).state;
const sounds = (v, action) => roP5MontageAction(v, action).sounds;
function closed(v) {
  let out = v;
  for (let i = 0; i < 12 && !out.finished; i += 1) out = roP5MontageTick(out);
  return out;
}

describe('montage controller (form 39, native-derived)', () => {
  it('selector counts and correct vector match the native bytes', () => {
    assert.deepEqual(ROP5_MONTAGE_PARTS.map((p) => [p.id, p.count]), [
      ['face', 3], ['hair', 6], ['eye', 5], ['nose', 4], ['mouth', 4],
    ]);
    assert.deepEqual([...ROP5_MONTAGE_CORRECT], [0, 4, 3, 0, 1]); // @0x27d9ad
    const v = createRoP5Montage(PARAMS);
    assert.equal(v.form, 39); // @0x1672d8
    assert.deepEqual(v.picks, [-1, -1, -1, -1, -1]); // ctor @0x165af4
    assert.equal(v.result, -1); // SetMontageParam @0x165e52
  });

  it('opens directly in INTRO (OnConstruct @0x16688e; state 5 unreachable)', () => {
    // Ctor seeds (@0x165ae4/0x165b08/0c) + tail ChangeState(1): alpha 0,
    // prev -1, interactive from the first frame. All 9 ChangeState call
    // sites pass 1/4/2/3/prev/6/0 — none passes 5, so there is NO
    // opening fade (the earlier 11-frame entry was invented; audit A-01).
    const v = createRoP5Montage(PARAMS);
    assert.equal(v.state, ROP5_MONTAGE_STATE.INTRO);
    assert.equal(v.prev, -1);
    assert.equal(v.alpha, 0);
    const r = roP5MontageAction(v, { type: 'part', part: 0, dir: 1 });
    assert.deepEqual(r.sounds, [51], 'first-frame part step accepted (sound 51)');
    assert.equal(r.state.picks[0], 0);
  });

  it('close fade runs exactly 11 ticks from alpha 0 (entry @0x166238)', () => {
    let v = opened();
    v = act(v, { type: 'ok' });
    v = act(v, { type: 'yes' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.CLOSE_FADE);
    assert.equal(v.alpha, 0, 'entering 6 seeds alpha 0');
    let ticks = 0;
    while (!v.finished && ticks < 20) { v = roP5MontageTick(v); ticks += 1; }
    assert.equal(ticks, 11); // 0->100 by 10s, fire on the 11th (@0x1662aa)
    assert.equal(v.fired, 11);
  });

  it('part steps wrap both ways; the first step clamps unset picks to 0', () => {
    let v = opened();
    // Right from unset (-1) lands on 0 (@0x1668a0 next leg).
    let r = roP5MontageAction(v, { type: 'part', part: 1, dir: 1 });
    assert.deepEqual(r.sounds, [51]); // step sound @0x166b9e (0x33)
    v = r.state;
    assert.equal(v.state, ROP5_MONTAGE_STATE.EDIT); // 1 -> 0 on first change
    assert.deepEqual(v.picks, [0, 0, 0, 0, 0]); // clamp @0x1661c0
    // Left from 0 wraps to count-1; right from count-1 wraps to 0.
    v = act(v, { type: 'part', part: 0, dir: 0 });
    assert.equal(v.picks[0], 2); // face count 3 -> last index 2
    v = act(v, { type: 'part', part: 0, dir: 1 });
    assert.equal(v.picks[0], 0);
    // Hair (count 6): walk to the last, then wrap.
    for (let i = 0; i < 5; i += 1) v = act(v, { type: 'part', part: 1, dir: 1 });
    assert.equal(v.picks[1], 5);
    v = act(v, { type: 'part', part: 1, dir: 1 });
    assert.equal(v.picks[1], 0);
  });

  it('left from the untouched board wraps to the last variant', () => {
    // In INTRO (no clamp yet) a left step reads pick -1 -> count-1, then
    // entering EDIT clamps the OTHER unset picks (@0x1668a0 + @0x1661c0).
    const v = act(opened(), { type: 'part', part: 4, dir: 0 });
    assert.equal(v.picks[4], 3); // mouth count 4 -> index 3
    assert.deepEqual(v.picks.slice(0, 4), [0, 0, 0, 0]);
  });

  it('OK then Yes with the correct board fires the match script (sound 54)', () => {
    let v = opened();
    v = act(v, { type: 'part', part: 0, dir: 1 }); // clamp -> [0,0,0,0,0]
    for (let i = 0; i < 4; i += 1) v = act(v, { type: 'part', part: 1, dir: 1 }); // hair 4
    for (let i = 0; i < 3; i += 1) v = act(v, { type: 'part', part: 2, dir: 1 }); // eye 3
    v = act(v, { type: 'part', part: 4, dir: 1 }); // mouth 1
    assert.deepEqual(v.picks, [...ROP5_MONTAGE_CORRECT]);
    assert.deepEqual(sounds(v, { type: 'ok' }), [48, 53]); // leave-edit + OKBtn
    v = act(v, { type: 'ok' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.ACCEPT_OK);
    assert.deepEqual(sounds(v, { type: 'yes' }), [54]);
    v = closed(act(v, { type: 'yes' }));
    assert.equal(v.finished, true);
    assert.equal(v.result, 11);
    assert.equal(v.fired, 11); // match leg [0x274]
  });

  it('OK then Yes with a wrong board fires the mismatch script', () => {
    const v0 = createRoP5Montage({ match: 21, mismatch: 22, cancel: 23 });
    let v = v0;
    for (let i = 0; i < 11 && v.state === ROP5_MONTAGE_STATE.OPEN_FADE; i += 1) v = roP5MontageTick(v);
    v = act(v, { type: 'ok' }); // untouched board: picks still -1 (no clamp leg ran)
    v = closed(act(v, { type: 'yes' }));
    assert.equal(v.fired, 22); // memcmp vs 00 04 03 00 01 fails -> [0x278]
    // With shipped (11,11,12) both Yes legs agree:
    let s = opened();
    s = act(s, { type: 'ok' });
    s = closed(act(s, { type: 'yes' }));
    assert.equal(s.fired, 11);
  });

  it('Cancel then Yes fires the cancel script; No returns to editing', () => {
    let v = opened();
    v = act(v, { type: 'part', part: 0, dir: 1 }); // -> EDIT (state 0)
    assert.deepEqual(sounds(v, { type: 'cancel' }), [48, 52]); // leave-edit + CancelBtn
    v = act(v, { type: 'cancel' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.ACCEPT_CANCEL);
    assert.deepEqual(sounds(v, { type: 'no' }), [55]);
    v = act(v, { type: 'no' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.EDIT); // back to prev [0x266]
    assert.equal(v.finished, false);
    assert.equal(v.result, -1);
    v = act(v, { type: 'cancel' });
    v = closed(act(v, { type: 'yes' })); // state!=2 leg -> [0x27c]
    assert.equal(v.fired, 12);
  });

  it('No after OK keeps the board and verdicts nothing', () => {
    let v = opened();
    v = act(v, { type: 'part', part: 1, dir: 1 });
    v = act(v, { type: 'ok' });
    v = act(v, { type: 'no' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.EDIT);
    assert.equal(v.result, -1);
    assert.equal(v.finished, false);
  });

  it('testimony opens and its Check (sound 50) returns to the previous state', () => {
    let v = opened();
    assert.deepEqual(sounds(v, { type: 'testimony' }), [49]); // from INTRO: no leave-edit leg
    v = act(v, { type: 'testimony' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
    assert.deepEqual(sounds(v, { type: 'testimony-check' }), [50]); // 0x32 @0x16612c
    v = act(v, { type: 'testimony-check' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.INTRO);
  });

  it('paint ops draw the board on the hit-test rects (port presentation)', async () => {
    const { roP5MontagePaintOps } = await import('../src/ui/rop5/mg-montage.js');
    const { planRoP5Scene, paintRoP5Scene } = await import('../src/render/rop5/scene.js');
    const v = opened();
    const ops = roP5MontagePaintOps(v, 960, 640);
    assert.ok(ops.length >= 20, `board cells + buttons painted (${ops.length} ops)`);
    assert.ok(ops.every((o) => o.kind === 'rect' && o.stage === 'uiOverlay'));
    const ok = roP5MontageSurface(v, 960, 640).controls.find((c) => c.id === 'ok');
    assert.ok(ops.some((o) => o.el.box.x === ok.rect.x && o.el.box.y === ok.rect.y
      && o.el.box.w === ok.rect.w && o.el.box.h === ok.rect.h), 'paint box == hit rect (ok)');
    // Through the real scene painter with a recording ctx: pixels land.
    const plan = planRoP5Scene({ viewW: 960, viewH: 640, fx: ops });
    const fills = [];
    const ctx = {
      fillStyle: '', globalAlpha: 1,
      fillRect: (x, y, w, h) => fills.push([x, y, w, h]),
      save() {}, restore() {}, translate() {},
    };
    const assets = { imageAt: () => null, measure: () => ({ w: 0 }) };
    const painted = paintRoP5Scene(ctx, plan, assets);
    assert.ok(painted >= 20 && fills.length >= 20, `painted ${painted} rects`);
    // Accept dialog paints its Yes/No boxes too.
    const dlg = act(v, { type: 'ok' });
    const dops = roP5MontagePaintOps(dlg, 960, 640);
    const yes = roP5MontageSurface(dlg, 960, 640).controls.find((c) => c.id === 'yes');
    assert.ok(dops.some((o) => o.el.box.x === yes.rect.x && o.el.box.y === yes.rect.y), 'yes box painted');
  });

  it('controls follow the state; hit test reads the live surface', () => {
    const v = opened();
    const surf = roP5MontageSurface(v, 960, 640);
    assert.deepEqual(surf.counts, [3, 6, 5, 4, 4]);
    assert.ok(surf.controls.some((c) => c.id === 'ok'));
    assert.equal(roP5MontageControlAt(v, 800, 568, 960, 640)?.id, 'ok');
    assert.equal(roP5MontageControlAt(v, 10, 10, 960, 640), null);
    const dlg = act(v, { type: 'ok' });
    assert.deepEqual(roP5MontageSurface(dlg, 960, 640).controls.map((c) => c.id), ['yes', 'no']);
  });

  it('actions outside their state are silent no-ops, never verdicts', () => {
    const v = opened();
    const r = roP5MontageAction(v, { type: 'yes' }); // no dialog open
    assert.equal(r.state, v);
    assert.deepEqual(r.sounds, []);
    assert.equal(v.finished, false);
  });
});

/* ---- VM dispatch (synthetic chunk, the rop5-vm.test builder shape) ---- */
const here = path.dirname(fileURLToPath(import.meta.url));
const fix = path.join(here, 'fixtures', 'rop5-vm');
const smeta = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
const sbin = fs.readFileSync(path.join(here, 'fixtures', 'rop5-script', 'streams.bin'));
const realChunk = (i) => {
  const e = smeta[i];
  return { bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
};
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
const patchArgs = (patches, len = 0) => {
  let need = len;
  for (const [off, w] of patches) need = Math.max(need, off + WW[w]);
  const a = new Array(need).fill(0);
  for (const [off, w, v] of patches) {
    const bs = w === 'u32' ? u32le(v) : u16le(v);
    if (WW[w] === 1) a[off] = v & 0xff;
    else for (let i = 0; i < bs.length; i += 1) a[off + i] = bs[i];
  }
  return a;
};
const buildChunk = (blocks) => {
  const out = [];
  let prevFwd = -1;
  const push = (op, arg, f4, f5, f6, argc) => {
    const fwd = arg.length;
    const bwd = prevFwd < 0 ? 0 : prevFwd;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, f4, f5, f6, argc, ...arg);
    prevFwd = fwd;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 0, 0, 0, 1);
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      const row = ROP5_OPCODES[c.op];
      const minFwd = Math.max(0, ...(row.av ?? []).map(([w, off]) => off + WW[w] - 8));
      while (arg.length < minFwd) arg.push(0);
      push(c.op, arg, c.f4 ?? 0, c.f5 ?? 0, c.f6 ?? 0, Math.max(0, row.argc));
    }
  }
  const bank = out.length;
  const bytes = new Uint8Array(bank + 1);
  bytes.set(out, 0);
  return { bytes, bank, count: blocks.length };
};
const stub = () => ({
  getMainCharacter: () => 0, setMainCharacter: () => 0, getSwitchCollData: () => 0,
  getSwitchClearChapter: () => 0, checkCursor: () => 0, isHaveItemIdx: () => 0,
  getSwitchExtra: () => 0, getSwitchEvent: () => 0, setSwitchEvent: () => 0,
  getSelectPrecheck: () => ({ a: 0, b: 0 }), isItemCursorState: () => false,
  getItemCursor: () => 0, readMgrByte: () => 0, getLoadingGuard: () => 1,
  isFormType1Open: () => false, isInquiryFormOpen: () => false,
  getSwitchGoalIdx: () => 0, getSwitchGoalShown: () => 0, setSwitchGoalShown: () => {},
  getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
  setSwitchGoalState: () => {}, getSwitchNetGuard: () => 0, startBigGoalIdx: () => {},
  getTalkCharBefMotData: () => 0,
});

describe('op241 VM dispatch (P5-C07)', () => {
  it('is dispatched, parks on minigame-montage, and fires via resolveMinigameMontage', () => {
    assert.ok(!ROP5_VM_UNIMPLEMENTED[241]);
    assert.equal(ROP5_VM_WAITS['minigame-montage'], 'resolveMinigameMontage');
    void fs; void fix;
    const chunk3 = buildChunk([{
      id: 1611,
      cmds: [
        { op: 241, args: patchArgs([[0, 'u32', 11], [4, 'u16', 11], [6, 'u16', 12]]) },
        { op: 2 },
      ],
    }, { id: 1711, cmds: [{ op: 125, args: patchArgs([[0, 'u32', 30]]) }, { op: 26 }] }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: stub(),
      rng: () => 0,
    });
    s.fireBlock(1611);
    const t = s.tick(1000);
    assert.equal(t.state, 'busy');
    assert.deepEqual(s.waits(), ['minigame-montage']); // Montage::Proc @0x165a8c
    const evs = s.takeEvents().filter((e) => e.k === 'minigame' && e.op === 241);
    assert.deepEqual(evs.map((e) => [e.formId, e.params.p0, e.params.p1, e.params.p2]), [[39, 11, 11, 12]]);
    s.loadDefOffset(1700, true);
    s.resolveMinigameMontage(11); // close fade fired [0x270] = 11
    let done;
    for (let i = 0; i < 8; i += 1) {
      done = s.tick(1016 + i * 16);
      if (done.waits.includes('delay-frames')) break;
    }
    assert.equal(done.state, 'busy');
    assert.equal(done.block, 1711, 'the locked band still adds; the result fires once');
    assert.deepEqual(done.waits, ['delay-frames'], 'minigame wait was released');
    for (let i = 0; i < 40; i += 1) {
      done = s.tick(1200 + i * 16);
      if (done.state === 'done') break;
    }
    assert.equal(done.state, 'done', 'result and launcher both finish');
  });

  it('a bare release fires nothing (negative-result skip @0x1662b4)', () => {
    const chunk3 = buildChunk([{
      id: 1611,
      cmds: [
        { op: 241, args: patchArgs([[0, 'u32', 11], [4, 'u16', 11], [6, 'u16', 12]]) },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: stub(),
      rng: () => 0,
    });
    s.fireBlock(1611);
    s.tick(1000);
    s.resolveMinigameMontage(null);
    assert.equal(s.tick(1016).state, 'done');
    assert.equal(s.state().finishedBlock, 1611, 'bare release finishes only the launcher');
  });
});

describe('play loop: block 131003 montage scene return', () => {
  it('fires block 131011 with the authored band, lock on or off (audit A-02/A-05)', async () => {
    const { buildDeps, driveBlock } = await import('./fixtures/rop5-vm/regen-seams.mjs');
    const deps = await buildDeps();
    // Native: RunEventScript(11) adds band 131000 -> 131011 whether the
    // definition lock is set or not (@0x150f02-10; the lock @+0x24 gates
    // only the offset write). Seed the authored band both ways: the
    // continuation must be the chapter-2 return, never global block 11.
    for (const locked of [false, true]) {
      const r = driveBlock(deps, 131003, 1600, { offset: 131000, locked });
      assert.equal(r.result, 'done', `locked=${locked}: ${JSON.stringify(r)}`);
      assert.ok((r.answered?.montage ?? 0) >= 2, `montage taps: ${JSON.stringify(r.answered)}`);
      // The seeded walk runs the 131011 chain (502-frame scale per the
      // audit oracle), far beyond the 231-frame global-block-11 walk.
      assert.ok(r.frames > 300, `locked=${locked} frames=${r.frames} (131011 chain, not block 11)`);
    }
    // The census fixture certifies the same seeded record.
    const seams = JSON.parse(fs.readFileSync(path.join(fix, 'seams.json'), 'utf8'));
    const rec = seams.records.find((x) => x.block === 131003);
    assert.equal(rec.result, 'done');
    assert.equal(rec.seeded, 131000, 'census drove 131003 with its owner band');
    assert.equal(rec.seedFrom, 'montage-band');
  }, 120_000);
});

describe('mounted form-39 geometry (audit A-MON-1/2/3)', () => {
  const tables = parseRoP5Tables(readMinigameBytes('blobs/xlsx.png/container.bin'));
  const geoOf = () => rop5MontageFormGeometry(readMinigameBytes, tables, { width: 960, height: 640 });
  const ticks = (v, n) => { let o = v; for (let i = 0; i < n; i += 1) o = roP5MontageTick(o); return o; };
  const ctlIds = (v) => roP5MontageControls(v, 960, 640).map((c) => c.id);

  it('host geometry carries the SET_40 portrait lanes and SET_39 texts', async () => {
    const geo = await geoOf();
    // Ctor CreateSprite lanes (SET_40 +0x4f8 set, data @+0x4fe step 4).
    assert.equal(geo.portraitSet, 456);
    assert.deepEqual([...geo.portrait.face], [6, 7, 8]);
    assert.deepEqual([...geo.portrait.hairBack], [0, 1, 2, 3, 4, 5]);
    assert.deepEqual([...geo.portrait.hairFront], [22, 23, 24, 25, 26, 27]);
    assert.deepEqual([...geo.portrait.eye], [13, 14, 15, 16, 17]);
    assert.deepEqual([...geo.portrait.nose], [18, 19, 20, 21]);
    assert.deepEqual([...geo.portrait.mouth], [9, 10, 11, 12]);
    assert.deepEqual({ ...geo.change }, { set: 455, data: 19 }); // +0x56c/+0x56e
    assert.deepEqual([...geo.texts.parts], ['얼굴형', '머리형', '눈', '코', '입']);
    assert.equal(geo.texts.yes, '예'); // SET_39 +0xb0 (YesBtnText @0x166d94)
    assert.equal(geo.texts.no, '아니오'); // +0xb4 (NoBtnText @0x166d64)
    assert.equal(geo.texts.body.length, 7); // @0x1656b9 draws +0x170..+0x188
    assert.deepEqual(geo.backdrops.map((p) => p.data), [1]);
    assert.deepEqual(geo.overlays.map((p) => p.data), [17, 18, 0]);
  });

  it('entrance clips auto-open testimony at tick 10; Check lands at 30 and closes in 10', async () => {
    const geo = await geoOf();
    let v = createRoP5Montage({ match: 1, mismatch: 11, cancel: 12, geometry: geo });
    v = ticks(v, 9); // arrow/Cancel/Testimony clips: 10 cuts, durations 0
    assert.equal(v.state, ROP5_MONTAGE_STATE.INTRO);
    assert.deepEqual(ctlIds(v), [], 'no touch panel is shown before its clip ends');
    v = ticks(v, 1); // Testimony end @0x16656a -> ChangeState(4)
    assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
    v = ticks(v, 19); // open (12) ends at 21 counting the same-pass tick
    assert.ok(!ctlIds(v).includes('testimony-check'));
    v = ticks(v, 1); // Check clip (10) ends at tick 30
    assert.deepEqual(ctlIds(v), ['testimony-check']);
    const r = roP5MontageAction(v, { type: 'testimony-check' });
    assert.deepEqual(r.sounds, [50]);
    v = ticks(r.state, 9); // close clip: 10 cuts (data22)
    assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
    v = ticks(v, 1);
    assert.equal(v.state, ROP5_MONTAGE_STATE.INTRO, 'close end returns to prev [0x266]');
    assert.ok(ctlIds(v).includes('face-right') && ctlIds(v).includes('cancel'));
    assert.ok(!ctlIds(v).includes('ok'), 'OK waits for the first part change (@0x1661aa)');
  });

  it('dialog clips gate Yes/No and the close fade keeps native counts', async () => {
    const geo = await geoOf();
    let v = createRoP5Montage({ match: 21, mismatch: 22, cancel: 23, geometry: geo });
    v = ticks(v, 30);
    v = roP5MontageAction(v, { type: 'testimony-check' }).state;
    v = ticks(v, 10);
    v = act(v, { type: 'part', part: 0, dir: 1 });
    assert.equal(v.state, ROP5_MONTAGE_STATE.EDIT);
    v = ticks(v, 9);
    assert.ok(!ctlIds(v).includes('ok'), 'OK entrance (10 cuts) still running');
    v = ticks(v, 1);
    assert.ok(ctlIds(v).includes('ok'));
    assert.deepEqual(sounds(v, { type: 'ok' }), [48, 53]);
    v = act(v, { type: 'ok' });
    v = ticks(v, 24); // open 16 (data15) + Yes/No 10 same-pass = 25 total
    assert.deepEqual(ctlIds(v), []);
    v = ticks(v, 1);
    assert.deepEqual(ctlIds(v), ['yes', 'no']);
    v = act(v, { type: 'yes' }); // untouched board -> mismatch
    assert.equal(v.result, 22);
    v = ticks(v, 9); // close clip (data16, 10 cuts)
    assert.equal(v.state, ROP5_MONTAGE_STATE.ACCEPT_OK);
    v = ticks(v, 1);
    assert.equal(v.state, ROP5_MONTAGE_STATE.CLOSE_FADE);
    assert.equal(v.alpha, 10, 'the transition draw already steps the fade');
    v = ticks(v, 9);
    assert.equal(v.alpha, 100);
    assert.equal(v.finished, false);
    v = ticks(v, 1);
    assert.equal(v.finished, true);
    assert.equal(v.fired, 22);
  });

  it('paint emits native portrait layers, labels and pressed/idle arrows', async () => {
    const geo = await geoOf();
    let v = createRoP5Montage({ match: 1, mismatch: 11, cancel: 12, geometry: geo });
    v = ticks(v, 40); // through the auto-testimony (no Check yet: state 4)
    assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
    v = roP5MontageAction(v, { type: 'testimony-check' }).state;
    v = ticks(v, 10);
    v = act(v, { type: 'part', part: 0, dir: 1 }); // picks clamp to zeros
    const ops = roP5MontagePaintOps(v, 960, 640);
    const spr = ops.filter((o) => o.kind === 'sprite');
    assert.deepEqual(
      spr.filter((o) => o.role === 'montage-portrait')
        .map((o) => [o.sprite.setNo, o.sprite.dataIdx]),
      [[456, 0], [456, 6], [456, 13], [456, 18], [456, 9], [456, 22]],
      'hair-back, face, eye, nose, mouth, hair-front @0x1659d4',
    );
    const change = spr.find((o) => o.role === 'montage-part-change');
    assert.deepEqual([change.sprite.setNo, change.sprite.dataIdx, change.sprite.cutIdx], [455, 19, 0]);
    assert.ok(spr.some((o) => o.sprite.dataIdx === 1), 'backdrop frame data1');
    assert.ok(spr.some((o) => o.sprite.dataIdx === 18), 'looping overlay data18');
    const dec = new TextDecoder();
    const labels = ops.filter((o) => o.kind === 'minigame-label');
    assert.ok(labels.some((o) => dec.decode(o.bytes) === '얼굴형 (1/3)'),
      'part label keeps the native " (%d/%d)" format @0x279686');
    // Pressed element (type1) vs idle (type2/4) for the face-right arrow.
    const arrowAt = (st) => roP5MontagePaintOps(st, 960, 640)
      .find((o) => o.role === 'montage-arrow' && o.x === 758 && o.y === 158);
    assert.equal(arrowAt(v).sprite.dataIdx, 5, 'idle right arrow');
    assert.equal(arrowAt(roP5MontagePress(v, 'face-right')).sprite.dataIdx, 7, 'pressed right arrow');
    assert.equal(arrowAt(roP5MontagePress(roP5MontagePress(v, 'face-right'), null)).sprite.dataIdx, 5);
  });

  it('the u32 match word is signed: 0xffffffff fires nothing (A-MON-1)', () => {
    let v = createRoP5Montage({ match: 0xffffffff, mismatch: 11, cancel: 12 });
    assert.equal(v.match, -1, 'word stored as i32 [0x274], fire skips <0 @0x1662b2');
    v = act(v, { type: 'part', part: 0, dir: 1 });
    for (let i = 0; i < 4; i += 1) v = act(v, { type: 'part', part: 1, dir: 1 });
    for (let i = 0; i < 3; i += 1) v = act(v, { type: 'part', part: 2, dir: 1 });
    v = act(v, { type: 'part', part: 4, dir: 1 });
    assert.deepEqual(v.picks, [...ROP5_MONTAGE_CORRECT]);
    v = closed(act(act(v, { type: 'ok' }), { type: 'yes' }));
    assert.equal(v.finished, true);
    assert.equal(v.result, -1);
    assert.equal(v.fired, null, 'correct board with the sentinel releases bare');
  });

  it('shipped host path plays op241 end to end with native timing and sounds', async () => {
    const { play, sounds } = await minigameHost(
      241, [...mgU32(1506), ...mgU16(1507), ...mgU16(1507)],
      async (boot) => ({
        montageGeometry: await rop5MontageFormGeometry(readMinigameBytes, boot.tables, boot.surface),
      }),
    );
    let seq = 0;
    const tap = (f, id) => {
      const ctl = f.montage?.controls.find((c) => c.id === id);
      assert.ok(ctl, `control ${id} live (state ${f.montage?.state})`);
      const x = ctl.rect.x + (ctl.rect.w >> 1);
      const y = ctl.rect.y + (ctl.rect.h >> 1);
      play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
      return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
    };
    const until = (pred, cap = 200) => {
      let f = play.frame();
      for (let i = 0; i < cap && !pred(f); i += 1) f = play.frame();
      assert.ok(pred(f), 'drive reaches the wanted frame');
      return f;
    };
    let f = until((x) => x.montage?.controls.some((c) => c.id === 'testimony-check'));
    tap(f, 'testimony-check');
    f = until((x) => x.montage?.state === ROP5_MONTAGE_STATE.INTRO
      && x.montage.controls.some((c) => c.id === 'face-right'));
    const steps = [['face', 1], ['hair', 4], ['eye', 3], ['mouth', 1]];
    for (const [part, n] of steps) {
      for (let i = 0; i < n; i += 1) { tap(f, `${part}-right`); f = play.frame(); }
    }
    assert.deepEqual([...f.montage.picks], [...ROP5_MONTAGE_CORRECT]);
    f = until((x) => x.montage?.controls.some((c) => c.id === 'ok'));
    // Touch glue (A-MON-2): press on OK + release elsewhere is
    // swallowed; press elsewhere + release on OK is swallowed.
    const ok = f.montage.controls.find((c) => c.id === 'ok');
    const cx = ok.rect.x + (ok.rect.w >> 1);
    const cy = ok.rect.y + (ok.rect.h >> 1);
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x: cx, y: cy });
    const off = play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x: 10, y: 10 });
    assert.equal(off.where, 'montage');
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x: 10, y: 10 });
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x: cx, y: cy });
    f = play.frame();
    assert.equal(f.montage.state, ROP5_MONTAGE_STATE.EDIT, 'neither broken tap opened the dialog');
    tap(f, 'ok');
    f = until((x) => x.montage?.controls.some((c) => c.id === 'yes'));
    assert.ok(f.ops.includes('sprite'), 'original set455 art reaches the scene plan');
    tap(f, 'yes');
    until((x) => play.status().events.includes('montage:1506'), 60);
    assert.deepEqual(sounds, [50, 51, 51, 51, 51, 51, 51, 51, 51, 51, 48, 53, 54]);
    until((x) => !play.status().waits.includes('minigame-montage'), 60);
  }, 120_000);
});
