import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import {
  OPTION_FPS,
  advanceOwner,
  createMenuOwner,
  createOptionsMenu,
  isLiveFor,
  optionRowZone,
  optionsKey,
  optionsTouch,
  restampState,
} from '../src/ui/native-secondary-menu.js';
import { optionsPlan } from '../src/render/native-secondary-menu.js';
import { secondaryTabIconDecision } from '../src/render/native-menu-overview.js';
import { PROFILE_KEY, createProfile, loadProfile, storeProfile } from '../src/storage/profile.js';
import { getRtcm } from '../src/resources/native-menu-text.js';

// Approved ROP1-B104 (S15-01, round 9), narrowed to the cancel keys by
// S24-V01 (round 22):
// - OptionMenu_SynchOptSel @ 0x5a7bc (called from OptionMenu_OnMsgOpen @ 0x5a92c)
//   copies _iOptionSel[0..4] (0x90ecc) into _iOptBefSel[0..4] (0x90ec4) on open,
//   but the APK never reads _iOptBefSel again.
// - OptionMenu_keyLR @ 0x5afd4 mutates _iOptionSel[row] and tail-calls
//   OptionMenu_SetValue @ 0x5af54 (row 0 SM_SetVolume @ 0x5c4dc, row 1
//   SM_SetPlayBGM @ 0x5c2c0, row 2 SM_SetPlayEff @ 0x5c280, row 3
//   MyTimer_changeDefaultFps @ 0x56720, row 4 _iOptionSel[4]).
// - OptionMenu_KeyPressed @ 0x5b160 sends CLR (-16 at 0x5b180), OK (-5 at
//   0x5b1ac, '5' at 0x5b294) and the cancel touch (OptionMenu_checkTouchPoint @
//   0x5a814 -> MainFrame_checkPointCancel @ 0x4dc94 -> key -16) to 0x5b31c,
//   calling OptionMenu_SaveFile @ 0x5b0bc with current _iOptionSel.
// - Pack 1 correction ROP1-B104 (S24-V01: cancel KEYS only): CLR/Escape
//   restores _iOptBefSel, re-applies OptionMenu_SetValue across rows 0..4 and
//   saves; OK, the cancel-icon touch and the notebook tab switch keep the
//   edited values (the APK touch UI has no OK control); ROP1-B10 write-failure
//   handling continues to keep session RAM values, close normally and notify
//   once for both paths.

const HOST_NAMES = [
  'secondaryRtcm',
  'sanitizeOptionValues',
  'applyOptionsLive',
  'isOptionsAudioHeld',
  'setBgmEnabled',
  'stopBgmPlayback',
  'setGameFps',
  'unionEndingBytes',
  'liveVmEndingBytes',
  'commitOptionsTransaction',
  'volumeLevelFromPercent',
  'runOptionIntents',
  'openSecondary',
  'closeSecondary',
  'secondaryKeyCode',
  'secondaryKey',
  'secondaryTouchAt',
  'secondaryCancel',
  'secondaryTabIconTo',
  'runSecondaryEffect',
  'secondaryOptionsCommit',
  'secondaryRenderPoint',
  'stageAcceptedOptionsTouch',
  'commitSecondaryRenderPoint',
  'buildSecondaryPlan',
  'paintTitleMenuOverlay',
  'commitMenuComposition',
];

