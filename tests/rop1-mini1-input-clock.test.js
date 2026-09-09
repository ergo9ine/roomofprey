/**
 * Two input-earned ID1 histories through the original ARM MainFrame owner and
 * actual mounted production controller/view. Supplied clock/DOM/CPU Canvas,
 * not Android input, a fresh-game story route, or whole-pack pixel parity.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { buildPopupDrawList } from '../src/minigames/popup.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadMiniExitModules, createMiniExitHost } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { miniActionCommands, miniStateFrames, verifyNativeCommands, dispatchMiniPanelKey }
  from '../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';
import { runCpuJob, nativeFrameBytes, compare565, saveNativeFrame }
  from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..'), BASE = 100000;
const sources = ['src/app.js', 'src/minigames/controller.js', 'src/minigames/view.js',
  'src/minigames/session.js', 'src/minigames/input.js',
  'tools/rop-audit/rop1-mini-action-pixel-audit.mjs', 'tools/rop-audit/rop1-mini-exit-fast-audit.mjs',
  'tools/rop-audit/rop1-cpu-render-harness.mjs', 'tools/rop-audit/rop1_native_cpu.py'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = () => Object.fromEntries(sources.map(p => [p, sha(readFileSync(resolve(root, p)))]));
const key = value => ({ key: value, code: value === 'Enter' ? 'Enter' : `Digit${value}`, repeat: false });
const clock = ms => ({ clock_ms: BASE + ms });
const call = (name, ...args) => ({ call: name, ...(args.length ? { args } : {}) });
const processRender = () => [call('MainFrame_Process'), call('MainFrame_Render')];
const snapshot = label => [
  { read: { symbol: '_iCurMiniIdx', size: 1 } },
  { read_heap: { symbol: '_iIDMiniInfo', allocation_size: 24, size: 13 } },
  { read_heap: { symbol: '_iIDMiniDry', allocation_size: 392, size: 165 } },
  { frame: label },
];
// These original ARM inputs/bytes are immutable. Reusing them does not reuse
// old web screenshots: every run below mounts/rasterizes the current product.
const retainedNative = {
  'press-between-frames': ['mini1-input-clock-JgUCVv', 'f9c0d97162b0c0a220b8b12a698a96472cb6554e7d7f93405e8be72594381d6a'],
  'release-between-frames': ['mini1-input-clock-swhK46', '1c518a060e9f0dc49b9325eaec92b06c98806c861b1c354e750f7a22a25f7051'],
  'before-first-raf': ['mini1-input-clock-XFQIOf', '48b016b9c5cbb7243a613a933763a012457fc69e9b14ed8b2a05f4eaf2776f68'],
  'any-key-release': ['mini1-input-clock-uleKVL', '62e41303c9c0520d4872664a6e2d960d44a93edcd3a77b166ad27864559bad4a'],
};

function commandsFor(kind) {
  // Existing cold-start recipe; no heat/stage/timestamp/result state writes.
  const commands = miniActionCommands({ id: 1, ops: [] });
  if (kind === 'before-first-raf') {
    commands.push(clock(25), call('MainFrame_KeyPressed', 53), ...snapshot('intro-pressed-25'),
      clock(50), ...processRender(), ...snapshot('first-render-50'),
      clock(75), call('MainFrame_KeyReleased', 53), ...snapshot('intro-released-75'),
      clock(100), ...processRender(), ...snapshot('after-release-100'));
    return commands;
  }
  commands.push(call('MainFrame_KeyPressed', 53), ...processRender(),
    call('MainFrame_KeyReleased', 53));
  if (kind === 'press-between-frames') {
    commands.push(clock(25), call('MainFrame_KeyPressed', 53));
    for (let ms = 50; ms <= 500; ms += 50) commands.push(clock(ms), ...processRender());
    commands.push(...snapshot('press-25-observe-500'));
  } else {
    assert.ok(['release-between-frames', 'any-key-release'].includes(kind));
    commands.push(call('MainFrame_KeyPressed', 53));
    for (let ms = 50; ms <= 1000; ms += 50) commands.push(clock(ms), ...processRender());
    commands.push(...snapshot('held-1000'), clock(1025),
      call('MainFrame_KeyReleased', kind === 'any-key-release' ? 65 : 53),
      ...snapshot(kind === 'any-key-release' ? 'other-key-released-1025' : 'released-1025'));
    if (kind === 'any-key-release') commands.push(clock(1050), ...processRender(), ...snapshot('other-key-released-observe-1050'));
    else {
      for (let ms = 1050; ms <= 4050; ms += 50) commands.push(clock(ms), ...processRender());
      commands.push(...snapshot('released-1025-observe-4050'));
    }
  }
  return commands;
}

function nativeSamples(native) {
  const frames = miniStateFrames(native, 1).filter(r => r.frame.frame !== 'intro');
  const dryReads = native.observations.filter(o => o.read_heap?.symbol === '_iIDMiniDry').slice(1);
  assert.equal(frames.length, dryReads.length);
  return frames.map((row, i) => {
    const stamp = Number(Buffer.from(dryReads[i].hex, 'hex').readBigInt64LE(104));
    return { ...row, releasedAt0: stamp === 0 ? null : stamp - BASE };
  });
}

async function webSamples(kind, native, directory) {
  const modules = await loadMiniExitModules(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
  const env = createRasterMiniEnvironment(root), rows = [], original = nativeSamples(native);
  let h, hostCtx;
  try {
    h = createMiniExitHost(host, modules, env, 1, { beforeMount(c) {
      hostCtx = c;
      c.childItems = name => modules.assets.groupChildren(modules.manifest, name)
        .map(image => ({ url: image.src, format: image.format }));
      c.sprites = modules.sprites;
    } });
    await env.raster.settle();
    assert.equal(h.walk(e => /불러오지 못|그림 일부가 없어|그림을 찾을 수 없|크기가 다릅니다/.test(e.textContent ?? '')).length, 0);
    const canvases = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400);
    assert.equal(canvases.length, 1);
    const canvas = canvases[0], ctx = canvas.getContext('2d'), origin = h.now();
    // Approved ROP1-B142 (S20-01): p/RMGC[4]'s 28 genuine 0x0000 black outline
    // pixels are transparent in the APK and drawn opaque black in Pack 1.
    const arrowMeta = modules.assets.groupChildren(modules.manifest, 'p/RMGC')[4];
    const arrowRawBytes = readFileSync(resolve(root, 'public', arrowMeta.src.slice(1)));
    const arrowApkImg = await env.raster.api.loadImage(arrowRawBytes);
    const arrowB142Img = await env.raster.api.loadImage(
      Buffer.from(modules.assets.restorePackedOpaqueBlack(arrowRawBytes).bytes),
    );
    const arrowApkCv = env.raster.createCanvas(arrowMeta.width, arrowMeta.height);
    arrowApkCv.getContext('2d').drawImage(arrowApkImg, 0, 0);
    const arrowApkRgba = arrowApkCv.getContext('2d').getImageData(0, 0, arrowMeta.width, arrowMeta.height).data;
    const arrowB142Cv = env.raster.createCanvas(arrowMeta.width, arrowMeta.height);
    arrowB142Cv.getContext('2d').drawImage(arrowB142Img, 0, 0);
    const arrowB142Rgba = arrowB142Cv.getContext('2d').getImageData(0, 0, arrowMeta.width, arrowMeta.height).data;
    const arrowBlackOutlineOffsets = [];
    for (let py = 0; py < arrowMeta.height; py += 1) {
      for (let px = 0; px < arrowMeta.width; px += 1) {
        const idx = (py * arrowMeta.width + px) * 4;
        if (arrowApkRgba[idx + 3] === 0 && arrowB142Rgba[idx + 3] === 255) {
          assert.deepEqual([...arrowB142Rgba.subarray(idx, idx + 4)], [0, 0, 0, 255]);
          arrowBlackOutlineOffsets.push([px, py]);
        }
      }
    }
    assert.equal(arrowBlackOutlineOffsets.length, 28, 'p/RMGC[4] has 28 genuine 0x0000 black outline pixels');
    const capture = label => {
      const n = original[rows.length]; assert.equal(n.frame.frame, label);
      const snap = h.mounted.session.snapshot();
      const web = Object.fromEntries(Object.keys(n.state).map(name => [name, snap[name]]));
      // Explicit release-history oracles. The native snapshots carry the APK's
      // preloaded 3000ms byte on every cell even before a hold ends, so the
      // port's releasedAt/decayDelay pair is never inferred from the snapshot
      // under test. Each label states why the port may differ:
      // - Approved ROP1-B42 (S13-R5-03): the unpatched APK stamped cooldown on
      //   every OK release, including popup dismissal where no hold existed.
      //   The port records a release only for a cell that was actually held.
      //   press-between-frames/held-1000/before-first-raf have no held release
      //   (the release at 0 or 75 dismissed the instruction popup).
      // - Approved ROP1-B97 (S13-02): releasing an unlatched key while key 5 is
      //   held is ignored, so the active hold continues and heats through
      //   1050ms (heat[0] = 1050 instead of stopping at 1000), with no release
      //   timestamp or cooldown written.
      // - released-1025 is a real held OK release: it must write both the
      //   callback clock (1025) and the non-hot 3000ms grace. The following
      //   4050 sample is that grace having expired and re-stamped by Process.
      const expectedState = { ...n.state };
      const releaseHistory = {
        'press-between-frames': {
          'press-25-observe-500': { decayDelay0: 0, releasedAt0: null },
        },
        'release-between-frames': {
          'held-1000': { decayDelay0: 0, releasedAt0: null },
          'released-1025': { decayDelay0: 3000, releasedAt0: 1025, holdRelease: true },
          'released-1025-observe-4050': { decayDelay0: 0, releasedAt0: 4050 },
        },
        'before-first-raf': {
          'intro-pressed-25': { decayDelay0: 0, releasedAt0: null },
          'first-render-50': { decayDelay0: 0, releasedAt0: null },
          'intro-released-75': { decayDelay0: 0, releasedAt0: null },
          'after-release-100': { decayDelay0: 0, releasedAt0: null },
        },
        'any-key-release': {
          'held-1000': { decayDelay0: 0, releasedAt0: null },
          'other-key-released-1025': { decayDelay0: 0, releasedAt0: null },
          'other-key-released-observe-1050': { decayDelay0: 0, releasedAt0: null, heat0: 1050 },
        },
      };
      const expectedRelease = releaseHistory[kind]?.[label];
      if (!expectedRelease) throw new Error(`${kind}:${label}: input history has an explicit release oracle`);
      expectedState.decayDelay = [expectedRelease.decayDelay0, ...n.state.decayDelay.slice(1)];
      if ('heat0' in expectedRelease) expectedState.heat = [expectedRelease.heat0, ...n.state.heat.slice(1)];
      const expectedReleasedAt0 = expectedRelease.releasedAt0;
      const rawNativeBytes = nativeFrameBytes(n.frame);
      const webRgba = ctx.getImageData(0, 0, 240, 400).data;
      const rawComparison = compare565(rawNativeBytes, webRgba);
      let expectedFrameBytes = rawNativeBytes;
      if (snap.popup !== -1) {
        // Approved ROP1-B142 (S20-01): while the popup is open, EventMgr_drawDnArrow
        // (0x36114, 0x36158-0x36160) draws p/RMGC[4] at y - (frame % 6 === 1 ? 1 : 0)
        // with its 28 genuine 0x0000 black outline pixels opaque instead of transparent.
        const popupPlan = buildPopupDrawList(snap);
        assert.ok(popupPlan);
        assert.equal(rawComparison.different_pixels, 28, `${label}: raw APK differs on exactly p/RMGC[4]'s 28 black outline pixels`);
        const arrowY = popupPlan.arrow.y - ((hostCtx?.gameFrame ?? 0) % 6 === 1 ? 1 : 0);
        expectedFrameBytes = Buffer.from(rawNativeBytes);
        for (const [px, py] of arrowBlackOutlineOffsets) {
          const offset = ((arrowY + py) * 240 + (popupPlan.arrow.x + px)) * 2;
          expectedFrameBytes.writeUInt16LE(0x0000, offset);
        }
      }
      const row = { label, input_elapsed_ms: h.now() - origin, controller_elapsed_ms: h.mounted.controller.nowMs,
        native_state: n.state, expected_state: expectedState, web_state: web, native_released_at_0: n.releasedAt0,
        expected_released_at_0: expectedReleasedAt0,
        web_released_at_0: snap.releasedAt[0], hold_release: expectedRelease.holdRelease === true,
        differing_state_fields: Object.keys(n.state).filter(name => !isDeepStrictEqual(expectedState[name], web[name])),
        raw_apk_different_pixels: rawComparison.different_pixels,
        ...compare565(expectedFrameBytes, webRgba),
      };
      if (row.hold_release) {
        // Negative control: the same oracle must reject an observed snapshot
        // that omits either write of a real held-key release.
        const missingWrites = { ...row.expected_state, decayDelay: [0, ...row.expected_state.decayDelay.slice(1)] };
        assert.equal(isDeepStrictEqual(missingWrites, row.expected_state), false, `${label}: omitted release delay is rejected`);
        assert.notEqual(row.expected_released_at_0, null, `${label}: omitted release timestamp is rejected`);
      }
      saveNativeFrame(env.raster.api, n.frame, resolve(directory, `${label}-native.png`));
      writeFileSync(resolve(directory, `${label}-web.png`), canvas.toBuffer('image/png'), { flag: 'wx' });
      rows.push(row);
    };
    if (kind === 'before-first-raf') {
      // The production mount's initial paint is not a scheduled mini RAF.
      assert.equal(h.mounted.controller.nowMs, 0);
      assert.equal(h.pending(), 1);
      h.advance(25, { mini: false });
      dispatchMiniPanelKey(h, key('Enter'), 'keydown');
      capture('intro-pressed-25');
      h.advanceFrame(25); capture('first-render-50');
      h.advance(25, { mini: false });
      dispatchMiniPanelKey(h, key('Enter'), 'keyup');
      capture('intro-released-75');
      h.advanceFrame(25); capture('after-release-100');
      assert.equal(rows.length, original.length);
      assert.equal(h.resolves.length, 0);
      return rows;
    }
    h.advanceFrame(0);
    dispatchMiniPanelKey(h, key('Enter'), 'keydown');
    h.advanceFrame(0);
    dispatchMiniPanelKey(h, key('Enter'), 'keyup');
    assert.equal(h.mounted.session.popup, -1);
    assert.equal(h.mounted.session.holding, null);
    assert.equal(h.mounted.controller.nowMs, 0);
    if (kind === 'press-between-frames') {
      h.advance(25, { mini: false });
      dispatchMiniPanelKey(h, key('5'), 'keydown');
      h.advanceFrame(25);
      for (let ms = 100; ms <= 500; ms += 50) h.advanceFrame(50);
      capture('press-25-observe-500');
    } else {
      dispatchMiniPanelKey(h, key('5'), 'keydown');
      for (let ms = 50; ms <= 1000; ms += 50) h.advanceFrame(50);
      capture('held-1000');
      h.advance(25, { mini: false });
      dispatchMiniPanelKey(h, kind === 'any-key-release' ? { key: 'A', code: 'KeyA', repeat: false } : key('5'), 'keyup');
      capture(kind === 'any-key-release' ? 'other-key-released-1025' : 'released-1025');
      h.advanceFrame(25);
      if (kind === 'any-key-release') capture('other-key-released-observe-1050');
      else {
        for (let ms = 1100; ms <= 4050; ms += 50) h.advanceFrame(50);
        capture('released-1025-observe-4050');
      }
    }
    assert.equal(rows.length, original.length);
    assert.equal(h.resolves.length, 0, 'Neither history acknowledges a result');
    return rows;
  } finally { try { h?.close(); } finally { env.restore(); } }
}

for (const kind of ['press-between-frames', 'release-between-frames', 'before-first-raf', 'any-key-release']) {
  test(`ID1 original ARM and mounted view agree: ${kind}`, async () => {
    const before = pins(), directory = mkdtempSync(resolve(root, 'scratch/mini1-input-clock-'));
    console.log(JSON.stringify({ id1_input_clock_start: { kind, directory, source: before } }));
    const commands = commandsFor(kind), [savedDirectory, savedHash] = retainedNative[kind];
    const retained = resolve(root, 'scratch', savedDirectory, 'native.json');
    let native;
    if (existsSync(retained) && process.env.ROP1_MINI1_FRESH_NATIVE !== '1') {
      const bytes = readFileSync(retained); assert.equal(sha(bytes), savedHash, 'retained native source pin');
      native = JSON.parse(bytes);
      console.log(JSON.stringify({ id1_native_reuse: { kind, original: retained, sha256: savedHash, cpu_executed: false } }));
    } else native = await runCpuJob(root, commands, resolve(directory, 'native.json'));
    verifyNativeCommands(native, commands);
    const rows = await webSamples(kind, native, directory), after = pins();
    console.log(JSON.stringify({ id1_input_clock_result: { kind, directory, rows, source_unchanged: isDeepStrictEqual(before, after) } }));
    assert.deepEqual(after, before, 'Product and execution harness source must remain fixed');
    if (kind === 'press-between-frames') {
      assert.equal(rows[0].native_state.heat[0], 475);
      assert.equal(rows[0].native_state.stages[0], -1);
    } else if (kind === 'release-between-frames') {
      assert.equal(rows[0].native_state.heat[0], 1000);
      assert.equal(rows[1].native_released_at_0, 1025);
      assert.equal(rows[2].native_state.heat[0], 1000);
      assert.equal(rows[2].native_state.stages[0], 1);
      // A real held OK release at 1025ms writes both the callback clock and
      // the non-hot 3000ms grace; neither value comes from the observed row.
      const released = rows.find(row => row.label === 'released-1025');
      assert.equal(released.expected_released_at_0, 1025, 'held release callback clock');
      assert.equal(released.expected_state.decayDelay[0], 3000, 'held release non-hot grace');
      assert.equal(released.web_released_at_0, 1025, 'port records the held release callback clock');
      assert.equal(released.web_state.decayDelay[0], 3000, 'port records the held release non-hot grace');
    }
    for (const row of rows) {
      assert.deepEqual(row.web_state, row.expected_state ?? row.native_state, row.label + ': input-earned state');
      assert.equal(row.web_released_at_0, 'expected_released_at_0' in row ? row.expected_released_at_0 : row.native_released_at_0, row.label + ': callback timestamp');
      assert.equal(row.different_pixels, 0, row.label + ': supplied-clock CPU Canvas RGB565 surface');
    }
  });
}

// Compatibility/pause/receipt tests use the real controller with an explicit
// semantic fixture setup. They are not additional original CPU/pixel credit.
function clockFixture({ nativeDryerInput = true, nativeKeyRender = false, id = 1, intro = false,
  onNativePuzzlePoint = () => {}, onNativeWallPoint = () => null, onNativeLockPoint = () => null,
  onNativeSlatePoint = () => {}, } = {}) {
  const session = new MiniGameSession({ id }); if (!intro) session.onConfirm();
  let time = BASE, next = 0; const pending = new Map(), draws = [], exits = [], timerPauses = [];
  const controller = createMiniGameController(session, { nativeDryerInput, nativeKeyRender, now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(token) { pending.delete(token); } },
    onPaint(snap, phase) { draws.push({ snap, phase }); }, onExit(result, receipt) { exits.push({ result, receipt }); },
    onTimerPause(paused) { timerPauses.push(paused); },
    onNativeWallPoint, onNativeLockPoint, onNativeSlatePoint,
    onNativePuzzlePoint(point) { onNativePuzzlePoint(point, session); },
  });
  return { session, controller, draws, exits, timerPauses, at(ms) { time = BASE + ms; },
    frame(ms) { time = BASE + ms; const callbacks = [...pending.values()]; pending.clear();
      assert.equal(callbacks.length, 1); callbacks[0](time); },
  };
}

test('ID1 opt-in samples before first RAF without input paint or double charging', () => {
  const f = clockFixture();
  try {
    f.at(25); f.controller.routeKeyEvent(key('5'));
    assert.equal(f.draws.length, 0); assert.equal(f.session.heat[0], 0);
    f.frame(500); assert.equal(f.controller.nowMs, 500); assert.equal(f.session.heat[0], 475);
  } finally { f.controller.destroy(); }
});

for (const gap of [250, 251, 5000]) test(`ID1 opt-in charges ${gap}ms foreground gap; callback release still does not draw`, () => {
  const f = clockFixture();
  try {
    f.controller.routeKeyEvent(key('5')); f.frame(gap);
    assert.equal(f.controller.nowMs, gap);
    assert.equal(f.session.heat[0], gap > 400 ? Math.min(4000, gap) : 0);
    const drawn = f.draws.length; f.at(gap + 25); f.controller.routeKeyUp(key('5'));
    assert.equal(f.session.releasedAt[0], gap + 25); assert.equal(f.draws.length, drawn);
  } finally { f.controller.destroy(); }
});

test('ID1 pause abandons hold without grace and resume anchors before first resumed RAF', () => {
  const f = clockFixture();
  try {
    f.controller.routeKeyEvent(key('5')); f.frame(500); f.at(550); f.controller.pause();
    assert.equal(f.session.holding, null); assert.equal(f.session.releasedAt[0], null);
    assert.equal(f.controller.nowMs, 550);
    f.at(10550); assert.equal(f.controller.routeKeyUp(key('5')), false);
    assert.equal(f.session.releasedAt[0], null); f.controller.resume();
    f.at(10575); f.controller.routeKeyEvent(key('5')); f.frame(11050);
    assert.equal(f.controller.nowMs, 1050); assert.equal(f.session.heat[0], 975);
  } finally { f.controller.destroy(); }
});

test('ID1 native result ACK exits before another Process/paint with retained-frame receipt identity', () => {
  const f = clockFixture();
  try {
    let ms = 0;
    for (const index of [0, 1, 2, 5]) {
      f.controller.press(index); ms += 1500; f.frame(ms); f.controller.release();
    }
    f.frame(ms); assert.equal(f.session.popup, 2);
    const drawn = f.draws.length, tick = f.session.tick.bind(f.session); let ticks = 0;
    f.session.tick = (...args) => { ticks++; return tick(...args); };
    f.controller.routeKeyEvent(key('Enter')); assert.equal(f.exits.length, 0); f.frame(ms);
    assert.equal(ticks, 0); assert.equal(f.draws.length, drawn); assert.equal(f.exits.length, 1);
    assert.equal(f.exits[0].receipt.kind, 'native-key-render-exit');
    assert.equal(f.exits[0].receipt.session, f.session); assert.equal(f.exits[0].receipt.controller, f.controller);
    assert.equal(f.controller.routeKeyUp(key('5')), false, 'a retired result owner cannot admit release');
  } finally { f.controller.destroy(); }
});

test('unflagged ID1 semantic adapter retains its immediate paint and 250ms clamp', () => {
  const f = clockFixture({ nativeDryerInput: false });
  try {
    f.frame(0); f.at(25); f.controller.routeKeyEvent(key('5'));
    assert.ok(f.draws.length > 1); assert.equal(f.session.holding.startMs, 0);
    f.frame(500); assert.equal(f.controller.nowMs, 0); assert.equal(f.session.heat[0], 0);
  } finally { f.controller.destroy(); }
});

test('nativeDryerInput cannot opt another minigame into the ID1 adapter', () => {
  const f = clockFixture({ id: 0 });
  try { assert.equal(f.controller.nativeDryerInput, false); }
  finally { f.controller.destroy(); }
});


test('ID1 app Hide/Show terminates held OK at the single hide sample and samples clock/anchor once (Approved ROP1-B113)', () => {
  const f = clockFixture();
  try {
    f.controller.routeKeyEvent(key('5')); f.frame(330); f.at(385);
    assert.notEqual(f.controller._pendingNativeKey, null); assert.notEqual(f.session.holding, null);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller.nowMs, 385); assert.equal(f.controller._lastT, BASE + 385);
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 385); assert.equal(f.session.decayDelay[0], 3000);
    f.at(410); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller.nowMs, 385); assert.equal(f.controller._lastT, BASE + 385);
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 385);
    // Approved ROP1-B84: the app Hide now pauses the armed gas clock.
    assert.deepEqual(f.timerPauses, [false, true]);
    f.controller.setActive(true, { appNotification: true });
    f.at(420); f.controller.setActive(true, { appNotification: true });
    // Approved ROP1-B379 (S18-01): app Show re-anchors the frame clock, so the 25ms hidden span (385->410) never enters nowMs; only the 30ms visible span counts.
    f.frame(440); assert.equal(f.controller.nowMs, 415); assert.equal(f.session.heat[0], 0);
    f.controller.routeKeyUp(key('5')); assert.equal(f.session.releasedAt[0], 385);
  } finally { f.controller.destroy(); }
});

test('ID1 app hidden span pauses grace; it expires after visible time and decays on the next frame (Approved ROP1-B379)', () => {
  const f = clockFixture();
  try {
    f.controller.press(1); f.frame(550); f.controller.release();
    assert.equal(f.session.heat[1], 550); assert.equal(f.session.decayDelay[1], 3000);
    f.controller.setActive(false, { appNotification: true });
    f.at(3850); f.controller.setActive(true, { appNotification: true });
    // Approved ROP1-B379 (S18-01): the 3300ms hidden span consumes no grace;
    // only the 55ms visible span counts, so the 3000ms grace is still intact.
    f.frame(3905); assert.equal(f.controller.nowMs, 605);
    assert.equal(f.session.heat[1], 550); assert.equal(f.session.decayDelay[1], 3000);
    assert.equal(f.session.releasedAt[1], 550); assert.deepEqual(f.timerPauses, [false, true, false]);
    // 3000ms of VISIBLE time burns the grace (the expiry pass subtracts nothing).
    f.frame(6905); assert.equal(f.session.decayDelay[1], 0); assert.equal(f.session.releasedAt[1], 3605);
    assert.equal(f.session.heat[1], 550);
    f.frame(6960); assert.equal(f.session.heat[1], 495);
  } finally { f.controller.destroy(); }
});

test('ID1 hidden Digit5 UP is dropped while Hide terminates the keyboard hold (Approved ROP1-B113)', () => {
  // Approved ROP1-B113 (S05-01, round 10): Hide terminates a live ID1 keyboard
  // hold at the hide clock sample before Android's v6 lambda$queueKey (mid 188
  // @0x3cea8 pc 0x00-0x10) drops hidden key UP, so hidden elapsed time cannot
  // heat after Show. The hidden UP itself still changes nothing while paused.
  const f = clockFixture();
  try {
    f.at(55); f.controller.routeKeyEvent(key('5')); f.frame(440);
    assert.equal(f.session.heat[0], 0); assert.equal(f.session.stages[0], -1);
    assert.notEqual(f.session.holding, null);
    f.controller.setActive(false, { appNotification: true }); f.at(3740);
    assert.equal(f.controller._pendingNativeKey, null);
    assert.equal(f.session.holding, null, 'Hide terminates the live keyboard hold');
    assert.equal(f.session.releasedAt[0], 440); assert.equal(f.session.decayDelay[0], 3000);
    const localClock = f.controller.nowMs, anchor = f.controller._lastT, paints = f.draws.length;
    const timerPauses = [...f.timerPauses], tick = f.session.tick.bind(f.session); let ticks = 0;
    f.session.tick = (...args) => { ticks++; return tick(...args); };
    assert.equal(f.controller.routeKeyUp(key('5')), false);
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 440, 'dropped hidden UP does not re-stamp release');
    assert.equal(f.session.decayDelay[0], 3000);
    assert.equal(f.session.heat[0], 0); assert.equal(f.session.stages[0], -1);
    assert.equal(f.controller.active, false); assert.equal(f.controller._nativeAppInactive, true);
    assert.equal(f.controller._frameId, null); assert.equal(ticks, 0);
    assert.equal(f.controller.nowMs, localClock); assert.equal(f.controller._lastT, anchor);
    assert.equal(f.draws.length, paints); assert.deepEqual(f.timerPauses, timerPauses);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller.nowMs, localClock); assert.equal(f.controller._lastT, anchor);
    f.controller.setActive(true, { appNotification: true }); f.frame(3795);
    // Approved ROP1-B379 (S18-01): the 3300ms hidden span is paused, so nowMs advances only by the 55ms visible span (440->495).
    assert.equal(f.controller.nowMs, 495, 'hidden elapsed is paused by the real Process');
    assert.equal(f.session.holding, null, 'terminated hold stays released after Show');
    assert.equal(f.session.heat[0], 0);
    assert.equal(f.session.releasedAt[0], 440); assert.equal(ticks, 1);
    assert.equal(f.controller.routeKeyUp(key('5')), true, 'the post-show UP delivers without re-stamping');
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 440); assert.equal(f.session.decayDelay[0], 3000);
  } finally { f.controller.destroy(); }
});

test('ID1 hidden OK UP is dropped; Hide releases the hot hold with 10s grace so hidden span does not heat (Approved ROP1-B113)', () => {
  // Approved ROP1-B113 (S05-01, round 10): Hide releases the hot keyboard hold
  // at the hide clock with 10s hot grace before v6 key gate (mid 188) drops a
  // hidden UP, preventing 1500 -> 4000 heat accrual across the hidden span.
  const f = clockFixture();
  try {
    f.controller.routeKeyEvent(key('5')); f.frame(1500);
    assert.equal(f.session.heat[0], 1500); assert.equal(f.session.stages[0], 2);
    assert.notEqual(f.session.holding, null);
    f.controller.setActive(false, { appNotification: true }); f.at(4800);
    const paints = f.draws.length, anchor = f.controller._lastT;
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 1500); assert.equal(f.session.decayDelay[0], 10000);
    assert.equal(f.controller.routeKeyUp(key('5')), false);
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 1500); assert.equal(f.session.decayDelay[0], 10000);
    assert.equal(f.session.heat[0], 1500);
    assert.equal(f.controller.nowMs, 1500); assert.equal(f.controller._lastT, anchor);
    assert.equal(f.draws.length, paints);
    f.controller.setActive(true, { appNotification: true }); f.frame(4855);
    // Approved ROP1-B379 (S18-01): the 3300ms hidden span is paused, so nowMs advances only by the 55ms visible span (1500->1555).
    assert.equal(f.controller.nowMs, 1555);
    assert.equal(f.session.heat[0], 1500, 'released on Hide: hidden span does not heat to 4000 and stays within 10s grace');
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 1500); assert.equal(f.session.decayDelay[0], 10000);
    assert.equal(f.controller.routeKeyUp(key('5')), true, 'the post-show UP delivers without overwriting the Hide stamp');
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 1500); assert.equal(f.session.decayDelay[0], 10000);
    // 10000ms of VISIBLE time burns the hot grace (the expiry pass subtracts nothing).
    f.frame(14800);
    assert.equal(f.session.decayDelay[0], 0); assert.equal(f.session.releasedAt[0], 11500);
    f.frame(14855);
    assert.equal(f.session.heat[0], 1445);
  } finally { f.controller.destroy(); }
});

test('Approved ROP1-B379 (S18-01): app Hide/Show pauses Dryer steam grace and cooling clocks', () => {
  // The APK burns both clocks across the hidden span (MiniGame_HideNotify
  // 0x53b50 / ShowNotify 0x53b08 never touch the Dry struct and the clock
  // is wall time); Approved ROP1-B379 pauses them in the port: the hidden
  // span consumes no grace and removes no heat, resuming from hide values.
  const f = clockFixture();
  try {
    f.controller.press(0); f.frame(4000);
    assert.equal(f.session.heat[0], 4000);
    f.controller.release();
    assert.equal(f.session.decayDelay[0], 10000);
    // Hide 8s, show: the full 10s grace is still left (only visible time counts).
    f.controller.setActive(false, { appNotification: true });
    f.at(12000); f.controller.setActive(true, { appNotification: true });
    f.frame(12055);
    assert.equal(f.session.heat[0], 4000, 'hidden 8s does not cool');
    assert.equal(f.session.decayDelay[0], 10000, 'hidden 8s does not burn the 10s grace');
    assert.equal(f.session.stages[0], 2);
    // The old 10000ms wall deadline (release 4000 + 10000 = 14000) is survived:
    // hidden time never counts toward the stage-2 grace.
    f.frame(14000);
    assert.equal(f.session.decayDelay[0], 10000, 'grace survives at the old 10000ms wall deadline');
    assert.equal(f.session.heat[0], 4000);
    // Exactly 10000ms of VISIBLE time expires the grace: alive at 9999ms
    // visible (wall 21999), gone at 10000ms visible (wall 22000), and the
    // expiry pass subtracts no heat.
    f.frame(21999);
    assert.equal(f.session.decayDelay[0], 10000, 'grace alive at 9999ms visible');
    f.frame(22000);
    assert.equal(f.session.decayDelay[0], 0, 'grace expires at exactly 10000ms visible');
    assert.equal(f.session.heat[0], 4000, 'expiry pass subtracts nothing');
    f.frame(22055);
    assert.equal(f.session.heat[0], 3945, 'cooling resumes at 55ms/frame');
    // A cooling cell keeps its heat across a 10s hide.
    f.controller.setActive(false, { appNotification: true });
    f.at(32055); f.controller.setActive(true, { appNotification: true });
    f.frame(32055);
    assert.equal(f.session.heat[0], 3945, 'Show frame itself cools nothing');
    f.frame(32110);
    assert.equal(f.session.heat[0], 3890, 'hidden 10s does not cool; only the 55ms visible cools');
  } finally { f.controller.destroy(); }
});

test('Approved ROP1-B379 (S18-01) rollback: backward app Show sample keeps the Hide high-water anchor', () => {
  // Production path: controller.setActive(true, { appNotification: true })
  // with the injected clock going backwards (Show 3500 after Hide 3600).
  // The Hide branch stores the high-water anchor (Math.max) and _frame
  // never lets _lastT move backwards; Show must keep that floor instead of
  // replacing it with the backward sample. Before the fix the first
  // resumed Process at 3600 charged the 100ms (3600-3500) and cooled 500
  // to 400.
  const f = clockFixture();
  try {
    f.controller.press(0); f.frame(550); f.controller.release();
    f.frame(3550); f.frame(3600);
    assert.equal(f.session.heat[0], 500, 'cooling cell holds 500 before Hide');
    assert.equal(f.controller.now(), 3600, 'active clock 3600 before Hide');
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._lastT, BASE + 3600, 'Hide stores the 3600 high-water anchor');
    f.at(3500); f.controller.setActive(true, { appNotification: true });
    assert.equal(f.controller._lastT, BASE + 3600, 'backward Show keeps the Hide anchor as the floor');
    f.frame(3600);
    assert.equal(f.controller.now(), 3600, 'return to the floor charges no time');
    assert.equal(f.session.heat[0], 500, 'return to the floor cools nothing');
    // Forward motion after the floor resumes cooling normally.
    f.frame(3655);
    assert.equal(f.controller.now(), 3655);
    assert.equal(f.session.heat[0], 445, 'forward 55ms after the floor cools 500 to 445');
  } finally { f.controller.destroy(); }
});

test('Approved ROP1-B379 (S18-01) ordinary rollback: ordinary pause/resume keeps the base anchor (no app floor)', () => {
  // Production path: controller.pause()/resume() (and app Show after an
  // ordinary pause). MiniGame_HideNotify 0x53b50 / MiniGame_ShowNotify
  // 0x53b08 never touch the Dry struct; the high-water floor is an app
  // Hide/Show pause mechanism only. Ordinary resume re-anchors to
  // nativeNow() (BASE+3500), so Process at 3600 charges 100ms and cools
  // 500 to 400, instead of keeping the 3600 floor.
  const f = clockFixture();
  try {
    f.controller.press(0); f.frame(550); f.controller.release();
    f.frame(3550); f.frame(3600);
    assert.equal(f.session.heat[0], 500, 'cooling cell holds 500 before ordinary pause');
    assert.equal(f.controller.now(), 3600, 'active clock 3600 before ordinary pause');
    f.controller.pause();
    assert.equal(f.controller._nativeAppInactive, false, 'ordinary pause is not an app Hide');
    f.at(3500); f.controller.resume();
    assert.equal(f.controller._lastT, BASE + 3500, 'ordinary resume re-anchors to the backward sample (no floor)');
    f.frame(3600);
    assert.equal(f.controller.now(), 3700, 'ordinary resume charges 100ms (3600-3500)');
    assert.equal(f.session.heat[0], 400, 'ordinary resume cools 500 to 400');
    f.frame(3655);
    assert.equal(f.controller.now(), 3755);
    assert.equal(f.session.heat[0], 345, 'forward 55ms cools 400 to 345');
  } finally { f.controller.destroy(); }
  const g = clockFixture();
  try {
    g.controller.press(0); g.frame(550); g.controller.release();
    g.frame(3550); g.frame(3600);
    assert.equal(g.session.heat[0], 500, 'cooling cell holds 500 before ordinary pause');
    g.controller.pause();
    g.at(3500); g.controller.setActive(true, { appNotification: true });
    assert.equal(g.controller._lastT, BASE + 3500, 'app Show after an ordinary pause keeps the base anchor (no floor)');
    g.frame(3600);
    assert.equal(g.controller.now(), 3700, 'app Show after ordinary pause charges 100ms');
    assert.equal(g.session.heat[0], 400, 'app Show after ordinary pause cools 500 to 400');
  } finally { g.controller.destroy(); }
});

test('ID1 hidden release admission excludes ordinary pause, semantic adapters, other IDs and destroyed owners', () => {
  const paused = clockFixture(), semantic = clockFixture({ nativeDryerInput: false });
  const puzzle = clockFixture({ id: 2, nativeKeyRender: true }), destroyed = clockFixture();
  try {
    paused.controller.routeKeyEvent(key('5')); paused.frame(440);
    paused.controller.setActive(false, { appNotification: true }); paused.controller.pause(); paused.at(3740);
    const pausedSnapshot = paused.session.snapshot(), pausedClock = paused.controller.nowMs;
    assert.equal(paused.controller.routeKeyUp(key('5')), false);
    assert.deepEqual(paused.session.snapshot(), pausedSnapshot); assert.equal(paused.controller.nowMs, pausedClock);
    semantic.controller.routeKeyEvent(key('5')); semantic.controller.setActive(false, { appNotification: true });
    semantic.at(3300); const semanticSnapshot = semantic.session.snapshot();
    assert.equal(semantic.controller.routeKeyUp(key('5')), false);
    assert.deepEqual(semantic.session.snapshot(), semanticSnapshot);
    puzzle.controller.queueNativePuzzlePoint({ x: 147, y: 187 });
    puzzle.controller.setActive(false, { appNotification: true }); puzzle.at(3300);
    const point = puzzle.controller._pendingNativePuzzlePoint;
    assert.equal(puzzle.controller.routeKeyUp(key('5')), false);
    assert.equal(puzzle.controller._pendingNativePuzzlePoint, point);
    destroyed.controller.routeKeyEvent(key('5')); destroyed.controller.setActive(false, { appNotification: true });
    destroyed.controller.destroy(); destroyed.at(3300); const destroyedSnapshot = destroyed.session.snapshot();
    assert.equal(destroyed.controller.routeKeyUp(key('5')), false);
    assert.deepEqual(destroyed.session.snapshot(), destroyedSnapshot);
  } finally { paused.controller.destroy(); semantic.controller.destroy(); puzzle.controller.destroy(); destroyed.controller.destroy(); }
});

test('ID1 app gas exemption cannot survive an ordinary inactive pause', () => {
  const f = clockFixture();
  try {
    f.controller.press(0); f.frame(440);
    f.controller.setActive(false, { appNotification: true }); f.controller.pause();
    assert.equal(f.controller._nativeAppInactive, false); assert.equal(f.session.holding, null);
    assert.deepEqual(f.timerPauses, [false, true]);
    f.at(5440); f.controller.resume(); f.frame(5495);
    assert.equal(f.controller.nowMs, 495); assert.deepEqual(f.timerPauses, [false, true, false]);
  } finally { f.controller.destroy(); }
});

test('ID1 app inactive popup and destroyed owners still pause the gas timer', () => {
  const intro = clockFixture({ intro: true });
  try {
    intro.controller.setActive(false, { appNotification: true });
    intro.at(3300); intro.controller.setActive(true, { appNotification: true }); intro.frame(3355);
    assert.deepEqual(intro.timerPauses, [true]); assert.equal(intro.session.popup, 0);
  } finally { intro.controller.destroy(); }
  const f = clockFixture();
  f.controller.setActive(false, { appNotification: true }); f.controller.destroy();
  assert.deepEqual(f.timerPauses, [false, true]);
});


for (const id of [0, 2]) test(`ID${id} app gas exemption keeps neutral input and local frame-clock policies`, () => {
  const f = clockFixture({ id, nativeKeyRender: true });
  try {
    assert.equal(f.controller.nativeAppTimer, true); assert.equal(f.controller.nativeDryerInput, false);
    f.frame(55); const localClock = f.controller.nowMs;
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._nativeAppInactive, true);
    // Approved ROP1-B84: the app Hide now pauses the armed gas clock.
    assert.deepEqual(f.timerPauses, [false, true]);
    f.at(3355); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller.nowMs, localClock);
    f.controller.setActive(true, { appNotification: true });
    assert.equal(f.controller._lastT, null, 'gas-only opt-in preserves the old non-ID1 resume anchor');
    f.frame(3410); assert.equal(f.controller.nowMs, localClock);
    f.frame(3465); assert.equal(f.controller.nowMs, localClock + 55);
    assert.equal(f.controller._pendingNativeKey, null); assert.deepEqual(f.timerPauses, [false, true, false]);
    f.controller.setActive(false, { appNotification: true }); f.controller.pause();
    assert.equal(f.controller._nativeAppInactive, false); assert.deepEqual(f.timerPauses, [false, true, false, true]);
    f.controller.resume(); f.controller.exit();
    // Original ID0/2 active Exit is a no-op; do not invent a terminal result.
    assert.equal(f.controller.finished, false); assert.equal(f.timerPauses.at(-1), false);
  } finally { f.controller.destroy(); }
});

for (const id of [0, 2]) test(`ID${id} app gas exemption does not resume an instruction popup or destroyed owner`, () => {
  const f = clockFixture({ id, nativeKeyRender: true, intro: true });
  try {
    f.controller.setActive(false, { appNotification: true }); f.at(3300);
    f.controller.setActive(true, { appNotification: true }); f.frame(3355);
    assert.deepEqual(f.timerPauses, [true]); assert.equal(f.session.popup, 0);
  } finally { f.controller.destroy(); }
  const active = clockFixture({ id, nativeKeyRender: true });
  active.controller.setActive(false, { appNotification: true }); active.controller.destroy();
  assert.deepEqual(active.timerPauses, [false, true]);
});

// MiniGame_HideNotify 0x53b50..0x53b8c stops sound/lock direction but never pauses gas, for every ID.
test('app gas opt-in excludes semantic adapters and includes native ID3 through6', () => {
  for (const id of [0, 1, 2, 3, 4, 5, 6]) {
    const f = clockFixture({ id, nativeDryerInput: false, nativeKeyRender: id >= 3 });
    try { assert.equal(f.controller.nativeAppTimer, id >= 3); }
    finally { f.controller.destroy(); }
  }
});

for (const { id, press } of [{ id: 0, press: '5' }, { id: 2, press: '6' }]) {
  for (const releaseKey of ['5', '6']) test(`native ID${id} hidden ${releaseKey} UP is dropped; the retained key acts at first resumed Render`, () => {
    // v6 key gate (mid 188): the hidden UP clears nothing, so the
    // app-retained key survives Hide and acts exactly once at the first
    // resumed Render - no fresh press. (v4 delivered hidden keys; v6 gates.)
    const f = clockFixture({ id, nativeKeyRender: true });
    try {
      f.frame(55); f.controller.routeKeyEvent(key(press));
      const pending = f.controller._pendingNativeKey, before = f.session.snapshot();
      const after = id === 0 ? [1, 0, 0, 0, 0, 0] : [6, 0, 5, 1, 4, 99, 3, 7, 2];
      assert.notEqual(pending, null);
      f.controller.setActive(false, { appNotification: true }); f.at(3355);
      f.controller.setActive(false, { appNotification: true });
      assert.equal(f.controller._pendingNativeKey, pending);
      const clockBefore = f.controller.nowMs, anchor = f.controller._lastT;
      const draws = f.draws.length, timerCalls = f.timerPauses.length, frame = f.controller._frameId;
      assert.equal(f.controller.routeKeyUp(key(releaseKey)), false);
      assert.equal(f.controller._pendingNativeKey, pending, 'the hidden UP retains the key');
      assert.equal(f.controller.active, false);
      assert.equal(f.controller.nowMs, clockBefore); assert.equal(f.controller._lastT, anchor);
      assert.equal(f.controller._frameId, frame); assert.equal(f.draws.length, draws);
      assert.equal(f.timerPauses.length, timerCalls); assert.deepEqual(f.session.snapshot(), before);
      f.controller.setActive(true, { appNotification: true }); f.frame(3410);
      assert.equal(f.controller._pendingNativeKey, null);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, after);
      f.frame(3465);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, after, 'the retained key acts only once');
    } finally { f.controller.destroy(); }
  });

  test(`native ID${id} app-retained key acts once on first resumed Render and UP prevents any repeat`, () => {
    const f = clockFixture({ id, nativeKeyRender: true });
    try {
      f.frame(55); f.controller.routeKeyEvent(key(press));
      const pending = f.controller._pendingNativeKey, draws = f.draws.length;
      const before = f.session.snapshot().board ?? f.session.snapshot().counters;
      const after = id === 0 ? [1, 0, 0, 0, 0, 0] : [6, 0, 5, 1, 4, 99, 3, 7, 2];
      assert.notEqual(pending, null);
      f.controller.setActive(false, { appNotification: true }); f.at(3355);
      f.controller.setActive(false, { appNotification: true });
      assert.equal(f.controller._pendingNativeKey, pending);
      f.controller.setActive(true, { appNotification: true }); f.controller.setActive(true, { appNotification: true });
      assert.equal(f.controller._pendingNativeKey, pending); assert.equal(f.draws.length, draws);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, before);
      f.frame(3410); assert.equal(f.controller._pendingNativeKey, null);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, after);
      f.controller.routeKeyUp(key(press)); f.frame(3465);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, after);
      assert.deepEqual(f.timerPauses, [false, true, false]);
    } finally { f.controller.destroy(); }
  });
}

test('native ID0 app Hide retains its wall point for exactly one scheduled Render after Show', () => {
  const consumed = [];
  const f = clockFixture({ id: 0, nativeKeyRender: true,
    onNativeWallPoint(point) { consumed.push(point); return 0; },
  });
  try {
    f.frame(55); assert.equal(f.controller.queueNativeWallPoint({ x: 90, y: 151 }), true);
    const point = f.controller._pendingNativeWallPoint, before = f.session.snapshot().counters;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeWallPoint, point);
    assert.equal(f.controller._nativeAppInputInactive, true);
    assert.equal(consumed.length, 0); assert.deepEqual(f.session.snapshot().counters, before);
    f.controller.setActive(true, { appNotification: true }); f.controller.setActive(true, { appNotification: true });
    assert.equal(consumed.length, 0); assert.equal(f.controller._nativeAppInputInactive, false);
    f.frame(3410); assert.deepEqual(consumed, [{ x: 90, y: 151 }]);
    assert.deepEqual(f.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.equal(f.controller._pendingNativeWallPoint, null);
    f.controller.routeKeyUp(key('5')); f.frame(3465);
    assert.equal(consumed.length, 1); assert.deepEqual(f.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.deepEqual(f.timerPauses, [false, true, false]);
  } finally { f.controller.destroy(); }
});

test('native ID2 app Hide retains the point until the first scheduled Render after Show', () => {
  const consumed = [];
  const f = clockFixture({ id: 2, nativeKeyRender: true,
    onNativePuzzlePoint(point, session) { consumed.push(point); session.dispatch({ type: 'move', cell: 5 }); },
  });
  try {
    f.frame(55); const before = f.session.snapshot().board;
    assert.deepEqual(before, [6, 0, 5, 1, 4, 2, 3, 7, 99]);
    assert.equal(f.controller.queueNativePuzzlePoint({ x: 147, y: 187 }), true);
    const point = f.controller._pendingNativePuzzlePoint;
    f.controller.setActive(false, { appNotification: true });
    f.at(3355); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativePuzzlePoint, point);
    assert.equal(f.controller._nativeAppInputInactive, true);
    assert.equal(consumed.length, 0); assert.deepEqual(f.session.snapshot().board, before);
    f.controller.setActive(true, { appNotification: true });
    f.controller.setActive(true, { appNotification: true });
    assert.equal(consumed.length, 0); assert.equal(f.controller._nativeAppInputInactive, false);
    f.frame(3410);
    assert.deepEqual(consumed, [{ x: 147, y: 187 }]);
    assert.deepEqual(f.session.snapshot().board, [6, 0, 5, 1, 4, 99, 3, 7, 2]);
    assert.equal(f.controller._pendingNativePuzzlePoint, null);
    f.frame(3465); assert.equal(consumed.length, 1);
    assert.deepEqual(f.timerPauses, [false, true, false]);
  } finally { f.controller.destroy(); }
});

test('native ID3 app Hide clears a held direction and its press stamp (Approved ROP1-B103)', () => {
  const f = clockFixture({ id: 3, nativeKeyRender: true });
  try {
    const initialX = f.session.snapshot().positions[0].x;
    f.at(25); f.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    f.frame(55); assert.equal(f.session.snapshot().positions[0].x, initialX - 1);
    const localClock = f.controller.nowMs;
    f.controller.setActive(false, { appNotification: true });
    f.at(3355); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._nativeSlatePressedAt, null);
    assert.equal(f.controller._nativeSlateKeyHeld, false);
    assert.equal(f.controller._nativeAppInputInactive, false);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410);
    assert.equal(f.session.snapshot().positions[0].x, initialX - 1, 'held direction cleared on Hide does not move on resume');
    assert.equal(f.controller.nowMs, localClock, 'ID3 active-clock clamp and resume anchor stay unchanged');
    assert.equal(f.controller.routeKeyUp({ key: 'ArrowLeft', code: 'ArrowLeft' }), false);
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._nativeSlatePressedAt, null);
    f.frame(3465); assert.equal(f.session.snapshot().positions[0].x, initialX - 1);
  } finally { f.controller.destroy(); }
});

for (const releaseKey of ['ArrowLeft', 'ArrowRight']) test(`native ID3 hidden ${releaseKey} UP is dropped while Hide clears the held direction (Approved ROP1-B103)`, () => {
  // Approved ROP1-B103 (S14-03, round 9): Hide clears a held ID3 direction so
  // a hidden UP dropped by the v6 key gate cannot leave stale movement on resume.
  const f = clockFixture({ id: 3, nativeKeyRender: true });
  try {
    f.at(25); f.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    f.frame(55); const heldX = f.session.snapshot().positions[0].x;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    const localClock = f.controller.nowMs, anchor = f.controller._lastT, paints = f.draws.length;
    const timerPauses = [...f.timerPauses];
    assert.equal(f.controller.routeKeyUp({ key: releaseKey, code: releaseKey }), false);
    assert.equal(f.controller._pendingNativeKey, null, 'Hide cleared the held direction');
    assert.equal(f.controller._nativeSlatePressedAt, null);
    assert.equal(f.controller._nativeSlateKeyHeld, false);
    assert.equal(f.controller.active, false); assert.equal(f.controller._frameId, null);
    assert.equal(f.controller.nowMs, localClock); assert.equal(f.controller._lastT, anchor);
    assert.equal(f.draws.length, paints); assert.deepEqual(f.timerPauses, timerPauses);
    assert.equal(f.session.snapshot().positions[0].x, heldX);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410); f.frame(3465);
    assert.equal(f.session.snapshot().positions[0].x, heldX, 'cleared direction does not move on resumed frames');
  } finally { f.controller.destroy(); }
});

test('native ID3 active point survives app Hide independently of the key latch', () => {
  const points = [];
  const f = clockFixture({ id: 3, nativeKeyRender: true, onNativeSlatePoint: p => points.push(p) });
  try {
    f.frame(55);
    f.controller.queueNativeSlatePoint({ x: 120, y: 200 });
    const point = f.controller._pendingNativeSlatePoint;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    assert.equal(f.controller._pendingNativeSlatePoint, point);
    assert.equal(f.controller._pendingNativeKey, null);
    f.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(f.controller._pendingNativeSlatePoint, point);
    assert.deepEqual(points, []);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410); f.frame(3465);
    assert.deepEqual(points, [point], 'first resumed Render consumes XY exactly once');
    assert.equal(f.controller._pendingNativeSlatePoint, null);
  } finally { f.controller.destroy(); }
});

for (const id of [0, 2, 3]) test(`native ID${id} ordinary inactive pause revokes app-retained input`, () => {
  const f = clockFixture({ id, nativeKeyRender: true });
  try {
    const before = f.session.snapshot();
    if (id === 0) { f.controller.queueNativeWallPoint({ x: 90, y: 151 }); f.controller.routeKeyEvent(key('5')); }
    else if (id === 2) { f.controller.queueNativePuzzlePoint({ x: 147, y: 187 }); f.controller.routeKeyEvent(key('6')); }
    else {
      f.controller.queueNativeSlatePoint({ x: 120, y: 200 });
      f.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    }
    f.controller.setActive(false, { appNotification: true }); f.controller.pause();
    assert.equal(f.controller._nativeAppInputInactive, false);
    assert.equal(f.controller._nativeAppInactive, false);
    assert.equal(f.controller._pendingNativeWallPoint, null);
    assert.equal(f.controller._pendingNativeSlatePoint, null);
    assert.equal(f.controller._pendingNativePuzzlePoint, null);
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._nativeSlatePressedAt, null);
    f.at(3300); f.controller.resume(); f.frame(3355);
    assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().positions ?? f.session.snapshot().counters,
      before.board ?? before.positions ?? before.counters);
  } finally { f.controller.destroy(); }
});

for (const id of [0, 2, 3]) test(`native ID${id} app-retained input cannot survive owner destruction`, () => {
  const f = clockFixture({ id, nativeKeyRender: true });
  if (id === 0) { f.controller.queueNativeWallPoint({ x: 90, y: 151 }); f.controller.routeKeyEvent(key('5')); }
  else if (id === 2) { f.controller.queueNativePuzzlePoint({ x: 147, y: 187 }); f.controller.routeKeyEvent(key('6')); }
  else f.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
  f.controller.setActive(false, { appNotification: true }); f.controller.destroy();
  assert.equal(f.controller._nativeAppInputInactive, false);
  assert.equal(f.controller._pendingNativeWallPoint, null);
  assert.equal(f.controller._pendingNativePuzzlePoint, null);
  assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._nativeSlatePressedAt, null);
  f.controller.setActive(true, { appNotification: true }); assert.equal(f.controller.active, false);
  assert.equal(f.timerPauses.at(-1), true);
});


for (const id of [4, 5, 6]) test(`ID${id} app-hide retains a pending lock key across a dropped UP until one resumed Render`, () => {
  // v6 key gate (mid 188): the hidden UP clears nothing, so the retained
  // lock key survives Hide and acts at the first resumed Render - no
  // fresh press. A later post-show UP still clears without acting twice.
  const f = clockFixture({ id, nativeKeyRender: true });
  try {
    f.frame(55); f.controller.routeKeyEvent(key('ArrowUp'));
    const pending = f.controller._pendingNativeKey;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeKey, pending);
    const snap = f.session.snapshot(), clock = f.controller.nowMs, anchor = f.controller._lastT;
    const draws = f.draws.length, timerCalls = f.timerPauses.length;
    assert.equal(f.controller.routeKeyUp(key('ArrowDown')), false, 'the hidden UP clears nothing');
    assert.equal(f.controller._pendingNativeKey, pending);
    assert.equal(f.controller.active, false); assert.equal(f.controller._frameId, null);
    assert.equal(f.controller.nowMs, clock); assert.equal(f.controller._lastT, anchor);
    assert.equal(f.draws.length, draws); assert.equal(f.timerPauses.length, timerCalls);
    assert.deepEqual(f.session.snapshot(), snap);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410);
    assert.equal(f.controller._pendingNativeKey, null);
    assert.deepEqual(f.session.snapshot().digits, [1, 0, 0], 'the retained key acts at the first resumed Render');
    f.frame(3465);
    assert.deepEqual(f.session.snapshot().digits, [1, 0, 0], 'the retained key acts only once');

    f.controller.routeKeyEvent(key('ArrowUp'));
    f.controller.setActive(false, { appNotification: true }); f.at(6765);
    assert.equal(f.controller._pendingNativeKey.key, 'ArrowUp');
    f.controller.setActive(true, { appNotification: true });
    const token = f.controller._frameId;
    f.controller.setActive(true, { appNotification: true });
    assert.equal(f.controller._frameId, token, 'duplicate Show schedules no additional Render');
    f.frame(6820);
    assert.equal(f.controller._pendingNativeKey, null);
    assert.deepEqual(f.draws.at(-1).snap.digits, [2, 0, 0]);
    f.controller.routeKeyUp(key('ArrowUp')); f.frame(6875);
    assert.deepEqual(f.session.snapshot().digits, [2, 0, 0], 'one-shot input produces no second action');
  } finally { f.controller.destroy(); }
});

for (const id of [4, 5, 6]) test(`ID${id} app-hide retains lock XY and timing, resets direction, and preserves paint-before-repeat`, () => {
  const f = clockFixture({ id, nativeKeyRender: true, onNativeLockPoint: () => ({ kind: 'up' }) });
  try {
    f.frame(55); assert.equal(f.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
    const firstPoint = f.controller._pendingNativeLockPoint, firstPress = f.controller._nativeLockPressedAt;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeLockPoint, firstPoint);
    assert.equal(f.controller._nativeLockPressedAt, firstPress);
    assert.equal(f.controller._nativeLockReleased, false); assert.equal(f.controller._nativeLockCounter, -1);
    assert.equal(f.controller._nativeLockDirection, null);
    const draws = f.draws.length, clock = f.controller.nowMs;
    assert.equal(f.controller.releaseNativeLockPoint(), true);
    assert.equal(f.controller._pendingNativeLockPoint, firstPoint, 'hidden pointer UP retains XY');
    assert.equal(f.controller._nativeLockReleased, true);
    assert.equal(f.controller._nativeLockPressedAt, firstPress);
    assert.equal(f.draws.length, draws); assert.equal(f.controller.nowMs, clock);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410);
    assert.equal(f.controller._pendingNativeLockPoint, null);
    assert.deepEqual(f.draws.at(-1).snap.digits, [1, 0, 0]);
    f.controller.repeatNativeLockAfterPaint(); f.frame(3465); f.controller.repeatNativeLockAfterPaint();
    assert.deepEqual(f.session.snapshot().digits, [1, 0, 0], 'released point is consumed once without repeat');

    assert.equal(f.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
    const heldPoint = f.controller._pendingNativeLockPoint, heldPress = f.controller._nativeLockPressedAt;
    assert.equal(f.controller._nativeLockDirection, 'up', 'the previous consumed point supplied direction');
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._nativeLockDirection, null, 'Hide resets direction independently of XY/time/counter');
    f.at(6765); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeLockPoint, heldPoint);
    assert.equal(f.controller._nativeLockPressedAt, heldPress);
    assert.equal(f.controller._nativeLockReleased, false); assert.equal(f.controller._nativeLockCounter, -1);
    f.controller.setActive(true, { appNotification: true }); f.frame(6820);
    assert.deepEqual(f.draws.at(-1).snap.digits, [2, 0, 0], 'first touch action is painted before repeat');
    f.controller.repeatNativeLockAfterPaint();
    assert.equal(f.controller._nativeLockCounter, 0);
    assert.deepEqual(f.session.snapshot().digits, [3, 0, 0], 'absolute hold repeat occurs after paint');
    assert.deepEqual(f.draws.at(-1).snap.digits, [2, 0, 0], 'repeat does not repaint the retained buffer');
    f.controller.releaseNativeLockPoint(); f.frame(6875); f.controller.repeatNativeLockAfterPaint();
    assert.deepEqual(f.draws.at(-1).snap.digits, [3, 0, 0]);
    assert.deepEqual(f.session.snapshot().digits, [3, 0, 0]);
  } finally { f.controller.destroy(); }
});

test('ordinary pause supersedes app-hidden lock inputs, and destroy or finish retires the pending owner', () => {
  for (const id of [4, 5, 6]) for (const boundary of ['pause', 'destroy', 'finish']) {
    const f = clockFixture({ id, nativeKeyRender: true });
    try {
      f.frame(55); f.controller.routeKeyEvent(key('ArrowUp'));
      assert.equal(f.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
      if (boundary === 'finish') f.controller.timeout();
      else {
        f.controller.setActive(false, { appNotification: true }); f.at(3355);
        if (boundary === 'pause') f.controller.pause(); else f.controller.destroy();
      }
      assert.equal(f.controller._nativeAppInputInactive, false);
      assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._pendingNativeLockPoint, null);
      assert.equal(f.controller._nativeLockPressedAt, null); assert.equal(f.controller._nativeLockReleased, true);
      assert.equal(f.controller._nativeLockDirection, null); assert.equal(f.controller._nativeLockCounter, -1);
      assert.equal(f.controller.routeKeyUp(key('ArrowUp')), false);
      if (boundary === 'pause') {
        f.controller.setActive(true, { appNotification: true }); f.frame(3410);
        f.controller.repeatNativeLockAfterPaint(); assert.deepEqual(f.session.snapshot().digits, [0, 0, 0]);
      }
    } finally { f.controller.destroy(); }
  }
});

test('native lock intro clears ignored keys on Hide while retaining admitted keys and XY across a dropped UP (Approved ROP1-B103)', () => {
  for (const id of [4, 5, 6]) {
    const intro = clockFixture({ id, nativeKeyRender: true, intro: true });
    const admitted = clockFixture({ id, nativeKeyRender: true, intro: true });
    const semantic = clockFixture({ id, nativeKeyRender: false });
    try {
      intro.controller.routeKeyEvent(key('ArrowUp'));
      assert.equal(intro.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
      const point = intro.controller._pendingNativeLockPoint;
      intro.controller.setActive(false, { appNotification: true });
      assert.equal(intro.controller._pendingNativeKey, null, 'Approved ROP1-B103 clears ignored intro key on Hide');
      assert.equal(intro.controller._pendingNativeLockPoint, point);
      assert.equal(intro.controller._nativeAppInputInactive, true);
      assert.equal(intro.controller.routeKeyUp(key('ArrowRight')), false, 'v6 key gate drops the hidden UP');
      assert.equal(intro.controller._pendingNativeKey, null);
      assert.equal(intro.controller._pendingNativeLockPoint, point, 'keys and XY stay independent');
      assert.equal(intro.controller.active, false);
      intro.controller.setActive(true, { appNotification: true });
      intro.frame(55);
      assert.equal(intro.session.snapshot().popup, -1, 'retained intro touch acknowledges on resume');

      admitted.controller.routeKeyEvent(key('Enter'));
      assert.equal(admitted.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
      const admittedPoint = admitted.controller._pendingNativeLockPoint;
      admitted.controller.setActive(false, { appNotification: true });
      assert.equal(admitted.controller._pendingNativeKey.key, 'Enter');
      assert.equal(admitted.controller.routeKeyUp(key('ArrowRight')), false);
      assert.equal(admitted.controller._pendingNativeKey.key, 'Enter', 'admitted intro ACK survives dropped UP');
      assert.equal(admitted.controller._pendingNativeLockPoint, admittedPoint);

      assert.equal(semantic.controller.queueNativeLockPoint({ x: 137, y: 171 }), false);
      semantic.controller.routeKeyEvent(key('ArrowUp')); semantic.controller.setActive(false, { appNotification: true });
      assert.equal(semantic.controller._nativeAppInputInactive, false);
      assert.equal(semantic.controller.routeKeyUp(key('ArrowUp')), false);
    } finally { intro.controller.destroy(); admitted.controller.destroy(); semantic.controller.destroy(); }
  }
});
