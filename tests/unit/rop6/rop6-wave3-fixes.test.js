// Wave 3 regression suite: every Stage-1/Stage-2 fix pinned against real
// staged blobs/forms and the real host factories.
//   P0-11 lockpick pin origin, keypad type2 11-digit LCD clamp,
//   PassDecode Form-42 key sprites + attempt pagination, minigame onSfx,
//   Timing verdict render + off-clock press frames, QTE geom.onSfx/paused,
//   P0-13 talent text slots + STOP cut, talent/host audio wiring,
//   debug-HUD gating + stack/QTE source wiring.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop, createRoP6TitleHosts } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6Minigame, roP6MinigameSpec } from '../../../src/packs/rop6/core/minigames/minigame.js';
import { createRop6MinigamesHost } from '../../../src/packs/rop6/host/minigames.js';
import { createRoP6QteModel, ROP6_QTE_ELEMENT_STATE } from '../../../src/packs/rop6/core/minigames/qte.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import {
  planRoP6KeypadDigits, planRoP6LockpickWidgets, planRoP6PassDecodeKeySprites,
  planRoP6PassDecodeWidgets, planRop6TalentText, sliceRoP6TaggedVisible,
  ROP6_PASSDECODE_KEY_ORDER, ROP6_PASSDECODE_SET,
  ROP6_PASSDECODE_TRY_GLYPHS, ROP6_PASSDECODE_TRY_SET,
} from '../../../src/packs/rop6/render/inplay-art.js';
import { planRoP6TimingWidget } from '../../../src/packs/rop6/render/timing-paint.js';
import { createRoP6TalentUi, ROP6_TALENT_UI_TICKS } from '../../../src/packs/rop6/ui/talent-screen.js';
import { rop6CreateFaCaches } from '../../../src/packs/rop6/host/state.js';
import { packMemoryBudget } from '../../../src/platform/adapters/resource-scope.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const GAMEUI = path.join(ASSETS6, 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
const SURFACE = { width: 1280, height: 768 };
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadForm(formIndex) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(GAMEUI, `1_${formIndex}.bin`)));
  const form = parseRoP6Form(bytes, { formIndex });
  const adj = rop6AdjustFormTree(form, bytes);
  const elements = rop6UiFormElements(bytes, INFO, form);
  const rectOf = (name) => {
    const el = elements.find((e) => e.name === name);
    if (!el) return null;
    const a = adj.get(el.offset);
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : { ...el.rect };
  };
  return { bytes, form, elements, rectOf };
}

/** The exact source between two markers (the end marker must follow the start). */
function sourceSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `missing end marker: ${endMarker}`);
  assert.ok(end > start, `${startMarker} must precede ${endMarker}`);
  return src.slice(start, end);
}

function tickN(mg, n) {
  for (let i = 0; i < n; i += 1) mg.state.tick();
}

/* ------------------------------------------------------------------ */
/* 1. Lockpick pin origin (P0-11)                                      */
/* ------------------------------------------------------------------ */

test('wave3 P0-11: lockpick pins expose a fixed (x, y) origin separate from the oscillating box; the planner prefers the origin and falls back to the box', () => {
  const mg = createRoP6Minigame(roP6MinigameSpec(225, [0, 0, 0, 0, 1, 0, 2, 0]));
  assert.equal(mg.state.refused, undefined, 'set 0 judges');
  const first = mg.state.read();
  assert.ok(first.pins.length >= 1, 'set 0 ships pins');
  const origins = first.pins.map((p) => [p.x, p.y]);
  for (const [x, y] of origins) assert.ok(Number.isFinite(x) && Number.isFinite(y), 'every pin carries a finite fixed origin');
  const boxYs = new Set();
  for (let i = 0; i < 25; i += 1) {
    mg.state.tick();
    const snap = mg.state.read();
    snap.pins.forEach((p, idx) => {
      assert.deepEqual([p.x, p.y], origins[idx], `pin ${p.slot} origin stays fixed while its box oscillates`);
    });
    boxYs.add(snap.pins[0].box.y);
  }
  assert.ok(boxYs.size >= 5, `pin0 box.y oscillates over 25 frames (${[...boxYs].join(',')})`);

  const snap = mg.state.read();
  const planned = planRoP6LockpickWidgets(snap, null, null).sprites.filter((s) => s.key.startsWith('pin'));
  assert.equal(planned.length, snap.pins.length);
  snap.pins.forEach((p, idx) => {
    assert.deepEqual([planned[idx].x, planned[idx].y], [Math.trunc(p.x), Math.trunc(p.y)], `pin${p.slot} draws at its fixed origin, not the oscillating box`);
  });

  const boxOnly = { ...snap, pins: snap.pins.map((p) => ({ slot: p.slot, type: p.type, rec7: p.rec7, cut: p.cut, box: p.box })) };
  const fallback = planRoP6LockpickWidgets(boxOnly, null, null).sprites.filter((s) => s.key.startsWith('pin'));
  snap.pins.forEach((p, idx) => {
    assert.deepEqual([fallback[idx].x, fallback[idx].y], [Math.trunc(p.box.x), Math.trunc(p.box.y)], `pin${p.slot} falls back to (box.x, box.y) when the origin is omitted`);
  });

  const originOnly = { ...snap, pins: snap.pins.map((p) => ({ slot: p.slot, type: p.type, rec7: p.rec7, cut: p.cut, x: p.x, y: p.y })) };
  const originPlanned = planRoP6LockpickWidgets(originOnly, null, null).sprites.filter((s) => s.key.startsWith('pin'));
  assert.equal(originPlanned.length, snap.pins.length, 'finite (x, y) alone still draws the pin');
});

/* ------------------------------------------------------------------ */
/* 2. Keypad type2 11-digit LCD clamp                                  */
/* ------------------------------------------------------------------ */

test('wave3 keypad type2: an 11-digit entry never escapes the real Form-11 number area at any typed length', () => {
  const f11 = loadForm(10); // Form 11 (file 1_10.bin)
  const area = f11.rectOf('m_pnlNumberDrawArea');
  const base0 = f11.rectOf('m_pnlNumberBaseArea0');
  const base1 = f11.rectOf('m_pnlNumberBaseArea1');
  assert.deepEqual(area, { x: 456, y: 77, w: 354, h: 97 }, 'real Form-11 m_pnlNumberDrawArea');
  assert.ok(base0 && base1, 'real base areas resolve');
  const digitW = base0.w;
  const keyText = '82871061101';
  assert.equal(keyText.length, 11);
  for (let n = 0; n <= 11; n += 1) {
    const input = keyText.slice(0, n).split('');
    const plan = planRoP6KeypadDigits({ input, len: 11 }, area, base0, base1, 'type2');
    const digits = plan.sprites.filter((s) => s.key.startsWith('digit'));
    assert.ok(digits.length >= 1, `typed ${n}: digit sprites emit`);
    for (const s of digits) {
      assert.ok(s.x >= area.x && s.x + digitW <= area.x + area.w,
        `typed ${n}: ${s.key} at x=${s.x} (w=${digitW}) stays inside [${area.x}..${area.x + area.w}]`);
    }
  }
  const full = planRoP6KeypadDigits({ input: keyText.split(''), len: 11 }, area, base0, base1, 'type2')
    .sprites.filter((s) => s.key.startsWith('digit'));
  const last = full[full.length - 1];
  assert.equal(last.x + digitW, area.x + area.w, 'the clamped run right-aligns its last digit to the area edge');
});

