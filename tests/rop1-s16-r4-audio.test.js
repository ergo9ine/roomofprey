import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createOptionsMenu, optionsTouch } from '../src/ui/native-secondary-menu.js';

// S16-R4-01: Options touch audio timing parity with native libroomofprey1.arm32:
// - OptionMenu_Render (0x5af0c) calls OptionMenu_drawBg (0x5abec).
// - OptionMenu_drawBg 0x5ac38..0x5ac3c branches to touch check at 0x5aed4..0x5aee8
//   before drawing option rows.
// - OptionMenu_checkTouchPoint (0x5a814) calls OptionMenu_KeyPressed(-4) (0x5b160).
// - OptionMenu_KeyPressed at 0x5b314/0x5b350 calls SM_PlayMenu(0) (0x5c6b4),
//   which selects EFF04 at 0x5c6b8 and plays preview sound immediately.
// - Title Options Cancel branches at 0x5b348 to MenuFrame_SetElementFunc (0x51ee4),
//   whose 0x51f24..0x51f30 calls SM_loadBgSoundClip(8) and SM_PlayBg(1) to restart
//   BG08 immediately.
// - timerCB (0x56874) runs MainFrame_Render (0x56898) before CUSTOM_grpFlushLcd (0x568c4).
// All audio dispatches occur before LCD frame presentation.

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => (node.type === 'ExportNamedDeclaration' ? node.declaration : node));
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name
    || n?.declarations?.some(decl => decl.id?.name === name));
  assert.ok(node, `production declaration ${name}`);
  return source.slice(node.start, node.end);
}

function createOwner() {
  let rev = 0;
  let live = true;
  return {
    get rev() { return rev; },
    isLive: () => live,
    detach: () => { live = false; },
    advance: () => { rev++; },
  };
}

function fixture(pack = 1) {
  const trace = [];
  const owner = createOwner();
  const state = createOptionsMenu({ phase: 'nogame', options: [5, 0, 0, 3, 0], endings: [0, 0, 0], selectedRow: 2 });
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    screen: 'title',
    request: 1,
    rankingOverlay: null,
    exitOverlay: null,
    titlePaintBusy: false,
    titlePaintWanted: false,
    gate: { isCurrent: () => true },
    titleMenu: { state: { view: 'main', anim: 1 }, isCurrentPlan: () => true, paintIdentity: () => ({}), consumePaintIntent: () => null, commitPaint: () => c.titleMenu.state },
    secondary: { kind: 'options', phase: 'nogame', owner, leaf: state, renderPoint: null, returnTo: { type: 'title-main' } },
    renderer: {
      present: () => trace.push(['present']),
      font: { drawGlyph: () => {} },
    },
    sprites: new Map(),
    buildTitleMenuPlan: () => ({ ops: [] }),
    prepareAndPaintMenu: async () => 'painted',
    resolveTitleArt: async () => ({}),
    nogameNotebookOps: () => [],
    paintMenuPlan: () => {},
    paintSecondaryOverlay: async () => {
      const point = c.secondaryRenderPoint();
      return { status: 'painted', point };
    },
    syncTitleDestinationMusic: (prev, next) => {
      trace.push(['sync-bgm', prev, next]);
    },
    previewMenuSound: () => {
      trace.push(['preview-eff04']);
    },
    commitOptionsTransaction: (options, endings) => {
      trace.push(['commit-options', options, endings]);
      return { ok: true };
    },
    advanceOwner: (o) => o.advance(),
    restampState: (s, o) => ({ ...s, ownerRevision: o.rev }),
    syncChrome: () => {},
    lastPanelSig: null,
    choiceTabAvailable: () => false,
    secondaryTabIconTo: () => {},
    bgmEnabled: true,
    muted: false,
    setBgmEnabled: (on) => { c.bgmEnabled = on; },
    sfxEnabled: true,
    setGameFps: () => {},
    textRevealMode: 'basic',
    stopBgmPlayback: () => {},
    unlockAudio: () => { trace.push(['unlock-audio']); },
    closeSecondary: () => { c.secondary = null; trace.push(['close-secondary']); },
    openSecondary: () => {},
    requestTitlePaint: () => {},
    requestMenuPaint: () => {},
    refreshTitleMount: () => {},
    reportError: (err) => { throw err; },
    notify: (msg) => { trace.push(['notify', msg]); },
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    optionsTouch,
    nativeTitleReturnOwnsInput: () => false,
    nativeMenu: { snapshot: () => ({ open: true, epoch: 1, rev: 1, tab: 3 }) },
    menuAcquireGen: 0,
    menuAcquireQueue: [],
    itemMenuRenderPoint: () => null,
    charSelRenderPoint: () => null,
    paintNativeMenu: () => {},
    buildSecondaryPlan: () => ({ kind: 'options-menu', ops: [] }),
    isLiveFor: () => true,
    assertSecondaryArtReady: () => {},
    paintPlan: () => {},
    secondaryCanvasAdapter: () => ({}),
    menuPaintIdentity: { epoch: 1, rev: 1, seq: 1 },
    stampMenuPaintIdentity: () => {},
    session: { snapshot: () => ({}) },
    catalogs: {},
    menuTransferDisabled: () => false,
  });

  const extracted = [
    'secondaryRenderPoint',
    'stageAcceptedOptionsTouch',
    'commitSecondaryRenderPoint',
    'runOptionIntents',
    'runSecondaryEffect',
    'secondaryOptionsCommit',
    'paintTitleMenuOverlay',
    'commitMenuComposition',
  ].map(actual).join('\n');

  vm.runInContext(extracted, c);
  return { c, trace, owner };
}

