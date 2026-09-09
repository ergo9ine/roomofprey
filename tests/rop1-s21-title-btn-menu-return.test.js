import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext, settle } from './helpers/s07-host.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';

// S21-R5B-01: Native QuitMenu_Select 0x5b9bc calls LoadFrame_setLoadWhat(5) (0x4d548).
// LoadFrame_Process 0x4d6d4 (what=5 arm at 0x4d758) releases game resources (0x3d224) and loads
// title background (0x4d4a0), then tails LoadFrame_Finalize (0x4d5fc). LoadFrame_Finalize installs
// MenuFrame_SetElementFunc (0x51ee4). TitleFrame_SetElementFunc (0x5dd44) is never called, so
// TitleFrame_Render (0x5e0fc) never runs and the title sprite counter does not advance.
// The shell title button (src/app.js:15817 titleBtn -> menuFromGame -> backToTitle({ mainMenu: true }))
// must not paint a TitleFrame frame or advance titleFrame beyond what the APK does.

const noop = () => {};

function fixture(pack = 1) {
  let titlePresents = 0;
  let titleRenders = 0;
  const listeners = {};
  const c = hostContext(['menuFromGame', 'runAction', 'backToTitle', 'drawTitle'], {
    GAME_PACK: { id: pack },
    TITLE_FRAME_COUNT: 2,
    screen: 'game',
    session: {
      gamePack: { id: pack },
      snapshot: () => ({ wait: null, mapId: 105 }),
      returnToMenu: () => {},
    },
    request: 1,
    gate: {
      issue: () => ++c.request,
      isCurrent: (token) => token === c.request,
    },
    titleFrame: 0,
    lastSnap: { wait: null },
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    mg: null,
    minimapController: { isOpen: () => false, forceClose: noop },
    nativeMenu: { isOpen: () => false },
    paused: false,
    halt: null,
    paintOwner: { busy: () => false, reset: noop },
    pendingActions: [],
    closeNativeMenuSilent: noop,
    detachChoiceOwner: noop,
    hideFrameError: noop,
    portraits: { reset: noop },
    placedSprites: { reset: noop },
    stopTimer: noop,
    destroyMinigame: noop,
    quickSaveGen: 0,
    quickSaveState: null,
    titleBtn: {
      hidden: false,
      addEventListener: (type, fn) => { listeners[type] = fn; },
      click: () => { listeners.click?.(); },
    },
    startBtn: { hidden: true },
    nextBtn: { hidden: true },
    pauseBtn: { hidden: true },
    liveEl: { textContent: '' },
    notify: noop,
    ensureTrack: noop,
    syncChrome: noop,
    refreshTitleMount: noop,
    syncTitleDestinationMusic: noop,
    requestTitlePaint: noop,
    buildInspector: noop,
    INSPECT: false,
    reportError: (err) => { throw err; },
    manifest: {},
    singleImage: () => ({ src: '', format: 'png' }),
    childItems: () => [],
    titleLayout: { background: null },
    titleOps: (frame) => [{ op: 'sprite', frame }],
    renderer: {
      render: async (plan) => {
        if (plan.screen === 'title') titleRenders++;
        return 'painted';
      },
      present: () => {
        titlePresents++;
      },
    },
    buildTitleMenu: () => {
      c.titleMenu = createNativeTitleMenu({ hasCheckpoint: false, endings: [], deferTitleDismiss: true });
    },
    dispatchTitleKey: noop,
  });

  // Wire titleBtn click listener as in src/app.js:15817
  c.titleBtn.addEventListener('click', () => {
    if (c.terminalOwnsCanvas() || c.hasTypedTerminalPending()) return;
    c.menuFromGame();
  });

  return {
    c,
    titlePresents: () => titlePresents,
    titleRenders: () => titleRenders,
  };
}

test('S21-R5B-01: menuFromGame returns to main menu without painting TitleFrame or advancing titleFrame', async () => {
  const h = fixture(1);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.titleFrame, 0);

  h.c.menuFromGame();
  await settle();

  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.titleMenu.state.view, 'main', 'loader5 destination is MenuFrame (main menu)');
  assert.equal(h.titlePresents(), 0, 'TitleFrame frame must not be presented on loader5 return');
  assert.equal(h.titleRenders(), 0, 'TitleFrame render must not be invoked on loader5 return');
  assert.equal(h.c.titleFrame, 0, 'title sprite counter must not advance on loader5 return');
});

test('S21-R5B-01: titleBtn click returns to main menu without painting TitleFrame or advancing titleFrame', async () => {
  const h = fixture(1);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.titleFrame, 0);

  h.c.titleBtn.click();
  await settle();

  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.titleMenu.state.view, 'main', 'loader5 destination is MenuFrame (main menu)');
  assert.equal(h.titlePresents(), 0, 'TitleFrame frame must not be presented on titleBtn click');
  assert.equal(h.titleRenders(), 0, 'TitleFrame render must not be invoked on titleBtn click');
  assert.equal(h.c.titleFrame, 0, 'title sprite counter must not advance on titleBtn click');
});

test('S21-R5B-01: genuine TitleFrame destination (mainMenu: false) still draws title and advances titleFrame', async () => {
  const h = fixture(1);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.titleFrame, 0);

  h.c.backToTitle();
  await settle();

  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.titleMenu.state.view, 'title', 'TitleFrame destination is splash');
  assert.equal(h.titlePresents(), 1, 'genuine TitleFrame return presents title frame');
  assert.equal(h.titleRenders(), 1, 'genuine TitleFrame return renders title ops');
  assert.equal(h.c.titleFrame, 1, 'genuine TitleFrame return advances titleFrame');
});

test('packs 2-6: backToTitle retains existing behavior', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    h.c.backToTitle({ mainMenu: true });
    await settle();
    assert.equal(h.titlePresents(), 1, `pack ${pack} presents title frame`);
  }
});
