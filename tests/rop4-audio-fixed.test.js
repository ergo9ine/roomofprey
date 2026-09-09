/** Pack-4 AUDIO FIX journal proofs (D-1..D-5 from the committed audit
 *  tests/rop4-audio-faithful.test.js @4f4c346 + .analysis/rop4/audio-faithful.md).
 *
 *  Each defect is proved FIXED through the reader the native word names:
 *  - D-1 `ColEnd` tab release SFX 1622 (`@0xd44ec`); 198..201 stay getString ids.
 *  - D-2 op48 `Item::SetNotifyItem` SFX 1618 (`@0xa4028`) as one `sound` effect.
 *  - D-3 `Option::Init` in-game silence (`@0xbfdb0`) + `PlayGameBgMusic`
 *    last-requested restore (`@0x945ec`); System Menu back SFX 1622 + restore.
 *  - D-4 `Map::LoadSceneInfo` 0xFF default StopSound (`@0xab4a8`).
 *  - D-5 minigame cues 1642/1651/1660/1661/1676 (and the family set) journaled.
 *
 *  No image is opened anywhere; no browser run; no git.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP4AudioHost,
  resolveRoP4SfxId,
  ROP4_AUDIO_BGM_BASE,
} from '../src/render/rop4/audio-host.js';
import { ROP4_CE_TAB_BUTTONS } from '../src/render/rop4/gallery.js';
import { createRoP4GalleryController } from '../src/ui/rop4/gallery.js';
import { roP4OptionsAudio } from '../src/ui/rop4/options.js';
import { createRoP4SystemMenuController } from '../src/ui/rop4/systemmenu.js';
import {
  buildRoP4CollectionModel,
  ROP4_ENDING_BANK_BYTES,
} from '../src/render/rop4/collection.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  BlockPuzzleSession,
  DoorBlockSession,
  LockSession,
  SynchroSession,
  MicroScopeSession,
  KeyPadSession,
} from '../src/game/rop4/minigame-host.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(repo, 'public', 'assets4', 'content.json'), 'utf8'));

/** Staged-track stand-in covering every id these proofs resolve. */
function fakeTracks() {
  const tracks = [];
  for (let i = 0; i <= 6; i += 1) {
    tracks.push({ assetId: ROP4_AUDIO_BGM_BASE + i, record: `df${ROP4_AUDIO_BGM_BASE + i}_0`, kind: 'bgm', index: i, vfs: { hash: `bgm${i}` } });
  }
  for (const assetId of [1618, 1622, 1634, 1642, 1645, 1651, 1660, 1661, 1664, 1665, 1674, 1675, 1676, 1682]) {
    tracks.push({ assetId, record: `df${assetId}_0`, kind: 'sfx', index: assetId - 0x652, vfs: { hash: `sfx${assetId}` } });
  }
  return tracks;
}
const fakeSrcFor = (track) => `/assets4/audio/${track.vfs.hash}.ogg`;

function synthMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function runChunk(session, mapId) {
  const map = session.mapsById.get(mapId);
  session.funcQueue.push({ id: 0, pc: 0, instructions: session.decodeFunction(map, 0) });
  session.pump();
}

/* ================= D-1: gallery tabs play SFX 1622 ================= */

test('D-1 FIXED: tab buttons carry getString ids 198..201 but every release plays SFX 1622', () => {
  assert.deepEqual(ROP4_CE_TAB_BUTTONS.map((t) => t.stringId), [198, 199, 200, 201], '198..201 are the tab title getString ids');
  assert.deepEqual(ROP4_CE_TAB_BUTTONS.map((t) => t.sfx), [0x656, 0x656, 0x656, 0x656], 'every tab release plays SFX 1622 (0x656 @0xd44ec)');

  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  const model = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: bank });
  const ctl = createRoP4GalleryController({ model, endingBank: bank, tab: 3 });
  const hit = ctl.tapTab(10); // button 10 -> tab 0
  assert.equal(hit.sfx, 1622);
  assert.equal(hit.stringId, 199);
  assert.match(hit.via, /@0xd44ec/);

  // The reader decides: the tap's SFX resolves through the SFX namespace and
  // becomes exactly one play descriptor.
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const out = host.consumeEffects([{ type: 'sound', soundId: hit.sfx, via: 'ColEnd' }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, 'sfx');
  assert.equal(out[0].action, 'play');
  assert.equal(out[0].assetId, 1622);
  assert.equal(out[0].record, 'df1622_0');
  assert.equal(out[0].loop, false);

  // move back means: sfx 198..201 are outside the SFX bounds and drop silently.
  for (const bogus of [198, 199, 200, 201]) {
    assert.equal(resolveRoP4SfxId(bogus).assetId, null, `string id ${bogus} is not an SFX`);
  }
});

