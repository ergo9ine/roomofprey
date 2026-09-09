/** [P3-S21-16] EventMgr-owned frames draw no gameplay HUD band.
 *
 *  Native: EventMgr_Render @0x4bfe4 ticks the event (@0x4c024), draws Map(0)
 *  (@0x4c294), the event overlays/text/select, and drawTitle when its signed
 *  state is nonnegative (@0x4c190-@0x4c1a0). It contains NO call to
 *  GameFrame_drawGameBotUI @0x50cc8 or drawTimer @0x5129c — those are reached
 *  only from GameFrame_Render @0x51e10/@0x51e30 and MiniGame_Render @0x7dff4,
 *  plus the select renderer's own tail @0x49434. So an op62 banner / delay /
 *  effect frame shows Map + banner, never the button strip or chapter clock.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeHudBandDraw } from '../src/render/rop3/hud.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const source = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const shell = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const decodedIG = loadTouchLayouts(shell)['td/T_D_IG'];
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };

test('the band planner suppresses an EventMgr-owned frame (eventOwner)', () => {
  const live = describeHudBandDraw({ decodedIG, lcd: LCD });
  assert.equal(live.suppressed, false);
  assert.ok(live.ops.length > 0, 'a GameFrame frame paints the strip');
  const event = describeHudBandDraw({ decodedIG, lcd: LCD, eventOwner: true });
  assert.equal(event.suppressed, true, 'EventMgr_Render @0x4bfe4 has no drawGameBotUI call');
  assert.equal(event.reason, 'event');
  assert.deepEqual(event.ops, []);
  // The select renderer's own tail @0x49434 DOES call drawGameBotUI: the app
  // keeps select on the GameFrame band path (mode-1 is still gated by
  // selectPopupOpen @0x50cf8), so selectOwner must not be treated as an event.
  const select = describeHudBandDraw({ decodedIG, lcd: LCD, selectPopupOpen: true });
  assert.equal(select.suppressed, false);
  assert.ok(select.ops.length > 0, 'the right softkey arm survives a select');
});

test('host wiring: owner split, band/clock suppression and the EventMgr banner', () => {
  const bandStart = source.indexOf('    async function paintRoP3HudBandFromLoop() {');
  const bandEnd = source.indexOf('    let rop3DialogueBlinkFrame = 0;', bandStart);
  assert.ok(bandStart >= 0 && bandEnd > bandStart, 'paintRoP3HudBandFromLoop span');
  const band = source.slice(bandStart, bandEnd);
  assert.match(band, /const gameFrameOwner = Boolean\(rop3\.session\?\.situView \? rop3\.session\.situView\(\)\.gameFrame : \(midDrawGameFrame \|\| wait === null\)\);/);
  assert.match(band, /const selectOwner = !gameFrameOwner && wait === 'select';/);
  assert.match(band, /const eventOwner = !gameFrameOwner && !selectOwner;/);
  assert.match(band, /if \(eventOwner\) \{[\s\S]{0,400}?d\.rop3HudPaint = `band:suppressed:\$\{wait \?\? 'event'\}`;[\s\S]{0,400}?d\.rop3ClockPaint = `strip:suppressed:\$\{wait \?\? 'event'\}`;[\s\S]{0,200}?paintBanner\(\);[\s\S]{0,20}?return;/,
    'event frames keep only the banner (EventMgr_Render @0x4c1a0)');
  assert.match(band, /if \(gameFrameOwner\) \{[\s\S]{0,500}?paintChapterClock\(renderer\.ctx/,
    'drawTimer @0x5129c runs only on GameFrame_Render frames');
});

test('event-to-idle completion: final EventMgr frame draws no HUD; following frame paints GameFrame HUD', async () => {
  // Native: 0x4c024 calls EventMgr_tickEvent, 0x4c028 cmp r0, #0 -> 0x4c02c beq 0x4c248
  // returns before drawing Map or HUD. GameFrame_Render @0x51e10 runs on the following frame.
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(1); // shipped scene 1
  for (let i = 0; i < 21; i += 1) s.tick(50);
  assert.equal(s.wait, 'title');
  assert.equal(s.situView().gameFrame, false);

  // Tick 22: event finishes (wait: 'title' -> null)
  const waitBefore = s.wait;
  s.tick(50);
  assert.equal(waitBefore, 'title');
  assert.equal(s.wait, null, 'event completed on tick 22');
  assert.equal(s._frameWasEvent, true, 'frame completed an event');
  assert.equal(s.situView().gameFrame, false, 'gameFrame is false: EventMgr_Render returns without drawing');

  // Tick 23: installed owner frame (GameFrame_Render)
  s.tick(50);
  assert.equal(s._frameWasEvent, false);
  assert.equal(s.situView().gameFrame, true, 'following frame installs GameFrame_Render');
});
