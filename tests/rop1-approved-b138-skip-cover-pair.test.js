/**
 * Approved ROP1-B138 (S04-02, round 16): skipping during a blind/cover-out or
 * during the dialogue/delay between it and its matching blind/cover-in must not
 * leave the room covered (black) after the event.
 *
 * Native APK evidence (libroomofprey1.arm32):
 * - EventMgr_setScreenEffect 0x38264: 0x3827c..0x38288 loads _bSkipEvent
 *   (0x8bbd8) and branches to 0x382c0 (return) when non-zero before the
 *   op 41..49 switch, leaving the skip arms of Map_setBlind, Map_SetEffCoverIn,
 *   and Map_SetEffCoverOut unreachable while skipping.
 * - procCamera 0x50cd4: active-skip arm 0x50e94..0x50ee0 (reached via
 *   EventMgr_movieSkip 0x37a5c -> 0x37b64 -> 0x37c08) sets camera+0x4c = 1 for
 *   states 5/7 (0x50edc) and 0 for states 6/8 (0x50ec8).
 * - drawMap 0x4f71c: clears black at 0x4f764, then checks camera+0x4c at
 *   0x4f7a8..0x4f7b0 and returns early while non-zero.
 * - Approved ROP1-B138 applies only the Map in-skip arms in pack 1
 *   (Map_setBlind mode 0 0x4e7cc, Map_SetEffCoverIn 0x4e85c: packed <= 99 clears
 *   covered = false) without painting effect frames, keeping newly skipped
 *   out-effects (packed > 99), flash (0x4e99c..0x4e9a0), shake (0x4f57c..0x4f580),
 *   ops 44/47, event timing, and packs 2-6 unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, getSwitchKeyword, insertItem, setSwitchChar, setSwitchEvent } from '../src/game/state.js';
import { transferItemTo, useTransferredItemOn } from '../src/game/player-actions.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import { ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../src/game/registry.js';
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

/** Drive Renderer.prototype.paintMap with the host's covered option (app.js:9644, renderer.js:511/548). */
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

/** Prepare map 3 (병실 5F) at idle and trigger event 17 -> chunk 27 via item 11 transfer to profile 2. */
function triggerMap3Chunk27() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
  session.loadMap(3);
  drainToIdle(session);
  insertItem(session.game, 11);
  setSwitchChar(session.game, 2, 1); // row 2 -> profile 2 (임선호)
  const tx = transferItemTo(session, session.snapshot(), catalogs, 0, 2);
  assert.equal(tx.type, 11);
  assert.equal(tx.profile, 2);
  const used = useTransferredItemOn(session, 17);
  assert.equal(used.dispatched, true);
  assert.equal(session.funcQueue[0]?.id, 27);
  return session;
}

test('Approved ROP1-B138 (S04-02): native binary pin for setScreenEffect gate and Map.c skip arms', () => {
  const native = readReviewedNative(readPack1ApkMember(
    fs.readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)),
    'assets/guest/libroomofprey1.arm32',
  ));
  const word = (at) => native.read(at, 4).readUInt32LE();
  for (const [at, expected] of [
    // EventMgr_setScreenEffect 0x3827c..0x38288: _bSkipEvent gate before switch
    [0x38280, 0xe5d33000], [0x38284, 0xe3530000], [0x38288, 0x1a00000c],
    // Map_setBlind 0x4e780..0x4e784 (mode!=0 skip arm: cam+0x4c = 1) & 0x4e7cc..0x4e7d8 (mode==0: cam+0x4c = 0)
    [0x4e780, 0xe3a03001], [0x4e784, 0xe5c4304c], [0x4e7cc, 0xe5c4004c], [0x4e7d8, 0x1affffea],
    // Map_SetEffCoverIn 0x4e858..0x4e870 (cam+0x4c = 0, return on _bSkipEvent != 0)
    [0x4e858, 0xe3a03000], [0x4e85c, 0xe5cc304c], [0x4e86c, 0x0a000000], [0x4e870, 0xe8bd81f0],
    // Map_SetEffCoverOut 0x4e8f4..0x4e910 (on _bSkipEvent != 0: cam+0x4c = 1, return)
    [0x4e8f4, 0xe3560000], [0x4e900, 0xe3a02001], [0x4e90c, 0xe5c3204c], [0x4e910, 0xe8bd81f0],
    // Map_SetEffFlash 0x4e99c..0x4e9a0 and Map_SetEffShake 0x4f57c..0x4f580 skip returns
    [0x4e99c, 0xe3530000], [0x4e9a0, 0x1a000008], [0x4f57c, 0xe3530000], [0x4f580, 0x1a000009],
    // drawMap 0x4f7a8..0x4f7b0: early return while cam+0x4c != 0
    [0x4f7a8, 0xe5d3104c], [0x4f7ac, 0xe3510000], [0x4f7b0, 0x1a0000b9],
  ]) {
    assert.equal(word(at), expected, `ARM word @0x${at.toString(16)}`);
  }
});

