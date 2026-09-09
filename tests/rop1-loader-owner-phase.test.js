import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { forkSession, stateKey } from '../tools/rop-audit/rop1-route-branches-review.mjs';

// Independent stage expectations from unchanged ARM: EventMgr_Render
// 0x3962c..638 retires into loader7 without a paint; NEXT LoadFrame_Process
// 0x4d728 loads/C0, then the destination Render services tickMovie once.
// Synthetic bytecode here tests owner contracts, not natural-route coverage.
function map(id, code = '') {
  return { id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: code }] },
    strings: { entries: [{ id: 0, text: 'destination' }, { id: 1, text: 'replacement' }] } };
}
function fixture({ source = '1902', destination = '0e05', third = '', pack = 1, recheck = null } = {}) {
  const origin = map(105, source);
  if (recheck !== null) {
    origin.conditions.chunks.push({ id: 1, hex: '02' });
    origin.functions.chunks.push({ id: 2, hex: recheck });
  }
  const context = { mapsJson: { maps: [origin, map(2, destination), map(3, third)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() };
  const s = new GameSession(context);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack }; // Scope control, not other APK evidence.
  s.loadMap(105); s.drainEffects();
  return { s, context };
}
const loader = (originMapId = 105, targetMapId = 2) => ({ kind: 7, reason: 'event-map', originMapId, targetMapId });
const boundaries = effects => effects.filter(e => e.type === 'frameBoundary');
function assertRetired(s, origin = 105, target = 2) {
  assert.equal(s.mapId, origin);
  assert.equal(s.wait, 'loader');
  assert.equal(s.snapshot().status, 'waiting');
  assert.equal(isRoomIdle(s.snapshot()), false);
  assert.deepEqual(s.pendingLoader, loader(origin, target));
  assert.equal(s.pendingMapId, null);
  assert.deepEqual(s.funcQueue, []);
  assert.equal(s.skipping, false);
}

test('opcode25 retires the old event; only next public tick loads and services destination delay once', () => {
  const { s } = fixture();
  assert.equal(s.wait, 'yield'); assert.equal(s.pendingMapId, 2);
  s.tick(); assertRetired(s);
  const retired = s.drainEffects();
  assert.deepEqual(boundaries(retired), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader() }]);
  assert.equal(retired.some(e => e.type === 'mapEnter'), false);
  s.tick();
  assert.equal(s.mapId, 2); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 4);
  assert.equal(s.pendingLoader, null);
  const initialized = s.drainEffects();
  assert.deepEqual(boundaries(initialized), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
    ...loader(), destinationRenderOwner: 'event', dialogueReadyAtRenderStart: false }]);
  assert.ok(initialized.findIndex(e => e.type === 'frameBoundary') < initialized.findIndex(e => e.type === 'mapEnter'));
  assert.equal(initialized.filter(e => e.type === 'mapEnter').length, 1);
  s.tick(); assert.equal(s.delayTicks, 3); assert.deepEqual(boundaries(s.drainEffects()), []);
});

test('opcode25 trailing instructions still precede loader installation', () => {
  const { s } = fixture({ source: '19020e02' });
  s.tick(); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2); assert.equal(s.pendingLoader, null);
  s.tick(); assert.equal(s.wait, 'delay');
  s.tick(); assertRetired(s);
  const types = s.drainEffects().map(e => e.type);
  assert.ok(types.indexOf('delay') < types.indexOf('mapLoad'));
  assert.equal(types.includes('mapEnter'), false);
  s.tick(); assert.equal(s.mapId, 2);
});

test('status-change C1 recheck finishes before a pending map becomes loader-owned', () => {
  const { s } = fixture({ recheck: '0e02' });
  s.notifyStatusChanged(); s.tick();
  assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2);
  assert.equal(s.pendingMapId, 2); assert.equal(s.pendingLoader, null);
  s.tick(); assert.equal(s.wait, 'delay');
  s.tick(); assertRetired(s);
  const effects = s.drainEffects();
  assert.equal(effects.filter(e => e.type === 'statusRecheck').length, 1);
  assert.ok(effects.findIndex(e => e.type === 'statusRecheck') < effects.findIndex(e => e.type === 'mapLoad'));
  s.tick(); assert.equal(s.mapId, 2);
});