function createOptionsHost({
  packId = 1,
  phase = 'nogame',
  initialOptions = [4, 0, 0, 2, 0],
  initialEndings = [0b00000101, 0b10000000, 0],
  liveEndings = [0, 0b00000010, 0b00100000],
  didAgreeSmsCnt = 1,
  failFromWrite = Infinity,
} = {}) {
  const data = new Map();
  let writes = 0;
  let failStorage = false;
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
      writes += 1;
      if (failStorage || writes >= failFromWrite) throw new Error('quota');
      data.set(key, value);
    },
    removeItem: key => data.delete(key),
  };
  const saved = storeProfile(storage, createProfile({
    options: initialOptions,
    endings: initialEndings,
    didAgreeSmsCnt,
  }));
  writes = 0;
  const liveProfile = createProfile({
    options: [...saved.options],
    endings: [...liveEndings],
    didAgreeSmsCnt,
  });
  const periods = [166, 100, 71, 55, 45];
  const events = [];
  const plansPainted = [];
  let outerTab = 3;
  let menuOpen = phase === 'ingame';

  const c = hostContext(HOST_NAMES, {
    GAME_PACK: { id: packId, audio: {} },
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    OPTION_FPS,
    OPTION_FPS_PERIODS: periods,
    GAME_TICK_MS: 55,
    gameTickMs: periods[initialOptions[3]],
    lastTick: 9000,
    volume: initialOptions[0],
    bgmEnabled: initialOptions[1] === 0,
    sfxEnabled: initialOptions[2] === 0,
    textRevealMode: initialOptions[4] === 1 ? 'word' : 'basic',
    muted: false,
    playingBgmKey: phase === 'nogame' ? 'bgm:8' : 'bgm:3',
    bgmPlayOk: true,
    screen: phase === 'nogame' ? 'title' : 'game',
    request: 1,
    gate: { isCurrent: token => token === c.request },
    catalogs: {},
    getRtcm,
    profile: saved,
    localStorage: storage,
    storeProfile,
    currentProfileSafe: () => c.profile,
    session: {
      gamePack: { id: packId },
      getProfile: () => liveProfile,
      snapshot: () => ({ mapId: 0, status: 'done', wait: null }),
    },
    lastSnap: { mapId: 0, status: 'done', wait: null },
    halt: null,
    audioOwner: {
      setVolume: value => { c.volume = value; },
      stopBgm: () => { events.push('stop-bgm'); },
      markRoomTransition: () => { events.push('free-bgm'); },
    },
    previewMenuSound: () => { events.push('preview-eff04'); },
    unlockAudio: () => { events.push('unlock-audio'); },
    syncTitleDestinationMusic: (prev, next) => { events.push(`sync-title-bgm:${prev}->${next}`); },
    notify: message => { events.push(`notify:${message}`); },
    reportError: error => { throw error; },
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    titleMount: null,
    lastTitleSuspended: false,
    lastPanelSig: null,
    rankingOverlay: null,
    exitOverlay: null,
    titlePaintBusy: false,
    titlePaintWanted: false,
    pendingOverviewMenuPoint: null,
    transferDraft: null,
    armedCombineSlot: null,
    menuAcquireGen: 0,
    menuAcquireQueue: [],
    menuPaintIdentity: { epoch: 1, rev: 1, seq: 1 },
    createMenuOwner,
    advanceOwner,
    restampState,
    createOptionsMenu,
    optionsKey,
    optionsTouch,
    optionsPlan,
    isLiveFor,
    secondaryTabIconDecision,
    secondarySourceIngame: () => ({
      options: Object.freeze([...c.profile.options]),
      endings: Object.freeze([...c.unionEndingBytes(c.profile.endings, liveProfile.endings)]),
    }),
    ensureSecondaryLayer: () => null,
    focusSecondaryLeaf: () => {},
    focusTitleSelection: () => {},
    refreshTitleMount: () => {},
    syncChrome: () => {},
    requestTitlePaint: () => { events.push('request-title-paint'); },
    requestMenuPaint: () => { events.push('request-menu-paint'); },
    nativeTitleReturnOwnsInput: () => false,
    choiceTabAvailable: (_snap, tab) => tab >= 0 && tab <= 4,
    resetOverviewPresentation: () => { events.push('reset-overview'); },
    handleMenuEffect: effect => { events.push(`menu-effect:${effect?.type ?? 'none'}`); },
    nativeMenu: {
      isOpen: () => menuOpen,
      close: () => { menuOpen = false; },
      syncExternal: () => {},
      touchTab: tab => {
        outerTab = tab;
        return { type: 'tab', tab };
      },
      snapshot: () => ({ open: menuOpen, epoch: 1, rev: 1, tab: outerTab, notice: null, noticeKind: null }),
    },
    titleMenu: {
      state: { view: 'main', anim: 1 },
      isCurrentPlan: () => true,
      paintIdentity: () => ({}),
      consumePaintIntent: () => null,
      commitPaint: () => c.titleMenu.state,
    },
    sprites: new Map(),
    buildTitleMenuPlan: () => ({ ops: [] }),
    prepareAndPaintMenu: async () => 'painted',
    resolveTitleArt: async () => ({}),
    nogameNotebookOps: () => [],
    paintMenuPlan: () => {},
    paintSecondaryOverlay: async () => {
      const point = c.secondaryRenderPoint();
      const plan = c.buildSecondaryPlan(point);
      if (plan) plansPainted.push(plan);
      return { status: 'painted', point };
    },
    itemMenuRenderPoint: () => null,
    charSelRenderPoint: () => null,
    paintNativeMenu: () => {},
    assertSecondaryArtReady: () => {},
    secondaryCanvasAdapter: () => ({}),
    paintPlan: (_adapter, plan) => { plansPainted.push(plan); },
    stampMenuPaintIdentity: () => {},
    menuTransferDisabled: () => false,
    renderer: {
      present: () => { events.push('present'); },
      font: { drawGlyph: () => {} },
    },
  });

  return {
    c,
    storage,
    liveProfile,
    events,
    plansPainted,
    get writes() { return writes; },
    get outerTab() { return outerTab; },
    setFailStorage(flag) { failStorage = flag; },
    paintIngameFrame() {
      return c.commitMenuComposition({
        epoch: 1,
        rev: 1,
        tab: outerTab,
        acquireGen: 0,
        acquireHead: null,
        secondary: c.secondary,
        secondaryPre: c.secondary ? { status: 'ready', live: c.secondary.owner, groups: {} } : null,
        ops: [],
        assets: {},
        texts: [],
      }, c.request);
    },
  };
}

