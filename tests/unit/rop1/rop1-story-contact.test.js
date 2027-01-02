// QA-07/QA-09 regression: guarded chapter digest + real Pack 1 story contact.
// Route plans are stimuli only; dispatch follows live native cursor contact
// at the authored (floored) coordinates, misses dispatch nothing, and a
// positive contact that disagrees with the guided event fails closed.
import '../../../src/packs/rop1/domain/patches/index.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import test, { before } from 'node:test';
import {
  CHAPTER_INPUT_SHA256, EARLY_ROOMS_INPUT_SHA256, FIRST_ROOM_INPUT_SHA256, OPENING_INPUT_SHA256,
  chapterApproachActions, earlyRoomsActions, firstRoomActions, openingActions, replayWebStory,
} from '../../../tools/rop-audit/rop1-native-story-review.mjs';
import { readVmCorpus } from '../../../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import {
  ENDING_INPUT_SHA256, cycleMiniPlan, firstEndingActions, loadCycleModules, replayCycleMini,
} from '../../../tools/rop-audit/rop1-native-cycle-review.mjs';
import { createPatchPolicy, setActivePatchPolicy } from '../../../src/packs/rop1/domain/patches/policy.js';
import { applyStoryAction, drainStory, routeTuple } from '../../../tools/rop-audit/rop1-story-route-review.mjs';
import { storyContactAt } from '../../../tools/rop-audit/rop1-story-cursor.mjs';
import { FIRST_CHAPTER_ROUTE } from '../../headless/first-chapter-data.mjs';
import { ENDING1_ROUTE } from '../../headless/fresh-ending1-data.mjs';

const root = resolve(import.meta.dirname, '../../..');
const plain = v => JSON.parse(JSON.stringify(v));
const payloadHash = route => createHash('sha256')
  .update(JSON.stringify(route.map(({ n, mapId, action, world, inv }) => ({ n, mapId, action, world, inv })))).digest('hex');
let m, corpus;
before(async () => { m = await loadCycleModules(root); corpus = readVmCorpus(root, m); });
const fresh = (opts = {}) => {
  const s = new m.core.GameSession({ ...m.originalContext, clearCount: 0, ...opts });
  s.startNewGame(); drainStory(s); return s;
};
const replay = (s, steps) => {
  const actions = [];
  for (const step of steps) { actions.push(applyStoryAction(m, s, step)); drainStory(s); }
  return actions;
};

test('QA-07: chapter and ending1 pins match the audited normalized payloads', () => {
  // Audited values (course evidence + fresh LF/semantic normalization), not
  // recomputed expectations: a drifted plan or a re-pinned guard fails here.
  assert.equal(CHAPTER_INPUT_SHA256, 'd3f7b10135ef051c5596f67d2f31d8980dc37b30519330dffd453665ec6dc03f');
  assert.equal(payloadHash(FIRST_CHAPTER_ROUTE.slice(0, 101)), CHAPTER_INPUT_SHA256);
  assert.equal(ENDING_INPUT_SHA256, '702422db6cfb1dfce010e87f8bf4a11e8f69b7145891f232ba51358ce2dcfd12');
  assert.equal(payloadHash(ENDING1_ROUTE), ENDING_INPUT_SHA256);
});

test('QA-07: reviewed 2/7/20-step prefix pins match audited normalized payloads', () => {
  assert.equal(OPENING_INPUT_SHA256, '02e6703e9dc7d32575d8d04db13776ac9286bf24e74971efe00d3fccdf52fd1f');
  assert.equal(FIRST_ROOM_INPUT_SHA256, '5d6e87093cf0a8b046fcd5085e348d5960a7b5e3b88ef285f08f5e9b769f99f6');
  assert.equal(EARLY_ROOMS_INPUT_SHA256, 'eb4e8de2fb6e40eacfcdb7a271a32c77dbecc0e4f1e8c346f3fe960baf7e9a67');
  assert.equal(payloadHash(FIRST_CHAPTER_ROUTE.slice(0, 2)), OPENING_INPUT_SHA256);
  assert.equal(payloadHash(FIRST_CHAPTER_ROUTE.slice(0, 7)), FIRST_ROOM_INPUT_SHA256);
  assert.equal(payloadHash(FIRST_CHAPTER_ROUTE.slice(0, 20)), EARLY_ROOMS_INPUT_SHA256);
});