/* ------------------------------------------------------------------ */
/* 3. PassDecode key sprites + pagination                              */
/* ------------------------------------------------------------------ */

test('wave3 passDecode keys: all 14 real Form-42 keys emit from set 794 (data 1..14 normal, 89..102 pushed)', () => {
  assert.equal(ROP6_PASSDECODE_SET, 794);
  const f42 = loadForm(41); // Form 42 (file 1_41.bin)
  const normal = planRoP6PassDecodeKeySprites(f42.rectOf);
  assert.equal(normal.sprites.length, 14, 'all 14 Form-42 keys resolve');
  ROP6_PASSDECODE_KEY_ORDER.forEach((suf, idx) => {
    const s = normal.sprites[idx];
    const r = f42.rectOf(`m_pnlKeyPush_${suf}`) || f42.rectOf(`m_pnlTouch_Key${suf}`);
    assert.ok(r, `real rect for key ${suf}`);
    assert.deepEqual([s.key, s.set, s.data, s.x, s.y], [`passKey_${suf}`, 794, idx + 1, Math.trunc(r.x), Math.trunc(r.y)],
      `key ${suf} draws normal data ${idx + 1} at its Form-42 rect`);
  });
  assert.equal(normal.sprites.find((s) => s.key === 'passKey_Enter').data, 14, "Enter's normal data is 14");
  ROP6_PASSDECODE_KEY_ORDER.forEach((suf, idx) => {
    const pushed = planRoP6PassDecodeKeySprites(f42.rectOf, suf).sprites.find((s) => s.key === `passKey_${suf}`);
    assert.equal(pushed.data, 89 + idx, `pressed ${suf} draws pushed data ${89 + idx}`);
    assert.equal(pushed.set, 794);
  });
  assert.equal(planRoP6PassDecodeKeySprites(f42.rectOf, 'Enter').sprites.find((s) => s.key === 'passKey_Enter').data, 102, "Enter's pushed data is 102");
});

test('wave3 passDecode pagination: 12 attempts paginate by 10 (page 0 = rows 0..9; page 1 or omitted = rows 10..11)', () => {
  const f42 = loadForm(41);
  const numRects = [0, 1, 2].map((i) => f42.rectOf(`m_pnlCurInputNum${i}`));
  const rowRects = Array.from({ length: 10 }, (_, i) => f42.rectOf(`m_pnlRecordArea${i}`));
  const tryArea = f42.rectOf('m_pnlTryCountArea');
  // Encode the attempt index in digit 0 via the bank offset (1..9,0,*,# = 0..11)
  // so a row's data identifies exactly which attempt it came from.
  const charForOffset = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '*', '#'];
  const attempts = Array.from({ length: 12 }, (_, i) => ({
    input: [charForOffset[i], '2', '3'],
    results: ['miss', 'miss', 'miss'],
  }));
  const rec0Data = (plan, row) => plan.sprites.find((s) => s.key === `rec${row}_0`)?.data;
  const base = { input: [], count: 0, tries: 12, maxTries: 99, attempts };

  const page0 = planRoP6PassDecodeWidgets({ ...base, page: 0 }, numRects, tryArea, rowRects, 41);
  for (let row = 0; row < 10; row += 1) {
    assert.equal(rec0Data(page0, row), 38 + row,
      `page 0 row ${row} is attempt ${row} (miss bank 38 + offset ${row})`);
    assert.equal(page0.sprites.find((s) => s.key === `rec${row}_0`).y, Math.trunc(rowRects[row].y));
  }
  assert.equal(page0.sprites.some((s) => s.key.startsWith('rec10')), false, 'page 0 shows no eleventh row');

  const page1 = planRoP6PassDecodeWidgets({ ...base, page: 1 }, numRects, tryArea, rowRects, 41);
  assert.equal(rec0Data(page1, 0), 38 + 10, 'page 1 row 0 is attempt 10');
  assert.equal(rec0Data(page1, 1), 38 + 11, 'page 1 row 1 is attempt 11');
  assert.equal(page1.sprites.some((s) => s.key === 'rec2_0'), false, 'page 1 stops at attempt 11');

  const omitted = planRoP6PassDecodeWidgets(base, numRects, tryArea, rowRects, 41);
  assert.deepEqual(
    omitted.sprites.filter((s) => s.key.startsWith('rec')).map((s) => [s.key, s.data]),
    page1.sprites.filter((s) => s.key.startsWith('rec')).map((s) => [s.key, s.data]),
    'an omitted page lands on the last page (rows 10..11)',
  );
});

/* ------------------------------------------------------------------ */
/* 4. Minigame SFX (opts.onSfx opt-in)                                 */
/* ------------------------------------------------------------------ */

const xov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
const yov = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h;

/** Grab the pick and walk it to pin 0's edge, stepping in only on an armed,
 *  y-overlapping frame — the crash leg. Ends in mode 2. */
function driveLockpickToCrash(mg) {
  tickN(mg, 11);
  assert.equal(mg.state.read().mode, 0, 'lockpick intro settles into play');
  const r0 = mg.state.read();
  const fb = r0.pickFat;
  let touchX = Math.floor(fb.x + fb.w / 2);
  const pressY = Math.floor(fb.y + fb.h / 2);
  assert.equal(mg.state.press(touchX, pressY).hit, true, 'grab inside the fat pick box');
  for (let i = 0; i < 3000; i += 1) {
    const r = mg.state.read();
    if (r.mode !== 0) break;
    const pin = r.pins[r.idx];
    assert.ok(pin, 'a current pin exists while playing');
    const right = r.pickThin.x + r.pickThin.w;
    const stepped = { ...r.pickThin, x: r.pickThin.x + 2 };
    if (pin.rec7 !== 1 && xov(stepped, pin.box) && yov(stepped, pin.box)) {
      touchX += 2;
      mg.state.dragTo(touchX);
      mg.state.tick();
      break;
    }
    if (right < pin.box.x) { touchX += 1; mg.state.dragTo(touchX); }
    mg.state.tick();
  }
  assert.equal(mg.state.read().mode, 2, 'the armed overlap takes the death (crash) leg');
}