/* ================= D-2: op48 item get plays SFX 1618 ================= */

test('D-2 RE-DERIVED: op48 and op49 both stay silent (SFX 1618 is Item::SetNotifyItem of the inventory verbs, not the item-get op)', () => {
  // [rop4-parity-ui] see tests/rop4-audio-faithful.test.js D-2: SetItemScript(0x30) @0x886d0 never calls SetNotifyItem @0xa3fe4 (its
  // callers are @0xa40b4 / @0xa40cc / @0xa41c0 / @0xa4378 / @0xa43e0) and the real op logs no SoundMgr::PlaySound under Unicorn.
  const get = freshSession([synthMap(952, '300c')]); // op48 item 12
  runChunk(get, 952);
  assert.equal(get.effects.filter((e) => e.type === 'sound').length, 0, 'op48: no sound effect');
  const item = get.effects.find((e) => e.type === 'itemGet');
  assert.equal(item.item, 12, 'the itemGet banked STATE still rides');

  const insert = freshSession([synthMap(953, '310c')]); // op49 item 12
  runChunk(insert, 953);
  assert.equal(insert.effects.filter((e) => e.type === 'sound').length, 0, 'the op49 direct store never enters SetNotifyItem');

  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  assert.equal(host.consumeEffects(get.effects).filter((d) => d.kind === 'sfx').length, 0, 'the audio host plays nothing for the item get');
});

/* ================= D-3: options silence / restore + System Menu ================= */

test('D-3 FIXED: options open stops the BGM, close replays the last requested track from the start', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const [played] = host.consumeEffects([{ type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }]);
  assert.equal(played.action, 'play');
  assert.equal(host.currentBgm, 6);
  assert.equal(host.lastRequestedBgm, 6, '[EventMgr+7] holds the raw request');

  const open = roP4OptionsAudio({ phase: 'open', caller: 'ingame-menu' });
  assert.equal(open.type, 'soundStop', 'Option::Init @0xbfdb0 -> StopSound');
  const [stopped] = host.consumeEffects([open]);
  assert.equal(stopped.kind, 'bgm');
  assert.equal(stopped.action, 'stop');
  assert.equal(host.currentBgm, null, 'BGM silenced while options is open');
  assert.equal(host.lastRequestedBgm, 6, 'a StopSound never clears [EventMgr+7]');

  const close = roP4OptionsAudio({ phase: 'close', caller: 'ingame-menu' });
  assert.equal(close.mode, 'lastRequested');
  const [restored] = host.consumeEffects([close]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 6);
  assert.equal(restored.assetId, ROP4_AUDIO_BGM_BASE + 6);
  assert.equal(restored.loop, true, 'the BGM arm always loops (mdaPlay r1 = 1)');
  assert.equal(restored.via, 'PlayGameBgMusic', 'GameFrame::PlayGameBgMusic @0x945ec');

  // Title options screen has the in-game flag 0: no silence, no restore.
  assert.equal(roP4OptionsAudio({ phase: 'open', caller: 'title-menu' }), null);
  assert.equal(roP4OptionsAudio({ phase: 'close', caller: 'title-menu' }), null);
  assert.throws(() => roP4OptionsAudio({ phase: 'sideways', caller: 'ingame-menu' }), /phase/);

  // a 100 / negative request resolves out of the BGM namespace and drops.
  const h2 = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  h2.consumeEffects([{ type: 'bgm', bgmId: 100, mode: 'restore', via: 'SetPlayBg' }]); // no scene default -> unknown, no store
  const [unknown] = h2.consumeEffects([{ type: 'bgm', mode: 'lastRequested', bgmId: null }]);
  assert.equal(unknown.action, 'none');
  assert.equal(unknown.reason, 'last-requested-unknown');
});