test('Approved ROP1-B138 (S04-02): map 3 chunk 27 skip during blind-out or dialogue between ends with room painted', () => {
  // 1. No skip: blind-out covers dialogue 90, blind-in reveals, idle room is painted.
  {
    const s = triggerMap3Chunk27();
    while (!(s.wait === 'dialogue' && s.dialogue?.textId === 90)) stepOneWait(s);
    assert.equal(s.snapshot().covered, true, 'dialogue 90 between 41(110) and 41(10) sits over a covered room');
    assert.equal(paintRoomCount(s.snapshot()), 0);
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, 'no-skip idle room is painted');
    assert.equal(getSwitchKeyword(s.game, 14), 2);
    assert.equal(getSwitchEvent(s.game, 17), 1);
  }

  // 2. Skip BEFORE blind-out 41(110) (at first dialogue 83): drains past 41(110) and 41(10) without effect frames.
  {
    const s = triggerMap3Chunk27();
    while (s.wait !== 'dialogue') stepOneWait(s);
    assert.equal(s.dialogue.textId, 83);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.popup.keywordId, 14);
    assert.equal(atPopup.mapEffect, null, 'skip does not paint blind frames');
    assert.equal(atPopup.covered, false, 'skip-before-out drains past 41(110) and 41(10): the IN arm clears covered after the OUT arm sets it');
    s.dismissPopup();
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, 'skip-before-out idle room is painted');
  }

  // 3. Skip DURING blind-out 41(110): finishes blind-out, runs 41(10) skip arm, room is painted (not stuck black).
  {
    const s = triggerMap3Chunk27();
    while (!(s.wait === 'mapEffect' && s.mapFx?.kind === 'blind' && s.mapFx?.mode === 1)) {
      stepOneWait(s);
    }
    s.tick(); // mid-blind-out (counter decremented once)
    assert.equal(s.snapshot().mapEffect.kind, 'blind');
    assert.equal(s.snapshot().mapEffect.mode, 1);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.popup.keywordId, 14);
    assert.equal(atPopup.mapEffect, null, 'skipped 41(10) paints no blind-in frames');
    assert.equal(atPopup.covered, false, 'skipped 41(10) clears covered after skipped blind-out');
    assert.ok(paintRoomCount(atPopup) >= 1);
    s.dismissPopup();
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, 'skip-during-out idle room is painted');
  }

  // 4. Skip DURING dialogue 90 BETWEEN 41(110) and 41(10): 41(10) skip arm clears covered, room is painted.
  {
    const s = triggerMap3Chunk27();
    while (!(s.wait === 'dialogue' && s.dialogue?.textId === 90)) stepOneWait(s);
    assert.equal(s.snapshot().covered, true);
    assert.equal(paintRoomCount(s.snapshot()), 0);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.popup.keywordId, 14);
    assert.equal(atPopup.mapEffect, null, 'skipped 41(10) paints no blind-in frames');
    assert.equal(atPopup.covered, false, 'skipped 41(10) clears covered during between-dialogue skip');
    assert.ok(paintRoomCount(atPopup) >= 1);
    s.dismissPopup();
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, 'skip-during-between-dialogue idle room is painted');
  }

  // 5. Skip DURING blind-in 41(10) and AFTER blind-in (at dialogue 91): room stays painted as before.
  for (const when of ['duringIn', 'afterIn']) {
    const s = triggerMap3Chunk27();
    if (when === 'duringIn') {
      while (!(s.wait === 'mapEffect' && s.mapFx?.kind === 'blind' && s.mapFx?.mode === 0)) {
        stepOneWait(s);
      }
      assert.equal(s.snapshot().covered, false);
    } else {
      while (!(s.wait === 'dialogue' && s.dialogue?.textId === 91)) stepOneWait(s);
      assert.equal(s.snapshot().covered, false);
    }
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.covered, false);
    s.dismissPopup();
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, `${when} idle room is painted`);
  }
});