function placeFirstJigsawPiece(mg) {
  tickN(mg, 11);
  assert.equal(mg.state.read().mode, 0, 'jigsaw intro settles into play');
  const p = mg.state.read().pieces[0];
  assert.equal(mg.state.press(p.x + (p.w >> 1), p.y + (p.h >> 1)).hit, true, 'piece is grabbable');
  mg.state.dragTo(p.home.x + (p.w >> 1), p.home.y + (p.h >> 1));
  return mg.state.lift();
}

function driveDialRoll(mg) {
  tickN(mg, 11);
  assert.equal(mg.state.press().armed, true, 'dial press arms rotation');
  return mg.state.rotate(10);
}

function drivePassDecodeRetry(mg) {
  tickN(mg, 11);
  assert.equal(mg.state.read().mode, 0, 'passDecode intro settles into play');
  mg.state.keyPress(1);
  mg.state.keyPress(2);
  mg.state.keyPress(3);
  return mg.state.enter();
}

test('wave3 minigame sfx: opts.onSfx fires all 7 native sounds; omitted onSfx is silent and never throws', () => {
  const sounds = [];
  const onSfx = (name) => sounds.push(name);

  const lp = createRoP6Minigame(roP6MinigameSpec(225, [0, 0, 0, 0, 1, 0, 2, 0]), { onSfx });
  driveLockpickToCrash(lp);
  assert.deepEqual(sounds, ['minigame_lockpick_start', 'minigame_lockpick_crash']);

  const jig = createRoP6Minigame({ game: 'jigsaw', win: 7, lose: 9 }, { onSfx });
  assert.equal(placeFirstJigsawPiece(jig).placed, true, 'the piece snaps home');
  assert.deepEqual(sounds.slice(2), ['minigame_jigsaw_piece_take', 'minigame_jigsaw_piece_match']);

  const dial = createRoP6Minigame({ game: 'dialLock', key: [1, 2, 3, 4], count: 4, win: 1, lose: 2 }, { onSfx });
  assert.equal(driveDialRoll(dial).shed, true, 'a 10-degree turn sheds a detent');
  assert.equal(sounds.at(-1), 'minigame_diallock_dial_roll');

  const roll = createRoP6Minigame({ game: 'rollNumber', key: 1234, win: 1, lose: 2 }, { onSfx });
  roll.state.roll(0, 1);
  roll.state.roll(0, 0);
  assert.deepEqual(roll.state.wheels, [1, 0, 0, 0]);
  assert.equal(sounds.at(-1), 'minigame_rolllock_rolling', 'a zero delta stays silent');

  const pd = createRoP6Minigame({ game: 'passDecode', keyText: '481', maxTries: 9, win: 27, lose: 0 }, { onSfx });
  const judged = drivePassDecodeRetry(pd);
  assert.deepEqual([judged.judged, judged.won], [true, false], 'a wrong entry is judged and retried');
  assert.equal(sounds.at(-1), 'minigame_passdecoder_retry');

  assert.deepEqual(new Set(sounds), new Set([
    'minigame_lockpick_start', 'minigame_lockpick_crash',
    'minigame_jigsaw_piece_take', 'minigame_jigsaw_piece_match',
    'minigame_diallock_dial_roll', 'minigame_rolllock_rolling',
    'minigame_passdecoder_retry',
  ]), 'all 7 native minigame sounds fire through opts.onSfx');

  // The loop-side contract (rop6-core-p1): no onSfx is minted by the loop,
  // so the same drives run silent and the outcomes are unchanged.
  assert.doesNotThrow(() => {
    const lp2 = createRoP6Minigame(roP6MinigameSpec(225, [0, 0, 0, 0, 1, 0, 2, 0]));
    driveLockpickToCrash(lp2);
    const jig2 = createRoP6Minigame({ game: 'jigsaw', win: 7, lose: 9 });
    assert.equal(placeFirstJigsawPiece(jig2).placed, true);
    const dial2 = createRoP6Minigame({ game: 'dialLock', key: [1, 2, 3, 4], count: 4, win: 1, lose: 2 });
    assert.equal(driveDialRoll(dial2).shed, true);
    const roll2 = createRoP6Minigame({ game: 'rollNumber', key: 1234, win: 1, lose: 2 });
    roll2.state.roll(0, 1);
    assert.deepEqual(roll2.state.wheels, [1, 0, 0, 0]);
    const pd2 = createRoP6Minigame({ game: 'passDecode', keyText: '481', maxTries: 9, win: 27, lose: 0 });
    assert.equal(drivePassDecodeRetry(pd2).judged, true);
  }, 'every sfx drive is silent/no-throw without opts.onSfx');
});

/* ------------------------------------------------------------------ */
/* 5. Timing QTE verdict render + off-clock frame count                */
/* ------------------------------------------------------------------ */

test('wave3 timing widget: phase 2/3 with verdict 0 still renders the win/lose verdict art at the result cut', () => {
  const st = {
    window: { bound: 1000, step: 10, start: 300, span: 400 },
    pos: 300, dir: 1, phase: 1, inWindow: true, verdict: 0, frames: 3,
  };
  const win = planRoP6TimingWidget({ ...st, phase: 2, verdict: 0, resultHold: 5 }, { cutCounts: { result: 18 } });
  assert.equal(win.verdict.kind, 'win', 'phase 2 (success hold) is a win even before the verdict byte lands');
  const winResult = win.ops.find((o) => o.role === 'result');
  assert.deepEqual([winResult.data, winResult.cut], [18, 5], 'win result sprite is data 18 at cut = resultHold (5 % 18)');

  const lose = planRoP6TimingWidget({ ...st, phase: 3, verdict: 0, resultHold: 5 }, { cutCounts: { result: 18 } });
  assert.equal(lose.verdict.kind, 'lose', 'phase 3 (fail hold) is a lose');
  const loseResult = lose.ops.find((o) => o.role === 'result');
  assert.deepEqual([loseResult.data, loseResult.cut], [21, 5], 'lose result sprite is data 21 at cut 5');
});

test('wave3 timing model: a press edge in phase 1 transitions the phase without bumping state.frames; a bare tick() bumps it', () => {
  const m = createRoP6QteModel(
    { kind: 'timing', sfx: 777, stepSrc: 30, startSrc: 300, spanSrc: 400, win: 1, lose: 2 },
    { cx: 640, cy: 384, surfaceW: 1280, surfaceH: 768 },
  );
  let guard = 0;
  while (m.state.phase !== 1 && guard < 100) { m.tick(null); guard += 1; }
  assert.equal(m.state.phase, 1, 'appear settles into current');
  const beforeBare = m.state.frames;
  m.tick(null);
  assert.equal(m.state.frames, beforeBare + 1, 'a bare tick() is a frame');
  assert.equal(m.state.phase, 1, 'still current after one bare tick');
  const beforePress = m.state.frames;
  m.tick({ press: true, x: 0, y: 0 });
  assert.equal(m.state.frames, beforePress, 'the press edge is off-clock: frames does not bump');
  assert.notEqual(m.state.phase, 1, 'the press transitions out of current (result hold)');
});