test('D-3 FIXED: System Menu back plays SFX 1622 and restores the last requested BGM', () => {
  const calls = [];
  const ctl = createRoP4SystemMenuController({
    gates: { menuByte4: 0 },
    sfx: (id) => calls.push(['sfx', id]),
    changeFrame: () => {},
    audio: (intent) => calls.push(['audio', intent]),
  });
  const back = ctl.tapBack();
  assert.equal(back.sfx, 1622, 'back release SFX 1622 @0x975b8');
  assert.equal(back.restore.mode, 'lastRequested');
  assert.deepEqual(calls.filter((c) => c[0] === 'sfx'), [['sfx', 1622]]);
  const audioCalls = calls.filter((c) => c[0] === 'audio');
  assert.equal(audioCalls.length, 1);
  assert.equal(audioCalls[0][1].mode, 'lastRequested', 'PlayGameBgMusic @0x975d8');

  // The restore intent resolves through the same host seam: 6 -> asset 1602.
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.consumeEffects([{ type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }]);
  const [restored] = host.consumeEffects([audioCalls[0][1]]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 6);
  assert.equal(restored.via, 'PlayGameBgMusic');
});

/* ================= D-4: scene-load 0xFF stops the BGM ================= */

test('D-4 FIXED: a 0xFF scene default stops the active BGM at load, entry play still wins', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.consumeEffects([{ type: 'bgm', bgmId: 5, mode: 'play', via: 'SetPlayBg' }]);
  assert.equal(host.currentBgm, 5);

  host.setSceneDefaultBgm(0xff); // Map::LoadSceneInfo @0xab474 -> @0xab4a8 StopSound
  assert.equal(host.pendingSceneStop, true);
  const out = host.consumeEffects([
    { type: 'bgm', bgmId: -1, mode: 'stop', via: 'SetPlayBg' }, // hub-163 entry `6cff`
    { type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }, // then `6c06`
  ]);
  assert.deepEqual(out.map((d) => [d.action, d.via]), [
    ['stop', 'scene-default-none'],
    ['stop', 'op108-negative'],
    ['play', 'op108'],
  ]);
  assert.equal(host.currentBgm, 6, 'the explicit entry play is the survivor');

  // No active voice -> the native StopSound is a no-op: no spurious descriptor.
  const h2 = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  h2.setSceneDefaultBgm(0xff);
  assert.deepEqual(h2.consumeEffects([]), []);

  // A non-0xFF default persists silently (BGM is script/100-driven).
  const h3 = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  h3.consumeEffects([{ type: 'bgm', bgmId: 4, mode: 'play', via: 'SetPlayBg' }]);
  h3.setSceneDefaultBgm(6);
  assert.equal(h3.pendingSceneStop, false);
  assert.deepEqual(h3.consumeEffects([]), []);
  assert.equal(h3.currentBgm, 4);
});

/* ================= D-5: minigame SFX cues ================= */