test('Approved ROP1-B138 (S04-02): op 45 cover-out / cover-in pair clears covered across all skip windows', () => {
  // 34(1) -> 45(105,0) coverOut -> 34(2) -> 45(5,0) coverIn -> 34(3)
  const map = {
    id: 900,
    imageId: 0,
    doors: [],
    sprites: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '22012d690022022d05002203' }] },
    strings: {
      entries: [
        { id: 1, text: 'before' },
        { id: 2, text: 'between' },
        { id: 3, text: 'after' },
      ],
    },
  };
  const makeSession = () => {
    const s = new GameSession({
      mapsJson: { maps: [map] },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
    });
    s.loadMap(900);
    return s;
  };

  for (const mode of ['none', 'beforeOut', 'duringOut', 'between', 'duringIn', 'afterIn']) {
    const s = makeSession();
    if (mode === 'beforeOut') {
      assert.equal(s.dialogue.textId, 1);
      s.setSkipEvent(true);
      s.tick();
    } else if (mode === 'duringOut') {
      s.advanceDialogue(); // starts coverOut
      assert.equal(s.snapshot().mapEffect.kind, 'coverOut');
      s.tick();
      s.setSkipEvent(true);
      s.tick();
    } else if (mode === 'between') {
      while (!(s.wait === 'dialogue' && s.dialogue?.textId === 2)) stepOneWait(s);
      assert.equal(s.snapshot().covered, true);
      assert.equal(paintRoomCount(s.snapshot()), 0);
      s.setSkipEvent(true);
      s.tick();
    } else if (mode === 'duringIn') {
      while (!(s.wait === 'mapEffect' && s.mapFx?.kind === 'coverIn')) stepOneWait(s);
      s.setSkipEvent(true);
      s.tick();
    } else if (mode === 'afterIn') {
      while (!(s.wait === 'dialogue' && s.dialogue?.textId === 3)) stepOneWait(s);
      s.setSkipEvent(true);
      s.tick();
    }
    const end = drainToIdle(s);
    assert.equal(end.status, 'done');
    assert.equal(end.covered, false, `cover pair mode=${mode} must end uncovered`);
    assert.ok(paintRoomCount(end) >= 1, `cover pair mode=${mode} must paint room`);
  }
});

