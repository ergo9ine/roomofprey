/** [P4-C30] The cut-in of op 64 on the event frame while the VM owns its park (B-S09). The VM counts +0x35c, holds +0x358 and takes the
 *  skip (vm-rop4 op 64 + tickCutin, frame-exact against TickMovie @0x86da4 / MovieSkip @0x86a78: tests/rop4-lastmile.test.js); the frame
 *  (src/ui/rop4/eventmgr.js startVmCutin / cutinSync / cutinRelease) draws the picture and hands its keys to the VM.
 *
 *  Replayed against the guest's own frames (tools/rop-audit/rop4-dialogue-cpu.py -> tests/fixtures/rop4-parity-dialogue/
 *  dialogue-vectors.json, scenarios op64-cutin [3, 10] and op64-key [3, 1]: the real EventMgr::onFunction + GameImpl::update /
 *  SDKCanvas::paint under unicorn) with the comparator of tests/rop4-parity-dialogue.test.js: the cells and the event frame's draw list,
 *  frame by frame. The vectors run onFunction between two frames, so their f0 is the VM's first tick after the park.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createFrameHost, BaseFrame } from '../src/ui/rop4/framehost.js';
import { EventMgrUi } from '../src/ui/rop4/eventmgr.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { nodeAssets } from './helpers/rop4-ui-assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-dialogue', 'dialogue-vectors.json'), 'utf8'));
// Scene::InitVar @0xa7a04 view struct of the oracle's room (324x240 map on the 360x240 playfield), as tests/rop4-parity-dialogue.test.js
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };
const ROOM_FILLS = new Set(['0,0,400,240', '18,0,324,240', '0,0,18,240', '342,0,20,240', '360,0,40,240']);
const isRoomOp = (o) => (o.op === 'fillA' && o.x === 0 && o.y === 0 && o.w === 400 && o.h === 240)
  || (o.op === 'fill' && ROOM_FILLS.has(`${o.x},${o.y},${o.w},${o.h}`));
const ASSETS = nodeAssets();
const ENV = {
  lcd: { w: 400, h: 240 },
  def: (id) => ASSETS.def(id),
  container: (name, sub) => ASSETS.handle(name, sub),
  single: (id) => { const c = ASSETS.childData(`df${id}_0`, 0); return { rec: `df${id}_0`, child: null, w: c.w, h: c.h }; },
  costume: () => 0,
  charSet: () => 1,
  hero: () => 1,
  charName: () => new Uint8Array(0),
  npcName: () => new Uint8Array(0),
  unknownName: () => Uint8Array.from([0x3f, 0x3f, 0x3f]),
};

class CutinFrame extends BaseFrame {
  constructor(host, id) {
    super(host, id);
    this.sunk = [];
    this.em = new EventMgrUi({
      frame: this, view: VIEW, now: () => host.now(), getString: () => null, env: ENV,
      sinks: { cutinKey: () => this.sunk.push('key'), cutinSkip: () => this.sunk.push('skip') },
    });
  }

  touchProc() { this.em.touchProc(this.host); }
  onPressedComponent(i, j) { this.em.onPressedComponent(i, j); }
  onReleasedComponent(i, j) { this.em.onReleasedComponent(i, j); }
  uiOnSpriteEndFrame(i, a) { this.em.uiOnSpriteEndFrame(i, a); }
  keyReleased(code) { if (!this.em.keyReleased(code)) super.keyReleased(code); }
  preRender(g) { this.em.preRender(g); }
  postRender(g) { this.em.postRender(g); this.em.drawDefSingle(g); }
}

function makeHost() {
  const assets = nodeAssets();
  const host = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, factories: { 2: (h, id) => new CutinFrame(h, id) } });
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  return host;
}

/** A VM session parked on the op 64 that starts its only chunk. */
function parkedVm(t0, t1) {
  const s = new RoP4GameSession({
    maps: [{
      id: 742,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: Buffer.from([0x40, t0, t1]).toString('hex') }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  assert.equal(s.loadMap(742).wait, 'cutin');
  return s;
}

const compsOf = (frame) => frame.ui.comps.flatMap((c, i) => (c.activated || c.single ? [[i, c.activated ? 1 : 0, c.single ? 1 : 0]] : []));
const cellsOf = (em, frame) => ({
  op: em.op, lock: em.tb.lock, f358: em.f358, start: em.tb.start, cur: em.tb.cur, size: em.tb.size, page: em.tb.page, full: em.tb.full,
  scene: frame.UI_GetSceneIndex(), comps: compsOf(frame),
});
const nativeCells = (c) => ({
  op: c.op, lock: c.lock, f358: c.f358, start: c.start, cur: c.cur, size: c.size, page: c.page, full: c.full,
  scene: c.scene, comps: c.comps.map((x) => x.slice(0, 3)),
});
const plain = (o) => JSON.parse(JSON.stringify(o));

/** The page's protocol (app.js): the VM's tick, then the frame: cutinSync + one frame while the VM still parks, or cutinRelease + one frame
 *  in the frame the VM ended it. An OK key released between two frames goes to the VM (the keyup lane: vm-rop4 cutinKey4) and the
 *  frame mirrors the cell. Returns the frame of the release. */
function replay(name) {
  const sc = V.scenes[name];
  const host = makeHost();
  const frame = host.frame;
  const em = frame.em;
  const vm = parkedVm(sc.bytes[0], sc.bytes[1]);
  em.startVmCutin(sc.op, sc.bytes, vm.cutin);
  assert.deepEqual({ scene: frame.UI_GetSceneIndex(), comps: compsOf(frame) }, { scene: sc.open.scene, comps: sc.open.comps.map((c) => c.slice(0, 3)) }, `${name}: open`);
  assert.deepEqual([em.op, em.tb.lock, em.f358, em.closeImg?.rec], [sc.open.op, sc.open.lock, sc.open.f358, `df${0x257 + sc.bytes[0]}_0`], `${name}: open cells`);
  for (const fr of sc.frames) {
    for (const pre of fr.pre) {
      assert.deepEqual(pre.ev, ['keyr', 0x10], `${name} f${fr.f}: only OK releases in these vectors`);
      assert.equal(vm.cutinKey4(), true);
      em.cutinSync(vm.cutin);
      assert.deepEqual(cellsOf(em, frame), nativeCells(pre.cells), `${name} f${fr.f} pre cells`);
    }
    const mark = vm.effects.length;
    vm.tick();
    const parked = vm.wait === 'cutin';
    if (parked) em.cutinSync(vm.cutin);
    else {
      assert.deepEqual(vm.effects.slice(mark).filter((e) => e.type === 'cutinFree').map((e) => e.via), ['FreeCloseImage'], `${name} f${fr.f}: the VM's end`);
      assert.equal(em.cutinRelease('free', sc.bytes[1] === 1 ? -1 : 0), true);
    }
    const ops = plain(host.step());
    assert.deepEqual(cellsOf(em, frame), nativeCells(fr.cells), `${name} f${fr.f} cells`);
    assert.deepEqual(ops, fr.ops.filter((o) => !isRoomOp(o)), `${name} f${fr.f} ops`);
    if (!parked) return fr.f;
  }
  throw new Error(`${name}: the VM never released`);
}

test('C1: a counted cut-in (op64-cutin [3, 10]): the VM counts, the frame draws the dim and df602_0 as the guest, frame by frame, and ends with it', () => {
  assert.equal(replay('op64-cutin'), 9, 'the guest releases in f9 (+0x35c 10 -> 0)');
});

test('C2: a key hold (op64-key [3, 1]): held through f9; the OK release before f10 goes to the VM and f10 ends it (+0x35c -1)', () => {
  assert.equal(replay('op64-key'), 10);
});

test('C3: the op\'s own frame (the page draws it right after the mount): the guest\'s picture, and no count on the frame', () => {
  const sc = V.scenes['op64-cutin'];
  const host = makeHost();
  const em = host.frame.em;
  const vm = parkedVm(3, 10);
  em.startVmCutin(64, [3, 10], vm.cutin);
  const ops = plain(host.draw());
  assert.equal(em.tb.lock, 10, 'TickMovie-64 does not count on the frame (the VM does)');
  assert.deepEqual(ops, sc.frames[0].ops.filter((o) => !isRoomOp(o)), 'the guest draws the same list in every held frame');
});

test('C4: the keys the frame takes during a VM-owned cut-in go to the VM: an OK release or a tap on a key hold, the skip key, the skip button', () => {
  const run = (t1, input) => {
    const host = makeHost();
    const frame = host.frame;
    const em = frame.em;
    const vm = parkedVm(3, t1);
    em.startVmCutin(64, [3, t1], vm.cutin);
    host.step();
    input(host);
    host.step(); // the frame's update takes the latched input (GameImpl::update -> KeyReleased / Touch_Proc)
    return { sunk: frame.sunk.splice(0), cells: [em.op, em.f358, em.skipping, em.closeImg?.rec ?? null] };
  };
  const ok = (h) => h.key('release', 0x10);
  const skip = (h) => h.key('release', 0x40000);
  const tap = (x, y) => (h) => { h.pointer('press', x, y); h.step(); h.pointer('release', x, y); };
  // a counted cut-in: an OK release or a tap on the playfield changes nothing (`beq` @0x86450); the picture stays
  assert.deepEqual(run(10, ok), { sunk: [], cells: [64, 0, false, 'df602_0'] });
  assert.deepEqual(run(10, tap(200, 120)), { sunk: [], cells: [64, 0, false, 'df602_0'] });
  // a key hold: the release goes to the VM's +0x358 (@0x86454); the frame's copy changes with the next cutinSync
  assert.deepEqual(run(1, ok), { sunk: ['key'], cells: [64, 1, false, 'df602_0'] });
  assert.deepEqual(run(1, tap(200, 120)), { sunk: ['key'], cells: [64, 1, false, 'df602_0'] });
  // the skip key and the TALK page's skip button (onReleasedComponent @0x86698 -> KeyReleased(0x40000)): the VM's skip lane
  assert.deepEqual(run(10, skip), { sunk: ['skip'], cells: [64, 0, false, 'df602_0'] });
  assert.deepEqual(run(10, tap(381, 223)), { sunk: ['skip'], cells: [64, 0, false, 'df602_0'] });
});

test('C5: the skip end (MovieSkip @0x86a78 -> InitTextBox): the guest\'s cells after the skip frame, and no picture after it', () => {
  const host = makeHost();
  const em = host.frame.em;
  const vm = parkedVm(1, 5);
  em.startVmCutin(64, [1, 5], vm.cutin);
  host.step();
  em.opPrev = 0x49; // +0xca of an earlier op: MovieSkip's release keeps it (@0x86d60-@0x86d70 store no +0xca)
  assert.equal(em.cutinRelease('skip'), true);
  // unicorn (scene 6 F13, a skip key released before f2): after f2 +0x35c -1, +0x358 0, +0x74c 0, +0x32a -1
  assert.deepEqual([em.op, em.tb.lock, em.f358, em.closeImg, em.tb.id, em.opPrev, em.vmCutin], [-1, -1, 0, null, -1, 0x49, false]);
  const ops = plain(host.step());
  assert.equal(ops.some((o) => o.op === 'fillA' && o.argb === 0x96000000), false, 'no dim');
  assert.equal(ops.some((o) => o.op === 'region' && o.rec === 'df600_0'), false, 'no picture');
  assert.equal(em.cutinRelease('skip'), false, 'once');
});
