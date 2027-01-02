// Synthetic compiler/bridge tests only. No app, VM, renderer, Canvas, native
// guest, browser or actual RAF is executed. The explicit mini0 tape tests
// below also run the shipped mini session/controller with a fake scheduler.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createMiniGame, createMiniGameController } from '../src/packs/rop1/presentation/minigames/index.js';
import { decodeFunctionChunk, parseConditionChunk } from '../src/platform/classic/script.js';
import { createBitmapFont } from '../src/platform/classic/font.js';
import { layoutText } from '../src/platform/classic/text.js';
import { dialogueLayout, exactIconAdvances } from '../src/platform/classic/scene.js';
import { loadManifest, groupChildren } from '../src/resources/assets.js';
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';
import { ENDING1_ROUTE } from './headless/fresh-ending1-data.mjs';
import { ENDING10_ROUTE } from './headless/fresh-ending10-data.mjs';
import { NORMAL_EARNED_ID0_LIMITS, planNormalBagKeys, projectNormalWorldPoint,
  normalEarnedId0KeyPlan, normalEarnedFirstEndingMiniPlan, runNormalEarnedId0Route,
  runNormalEarnedFirstEndingRoute, runNormalEarnedFirstEndingConfirmRoute,
  runNormalEarnedFirstEndingInspectRoute, runNormalEarnedFirstEndingSegmentedRoute,
  NORMAL_FIRST_ENDING_SCENE_SEGMENTS, NORMAL_SECOND_CYCLE_LIMITS,
  NORMAL_EARNED_ID0_NATIVE_INPUT_REFERENCE } from '../tools/rop-audit/rop1-normal-earned-id0-route.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const nativeMini0Fixture = JSON.parse(readFileSync(new URL('./fixtures/rop1-native-mini0-input.json', import.meta.url)));
const opsDigest = ops => createHash('sha256').update(JSON.stringify(ops)).digest('hex');
function frozen(value) {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) frozen(child); Object.freeze(value); }
  return value;
}
const control = (action, values = {}) => ({ action, node_id: 'control:' + action, connected: true, visible: true, disabled: false, ...values });

