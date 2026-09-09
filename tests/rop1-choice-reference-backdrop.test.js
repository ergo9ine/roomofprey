import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { viewportGeometry } from '../src/render/viewport.js';
import { overlayForSnapshot } from '../src/render/scene.js';
import { planHudForSnapshot } from '../src/render/native-hud.js';
import { Renderer } from '../src/render/renderer.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const node = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'buildSceneState');
const builder = source.slice(...node.range);

function fixture({ alpha = 0, screenColor = { r: 255, g: 255, b: 255 } } = {}) {
  let open = true;
  const dialogue = Object.freeze({ mode: 0, text: 'choice body', face: null, closeup: null });
  const select = Object.freeze({ id: 31, selected: 1, bodyIndex: 64, options: [65, 66], phase: 9 });
  const snap = Object.freeze({ mapId: 0, camera: { x: 0, y: 0 }, bgImageId: null,
    wait: 'select', select, dialogue, alpha, screenColor,
    effectSprite: null, effectImage: null, popup: null, titleCounter: null });
  const layouts = [];
  const c = vm.createContext({ GAME_PACK: { id: 1 }, session: { gamePack: { id: 1 }, dialogue },
    maps: new Map([[0, { imageId: 0 }]]), imageDimensions: { 0: { w: 206, h: 206 } },
    resolveInitialBg: () => ({ raw: 0, flipH: false, flipV: false }), bgRecordName: () => 'room',
    manifest: { recordByName: new Map([['room', { imageIds: [0] }]]),
      imageById: new Map([[0, { src: 'room.png', format: 'png' }]]) },
    resolveSceneLayout: () => ({ zones: [], doors: [], sprites: [] }), viewportGeometry,
    nativeMenu: { isOpen: () => open, snapshot: () => ({ choiceRef: true }) },
    mg: null, minimapController: { isOpen: () => false },
    choiceOwner: null, pagesCache: {},
    dialogueLayout(s) { layouts.push(s.dialogue); return null; },
    planHudForSnapshot, ROP1_HUD_DESCRIPTOR: {}, childItems: () => [],
    placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }), placedSprites: {},
    sprites: new Map(), INSPECT: false, cursorForSnapshot: () => null, gameFrame: 0,
    isRoomIdle: () => false, timerRun: {}, iconItems: null, overlayForSnapshot, invertCountForSnapshot: () => 0,
  });
  vm.runInContext(builder, c);
  return { c, snap, layouts, close() { open = false; } };
}

// EventMgr_KeyPressed 0x37924..0x37a34 allows the phase9 choice reference.
// GMenuFrame_Render 0x3b49c..0x3b4e4 -> drawMap 0x3b020..0x3b068 clears
// and redraws only world + outer HUD before black200, without EventMgr text.
// Approved ROP1-B228 (S04-V01): the APK repaints that room under the
// notebook even while the event holds _screenAlpha == 0; the port keeps the
// held colour for the choice-reference underlay instead.
test('S08-08: choice notebook strips its body layers, keeps the held screen and the frozen choice', () => {
  const h = fixture();
  for (let frame = 0; frame < 3; frame++) {
    const scene = h.c.buildSceneState(h.snap);
    assert.equal(scene.map, null);
    assert.equal(scene.hud, null);
    assert.equal(scene.overlay.storedAlpha, 0);
    assert.deepEqual([...scene.overlay.nativeRgb565], [255, 255, 255]);
    for (const field of ['frame', 'name', 'text', 'arrow', 'face', 'closeup', 'popup', 'title']) {
      assert.equal(scene[field], null, field);
    }
  }
  assert.deepEqual(h.layouts, [null, null, null]);
  assert.equal(h.snap.wait, 'select');
  assert.equal(h.snap.select.selected, 1);
  assert.equal(h.snap.dialogue.text, 'choice body');
  h.close(); h.c.buildSceneState(h.snap);
  assert.strictEqual(h.layouts.at(-1), h.snap.dialogue, 'closing restores the original choice body to its renderer');
});

// S10-04 shares GMenuFrame_Render 0x3b49c and drawMap 0x3b020..0x3b068:
// a fresh map/HUD base replaces the old EventMgr framebuffer entirely.
// A fully visible screen (alpha 255) keeps that room base: the choice text,
// prompt, arrow and fade must still not leak into the notebook (the round-21
// refuted S10-02 claim), and only the held-colour case changed (ROP1-B228).
test('S10-04: rendering the current choice backdrop emits no textbox or text draw', () => {
  const h = fixture({ alpha: 255 }), scene = h.c.buildSceneState(h.snap), calls = [];
  assert.equal(scene.overlay, null);
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    ctx: { strokeRect() { calls.push('textbox'); }, fillRect() { calls.push('fill'); } },
    clear() { calls.push('clear'); }, derivedBackground: () => ({}), invertCountOf: () => 0,
    paintMap() { calls.push('map'); }, paintHudOuter() { calls.push('outer'); },
    drawSpriteParts() { calls.push('sprite'); }, drawAnchored() { calls.push('image'); },
    drawRunText() { calls.push('text'); }, paintPopup() { calls.push('popup'); },
  });
  renderer.paintComposedScene({ state: scene, showMap: scene.map, geometry: {}, background: {}, hud: scene.hud });
  assert.deepEqual(calls, ['clear', 'map', 'outer']);
  assert.equal(h.snap.dialogue.text, 'choice body');
  assert.equal(h.snap.select.phase, 9);
});
