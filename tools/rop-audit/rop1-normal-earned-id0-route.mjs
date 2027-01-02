/**
 * Finite normal-start route compiler. Import is inert: this module owns no
 * session, scheduler, DOM node, renderer, process, filesystem or state setter.
 * The tracked route is only a stimulus/oracle table, not a restored game.
 * All mutations are delivered by the bridge to original DOM input owners.
 */
import { FIRST_CHAPTER_ROUTE } from '../../tests/headless/first-chapter-data.mjs';
import { ENDING1_ROUTE } from '../../tests/headless/fresh-ending1-data.mjs';
import { ENDING10_ROUTE } from '../../tests/headless/fresh-ending10-data.mjs';
import { APPROVED_CHOICE_LABEL_CORRECTIONS } from '../../src/packs/rop1/application/vm.js';

// Admission bounds, not a claim that a complete native/web execution fits.
// The opening is the existing host's 1800-pulse owner lane. Each authored
// action retains the established 192-input/512-pulse bound; mini3 needs its
// literal 421 keys. Row84's fixed inspect3 lane has82 one-page textboxes
// before the unconfirmed selection, requiring248 inputs with birth service.
// Row85's actual choice1 lane is M102/F4 -> M103/F1 ->
// M7/F0: 105 textboxes / 109 pages, not first-cycle75's longer F3/F2 lane.
// Its birth-latch cost still fits the unchanged 375-input/768-pulse bound.
export const NORMAL_SECOND_CYCLE_LIMITS = Object.freeze({
  route_steps: 169, opening_input_pairs: 1800, opening_pulses: 1800,
  step_input_pairs: 192, step_pulses: 512, mini6_input_pairs: 15,
  mini6_wrong_input_pairs: 3, mini6_history_input_pairs: 18,
  mini6_reentry_pointer_pairs: 1, mini6_reentry_confirm_pairs: 6,
  long_scene_step84: Object.freeze({ input_pairs: 2 * 82 + 82 + 2, pulses: 512,
    qualification: 'ROW84_MAP13_INSPECT3_TO_MAP102_UNCONFIRMED_CHOICE_ONLY',
    source: 'public/assets/maps.json M13/C3,F13 -> M111/C0,F1 -> M102/C0,F1 -> M102/C0,F0(pc30 select)',
    census: Object.freeze({ textboxes: 82, pages: 82, non_text_inputs: 2,
      birth_service_pulses: 82, acquisition_sites: 1 }),
    arithmetic: '82 pages*2 +82 first-textbox birth services +1 inspect +1 acquisition ACK =248 inputs; original512 pulse admission unchanged',
    credit: 'FINITE_SOURCE_LANE_ADMISSION_BOUND_NOT_COMPLETION_OR_NATIVE_TIMING_PROOF' }),
  long_scene_step85: Object.freeze({ input_pairs: 375, pulses: 768,
    qualification: 'ROW85_MAP102_CHOICE1_TO_MAP7_ONLY',
    source: 'public/assets/maps.json M102/F0 choice1 -> F4 -> M103/C0,F1 -> M7/C0,F0,C1',
    census: Object.freeze({ textboxes: 105, pages: 109, non_text_inputs: 5,
      required_input_pairs: 2 * 109 + 105 + 5 }),
    arithmetic: '109 pages*2 +105 first-textbox birth services +2 choice keys +3 acquisition ACKs =328 inputs; existing375/768 admission unchanged',
    credit: 'REUSED_FINITE_SOURCE_LANE_ADMISSION_BOUND_NOT_COMPLETION_OR_NATIVE_TIMING_PROOF' }),
  total_input_pairs: 1800 + 169 * 192 + (421 - 192) + (248 - 192) + (375 - 192),
  // +1 is the fresh scheduled paint after the final mini6 return oracle.
  total_pulses: 1800 + 169 * 512 + (768 - 512) + 1,
  qualification: 'OPENING_PLUS_168_AUTHORED_ACTIONS_PLUS_LITERAL_ID6_WRONG000_REENTRY_415_HISTORY',
});

// Inert source guards only. Never import the browser/headless route driver.
export const NORMAL_SECOND_CYCLE_CHOICE_SITES = Object.freeze([
  [4, 0, 21, 23, 64, 1, ['이건 꿈이다', '아니, 현실이다']],
  [30, 101, 0, 55, 22, 0, ['살해 방법', '범인의 종적']],
  [38, 4, 23, 28, 57, 0, ['다음방으로 이동', '확인까지 기다린다']],
  [54, 10, 3, 22, 19, 0, ['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']],
  [81, 9, 16, 20, 28, 0, ['범인은 외부인', '범인은 내부인', '범인은 귀신']],
  [85, 102, 0, 30, 19, 1, ['그렇다고 생각한다', '아니라고 생각한다']],
  [98, 112, 1, 41, 52, 1, ['선호를 결박한다', '아직은 모른다', '사실 내가 범인']],
  [100, 113, 0, 15, 12, 0, ['이야기한다', '이야기하지 않는다']],
  [114, 18, 5, 4, 13, 0, ['눌러 보았다', '가만 두었다']],
  [115, 17, 4, 11, 6, 1, ['따라간다', '잠깐만..']],
  [157, 24, 6, 31, 24, 0, ['범인은 외부인', '범인은 셋중에', '범인은 죽었다']],
].map(([n, mapId, funcId, pc, body, pick, labels]) => Object.freeze({ n, mapId, funcId, pc, body, pick,
  labels: Object.freeze(labels) })));

export function normalEarnedSecondCycleMini6Plan() {
  return [53, 50, 50, 50, 50, 54, 50, 54, 50, 50, 50, 50, 50, 53, 53]
    .map(key => ({ key, frames: 1 }));
}
export function normalEarnedSecondCycleMini6WrongPlan() {
  return [53, 53, 53].map(key => ({ key, frames: 1 }));
}
export const NORMAL_SECOND_CYCLE_ID6_HISTORY_REFERENCE = Object.freeze({
  prepared_job: 'scratch/rop1-audit-results/mini-id6-bounded-current-execution-prepared-2026-09-29-v3/job.json',
  sha256: '40546eb7f080e7240ee78ae9ef8695dccca8785759e7bfef3447b6e88300b5f7',
  wrong_keys_pointer: '/base_job/wrong_keys', success_keys_pointer: '/base_job/solution_keys',
  pointer_function_pointer: '/base_job/pointer_functions/168', pointer_function_id: 18,
  pointer_function_hex: '075a00700025ff2825ff291306',
  owner_drain_reference: Object.freeze({
    raw_path: 'D:/rop1-publish-20261002/scratch/native-full-route-apk-v4-20261002-v2/execution/native-lifecycle.json',
    raw_sha256: '3ce1d47a1febbf7f8ff7379d44e63305224efdc10f10ef69f82808b36287079e',
    command_indices: Object.freeze([138948, 138955, 138962, 138969, 138976, 138983]),
    key: 53, frames: 1, scope: 'SAVED_REENTRY_DIALOGUE_CONFIRMS_ONLY_NOT_PADDING_OR_TIMING_PARITY',
  }),
  entry_row: 168, terminal_row: 169,
  credit: 'FIXED_NATIVE_INPUT_PROVENANCE_NOT_CURRENT_NATIVE_WEB_PARITY',
});

export const NORMAL_EARNED_ID0_LIMITS = Object.freeze({
  route_steps: 102, step_input_pairs: 192, step_pulses: 512,
  transfer_positions: 128, mini_input_pairs: 103,
  long_scene_step75: Object.freeze({
    input_pairs: 2 * 185 + 181 + 5, pulses: 768 + 181 + 5,
    qualification: 'ROW75_MAP13_INSPECT3_TO_MAP7_ONLY',
    source: 'public/assets/maps.json: maps[id=111].functions.chunks[id=2]; maps[id=102].functions.chunks[id=3,2]; maps[id=103].functions.chunks[id=0,1]; maps[id=7].conditions.chunks[id=0,1] and functions.chunks[id=1]',
    credit: 'FINITE_WEB_DIAGNOSTIC_BOUND_NOT_NATIVE_FRAME_OR_PARITY_PROOF',
    census: Object.freeze({ textboxes: 181, pages: 185, non_text_inputs: 5,
      birth_service_pulses: 181, retained_non_input_pulse_allowance: 768 - 375,
      cursor_transition_pulse_upper_allowance: 1 + 4 }),
    // 42/42 +23/23 +45/45 +65/69 +6/6 textboxes/pages. Later pages
    // do not reinitialize page-total: add one service per textbox, not page.
    // Preserve the previous finite automatic-owner allowance (393), adding
    // the source-counted 181 birth services and a conservative five-pulse
    // allowance for this one touch/OK transition (Render touch + four
    // original examine paints). The input's one held pulse already occurs
    // in the 556 input budget: five is NOT an asserted net timing delta,
    // nor five extra pulses to inject. Saved v2 rows11920..11928 observe
    // pointer4820 -> touch4821 -> OK paints4822..4825; the driver just
    // waits on actual public state and may use less than this upper bound.
    arithmetic: '185 pages*2 +181 first-textbox birth services +1 inspect +4 acquisition ACKs =556 inputs; retained (768-375)=393 non-input pulses +556 +5 conservative cursor-transition allowance =954 pulse admission (not a measured timing delta)',
  }),
});
const KEY = Object.freeze({
  ok: Object.freeze({ key: '5', code: 'Digit5', hold_pulses: 1 }),
  bag: Object.freeze({ key: 'i', code: 'KeyI', hold_pulses: 1 }),
  back: Object.freeze({ key: 'Escape', code: 'Escape', hold_pulses: 1 }),
  left: Object.freeze({ key: 'ArrowLeft', code: 'ArrowLeft', hold_pulses: 1 }),
  right: Object.freeze({ key: 'ArrowRight', code: 'ArrowRight', hold_pulses: 1 }),
  up: Object.freeze({ key: 'ArrowUp', code: 'ArrowUp', hold_pulses: 1 }),
  down: Object.freeze({ key: 'ArrowDown', code: 'ArrowDown', hold_pulses: 1 }),
});
const AUTO_WAITS = new Set(['loader', 'yield', 'yieldTo', 'camera', 'animation',
  'focus', 'cursor', 'delay', 'image', 'title', 'mapEffect', 'effect', 'fade44', 'fade', 'shake']);
const clone = value => value === undefined ? null : JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const integer = value => Number.isSafeInteger(value);
/** Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS in src/game/vm.js): shipped -> served; labels without a declared correction stay verbatim. */
export function servedSecondCycleChoiceLabels(mapId, shippedLabels) {
  return shippedLabels.map((label) => {
    const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.find(
      (c) => c.mapId === mapId && c.shipped === label,
    );
    return declared ? declared.served : label;
  });
}
// Separate, source-fixed long-scene lane. These are inspection checkpoints,
// not game-state writes, dynamically discovered budgets or retry boundaries.
export const NORMAL_FIRST_ENDING_SCENE_SEGMENTS = Object.freeze([
  Object.freeze({ ordinal: 1, mapId: 108, funcId: 3, pc: 5, inputs_max: 3 * 36 + 1,
    dialogue: Object.freeze({ rawText: '}방에 들어서는 순간 코를 찌르는 냄새에 인상이 찌푸려졌다.&',
      profileId: 255, mode: 0, side: 'none', textId: 0, face: null }), event156: 0 }),
  Object.freeze({ ordinal: 2, mapId: 109, funcId: 2, pc: 7, inputs_max: 3 * 41,
    dialogue: Object.freeze({ rawText: '승아야! 어디 있어?..', profileId: 0, mode: 0,
      side: 'left', textId: 39, face: null }), event156: 0 }),
  Object.freeze({ ordinal: 3, mapId: 109, funcId: 2, pc: 43, inputs_max: 3 * 18,
    dialogue: Object.freeze({ rawText: '....', profileId: 105, mode: 0, side: 'right', textId: 1,
      face: Object.freeze({ a: 105, faceId: 5, motion: 10, speaker: 105 }) }), event156: 0 }),
  Object.freeze({ ordinal: 4, mapId: 109, funcId: 1, pc: 3, inputs_max: 3 * 25,
    dialogue: Object.freeze({ rawText: '}어설픈 느낌의 젊은 남자가 헐레벌떡 달려왔다.&',
      profileId: 255, mode: 0, side: 'none', textId: 18, face: null }), event156: 1 }),
  Object.freeze({ ordinal: 5, mapId: 109, inputs_max: 3 * 21, event156: 1, terminal: true }),
]);
const ENDING155_INITIAL_BANKS = Object.freeze({
  events: Object.freeze([222,255,127,254,255,255,79,255,243,255,255,255,255,160,255,0,18,0,0,32,0,2,0,64,5]),
  under: Object.freeze([]), char: Object.freeze([32,34,0,132,32,8]), quest: Object.freeze([0]),
  keywords: Object.freeze([170,170,160,42,130,168,40,170,138,170,170,128,0,0,0,0,0,0,0,2]),
  minimap: Object.freeze([0,0,112,192,61,255,252,1]),
});
function need(condition, code, detail) {
  if (!condition) { const error = new Error(code); error.code = code; error.detail = clone(detail); throw error; }
}
function inventory(snapshot) {
  need(Array.isArray(snapshot?.inventory), 'MISSING_INVENTORY', snapshot);
  need(snapshot.inventory.every(v => v === null || integer(v) && v >= -1), 'INVALID_INVENTORY', snapshot.inventory);
  return snapshot.inventory.filter(v => v !== null && v !== -1);
}
function liveControl(control) { return control?.connected === true && control.visible === true && control.disabled !== true; }
function menuControls(observation, action) {
  need(Array.isArray(observation?.dom?.menu_controls), 'MISSING_MENU_DOM', observation?.dom);
  return observation.dom.menu_controls.filter(v => v.action === action && liveControl(v));
}
function slotOf(observation, type) {
  inventory(observation.snapshot);
  const slots = observation.snapshot.inventory.flatMap((v, i) => v === type ? [i] : []);
  need(slots.length === 1 && slots[0] < 15, 'ITEM_SLOT_NOT_UNIQUE', { type, slots });
  return slots[0];
}

