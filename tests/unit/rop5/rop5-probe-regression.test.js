// Keep three different contracts independent. Native fixtures describe
// controlled forms. Game routes use actual saves and a different timeline.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { compareTraces } from '../../../tools/diff-harness/rop5_ui_diff.mjs';
import {
  createLiveBootHarness, runWebEventScenario, runAllWebEventScenarios, runAllWebScenarios, runAllWebSessionScenarios,
  SCENARIO_NAMES, SESSION_SCENARIO_NAMES, EVENT_SCENARIO_NAMES,
} from '../../../tools/diff-harness/rop5_web_trace.mjs';
import { buildRoP5ExtraState, createRoP5ExtraView, rop5ExtraActivate } from '../../../src/packs/rop5/ui/screens.js';
import { rop5BuildWorldMapModel } from '../../../src/packs/rop5/host/boot.js';
import { createRoP5MapGlide } from '../../../src/packs/rop5/ui/worldmap.js';
import { openFormProbe } from '../../../tools/diff-harness/rop5_form_probe.mjs';

test('sessions reproduce the native QTE, system menu and prologue frames', async () => {
  const dir = new URL('../../fixtures/rop5-parity-ui-sessions/', import.meta.url);
  const files = readdirSync(dir).filter((file) => file.endsWith('.json')).sort();
  const sessions = await runAllWebSessionScenarios();
  assert.equal(sessions.length, 3);
  assert.deepEqual(files, SESSION_SCENARIO_NAMES.map((name) => name + '.json').sort());
  for (const trace of sessions) {
    const native = JSON.parse(readFileSync(new URL(trace.scenario + '.json', dir), 'utf8'));
    assert.equal(native.source, 'native-unicorn');
    assert.equal(native.status, 'ok');
    assert.equal(trace.status, 'ok', trace.error);
    assert.equal(trace.mode, 'session');
    assert.deepEqual(trace.frames.map((f) => f.tick), native.frames.map((f) => f.tick));
    const result = compareTraces(native, trace, { strict: true, rejectMissedInputs: true });
    assert.equal(result.ok, true, trace.scenario + ' ' + JSON.stringify(result.diagnostics.slice(0, 3)));
    if (trace.scenario === 'session_ingame_vm_prologue') {
      assert.deepEqual(native.seed.setGameState, [3, 1], 'native ShowField completed before capturing');
      assert.deepEqual(trace.inputs.map((x) => [x.formId, x.regIndex, x.hitTested]), [[2, 55, true], [2, 55, true]]);
      for (const f of trace.frames) {
        const dialogue = f.ops.find((op) => op.kind === 'text');
        assert.ok(dialogue.text.includes('\n'));
        assert.deepEqual(dialogue.wrappedLines, ['는 문장으로 두 번째 줄까지 확실히 넘어가도록 합니', '다.']);
        const cursor = f.ops.find((op) => op.setNo === 5 && op.dataIdx === 33);
        assert.ok(cursor.y >= 473 && cursor.y < 590, 'wait cursor remains in the dialogue panel');
      }
    }
  }
});

test('playthrough still paints every save-backed or navigated static screen', async () => {
  const traces = await runAllWebScenarios({ playthrough: true });
  assert.deepEqual(traces.map((t) => t.scenario), SCENARIO_NAMES);
  assert.equal(traces.length, 46);
  for (const trace of traces) {
    assert.equal(trace.status, 'ok', trace.scenario + ' ' + trace.error);
    assert.equal(trace.mode, 'static');
    assert.equal(trace.frames.length, 1);
    assert.ok(trace.frames[0].forms.length, trace.scenario);
    assert.ok(trace.frames[0].ops.length, trace.scenario);
  }
});

