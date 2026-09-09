import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { loadSprites, safeDirectionParts } from '../src/resources/sprites.js';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const names = new Set(['renderGame', 'composeMenuFrame', 'createPaintOwner',
  'createPlacedSpriteTracker', 'normalizePlacedFrame', 'mapSpriteDraws', 'placedDrawsForScene']);
const bodies = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(n => n.declaration ?? n).filter(n => n.type === 'FunctionDeclaration' && names.has(n.id.name))
  .map(n => source.slice(n.start, n.end)).join('\n');
const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url))));

function fixture({ pack = 1, hidden = false, covered = false, skip = false,
  roomStatus = 'painted', commitStatus = 'painted', invalidate = null } = {}) {
  let menuOpen = true;
  const snap = { mapId: 2, wait: null, status: 'idle', alpha: -1 };
  const session = { gamePack: { id: pack }, snapshot: () => snap, hasPendingNativeWaitAck: () => false,
    didRender() { throw new Error('Notebook paints must not acknowledge EventMgr'); },
    tick() { throw new Error('Notebook paints must not process EventMgr'); } };
  const menu = { open: true, epoch: 1, rev: 1, tab: 0 };
  const images = [], receipts = [];
  const c = vm.createContext({ session, lastSnap: snap, request: 1, gameFrame: 0,
    console, sprites, safeDirectionParts, childItems: () => [],
    nativeTitleReturnOwnsInput: () => false, minimapController: { isOpen: () => false },
    menuRepaintWanted: null, quickSaveState: null, timerRun: { running: false },
    nativeMenu: { isOpen: () => menuOpen, snapshot: () => ({ ...menu }) },
    gate: { isCurrent: token => token === c.request }, nativeMenuArtAvailable: () => true,
    processNativeQuitSaveRender: () => true, quickSaveOwnsInput: () => false,
    beginOverviewMenuRender: () => true, nativeCursorPaintReceipt: () => null,
    syncChrome() {}, halt: false, INSPECT: false, pendingActions: [], lastPanelSig: null,
    preflightMenuComposition: async () => ({ status: 'ready', prepared: { ...menu } }),
    commitMenuComposition: prepared => {
      if (prepared.rev !== menu.rev || !menuOpen) return 'stale';
      if (commitStatus === 'painted') receipts.push(receipts.length + 1);
      return commitStatus;
    },
    pauseWithBoundary(error) { throw error; }, notify() {},
  });
  vm.runInContext(bodies, c);
  c.paintOwner = c.createPaintOwner(); c.placedSprites = c.createPlacedSpriteTracker();
  const painter = Object.assign(Object.create(Renderer.prototype), {
    canvas: { width: 240, height: 400 },
    ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {}, fillRect() {} },
    drawSpriteParts(_images, parts) { images.push(parts.map(p => p.image)); },
  });
  c.buildSceneState = () => {
    const layout = { sprites: [{ resourceId: 6, seq: 0, visible: !hidden, x: 20, y: 20 }] };
    const plan = c.placedDrawsForScene(skip, layout, [], c.placedSprites);
    return { face: null, map: skip ? null : { covered }, ...plan };
  };
  c.renderer = { render: async scene => {
    if (scene.map) painter.paintMap(viewportGeometry(240, 206, 0, 0), {}, [], scene.draws, [], { covered });
    if (invalidate === 'request') c.request++;
    if (invalidate === 'session') c.session = { ...session };
    if (invalidate === 'owner') { c.paintOwner.finish(1); c.paintOwner.begin(2); }
    if (invalidate === 'revision') menu.rev++;
    return { status: roomStatus };
  } };
  return { c, images, receipts, phase: () => c.placedSprites.storedFor(6),
    paint: () => c.renderGame(1, null, true), close: () => { menuOpen = false; } };
}

// GMenuFrame_drawMap 0x3b024..0x3b030 calls drawMap each notebook paint on
// the 240px LCD. drawAniObj 0x3a304..0x3a324 stores normalized frame+1
// after every visible resource draw, including frames with no image parts.
test('each owned notebook composition advances placed phases and closing retains the new phase', async () => {
  const h = fixture();
  const phases = [];
  for (let i = 1; i <= 8; i++) { await h.paint(); phases.push(h.phase()); }
  assert.deepEqual(phases, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(h.images, [[0], [2], [3], [1], [], [], [], []]);
  assert.equal(h.receipts.length, 8);
  h.close(); assert.equal(h.phase(), 8);
});

for (const options of [
  { hidden: true }, { covered: true }, { skip: true },
  { roomStatus: 'stale' }, { commitStatus: 'stale' }, { commitStatus: 'failed' },
  { invalidate: 'request' }, { invalidate: 'session' }, { invalidate: 'owner' }, { invalidate: 'revision' },
]) test(`no placed phase commits for an undrawn or unowned notebook: ${JSON.stringify(options)}`, async () => {
  const h = fixture(options); await h.paint(); assert.equal(h.phase(), 0);
});

test('other packs keep their existing notebook placed phases', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture({ pack }); await h.paint(); assert.equal(h.phase(), 0);
  }
});
