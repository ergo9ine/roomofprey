/** Native options: ranges, native semantics, immutable intents, preserved endings, phase geometry. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  OPTION_DEFAULTS,
  OPTION_FPS,
  createOptionsMenu,
  nativeTextWidth,
  optionApplyIntents,
  optionLabelPair,
  optionRowRange,
  optionRowZone,
  optionSelectedLeft,
  optionStepLeft,
  optionStepRight,
  optionsKey,
  optionsTouch,
} from '../src/ui/native-secondary-menu.js';
import { createRecordingAdapter, optionsPlan, paintPlan } from '../src/render/native-secondary-menu.js';

const RTCM = JSON.parse(
  fs.readFileSync(new URL('./fixtures/native-rtcm.json', import.meta.url), 'utf8'),
).entries.map((e) => e.text);

test('RTCM source content is exact (injected, never fabricated here)', () => {
  assert.deepEqual(RTCM.slice(0, 10), ['사운드', '배경음', '효과음', '속도', '진동', '텍스트', 'ON', 'OFF', '기본', '단어']);
  assert.equal(RTCM[10], '미확인 엔딩');
});

test('row0 toggles 0<->5; other rows cycle modulo their ranges', () => {
  assert.equal(optionStepRight(0, 0), 5);
  assert.equal(optionStepRight(0, 5), 0);
  assert.equal(optionStepLeft(0, 5), 0);
  assert.deepEqual(optionRowRange(3), { min: 0, max: 4 });
  assert.equal(optionStepRight(3, 4), 0);
  assert.equal(optionStepLeft(3, 0), 4);
  assert.equal(optionStepRight(1, 1), 0);
  assert.throws(() => optionStepRight(3, 9), RangeError);
});

test('native semantics: volume 0=OFF, BGM/SFX 0=ON, speed index->FPS, text basic/word', () => {
  // Native SetValue: row0 volume*20 + SM_PlayMenu(0)=EFF04; row1 BGM
  // enable + EFF04 ack on ON (never a music restart), SM_StopSound (BGM
  // only) on OFF; row2 SFX enable + EFF04 (never preview alone). See
  // native-option-preview-stop-contract.md: the old audio-preview-bgm
  // label was host wiring only, explicitly withdrawn as native oracle.
  const vol = optionApplyIntents(0, 0);
  assert.equal(vol[0].type, 'audio-volume');
  assert.equal(vol[0].value, 0);
  assert.ok(vol.some((i) => i.type === 'audio-preview-menu'));
  const volOn = optionApplyIntents(0, 5);
  assert.equal(volOn[0].value, 100);
  const bgmOn = optionApplyIntents(1, 0);
  assert.ok(bgmOn.some((i) => i.type === 'audio-bgm-enabled' && i.on === true));
  assert.ok(bgmOn.some((i) => i.type === 'audio-preview-menu'));
  assert.ok(!bgmOn.some((i) => i.type === 'audio-preview-bgm'));
  const bgmOff = optionApplyIntents(1, 1);
  assert.ok(bgmOff.some((i) => i.type === 'audio-bgm-enabled' && i.on === false));
  const sfxOff = optionApplyIntents(2, 1);
  assert.ok(sfxOff.some((i) => i.type === 'audio-sfx-enabled' && i.on === false));
  assert.ok(sfxOff.some((i) => i.type === 'audio-preview-menu'));
  assert.deepEqual(OPTION_FPS, [6, 10, 14, 18, 22]);
  for (let i = 0; i < 5; i++) {
    assert.equal(optionApplyIntents(3, i)[0].fps, [6, 10, 14, 18, 22][i]);
  }
  assert.equal(optionApplyIntents(4, 0)[0].mode, 'basic');
  assert.equal(optionApplyIntents(4, 1)[0].mode, 'word');
});

test('fixed labels with selected side; verified widths (ON x117, 기본 x109 in-game)', () => {
  // Native drawLRSelect: FIXED left ON/기본, right OFF/단어; only the
  // selected side follows the value. Default volume5 selects ON;
  // disabled BGM1 selects OFF; word text1 selects 단어.
  // Original OptionMenu_drawLRSelect 0x5a9a8 via HF_GetWidth 0x4716c /
  // HF_GetWidth2 initial1 (native-option-lrselect-width-disassembly.txt,
  // native-option-hfwidth-disassembly.txt): ON15, 기본23, slash8.
  assert.deepEqual(optionLabelPair(0, RTCM), { left: 'ON', right: 'OFF' });
  assert.deepEqual(optionLabelPair(4, RTCM), { left: '기본', right: '단어' });
  assert.equal(optionSelectedLeft(0, 5), true);
  assert.equal(optionSelectedLeft(0, 0), false);
  assert.equal(optionSelectedLeft(1, 1), false);
  assert.equal(optionSelectedLeft(4, 1), false);
  assert.equal(nativeTextWidth('ON'), 15);
  assert.equal(nativeTextWidth('기본'), 23);
  assert.equal(nativeTextWidth('/'), 8);
  assert.equal(nativeTextWidth(''), 0);
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', revision: 1 });
  const plan = optionsPlan(state, RTCM);
  const rows = plan.ops.filter((op) => op.op === 'lr-select');
  assert.deepEqual(rows.map((r) => r.left.text), ['ON', 'ON', 'ON', '기본']);
  assert.deepEqual(rows.map((r) => r.left.selected), [true, true, true, true]);
  assert.deepEqual([rows[0].left.x, rows[0].slash.x, rows[0].right.x], [117, 137, 150]);
  assert.equal(rows[3].left.x, 109); // 137-5-23, never codepoint*7
  const disabled = createOptionsMenu({ options: [0, 1, 1, 3, 1], endings: [0, 0, 0], phase: 'ingame', revision: 1 });
  const plan2 = optionsPlan(disabled, RTCM);
  const rows2 = plan2.ops.filter((op) => op.op === 'lr-select');
  assert.deepEqual(rows2.map((r) => r.left.selected), [false, false, false, false]);
  assert.deepEqual(rows2.map((r) => r.right.selected), [true, true, true, true]);
});

test('options preserve packed endings via complete save snapshot; the cancel key reverts to before while OK and the cancel-icon touch commit', () => {
  const endings = [0b00000101, 0b10000000, 0];
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings, phase: 'ingame', selectedRow: 1, revision: 2 });
  const out = optionsKey(state, 6); // right on BGM row 1: 0 -> 1
  assert.equal(out.state.values[1], 1);
  assert.equal(out.effect.type, 'options-apply');
  const save = out.effect.intents.find((i) => i.type === 'options-save');
  assert.deepEqual([...save.options], [5, 1, 0, 3, 0]); // complete snapshot, never null
  assert.deepEqual([...save.endings], endings);
  assert.deepEqual([...state.endings], endings); // source untouched
  assert.deepEqual([...state.values], [5, 0, 0, 3, 0]); // preview never mutates
  // Navigation also saves (native KeyPressed saves after up/down).
  const nav = optionsKey(state, -2);
  assert.equal(nav.effect.type, 'options-navigate');
  assert.deepEqual([...nav.effect.intents.find((i) => i.type === 'options-save').options], [5, 0, 0, 3, 0]);
  assert.deepEqual([...nav.state.values], [5, 0, 0, 3, 0]); // selection alone changes nothing
  // Approved ROP1-B104 (S15-01, round 9): the cancel key restores `before` and saves; OK commits edited `values`.
  const cancel = optionsKey(out.state, -16);
  assert.equal(cancel.effect.type, 'options-commit');
  assert.equal(cancel.effect.reason, 'cancel-commit');
  assert.deepEqual([...cancel.effect.endings], endings);
  assert.deepEqual([...cancel.state.values], [5, 0, 0, 3, 0]);
  assert.deepEqual([...cancel.effect.options], [5, 0, 0, 3, 0]);
  // S24-V01: the APK cancel icon sends key -16 (MainFrame_checkPointCancel
  // 0x4dc94 -> OptionMenu_KeyPressed 0x5b180 -> OptionMenu_SaveFile 0x5b0bc)
  // and is its only touch exit, so the touch commits the edited values.
  const cancelTouch = optionsTouch(out.state, 230, 390, { packId: 1 });
  assert.equal(cancelTouch.state, out.state);
  assert.equal(cancelTouch.effect.reason, 'ok-commit');
  assert.deepEqual([...cancelTouch.state.values], [5, 1, 0, 3, 0]);
  assert.deepEqual([...cancelTouch.effect.options], [5, 1, 0, 3, 0]);
  // Packs 2-6 keep their pre-existing cancel-touch restore unchanged.
  const otherTouch = optionsTouch(out.state, 230, 390, { packId: 2 });
  assert.equal(otherTouch.effect.reason, 'cancel-commit');
  assert.deepEqual([...otherTouch.state.values], [5, 0, 0, 3, 0]);
  assert.deepEqual([...otherTouch.effect.options], [5, 0, 0, 3, 0]);
  const ok = optionsKey(out.state, -5);
  assert.equal(ok.effect.reason, 'ok-commit');
  assert.deepEqual([...ok.state.values], [5, 1, 0, 3, 0]);
  assert.deepEqual([...ok.effect.options], [5, 1, 0, 3, 0]);
});

test('row selection alone never changes a value; selected-row touch cycles right once', () => {
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 0, revision: 1 });
  // Touch a different row selects only.
  const zone = optionRowZone('ingame', 3);
  const sel = optionsTouch(state, zone.x + 1, zone.y + 1);
  assert.equal(sel.effect, null);
  assert.equal(sel.state.selectedRow, 3);
  assert.equal(sel.state.values[3], 3);
  // Touch the selected row cycles right by exactly one step.
  const cyc = optionsTouch(sel.state, zone.x + 1, zone.y + 1);
  assert.equal(cyc.effect.type, 'options-apply');
  assert.equal(cyc.state.values[3], 4);
  // Keyboard up/down only moves selection (+ preview-stop intent, no value write).
  const moved = optionsKey(state, -2);
  assert.equal(moved.state.selectedRow, 1);
  assert.deepEqual([...moved.state.values], [...state.values]);
});

test('phase geometry is exact and distinct', () => {
  const ingame = optionRowZone('ingame', 0);
  const nogame = optionRowZone('nogame', 0);
  assert.deepEqual([ingame.x, ingame.y], [67, 118]);
  assert.deepEqual([nogame.x, nogame.y], [70, 152]);
  assert.throws(() => optionRowZone('title', 0), RangeError);
});

test('options plan paints every value through required pens, no invented controls', () => {
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 3, revision: 6 });
  const plan = optionsPlan(state, RTCM);
  const bars = plan.ops.find((op) => op.op === 'step-bars');
  assert.equal(bars.bars.length, 5);
  assert.deepEqual(bars.bars.map((b) => b.filled), [true, true, true, true, false]); // index 3 -> 4 filled
  assert.deepEqual([bars.bars[0].x, bars.bars[0].y, bars.bars[0].w, bars.bars[0].h], [122, 197, 4, 3]);
  const lr = plan.ops.find((op) => op.op === 'lr-select');
  assert.equal(lr.slash.text, '/');
  assert.deepEqual(lr.selectedColor, { r: 214, g: 49, b: 25 });
  assert.ok(!plan.ops.some((op) => op.op === 'image' && op.art === 'vibration'));
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 6), 'painted');
  // Every selectable value reaches a text pen; every bar reaches a fill.
  const texts = adapter.calls.filter((c) => c.pen === 'text').map((c) => c.text);
  assert.ok(texts.includes('ON') && texts.includes('OFF'));
  assert.ok(texts.includes('기본') && texts.includes('단어'));
  assert.ok(texts.includes('/'));
  assert.equal(adapter.calls.filter((c) => c.pen === 'fill' && c.w === 4).length, 5);
  assert.equal(paintPlan(adapter, plan, 7), 'stale');
});

test('defaults match native first-setting, not new-game state', () => {
  assert.deepEqual([...OPTION_DEFAULTS], [5, 0, 0, 3, 0]);
  const fresh = createOptionsMenu({ options: [...OPTION_DEFAULTS], endings: [0, 0, 0], phase: 'nogame', revision: 1 });
  assert.deepEqual([...fresh.before], [5, 0, 0, 3, 0]);
});
