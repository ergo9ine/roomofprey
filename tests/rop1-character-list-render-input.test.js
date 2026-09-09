// Production Actor helpers, model and paint plan with explicit recording doubles.
// These ordering regressions do not claim game bootstrap or pixel parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { createMenuOwner, advanceOwner, restampState, isLiveFor,
  buildCharacterRows, createCharacterList, characterRowZone, characterListKey,
  characterListTouch, createCharacterDetail, characterDetailKey,
  characterDetailTouch } from '../src/ui/native-secondary-menu.js';
import { characterListPlan, characterDetailPlan, createRecordingAdapter,
  paintPlan } from '../src/render/native-secondary-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const hostSource = extractHostFunctions(source, ['secondaryTouchAt', 'secondaryKey',
  'secondaryKeyCode', 'secondaryRenderPoint', 'commitSecondaryRenderPoint',
  'closeSecondaryDetail', 'runSecondaryEffect', 'openCharacterDetail',
  'buildSecondaryPlan', 'commitMenuComposition', 'stampMenuPaintIdentity',
  'requestMenuPaint', 'charSelRenderPoint', 'charSelOwnsPoint']).source;
const noop = () => {};

function make() {
  const c = vm.createContext({}), owner = createMenuOwner('actor-unit');
  const states = new Array(25).fill(0); states[0] = 1; states[2] = 1;
  const rows = buildCharacterRows(states, catalogs);
  const leaf = createCharacterList({ rows, owner });
  const target = { kind: 'char', phase: 'ingame', owner, leaf, detail: null, renderPoint: null };
  const menu = createNativeMenu(); menu.open(1);
  const presented = [], notices = [];
  Object.assign(c, { secondary: target, nativeMenu: menu, catalogs, request: 1,
    session: { gamePack: { id: 1 } },
    GAME_PACK: { id: 1 }, lastPanelSig: null, menuRepaintWanted: null,
    menuAcquireQueue: [], menuAcquireGen: 0, menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    pendingCharSelPoint: null,
    nativeMenuLayer: null, gate: { isCurrent: token => token === c.request },
    nativeTitleReturnOwnsInput: () => false, syncChrome: noop, notify: message => notices.push(message),
    portraitChildCount: () => 8, itemMenuRenderPoint: () => null, paintNativeMenu: noop,
    secondaryCanvasAdapter: () => c.adapter, assertSecondaryArtReady: noop,
    createMenuOwner, advanceOwner, restampState, isLiveFor, characterListKey,
    characterListTouch, createCharacterDetail, characterDetailKey, characterDetailTouch,
    characterListPlan, characterDetailPlan, paintPlan,
    adapter: createRecordingAdapter(),
    renderer: { present: () => presented.push({ detail: target.detail, point: target.renderPoint,
      drawn: c.adapter.calls.length }) },
  });
  vm.runInContext(hostSource, c);
  const plan = () => {
    const live = menu.snapshot();
    return { epoch: live.epoch, rev: live.rev, tab: live.tab, acquireGen: 0,
      acquireHead: null, acquire: null, secondary: target, notice: null,
      ops: null, assets: {}, texts: {},
      secondaryPre: { status: 'ready', live: owner, groups: {} } };
  };
  const touchRow = index => {
    const zone = characterRowZone(index);
    c.secondaryTouchAt(zone.x + 1, zone.y + 1);
  };
  return { c, target, owner, presented, notices, plan, touchRow };
}

test('queued list point survives keyboard detail Render, then list reinstallation clears it', () => {
  const h = make();
  h.touchRow(1); // A different row queued before keyboard OK.
  const point = h.target.renderPoint;
  assert.ok(point);
  assert.equal(h.target.leaf.selectedIndex, 0);
  assert.equal(h.target.detail, null);
  h.c.secondaryKey('confirm');
  assert.equal(h.target.detail.kind, 'char-detail');
  assert.equal(h.target.detail.row, 0, 'keyboard OK uses current selection before the pending list touch');
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.c.secondaryRenderPoint(), null, 'CharInfo Render cannot consume the old CharMenu point');
  assert.equal(h.c.buildSecondaryPlan().kind, 'char-detail');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.renderPoint, point, 'successfully painting detail still preserves that list point');
  assert.equal(h.target.leaf.selectedIndex, 0);
  h.c.closeSecondaryDetail();
  assert.equal(h.target.detail, null);
  assert.equal(h.target.renderPoint, null, 'return to list installs a fresh PointXY slot');
  assert.equal(h.target.leaf.selectedIndex, 0);
  assert.equal(h.c.secondaryRenderPoint(), null);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.detail, null, 'old point cannot reopen detail on the next list Render');
  assert.equal(h.target.leaf.selectedIndex, 0, 'old different-row point cannot move selection either');
});

test('same-row point opens detail once only after the actual list composition presents', () => {
  const h = make(); h.touchRow(0);
  const point = h.target.renderPoint;
  const receipt = h.c.secondaryRenderPoint();
  assert.equal(receipt.result.effect.type, 'open-character-detail');
  assert.equal(h.target.detail, null, 'input and preflight have no detail effect');
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.c.buildSecondaryPlan(receipt).kind, 'char-list');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.presented.length, 1);
  assert.equal(h.presented[0].detail, null, 'old list is presented before installing the detail owner');
  assert.equal(h.presented[0].point, point);
  assert.ok(h.presented[0].drawn > 0, 'real paintPlan reached the recording adapter before present');
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.target.detail.kind, 'char-detail');
  assert.equal(h.target.detail.row, 0);
  const detail = h.target.detail, revision = h.owner.revision;
  h.c.commitSecondaryRenderPoint(receipt);
  assert.equal(h.target.detail, detail, 'replayed receipt cannot reopen the detail');
  assert.equal(h.owner.revision, revision);
});

test('failed list painting preserves point/effect until a successful present', () => {
  const h = make(); h.touchRow(0);
  const point = h.target.renderPoint, revision = h.owner.revision;
  h.c.adapter = createRecordingAdapter({ hasArt: () => false });
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'failed');
  assert.equal(h.presented.length, 0);
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.target.detail, null);
  assert.equal(h.owner.revision, revision);
  assert.equal(h.c.menuPaintIdentity.seq, 0);
  assert.ok(h.notices[0].includes('missing art'));
  h.c.adapter = createRecordingAdapter();
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.presented.length, 1);
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.target.detail.kind, 'char-detail');
  assert.equal(h.owner.revision, revision + 1, 'only the successfully presented receipt applies the effect');
});