test('QA-07: reviewed opening/first-room/early-rooms prefixes derive and replay', () => {
  const opening = plain(FIRST_CHAPTER_ROUTE.slice(0, 2));
  const openJob = { start_map: 105, max_frames: 1500, step_ms: 55, confirm_every: 1, actions: openingActions(opening) };
  assert.deepEqual(openJob.actions, [{ id: '1', world: [95, 127] }, { id: '2', world: [179, 150] }]);
  const first = plain(FIRST_CHAPTER_ROUTE.slice(0, 7));
  assert.deepEqual(firstRoomActions(first)[4], { id: '5', keys: [-16, 53, 53, 56, 54, 53, 53] });
  const early = plain(FIRST_CHAPTER_ROUTE.slice(0, 20));
  assert.deepEqual(earlyRoomsActions(early)[16], { id: '17', world: [164, 142] });
  for (const [prefix, job] of [[opening, openJob],
    [first, { ...openJob, actions: firstRoomActions(first) }],
    [early, { ...openJob, actions: earlyRoomsActions(early) }]]) {
    assert.equal(replayWebStory(m, corpus, job, prefix).phases.length, prefix.length + 1);
  }
});

test('QA-07: source coordinate/input tamper fails each reviewed prefix guard', () => {
  const opening = plain(FIRST_CHAPTER_ROUTE.slice(0, 2)); opening[1].world.x += 1;
  assert.throws(() => openingActions(opening), /Unreviewed opening input plan/);
  assert.throws(() => replayWebStory(m, corpus, { start_map: 105, actions: [] }, opening), /Unreviewed opening input plan/);
  const first = plain(FIRST_CHAPTER_ROUTE.slice(0, 7)); first[2].world.y += 1;
  assert.throws(() => firstRoomActions(first), /Unreviewed first-room input plan/);
  assert.throws(() => replayWebStory(m, corpus, { start_map: 105, actions: [] }, first), /Unreviewed first-room input plan/);
  const early = plain(FIRST_CHAPTER_ROUTE.slice(0, 20)); early[8].world.x += 1;
  assert.throws(() => earlyRoomsActions(early), /Unreviewed early-room input plan/);
  assert.throws(() => replayWebStory(m, corpus, { start_map: 105, actions: [] }, early), /Unreviewed early-room input plan/);
  const inventory = plain(FIRST_CHAPTER_ROUTE.slice(0, 20)); inventory[18].inv = [999];
  assert.throws(() => earlyRoomsActions(inventory), /Unreviewed early-room input plan/);
});

test('QA-07: changed derived keys/actions without source change are rejected', () => {
  const base = { start_map: 105, max_frames: 1500, step_ms: 55, confirm_every: 1 };
  const opening = plain(FIRST_CHAPTER_ROUTE.slice(0, 2));
  const openJob = { ...base, actions: openingActions(opening) };
  openJob.actions[1].world = [96, 128];
  assert.throws(() => replayWebStory(m, corpus, openJob, opening), /Expected values/);
  const first = plain(FIRST_CHAPTER_ROUTE.slice(0, 7));
  const firstJob = { ...base, actions: firstRoomActions(first) };
  firstJob.actions[4].keys[4] = 56;
  assert.throws(() => replayWebStory(m, corpus, firstJob, first), /Expected values/);
  const early = plain(FIRST_CHAPTER_ROUTE.slice(0, 20));
  const earlyJob = { ...base, actions: earlyRoomsActions(early) };
  earlyJob.actions[10].keys[1] = 54;
  assert.throws(() => replayWebStory(m, corpus, earlyJob, early), /Expected values/);
});

