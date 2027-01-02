#!/usr/bin/env node

// Original APK packed pixels + personally reviewed ARM draw order versus the
// actual mounted web painter. Software framebuffer, not native CPU/Android.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { readSlateGeometry, readSlateTouchContract, NativeSlateTouch } from './rop1-slate-touch-fast-audit.mjs';
import { decodeVisibilityPng } from './rop1-room-visibility-fast-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { HOST_NAMES, createMiniExitDomFactory, createMiniExitHost, loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { attachAuditRaster, countPixelDifferences } from './rop1-raster-canvas.mjs';
import { native565RasterCanvas } from '../../src/packs/rop1/presentation/render/native-presentation.js';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const CAUSES = Object.freeze({ cache: 'P1-SLATE-CACHE-CLEARS-PICTURE', composite: 'P1-SLATE-COMPOSITE-LAYER-ORDER' });

export function decodeSlatePacked(bytes) {
  assert.ok(bytes.length >= 6);
  const type = bytes[0], count = bytes[1], width = bytes.readUInt16LE(2), height = bytes.readUInt16LE(4), depth = type & 15;
  assert.ok([4, 8, 20].includes(type) && count > 0 && count <= 2 ** depth);
  assert.ok(width > 0 && height > 0 && width <= 240 && height <= 400);
  const stride = Math.ceil(width * depth / 8), begin = 6 + count * 2;
  assert.equal(bytes.length, begin + stride * height);
  const palette = Array.from({ length: count }, (_, i) => bytes.readUInt16LE(6 + 2 * i)), key = palette.indexOf(0xf81f);
  const words = new Uint16Array(width * height), data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const raw = bytes[begin + y * stride + (depth === 8 ? x : x >> 1)];
    const index = depth === 8 ? raw : (raw >> (x % 2 ? 0 : 4)) & 15;
    assert.ok(index < count); const word = index === key ? 0 : palette[index], i = y * width + x;
    words[i] = word;
    if (word) {
      const r = word >>> 11, g = (word >>> 5) & 63, b = word & 31;
      data.set([(r << 3) | (r >>> 2), (g << 2) | (g >>> 4), (b << 3) | (b >>> 2), 255], i * 4);
    }
  }
  return { width, height, data, words, type, count, key, stride };
}

export function readSlateRenderContract(bytes) {
  const n = readReviewedNative(bytes), w = a => n.read(a, 4).readUInt32LE();
  const branch = (a, target) => {
    const word = w(a); assert.equal((word >>> 25) & 7, 5);
    assert.equal((a + 8 + ((word & 0xffffff) << 8 >> 6)) >>> 0, target);
  };
  for (const [a, target] of [[0x54e58, 0x55574], [0x555a8, 0x3f094], [0x555d8, 0x55618],
    [0x55600, 0x3f094], [0x5562c, 0x555c8], [0x5565c, 0x3f094], [0x556c4, 0x3f094],
    [0x5571c, 0x3f094], [0x55720, 0x3acc0], [0x55724, 0x55000], [0x40e64, 0x40d74],
    [0x469a4, 0x46ca8], [0x468b4, 0x46a4c]]) branch(a, target);
  // Gbm_DrawGbmImg -> GM_DrawImageMirrorClip pointer, bound to the565 leaf
  // by GM_Initialize. No inference from a similarly named Pack2 function.
  assert.equal(0x3f0b0 + w(0x3f134), 0x766b0);
  assert.equal(w(0x766b0 + w(0x3f13c)), 0x8be34);
  assert.equal(w(0x766b0 + w(0x3f648)), 0x8be34);
  assert.equal(w(0x766b0 + w(0x3f650)), 0x467dc);
  for (const [a, value] of [[0x55594, 0xe3a01002], [0x555b0, 0xe3a08003], [0x55618, 0xe2888002],
    [0x55644, 0xe2811002], [0x55650, 0xe1a01081], [0x40e50, 0xe3a03000], [0x40e54, 0xe1c030b0],
    [0x46a94, 0xe3560000], [0x46d54, 0xe1a0c222], [0x46d68, 0xe35c0000]]) assert.equal(w(a), value, `ARM ${a.toString(16)}`);
  const spans = [[0x54d88, 0xe8], [0x55574, 0x1b4], [0x3f094, 0xac], [0x3f504, 0x190], [0x40d18, 0x1b4],
    [0x467dc, 0x8a8], [0x3faa4, 0x64], [0x3acc0, 0x4c]];
  return { native_sha256: n.sha256, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })),
    rules: ['Every active ID3 Render redraws cached background and slate art; no positions-only paint skip',
      'Base child2, unselected children3+2i, selected child4+2selected LAST and INSTEAD of its unselected child',
      'Selectors: unselected child0 then selected child1; palette first magenta becomes zero; zero565 skips destination write'] };
}