/** A deliberately synthetic keyboard/pointer owner, not a game simulation oracle. */
function fixture(options = {}) {
  const trace = [], observations = [];
  let step = 0, inputPairs = 14, pulses = 100, acquirePending = 0, acquireGeneration = 0;
  let transferOpen = false, mini = null, clock = 100000, reveal = 0, menuRevision = 0;
  let storyOutputs = [], storyOutputIndex = 0, outcomeDialogue = false, longScenePagesRemaining = 0;
  let endingBlock = 0, endingPages = 0;
  let terminalPulses = 0;
  let nativeCursorStates = null;
  const menu = { open: false, tab: 0, leaf: false, bagSel: 0, popupOpen: false,
    popupSel: 0, mergeFirst: null, transferPage: 0, transferSel: 0,
    notice: null, noticeKind: null };
  // Approved ROP1-B129 (S11-02): the synthetic cold tuple is the corrected boot
  // tuple [-1,-1,-1], not the APK's stale BSS {0,0,0}.
  const snap = { mapId: 0, wait: null, error: null, inventory: [], useData: [...(options.initialUseData ?? [-1, -1, -1])],
    edgeMap: [-1, -1, -1, -1], cursor: { x: 120, y: 103 }, cursorCameraTarget: null,
    cameraEffOn: false, viewport: { dims: { w: 240, h: 206 } },
    queue: [], funcId: null, pc: 0, dialogue: null, popup: null, pendingRequest: null,
    switches: { events: [], keywords: [] } };
  let cameraX = 0;
  function currentRow() { return step < 102 ? FIRST_CHAPTER_ROUTE[step] : options.firstEnding ? ENDING1_ROUTE[step - 102] : null; }
  function recipients() { return step >= 102 ? [4, 14] : [0, 2, 20]; }
  function setMap(id) {
    if (snap.mapId !== id) { snap.cursor = { x: id === 7 ? 180 : 120, y: 103 }; cameraX = id === 7 ? 60 : 0; }
    snap.mapId = id; snap.viewport.dims.w = id === 7 ? 360 : 240;
  }
  function completeRow() {
    const row = currentRow(); setMap(row.after);
    snap.inventory = [...row.expInv]; snap.useData = [...row.expUse]; snap.edgeMap = [...(row.edgeMap ?? snap.edgeMap)];
    // Approved ROP1-B129 (S11-02): the bridge presents the corrected metadata
    // tuple, including [-1,-1,-1] after the mini-3 slate return. The native
    // retained tuple is recorded only by the driver oracle evidence entries.
    if (row.n === 134) snap.cursor.type = options.cursorLaneBeforeType ?? 0;
    snap.wait = row.n === 102 ? 'minigame' : row.wait ?? null; snap.dialogue = null; snap.popup = null;
    if (row.n >= 104) {
      snap.pendingRequest = clone(row.pend); snap.switches.events = Array(24).fill(0); snap.switches.keywords = Array(14).fill(0);
      if (row.n === 148) snap.edgeMap = [-1, 2, -1, -1];
      for (const [id, value] of Object.entries(row.obsEvents)) snap.switches.events[id >> 3] |= value << (id & 7);
      for (const [id, value] of Object.entries(row.obsKeywords)) snap.switches.keywords[id >> 2] |= value << (6 - 2 * (id & 3));
      if (row.pend?.type === 'minigame') mini = { id: row.pend.id, owner_generation: row.pend.id + 1,
        synthetic_operation: 0, snapshot: { id: row.pend.id, popup: 0, result: null },
        controller: { active: true, destroyed: false, finished: false, frame_id: 1, now_ms: clock } };
    }
    snap.funcId = null; snap.pc = 0; snap.queue = [];
    if (options.endingScene155 && row.n === 155) { snap.funcId = 1; snap.pc = 28; snap.queue = [{id:1,pc:28,length:28}]; }
    if (options.endingScene155 && row.n === 154) {
      snap.clearCount = 0; snap.skipping = false; snap.cursor.type = 0;
      snap.switches = { events: [222,255,127,254,255,255,79,255,243,255,255,255,255,160,255,0,18,0,0,32,0,2,0,64,5],
        under: [], char: [32,34,0,132,32,8], quest: [0],
        keywords: [170,170,160,42,130,168,40,170,138,170,170,128,0,0,0,0,0,0,0,2],
        minimap: [0,0,112,192,61,255,252,1] };
      if (options.wrongEndingBranch) snap.switches.quest = [1];
    }
    if (row.n === 102) {
      snap.pendingRequest = { type: 'minigame', id: 0 };
      mini = { id: 0, snapshot: { id: 0, popup: 0, counters: [0, 0, 0, 0, 0, 0], selected: 0, result: null },
        controller: { active: true, destroyed: false, finished: false, frame_id: 1, now_ms: clock } };
    }
    step++;
  }
  function storyAfterDialogue() {
    if (options.endingScene155 && currentRow()?.n === 155) {
      if (--endingPages > 0) {
        snap.pc = 100 + endingPages; snap.dialogue = { textId: 1000 + endingPages, rawText: 'synthetic-only segment page' };
        snap.queue = [{ id: snap.funcId, pc: snap.pc }]; reveal = 0; return;
      }
      endingBlock++;
      if (endingBlock === 5) { completeRow(); snap.clearCount = 0; snap.skipping = false; return; }
      const cp = NORMAL_FIRST_ENDING_SCENE_SEGMENTS[endingBlock - 1]; setMap(cp.mapId);
      snap.funcId = cp.funcId; snap.pc = cp.pc; snap.dialogue = clone(cp.dialogue);
      snap.queue = [{ id: snap.funcId, pc: snap.pc }]; reveal = 0;
      endingPages = [36,41,18,25,21][endingBlock];
      if (cp.event156) snap.switches.events[19] |= 1 << 4;
      if (endingBlock === 4) snap.bgm = { id: 7, enabled: 1, selected: 7 };
      if (options.skipEndingCheckpoint && endingBlock === 2) snap.pc = 100;
      return;
    }
    if (longScenePagesRemaining > 1) {
      longScenePagesRemaining--; snap.pc++; snap.queue[0].pc = snap.pc;
      snap.dialogue = { textId: 1000 + longScenePagesRemaining, rawText: 'synthetic long scene' };
      reveal = 0; return;
    }
    longScenePagesRemaining = 0;
    snap.dialogue = null;
    if (outcomeDialogue) {
      outcomeDialogue = false; setMap(19); snap.inventory = []; snap.useData = [-1, -1, -1];
      snap.switches.events = Array(14).fill(0); snap.switches.events[74 >> 3] = 1 << (74 & 7);
      snap.switches.keywords = Array(10).fill(0); snap.switches.keywords[39 >> 2] = 2 << (6 - 2 * (39 & 3));
      snap.wait = null; snap.funcId = null; snap.queue = []; snap.pc = 0; snap.pendingRequest = null; return;
    }
    if (storyOutputs.length) {
      snap.inventory = [...currentRow().expInv]; snap.wait = 'popup';
      snap.popup = { type: 0, itemId: storyOutputs[0] }; return;
    }
    completeRow();
  }
  function startStory() {
    const row = currentRow();
    if (options.unknownChoice && row.n === 1) { snap.wait = 'select'; return; }
    snap.wait = 'dialogue'; snap.funcId = 1000 + row.n; snap.pc = 1;
    snap.queue = [{ id: snap.funcId, pc: 1 }]; snap.dialogue = { textId: row.n, rawText: 'synthetic ' + row.n };
    longScenePagesRemaining = row.n === 75 ? options.longScene75Pages ?? 0 : 0;
    reveal = 0; storyOutputs = row.expInv.filter(type => !row.inv.includes(type)); storyOutputIndex = 0;
    if (options.endingScene155 && row.n === 155) { endingBlock = 0; endingPages = 36; }
    if (options.endingPrematureIdle && row.n === 155) { snap.wait = null; snap.queue = []; snap.dialogue = null; }
  }
  function setAcquisition(count) { acquirePending = count; acquireGeneration++; }
  function combineConfirm() {
    if (menu.bagSel === menu.mergeFirst) return;
    const row = currentRow();
    assert.ok(row.action.combine, 'Synthetic table expects a combine now');
    assert.equal(snap.inventory[menu.mergeFirst], row.action.combine[0]);
    assert.equal(snap.inventory[menu.bagSel], row.action.combine[1]);
    menu.mergeFirst = null; menu.notice = null; menu.noticeKind = null; completeRow(); setAcquisition(1);
    menu.bagSel = snap.inventory.length - 1;
  }
  function miniKey(input) {
    if (mini.id !== 0) {
      const row = currentRow(), plan = normalEarnedFirstEndingMiniPlan(mini.id), index = mini.synthetic_operation;
      assert.equal(input.hold_pulses, plan[index].frames, 'Synthetic literal hold is unchanged');
      if (options.popupKeyContract && mini.id <= 3 && mini.snapshot.popup !== -1 && input.code === 'Digit5') return;
      if (options.requireExplicitConfirmLane && (index === 0 || index === plan.length - 1 && mini.id !== 3))
        assert.deepEqual(input, { key: 'Enter', code: 'Enter', hold_pulses: 1 }, 'Only declared popup ACKs use explicit Enter');
      mini.synthetic_operation++;
      if (index === plan.length - 1) { mini = null; completeRow(); }
      else mini.snapshot.popup = index === plan.length - 2 && mini.id !== 3 && !options.missingMiniSuccess
        ? options.wrongSuccessPopup ? 3 : 2 : -1;
      return;
    }
    const s = mini.snapshot;
    if (input.code === 'Digit5') {
      if (s.popup === 0) s.popup = -1;
      else if (s.popup === 2) {
        mini = null; snap.wait = 'dialogue'; snap.funcId = 2000; snap.pc = 1;
        snap.dialogue = { textId: 104, rawText: 'synthetic success tail' };
        snap.queue = [{ id: 2000, pc: 1 }]; outcomeDialogue = true; reveal = 0;
      } else {
        if (!options.dropMiniHit) s.counters[s.selected] = options.uncappedMiniHit
          ? s.counters[s.selected] + 1 : Math.min(15, s.counters[s.selected] + 1);
        if (s.counters.every(v => v === 15)) s.popup = 2;
      }
    } else {
      if (input.code === 'Escape' && options.activeBackCancels) { mini = null; return; }
      const r = Math.floor(s.selected / 2), c = s.selected % 2;
      const nextR = input.code === 'ArrowDown' ? Math.min(2, r + 1) : input.code === 'ArrowUp' ? Math.max(0, r - 1) : r;
      const nextC = input.code === 'ArrowRight' ? Math.min(1, c + 1) : input.code === 'ArrowLeft' ? Math.max(0, c - 1) : c;
      s.selected = nextR * 2 + nextC;
    }
  }
  function menuKey(input) {
    if (acquirePending) { assert.equal(input.code, 'Digit5'); acquirePending--; acquireGeneration++; return; }
    if (menu.noticeKind === 'combine-instruction') {
      menu.notice = null; menu.noticeKind = null;
      // Original wrapper semantics: the same key reaches the selector below.
    }
    if (input.code.startsWith('Arrow')) {
      if (options.noMenuArrow) return;
      const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[input.code];
      if (transferOpen) {
        const cur = menu.transferPage * 5 + menu.transferSel;
        const count = recipients().length, next = (cur + (input.code === 'ArrowDown' ? 1 : -1) + count) % count;
        menu.transferPage = Math.floor(next / 5); menu.transferSel = next % 5;
      } else if (menu.popupOpen) menu.popupSel = (menu.popupSel + (Math.abs(delta) === 5 ? Math.sign(delta) * 2 : delta) + 4) % 4;
      else menu.bagSel = (menu.bagSel + delta + 15) % 15;
      return;
    }
    if (input.code === 'Escape') {
      assert.equal(menu.popupOpen, false); assert.equal(menu.mergeFirst, null); assert.equal(transferOpen, false);
      if (menu.leaf) menu.leaf = false; else menu.open = false;
      return;
    }
    assert.equal(input.code, 'Digit5');
    if (!menu.leaf) { menu.leaf = true; menu.bagSel = 0; return; }
    if (transferOpen) {
      const selected = recipients()[menu.transferPage * 5 + menu.transferSel];
      const profile = options.row20AsProfile20 && selected === 20 ? 20 : ({ 0: 1, 2: 2, 20: 7, 4: 3, 14: 5 })[selected];
      snap.useData[2] = profile; transferOpen = false; menu.open = false;
      if (currentRow().action.transfer) completeRow();
      // Preserve the synthetic bad bridge value after applying expected row.
      if (options.row20AsProfile20 && selected === 20) snap.useData[2] = 20;
      return;
    }
    if (menu.mergeFirst !== null) { combineConfirm(); return; }
    if (!menu.popupOpen) { menu.popupOpen = true; menu.popupSel = 0; return; }
    menu.popupOpen = false;
    if (menu.popupSel === 0) { snap.useData = [snap.inventory[menu.bagSel], menu.bagSel, 0]; menu.open = false; }
    else if (menu.popupSel === 1) {
      menu.mergeFirst = menu.bagSel; menu.bagSel = 0; menu.notice = 'synthetic instruction'; menu.noticeKind = 'combine-instruction';
    } else if (menu.popupSel === 2) { completeRow(); setAcquisition(2); }
    else { snap.useData = [snap.inventory[menu.bagSel], menu.bagSel, -1]; transferOpen = true; menu.transferPage = 0; menu.transferSel = 0; }
  }
  function applyKey(input) {
    if (mini) return miniKey(input);
    if (menu.open) return menuKey(input);
    if (snap.wait === 'dialogue') {
      assert.equal(input.code, 'Digit5');
      if (options.stalledDialogue) return;
      if (options.nativeBirthLatch && reveal === 0) reveal = 1;
      else if (reveal < 10) reveal = 10;
      else storyAfterDialogue();
      return;
    }
    if (snap.wait === 'popup') {
      assert.equal(input.code, 'Digit5'); storyOutputIndex++;
      if (storyOutputIndex < storyOutputs.length) snap.popup = { type: 0, itemId: storyOutputs[storyOutputIndex] };
      else completeRow();
      return;
    }
    if (input.code === 'KeyI') {
      Object.assign(menu, { open: true, leaf: false, tab: 0, bagSel: 0, popupOpen: false, popupSel: 0, mergeFirst: null }); return;
    }
    if (input.code === 'Digit1' && options.firstEnding) {
      // Approved ROP1-B129 (S11-02): Digit1 runs on the cleared tuple, so the
      // actor reset keeps [-1,-1,-1] and the port already shows the native
      // inspect type 0 with no compensation input. actorResetStaleTuple
      // presents the superseded native tuple for fail-closed tests.
      assert.equal(currentRow().n, 135); completeRow();
      snap.useData = options.actorResetStaleTuple ? [43, 1, -1] : [-1, -1, -1];
      snap.cursor.type = options.cursorLaneFirstType ?? 0;
      return;
    }
    if (input.code === 'Digit5') { assert.equal(currentRow().action.edge, 2); startStory(); return; }
    const delta = { ArrowRight: [5, 0], ArrowLeft: [-5, 0], ArrowDown: [0, 5], ArrowUp: [0, -5] }[input.code];
    assert.ok(delta, 'Only declared synthetic movement keys admitted');
    snap.cursor.x = Math.min(snap.viewport.dims.w - 10, Math.max(8, snap.cursor.x + delta[0]));
    snap.cursor.y = Math.min(197, Math.max(8, snap.cursor.y + delta[1]));
    cameraX = Math.min(Math.max(0, snap.cursor.x - 120), snap.viewport.dims.w - 240);
  }
  function observed(label) {
    if (options.wrongInitialInventory && step === 0) snap.inventory = [88];
    const menuControls = [];
    if (menu.open) {
      if (!menu.leaf) menuControls.push(control('overview-confirm'));
      else if (transferOpen) {}
      else {
        for (let slot = 0; slot < 15; slot++) menuControls.push(control('slot', { slot, disabled: menu.popupOpen }));
        if (menu.popupOpen) for (let index = 0; index < 4; index++) menuControls.push(control('popup', { index }));
      }
    }
    if (acquirePending) menuControls.push(control('acquire-ok', { node_id: 'acquire-control-' + acquireGeneration }));
    const canvas = { node_id: 'original-canvas', connected: true, visible: true, width: 240, height: 400,
      rect: { x: 0, y: 0, width: 240, height: 400 } };
    const rows = transferOpen ? recipients().map((row, index) => ({ row, index, connected: true, visible: true, disabled: false })) : [];
    const o = { clock_ms: clock, pulse: pulses, input_pairs: inputPairs, session_id: options.replaceSession && step > 0 ? 2 : 1,
      stage: 'synthetic-only', screen: 'game', request: 1, snapshot: clone(snap), room_idle: snap.wait === null && snap.nativeCursorInput == null,
      menu: clone(menu), geometry: { mapW: snap.viewport.dims.w, mapH: 206, camX: cameraX, camY: 0,
        originX: -cameraX, originY: 97, displayedW: 240, displayedH: 206 }, mini: clone(mini),
      dom: { game_canvas: canvas, mini_canvas: mini ? { ...canvas, node_id: 'actual-mini-candidate' } : null,
        panel_minigame: { connected: !!mini, visible: !!mini }, transfer_rows: rows, menu_controls: menuControls,
        active_element: { node_id: menu.open ? 'synthetic-menu-focus-' + menuRevision : 'synthetic-body', connected: true },
        acquire_layer: { node_id: 'persistent-acquire-layer', connected: true, visible: acquirePending > 0,
          pending: acquirePending > 0 ? acquirePending : null },
        dialogue_ui: snap.wait === 'dialogue' && !options.noDialogueUi ? { identity: 'dialogue:' + snap.funcId,
          page_index: 0, page_count: 1, reveal_shown: reveal, total_items: 10,
          native_raw_offset: reveal, raw_end: 10, text: 'synthetic-only' } : null } };
    if (snap.wait === 'gameover' && !options.noTerminalObserver) o.terminal_gameover = {
      same_session: true, current_request: true, ready: true, failed: false, has_painted: true,
    };
    if (snap.wait === 'gameover' && options.deferredTerminal && (terminalPulses === 0 || options.neverPublishTerminal))
      o.terminal_gameover = null;
    if (options.endingScene155 && currentRow()?.n === 155 && snap.wait === 'dialogue') {
      o.dom.dialogue_ui.identity = { map_id: snap.mapId, func_id: snap.funcId,
        cache_key: `${snap.mapId}:0:${snap.dialogue.profileId}:${snap.dialogue.textId}`, dialogue: clone(snap.dialogue) };
      o.dom.dialogue_ui.native_page_pending = reveal === 0;
      o.dom.dialogue_ui.page_layout = { pageIndex: 0, synthetic_only: true };
      if (options.wrongEndingBirth && endingBlock === 1) o.dom.dialogue_ui.reveal_shown = 1;
    }
    observations.push({ label, step, inputPairs, pulses }); return frozen(o);
  }
  const bridge = Object.freeze({
    observe: async label => observed(label),
    key: async (label, input) => {
      trace.push({ label, kind: 'key', input: clone(input) }); inputPairs++; pulses += input.hold_pulses; clock += input.hold_pulses * 55;
      applyKey(input); menuRevision++; return { synthetic_only: true, global_pair_ordinal: inputPairs };
    },
    pointer: async (label, input) => {
      trace.push({ label, kind: 'pointer', input: clone(input) });
      const row = currentRow(); assert.ok(row.action.inspect !== undefined);
      assert.equal(input.x, Math.floor(row.world.x - cameraX)); assert.equal(input.y, Math.floor(row.world.y + 97));
      snap.cursor = { x: input.x + cameraX, y: input.y - 97 };
      inputPairs++; pulses += input.hold_pulses; clock += input.hold_pulses * 55;
      if (step === 0 && options.nativeCursorStates?.length) {
        nativeCursorStates = clone(options.nativeCursorStates);
        snap.nativeCursorInput = nativeCursorStates[0];
      } else startStory();
      return { synthetic_only: true, global_pair_ordinal: inputPairs };
    },
    pulse: async label => { trace.push({ label, kind: 'pulse' }); pulses++; clock += 55;
      if (nativeCursorStates && !options.stuckNativeCursor) {
        nativeCursorStates.shift();
        snap.nativeCursorInput = nativeCursorStates[0] ?? null;
        if (nativeCursorStates.length === 0) { nativeCursorStates = null; startStory(); }
      }
      if (snap.wait === 'gameover') terminalPulses++; },
    flush: async () => {},
    capture: async label => ({ synthetic_only: true, label }),
  });
  return { bridge, trace, observations };
}

