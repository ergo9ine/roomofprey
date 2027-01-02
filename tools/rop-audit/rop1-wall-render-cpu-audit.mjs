#!/usr/bin/env node
// Original wall input/render ownership, including all 68 heap bytes. No writes.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadMiniExitModules, createMiniExitHost } from './rop1-mini-exit-fast-audit.mjs';
import { createRasterMiniEnvironment } from './rop1-ui-cpu-audit.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, nativeFrameBytes, compare565, sha, canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';

export function wallRenderPlan() {
  return [{ key: 53, frames: 1 }, { key: 53, frames: 4 },
    ...Array.from({ length: 14 }, () => ({ key: 53, frames: 1 })),
    { key: 53, frames: 5 }];
}
export function projectWallHeap(hex) {
  assert.match(hex, /^[0-9a-f]{136}$/);
  const d = Buffer.from(hex, 'hex');
  return { debrisActive: d[0] !== 0, selected: d[1], counters: [...d.subarray(2, 8)],
    hammerSeq: d.readInt8(8), shakeX: d.readInt8(9), shakeY: d.readInt8(10), shakeRemaining: d.readInt8(11),
    debrisFrame: d.readInt32LE(24), hammerFrame: d.readInt32LE(52) };
}
export function wallRenderCommands(plan = wallRenderPlan()) {
  const state = () => [{ read_heap: { symbol: '_iIDMiniBreak', allocation_size: 68, size: 68 } }];
  const c = ROOM_BOOT.map(call => ({ call }));
  c.push({ clock_ms: 100000 }, { call: 'onMsgLoadMap', args: [17] },
    { call: 'MiniGame_LoadMiniGame', args: [0] }, { call: 'MiniGame_LoadRes' }, { call: 'MiniGame_SetElementFunc' },
    { call: 'MiniGame_KeyReleased', args: [53] }, { call: 'MainFrame_Process' }, { call: 'MainFrame_Render' },
    ...state(), { frame: 'intro' });
  let time = 100000;
  for (const [i, op] of plan.entries()) {
    c.push(...state(), { call: 'MainFrame_KeyPressed', args: [op.key] }, ...state());
    for (let f = 0; f < op.frames; f++) {
      time += 55;
      c.push({ clock_ms: time }, { call: 'MainFrame_Process' }, ...state(), { call: 'MainFrame_Render' },
        ...state(), { frame: `op-${i}-frame-${f}` });
    }
    c.push({ call: 'MainFrame_KeyReleased', args: [op.key] });
  }
  return c;
}

export async function replayWallFrames(root, native, { keyRoute = 'view', alignShake = false } = {}) {
  const m = await loadMiniExitModules(root), host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const env = createRasterMiniEnvironment(root); let h;
  let randomSamples = [];
  const nativeRandom = alignShake ? { range(lo, hi) {
    assert.deepEqual([lo, hi], [-5, 5], 'Control only covers wall shake axes');
    assert.ok(randomSamples.length, 'unexpected extra shake sample (input or redraw consumed randomness)');
    return randomSamples.shift();
  } } : m.nativeRandom.createPack1NativeRandom();
  try {
    h = createMiniExitHost(host, m, env, 0, { nativeRandom, beforeMount(c) {
      c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
    } });
    await env.raster.settle();
    const canvas = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400)[0];
    assert.ok(canvas); const ctx = canvas.getContext('2d'), panel = h.walk(e => e.className === 'mg-root')[0];
    const source = [], stages = []; let state;
    for (const o of native.observations) {
      if (o.read_heap) { state = projectWallHeap(o.hex); stages.push({ observation: stages.length, ...state }); }
      if (o.frame) source.push({ frame: o, state });
    }
    const rows = []; let draws = [];
    const drawImage = ctx.drawImage.bind(ctx);
    ctx.drawImage = (image, ...args) => { draws.push({ width: image.width, height: image.height, args }); return drawImage(image, ...args); };
    const capture = label => {
      const n = source[rows.length]; assert.equal(n.frame.frame, label);
      rows.push({ label, native_after_render: n.state, web_state: h.mounted.session.snapshot(), draws,
        ...compare565(nativeFrameBytes(n.frame), ctx.getImageData(0, 0, 240, 400).data) }); draws = [];
    };
    // Intro is the settled render at the first MainFrame_Process boundary
    // (host gameFrame 1, popup 0, one scheduled frame pending). An extra
    // advanceFrame(0) would tick to gameFrame 2 and shift the popup arrow
    // phase away from the native intro; sample the live settled canvas.
    assert.equal(h.ctx.gameFrame, 1, 'settled intro wall render must be at gameFrame 1 (first MainFrame_Process boundary)');
    assert.equal(h.mounted.session.snapshot().popup, 0, 'settled intro wall render must still show the instructions popup');
    assert.equal(h.pending(), 1, 'settled intro wall render must be the live scheduled canvas (one frame pending)');
    // The settled intro paint happened synchronously during art-load sync
    // paints, before this draw observer attached, so the intro row's
    // draws list is empty by construction; later rows record every draw.
    capture('intro');
    for (const [i, op] of wallRenderPlan().entries()) {
      const event = { type: 'keydown', key: '5', code: 'Digit5', repeat: false, bubbles: true, preventDefault() {}, stopPropagation() {} };
      if (i === 0) h.click('확인');
      else if (keyRoute === 'view') panel.dispatchEvent(event);
      else if (keyRoute === 'button') h.click('확인');
      else h.mounted.controller.routeKeyEvent(event);
      const input_draws = draws; draws = [];
      for (let f = 0; f < op.frames; f++) {
        const expected = source[rows.length].state;
        if (alignShake && expected.shakeRemaining > 0) randomSamples = [expected.shakeX, expected.shakeY];
        h.advanceFrame(55); capture(`op-${i}-frame-${f}`);
        assert.equal(randomSamples.length, 0, 'native shake samples must be consumed exactly once');
        if (f === 0) rows.at(-1).input_draws = input_draws;
      }
      panel.dispatchEvent({ ...event, type: 'keyup' });
    }
    return { keyRoute, alignShake, rng_kind: alignShake ? 'OBSERVED_OFFSETS_CONTROL' : 'ORIGINAL_PACK1_SHARED_STREAM',
      rng_final: nativeRandom.snapshot?.() ?? null, rows, native_read_stages: stages, summary: { frames: rows.length,
      exact: rows.filter(r => !r.different_pixels).length, differing_frame_pixels: rows.reduce((n, r) => n + r.different_pixels, 0) } };
  } finally { try { h?.close(); } finally { env.restore(); } }
}

