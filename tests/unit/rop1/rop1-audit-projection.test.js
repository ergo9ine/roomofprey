// QA-05 behavioral regression tests for the Pack 1 audit projections.
//
// Predicates: checkpoints are processed incrementally (no retained session
// clones), foot contact is supplied as the native temporary cursor type 2
// (not the web cursor type), the original ARM `Cursor_getCursorType`
// readback must return that supplied type, and a read-byte projection
// conflict fails closed.
//
// Object collision: the model rectangle is the actual Pack 1 native
// cursor-contact rectangle (`nativeSequenceCollisionRect` as used by
// `scanNativeContactSprites`) — last present direction-1 A across the
// whole sequence with signed 8-bit sizes, and a zero extent for empty or
// B-only sequences (no sequence-0 fallback, no hit radius). The separate
// generic `hitTest`/`spriteCollisionRect` union path is not conflated
// with it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nativeSequenceCollisionRect } from '../../../src/packs/rop1/domain/cursor-geometry.js';
import { checkNativeCursorContact, mapSpriteName, NativeCursorInput, spriteCollisionRect } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { COLLISION_CALLS, collisionCases, compareCollisions } from '../../../tools/rop-audit/rop1-object-collision-cpu-audit.mjs';
import { comparePredicateResults, predicateCommands } from '../../../tools/rop-audit/rop1-predicates-cpu-audit.mjs';
import { createPredicateCaseCollector, nativeCursorContactRect, predicateReadBytes, predicateState } from '../../../tools/rop-audit/rop1-predicate-projection.mjs';

const game = (over = {}) => ({
  eventBytes: Array(27).fill(0), underBytes: [0, 0, 0], charBytes: Array(7).fill(0), questBytes: Array(14).fill(0),
  itemSlots: [29], useData: [29, 0, 5], useCursorIdx: 0, cursorType: 1, clearCount: 1, triggerType: 255, ...over,
});
const sessionLike = (g, nativeCursorInput = null) => ({ game: g, gamePack: ROP1_PACK, nativeCursorInput });
const footSession = (g = game()) => sessionLike(g, { contact: { mode: 'foot', edge: 3, doorIndex: null, hit: null } });

// --- Predicates: foot contact vs ordinary cursor ---------------------------

test('foot contact projects to native temporary type 2 while ordinary cursor keeps the web type', () => {
  for (const web of [0, 1, 2]) {
    const foot = predicateState(footSession(game({ cursorType: web })));
    assert.equal(foot.contactFoot, true);
    assert.equal(foot.originalWebCursor, web);
    assert.equal(foot.cursorType, 2, 'foot contact must supply temporary type 2');
    assert.deepEqual(predicateReadBytes(foot, 6, [2]), [2]);
    assert.deepEqual(predicateReadBytes(foot, 14, [29]), [2, 29]);
  }
  for (const contact of [null, { mode: 'examine' }, { mode: 'item' }, { mode: 'hidden' }]) {
    for (const web of [0, 1, 2]) {
      const ordinary = predicateState(sessionLike(game({ cursorType: web }), contact ? { contact } : null));
      assert.equal(ordinary.contactFoot, false);
      assert.equal(ordinary.originalWebCursor, web);
      assert.equal(ordinary.cursorType, web, 'ordinary cursor must be unchanged');
    }
  }
});

// Natural foot contact produced by the real contact checker, then read
// through the real VM condition evaluator and the audit projection.
const rectA = (x, y, width, height) => ({ present: true, x, y, width, height });
const cursorFrame = (a, b = null) => ({ directions: [{ collisionA: a, collisionB: b }] });
const cursorDefs = {
  'c/_SPR_C_0': { parsed: { sequences: [{ frames: [cursorFrame(rectA(-4, -4, 14, 14))] }] } },
  'c/_SPR_C_1': { parsed: { sequences: [{ frames: [cursorFrame(rectA(-4, -4, 14, 14))] }] } },
};
function naturalFootInput() {
  const input = new NativeCursorInput();
  const snap = {
    cursor: { x: 100, y: 100, type: 0, visible: true },
    doors: [{ x: 105, y: 105, w: 10, h: 10, state: 1, imageIndex: -1, eventId: 7 }],
    zones: [], viewport: { dims: { w: 300, h: 300 } }, edgeMap: [-1, -1, -1, -1],
  };
  const contact = checkNativeCursorContact(input, snap, {}, cursorDefs);
  assert.equal(contact.mode, 'foot');
  return input;
}