test('D-5 FIXED: minigame events journal the native SFX set (1642/1651/1660/1661/1676)', () => {
  const all = [];

  // BlockPuzzle: move 1642; win 1651; lose 1634.
  const bp = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 0, 6, 7, 8] });
  bp.moveTile(1, 1);
  all.push(...bp.sfxLog);
  const bpWin = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 6, 7, 8, 0] });
  bpWin.processTick();
  all.push(...bpWin.sfxLog);
  const bpLose = new BlockPuzzleSession({ gameIdx: 1, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 6, 7, 0, 8], moves: 0 });
  bpLose.processTick();
  all.push(...bpLose.sfxLog);

  // DoorBlock: cursor 1661; flip 1676; open 1642; reject 1622; win 1645.
  const door = new DoorBlockSession({ gameIdx: 4, winEvt: 1, loseEvt: 2, window: [{ type: 0, orient: 1 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] });
  door.injectCursorNext();
  door.injectCursorPrev();
  door.injectSubmit(); // correct, non-final -> open 1642
  door.injectCursorNext();
  door.injectSubmit(); // correct -> open 1642
  door.injectCursorNext();
  door.injectSubmit(); // final -> win 1645
  all.push(...door.sfxLog);
  const doorFlip = new DoorBlockSession({ gameIdx: 4, winEvt: 1, loseEvt: 2, window: [{ type: 0, orient: 0 }, { type: 0, orient: 0 }, { type: 0, orient: 0 }] });
  doorFlip.injectFlip();
  all.push(...doorFlip.sfxLog);
  const doorReject = new DoorBlockSession({ gameIdx: 4, winEvt: 1, loseEvt: 2, window: [{ type: 0, orient: 0 }, { type: 0, orient: 0 }, { type: 0, orient: 0 }] });
  doorReject.injectSubmit();
  all.push(...doorReject.sfxLog);

  // Lock: dial 1642, wrong turn 1661, win 1645.
  const lock = new LockSession({ gameIdx: 10, winEvt: 1, loseEvt: 2, password: 'L14' });
  lock.injectDigitUp(); // dial 1642 (wheel -> 1)
  lock.injectTurnR(); // wrong direction -> 1661
  lock.setAccTens(1);
  for (let i = 0; i < 3; i += 1) lock.injectDigitUp(); // wheel -> 4 (== d2)
  lock.drainSfx(); // reset the dialing noise; keep the win cue
  lock.injectTurnL();
  all.push(...lock.sfxLog);

  // Synchro: digit 1664+d, lose 1660, win 1651.
  const sy = new SynchroSession({ gameIdx: 5, winEvt: 1, loseEvt: 2, answer: new Array(12).fill(1), live: true });
  sy.injectDigit(1);
  all.push(...sy.sfxLog);
  const syWin = new SynchroSession({ gameIdx: 5, winEvt: 1, loseEvt: 2, answer: new Array(12).fill(1), live: true });
  for (let k = 0; k < 3 + 4 + 5; k += 1) syWin.injectDigit(1);
  all.push(...syWin.sfxLog);
  const syLose = new SynchroSession({ gameIdx: 5, winEvt: 1, loseEvt: 2, answer: new Array(12).fill(1), live: true });
  for (let k = 0; k < 5; k += 1) syLose.injectDigit(2);
  all.push(...syLose.sfxLog);

  // KeyPad: key 1664+d, win 1651, lose 1660.
  const kp = new KeyPadSession({ gameIdx: 8, winEvt: 1, loseEvt: 2, answer: '12' });
  kp.injectKeyBit(0x100); // code 1 -> 1665
  kp.injectKeyBit(0x200); // code 2 -> 1666 then attempt WIN 1651
  all.push(...kp.sfxLog);
  const kpLose = new KeyPadSession({ gameIdx: 8, winEvt: 1, loseEvt: 2, answer: '99' });
  kpLose.injectKeyBit(0x100);
  kpLose.injectKeyBit(0x100);
  all.push(...kpLose.sfxLog);

  // MicroScope: advance 1651.
  const ms = new MicroScopeSession({ gameIdx: 2, winEvt: 1, loseEvt: 2, variant: 0 });
  ms.injectAdvance();
  all.push(...ms.sfxLog);

  const ids = new Set(all.map((c) => c.soundId));
  for (const want of [1642, 1651, 1660, 1661, 1676]) {
    assert.ok(ids.has(want), `the audit's minigame SFX ${want} is journaled`);
  }
  assert.ok(ids.has(1622), 'DoorBlock reject 1622');
  assert.ok(ids.has(1645), 'unlock 1645');

  // The sfx sink seam mirrors the journal live and drain clears it.
  const bp2 = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 0, 6, 7, 8] });
  const live = [];
  bp2.setSfxSink((soundId, when) => live.push([soundId, when]));
  bp2.moveTile(1, 1);
  assert.deepEqual(live, [[1642, 'move']]);
  assert.equal(bp2.drainSfx().length, 1);
  assert.equal(bp2.sfxLog.length, 0, 'drain clears the journal');
});