/** Shortest literal keyboard path through the original modulo-15 bag. */
export function planNormalBagKeys(from, to) {
  need(integer(from) && from >= 0 && from < 15 && integer(to) && to >= 0 && to < 15,
    'INVALID_BAG_SELECTION', { from, to });
  const queue = [{ slot: from, keys: [] }], seen = new Set([from]);
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    if (current.slot === to) return current.keys;
    for (const [key, delta] of [['right', 1], ['left', -1], ['down', 5], ['up', -5]]) {
      const next = (current.slot + delta + 15) % 15;
      if (!seen.has(next)) { seen.add(next); queue.push({ slot: next, keys: [...current.keys, key] }); }
    }
  }
  throw new Error('UNREACHABLE_BAG_SELECTION');
}

/** Original lastGeometry already includes camera/shake, exactly once. */
export function projectNormalWorldPoint(world, geometry) {
  need(world && Number.isFinite(world.x) && Number.isFinite(world.y), 'MISSING_WORLD_STIMULUS', world);
  need(geometry && ['mapW', 'mapH', 'originX', 'originY', 'camX', 'camY', 'displayedW', 'displayedH']
    .every(k => Number.isFinite(geometry[k])), 'MISSING_ORIGINAL_GEOMETRY', geometry);
  const x = Math.floor(world.x + geometry.originX), y = Math.floor(world.y + geometry.originY);
  return { x, y, visible: x >= 0 && x < 240 && y >= 52 && y < 348
    && world.x >= geometry.camX && world.x <= geometry.camX + geometry.displayedW
    && world.y >= geometry.camY && world.y <= geometry.camY + geometry.displayedH,
  world_after_floor: { x: x - geometry.originX, y: y - geometry.originY } };
}

// Literal native input, not the former shortest path. The prepared first
// wall keys and second-cycle key/hold array were independently read and
// compared exactly; both use103 keys with one55ms held frame per key.
export const NORMAL_EARNED_ID0_NATIVE_INPUT_REFERENCE = Object.freeze({
  prepared_job: 'scratch/rop1-audit-results/mini-id6-bounded-current-execution-prepared-2026-09-29-v3/job.json',
  prepared_job_sha256: '40546eb7f080e7240ee78ae9ef8695dccca8785759e7bfef3447b6e88300b5f7',
  first_wall_pointer: '/base_job/prefix/wall/keys',
  second_cycle_pointer: '/base_job/suffix/117/ops',
  canonical_ops_sha256: 'd607f8ef4672fd1bcee8ecee5dc4235e4f288e911233a09e9e303c11c7d7c73f',
  input_pairs: 103, held_frames: 103, step_ms: 55,
  qualification: 'LITERAL_INPUT_EQUALITY_AND_STATIC_RULE_ORACLE_NOT_FRAME_OR_PIXEL_PARITY',
});
/** Exact native key/hold tape and after-held-frame rule-state oracle.
 * Includes clamped up/left, active CLR no-op, the capped extra hit and
 * all seven movement keys. The oracle follows native ID0 KeyProc/Process
 * rules; it is not derived from the observed web controller or a new run.
 */
export function normalEarnedId0KeyPlan() {
  const nativeKeys = [
    53, 50, 52, -16, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53,
    53, 53, 53, 53, 54, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53,
    53, 53, 53, 53, 56, 52, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53,
    53, 53, 53, 53, 53, 54, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53,
    53, 53, 53, 53, 53, 56, 52, 53, 53, 53, 53, 53, 53, 53, 53, 53,
    53, 53, 53, 53, 53, 53, 54, 53, 53, 53, 53, 53, 53, 53, 53, 53,
    53, 53, 53, 53, 53, 53, 53,
  ];
  const actions = { 53: 'ok', 50: 'up', 52: 'left', 54: 'right', 56: 'down', '-16': 'back' };
  const counters = [0, 0, 0, 0, 0, 0];
  let selected = 0, popup = 0;
  return nativeKeys.map((nativeKey, index) => {
    let kind;
    if (popup === 0) { popup = -1; kind = 'instruction-ack'; }
    else if (popup === 2) kind = 'success-ack';
    else if (nativeKey === 53) {
      kind = counters[selected] === 15 ? 'capped-hit' : 'hit';
      counters[selected] = Math.min(15, counters[selected] + 1);
      if (counters.every(value => value === 15)) popup = 2;
    } else if (nativeKey === -16) kind = 'active-back-no-op';
    else {
      const before = selected, row = Math.floor(selected / 2), column = selected % 2;
      const nextRow = nativeKey === 50 ? Math.max(0, row - 1) : nativeKey === 56 ? Math.min(2, row + 1) : row;
      const nextColumn = nativeKey === 52 ? Math.max(0, column - 1) : nativeKey === 54 ? Math.min(1, column + 1) : column;
      selected = nextRow * 2 + nextColumn; kind = selected === before ? 'clamped-move' : 'move';
    }
    return { index, kind, key: actions[nativeKey], native_stimulus: { key: nativeKey, frames: 1 },
      selected, counters: [...counters], popup,
      ...(kind === 'hit' || kind === 'capped-hit' ? { hit: counters[selected] } : {}) };
  });
}

function ackIdentity(observation) {
  const s = observation.snapshot;
  return JSON.stringify({ map: s.mapId, func: s.funcId, pc: s.pc, wait: s.wait,
    queue: s.queue, dialogue: s.dialogue, popup: s.popup,
    ui: observation.dom?.dialogue_ui ?? null,
    acquisition: observation.dom?.acquire_layer ?? null });
}
function readBank(bank, id, width) {
  need(Array.isArray(bank) && bank.every(v => integer(v) && v >= 0 && v <= 255), 'MISSING_SWITCH_BANK', { id, width, bank });
  if (width === 1) return ((bank[id >> 3] ?? 0) >>> (id & 7)) & 1;
  return ((bank[id >> 2] ?? 0) >>> (6 - 2 * (id & 3))) & 3;
}
function observationFact(o) {
  return clone({ session_id: o.session_id, clock_ms: o.clock_ms, pulse: o.pulse, input_pairs: o.input_pairs,
    stage: o.stage, screen: o.screen, request: o.request, snapshot: o.snapshot,
    room_idle: o.room_idle, menu: o.menu, geometry: o.geometry, mini: o.mini, dom: o.dom,
    ...(o.terminal_gameover === undefined ? {} : { terminal_gameover: o.terminal_gameover }),
    ...(o.choice_owner === undefined ? {} : { choice_owner: o.choice_owner }),
    ...(o.nextcycle === undefined ? {} : { nextcycle: o.nextcycle }) });
}

/** Pure literal cycleMiniPlan, source tools/rop-audit/rop1-native-cycle-review.mjs.
 * That CLI imports process/game owners; copying only its inert stimuli avoids
 * importing them into this bridge compiler. No state or outcome is supplied.
 */
export function normalEarnedFirstEndingMiniPlan(id) {
  const taps = keys => keys.map(key => ({ key, frames: 1 }));
  if (id === 1) {
    const ops = taps([53]);
    for (const moves of [[], [54], [56, 52], [56, 54]]) ops.push(...taps(moves), { key: 53, frames: 30 });
    return [...ops, ...taps([53])];
  }
  if (id === 2) return taps([53, ...[7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8].map(c => c + 49), -5, 53]);
  if (id === 3) {
    const keys = [53];
    for (const [select, left, up] of [[42, 77, 103], [48, 69, 95], [35, 23, 49]])
      keys.push(select, ...Array(left).fill(52), ...Array(up).fill(50));
    return taps([...keys, -16]);
  }
  if (id === 4) return taps([53, 56, 54, 50, 50, 50, 54, 50, 53, 53]);
  if (id === 5) return taps([53, 50, 50, 50, 50, 54, 56, 56, 54, 56, 56, 56, 56, 53, 53]);
  need(false, 'UNDECLARED_FIRST_ENDING_MINI', id);
}
function endingMiniInput(id, op) {
  need(integer(op.frames) && op.frames >= 1 && op.frames <= 30, 'UNDECLARED_MINI_HOLD', op);
  const special = { '-16': KEY.back, '-5': { key: 'Enter', code: 'Enter' },
    42: { key: '*', code: 'NumpadMultiply' }, 35: { key: '#', code: 'NumpadSubtract' },
    48: { key: '0', code: 'Digit0' } };
  const move = { 50: KEY.up, 52: KEY.left, 54: KEY.right, 56: KEY.down };
  const value = id === 2 && op.key >= 49 && op.key <= 57
    ? { key: String(op.key - 48), code: 'Digit' + (op.key - 48) }
    : op.key === 53 ? KEY.ok : special[op.key] ?? move[op.key];
  need(value, 'UNDECLARED_NATIVE_MINI_KEY', { id, op });
  return { key: value.key, code: value.code, hold_pulses: op.frames };
}

