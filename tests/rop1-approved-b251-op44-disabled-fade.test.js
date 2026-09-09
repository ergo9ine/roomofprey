/**
 * Approved ROP1-B251 (S09-01): EventMgr_setScreenEffect's direction-0 arm
 * 0x38454..0x3846c normalises only _screenAlpha == 255 to 254 and leaves the
 * disabled -1 sentinel (written by EventMgr_release 0x39894 and by opcode 46
 * with operand != 1 at 0x38a3c..0x38a4c). EventMgr_tickAlpha 0x352dc then
 * takes -1 to the floor in one tick, while 254 steps 249,241,229,211,184,...
 * The APK therefore pops the map-16 examine tint in on a first visit and
 * fades it in after a re-entry; the approved correction starts direction 0
 * from 254 so the tint always fades. Direction 1 and tickAlpha are unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function realSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions });
}

function driveIdle(session, maxSteps = 8000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (snap.wait === null && snap.queue.length === 0) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('drive budget exceeded');
}

function byte(value) { return (value & 255).toString(16).padStart(2, '0'); }

function synthetic(hex) {
  const map = {
    id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [] },
  };
  const context = {
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  };
  const session = new GameSession(context);
  session.loadMap(900);
  return session;
}

function collectFade44(session, maxSteps = 60) {
  driveToFade44(session);
  const alphas = [];
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fade halted: ${snap.error.message}`);
    if (snap.wait === 'fade44') alphas.push(snap.alpha);
    else if (alphas.length > 0) break;
    session.tick();
  }
  return alphas;
}

function driveToFade44(session, maxSteps = 8000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (snap.wait === 'fade44') return;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('fade44 budget exceeded');
}

// Map 16 first visit: entry F3/F4 leave _screenAlpha = -1; examine event 7
// runs F15's 44(0,160,0,0,180). The approved fade sequence equals the
// re-entry 255 start.
test('Approved ROP1-B251 (S09-01): map 16 first-visit examine fades the red tint from 254', () => {
  const session = realSession();
  session.enterMap(16);
  driveIdle(session);
  assert.equal(session.alpha, -1, 'first-visit entry leaves the disabled sentinel');
  assert.equal(session.inspect(7), true);
  assert.deepEqual(collectFade44(session), [254, 249, 241, 229, 211, 184, 180]);
});

// Map 116 F0 #5 runs 44(0,120,0,0,0) directly after a fresh map load, so the
// old -1 sentinel snapped the dark red in on the first frame.
test('Approved ROP1-B251 (S09-01): map 116 entry dark-red fade starts at 254 and steps to 0', () => {
  const session = realSession();
  session.enterMap(116);
  driveToFade44(session);
  assert.deepEqual(collectFade44(session), [254, 249, 241, 229, 211, 184, 143, 81, 19, 0]);
});

test('Approved ROP1-B251 (S09-01): direction 1 still keeps the disabled -1 until the first tick', () => {
  const session = synthetic('2c0132323d00');
  assert.equal(session.wait, 'fade44');
  assert.equal(session.alpha, -1);
  session.tick();
  assert.equal(session.alpha, 4);
});

test('Approved ROP1-B251 (S09-01): direction-0 floor 255 still settles at 255 on the first tick', () => {
  // S04-01: at floor 255 B251's -1 -> 254 start does not apply (floor < 255
  // only); the APK keeps -1 (EventMgr_setScreenEffect 0x38460..0x3846c leaves
  // -1 untouched, EventMgr_drawAlpha 0x35860 bhi skips the fill).
  const session = synthetic('2c0032323dff');
  assert.equal(session.alpha, -1);
  session.tick();
  assert.equal(session.alpha, 255);
  assert.equal(session.game.screenAlpha.dx, 0);
});

test('Approved ROP1-B251 (S09-01): a -1 start fades exactly like a 255 start', () => {
  const fromDisabled = collectFade44(synthetic('2c00a00000b4'));
  // 46(1) 47(0,5) drives the shared slot to 255, then the same opcode 44.
  const fromOpaque = collectFade44(synthetic('2e012f0005' + '2c00a00000b4'));
  assert.deepEqual(fromDisabled, [254, 249, 241, 229, 211, 184, 180]);
  assert.deepEqual(fromOpaque, fromDisabled);
});

// Keep the operand constants honest against the opcode widths used above.
test('Approved ROP1-B251 (S09-01): fixture opcodes match 44/46/47 widths', () => {
  assert.equal(byte(44), '2c');
  assert.equal(byte(46), '2e');
  assert.equal(byte(47), '2f');
});
