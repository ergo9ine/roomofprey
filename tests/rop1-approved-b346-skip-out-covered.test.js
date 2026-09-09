/**
 * Approved ROP1-B346 (S04-V01, round 30): skipping across a blind-out
 * (op 41 > 99) or cover-out (op 45 > 99) applies the OUT skip arm
 * (covered = true), the end state of the unskipped effect.
 *
 * Native evidence (libroomofprey1.arm32):
 * - EventMgr_setScreenEffect 0x38264: 0x3827c..0x38288 loads
 *   _bSkipEvent (0x8bbd8) and branches to 0x382c0 (return) when
 *   non-zero before the op 41..49 switch.
 * - Map_setBlind 0x4e748: the mode != 0 skip arm 0x4e760..0x4e784
 *   writes 1 to [camera+0x4c]; the mode == 0 arm 0x4e7cc writes 0.
 * - Map_SetEffCoverOut 0x4e8d4: the skip arm 0x4e8e8..0x4e910 writes
 *   1 to [camera+0x4c] and returns.
 * - The setScreenEffect gate makes both OUT arms dead code in the APK,
 *   so a skipped OUT leaves cam+0x4c = 0 and the next skip-stopper
 *   (op 44/47 fade or op 56 popup) shows the room that should be
 *   black. Approved ROP1-B346 applies the intended OUT arms in pack 1
 *   (covered = true for operands[0] > 99), symmetric to ROP1-B138's
 *   IN arms (covered = false for operands[0] <= 99).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (profile) => getProfileName(catalogs, profile),
};

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

/** Drive Renderer.prototype.paintMap with the host's covered option. */
function paintRoomCount(snap) {
  let drawImageCalls = 0;
  const noop = () => {};
  const renderer = Object.create(Renderer.prototype);
  renderer.ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    drawImage: () => { drawImageCalls += 1; },
  };
  renderer.derivedBackground = (bg) => bg;
  const dims = imageDimensions[snap.mapId] ?? { w: 240, h: 206 };
  const geometry = viewportGeometry(dims.w, dims.h, snap.camera?.x ?? 0, snap.camera?.y ?? 0);
  renderer.paintMap(geometry, { width: dims.w, height: dims.h }, [], [], [], {
    cursor: null,
    covered: snap.covered === true,
  });
  return drawImageCalls;
}

function stepOneWait(session) {
  const v = session.snapshot();
  if (v.wait === 'dialogue') session.advanceDialogue();
  else if (v.wait === 'popup') session.dismissPopup();
  else if (v.wait === 'select') session.respondSelect(0);
  else if (v.wait === 'animation') {
    const sp = v.effectSprite;
    if (sp !== null && sp.counter >= sp.frameCount) session.tick();
    else session.didRender();
  } else if (v.wait === 'title') {
    for (let i = 0; i < 24; i += 1) session.didRender();
    session.tick();
  } else {
    session.tick();
  }
}

function drainToIdle(session, limit = 5000) {
  for (let i = 0; i < limit; i += 1) {
    if (session.snapshot().status !== 'waiting') return session.snapshot();
    stepOneWait(session);
  }
  throw new Error(`drainToIdle stalled at wait=${session.wait}`);
}

// Synthetic map: 34(1) -> 41(110) blind-out -> 34(2) -> 41(10) blind-in -> 34(3)
// Opcodes are 1 byte; packed operands are 1 byte each (blind packed <= 255).
function blindMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    sprites: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [{ id: 1, text: 'before' }, { id: 2, text: 'between' }, { id: 3, text: 'after' }] },
  };
}

function makeSession(map) {
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  s.loadMap(map.id);
  return s;
}

test('Approved ROP1-B346 (S04-V01): native binary pin for setScreenEffect gate and OUT skip arms', () => {
  const native = readReviewedNative(readPack1ApkMember(
    fs.readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)),
    'assets/guest/libroomofprey1.arm32',
  ));
  const word = (at) => native.read(at, 4).readUInt32LE();
  for (const [at, expected] of [
    // EventMgr_setScreenEffect 0x3827c..0x38288: _bSkipEvent gate before switch
    [0x38280, 0xe5d33000], [0x38284, 0xe3530000], [0x38288, 0x1a00000c],
    // Map_setBlind 0x4e780..0x4e784 (mode!=0 skip arm: cam+0x4c = 1) & 0x4e7cc (mode==0: cam+0x4c = 0)
    [0x4e780, 0xe3a03001], [0x4e784, 0xe5c4304c], [0x4e7cc, 0xe5c4004c],
    // Map_SetEffCoverOut 0x4e8f4..0x4e910 (on _bSkipEvent != 0: cam+0x4c = 1, return)
    [0x4e8f4, 0xe3560000], [0x4e900, 0xe3a02001], [0x4e90c, 0xe5c3204c], [0x4e910, 0xe8bd81f0],
  ]) {
    assert.equal(word(at), expected, `ARM word @0x${at.toString(16)}`);
  }
});