test('driver import surface is inert and never imports owners or filesystem', () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-route.mjs', import.meta.url), 'utf8');
  const imports = [...source.matchAll(/^import\s+.*?from\s+(['"])(.*?)\1;/gm)].map(v => v[2]);
  // Approved ROP1-B333/S10-01 checker update: the driver additionally imports
  // only the declared served-label table (browser-safe constant) to map shipped
  // route labels to served labels; no session/owner/filesystem import is added.
  assert.deepEqual(imports, ['../../tests/headless/first-chapter-data.mjs', '../../tests/headless/fresh-ending1-data.mjs', '../../tests/headless/fresh-ending10-data.mjs', '../../src/packs/rop1/application/vm.js']);
  assert.doesNotMatch(source, /\b(?:GameSession|inspectAt|useItemOn|setCursor|setSwitchEvent|setSwitchKeyword|dispatchEvent|execFile|spawn|document|requestAnimationFrame)\s*[.(]/);
  assert.match(source, /result\?\.outcome === \(id === 3 \? 'return' : 'success'\)/, 'Source ID3 exit emits return, not success or cancel');
  assert.equal(FIRST_CHAPTER_ROUTE.length, 102);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_input_pairs, 192);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_pulses, 512);
});

test('cold use-data oracle starts cleared at boot (Approved ROP1-B129); every stimulus and later tuple is unchanged', () => {
  // Approved ROP1-B129 (S11-02): _useData starts at [-1,-1,-1] at boot instead
  // of the APK's stale BSS {0,0,0}. Rows 1..3 useBefore/expUse are cleared;
  // row 3 after and every later tuple stay unchanged.
  // Saved native-wall-story-v1.json.native-1.json SHA256
  // bee7b575ae636d6136824fc788f81b79e6c7994cd09a55817a0315333cbca7ff:
  // opening/phase1/phase2 are 000000. First GameData_initUseData is phase3,
  // driver call3268/frame569, ItemPopupList_select return0x4b7a0. Phase3 ends ffffff.
  const rows = FIRST_CHAPTER_ROUTE;
  assert.deepEqual(rows.slice(0, 3).map(r => [r.useBefore, r.expUse]), [
    [[-1, -1, -1], [-1, -1, -1]], [[-1, -1, -1], [-1, -1, -1]], [[-1, -1, -1], [-1, -1, -1]],
  ]);
  assert.equal(opsDigest([rows[2].expUse, ...rows.slice(3).map(r => [r.useBefore, r.expUse])]),
    '91ecf9faace91a61acf05047419708df2c30e494314f7de7b5c6ed13223a4022');
  // Approved ROP1-B115 (S03-01, round 10): map-4 F31 moves sprite 6 to (117, 149), so step 35 hits sprite 6 (event 9) instead of zone 16.
  // Approved ROP1-B342 (S05-03): step 35 world is (118.8,146.3) for the item-16 icon rect (14x13) instead of (122.8,150.3) for the hand box; the route digest is updated for the world change.
  // Commit 1da5b575f centers the armed-key steps 44 and 48 for ROP1-B342; this is the exact digest of the unmodified tests/headless/first-chapter-data.mjs route.
  assert.equal(opsDigest(rows.map(({ useBefore, expUse, ...row }) => row)),
    '963d1587cb80895c9655015d1a0425dac49144746aa09e0569cd2c45d08bc07f');
});

test('strict cold route rejects the previous stale cold tuple before delivering any stimulus', async () => {
  // Approved ROP1-B129 (S11-02): the cold precondition is the cleared tuple
  // [-1,-1,-1]; the APK's stale BSS tuple [0,0,0] is rejected.
  const h = fixture({ initialUseData: [0, 0, 0] });
  const result = await runNormalEarnedId0Route(h.bridge);
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.failure.code, 'ROUTE_PRECONDITION_MISMATCH');
  assert.deepEqual(result.failure.detail.expectedUse, [-1, -1, -1]);
  assert.equal(h.trace.length, 0);
});

test('public world-cursor input waits use scheduled pulses, without extra or altered stimuli', async () => {
  const baseline = fixture(), delayed = fixture({ nativeCursorStates: [
    { point: { x: 78, y: 224 }, key: null, confirmation: null },
    { point: null, key: { kind: 'ok' }, confirmation: null },
    { point: null, key: null, confirmation: { sequence: 1, mode: 'examine', frame: 0, frameCount: 4 } },
    { point: null, key: null, confirmation: { sequence: 1, mode: 'examine', frame: 3, frameCount: 4 } },
  ] });
  const before = await runNormalEarnedId0Route(baseline.bridge);
  const after = await runNormalEarnedId0Route(delayed.bridge);
  assert.equal(before.status, 'EARNED_ID0_ROUTE_OBSERVED');
  assert.equal(after.status, before.status, JSON.stringify(after.failure));
  const inputs = trace => trace.filter(x => x.kind !== 'pulse').map(({ kind, input }) => ({ kind, input }));
  assert.deepEqual(inputs(delayed.trace), inputs(baseline.trace), 'no key/pointer added, substituted, held longer or retried');
  assert.equal(after.summary.input_pairs, before.summary.input_pairs);
  assert.equal(after.summary.pulses - before.summary.pulses, 4);
  const extra = delayed.trace.filter(x => x.kind === 'pulse' && x.label.includes('route-step-1-automatic-owner-'));
  assert.equal(extra.length, 4, 'the fixture state controls waiting, not a fixed padding count in the driver');
});

test('a public cursor wait that never completes still stops at the unchanged finite bound', async () => {
  const f = fixture({ nativeCursorStates: [{ point: null, key: { kind: 'ok' }, confirmation: null }], stuckNativeCursor: true });
  const report = await runNormalEarnedId0Route(f.bridge);
  assert.equal(report.status, 'INCOMPLETE');
  assert.equal(report.failure.code, 'STEP_PULSE_BUDGET_EXCEEDED');
  assert.equal(f.trace.filter(x => x.kind === 'pointer').length, 1);
  assert.equal(f.trace.filter(x => x.kind === 'key').length, 0);
});

test('bag compiler respects original modulo-15 movement at every pair', () => {
  for (let from = 0; from < 15; from++) for (let to = 0; to < 15; to++) {
    const keys = planNormalBagKeys(from, to); let selected = from;
    assert.ok(keys.length <= 3);
    for (const key of keys) selected = (selected + ({ right: 1, left: -1, down: 5, up: -5 })[key] + 15) % 15;
    assert.equal(selected, to);
  }
  assert.throws(() => planNormalBagKeys(-1, 2), /INVALID_BAG_SELECTION/);
});

test('world projection uses the actual origin once and never invents offscreen input', () => {
  const geometry = { mapW: 360, mapH: 206, camX: 60, camY: 0, originX: -60, originY: 97, displayedW: 240, displayedH: 206 };
  assert.deepEqual(projectNormalWorldPoint({ x: 262.5, y: 152.6 }, geometry),
    { x: 202, y: 249, visible: true, world_after_floor: { x: 262, y: 152 } });
  assert.equal(projectNormalWorldPoint({ x: 337.4, y: 147.6 }, geometry).visible, false);
  assert.throws(() => projectNormalWorldPoint({ x: 1, y: 2 }, null), /MISSING_ORIGINAL_GEOMETRY/);
});

test('mini plan preserves native103 literal keys, capped hit, no-ops and every direction', () => {
  const plan = normalEarnedId0KeyPlan(); assert.equal(plan.length, 103);
  assert.deepEqual(plan.filter(v => v.kind === 'move').map(v => v.selected), [1, 3, 2, 3, 5, 4, 5]);
  assert.equal(plan.filter(v => v.kind === 'hit').length, 90);
  assert.equal(plan.filter(v => v.kind === 'capped-hit').length, 1);
  assert.deepEqual(plan.filter(v => v.kind === 'clamped-move').map(v => v.native_stimulus.key), [50, 52]);
  assert.equal(plan.filter(v => v.kind === 'active-back-no-op').length, 1);
  assert.equal(plan.filter(v => v.kind === 'success-ack').length, 1);
  assert.ok(plan.every(v => v.native_stimulus.frames === 1));
  assert.equal(plan.at(-2).popup, 2); assert.deepEqual(plan.at(-2).counters, [15, 15, 15, 15, 15, 15]);
  assert.ok(plan.slice(1, -2).every(v => v.popup === -1));
});

test('native first/second literal provenance and103 step-state fixture are exact, inert and independent', () => {
  const plan = normalEarnedId0KeyPlan(), ops = plan.map(v => v.native_stimulus);
  const fixture = nativeMini0Fixture, reference = NORMAL_EARNED_ID0_NATIVE_INPUT_REFERENCE;
  assert.equal(fixture.source.first_second_arrays_equal, true);
  assert.equal(reference.first_wall_pointer, '/base_job/prefix/wall/keys');
  assert.equal(reference.second_cycle_pointer, '/base_job/suffix/117/ops');
  assert.equal(reference.prepared_job_sha256, fixture.source.prepared_job.sha256);
  assert.equal(opsDigest(ops), 'd607f8ef4672fd1bcee8ecee5dc4235e4f288e911233a09e9e303c11c7d7c73f');
  assert.equal(opsDigest(ops), fixture.source.first_second_canonical_ops_sha256);
  assert.equal(opsDigest(ops), reference.canonical_ops_sha256);
  assert.deepEqual(ops, fixture.ops.map(({ key, frames }) => ({ key, frames })));
  assert.deepEqual(plan.map(({ index, kind, selected, counters, popup }) => ({ index, kind, selected, counters, popup })),
    fixture.ops.map(({ index, kind, selected, counters, popup }) => ({ index, kind, selected, counters, popup })));
  assert.equal(ops.reduce((n, op) => n + op.frames, 0), 103);
  assert.match(fixture.qualification, /STATIC_RULE_STATE_ORACLE_NOT_NATIVE_TIMING_OR_PIXEL_PROOF/);
  plan[0].counters[0] = 999; plan[0].native_stimulus.frames = 999;
  assert.equal(normalEarnedId0KeyPlan()[0].counters[0], 0);
  assert.equal(normalEarnedId0KeyPlan()[0].native_stimulus.frames, 1);
  assert.equal(Object.isFrozen(reference), true);
});

test('shipped mini0 session/controller accepts all103 native keys against the fixed rule oracle', () => {
  // Bounded rule/controller fixture only: no DOM, game VM, native CPU,
  // renderer, device input or whole-route/frame parity claim.
  const session = createMiniGame(0), callbacks = new Map(), exits = [], paints = [];
  let now = 0, nextId = 0, delivered = 0, held = 0;
  const controller = createMiniGameController(session, {
    now: () => now,
    scheduler: { requestFrame(callback) { callbacks.set(++nextId, callback); return nextId; },
      cancelFrame(id) { callbacks.delete(id); } },
    onPaint: (snapshot, context) => paints.push({ snapshot: clone(snapshot), advance: context.advance }),
    onExit: result => exits.push(result),
  });
  const eventFor = key => ({
    53: { key: '5', code: 'Digit5' }, 50: { key: 'ArrowUp', code: 'ArrowUp' },
    52: { key: 'ArrowLeft', code: 'ArrowLeft' }, 54: { key: 'ArrowRight', code: 'ArrowRight' },
    56: { key: 'ArrowDown', code: 'ArrowDown' }, '-16': { key: 'Escape', code: 'Escape' },
  })[key];
  try {
    for (const op of nativeMini0Fixture.ops) {
      const event = eventFor(op.key); assert.ok(event, 'Only original literal keys');
      controller.routeKeyEvent(event); delivered++;
      for (let frame = 0; frame < op.frames; frame++) {
        now += 55; held++;
        const pending = [...callbacks.values()]; callbacks.clear();
        for (const callback of pending) callback(now);
      }
      controller.routeKeyUp(event);
      const actual = session.snapshot();
      assert.deepEqual({ selected: actual.selected, counters: actual.counters, popup: actual.popup,
        result_outcome: actual.result?.outcome ?? null },
      { selected: op.selected, counters: op.counters, popup: op.popup, result_outcome: op.result_outcome },
      'After bounded original operation ' + op.index);
    }
    assert.equal(delivered, 103); assert.equal(held, 103); assert.equal(now, 103 * 55);
    assert.equal(exits.length, 1); assert.equal(exits[0].outcome, 'success');
    assert.equal(session.snapshot().resultTaken, true);
    assert.equal(callbacks.size, 0);
    assert.equal(paints.filter(v => v.advance).length, 102,
      'Final success input retires this controller before its held frame; no fabricated extra mini paint');
  } finally { controller.destroy(); }
});

test('mini1 exact11-key127-held native literal remains byte-identical to the independent fixture', () => {
  const ops = normalEarnedFirstEndingMiniPlan(1);
  assert.deepEqual(ops, nativeMini0Fixture.unchanged_mini1_ops);
  assert.equal(ops.length, 11); assert.equal(ops.reduce((n, op) => n + op.frames, 0), 127);
});

test('synthetic full compiler prefix covers all102 rows and the native103-input mini contract', async () => {
  const f = fixture(), result = await runNormalEarnedId0Route(f.bridge);
  assert.equal(result.status, 'EARNED_ID0_ROUTE_OBSERVED', JSON.stringify(result.failure));
  assert.equal(result.summary.oracle_rows_observed, 102); assert.equal(result.steps.length, 102);
  assert.equal(result.summary.mini_inputs_observed, 103); assert.equal(result.final.snapshot.mapId, 19);
  assert.equal(result.full_pack_parity, 'NOT_PROVEN'); assert.equal(result.summary.pixels_and_native_route_parity, 'NOT_PROVEN');
  assert.equal(result.inputs.length, result.summary.input_pairs);
  assert.deepEqual(result.mini.map(v => v.expected.native_stimulus),
    nativeMini0Fixture.ops.map(({ key, frames }) => ({ key, frames })));
  assert.ok(f.trace.every(v => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v.label)), 'Strict original host label grammar');
  assert.ok(f.observations.every(v => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v.label)));
  assert.ok(result.inputs.every(v => v.after.input_pairs === v.before.input_pairs + 1 && v.after.pulse === v.before.pulse + 1));
  assert.ok(result.steps.every(v => v.status === 'ORACLES_OBSERVED' && v.input_end - v.input_start + 1 <= 192 && v.pulses <= 512));
  assert.ok(result.inputs.every(v => Object.keys(v.stimulus).every(k => ['key', 'code', 'hold_pulses', 'x', 'y', 'pointerId'].includes(k))));
  assert.equal(result.chooser_observations.filter(v => v.target_row === 20 && v.selected_row === 20).length, 2);
  const automaticCombine = result.inputs.filter(v => v.phase === 'route-step-12' && v.label.endsWith('combine-second-slot-confirm'));
  assert.equal(automaticCombine.length, 1);
  assert.equal(automaticCombine[0].before.menu.noticeKind, 'combine-instruction');
  assert.equal(automaticCombine[0].after.menu.mergeFirst, null, 'One original key both ACKs and combines when target slot is0');
  const outputAcks = result.acknowledgements.filter(v => v.phase === 'route-step-31' && v.wait === 'menu-acquisition');
  assert.equal(outputAcks.length, 2);
  assert.equal(outputAcks[0].before.node_id, outputAcks[0].after.node_id, 'Acquisition container persists');
  assert.notEqual(outputAcks[0].before_control.node_id, outputAcks[0].after_control.node_id, 'Current head control is replaced');
});

