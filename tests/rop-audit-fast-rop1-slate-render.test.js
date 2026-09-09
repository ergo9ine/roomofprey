import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse } from 'espree';
import vm from 'node:vm';
import { attachAuditRaster, countPixelDifferences, parseAuditColor } from '../tools/rop-audit/rop1-raster-canvas.mjs';
import { CAUSES, SLATE_RENDER_LAYOUTS, decodeSlatePacked, nativeSlatePicture, classifySlateRender,
  readSlateRenderContract, loadSlateRasters, runSlateRenderAudit } from '../tools/rop-audit/rop1-slate-render-fast-audit.mjs';
import { readSlateGeometry } from '../tools/rop-audit/rop1-slate-touch-fast-audit.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { buildSlateDrawList } from '../src/minigames/slate.js';
import { compositeSlate } from '../src/minigames/compose.js';

const root = resolve(import.meta.dirname, '..');
let result, art, guest;
before(async () => {
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
  guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32');
  const vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3');
  art = loadSlateRasters(root, vfs, readSlateGeometry(vfs), JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')));
  result = await runSlateRenderAudit(root, { measureSource: false });
});

function packed({ width = 3, height = 1, palette = [0, 0xf81f, 0xffff], pixels = [0x12, 0x00], type = 20 } = {}) {
  const b = Buffer.alloc(6 + palette.length * 2 + pixels.length); b[0] = type; b[1] = palette.length;
  b.writeUInt16LE(width, 2); b.writeUInt16LE(height, 4);
  palette.forEach((v, i) => b.writeUInt16LE(v, 6 + i * 2)); b.set(pixels, 6 + palette.length * 2); return b;
}
function canvas(w, h, sources = new Map()) {
  const element = { width: w, height: h }, errors = [], raster = attachAuditRaster(element, sources, errors);
  return { element, errors, ...raster };
}
function correctedRows() {
  return result.rows.map(r => ({ ...r, composites: r.composites.map(c => ({ ...c, canvas: { differences: 0 }, composite: { differences: 0 } })),
    observations: r.observations.map(o => ({ ...o, differences: 0, base_draws: 1, puts: 1 })) }));
}
function nested(source, name) {
  const hits = [], walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) hits.push(source.slice(...node.range));
    for (const v of Object.values(node)) if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') walk(v);
  };
  walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true })); assert.equal(hits.length, 1); return hits[0];
}