test('QA-07: no-prefix start_map=105 is rejected; map-0 coordinate utility stays direct', () => {
  const base = { max_frames: 1500, step_ms: 55, confirm_every: 1 };
  const opening = plain(FIRST_CHAPTER_ROUTE.slice(0, 2));
  const openJob = { ...base, start_map: 105, actions: openingActions(opening) };
  assert.throws(() => replayWebStory(m, corpus, openJob), /reviewed input prefix is required/);
  assert.throws(() => replayWebStory(m, corpus, { ...base, start_map: 105, actions: [] }), /reviewed input prefix is required/);
  assert.throws(() => replayWebStory(m, corpus, { ...base, start_map: 0, actions: [{ id: '1', keys: [53] }] }),
    /semantic input plan/);
  assert.throws(() => replayWebStory(m, corpus, { ...base, start_map: 105, actions: [{ id: '1', keys: [53] }] }),
    /semantic input plan/);
  const empty = replayWebStory(m, corpus, { ...base, start_map: 0, max_frames: 500, actions: [] });
  assert.equal(empty.phases.length, 1);
  assert.equal(empty.phases[0].id, 'opening');
  const direct = replayWebStory(m, corpus, {
    ...base, start_map: 0, actions: [{ id: '1', world: [95, 127] }, { id: '2', world: [30, 30] }],
  });
  assert.equal(direct.phases.length, 3);
  assert.deepEqual(direct.phases[1].hit, { kind: 'door', eventId: 2, index: 0 });
  assert.equal(direct.phases[2].hit, null);
  assert.equal(direct.phases[2].instruction_end, direct.phases[2].instruction_start);
});

test('QA-07: tampered chapter/ending inputs are still rejected by the guards', () => {
  const chapter = plain(FIRST_CHAPTER_ROUTE.slice(0, 101));
  chapter[34].world = { x: 999.9, y: 146.3 }; // step 35 coordinate drift
  assert.throws(() => chapterApproachActions(chapter, m.originalContext), /Unreviewed chapter input plan/);
  const chapter2 = plain(FIRST_CHAPTER_ROUTE.slice(0, 101));
  chapter2[43].action = { use: 18, inspect: 99 }; // step 44 semantic drift
  assert.throws(() => chapterApproachActions(chapter2, m.originalContext), /Unreviewed chapter input plan/);
  const ending = plain(ENDING1_ROUTE);
  ending[0].inv = [999];
  assert.throws(() => firstEndingActions(ending, m.originalContext));
  // Untampered plans still derive native inputs (step 35 at its authored floor).
  const actions = chapterApproachActions(plain(FIRST_CHAPTER_ROUTE.slice(0, 101)), m.originalContext);
  assert.equal(actions.length, 101);
  assert.deepEqual(actions[34].world, [118, 146]);
});

test('QA-09: first-room authored coordinates dispatch through live contact (patched)', () => {
  const s = fresh();
  const actions = replay(s, FIRST_CHAPTER_ROUTE.slice(0, 6));
  assert.deepEqual(actions[0].hit, { kind: 'door', eventId: 2, index: 0 });
  assert.equal(actions[0].dispatched, true);
  // Step 6: item 0 transferred at step 5; the fractional authored point floors
  // to the integer cursor coordinate whose live contact is still door 2.
  assert.deepEqual(actions[5].hit, { kind: 'door', eventId: 2, index: 0 });
  assert.equal(s.mapId, 0);
  assert.deepEqual(s.game.itemSlots, [], 'transferred item 0 was consumed at the door');
});