test('Approved ROP1-B346 (S04-V01): skipped blind-out 41(110) covers the room at the op 44 skip-stopper', () => {
  // 34(1) -> 41(110) OUT -> 44(1,73,54,32,255) stopper (44 clears skip)
  const s = makeSession(blindMap(901, '2201296e2c01493620ff'));
  while (!(s.wait === 'dialogue' && s.dialogue?.textId === 1)) stepOneWait(s);
  s.setSkipEvent(true);
  const atFade = s.tick();
  assert.equal(atFade.wait, 'fade44', 'op 44 is the skip-stopper after the skipped OUT');
  assert.equal(atFade.skipping, false, 'op 44 clears skip via 0x38a54');
  assert.equal(atFade.mapEffect, null, 'skipped OUT paints no blind frames');
  assert.equal(atFade.covered, true, 'skipped blind-out applies the 0x4e784 OUT arm (covered = true)');
  assert.equal(paintRoomCount(atFade), 0, 'the room behind the fade is black');
});

test('Approved ROP1-B346 (S04-V01): skipped cover-out 45(105,2) covers the room at the op 44 skip-stopper', () => {
  // 34(1) -> 45(105,2) OUT (packed 105, speedByte 2) -> 44 stopper
  const s = makeSession(blindMap(902, '22012d69022c01493620ff'));
  while (!(s.wait === 'dialogue' && s.dialogue?.textId === 1)) stepOneWait(s);
  s.setSkipEvent(true);
  const atFade = s.tick();
  assert.equal(atFade.wait, 'fade44');
  assert.equal(atFade.mapEffect, null, 'skipped cover-out paints no wipe frames');
  assert.equal(atFade.covered, true, 'skipped cover-out applies the 0x4e90c OUT arm (covered = true)');
  assert.equal(paintRoomCount(atFade), 0);
});

test('Approved ROP1-B346 (S04-V01): skipped in-effects keep ROP1-B138 covered = false', () => {
  // 34(1) -> 41(110) OUT -> 34(2) -> 41(10) IN -> 34(3): skip during the between-dialogue
  const s = makeSession(blindMap(903, '2201296e2202290a2203'));
  while (!(s.wait === 'dialogue' && s.dialogue?.textId === 2)) stepOneWait(s);
  assert.equal(s.snapshot().covered, true, 'unskipped blind-out holds covered');
  s.setSkipEvent(true);
  s.tick();
  const end = drainToIdle(s);
  assert.equal(end.covered, false, 'skipped blind-in keeps the 0x4e7cc IN arm (covered = false)');
  assert.ok(paintRoomCount(end) >= 1);
});

test('Approved ROP1-B346 (S04-V01): real map 115 keyword-68 popup sits over black after skipping across 45(105,2)', () => {
  const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
  s.loadMap(115);
  while (s.wait !== 'dialogue') stepOneWait(s);
  assert.equal(s.dialogue.textId, 12);
  s.setSkipEvent(true);
  const atPopup = s.tick();
  assert.equal(atPopup.wait, 'popup');
  assert.equal(atPopup.popup.keywordId, 68);
  assert.equal(atPopup.mapEffect, null);
  assert.equal(atPopup.covered, true, 'skipped 45(105,2) applies the 0x4e90c OUT arm before the keyword-68 popup');
  assert.equal(paintRoomCount(atPopup), 0, 'the room behind the popup is black');
  const atYield = s.dismissPopup();
  assert.equal(atYield.wait, 'yield');
  assert.equal(atYield.pendingMapId, 17);
  assert.equal(atYield.covered, true, 'the OUT end state holds at the 25(17) yield');
  assert.equal(paintRoomCount(atYield), 0);
  const atLoader = s.tick();
  assert.equal(atLoader.wait, 'loader');
  assert.equal(atLoader.covered, true);
  const dest = s.tick();
  assert.equal(dest.mapId, 17);
  assert.equal(dest.covered, false, 'enterMap/loadResource clears covered on the destination map');
  assert.ok(paintRoomCount(dest) >= 1);
});

test('Approved ROP1-B346 (S04-V01): marker hygiene in src/game/vm.js', () => {
  const vmSrc = fs.readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  const markers = vmSrc.match(/\/\/ Approved ROP1-B346 \(S04-V01\):/g) ?? [];
  assert.equal(markers.length, 2, 'both case 41 and case 45 carry the Approved ROP1-B346 (S04-V01) marker');
  const b138 = vmSrc.match(/\/\/ Approved ROP1-B138 \(S04-02\):/g) ?? [];
  assert.equal(b138.length, 2, 'ROP1-B138 IN arms stay in place beside ROP1-B346');
});