describe('Pack1 slate original pixels and actual mounted renderer audit', () => {
  it('does not certify an unsealed run or whole-pack parity', () => {
    assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
    assert.equal(result.source_before, null); assert.equal(result.source_after, null);
    assert.ok(result.not_checked.some(s => s.includes('physical')));
  });
  it('requires fresh processes for the same source', async () => {
    await assert.rejects(runSlateRenderAudit(root, { measureSource: false }), /fresh process/);
  });
  it('pins original guest identity and565 dispatch/render spans', () => {
    const proof = readSlateRenderContract(guest); assert.equal(proof.reviewed.length, 8);
    assert.ok(proof.rules.some(s => s.includes('INSTEAD')));
    const corrupt = Buffer.from(guest); corrupt[200] ^= 1; assert.throws(() => readSlateRenderContract(corrupt));
  });
  it('reads high nibble first, padded odd rows, first magenta and zero transparency', () => {
    const r = decodeSlatePacked(packed()); assert.deepEqual([...r.words], [0, 0xffff, 0]);
    assert.equal(r.stride, 2); assert.deepEqual([...r.data.slice(4, 8)], [255, 255, 255, 255]);
  });
  it('keys only the first duplicate magenta entry, independently of type flag', () => {
    for (const type of [4, 20]) {
      const r = decodeSlatePacked(packed({ width: 2, palette: [0xf81f, 0xf81f], pixels: [0x01], type }));
      assert.deepEqual([...r.words], [0, 0xf81f]); assert.equal(r.data[7], 255);
    }
  });
  it('reads eight-bit indices with the same zero skip', () => {
    const r = decodeSlatePacked(packed({ width: 2, palette: [0x7e0, 0], pixels: [0, 1], type: 8 }));
    assert.deepEqual([...r.words], [0x7e0, 0]);
  });
  it('rejects truncated, trailing, invalid type and absent palette indices', () => {
    const b = packed(); assert.throws(() => decodeSlatePacked(b.subarray(0, -1)));
    assert.throws(() => decodeSlatePacked(Buffer.concat([b, Buffer.from([0])])));
    const wrong = Buffer.from(b); wrong[0] = 0x18; assert.throws(() => decodeSlatePacked(wrong));
    assert.throws(() => decodeSlatePacked(packed({ pixels: [0xf2, 0] })));
  });
  it('compares all nine original image occurrences with the served PNG pixels', () => {
    assert.equal(result.summary.source_images, 9); assert.equal(result.summary.source_pixels, 42916);
    assert.equal(result.summary.source_differences, 0); assert.ok(art.checks.every(c => c.differences === 0));
  });
  it('references selected replacement last, not base-plus-highlight overlay', () => {
    const positions = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];
    for (const selected of [0, 1, 2]) {
      const r = nativeSlatePicture(art.images, positions, selected, new Uint8ClampedArray(120 * 146 * 4));
      assert.equal(r.plan.length, 4); assert.equal(r.plan.at(-1).child, 4 + 2 * selected);
      assert.ok(!r.plan.some(d => d.child === 3 + 2 * selected));
    }
  });
  it('has18 unique controlled entries, all positions earned through real inputs', () => {
    assert.equal(SLATE_RENDER_LAYOUTS.length, 6); assert.equal(result.rows.length, 18);
    assert.equal(new Set(result.rows.map(r => r.name)).size, 18);
    assert.ok(result.rows.every(r => r.entry.map === 22 && r.entry.item === 43 && r.entry.chunk === 20 && r.inputs.length >= 2));
  });
  it('keeps canvas-before-put as an independent painter control', () => {
    assert.equal(result.summary.canvas_control_differences, 0);
    assert.ok(result.rows.every(r => r.composites.every(c => c.canvas.differences === 0)));
  });
  it('observes the changed frame and three bounded idle checkpoints per trace', () => {
    assert.equal(result.summary.observed_frames, 72); assert.equal(result.summary.idle_samples, 54);
    assert.ok(result.rows.every(r => r.observations.map(o => o.label).join('|') === 'changed-selection|idle-next-frame|idle-second-frame|idle-ten-more-frames'));
  });
  it('classifies failures dynamically and allows all checks to match after a future fix', () => {
    assert.deepEqual(classifySlateRender(correctedRows()), { additional: [], review_required: false });
    const rows = correctedRows(); rows[0].composites[0].composite.differences = 1;
    assert.deepEqual(classifySlateRender(rows).additional, [CAUSES.composite]);
  });
  it('requires clear-without-base-write evidence for the cache finding', () => {
    const rows = correctedRows(), o = rows[0].observations[1]; o.differences = 1; o.full_clears = 2; o.base_draws = 0; o.puts = 0;
    assert.deepEqual(classifySlateRender(rows), { additional: [CAUSES.cache], review_required: false });
    o.full_clears = 0; assert.equal(classifySlateRender(rows).review_required, true);
  });
  it('does not fold unexplained canvas/selector failures into known causes', () => {
    const rows = correctedRows(); rows[0].composites[0].canvas.differences = 1;
    assert.equal(classifySlateRender(rows).review_required, true);
    rows[0].composites[0].canvas.differences = 0; rows[0].observations[0].differences = 1;
    assert.equal(classifySlateRender(rows).review_required, true);
  });
  it('rejects missing rows, duplicate names and absent observation evidence', () => {
    assert.throws(() => classifySlateRender([])); const rows = correctedRows(); rows[1].name = rows[0].name;
    assert.throws(() => classifySlateRender(rows)); const missing = correctedRows(); missing[0].observations.pop();
    assert.throws(() => classifySlateRender(missing));
  });
  it('actual production painter preserves original layers on repeated unchanged frames', () => {
    const source = readFileSync(resolve(root, 'src/minigames/view.js'), 'utf8');
    const paint = nested(source, 'paintSlate'), chrome = nested(source, 'paintSlateChrome');
    const sources = new Map(), pieces = art.images.map((im, i) => {
      const src = `fixture:${i}`; sources.set(src, { width: im.width, height: im.height, data: im.data });
      return { img: { src, width: im.width, height: im.height }, buf: { w: im.width, h: im.height, data: im.data } };
    });
    const c = canvas(240, 400, sources), slate = { loaded: true, lastKey: '', base: pieces[2], layers: [pieces[3], pieces[5], pieces[7]],
      frames: [pieces[4], pieces[6], pieces[8]], boxes: [pieces[0], pieces[1]], bg: null, cancel: null };
    const ctx = vm.createContext({ slate, art12: {}, loadSlateArt() {}, frameCtx: () => c.ctx,
      paintDimmedBackground(x) { x.fillStyle = '#000'; x.fillRect(0, 0, 240, 400); }, buildSlateDrawList, compositeSlate,
      SLATE_W: 120, SLATE_H: 146, SLATE_BASE_X: 60, SLATE_BASE_Y: 127 });
    vm.runInContext(`${paint}\n${chrome}`, ctx);
    for (const selectedLayer of [0, 1, 2]) {
      const snap = { positions: [{ x: 39, y: 41 }, { x: 35, y: 29 }, { x: 12, y: 6 }], selectedLayer };
      for (let frame = 0; frame < 3; frame++) {
        ctx.paintSlate(snap); const reference = nativeSlatePicture(art.images, snap.positions, selectedLayer, c.element.auditBackdrop, { boxes: true });
        assert.equal(countPixelDifferences(reference.data, c.ctx.getImageData(60, 127, 120, 146).data).differences, 0);
      }
    }
    assert.deepEqual(c.errors, []);
    assert.equal(result.summary.composite_differences, 0);
    assert.equal(result.summary.differing_frame_samples, 0);
    assert.equal(result.summary.idle_missing_picture_samples, 0);
  });
  it('CLI refuses overwriting evidence and rejects repeated/unknown arguments', () => {
    const script = resolve(root, 'tools/rop-audit/rop1-slate-render-fast-audit.mjs');
    for (const args of [['--output', 'package.json'], ['--root', '.', '--root', '.'], ['--what', 'x']]) {
      assert.throws(() => execFileSync(process.execPath, [script, ...args], { cwd: root, stdio: 'pipe', windowsHide: true }));
    }
  });
});

