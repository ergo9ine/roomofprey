import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

// MainFrame_setTouchPoint 0x6e0f4 keeps the first positive X (0x6e11c..0x6e130).
// MainMenu_Render 0x70c4c consumes it only at 0x70edc through
// MainMenu_checkTouchPoint 0x70afc: a new row is selected once (0x70b68) and
// OK (-5 at 0x70bf8) waits until that row is already current.
// StartMenu_Render 0x8ebb8 returns at 0x8ebd8 while paperMot != 0x11 and
// consumes one act at 0x8ed54.

const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', import.meta.url), 'utf8')));

function title(readyRef, opts = {}) {
  let ready = opts.initialReady ?? false;
  const native = {
    paint() {},
    key: () => 'menu',
    paintMenu() {},
    resetMenu() {},
    paintStart() {},
    openStart() {},
    startMoved() {},
    startReady: () => readyRef?.() ?? ready,
    paintConfirm() {},
    openConfirm() {},
    paintQuit() {},
    openQuit() {},
    quitReady: () => true,
  };
  const adapter = createRoP3TitleAdapter({
    session: {
      titleActivate: () => true,
      titleHasSave: () => opts.hasSave ?? false,
      titleOnPhase: () => {},
      titleReadData: () => ({ hasKg: opts.hasKg ?? false }),
      titleTouchSfx: () => {},
    },
    titleNative: native,
    touch: () => layouts,
    publish: () => {},
  });
  adapter.mount();
  adapter.handleKey('OK');
  return {
    adapter,
    setReady(value) { ready = value; },
  };
}

test('S22-03: two main-menu DOWNs before Render select help once and do not open it', async () => {
  const { adapter } = title();
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().menuSel, 0);
  assert.equal(adapter.handlePointer(120, 180), 'touch-pending');
  assert.equal(adapter.handlePointer(121, 180), 'touch-dropped');
  assert.equal(adapter.status().menuSel, 0);
  assert.equal(adapter.status().phase, 'menu');
  await adapter.tick();
  assert.equal(adapter.status().menuSel, 1);
  assert.equal(adapter.status().phase, 'menu');
});

test('S22-03: a Start tap during the opening paper is consumed once when paperMot is 0x11', async () => {
  let ready = false;
  const { adapter } = title(() => ready);
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.handlePointer(118, 229), 'touch-pending');
  assert.equal(adapter.status().startSel, 0);
  await adapter.tick();
  assert.equal(adapter.status().startSel, 0);
  assert.equal(adapter.status().phase, 'start');
  ready = true;
  await adapter.tick();
  assert.equal(adapter.status().startSel, 2);
  assert.equal(adapter.status().phase, 'start');
});

// RestartQ_OnMsgOpen 0x8c4e4 (0x8c54c..0x8c558 -> stuSetPage(6) 0x90154 ->
// MainFrame_ElementPointXY 0x6e298 -> MainFrame_initTouchPoint 0x6e1d8 +
// stuClear 0x8fe3c) clears any queued point/act when transitioning between
// same-phase confirm pages (restart -> restartQ).
test('S22-03: queued No tap on Restart is cleared when keyboard enters RestartQ before Render', async () => {
  const { adapter } = title(() => true, { hasSave: true, hasKg: true, initialReady: true });
  adapter.handleKey('OK'); // menu -> start (curSel = 1, continue)
  adapter.handleKey('up'); // curSel = 0 (restart)
  adapter.handleKey('OK'); // start -> confirm(restart)
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().confirmKind, 'restart');

  assert.equal(adapter.handlePointer(158, 288), 'touch-pending');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'confirm:restartQ');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().confirmKind, 'restartQ');

  await adapter.tick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().confirmKind, 'restartQ');

  // Fresh No tap on RestartQ (page 6 act 15002: [138,197)x[254,287)) still works on the next Render.
  assert.equal(adapter.handlePointer(158, 270), 'touch-pending');
  await adapter.tick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().confirmKind, null);
});

// MainMenu_OnMsgOpen 0x71368 and StartMenu_OnMsgOpen 0x8f04c install their
// touch pages through stuSetPage 0x90154 -> MainFrame_initTouchPoint 0x6e1d8,
// clearing stale touches across same-phase re-entry and unmount.
test('S22-03: same-phase re-entry and unmount discard queued title points', async () => {
  const { adapter } = title(() => true, { hasSave: true, hasKg: true, initialReady: true });
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().menuSel, 0);

  assert.equal(adapter.handlePointer(120, 180), 'touch-pending');
  adapter.returnToMainMenu({ full: 0 });
  await adapter.tick();
  assert.equal(adapter.status().menuSel, 0);

  assert.equal(adapter.handlePointer(120, 180), 'touch-pending');
  adapter.unmount();
  adapter.mount();
  await adapter.tick();
  assert.equal(adapter.status().menuSel, 0);

  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().startSel, 1);
  assert.equal(adapter.handlePointer(118, 229), 'touch-pending');
  adapter.returnToStartMenu();
  await adapter.tick();
  assert.equal(adapter.status().startSel, 1);
});