// OptionMenu_drawBg 0x5aed4..0x5aee8 -> OptionMenu_KeyPressed(-4) 0x5b350
// calls SM_PlayMenu(0) -> EFF04 before CUSTOM_grpFlushLcd 0x568c4.
test('S16-R4-01 Title Options row touch issues preview EFF04 before present', async () => {
  const { c, trace } = fixture(1);
  c.secondary.renderPoint = Object.freeze({ x: 100, y: 205 }); // SFX row
  const status = await c.paintTitleMenuOverlay(1);
  assert.equal(status, 'painted');

  const eff04Idx = trace.findIndex(t => t[0] === 'preview-eff04');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  assert.ok(eff04Idx !== -1, 'preview-eff04 was called');
  assert.ok(presentIdx !== -1, 'present was called');
  assert.ok(eff04Idx < presentIdx, 'preview-eff04 called before present');
  assert.equal(trace.filter(t => t[0] === 'preview-eff04').length, 1, 'single-shot preview sound');
});

// OptionMenu_KeyPressed 0x5b31c calls OptionMenu_SaveFile 0x5b140 (UM_FileWrite)
// before 0x5b348 branches to MenuFrame_SetElementFunc 0x51ee4 (which loads and
// plays BG08 at 0x51f24..0x51f30) before CUSTOM_grpFlushLcd 0x568c4.
test('S16-R4-01 Title Options Cancel stages save < BG08 < present without duplicate write', async () => {
  const { c, trace } = fixture(1);
  c.secondary.renderPoint = Object.freeze({ x: 230, y: 390 }); // Cancel zone
  const status = await c.paintTitleMenuOverlay(1);
  assert.equal(status, 'painted');

  const commitOptionsIdx = trace.findIndex(t => t[0] === 'commit-options');
  const syncBgmIdx = trace.findIndex(t => t[0] === 'sync-bgm');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  const closeIdx = trace.findIndex(t => t[0] === 'close-secondary');

  assert.ok(commitOptionsIdx !== -1, 'commit-options was called');
  assert.ok(syncBgmIdx !== -1, 'sync-bgm was called');
  assert.ok(presentIdx !== -1, 'present was called');
  assert.ok(closeIdx !== -1, 'close-secondary was called');

  assert.ok(commitOptionsIdx < syncBgmIdx, 'commit-options called before sync-bgm (save < BG08)');
  assert.ok(syncBgmIdx < presentIdx, 'sync-bgm called before present (BG08 < present)');
  assert.ok(presentIdx < closeIdx, 'present called before close-secondary');
  assert.equal(trace.filter(t => t[0] === 'commit-options').length, 1, 'single-shot staged commit (no duplicate write)');
  assert.equal(trace.filter(t => t[0] === 'unlock-audio').length, 0, 'no duplicate unlockAudio');
  assert.equal(c.secondary, null, 'secondary overlay closed');
});