export function nativeSlatePicture(images, positions, selected, backdrop, { boxes = false } = {}) {
  assert.equal(images.length, 9); assert.equal(positions.length, 3); assert.ok([0, 1, 2].includes(selected));
  assert.equal(backdrop.length, 120 * 146 * 4);
  const out = new Uint8ClampedArray(backdrop), plan = [{ child: 2, x: 0, y: 0 }];
  for (let i = 0; i < 3; i++) if (i !== selected) plan.push({ child: 3 + 2 * i, ...positions[i] });
  plan.push({ child: 4 + 2 * selected, ...positions[selected] });
  if (boxes) {
    for (let i = 0; i < 3; i++) if (i !== selected) plan.push({ child: 0, x: 2 + 9 * i, y: 135 });
    plan.push({ child: 1, x: 2 + 9 * selected, y: 135 });
  }
  for (const d of plan) {
    assert.ok(Number.isInteger(d.x) && Number.isInteger(d.y)); const im = images[d.child];
    for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
      const px = x + d.x, py = y + d.y, p = y * im.width + x;
      assert.ok(px >= 0 && py >= 0 && px < 120 && py < 146, 'Reviewed slate draws stay inside base');
      if (im.words[p] !== 0) out.set(im.data.subarray(p * 4, p * 4 + 4), (py * 120 + px) * 4);
    }
  }
  return { data: out, plan };
}

export function loadSlateRasters(root, vfs, geometry, manifest) {
  const group = vfs.subarray(geometry.record.payload_offset, geometry.record.payload_offset + geometry.record.size);
  const images = geometry.children.map(c => {
    const bytes = group.subarray(c.offset, c.offset + c.size); assert.equal(sha(bytes), c.sha256); return decodeSlatePacked(bytes);
  });
  const record = manifest.records.find(r => r.name === 'i/_IMG_M_3'); assert.ok(record); assert.equal(record.imageIds.length, 9);
  const byId = new Map(manifest.images.map(im => [im.id, im])), sources = new Map(), imageDims = new Map(), checks = [], paths = [];
  const kids = record.imageIds.map((id, child) => {
    assert.match(id, /^[0-9a-f]{64}$/); const entry = byId.get(id); assert.ok(entry);
    assert.equal(entry.format, 'rgb565-indexed'); assert.equal(entry.src, `/assets/images/${id}.png`);
    const path = resolve(root, 'public', entry.src.slice(1)), bytes = readFileSync(path); assert.equal(sha(bytes), id);
    const decoded = decodeVisibilityPng(bytes, entry.format), original = images[child];
    assert.deepEqual([decoded.width, decoded.height], [original.width, original.height]);
    const comparison = countPixelDifferences(original.data, decoded.rgba);
    checks.push({ child, original_sha256: geometry.children[child].sha256, served_sha256: id, pixels: original.width * original.height, ...comparison });
    // Art differences must be reviewed before attributing a render difference to ordering.
    assert.equal(comparison.differences, 0, `Original/served slate child ${child} differs`);
    const url = `audit-slate-render://${id}`;
    sources.set(url, { width: decoded.width, height: decoded.height, data: decoded.rgba });
    imageDims.set(url, { w: decoded.width, h: decoded.height }); paths.push({ path, sha256: id }); return { url };
  });
  return { images, sources, imageDims, kids, checks, paths };
}