test('naturally produced foot contact matches VM conditions 6/14 and the audit projection', () => {
  const input = naturalFootInput();
  const room = {
    id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] },
  };
  const session = new GameSession({
    mapsJson: { maps: [room] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } }, gamePack: ROP1_PACK,
  });
  session.nativeCursorInput = input;
  session.game.cursorType = 1;
  session.game.useData = [29, 0, 5];
  // VM semantics with foot contact: condition 6 compares temporary type 2
  // and condition 14 is always false.
  assert.equal(session.evaluateCondition({ code: 6, operands: [2], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 6, operands: [1], offset: 0 }, 0), false);
  assert.equal(session.evaluateCondition({ code: 14, operands: [29], offset: 0 }, 0), false);
  const state = predicateState(session);
  assert.equal(state.originalWebCursor, 1);
  assert.equal(state.contactFoot, true);
  assert.equal(state.cursorType, 2);
  assert.deepEqual(predicateReadBytes(state, 6, [2]), [2]);
  assert.deepEqual(predicateReadBytes(state, 14, [29]), [2, 29]);
  // Clearing the contact restores the ordinary web cursor in the VM too.
  session.nativeCursorInput = { contact: { mode: 'examine', edge: 0, doorIndex: null, hit: null } };
  assert.equal(session.evaluateCondition({ code: 6, operands: [1], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 14, operands: [29], offset: 0 }, 0), true);
  assert.equal(predicateState(session).cursorType, 1);
});

test('original ARM cursor readback is validated against the supplied foot type', () => {
  const foot = predicateState(footSession());
  const cases = [{ id: 0, state: 0, code: 6, operands: [2], expected: true }];
  const good = {
    status: 'CALLS_RETURNED',
    observations: [{ call: 'Cursor_getCursorType', r0: 2 }, { call: 'EventMgr_onConditions', r0: 1 }],
  };
  assert.equal(comparePredicateResults(cases, [foot], good)[0].equal, true);
  // If ARM returns the web cursor (1) instead of the supplied temporary
  // type (2), the comparison must fail closed, not record a difference.
  const wrong = structuredClone(good); wrong.observations[0].r0 = 1;
  assert.throws(() => comparePredicateResults(cases, [foot], wrong), /Native supplied cursor state must match/);
  const commands = predicateCommands(cases, [foot]);
  assert.deepEqual(commands.find(c => c.call === 'Cursor_ChangeCursorType'), { call: 'Cursor_ChangeCursorType', args: [2] });
});

// --- Predicates: streaming collector, merges and projection conflicts ------

const sig = (code, operands) => JSON.stringify([code, operands]);
const predMap = (...defs) => new Map(defs.map(([code, operands]) => [sig(code, operands), { code, operands }]));

test('collector processes checkpoints incrementally without retaining sessions and skips seen keys', () => {
  const collector = createPredicateCaseCollector(predMap([6, [2]]));
  const first = footSession();
  let evaluations = 0;
  const evaluate = (p, state) => { evaluations++; return state.cursorType === p.operands[0]; };
  assert.equal(collector.add(first, 'src-a', 'checkpoint-1', evaluate), true);
  assert.equal(evaluations, 1);
  // Mutating the source session afterwards must not affect the retained
  // projected state: no session/game reference is kept.
  first.game.cursorType = 0; first.game.itemSlots.push(7); first.game.eventBytes[0] = 99;
  const { states, cases, checkpoints } = collector.result();
  assert.equal(checkpoints, 1);
  assert.equal(states[0].cursorType, 2);
  assert.equal(states[0].originalWebCursor, 1);
  assert.deepEqual(states[0].itemSlots, [29]);
  assert.equal(cases[0].expected, true);
  // A duplicate checkpoint key is not evaluated again.
  assert.equal(collector.add(footSession(), 'src-b', 'checkpoint-1', () => { evaluations++; return false; }), false);
  assert.equal(evaluations, 1);
  assert.equal(collector.result().cases[0].represented_checkpoints, 1);
});

