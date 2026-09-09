import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { cameraInputHost, cameraInputCommands, CAMERA_INPUT_CASES } from '../tools/rop-audit/rop1-camera-input-cpu-audit.mjs';
import { makeS05Host } from './helpers/s05-input-host.js';

const source = readFileSync('src/app.js', 'utf8');
function earnedReservation() {
  const map = { id: 900, imageId: 0, doors: [], sprites: [], conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [] }, strings: { entries: [] } };
  const s = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 301, h: 176 } } });
  s.enterMap(900); s.moveCursorImmediate(249, 56, 'test'); s.endEventToIdle(); return s;
}
test('original ARM rejects every key before dispatch when camera state is nonzero', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x3d7ac, 0xeb004396], [0x3d7b0, 0xe3500000], [0x3d7b4, 0x1a000066]]) {
    assert.equal(native.read(at, 4).readUInt32LE(), word);
  }
  for (const plan of CAMERA_INPUT_CASES) {
    const commands = cameraInputCommands(plan);
    assert.ok(commands.every(c => !c.write));
    assert.ok(commands.some(c => c.call === 'MainFrame_KeyPressed' && c.args[0] === plan.key));
    assert.ok(commands.some(c => c.call === 'GameFrame_KeyProcess'));
  }
});
// GameFrame_KeyPressed 0x3dc8c stores during scrolling; KeyProcess 0x3d7b4 defers dispatch.
test('earned reservation retains confirm/menu in their slot while ticks finish', () => {
  for (const kind of ['ok', 'menu']) {
    const h = makeS05Host(); h.reserve();
    h.c.paintOwner.busy = () => true;
    if (kind === 'ok') h.c.advanceInput(); else h.c.openNativeMenu();
    assert.equal(h.session.nativeCursorInput.key.kind, kind);
    assert.equal(h.c.pendingActions.length, 0);
    h.c.paintOwner.busy = () => false;
    for (let i = 0; i < 13; i++) h.step();
    assert.equal(h.session.cursorCameraTarget, null);
    assert.equal(h.menu.isOpen(), kind === 'menu');
    assert.equal(h.session.nativeCursorInput.confirmation !== null, kind === 'ok');
  }
});


test('a later menu key replaces the stored key during camera movement and still waits for the glide', () => {
  // Approved ROP1-B88 (S05-01): KeyPressed 0x3dc8c stores during the glide; KeyProcess 0x3d7b4 still defers the open.
  const h = makeS05Host(); h.reserve();
  h.c.paintOwner.busy = () => true;
  h.c.advanceInput();
  assert.equal(h.c.openNativeMenu(), true);
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  assert.equal(h.menu.isOpen(), false);
  h.c.paintOwner.busy = () => false;
  for (let i = 0; i < 13; i++) h.step();
  assert.equal(h.session.cursorCameraTarget, null);
  assert.equal(h.menu.isOpen(), true);
});


test('EventMgr delay/dialogue/popup and choice reference owners are not camera-gated', () => {
  const base = earnedReservation().snapshot();
  for (const [wait, expected] of [['delay', 'delay'], ['dialogue', 'dialogue'], ['popup', 'popup']]) {
    const host = cameraInputHost(source, { ...base, wait }); host.run(-5); assert.ok(host.calls.includes(expected));
  }
  const choice = cameraInputHost(source, { ...base, wait: 'select', select: { id: 1, confirmed: false } }, { choiceOwner: null, consumeNativeChoicePoint: () => {} });
  choice.run(-16);
  const menu = choice.calls.find(x => Array.isArray(x) && x[0] === 'menu'); assert.ok(menu); assert.equal(menu[2].choiceRef, true);
});
test('existing modal/pause/mini owners stay authoritative; non-Pack1 snapshot stays interactive', () => {
  const s = earnedReservation();
  for (const options of [{ paused: true }, { mg: {} }, { nativeMenu: { isOpen: () => true } }]) {
    const host = cameraInputHost(source, s.snapshot(), options); host.run(-5); assert.deepEqual(host.calls, []);
  }
  s.gamePack = ROP2_PACK; const snap = s.snapshot(); assert.equal(Object.hasOwn(snap, 'cursorCameraTarget'), false);
  const host = cameraInputHost(source, snap); host.run(-5); assert.deepEqual(host.calls, ['confirm']);
});
