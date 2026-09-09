import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROP5_HUD_FORM_ID,
  ROP5_HUD_MENUBUT,
  roP5HudTouchType,
  roP5HudMenuButGate,
  roP5HudMenuButVerdict,
  roP5HudMenuButFx,
} from '../src/ui/rop5/hud.js';
import { parseRoP5Form } from '../src/ui/rop5/forms.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');

test('[p5-S12] MenuBut is the shipped gameui reg 86 (0x4001, 100x100 at the origin)', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_0.bin')));
  const form = parseRoP5Form(bytes);
  const el = form.regOrder[ROP5_HUD_MENUBUT.reg];
  assert.equal(el.offset, ROP5_HUD_MENUBUT.blobOffset);
  assert.equal(el.idWord & 0xffff, ROP5_HUD_MENUBUT.idWord);
  assert.deepEqual({ x: el.x, y: el.y, w: el.w, h: el.h }, { x: 0, y: 0, w: 100, h: 100 });
  assert.deepEqual(ROP5_HUD_MENUBUT.rect, { x: 0, y: 0, w: 100, h: 100 });
  assert.equal(ROP5_HUD_FORM_ID, 1);
  assert.equal(ROP5_HUD_MENUBUT.handler, 0x14b778);
  assert.equal(ROP5_HUD_MENUBUT.sound, 0x11);
  const art = ROP5_HUD_MENUBUT.art;
  assert.deepEqual([art.rest.reg, art.appear.reg, art.closeOther.reg, art.closeMenu.reg, art.pressed.reg], [49, 50, 51, 52, 53]);
  assert.deepEqual([art.rest.dataIdx, art.appear.dataIdx, art.closeOther.dataIdx, art.closeMenu.dataIdx, art.pressed.dataIdx], [0, 1, 2, 4, 3]);
});

test('[p5-S12] touch types match CheckAreaTouchTypeState @0x1a067e', () => {
  assert.equal(roP5HudTouchType('press', true), 1);
  assert.equal(roP5HudTouchType('press', false), 1);
  assert.equal(roP5HudTouchType('moved', true), 1);
  assert.equal(roP5HudTouchType('moved', false), 2);
  assert.equal(roP5HudTouchType('release', true), 3);
  assert.equal(roP5HudTouchType('release', false), 4);
  assert.equal(roP5HudTouchType('cancelled', true), 0);
});

test('[p5-S12] the MenuBut gates fire in native order', () => {
  const base = { guestFlag: 0, tutoAvailable: 1, closeMode: -1, art: 'rest' };
  assert.equal(roP5HudMenuButGate(base), null);
  assert.equal(roP5HudMenuButGate({ ...base, guestFlag: 1 }), 'guest-flag @0x14b786');
  assert.equal(roP5HudMenuButGate({ ...base, tutoAvailable: 0 }), 'tutorial @0x14b792');
  assert.equal(roP5HudMenuButGate({ ...base, closeMode: 0 }), 'close-mode @0x14b79a');
  assert.equal(roP5HudMenuButGate({ ...base, art: 'appear' }), 'appear-shown @0x14b7a2');
  assert.equal(roP5HudMenuButGate({ ...base, art: 'closeMenu' }), 'close-menu-shown @0x14b7ac');
  assert.equal(roP5HudMenuButGate({ ...base, art: 'closeOther' }), 'close-other-shown @0x14b7b6');
  assert.equal(roP5HudMenuButGate({ ...base, art: 'pressed' }), null);
});

test('[p5-S12] verdicts: type 3 closes, 1 presses, 2/4 return to rest', () => {
  assert.deepEqual(roP5HudMenuButVerdict(3), { type: 3, art: 'closeMenu', closeThisForm: 0, sound: 0x11, consumed: true });
  assert.deepEqual(roP5HudMenuButVerdict(1), { type: 1, art: 'pressed', closeThisForm: null, sound: null, consumed: true });
  assert.deepEqual(roP5HudMenuButVerdict(2), { type: 2, art: 'rest', closeThisForm: null, sound: null, consumed: true });
  assert.deepEqual(roP5HudMenuButVerdict(4), { type: 4, art: 'rest', closeThisForm: null, sound: null, consumed: true });
  assert.deepEqual(roP5HudMenuButVerdict(0), { type: 0, art: null, closeThisForm: null, sound: null, consumed: true });
  assert.deepEqual(roP5HudMenuButFx('pressed'), {
    kind: 'sprite', stage: 'uiOverlay', role: 'hud-menubut', x: 0, y: 0,
    sprite: { setNo: 231, dataIdx: 3, cutIdx: 0 },
  });
});
