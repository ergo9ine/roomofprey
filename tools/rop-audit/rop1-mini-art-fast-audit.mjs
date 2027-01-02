#!/usr/bin/env node
// Personally reviewed native draw packets and original resources versus actual
// loaded/mounted painters. Conditional draw geometry is not whole-route proof.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { parse } from 'espree';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { HOST_NAMES, ENTRY, createMiniExitHost, loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { loadMiniArtCorpus, createMiniArtEnvironment, nativeSpriteParts, observedMiniArtView } from './rop1-mini-art-harness.mjs';
import { canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';
import { native565RasterCanvas } from '../../src/packs/rop1/presentation/render/native-presentation.js';
import { stripPngTrns } from '../../src/resources/assets.js';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set(), sha = b => createHash('sha256').update(b).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const MINI_ART_CAUSES = Object.freeze({ background: 'P1-LOCK56-BACKGROUND', order: 'P1-LOCK-REPEAT-PAINT-ORDER' });
export function readMiniArtContract(bytes) {
  const n = readReviewedNative(bytes), w = a => n.read(a, 4).readUInt32LE();
  const branch = (a, target) => { const v = w(a); assert.equal((v >>> 25) & 7, 5); assert.equal((a + 8 + ((v & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const [a, target] of [[0x54eac, 0x5264c], [0x54f04, 0x5264c], [0x54f40, 0x5264c], [0x54f70, 0x5264c], [0x54ffc, 0x52b38],
    [0x5534c, 0x5264c], [0x5539c, 0x5264c], [0x55480, 0x5d4a8], [0x5553c, 0x5cf40], [0x5519c, 0x5cd98], [0x55228, 0x5d484], [0x559e4, 0x50494]]) branch(a, target);
  assert.equal(w(0x766b0 + w(0x561a4)), 0x8bdad, 'Background map argument is actual current map');
  const spans = [[0x54e70, 0x190], [0x5509c, 0x284], [0x5535c, 0x218], [0x559ac, 0x3c], [0x56024, 0x10c],
    [0x5cc38, 0x160], [0x5d4a8, 0x154], [0x5d7b8, 300], [0x33a48, 0x68]];
  return { native_sha256: n.sha256, lock_x: [...n.read(0x6e67c, 3)], puzzle_x: [...n.read(0x6e660, 3)],
    wall_order: [...n.read(0x6e664, 6)], wall_thresholds: [...n.read(0x6e66c, 3)],
    fixed_x: [...n.read(0x6e64c, 2)], fixed_y: [...n.read(0x6e650, 3)], steam_alpha: [...n.read(0x6e648, 3)],
    heat_thresholds: Array.from({ length: 5 }, (_, i) => Number(n.read(0x6e620 + i * 8, 8).readBigInt64LE())),
    reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })),
    rules: ['Lock picture draw completes at54f70 before held repeat logic54f74..54ffc',
      'ID0 background map19; IDs1..6 load current map, not fixed lock-family map22',
      'Sprite parts ignore flags and add signed byte offsets; frame outside sequence resets to0',
      'Steam tool writes normalized frame then increments it every fourth actual paint; alpha argument is a byte'] };
}
const packet = (a, x, y, alpha = 1, alphaByte = null) => ({ source: a.source, x, y, w: a.width, h: a.height,
  ...(alphaByte === null ? { alpha } : { alpha_byte: alphaByte, blend: 'RGB565_INTEGER' }) });
export function compareBackgroundStrip(expected, actual) {
  // Both original backgrounds are centered. This strip is outside the mini
  // picture, its border/popup and top/bottom HUD. Source pixels only: no claim
  // about the exact final dimming/565 blend or browser screenshot.
  const rgba = (a, x, y) => {
    const sx = x - ((240 - a.width) >> 1), sy = y - ((400 - a.height) >> 1);
    if (sx < 0 || sy < 0 || sx >= a.width || sy >= a.height) return [0, 0, 0, 255];
    return [...a.rgba.subarray((sy * a.width + sx) * 4, (sy * a.width + sx) * 4 + 4)];
  };
  let differing = 0, example = null;
  for (let y = 140; y <= 260; y++) for (let x = 18; x <= 58; x++) {
    const a = rgba(expected, x, y), b = rgba(actual, x, y);
    if (!same(a, b)) { differing++; example ??= { x, y, expected_rgba: a, actual_rgba: b }; }
  }
  return { strip: { x: 18, y: 140, width: 41, height: 121 }, source_pixels_compared: 4961, differing_source_pixels: differing, example };
}
export function nativeMiniPicture(id, state, corpus, contract, { toolFrame = 0 } = {}) {
  const groups = corpus.groups, get = (name, child) => { const a = groups.get(name)?.[child]; assert.ok(a); return a; }, out = [];
  const parts = (name, group, seq, frame, direction, x, y, alpha = 1, alphaByte = null) => {
    const resolved = nativeSpriteParts(corpus.nativeSprites.get(name), seq, frame, direction);
    for (const p of resolved.parts) out.push(packet(get(group, p.image), x + p.x, y + p.y, alpha, alphaByte)); return resolved.frame;
  };
  let drawnToolFrame = null;
  if (id >= 4) {
    out.push(packet(get('i/_IMG_M_4', 0), 60, 127));
    for (let i = 0; i < 3; i++) out.push(packet(get('i/_IMG_M_4', state.digits[i] + 3), 60 + contract.lock_x[i], 178));
    out.push(packet(get('i/_IMG_M_4', 1), 60 + contract.lock_x[state.selectedDigit], 167), packet(get('i/_IMG_M_4', 2), 60 + contract.lock_x[state.selectedDigit], 203));
  } else if (id === 2) {
    out.push(packet(get('i/_IMG_M_2', 0), 60, 127));
    state.board.forEach((v, i) => { if (v !== 99) out.push(packet(get('i/_IMG_M_2', v + 1), 60 + contract.puzzle_x[i % 3], 126 + contract.puzzle_x[Math.floor(i / 3)])); });
  } else if (id === 1) {
    out.push(packet(get('i/_IMG_M_1_06', 1), 60, 127));
    state.heat.forEach((heat, i) => {
      const seq = heat >= contract.heat_thresholds[3] ? 2 : heat >= contract.heat_thresholds[2] ? 1 : heat >= contract.heat_thresholds[1] ? 0 : -1;
      if (seq < 0) return; const name = `s/_SPR_M_1_0${i}`;
      parts(name, `i/_IMG_M_1_0${i}`, seq, 0, 1, 61 + contract.fixed_x[i % 2], 111 + contract.fixed_y[Math.floor(i / 2)], 1, contract.steam_alpha[seq]);
    });
    const selected = state.selected, held = state.holding !== null && state.holding !== undefined;
    drawnToolFrame = parts('s/_SPR_M_1_06', 'i/_IMG_M_1_06', held ? 1 : 0, toolFrame, 1, 60 + contract.fixed_x[selected % 2], 127 + contract.fixed_y[Math.floor(selected / 2)]);
  } else {
    assert.equal(id, 0); out.push(packet(get('i/_IMG_M_0_01', 2), 60, 127));
    for (const i of contract.wall_order) {
      const value = state.counters[i], direction = value > 14 ? 4 : value > 9 ? 3 : value > 4 ? 2 : 1;
      parts('s/_SPR_M_0_00', 'i/_IMG_M_0_00', i, 0, direction, 96, 219);
    }
    const s = state.selected; parts('s/_SPR_M_0_01', 'i/_IMG_M_0_01', 0, 0, 1, 55 + contract.fixed_x[s % 2], 122 + contract.fixed_y[Math.floor(s / 2)]);
  }
  return { packets: out, drawnToolFrame };
}
export function pictureFrames(frame, id, corpus) {
  const base = corpus.groups.get(id === 0 ? 'i/_IMG_M_0_01' : id === 1 ? 'i/_IMG_M_1_06' : id === 2 ? 'i/_IMG_M_2' : 'i/_IMG_M_4')[id === 0 ? 2 : id === 1 ? 1 : 0];
  const result = []; let current;
  for (const op of frame.auditOps) {
    if (!['draw', 'draw-alpha-565'].includes(op.kind) || !op.name.startsWith('i/_IMG_M_')) continue;
    if (op.source === base.source && op.w === 120 && op.h === 146) { current = { state: op.miniState, advance: op.advance, packets: [] }; result.push(current); }
    assert.ok(current, 'Art before family base'); current.packets.push({ source: op.source, x: op.x, y: op.y, w: op.w, h: op.h,
      ...(op.kind === 'draw' ? { alpha: op.alpha } : { alpha_byte: op.alpha_byte, blend: 'RGB565_INTEGER' }) });
  }
  return result;
}
async function mounted(root, host, modules, corpus, id, run) {
  const env = createMiniArtEnvironment(root, corpus, modules); let h;
  // The current view keeps PNG tRNS (ROP1-B143); the mini-art corpus preimage
  // strips it. Retry the strict corpus lookup with the same tRNS-stripped
  // preimage so the reviewed original bytes are still the only accepted input.
  const corpusBitmap = globalThis.createImageBitmap;
  if (typeof corpusBitmap === 'function') globalThis.createImageBitmap = async (blob) => {
    const bytes = Uint8Array.from(Buffer.from(await blob.arrayBuffer()));
    try { return await corpusBitmap(new Blob([bytes], { type: 'image/png' })); }
    catch (error) {
      if (!/Actual stripped PNG required/.test(String(error?.message))) throw error;
      return corpusBitmap(new Blob([stripPngTrns(bytes).bytes], { type: 'image/png' }));
    }
  };
  try {
    modules.miniView.setMiniArtObserver(env.observeSteam);
    env.setStateReader(() => h?.mounted.session.snapshot() ?? null);
    h = createMiniExitHost(host, modules, env, id, { beforeMount: env.beforeMount, nativeRgb565Presentation: false });
    let advance = false, inFrame = false, framePaints = 0;
    env.setPaintReader(() => advance);
    const frameCallback = h.mounted.controller._frame;
    h.mounted.controller._frame = function (...args) {
      const live = !this.destroyed && this.active && !this.finished;
      inFrame = true; framePaints = 0;
      try { return frameCallback.apply(this, args); }
      finally {
        inFrame = false;
        if (live) assert.ok(framePaints > 0, 'Scheduled callback must paint');
      }
    };
    const paint = h.mounted.controller._paint;
    h.mounted.controller._paint = function (next = false) {
      // Callback generation, not the product's advance flag, defines the
      // oracle. A wrong flag must fail instead of changing both sides.
      advance = inFrame && framePaints++ === 0;
      assert.equal(next, advance, 'Paint advance metadata differs from scheduled callback boundary');
      try { return paint.call(this, next); } finally { advance = false; }
    };
    await env.loaded(h); const frames = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400);
    assert.equal(frames.length, 1); const frame = native565RasterCanvas(frames[0]); h.click('확인'); h.advance(50);
    const result = await run(h, frame, env); assert.deepEqual(env.errors, []);
    return { entry: h.entry, alpha_samples: env.alphaSamples, ...result };
  } finally { try { h?.close(); } finally { modules.miniView.setMiniArtObserver(null); env.restore(); } }
}
export async function replayMiniArt(root, host, modules, corpus, contract) {
  if (!modules.miniView.setMiniArtObserver) modules = { ...modules, miniView: await observedMiniArtView(root) };
  const rows = [], backgrounds = [], order = [], alpha = [];
  const check = (id, label, frame, options = {}) => {
    const sample = pictureFrames(frame, id, corpus).at(-1); assert.ok(sample?.state, 'Loaded painter/state required');
    const expected = nativeMiniPicture(id, sample.state, corpus, contract, options).packets;
    rows.push({ id, label, state: sample.state, expected, actual: sample.packets, equal: same(expected, sample.packets) });
  };
  for (const id of [0, 2, 4, 5, 6]) {
    await mounted(root, host, modules, corpus, id, async (h, frame) => {
      const bg = frame.auditOps.filter(o => o.kind === 'draw' && o.name.startsWith('mt/')).at(-1);
      if (id !== 0) {
        assert.ok(bg); const expected = corpus.groups.get(`mt/_IMG_M_${ENTRY[id].map}`)[0];
        const actual = [...corpus.urls.values()].find(a => a.source === bg.source); assert.ok(actual);
        backgrounds.push({ id, expected: expected.source, actual: bg.source, equal: expected.source === bg.source, expected_map: ENTRY[id].map, actual_name: bg.name,
          source_strip: compareBackgroundStrip(expected, actual) });
      }
      check(id, 'initial', frame);
      if (id === 0) {
        for (let cell = 0; cell < 6; cell++) for (const count of [4, 5, 9, 10, 14, 15]) {
          while (h.mounted.session.counters[cell] < count) { h.click(`벽 ${cell + 1}: ${h.mounted.session.counters[cell]}/15`); h.advance(50); }
          h.advance(500); check(id, `cell${cell}-hits${count}-settled`, frame);
        }
      } else if (id === 2) {
        for (const [i, cell] of [7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8].entries()) {
          h.click(`블럭 ${cell + 1}`); h.advance(50); check(id, `slide${i + 1}`, frame);
        }
        h.click('확인'); h.advance(50); check(id, 'success-popup-underlay', frame);
      } else {
        for (let index = 0; index < 3; index++) {
          h.click(`자릿수 ${index + 1}`); h.advance(50); check(id, `column${index}-zero`, frame);
          for (let value = 1; value <= 10; value++) { h.click(`자릿수 ${index + 1} 올리기`); h.advance(50); check(id, `column${index}-step${value}`, frame); }
        }
      }
      return {};
    });
  }
  for (let region = 0; region < 6; region++) {
    const evidence = await mounted(root, host, modules, corpus, 1, async (h, frame) => {
    const button = h.walk(e => e.getAttribute?.('aria-label') === `김 ${region + 1}`)[0]; assert.ok(button);
    let synced = false;
    const col = region % 2, row = (region / 2) | 0, x = 60 + col * 60 + 30, y = 127 + row * 48 + 24;
    button.dispatchEvent({ type: 'pointerdown', pointerId: 7, bubbles: true, clientX: x, clientY: y, rop1GuestPoint: { x, y } });
    for (const ms of [499, 1, 499, 1, 499, 1, 2500]) {
      h.advance(ms);
      // Master's native dryer input never repaints synchronously from key callbacks (timestamps/hold lifetime only), so no
      // non-scheduled paint occurs mid-hold by itself. A host redraw (controller.sync) is the only production sync paint
      // that can land inside a hold; observe it so the sync-paints-never-advance control stays meaningful.
      if (ms === 499 && !synced) { synced = true; h.mounted.controller.sync(); }
    }
    h.container.children[0].dispatchEvent({ type: 'pointerup', pointerId: 7, bubbles: true }); h.advance(500);
    let stored = 0, count = 0, lastHold = null, drawIndex = 0;
    for (const sample of pictureFrames(frame, 1, corpus)) {
      const hold = sample.state.holding ? `${sample.state.holding.index}:${sample.state.holding.startMs}` : null;
      if (hold !== null && hold !== lastHold) count = 0;
      lastHold = hold;
      assert.ok(sample.state); const expected = nativeMiniPicture(1, sample.state, corpus, contract, { toolFrame: stored });
      rows.push({ id: 1, label: `region${region}-draw${drawIndex++}`, state: sample.state, advance: sample.advance,
        expected: expected.packets, actual: sample.packets, equal: same(expected.packets, sample.packets) });
      if (sample.advance) { count++; stored = expected.drawnToolFrame + (count % 4 === 0 ? 1 : 0); }
    }
    return {};
    });
    alpha.push(...evidence.alpha_samples);
  }
  for (const id of [4, 5, 6]) for (const index of [0, 1, 2]) for (const direction of ['up', 'down']) {
    const evidence = await mounted(root, host, modules, corpus, id, async (h, frame) => {
      h.click(`자릿수 ${index + 1}`); h.advance(50);
      const label = `자릿수 ${index + 1} ${direction === 'up' ? '올리기' : '내리기'}`;
      // Native lock cells (ID>=4) queue the RAW frame coordinate of the pointer event until
      // Render (731b6076); without clientX/Y no point exists and the lock never moves. Same
      // interior arrow targets as the APK-delivered touches of the lock-hold audit.
      h.walk(e => e.getAttribute?.('aria-label') === label)[0].dispatchEvent({ type: 'pointerdown', pointerId: 7, bubbles: true,
        clientX: 106 + 15 * index, clientY: direction === 'up' ? 172 : 208 });
      const samples = [];
      for (let n = 0; n < 52; n++) {
        const before = h.mounted.session.snapshot(); frame.auditOps.length = 0; h.advance(50);
        const after = h.mounted.session.snapshot(), actual = pictureFrames(frame, id, corpus).at(-1)?.packets; assert.ok(actual);
        const expected = nativeMiniPicture(id, before, corpus, contract).packets;
        const post = nativeMiniPicture(id, after, corpus, contract).packets;
        // The first Render after the press consumes the queued native touch BEFORE it draws
        // (731b6076): its digit step is the touch, painted in the same frame, not a counter
        // repeat. Only later digit changes are repeats, whose state is newer than their picture.
        const changed = !same(before.digits, after.digits), touch = n === 0 && changed;
        samples.push({ index: n, at_ms: h.mounted.controller.now(), before: before.digits, after: after.digits,
          touch, repeat: changed && !touch, equal_to_pre_repeat: same(expected, actual), equal_to_post_repeat: same(post, actual) });
      }
      return { samples };
    });
    order.push({ id, index, direction, ...evidence });
  }
  return { rows, backgrounds, order, alpha };
}

// Negative control only: move the corrected (native controller) repeat before the actual draw.
// No timing/counter change, no session-state injection, no game-file writes.
export async function preDrawRepeatControl(root) {
  const file = resolve(root, 'src/packs/rop1/presentation/minigames/view.js'), source = readFileSync(file, 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }), found = [];
  const visit = node => { if (!node || typeof node !== 'object') return; if (node.type === 'FunctionDeclaration' && node.id?.name === 'paintLock') found.push(node);
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === 'object') visit(value); };
  visit(ast); assert.equal(found.length, 1); const fn = found[0];
  // Production Pack1 lock cells (nativeKeyRender) repeat in the controller after the paint callback returns; the web-local
  // repeat block below it is only the non-native fallback. Move the actual native repeat call before the draw.
  const gate = fn.body.body.find(n => n.type === 'IfStatement' && source.slice(...n.range).includes('repeatNativeLockAfterPaint'));
  assert.ok(gate); const call = gate.consequent.body.find(n => source.slice(...n.range) === 'if (advance) ctl.repeatNativeLockAfterPaint();'); assert.ok(call);
  const edits = [[call.range[0], call.range[1], ''], [fn.body.range[0] + 1, fn.body.range[0] + 1, '\nif (ctl.nativeKeyRender && advance) ctl.repeatNativeLockAfterPaint();\nsnap = session.snapshot();\n']];
  for (const statement of ast.body) if (statement.type === 'ImportDeclaration') edits.push([statement.source.range[0], statement.source.range[1], JSON.stringify(pathToFileURL(resolve(dirname(file), statement.source.value)).href)]);
  let patched = source; for (const [start, end, replacement] of edits.sort((a, b) => b[0] - a[0])) patched = patched.slice(0, start) + replacement + patched.slice(end);
  return observedMiniArtView(root, patched);
}
function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runMiniArtAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use fresh process for same root; ESM cache'); ROOTS.add(root);
  const start = performance.now(), names = readdirSync(HERE).filter(n => /^(rop1-.*\.mjs|source-fingerprint\.mjs)$/.test(n)).sort();
  const hashes = names.map(n => sha(readFileSync(resolve(HERE, n)))), before = measureSource ? fingerprint(root) : null;
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), native = readMiniArtContract(readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'));
  const modules = await loadMiniExitModules(root), corpus = loadMiniArtCorpus(root, readPack1ApkMember(apk, 'assets/data.vfs.mp3'), modules);
  const vmCorpus = readVmCorpus(root, modules), host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const playback = await replayMiniArt(root, host, modules, corpus, native), after = measureSource ? fingerprint(root) : null;
  const unchanged = names.every((n, i) => sha(readFileSync(resolve(HERE, n))) === hashes[i]) && corpus.paths.every(p => sha(readFileSync(p.path)) === p.sha256)
    && sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))) === sha(apk);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  const samples = playback.order.flatMap(r => r.samples), repeats = samples.filter(r => r.repeat);
  const unexpected = playback.rows.some(r => !r.equal) || playback.alpha.some(r => !r.equal) || samples.some(s => !s.repeat && !(s.touch ? s.equal_to_post_repeat : s.equal_to_pre_repeat));
  const causes = []; if (playback.backgrounds.some(r => !r.equal)) causes.push(MINI_ART_CAUSES.background);
  if (repeats.some(r => !r.equal_to_pre_repeat && r.equal_to_post_repeat)) causes.push(MINI_ART_CAUSES.order);
  return { schema_version: 1, pack: 1, audit_kind: 'loaded-mini-art-packets-backgrounds-and-lock-draw-before-repeat',
    status: !sealed ? 'INCOMPLETE' : unexpected ? 'REVIEW_REQUIRED' : causes.length ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    software_canvas_runtime: canvasRuntimeEvidence(),
    tool_sha256: Object.fromEntries(names.map((n, i) => [n, hashes[i]])), apk_sha256: sha(apk), native,
    corpus: { maps: vmCorpus.maps, raw_map_digest: vmCorpus.raw_map_digest, images: corpus.checks, sprites: corpus.spriteChecks },
    host_function_lf_sha256: host.hashes_lf, causes, review_required: unexpected,
    summary: { images: corpus.checks.length, sprites: corpus.spriteChecks.length, picture_samples: playback.rows.length,
      picture_differences: playback.rows.filter(r => !r.equal).length,
      alpha_samples: playback.alpha.length, alpha_differences: playback.alpha.filter(r => !r.equal).length,
      background_samples: playback.backgrounds.length,
      background_differences: playback.backgrounds.filter(r => !r.equal).length, hold_traces: playback.order.length,
      hold_frame_samples: samples.length, repeat_frame_samples: repeats.length, repeat_draw_order_differences: repeats.filter(r => !r.equal_to_pre_repeat).length }, ...playback,
    not_checked: ['Actual loaders, original source bytes and painter draw packets only; no GPU/native CPU/browser/Android/full-frame pixels or audio proof',
      'Reference draw geometry is conditional on input-earned web state. Prior original rule audits remain separate; full story inputs are not earned here',
      'Lock draw-order comparison shares the observed web repeat schedule to isolate ordering; original ARM counter/timing execution is a separate lock CPU audit, and touch queue semantics are not certified here',
      'Steam frame advance is anchored to the first paint in each scheduled callback, independently checks product metadata, excludes sync redraws and resets at native hold-start; not native OS timing',
      'Steam source RGBA hashes, alpha bytes and actual get/put software-Canvas output are checked against independent RGB565 packing arithmetic; no clipped steam parts, outer HUD or popup glyph certification',
      'Background source identity compares original current-map requirement; no complete room/HUD compositing proof',
      'Sprite parser consumes all9 original mini sprites through exact EOF including all directions; unsupported transformed/scaled image calls fail closed'],
    duration_ms: Math.round(performance.now() - start) };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i]; if (!['--root', '--output'].includes(k) || seen.has(k) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(k); if (k === '--root') root = args[++i]; else output = args[++i]; }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite evidence'); const r = await runMiniArtAudit(root);
  if (output) writeFileSync(output, JSON.stringify(r, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(output ? { output, status: r.status, summary: r.summary, causes: r.causes, duration_ms: r.duration_ms } : r, null, 2));
  process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : r.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