function editAllFiveRowsByKey(h) {
  // Initial [5, 0, 0, 2, 0] -> edited [0, 1, 1, 3, 1] across rows 0..4 (row 0 toggles 5 <-> 0).
  h.c.secondaryKey('right'); // row 0: 5 -> 0 (Sound OFF)
  h.c.secondaryKey('down');
  h.c.secondaryKey('right'); // row 1: 0 -> 1 (BGM OFF)
  h.c.secondaryKey('down');
  h.c.secondaryKey('right'); // row 2: 0 -> 1 (SFX OFF)
  h.c.secondaryKey('down');
  h.c.secondaryKey('right'); // row 3: 2 -> 3 (71ms -> 55ms)
  h.c.secondaryKey('down');
  h.c.secondaryKey('right'); // row 4: 0 -> 1 ('basic' -> 'word')
}

test('S15-01 (ROP1-B104): keyboard CLR and secondaryCancel revert all 5 rows to _iOptBefSel and persist', async () => {
  const entry = [5, 0, 0, 2, 0];
  const edited = [0, 1, 1, 3, 1];
  const expectedEndings = [0b00000101, 0b10000010, 0b00100000];

  for (const phase of ['nogame', 'ingame']) {
    for (const cancelMode of ['key-clr', 'host-cancel']) {
      const h = createOptionsHost({ phase, initialOptions: entry });
      assert.equal(h.c.openSecondary('options', { phase }), true);
      assert.deepEqual([...h.c.secondary.leaf.before], entry, 'OptionMenu_SynchOptSel 0x5a7bc snapshots entry values');

      editAllFiveRowsByKey(h);
      assert.deepEqual([...h.c.secondary.leaf.values], edited);
      assert.deepEqual(loadProfile(h.storage).options, edited, 'per-key OptionMenu_SaveFile 0x5b0bc persisted live edits');
      assert.equal(h.c.volume, 0);
      assert.equal(h.c.bgmEnabled, false);
      assert.equal(h.c.sfxEnabled, false);
      assert.equal(h.c.gameTickMs, 55);
      assert.equal(h.c.textRevealMode, 'word');

      const writesBeforeCancel = h.writes;
      h.plansPainted.length = 0;

      if (cancelMode === 'key-clr') {
        h.c.secondaryKey('cancel');
      } else {
        h.c.secondaryCancel();
      }

      assert.equal(h.c.secondary, null, `${phase}/${cancelMode} closes Options`);
      assert.equal(h.writes, writesBeforeCancel + 1, `${phase}/${cancelMode} writes reverted snapshot once on exit`);
      assert.deepEqual(Array.from(h.c.profile.options), entry);
      assert.deepEqual(Array.from(h.liveProfile.options), entry);
      const stored = loadProfile(h.storage);
      assert.deepEqual(stored.options, entry, `${phase}/${cancelMode} persists restored _iOptBefSel to storage`);
      assert.deepEqual(stored.endings, expectedEndings, 'packed _switchEnd[0..2] preserved');
      assert.equal(stored.didAgreeSmsCnt, 1, '_iDidAgreeSmsCnt (ot+8) preserved');

      // OptionMenu_SetValue 0x5af54 re-applied across all 5 rows without preview EFF04:
      assert.equal(h.c.volume, 5);
      assert.equal(h.c.bgmEnabled, true);
      assert.equal(h.c.sfxEnabled, true);
      assert.equal(h.c.gameTickMs, 71);
      assert.equal(h.c.textRevealMode, 'basic');
    }
  }
});

