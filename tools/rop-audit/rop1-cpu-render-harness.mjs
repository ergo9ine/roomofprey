// Browser-free original ARM / software Canvas2D comparison infrastructure.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOL_ROOT = resolve(HERE, '../..');
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const NATIVE_BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize'];
let pinnedCanvasRuntime;
// Reconstruct the complete manifest from the installed oracle, not the keys
// supplied by an artifact (which could silently omit a changed dependency).
export function currentCpuRuntimeEvidence() {
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  const script = 'import sys,json; sys.path.insert(0,sys.argv[1]); from rop1_native_cpu import runtime_evidence; print(json.dumps(runtime_evidence()))';
  return JSON.parse(execFileSync(python, ['-c', script, HERE], { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 }));
}
export function verifyCpuRuntime(native, current = currentCpuRuntimeEvidence()) {
  assert.deepEqual(native.runtime_before, current, 'Native runtime manifest missing or changed');
  assert.deepEqual(native.runtime_after, current, 'Native runtime changed during execution');
}
export function canvasRuntimeEvidence() {
  const base = resolve(TOOL_ROOT, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs'), files = {};
  function visit(dir) { for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = resolve(dir, e.name);
    if (e.isDirectory()) visit(p);
    else if (/\.(js|json|node|dat)$/.test(e.name)) files[p.slice(base.length + 1).replaceAll('\\', '/')] = sha(readFileSync(p));
  } }
  visit(base);
  assert.equal(JSON.parse(readFileSync(resolve(base, 'canvas/package.json'))).version, '1.0.9');
  assert.ok(Object.keys(files).some(p => p.endsWith('.node')), 'Native software raster binary required');
  const evidence = { node: process.version, version: '1.0.9', files };
  if (pinnedCanvasRuntime) assert.deepEqual(evidence, pinnedCanvasRuntime, 'Canvas runtime changed during audit');
  else pinnedCanvasRuntime = evidence;
  return evidence;
}
export function runCpuJob(root, commands, output) {
  assert.ok(!existsSync(output), 'Fresh native evidence path required');
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  return new Promise((done, reject) => {
    const child = spawn(python, [resolve(HERE, 'rop1_native_cpu.py'), '--root', root, '--job-stdin', '--output', output],
      { cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let stdout = '', stderr = '';
    child.stdout.on('data', b => { stdout += b; }); child.stderr.on('data', b => { stderr += b; }); child.on('error', reject);
    child.on('close', code => {
      if (!existsSync(output)) { reject(new Error(`Native oracle did not save evidence (${code}): ${stderr}`)); return; }
      const result = JSON.parse(readFileSync(output));
      if (code !== 0 || result.status !== 'CALLS_RETURNED') { reject(new Error(`Native oracle incomplete: ${result.error}\n${stdout}\n${stderr}`)); return; }
      done(result);
    });
    child.stdin.on('error', reject); child.stdin.end(JSON.stringify({ commands }));
  });
}
export function stripPngGamma(bytes) {
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return bytes;
  const chunks = [bytes.subarray(0, 8)]; let at = 8;
  while (at < bytes.length) {
    assert.ok(at + 12 <= bytes.length); const length = bytes.readUInt32BE(at), end = at + 12 + length;
    assert.ok(end <= bytes.length);
    if (bytes.toString('ascii', at + 4, at + 8) !== 'gAMA') chunks.push(bytes.subarray(at, end));
    at = end;
  }
  return Buffer.concat(chunks);
}
export function createSoftwareCanvas(root, { gammaControl = false } = {}) {
  const runtimeEvidence = canvasRuntimeEvidence();
  const runtime = resolve(TOOL_ROOT, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs/canvas');
  const require = createRequire(import.meta.url), packageBytes = readFileSync(resolve(runtime, 'package.json'));
  assert.equal(JSON.parse(packageBytes).version, '1.0.9', 'Reviewed software Canvas version');
  const api = require(runtime), manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json')));
  const files = new Map(manifest.images.map(i => [i.src, { id: i.id, path: resolve(root, 'public', i.src.slice(1)) }]));
  const requests = [], pending = new Set(), decodeErrors = [];
  const read = url => {
    const entry = files.get(url); assert.ok(entry, `No external/unmanifested image requests: ${url}`);
    const bytes = readFileSync(entry.path); assert.equal(sha(bytes), entry.id);
    const decoded = gammaControl ? stripPngGamma(bytes) : bytes;
    requests.push({ url, sha256: entry.id, gamma_control: gammaControl, decoder_sha256: sha(decoded) }); return decoded;
  };
  class LocalImage extends api.Image {
    set src(url) {
      const onload = this.onload, onerror = this.onerror; let finish;
      const task = new Promise(done => { finish = done; }); pending.add(task);
      this.onload = (...args) => { pending.delete(task); finish(); onload?.apply(this, args); };
      this.onerror = (...args) => { decodeErrors.push(String(args[0])); pending.delete(task); finish(); onerror?.apply(this, args); };
      super.src = read(url);
    }
    get src() { return super.src; }
  }
  const track = (promise) => {
    const task = promise.then(() => {}, () => {}).finally(() => pending.delete(task)); // the caller owns rejections
    pending.add(task); return promise;
  };
  const names = ['document', 'Image', 'createImageBitmap', 'fetch'];
  const previous = new Map(names.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  Object.assign(globalThis, {
    document: { createElement(tag) { assert.equal(tag, 'canvas'); return api.createCanvas(300, 150); } }, Image: LocalImage,
    // PNG-origin art goes fetch -> createImageBitmap (Renderer.loadImage), not
    // through LocalImage: track those decodes too, or settle() can return
    // while a threaded decode is still in flight (an intermittent blank frame).
    fetch: url => track((async () => { const bytes = read(url); return { ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer }; })()),
    createImageBitmap: blob => track((async () => api.loadImage(Buffer.from(await blob.arrayBuffer())))()),
  });
  return { api, manifest, requests, runtime: runtimeEvidence, package_sha256: sha(packageBytes), createCanvas: api.createCanvas,
    async settle() {
      const start = performance.now();
      for (let turn = 0; turn < 100; turn++) {
        let timer;
        try { await Promise.race([Promise.all([...pending]), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Image decode timed out')), 10000); })]); }
        finally { clearTimeout(timer); }
        await new Promise(done => setImmediate(done));
        assert.deepEqual(decodeErrors, []); assert.ok(performance.now() - start < 10000);
        if (!pending.size && turn >= 2) return;
      }
      throw new Error('Image chain did not settle');
    },
    restore() { for (const [key, descriptor] of previous) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; canvasRuntimeEvidence(); } };
}
export function nativeFrameBytes(frame) {
  assert.deepEqual([frame.width, frame.height, frame.format], [240, 400, 'RGB565LE']);
  const bytes = inflateSync(Buffer.from(frame.deflate_base64, 'base64'));
  assert.equal(bytes.length, 240 * 400 * 2); assert.equal(sha(bytes), frame.sha256); return bytes;
}
export function compare565(native, rgba) {
  assert.equal(native.length, 240 * 400 * 2); assert.equal(rgba.length, 240 * 400 * 4);
  let different = 0, nonOpaque = 0, maxComponentDelta = 0; const bounds = [240, 400, -1, -1], first = [];
  const bands = { top: 0, picture: 0, version: 0, prompt: 0, bottom: 0 };
  for (let p = 0; p < 240 * 400; p++) {
    const a = native.readUInt16LE(p * 2), q = p * 4;
    const b = ((rgba[q] >> 3) << 11) | ((rgba[q + 1] >> 2) << 5) | (rgba[q + 2] >> 3);
    if (rgba[q + 3] !== 255) nonOpaque++;
    if (a === b && rgba[q + 3] === 255) continue;
    different++; const x = p % 240, y = Math.floor(p / 240);
    bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y); bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
    const delta = Math.max(Math.abs((a >>> 11) - (b >>> 11)), Math.abs(((a >>> 5) & 63) - ((b >>> 5) & 63)), Math.abs((a & 31) - (b & 31)));
    maxComponentDelta = Math.max(maxComponentDelta, delta);
    bands[y < 75 ? 'top' : y < 245 ? 'picture' : y < 285 ? 'version' : y < 330 ? 'prompt' : 'bottom']++;
    if (first.length < 6) first.push({ x, y, expected565: a, actual565: b, delta });
  }
  return { different_pixels: different, non_opaque_pixels: nonOpaque, max_component_delta: maxComponentDelta,
    bounds: different ? bounds : null, bands, first, native_sha256: sha(native), rgba_sha256: sha(rgba) };
}
export function saveNativeFrame(api, frame, output) {
  assert.ok(!existsSync(output)); const bytes = nativeFrameBytes(frame), canvas = api.createCanvas(240, 400), ctx = canvas.getContext('2d'), im = ctx.createImageData(240, 400);
  for (let p = 0; p < 240 * 400; p++) {
    const value = bytes.readUInt16LE(p * 2), q = p * 4;
    im.data[q] = Math.round((value >>> 11) * 255 / 31); im.data[q + 1] = Math.round(((value >>> 5) & 63) * 255 / 63);
    im.data[q + 2] = Math.round((value & 31) * 255 / 31); im.data[q + 3] = 255;
  }
  ctx.putImageData(im, 0, 0); writeFileSync(output, canvas.toBuffer('image/png'), { flag: 'wx' });
}