test('precondition failure retains 102 row expectations and launches no input', async () => {
  const f = fixture({ wrongInitialInventory: true }), result = await runNormalEarnedId0Route(f.bridge);
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.failure.code, 'ROUTE_PRECONDITION_MISMATCH');
  assert.equal(result.steps.length, 102); assert.equal(result.steps[0].status, 'FAILED_RETAINED');
  assert.equal(result.steps.filter(v => v.status === 'NOT_ATTEMPTED').length, 101);
  assert.equal(f.trace.filter(v => v.kind === 'key' || v.kind === 'pointer').length, 0);
});

test('unknown choice fails closed with no automatic confirm or action replay', async () => {
  const f = fixture({ unknownChoice: true }), result = await runNormalEarnedId0Route(f.bridge);
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.failure.code, 'UNSUPPORTED_OWNER_STATE');
  assert.equal(f.trace.filter(v => v.kind === 'pointer').length, 1);
  assert.equal(f.trace.filter(v => v.kind === 'key').length, 0);
});

test('missing dialogue UI and no-progress ACK stop without repeated confirms', async () => {
  const missing = fixture({ noDialogueUi: true }), a = await runNormalEarnedId0Route(missing.bridge);
  assert.equal(a.failure.code, 'MISSING_DIALOGUE_UI_EVIDENCE');
  assert.equal(missing.trace.filter(v => v.kind === 'key').length, 0);
  const stalled = fixture({ stalledDialogue: true }), b = await runNormalEarnedId0Route(stalled.bridge);
  assert.equal(b.failure.code, 'NO_OBSERVED_ACK_PROGRESS');
  assert.equal(stalled.trace.filter(v => v.kind === 'key').length, 1);
  assert.equal(stalled.trace.filter(v => v.kind === 'pointer').length, 1);
});