test('S15-01 (ROP1-B104): normal exits (OK confirm and notebook tab-icon switch) keep edited option values', () => {
  const entry = [5, 0, 0, 2, 0];
  const edited = [0, 1, 1, 3, 1];

  for (const phase of ['nogame', 'ingame']) {
    const h = createOptionsHost({ phase, initialOptions: entry });
    assert.equal(h.c.openSecondary('options', { phase }), true);
    editAllFiveRowsByKey(h);
    const writesBeforeOk = h.writes;
    h.c.secondaryKey('confirm'); // OptionMenu_KeyPressed 0x5b1ac / 0x5b294 -> 0x5b31c
    assert.equal(h.c.secondary, null);
    assert.equal(h.writes, writesBeforeOk + 1);
    assert.deepEqual(loadProfile(h.storage).options, edited);
    assert.deepEqual(Array.from(h.c.profile.options), edited);
    assert.deepEqual(Array.from(h.liveProfile.options), edited);
    assert.equal(h.c.volume, 0);
    assert.equal(h.c.bgmEnabled, false);
    assert.equal(h.c.sfxEnabled, false);
    assert.equal(h.c.gameTickMs, 55);
    assert.equal(h.c.textRevealMode, 'word');
  }

  // In-game notebook tab-icon switch (OptionMenu_checkTouchPoint 0x5a814 -> 0x5a8cc):
  // row touch already saved edited value; switching to tab 1 keeps the edited value.
  const ingame = createOptionsHost({ phase: 'ingame', initialOptions: entry });
  assert.equal(ingame.c.openSecondary('options', { phase: 'ingame' }), true);
  const row0 = optionRowZone('ingame', 0);
  ingame.c.secondaryTouchAt(row0.x + 2, row0.y + 2); // selected row 0: 5 -> 0
  assert.equal(ingame.paintIngameFrame(), 'painted');
  assert.deepEqual(loadProfile(ingame.storage).options, [0, 0, 0, 2, 0]);

  ingame.c.secondaryTouchAt(20, 95 + 22); // tab 1 icon
  assert.equal(ingame.paintIngameFrame(), 'painted');
  assert.equal(ingame.c.secondary, null);
  assert.equal(ingame.outerTab, 1);
  assert.deepEqual(loadProfile(ingame.storage).options, [0, 0, 0, 2, 0]);
  assert.equal(ingame.c.volume, 0);
});