for (const mode of ['patched', 'strict-original']) {
  test(`QA-09: step 35 authored coordinate selects sprite 9 in ${mode} mode`, () => {
    const s = fresh(mode === 'patched' ? {} : { patchMode: mode });
    assert.equal(s.effectivePatchPolicy().mode, mode);
    replay(s, FIRST_CHAPTER_ROUTE.slice(0, 34));
    assert.equal(s.mapId, 4);
    assert.deepEqual(storyContactAt(s, FIRST_CHAPTER_ROUTE[34].world).hit,
      { kind: 'sprite', eventId: 9, index: 6 });
    const action = applyStoryAction(m, s, FIRST_CHAPTER_ROUTE[34]);
    drainStory(s);
    assert.equal(action.hit.eventId, 9);
    assert.deepEqual(s.game.itemSlots, [12], 'item 16 consumed on sprite 9 at the authored point');
  });
}

test('QA-09: fabricated guided hotspot fails closed with no dispatch', () => {
  const s = fresh();
  const beforeTuple = routeTuple(s);
  assert.throws(() => applyStoryAction(m, s,
    { n: 999, mapId: 0, world: { x: 95.1, y: 127.2 }, action: { inspect: 999 } }), /Non-live hotspot/);
  assert.deepEqual(routeTuple(s), beforeTuple);
  assert.equal(s.busy, false);
});

test('QA-09: a miss cannot carry a use requirement', () => {
  const s = fresh();
  assert.throws(() => applyStoryAction(m, s,
    { n: 998, mapId: 0, world: { x: 30, y: 30 }, action: { inspect: 2, use: 0 } }), /use requires a live contact/);
});

function numberSession(mode) {
  const s = fresh(mode === 'patched' ? {} : { patchMode: mode });
  assert.equal(s.effectivePatchPolicy().mode, mode);
  // Entry bits for the map-24 number branch (cf. the B207 unit tests); this is
  // a contact-level fixture, not a route replay claim.
  m.state.setSwitchEvent(s.game, 113, 1);
  m.state.setSwitchEvent(s.game, 114, 1);
  s.enterMap(24); drainStory(s);
  assert.equal(s.mapId, 24);
  return s;
}
const NUMBER_STEP = { n: 150, mapId: 24, world: { x: 120.5, y: 96.5 }, action: { inspect: 10, point: { x: 120.5, y: 96.5 } } };

test('QA-09/B207: map 24 number hits the patched zone but misses under strict-original', () => {
  const patched = numberSession('patched');
  assert.equal(patched.game.spriteMotions['7'], 1, 'need the mirrored motion-1 sprite');
  assert.ok(patched.game.zones.some(z => z.eventId === 10), 'B207 zone exists only when patched');
  const hitAction = applyStoryAction(m, patched, NUMBER_STEP);
  assert.deepEqual(hitAction.hit, { kind: 'zone', eventId: 10, index: 0 });
  assert.equal(hitAction.dispatched, true);
  assert.ok(patched.funcQueue.some(entry => entry.id === 28), 'function 28 queued under patched');
  drainStory(patched);

  const strict = numberSession('strict-original');
  assert.equal(strict.game.spriteMotions['7'], 1);
  assert.equal(strict.game.zones.some(z => z.eventId === 10), false, 'no B207 zone under strict-original');
  const missAction = applyStoryAction(m, strict, NUMBER_STEP);
  assert.equal(strict.funcQueue.length, 0, 'signed -20x-13 sprite queues nothing under strict-original');
  drainStory(strict);
  assert.deepEqual(missAction, { hit: null, dispatched: false });
  assert.equal(strict.mapId, 24);
  assert.equal(strict.busy, false);
});

function dryerReplay(mode) {
  setActivePatchPolicy(createPatchPolicy({ mode }));
  try { return replayCycleMini(m, 1, cycleMiniPlan(1)); }
  finally { setActivePatchPolicy(createPatchPolicy({ mode: 'patched' })); }
}