test('same session replacement and actual row20/profile20 mismatch are rejected', async () => {
  const replaced = await runNormalEarnedId0Route(fixture({ replaceSession: true }).bridge);
  assert.equal(replaced.failure.code, 'SESSION_OWNER_REPLACED');
  const wrong = await runNormalEarnedId0Route(fixture({ row20AsProfile20: true }).bridge);
  assert.equal(wrong.failure.code, 'TRANSFER_CONFIRMED_PROFILE_MISMATCH');
  assert.equal(wrong.failure.phase, 'route-step-33');
});

test('actual mini counter disagreement ends at first hit, never loops to success', async () => {
  const f = fixture({ dropMiniHit: true }), result = await runNormalEarnedId0Route(f.bridge);
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.summary.oracle_rows_observed, 102);
  assert.equal(result.failure.code, 'ACTUAL_WALL_COUNTER_OR_POPUP_MISMATCH');
  assert.equal(result.mini.length, 5); assert.equal(result.final, null);
  assert.equal(f.trace.filter(v => v.label.includes('actual-mini0')).length, 5);
});

test('native capped hit and active CLR invariants fail at their exact literal operation without retry', async () => {
  for (const [option, attempted] of [['uncappedMiniHit', 20], ['activeBackCancels', 4]]) {
    const f = fixture({ [option]: true }), result = await runNormalEarnedId0Route(f.bridge);
    assert.equal(result.status, 'INCOMPLETE');
    assert.equal(result.failure.code, 'ACTUAL_WALL_COUNTER_OR_POPUP_MISMATCH');
    assert.equal(result.mini.length, attempted); assert.equal(result.final, null);
    assert.equal(f.trace.filter(v => v.label.includes('actual-mini0')).length, attempted);
  }
});

test('only source-qualified row75 can exceed192 inputs with finite observed progress', async () => {
  const f = fixture({ longScene75Pages: 187 }), result = await runNormalEarnedId0Route(f.bridge);
  assert.equal(result.status, 'EARNED_ID0_ROUTE_OBSERVED', JSON.stringify(result.failure));
  const long = result.steps[74]; assert.equal(long.input_end - long.input_start + 1, 375);
  assert.deepEqual(long.budget, { input_pairs: 556, pulses: 954, qualification: 'ROW75_MAP13_INSPECT3_TO_MAP7_ONLY' });
  assert.ok(result.steps.filter(v => v.n !== 75).every(v => v.budget.input_pairs === 192 && v.budget.pulses === 512));
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_input_pairs, 192);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_pulses, 512);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.mini_input_pairs, 103);
  assert.equal(result.mini.length, 103); assert.equal(result.inputs.length, result.summary.input_pairs);
  assert.match(NORMAL_EARNED_ID0_LIMITS.long_scene_step75.source, /maps\[id=103\]/);
  assert.match(NORMAL_EARNED_ID0_LIMITS.long_scene_step75.source, /maps\[id=7\]/);
  assert.match(NORMAL_EARNED_ID0_LIMITS.long_scene_step75.arithmetic, /181 first-textbox birth services/);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.long_scene_step75.credit, 'FINITE_WEB_DIAGNOSTIC_BOUND_NOT_NATIVE_FRAME_OR_PARITY_PROOF');
});

// Independent read-only command/font/page census. It decodes recovered bytes,
// not a GameSession, and makes no native execution/reachability claim. The
// ranges are fixed authored lanes, not learned from the attempted run.
const censusMaps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url))).maps;
const censusFont = createBitmapFont(JSON.parse(readFileSync(new URL('../public/assets/font.json', import.meta.url))));
const censusManifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url))), { base: '/' });
const censusIcons = exactIconAdvances(groupChildren(censusManifest, 'c/RPT1').slice(0, 9).map(child => child.width));
function textboxCensus(mapId, chunkId, firstPc = 1, endPc = Infinity) {
  const map = censusMaps.find(map => map.id === mapId), chunk = map.functions.chunks.find(chunk => chunk.id === chunkId);
  const instructions = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId, chunkId });
  const result = { textboxes: 0, pages: 0, zero_pages: 0, acquisition_sites: 0 };
  for (const [index, ins] of instructions.entries()) {
    const pc = index + 1;
    if (pc < firstPc || pc >= endPc) continue;
    if (ins.opcode === 53 && ins.operands[1] === 1 || ins.opcode === 56 && ins.operands[1] === 2) result.acquisition_sites++;
    if (ins.opcode < 34 || ins.opcode > 39) continue;
    const textId = ins.operands.at(-1), rawText = map.strings.entries.find(entry => entry.id === textId).text;
    const mode = ins.opcode === 34 ? 2 : ins.opcode === 38 ? 3 : ins.opcode === 39 ? 1 : 0;
    const layout = dialogueLayout({ dialogue: { rawText, mode, profileId: ins.opcode === 37 ? ins.operands[0] : null, face: null } }, false);
    const pages = layoutText(rawText, { font: censusFont, width: layout.wrapWidth, maxLines: layout.maxLines,
      lineHeight: layout.lineHeight, align: 'left', iconAdvance: censusIcons }).pages;
    result.textboxes++; result.pages += pages.length;
    result.zero_pages += pages.filter(page => page.rawEnd === page.rawStart).length;
  }
  return result;
}
function sumCensus(parts) {
  return parts.reduce((sum, part) => Object.fromEntries(Object.keys(sum).map(key => [key, sum[key] + part[key]])),
    { textboxes: 0, pages: 0, zero_pages: 0, acquisition_sites: 0 });
}

test('row75 budget counts one birth per textbox, not per page, and preserves its prior automatic-owner allowance', () => {
  const parts = [[111,2],[102,3],[102,2],[103,1],[7,1]].map(([map, chunk]) => textboxCensus(map, chunk));
  assert.deepEqual(parts.map(part => [part.textboxes, part.pages]), [[42,42],[23,23],[45,45],[65,69],[6,6]]);
  const census = sumCensus(parts), budget = NORMAL_EARNED_ID0_LIMITS.long_scene_step75;
  assert.deepEqual(census, { textboxes: 181, pages: 185, zero_pages: 0, acquisition_sites: 4 });
  assert.equal(budget.census.textboxes, census.textboxes); assert.equal(budget.census.pages, census.pages);
  assert.equal(budget.census.non_text_inputs, 1 + census.acquisition_sites);
  assert.equal(budget.input_pairs, 2 * census.pages + census.textboxes + 1 + census.acquisition_sites);
  assert.equal(budget.pulses, budget.input_pairs + (768 - 375) + 5);
  assert.equal(budget.census.cursor_transition_pulse_upper_allowance, 1 + 4);
  assert.match(budget.arithmetic, /conservative cursor-transition allowance/);
  assert.match(budget.arithmetic, /not a measured timing delta/);
  assert.equal(budget.census.birth_service_pulses, census.textboxes);
  assert.notEqual(budget.census.birth_service_pulses, census.pages, 'Later pages retain initialized page-total');
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_input_pairs, 192); assert.equal(NORMAL_EARNED_ID0_LIMITS.step_pulses, 512);
});

test('synthetic three-stage birth/fill/retire lane fits exactly556 inputs; the next input fails closed without retry', async () => {
  // 185 synthetic one-page owners + one inspect consume the same finite total
  // as the real 181 owners/185 pages + five non-text keys. This is only a
  // bridge-boundary control, not a replacement corpus or actual-game credit.
  const good = await runNormalEarnedId0Route(fixture({ longScene75Pages: 185, nativeBirthLatch: true }).bridge);
  assert.equal(good.status, 'EARNED_ID0_ROUTE_OBSERVED', JSON.stringify(good.failure));
  assert.equal(good.steps[74].input_end - good.steps[74].input_start + 1, 556);
  const over = await runNormalEarnedId0Route(fixture({ longScene75Pages: 186, nativeBirthLatch: true }).bridge);
  assert.equal(over.status, 'INCOMPLETE'); assert.equal(over.failure.phase, 'route-step-75');
  assert.equal(over.failure.code, 'STEP_INPUT_BUDGET_EXCEEDED');
  assert.equal(over.inputs.filter(input => input.phase === 'route-step-75').length, 556);
  assert.equal(over.steps.slice(75).every(step => step.status === 'NOT_ATTEMPTED'), true);
  assert.equal(over.final, null); assert.equal(over.summary.no_automatic_stimulus_retry, true);
});