/** Never retries a stimulus. Every failure preserves the full attempted prefix. */
async function runNormalEarnedRoute(bridge, firstEnding = false, popupConfirmLane = false, cursorInspectLane = false,
  endingSceneSegments = false, nativeKeys = false, secondCycle = false) {
  const routeRows = secondCycle ? ENDING10_ROUTE.slice(0, 169) : FIRST_CHAPTER_ROUTE;
  const routeLimits = secondCycle ? NORMAL_SECOND_CYCLE_LIMITS : NORMAL_EARNED_ID0_LIMITS;
  const report = {
    schema_version: 1, audit_kind: 'original-dom-normal-earned-id0-route', status: 'INCOMPLETE',
    route_source: 'tests/headless/first-chapter-data.mjs', route_rows: FIRST_CHAPTER_ROUTE.length,
    route_use: 'STIMULI_AND_EXPECTATIONS_ONLY', full_pack_parity: 'NOT_PROVEN',
    execution_credit: 'HOST_MUST_INDEPENDENTLY_ATTEST_LIVE_APP_AND_FRESH_PRODUCTION_PAINT',
    limits: clone(NORMAL_EARNED_ID0_LIMITS), initial: null, final: null, failure: null,
    steps: routeRows.map(row => ({ n: row.n, status: 'NOT_ATTEMPTED', stimulus: clone(row.action),
      world: clone(row.world), expected_event_id: row.eventId, event_id_is_dispatch: false,
      expected_before: { mapId: row.mapId, inventory: clone(row.inv), useData: clone(row.useBefore) },
      expected_after: { mapId: row.after, inventory: clone(row.expInv), useData: clone(row.expUse), edgeMap: clone(row.edgeMap),
        ...(secondCycle ? { wait: row.wait, pendingRequest: clone(row.pend),
          events: clone(row.obsEvents), keywords: clone(row.obsKeywords) } : {}) },
      before: null, after: null, input_start: null, input_end: null, pulses: null })),
    inputs: [], acknowledgements: [], chooser_observations: [], mini: [], captures: [],
    not_checked: ['Native guest paired normal route, all other routes/minigames/endings and reentry remain NOT_PROVEN',
      'Browser/GPU/CSS/OS/audio/storage and raw pixel parity are not certified by this route compiler'],
  };
  if (secondCycle) Object.assign(report, {
    audit_kind: 'original-dom-normal-earned-second-cycle-id6-route',
    route_source: 'tests/headless/fresh-ending10-data.mjs', route_rows: routeRows.length,
    limits: clone(routeLimits), ending_mini: [], typed_input_limitations: [], choices: [], id6_history: null,
    second_cycle_credit: 'SAME_SESSION_AUTOMATIC_MAP105_THROUGH_ID6_WRONG000_FAILURE_ACK_REENTRY_415_SUCCESS_ACK_AND_MAP25_RETURN_ONLY',
    native_input_reference: { path: 'scratch/rop1-id6-second-cycle-bridge-profile-2026-10-02-v1.json',
      credit: 'RETAINED_READONLY_SOURCE_PROFILE_NOT_CURRENT_FULL_HOST_EXECUTION' },
  });
  if (firstEnding) Object.assign(report, {
    audit_kind: 'original-dom-normal-earned-first-ending-route',
    ending_route_source: 'tests/headless/fresh-ending1-data.mjs',
    ending_steps: ENDING1_ROUTE.map(row => ({ n: row.n, status: 'NOT_ATTEMPTED', stimulus: clone(row.action),
      world: clone(row.world), expected_event_id: row.eventId, event_id_is_dispatch: false,
      expected_before: { mapId: row.mapId, inventory: clone(row.inv), useData: clone(row.useBefore) },
      expected_after: { mapId: row.after, inventory: clone(row.expInv), useData: clone(row.expUse),
        wait: row.wait, pendingRequest: clone(row.pend), events: clone(row.obsEvents), keywords: clone(row.obsKeywords) },
      before: null, after: null, input_start: null, input_end: null, pulses: null })),
    ending_mini: [], typed_input_limitations: [], prefix_final: null,
    first_ending_credit: 'OBSERVED_FIRST_GAMEOVER_READY_PAINT_ONLY_NOT_ENDING_ACK_OR_RESTART',
    native_input_reference: { path: 'scratch/rop1-audit-results/normal-earned-through-id5-native-raw-2026-09-30-v2/native.json',
      sha256: '3f14dbe537f77ffa4b9f0de0486b4185005360f09890cdc9ac22c24c027e07ab',
      epoch: 'HISTORICAL_NATIVE_STIMULI_AND_INDEPENDENT_INPUT_ORACLES_NOT_CURRENT_WEB_EXECUTION' },
  });
  if (popupConfirmLane) Object.assign(report, {
    audit_kind: 'original-dom-normal-earned-first-ending-confirm-lane-route',
    popup_ack_lane: 'WEB_VIEW_ENTER_POPUPS_ONLY_NOT_LITERAL_NATIVE_KEY_PARITY',
    popup_ack_mappings: [],
  });
  if (cursorInspectLane) Object.assign(report, {
    audit_kind: 'original-dom-normal-earned-first-ending-inspect-lane-route',
    cursor_inspect_lane: 'WEB_VIEW_ORIGINAL49_STEP135_INSPECT_ONLY_APPROVED_B129_NO_COMPENSATION',
    cursor_inspect_mappings: [],
  });
  if (endingSceneSegments) Object.assign(report, {
    audit_kind: 'original-dom-normal-earned-first-ending-segmented-lane-route',
    ending_scene_segments: { schema_version: 1, qualification: 'ROW155_SOURCE_FIXED_FIVE_LEGS_NO_RUNTIME_MUTATION',
      source: 'maps26/F7,108/F3,109/F2,F1; exact maps/font/VM/state/app/scene/text pins enforced by host',
      checkpoints: clone(NORMAL_FIRST_ENDING_SCENE_SEGMENTS),
      credit: 'FINITE_WEB_DIAGNOSTIC_BOUND_NOT_NATIVE_TIMING_OR_PARITY_PROOF' },
  });
  if (nativeKeys || secondCycle) Object.assign(report, {
    ...(!secondCycle ? { audit_kind: 'original-dom-normal-earned-first-ending-native-segmented-route' } : {}),
    native_key_lane: { qualification: 'NATIVE53_MINI_ACK_NATIVE49_ACTOR_RESET_NO_COMPENSATION',
      popup_ack_substitutions: 0, cursor_reset_compensations: 0, popup_acks: [], actor_resets: [],
      credit: 'LITERAL_DECLARED_STIMULI_ONLY_NOT_PHYSICAL_INPUT_OR_PAIRED_PARITY' },
  });
  let sessionId = null, current = null, phase = 'bridge-validation', base = null, bound = null, selectionClosingId = null;
  const inputLimit = () => bound?.max_inputs ?? routeLimits.step_input_pairs;
  const pulseLimit = () => bound?.max_pulses ?? routeLimits.step_pulses;
  const label = suffix => {
    const value = 'earned-id0-' + phase + '-' + suffix.replaceAll(':', '-');
    need(/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value), 'INVALID_HOST_LABEL', value);
    return value;
  };
  async function observe(suffix) {
    const o = await bridge.observe(label(suffix));
    need(o && o.screen === 'game' && o.snapshot && !o.snapshot.error && o.snapshot.wait !== 'blocked', 'NOT_LIVE_GAME', o);
    need(integer(o.input_pairs) && o.input_pairs >= 0 && integer(o.pulse) && o.pulse >= 0
      && Number.isFinite(o.clock_ms), 'MISSING_INPUT_CLOCK_RECEIPT', o);
    need(o.session_id !== null && o.session_id !== undefined, 'MISSING_SESSION_ID', o);
    if (sessionId === null) sessionId = o.session_id;
    need(o.session_id === sessionId, 'SESSION_OWNER_REPLACED', { expected: sessionId, actual: o.session_id });
    if (current) need(o.pulse >= current.pulse && o.input_pairs >= current.input_pairs && o.clock_ms >= current.clock_ms,
      'NON_MONOTONIC_OBSERVATION', o);
    if (bound) need(o.input_pairs - bound.input <= inputLimit()
      && o.pulse - bound.pulse <= pulseLimit(), 'STEP_BUDGET_EXCEEDED', { phase, bound, actual: o });
    if (secondCycle && base) {
      need(o.snapshot.wait !== 'gameover' && !o.terminal_gameover, 'UNEXPECTED_SECOND_CYCLE_GAMEOVER', observationFact(o));
      need(o.snapshot.clearCount === 1 && same(o.nextcycle?.profile?.endings, [2, 0, 0]),
        'SECOND_CYCLE_PROFILE_OR_CLEARCOUNT_CHANGED', observationFact(o));
      need(o.input_pairs - base.input <= routeLimits.total_input_pairs && o.pulse - base.pulse <= routeLimits.total_pulses,
        'SECOND_CYCLE_TOTAL_BUDGET_EXCEEDED', { base, actual: observationFact(o) });
      if (phase === 'second-cycle-opening') need([105, 106, 0].includes(o.snapshot.mapId),
        'SECOND_CYCLE_OPENING_MAP_OUTSIDE_SOURCE', observationFact(o));
    }
    current = o; return o;
  }
  function readyRoom(o) {
    return o.room_idle === true && o.snapshot.wait === null && !o.mini && o.menu?.open === false
      && o.snapshot.cursorCameraTarget == null && o.snapshot.cameraEffOn !== true
      && o.paint_busy !== true && !(o.pending_actions > 0);
  }
  async function oneInput(kind, suffix, stimulus) {
    const before = await observe(suffix + ':before');
    need(bound && before.input_pairs - bound.input < inputLimit()
      && before.pulse - bound.pulse < pulseLimit(), 'STEP_INPUT_BUDGET_EXCEEDED', { phase, bound });
    const receipt = { ordinal: report.inputs.length + 1, phase, kind, label: label(suffix),
      stimulus: clone(stimulus), before: observationFact(before), bridge_receipt: null, after: null, status: 'ATTEMPTED' };
    report.inputs.push(receipt);
    receipt.bridge_receipt = clone(await bridge[kind](receipt.label, clone(stimulus)));
    await bridge.flush();
    const after = await observe(suffix + ':after'); receipt.after = observationFact(after);
    need(after.input_pairs === before.input_pairs + 1, 'INPUT_PAIR_NOT_EXACTLY_ONCE', { before: before.input_pairs, after: after.input_pairs });
    need(after.pulse - before.pulse === stimulus.hold_pulses, 'INPUT_PULSE_NOT_EXACT', { before: before.pulse, after: after.pulse, stimulus });
    receipt.status = 'DELIVERED_ONCE'; return after;
  }
  const key = (suffix, action) => oneInput('key', suffix, KEY[action]);
  async function pulse(suffix) {
    const before = await observe(suffix + ':before');
    need(bound && before.pulse - bound.pulse < pulseLimit(), 'STEP_PULSE_BUDGET_EXCEEDED', { phase, bound });
    await bridge.pulse(label(suffix)); await bridge.flush();
    const after = await observe(suffix + ':after');
    need(after.pulse === before.pulse + 1 && after.input_pairs === before.input_pairs,
      'PULSE_OWNER_CONTRACT', { before: observationFact(before), after: observationFact(after) });
    return after;
  }
  async function capture(suffix) {
    await bridge.flush(); const before = await observe(suffix + ':before');
    const receipt = clone(await bridge.capture(label(suffix)));
    const after = await observe(suffix + ':after');
    need(after.input_pairs === before.input_pairs && after.pulse === before.pulse, 'CAPTURE_MUTATED_INPUT_CLOCK', { before, after });
    report.captures.push({ label: label(suffix), receipt, observation: observationFact(after) }); return after;
  }
  function atEndingSegment(o, expected) {
    const s = o.snapshot;
    const candidate = NORMAL_FIRST_ENDING_SCENE_SEGMENTS.find(c => c.terminal
      ? s.wait === 'gameover' && same(s.pendingRequest, { type: 'gameover', id: 1 })
      : s.mapId === c.mapId && s.funcId === c.funcId && s.pc === c.pc && s.wait === 'dialogue');
    if (!candidate) return false;
    need(candidate.ordinal <= expected.ordinal, 'ENDING_SEGMENT_ORDER_MISMATCH', { expected, candidate, actual: observationFact(o) });
    if (candidate.ordinal !== expected.ordinal) {
      // A fixed checkpoint is a blank birth owner: first input initializes
      // its prefix, second fills, third retires. Only those first two inputs
      // may still be at the immediate preceding checkpoint; no later revisit.
      need(candidate.ordinal === expected.ordinal - 1 && o.input_pairs - bound.input <= 2,
        'ENDING_SEGMENT_REVISITED_CHECKPOINT', { expected, candidate, actual: observationFact(o) });
      return false;
    }
    need(s.mapId === expected.mapId && s.clearCount === 0 && readBank(s.switches.events, 156, 1) === expected.event156
      && o.menu?.open === false && !o.mini && s.skipping === false && same(inventory(s), [42])
      && same(s.useData, [-1, -1, -1]), 'ENDING_SEGMENT_OWNER_OR_BRANCH_MISMATCH', observationFact(o));
    if (expected.terminal) {
      const go = o.terminal_gameover;
      // frameLoop evaluates its terminal branch before the ordinary VM tick.
      // The tick that publishes wait=gameover therefore has no terminal owner
      // yet. Only the explicit first owner-mount pulse below admits this null.
      if (go === null) return false;
      need(go && go.same_session === true && go.current_request === true && go.failed === false,
        'MISSING_OR_FAILED_FIRST_ENDING_OBSERVER', go);
      return go.ready === true && go.has_painted === true;
    }
    const ui = o.dom?.dialogue_ui;
    need(same(s.dialogue, expected.dialogue) && ui?.page_index === 0 && ui.page_count === 1
      && ui.reveal_shown === 0 && ui.native_raw_offset === 0 && ui.native_page_pending === true
      && ui.identity?.map_id === s.mapId && ui.identity.func_id === s.funcId
      && ui.identity.cache_key === `${s.mapId}:0:${s.dialogue.profileId}:${s.dialogue.textId}`
      && same(ui.identity.dialogue, s.dialogue) && ui.page_layout?.pageIndex === 0,
    'ENDING_SEGMENT_BIRTH_DIALOGUE_MISMATCH', observationFact(o));
    if (expected.ordinal === 4) need(same(s.bgm, { id: 7, enabled: 1, selected: 7 }),
      'ENDING_SEGMENT_F1_BGM_MISMATCH', s.bgm);
    return true;
  }
  function checkSecondCycleChoice(o, site) {
    const s = o.snapshot, choice = s.select, owner = o.choice_owner, controller = owner?.controller_state;
    // Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS
    // in src/game/vm.js): the shipped site labels map to their declared
    // served strings; every other label must match verbatim.
    const servedLabels = servedSecondCycleChoiceLabels(site.mapId, site.labels);
    need(secondCycle && site && s.wait === 'select' && s.mapId === site.mapId && s.funcId === site.funcId
      && s.pc === site.pc && choice?.bodyTextId === site.body && typeof choice.id === 'string'
      && choice.confirmed === false && same(choice.options?.map(option => option.labelText), servedLabels),
    'SECOND_CYCLE_CHOICE_SOURCE_MISMATCH', { site, actual: observationFact(o) });
    need(owner?.id === choice.id && owner.same_session === true && owner.current_request === true
      && controller?.id === choice.id && controller.phase === 9 && controller.confirmed === false
      && controller.closed === false && controller.detached === false
      && integer(controller.selection) && controller.selection === choice.selected && same(controller.labels, servedLabels)
      && liveControl(o.dom?.game_canvas) && o.menu?.open === false && !o.mini
      && o.paint_busy !== true && !(o.pending_actions > 0),
    'SECOND_CYCLE_CHOICE_OWNER_NOT_INPUT_READY', { site, actual: observationFact(o) });
    return controller;
  }
  async function settle(stopAtMini = false, stopAtEnding = false, endingSegment = null, selectionSite = null) {
    // This is a finite owner-state machine, not replay/retry of the route action.
    // Unknown waits/choices and no-progress ACKs stop immediately.
    let terminalMountPulses = 0;
    for (let turn = 0; turn < pulseLimit(); turn++) {
      const o = await observe('settle-' + turn), s = o.snapshot;
      if (endingSegment && atEndingSegment(o, endingSegment)) return o;
      if (stopAtMini && s.wait === 'minigame' && o.mini) return o;
      if (stopAtEnding && s.wait === 'gameover' && same(s.pendingRequest, { type: 'gameover', id: 1 })) return o;
      if (secondCycle && s.wait === 'select') {
        if (s.select?.confirmed === false && selectionSite) {
          checkSecondCycleChoice(o, selectionSite); selectionClosingId = null; return o;
        }
        const owner = o.choice_owner, controller = owner?.controller_state;
        need(selectionClosingId !== null && s.select?.id === selectionClosingId && s.select.confirmed === true
          && owner?.id === selectionClosingId && owner.same_session === true && owner.current_request === true
          && controller?.id === selectionClosingId && controller.confirmed === true && controller.detached === false
          && integer(controller.phase) && controller.phase >= 0 && controller.phase <= 8
          && o.menu?.open === false && !o.mini,
        'UNDECLARED_SECOND_CYCLE_SELECT_WAIT', observationFact(o));
        await pulse('choice-confirmed-owner-' + turn); continue;
      }
      if (readyRoom(o)) {
        need(!endingSegment, 'ENDING_SEGMENT_PREMATURE_IDLE', { expected: endingSegment, actual: observationFact(o) });
        return o;
      }
      need(o.menu?.open === false, 'UNEXPECTED_MENU_DURING_STORY', o.menu);
      if (endingSegment?.terminal && s.wait === 'gameover') {
        if (o.terminal_gameover === null) {
          need(terminalMountPulses === 0 && s.mapId === 109 && s.funcId === 1 && s.pc === 28
            && same(s.pendingRequest, { type: 'gameover', id: 1 }), 'FIRST_ENDING_OWNER_NOT_PUBLISHED_AFTER_MOUNT_PULSE',
          observationFact(o));
          terminalMountPulses++;
          const entry = { before: observationFact(o), after: null, input: 'NONE_ONE_SHARED_PRODUCTION_RAF_PULSE',
            source: 'src/packs/rop1/adapters/frame-loop.js + src/packs/rop1/adapters/choice-terminal.js:frameLoop terminal branch precedes ordinary gameStep; ensureGameOverOwner publishes owner before async loader completion' };
          report.ending_scene_segments.owner_mount_pulse = entry;
          await pulse('first-ending-source-owner-mount'); entry.after = observationFact(current);
          need(current.terminal_gameover !== null, 'FIRST_ENDING_OWNER_NOT_PUBLISHED_AFTER_MOUNT_PULSE', observationFact(current));
          continue;
        }
        await pulse('first-ending-segment-ready-' + turn); continue;
      }
      if (s.wait === 'dialogue' || s.wait === 'popup') {
        if (s.wait === 'dialogue') {
          const ui = o.dom?.dialogue_ui;
          need(ui && integer(ui.page_index) && integer(ui.reveal_shown), 'MISSING_DIALOGUE_UI_EVIDENCE', ui);
        } else need(s.popup && [0, 1, 2].includes(s.popup.type), 'UNKNOWN_STORY_POPUP', s.popup);
        const identity = ackIdentity(o), entry = { phase, wait: s.wait, before: observationFact(o), after: null };
        report.acknowledgements.push(entry);
        const after = await key('ack-' + s.wait + '-' + turn, 'ok'); entry.after = observationFact(after);
        need(ackIdentity(after) !== identity, 'NO_OBSERVED_ACK_PROGRESS', entry);
      } else {
        need(!o.mini && (AUTO_WAITS.has(s.wait) || s.wait === null &&
          (s.queue?.length > 0 || s.cursorCameraTarget != null || s.nativeCursorInput != null
            || s.cameraEffOn === true || o.paint_busy === true || o.pending_actions > 0)),
        'UNSUPPORTED_OWNER_STATE', o);
        await pulse('automatic-owner-' + turn);
      }
    }
    need(false, 'FINITE_SETTLEMENT_EXHAUSTED', { phase, current });
  }
  async function openBag() {
    need(readyRoom(await observe('bag-entry')), 'BAG_REQUIRES_IDLE_ROOM', current);
    await key('open-notebook', 'bag');
    need(current.menu?.open === true && current.menu.tab === 0 && current.menu.leaf === false
      && menuControls(current, 'overview-confirm').length === 1, 'NOT_ORIGINAL_BAG_OVERVIEW', current);
    await key('enter-bag-leaf', 'ok');
    need(current.menu?.open === true && current.menu.tab === 0 && current.menu.leaf === true
      && current.menu.popupOpen === false && current.menu.mergeFirst === null
      && menuControls(current, 'slot').length === 15, 'NOT_ORIGINAL_BAG_LEAF', current);
  }
  async function chooseBagSlot(slot, instruction = false) {
    need(menuControls(current, 'slot').some(v => v.slot === slot), 'MISSING_ACTUAL_SLOT_CONTROL', { slot, dom: current.dom });
    const keys = planNormalBagKeys(current.menu.bagSel, slot);
    for (let index = 0; index < keys.length; index++) {
      const prior = current.menu.bagSel, action = keys[index], delta = { right: 1, left: -1, down: 5, up: -5 }[action];
      await key('bag-select-' + slot + '-' + index, action);
      need(current.menu.bagSel === (prior + delta + 15) % 15, 'BAG_KEY_SELECTION_MISMATCH', current.menu);
      if (instruction && index === 0) need(current.menu.notice === null && current.menu.noticeKind === null,
        'COMBINE_INSTRUCTION_DID_NOT_ACK_MOVE', current.menu);
    }
    return keys.length;
  }
  async function openItemPopup(type) {
    await openBag(); const slot = slotOf(current, type); await chooseBagSlot(slot);
    await key('item-popup-' + type, 'ok');
    need(current.menu.popupOpen === true && current.menu.popupSel === 0
      && menuControls(current, 'popup').some(v => v.index === 0), 'NOT_ORIGINAL_ITEM_POPUP', current);
    return slot;
  }
  async function popupChoice(index) {
    need(current.menu.popupOpen === true && current.menu.popupSel === 0 && [0, 1, 2, 3].includes(index)
      && menuControls(current, 'popup').some(v => v.index === index), 'MISSING_ACTUAL_POPUP_CHOICE', { index, current });
    const actions = index === 1 ? ['right'] : index === 2 ? ['down'] : index === 3 ? ['left'] : [];
    for (const action of actions) await key('popup-select-' + index, action);
    need(current.menu.popupSel === index, 'POPUP_SELECTION_MISMATCH', current.menu);
    await key('popup-confirm-' + index, 'ok');
  }
  async function closeBag() {
    need(current.menu?.open === true && current.menu.tab === 0 && current.menu.leaf === true
      && !current.menu.popupOpen && current.menu.mergeFirst === null && current.menu.notice === null
      && current.dom?.acquire_layer?.visible !== true, 'BAG_NOT_SAFE_TO_CLOSE', current);
    await key('bag-back-to-overview', 'back');
    need(current.menu.open === true && current.menu.leaf === false, 'BAG_CANCEL_DID_NOT_RETURN_OVERVIEW', current.menu);
    await key('notebook-close', 'back');
    need(current.menu.open === false, 'NOTEBOOK_DID_NOT_CLOSE', current.menu);
    await settle();
  }
  async function ackMenuOutputs(expected) {
    need(integer(expected) && expected > 0, 'INVALID_MENU_OUTPUT_EXPECTATION', expected);
    for (let index = 0; index < expected; index++) {
      const layer = current.dom?.acquire_layer;
      need(liveControl(layer) && layer.pending === expected - index
        && menuControls(current, 'acquire-ok').length === 1, 'MISSING_EXACT_MENU_OUTPUT', { expected, index, layer, dom: current.dom });
      const before = clone(layer), beforeControl = clone(menuControls(current, 'acquire-ok')[0]);
      await key('menu-output-ack-' + index, 'ok');
      const after = current.dom?.acquire_layer;
      need(index === expected - 1 ? after?.visible === false
        : liveControl(after) && after.pending === expected - index - 1
          && menuControls(current, 'acquire-ok').length === 1
          && menuControls(current, 'acquire-ok')[0].node_id !== beforeControl.node_id,
      'MENU_OUTPUT_ACK_NOT_EXACTLY_ONCE', { before, after, before_control: beforeControl });
      report.acknowledgements.push({ phase, wait: 'menu-acquisition', before, before_control: beforeControl,
        after: clone(after), after_control: clone(menuControls(current, 'acquire-ok')[0]) });
    }
  }
  async function normalUse(type) {
    const slot = await openItemPopup(type); await popupChoice(0);
    need(current.menu.open === false && same(current.snapshot.useData, [type, slot, 0]), 'NORMAL_USE_TUPLE_MISMATCH', current);
    await settle();
  }
  async function transfer(type, row, expectedProfile = null) {
    const slot = await openItemPopup(type); await popupChoice(3);
    need(current.menu.open === true && current.menu.leaf === true && !current.menu.popupOpen
      && same(current.snapshot.useData, [type, slot, -1]), 'TRANSFER_DRAFT_TUPLE_MISMATCH', current);
    const seen = new Set();
    for (let position = 0; position < NORMAL_EARNED_ID0_LIMITS.transfer_positions; position++) {
      const abs = current.menu.transferPage * 5 + current.menu.transferSel;
      need(integer(abs) && abs >= 0 && !seen.has(abs), 'TRANSFER_ROW_NOT_REACHABLE_IN_ONE_TRAVERSAL', { row, abs, visited: [...seen] });
      seen.add(abs);
      need(Array.isArray(current.dom?.transfer_rows), 'MISSING_TRANSFER_DOM', current.dom);
      const selected = current.dom.transfer_rows.filter(v => liveControl(v) && v.index === abs);
      need(selected.length === 1 && integer(selected[0].row), 'MISSING_ACTUAL_SELECTED_RECIPIENT', { abs, rows: current.dom.transfer_rows });
      report.chooser_observations.push({ phase, target_row: row, selected_index: abs, selected_row: selected[0].row,
        rows: clone(current.dom.transfer_rows), useData: clone(current.snapshot.useData) });
      if (selected[0].row === row) {
        await key('transfer-confirm-row-' + row, 'ok');
        const tuple = current.snapshot.useData;
        need(current.menu.open === false && tuple?.[0] === type && tuple[1] === slot && integer(tuple[2]) && tuple[2] >= 0
          && (expectedProfile === null || tuple[2] === expectedProfile), 'TRANSFER_CONFIRMED_PROFILE_MISMATCH', { row, expectedProfile, tuple });
        // RDI20 is profile7 in this route. This is an oracle, never dispatch20 as a profile.
        if (row === 20) need(tuple[2] === 7, 'ROW20_IS_NOT_PROFILE7', tuple);
        await settle(); return;
      }
      await key('transfer-next-position-' + position, 'down');
    }
    need(false, 'TRANSFER_TRAVERSAL_BUDGET_EXHAUSTED', { row, current });
  }
  async function combine(types) {
    const firstSlot = await openItemPopup(types[0]); await popupChoice(1);
    need(current.menu.mergeFirst === firstSlot && current.menu.noticeKind === 'combine-instruction'
      && current.menu.bagSel === 0, 'COMBINE_INSTRUCTION_CONTRACT', current.menu);
    const secondSlot = slotOf(current, types[1]);
    const moves = await chooseBagSlot(secondSlot, true);
    // With no move, original Digit5 acknowledges AND confirms the chosen second
    // slot in the same delivery. With moves, the first arrow acknowledges/moves.
    need(moves > 0 ? current.menu.notice === null : current.menu.noticeKind === 'combine-instruction',
      'COMBINE_ACK_OWNER_MISMATCH', current.menu);
    await key('combine-second-slot-confirm', 'ok');
    need(current.menu.mergeFirst === null && current.menu.notice === null, 'COMBINE_DID_NOT_COMPLETE', current.menu);
    await ackMenuOutputs(1); await closeBag();
  }
  async function disassemble(type) {
    await openItemPopup(type); await popupChoice(2);
    await ackMenuOutputs(2); await closeBag();
  }
  async function moveUntilVisible(world) {
    // One finite traversal of cursor/camera space; no pointer resubmission.
    for (let position = 0; position < NORMAL_EARNED_ID0_LIMITS.step_input_pairs; position++) {
      const point = projectNormalWorldPoint(world, current.geometry);
      if (point.visible) return point;
      const before = current.snapshot.cursor;
      const action = point.x < 0 ? 'left' : point.x >= 240 ? 'right' : point.y < 52 ? 'up' : 'down';
      await key('world-visible-' + position, action); await settle();
      need(!same(current.snapshot.cursor, before), 'CURSOR_DID_NOT_MOVE_FOR_OFFSCREEN_TARGET', { before, after: current.snapshot.cursor, point });
    }
    need(false, 'OFFSCREEN_TARGET_TRAVERSAL_EXHAUSTED', { world, current });
  }
  async function inspect(row) {
    need(readyRoom(current), 'INSPECT_REQUIRES_READY_ROOM', current);
    const point = await moveUntilVisible(row.world);
    need(liveControl(current.dom?.game_canvas) && current.dom.game_canvas.width === 240 && current.dom.game_canvas.height === 400,
      'MISSING_ORIGINAL_GAME_CANVAS', current.dom?.game_canvas);
    if (endingSceneSegments && row.n === 155) {
      need(row.mapId === 26 && row.after === 109 && same(row.action, { inspect: 2 })
        && current.snapshot.clearCount === 0 && current.snapshot.cursor?.type === 0
        && same(current.snapshot.switches, ENDING155_INITIAL_BANKS), 'ENDING_SEGMENT_SOURCE_PRECONDITION_MISMATCH',
      { row, actual: observationFact(current) });
      const evidence = report.ending_steps[51]; evidence.segments = [];
      for (const cp of NORMAL_FIRST_ENDING_SCENE_SEGMENTS) {
        const before = current, record = { ordinal: cp.ordinal, status: 'ATTEMPTED',
          input_start: before.input_pairs + 1, input_end: null, pulse_start: before.pulse, pulse_end: null,
          before: observationFact(before), after: null };
        evidence.segments.push(record);
        // Only the predetermined next checkpoint changes these local counters.
        // The host's global counters, caps, clock and live session never reset.
        bound = { input: before.input_pairs, pulse: before.pulse,
          qualification: 'ROW155_FIXED_SOURCE_SEGMENT_' + cp.ordinal };
        if (cp.ordinal === 1) await oneInput('pointer', 'inspect-event-candidate-' + row.eventId,
          { x: point.x, y: point.y, pointerId: 1, hold_pulses: 1 });
        await settle(false, false, cp);
        need(atEndingSegment(current, cp), 'ENDING_SEGMENT_CHECKPOINT_NOT_REACHED', observationFact(current));
        need(current.input_pairs - before.input_pairs <= cp.inputs_max, 'ENDING_SEGMENT_SOURCE_INPUT_UPPER_EXCEEDED',
          { checkpoint: cp, actual_inputs: current.input_pairs - before.input_pairs });
        record.after = observationFact(current); record.input_end = current.input_pairs; record.pulse_end = current.pulse;
        record.status = 'OBSERVED_ONCE'; await capture('ending-segment-' + cp.ordinal + '-boundary');
      }
      return;
    }
    await oneInput('pointer', 'inspect-event-candidate-' + row.eventId,
      { x: point.x, y: point.y, pointerId: 1, hold_pulses: 1 });
    // eventId labels only the expected source target; it is never an API call.
    const choiceSite = secondCycle && row.wait === 'select'
      ? NORMAL_SECOND_CYCLE_CHOICE_SITES.find(site => site.n === row.n + 1) : null;
    await settle(secondCycle ? row.pend?.type === 'minigame' : row.n === 102 || firstEnding && row.pend?.type === 'minigame',
      firstEnding && row.n === 155, null, choiceSite);
  }
  async function edge(edgeId) {
    need(edgeId === 2 && readyRoom(current), 'ONLY_DECLARED_DOWN_EDGE_SUPPORTED', { edgeId, current });
    const dims = current.snapshot.viewport?.dims, gates = current.snapshot.edgeMap;
    need(dims && integer(dims.h) && dims.h > 15 && Array.isArray(gates) && gates[1] > 0 && gates[1] < 128,
      'DOWN_EDGE_DISABLED_OR_DIMENSIONS_UNKNOWN', { dims, gates });
    for (let move = 0; move < NORMAL_EARNED_ID0_LIMITS.step_input_pairs; move++) {
      const before = current.snapshot.cursor;
      need(before && Number.isFinite(before.y), 'MISSING_ORIGINAL_CURSOR', before);
      if (before.y >= dims.h - 15) {
        // Explicit horizontal priority check; never silently use another edge.
        const w = dims.w;
        need(!(gates[2] > 0 && gates[2] < 128 && before.x <= 15)
          && !(gates[3] > 0 && gates[3] < 128 && before.x >= w - 15)
          && !(gates[0] > 0 && gates[0] < 128 && before.y <= 15), 'DOWN_EDGE_PRIORITY_CONFLICT', current.snapshot);
        await key('down-edge-confirm', 'ok'); await settle(); return;
      }
      await key('down-edge-move-' + move, 'down'); await settle();
      need(current.snapshot.cursor.y > before.y, 'DOWN_EDGE_CURSOR_NO_PROGRESS', { before, after: current.snapshot.cursor });
    }
    need(false, 'DOWN_EDGE_TRAVERSAL_EXHAUSTED', current);
  }
  function checkOracle(row, before) {
    const s = current.snapshot, expectedMap = before ? row.mapId : row.after;
    need(s.mapId === expectedMap && same(inventory(s), before ? row.inv : row.expInv)
      && same(s.useData, before ? row.useBefore : row.expUse)
      && (before || same(s.edgeMap, row.edgeMap)), before ? 'ROUTE_PRECONDITION_MISMATCH' : 'ROUTE_POSTCONDITION_MISMATCH',
    { n: row.n, expectedMap, expectedInventory: before ? row.inv : row.expInv,
      expectedUse: before ? row.useBefore : row.expUse, expectedEdgeMap: before ? null : row.edgeMap, actual: observationFact(current) });
  }
  function checkEndingOracle(row, before) {
    const s = current.snapshot, metadata = before ? row.useBefore : row.expUse;
    // Approved ROP1-B129 (S11-02): the metadata (port) clears _useData on the
    // mini-3 slate return while the native game retains [43,1,0] into row 135
    // (GameData_initOtherUser 0x3b5b4 clears only byte +2, so native row 135
    // Digit1 yields [43,1,-1]). The mandatory check below takes the corrected
    // metadata tuple; the retained native tuple is recorded only as separate
    // approved-deviation evidence, never as a port expectation.
    const nativeTuple = (!before && row.n === 134) || (before && row.n === 135) ? [43, 1, 0]
      : ((!before && [135, 136].includes(row.n)) || (before && [136, 137].includes(row.n))) ? [43, 1, -1] : null;
    const nativeContract = same(nativeTuple, [43, 1, 0])
      ? 'NATIVE_MINI3_RETURN_RETAINS_USE_TUPLE' : 'NATIVE49_DIGIT1_ACTOR_RESET_NOT_FULL_USE_CLEAR';
    if (nativeTuple) report.typed_input_limitations.push({ n: row.n, boundary: before ? 'before' : 'after',
      status: same(s.useData, nativeTuple) ? 'METADATA_DIFF_NATIVE_INPUT_ORACLE_OBSERVED'
        : same(s.useData, metadata) ? 'APPROVED_B129_DEVIATION_OBSERVED' : 'NATIVE_INPUT_ORACLE_MISMATCH',
      input_contract: nativeContract, metadata_oracle: clone(metadata),
      independent_native_oracle: nativeTuple, actual: clone(s.useData),
      native_reference: clone(report.native_input_reference) });
    need(s.mapId === (before ? row.mapId : row.after) && same(inventory(s), before ? row.inv : row.expInv)
      && same(s.useData, metadata), before ? 'ENDING_PRECONDITION_MISMATCH' : 'ENDING_POSTCONDITION_MISMATCH',
    { n: row.n, metadataUse: metadata, independentNativeUse: nativeTuple, actual: observationFact(current) });
    if (!before) {
      need(s.wait === row.wait && same(s.pendingRequest, row.pend), 'ENDING_PENDING_OWNER_MISMATCH',
        { n: row.n, expectedWait: row.wait, expectedPending: row.pend, actual: observationFact(current) });
      for (const [name, width, expected] of [['events', 1, row.obsEvents], ['keywords', 2, row.obsKeywords]])
        for (const [id, value] of Object.entries(expected))
          need(readBank(s.switches?.[name], Number(id), width) === value, 'ENDING_BANK_ORACLE_MISMATCH',
            { n: row.n, name, id: Number(id), expected: value, actual: readBank(s.switches?.[name], Number(id), width) });
    }
  }
  function checkSecondCycleOracle(row, before) {
    const metadata = before ? row.useBefore : row.expUse;
    // Approved ROP1-B129 (S11-02): same mini-3 retention split as the
    // first-cycle oracle above, one cycle later (rows 149/150). The mandatory
    // check takes the corrected metadata tuple; the retained native tuple is
    // recorded only as separate approved-deviation evidence.
    const nativeTuple = ((!before && row.n === 149) || (before && row.n === 150)) ? [43, 1, 0]
      : ((!before && [150, 151].includes(row.n)) || (before && [151, 152].includes(row.n))) ? [43, 1, -1] : null;
    const nativeContract = same(nativeTuple, [43, 1, 0])
      ? 'NATIVE_MINI3_RETURN_RETAINS_USE_TUPLE' : 'NATIVE49_DIGIT1_ACTOR_RESET_NOT_FULL_USE_CLEAR';
    if (nativeTuple) report.typed_input_limitations.push({ n: row.n, boundary: before ? 'before' : 'after',
      status: same(current.snapshot.useData, nativeTuple) ? 'METADATA_DIFF_NATIVE_INPUT_ORACLE_OBSERVED'
        : same(current.snapshot.useData, metadata) ? 'APPROVED_B129_DEVIATION_OBSERVED' : 'NATIVE_INPUT_ORACLE_MISMATCH',
      input_contract: nativeContract, metadata_oracle: clone(metadata),
      independent_native_oracle: nativeTuple, actual: clone(current.snapshot.useData),
      native_reference: clone(report.native_input_reference) });
    const s = current.snapshot;
    need(s.mapId === (before ? row.mapId : row.after) && same(inventory(s), before ? row.inv : row.expInv)
      && same(s.useData, metadata),
    before ? 'SECOND_CYCLE_PRECONDITION_MISMATCH' : 'SECOND_CYCLE_POSTCONDITION_MISMATCH',
    { n: row.n, metadataUse: metadata, independentNativeUse: nativeTuple, actual: observationFact(current) });
    if (!before) {
      need(s.wait === row.wait && same(s.pendingRequest, row.pend), 'SECOND_CYCLE_PENDING_OWNER_MISMATCH',
        { n: row.n, expectedWait: row.wait, expectedPending: row.pend, actual: observationFact(current) });
      for (const [name, width, expected] of [['events', 1, row.obsEvents], ['keywords', 2, row.obsKeywords]])
        for (const [id, value] of Object.entries(expected))
          need(readBank(s.switches?.[name], Number(id), width) === value, 'SECOND_CYCLE_BANK_ORACLE_MISMATCH',
            { n: row.n, name, id: Number(id), expected: value, actual: readBank(s.switches?.[name], Number(id), width) });
    }
  }
  async function chooseSecondCycle(row) {
    const site = NORMAL_SECOND_CYCLE_CHOICE_SITES.find(site => site.n === row.n);
    need(site && row.action.choice === site.pick && same(row.select, { body: site.body, labels: site.labels, pick: site.pick }),
      'SECOND_CYCLE_DECLARED_CHOICE_CHANGED', row);
    const before = current, controller = checkSecondCycleChoice(before, site), id = controller.id;
    const record = { n: row.n, site: clone(site), status: 'ATTEMPTED', before: observationFact(before), after: null,
      inputs_start: report.inputs.length + 1, inputs_end: null, choice_id: id };
    report.choices.push(record);
    // All fixed sites enter selected0. Never probe/try another answer.
    need(controller.selection === 0, 'SECOND_CYCLE_CHOICE_INITIAL_SELECTION_CHANGED', controller);
    if (site.pick === 1) {
      await key('choice-' + row.n + '-down-once', 'down');
      const afterMove = checkSecondCycleChoice(current, site);
      need(afterMove.id === id && afterMove.selection === 1, 'SECOND_CYCLE_CHOICE_MOVE_NOT_EXACTLY_ONCE', observationFact(current));
    }
    selectionClosingId = id;
    await key('choice-' + row.n + '-native53-confirm', 'ok');
    need(current.snapshot.select?.id === id && current.snapshot.select.confirmed === true
      && current.snapshot.select.confirmedIndex === site.pick && current.choice_owner?.controller_state?.confirmed === true,
    'SECOND_CYCLE_CHOICE_CONFIRM_NOT_OBSERVED', observationFact(current));
    const nextSite = row.wait === 'select' ? NORMAL_SECOND_CYCLE_CHOICE_SITES.find(site => site.n === row.n + 1) : null;
    await settle(false, false, null, nextSite);
    record.after = observationFact(current); record.inputs_end = report.inputs.length; record.status = 'OBSERVED_ONCE';
  }
  async function mini0() {
    need(current.snapshot.mapId === 17 && current.snapshot.wait === 'minigame'
      && same(current.snapshot.pendingRequest, { type: 'minigame', id: 0 }) && current.mini?.id === 0
      && liveControl(current.dom?.mini_canvas) && liveControl(current.dom?.panel_minigame)
      && current.mini.controller?.active === true && current.mini.controller.destroyed === false
      && same(current.mini.snapshot.counters, [0, 0, 0, 0, 0, 0]) && current.mini.snapshot.popup === 0
      && current.mini.snapshot.selected === 0, 'NOT_EARNED_MOUNTED_MINI0', current);
    const generation = current.mini.owner_generation;
    if (secondCycle) need(integer(generation), 'MISSING_MINI_OWNER_GENERATION', current.mini);
    const plan = normalEarnedId0KeyPlan();
    need(plan.length === NORMAL_EARNED_ID0_LIMITS.mini_input_pairs
      && plan.every(stimulus => stimulus.native_stimulus.frames === 1), 'MINI_INPUT_PLAN_CHANGED', plan);
    for (let index = 0; index < plan.length; index++) {
      if (secondCycle) need(current.mini?.owner_generation === generation, 'END_MINI_OWNER_REPLACED_OR_RETIRED_EARLY', current);
      const stimulus = plan[index], evidence = { index, expected: clone(stimulus), before: observationFact(current), after: null };
      report.mini.push(evidence); await key('input-' + (index + 1) + '-' + stimulus.kind, stimulus.key);
      evidence.after = observationFact(current);
      if (stimulus.kind !== 'success-ack') {
        need(current.mini?.id === 0 && current.mini.controller?.destroyed === false
          && same(current.mini.snapshot.counters, stimulus.counters) && current.mini.snapshot.selected === stimulus.selected
          && current.mini.snapshot.popup === stimulus.popup && current.mini.snapshot.result === null,
        'ACTUAL_WALL_COUNTER_OR_POPUP_MISMATCH', evidence);
      } else {
        need(current.input_pairs - bound.input === NORMAL_EARNED_ID0_LIMITS.mini_input_pairs,
          'MINI_NOT_EXACTLY_103_NATIVE_INPUTS', { bound, current });
        need(!current.mini || current.mini.snapshot?.result?.outcome === 'success', 'SUCCESS_ACK_DID_NOT_RESOLVE_MINI', current);
      }
    }
  }
  async function endingMini(row, failure = false) {
    const id = row.action.mini;
    need(!failure || secondCycle && id === 6 && row.n === 169, 'UNDECLARED_MINI_FAILURE_HISTORY', { id, row, failure });
    const plan = secondCycle && id === 6 ? failure ? normalEarnedSecondCycleMini6WrongPlan() : normalEarnedSecondCycleMini6Plan() : normalEarnedFirstEndingMiniPlan(id),
      counts = { 1: 11, 2: 25, 3: 421, 4: 10, 5: 15, ...(secondCycle ? { 6: failure ? 3 : 15 } : {}) },
      startInput = current.input_pairs, exitPopup = failure ? 3 : 2;
    need(plan.length === counts[id] && plan.reduce((v, p) => v + p.frames, 0) === (id === 1 ? 127 : counts[id]),
      'FIRST_ENDING_MINI_PLAN_CHANGED', { id, plan });
    Object.assign(bound, { max_inputs: Math.max(NORMAL_EARNED_ID0_LIMITS.step_input_pairs, plan.length),
      qualification: 'LITERAL_CYCLE_MINI_' + id + '_ONLY' });
    need(current.snapshot.wait === 'minigame' && same(current.snapshot.pendingRequest, { type: 'minigame', id })
      && current.mini?.id === id && current.mini.snapshot?.popup === 0 && current.mini.snapshot.result === null
      && current.mini.controller?.active === true && current.mini.controller.destroyed === false
      && liveControl(current.dom?.mini_canvas) && liveControl(current.dom?.panel_minigame), 'NOT_EARNED_MOUNTED_ENDING_MINI', current);
    const generation = current.mini.owner_generation;
    need(integer(generation), 'MISSING_MINI_OWNER_GENERATION', current.mini);
    const record = { n: row.n, id, status: 'ATTEMPTED', plan_ops: plan.length, held_pulses: plan.reduce((v, p) => v + p.frames, 0),
      owner_generation: generation, inputs: [], retired_observation: null, return_observation: null,
      outcome_contract: id === 3 ? 'CANCEL_RETURN_NOT_SUCCESS' : failure ? 'FAILURE_POPUP_ACK_RETURN' : 'SUCCESS_POPUP_ACK_RETURN' };
    report.ending_mini.push(record);
    const expectedDigits = [0, 0, 0]; let expectedSelectedDigit = 0;
    if (secondCycle && id === 6) need(same(current.mini.snapshot.digits, expectedDigits)
      && current.mini.snapshot.selectedDigit === 0, 'SECOND_CYCLE_MINI6_INITIAL_DIGITS_MISMATCH', current);
    for (let index = 0; index < plan.length; index++) {
      const op = plan[index], last = index === plan.length - 1, s = current.mini?.snapshot;
      need(current.mini?.id === id && current.mini.owner_generation === generation && current.mini.controller?.destroyed === false,
        'END_MINI_OWNER_REPLACED_OR_RETIRED_EARLY', { id, index, current });
      if (last) need(s.popup === (id === 3 ? -1 : exitPopup) && s.result === null,
        'END_MINI_EXPECTED_EXIT_POPUP_MISSING', { id, index, current });
      let actualInput = endingMiniInput(id, op), mapping = null;
      let nativeAck = null;
      if ((nativeKeys || secondCycle) && (index === 0 || last && id !== 3)) {
        need(op.key === 53 && op.frames === 1 && s.popup === (index === 0 ? 0 : exitPopup)
          && actualInput.key === '5' && actualInput.code === 'Digit5' && actualInput.hold_pulses === 1,
        'NATIVE_POPUP_ACK_STIMULUS_CHANGED', { id, index, op, actualInput, popup: s.popup });
        nativeAck = { n: row.n, id, index, ack_role: index === 0 ? 'instruction-ack' : failure ? 'failure-ack' : 'success-ack',
          native_stimulus: clone(op), actual_stimulus: clone(actualInput), input_ordinal: report.inputs.length + 1,
          status: 'ATTEMPTED', evidence_pointer: '/ending_mini/' + (report.ending_mini.length - 1) + '/inputs/' + index };
        report.native_key_lane.popup_acks.push(nativeAck);
      }
      if (popupConfirmLane && (index === 0 || last && id !== 3)) {
        // Separate diagnostic lane, not a repair/fallback: only the declared
        // instruction/success ACK boundaries use the actual view Enter path.
        const expectedPopup = index === 0 ? 0 : 2;
        need(op.key === 53 && op.frames === 1 && [0, 2, 3].includes(s.popup)
          && s.popup === expectedPopup && s.result === null,
        'END_MINI_CONFIRM_LANE_BOUNDARY_MISMATCH', { id, index, op, expectedPopup, actualPopup: s.popup });
        actualInput = { key: 'Enter', code: 'Enter', hold_pulses: 1 };
        mapping = { n: row.n, id, index, ack_role: index === 0 ? 'instruction-ack' : 'success-ack',
          status: 'SOURCE_QUALIFIED_WEB_CONFIRM_INPUT_LANE_NOT_NATIVE_KEY_PARITY',
          native_stimulus: clone(op), actual_stimulus: clone(actualInput), expected_popup: expectedPopup,
          source: 'src/minigames/input.js:93,119,144,174; controller.js:253; view.js:2017,2055; session.js:253',
          before: observationFact(current), after: null, native_reference: clone(report.native_input_reference) };
        report.popup_ack_mappings.push(mapping); report.typed_input_limitations.push(mapping);
      }
      const evidence = { index, native_stimulus: clone(op), before: observationFact(current), after: null,
        ...(popupConfirmLane ? { actual_stimulus: clone(actualInput),
          input_lane: mapping ? mapping.status : 'UNCHANGED_LITERAL_NATIVE_GAMEPLAY_STIMULUS',
          expected_popup: mapping?.expected_popup ?? null } : {}) };
      record.inputs.push(evidence);
      await oneInput('key', 'mini-' + id + '-literal-' + index, actualInput); evidence.after = observationFact(current);
      if (secondCycle && id === 6 && !last) {
        if (op.key === 50) expectedDigits[expectedSelectedDigit] = (expectedDigits[expectedSelectedDigit] + 1) % 10;
        if (op.key === 54) expectedSelectedDigit = (expectedSelectedDigit + 1) % 3;
        need(same(current.mini?.snapshot?.digits, expectedDigits)
          && current.mini?.snapshot?.selectedDigit === expectedSelectedDigit
          && current.mini?.snapshot?.popup === (index === plan.length - 2 ? exitPopup : -1),
        'SECOND_CYCLE_MINI6_DIGIT_OR_POPUP_MISMATCH', evidence);
      }
      if (mapping) mapping.after = observationFact(current);
      if (!last) {
        need(current.mini?.id === id && current.mini.owner_generation === generation
          && current.mini.controller?.active === true && current.mini.controller.destroyed === false
          && current.mini.snapshot.result === null && (index === 0 ? current.mini.snapshot.popup === -1
            : [-1, exitPopup].includes(current.mini.snapshot.popup)), 'END_MINI_INPUT_OWNER_OR_POPUP_MISMATCH', evidence);
      } else {
        need(!current.mini || (failure ? current.mini.snapshot?.result?.outcome === 'failure'
          : current.mini.snapshot?.result?.outcome === (id === 3 ? 'return' : 'success')),
          'END_MINI_ACK_DID_NOT_RESOLVE', current);
        record.retired_observation = observationFact(current);
      }
      if (nativeAck) nativeAck.status = 'OBSERVED_ONCE';
    }
    need(current.input_pairs - startInput === plan.length, 'END_MINI_NOT_EXACT_LITERAL_INPUT_COUNT', { startInput, current });
    await settle(); need(!current.mini && readyRoom(current), 'END_MINI_NOT_RETIRED_TO_ROOM', current);
    record.return_observation = observationFact(current);
    record.status = 'OBSERVED_ONCE';
    return record;
  }
  async function secondCycleMini6History(row) {
    const entry = routeRows[167];
    need(secondCycle && row.n === 169 && row.action.mini === 6 && entry.n === 168
      && entry.mapId === 25 && entry.after === 25 && same(entry.action, { inspect: 6 })
      && entry.eventId === 6 && same(entry.world, { x: 89, y: 110 })
      && same(entry.pend, { type: 'minigame', id: 6 }) && report.id6_history === null,
    'SECOND_CYCLE_ID6_HISTORY_SOURCE_CHANGED', { row, entry });
    const history = report.id6_history = { schema_version: 1, status: 'ATTEMPTED', entry_row: 168, terminal_row: 169,
      native_input_reference: clone(NORMAL_SECOND_CYCLE_ID6_HISTORY_REFERENCE), attempts: [], reentry: null };
    async function attempt(outcome) {
      const entryIndex = report.ending_mini.length;
      const evidence = { outcome, status: 'ATTEMPTED', owner_generation: current.mini?.owner_generation,
        input_count: 0, ending_mini_index: entryIndex, mounted_observation: observationFact(current),
        retired_observation: null, return_observation: null };
      history.attempts.push(evidence);
      const record = await endingMini(row, outcome === 'failure');
      Object.assign(evidence, { status: 'OBSERVED_ONCE', input_count: record.inputs.length,
        retired_observation: clone(record.retired_observation), return_observation: clone(record.return_observation) });
      return record;
    }
    const failed = await attempt('failure');
    need(readyRoom(current) && current.snapshot.mapId === 25 && same(inventory(current.snapshot), [42])
      && same(current.snapshot.useData, [-1, -1, -1]) && readBank(current.snapshot.switches?.events, 109, 1) === 0
      && readBank(current.snapshot.switches?.events, 113, 1) === 1 && readBank(current.snapshot.switches?.events, 114, 1) === 1
      && readBank(current.snapshot.switches?.events, 115, 1) === 0, 'SECOND_CYCLE_ID6_FAILURE_RETURN_MISMATCH', current);
    const inputStart = report.inputs.length;
    history.reentry = { status: 'ATTEMPTED', source_row: 168,
      stimulus: { kind: 'pointer', world: clone(entry.world), event_id: entry.eventId },
      before: observationFact(current), after: null, input_start: inputStart + 1, input_end: null,
      input_pairs_start: current.input_pairs + 1, input_pairs_end: null,
      pointer_input_count: 0, confirm_input_count: 0, inputs: [] };
    try { await inspect(entry); } finally {
      history.reentry.after = observationFact(current); history.reentry.input_end = report.inputs.length;
      history.reentry.input_pairs_end = current.input_pairs;
      history.reentry.inputs = clone(report.inputs.slice(inputStart));
    }
    const reentryInputs = history.reentry.inputs, pointers = reentryInputs.filter(input => input.kind === 'pointer'),
      confirms = reentryInputs.filter(input => input.kind === 'key');
    history.reentry.pointer_input_count = pointers.length; history.reentry.confirm_input_count = confirms.length;
    need(pointers.length === routeLimits.mini6_reentry_pointer_pairs && reentryInputs[0] === pointers[0],
      'SECOND_CYCLE_ID6_REENTRY_POINTER_NOT_ONCE', history.reentry);
    // The saved original owner drain delivers six dialogue/popup confirms.
    // inspect/settle chooses each actual live owner; this guard never inserts
    // padding keys or substitutes immediate mini reentry for those owners.
    need(confirms.length === routeLimits.mini6_reentry_confirm_pairs
      && reentryInputs.length === pointers.length + confirms.length
      && reentryInputs.every(input => input.status === 'DELIVERED_ONCE')
      && confirms.every(input => same(input.stimulus, KEY.ok)
        && ['dialogue', 'popup'].includes(input.before.snapshot.wait)),
    'SECOND_CYCLE_ID6_REENTRY_OWNER_CONFIRM_HISTORY_MISMATCH', history.reentry);
    checkSecondCycleOracle(entry, false);
    need(current.mini?.id === 6 && integer(current.mini.owner_generation)
      && current.mini.owner_generation !== failed.owner_generation && current.mini.controller?.active === true
      && current.mini.controller.destroyed === false && current.mini.snapshot?.popup === 0
      && current.mini.snapshot.result === null && same(current.mini.snapshot.digits, [0, 0, 0])
      && current.mini.snapshot.selectedDigit === 0, 'SECOND_CYCLE_ID6_REENTRY_OWNER_OR_RESET_MISMATCH', current);
    history.reentry.status = 'OBSERVED_ONCE';
    await attempt('success');
    need(history.attempts.length === 2 && same(history.attempts.map(a => a.input_count), [3, 15]),
      'SECOND_CYCLE_ID6_HISTORY_INPUT_COUNT_MISMATCH', history);
    history.status = 'OBSERVED_ONCE';
  }
  async function firstEndingContinuation() {
    report.prefix_final = clone(report.final); report.final = null;
    need(ENDING1_ROUTE.length === 52 && ENDING1_ROUTE.every((r, i) => r.n === i + 104), 'ENDING_ROUTE_CARDINALITY_CHANGED', null);
    for (const row of ENDING1_ROUTE) {
      phase = 'ending-step-' + row.n; bound = { input: current.input_pairs, pulse: current.pulse };
      const wholeStepStart = { input: bound.input, pulse: bound.pulse };
      const evidence = report.ending_steps[row.n - 104]; evidence.status = 'ATTEMPTED';
      evidence.input_start = current.input_pairs + 1; evidence.before = observationFact(current);
      checkEndingOracle(row, true); const action = row.action;
      if (action.mini !== undefined) await endingMini(row);
      else if (action.optionalBlockedClue === true) {
        need(row.n === 150 && row.mapId === 24 && row.after === 24 && row.eventId === 10
          && action.originalEventId === 10 && row.world === null && readyRoom(current),
        'OPTIONAL_BLOCKED_CLUE_SCOPE_CHANGED', row);
        const before = observationFact(current);
        await observe('optional-blocked-clue-unverified');
        need(current.input_pairs === before.input_pairs && current.pulse === before.pulse
          && current.session_id === before.session_id && same(current.snapshot, before.snapshot),
        'OPTIONAL_BLOCKED_CLUE_MUTATED_GAME', { before, after: observationFact(current) });
        report.typed_input_limitations.push({ n: 150, status: 'OPTIONAL_BLOCKED_CLUE_UNVERIFIED',
          original_event_id: 10, actual_input_pairs: 0, game_state_changed: false,
          reason: 'Original negative collision clue is unreachable in this route; no input or event credit',
          before, after: observationFact(current) });
      }
      else if (action.combine) await combine(action.combine);
      else if (action.disassemble !== undefined) await disassemble(action.disassemble);
      else if (action.clear === true) {
        need(row.n === 135 && readyRoom(current), 'UNDECLARED_ACTOR_RESET', row);
        let mapping = null;
        const nativeBefore = nativeKeys ? observationFact(current) : null;
        // Approved ROP1-B129 (S11-02): row 135 Digit1 now runs on the cleared
        // tuple, so both the precondition and the actor-reset result are
        // [-1,-1,-1] (GameData_initOtherUser 0x3b5b4 is a no-op on a cleared
        // tuple). The native [43,1,0] -> [43,1,-1] pair is recorded only by
        // the oracle evidence entries above, never as a lane expectation.
        if (nativeKeys) need(current.snapshot.cursor?.type === 0 && same(current.snapshot.useData, [-1, -1, -1]),
          'NATIVE_ACTOR_RESET_PRECONDITION_MISMATCH', current);
        if (cursorInspectLane) {
          need(current.snapshot.cursor?.type === 0 && same(current.snapshot.useData, [-1, -1, -1]),
            'CURSOR_INSPECT_LANE_PRECONDITION_MISMATCH', current);
          mapping = { n: 135, status: 'APPROVED_B129_ORIGINAL49_NATIVE_INSPECT_TYPE0_NO_COMPENSATION',
            approved_correction: 'ROP1-B129_CLEARED_TUPLE_ORIGINAL49_KEEPS_NATIVE_INSPECT_TYPE0',
            native_stimulus: { key: 49, frames: 1 }, actual_stimulus: { key: '1', code: 'Digit1', hold_pulses: 1 },
            original_input_pairs: 1, actual_input_pairs: 0, first_before: observationFact(current), first_after: null,
            compensation_before: null, compensation_after: null, native_reference: clone(report.native_input_reference) };
          report.cursor_inspect_mappings.push(mapping); report.typed_input_limitations.push(mapping);
        }
        await oneInput('key', 'native49-actor-reset', { key: '1', code: 'Digit1', hold_pulses: 1 });
        if (nativeKeys) {
          const reset = { n: 135, native_stimulus: { key: 49, frames: 1 },
            actual_stimulus: { key: '1', code: 'Digit1', hold_pulses: 1 },
            original_input_pairs: 1, actual_input_pairs: current.input_pairs - bound.input,
            before: nativeBefore, after: observationFact(current), compensation: 'NONE', status: 'ATTEMPTED' };
          report.native_key_lane.actor_resets.push(reset);
          need(readyRoom(current) && current.snapshot.cursor?.type === 0 && same(current.snapshot.useData, [-1, -1, -1])
            && current.snapshot.mapId === nativeBefore.snapshot.mapId && current.session_id === nativeBefore.session_id
            && reset.actual_input_pairs === 1, 'NATIVE_ACTOR_RESET_RESULT_MISMATCH', reset);
          reset.status = 'OBSERVED_ONCE';
        }
        if (mapping) {
          mapping.first_after = observationFact(current); mapping.actual_input_pairs = 1;
          // With the cleared tuple the port already yields the native inspect
          // type 0, so no compensation input follows. The mapping records the
          // single original49 observation only.
          need(readyRoom(current) && current.snapshot.cursor?.type === 0
            && same(current.snapshot.useData, [-1, -1, -1]) && current.snapshot.mapId === mapping.first_before.snapshot.mapId
            && current.session_id === mapping.first_before.session_id && current.input_pairs - bound.input === 1,
          'CURSOR_INSPECT_LANE_NATIVE_FIRST_RESULT_MISMATCH', current);
        }
        await settle();
      } else if (action.edge !== undefined) await edge(action.edge);
      else if (action.inspect !== undefined) {
        if (action.use !== undefined && action.transferRow !== undefined) await transfer(action.use, action.transferRow, 5);
        else if (action.use !== undefined) await normalUse(action.use);
        await inspect(row);
      } else need(false, 'UNSUPPORTED_ENDING_ACTION', action);
      checkEndingOracle(row, false);
      if (row.n === 150 && action.optionalBlockedClue !== true) report.typed_input_limitations.push({ n: 150, status: 'KNOWN_SOURCE_INPUT_DIFFERENCE_RETAINED_NOT_NEW_DEFECT',
        metadata_event: 10, metadata_command_count: 3, independent_native_instruction_range: [2429, 2429],
        independent_native_use: [-1, -1, -1], independent_native_inventory: [42],
        before: clone(evidence.before), after: observationFact(current),
        actual_commands_credit: 'ROOT_MUST_INSPECT_HOST_RAW_INSTRUCTION_AND_EFFECT_ROWS', native_reference: clone(report.native_input_reference) });
      evidence.budget = { input_pairs: inputLimit(), pulses: pulseLimit(), qualification: bound.qualification ?? 'ORDINARY_FINITE_ROUTE_STEP' };
      evidence.after = observationFact(current); evidence.input_end = current.input_pairs;
      evidence.pulses = current.pulse - wholeStepStart.pulse;
      evidence.status = action.optionalBlockedClue === true ? 'OPTIONAL_BLOCKED_CLUE_UNVERIFIED' : 'ORACLES_OBSERVED';
      if (evidence.segments) evidence.budget = { input_pairs_per_leg: 192, pulses_per_leg: 512, legs: 5,
        qualification: report.ending_scene_segments.qualification, whole_step_input_pairs: current.input_pairs - wholeStepStart.input };
      await capture('ending-row-oracles');
    }
    phase = 'same-session-first-ending-ready'; bound = { input: current.input_pairs, pulse: current.pulse };
    for (let turn = 0; turn < NORMAL_EARNED_ID0_LIMITS.step_pulses; turn++) {
      const o = await observe('terminal-' + turn), go = o.terminal_gameover;
      need(o.snapshot.mapId === 109 && o.snapshot.wait === 'gameover'
        && same(o.snapshot.pendingRequest, { type: 'gameover', id: 1 }) && !o.mini
        && o.menu?.open === false, 'NOT_FIRST_ENDING_TERMINAL_OWNER', o);
      need(go && go.same_session === true && go.current_request === true && go.failed === false,
        'MISSING_OR_FAILED_FIRST_ENDING_OBSERVER', go);
      if (go.ready === true && go.has_painted === true) {
        report.final = observationFact(await capture('same-session-first-ending-ready-paint'));
        report.status = nativeKeys ? 'EARNED_FIRST_ENDING_NATIVE_SEGMENTED_ROUTE_OBSERVED'
          : endingSceneSegments ? 'EARNED_FIRST_ENDING_SEGMENTED_LANE_ROUTE_OBSERVED'
          : cursorInspectLane ? 'EARNED_FIRST_ENDING_INSPECT_LANE_ROUTE_OBSERVED'
          : popupConfirmLane ? 'EARNED_FIRST_ENDING_CONFIRM_LANE_ROUTE_OBSERVED'
          : 'EARNED_FIRST_ENDING_ROUTE_OBSERVED'; return;
      }
      await pulse('first-ending-ready-wait-' + turn);
    }
    need(false, 'FIRST_ENDING_READY_BUDGET_EXHAUSTED', current);
  }
  async function secondCycleContinuation() {
    need(ENDING10_ROUTE.length === 172 && routeRows.length === 169 && routeRows.every((r, i) => r.n === i + 1)
      && routeRows[167].pend?.id === 6 && routeRows[168].action.mini === 6
      && NORMAL_SECOND_CYCLE_CHOICE_SITES.length === 11, 'SECOND_CYCLE_ROUTE_CARDINALITY_CHANGED', null);
    need(current.snapshot.mapId === 105 && current.snapshot.clearCount === 1
      && same(inventory(current.snapshot), []) && same(current.snapshot.useData, [-1, -1, -1])
      && same(current.nextcycle?.profile?.endings, [2, 0, 0]) && current.menu?.open === false && !current.mini
      && !current.terminal_gameover && !['gameover', 'blocked', 'select', 'minigame'].includes(current.snapshot.wait),
    'SECOND_CYCLE_ENTRY_MISMATCH', observationFact(current));
    phase = 'second-cycle-opening'; bound = { input: current.input_pairs, pulse: current.pulse,
      max_inputs: routeLimits.opening_input_pairs, max_pulses: routeLimits.opening_pulses,
      qualification: 'EXISTING_AUTOMATIC_MAP105_106_0_OPENING_LANE' };
    const openingStart = observationFact(current);
    for (let turn = 0; turn < routeLimits.opening_pulses; turn++) {
      await observe('second-cycle-opening-owner-' + turn);
      if (readyRoom(current) && current.snapshot.mapId === 0) break;
      // GO completion publishes idle map105 before the next ordinary shared
      // RAF runs its condition. No key, direct pump or ensureOwner is needed.
      if (readyRoom(current)) await pulse('second-cycle-opening-idle-map-condition-' + turn);
      else await settle();
    }
    need(readyRoom(current) && current.snapshot.mapId === 0 && same(inventory(current.snapshot), [])
      && same(current.snapshot.useData, [-1, -1, -1]), 'SECOND_CYCLE_OPENING_NOT_FIRST_ROOM', observationFact(current));
    await pulse('second-cycle-opening-first-room-production-paint');
    report.opening = { status: 'OBSERVED_ONCE', before: openingStart, after: observationFact(current),
      input_pairs: current.input_pairs - bound.input, pulses: current.pulse - bound.pulse,
      source: 'M105/C0 clearCount1 -> F1 -> M106 -> M0; existing host opening_budget1800, no new start/load/profile writes' };
    await capture('second-cycle-opening-first-room');
    for (const row of routeRows) {
      phase = 'second-cycle-step-' + row.n; bound = { input: current.input_pairs, pulse: current.pulse };
      if (row.n === 84) {
        need(row.mapId === 13 && row.after === 102 && row.wait === 'select'
          && same(row.action, { inspect: 3 }), 'SECOND_CYCLE_PRECHOICE_SCENE_SOURCE_CHANGED', row);
        Object.assign(bound, { max_inputs: routeLimits.long_scene_step84.input_pairs,
          max_pulses: routeLimits.long_scene_step84.pulses, qualification: routeLimits.long_scene_step84.qualification });
      }
      if (row.n === 85) {
        need(row.mapId === 102 && row.after === 7 && same(row.action, { choice: 1 }),
          'SECOND_CYCLE_LONG_SCENE_SOURCE_CHANGED', row);
        Object.assign(bound, { max_inputs: routeLimits.long_scene_step85.input_pairs,
          max_pulses: routeLimits.long_scene_step85.pulses, qualification: routeLimits.long_scene_step85.qualification });
      }
      const evidence = report.steps[row.n - 1]; evidence.status = 'ATTEMPTED';
      evidence.before = observationFact(current); evidence.input_start = current.input_pairs + 1;
      checkSecondCycleOracle(row, true); const action = row.action;
      if (action.choice !== undefined) await chooseSecondCycle(row);
      else if (action.mini === 0) { await mini0(); await settle(); }
      else if (action.mini === 6) await secondCycleMini6History(row);
      else if (action.mini !== undefined) await endingMini(row);
      else if (action.transfer) await transfer(action.transfer.item, action.transfer.row, row.expUse[2]);
      else if (action.combine) await combine(action.combine);
      else if (action.disassemble !== undefined) await disassemble(action.disassemble);
      else if (action.clear === true) {
        // Approved ROP1-B129 (S11-02): row 150 Digit1 runs on the cleared
        // tuple like row 135, so precondition and result are [-1,-1,-1].
        need(row.n === 150 && readyRoom(current) && current.snapshot.cursor?.type === 0
          && same(current.snapshot.useData, [-1, -1, -1]), 'SECOND_CYCLE_ACTOR_RESET_PRECONDITION_MISMATCH', observationFact(current));
        const before = observationFact(current), reset = { n: row.n, native_stimulus: { key: 49, frames: 1 },
          actual_stimulus: { key: '1', code: 'Digit1', hold_pulses: 1 }, original_input_pairs: 1, actual_input_pairs: null,
          before, after: null, compensation: 'NONE', status: 'ATTEMPTED' };
        report.native_key_lane.actor_resets.push(reset);
        await oneInput('key', 'native49-actor-reset', reset.actual_stimulus);
        reset.after = observationFact(current); reset.actual_input_pairs = current.input_pairs - before.input_pairs;
        need(readyRoom(current) && current.snapshot.cursor?.type === 0 && same(current.snapshot.useData, [-1, -1, -1])
          && current.snapshot.mapId === before.snapshot.mapId && reset.actual_input_pairs === 1,
        'SECOND_CYCLE_ACTOR_RESET_RESULT_MISMATCH', reset);
        reset.status = 'OBSERVED_ONCE'; await settle();
      } else if (action.edge !== undefined) await edge(action.edge);
      else if (action.inspect !== undefined) {
        if (action.use !== undefined && action.transferRow !== undefined) {
          if (action.transferRow === 14) need(row.n === 129 && action.use === 31,
            'SECOND_CYCLE_INLINE_RECIPIENT_SOURCE_CHANGED', row);
          await transfer(action.use, action.transferRow, action.transferRow === 14 ? 5 : null);
        }
        else if (action.use !== undefined && action.transferred !== true) await normalUse(action.use);
        else if (action.transferred === true) need(current.snapshot.useData[0] === action.use && current.snapshot.useData[2] >= 0,
          'TRANSFERRED_TUPLE_WAS_NOT_PRESERVED', current.snapshot.useData);
        await inspect(row);
      } else need(false, 'UNSUPPORTED_SECOND_CYCLE_ACTION', action);
      checkSecondCycleOracle(row, false);
      evidence.budget = { input_pairs: inputLimit(), pulses: pulseLimit(),
        qualification: bound.qualification ?? 'EXISTING_ORDINARY_FINITE_ROUTE_STEP' };
      evidence.after = observationFact(current); evidence.input_end = current.input_pairs;
      evidence.pulses = current.pulse - bound.pulse; evidence.status = 'ORACLES_OBSERVED';
      await capture('second-cycle-row-oracles');
    }
    phase = 'same-session-second-cycle-id6-map25'; bound = { input: current.input_pairs, pulse: current.pulse };
    need(readyRoom(current) && current.snapshot.mapId === 25 && same(inventory(current.snapshot), [42])
      && same(current.snapshot.useData, [-1, -1, -1]) && readBank(current.snapshot.switches?.events, 109, 1) === 1
      && readBank(current.snapshot.switches?.events, 115, 1) === 1 && !current.mini,
    'SECOND_CYCLE_ID6_SUCCESS_RETURN_MISMATCH', observationFact(current));
    await pulse('second-cycle-id6-return-production-paint'); checkSecondCycleOracle(routeRows[168], false);
    need(readyRoom(current), 'SECOND_CYCLE_ID6_RETURN_NOT_STABLE_AFTER_PAINT', observationFact(current));
    report.final = observationFact(await capture('second-cycle-id6-success-map25-fresh-paint'));
    report.status = 'EARNED_SECOND_CYCLE_ID6_SUCCESS_RETURN_OBSERVED';
  }
  try {
    if (nativeKeys) need(firstEnding === true && endingSceneSegments === true && popupConfirmLane === false && cursorInspectLane === false,
      'INVALID_NATIVE_SEGMENTED_LANE', null);
    need(bridge && ['observe', 'key', 'pointer', 'pulse', 'flush', 'capture'].every(k => typeof bridge[k] === 'function'), 'INVALID_READONLY_BRIDGE', null);
    need(FIRST_CHAPTER_ROUTE.length === 102 && FIRST_CHAPTER_ROUTE.every((r, i) => r.n === i + 1), 'TRACKED_ROUTE_CARDINALITY_CHANGED', null);
    await bridge.flush(); report.initial = observationFact(await observe('entry'));
    base = { input: current.input_pairs, pulse: current.pulse };
    if (secondCycle) await secondCycleContinuation();
    else {
    need(readyRoom(current) && current.snapshot.mapId === 0, 'ROUTE_MUST_START_AT_EARNED_FIRST_ROOM', current);
    for (const row of FIRST_CHAPTER_ROUTE) {
      phase = 'route-step-' + row.n; bound = { input: current.input_pairs, pulse: current.pulse };
      const evidence = report.steps[row.n - 1]; evidence.status = 'ATTEMPTED';
      if (row.n === 75) {
        need(row.mapId === 13 && row.after === 7 && same(row.action, { inspect: 3 })
          && same(row.world, { x: 78, y: 158.5 }), 'LONG_SCENE_SOURCE_QUALIFICATION_CHANGED', row);
        // Only this fixed story crosses111/102/103. No general budget inflation
        // and no state/clock rewind: long dialogue keeps its original DOM keys.
        Object.assign(bound, { max_inputs: NORMAL_EARNED_ID0_LIMITS.long_scene_step75.input_pairs,
          max_pulses: NORMAL_EARNED_ID0_LIMITS.long_scene_step75.pulses,
          qualification: NORMAL_EARNED_ID0_LIMITS.long_scene_step75.qualification });
      }
      evidence.budget = { input_pairs: inputLimit(), pulses: pulseLimit(),
        qualification: bound.qualification ?? 'ORDINARY_FINITE_ROUTE_STEP' };
      evidence.input_start = current.input_pairs + 1; evidence.before = observationFact(current);
      checkOracle(row, true); const action = row.action;
      if (action.transfer) await transfer(action.transfer.item, action.transfer.row, row.expUse[2]);
      else if (action.combine) await combine(action.combine);
      else if (action.disassemble !== undefined) await disassemble(action.disassemble);
      else if (action.edge !== undefined) await edge(action.edge);
      else if (action.inspect !== undefined) {
        if (action.use !== undefined && action.transferRow !== undefined) await transfer(action.use, action.transferRow);
        else if (action.use !== undefined && action.transferred !== true) await normalUse(action.use);
        else if (action.transferred === true) need(current.snapshot.useData[0] === action.use && current.snapshot.useData[2] >= 0,
          'TRANSFERRED_TUPLE_WAS_NOT_PRESERVED', current.snapshot.useData);
        await inspect(row);
      } else need(false, 'UNSUPPORTED_ROUTE_ACTION', action);
      checkOracle(row, false);
      evidence.after = observationFact(current); evidence.input_end = current.input_pairs;
      evidence.pulses = current.pulse - bound.pulse; evidence.status = 'ORACLES_OBSERVED';
      await capture('row-oracles');
    }
    phase = 'actual-mini0'; bound = { input: current.input_pairs, pulse: current.pulse };
    await mini0();
    phase = 'same-session-room19'; bound = { input: current.input_pairs, pulse: current.pulse };
    await settle();
    need(current.snapshot.mapId === 19 && inventory(current.snapshot).every(type => type !== 29)
      && readBank(current.snapshot.switches?.events, 74, 1) === 1
      && readBank(current.snapshot.switches?.events, 104, 1) === 0
      && readBank(current.snapshot.switches?.keywords, 39, 2) === 2, 'SAME_SESSION_ROOM19_ORACLE_MISMATCH', current);
    await pulse('fresh-original-production-paint');
    need(readyRoom(current) && current.snapshot.mapId === 19, 'ROOM19_NOT_STABLE_AFTER_FRESH_PULSE', current);
    report.final = observationFact(await capture('same-session-room19-fresh-paint'));
    report.status = 'EARNED_ID0_ROUTE_OBSERVED';
    if (firstEnding) { report.status = 'INCOMPLETE'; await firstEndingContinuation(); }
    }
  } catch (error) {
    report.failure = { phase, code: error.code ?? 'BRIDGE_OR_DRIVER_ERROR', message: String(error.message ?? error),
      detail: clone(error.detail), retained_observation: current ? observationFact(current) : null };
    const row = report.steps.find(v => v.status === 'ATTEMPTED'); if (row) row.status = 'FAILED_RETAINED';
    const ending = report.ending_steps?.find(v => v.status === 'ATTEMPTED'); if (ending) ending.status = 'FAILED_RETAINED';
  }
  report.summary = { oracle_rows_observed: report.steps.filter(v => v.status === 'ORACLES_OBSERVED').length,
    route_rows_not_attempted: report.steps.filter(v => v.status === 'NOT_ATTEMPTED').length,
    input_pairs: current && base ? current.input_pairs - base.input : 0,
    pulses: current && base ? current.pulse - base.pulse : 0,
    mini_inputs_observed: report.mini.length, same_session_id: sessionId,
    no_direct_state_actions: true, no_automatic_stimulus_retry: true,
    pixels_and_native_route_parity: 'NOT_PROVEN' };
  if (firstEnding) Object.assign(report.summary, {
    ending_oracle_rows_observed: report.ending_steps.filter(v => v.status === 'ORACLES_OBSERVED').length,
    ending_rows_not_attempted: report.ending_steps.filter(v => v.status === 'NOT_ATTEMPTED').length,
    ending_mini_inputs_observed: report.ending_mini.reduce((v, r) => v + r.inputs.length, 0),
    same_host_prefix_continued: report.prefix_final !== null,
  });
  if (popupConfirmLane) Object.assign(report.summary, {
    popup_ack_input_lane: report.popup_ack_lane,
    popup_ack_mappings_attempted: report.popup_ack_mappings.length,
    popup_ack_mappings_observed: report.popup_ack_mappings.filter(v => v.after !== null).length,
    popup_ack_instruction_inputs: report.popup_ack_mappings.filter(v => v.ack_role === 'instruction-ack').length,
    popup_ack_success_inputs: report.popup_ack_mappings.filter(v => v.ack_role === 'success-ack').length,
    native_key_parity: 'NOT_PROVEN_EXPLICIT_WEB_CONFIRM_INPUT_LANE',
  });
  if (cursorInspectLane) Object.assign(report.summary, {
    cursor_inspect_input_lane: report.cursor_inspect_lane,
    cursor_inspect_original_input_pairs: report.cursor_inspect_mappings.reduce((n, v) => n + v.original_input_pairs, 0),
    cursor_inspect_actual_input_pairs: report.cursor_inspect_mappings.reduce((n, v) => n + v.actual_input_pairs, 0),
    cursor_inspect_compensation_input_pairs: report.cursor_inspect_mappings.filter(v => v.compensation_after !== null).length,
    native_key_parity: 'NOT_PROVEN_EXPLICIT_WEB_CONFIRM_AND_CURSOR_INSPECT_INPUT_LANES',
  });
  if (nativeKeys || secondCycle) Object.assign(report.summary, {
    native_key_lane: report.native_key_lane.qualification, popup_ack_substitutions: 0, cursor_reset_compensations: 0,
    native_popup_acks_observed: report.native_key_lane.popup_acks.filter(row => row.status === 'OBSERVED_ONCE').length,
    native_actor_resets_observed: report.native_key_lane.actor_resets.filter(row => row.status === 'OBSERVED_ONCE').length,
    native_key_parity: 'NOT_PROVEN_LITERAL_NATIVE53_ACK_NATIVE49_RESET_NO_COMPENSATION',
  });
  if (secondCycle) Object.assign(report.summary, {
    same_host_nextcycle_continued: report.opening?.status === 'OBSERVED_ONCE',
    choices_observed: report.choices.filter(row => row.status === 'OBSERVED_ONCE').length,
    cycle_mini_inputs_observed: report.mini.length + report.ending_mini.reduce((n, row) => n + row.inputs.length, 0),
    mini6_inputs_observed: report.ending_mini.filter(row => row.id === 6).reduce((n, row) => n + row.inputs.length, 0),
    mini6_attempts_observed: report.id6_history?.attempts.filter(row => row.status === 'OBSERVED_ONCE').length ?? 0,
    mini6_reentry_inputs_observed: report.id6_history?.reentry?.inputs.length ?? 0,
    mini6_reentry_confirm_inputs_observed: report.id6_history?.reentry?.confirm_input_count ?? 0,
    scope: report.second_cycle_credit,
  });
  return report;
}

export async function runNormalEarnedId0Route(bridge) { return runNormalEarnedRoute(bridge, false); }
export async function runNormalEarnedFirstEndingRoute(bridge) { return runNormalEarnedRoute(bridge, true); }
export async function runNormalEarnedFirstEndingConfirmRoute(bridge) { return runNormalEarnedRoute(bridge, true, true); }
export async function runNormalEarnedFirstEndingInspectRoute(bridge) { return runNormalEarnedRoute(bridge, true, true, true); }
export async function runNormalEarnedFirstEndingSegmentedRoute(bridge) { return runNormalEarnedRoute(bridge, true, true, true, true); }
export async function runNormalEarnedFirstEndingNativeSegmentedRoute(bridge) { return runNormalEarnedRoute(bridge, true, false, false, true, true); }
export async function runNormalEarnedSecondCycleRoute(bridge) { return runNormalEarnedRoute(bridge, false, false, false, false, false, true); }