test('skip drain cannot consume a loader after endEvent cleared the skip flag', () => {
  const { s } = fixture({ source: '19020e02' });
  s.setSkipEvent(true); s.tick(); assertRetired(s);
  assert.equal(s.drainEffects().some(e => e.type === 'mapEnter'), false);
  s.tick(); assert.equal(s.mapId, 2); assert.equal(s.delayTicks, 4);
});

test('normal/skip helper reentry and didRender hold pending loader until outer tick', () => {
  const { s } = fixture(); s.tick(); s.drainEffects();
  const saved = s.serialize();
  s.tickNormal(); s.didRender();
  assert.deepEqual(s.serialize(), saved);
  s.setSkipEvent(true); s.tickSkipping();
  assert.deepEqual(s.serialize(), saved);
  assert.deepEqual(s.drainEffects(), []);
  s.tick(); assert.equal(s.mapId, 2);
});

test('chained destination loader is installed but never recursively consumed in the same tick', () => {
  const { s } = fixture({ destination: '1903', third: '0e05' });
  s.tick(); s.drainEffects(); s.tick(); assertRetired(s, 2, 3);
  const effects = s.drainEffects(), phase = boundaries(effects);
  assert.deepEqual(phase.map(e => [e.phase, e.originMapId, e.targetMapId]), [['initialized', 105, 2], ['retired', 2, 3]]);
  assert.equal(phase[0].destinationRenderOwner, 'event');
  assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1);
  s.tick(); assert.equal(s.mapId, 3); assert.equal(s.delayTicks, 4);
});

test('same-map reload retains real loader ownership and emits both boundaries in order', () => {
  const { s } = fixture({ source: '1969' }); // C0 requests itself; every re-entry repeats it.
  s.tick(); assertRetired(s, 105, 105); s.drainEffects();
  s.tick(); assertRetired(s, 105, 105);
  assert.deepEqual(boundaries(s.drainEffects()).map(e => e.phase), ['initialized', 'retired']);
});

test('idle destination does not run an extra camera Process or old-sprite release', () => {
  const { s } = fixture({ destination: '' });
  const camera = s.progressCursorCamera, release = s.releaseFinishedSprite;
  let cameraCalls = 0, releases = 0;
  s.progressCursorCamera = function () { cameraCalls++; return camera.call(this); };
  s.releaseFinishedSprite = function () { releases++; return release.call(this); };
  s.tick(); s.drainEffects(); cameraCalls = 0; releases = 0;
  s.tick();
  assert.equal(isRoomIdle(s.snapshot()), true); assert.equal(cameraCalls, 0); assert.equal(releases, 0);
  assert.equal(boundaries(s.drainEffects())[0].destinationRenderOwner, 'room');
  s.tick(); assert.equal(cameraCalls, 1); assert.equal(releases, 1);
});

test('destination delay1 finishes in its Render, distinct from C0 already-idle owner', () => {
  const { s } = fixture({ destination: '0e01' }); s.tick(); s.drainEffects(); s.tick();
  assert.equal(isRoomIdle(s.snapshot()), true);
  assert.equal(boundaries(s.drainEffects())[0].destinationRenderOwner, 'event');
});

test('C0 direct dialogue is ready before destination Render and may reveal that frame', () => {
  const { s } = fixture({ destination: '25ff00' }); s.tick(); s.drainEffects(); s.tick();
  assert.equal(s.wait, 'dialogue'); assert.equal(s.dialogue.rawText, 'destination');
  const boundary = boundaries(s.drainEffects())[0];
  assert.equal(boundary.destinationRenderOwner, 'event'); assert.equal(boundary.dialogueReadyAtRenderStart, true);
});