async function main() {
  const root = process.cwd(), args = process.argv.slice(2); let output, nativeFile, keyRoute = 'view', alignShake = false;
  const seen = new Set();
  for (let i = 0; i < args.length; i += 2) {
    assert.ok(args[i + 1] && !seen.has(args[i]), 'Missing or duplicate option'); seen.add(args[i]);
    if (args[i] === '--output') output = resolve(args[i + 1]);
    else if (args[i] === '--native') nativeFile = resolve(args[i + 1]);
    else if (args[i] === '--route') keyRoute = args[i + 1];
    else if (args[i] === '--rng') { assert.ok(['native', 'host', 'native-control'].includes(args[i + 1])); alignShake = args[i + 1] === 'native-control'; }
    else assert.fail('Unknown option');
  }
  assert.ok(output && !existsSync(output)); assert.ok(['view', 'button', 'controller'].includes(keyRoute));
  const files = ['src/packs/rop1/presentation/minigames/view.js', 'src/packs/rop1/domain/minigames/wall.js', 'src/packs/rop1/presentation/minigames/controller.js', 'src/packs/rop1/domain/minigames/session.js',
    'tools/rop-audit/rop1-wall-render-cpu-audit.mjs', 'tools/rop-audit/rop1_native_cpu.py'];
  const hashes = () => Object.fromEntries(files.map(p => [p, sha(readFileSync(resolve(root, p)))]));
  const fingerprint = () => JSON.parse(execFileSync(process.execPath,
    [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
  const before = hashes(), source_before = fingerprint(), commands = wallRenderCommands();
  const native = nativeFile ? JSON.parse(readFileSync(nativeFile)) : await runCpuJob(root, commands, nativeFile = `${output}.native.json`);
  const nativeHash = sha(readFileSync(nativeFile));
  assert.equal(native.status, 'CALLS_RETURNED'); assert.equal(native.observations.length, commands.length);
  assert.deepEqual(native.runtime_before, native.runtime_after, 'Native runtime changed while recording');
  for (const [path, expected] of Object.entries(native.runtime_before.files)) {
    assert.equal(sha(readFileSync(path)), expected, `Native runtime changed: ${path}`);
  }
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const { verifyNativeCommands } = await import('./rop1-mini-action-pixel-audit.mjs'); verifyNativeCommands(native, commands);
  const comparison = await replayWallFrames(root, native, { keyRoute, alignShake }), after = hashes(), source_after = fingerprint();
  assert.equal(sha(readFileSync(nativeFile)), nativeHash, 'Native evidence changed during comparison');
  const sealed = JSON.stringify(before) === JSON.stringify(after) && source_before.fingerprint === source_after.fingerprint;
  const result = { status: !sealed ? 'INCOMPLETE' : comparison.summary.differing_frame_pixels ? 'DIFFERENCES_FOUND'
    : alignShake ? 'CONTROL_MATCH' : 'CHECKED_DOMAINS_MATCH', full_pack_parity: 'NOT_PROVEN', before, after, source_before, source_after, sealed,
    native_artifact: { path: nativeFile, sha256: nativeHash, apk_sha256: native.apk_sha256, guest_sha256: native.guest_sha256 },
    plan: wallRenderPlan(), software_canvas_runtime: canvasRuntimeEvidence(), ...comparison,
    scope: alignShake ? 'CONTROL ONLY: observed native shake offsets supplied through explicit deps.nativeRandom; proves composition for supplied offsets, NOT shared PRNG or full route parity.'
      : 'Actual view/button/controller input separately, original MainFrame Process/Render, 55ms, heap is read-only; product PRNG starts from original ELF state, no observed offsets supplied. Independent native-process fixture, not a full story route.' };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary }));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