/* ------------------------------------------------------------------ */
/* 6. QTE geom.onSfx & geom.paused                                     */
/* ------------------------------------------------------------------ */

const GEOM_FILL = { cx: 640, cy: 384, radius: 144, widgetH: 288, surfaceW: 1280, surfaceH: 768 };
const tapFrame = (m, x = 640, y = 384) => { m.tick({ press: true, x, y }); m.tick({ lift: true, x, y }); m.tick(null); };
function toTimerCurrent(m) {
  let g = 0;
  while (m.state.el !== ROP6_QTE_ELEMENT_STATE.current && g < 200) { m.tick(null); g += 1; }
  assert.equal(m.state.el, ROP6_QTE_ELEMENT_STATE.current, 'timer element reaches current');
}
function driveTabHit(m) {
  let g = 0;
  while ((!m.state.children?.[0] || m.state.children[0].name !== 'current') && g < 200) { m.tick(null); g += 1; }
  const child = m.state.children[0];
  assert.ok(child, 'tab child spawned');
  m.tick({ press: true, x: child.x, y: child.y });
  m.tick({ x: child.x, y: child.y });
  return child;
}
function driveSlideHits(m, count) {
  for (let round = 0; round < 200 && m.state.nodesDone < count; round += 1) {
    const node = m.state.nodes[m.state.nodesDone];
    if (!node) { m.tick(null); continue; }
    m.tick({ press: true, x: node.x, y: node.y });
    m.tick(null);
  }
  assert.equal(m.state.nodesDone, count, `slide hit ${count} nodes`);
}

test('wave3 qte onSfx: geom.onSfx fires {op:play} across Tab/Rush/Release/Slide/Timing and {op:stop} on Release release and state change', () => {
  // Tab
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'tab', x: 50, y: 50, budget: 30, sfx: 555, win: 1, lose: 2 }, { ...GEOM_FILL, onSfx: (e) => sfx.push(e) });
    driveTabHit(m);
    assert.deepEqual(sfx, [{ op: 'play', id: 555 }], 'tab hit plays its sfx');
  }
  // Rush
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'rush', budget: 50, rateDiv: 4, sfx: 666, win: 1, lose: 2 }, { ...GEOM_FILL, onSfx: (e) => sfx.push(e) });
    toTimerCurrent(m);
    tapFrame(m);
    assert.ok(m.state.bar > 0, 'the tap filled the bar');
    assert.deepEqual(sfx, [{ op: 'play', id: 666 }], 'rush tap plays its sfx');
  }
  // Release: hold plays once, letting go stops, re-hold plays, leaving current while holding stops
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'release', budget: 60, rateDiv: 30, sfx: 888, win: 1, lose: 2 }, { ...GEOM_FILL, onSfx: (e) => sfx.push(e) });
    toTimerCurrent(m);
    m.tick({ x: 640, y: 384 });
    m.tick({ x: 640, y: 384 });
    assert.deepEqual(sfx, [{ op: 'play', id: 888 }], 'the first held frame plays, held frames do not re-play');
    m.tick(null);
    assert.deepEqual(sfx, [{ op: 'play', id: 888 }, { op: 'stop', id: 888 }], 'letting go stops the touch sfx');
    m.tick({ x: 640, y: 384 });
    assert.deepEqual(sfx.at(-1), { op: 'play', id: 888 }, 're-holding plays again');
  }
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'release', budget: 60, rateDiv: 30, sfx: 888, win: 1, lose: 2 }, { ...GEOM_FILL, onSfx: (e) => sfx.push(e) });
    toTimerCurrent(m);
    let g = 0;
    while (m.state.el === ROP6_QTE_ELEMENT_STATE.current && g < 500) { m.tick({ x: 640, y: 384 }); g += 1; }
    assert.equal(m.state.elName, 'success', 'a sustained hold leaves current for success');
    assert.deepEqual(sfx, [{ op: 'play', id: 888 }, { op: 'stop', id: 888 }], 'leaving current while holding stops the touch sfx (state change)');
  }
  // Slide
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'slide', nodes: [1, 2], budget: 100, sfx: 999, win: 1, lose: 2 }, { surfaceW: 1280, surfaceH: 768, onSfx: (e) => sfx.push(e) });
    driveSlideHits(m, 2);
    assert.deepEqual(sfx, [{ op: 'play', id: 999 }, { op: 'play', id: 999 }], 'each slide node hit plays its sfx');
  }
  // Timing
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'timing', sfx: 777, stepSrc: 30, startSrc: 300, spanSrc: 400, win: 1, lose: 2 }, { cx: 640, cy: 384, surfaceW: 1280, surfaceH: 768, onSfx: (e) => sfx.push(e) });
    let g = 0;
    while (m.state.phase !== 1 && g < 100) { m.tick(null); g += 1; }
    assert.equal(m.state.phase, 1);
    m.tick({ press: true, x: 0, y: 0 });
    assert.deepEqual(sfx, [{ op: 'play', id: 777 }], 'the timing press plays its sfx');
  }
});

test('wave3 qte onSfx: a signed 0xffffffff sfx id (-1) is ignored on every kind while progress still happens', () => {
  const neg = 0xffffffff; // stored unsigned; makeQteFireSfx reads it s32 -> -1 -> ignored
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'timing', sfx: neg, stepSrc: 30, startSrc: 300, spanSrc: 400, win: 1, lose: 2 }, { surfaceW: 1280, surfaceH: 768, onSfx: (e) => sfx.push(e) });
    let g = 0;
    while (m.state.phase !== 1 && g < 100) { m.tick(null); g += 1; }
    m.tick({ press: true, x: 0, y: 0 });
    assert.notEqual(m.state.phase, 1, 'timing press still judges');
    assert.deepEqual(sfx, [], 'timing -1 fires nothing');
  }
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'rush', budget: 50, rateDiv: 4, sfx: neg, win: 1, lose: 2 }, { ...GEOM_FILL, onSfx: (e) => sfx.push(e) });
    toTimerCurrent(m);
    tapFrame(m);
    assert.ok(m.state.bar > 0, 'rush tap still fills');
    assert.deepEqual(sfx, []);
  }
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'release', budget: 60, rateDiv: 30, sfx: neg, win: 1, lose: 2 }, { ...GEOM_FILL, onSfx: (e) => sfx.push(e) });
    toTimerCurrent(m);
    m.tick({ x: 640, y: 384 });
    m.tick(null);
    assert.deepEqual(sfx, [], 'release -1 fires neither play nor stop');
  }
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'tab', x: 50, y: 50, budget: 30, sfx: neg, win: 1, lose: 2 }, { ...GEOM_FILL, onSfx: (e) => sfx.push(e) });
    const child = driveTabHit(m);
    assert.ok(child, 'tab hit still lands');
    assert.deepEqual(sfx, []);
  }
  {
    const sfx = [];
    const m = createRoP6QteModel({ kind: 'slide', nodes: [1, 2], budget: 100, sfx: neg, win: 1, lose: 2 }, { surfaceW: 1280, surfaceH: 768, onSfx: (e) => sfx.push(e) });
    driveSlideHits(m, 2);
    assert.deepEqual(sfx, []);
  }
});