// S24-V01: OptionMenu_checkTouchPoint 0x5a814 calls MainFrame_checkPointCancel
// 0x4dc94, which sends key -16 through the installed key callback; entry 0 of
// the OptionMenu_KeyPressed 0x5b160 jump table (0x5b180) branches to 0x5b31c =
// OptionMenu_SaveFile 0x5b0bc with the live _iOptionSel, then leaves through
// MenuFrame_SetElementFunc 0x51ee4 (title) / GMenuFrame_SetElementFunc 0x3af28.
// The APK touch UI has no OK control, so this is its only touch exit.
test('S24-V01: the cancel-icon touch commits the edited values like the OK key', async () => {
  const entry = [5, 0, 0, 2, 0];
  const edited = [0, 1, 1, 3, 1];

  for (const phase of ['nogame', 'ingame']) {
    const h = createOptionsHost({ phase, initialOptions: entry });
    assert.equal(h.c.openSecondary('options', { phase }), true);
    editAllFiveRowsByKey(h);
    assert.deepEqual([...h.c.secondary.leaf.values], edited);
    const writesBeforeExit = h.writes;
    h.plansPainted.length = 0;

    h.c.secondaryTouchAt(230, 390); // MainFrame_checkPointCancel 0x4dc94: (188,368,50,30)
    const status = phase === 'nogame'
      ? await h.c.paintTitleMenuOverlay(h.c.request)
      : h.paintIngameFrame();
    assert.equal(status, 'painted');

    const paintedBars = h.plansPainted.at(-1)?.ops.find(op => op.op === 'step-bars');
    assert.deepEqual(
      paintedBars?.bars.map(b => b.filled),
      [true, true, true, true, false],
      `${phase}: OptionMenu_drawBg 0x5aee8->0x5ac40 paints the edited speed index 3 on the retiring touch frame`,
    );
    assert.equal(h.c.secondary, null, `${phase}: the cancel-icon touch leaves Options`);
    assert.equal(h.writes, writesBeforeExit + 1, `${phase}: exactly one save on the touch exit`);
    assert.deepEqual(Array.from(h.c.profile.options), edited, `${phase}: live _iOptionSel kept`);
    assert.deepEqual(Array.from(h.liveProfile.options), edited);
    assert.deepEqual(loadProfile(h.storage).options, edited, `${phase}: edited _iOptionSel persisted`);
    assert.equal(h.c.volume, 0);
    assert.equal(h.c.bgmEnabled, false);
    assert.equal(h.c.sfxEnabled, false);
    assert.equal(h.c.gameTickMs, 55);
    assert.equal(h.c.textRevealMode, 'word');
  }

  // The cancel KEYS keep the Approved ROP1-B104 restore (unchanged from base).
  const keyHost = createOptionsHost({ phase: 'nogame', initialOptions: entry });
  assert.equal(keyHost.c.openSecondary('options', { phase: 'nogame' }), true);
  editAllFiveRowsByKey(keyHost);
  keyHost.c.secondaryKey('cancel');
  assert.equal(keyHost.c.secondary, null);
  assert.deepEqual(loadProfile(keyHost.storage).options, entry);
  assert.equal(keyHost.c.bgmEnabled, true);
});

test('S15-01 + ROP1-B10: failed options write keeps restored values on Cancel and edited values on OK, closes and notifies once', async () => {
  const entry = [5, 0, 0, 2, 0];
  const edited = [0, 1, 1, 3, 1];

  for (const phase of ['nogame', 'ingame']) {
    for (const exit of ['ok', 'clr', 'touch']) {
      const h = createOptionsHost({ phase, initialOptions: entry });
      const originalRaw = h.storage.getItem(PROFILE_KEY);
      assert.equal(h.c.openSecondary('options', { phase }), true);
      h.setFailStorage(true);
      editAllFiveRowsByKey(h);
      assert.equal(h.events.filter(e => e === 'notify:설정을 저장하지 못했습니다').length, 0);

      if (exit === 'ok') {
        h.c.secondaryKey('confirm');
      } else if (exit === 'clr') {
        h.c.secondaryKey('cancel');
      } else {
        h.c.secondaryTouchAt(230, 390);
        const status = phase === 'nogame'
          ? await h.c.paintTitleMenuOverlay(h.c.request)
          : h.paintIngameFrame();
        assert.equal(status, 'painted');
      }

      // S24-V01: the cancel-icon touch (exit 'touch') commits like OK; only
      // the CLR key restores the entry values.
      const expected = exit === 'clr' ? entry : edited;
      assert.equal(h.c.secondary, null);
      assert.equal(h.storage.getItem(PROFILE_KEY), originalRaw, 'persistent bytes untouched when all setItem calls fail');
      assert.deepEqual(Array.from(h.c.profile.options), expected);
      assert.deepEqual(Array.from(h.liveProfile.options), expected);
      assert.equal(h.c.volume, expected[0]);
      assert.equal(h.c.bgmEnabled, expected[1] === 0);
      assert.equal(h.c.sfxEnabled, expected[2] === 0);
      assert.equal(h.c.gameTickMs, exit === 'clr' ? 71 : 55);
      assert.equal(h.c.textRevealMode, exit === 'clr' ? 'basic' : 'word');
      assert.equal(h.events.filter(e => e === 'notify:설정을 저장하지 못했습니다').length, 1);
    }
  }
});

test('S15-01: packs 2-6 secondaryOptionsCommit and secondaryCancel keep their existing behaviour unchanged', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = createOptionsHost({ packId, phase: 'nogame', initialOptions: [5, 0, 0, 2, 0] });
    assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
    h.c.secondary.leaf = optionsKey(h.c.secondary.leaf, 6).state; // 5 -> 0 on leaf
    h.c.secondaryCancel();
    assert.equal(h.c.secondary, null);
    assert.deepEqual(loadProfile(h.storage).options, [0, 0, 0, 2, 0]);
  }
});