const routes = {
  choice_select_18_19_info: [3, '18 18 2 2 19 19'],
  collection_detail_15_nav: [3, '15 15 15 15 43'],
  extra_and_collection_nav: [4, '48 48 52 52 12+55+58 12+56+58 12+57+58'],
  extra_ending_49_replay: [2, '49 49 49 49'],
  gamemenu_to_save_popup: [3, '4 4 4+8 4 1'],
  inquiry_lifecycle: [1, '31 31 8+31'],
  insight_22_and_subs_34: [4, '22 22 22 22 34 8+34 34'],
  inven_3_carousel_and_passchar: [3, '3 3 1 1 2'],
  lockpick_play_and_sound: [1, '36 36 36'],
  minigames_39_to_42_input: [4, '39 39 40 40 41 41 42 42'],
  options_interactions: [4, '14 14 14 14 14 13'],
  routemap_nav_and_sound: [1, '43 43 14'],
  staging_timeline_and_audio: [0, '1 1 6'],
  title_to_intro_close: [1, '53 53 44 43'],
  worldmap_35_select: [3, '2+35 2+35 2+35 2+35 2 2'],
};

test('playthrough routes hit the intended screens through the input port', async () => {
  const traces = await runAllWebEventScenarios({ playthrough: true });
  assert.deepEqual(traces.map((t) => t.scenario), EVENT_SCENARIO_NAMES);
  assert.deepEqual(Object.keys(routes).map((s) => 'event_' + s).sort(), [...EVENT_SCENARIO_NAMES].sort());
  for (const { scenario, status, error, frames, inputs, reqs } of traces) {
    assert.equal(status, 'ok', scenario + ' ' + error);
    const [inputCount, sequence] = routes[scenario.slice('event_'.length)];
    assert.equal(inputs.length, inputCount, scenario);
    assert.ok(inputs.every((i) => i.hitTested === true), scenario);
    assert.equal(frames.map((f) => f.forms.join('+')).join(' '), sequence, scenario);
    assert.ok(frames.some((f) => f.ops.length), scenario);
    assert.ok(reqs.length, scenario);
    assert.deepEqual(reqs, frames.flatMap((f) => f.reqs), scenario);
  }
});

async function usingForms(check) {
  const h = createLiveBootHarness();
  try {
    await check(await openFormProbe(h), h);
  } finally {
    h.dispose();
  }
}

test('reused native form addresses retain every new close and open', async () => {
  const bag = await runWebEventScenario('event_inven_3_carousel_and_passchar');
  const games = await runWebEventScenario('event_minigames_39_to_42_input');
  for (const trace of [bag, games]) {
    assert.equal(trace.status, 'ok', trace.error);
    assert.ok(trace.inputs.length && trace.inputs.every((i) => i.hitTested));
  }
  assert.deepEqual(bag.frames.find((f) => f.tick === 95).reqs, [
    ['ui_sound', 15], ['form_close', 3], ['form_open', 3],
  ]);
  assert.deepEqual(games.frames.find((f) => f.tick === 90).reqs, [['form_close', 41], ['form_open', 42]]);
  assert.deepEqual(games.frames.at(-1).reqs, [
    ['ui_sound', 64], ['ui_sound', 64], ['ui_sound', 64], ['ui_sound', 65],
  ]);
});

test('TalkS advances the visible lines with the typewriter and restarts the cursor on new copy', () => usingForms(async (p) => {
  const tw = { widths: [80, 42, 60], current: 0, revealed: 12, max: 2 };
  const talk = await p.open(2, 'talk', { text: '하나\n둘\n셋', tw });
  async function visible() {
    const { ops } = await p.frame(0, 0);
    const body = ops.find((op) => op.kind === 'text');
    const cursor = ops.find((op) => op.setNo === 5 && op.dataIdx === 33);
    return [body.wrappedLines, cursor?.cutIdx];
  }
  assert.deepEqual(await visible(), [['하나', '둘'], undefined]);
  talk.setDialogue({ tw: { ...tw, current: 2, revealed: 60 } });
  assert.deepEqual(await visible(), [['둘', '셋'], 0]);
  assert.deepEqual(await visible(), [['둘', '셋'], 0], 'drawing twice does not tick the cursor');
  p.surface.present();
  assert.deepEqual(await visible(), [['둘', '셋'], 1]);
  talk.setDialogue({ text: '다음', tw: null, typingEnd: true });
  assert.deepEqual(await visible(), [['다음'], 0]);
}));

