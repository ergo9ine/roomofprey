// Actual minigame async image loaders with original/served asset provenance.
// Call provenance plus bounded software-Canvas integer-alpha observation.
// This is not a browser/GPU or a native full-frame execution oracle.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readAssetVfs, nameHash, discoverOriginalImages } from './rop1-assets-fast-audit.mjs';
import { decodeVisibilityPng } from './rop1-room-visibility-fast-audit.mjs';
import { countPixelDifferences } from './rop1-raster-canvas.mjs';
import { createMiniExitDomFactory } from './rop1-mini-exit-fast-audit.mjs';
import { createSoftwareCanvas } from './rop1-cpu-render-harness.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
const signed = n => n > 127 ? n - 256 : n;
const rgbaKey = (w, h, data) => {
  const bytes = Uint8Array.from(data);
  for (let p = 0; p < bytes.length; p += 4) if (bytes[p + 3] === 0) bytes.fill(0, p, p + 3);
  return `${w}:${h}:${sha(bytes)}`;
};

// Observe the actual helper without changing its definition or production
// files. This wrapper adds provenance only; geometry comes from APK sprites.
export async function observedMiniArtView(root, source = readFileSync(resolve(root, 'src/packs/rop1/presentation/minigames/view.js'), 'utf8')) {
  assert.equal((source.match(/\bpaintSteamImageAlpha,/g) ?? []).length, 1);
  let patched = source.replace(/\bpaintSteamImageAlpha,/, 'paintSteamImageAlpha as originalSteamAlpha,');
  patched = patched.replace(/from (['"])(\.[^'"]+)\1/g, (_, q, path) =>
    `from ${JSON.stringify(pathToFileURL(resolve(root, 'src/packs/rop1/presentation/minigames', path)).href)}`);
  patched += `\nlet miniArtObserver = null;\nexport function setMiniArtObserver(observer) { miniArtObserver = observer; }\n`
    + `function paintSteamImageAlpha(...args) { if (!miniArtObserver) throw new Error('Missing mini art observer'); return miniArtObserver(originalSteamAlpha, ...args); }\n`;
  return import(`data:text/javascript;base64,${Buffer.from(patched).toString('base64')}`);
}

// Independent RGB565 packing form of DM_DrawAlphaProc 0x33a64..0x33aac.
// The test pins those original instructions; this never calls the web helper.
export function expectedSteamAlpha565(destination, source, alpha) {
  assert.ok(Number.isInteger(alpha) && alpha >= 0 && alpha <= 255);
  assert.equal(destination.length, source.length);
  const out = Uint8ClampedArray.from(destination), packed = (p, at) =>
    ((p[at] >>> 3) << 11) | ((p[at + 1] >>> 2) << 5) | (p[at + 2] >>> 3);
  if (alpha === 0) return out;
  for (let p = 0; p < out.length; p += 4) {
    if (source[p + 3] === 0) continue;
    const s = packed(source, p), d = packed(destination, p), inverse = 255 - alpha;
    const r = (((s & 0xf800) >>> 8) * alpha + ((d & 0xf800) >>> 8) * inverse) & 0xf800;
    const g = ((((s & 0x7e0) >>> 3) * alpha + ((d & 0x7e0) >>> 3) * inverse) >>> 5) & 0x7e0;
    const b = ((((s & 31) << 3) * alpha + ((d & 31) << 3) * inverse) >>> 11) & 31;
    const value = r | g | b;
    out[p] = (value >>> 11) << 3; out[p + 1] = ((value >>> 5) & 63) << 2; out[p + 2] = (value & 31) << 3; out[p + 3] = 255;
  }
  return out;
}
export const MINI_IMAGE_RECORDS = Object.freeze(['i/_IMG_M_0_00', 'i/_IMG_M_0_01',
  ...Array.from({ length: 7 }, (_, i) => `i/_IMG_M_1_0${i}`), 'i/_IMG_M_2', 'i/_IMG_M_4',
  'mt/_IMG_M_19', 'mt/_IMG_M_20', 'mt/_IMG_M_22', 'mt/_IMG_M_25', 'p/RMGC']);
export const MINI_SPRITE_RECORDS = Object.freeze(['s/_SPR_M_0_00', 's/_SPR_M_0_01',
  ...Array.from({ length: 7 }, (_, i) => `s/_SPR_M_1_0${i}`)]);

export function parseMiniSprite(bytes, collision = false) {
  let p = 0; const byte = () => { assert.ok(p < bytes.length, 'Truncated sprite'); return bytes[p++]; };
  const take = count => { assert.ok(count >= 0 && p + count <= bytes.length); p += count; };
  const headers = signed(byte()); assert.ok(headers >= 0); take(headers);
  for (let i = 0; i < headers; i++) { const a = byte(), b = byte(); take(a + b); }
  const count = signed(byte()); assert.ok(count > 0); const sequences = [];
  for (let s = 0; s < count; s++) {
    const frames = [], n = byte(); assert.ok(n > 0);
    for (let f = 0; f < n; f++) {
      const directions = [];
      for (let d = 0; d < 4; d++) {
        if (collision) for (let k = 0; k < 2; k++) { if (byte() !== 127) take(3); }
        const parts = [], length = byte();
        for (let k = 0; k < length; k++) parts.push({ flags: byte(), image: byte(), x: signed(byte()), y: signed(byte()) });
        directions.push(parts);
      } frames.push(directions);
    } sequences.push(frames);
  }
  assert.equal(p, bytes.length, 'Sprite exact EOF'); return sequences;
}
export function nativeSpriteParts(sequences, seq, stored, direction) {
  assert.ok(Number.isInteger(seq) && seq >= 0 && seq < sequences.length && Number.isInteger(stored));
  assert.ok(Number.isInteger(direction) && direction >= 1 && direction <= 4);
  const frame = stored < 0 || stored >= sequences[seq].length ? 0 : stored;
  return { frame, parts: sequences[seq][frame][direction - 1] };
}
function normalizedSprite(entry) {
  return entry.parsed.sequences.map(s => s.frames.map(f => f.directions.map(d => d.parts.map(({ flags, image, x, y }) => ({ flags, image, x, y })))));
}
export function loadMiniArtCorpus(root, vfs, modules) {
  const records = readAssetVfs(vfs), manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json')));
  const allImages = new Map(manifest.images.map(i => [i.id, i])), groups = new Map(), urls = new Map(), imageDims = new Map(), checks = [], paths = [];
  for (const name of MINI_IMAGE_RECORDS) {
    const raw = records.find(r => r.hash === nameHash(name)), r = manifest.records.find(r => r.name === name);
    assert.ok(raw && r); assert.equal(raw.sha256, r.sha256); const original = discoverOriginalImages(raw.bytes);
    assert.equal(original.length, r.imageIds.length);
    groups.set(name, r.imageIds.map((id, child) => {
      const im = allImages.get(id); assert.ok(im); assert.equal(im.src, `/assets/images/${id}.png`);
      const path = resolve(root, 'public', im.src.slice(1)), bytes = readFileSync(path); assert.equal(sha(bytes), id);
      const d = decodeVisibilityPng(bytes, im.format), o = original[child]; assert.equal(im.format, o.format);
      assert.deepEqual([d.width, d.height], [o.width, o.height]);
      if (o.format === 'png') assert.deepEqual(bytes, o.source_bytes);
      else assert.equal(countPixelDifferences(o.data, d.rgba).differences, 0);
      const url = `audit-mini-art://${encodeURIComponent(name)}/${child}/${id}`;
      const asset = { name, child, source: id, url, width: d.width, height: d.height, format: im.format, bytes, rgba: d.rgba };
      urls.set(url, asset); imageDims.set(url, { w: d.width, h: d.height }); paths.push({ path, sha256: id });
      checks.push({ name, child, original_sha256: o.source_sha256, served_sha256: id, format: im.format, width: d.width, height: d.height });
      return asset;
    }));
  }
  const nativeSprites = new Map(), spriteChecks = [], sprites = new Map();
  for (const name of MINI_SPRITE_RECORDS) {
    const raw = records.find(r => r.hash === nameHash(name)), entry = modules.spritesJson.sprites.find(s => s.name === name);
    assert.ok(raw && entry); assert.equal(raw.sha256, entry.sha256);
    const collision = name === 's/_SPR_M_1_06', parsed = parseMiniSprite(raw.bytes, collision);
    assert.deepEqual(parsed, normalizedSprite(entry)); nativeSprites.set(name, parsed); sprites.set(name, entry);
    spriteChecks.push({ name, record: raw.index, sha256: raw.sha256, collision, frame_counts: parsed.map(s => s.length), directions: parsed.reduce((n, s) => n + s.length * 4, 0) });
  }
  return { groups, urls, imageDims, nativeSprites, sprites, checks, spriteChecks, paths };
}
export function createMiniArtEnvironment(root, corpus, modules) {
  const software = createSoftwareCanvas(root), api = software.api;
  software.restore(); // Keep only the pinned software Canvas API, not its globals.
  const descriptors = new Map(['fetch', 'createImageBitmap'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const errors = [], requests = [], canvases = [], stripped = new Map(), rasterSources = new Map(), steamSources = new Map(), alphaSamples = [];
  let stateReader = null, paintReader = () => false;
  const assetCanvases = new Map();
  for (const a of corpus.urls.values()) {
    stripped.set(sha(modules.assets.stripPngTrns(a.bytes).bytes), a); rasterSources.set(rgbaKey(a.width, a.height, a.rgba), a);
    if (/^i\/_IMG_M_1_0[0-5]$/.test(a.name)) {
      const key = rgbaKey(a.width, a.height, a.rgba), old = steamSources.get(key);
      if (old) assert.equal(old.source, a.source, 'Ambiguous steam pixel provenance');
      steamSources.set(key, a);
    }
    if (!assetCanvases.has(a.source)) {
      const canvas = api.createCanvas(a.width, a.height), ctx = canvas.getContext('2d');
      const image = ctx.createImageData(a.width, a.height); image.data.set(a.rgba); ctx.putImageData(image, 0, 0);
      assetCanvases.set(a.source, canvas);
    }
  }
  // Complete all fallible corpus preparation before installing DOM globals.
  const env = createMiniExitDomFactory(root)({ imageDims: corpus.imageDims }), create = env.dom.document.createElement;
  const hudDeco = api.createCanvas(6, 9), hudRule = api.createCanvas(240, 10);
  hudDeco.auditOps = []; hudDeco.auditRaster = () => hudDeco; hudDeco.auditAsset = { name: 'p/_IMG_G_UI', child: 3, source: 'deco' };
  hudRule.auditOps = []; hudRule.auditRaster = () => hudRule; hudRule.auditAsset = { name: 'p/_IMG_G_UI', child: 4, source: 'rule' };
  env.hudUi = [null, null, null, hudDeco, hudRule];
  const pending = new Set();
  globalThis.fetch = async url => {
    const a = corpus.urls.get(url); assert.ok(a, `Unprovided image ${url}`); requests.push(url);
    return { ok: true, arrayBuffer: async () => Uint8Array.from(a.bytes).buffer };
  };
  globalThis.createImageBitmap = async blob => {
    const bytes = Buffer.from(await blob.arrayBuffer()), a = stripped.get(sha(bytes)); assert.ok(a, 'Actual stripped PNG required');
    // Decode the supplied stripped bytes BEFORE the production loader keys
    // magenta. The independently keyed corpus is an oracle, never draw input.
    const task = api.loadImage(bytes); pending.add(task);
    let bitmap; try { bitmap = await task; } finally { pending.delete(task); }
    return { width: bitmap.width, height: bitmap.height, auditAsset: a, auditRaster: () => bitmap };
  };
  env.dom.document.createElement = tag => {
    const e = create(tag); if (tag !== 'canvas') return e;
    const c = e.getContext('2d'), ops = [], stack = []; let source = null; c.globalAlpha = 1;
    const backing = api.createCanvas(1, 1);
    const raster = () => {
      if (backing.width !== e.width) backing.width = e.width;
      if (backing.height !== e.height) backing.height = e.height;
      return backing.getContext('2d');
    };
    c.canvas = e; e.auditRaster = () => { raster(); return backing; };
    e.auditOps = ops; e.auditImageDataOps = []; canvases.push(e);
    const guard = fn => (...args) => { try { return fn(...args); } catch (error) { errors.push(error.message); throw error; } };
    c.save = () => stack.push({ alpha: c.globalAlpha, fill: c.fillStyle });
    c.restore = () => { const s = stack.pop(); if (s) { c.globalAlpha = s.alpha; c.fillStyle = s.fill; } };
    c.fillRect = (x, y, w, h) => {
      const real = raster(); real.fillStyle = c.fillStyle; real.globalAlpha = c.globalAlpha; real.fillRect(x, y, w, h);
      ops.push({ kind: 'fill', x, y, w, h, color: c.fillStyle, alpha: c.globalAlpha });
    };
    c.clearRect = (x, y, w, h) => raster().clearRect(x, y, w, h);
    c.drawImage = guard((image, ...args) => {
      const a = image.auditAsset ?? corpus.urls.get(image.src); let x, y, sx = 0, sy = 0, w = image.width, h = image.height;
      if (args.length === 2) [x, y] = args;
      else if (args.length === 8) { [sx, sy, w, h, x, y] = args; assert.equal(w, args[6]); assert.equal(h, args[7]); }
      else throw new Error('Unsupported image scale/arity');
      assert.ok([x, y, sx, sy, w, h].every(Number.isInteger));
      if (!a) assert.ok(image.auditOps && image.width === 240 && image.height === 400, 'Only known full-frame cache may lack source identity');
      if (a && ops.length === 0 && x === 0 && y === 0 && sx === 0 && sy === 0 && e.width === a.width && e.height === a.height) source = a;
      const miniState = stateReader && e.width === 240 && e.height === 400 && (!e.className || e.className.startsWith('mg-')) ? stateReader() : null;
      const real = raster(); real.globalAlpha = c.globalAlpha;
      real.drawImage(image.auditRaster?.() ?? assetCanvases.get(a?.source), ...args);
      ops.push({ kind: 'draw', name: a?.name ?? 'composed-cache', child: a?.child ?? null, source: a?.source ?? null, x, y, sx, sy, w, h, alpha: c.globalAlpha, miniState, advance: paintReader() });
    });
    c.getImageData = guard((x, y, w, h) => {
      const image = raster().getImageData(x, y, w, h);
      e.auditImageDataOps.push({ kind: 'get', x, y, w, h });
      return image;
    });
    c.createImageData = (width, height) => raster().createImageData(width, height);
    c.putImageData = guard((im, x, y) => {
      raster().putImageData(im, x, y); source ??= rasterSources.get(rgbaKey(im.width, im.height, im.data));
      e.auditImageDataOps.push({ kind: 'put', x, y, w: im.width, h: im.height });
      if (source && x === 0 && y === 0 && im.width === source.width && im.height === source.height) {
        const actual = raster().getImageData(0, 0, im.width, im.height).data;
        assert.equal(rgbaKey(im.width, im.height, actual), rgbaKey(source.width, source.height, source.rgba), 'Loaded image writeback differs from original keyed RGBA');
        e.auditAsset = source; ops.push({ kind: 'decoded-writeback', source: source.source });
      } else ops.push({ kind: 'raster-writeback', x, y, w: im.width, h: im.height });
    });
    for (const name of ['translate', 'scale', 'rotate', 'setTransform']) c[name] = guard(() => { throw new Error(`Unreviewed ${name}`); });
    return e;
  };
  return { ...env, errors, requests, canvases, alphaSamples,
    setStateReader(fn) { assert.equal(typeof fn, 'function'); stateReader = fn; },
    setPaintReader(fn) { assert.equal(typeof fn, 'function'); paintReader = fn; },
    observeSteam(draw, ctx, src, x, y, alpha) {
      try {
      const a = steamSources.get(rgbaKey(src.w, src.h, src.data)); assert.ok(a, 'Unprovided steam pixels');
      assert.ok([x, y, alpha].every(Number.isInteger)); assert.ok([40, 110, 180].includes(alpha), 'Unreviewed steam alpha byte');
      assert.ok(x >= 0 && y >= 0 && x + src.w <= ctx.canvas.width && y + src.h <= ctx.canvas.height, 'Unreviewed clipped steam part');
      const before = ctx.getImageData(x, y, src.w, src.h).data;
      const callStart = ctx.canvas.auditImageDataOps.length;
      draw(ctx, src, x, y, alpha);
      const calls = ctx.canvas.auditImageDataOps.slice(callStart);
      assert.deepEqual(calls, ['get', 'put'].map(kind => ({ kind, x, y, w: src.w, h: src.h })), 'Actual steam helper must read and write the reviewed rectangle once');
      const actual = ctx.getImageData(x, y, src.w, src.h).data;
      const expected = expectedSteamAlpha565(before, src.data, alpha), equal = sameBytes(actual, expected);
      alphaSamples.push({ source: a.source, x, y, alpha_byte: alpha, pixels: src.w * src.h, equal,
        source_rgba_sha256: sha(src.data), original_rgba_key: rgbaKey(a.width, a.height, a.rgba), calls,
        before_sha256: sha(before), actual_sha256: sha(actual), expected_sha256: sha(expected) });
      ctx.canvas.auditOps.push({ kind: 'draw-alpha-565', name: a.name, source: a.source, x, y, w: src.w, h: src.h, alpha_byte: alpha });
      } catch (error) { errors.push(`Steam observation: ${error.message}`); throw error; }
    },
    beforeMount(c) { c.childItems = name => { const g = corpus.groups.get(name); assert.ok(g, `Unprovided group ${name}`); return g.map(a => ({ url: a.url })); }; c.sprites = corpus.sprites; },
    async loaded(host) {
      for (let turn = 0; turn < 12; turn++) { env.dom.flushImages(); await Promise.all([...pending]); await new Promise(done => setImmediate(done)); }
      assert.equal(pending.size, 0, 'All software image decodes must settle');
      const messages = host.walk(e => typeof e.textContent === 'string' && /불러오지 못|그림 일부가 없어|그림을 찾을 수 없|크기가 다릅니다/.test(e.textContent));
      assert.equal(messages.length, 0, `Real loader must complete: ${messages.map(e => e.textContent).join(' / ')}`); assert.deepEqual(errors, []);
    },
    restore() { for (const [k, d] of descriptors) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; env.restore(); },
  };
}

function sameBytes(a, b) { return a.length === b.length && a.every((v, i) => v === b[i]); }