test('second-cycle85 uses the actual F4 lane and its birth cost fits unchanged375/768 admission', () => {
  const census = sumCensus([[102,4],[103,1],[7,0]].map(([map, chunk]) => textboxCensus(map, chunk)));
  assert.deepEqual(census, { textboxes: 105, pages: 109, zero_pages: 0, acquisition_sites: 3 });
  const budget = NORMAL_SECOND_CYCLE_LIMITS.long_scene_step85;
  assert.equal(budget.census.required_input_pairs, 2 * census.pages + census.textboxes + 2 + census.acquisition_sites);
  assert.equal(budget.census.required_input_pairs, 328);
  assert.equal(budget.input_pairs, 375); assert.equal(budget.pulses, 768);
  assert.match(budget.source, /choice1 -> F4/); assert.doesNotMatch(budget.source, /F3,F2/);
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.total_input_pairs, 1800 + 169 * 192 + (421 - 192) + (248 - 192) + (375 - 192));
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.total_pulses, 1800 + 169 * 512 + (768 - 512) + 1);
});

test('second-cycle84 source branches count82 birth owners before the still-unconfirmed choice', () => {
  const condition = (mapId, chunkId) => {
    const map = censusMaps.find(map => map.id === mapId), chunk = map.conditions.chunks.find(chunk => chunk.id === chunkId);
    return parseConditionChunk(Buffer.from(chunk.hex, 'hex'), map.functions.chunks.length, { mapId, chunkId });
  };
  const funcs = (mapId, chunkId) => {
    const map = censusMaps.find(map => map.id === mapId), chunk = map.functions.chunks.find(chunk => chunk.id === chunkId);
    return decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId, chunkId });
  };
  // The row's retained clearCount1/quest11=0 lane is F1, not the first-cycle
  // F2 or the alternative quest11=1 F0. This is a static authored-path check,
  // not a new VM execution or evidence of reachability from an invented state.
  const m111 = condition(111, 0)[1].branches;
  assert.deepEqual(m111.map(branch => branch.filter(node => node.kind === 'func').map(node => node.id)), [[0],[1],[2]]);
  assert.deepEqual(m111[0].filter(node => node.kind === 'cond').map(node => [node.code, ...node.operands]), [[7,1],[10,11,1]]);
  assert.deepEqual(m111[1].filter(node => node.kind === 'cond').map(node => [node.code, ...node.operands]), [[7,1]]);
  const m102 = condition(102, 0)[0].branches;
  assert.deepEqual(m102[0].filter(node => node.kind === 'cond').map(node => [node.code, ...node.operands]), [[7,1],[11,158,255,255],[1,2,1]]);
  assert.equal(m102[0].at(-1).id, 0); assert.equal(m102[1].at(-1).id, 1);
  assert.deepEqual([...funcs(102,1).at(-2).operands], [158,1]);
  assert.equal(funcs(102,1).at(-2).opcode, 55, 'F1 sets event158 before reloading map102');
  assert.deepEqual([...funcs(102,1).at(-1).operands], [102]);
  assert.equal(funcs(102,0)[29].opcode, 51, 'F0 stops at the unconfirmed select; no branch ACK is row84');
  const parts = [[111,1],[102,1],[102,0]].map(([map, chunk]) => textboxCensus(map, chunk));
  assert.deepEqual(parts.map(part => [part.textboxes, part.pages]), [[36,36],[27,27],[19,19]]);
  const census = sumCensus(parts), budget = NORMAL_SECOND_CYCLE_LIMITS.long_scene_step84;
  assert.deepEqual(census, { textboxes: 82, pages: 82, zero_pages: 0, acquisition_sites: 1 });
  assert.equal(budget.input_pairs, 2 * census.pages + census.textboxes + 1 + census.acquisition_sites);
  assert.equal(budget.input_pairs, 248); assert.equal(budget.pulses, 512);
  assert.deepEqual(ENDING10_ROUTE[83].action, { inspect: 3 });
  assert.deepEqual([ENDING10_ROUTE[83].mapId, ENDING10_ROUTE[83].after, ENDING10_ROUTE[83].wait], [13,102,'select']);
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.step_input_pairs, 192); assert.equal(NORMAL_SECOND_CYCLE_LIMITS.step_pulses, 512);
});

test('actual second-cycle84 bound and oneInput guard admit248 once, reject249 and keep ordinary limits', async () => {
  const text = readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-route.mjs', import.meta.url), 'utf8');
  const begin = text.indexOf('if (row.n === 84)'), end = text.indexOf('const evidence = report.steps[row.n - 1]', begin);
  assert.ok(begin >= 0 && end > begin);
  const need = (condition, code) => { if (!condition) throw Object.assign(new Error(code), { code }); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const prepare = row => {
    const bound = { input: 100, pulse: 200 };
    new Function('row', 'bound', 'routeLimits', 'need', 'same', text.slice(begin, end))
      (row, bound, NORMAL_SECOND_CYCLE_LIMITS, need, same);
    return bound;
  };
  const row = ENDING10_ROUTE[83], bound = prepare(row);
  assert.deepEqual([bound.max_inputs, bound.max_pulses], [248,512]);
  assert.deepEqual([prepare(ENDING10_ROUTE[84]).max_inputs, prepare(ENDING10_ROUTE[84]).max_pulses], [375,768]);
  assert.equal(prepare(ENDING10_ROUTE[82]).max_inputs, undefined);
  for (const changed of [{ ...row, mapId: 12 }, { ...row, after: 7 }, { ...row, wait: null }, { ...row, action: { inspect: 4 } }])
    assert.throws(() => prepare(changed), error => error.code === 'SECOND_CYCLE_PRECHOICE_SCENE_SOURCE_CHANGED');
  const inputBegin = text.indexOf('async function oneInput('), inputEnd = text.indexOf('const key =', inputBegin);
  assert.ok(inputBegin >= 0 && inputEnd > inputBegin);
  async function probe(activeBound, count) {
    const current = { input_pairs: 100, pulse: 200 }, report = { inputs: [] }, calls = [];
    const bridge = { flush: async () => {}, key: async (label, stimulus) => {
      calls.push({ label, stimulus }); current.input_pairs++; current.pulse += stimulus.hold_pulses; return { synthetic_only: true };
    } };
    const deliver = new Function('bound', 'inputLimit', 'pulseLimit', 'observe', 'need', 'report', 'clone', 'label', 'bridge', 'phase', 'observationFact',
      'return (' + text.slice(inputBegin, inputEnd).trim() + ');')(activeBound,
      () => activeBound.max_inputs ?? NORMAL_SECOND_CYCLE_LIMITS.step_input_pairs,
      () => activeBound.max_pulses ?? NORMAL_SECOND_CYCLE_LIMITS.step_pulses,
      async () => clone(current), need, report, clone, value => value, bridge, 'synthetic-admission-only', clone);
    for (let index = 0; index < count; index++) await deliver('key', 'once-' + index, { key: '5', code: 'Digit5', hold_pulses: 1 });
    await assert.rejects(deliver('key', 'forbidden-next', { key: '5', code: 'Digit5', hold_pulses: 1 }),
      error => error.code === 'STEP_INPUT_BUDGET_EXCEEDED');
    assert.equal(calls.length, count); assert.equal(report.inputs.length, count);
    assert.ok(report.inputs.every(input => input.status === 'DELIVERED_ONCE'));
  }
  await probe(bound, 248); await probe(prepare(ENDING10_ROUTE[82]), 192);
});

test('all five fixed ending legs count three services per one-page owner without changing global192/512 limits', async () => {
  const legs = [textboxCensus(26,7), textboxCensus(108,3), textboxCensus(109,2,7,43),
    textboxCensus(109,2,43), textboxCensus(109,1,3)];
  assert.deepEqual(legs.map(leg => [leg.textboxes, leg.pages, leg.zero_pages]), [[36,36,0],[41,41,0],[18,18,0],[25,25,0],[21,21,0]]);
  const caps = legs.map((leg, index) => 2 * leg.pages + leg.textboxes + (index === 0 ? 1 : 0));
  assert.deepEqual(caps, [109,123,54,75,63]);
  assert.deepEqual(NORMAL_FIRST_ENDING_SCENE_SEGMENTS.map(segment => segment.inputs_max), caps);
  const result = await runNormalEarnedFirstEndingSegmentedRoute(fixture({ firstEnding: true,
    popupKeyContract: true, endingScene155: true, nativeBirthLatch: true }).bridge);
  assert.equal(result.status, 'EARNED_FIRST_ENDING_SEGMENTED_LANE_ROUTE_OBSERVED', JSON.stringify(result.failure));
  const row = result.ending_steps[51];
  assert.deepEqual(row.segments.map(leg => leg.input_end - leg.input_start + 1), caps);
  assert.equal(row.budget.input_pairs_per_leg, 192); assert.equal(row.budget.pulses_per_leg, 512);
  assert.equal(row.input_end - row.input_start + 1, 424);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_input_pairs, 192); assert.equal(NORMAL_EARNED_ID0_LIMITS.step_pulses, 512);
});

