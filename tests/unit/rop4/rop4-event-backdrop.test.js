import test from 'node:test';
import assert from 'node:assert/strict';
import { createRop4Surfaces } from '../../../src/packs/rop4/adapters/surfaces.js';

/**
 * P4-A12: the dialogue/event backdrop snapshot must come from the latest
 * completed clean base room. A repaint marks the backdrop dirty before its
 * async scene paint finishes; a tick in that window must not capture the
 * partial dialogue glyphs still on screen, and a later completion must not
 * reinstate such a snapshot over the clean base.
 *
 * These tests drive the real surfaces host with a pixel-backed fake canvas,
 * a deferred paintSceneFrame, and a fake event presenter. Paints are
 * completed explicitly by the test; there are no timers.
 */

const W = 6;
const H = 3;
const BASE_BEFORE = [16, 32, 48, 255];
const BASE_AFTER = [64, 80, 96, 255];
const ORANGE = [255, 128, 0, 255];
const GREEN = [0, 200, 0, 255];
const MAGENTA = [255, 0, 255, 255];

function glyph(x, color) {
  return { x, y: 1, color };
}

class FakeContext {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8ClampedArray(width * height * 4);
  }

  getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let row = 0; row < h; row += 1) {
      const src = ((y + row) * this.width + x) * 4;
      data.set(this.pixels.subarray(src, src + w * 4), row * w * 4);
    }
    return { width: w, height: h, data };
  }

  putImageData(image, x, y) {
    for (let row = 0; row < image.height; row += 1) {
      const dst = ((y + row) * this.width + x) * 4;
      const src = row * image.width * 4;
      this.pixels.set(image.data.subarray(src, src + image.width * 4), dst);
    }
  }

  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }

  drawImage(source, x, y) {
    const srcCtx = source?.getContext?.();
    if (!srcCtx?.pixels || !srcCtx.width || !srcCtx.height) return;
    const w = Math.min(srcCtx.width, this.width - x);
    const h = Math.min(srcCtx.height, this.height - y);
    if (w <= 0 || h <= 0) return;
    this.putImageData(srcCtx.getImageData(0, 0, w, h), x, y);
  }

  save() {}
  restore() {}
}

function createFakeCanvas(dataset = {}) {
  const ctx = new FakeContext(W, H);
  const canvas = {
    width: W,
    height: H,
    dataset,
    getContext: () => ctx,
  };
  return { canvas, ctx };
}

function fillBase(ctx, color) {
  for (let i = 0; i < ctx.pixels.length; i += 4) {
    ctx.pixels[i] = color[0];
    ctx.pixels[i + 1] = color[1];
    ctx.pixels[i + 2] = color[2];
    ctx.pixels[i + 3] = color[3];
  }
}

function assertPixel(ctx, x, y, expected, message) {
  const i = (y * W + x) * 4;
  assert.deepEqual([...ctx.pixels.slice(i, i + 4)], expected, message);
}

function makePresenter() {
  return {
    em: { op: 72 },
    battle: null,
    glyphs: [],
    onText: null,
    async prepare() {},
    async prepareContainers() {},
    viewFor(w, h) { return { w, h }; },
    begin() {},
    text(op, bytes) {
      this.em.op = op;
      this.onText?.(op, bytes);
    },
    step() {},
    render() {},
    close() {},
    paint(data, w) {
      for (const g of this.glyphs) {
        const i = (g.y * w + g.x) * 4;
        data[i] = g.color[0];
        data[i + 1] = g.color[1];
        data[i + 2] = g.color[2];
        data[i + 3] = g.color[3];
      }
    },
  };
}