test('wave3 qte paused: geom.paused() freezes progress cleanly and the model resumes when it clears', () => {
  // Timing: phase/pos frozen, then resumes to current
  {
    let paused = true;
    const m = createRoP6QteModel({ kind: 'timing', sfx: 1, stepSrc: 30, startSrc: 300, spanSrc: 400, win: 1, lose: 2 }, { surfaceW: 1280, surfaceH: 768, paused: () => paused });
    for (let i = 0; i < 15; i += 1) m.tick(null);
    assert.deepEqual([m.state.phase, m.state.pos, m.state.verdict], [0, 0, 0], 'timing progress frozen in appear');
    assert.equal(m.state.frozen, 15);
    paused = false;
    let g = 0;
    while (m.state.phase !== 1 && g < 100) { m.tick(null); g += 1; }
    assert.equal(m.state.phase, 1, 'timing resumes when paused clears');
  }
  // Rush: still in appear with no elapsed/bar
  {
    const m = createRoP6QteModel({ kind: 'rush', budget: 10, rateDiv: 4, sfx: 1, win: 1, lose: 2 }, { ...GEOM_FILL, paused: () => true });
    for (let i = 0; i < 25; i += 1) m.tick(null);
    assert.deepEqual([m.state.elName, m.state.elapsed, m.state.bar, m.state.verdict], ['appear', 0, 0, 0]);
    assert.equal(m.state.frozen, 25);
  }
  // Tab: the child ring never ages
  {
    const m = createRoP6QteModel({ kind: 'tab', x: 50, y: 50, budget: 30, sfx: 1, win: 1, lose: 2 }, { ...GEOM_FILL, paused: () => true });
    for (let i = 0; i < 25; i += 1) m.tick(null);
    const child = m.state.children[0];
    assert.ok(child, 'tab child exists');
    assert.deepEqual([child.elapsed, child.age, child.counter, child.left], [0, 0, 0, 30], 'tab child progress frozen at birth');
  }
  // Slide: banner/elapsed frozen
  {
    const m = createRoP6QteModel({ kind: 'slide', nodes: [1, 2], budget: 10, sfx: 1, win: 1, lose: 2 }, { surfaceW: 1280, surfaceH: 768, paused: () => true });
    for (let i = 0; i < 25; i += 1) m.tick(null);
    assert.deepEqual([m.state.elName, m.state.nodesDone, m.state.banner.cut, m.state.verdict], ['appear', 0, 0, 0]);
    assert.equal(m.state.frozen, 25);
  }
});

/* ------------------------------------------------------------------ */
/* 7. Talent text slots (P0-13) & STOP cut                             */
/* ------------------------------------------------------------------ */

test('wave3 P0-13 talent text: mono slots anchor at _pnlMono0..3 (not (-2,-2)), talkBody clamps inside [40..1240] at y~637, tagged slicing preserves tags', () => {
  const f23 = loadForm(22); // Form 23 (file 1_22.bin)
  assert.deepEqual(f23.rectOf('_pnlMono0'), { x: 344, y: 204, w: 1, h: 1 }, 'real _pnlMono0 anchor');
  assert.deepEqual(f23.rectOf('_pnlMonoText'), { x: -2, y: -2, w: 1280, h: 768 }, 'the shared _pnlMonoText sits at (-2,-2)');
  assert.deepEqual(f23.rectOf('_pnlTText'), { x: -2, y: -2, w: 1280, h: 768 }, 'the shared _pnlTText sits at (-2,-2)');
  assert.equal(f23.rectOf('_pnlText').y, 637, 'the real body rect starts at y=637');

  const v = {
    alive: true,
    monos: [0, 1, 2, 3].map((pos) => ({ pos, text: `m${pos}`, alpha: 100 })),
    talk: { name: '형사', text: 'hello world', shown: 5 },
  };
  const slots = planRop6TalentText(v, f23.rectOf).slots;
  const byRole = (role) => slots.find((s) => s.role === role);
  const anchors = [[344, 204], [932, 204], [344, 530], [932, 530]];
  anchors.forEach(([x, y], pos) => {
    const slot = byRole(`mono${pos}`);
    assert.ok(slot, `mono${pos} slot emits`);
    assert.deepEqual([slot.x, slot.y], [x, y], `mono${pos} centres on _pnlMono${pos}, not the (-2,-2) shared rect`);
  });

  const body = byRole('talkBody');
  assert.ok(body, 'talkBody slot emits');
  assert.ok(body.x >= 40 && body.x + body.w <= 1240, `talkBody [${body.x}..${body.x + body.w}] clamps inside [40..1240]`);
  assert.equal(body.y, 637 + 45, 'talkBody centres on the real _pnlText rect (y=637, h=90), not (-2,-2)');
  assert.equal(body.text, 'hello', 'the shown count slices the body through the tagged slicer');

  const BEL = String.fromCharCode(7);
  const VT = String.fromCharCode(11);
  const CR = String.fromCharCode(13);
  assert.equal(sliceRoP6TaggedVisible(`${BEL}5hello${VT}world`, 3), `${BEL}5hel${VT}`,
    'truncation inside an unclosed colour run preserves the tag and appends the \\x0b closer');
  assert.equal(sliceRoP6TaggedVisible(`${BEL}5hi${VT}bye`, 10), `${BEL}5hi${VT}bye`, 'a complete tagged run passes through untouched');
  assert.equal(sliceRoP6TaggedVisible('abcdef', 3), 'abc', 'plain truncation');
  assert.equal(sliceRoP6TaggedVisible(`${CR}Xhello`, 2), `${CR}Xhe`, '\\x0d<X> tags pass through without counting');
});