export const SLATE_RENDER_LAYOUTS = Object.freeze([
  { name: 'initial-limits', taps: null },
  { name: 'overlap-center', taps: [[120, 180], [120, 180], [120, 180]] },
  { name: 'overlap-top-left', taps: [[60, 127], [60, 127], [60, 127]] },
  { name: 'spread', taps: [[80, 150], [120, 200], [170, 240]] },
  { name: 'overlap-bottom-right', taps: [[179, 272], [179, 272], [179, 272]] },
  { name: 'mixed', taps: [[120, 200], [80, 150], [170, 240]] },
]);

export async function replaySlateRenders(root, host, modules, geometry, art) {
  const factory = createMiniExitDomFactory(root), rows = [];
  for (const layout of SLATE_RENDER_LAYOUTS) for (const selected of [0, 1, 2]) {
    const env = factory({ imageDims: art.imageDims }), errors = [], create = env.dom.document.createElement;
    env.dom.document.createElement = tag => {
      const el = create(tag); if (tag === 'canvas') attachAuditRaster(el, art.sources, errors); return el;
    };
    let h;
    try {
      h = createMiniExitHost(host, modules, env, 3, { nativeRgb565Presentation: false, beforeMount: c => {
        c.childItems = name => name === 'i/_IMG_M_3' ? art.kids : [];
      } });
      h.click('확인'); h.advance(50); env.dom.flushImages(); await new Promise(done => setImmediate(done));
      const frame = h.walk(e => e.tagName === 'CANVAS' && e.className.split(' ').includes('mg-slate'))[0]; assert.ok(frame);
      const surface = native565RasterCanvas(frame);
      // Approved ROP1-B44 (S14-02): the APK subtracts piece width from base height for slate y-limits; the port subtracts piece height.
      const controlGeometry = { ...geometry, limits: geometry.layers.map(l => ({ x: geometry.base.w - l.w, y: geometry.base.h - l.h })) };
      const raster = surface.auditRaster, native = new NativeSlateTouch(controlGeometry), inputs = [];
      assert.ok(surface.auditComposites.length, 'Actual async raster loader and composite reached');
      const tap = (x, y) => {
        inputs.push({ x, y, at_ms: h.now() });
        native.event(19, x, y); native.render();
        frame.dispatchEvent({ type: 'pointerdown', pointerId: 1, bubbles: true, clientX: x, clientY: y });
        frame.dispatchEvent({ type: 'pointerup', pointerId: 1, bubbles: true, clientX: x, clientY: y });
        // Native queues the touch and applies it at its next render boundary; the web session defers it to the next scheduled frame.
        h.advance(50);
        const snap = h.mounted.session.snapshot(); assert.deepEqual(snap.positions, native.positions, 'Input control, not a render finding');
        assert.equal(snap.selectedLayer, native.selectedLayer); assert.equal(snap.popup, -1);
      };
      if (layout.taps) for (let layer = 0; layer < 3; layer++) {
        tap(65 + 9 * layer, 265); h.advance(50); tap(...layout.taps[layer]); h.advance(50);
      }
      tap(65 + 9 * ((selected + 1) % 3), 265); h.advance(50);
      surface.auditComposites.length = 0; raster.ops.length = 0;
      tap(65 + 9 * selected, 265);
      const composites = surface.auditComposites.map(rec => {
        assert.ok(rec.backdrop); const expected = nativeSlatePicture(art.images, native.positions, native.selectedLayer, rec.backdrop);
        return { canvas: countPixelDifferences(expected.data, rec.before), composite: countPixelDifferences(expected.data, rec.put),
          expected_sha256: sha(expected.data), canvas_sha256: sha(rec.before), put_sha256: sha(rec.put), plan: expected.plan };
      });
      assert.ok(composites.length, 'Selection change must cause a paint in reviewed path');
      const baseline = surface.auditBackdrop;
      const expected = nativeSlatePicture(art.images, native.positions, native.selectedLayer, baseline, { boxes: true });
      const observations = [], sample = label => {
        const actual = raster.ctx.getImageData(60, 127, 120, 146).data;
        observations.push({ label, ...countPixelDifferences(expected.data, actual), expected_sha256: sha(expected.data), actual_sha256: sha(actual),
          base_draws: raster.ops.filter(o => o.kind === 'draw' && o.x === 60 && o.y === 127 && o.w === 120 && o.h === 146).length,
          full_clears: raster.ops.filter(o => o.kind === 'fill' && o.x === 0 && o.y === 0 && o.w === 240 && o.h === 400).length,
          puts: surface.auditComposites.length });
      };
      sample('changed-selection');
      for (const [ms, label] of [[50, 'idle-next-frame'], [50, 'idle-second-frame'], [500, 'idle-ten-more-frames']]) {
        raster.ops.length = 0; surface.auditComposites.length = 0; h.advance(ms); sample(label);
      }
      assert.deepEqual(errors, [], 'Raster errors cannot be swallowed by production best-effort catches');
      rows.push({ name: `${layout.name}-selected${selected}`, positions: native.positions, selected, inputs, composites, observations,
        entry: h.entry, frame_scope: '120x146 slate picture including selectors; common background is a black fixture, outer UI/text/cancel are excluded' });
    } finally { try { h?.close(); } finally { env.restore(); } }
  }
  return { rows, dom_shim_lf_sha256: factory.shim_sha256 };
}