test('Approved ROP1-B138 (S04-02): maps 101/102 chained events, flash/shake/fades, and packs 2-6 stay intact', () => {
  // Map 101 chunk 0 (clearCount >= 1): 41(110) 37 37 41(10) ... 51(...) 20(2) — skip during between-dialogue stops at select uncovered.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.game.clearCount = 1;
    s.loadMap(101);
    assert.equal(s.funcQueue[0]?.id, 0);
    while (!(s.wait === 'dialogue' && s.dialogue?.textId === 13)) stepOneWait(s);
    assert.equal(s.snapshot().covered, true);
    s.setSkipEvent(true);
    const atSelect = s.tick();
    assert.equal(atSelect.wait, 'select');
    assert.equal(atSelect.skipping, false, 'select stops skip');
    assert.equal(atSelect.covered, false, 'map 101 select and chained chunk are not left over a black room');
    s.respondSelect(0);
    s.tick(); // fire yieldTo op 20(2) -> chunk 2
    assert.equal(s.funcQueue[0]?.id, 2);
    assert.equal(s.snapshot().covered, false);
  }

  // Map 101 chunk 1 (clearCount === 0): 41(110) 37 37 41(10) ... 53(1,2) ... 47(1,10) 25(4) — popup & map transition stay intact.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.loadMap(101);
    assert.equal(s.funcQueue[0]?.id, 1);
    while (!(s.wait === 'dialogue' && s.dialogue?.textId === 13)) stepOneWait(s);
    assert.equal(s.snapshot().covered, true);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.covered, false);
    s.dismissPopup();
    while (s.mapId === 101) stepOneWait(s);
    assert.equal(s.mapId, 4);
    assert.equal(s.snapshot().covered, false);
  }

  // Map 102 chunk 0 (clearCount >= 1, event 158): 41(105) 14(10) 41(5) ... 51(...) 20(2) — skip during delay between blind pair stops at select uncovered.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.game.clearCount = 1;
    setSwitchEvent(s.game, 158, 1);
    s.loadMap(102);
    assert.equal(s.funcQueue[0]?.id, 0);
    while (!(s.wait === 'delay' && s.snapshot().covered === true)) stepOneWait(s);
    s.setSkipEvent(true);
    const atSelect = s.tick();
    assert.equal(atSelect.wait, 'select');
    assert.equal(atSelect.skipping, false);
    assert.equal(atSelect.covered, false, 'map 102 select and chained chunk are not left over a black room');
  }

  // Flash (48), shake (49), and fades (44, 47) keep their exact native skip behaviour in pack 1.
  {
    // 2201 (dlg 1) -> 3001 (48: flash) -> 3103 (49: shake) -> 2c0110203000 (44: fade clears skip) -> 2f0105 (47: fade clears skip)
    const fxMap = {
      id: 902,
      imageId: 0,
      doors: [],
      sprites: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2201300131032c01102030002f0105' }] },
      strings: { entries: [{ id: 1, text: 'start' }] },
    };
    const s = new GameSession({
      mapsJson: { maps: [fxMap] },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
    });
    s.loadMap(902);
    s.setSkipEvent(true);
    const atFade44 = s.tick();
    assert.equal(s.game.flash, null, 'skipped op 48 stays gated (Map_SetEffFlash 0x4e99c..0x4e9a0)');
    assert.equal(s.effects.some((e) => e.type === 'flash' || e.type === 'shake'), false);
    assert.equal(atFade44.wait, 'fade44', 'op 44 clears skip via 0x38a54 and blocks');
    assert.equal(atFade44.skipping, false);
    while (s.wait === 'fade44') s.tick();
    assert.equal(s.wait, 'fade', 'op 47 blocks on fade');
  }

  // Packs 2-6 keep their existing case 41 and case 45 skip bookkeeping unchanged.
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const map = {
      id: 901,
      imageId: 0,
      doors: [],
      sprites: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '29692d0502' }] },
      strings: { entries: [] },
    };
    const s = new GameSession({
      mapsJson: { maps: [map] },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
    });
    s.loadMap(901);
    s.gamePack = pack;
    s.skipping = true;
    const entry = s.funcQueue[0];
    assert.equal(s.execute(entry, entry.instructions[0]), 1);
    assert.deepEqual(s.game.blind, { mode: 1, type: 5 });
    assert.equal(s.game.covered, true);
    assert.equal(s.execute(entry, entry.instructions[1]), 1);
    assert.deepEqual(s.game.cover, { inward: true, type: 5, speed: 3 });
    assert.equal(s.game.covered, false);
  }

  // Marker hygiene in src/game/vm.js.
  const vmSrc = fs.readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  const markers = vmSrc.match(/\/\/ Approved ROP1-B138 \(S04-02\):/g) ?? [];
  assert.equal(markers.length, 2, 'both case 41 and case 45 carry the Approved ROP1-B138 (S04-02) marker');
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S04-02/);
});