test('previous ending checkpoint permits exactly birth/fill before retirement, never a third-input revisit', () => {
  const text = readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-route.mjs', import.meta.url), 'utf8');
  const begin = text.indexOf('function atEndingSegment('), end = text.indexOf('function checkSecondCycleChoice(', begin);
  assert.ok(begin >= 0 && end > begin);
  const need = (condition, code) => { if (!condition) throw Object.assign(new Error(code), { code }); };
  const probe = new Function('NORMAL_FIRST_ENDING_SCENE_SEGMENTS', 'same', 'need', 'observationFact', 'bound',
    'return (' + text.slice(begin, end).trim() + ');')(NORMAL_FIRST_ENDING_SCENE_SEGMENTS,
      (a, b) => JSON.stringify(a) === JSON.stringify(b), need, clone, { input: 100 });
  const previous = NORMAL_FIRST_ENDING_SCENE_SEGMENTS[0], next = NORMAL_FIRST_ENDING_SCENE_SEGMENTS[1];
  const row = inputs => ({ input_pairs: 100 + inputs, snapshot: {
    mapId: previous.mapId, funcId: previous.funcId, pc: previous.pc, wait: 'dialogue' } });
  assert.equal(probe(row(1), next), false); assert.equal(probe(row(2), next), false);
  assert.throws(() => probe(row(3), next), error => error.code === 'ENDING_SEGMENT_REVISITED_CHECKPOINT');
  assert.throws(() => probe(row(0), NORMAL_FIRST_ENDING_SCENE_SEGMENTS[2]),
    error => error.code === 'ENDING_SEGMENT_REVISITED_CHECKPOINT');
});

test('ending mini plans copy the finite original cycles without importing game owners', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(id => {
    const plan = normalEarnedFirstEndingMiniPlan(id);
    return [id, plan.length, plan.reduce((v, op) => v + op.frames, 0)];
  }), [[1, 11, 127], [2, 25, 25], [3, 421, 421], [4, 10, 10], [5, 15, 15]]);
  assert.equal(normalEarnedFirstEndingMiniPlan(3).at(-1).key, -16, 'Slate explicitly cancels, never claims a win');
  assert.throws(() => normalEarnedFirstEndingMiniPlan(6), /UNDECLARED_FIRST_ENDING_MINI/);
});

test('synthetic first-ending continuation uses the same prefix and finite52 rows', async () => {
  const f = fixture({ firstEnding: true }), result = await runNormalEarnedFirstEndingRoute(f.bridge);
  assert.equal(result.status, 'EARNED_FIRST_ENDING_ROUTE_OBSERVED', JSON.stringify(result.failure));
  assert.equal(result.summary.oracle_rows_observed, 102); assert.equal(result.summary.mini_inputs_observed, 103);
  assert.equal(result.summary.ending_oracle_rows_observed, 52); assert.equal(result.summary.ending_mini_inputs_observed, 482);
  assert.equal(result.prefix_final.snapshot.mapId, 19); assert.equal(result.final.snapshot.mapId, 109);
  assert.equal(result.prefix_final.session_id, result.final.session_id); assert.equal(result.steps.length, 102);
  assert.equal(result.ending_steps.length, 52); assert.equal(result.mini.length, 103);
  assert.ok(result.inputs.every(v => v.after.pulse - v.before.pulse === v.stimulus.hold_pulses));
  assert.deepEqual(result.ending_mini.map(v => [v.id, v.inputs.length, v.held_pulses]),
    [[1, 11, 127], [2, 25, 25], [3, 421, 421], [4, 10, 10], [5, 15, 15]]);
  assert.equal(result.ending_mini[2].outcome_contract, 'CANCEL_RETURN_NOT_SUCCESS');
  const reset = result.inputs.find(v => v.phase === 'ending-step-135');
  assert.deepEqual(reset.stimulus, { key: '1', code: 'Digit1', hold_pulses: 1 });
  assert.deepEqual(reset.after.snapshot.useData, [-1, -1, -1]);
  // Approved ROP1-B129 (S11-02): the port clears on the mini-3 return, so the
  // mandatory oracles take [-1,-1,-1] while the retained native tuples stay
  // recorded only as approved-deviation evidence (actual matches metadata).
  assert.deepEqual(result.typed_input_limitations.filter(v => v.input_contract).map(v => [v.n, v.boundary, v.independent_native_oracle]),
    [[134, 'after', [43, 1, 0]], [135, 'before', [43, 1, 0]], [135, 'after', [43, 1, -1]],
      [136, 'before', [43, 1, -1]], [136, 'after', [43, 1, -1]], [137, 'before', [43, 1, -1]]]);
  assert.ok(result.typed_input_limitations.filter(v => v.input_contract).every(v =>
    v.status === 'APPROVED_B129_DEVIATION_OBSERVED' && JSON.stringify(v.metadata_oracle) === '[-1,-1,-1]'
    && JSON.stringify(v.actual) === '[-1,-1,-1]'));
  assert.equal(result.typed_input_limitations.at(-1).n, 150);
  assert.equal(result.full_pack_parity, 'NOT_PROVEN');
});

test('first-ending typed input and popup disagreement fail closed without retry', async () => {
  // Approved ROP1-B129 (S11-02): the superseded native tuple [43,1,-1] after
  // the row 135 Digit1 is rejected; the corrected [-1,-1,-1] passes above.
  const reset = await runNormalEarnedFirstEndingRoute(fixture({ firstEnding: true, actorResetStaleTuple: true }).bridge);
  assert.equal(reset.status, 'INCOMPLETE'); assert.equal(reset.failure.phase, 'ending-step-135');
  assert.equal(reset.failure.code, 'ENDING_POSTCONDITION_MISMATCH');
  const f = fixture({ firstEnding: true, missingMiniSuccess: true }), mini = await runNormalEarnedFirstEndingRoute(f.bridge);
  assert.equal(mini.status, 'INCOMPLETE'); assert.equal(mini.failure.code, 'END_MINI_EXPECTED_EXIT_POPUP_MISSING');
  assert.equal(mini.ending_mini[0].inputs.length, 10, 'No invented result ACK or loop-to-success');
  const terminal = await runNormalEarnedFirstEndingRoute(fixture({ firstEnding: true, noTerminalObserver: true }).bridge);
  assert.equal(terminal.status, 'INCOMPLETE'); assert.equal(terminal.failure.code, 'MISSING_OR_FAILED_FIRST_ENDING_OBSERVER');
  assert.equal(terminal.summary.ending_oracle_rows_observed, 52); assert.equal(terminal.final, null);
});

test('separate explicit popup confirm lane retains native provenance and every gameplay stimulus', async () => {
  const strict = await runNormalEarnedFirstEndingRoute(fixture({ firstEnding: true }).bridge);
  const lane = await runNormalEarnedFirstEndingConfirmRoute(fixture({ firstEnding: true,
    popupKeyContract: true, requireExplicitConfirmLane: true }).bridge);
  assert.equal(lane.status, 'EARNED_FIRST_ENDING_CONFIRM_LANE_ROUTE_OBSERVED', JSON.stringify(lane.failure));
  assert.equal(lane.summary.oracle_rows_observed, 102); assert.equal(lane.summary.ending_oracle_rows_observed, 52);
  assert.equal(lane.summary.mini_inputs_observed, 103); assert.equal(lane.summary.ending_mini_inputs_observed, 482);
  assert.equal(lane.summary.popup_ack_mappings_attempted, 9); assert.equal(lane.summary.popup_ack_mappings_observed, 9);
  assert.equal(lane.summary.popup_ack_instruction_inputs, 5); assert.equal(lane.summary.popup_ack_success_inputs, 4);
  assert.equal(lane.summary.native_key_parity, 'NOT_PROVEN_EXPLICIT_WEB_CONFIRM_INPUT_LANE');
  assert.deepEqual(lane.mini, strict.mini, 'All lanes share the source-qualified103-input ID0 prefix');
  for (let miniIndex = 0; miniIndex < lane.ending_mini.length; miniIndex++) {
    const mini = lane.ending_mini[miniIndex], original = strict.ending_mini[miniIndex];
    assert.equal(mini.held_pulses, original.held_pulses);
    for (const v of mini.inputs) {
      const strictInput = strict.inputs.find(x => x.phase === 'ending-step-' + mini.n
        && x.label.endsWith('-mini-' + mini.id + '-literal-' + v.index));
      assert.deepEqual(v.native_stimulus, original.inputs[v.index].native_stimulus);
      if (v.expected_popup !== null) {
        assert.deepEqual(v.native_stimulus, { key: 53, frames: 1 });
        assert.equal(v.before.mini.snapshot.popup, v.expected_popup);
        assert.deepEqual(v.actual_stimulus, { key: 'Enter', code: 'Enter', hold_pulses: 1 });
      } else assert.deepEqual(v.actual_stimulus, strictInput.stimulus, 'Active gameplay/cancel is untouched');
    }
  }
  assert.equal(lane.ending_mini[2].inputs.at(-1).actual_stimulus.code, 'Escape');
  assert.equal(lane.ending_mini[2].outcome_contract, 'CANCEL_RETURN_NOT_SUCCESS');
  assert.ok(lane.popup_ack_mappings.every(v => v.status === 'SOURCE_QUALIFIED_WEB_CONFIRM_INPUT_LANE_NOT_NATIVE_KEY_PARITY'
    && v.before && v.after && v.native_reference.sha256 === lane.native_input_reference.sha256));
  assert.equal(lane.full_pack_parity, 'NOT_PROVEN'); assert.equal(strict.popup_ack_mappings, undefined);
});

test('strict popup mismatch and unexpected confirm-lane popup remain finite failures', async () => {
  const strict = await runNormalEarnedFirstEndingRoute(fixture({ firstEnding: true, popupKeyContract: true }).bridge);
  assert.equal(strict.status, 'INCOMPLETE'); assert.equal(strict.failure.code, 'END_MINI_INPUT_OWNER_OR_POPUP_MISMATCH');
  assert.equal(strict.ending_mini[0].inputs.length, 1); assert.equal(strict.ending_mini[0].inputs[0].after.mini.snapshot.popup, 0);
  assert.equal(strict.inputs.at(-1).stimulus.code, 'Digit5'); assert.equal(strict.popup_ack_mappings, undefined);
  const lane = await runNormalEarnedFirstEndingConfirmRoute(fixture({ firstEnding: true,
    popupKeyContract: true, wrongSuccessPopup: true }).bridge);
  assert.equal(lane.status, 'INCOMPLETE'); assert.equal(lane.failure.code, 'END_MINI_INPUT_OWNER_OR_POPUP_MISMATCH');
  assert.equal(lane.ending_mini[0].inputs.length, 10, 'Failure popup is not adapted into a success ACK');
  assert.equal(lane.popup_ack_mappings.length, 1, 'Only the single instruction ACK was attempted; no fallback');
});