test('mirrored Insight chains continue animating after the entrance sprite finishes', () => usingForms(async (p) => {
  await p.open(22, 'insight', { phase: 'select', left: ['가'], right: ['나'], intuitionCount: 105 });
  p.pump.present = false;
  p.advance(50);
  const cuts = [];
  for (let i = 0; i <= 13; i += 1) {
    if ([0, 8, 9, 11, 13].includes(i)) {
      const { ops } = await p.frame(i, 0);
      const chain = ops.find((op) => op.setNo === 31 && [50, 51].includes(op.dataIdx));
      cuts.push([chain.dataIdx, chain.cutIdx]);
      assert.ok(ops.some((op) => op.setNo === 918), 'intuition badge');
    }
    p.surface.present();
  }
  assert.deepEqual(cuts, [[51, 0], [51, 8], [50, 0], [50, 1], [50, 2]]);
}));

test('a locked ending preview clears replay selection and leaves the other unread cards alone', () => usingForms((p) => {
  const state = buildRoP5ExtraState(p.tables, (_, i) => i < 2, { unread: (_, i) => i < 2 });
  const hub = createRoP5ExtraView(state);
  const ending = rop5ExtraActivate(hub, { kind: 'medallion', id: 0 }).view;
  const open = rop5ExtraActivate(ending, { kind: 'item', id: 0, unlocked: true }).view;
  assert.equal(open.selected, 0);
  assert.equal(open.categories[0].items[0].unread, false);
  const locked = rop5ExtraActivate(open, { kind: 'item', id: 2, unlocked: false }).view;
  assert.equal(locked.selected, -1);
  assert.equal(locked.previewIndex, 2);
  assert.equal(locked.categories[0].items[1].unread, true);
  assert.equal(locked.categories[0].unread, open.categories[0].unread);
  const replay = rop5ExtraActivate(locked, { kind: 'replay' });
  assert.deepEqual(replay.fx, [{ type: 'refusal', reason: 'rop5-extra-replay-locked' }]);
  const other = rop5ExtraActivate(locked, { kind: 'item', id: 1, unlocked: true }).view;
  assert.equal(other.previewIndex, null);
  assert.equal(other.selected, 1);
}));

test('dragging a map pin back to the press point does not select it', () => usingForms(async (p) => {
  const map = rop5BuildWorldMapModel(p.tables, 0);
  const entries = map.entries.filter((e) => e.loc >= 0).map((e) => ({
    ...e, current: e.loc === 0, goal: e.loc === map.cursor,
  }));
  const selected = [];
  const mapForm = await p.open(35, 'worldMap', {
    entries, pins: map.pins, cursor: entries.findIndex((e) => e.current), autoPan: true,
    onSelectPin: ({ loc }) => selected.push(loc),
  });
  mapForm.form.presentationTick(new Map());
  p.advance(150);
  const pin = (await p.sample()).find((op) => op.kind === 'image' && op.setNo === 465 && op.x >= 0 && op.x + op.w < 960);
  assert.ok(pin, 'destination visible after glide');
  const x = pin.x + (pin.w >> 1);
  const y = pin.y + (pin.h >> 1);
  const start = mapForm.getState().camX;
  const positions = [];
  p.drag([[x, y], [x + 35, y], [x, y]], {
    afterSample: () => positions.push(mapForm.getState().camX),
  });
  assert.deepEqual(positions, [start, start - 35, start, start]);
  assert.deepEqual(selected, []);
  p.advance(3);
  await p.sample();
  p.tap(x, y);
  assert.deepEqual(selected, [map.cursor]);
}));

test('map glide handles zero distance, mixed directions and the final partial step', () => {
  const start = { camX: 420, camY: 0 };
  const end = { camX: 170, camY: 456 };
  assert.deepEqual(createRoP5MapGlide(start, start)(), { ...start, arrived: true });
  const step = createRoP5MapGlide(start, end);
  let point = start;
  for (let i = 0; i < 520 && !point.arrived; i += 1) {
    const next = step();
    assert.ok(next.camX <= point.camX && next.camX >= end.camX);
    assert.ok(next.camY >= point.camY && next.camY <= end.camY);
    point = next;
  }
  assert.deepEqual(point, { ...end, arrived: true });
  assert.deepEqual(step(), point);
});