test('C0 delay1 then dialogue is created during Render, so it is not reveal-ready at entry', () => {
  const { s } = fixture({ destination: '0e0125ff00' }); s.tick(); s.drainEffects(); s.tick();
  assert.equal(s.wait, 'dialogue');
  assert.equal(boundaries(s.drainEffects())[0].dialogueReadyAtRenderStart, false);
});

test('dialogue identity replacement by render service invalidates the readiness receipt', () => {
  const { s } = fixture({ destination: '25ff00' }); s.tick(); s.drainEffects();
  const tickNormal = s.tickNormal;
  s.tickNormal = function () {
    if (this.mapId === 2 && this.dialogue) this.dialogue = { ...this.dialogue };
    return tickNormal.call(this);
  };
  s.tick(); assert.equal(boundaries(s.drainEffects())[0].dialogueReadyAtRenderStart, false);
});

test('snapshot and debug serialize deep-copy the pending request; deserialize resumes exactly once', () => {
  const { s, context } = fixture(); s.tick(); s.drainEffects();
  const copy = s.snapshot(); copy.pendingLoader.targetMapId = 3;
  assert.equal(s.pendingLoader.targetMapId, 2);
  const payload = JSON.parse(JSON.stringify(s.serialize())), original = JSON.stringify(payload);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), s.serialize()); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  restored.tick(); assert.equal(restored.mapId, 2); assert.equal(s.mapId, 105);
  s.tick(); assert.deepEqual(restored.snapshot(), s.snapshot());
  assert.equal(JSON.stringify(payload), original);
});

test('legacy debug continuation without pendingLoader still restores outside loader wait', () => {
  const { s, context } = fixture(); const saved = s.serialize(); delete saved.pendingLoader;
  const restored = GameSession.deserialize(saved, context);
  assert.equal(restored.pendingLoader, null); assert.equal(restored.wait, 'yield');
});

const malformed = [
  ['missing payload', p => { delete p.pendingLoader; }],
  ['wrong owner', p => { p.wait = null; }],
  ['wrong kind', p => { p.pendingLoader.kind = 6; }],
  ['mini not implemented', p => { p.pendingLoader.reason = 'mini-return'; }],
  ['wrong origin', p => { p.pendingLoader.originMapId = 2; }],
  ['unknown target', p => { p.pendingLoader.targetMapId = 404; }],
  ['fraction target', p => { p.pendingLoader.targetMapId = 2.5; }],
  ['extra closure state', p => { p.pendingLoader.frame = 4; }],
  ['runnable tail', p => { p.funcQueue = [{ id: 1, pc: 1 }]; }],
  ['competing mini', p => { p.pendingRequest = { type: 'minigame', id: 0 }; }],
  ['unconsumed script target', p => { p.pendingMapId = 3; }],
  ['old skip', p => { p.skipping = true; }],
  ['malformed skip', p => { p.skipping = 'false'; }],
  ['unconsumed delay', p => { p.delayTicks = 1; }],
  ['competing yield action', p => { p.yieldTo = { op: 19, id: 0 }; }],
  ['old textbox', p => { p.dialogue = { rawText: 'old owner' }; }],
];
for (const [name, mutate] of malformed) test(`deserialize rejects loader negative control: ${name}`, () => {
  const { s, context } = fixture(); s.tick(); const p = s.serialize(); mutate(p);
  assert.throws(() => GameSession.deserialize(p, context), /loader/);
});

test('actual fork and state key preserve independent pending-loader destinations', () => {
  const { s } = fixture(); s.tick(); const branch = forkSession(s);
  assert.equal(stateKey(branch), stateKey(s)); assert.notEqual(branch.pendingLoader, s.pendingLoader);
  branch.pendingLoader.targetMapId = 3;
  assert.notEqual(stateKey(branch), stateKey(s)); assert.equal(s.pendingLoader.targetMapId, 2);
  branch.tick(); assert.equal(branch.mapId, 3); assert.equal(s.mapId, 105);
});