test('QA-09 dryer strict: post-render entry and every still-live OK release stamp cooldown (B42 off)', () => {
  const r = dryerReplay('strict-original');
  // Guest boundary: Initialize in Process, Render, then first KeyPressed.
  assert.deepEqual(r.entry.stages, [-1, -1, -1, -1, -1, -1]);
  assert.deepEqual(r.entry.delay, [0, 0, 0, 0, 0, 0]);
  assert.equal(r.entry.popup, 0);
  // First live release (instruction dismiss, no hold): strict B42 stamps cell 0.
  assert.equal(r.steps[0].after.popup, -1);
  assert.equal(r.steps[0].after.delay[0], 3000);
  assert.equal(r.steps[1].before.delay[0], 3000);
  assert.equal(r.steps[1].ticks[0].delay[0], 3000, 'first tick after the release keeps the stamp');
  // Genuine mid-session hot release on cell 1 (1650ms hold reaches stage 2).
  assert.ok(r.steps[3].after.heat[1] > 0);
  assert.equal(r.steps[3].after.delay[1], 10000);
  // Last live release: success popup has opened on cell 5, session still live.
  assert.equal(r.steps[9].after.popup, 2);
  assert.equal(r.steps[9].after.stages[5], 2);
  assert.equal(r.steps[9].after.delay[5], 10000);
  assert.equal(r.steps[10].before.delay[5], 10000);
  // Final confirm exits; no release is (or may be) delivered after exit.
  assert.deepEqual(r.steps[10].after, { alive: false });
  assert.equal(r.result.outcome, 'success');
  assert.equal(r.elapsed_ms, 127 * 55, 'entry render/release delivery adds no clock ticks');
});

test('QA-09 dryer patched: B42 no-hold releases do not stamp, live holds still do', () => {
  const r = dryerReplay('patched');
  assert.deepEqual(r.entry.stages, [-1, -1, -1, -1, -1, -1]);
  assert.deepEqual(r.steps[0].after.delay, [0, 0, 0, 0, 0, 0],
    'patched B42: instruction-dismiss release with no hold stamps nothing');
  assert.ok(r.steps[1].after.heat[0] > 0);
  assert.equal(r.steps[1].after.delay[0], 10000, 'patched B42: live-hold release still stamps (stage-2 hot delay)');
  assert.equal(r.steps[9].after.popup, 2);
  assert.equal(r.steps[9].after.stages[5], 2);
  assert.equal(r.steps[9].after.delay[5], 0,
    'patched B42: success-popup release after openPopup cleared the hold stamps nothing (legitimate diff)');
  assert.deepEqual(r.steps[10].after, { alive: false });
  assert.equal(r.result.outcome, 'success');
  assert.equal(r.elapsed_ms, 127 * 55);
});

test('QA-09 dryer: untouched mini IDs still earn their outcomes (no ID1 release leakage)', () => {
  setActivePatchPolicy(createPatchPolicy({ mode: 'patched' }));
  try {
    const r = replayCycleMini(m, 2, cycleMiniPlan(2));
    assert.equal(r.result.outcome, 'success');
    assert.deepEqual(r.steps.at(-1).after, { alive: false });
  } finally { setActivePatchPolicy(createPatchPolicy({ mode: 'patched' })); }
});

test('QA-09: clear (native key 49) resets only the actor byte, in both modes', () => {
  for (const mode of ['patched', 'strict-original']) {
    const s = fresh(mode === 'patched' ? {} : { patchMode: mode });
    for (const item of [42, 43]) assert.equal(m.state.insertItem(s.game, item), true);
    const slot = s.game.itemSlots.indexOf(43);
    m.actions.pickUseSlot(s, slot);
    assert.deepEqual(s.game.useData, [43, slot, 0]);
    const after = applyStoryAction(m, s, { n: 135, mapId: 0, action: { clear: true } });
    assert.deepEqual(s.game.useData, [43, slot, -1], `${mode}: type/slot survive, actor byte cleared`);
    assert.deepEqual(after.useData, [43, slot, -1]);
  }
});