test('fixed cursor inspect lane records original49 once with no compensation under Approved ROP1-B129', async () => {
  // With the cleared tuple the row 135 Digit1 already yields the native
  // inspect type 0, so the lane sends the single original49 input and records
  // no compensation. The native retained tuple stays in the oracle evidence.
  const strict = await runNormalEarnedFirstEndingRoute(fixture({ firstEnding: true }).bridge);
  const confirm = await runNormalEarnedFirstEndingConfirmRoute(fixture({ firstEnding: true,
    popupKeyContract: true }).bridge);
  assert.equal(strict.status, 'EARNED_FIRST_ENDING_ROUTE_OBSERVED');
  assert.equal(confirm.status, 'EARNED_FIRST_ENDING_CONFIRM_LANE_ROUTE_OBSERVED');
  for (const result of [strict, confirm]) {
    assert.equal(result.inputs.filter(v => v.phase === 'ending-step-135').length, 1);
    assert.equal(result.ending_steps[31].after.snapshot.cursor.type, 0);
    assert.deepEqual(result.ending_steps[31].after.snapshot.useData, [-1, -1, -1]);
    assert.equal(result.cursor_inspect_mappings, undefined);
  }
  const lane = await runNormalEarnedFirstEndingInspectRoute(fixture({ firstEnding: true,
    popupKeyContract: true }).bridge);
  assert.equal(lane.status, 'EARNED_FIRST_ENDING_INSPECT_LANE_ROUTE_OBSERVED', JSON.stringify(lane.failure));
  assert.equal(lane.summary.oracle_rows_observed, 102); assert.equal(lane.summary.ending_oracle_rows_observed, 52);
  assert.equal(lane.summary.mini_inputs_observed, 103); assert.equal(lane.summary.ending_mini_inputs_observed, 482);
  assert.equal(lane.summary.cursor_inspect_original_input_pairs, 1);
  assert.equal(lane.summary.cursor_inspect_actual_input_pairs, 1);
  assert.equal(lane.summary.cursor_inspect_compensation_input_pairs, 0);
  const inputs = lane.inputs.filter(v => v.phase === 'ending-step-135'), mapping = lane.cursor_inspect_mappings[0];
  assert.equal(inputs.length, 1); assert.ok(inputs.every(v => v.stimulus.code === 'Digit1' && v.stimulus.hold_pulses === 1));
  assert.ok(inputs[0].label.endsWith('native49-actor-reset'));
  assert.deepEqual([mapping.first_before.snapshot.cursor.type, mapping.first_after.snapshot.cursor.type], [0, 0]);
  assert.deepEqual(mapping.first_before.snapshot.useData, [-1, -1, -1]);
  assert.deepEqual(mapping.first_after.snapshot.useData, [-1, -1, -1]);
  assert.equal(mapping.compensation_before, null); assert.equal(mapping.compensation_after, null);
  assert.equal(mapping.original_input_pairs, 1); assert.equal(mapping.actual_input_pairs, 1);
  assert.equal(mapping.first_before.session_id, mapping.first_after.session_id);
  assert.equal(mapping.status, 'APPROVED_B129_ORIGINAL49_NATIVE_INSPECT_TYPE0_NO_COMPENSATION');
  assert.equal(lane.full_pack_parity, 'NOT_PROVEN');
});

test('cursor inspect lane rejects unexpected before and first-result cursor without fallback', async () => {
  for (const [option, type, code, count] of [
    ['cursorLaneBeforeType', 2, 'CURSOR_INSPECT_LANE_PRECONDITION_MISMATCH', 0],
    ['cursorLaneFirstType', 1, 'CURSOR_INSPECT_LANE_NATIVE_FIRST_RESULT_MISMATCH', 1],
  ]) {
    const lane = await runNormalEarnedFirstEndingInspectRoute(fixture({ firstEnding: true,
      popupKeyContract: true, [option]: type }).bridge);
    assert.equal(lane.status, 'INCOMPLETE'); assert.equal(lane.failure.code, code, JSON.stringify(lane.failure));
    assert.equal(lane.inputs.filter(v => v.phase === 'ending-step-135').length, count);
    assert.equal(lane.summary.ending_oracle_rows_observed, 31);
  }
});

test('source-fixed155 segmentation preserves the old lane failure and uses exactly five ordered finite legs', async () => {
  const opts = { firstEnding: true, popupKeyContract: true, endingScene155: true };
  const old = await runNormalEarnedFirstEndingInspectRoute(fixture(opts).bridge);
  assert.equal(old.status, 'INCOMPLETE'); assert.equal(old.failure.phase, 'ending-step-155');
  assert.equal(old.failure.code, 'STEP_INPUT_BUDGET_EXCEEDED');
  assert.equal(old.inputs.filter(i => i.phase === 'ending-step-155').length, 192);
  assert.equal(old.ending_scene_segments, undefined);
  const result = await runNormalEarnedFirstEndingSegmentedRoute(fixture(opts).bridge);
  assert.equal(result.status, 'EARNED_FIRST_ENDING_SEGMENTED_LANE_ROUTE_OBSERVED', JSON.stringify(result.failure));
  assert.equal(result.summary.ending_oracle_rows_observed, 52);
  const row = result.ending_steps[51], legs = row.segments;
  assert.deepEqual(legs.map(l => [l.ordinal, l.status, l.input_end - l.input_start + 1]),
    [[1,'OBSERVED_ONCE',73],[2,'OBSERVED_ONCE',82],[3,'OBSERVED_ONCE',36],[4,'OBSERVED_ONCE',50],[5,'OBSERVED_ONCE',42]]);
  assert.equal(row.input_end - row.input_start + 1, 283);
  assert.equal(row.pulses, 283, 'Whole155 counters do not reset to the final leg');
  assert.equal(row.budget.input_pairs_per_leg, 192); assert.equal(row.budget.pulses_per_leg, 512);
  for (let i = 0; i < legs.length; i++) {
    const l = legs[i]; assert.equal(l.before.session_id, l.after.session_id);
    assert.ok(l.input_end - l.input_start + 1 <= 192 && l.pulse_end - l.pulse_start <= 512);
    if (i) { assert.equal(l.input_start, legs[i-1].input_end + 1); assert.equal(l.pulse_start, legs[i-1].pulse_end); }
  }
  assert.equal(result.ending_scene_segments.checkpoints.length, 5);
  assert.equal(result.ending_scene_segments.credit, 'FINITE_WEB_DIAGNOSTIC_BOUND_NOT_NATIVE_TIMING_OR_PARITY_PROOF');
  assert.equal(result.full_pack_parity, 'NOT_PROVEN'); assert.equal(result.inputs.length, result.summary.input_pairs);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_input_pairs, 192); assert.equal(NORMAL_EARNED_ID0_LIMITS.step_pulses, 512);
});

test('fixed155 segments reject changed branch, consumed birth and omitted checkpoint without fallback', async () => {
  for (const [option, code, observed] of [
    ['wrongEndingBranch','ENDING_SEGMENT_SOURCE_PRECONDITION_MISMATCH',0],
    ['wrongEndingBirth','ENDING_SEGMENT_BIRTH_DIALOGUE_MISMATCH',0],
    ['endingPrematureIdle','ENDING_SEGMENT_PREMATURE_IDLE',0],
    ['skipEndingCheckpoint','ENDING_SEGMENT_ORDER_MISMATCH',1],
  ]) {
    const result = await runNormalEarnedFirstEndingSegmentedRoute(fixture({ firstEnding:true,
      popupKeyContract:true,endingScene155:true,[option]:true }).bridge);
    assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.failure.code, code, JSON.stringify(result.failure));
    assert.equal(result.ending_steps[51].segments?.filter(l => l.status === 'OBSERVED_ONCE').length ?? 0, observed);
    assert.equal(result.final, null);
  }
});

test('segmented155 admits exactly one source-defined owner publication pulse, never polls a missing owner repeatedly', async () => {
  const options={firstEnding:true,popupKeyContract:true,endingScene155:true,deferredTerminal:true};
  const result=await runNormalEarnedFirstEndingSegmentedRoute(fixture(options).bridge);
  assert.equal(result.status,'EARNED_FIRST_ENDING_SEGMENTED_LANE_ROUTE_OBSERVED',JSON.stringify(result.failure));
  const entry=result.ending_scene_segments.owner_mount_pulse;
  assert.equal(entry.before.terminal_gameover,null);assert.equal(entry.after.terminal_gameover.ready,true);
  assert.equal(entry.after.pulse-entry.before.pulse,1);assert.equal(entry.after.input_pairs,entry.before.input_pairs);
  assert.equal(entry.before.session_id,entry.after.session_id);
  const missing=await runNormalEarnedFirstEndingSegmentedRoute(fixture({...options,neverPublishTerminal:true}).bridge);
  assert.equal(missing.status,'INCOMPLETE');assert.equal(missing.failure.code,'FIRST_ENDING_OWNER_NOT_PUBLISHED_AFTER_MOUNT_PULSE');
  assert.equal(missing.ending_scene_segments.owner_mount_pulse.after.pulse-missing.ending_scene_segments.owner_mount_pulse.before.pulse,1);
  assert.equal(missing.ending_steps[51].segments.filter(s=>s.status==='OBSERVED_ONCE').length,4);
});