test('wave3 talent STOP: view().talk.stop keeps exactly {armed, act, k} while talk.stopActCut tracks 0,1,...; skip() completes the line with stopVoice', () => {
  const ui = createRoP6TalentUi();
  ui.start({ label: 'x', a4: 354 });
  for (let i = 0; i < 200; i += 1) ui.tick();
  ui.talk({ op: 147, char: 1, voice: 1829, text: 'hello world stop line', a4: 60, win0: 10, win1: 50, stop: 397 });
  for (let i = 0; i < ROP6_TALENT_UI_TICKS.TEXT_IN + 12; i += 1) ui.tick();
  let talk = ui.view().talk;
  assert.ok(talk, 'a talk line is live');
  assert.deepEqual(Object.keys(talk.stop).sort(), ['act', 'armed', 'k'], 'stop carries exactly {armed, act, k} — no actCut inside stop');
  assert.deepEqual([talk.stop.armed, talk.stop.act, talk.stop.k], [true, false, 12], 'the stop is armed inside its window');
  assert.equal(talk.stopActCut, 0, 'stopActCut starts at 0 before the swipe');

  assert.equal(ui.swipe(0, 140).status, 'stopped', 'the swipe stops the line');
  talk = ui.view().talk;
  assert.deepEqual(Object.keys(talk.stop).sort(), ['act', 'armed', 'k'], 'stop keys stay exact after the swipe');
  assert.equal(talk.stop.act, true);
  assert.equal(talk.stopActCut, 0, 'the swipe frame is still cut 0');
  const cuts = [];
  for (let i = 0; i < 3; i += 1) { ui.tick(); cuts.push(ui.view().talk.stopActCut); }
  assert.deepEqual(cuts, [1, 2, 3], 'stopActCut advances 0,1,2,3... on the talk view');

  const ui2 = createRoP6TalentUi();
  ui2.start({});
  ui2.talk({ char: 0, voice: 1, text: 'abcde', a4: 20 });
  assert.equal(ui2.view().talk.shown, 0, 'the line starts untyped');
  assert.deepEqual(ui2.skip(), { status: 'skipped', stopVoice: true }, 'skip reports the voice stop');
  assert.equal(ui2.view().talk.shown, 5, 'skip sets tk.t = tk.dur so the whole line shows');
});

/* ------------------------------------------------------------------ */
/* 8. Talent & host audio/input wiring                                 */
/* ------------------------------------------------------------------ */

async function bootWithAudio() {
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: boot.tables, manifest: boot.manifest, surface: SURFACE,
    createAudioElement: (opts) => ({ opts, src: '', loop: false, volume: 1, play() {}, pause() {} }),
  });
  return { boot, hosts };
}
const i32at = (bytes, o) => (bytes && bytes.length > o + 3
  ? (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) | 0 : 0);

test('wave3 talent audio (map 8): talentSkip stops voice channel (2,0), op146 plays its voice on (2,0), talentPress plays talent_press_select_btn', async () => {
  const { boot, hosts } = await bootWithAudio();
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE, talentUi: true, audio: hosts.audio });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8350).status, 'running');

  let skipResult = null;
  let skipCalls = null;
  let pressResult = null;
  let pressCalls = null;
  const voices146 = [];
  for (let i = 0; i < 6000 && !pressResult; i += 1) {
    const r = loop.tick();
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 146) voices146.push(i32at(e.bytes, 4));
    }
    const v = loop.talentView();
    if (!skipResult && v && v.talk && v.talk.phase === 'in') {
      const mark = hosts.audio.callsOf().length;
      skipResult = loop.talentSkip();
      skipCalls = hosts.audio.callsOf().slice(mark);
    }
    if (v && v.select && v.select.phase === 'open') {
      const mark = hosts.audio.callsOf().length;
      pressResult = loop.talentPress(0);
      pressCalls = hosts.audio.callsOf().slice(mark);
      break;
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    assert.ok(r.status !== 'refused' && r.status !== 'seam', `block 8350 still running at frame ${loop.frame} (${r.status})`);
  }

  assert.deepEqual(skipResult, { status: 'skipped', stopVoice: true }, 'talentSkip completes the typed line and asks for the voice stop');
  assert.ok(skipCalls.some((c) => c.op === 'stop' && c.bus === 2 && c.slot === 0),
    `talentSkip stops channel (2, 0) (${JSON.stringify(skipCalls)})`);

  assert.ok(voices146.length >= 1, `op146 lines played before Q1 (${voices146.join(',')})`);
  const plays = hosts.audio.callsOf().filter((c) => c.op === 'play' && c.bus === 2 && c.slot === 0);
  for (const voice of voices146) {
    assert.ok(plays.some((c) => c.id === voice && c.loopOperand === 1),
      `op146 voice ${voice} reached chPlaySound(2, 0, ${voice}, 1)`);
  }

  assert.equal(pressResult.status, 'pressed', 'the open-select press lands');
  assert.ok(pressCalls.some((c) => c.op === 'ui-play' && c.name === 'talent_press_select_btn'),
    `talentPress plays talent_press_select_btn (${JSON.stringify(pressCalls)})`);
});

test('wave3 talent audio (belt 26): op147 talk-stop lines play their dialogue voice on (2,0) like op146', async () => {
  const { boot, hosts } = await bootWithAudio();
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE, talentUi: true, audio: hosts.audio });
  loop.loadDefOffset(26000, false);
  assert.equal(loop.startBlock(26351).status, 'running');
  const KEY26 = { 361: 1, 371: 1, 381: 1, 401: 1, 421: 1, 431: 1, 451: 1 };
  let cur = null;
  let voice147 = null;
  const voices146 = [];
  for (let i = 0; i < 20000 && voice147 === null; i += 1) {
    const r = loop.tick();
    for (const e of loop.events()) {
      if (e.k !== 'talk-lane') continue;
      if (e.op === 145) cur = { T: i32at(e.bytes, 4), pressed: false };
      if (e.op === 146) voices146.push(i32at(e.bytes, 4));
      if (e.op === 147) voice147 = i32at(e.bytes, 4);
    }
    if (voice147 !== null) break;
    const v = loop.talentView();
    if (v && v.talk && v.talk.stop && v.talk.stop.armed) loop.talentSwipe(0, 140);
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      loop.talentPress(KEY26[cur.T] ?? 0);
      cur.pressed = true;
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    else if ((r.waits || []).includes('choice')) loop.answerChoice(0);
    assert.ok(r.status !== 'refused' && r.status !== 'seam', `belt runs at frame ${loop.frame} (${r.status})`);
  }
  assert.ok(voice147 !== null && voice147 >= 0, `an op147 line played on the belt (op146 voices before it: ${voices146.slice(0, 5).join(',')})`);
  const plays = hosts.audio.callsOf().filter((c) => c.op === 'play' && c.bus === 2 && c.slot === 0);
  assert.ok(plays.some((c) => c.id === voice147 && c.loopOperand === 1),
    `op147 voice ${voice147} reached chPlaySound(2, 0, ${voice147}, 1)`);
  assert.ok(voices146.length >= 1 && plays.some((c) => c.id === voices146[0] && c.loopOperand === 1),
    'the preceding op146 voices took the same (2,0) lane');
});

/* ------------------------------------------------------------------ */
/* 9. Debug HUD gating & stack / QTE wiring source checks              */
/* ------------------------------------------------------------------ */

