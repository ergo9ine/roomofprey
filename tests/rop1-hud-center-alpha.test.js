import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { paintNativeScreenImageClip } from '../src/render/native-alpha.js';
import { Renderer } from '../src/render/renderer.js';
import { HUD_CENTER_CLIPS, ROP1_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { hudCenterCommands, runHudCenterAudit, verifyHudScreenPixels, readHudNativeArtifact, assertHudNativeUnchanged } from '../tools/rop-audit/rop1-hud-center-cpu-audit.mjs';
import { runCpuJob } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const ROOT = resolve(import.meta.dirname, '..');

test('native screen source crop preserves transparency and framebuffer clipping', () => {
  const data = Uint8ClampedArray.from([255,0,0,255, 0,255,0,255, 0,0,255,0, 255,255,255,255]);
  const pixel = Uint8ClampedArray.from([16,32,48,255, 16,32,48,255]);
  let written = null;
  const calls = [], ctx = { canvas: { width: 2, height: 1 },
    getImageData(...rect) { calls.push(rect); return { data: pixel.slice() }; },
    putImageData(image, x, y) { assert.deepEqual([x, y], [0, 0]); written = [...image.data]; } };
  paintNativeScreenImageClip(ctx, { w: 4, h: 1, data }, -1, 0, { x: 1, y: 0, w: 3, h: 1 });
  assert.deepEqual(calls, [[0,0,2,1]]);
  assert.deepEqual(written, [16,32,48,255, 248,248,248,255]);
});

test('pack1 center icons always use native blend at255 and retain each exact source clip', () => {
  const calls = [], touch = {}, ctx = { drawImage() { throw new Error('Opaque center copy'); } };
  Renderer.prototype.paintHudFullBottom.call({ ctx, paintHudBacking() {}, drawAnchored() {},
    drawNativeScreenImageClip(...args) { calls.push(args); } }, [], touch, ROP1_HUD_DESCRIPTOR);
  assert.deepEqual(calls, HUD_CENTER_CLIPS.map(c => [touch, c.dx, 386, { x: c.sx, y: 0, w: c.w, h: 12 }]));
});

test('actual original table is connected to product pixels; destination-ignoring mutation is rejected', async () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'rop1-hud-screen-'));
  const nativePath = resolve(dir, 'original.json');
  await runCpuJob(ROOT, hudCenterCommands(), nativePath);
  const output = resolve(dir, 'audit.json'), report = await runHudCenterAudit(ROOT, output, nativePath);
  assert.equal(report.actual.different_pixels, 0);
  assert.equal(report.opaque_control.different_pixels, 275);
  assert.deepEqual(report.production_table, {
    source_destination_pairs: 1024, green_low_bit_combinations: 4, pixels: 4096, rgb_channel_checks: 12288,
  });
  assert.ok(report.source_before.fingerprint && report.source_after.fingerprint);
  assert.ok(report.source_before.ignored_input_files > 0, 'Assets and original inputs belong to the common source fingerprint');
  assert.equal(report.status, report.source_before.fingerprint === report.source_after.fingerprint ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE');
  assert.equal(report.native_artifact.sha256, report.native_artifact.sha256_after);
  assert.deepEqual(JSON.parse(readFileSync(output)), report);

  const native = readHudNativeArtifact(nativePath).native;
  const table = Buffer.from(native.observations.find(r => r.read?.symbol === 'BlendingTable32Bit').hex, 'hex');
  // This exact mutation formerly passed the entire black-HUD audit plus
  // its unit test. It retains source crop, transparency and writeback;
  // only its failure to combine the destination color is changed.
  const source = paintNativeScreenImageClip.toString();
  const mutantSource = source.replace(
    '(31 - Math.trunc((31 - (source.data[s + channel] >> 3)) * (31 - (out[p + channel] >> 3)) / 31)) << 3',
    '(source.data[s + channel] >> 3) << 3');
  assert.notEqual(mutantSource, source, 'Negative mutation must still reach the production formula');
  const mutant = Function(`return (${mutantSource})`)();
  assert.throws(() => verifyHudScreenPixels(mutant, table), /Production screen blend mismatch: source=0, destination=1/);
  assert.throws(() => verifyHudScreenPixels(() => {}, table), /0 !== 1/, 'Missing actual raster writeback is rejected');
});

test('native artifact replacement after parsing is rejected even when JSON meaning is unchanged', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'rop1-hud-seal-')), path = resolve(dir, 'native.json');
  writeFileSync(path, '{"fixture":true}', { flag: 'wx' });
  const before = readHudNativeArtifact(path);
  assert.deepEqual(before.native, { fixture: true });
  assert.equal(assertHudNativeUnchanged(path, before.sha256), before.sha256);
  writeFileSync(path, '{"fixture":true}\n');
  assert.throws(() => assertHudNativeUnchanged(path, before.sha256), /HUD native artifact changed during comparison/);
});