function makeFixture() {
  const { canvas, ctx } = createFakeCanvas({ rop4Phase: 'game' });
  const paints = [];
  const boot = {
    session: {
      wait: 'dialogue',
      effects: [],
      dialogue: { mode: 7 },
      game: {},
      mapId: 1,
      mapsById: new Map(),
      funcQueue: [],
    },
    currentBase: [...BASE_BEFORE],
    paints,
    roomDims() { return { w: W, h: H }; },
    async evtSprPrepare() { return []; },
  };
  // Each invocation captures its base colour now but lands it only when
  // the test resolves its deferred, so a tick issued in between still
  // sees the previous frame on screen.
  boot.paintSceneFrame = async () => {
    let resolvePaint;
    let rejectPaint;
    const color = [...boot.currentBase];
    const pending = new Promise((resolve, reject) => { resolvePaint = resolve; rejectPaint = reject; });
    paints.push({ done: false, resolve: resolvePaint, reject: rejectPaint, color });
    await pending;
    fillBase(ctx, color);
    return {};
  };
  const presenter = makePresenter();
  const host = {
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    doc: {
      createElement: (tag) => (tag === 'canvas' ? createFakeCanvas().canvas : { dataset: {}, style: {} }),
    },
    rop4Boot: boot,
    rop4Event: null,
    eventPresenter: presenter,
    eventLoading: false,
    eventSyncAgain: false,
    eventSnap: null,
    eventSnapDirty: true,
    eventInputs: 0,
    eventFxMark: 0,
    cutinInput: null,
    cutinUnmounted: null,
    cutinSkipInTick: false,
    evtSprLast: null,
    evtSprEnsuring: false,
    rop4Mini: null,
    miniSnap: null,
    miniSnapDirty: true,
    rop4Cursor: null,
    frontMount: { hud: { live: false, frame: null } },
    // Collaborators installed by the HUD/session bridges in the real host.
    hudPaintTail: () => {},
    effectiveClockMs: () => 0,
    pumpPeriodNow: () => 33,
    timerHoldNow: () => false,
    fetchJson: async () => ({ strings: [] }),
    content: { chars: {}, rooms: {}, routeSelect: {} },
    inspect: false,
    lastFrameArgs: { caption: null },
    mapSetBack: null,
    mapSetBackLoading: false,
    mapSetBackFrame: null,
    battleFxMark: 0,
    battleMap: null,
    routePick: null,
    surfacePeriod: 33,
    hudPeriod: 33,
  };
  createRop4Surfaces(host);
  // The interval pump is outside this scenario; ticks stay explicit.
  host.pumpEnsure = () => {};
  return { host, boot, presenter, ctx, paints, session: boot.session };
}

// Drain the microtask queue deterministically (not a timer wait).
function flush() {
  return new Promise((resolve) => { setImmediate(resolve); });
}

function pendingPaint(paints) {
  return paints.find((entry) => !entry.done);
}

async function completePaint(entry) {
  assert.ok(entry && !entry.done, 'expected a pending paintSceneFrame to complete');
  entry.done = true;
  entry.resolve();
  await flush();
}

async function completeNextPaint(paints) {
  await completePaint(pendingPaint(paints));
}

function latestPendingPaint(paints) {
  for (let i = paints.length - 1; i >= 0; i -= 1) {
    if (!paints[i].done) return paints[i];
  }
  return undefined;
}

async function rejectPaint(entry, error) {
  assert.ok(entry && !entry.done, 'expected a pending paintSceneFrame to reject');
  entry.done = true;
  entry.reject(error);
  await flush();
}

async function completeAllPaints(paints) {
  for (let i = 0; i < 20; i += 1) {
    const entry = pendingPaint(paints);
    if (!entry) return;
    entry.done = true;
    entry.resolve();
    await flush();
  }
  assert.fail('paintSceneFrame kept starting new paints');
}

async function mountDialogue(fixture, operands) {
  fixture.session.effects.push({ type: 'dialogue', opcode: 72, hex: '00', operands });
  await fixture.host.eventSync();
  await flush();
}

async function completeInitialPaint(fixture) {
  fixture.boot.currentBase = [...BASE_BEFORE];
  await completeNextPaint(fixture.paints);
  await completeAllPaints(fixture.paints);
}

