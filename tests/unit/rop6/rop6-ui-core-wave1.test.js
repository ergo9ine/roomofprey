// Wave-1 core UI fixes for Room of Prey 6 (rop6).
//
// The helpers exported from src/packs/rop6/index.js are pure (they take their
// state as arguments), so the Option-Escape unlock / Theater batching /
// mapFirstScript gate are proven directly. The paint-order and routing fixes
// are proven against the real source (the painters are not import-safe without
// a DOM canvas, and the host wires them inside startRoP6).
import {
  ROP6_QTE_DIM_ALPHA,
  ROP6_THEATER_FORM_IDS,
  createRop6HostState,
  rop6DismissOverlayPopupForEscape,
  rop6FieldReshowStateGate,
  rop6TheaterFormBatch,
} from '../../../src/packs/rop6/host/state.js';
import { createRop6HubMenusHost } from '../../../src/packs/rop6/host/hub-menus.js';
import { clearRop6EntryModal } from '../../../src/packs/rop6/host/entry-modal.js';
import { paintRop6HubSubscreen } from '../../../src/packs/rop6/render/play-overlay.js';
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6CostumeCatalog } from '../../../src/packs/rop6/render/costume.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const INDEX_URL = new URL('../../../src/packs/rop6/index.js', import.meta.url);
const INDEX_SRC = fs.readFileSync(INDEX_URL, 'utf8');
const FRAME_SRC = fs.readFileSync(new URL('../../../src/packs/rop6/host/frame-input.js', import.meta.url), 'utf8');
const THEATER_URL = new URL('../../../src/packs/rop6/host/theater.js', import.meta.url);
const THEATER_SRC = fs.readFileSync(THEATER_URL, 'utf8');
const ASSETS_URL = new URL('../../../src/packs/rop6/host/assets-prefetch.js', import.meta.url);
const ASSETS_SRC = fs.readFileSync(ASSETS_URL, 'utf8');
const OVERLAYS_URL = new URL('../../../src/packs/rop6/host/overlays.js', import.meta.url);
const OVERLAYS_SRC = fs.readFileSync(OVERLAYS_URL, 'utf8');
const HUB_URL = new URL('../../../src/packs/rop6/host/hub-menus.js', import.meta.url);
const HUB_SRC = fs.readFileSync(HUB_URL, 'utf8');
const INGAME_URL = new URL('../../../src/packs/rop6/host/ingame-menus.js', import.meta.url);
const INGAME_SRC = fs.readFileSync(INGAME_URL, 'utf8');