describe('bounded audit raster is an observable canvas, not last-put-only storage', () => {
  it('supports reviewed RGB, short hex and alpha-fill syntax', () => {
    assert.deepEqual(parseAuditColor('#000'), [0, 0, 0, 255]); assert.deepEqual(parseAuditColor('rgba(0,0,0,0.588)'), [0, 0, 0, 150]);
    assert.deepEqual(parseAuditColor('rgb(70,70,70)'), [70, 70, 70, 255]); assert.throws(() => parseAuditColor('red'));
  });
  it('clear after put actually erases old pixels', () => {
    const c = canvas(2, 1), im = c.ctx.createImageData(2, 1); im.data.fill(255); c.ctx.putImageData(im, 0, 0);
    c.ctx.fillStyle = '#000'; c.ctx.fillRect(0, 0, 2, 1); assert.deepEqual([...c.pixels()], [0, 0, 0, 255, 0, 0, 0, 255]);
  });
  it('transparent put overwrites destination while transparent draw preserves it', () => {
    const sources = new Map([['t', { width: 1, height: 1, data: Uint8ClampedArray.from([255, 0, 255, 0]) }]]), c = canvas(1, 1, sources);
    c.ctx.fillStyle = '#fff'; c.ctx.fillRect(0, 0, 1, 1); c.ctx.drawImage({ src: 't' }, 0, 0); assert.equal(c.pixels()[3], 255);
    c.ctx.putImageData(c.ctx.createImageData(1, 1), 0, 0); assert.deepEqual([...c.pixels()], [0, 0, 0, 0]);
  });
  it('decodes canvas-to-canvas draws and restores fill state', () => {
    const a = canvas(1, 1), b = canvas(1, 1); a.ctx.fillStyle = '#f00'; a.ctx.save(); a.ctx.fillStyle = '#0f0'; a.ctx.restore();
    a.ctx.fillRect(0, 0, 1, 1); b.ctx.drawImage(a.element, 0, 0); assert.deepEqual([...b.pixels()], [255, 0, 0, 255]);
  });
  it('retains errors even when a best-effort painter catches them', () => {
    const c = canvas(1, 1); assert.throws(() => c.ctx.drawImage({ src: 'missing' }, 0, 0)); assert.ok(c.errors.length);
    assert.throws(() => c.ctx.scale(2, 2)); assert.throws(() => { c.ctx.globalCompositeOperation = 'screen'; });
  });
  it('rejects fractional/scaled/non-binary image operations', () => {
    const sources = new Map([['x', { width: 1, height: 1, data: Uint8ClampedArray.from([1, 2, 3, 128]) }]]), c = canvas(2, 2, sources);
    assert.throws(() => c.ctx.drawImage({ src: 'x' }, 0, 0)); assert.throws(() => c.ctx.drawImage({ src: 'x' }, 0, 0, 1, 1, 0, 0, 2, 2));
    assert.throws(() => c.ctx.fillRect(0.5, 0, 1, 1));
  });
  it('resizes storage and clears without preserving stale put bytes', () => {
    const c = canvas(1, 1); c.ctx.fillStyle = '#fff'; c.ctx.fillRect(0, 0, 1, 1); c.element.width = 2;
    assert.deepEqual([...c.pixels()], new Array(8).fill(0));
  });
  it('ignores invisible RGB but compares alpha and visible pixel color', () => {
    assert.equal(countPixelDifferences(Uint8ClampedArray.from([255, 0, 255, 0]), new Uint8ClampedArray(4)).differences, 0);
    assert.equal(countPixelDifferences(Uint8ClampedArray.from([0, 0, 0, 255]), new Uint8ClampedArray(4)).differences, 1);
  });
});