test('loader blocks checkpoints/loadMap/menu; idle checkpoint format and timer survive', () => {
  const { s } = fixture({ destination: '' }); s.game.timer = { minutes: 5, running: true };
  s.tick();
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  assert.throws(() => s.loadMap(3), /busy/);
  assert.throws(() => s.returnToMenu(), /loader/);
  assertRetired(s);
  s.wait = null; // malformed direct-state negative control must not bypass the pending guard.
  assert.throws(() => s.exportCheckpoint(), /pending/);
  assert.throws(() => s.loadMap(3), /busy/);
  assert.throws(() => s.returnToMenu(), /loader/);
  s.wait = 'loader'; s.tick();
  const checkpoint = s.exportCheckpoint({ timerRemainingMs: 1234 });
  assert.deepEqual(checkpoint.timer, { minutes: 5, running: true });
  assert.equal(checkpoint.timerRemainingMs, 1234);
  assert.equal(Object.hasOwn(checkpoint, 'pendingLoader'), false);
  assert.equal(Object.hasOwn(checkpoint, 'nativeRandom'), false);
  s.loadMap(3); assert.equal(s.pendingLoader, null);
  s.returnToMenu(); assert.equal(s.pendingLoader, null); assert.equal(s.mapId, null);
});

test('new-game reset clears a pending loader without resetting process RNG lifetime', () => {
  const { s } = fixture(); s.tick(); const random = s.nativeRandom; random.next(); const history = random.snapshot();
  s.startNewGame(); assert.equal(s.pendingLoader, null); assert.equal(s.wait, 'yield');
  assert.equal(s.nativeRandom, random); assert.deepEqual(random.snapshot(), history);
});

test('immediate-load negative control is rejected by the old-owner stage assertions', () => {
  const { s } = fixture(); s.tick(); s.enterMap(2); // Counterfactual old implementation.
  assert.throws(() => assertRetired(s));
});

test('ordinary no-loader event retirement remains unchanged', () => {
  const { s } = fixture({ source: '0e01' }); s.tick();
  assert.equal(s.wait, null); assert.equal(s.mapId, 105); assert.equal(s.pendingLoader, null);
  assert.deepEqual(boundaries(s.drainEffects()), []);
});

test('generic Pack2 shared-base path retains immediate load and includes pendingLoader in snapshot shape', () => {
  const { s } = fixture({ pack: 2 }); s.tick();
  assert.equal(s.mapId, 2); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 5);
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), true);
  assert.equal(s.snapshot().pendingLoader, null);
  assert.equal(Object.hasOwn(s.serialize(), 'pendingLoader'), true);
  assert.equal(s.serialize().pendingLoader, null);
  assert.deepEqual(boundaries(s.drainEffects()), []);
});

for (const pack of [3, 4]) test(`generic Pack${pack} shared-base path retains immediate load and snapshot shape`, () => {
  const { s } = fixture({ pack }); s.tick();
  assert.equal(s.mapId, 2); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 5);
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
  assert.equal(Object.hasOwn(s.serialize(), 'pendingLoader'), false);
  assert.deepEqual(boundaries(s.drainEffects()), []);
});

test('pack-specific loader validation: packs 3-6 reject new owner payload, pack 2 is exempt', () => {
  const { s } = fixture(); s.tick(); const p = s.serialize();
  for (const id of [3, 4, 5, 6]) {
    s.gamePack = { ...s.gamePack, id };
    assert.throws(() => s.validateWaitPayload(p), /loader owner/, `pack ${id} must reject invalid loader owner`);
  }
  s.gamePack = { ...s.gamePack, id: 2 };
  assert.doesNotThrow(() => s.validateWaitPayload(p), 'pack 2 is exempt from pack 1 loader validation');
});