function sourceSlice(startMarker, endMarker, src = FRAME_SRC) {
  const start = src.indexOf(startMarker);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

test('P6-UI-27: QTE backdrop is the native 0x50 80% dim, never 80/255', () => {
  assert.equal(ROP6_QTE_DIM_ALPHA, 0.80);
  assert.match(sourceSlice('const paintVerdictDimAndQte = () => {', 'const tickMinigameFrame = () => {'), /rgba\(0,0,0,0\.80\)/u);
  assert.doesNotMatch(FRAME_SRC, /rgba\(0,0,0,0\.314\)/u);
});

test('P6-UI-01: Escape answers OptionMenu before clearing popupOpt (X unlocks)', () => {
  const applied = [];
  const closed = [];
  const menuState = { popup: { kind: 'default-game' } };
  const screen = {
    answerPopup(yes) {
      assert.equal(yes, false, 'Escape must answer NO');
      assert.ok(ov.popupOpt, 'the option bytes must still be published while answering');
      menuState.popup = null; // OptionMenu.st.popup = null
      return [{ type: 'option-popup-dismissed', kind: 'default-game' }];
    },
  };
  const pop = { kind: 'only', phase: 'open' };
  const ov = { popup: pop, popupPending: { kind: 'only' }, popupOpt: { screen, kind: 'default-game' }, popupSaveLoad: false };
  const out = rop6DismissOverlayPopupForEscape({ ov, applyOptionIntent: (it) => applied.push(it), closePopup: (p) => closed.push(p) });
  assert.deepEqual(out, { answered: true, closed: true });
  assert.equal(menuState.popup, null, 'OptionMenu.st.popup must be cleared (X unlock)');
  assert.equal(ov.popup, null);
  assert.equal(ov.popupOpt, null);
  assert.equal(ov.popupPending, null);
  assert.deepEqual(applied.map((it) => it.type), ['option-popup-dismissed']);
  assert.deepEqual(closed, [pop]);
});

test('P6-UI-32: Escape cancels a queued Save/Load confirm without loading', () => {
  const ov = { popup: { kind: 'only' }, popupPending: null, popupOpt: null, popupSaveLoad: true };
  const datasets = [];
  const out = rop6DismissOverlayPopupForEscape({ ov, onDataset: (k, v) => datasets.push([k, v]) });
  assert.deepEqual(out, { answered: true, closed: true });
  assert.equal(ov.popupSaveLoad, false);
  assert.deepEqual(datasets, [['rop6SaveLoad', 'confirm:cancelled']]);
});

test('P6-UI-04: the option intent router dispatches exitMain to the hub teardown', () => {
  assert.match(OVERLAYS_SRC, /rop6OptionIntentRouter = \(it, screen\) => \{/u);
  assert.match(OVERLAYS_SRC, /r\.exitMain\) exitToHubFromOption\(\);/u);
  assert.match(OVERLAYS_SRC, /it\.intent === 'exitMain' \|\| it\.type === 'exitMain'/u);
  const exitBody = sourceSlice('c.rop6ExitToHubFromOption = () => {', 'c.rop6TitleStateCheck = () => {', HUB_SRC);
  assert.match(exitBody, /c\.rop6EnterMainMenu\(\);/u);
  assert.match(exitBody, /hostState\.overlays\.popupOpt = null;/u);
});

test('P6-UI-05: Shop close target theater enters Theater (no MainMenu bounce)', () => {
  const shopClose = sourceSlice("'shop-close': (it) => {", "'cashshop-buy': (it) => {", HUB_SRC);
  assert.match(shopClose, /if \(it\.target === 'theater'\) \{ c\.rop6HubBack\(\); return tmEnter\(\); \}/u);
});

test('P6-UI-06: all 14 Theater forms are requested in ONE pass (single-call batching)', () => {
  assert.deepEqual([...ROP6_THEATER_FORM_IDS], [43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56]);
  const seen = [];
  const batch = rop6TheaterFormBatch((formIndex) => {
    seen.push(formIndex);
    return { st: 'loading' }; // the old ensure stopped on this first answer
  });
  assert.deepEqual(seen, [42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55]);
  assert.equal(seen.length, 14, 'one ensure call must kick all fourteen fetches');
  assert.deepEqual(batch.missing, [...ROP6_THEATER_FORM_IDS]);
  assert.match(THEATER_SRC, /rop6TheaterFormBatch\(\(formIndex\) => rop6FetchForm\(formIndex\)\)/u);
});

test('P6-UI-06: 0.bin uses one shared in-flight promise', () => {
  assert.match(ASSETS_SRC, /const loadThroughGate = async/u);
  assert.match(ASSETS_SRC, /hostState\.prefetchGate\.prefetchForm/u);
  assert.match(ASSETS_SRC, /const rop6InfoEnsure = \(\) => \{/u);
  assert.match(ASSETS_SRC, /const rop6FetchForm = \(n\) => \{/u);
  assert.match(ASSETS_SRC, /const infoPromise = rop6InfoEnsure\(\);/u);
  assert.doesNotMatch(ASSETS_SRC, /fetchBytes6\('blobs\/gameui\.png\/0\.bin'\)[\s\S]{0,80}fetchBytes6\('blobs\/gameui\.png\/0\.bin'\)/u);
});

test('P6-UI-08: InGameMenu paints the child mode first, chrome rail on top', () => {
  const paint = sourceSlice('const rop6PpMenuPaint = () => {', 'const rop6BlitMenuSaveLoadCorner =', INGAME_SRC);
  const child = paint.indexOf('rop6VpfModePaint(sx6, sy6)');
  const chrome = paint.indexOf('rop6VpfMenuArtPaint(sx6, sy6)');
  assert.ok(child >= 0, 'the active child mode must paint');
  assert.ok(chrome > child, 'the parent InGameMenu chrome must paint AFTER the child');
  assert.match(paint, /artState\.artOpen \|\| artState\.artFade/u);
});

test('P6-UI-09: BackLog paints after talk, suppresses talk paint, and owns the 80% dim', () => {
  const tick = sourceSlice('const rop6PlayOverlayPaint = () => {', 'const rop6PlayMenuClose');
  const talk = tick.indexOf('rop6PpTalkPaint()');
  const backlog = FRAME_SRC.indexOf('if (c.rop6HostState.overlays.backlog.screen) c.paintBacklogOverlay();');
  assert.ok(talk >= 0, 'talk paint must exist');
  assert.ok(backlog > talk, 'backlog must paint AFTER the talk lane');
  assert.match(tick, /w6\.includes\('text'\) && !c\.rop6HostState\.overlays\.backlog\.screen/u);
  const backlogPaint = sourceSlice('const paintBacklogOverlay = () => {', 'const paintTabQtePlan =');
  assert.match(backlogPaint, /rgba\(0,0,0,0\.80\)/u);
  assert.match(OVERLAYS_SRC, /if \(ov\.backlog\.screen \|\| c\.rop6StackHas\('backlog'\)\) return 'backlog';/u);
});

test('P6-UI-01: one modal pass paints/routes CommonPop in every screen family', () => {
  const body = sourceSlice('const rop6TkWorldTick = () => {', 'const rop6TkTickBody = () => {');
  assert.match(body, /rop6ModalPass\(\);/u);
  const tick = sourceSlice('const tickPlayFrame = () => {', 'function installTickBody');
  assert.doesNotMatch(tick, /rop6TxtOverlays\(\)/u, 'play must not double-paint the popup');
  assert.match(FRAME_SRC, /if \(rop6OverlayTap\(dp\.x, dp\.y\)\)/u);
});

test('P6-UI-10: offline AccountLoadBtn is hidden through the id-word bit15', () => {
  assert.match(INDEX_SRC, /ROP6_TITLE_ACCOUNT_LOAD_OFFSET = 812/u);
  assert.match(INDEX_SRC, /word \| ROP6_ID_HIDDEN/u);
  assert.match(INDEX_SRC, /play\.net\.sd\.apActive === 1/u);
});

test('P6-UI-11: mapFirstScript only fires on native LoadIngameState 5/6', () => {
  assert.equal(rop6FieldReshowStateGate({ pending: 1 }), 6);
  assert.equal(rop6FieldReshowStateGate({ loadState: 5 }), 5);
  assert.equal(rop6FieldReshowStateGate({ ingameState: 6 }), 6);
  assert.equal(rop6FieldReshowStateGate({ loadState: 7 }), null);
  assert.equal(rop6FieldReshowStateGate({ pending: 2 }), null);
  assert.equal(rop6FieldReshowStateGate(null), null);
  assert.match(FRAME_SRC, /rop6FieldReshowStateGate\(play\.crossState \? play\.crossState\(\) : null\)/u);
});

test('P6-UI-13: Theater Form-50 popup is dismissed before screen.back()', () => {
  const back = sourceSlice('c.rop6StepBackSubscreen = () => {', 'c.syncHubFormStack = () => {', HUB_SRC);
  assert.ok(back.indexOf('theaterState.popup = null') < back.indexOf('hostState.hub.screen.screen.back()'), 'popup must close before the screen stack pops');
});

test('P6-UI-21: CharacterMenu mode implements target.text, wires live GameSwitch gating, and clears solid #000000 without hub backdrop bleed', () => {
  const costume = sourceSlice('const rop6VpfModeCostumePaint = (mf, sx, sy) => {', '// [p6-VPF] F3: dispatch the open mode to its form paint', INGAME_SRC);
  assert.match(costume, /text: \(str, x, y, o\) => \{ queuedText\.push/u);
  assert.match(costume, /for \(const t of queuedText\)/u);
  assert.match(HUB_SRC, /c\.rop6QueueHubScreen\('character', 19, \[attachCostumeCatalog\(\)\], opts\)/u);
  assert.match(HUB_SRC, /charSwitch,\s*profileSwitch,/u);

  const runHubPaint = (kind) => {
    const events = [];
    const ctx2d = {
      fillStyle: '', globalAlpha: 0.5,
      save() { events.push(['save']); },
      restore() { events.push(['restore']); },
      setTransform(...a) { events.push(['transform', ...a]); },
      fillRect(...a) { events.push(['fillRect', this.fillStyle, this.globalAlpha, ...a]); },
    };
    const host = { ctx2d, canvas: { width: 1280, height: 768 } };
    paintRop6HubSubscreen({ kind, screen: null }, {
      drawHubBackdrop: () => events.push(['backdrop']),
      drawShopBackground: () => events.push(['shopBackdrop']),
      paintCi: () => { events.push(['paintCi']); return 1; },
      artHost: () => host,
      tick: 0,
    });
    return events;
  };
  for (const kind of ['summary', 'collection', 'character']) {
    const ev = runHubPaint(kind);
    assert.equal(ev.some((e) => e[0] === 'backdrop'), false, `${kind} never paints the MainMenu hub photo behind translucent set 79`);
    assert.ok(ev.some((e) => e[0] === 'fillRect' && e[1] === '#000000' && e[2] === 1 && e[5] === 1280 && e[6] === 768), `${kind} clears solid #000000`);
  }
  for (const kind of ['postbox', 'cashshop']) {
    const ev = runHubPaint(kind);
    assert.equal(ev.some((e) => e[0] === 'backdrop'), true, `${kind} modal keeps the dimmed MainMenu hub backdrop`);
    assert.equal(ev.some((e) => e[0] === 'shopBackdrop'), false, `${kind} modal never swaps in the city backdrop`);
  }
  const shopEv = runHubPaint('shop');
  assert.deepEqual(
    shopEv.map((e) => e[0]),
    ['shopBackdrop', 'paintCi'],
    'shop paints only the city backdrop before the Shop UI and never the hub backdrop',
  );
});

test('P6-UI-21b: rop6HubOpenCharacter gates fresh save characters as ??? / 0% via live GameSwitch', () => {
  const assets = new URL('../../../public/assets6/blobs/', import.meta.url);
  const tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(new URL('xlsx.png/container.bin', assets))));
  const infoBytes = new Uint8Array(fs.readFileSync(new URL('gameui.png/0.bin', assets)));
  const formBytes = new Uint8Array(fs.readFileSync(new URL('gameui.png/1_19.bin', assets)));
  const form = parseRoP6Form(formBytes, { formIndex: 19 });
  const catalog = parseRoP6CostumeCatalog({
    info: new Uint8Array(fs.readFileSync(new URL('costume.png/0.bin', assets))),
    records: Array.from({ length: 28 }, (_, k) => new Uint8Array(fs.readFileSync(new URL(`costume.png/1_${k}.bin`, assets)))),
  });
  const charCount = tables.sheets.SET_13.count;
  const gs = createRoP6GameSwitch({ charCount, profileCount: tables.sheets.SET_14.count });
  const hostState = createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const hub = createRop6HubMenusHost({
    hostState, canvas, ctx2d: null,
    boot: { tables, gameSwitch: gs, manifest: {} },
    assetsHost: { infoBytes, getCostumeCatalogFailed: () => false },
    gate: { isCurrent: () => true }, token: 1, patchPolicy: null,
    titleHosts: null, fetchBytes6: () => {}, fetchJson6: () => {},
    rop6FetchForm: (n) => (n === 19 ? { st: 'ready', form, bytes: formBytes } : { st: 'loading' }),
    rop6FormWait: () => Promise.resolve(), rop6InfoEnsure: () => Promise.resolve(),
    rop6FetchMenuForms: () => {}, rop6DsSet: () => {}, refusalOf: String,
    robustHost: { storage: { handle: () => null } },
    ensurePlay: () => null, enterPlay: () => null,
    tmEnter: () => null, tmTap: () => null, tmPaint: () => 0, tmResume: () => null,
    thmPublish: () => {}, thmHideInput: () => {},
    vpfSpriteEnsure: () => {}, vpfImageEnsure: () => {}, uiArtHost: () => null, notify: () => {},
    attachCostumeCatalog: () => Promise.resolve(), rop6VpfCharacterPortrait: () => 0,
    couponNetEnsure: () => null, recommendOpen: () => ({ refusal: 'none' }), toolsHost: () => ({ couponScreen: null }),
    overlays: { popupMountReady: () => {}, popupOpen: () => {}, uiSound: () => {}, uiSoundLinked: () => {}, applyOptionIntent: () => null, applyFullView: () => {}, ingTalentPopEnd: () => {} },
    gameStartAudio: () => {}, warmOwedArt: () => {}, deferEntryFire: () => {},
    play: { gameSwitch: () => gs, costumeCatalogForPaint: () => catalog, surfaceDeps: () => ({ costume: { charCount } }) },
    mode: 'mainmenu', tkRun: 0,
  });
  const fresh = hub.hubOpenScreen('character', { mode: 1 });
  assert.equal(fresh.screen.charIndex, -1, 'fresh save leaves no character selected');
  assert.equal(fresh.screen.completionRate, 0, 'fresh save reports 0% completion');
  assert.deepEqual(fresh.screen.charBands().map((b) => b.name), ['???', '???', '???', '???', '???']);
  assert.equal(canvas.dataset.rop6EntryGuide, 'costume:1:pending');
  const blocked = hub.hubOpenScreen('character');
  assert.equal(blocked.refusal, 'rop6-entry-guide-active');
  // Clearing here only isolates the two menu visits in this non-rendering rig.
  // It does not mark guide completion for the cleared visit.
  clearRop6EntryModal(hostState, canvas);
  assert.equal(canvas.dataset.rop6EntryGuide, '');
  gs.setSwitchCharProfile(0, 1);
  gs.setSwitchChar(0, 1);
  const unlocked = hub.hubOpenScreen('character');
  assert.equal(unlocked.screen.charIndex, 0, 'unlocked character 0 becomes initial selection');
  assert.equal(unlocked.screen.charBands()[0].unlocked, true);
  assert.equal(unlocked.screen.charBands()[1].name, '???');
  assert.ok(unlocked.screen.completionRate > 0 && unlocked.screen.completionRate < 100);
});

test('P6-UI-24: Challenge toast resolves its SET_19 title instead of the raw id', () => {
  assert.match(OVERLAYS_SRC, /c\.rop6ChallengeTitle = \(id\) => \{/u);
  assert.match(FRAME_SRC, /도전 과제 \$\{rop6ChallengeTitle\(last\.id\) \|\| last\.id\}/u);
});

test('P6-UI-29: Title/MainMenu BGM swaps waits out the in-flight s471 load', () => {
  const swap = sourceSlice('c.rop6AudioBgmSwap = (sheetId, datasetKey) => {', 'c.rop6EnterMainMenu = () => {', HUB_SRC);
  assert.match(swap, /getElementById\('rop6-snd-bgm'\)/u);
  assert.match(swap, /el\.readyState >= 2/u);
  assert.match(swap, /el\.pause\(\)/u);
  assert.match(HUB_SRC, /c\.rop6AudioBgmSwap\(472, 'rop6MainmenuBgm'\)/u);
});
