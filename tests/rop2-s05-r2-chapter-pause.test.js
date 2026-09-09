/** Pack 2 round-2 surface S05 — the world 0/3 arms pause the chapter clock.
 *
 * NATIVE GameFrame_KeyProc @0x44d3c:
 *   '0' arm @0x44f68: `mov r0,#1; bl GameFrame_TimerPause` (@0x430c0) then
 *       GameFrame_PlaytimePause(1) @0x44f74 and QuikSave_OnMsgOpen(0)
 *       @0x44f7c.
 *   '3' arm @0x44fbc: `mov r0,#1; bl GameFrame_TimerPause` @0x44fc0 then
 *       `mov r0,#1; bl QuickMenu_OnMsgOpen` @0x44fc8.
 * GameFrame_TimerPause @0x430c0 folds the running span into elapsed and sets
 * the paused byte (@0x43100-@0x4311c). QuickMenu_OnMsgOpen @0x7090c refuses a
 * hidden or foot (type 2) cursor at @0x7092c-@0x70940 and returns at
 * @0x7096c WITHOUT resuming. GameFrame_Process @0x458b4 only runs its
 * TimerPause(0) resume at @0x45948 on the next timer callback; that resume
 * just stamps a new start time, so the first returned frame charges ~0 ms.
 *
 * This is an original bug (a refused key still consumes one frame of the
 * chapter clock and can keep postponing the alarm/expiry poll), so the port
 * reproduces it. The test drives the production rop2GameFrameKeyArm from
 * src/app.js against a real pack-2 session whose shipped scene 126 armed the
 * three-minute chapter timer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';

import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

function hostFunction(name) {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} parses`);
  return APP_SOURCE.slice(found.start, found.end);
}

function keyArmHarness(boot) {
  const seen = [];
  const scope = {
    rop2VmFn: (name) => {
      const fn = boot.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2: { session: boot.session },
    canvas: { dataset: {} },
    rop2WorldQuikSave: () => { seen.push(['quicksave', boot.session.game.timer2.paused]); return 'quicksave:saving'; },
    rop2OpenQuickMenu: () => { seen.push(['quickmenu', boot.session.game.timer2.paused]); return 'quickmenu:refused'; },
    rop2IdleCursorReset: () => 'world:cursor-reset',
    rop2IdleSituEvent: async () => 'world:situ',
    openRoP2NativeMenu: async () => false,
    openRoP2ShortMenu: async () => 'menu',
  };
  const body = hostFunction('rop2GameFrameKeyArm');
  const arm = new Function('scope', `with (scope) { ${body} return rop2GameFrameKeyArm; }`)(scope);
  return { arm, seen };
}

test('S05-04: the 0 and 3 arms pause the chapter clock before their modal, even when the quick menu refuses', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(126); // shipped room 44: entry function arms op28 3 minutes
  settle(session);
  const timer = session.game.timer2;
  assert.equal(timer.limitMs, 180000, 'the shipped scene-126 entry armed the three-minute chapter');
  assert.equal(timer.paused, false, 'the idle room runs the clock');
  const { arm, seen } = keyArmHarness(boot);

  // '3' over an open door (the scene-126 entry opened doors 0 and 2): the
  // foot cursor makes QuickMenu_OnMsgOpen refuse at 0x70940. The pause lands
  // before the call and is not undone.
  assert.equal(arm(0x33), 'quickmenu:refused', 'the menu is refused');
  assert.deepEqual(seen.at(-1), ['quickmenu', true], 'TimerPause(1) ran before QuickMenu_OnMsgOpen');
  assert.equal(timer.paused, true, 'a refused 3 still leaves this frame paused');

  // The next idle GameFrame_Process resumes the chapter (@0x45948) and only
  // polls: the resume frame charges ~0 ms.
  const elapsedBeforeResume = timer.elapsedMs;
  session.tick(50);
  assert.equal(timer.paused, false, 'the next idle frame resumes the clock');
  assert.equal(timer.elapsedMs, elapsedBeforeResume, 'the resume frame charges ~0 ms, not a whole interval');

  // '0' (QuikSave) pauses before its modal too.
  assert.equal(arm(0x30), 'quicksave:saving', 'the world quicksave opens');
  assert.deepEqual(seen.at(-1), ['quicksave', true], 'TimerPause(1) ran before QuikSave_OnMsgOpen');
  assert.equal(timer.paused, true, 'the quicksave frame stays paused');
  assert.equal(session.tick(50).timer2.paused, false, 'the next idle frame resumes the clock again');
});