export function classifySlateRender(rows) {
  assert.equal(rows.length, SLATE_RENDER_LAYOUTS.length * 3, 'Complete planned render matrix required');
  assert.equal(new Set(rows.map(r => r.name)).size, rows.length, 'Duplicate render row');
  for (const row of rows) {
    assert.ok(row.composites.length > 0 && row.observations.length === 4, 'Missing comparison evidence');
    for (const c of row.composites) for (const k of ['canvas', 'composite'])
      assert.ok(Number.isInteger(c[k].differences) && c[k].differences >= 0);
    for (const o of row.observations) for (const k of ['differences', 'full_clears', 'base_draws', 'puts'])
      assert.ok(Number.isInteger(o[k]) && o[k] >= 0);
  }
  const additional = [], canvasDifferences = rows.flatMap(r => r.composites).some(r => r.canvas.differences > 0);
  if (rows.some(r => r.composites.some(c => c.composite.differences > 0))) additional.push(CAUSES.composite);
  const cleared = o => o.label.startsWith('idle-') && o.differences > 0 && o.full_clears > 0 && o.base_draws === 0 && o.puts === 0;
  if (rows.some(r => r.observations.some(cleared))) additional.push(CAUSES.cache);
  const unexplained = rows.some(r => r.observations.some(o => o.differences > 0 && !cleared(o)) && r.composites.every(c => c.composite.differences === 0));
  return { additional, review_required: canvasDifferences || unexplained };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
export async function runSlateRenderAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const start = performance.now(), names = ['rop1-slate-render-fast-audit.mjs', 'rop1-raster-canvas.mjs', 'rop1-slate-touch-fast-audit.mjs',
    'rop1-mini-lifecycle-fast-audit.mjs', 'rop1-opening-resource-fast-audit.mjs', 'rop1-clock-lifecycle-fast-audit.mjs',
    'rop1-steam-clock-fast-audit.mjs', 'rop1-mini-exit-fast-audit.mjs', 'rop1-minigame-fast-audit.mjs', 'rop1-input-fast-audit.mjs',
    'rop1-audio-fast-audit.mjs', 'rop1-room-effects-fast-audit.mjs', 'rop1-vm-boundaries-fast-audit.mjs', 'rop1-npc-fast-audit.mjs',
    'rop1-dialogue-choice-fast-audit.mjs', 'rop1-cursor-fast-audit.mjs', 'rop1-checkpoint-fast-audit.mjs', 'rop1-room-visibility-fast-audit.mjs', 'source-fingerprint.mjs'];
  const hashes = names.map(n => sha(readFileSync(resolve(HERE, n)))), before = measureSource ? fingerprint(root) : null;
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
  const guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32');
  assert.deepEqual(guest, readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  readSlateTouchContract(guest); const native = readSlateRenderContract(guest);
  const vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3'), geometry = readSlateGeometry(vfs), modules = await loadMiniExitModules(root);
  const corpus = readVmCorpus(root, modules);
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
  const art = loadSlateRasters(root, vfs, geometry, manifest);
  const host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const playback = await replaySlateRenders(root, host, modules, geometry, art), after = measureSource ? fingerprint(root) : null;
  const toolsUnchanged = names.every((n, i) => sha(readFileSync(resolve(HERE, n))) === hashes[i]);
  const inputsUnchanged = art.paths.every(p => sha(readFileSync(p.path)) === p.sha256) && sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))) === sha(apk);
  const causes = classifySlateRender(playback.rows), comparisons = playback.rows.flatMap(r => r.composites), observations = playback.rows.flatMap(r => r.observations);
  const summary = { source_images: art.checks.length, source_pixels: art.checks.reduce((s, r) => s + r.pixels, 0), source_differences: art.checks.reduce((s, r) => s + r.differences, 0),
    mounted_traces: playback.rows.length, composite_observations: comparisons.length, canvas_control_differences: comparisons.filter(r => r.canvas.differences).length,
    composite_differences: comparisons.filter(r => r.composite.differences).length, observed_frames: observations.length,
    differing_frame_samples: observations.filter(r => r.differences).length, idle_samples: observations.filter(r => r.label.startsWith('idle')).length,
    idle_missing_picture_samples: observations.filter(r => r.label.startsWith('idle') && r.differences && !r.base_draws && !r.puts && r.full_clears).length };
  const sealed = before && after && before.fingerprint === after.fingerprint && toolsUnchanged && inputsUnchanged;
  return { schema_version: 1, pack: 1, audit_kind: 'slate-original-pixels-mounted-composite-and-idle-frames',
    status: !sealed ? 'INCOMPLETE' : causes.review_required ? 'REVIEW_REQUIRED' : causes.additional.length ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: toolsUnchanged, inputs_unchanged: inputsUnchanged,
    tool_sha256: Object.fromEntries(names.map((n, i) => [n, hashes[i]])), apk_sha256: sha(apk), native, geometry,
    host_function_lf_sha256: host.hashes_lf, corpus: { maps: corpus.maps, raw_map_digest: corpus.raw_map_digest },
    art: art.checks, summary, causes, ...playback,
    not_checked: ['Original CPU/Android/GPU execution and physical display/sound are not performed; full_pack_parity stays NOT_PROVEN',
      'Software canvas certifies only unscaled integer binary-alpha source-over and putImageData inside the120x146 slate picture',
      'Shared backdrop is explicitly supplied; origin room, dimming/color accuracy, border/HUD, cancel, popup text and other minigames remain separate',
      'All9 original packed images are independently decoded and compared with served PNG visible RGBA; transparent RGB bytes are not visible differences',
      '18 controlled room22/item43 entry traces use original C0/event/functions; prior inventory and room are supplied, not a fresh-game route',
      'Selected layers and positions are earned via actual frame pointer handlers; native touch rule is a reviewed reference, not CPU execution',
      'Six layouts and three selections cover these draw branches; all combinations of layer positions and all device timings are not enumerated'],
    duration_ms: Math.round(performance.now() - start) };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; if (!['--root', '--output'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(key); const value = args[++i]; if (key === '--root') root = value; else output = value;
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence');
  const result = await runSlateRenderAudit(root);
  if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(output ? { output, status: result.status, summary: result.summary, causes: result.causes, duration_ms: result.duration_ms } : result, null, 2));
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : result.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
