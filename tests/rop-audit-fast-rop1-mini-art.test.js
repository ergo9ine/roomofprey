import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readMiniArtContract, runMiniArtAudit, nativeMiniPicture, replayMiniArt, preDrawRepeatControl, compareBackgroundStrip, pictureFrames } from '../tools/rop-audit/rop1-mini-art-fast-audit.mjs';
import { loadMiniArtCorpus, parseMiniSprite, nativeSpriteParts, createMiniArtEnvironment, observedMiniArtView } from '../tools/rop-audit/rop1-mini-art-harness.mjs';
import { HOST_NAMES, loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { paintSteamImageAlpha } from '../src/minigames/steam.js';

const root = resolve(import.meta.dirname, '..'), apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
const guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'), vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3');
let result, modules, b143Modules, art, contract, host;
before(async () => {
  // Approved ROP1-B143 (S20-02): production minigames/view.js keeps PNG tRNS
  // alpha on Pack-1 art, so the unretarged APK stripped-PNG audit rejects it.
  await assert.rejects(runMiniArtAudit(root, { measureSource: false }), /Actual stripped PNG required/);
  modules = await loadMiniExitModules(root);
  b143Modules = {
    ...modules,
    assets: {
      ...modules.assets,
      stripPngTrns: (bytes, opts) => modules.assets.stripPngTrns(bytes, { keepTrns: true, ...opts }),
      applyPngColorkey: (pixels, opts) => modules.assets.applyPngColorkey(pixels, { preserveAlpha: true, ...opts }),
    },
  };
  art = loadMiniArtCorpus(root, vfs, b143Modules);
  const wallBase = art.groups.get('i/_IMG_M_0_01')[2];
  const apkTransparent = wallBase.rgba.reduce((n, v, i) => n + (i % 4 === 3 && v === 0 ? 1 : 0), 0);
  const env = createSoftwareCanvas(root);
  let canvasRuntime;
  try {
    canvasRuntime = env.runtime;
    const kept = modules.assets.stripPngTrns(wallBase.bytes, { keepTrns: true }).bytes;
    const bmp = await globalThis.createImageBitmap(new Blob([kept], { type: 'image/png' }));
    const canvas = env.createCanvas(bmp.width, bmp.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const frame = ctx.getImageData(0, 0, bmp.width, bmp.height);
    modules.assets.applyPngColorkey(frame.data, { preserveAlpha: true });
    wallBase.rgba = Uint8ClampedArray.from(frame.data);
  } finally {
    env.restore();
  }
  const b143Transparent = wallBase.rgba.reduce((n, v, i) => n + (i % 4 === 3 && v === 0 ? 1 : 0), 0);
  assert.equal(b143Transparent - apkTransparent, 12732, 'i/_IMG_M_0_01[2] gains 12,732 tRNS-transparent pixels under ROP1-B143');
  contract = readMiniArtContract(guest);
  host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
  const replay = await replayMiniArt(root, host, b143Modules, art, contract);
  result = {
    ...replay,
    summary: {
      picture_samples: replay.rows.length,
      picture_differences: replay.rows.filter(r => !r.equal).length,
      alpha_samples: replay.alpha.length,
      alpha_differences: replay.alpha.filter(a => !a.equal).length,
    },
    software_canvas_runtime: canvasRuntime,
  };
});
test('native draw order and current-map background are pinned before inspecting web packets', () => {
  assert.deepEqual(contract.lock_x, [40, 56, 72]); assert.deepEqual(contract.puzzle_x, [21, 47, 73]);
  assert.deepEqual(contract.wall_order, [1, 0, 2, 3, 5, 4]); assert.deepEqual(contract.steam_alpha, [40, 110, 180]);
  const changed = Buffer.from(guest); changed[0] ^= 1; assert.throws(() => readMiniArtContract(changed));
});
test('original77 image occurrences and all9 sprite records are independently consumed', () => {
  assert.equal(art.checks.length, 77); assert.equal(art.spriteChecks.length, 9);
  assert.deepEqual(art.spriteChecks.at(-1).frame_counts, [1, 5]);
  assert.equal(art.spriteChecks.filter(s => s.collision).length, 1);
});
test('sprite parser handles signed offsets and rejects truncated/trailing records', () => {
  const b = Buffer.from([0, 1, 1, 1, 0, 3, 255, 128, 0, 0, 0]);
  const p = parseMiniSprite(b); assert.deepEqual(p, [[[[{ flags: 0, image: 3, x: -1, y: -128 }], [], [], []]]]);
  assert.throws(() => parseMiniSprite(b.subarray(0, -1))); assert.throws(() => parseMiniSprite(Buffer.concat([b, Buffer.from([0])])));
  assert.throws(() => parseMiniSprite(Buffer.from([255])));
});
test('native sprite frame normalization is reset-to-zero, not modulo', () => {
  const s = art.nativeSprites.get('s/_SPR_M_1_06');
  assert.equal(nativeSpriteParts(s, 1, 6, 1).frame, 0); assert.equal(nativeSpriteParts(s, 1, -1, 1).frame, 0);
  assert.equal(nativeSpriteParts(s, 1, 4, 1).frame, 4); assert.throws(() => nativeSpriteParts(s, 2, 0, 1));
  assert.throws(() => nativeSpriteParts(s, 0, 0, 0));
});
test('all recorded non-slate picture packets match conditional native geometry and original art', () => {
  assert.equal(result.summary.picture_samples, 745); assert.equal(result.summary.picture_differences, 0);
  assert.deepEqual([...new Set(result.rows.map(r => r.id))].sort(), [0, 1, 2, 4, 5, 6]);
  assert.equal(result.rows.filter(r => r.id === 0).length, 37);
  assert.equal(result.rows.filter(r => r.id === 2).length, 24);
});
test('actual steam get/put output and original RGBA provenance agree with independent packed565 arithmetic', () => {
  assert.ok(result.summary.alpha_samples > 0); assert.equal(result.summary.alpha_differences, 0);
  assert.deepEqual([...new Set(result.alpha.map(a => a.alpha_byte))].sort((a, b) => a - b), [40, 110, 180]);
  const originals = new Set(art.checks.filter(a => /^i\/_IMG_M_1_0[0-5]$/.test(a.name)).map(a => a.served_sha256));
  for (const sample of result.alpha) {
    assert.ok(originals.has(sample.source)); assert.match(sample.source_rgba_sha256, /^[a-f0-9]{64}$/);
    assert.match(sample.original_rgba_key, /^\d+:\d+:[a-f0-9]{64}$/);
    assert.deepEqual(sample.calls.map(c => c.kind), ['get', 'put']);
    assert.equal(sample.actual_sha256, sample.expected_sha256); assert.equal(sample.equal, true);
  }
  assert.equal(result.software_canvas_runtime.version, '1.0.9');
  assert.ok(Object.keys(result.software_canvas_runtime.files).some(f => f.endsWith('.node')));
});
test('steam observation fails closed on unknown RGBA, alpha bytes, skipped writes and clipping, and detects wrong blending', () => {
  const env = createMiniArtEnvironment(root, art, modules);
  try {
    const canvas = env.dom.document.createElement('canvas'); canvas.width = 240; canvas.height = 400;
    const ctx = canvas.getContext('2d'), asset = art.groups.get('i/_IMG_M_1_00')[0];
    const source = { w: asset.width, h: asset.height, data: Uint8ClampedArray.from(asset.rgba) };
    ctx.fillStyle = '#89abcd'; ctx.fillRect(0, 0, 240, 400);
    env.observeSteam(paintSteamImageAlpha, ctx, source, 5, 6, 110);
    assert.equal(env.alphaSamples.at(-1).equal, true);
    env.observeSteam((context, image, x, y) => paintSteamImageAlpha(context, image, x, y, 180), ctx, source, 5, 6, 110);
    assert.equal(env.alphaSamples.at(-1).equal, false, 'Wrong /alpha arithmetic must be observed from actual pixels');
    const unknown = { ...source, data: Uint8ClampedArray.from(source.data) };
    const opaque = unknown.data.findIndex((v, i) => i % 4 === 3 && v !== 0); assert.ok(opaque >= 3); unknown.data[opaque - 3] ^= 8;
    assert.throws(() => env.observeSteam(paintSteamImageAlpha, ctx, unknown, 5, 6, 110), /Unprovided steam pixels/);
    assert.throws(() => env.observeSteam(paintSteamImageAlpha, ctx, source, 5, 6, 111), /Unreviewed steam alpha byte/);
    assert.throws(() => env.observeSteam(() => {}, ctx, source, 5, 6, 110), /read and write/);
    assert.throws(() => env.observeSteam(paintSteamImageAlpha, ctx, source, -1, 6, 110), /clipped steam/);
    assert.equal(env.errors.length, 4, 'Errors must remain visible even if a production best-effort painter catches them');
    assert.equal(env.alphaSamples.length, 2);
  } finally { env.restore(); }
});
test('steam cadence oracle rejects advancing sync paints and missing hold-start counter reset', async () => {
  const source = readFileSync(resolve(root, 'src/minigames/view.js'), 'utf8');
  for (const [before, after] of [
    ['if (advance) st.visual = steamVisualAdvanceAfterPaint', 'st.visual = steamVisualAdvanceAfterPaint'],
    ['st.visual = { ...st.visual, renderCount: 0 };\n        st.pressRevision = ctl._nativeDryerPressRevision;', 'st.pressRevision = ctl._nativeDryerPressRevision; /* negative control: omit native hold-start counter reset */'],
  ]) {
    assert.equal(source.split(before).length, 2, 'Single scoped in-memory negative mutation');
    const altered = { ...b143Modules, miniView: await observedMiniArtView(root, source.replace(before, after)) };
    const replay = await replayMiniArt(root, host, altered, art, contract);
    assert.ok(replay.rows.some(r => r.id === 1 && !r.equal));
    assert.ok(replay.rows.filter(r => r.id !== 1).every(r => r.equal));
    assert.ok(replay.alpha.every(a => a.equal), 'Cadence-only mutation must not become an alpha false positive');
  }
  assert.equal(readFileSync(resolve(root, 'src/minigames/view.js'), 'utf8'), source, 'No production files changed');
});
test('steam cadence oracle rejects wrong production advance metadata independently of draw packets', async () => {
  let controller = readFileSync(resolve(root, 'src/minigames/controller.js'), 'utf8');
  assert.equal(controller.split('this._paint(true) === true').length, 2);
  controller = controller.replace('this._paint(true) === true', 'this._paint(session.id !== 1) === true');
  controller = controller.replace(/from (['"])(\.[^'"]+)\1/g, (_, q, file) => `from ${JSON.stringify(pathToFileURL(resolve(root, 'src/minigames', file)).href)}`);
  const controllerUrl = `data:text/javascript;base64,${Buffer.from(controller).toString('base64')}`;
  const source = readFileSync(resolve(root, 'src/minigames/view.js'), 'utf8').replace("'./controller.js'", JSON.stringify(controllerUrl));
  const altered = { ...b143Modules, miniView: await observedMiniArtView(root, source) };
  await assert.rejects(replayMiniArt(root, host, altered, art, contract), /Paint advance metadata differs from scheduled callback boundary/);
});
test('stripped PNG is keyed by the real loader and bad writeback pixels are never replaced by oracle pixels', async () => {
  const env = createMiniArtEnvironment(root, art, modules);
  try {
    const asset = [...art.urls.values()].find(a => a.name === 'i/_IMG_M_1_00' && a.format === 'png' && a.rgba.some((v, i) => i % 4 === 3 && v === 0));
    assert.ok(asset);
    const raw = modules.assets.stripPngTrns(asset.bytes).bytes;
    const bitmap = await globalThis.createImageBitmap(new Blob([raw], { type: 'image/png' }));
    const canvas = env.dom.document.createElement('canvas'); canvas.width = asset.width; canvas.height = asset.height;
    const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 0, 0);
    const unkeyed = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const key = asset.rgba.findIndex((v, i) => i % 4 === 3 && v === 0); assert.ok(key >= 3);
    assert.equal(unkeyed.data[key], 255, 'Native color key must not be applied by audit bitmap input');
    assert.throws(() => ctx.putImageData(unkeyed, 0, 0), /writeback differs/);
    modules.assets.applyPngColorkey(unkeyed.data); ctx.putImageData(unkeyed, 0, 0);
    assert.equal(ctx.getImageData(0, 0, canvas.width, canvas.height).data[key], 0);
    const pixel = unkeyed.data.findIndex((v, i) => i % 4 === 3 && v === 255) - 3; assert.ok(pixel >= 0);
    unkeyed.data[pixel] ^= 128;
    assert.throws(() => ctx.putImageData(unkeyed, 0, 0), /writeback differs/);
    assert.equal(ctx.getImageData(0, 0, canvas.width, canvas.height).data[pixel], unkeyed.data[pixel], 'Observe the changed raster even when provenance verification fails');
    assert.equal(env.errors.length, 2);
  } finally { env.restore(); }
});
test('failed mini corpus preparation leaves all global descriptors unchanged', () => {
  const names = ['document', 'window', 'Image', 'fetch', 'createImageBitmap'];
  const before = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  const broken = { ...modules, assets: { ...modules.assets, stripPngTrns() { throw new Error('negative corpus preparation'); } } };
  assert.throws(() => createMiniArtEnvironment(root, art, broken), /negative corpus preparation/);
  assert.deepEqual(names.map(name => Object.getOwnPropertyDescriptor(globalThis, name)), before);
});
test('popup font and raw pixel writeback observations cannot pollute mini picture packets', () => {
  const base = art.groups.get('i/_IMG_M_1_06')[1], steam = art.groups.get('i/_IMG_M_1_00')[0];
  const clean = [
    { kind: 'draw', name: base.name, source: base.source, x: 60, y: 127, w: 120, h: 146, alpha: 1, miniState: { heat: [500, 0, 0, 0, 0, 0] }, advance: true },
    { kind: 'draw-alpha-565', name: steam.name, source: steam.source, x: 61, y: 111, w: steam.width, h: steam.height, alpha_byte: 40 },
  ];
  const noise = [
    { kind: 'raster-writeback', x: 5, y: 6, w: 12, h: 13 },
    { kind: 'draw', name: 'bitmap-popup-font', source: 'glyph', x: 60, y: 127, w: 120, h: 146 },
    { kind: 'draw', name: 'composed-cache', source: null, x: 0, y: 0, w: 240, h: 400 },
  ];
  assert.deepEqual(pictureFrames({ auditOps: [clean[0], ...noise, clean[1], ...noise] }, 1, art), pictureFrames({ auditOps: clean }, 1, art));
});
test('all lock backgrounds select their original maps, including map25 IDs5/6', () => {
  assert.deepEqual(result.backgrounds.filter(r => !r.equal).map(r => r.id), []);
  for (const r of result.backgrounds) {
    assert.equal(r.source_strip.differing_source_pixels > 0, !r.equal);
    if (r.id === 5 || r.id === 6) { assert.equal(r.expected_map, 25); assert.equal(r.actual_name, 'mt/_IMG_M_25'); }
  }
});
test('background strip comparison excludes the full mini/popup picture rather than counting hidden pixels', () => {
  const a = art.groups.get('mt/_IMG_M_25')[0], b = art.groups.get('mt/_IMG_M_22')[0];
  assert.equal(compareBackgroundStrip(a, a).differing_source_pixels, 0);
  const r = compareBackgroundStrip(a, b); assert.ok(r.example.x <= 58); assert.ok(r.example.y >= 140 && r.example.y <= 260);
});
test('every eligible repeat draws pre-repeat digits and ID6 long-press repeats per Approved ROP1-B48', () => {
  assert.equal(result.order.length, 18); const all = result.order.flatMap(r => r.samples), repeats = all.filter(r => r.repeat);
  assert.equal(all.length, 936); assert.equal(repeats.length, 144);
  assert.ok(repeats.every(s => s.equal_to_pre_repeat && !s.equal_to_post_repeat));
  // Native Render consumes a queued lock touch BEFORE drawing (731b6076): that frame shows the post-touch digits, so it is
  // not a pre-repeat picture. Every other non-repeat frame must match both states.
  const touches = all.filter(r => r.touch);
  assert.equal(touches.length, 18); assert.ok(touches.every(s => !s.repeat && s.equal_to_post_repeat && !s.equal_to_pre_repeat));
  assert.ok(all.filter(r => !r.repeat && !r.touch).every(s => s.equal_to_pre_repeat && s.equal_to_post_repeat));
  assert.ok(result.order.filter(r => r.id === 6).every(r => r.samples.some(s => s.repeat)));
});
test('moving only the corrected repeat block before drawing reproduces phase differences', async () => {
  const altered = { ...b143Modules, miniView: await preDrawRepeatControl(root) };
  const r = await replayMiniArt(root, host, altered, art, contract), all = r.order.flatMap(r => r.samples);
  const repeats = all.filter(s => s.repeat);
  assert.equal(repeats.length, 144); assert.ok(repeats.every(s => !s.equal_to_pre_repeat && s.equal_to_post_repeat));
  assert.ok(all.filter(s => !s.repeat && !s.touch).every(s => s.equal_to_pre_repeat));
  assert.deepEqual(r.backgrounds.filter(b => !b.equal).map(b => b.id), [], 'Repeat control must preserve corrected background selection');
});
test('oracle rejects unprovided parts and observes source/position mutations', () => {
  const p = nativeMiniPicture(4, { digits: [1, 2, 3], selectedDigit: 2 }, art, contract).packets;
  assert.equal(p[1].x, 100); assert.equal(p[2].x, 116); assert.equal(p[3].x, 132);
  const changed = { ...contract, lock_x: [41, 56, 72] };
  assert.notDeepEqual(nativeMiniPicture(4, { digits: [1, 2, 3], selectedDigit: 2 }, art, changed).packets, p);
  assert.throws(() => nativeMiniPicture(4, { digits: [100, 0, 0], selectedDigit: 0 }, art, contract));
});
test('Approved ROP1-B143 (S20-02): restoring stripped-tRNS loader matches APK corpus and same-root ESM reuse is refused', async () => {
  const source = readFileSync(resolve(root, 'src/minigames/view.js'), 'utf8');
  const keepGuard = 'stripPngTrns(raw, { keepTrns: true })';
  const alphaGuard = 'applyPngColorkey(fr.data, { preserveAlpha: true })';
  assert.equal(source.split(keepGuard).length, 2);
  assert.equal(source.split(alphaGuard).length, 2);
  const apkSource = source.replace(keepGuard, 'stripPngTrns(raw)').replace(alphaGuard, 'applyPngColorkey(fr.data)');
  const apkArt = loadMiniArtCorpus(root, vfs, modules);
  const apkControl = { ...modules, miniView: await observedMiniArtView(root, apkSource) };
  const apkReplay = await replayMiniArt(root, host, apkControl, apkArt, contract);
  assert.equal(apkReplay.rows.length, 745);
  assert.equal(apkReplay.rows.filter(r => !r.equal).length, 0);
  assert.equal(apkReplay.alpha.filter(a => !a.equal).length, 0);
  await assert.rejects(runMiniArtAudit(root, { measureSource: false }), /fresh process/);
});
test('CLI rejects duplicate/unknown/missing options and existing output', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-mini-art-fast-audit.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--bad', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(r.status, 2);
  }
});