test('Approved ROP1-B138 (S04-02) + ROP1-B346 (S04-V01): skip before an out-effect covers the outgoing room until the destination map clears it', () => {
  // 1. Real map 115 chunk 1: skip pressed at first dialogue 12 (before 45(105,2)) leaves the keyword-68 popup over black.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.loadMap(115);
    while (s.wait !== 'dialogue') stepOneWait(s);
    assert.equal(s.dialogue.textId, 12);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.popup.keywordId, 68);
    assert.equal(atPopup.mapEffect, null);
    assert.equal(atPopup.covered, true, 'Approved ROP1-B346: skipped 45(105,2) applies the 0x4e90c OUT arm');
    assert.equal(paintRoomCount(atPopup), 0, 'real map 115 keyword-68 popup frame leaves the room black');
    const atYield = s.dismissPopup();
    assert.equal(atYield.wait, 'yield');
    assert.equal(atYield.pendingMapId, 17);
    assert.equal(atYield.covered, true);
    assert.equal(paintRoomCount(atYield), 0);
    const atLoader = s.tick();
    assert.equal(atLoader.wait, 'loader');
    assert.equal(atLoader.covered, true);
    assert.equal(paintRoomCount(atLoader), 0);
    const dest = s.tick();
    assert.equal(dest.mapId, 17);
    assert.equal(dest.covered, false, 'enterMap clears covered on the destination map');
    assert.ok(paintRoomCount(dest) >= 1);
  }

  // 2. Real map 14 chunk 8 (쪽방 4F -> 3F hole): skip before 45(110,0) 25(15) leaves 4F covered through yield and loader.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.loadMap(14);
    drainToIdle(s);
    setSwitchEvent(s.game, 66, 1);
    assert.equal(s.inspect(5), true);
    assert.equal(s.funcQueue[0]?.id, 8);
    while (s.wait !== 'dialogue') stepOneWait(s);
    assert.equal(s.dialogue.textId, 20);
    s.setSkipEvent(true);
    const atYield = s.tick();
    assert.equal(atYield.mapId, 14);
    assert.equal(atYield.wait, 'yield');
    assert.equal(atYield.pendingMapId, 15);
    assert.equal(atYield.covered, true, 'Approved ROP1-B346: skipped 45(110,0) applies the 0x4e90c OUT arm');
    assert.equal(paintRoomCount(atYield), 0, '4F room stays black at opcode 25 yield');
    const atLoader = s.tick();
    assert.equal(atLoader.mapId, 14);
    assert.equal(atLoader.wait, 'loader');
    assert.equal(atLoader.covered, true, '4F room stays covered through loader reservation');
    assert.equal(paintRoomCount(atLoader), 0, '4F room stays black at loader reservation');
    const dest = s.tick();
    assert.equal(dest.mapId, 15);
    assert.equal(dest.covered, false);
    assert.ok(paintRoomCount(dest) >= 1);
  }

  // 3. Real map 102 chained chunk 4 (102/0 -> select -> 20(2) -> chunk 4): skip before trailing 45(105,1) 25(103) leaves yield and loader frames black.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.game.clearCount = 1;
    setSwitchEvent(s.game, 158, 1);
    s.loadMap(102);
    assert.equal(s.funcQueue[0]?.id, 0);
    while (s.wait !== 'select') stepOneWait(s);
    s.respondSelect(1);
    s.tick(); // yieldTo 20(2) -> chunk 4
    assert.equal(s.funcQueue[0]?.id, 4);
    assert.equal(s.wait, 'dialogue');
    s.setSkipEvent(true);
    const atYield = s.tick();
    assert.equal(atYield.mapId, 102);
    assert.equal(atYield.wait, 'yield');
    assert.equal(atYield.pendingMapId, 103);
    assert.equal(atYield.covered, true, 'Approved ROP1-B346: map 102 chained chunk 4 trailing 45(105,1) applies the OUT arm');
    assert.equal(paintRoomCount(atYield), 0, 'map 102 room stays black at opcode 25 yield');
    const atLoader = s.tick();
    assert.equal(atLoader.mapId, 102);
    assert.equal(atLoader.wait, 'loader');
    assert.equal(atLoader.covered, true, 'map 102 room stays covered through loader reservation');
    assert.equal(paintRoomCount(atLoader), 0, 'map 102 room stays black at loader reservation');
    const dest = s.tick();
    assert.equal(dest.mapId, 103);
    assert.equal(dest.covered, false);
  }
});