test('collector merges identical read bytes and separates foot from ordinary cursor reads', () => {
  const collector = createPredicateCaseCollector(predMap([6, [2]], [14, [29]]));
  const evaluate = (p, state) => (p.code === 6 ? state.cursorType === 2 : state.cursorType === 1 && state.useData[0] === 29);
  assert.equal(collector.add(footSession(), 'foot', 'k-foot', evaluate), true);
  // Ordinary web cursor 2: same condition-6 read [2] and outcome, so the
  // condition-6 case merges; its condition-14 read is still [2, 29].
  assert.equal(collector.add(sessionLike(game({ cursorType: 2 })), 'web2', 'k-web2', evaluate), true);
  // Ordinary web cursor 1: condition-14 read [1, 29] differs from foot.
  assert.equal(collector.add(sessionLike(game({ cursorType: 1 })), 'web1', 'k-web1', evaluate), true);
  const { cases, checkpoints } = collector.result();
  assert.equal(checkpoints, 3);
  const byKey = new Map(cases.map(c => [`${c.code}:${c.read_bytes.join(',')}`, c]));
  assert.equal(byKey.get('6:2').represented_checkpoints, 2);
  assert.equal(byKey.get('6:2').expected, true);
  assert.equal(byKey.get('14:2,29').represented_checkpoints, 2);
  assert.equal(byKey.get('14:2,29').expected, false);
  assert.equal(byKey.get('14:1,29').represented_checkpoints, 1);
  assert.equal(byKey.get('14:1,29').expected, true);
});

test('read-byte projection conflicts fail closed', () => {
  const collector = createPredicateCaseCollector(predMap([11, [255, 255, 255]]));
  // Empty operand list reads no bytes, so both checkpoints project to the
  // same case key; disagreeing outcomes prove a missing projection input.
  assert.equal(collector.add(sessionLike(game()), 'a', 'k1', () => true), true);
  assert.throws(() => collector.add(sessionLike(game()), 'b', 'k2', () => false),
    /Read-byte projection omitted model-relevant state/);
  // A non-boolean model outcome is likewise rejected.
  const other = createPredicateCaseCollector(predMap([6, [1]]));
  assert.throws(() => other.add(sessionLike(game()), 'a', 'k1', () => 1), /boolean/);
});

// --- Object collision: native contact rectangles ---------------------------

const absent = { present: false };
const frameOf = (a, b = absent, extra = []) => ({ directions: [{ collisionA: a, collisionB: b }, ...extra] });
const sequenceOf = frames => ({ frameCount: frames.length, frames });
const defOf = (...sequences) => ({ parsed: { sequences } });
const collisionModule = (spritesByResource, mapSprites) => ({
  mapsJson: { maps: [{ id: 24, sprites: mapSprites }] },
  sprites: new Map(Object.entries(spritesByResource).map(([id, def]) => [mapSpriteName(Number(id)), def])),
  actions: { mapSpriteName, spriteCollisionRect, SPRITE_HIT_RADIUS: 12 },
});
const noSites = { sites: [] };
const nativeObs = values => ({ status: 'CALLS_RETURNED', observations: values.map((v, i) => ({ call: COLLISION_CALLS[i], r0: v >>> 0 })) });

test('signed 8-bit sizes survive: width 236/243 become model extents -20/-13, not a union or radius', () => {
  const def = defOf(sequenceOf([frameOf(rectA(10, 20, 236, 243))]));
  const m = collisionModule({ 7: def }, [{ resourceId: 7, x: 100, y: 80 }]);
  const [c] = collisionCases(m, noSites, [24]);
  assert.deepEqual(c.model, { x: 110, y: 100, w: -20, h: -13 });
  assert.deepEqual(c.model, nativeSequenceCollisionRect(def, 100, 80, 0));
  assert.equal(c.model_mode, 'native-contact-sequence');
  // The generic union path reports the unsigned frame-0 A/B extents; the
  // audit model must not be that rectangle.
  assert.deepEqual(spriteCollisionRect(def, 100, 80, 0), { x: 110, y: 100, w: 236, h: 243 });
  assert.notDeepEqual(c.model, spriteCollisionRect(def, 100, 80, 0));
  const [row] = compareCollisions([c], nativeObs([110, 100, -20, -13]));
  assert.equal(row.equal, true);
  assert.equal(row.native_zero_extent, false);
  assert.equal(row.model_empty, false, 'a signed extent is not empty');
  assert.equal(row.difference_kind, null);
});

