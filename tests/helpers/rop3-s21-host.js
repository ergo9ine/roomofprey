import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { ROP3_OPTION_SPEED } from '../../src/packs/rop3/render/optmenu.js';
import { bootPack3 } from './rop3-boot-fixture.js';

const source = readFileSync(new URL('../../src/packs/rop3/index.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const names = new Set([
  'rop3Pump', 'rop3GameSlice', 'rop3PaintFrame', 'rop3RenderRoomWithBand',
  'rop3SyncElementFrameRate', 'rop3SetElementFrameRate', 'rop3OnAppHide', 'rop3OnAppShow',
]);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) {
    assert.ok(!found.has(node.id.name), `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
for (const name of names) assert.ok(found.has(name), `missing ${name}`);
const noop = () => {};

// Only platform/audio/unrelated overlays are inert. The scheduler, slice,
// banner repaint and room renderer all execute the production implementations.
export async function scheduledHost({ scene = 6, now = 1000, arm = true } = {}) {
  const fixture = await bootPack3();
  const { boot } = fixture;
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(scene);
  for (let frames = 0; s.wait === 'screenFx' || s.wait === 'dialogue'; frames += 1) {
    assert.ok(frames < 100, 'shipped entry reaches the title banner');
    if (s.wait === 'dialogue') s.advanceDialogue();
    s.tick(50);
  }
  await boot.syncSceneFromVm();
  s._hostElementEnterSeen = s.elementEnterSeq();
  const callbacks = [], paints = [];
  let clock = now, speed = 4;
  const c = {
    rop3: {
      ...boot,
      renderRoom: async options => {
        const paint = { callback: callbacks.length, token: options.advanceToken };
        paints.push(paint);
        paint.room = await boot.renderRoom(options);
        return paint.room;
      },
    },
    canvas: { dataset: {} }, gate: { isCurrent: () => true }, token: 1,
    performance: { now: () => clock }, requestAnimationFrame: noop,
    rop3AppHidden: false, rop3PumpLastTs: now, rop3FramePeriodMs: 50,
    rop3GameStarted: true, rop3SliceBusy: false, rop3BannerRenderBusy: false,
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3Shell: { menu: null, leaf: null }, rop3Fx: { lastMap: scene },
    rop3Host: {
      saves: {}, audio: { suspend: noop, resume: noop },
      gameover: { status: () => ({}) }, credits: { status: () => ({}) },
    },
    ROP3_OPTION_SPEED, rop3OptionCells: () => [0, 0, 0, 0, 0, 0, speed],
    rop3PlaytimeSlice: () => callbacks.push(clock),
    rop3GameMenuSlice: noop, rop3QuickMenuSlice: noop, rop3NotebookSlice: noop,
    rop3MissionPopSlice: noop, rop3QuickSaveBandSlice: noop,
    syncRoP3SelectMount: noop, rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: noop,
    publishRoP3VmState: noop, rop3PaintWaitOverlays: noop,
    publishRoP3RoomStats: noop, paintRoP3HudBandFromLoop: async () => {},
    rop3WaitFrameRepainted: false,
  };
  vm.runInContext([...found.values()].join('\n'), vm.createContext(c), { timeout: 10000 });
  if (arm) {
    c.rop3OnAppHide();
    c.rop3OnAppShow(); // real boundary arm, on the same clock as rAF
  }
  const check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined);
    assert.equal(c.rop3SliceBusy, false, 'the production slice completed');
    assert.equal(c.rop3BannerRenderBusy, false, 'the banner repaint completed');
  };
  return {
    ...fixture, c, callbacks, paints,
    setTime: ts => { clock = ts; },
    setSpeed: index => { speed = index; c.rop3SetElementFrameRate(); },
    async pump(ts) {
      clock = ts;
      c.rop3Pump(ts);
      await new Promise(setImmediate);
      check();
    },
  };
}