test('P4-A12: a tick during a pending repaint cannot poison the event backdrop', async () => {
  const f = makeFixture();

  // Ordinary mount, completed base, and overlay render.
  f.presenter.glyphs = [glyph(1, ORANGE), glyph(2, ORANGE)];
  await mountDialogue(f, [7]);
  await completeInitialPaint(f);
  assertPixel(f.ctx, 0, 0, BASE_BEFORE, 'ordinary render: clean base corner');
  assertPixel(f.ctx, 1, 1, ORANGE, 'ordinary render: first glyph painted');
  assertPixel(f.ctx, 2, 1, ORANGE, 'ordinary render: second glyph painted');

  // Partial text is on screen when the repaint starts.
  f.presenter.glyphs = [glyph(2, ORANGE)];
  f.host.eventStep();
  await flush();
  assertPixel(f.ctx, 1, 1, BASE_BEFORE, 'partial tick: replaced glyph restored to clean base');
  assertPixel(f.ctx, 2, 1, ORANGE, 'partial tick: partial glyph on screen before the repaint');

  f.boot.currentBase = [...BASE_AFTER];
  const repaint = f.host.paintFrame({});
  await flush();
  // The text completes elsewhere while the base repaint is still pending;
  // this tick must not capture the partial glyphs still on screen.
  f.presenter.glyphs = [glyph(3, GREEN), glyph(4, GREEN)];
  f.host.eventStep();
  await flush();

  await completeNextPaint(f.paints);
  await completeAllPaints(f.paints);
  await repaint;

  // An ordinary tick on the completed base: no stale base, no partial ghost.
  f.host.eventStep();
  await flush();
  await completeAllPaints(f.paints);
  assertPixel(f.ctx, 0, 0, BASE_AFTER, 'completed repaint: underlying base is the new clean room');
  assertPixel(f.ctx, 1, 1, BASE_AFTER, 'completed repaint: earlier glyph position is clean base');
  assertPixel(f.ctx, 2, 1, BASE_AFTER, 'completed repaint: partial glyph is not reinstated');
  assertPixel(f.ctx, 3, 1, GREEN, 'completed repaint: updated glyph painted');
  assertPixel(f.ctx, 4, 1, GREEN, 'completed repaint: second updated glyph painted');

  // Later changed text replaces the overlay entirely on the same backdrop.
  f.presenter.glyphs = [glyph(5, MAGENTA)];
  f.host.eventStep();
  await flush();
  await completeAllPaints(f.paints);
  assertPixel(f.ctx, 0, 0, BASE_AFTER, 'changed text: clean base retained');
  assertPixel(f.ctx, 2, 1, BASE_AFTER, 'changed text: partial ghost still gone');
  assertPixel(f.ctx, 3, 1, BASE_AFTER, 'changed text: previous glyph gone');
  assertPixel(f.ctx, 4, 1, BASE_AFTER, 'changed text: previous glyph gone');
  assertPixel(f.ctx, 5, 1, MAGENTA, 'changed text: new glyph painted');
});

test('P4-A12: completing a repaint started under an older event cannot restore its glyphs', async () => {
  const f = makeFixture();
  f.presenter.onText = (op, bytes) => {
    f.presenter.glyphs = bytes?.[0] === 2 ? [glyph(4, GREEN)] : [glyph(1, ORANGE)];
  };

  await mountDialogue(f, [1]);
  await completeInitialPaint(f);
  assertPixel(f.ctx, 0, 0, BASE_BEFORE, 'older event: clean base corner');
  assertPixel(f.ctx, 1, 1, ORANGE, 'older event: ordinary glyph painted');

  // An older redraw starts under the first event and stays pending while
  // partial glyphs are ticked on screen.
  const olderRepaint = f.host.repaintFrame();
  await flush();
  f.presenter.glyphs = [glyph(2, ORANGE)];
  f.host.eventStep();
  await flush();

  // The next dialogue event mounts while that older repaint is still
  // pending; its own repaint may queue behind the older one.
  f.boot.currentBase = [...BASE_AFTER];
  await mountDialogue(f, [2]);
  f.host.eventStep();
  await flush();

  await completeNextPaint(f.paints);
  await completeAllPaints(f.paints);
  await olderRepaint;

  // Once every started repaint has settled, the current event must sit on
  // the latest clean base, with no glyphs from the older event.
  f.host.eventStep();
  await flush();
  await completeAllPaints(f.paints);
  assertPixel(f.ctx, 0, 0, BASE_AFTER, 'older completion: latest underlying base wins');
  assertPixel(f.ctx, 1, 1, BASE_AFTER, 'older completion: older event glyph gone');
  assertPixel(f.ctx, 2, 1, BASE_AFTER, 'older completion: older partial glyph not reinstated');
  assertPixel(f.ctx, 4, 1, GREEN, 'older completion: current event glyph painted');

  // Later changed text under the current event still reveals no older glyphs.
  f.presenter.glyphs = [glyph(5, MAGENTA)];
  f.host.eventStep();
  await flush();
  await completeAllPaints(f.paints);
  assertPixel(f.ctx, 0, 0, BASE_AFTER, 'changed text after older completion: clean base retained');
  assertPixel(f.ctx, 2, 1, BASE_AFTER, 'changed text after older completion: older partial ghost still gone');
  assertPixel(f.ctx, 4, 1, BASE_AFTER, 'changed text after older completion: previous glyph gone');
  assertPixel(f.ctx, 5, 1, MAGENTA, 'changed text after older completion: new glyph painted');
});

