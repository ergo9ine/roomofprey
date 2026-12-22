/**
 * Round-2 Pack 5 regression suite: verifies RoP5PatchPolicy contract, telemetry,
 * all 22 behavioral rules (`ROP5-B01`..`ROP5-B22`) in `'strict-original'` and
 * `'patched'` modes, major unconditional porting fixes, and 24/24 doc parity.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  audioHandle,
  createRoP5Audio,
} from '../../../src/packs/rop5/core/audio.js';
import {
  createRoP5Boot,
  createRoP5PlayLoop,
  createRoP5TitleHosts,
  rop5MontageFormGeometry,
  rop5RouterForms,
} from '../../../src/packs/rop5/host/boot.js';
import {
  createRoP5DialLock,
  moveRoP5DialLock,
  pressRoP5DialLock,
} from '../../../src/packs/rop5/core/minigames/dial.js';
import {
  createRoP5Montage,
  roP5MontageAction,
  roP5MontageTick,
  ROP5_MONTAGE_STATE,
} from '../../../src/packs/rop5/core/minigames/montage.js';
import {
  createRoP5QteEngine,
  createRoP5TouchParser,
  noteRoP5Touch,
  roP5QteActivate,
  roP5QteExit,
  roP5QteUpdate,
  unlockRoP5Touch,
} from '../../../src/packs/rop5/core/minigames/qte-engine.js';
import {
  createRoP5RollNumberLock,
  roP5RollDrag,
  stepRoP5RollNumberLock,
} from '../../../src/packs/rop5/core/minigames/roll.js';
import {
  createRoP5HostProfile,
  createRoP5ServerData,
} from '../../../src/packs/rop5/core/net.js';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import {
  applyRoP5Patch,
  createRoP5PatchPolicy,
  DEFAULT_ROP5_PATCH_POLICY,
  getActiveRoP5PatchPolicy,
  parseRoP5ApprovedIds,
  resolveRoP5PatchPolicy,
  ROP5_BEHAVIORAL_PATCH_IDS,
  ROP5_PATCH_CATALOG,
  ROP5_PATCH_MODES,
  setActiveRoP5PatchPolicy,
  STRICT_ORIGINAL_ROP5_POLICY,
} from '../../../src/packs/rop5/core/patches/policy.js';
import {
  rop5TransferFlushLive,
  ROP5_XFER_HOLD_KEY,
} from '../../../src/packs/rop5/core/save-archive.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import {
  createRoP5GameSwitch,
  createRoP5Item,
  createRoP5Session,
} from '../../../src/packs/rop5/core/vm.js';
import {
  createRoP5CutIn,
  planRoP5CutIn,
  stepRoP5CutIn,
} from '../../../src/packs/rop5/render/cutin.js';
import {
  planRoP5BgEffectOps,
  planRoP5TimerFx,
  rop5FieldTouchTarget,
} from '../../../src/packs/rop5/render/field.js';
import {
  applyRoP5LinkFx,
  freshRoP5Fx,
} from '../../../src/packs/rop5/render/sprite.js';
import {
  createRoP5Backlog,
  roP5BacklogTouch,
  createRoP5BacklogCache,
  measureRoP5BacklogRecords,
  stepRoP5Backlog,
} from '../../../src/packs/rop5/ui/backlog.js';
import { rop5PlayMountLine, rop5PlayPrintableText } from '../../../src/packs/rop5/host/boot-play-view.js';
import { rop5TitleEnterForm } from '../../../src/packs/rop5/host/boot-title.js';
import { planRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import {
  createRoP5Choice,
  createRoP5ChoiceTimer,
  layoutRoP5Dialogue,
  paintRoP5Dialogue,
  pauseRoP5ChoiceTimer,
  resumeRoP5ChoiceTimer,
  stepRoP5ChoiceTimer,
} from '../../../src/packs/rop5/ui/dialogue.js';
import { createRoP5ExtraPop } from '../../../src/packs/rop5/ui/extra-unlock-popup.js';
import {
  createUiSession,
  ROP5_TOUCHTYPE_RELEASE_OUT,
} from '../../../src/packs/rop5/ui/input.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));

const STREAM_META = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.json'), 'utf8'),
);
const STREAM_BIN = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.bin'));
const realChunk1 = (() => {
  const e = STREAM_META[1];
  return { bytes: STREAM_BIN.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
})();

const EXPECTED_IDS = Array.from(
  { length: 22 },
  (_, i) => `ROP5-B${String(i + 1).padStart(2, '0')}`,
);

function mkPolicies() {
  const fired = [];
  const strict = createRoP5PatchPolicy('strict-original', null, { onPatchFired: (e) => fired.push(e) });
  const patched = createRoP5PatchPolicy('patched', null, { onPatchFired: (e) => fired.push(e) });
  return { fired, strict, patched, reset: () => { fired.length = 0; } };
}

function u16le(v) {
  return [v & 0xff, (v >>> 8) & 0xff];
}

function u32le(v) {
  return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
}

function encodeChunk(blocks) {
  const bytes = [];
  let prev = 0;
  const push = (op, args = [], argc = 0, f4 = 0) => {
    const widths = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4 };
    const av = ROP5_OPCODES[op]?.av ?? [];
    const span = av.reduce((m, [w, at]) => Math.max(m, at + widths[w] - 8), 0);
    const padded = [...args];
    while (padded.length < span) padded.push(0);
    bytes.push(...u16le(op), padded.length, prev, f4, 0, 0, argc, ...padded);
    prev = padded.length;
  };
  for (const blk of blocks) {
    push(1, u32le(blk.id), 1, 0);
    for (const c of blk.cmds) push(c.op, c.args ?? [], c.argc ?? 0, c.f4 ?? 0);
    push(2);
  }
  const bank = bytes.length;
  bytes.push(0);
  return { bytes: new Uint8Array(bytes), bank, count: blocks.length };
}

function stubGameState(extra = {}) {
  return {
    getMainCharacter: () => 0,
    setMainCharacter: () => {},
    getSwitchEvent: () => 0,
    setSwitchEvent: () => 1,
    getSwitchCollData: () => 0,
    setSwitchCollData: () => true,
    getSwitchCollNewRead: () => 0,
    setSwitchCollNewRead: () => {},
    getSwitchExtra: () => 0,
    setSwitchExtra: () => true,
    getSwitchExtraNewRead: () => 0,
    setSwitchExtraNewRead: () => {},
    getSwitchClearChapter: () => 0,
    noteLastClear: () => {},
    getSwitchMapBackScpIdx: () => -1,
    setSwitchMapBackScpIdx: () => true,
    setTutorialSwitch: () => true,
    isHaveItemIdx: () => 0,
    insertItem: () => true,
    removeItemIdx: () => {},
    checkCursor: () => 0,
    useSpecificItem: () => {},
    setPassChar: () => {},
    cursorItem: () => -1,
    selectPrecheck: () => ({ a: 0xffff, b: -1 }),
    getItemAllCnt: () => 0,
    setSwitchSelectCur: () => {},
    getSwitchSelectCur: () => -1,
    getSwitchSelectBef: () => -1,
    setSwitchGoalState: () => {},
    getSwitchGoalShow: () => 0,
    getSwitchGoalIdx: () => 0,
    getSwitchGoalShown: () => 0,
    setSwitchGoalShown: () => {},
    setSwitchGoalShow: () => {},
    showAllLastSmallGoal: () => {},
    getSwitchNetGuard: () => 0,
    startBigGoalIdx: () => {},
    getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
    getPercentGainCollByChap: () => 0,
    addGoalCount: () => {},
    getGoalArt: () => null,
    getClueSlotCount: () => 5,
    getTimerMotionArt: () => ({ set: 11, action: 0 }),
    isGameClear: () => 0,
    ...extra,
  };
}

function createFakeAudioPort() {
  const bgmHistory = [];
  const sfxPlays = [];
  return {
    bgmHistory,
    sfxPlays,
    playBgmFromSaved(id, loop, vol) {
      const rec = { id, loop, vol };
      bgmHistory.push(rec);
      return rec;
    },
    playAudioAction(act) {
      if (act.t === 'play') sfxPlays.push(act);
    },
    createElement: () => ({
      pause() {}, play() { return Promise.resolve(); }, load() {}, volume: 1, loop: false,
    }),
  };
}

function fixedMeasure(_bytes, _pos, len) {
  return len >= 3 ? 14 : 7;
}

function makeFakeDialogueCtx() {
  const texts = [];
  const ctx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    measureText: (s) => ({ width: s.length * 10 }),
    fillText(text) { texts.push(text); },
    strokeText() {},
  };
  return { ctx, texts };
}

function stepMontageTicks(view, count) {
  let out = view;
  for (let i = 0; i < count; i += 1) out = roP5MontageTick(out);
  return out;
}

// ---------------------------------------------------------------------------
// 1. RoP5PatchPolicy contract, overrides, resolution & telemetry
// ---------------------------------------------------------------------------

test('RoP5PatchPolicy contract, overrides, URL resolution, and telemetry', () => {
  assert.deepEqual(ROP5_PATCH_MODES, ['strict-original', 'patched']);
  assert.deepEqual(ROP5_BEHAVIORAL_PATCH_IDS, EXPECTED_IDS);
  assert.deepEqual(Object.keys(ROP5_PATCH_CATALOG), EXPECTED_IDS);
  assert.equal(Object.isFrozen(ROP5_PATCH_CATALOG), true);
  assert.equal(DEFAULT_ROP5_PATCH_POLICY.mode, 'patched');
  assert.equal(DEFAULT_ROP5_PATCH_POLICY.isStrictOriginal, false);
  assert.equal(STRICT_ORIGINAL_ROP5_POLICY.mode, 'strict-original');
  assert.equal(STRICT_ORIGINAL_ROP5_POLICY.isStrictOriginal, true);

  assert.deepEqual(parseRoP5ApprovedIds('ROP5-B01+ROP5-B22+ROP5-B01'), ['ROP5-B01', 'ROP5-B22']);
  assert.throws(() => createRoP5PatchPolicy('bogus'), RangeError);
  assert.throws(() => createRoP5PatchPolicy('patched', 'bad'), TypeError);
  assert.throws(() => createRoP5PatchPolicy('patched', { BAD: true }), RangeError);
  assert.throws(() => createRoP5PatchPolicy('patched', { 'ROP5-B01': 1 }), TypeError);
  assert.throws(() => setActiveRoP5PatchPolicy({}), TypeError);

  const over = createRoP5PatchPolicy('strict-original', new Map([['ROP5-B05', true]]));
  assert.equal(over.isStrictOriginal, false);
  assert.equal(over.isEnabled('ROP5-B05'), true);
  assert.equal(over.isEnabled('ROP5-B06'), false);

  assert.equal(resolveRoP5PatchPolicy({ search: '?patchMode=strict-original' }), STRICT_ORIGINAL_ROP5_POLICY);
  assert.equal(resolveRoP5PatchPolicy({ search: '?patch=original' }), STRICT_ORIGINAL_ROP5_POLICY);
  assert.equal(resolveRoP5PatchPolicy({ search: '?patchMode=patched' }), DEFAULT_ROP5_PATCH_POLICY);

  const prev = getActiveRoP5PatchPolicy();
  setActiveRoP5PatchPolicy(over);
  try {
    assert.equal(getActiveRoP5PatchPolicy(), over);
  } finally {
    setActiveRoP5PatchPolicy(prev);
  }

  const p = mkPolicies();
  assert.equal(applyRoP5Patch(p.strict, 'ROP5-B01', 'site.test', { n: 1 }), false);
  assert.equal(p.fired.length, 0);
  assert.equal(applyRoP5Patch(p.patched, 'ROP5-B01', 'site.test', { n: 2 }), true);
  assert.equal(p.fired.length, 1);
  assert.deepEqual(p.fired[0], { id: 'ROP5-B01', site: 'site.test', detail: { n: 2 } });
});

// ---------------------------------------------------------------------------
// 2. Behavioral rules ROP5-B01 .. ROP5-B22 (dual-mode)
// ---------------------------------------------------------------------------

test('ROP5-B01: the play loop and cached backlog use the selected byte policy', () => {
  const { strict, patched } = mkPolicies();
  const previous = getActiveRoP5PatchPolicy();
  const cache = createRoP5BacklogCache();
  const text = '\x07옥상\x0b';
  const measure = (_bytes, _pos, len) => len;
  try {
    for (const [policy, other, expected, width] of [
      [strict, patched, '\ufffd\ufffd상', 5], [patched, strict, '옥상', 6],
    ]) {
      setActiveRoP5PatchPolicy(other);
      const rt = {
        playPatchPolicy: policy, setAutoMode() {}, rop5IsSmallUi: () => false,
        printFormOf: () => 'S', slotFonts: { slot0: { height: 30 } }, measureBytes: measure,
      };
      rop5PlayMountLine(rt, { text });
      assert.equal(rt.print.layout.lines[0].width, width);
      assert.equal(rop5PlayPrintableText(rt), expected);
      assert.equal(rt.print.displayText, expected + '\x0b');
      const [record] = measureRoP5BacklogRecords([{ text, speaker: 0 }], {
        cache, textW: 650, measure, nameOf: () => text, patchPolicy: policy,
      });
      assert.equal(record.bodyLayout.lines[0].width, width);
      assert.equal(record.nameLayout.lines[0].width, width);
      rop5PlayMountLine(rt, { text: '\x070옥상\x0b' });
      assert.equal(rt.print.displayText, '\x070옥상\x0b', 'valid formatting survives in either mode');
    }
  } finally {
    setActiveRoP5PatchPolicy(previous);
  }
});

test('ROP5-B03/B05: mounted scene uses its own policy for the timer and attack cut-in', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const { strict, patched } = mkPolicies();
  const previous = getActiveRoP5PatchPolicy();
  const timer = {
    main: { on: true, show: true, remainingMs: 60000, motion: { set: 11, action: 0 } },
    art: { digitSet: 656, digitImg: 0, colonImg: 1 },
  };
  const cuts = { loop: 0, cutCount: 12, cuts: Array.from({ length: 12 }, () => ({ duration: 0 })) };
  const cutin = createRoP5CutIn(
    { art: { set: 10 }, style: 0, side: 0, img1: 0, img2: 1 }, { cutData1: cuts, cutData2: cuts },
  );
  try {
    for (const [policy, other, digits, rects] of [
      [strict, patched, [0, 0, 6, 0, 0, 0], 2], [patched, strict, [0, 1, 0, 0, 0, 0], 1],
    ]) {
      setActiveRoP5PatchPolicy(other);
      const hosts = await createRoP5TitleHosts({
        fetchJson, fetchBytes, tables: boot.tables, surface: SURFACE, patchPolicy: policy,
        createDrawable: async ({ w, h }) => ({ w, h }), createAudioElement: createFakeAudioPort().createElement,
      });
      const play = createRoP5PlayLoop({
        boot, tables: boot.tables, surface: SURFACE, patchPolicy: policy,
        audio: hosts.audio, measure: fixedMeasure,
      });
      play.startBlock(154004);
      play.frame([]);
      const plan = planRoP5Scene({ ...play.sceneView(), timer, cutin });
      assert.equal(plan.patchPolicy, policy);
      assert.deepEqual(plan.ops.filter((op) => op.kind === 'clip' && op.stage === 'timer').map((op) => op.el.sx / 19), digits);
      assert.equal(plan.ops.filter((op) => op.kind === 'rect').length, rects);
    }
  } finally {
    setActiveRoP5PatchPolicy(previous);
  }
});

test('ROP5-B01: invalid inline 0x07 preserves UTF-8 syllable in patched vs consumes lead byte in strict', () => {
  const p = mkPolicies();
  const line = new TextEncoder().encode('\x07옥상을 표시하는 것 같다.\x0b');
  const strictLay = layoutRoP5Dialogue(line, { maxWidth: 400, measure: fixedMeasure, patchPolicy: p.strict });
  const cStrict = makeFakeDialogueCtx();
  paintRoP5Dialogue(cStrict.ctx, {
    bytes: line, layout: strictLay, anchor: { x: 0, y: 0, align: 0 },
    font: { family: 'sans-serif', size: 20, height: 20, lineHeight: 4, measure: fixedMeasure },
    style: { fill: 0xffffffff, outline: 0xff000000 }, patchPolicy: p.strict,
  });
  assert.equal(p.fired.length, 0);
  assert.ok(cStrict.texts[0].includes('\uFFFD'), `strict strands continuation bytes: ${cStrict.texts[0]}`);

  p.reset();
  const patchedLay = layoutRoP5Dialogue(line, { maxWidth: 400, measure: fixedMeasure, patchPolicy: p.patched });
  const cPatched = makeFakeDialogueCtx();
  paintRoP5Dialogue(cPatched.ctx, {
    bytes: line, layout: patchedLay, anchor: { x: 0, y: 0, align: 0 },
    font: { family: 'sans-serif', size: 20, height: 20, lineHeight: 4, measure: fixedMeasure },
    style: { fill: 0xffffffff, outline: 0xff000000 }, patchPolicy: p.patched,
  });
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B01'));
  assert.equal(cPatched.texts[0], '옥상을 표시하는 것 같다.');
});

test('ROP5-B02: GetPercentGainCollByChap fixes kinds 1..3 and -1 sum vs strict zero bug', () => {
  const p = mkPolicies();
  const collSheets = { count: () => 2, chapter: () => 1, cate: () => 0 };
  const gsStrict = createRoP5GameSwitch({ collSheets, patchPolicy: p.strict });
  gsStrict.setSwitchCollData(1, 0, 1);
  gsStrict.setSwitchCollData(1, 1, 1);
  assert.equal(gsStrict.getPercentGainCollByChap(1, -1), 0);
  assert.equal(p.fired.length, 0);

  const gsPatched = createRoP5GameSwitch({ collSheets, patchPolicy: p.patched });
  gsPatched.setSwitchCollData(1, 0, 1);
  gsPatched.setSwitchCollData(1, 1, 1);
  assert.equal(gsPatched.getPercentGainCollByChap(1, -1), 100);
  assert.equal(gsPatched.getPercentGainCollByChap(-1, -1), 25);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B02'));
});

test('ROP5-B03: DrawTimer uses inclusive boundary and 0..9 digit clamp vs 00:60:00 and sx=190', () => {
  const p = mkPolicies();
  const art = { digitSet: 656, digitImg: 0, colonImg: 1 };
  const base = { on: true, show: true, motion: { set: 11, action: 0 } };
  const clipDigits = (ms, pol) => planRoP5TimerFx({ ...base, remainingMs: ms }, art, 960, 0, pol)
    .filter((op) => op.kind === 'clip')
    .map((op) => op.el.sx / 19);

  assert.deepEqual(clipDigits(60000, p.strict), [0, 0, 6, 0, 0, 0]);
  assert.deepEqual(clipDigits(1000, p.strict), [0, 0, 0, 0, 10, 0]);
  assert.equal(p.fired.length, 0);

  assert.deepEqual(clipDigits(60000, p.patched), [0, 1, 0, 0, 0, 0]);
  assert.deepEqual(clipDigits(1000, p.patched), [0, 0, 0, 1, 0, 0]);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B03'));
});

test('ROP5-B04: op184 reads authored u16@14 duration operand vs duplicated blue channel', () => {
  const p = mkPolicies();
  const args = [...u16le(255), ...u16le(128), ...u16le(0), ...u16le(10), 1, 50];
  const chunk3 = encodeChunk([{ id: 1600, cmds: [{ op: 184, args }, { op: 2 }] }]);

  const sStrict = createRoP5Session({ chunks: new Map([[1, realChunk1], [3, chunk3]]), gameState: stubGameState(), patchPolicy: p.strict });
  sStrict.fireBlock(1600);
  sStrict.tick(100);
  assert.deepEqual(sStrict.takeEvents().find((e) => e.k === 'bgeffect').args, [255, 128, 0, 0, 1, 50]);
  assert.equal(p.fired.length, 0);

  const sPatched = createRoP5Session({ chunks: new Map([[1, realChunk1], [3, chunk3]]), gameState: stubGameState(), patchPolicy: p.patched });
  sPatched.fireBlock(1600);
  sPatched.tick(100);
  assert.deepEqual(sPatched.takeEvents().find((e) => e.k === 'bgeffect').args, [255, 128, 0, 10, 1, 50]);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B04'));
});

test('ROP5-B05: DrawCutInAttack draws once per frame at 1x speed vs double dim and 2x advance', () => {
  const p = mkPolicies();
  const cuts = { loop: 0, cutCount: 12, cuts: Array.from({ length: 12 }, () => ({ duration: 0 })) };
  const record = { art: { set: 10 }, style: 0, side: 0, img1: 0, img2: 1 };

  const countSteps = (pol) => {
    let m = createRoP5CutIn(record, { cutData1: cuts, cutData2: cuts });
    let steps = 0;
    while (!m.torn && steps < 40) {
      m = stepRoP5CutIn(m, { cutData1: cuts, cutData2: cuts, patchPolicy: pol }).model;
      steps += 1;
    }
    return steps;
  };
  const planStrict = planRoP5CutIn(createRoP5CutIn(record, { cutData1: cuts, cutData2: cuts }), 960, 640, p.strict);
  assert.equal(planStrict.filter((o) => o.kind === 'rect').length, 2);
  assert.equal(planStrict.filter((o) => o.kind === 'sprite').length, 4);
  assert.equal(countSteps(p.strict), 6);
  assert.equal(p.fired.length, 0);

  const planPatched = planRoP5CutIn(createRoP5CutIn(record, { cutData1: cuts, cutData2: cuts }), 960, 640, p.patched);
  assert.equal(planPatched.filter((o) => o.kind === 'rect').length, 1);
  assert.equal(planPatched.filter((o) => o.kind === 'sprite').length, 2);
  assert.equal(countSteps(p.patched), 12);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B05'));
});

test('ROP5-B06: cflSlmEventable::CheckCollision uses inclusive hit bounds for small touch targets', () => {
  const p = mkPolicies();
  const view = {
    camera: { x: 0, y: 0 },
    objects: [{ index: 0, uid: 1, type: 5, action: 1, armed: 1, event: 7, x: 100, y: 100, w: 20, h: 40, collision: [0, 0, 0, 0] }],
  };
  assert.equal(rop5FieldTouchTarget(view, 105, 120, { patchPolicy: p.strict }), null);
  assert.equal(p.fired.length, 0);
  const hit = rop5FieldTouchTarget(view, 105, 120, { patchPolicy: p.patched });
  assert.equal(hit?.event, 7);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B06'));
});

test('ROP5-B07: ScriptAutoBranch pops return frame on missing CallBlock target vs caller tail rerun', () => {
  const p = mkPolicies();
  const chunk3 = encodeChunk([{
    id: 1512,
    cmds: [{ op: 3, args: u32le(9999), argc: 1 }, { op: 39, args: [5, 0, 0, 0] }, { op: 2 }],
  }]);

  const sStrict = createRoP5Session({ chunks: new Map([[1, realChunk1], [3, chunk3]]), gameState: stubGameState(), patchPolicy: p.strict });
  sStrict.fireBlock(1512);
  sStrict.tick(100);
  assert.equal(sStrict.takeEvents().filter((e) => e.op === 39).length, 2);
  assert.equal(p.fired.length, 0);

  const sPatched = createRoP5Session({ chunks: new Map([[1, realChunk1], [3, chunk3]]), gameState: stubGameState(), patchPolicy: p.patched });
  sPatched.fireBlock(1512);
  sPatched.tick(100);
  assert.equal(sPatched.takeEvents().filter((e) => e.op === 39).length, 1);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B07'));
});

test('ROP5-B08: Item guards missing imgSet, updates curSlot on earlier remove, and clears duplicates', () => {
  const p = mkPolicies();
  // Missing image set (idx === 0xff): strict shifts at offset s8(0xff) = -1, writing IMG[0] over SLOT[14]
  const loadMissingImg = (pol) => {
    const it = createRoP5Item({ imgSetOf: (id) => (id === 1 ? 999 : 900 + id), patchPolicy: pol });
    it.loadItem(Array.from({ length: 15 }, (_, k) => [k + 1, k === 14 ? -1 : 902 + k]));
    it.removeItemIdx(1);
    return it.snapshot();
  };
  assert.equal(loadMissingImg(p.strict).imgSets[0], 903);
  assert.equal(p.fired.length, 0);
  assert.equal(loadMissingImg(p.patched).imgSets[0], 902);

  // Removing an earlier slot updates curSlot
  const makeFull = (pol) => {
    const it = createRoP5Item({ imgSetOf: (id) => 900 + id, patchPolicy: pol });
    it.loadItem(Array.from({ length: 15 }, (_, k) => [k + 1, 901 + k]));
    it.useSpecificItem(10); // curSlot = 9
    it.removeItemIdx(1);
    return it.snapshot();
  };
  assert.equal(makeFull(p.strict).curSlot, 9);
  assert.equal(makeFull(p.patched).curSlot, 8);

  // Consecutive duplicate items cleared together
  const dupStrict = createRoP5Item({ imgSetOf: () => 950, patchPolicy: p.strict });
  dupStrict.initInventorySlot();
  dupStrict.insertItem(5);
  dupStrict.insertItem(5);
  dupStrict.removeItemIdx(5);
  assert.equal(dupStrict.isHaveItemIdx(5), 1);

  const dupPatched = createRoP5Item({ imgSetOf: () => 950, patchPolicy: p.patched });
  dupPatched.initInventorySlot();
  dupPatched.insertItem(5);
  dupPatched.insertItem(5);
  dupPatched.removeItemIdx(5);
  assert.equal(dupPatched.isHaveItemIdx(5), 0);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B08'));
});

test('ROP5-B09: ProcClue completes when clueState === 0 on re-acquired clue vs infinite wait', () => {
  const p = mkPolicies();
  const chunk3 = encodeChunk([
    {
      id: 1661,
      cmds: [
        { op: 155, args: [...u16le(0), ...u16le(1662)] },
        { op: 156, args: u16le(1) },
        { op: 156, args: u16le(1) },
        { op: 2 },
      ],
    },
    { id: 1662, cmds: [{ op: 2 }] },
  ]);
  const clueHost = () => ({
    setHintId: () => {}, setAcquired: () => {}, isAcquired: () => 0, setRevealMode: () => {}, revealCount: () => 5,
  });
  const runTwice = (pol) => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk1], [3, chunk3]]),
      gameState: stubGameState(clueHost()),
      patchPolicy: pol,
    });
    s.fireBlock(1661);
    let t = 1000;
    let st = s.tick(t);
    for (let i = 0; i < 60 && st.state !== 'done'; i += 1) { t += 16; st = s.tick(t); }
    return { s, st };
  };

  const rStrict = runTwice(p.strict);
  assert.notEqual(rStrict.st.state, 'done');
  assert.equal(rStrict.s.vmClueState().state, 0);
  assert.equal(p.fired.length, 0);

  const rPatched = runTwice(p.patched);
  assert.equal(rPatched.st.state, 'done');
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B09'));
});

test('ROP5-B10: SetAutoMode(false) clears autoFrm and ProcAutoMode gates popup auto-close on autoMode', async () => {
  const p = mkPolicies();
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const tables = boot.tables;
  const forms = await rop5RouterForms(fetchBytes);
  const runAutoDisableScenario = async (pol) => {
    const audioPort = createFakeAudioPort();
    const hosts = await createRoP5TitleHosts({
      fetchJson, fetchBytes, tables, surface: SURFACE,
      createDrawable: async ({ w, h }) => ({ w, h }),
      createAudioElement: audioPort.createElement,
      patchPolicy: pol,
    });
    let clk = 1000;
    const router = createRoP5FormRouter({ forms, surface: SURFACE, save: () => ({ saved: true }), audio: null });
    const play = createRoP5PlayLoop({
      boot, tables, audio: hosts.audio, surface: SURFACE,
      measure: () => 14, now: () => clk, router, patchPolicy: pol,
    });
    play.enterChapter(1, 17002);
    let armedThenCleared = false;
    for (let i = 0; i < 400; i += 1) {
      clk += 100;
      const f = play.frame();
      if (f.popup) break;
      if (f.waits.includes('text')) {
        if (!armedThenCleared) {
          const on = play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 535, y: 616 })
            && play.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 535, y: 616 });
          assert.equal(on.verb, 'auto-on');
          const off = play.handleTouch({ seq: 3, kind: 'touch', phase: 'press', x: 535, y: 616 })
            && play.handleTouch({ seq: 4, kind: 'touch', phase: 'release', x: 535, y: 616 });
          assert.equal(off.verb, 'auto-off');
          armedThenCleared = true;
        }
        play.handleTouch({ seq: 20 + i, kind: 'touch', phase: 'press', x: 400, y: 300 });
        play.handleTouch({ seq: 30 + i, kind: 'touch', phase: 'release', x: 400, y: 300 });
      }
    }
    assert.equal(play.status().autoMode, false);
    let last = null;
    for (let i = 0; i < 35; i += 1) { clk += 100; last = play.frame(); }
    return { last, events: play.status().events };
  };

  const resStrict = await runAutoDisableScenario(p.strict);
  assert.equal(resStrict.last.popup, null);
  assert.ok(resStrict.events.includes('auto:popup-close'));
  assert.equal(p.fired.length, 0);

  const resPatched = await runAutoDisableScenario(p.patched);
  assert.ok(resPatched.last.popup, 'popup stays open while Auto is OFF');
  assert.ok(!resPatched.events.includes('auto:popup-close'));
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B10'));
});

test('ROP5-B11: CheckAndPlayForFirstPlay passes channel c to ChSetVolFx vs ch=0 clobber', async () => {
  const p = mkPolicies();
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const runResume = async (pol) => {
    const audioPort = createFakeAudioPort();
    const hosts = await createRoP5TitleHosts({
      fetchJson, fetchBytes, tables: boot.tables, surface: SURFACE,
      createDrawable: async ({ w, h }) => ({ w, h }),
      createAudioElement: audioPort.createElement,
      patchPolicy: pol,
    });
    hosts.audio.loadSavedValues({
      bgm: [{ idx: -1, vol: 100, loop: 0 }],
      fx: [{ idx: 38, vol: 90, loop: -1 }, { idx: 39, vol: 45, loop: -1 }, { idx: -1, vol: 100, loop: 0 }],
      fxRepeat: [{ frames: 0, isLoop: 1 }, { frames: 0, isLoop: 1 }, { frames: 0, isLoop: 0 }],
    });
    hosts.audio.resumeSavedSound();
    return hosts.audio.snapshot();
  };

  const snapStrict = await runResume(p.strict);
  assert.equal(snapStrict.ch[1].vol, 45, 'strict clobbers FX ch0 volume with ch1 volume');
  assert.equal(p.fired.length, 0);

  const snapPatched = await runResume(p.patched);
  assert.equal(snapPatched.ch[1].vol, 90);
  assert.equal(snapPatched.ch[2].vol, 45);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B11'));
});

test('ROP5-B12: BackLog processes same-frame thumb drag/release and voice replay', () => {
  const p = mkPolicies();
  const r25 = Array.from({ length: 25 }, (_, i) => ({ speaker: -1, voice: -1, text: `line ${i}` }));
  const makeLog = (records, pol) => {
    const out = createRoP5Backlog({
      records, surface: SURFACE, fontHeight: 14, measure: fixedMeasure, nameOf: () => '', cache: null, patchPolicy: pol,
    });
    for (let i = 0; i < 15; i += 1) stepRoP5Backlog(out.state);
    return out.state;
  };

  const blStrict = makeLog(r25, p.strict);
  roP5BacklogTouch(blStrict, { phase: 'press', x: 910, y: 530 }, { now: 1100 });
  roP5BacklogTouch(blStrict, { phase: 'moved', x: 910, y: 400 }, { now: 1110 });
  roP5BacklogTouch(blStrict, { phase: 'release', x: 910, y: 400 }, { now: 1120 });
  stepRoP5Backlog(blStrict);
  assert.equal(blStrict.thumbCaptured, true);
  assert.equal(p.fired.length, 0);

  const blPatched = makeLog(r25, p.patched);
  roP5BacklogTouch(blPatched, { phase: 'press', x: 910, y: 530 }, { now: 1100 });
  roP5BacklogTouch(blPatched, { phase: 'moved', x: 910, y: 400 }, { now: 1110 });
  roP5BacklogTouch(blPatched, { phase: 'release', x: 910, y: 400 }, { now: 1120 });
  stepRoP5Backlog(blPatched);
  assert.equal(blPatched.thumbCaptured, false);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B12'));

  const vStrict = makeLog([{ speaker: 1, voice: 239, text: 'hello' }], p.strict);
  roP5BacklogTouch(vStrict, { phase: 'press', x: 100, y: 40 }, { now: 1200 });
  roP5BacklogTouch(vStrict, { phase: 'release', x: 100, y: 40 }, { now: 1210 });
  assert.equal(stepRoP5Backlog(vStrict).fx.length, 0);

  const vPatched = makeLog([{ speaker: 1, voice: 239, text: 'hello' }], p.patched);
  roP5BacklogTouch(vPatched, { phase: 'press', x: 100, y: 40 }, { now: 1200 });
  roP5BacklogTouch(vPatched, { phase: 'release', x: 100, y: 40 }, { now: 1210 });
  assert.equal(stepRoP5Backlog(vPatched).fx.length, 2);
});

test('ROP5-B13: ExtraPop_NetCB restricts 0x21..0x24 follow-up req 0x40 to kind === 1', () => {
  const p = mkPolicies();
  const runPop = (kind, pol) => {
    const reqs = [];
    const pop = createRoP5ExtraPop({ onNet: (req) => reqs.push(req), patchPolicy: pol });
    pop.add(kind, 0x21);
    for (let i = 0; i < 120; i += 1) pop.step();
    return reqs;
  };
  const strictReqs = runPop(2, p.strict);
  assert.ok(strictReqs.includes(0x40));
  assert.equal(p.fired.length, 0);

  const patchedNonAch = runPop(2, p.patched);
  assert.ok(!patchedNonAch.includes(0x40));
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B13'));

  const patchedAch = runPop(1, p.patched);
  assert.ok(patchedAch.includes(0x40));
});

test('ROP5-B14: NotifyResume caps choice timer grace at initial duration vs unbounded +4000ms', () => {
  const p = mkPolicies();
  const ch = createRoP5Choice({
    kind: 0, mode: 0, timerSec: 5, defaultBranch: 9, a5: -1, question: null,
    answers: [{ text: 'A', branch: 1 }, { text: 'B', branch: 2 }],
  });
  let tStrict = createRoP5ChoiceTimer(1000);
  tStrict = pauseRoP5ChoiceTimer(tStrict, 3000);
  tStrict = resumeRoP5ChoiceTimer(tStrict, 13000, 4000, { patchPolicy: p.strict });
  assert.equal(stepRoP5ChoiceTimer(ch, 19999, tStrict, { patchPolicy: p.strict }).expired, false);
  assert.equal(stepRoP5ChoiceTimer(ch, 20000, tStrict, { patchPolicy: p.strict }).expired, true);
  assert.equal(p.fired.length, 0);

  let tPatched = createRoP5ChoiceTimer(1000);
  tPatched = pauseRoP5ChoiceTimer(tPatched, 3000);
  tPatched = resumeRoP5ChoiceTimer(tPatched, 13000, 4000, { patchPolicy: p.patched });
  assert.equal(stepRoP5ChoiceTimer(ch, 17999, tPatched, { patchPolicy: p.patched }).expired, false);
  assert.equal(stepRoP5ChoiceTimer(ch, 18000, tPatched, { patchPolicy: p.patched }).expired, true);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B14'));
});

test('ROP5-B15: ProcessInputEvent_Touch checks 0x18000 before beenHit on release', () => {
  const p = mkPolicies();
  const child = {
    offset: 100, kind: 1, kindName: 'Panel', idWord: 0x4001, x: 10, y: 10, w: 50, h: 50, children: [],
  };
  const parent = {
    offset: 50, kind: 1, kindName: 'Container', idWord: 0x4001, x: 0, y: 0, w: 100, h: 100, children: [child],
  };
  const form = {
    header: { idWord: 0, x: 0, y: 0, w: 960, h: 640 },
    children: [parent],
  };
  const wiring = new Map([[parent, { event: 1, handler: 'OnKeypress/Parent', panel: 'Parent' }]]);

  const sStrict = createUiSession(form, { wiring, patchPolicy: p.strict });
  sStrict.press(20, 20);
  child.idWord = 0x8001; // hidden mid-press
  const outStrict = sStrict.release(500, 500);
  assert.equal(outStrict.status, 'fire');
  assert.equal(outStrict.event.touchType, ROP5_TOUCHTYPE_RELEASE_OUT);
  assert.equal(p.fired.length, 0);

  child.idWord = 0x4001;
  const sPatched = createUiSession(form, { wiring, patchPolicy: p.patched });
  sPatched.press(20, 20);
  child.idWord = 0x8001;
  const outPatched = sPatched.release(500, 500);
  assert.equal(outPatched.status, 'drag-end');
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B15'));

  // Also exercise the host which creates the session on a title form change.
  for (const [policy, status] of [[p.strict, 'fire'], [p.patched, 'drag-end']]) {
    child.idWord = 0x4001;
    const title = {
      form: { ...form, regOrder: [] }, wiring, titlePatchPolicy: policy, activeFormId: 44,
      activateTitleMount() {}, origin: { x: 0, y: 0 }, anims: new Map(), spriteCtrls: [],
      visOverride: new Map(), freezeTitle: Object.freeze,
    };
    rop5TitleEnterForm(title, 44);
    title.session.press(20, 20);
    child.idWord = 0x8001;
    assert.equal(title.session.release(500, 500).status, status);
  }
});

test('ROP5-B16: QTEElement_Tab accumulates ticks across multi-poll frames vs overwrite', () => {
  const p = mkPolicies();
  const runPolls = (pol) => {
    const e = createRoP5QteEngine({ patchPolicy: pol });
    const parser = createRoP5TouchParser({ patchPolicy: pol });
    roP5QteActivate(e, 146, [10, 50, 50, 1, 2, 0], SURFACE);
    roP5QteUpdate(e, parser);
    roP5QteUpdate(e, parser);
    return e.elements[0].tick;
  };
  assert.equal(runPolls(p.strict), 1);
  assert.equal(p.fired.length, 0);
  assert.equal(runPolls(p.patched), 2);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B16'));
});

test('ROP5-B17: QTEElement_Slide blocks unarmed tap pass and evaluates same-frame press+move', () => {
  const p = mkPolicies();
  const runUnarmed = (pol) => {
    const e = createRoP5QteEngine({ patchPolicy: pol });
    const parser = createRoP5TouchParser({ patchPolicy: pol });
    roP5QteActivate(e, 143, [10, 0, 1, 2, 0], SURFACE);
    e.elements[0].state = 1; // enter current directly without press
    parser.status = 0x80;
    parser.move = { x: 200, y: 200 };
    parser.ev[7] = { x: 200, y: 200 };
    roP5QteUpdate(e, parser);
    return e.elements[0].done29;
  };
  assert.ok(runUnarmed(p.strict) > 0, 'strict passes unarmed slide at default (0,0)');
  assert.equal(p.fired.length, 0);
  assert.equal(runUnarmed(p.patched), 0);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B17'));

  const eSame = createRoP5QteEngine({ patchPolicy: p.patched });
  const parserSame = createRoP5TouchParser({ patchPolicy: p.patched });
  roP5QteActivate(eSame, 143, [10, 0, 1, 2, 0], SURFACE);
  eSame.elements[0].state = 1;
  noteRoP5Touch(parserSame, { phase: 'press', x: 100, y: 100 }, 100);
  noteRoP5Touch(parserSame, { phase: 'moved', x: 300, y: 300 }, 110);
  roP5QteUpdate(eSame, parserSame);
  assert.ok(eSame.elements[0].done29 > 0);
});

test('ROP5-B18: MiniRush resets spawnTimer on activate/exit and TMove preserves TDown origin', () => {
  const p = mkPolicies();
  const tpStrict = createRoP5TouchParser({ patchPolicy: p.strict });
  noteRoP5Touch(tpStrict, { phase: 'press', x: 10, y: 10 }, 100);
  noteRoP5Touch(tpStrict, { phase: 'moved', x: 200, y: 200 }, 110);
  assert.deepEqual(tpStrict.down, { x: 200, y: 200 });
  unlockRoP5Touch(tpStrict);
  assert.equal(p.fired.length, 0);

  const tpPatched = createRoP5TouchParser({ patchPolicy: p.patched });
  noteRoP5Touch(tpPatched, { phase: 'press', x: 10, y: 10 }, 100);
  noteRoP5Touch(tpPatched, { phase: 'moved', x: 200, y: 200 }, 110);
  assert.deepEqual(tpPatched.down, { x: 10, y: 10 });

  const eStrict = createRoP5QteEngine({ patchPolicy: p.strict });
  eStrict.spawnTimer = 99;
  roP5QteActivate(eStrict, 144, [1, 1, 2, 0], SURFACE);
  assert.equal(eStrict.spawnTimer, 99);

  const ePatched = createRoP5QteEngine({ patchPolicy: p.patched });
  ePatched.spawnTimer = 99;
  roP5QteActivate(ePatched, 144, [1, 1, 2, 0], SURFACE);
  assert.equal(ePatched.spawnTimer, 0);
  ePatched.spawnTimer = 77;
  roP5QteExit(ePatched);
  assert.equal(ePatched.spawnTimer, 0);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B18'));
});

test('ROP5-B19: DialLock preserves 20px deadzone and RollNumberLock accumulates s32 delta', () => {
  const p = mkPolicies();
  let d = createRoP5DialLock({ targets: [10], enabled: true }, { cx: 480, cy: 320, radius: 120 });
  d = { ...d, state: 0, fade: 0 };
  d = pressRoP5DialLock(d, 560, 320).state;
  d = { ...d, deadzone: 20 };

  const dStrict = moveRoP5DialLock(d, 561, 320, { patchPolicy: p.strict }).state;
  assert.ok(dStrict.deadzone < 0, 'strict compares pixel coord to unit vector and destroys deadzone');
  assert.equal(p.fired.length, 0);

  const dPatched = moveRoP5DialLock(d, 561, 320, { patchPolicy: p.patched }).state;
  assert.equal(dPatched.deadzone, 19);

  const makeRoll = (pol) => {
    const ctl = createRoP5RollNumberLock({ target: 1111, success: 1, cancel: 2, patchPolicy: pol });
    for (let i = 0; i < 15; i += 1) stepRoP5RollNumberLock(ctl);
    return ctl;
  };
  const rStrict = makeRoll(p.strict);
  roP5RollDrag(rStrict, 0, 20);
  assert.deepEqual(roP5RollDrag(rStrict, 0, 236), []);

  const rPatched = makeRoll(p.patched);
  roP5RollDrag(rPatched, 0, 20);
  const rolled = roP5RollDrag(rPatched, 0, 236);
  assert.equal(rolled[0]?.type, 'roll-start');
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B19'));
});

test('ROP5-B20: Montage testimony-check hides touch panel reg 74 in patched mode', async () => {
  const p = mkPolicies();
  const tables = parseRoP5Tables(await fetchBytes('blobs/xlsx.png/container.bin'));
  const geometry = await rop5MontageFormGeometry(fetchBytes, tables, SURFACE);
  let v = createRoP5Montage({ match: 1, mismatch: 2, cancel: 3, geometry });
  v = stepMontageTicks(v, 30);
  assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
  assert.equal(v.ui.shown[74], true);

  const sStrict = roP5MontageAction(v, { type: 'testimony-check', patchPolicy: p.strict }).state;
  assert.equal(sStrict.ui.shown[74], true);
  assert.equal(p.fired.length, 0);

  const sPatched = roP5MontageAction(v, { type: 'testimony-check', patchPolicy: p.patched }).state;
  assert.equal(sPatched.ui.shown[74], false);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B20'));
});

test('ROP5-B21: explicit BGM stop clears ducked/duckRef so voice end never restores old vol', () => {
  const p = mkPolicies();
  const runAudio = (pol) => {
    let st = createRoP5Audio({ soundCount: 16 });
    st = audioHandle(st, { k: 'firstPlay' }).state;
    st = audioHandle(st, { k: 'play', bus: 0, ch: 0, id: 1, vol: 100, loop: -1 }).state;
    st = audioHandle(st, { k: 'play', bus: 2, ch: 0, id: 10, vol: 100, loop: 1 }).state;
    assert.equal(st.ducked, true);
    st = audioHandle(st, { k: 'stop', bus: 0, ch: 0, patchPolicy: pol }).state;
    st = audioHandle(st, { k: 'stop', bus: 2, ch: 0 }).state;
    return st;
  };

  const aStrict = runAudio(p.strict);
  assert.equal(aStrict.ch[0].vol, 100, 'strict restores old BGM vol even after BGM stop');
  assert.equal(p.fired.length, 0);

  const aPatched = runAudio(p.patched);
  assert.equal(aPatched.ducked, false);
  assert.equal(aPatched.ch[0].vol, 70);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B21'));
});

test('ROP5-B22: fixes negative chapter clear alias, op236 < 0 bounds, op205 u16@8, and op229 32-bit ms', () => {
  const p = mkPolicies();
  const sdStrict = createRoP5ServerData(createRoP5HostProfile(), { patchPolicy: p.strict });
  sdStrict.setSwitchClearChapter(7, 1);
  assert.equal(sdStrict.getSwitchClearChapter(-1), 1);

  const sdPatched = createRoP5ServerData(createRoP5HostProfile(), { patchPolicy: p.patched });
  sdPatched.setSwitchClearChapter(7, 1);
  assert.equal(sdPatched.getSwitchClearChapter(-1), 0);

  // op205 indirect: f4 bit0 set, variable idx = 2 in u16@8, val = 1 at @10
  const chunk205 = encodeChunk([{
    id: 1600,
    cmds: [
      { op: 205, f4: 1, args: [...u16le(2), 1], argc: 2 },
      { op: 2 },
    ],
  }]);
  let seenId = null;
  const run205 = (pol) => {
    seenId = null;
    const vars = Array.from({ length: 32 }, (_, i) => (i === 2 ? 47 : 0));
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk1], [3, chunk205]]),
      gameState: stubGameState({ setSwitchEvent: (id) => { seenId = id; return 1; } }),
      patchPolicy: pol,
    });
    s.loadScvars(vars);
    s.fireBlock(1600);
    return s.tick(100);
  };
  assert.throws(() => run205(p.strict), /oob|range|idx/i);
  assert.equal(run205(p.patched).state, 'done');
  assert.equal(seenId, 47);

  // op229: +90s wraps in s16 under strict vs keeps 32-bit ms under patched
  const chunk229 = encodeChunk([{
    id: 1601,
    cmds: [
      { op: 228, args: [...u16le(1), ...u16le(10), ...u32le(1701)] },
      { op: 229, args: [...u16le(1), ...u16le(90)] },
      { op: 2 },
    ],
  }]);
  p.reset();
  const sStrictTimer = createRoP5Session({ chunks: new Map([[1, realChunk1], [3, chunk229]]), gameState: stubGameState(), patchPolicy: p.strict });
  sStrictTimer.fireBlock(1601);
  sStrictTimer.tick(1000);
  assert.equal(sStrictTimer.vmTimerState().main.durationMs, 34464);
  assert.equal(p.fired.length, 0);

  const sPatchedTimer = createRoP5Session({ chunks: new Map([[1, realChunk1], [3, chunk229]]), gameState: stubGameState(), patchPolicy: p.patched });
  sPatchedTimer.fireBlock(1601);
  sPatchedTimer.tick(1000);
  assert.equal(sPatchedTimer.vmTimerState().main.durationMs, 100000);

  // op236 negative idx bounds check
  const chunk236 = encodeChunk([{ id: 1602, cmds: [{ op: 236 }, { op: 2 }] }]);
  const run236 = (pol) => {
    let started = false;
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk1], [3, chunk236]]),
      gameState: stubGameState({
        getSwitchGoalIdx: () => -1,
        getGoalRow: () => ({ withinRange: true, active: 0, startShown: 5 }),
        startBigGoalIdx: () => { started = true; },
      }),
      patchPolicy: pol,
    });
    s.fireBlock(1602);
    s.tick(100);
    return started;
  };
  assert.equal(run236(p.strict), true);
  assert.equal(run236(p.patched), false);
  assert.ok(p.fired.some((e) => e.id === 'ROP5-B22'));
});

// ---------------------------------------------------------------------------
// 3. Unconditional Round-2 porting fixes
// ---------------------------------------------------------------------------

test('Unconditional porting fixes: opcodes[205], sprite sel=8 AddParamGray, bg blend ops, transfer rollback', () => {
  assert.deepEqual(ROP5_OPCODES[205].av, [['u16', 8], ['i8', 10]]);
  const link = { flags: 0x10, selector: 8, amount: 80, rot: 0, alpha: 100, rgb: [0, 0, 0], scaleX: 100, scaleY: 100 };
  assert.equal(applyRoP5LinkFx(freshRoP5Fx(), link, false).fx.gray, 80);

  const bg = planRoP5BgEffectOps(
    { blend: { subType: 1, color: 0xff112233, alpha: 50 } },
    960, 640,
  );
  assert.equal(bg[0].composite, 'multiply');

  const map = new Map([['roomofprey5.sfa', 'OLD']]);
  const st = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => (k === 'fail' ? false : (map.set(k, v), true)),
    removeItem: (k) => { map.delete(k); },
  };
  const res = rop5TransferFlushLive(st, {
    writes: [{ key: 'fail', value: 'x' }, { key: 'roomofprey5.ok', value: 'y' }],
    deletes: ['roomofprey5.sfa'],
    holdWrite: { key: ROP5_XFER_HOLD_KEY, value: '{}' },
    holdDelete: false,
  });
  assert.equal(res.written, 0);
  assert.equal(res.deleted, 0);
  assert.equal(map.get('roomofprey5.sfa'), 'OLD');
});

// ---------------------------------------------------------------------------
// 4. Documentation and policy catalog parity (24/24)
// ---------------------------------------------------------------------------

test('Pack 5 docs stay in 1:1 sync with ROP5_PATCH_CATALOG and 24/24 triage', () => {
  const candidatesDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop5-original-bug-candidates.md'), 'utf8');
  const fixesDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop5-original-bug-fixes.md'), 'utf8');
  const auditDoc = fs.readFileSync(path.join(ROOT, 'docs', 'rop5-cleanroom-audit.md'), 'utf8');

  assert.match(candidatesDoc, /24\/24/);
  assert.match(candidatesDoc, /미결 0건/);
  assert.match(candidatesDoc, /S11-R2-03/);
  assert.match(candidatesDoc, /S09-R2-03/);

  assert.match(fixesDoc, /RoP5PatchPolicy/);
  assert.match(fixesDoc, /24\/24/);
  assert.match(fixesDoc, /AddParamGray/);
  for (const offlineId of ['ROP5-OFFLINE-NET', 'ROP5-OFFLINE-FORMS', 'ROP5-VOICE-REPLAY', 'ROP5-STORAGE-IDB']) {
    assert.ok(fixesDoc.includes(offlineId), `missing ${offlineId}`);
  }
  for (const id of Object.keys(ROP5_PATCH_CATALOG)) {
    assert.ok(candidatesDoc.includes(id), `candidates doc missing ${id}`);
    assert.ok(fixesDoc.includes(id), `fixes doc missing ${id}`);
    assert.ok(auditDoc.includes(id), `audit doc missing ${id}`);
  }
  for (let i = 1; i <= 24; i += 1) {
    const sec = `| S${String(i).padStart(2, '0')} |`;
    assert.ok(auditDoc.includes(sec), `audit doc missing ${sec}`);
  }
});