// OptionMenu_KeyPressed 0x5b31c calls OptionMenu_SaveFile 0x5b140 (UM_FileWrite)
// without checking the write return code, then 0x5b348 installs MenuFrame (BG08).
// Port ROP1-B10: storage write failure still proceeds with save < BG08 < present
// and single-shot save, and retains the post-present failure notification.
test('S16-R4-01 Title Options Cancel failed storage stages save < BG08 < present and retains failure notice', async () => {
  const { c, trace } = fixture(1);
  c.commitOptionsTransaction = (options, endings) => {
    trace.push(['commit-options', options, endings]);
    return { ok: false };
  };
  c.secondary.renderPoint = Object.freeze({ x: 230, y: 390 }); // Cancel zone
  const status = await c.paintTitleMenuOverlay(1);
  assert.equal(status, 'painted');

  const commitOptionsIdx = trace.findIndex(t => t[0] === 'commit-options');
  const syncBgmIdx = trace.findIndex(t => t[0] === 'sync-bgm');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  const closeIdx = trace.findIndex(t => t[0] === 'close-secondary');
  const notifyIdx = trace.findIndex(t => t[0] === 'notify');

  assert.ok(commitOptionsIdx !== -1, 'commit-options was called');
  assert.ok(syncBgmIdx !== -1, 'sync-bgm was called');
  assert.ok(presentIdx !== -1, 'present was called');
  assert.ok(closeIdx !== -1, 'close-secondary was called');
  assert.ok(notifyIdx !== -1, 'notify was called on failure');

  assert.ok(commitOptionsIdx < syncBgmIdx, 'commit-options called before sync-bgm (save < BG08)');
  assert.ok(syncBgmIdx < presentIdx, 'sync-bgm called before present (BG08 < present)');
  assert.ok(presentIdx < closeIdx, 'present called before close-secondary');
  assert.equal(trace.filter(t => t[0] === 'commit-options').length, 1, 'single-shot staged commit on failure');
  assert.equal(trace[notifyIdx][1], '설정을 저장하지 못했습니다', 'retains failure notice');
  assert.equal(c.secondary, null, 'secondary overlay closed despite write failure');
});

// In-game notebook Options: OptionMenu_Render 0x5af0c touch check at 0x5aed4
// applies row and requests EFF04 before CUSTOM_grpFlushLcd 0x568c4.
test('S16-R4-01 In-game Notebook Options row touch issues preview EFF04 before present', () => {
  const { c, trace, owner } = fixture(1);
  c.screen = 'game';
  const leaf = createOptionsMenu({ phase: 'ingame', options: [5, 0, 0, 3, 0], endings: [0, 0, 0], selectedRow: 2 });
  c.secondary = { kind: 'options', phase: 'ingame', owner, leaf, renderPoint: Object.freeze({ x: 100, y: 168 }), returnTo: { type: 'overview' } };

  const prepared = {
    epoch: 1, rev: 1, tab: 3, acquireGen: 0, acquireHead: null, secondary: c.secondary,
    secondaryPre: { status: 'ready', live: owner, groups: {} },
    ops: [], assets: {}, texts: [],
  };

  const status = c.commitMenuComposition(prepared, 1);
  assert.equal(status, 'painted');

  const eff04Idx = trace.findIndex(t => t[0] === 'preview-eff04');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  assert.ok(eff04Idx !== -1, 'preview-eff04 was called');
  assert.ok(presentIdx !== -1, 'present was called');
  assert.ok(eff04Idx < presentIdx, 'preview-eff04 called before present');
  assert.equal(trace.filter(t => t[0] === 'preview-eff04').length, 1, 'single-shot preview sound');
});

// Packs 2-6 do not change: pre-present options staging and cancel handoff stay Pack 1 only.
test('S16-R4-01 Packs 2-6 do not issue Options touch audio before present', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, trace } = fixture(pack);
    c.secondary.renderPoint = Object.freeze({ x: 100, y: 205 }); // SFX row
    const status = await c.paintTitleMenuOverlay(1);
    assert.equal(status, 'painted');

    const eff04Idx = trace.findIndex(t => t[0] === 'preview-eff04');
    const presentIdx = trace.findIndex(t => t[0] === 'present');
    assert.ok(eff04Idx !== -1, 'preview-eff04 was called eventually in commit');
    assert.ok(presentIdx < eff04Idx, 'present was called BEFORE preview-eff04 in packs 2-6');
  }
});

// Approved deviation ROP1-B10: option write failure applies live settings and still issues audio.
test('S16-R4-01 ROP1-B10 Options touch write failure sets optionsSaveFailed and still plays EFF04 before present', async () => {
  const { c, trace } = fixture(1);
  c.commitOptionsTransaction = () => ({ ok: false });
  c.secondary.renderPoint = Object.freeze({ x: 100, y: 205 }); // SFX row
  const status = await c.paintTitleMenuOverlay(1);
  assert.equal(status, 'painted');
  assert.equal(c.secondary.optionsSaveFailed, true);
  const eff04Idx = trace.findIndex(t => t[0] === 'preview-eff04');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  assert.ok(eff04Idx !== -1 && eff04Idx < presentIdx, 'preview-eff04 called before present even on write failure');
});
