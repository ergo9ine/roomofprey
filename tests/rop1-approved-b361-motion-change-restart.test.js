/**
 * Approved ROP1-B361 (S03-01): opcode 30 motion change restarts the frame
 * counter (original bug improvement, round 34).
 *
 * Native evidence (direct APK disassembly):
 * - AniObject_SetMotion 0x39a58..0x39a74 writes only _cAniObj[idx*0x2c+0x24]
 *   (motion) and never touches the frame counter, which lives on the loaded
 *   resource at +0xc.
 * - EventMgr_setObjScript opcode 30 0x385b4..0x385f0 calls AniObject_SetMotion
 *   and setSwitchNpc 0x3baf8 with no counter reset on the path.
 * - drawAniObj 0x3a21c..0x3a324 calls SS_DrawSpriteColl 0x5cf40..0x5cf94,
 *   stores the normalized frame at rec+0xc (0x3a30c) and adds 1 (0x3a320..324);
 *   only the calloc of loadEvtObj 0x3a560 (room load) zeroes the counter.
 * The APK therefore starts a new motion at frame 1 after a 1-frame motion
 * pinned the counter at 1 (first cycle 1..18,0 instead of 0..18), while the
 * port restarts the counter at 0 when opcode 30 changes the motion. Setting
 * the same motion again does not restart. Map 2 / sprite 0 / resource 6
 * (os/_SPR_ANI_06, 19 frames / 1 frame) is the shipped site: entry sets
 * motions {0:1, 1:1}; after five draws the counter is 1; 30(0,0) then draws
 * frames 0,1,2,3 with images 0,2,3,1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { resolveSceneLayout } from '../src/game/player-actions.js';
import { loadSprites, directionParts } from '../src/resources/sprites.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

// Minimal DOM stubs so importing src/app.js parks its browser boot; only the
// pure placed-sprite tracker export is driven through the real module.
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? stubCanvas() : stubElement()),
  addEventListener() {},
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  exitFullscreen: () => Promise.resolve(),
  fullscreenElement: null,
  documentElement: { requestFullscreen: () => Promise.resolve() },
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {});
const app = await import('../src/app.js');

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}
const defs = loadSprites(spritesJson);
const ani06 = defs.get('os/_SPR_ANI_06');
const map2 = mapsJson.maps.find((m) => m.id === 2);
const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const processEffectsSource = extractHostFunctions(appSource, ['processEffects']).source;

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

// Real opcode-30 dispatch (EventMgr_setObjScript 0x385b4..0x385f0 -> vm case 30).
function storeMotion(session, spriteIndex, motion) {
  const instruction = { opcode: 30, operands: [spriteIndex, motion], offset: 0 };
  session.execute({ id: 1, pc: 0, instructions: [instruction] }, instruction);
}

// Real host consumer: the extracted production processEffects, given the
// live tracker instance and a pack-1 session identity.
function makeHost(tracker) {
  const ctx = {
    gate: { isCurrent: () => true },
    session: { gamePack: { id: 1 } },
    placedSprites: tracker,
  };
  vm.createContext(ctx);
  vm.runInContext(processEffectsSource, ctx);
  return (effects) => vm.runInContext(`processEffects(${JSON.stringify(effects)}, 1)`, ctx);
}

// One host draw of sprite 0 through the production layout, normalization and
// tracker commit (the same calls mapSpriteDraws makes per draw).
function drawSprite0(session, tracker) {
  const layout = resolveSceneLayout(map2, session.snapshot());
  const item = layout.sprites[0];
  assert.equal(item.resourceId, 6);
  const seq = item.seq;
  const frameCount = ani06.parsed.sequences[seq].frameCount;
  const rendered = tracker.renderedFor(item.resourceId, frameCount);
  tracker.commit(item.resourceId, rendered);
  const parts = directionParts(ani06, seq, rendered, 1);
  return { rendered, image: parts.length > 0 ? parts[0].image : null, seq, frameCount };
}

function freshRoom() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(2);
  drain(session);
  assert.deepEqual({ ...session.game.spriteMotions }, { 0: 1, 1: 1 });
  session.drainEffects();
  const tracker = app.createPlacedSpriteTracker();
  return { session, tracker, host: makeHost(tracker) };
}

test('Approved ROP1-B361 (S03-01): opcode 30 motion change restarts frame 0', () => {
  const { session, tracker, host } = freshRoom();
  const first = [];
  for (let i = 0; i < 5; i++) first.push(drawSprite0(session, tracker).rendered);
  assert.deepEqual(first, [0, 0, 0, 0, 0]);
  assert.equal(tracker.storedFor(6), 1);

  storeMotion(session, 0, 0);
  const effects = session.drainEffects();
  const motionEffects = effects.filter((e) => e.type === 'spriteMotion');
  assert.equal(motionEffects.length, 1);
  assert.equal(motionEffects[0].phaseReset, true);
  assert.equal(motionEffects[0].resourceId, 6);
  host(effects);
  assert.equal(tracker.storedFor(6), 0);

  const next = [];
  const images = [];
  for (let i = 0; i < 4; i++) {
    const d = drawSprite0(session, tracker);
    next.push(d.rendered);
    images.push(d.image);
  }
  assert.deepEqual(next, [0, 1, 2, 3]);
  assert.deepEqual(images, [0, 2, 3, 1]);
});

test('Approved ROP1-B361 (S03-01): same motion does not restart the counter', () => {
  const { session, tracker, host } = freshRoom();
  for (let i = 0; i < 5; i++) drawSprite0(session, tracker);
  assert.equal(tracker.storedFor(6), 1);

  // Same 1-frame motion: no restart.
  storeMotion(session, 0, 1);
  const sameEffects = session.drainEffects();
  assert.equal(sameEffects.filter((e) => e.type === 'spriteMotion')[0].phaseReset, false);
  host(sameEffects);
  assert.equal(tracker.storedFor(6), 1);

  // Changed motion restarts, then the same new motion again does not.
  storeMotion(session, 0, 0);
  host(session.drainEffects());
  assert.equal(tracker.storedFor(6), 0);
  assert.equal(drawSprite0(session, tracker).rendered, 0);
  assert.equal(drawSprite0(session, tracker).rendered, 1);
  assert.equal(tracker.storedFor(6), 2);
  storeMotion(session, 0, 0);
  const againEffects = session.drainEffects();
  assert.equal(againEffects.filter((e) => e.type === 'spriteMotion')[0].phaseReset, false);
  host(againEffects);
  assert.equal(tracker.storedFor(6), 2);
  assert.equal(drawSprite0(session, tracker).rendered, 2);
});