test('P4-A12 inverse: newest B finishing first is not overwritten by older A finishing last', async () => {
  const f = makeFixture();
  f.presenter.onText = (op, bytes) => {
    f.presenter.glyphs = bytes?.[0] === 2 ? [glyph(4, GREEN)] : [glyph(1, ORANGE)];
  };

  await mountDialogue(f, [1]);
  await completeInitialPaint(f);

  // Old repaint A under the first event; its invocation captures BASE_BEFORE.
  f.boot.currentBase = [...BASE_BEFORE];
  const olderA = f.host.repaintFrame();
  await flush();
  const paintA = pendingPaint(f.paints);
  assert.ok(paintA, 'expected the older A paint to be pending');
  f.presenter.glyphs = [glyph(2, ORANGE)];
  f.host.eventStep();
  await flush();

  // Current repaint B for the new dialogue; its invocation captures BASE_AFTER.
  f.boot.currentBase = [...BASE_AFTER];
  await mountDialogue(f, [2]);
  f.host.eventStep();
  await flush();
  const paintB = latestPendingPaint(f.paints);
  assert.ok(paintB && paintB !== paintA, 'expected a distinct pending B paint');

  // Newest (B) completes first and paints its own colour.
  await completePaint(paintB);
  assertPixel(f.ctx, 0, 0, BASE_AFTER, 'B first: newest base painted');

  // Older (A) completes last and paints its own colour; any recovery repaint
  // requested now captures BASE_AFTER, which is still the current base.
  await completePaint(paintA);
  await completeAllPaints(f.paints);
  await olderA;

  f.presenter.glyphs = [glyph(5, MAGENTA)];
  f.host.eventStep();
  await flush();
  await completeAllPaints(f.paints);
  f.host.eventStep();
  await flush();
  await completeAllPaints(f.paints);

  assertPixel(f.ctx, 0, 0, BASE_AFTER, 'A last: latest requested base retained, never A');
  assertPixel(f.ctx, 1, 1, BASE_AFTER, 'A last: older event glyph gone');
  assertPixel(f.ctx, 2, 1, BASE_AFTER, 'A last: contaminated partial glyph gone');
  assertPixel(f.ctx, 4, 1, BASE_AFTER, 'A last: previous glyph gone');
  assertPixel(f.ctx, 5, 1, MAGENTA, 'A last: changed glyph painted');
});

test('P4-A12: a rejected repaint recovers on the next successful paint', async () => {
  const f = makeFixture();
  f.presenter.glyphs = [glyph(1, ORANGE), glyph(2, ORANGE)];
  await mountDialogue(f, [7]);
  await completeInitialPaint(f);

  f.presenter.glyphs = [glyph(2, ORANGE)];
  f.host.eventStep();
  await flush();

  const failed = f.host.paintFrame({}).catch(() => null);
  await flush();
  const failingPaint = pendingPaint(f.paints);
  assert.ok(failingPaint, 'expected the failing paint to be pending');
  f.presenter.glyphs = [glyph(3, GREEN)];
  f.host.eventStep();
  await flush();

  f.boot.currentBase = [...BASE_AFTER];
  await rejectPaint(failingPaint, new Error('scene paint failed'));
  await completeAllPaints(f.paints);

  const recovery = f.host.paintFrame({});
  await flush();
  await completeAllPaints(f.paints);
  await recovery;
  await failed;

  f.presenter.glyphs = [glyph(5, MAGENTA)];
  f.host.eventStep();
  await flush();
  await completeAllPaints(f.paints);

  assertPixel(f.ctx, 0, 0, BASE_AFTER, 'rejected paint recovery: clean latest base');
  assertPixel(f.ctx, 2, 1, BASE_AFTER, 'rejected paint recovery: partial glyph gone');
  assertPixel(f.ctx, 3, 1, BASE_AFTER, 'rejected paint recovery: glyph from failed window gone');
  assertPixel(f.ctx, 5, 1, MAGENTA, 'rejected paint recovery: changed glyph painted');
});
