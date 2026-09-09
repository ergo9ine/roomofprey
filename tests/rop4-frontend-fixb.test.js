/** Pack-4 front-end / room-input fixes pinned against the native code:
 *  - SoundMgr::IsBGSound @0xc90e0 (`cmp (id-0x63c)<<16, 0x150000` => 22 BGM ids) vs IsEffSound @0xc90fc (0x41 ids from 0x652);
 *  - FS_Option_All_Setting @0x8cdc4 (the stored speed byte sets SDKConfig::setMaxFPS: table {15,20,30,40,50}, default byte 2 -> 30 fps);
 *  - the letterbox bars feed the front-end pointer handlers (GameSurface.onTouchEvent clamps to the surface);
 *  - GameFrame::PreRender @0x965d0 draws DrawMapSetBack on its state-3 arm only; ACTION_CANCEL is a release at the event point. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { makeHost } from './helpers/rop4-ui-host.js';

test('framehost: SFX ids 0x652..0x692 are effects, BGM ids are 0x63c..0x651', () => {
  const host = makeHost();
  host.options[1] = 0; // BGM off: a BGM id is gated, an effect id is not marked as BGM
  host.playSound(0x692, -1, 0);
  assert.equal(host.sound.bgm, 0);
  host.options[1] = 1;
  host.playSound(0x692, -1, 0);
  assert.equal(host.sound.bgm, 0, '0x692 is an effect: never the loop-BGM flag');
  host.playSound(0x651, -1, 0);
  assert.equal(host.sound.bgm, 1, '0x651 is the last BGM id');
  host.stopSound();
  host.playSound(0x652, -1, 0);
  assert.equal(host.sound.bgm, 0);
});

test('framehost: boot fps is the default speed byte (30) and optionAllSetting re-applies stored bytes', () => {
  const host = makeHost();
  assert.equal(host.fps, 30);
  host.options[8] = 3;
  host.takeRequests();
  host.optionAllSetting();
  assert.equal(host.fps, 40);
  assert.ok(host.takeRequests().some((r) => r[0] === 'SetMaxFPS' && r[1] === 40));
  host.options[8] = 0;
  host.optionAllSetting();
  assert.equal(host.fps, 15);
});

const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('app.js: SFX range, DrawMapSetBack gate, cancel-as-release, HUD pump period (source pins)', () => {
  const app = src('src/app.js');
  assert.ok(!/<= 0x150\b/.test(app), 'no BGM test with the 0x150 range');
  assert.match(app, /if \(bg >= 0 && bg <= 0x15\) \{/);
  assert.match(app, /hudF\.state !== 3\) \{ rop4MapSetBackFrame = null; return; \}/);
  assert.match(app, /for \(const entry of rop4Gesture\.cancel\(\)\) void onRoP4CanvasRelease\(event, entry\)/, 'cancel releases EACH id at its last tracked XY (mid 181)');
  assert.match(app, /onBar\(\(e\) => onRoP4CanvasCancel\(e\)\)/);
  assert.match(app, /setInterval\(rop4HudTick, rop4HudPeriod\)/);
  assert.ok(!/setInterval\(rop4HudTick, 25\)/.test(app));
  assert.match(src('src/ui/rop4/frontmount.js'), /fe\.host\.optionAllSetting\(\)/);
});

test('frontmount: letterbox-bar pointers reach the frame handlers; handlers never throw out of the listener', () => {
  const fm = src('src/ui/rop4/frontmount.js');
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) assert.match(fm, new RegExp(`add\\(document, '${t}', onBar\\(`));
  assert.match(fm, /const onDown = guarded\(onDownRaw\)/);
  assert.match(fm, /const onUp = guarded\(onUpRaw\)/);
});
