/** [P3-S21-08] One native timer callback advances render-owned room state once.
 *
 *  Native: timerCB @0x7ea48 runs exactly one MainFrame_Process (@0x7ea68) and
 *  one MainFrame_Render (@0x7ea6c) per delivery, then re-arms the next
 *  callback (@0x7eaac). Objects_drawObject @0x83abc stores the SP_drawSprite
 *  result into resource+0x44 at @0x83f38-@0x83f3c, so a visible sprite cell
 *  steps only inside that single scheduled Map_drawMap — a browser repaint at
 *  display refresh must replay the frame, not advance it.
 *
 *  boot.renderRoom takes the host's scheduled-frame id (`advanceToken`): the
 *  first paint of a frame advances, later paints with the same id replay.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';
import { scheduledHost } from './helpers/rop3-s21-host.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const source = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function recordDraws(renderer) {
  const calls = [];
  const ctx = renderer.ctx;
  for (const name of ['drawImage', 'putImageData']) {
    const original = ctx[name];
    ctx[name] = function(image, ...args) {
      calls.push([name, image?.__id ?? null, image?.width, image?.height, ...args]);
      return original?.call(this, image, ...args);
    };
  }
  return calls;
}

async function animatedRoom() {
  const fixture = await bootPack3();
  const s = fixture.boot.session;
  s.resetRoP3Run();
  s.enterMap(105); // shipped animated room 107
  for (let i = 0; s.wait === 'screenFx' || s.wait === 'dialogue'; i += 1) {
    assert.ok(i < 100);
    if (s.wait === 'dialogue') s.advanceDialogue();
    s.tick(50);
  }
  while ((s._mainFrameCount | 0) % 4 !== 0) s.tick(50);
  await fixture.boot.syncSceneFromVm();
  return fixture;
}

test('renderRoom: same advanceToken replays, a new token advances the room frame', async () => {
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(6); // real served scene whose load has no entry event
  assert.equal(s.wait, null, 'scene 6 reaches room idle');
  s._mainFrameCount = 4;
  const r1 = await boot.renderRoom({ animate: true, advanceToken: 7 });
  const r2 = await boot.renderRoom({ animate: true, advanceToken: 7 });
  const r3 = await boot.renderRoom({ animate: true, advanceToken: 8 });
  assert.ok(r1.frameCount > 0, `the animated frame steps the room clock (${r1.frameCount})`);
  assert.equal(r2.frameCount, r1.frameCount,
    'an extra repaint inside the same scheduled frame advances nothing (timerCB runs once)');
  assert.equal(r3.frameCount, r1.frameCount + 1,
    'the next scheduled frame advances exactly once');
});

test('renderRoom: fractional tokens replay exact draw commands and advance on new tokens', async () => {
  // Objects_drawObject @0x83f38-0x83f3c draws/stores the current cell;
  // @0x83dc0-0x83dd0 increments it for the next native draw.
  const { boot, renderer } = await animatedRoom();
  const calls = recordDraws(renderer);
  let previous = 0;
  for (const token of [7, 7.25, 118.6666666667]) {
    calls.length = 0;
    const first = await boot.renderRoom({ animate: true, advanceToken: token });
    const commands = calls.splice(0);
    assert.ok(commands.length > 0);
    const replay = await boot.renderRoom({ animate: true, advanceToken: token });
    assert.equal(first.frameCount, previous + 1, 'new finite token advances exactly once');
    assert.equal(replay.frameCount, first.frameCount, 'same fractional token replays without advancing');
    assert.deepEqual(calls, commands, `token ${token} preserves the pre-increment draw stream`);
    previous = first.frameCount;
  }
});

test('renderRoom: cached draw plan preserves exact canvas commands on replay (no sprite cell step)', async () => {
  // Native: 0x83f38 SP_drawSprite + 0x83f3c stores to resource+0x44; post-draw 0x83dc0-0x83dd0
  // increments for the NEXT draw, so replaying must preserve the pre-increment draw plan.
  const { boot, renderer } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(105);
  while (s.wait === 'screenFx' || s.wait === 'dialogue') {
    if (s.wait === 'dialogue') s.advanceDialogue();
    s.tick(50);
  }
  await boot.syncSceneFromVm();
  s._mainFrameCount = 4;

  const calls = [];
  const ctx = renderer.ctx;
  const origPut = ctx.putImageData;
  const origDraw = ctx.drawImage;
  ctx.putImageData = function(...args) {
    calls.push(['putImageData', args[1], args[2], args[0]?.width, args[0]?.height]);
    return origPut ? origPut.apply(this, args) : undefined;
  };
  ctx.drawImage = function(...args) {
    calls.push(['drawImage', args[1], args[2], args[3], args[4]]);
    return origDraw ? origDraw.apply(this, args) : undefined;
  };

  try {
    await boot.renderRoom({ animate: true, advanceToken: 7 });
    const c1 = calls.slice();
    calls.length = 0;
    await boot.renderRoom({ animate: true, advanceToken: 7 });
    const c2 = calls.slice();
    assert.ok(c1.length > 0, 'draw commands were executed');
    assert.deepEqual(c2, c1, 'replay must preserve exact pre-increment draw stream');
  } finally {
    ctx.putImageData = origPut;
    ctx.drawImage = origDraw;
  }
});

test('renderRoom without a token keeps the oracle rule (every animated call advances)', async () => {
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(6);
  const r1 = await boot.renderRoom({ animate: true });
  const r2 = await boot.renderRoom({ animate: true });
  assert.equal(r2.frameCount, r1.frameCount + 1);
});

test('tokenless menu backdrop draws the stored next cell, not the scheduled replay cache', async () => {
  // GameMenu_OnMsgOpen @0x5915c draws Map_drawMap(0): a fresh draw reads
  // the resource+0x44 cell left by Objects_drawObject @0x83dc0-0x83dd0.
  const actual = await animatedRoom();
  const expected = await animatedRoom();
  const actualCalls = recordDraws(actual.renderer);
  const expectedCalls = recordDraws(expected.renderer);
  await actual.boot.renderRoom({ animate: true, advanceToken: 7.25, drawCursor: 0 });
  const scheduledCommands = actualCalls.splice(0);
  await expected.boot.renderRoom({ animate: true, drawCursor: 0 });
  expectedCalls.length = 0;
  const backdrop = await actual.boot.renderRoom({ animate: false, drawCursor: 0 });
  await expected.boot.renderRoom({ animate: false, drawCursor: 0 });
  assert.equal(backdrop.frameCount, 1, 'menu capture does not advance the room frame');
  assert.notDeepEqual(expectedCalls, scheduledCommands, 'the shipped animated object has a different next-cell draw');
  assert.deepEqual(actualCalls, expectedCalls, 'tokenless backdrop reads the current stored sprite cell');
});

for (const scene of [1, 105]) test(`production pump -> slice -> banner -> renderRoom advances once per callback in scene ${scene}`, async () => {
  // timerCB @0x7ea68/0x7ea6c runs one Process/Render. Browser repaints of
  // that same callback must retain its pre-increment Objects_drawObject plan.
  // [P3-S21-01] The Render belongs to an admitted delivery only
  // (MIDASKernelManager::timerLoop @0x9a810-@0x9a8f8 dispatches strictly when
  // now + 10 > deadline): a non-due rAF starts no banner paint of its own.
  const h = await scheduledHost({ scene });
  assert.equal(h.boot.session.wait, 'title', 'shipped entry reaches op62');
  let previousCallbacks = 0;
  for (let poll = 1; h.boot.session.game.titleBannerStep >= 0; poll += 1) {
    assert.ok(poll < 100, 'banner reaches its last frame');
    const startPaint = h.paints.length;
    const startCallbacks = h.callbacks.length;
    await h.pump(1000 + poll * 1000 / 60);
    const repaints = h.paints.slice(startPaint);
    if (h.callbacks.length === startCallbacks) {
      assert.equal(repaints.length, 0, 'no banner Render starts outside an admitted delivery');
      continue;
    }
    assert.ok(repaints.length > 0, 'banner repaint uses the real room renderer');
    const ids = new Set(repaints.map(p => p.token));
    assert.equal(ids.size, 1, 'slice and banner repaint share one scheduled-frame id');
    const callbacks = h.callbacks.length;
    assert.equal(repaints.at(-1).room.frameCount, callbacks,
      'each callback advances once, including the final banner frame');
    assert.equal(callbacks - previousCallbacks <= 1, true);
    previousCallbacks = callbacks;
  }
  assert.ok(h.callbacks.length >= 14, 'covers a full visible banner interval');
});

test('host wiring: the pump owns one advance id per scheduled frame and passes it to both painters', () => {
  // The callback sequence is published before the slice; re-arming the timer
  // afterwards cannot change the id observed by either painter.
  assert.match(source, /pumpState\._hostFrameSeq = \(pumpState\._hostFrameSeq \?\? 0\) \+ 1;/,
    'one new scheduled-frame id per timer callback');
  const publish = source.indexOf('pumpState._hostFrameSeq =');
  assert.ok(publish < source.indexOf('await rop3GameSlice();', publish), 'publish before the production slice');
  assert.match(source, /rop3\.renderRoom\(\{ animate: true, eventTop: !text, closeUp: true, advanceToken: rop3\.session\?\._hostFrameSeq \?\? 0 \}\)/,
    'dialogue/select frame paints pass the scheduled-frame id');
  assert.match(source, /rop3\.renderRoom\(\{ animate: true, closeUp: true, advanceToken: rop3\.session\?\._hostFrameSeq \?\? 0 \}\)/,
    'every room+band repaint passes the scheduled-frame id');
});