test('wave3 host/minigames: every debug-HUD rop6PpText sits inside if (c.debugHud), the 7 minigame sounds wire through rop6UiSound, scbg0/scbg1 gate the scratch stand-in', () => {
  const src = readSrc('src/packs/rop6/host/minigames.js');
  const debugPatterns = [
    /if \(c\.debugHud\) \{\s*rop6PpText\(game === 'keypad' \? `input:/u,
    /if \(c\.debugHud\) \{\s*rop6PpText\(`wheels:/u,
    /if \(c\.debugHud\) \{\s*rop6PpText\(`r5:\$\{snap\.r5\} wheel:/u,
    /if \(c\.debugHud\) \{[\s\S]{0,160}?rop6PpText\(`cleared:/u,
    /if \(c\.debugHud\) \{\s*rop6PpText\(`pos:/u,
    /if \(c\.debugHud\) \{\s*rop6PpText\(`pieces:/u,
    /if \(c\.debugHud\) \{\s*rop6PpText\(`MINIGAME /u,
  ];
  for (const pattern of debugPatterns) assert.match(src, pattern, `debug HUD gated: ${pattern}`);
  assert.ok((src.match(/if \(c\.debugHud\)/gu) || []).length >= 7, 'at least the 7 debug-HUD gates are present');

  // The model-owned SFX (lockpick/jigsaw/dial/roll/passretry legs) fire
  // in-model via fireSfx -> the loop's onSfx (boot-tick) -> rt.audio; the
  // host tap lanes must NOT re-play them (single-fire only).
  for (const name of [
    'minigame_lockpick_start', 'minigame_lockpick_crash',
    'minigame_jigsaw_piece_take', 'minigame_jigsaw_piece_match',
    'minigame_diallock_dial_roll', 'minigame_rolllock_rolling',
    'minigame_passdecoder_retry',
  ]) {
    assert.doesNotMatch(src, new RegExp(`(?:mgPlayUiSound|rop6UiSound)\\([^)]*['"]${name}['"]`, 'u'),
      `${name} is model-fired (onSfx lane), never host-replayed`);
  }
  assert.doesNotMatch(src, /mgPlayUiSound/u, 'the host replay helper is gone (single-fire SFX lane)');
  assert.match(src, /drewAny\(\[\s*'scbg0',\s*'scbg1'\s*\]\)/u, 'the scratch stand-in yields to both scbg halves');
});

test('wave3 frame-input/stack/talent-qte/ui-art-host: verdict hint gated, QTE claim uses design coords, live minigame verbs forwarded, talent tap order and timing guards intact', () => {
  const frameSrc = readSrc('src/packs/rop6/host/frame-input.js');
  assert.match(frameSrc, /if \(c\.debugHud\) \{\s*const hint = rop6VerdictHint\(vv6p\);/u,
    'rop6VerdictHint only runs (and paints) inside if (c.debugHud)');
  assert.match(frameSrc, /paintActionQtePlan\(vv6p\.qte\.plan,\s*vv6p\.qte\.state\)/u,
    'the action-QTE paint receives the live qte state');
  assert.match(frameSrc, /if \(c\.rop6PpTrail\) c\.rop6MgScratchDown\(c\.rop6ToDesign\(c\.rop6PpTrail\[0\]\),\s*ev\.pointerId\);/u,
    'the scratch-down trail leg stays intact');
  const claim = sourceSlice(frameSrc, 'const rop6PlayUpQteClaim', 'const rop6PlayUpOverlay');
  assert.match(claim, /const dq = rop6QtDesign\(p\);/u, 'rop6PlayUpQteClaim converts through rop6QtDesign(p)');
  assert.match(claim, /qteTouch\('release',\s*dq\.x,\s*dq\.y\)/u, 'the claim release carries design coordinates');

  const stackSrc = readSrc('src/packs/rop6/host/stack.js');
  assert.match(stackSrc, /'rop6MgLiveDown',\s*'rop6MgLiveMove',\s*'rop6MgLiveUp',\s*'rop6MgLiveCancel'/u,
    'stack.js forwards rop6MgLiveDown/Move/Up/Cancel from the minigames host');

  const talentSrc = readSrc('src/packs/rop6/host/talent-qte.js');
  const skipLeg = sourceSlice(talentSrc, 'const rop6TlSkipLeg', 'const rop6TlSelectLeg');
  assert.match(skipLeg, /rop6TlRect\('_pnlTSkip'\)/u, 'the skip leg reads the real _pnlTSkip rect');
  const tap = sourceSlice(talentSrc, 'const rop6TlTapAt', 'Object.assign(c, { rop6TlTapAt })');
  const skipAt = tap.indexOf('rop6TlSkipLeg(v, x, y)');
  const cancelAt = tap.indexOf("rop6TlRect('_pnlTCancelBut')");
  const swipeAt = tap.indexOf('rop6TlSwipeLeg(v, x, y)');
  assert.ok(skipAt >= 0 && cancelAt > skipAt && swipeAt > cancelAt,
    `tap order is skip (${skipAt}) < cancel (${cancelAt}) < TalkStop swipe (${swipeAt})`);
  const qxDown = sourceSlice(talentSrc, 'const rop6QxDown', 'const rop6QxMove');
  assert.match(qxDown, /!rop6QxOwnsDown\(\) && rop6QtLiveKind\(\) === 'timing'/u,
    'rop6QxDown guards the duplicate Timing release');
  assert.match(talentSrc, /q\.state\?\.phase === 3/u, 'rop6TqResultIndex checks phase === 3 for the lose result');

  const artSrc = readSrc('src/packs/rop6/render/ui-art-host.js');
  const actionSprite = sourceSlice(artSrc, 'function paintActionQteSprite', 'function paintSlideQteNode');
  assert.match(actionSprite, /\(isRel \? 0 : 4\)/u, 'paintActionQteSprite derives its data from the kind (Release 0..3 / Rush 4..7)');
  assert.doesNotMatch(actionSprite, /data:\s*8\b/u, 'paintActionQteSprite carries no hard-coded data: 8');

  const tickSrc = readSrc('src/packs/rop6/host/boot-tick.js');
  assert.match(tickSrc, /createRoP6Minigame\(spec,\s*\{\s*patchPolicy:[^}]*\bonSfx\b[^}]*\}\)/u, 'the loop-side minigame mint passes patchPolicy + the SFX lane');
  assert.match(tickSrc, /rt\.audio\.playUISound\?\.\(sfx\)/u, 'named model SFX route to the host audio UI lane');
  assert.match(tickSrc, /rt\.audio\.chPlaySound\?\.\(1,\s*2,\s*sfx,\s*1\)/u, 'numeric model SFX ride the FX slot-2 lane');
});

/* ------------------------------------------------------------------ */
/* 10. Wave 3 polish: Talent mono width + VPF2 prewarm                 */
/* ------------------------------------------------------------------ */

test('wave3 polish: Talent mono slots use slot 0 and w=620 anchored on _pnlMono0..3', () => {
  const f23 = loadForm(22); // Form 23 (file 1_22.bin)
  const v = {
    alive: true,
    monos: [0, 1, 2, 3].map((pos) => ({ pos, text: `m${pos}`, alpha: 100 })),
  };
  const slots = planRop6TalentText(v, f23.rectOf).slots;
  const anchors = [[344, 204], [932, 204], [344, 530], [932, 530]];
  anchors.forEach(([x, y], pos) => {
    const slot = slots.find((s) => s.role === `mono${pos}`);
    assert.ok(slot, `mono${pos} slot emits`);
    assert.equal(slot.slot, 0, `mono${pos} keeps canonical EFont slot 0`);
    assert.equal(slot.w, 620, `mono${pos} widens to 620, centred on its dark plate`);
    assert.deepEqual([slot.x, slot.y], [x, y], `mono${pos} centres exactly on _pnlMono${pos}`);
  });
});

test('wave3 polish: minigame/talent VPF2 prewarm warms all set frame images including passDecode pushed keys and try-count glyphs', async () => {
  const loadedImages = new Set();
  const host = createRop6MinigamesHost({
    canvas: { width: 1280, height: 768 },
    ctx2d: { save() {}, restore() {}, setTransform() {} },
    assetsHost: { infoBytes: INFO },
    boot: {
      assets: {
        loadImage: (iset, img) => {
          loadedImages.add(`${iset}:${img}`);
          return Promise.resolve({ w: 1, h: 1 });
        },
      },
    },
    fetchBytes6: fetchBytes,
    memBudget: 160 * 1024 * 1024,
    play: { block: 0 },
    rop6DsSet: () => {},
    rop6FetchForm: () => null,
    rop6SpriteMap: new Map(),
    rop6PortraitImgCache: new Map(),
    refusalOf: (err) => String(err?.message ?? err),
    guestInputAllowed: () => false,
  });

  host.rop6Vpf2PrewarmMg('passDecode', { game: 'passDecode' });
  await Promise.resolve();
  assert.ok(loadedImages.has('1135:94'),
    'passDecode prewarm warms pushed Key 2 (set 794 frame image 94 via image set 1135)');
  assert.equal(ROP6_PASSDECODE_TRY_SET, 1135, 'the try-count image font lives in image set 1135');
  assert.deepEqual(
    [...new Set(Object.values(ROP6_PASSDECODE_TRY_GLYPHS))].sort((a, b) => a - b),
    [82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92],
    'the try-count glyphs are images 82..92',
  );
  for (let img = 82; img <= 92; img += 1) {
    assert.ok(loadedImages.has(`1135:${img}`), `passDecode prewarm warms try-count glyph 1135:${img}`);
  }

  host.rop6Vpf2PrewarmMg('dialLock', { game: 'dialLock' });
  await Promise.resolve();
  assert.ok(loadedImages.has('26:1'), 'dialLock prewarm warms the dial face image 26:1');

  host.rop6Vpf2PrewarmTalent();
  for (const set of [141, 142, 143, 145, 146, 147, 148, 149, 152, 245, 246]) {
    assert.ok(host.vpf2.wantedPrewarm.has(set), `talent prewarm wants lean interactive sprite set ${set}`);
  }
  for (const set of [137, 144, 155]) {
    assert.ok(!host.vpf2.wantedPrewarm.has(set), `talent prewarm skips oversized set ${set} to avoid LRU eviction`);
  }
  await Promise.resolve();
});

/* ------------------------------------------------------------------ */
/* 11. Wave 3 polish: Pack 6 cache rebalance (0.38 FA + 0.33 Portrait) */
/* ------------------------------------------------------------------ */

test('wave3 polish: Pack 6 cache rebalance (0.38 FA + 0.33 Portrait) fits a full Talent frame without LRU thrashing', () => {
  const budget = packMemoryBudget(6);
  assert.equal(budget, 160 * 1024 * 1024, 'Pack 6 desktop memory budget is 160 MiB');

  const fa = rop6CreateFaCaches(budget);
  assert.equal(fa.img.maxBytes, Math.floor(budget * 0.38),
    'field-art img cache is sized at Math.floor(budget * 0.38)');
  assert.equal(fa.img.byteBudget, Math.floor(budget * 0.38),
    'field-art img byteBudget mirrors maxBytes');
  assert.match(readSrc('src/packs/rop6/host/state.js'), /Math\.floor\(memBudget \* 0\.38\)/u,
    'state.js allocates the FA img cache at 0.38 of the budget');

  const portraitBytes = Math.floor(budget * 0.33);
  assert.ok(portraitBytes > 50 * 1024 * 1024,
    `portrait cache ${portraitBytes} bytes (0.33 of budget) exceeds 50 MiB`);
  assert.ok(portraitBytes > Math.ceil(35.4 * 1024 * 1024) + Math.ceil(9.25 * 1024 * 1024),
    'portrait cache holds a ~35.4 MiB live Talent frame (rgba*2) plus ~9.25 MiB prewarm');
  const assetsSrc = readSrc('src/packs/rop6/host/assets-prefetch.js');
  assert.match(assetsSrc, /Math\.floor\(ROP6_MEM_BUDGET \* 0\.33\)/u,
    'assets-prefetch.js allocates the portrait cache at 0.33 of the budget');
  const portraitSrc = sourceSlice(assetsSrc, 'const rop6PortraitImgCache', 'const rop6BaseSets');
  assert.match(portraitSrc, /Math\.floor\(ROP6_MEM_BUDGET \* 0\.33\)/u,
    'rop6PortraitImgCache itself carries the 0.33 allocation');
  assert.doesNotMatch(portraitSrc, /Math\.floor\(ROP6_MEM_BUDGET \* 0\.16\)/u,
    'the old 0.16 portrait cap that thrashed on a full Talent frame is gone');
  assert.equal(0.38 + 0.33, 0.71, 'the rebalanced caches combine to 0.71 of the budget');

  // BoundedAssetCache.set(key, value, explicitBytes) lets the threshold be
  // exercised without allocating ~60 MiB buffers: an entry charged exactly
  // maxBytes fits with zero evictions, and one more byte evicts it (LRU).
  const frame = { sentinel: 'talent-frame' };
  fa.img.set('talent-frame', frame, fa.img.maxBytes);
  assert.equal(fa.img.bytes, fa.img.maxBytes, 'a full-capacity entry is charged at maxBytes');
  assert.equal(fa.img.evictions, 0, 'no eviction at exactly 0.38 of the budget');
  assert.equal(fa.img.has('talent-frame'), true);
  assert.equal(fa.img.get('talent-frame'), frame);
  fa.img.set('overflow', { sentinel: 'overflow' }, 1);
  assert.equal(fa.img.has('talent-frame'), false,
    'exceeding 0.38 of the budget by one byte evicts the LRU entry');
  assert.equal(fa.img.has('overflow'), true);
  assert.equal(fa.img.bytes, 1);
  assert.equal(fa.img.evictions, 1);
});