test('last present direction-1 A across the sequence wins; B and later absent A do not replace it', () => {
  const def = defOf(
    sequenceOf([frameOf(rectA(1, 1, 10, 10))]),
    sequenceOf([
      frameOf(rectA(2, 3, 20, 21), rectA(-50, -50, 100, 100)),
      frameOf(absent),
      frameOf(rectA(4, 5, 30, 31)),
      frameOf(absent, absent, [{ collisionA: rectA(60, 60, 90, 90), collisionB: absent }]),
    ]),
  );
  const m = collisionModule({ 7: def }, [{ resourceId: 7, x: 100, y: 80 }]);
  const corpus = { sites: [{ map: 24, opcode: 30, operands: [0, 1] }] };
  const cases = collisionCases(m, corpus, [24]);
  const motion1 = cases.find(c => c.motion === 1);
  assert.deepEqual(motion1.model, { x: 104, y: 85, w: 30, h: 31 });
  assert.deepEqual(motion1.model, nativeCursorContactRect(def, 100, 80, 1));
  assert.notDeepEqual(motion1.model, spriteCollisionRect(def, 100, 80, 1));
});

test('B-only and empty sequences keep the native zero extent with no sequence-0 or radius fallback', () => {
  const bOnly = defOf(
    sequenceOf([frameOf(rectA(3, 4, 15, 16))]),
    sequenceOf([frameOf(absent, rectA(0, 0, 50, 50))]),
  );
  const emptySeq = defOf({ frameCount: 0, frames: [] }, sequenceOf([frameOf(absent)]));
  const m = collisionModule(
    { 7: bOnly, 8: emptySeq },
    [{ resourceId: 7, x: 100, y: 80 }, { resourceId: 8, x: 44, y: 161 }],
  );
  const corpus = { sites: [{ map: 24, opcode: 30, operands: [0, 1] }, { map: 24, opcode: 30, operands: [1, 1] }] };
  const cases = collisionCases(m, corpus, [24]);
  const byKey = new Map(cases.map(c => [`${c.index}/${c.motion}`, c]));
  // B-only motion 1: zero extent at the sprite position, not the B union,
  // not motion 0, and not the radius box.
  assert.deepEqual(byKey.get('0/1').model, { x: 100, y: 80, w: 0, h: 0 });
  assert.equal(byKey.get('0/1').model_mode, 'native-contact-empty-sequence');
  assert.equal(spriteCollisionRect(bOnly, 100, 80, 1).w, 50);
  // Absent/empty sequence (frameCount 0, no frames) and an explicitly
  // all-absent sequence likewise stay zero.
  assert.deepEqual(byKey.get('1/0').model, { x: 44, y: 161, w: 0, h: 0 });
  assert.equal(byKey.get('1/0').model_mode, 'native-contact-empty-sequence');
  assert.deepEqual(byKey.get('1/1').model, { x: 44, y: 161, w: 0, h: 0 });
  for (const c of [byKey.get('0/1'), byKey.get('1/0'), byKey.get('1/1')]) {
    const [row] = compareCollisions([c], nativeObs([c.model.x, c.model.y, 0, 0]));
    assert.equal(row.equal, true);
    assert.equal(row.native_zero_extent, true);
    assert.equal(row.model_empty, true);
  }
});

test('absent definitions fail closed in the census while the contact rect itself is zero', () => {
  assert.deepEqual(nativeCursorContactRect(undefined, 10, 20, 3), { x: 10, y: 20, w: 0, h: 0 });
  assert.deepEqual(nativeCursorContactRect({ parsed: { sequences: [] } }, 10, 20, 3), { x: 10, y: 20, w: 0, h: 0 });
  const m = collisionModule({}, [{ resourceId: 7, x: 100, y: 80 }]);
  assert.throws(() => collisionCases(m, noSites, [24]), /Unknown motion metadata/);
});

test('collision comparison preserves positive and legacy-zero controls and fails closed on bad observations', () => {
  const one = model => [{ map: 24, index: 1, motion: 1, model }];
  assert.equal(compareCollisions(one({ x: 8, y: 9, w: 10, h: 11 }), nativeObs([8, 9, 10, 11]))[0].equal, true);
  assert.equal(compareCollisions(one(null), nativeObs([90, 80, 0, 1]))[0].equal, true);
  // An unsigned legacy model that only differs by signed reinterpretation
  // is still classified, never silently relabeled equal.
  const signed = compareCollisions(one({ x: 1, y: 2, w: 255, h: 255 }), nativeObs([1, 2, -1, -1]))[0];
  assert.equal(signed.equal, false);
  assert.equal(signed.difference_kind, 'signed-extent');
  for (const mutate of [r => r.observations.pop(), r => r.observations.reverse(), r => { r.status = 'INCOMPLETE'; }]) {
    const r = nativeObs([1, 2, 3, 4]); mutate(r);
    assert.throws(() => compareCollisions(one(null), r));
  }
});
