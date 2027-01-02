#!/usr/bin/env node

// Reviewed native call semantics vs actual painter primitives, NOT CPU/pixels.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodeBranchTable, readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';
import { recordingContext } from './rop2-primitive-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost, loadRop3AuditHostModules, readRop3HostSources } from './rop3-gauge-clock-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (b) => createHash('sha256').update(b).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const GRASP = 'i/MGR_MINI_10', PANEL = 'i/IMG_MINI_B_04';
const rgb = (n) => `#${n.toString(16).padStart(6, '0')}`;
export const ART_PINS = Object.freeze([
  { name: GRASP, file: '0099-06f94bef.bin', sha256: 'ed4fb47b3075f7036f432e69946ec929ab484ca1767710230781db5f6d984512', children: 29 },
  { name: PANEL, file: '0025-d7c264ea.bin', sha256: '47fcad760d4c3b6c78bd596310b6cff76f4c3e589813674285d37cdf8b5e1c70', children: 1 },
]);

export function readRenderContract(bytes) {
  const native = readReviewedRop3Native(bytes), word = (a) => native.read(a, 4).readUInt32LE();
  for (const [a, w] of [
    [0x7c334, 0xe2462006], [0x7c344, 0xebfef5cb], [0x7e6dc, 0xe3730001], [0x7e6e0, 0x0a000003],
    [0x7e6ec, 0xe2800018], [0x7e6f0, 0xebff77fd], [0x7cc08, 0xe3a0101c], [0x7cc24, 0xe3a03011],
    [0x7cc88, 0xebff7cd0], [0x7ccb8, 0xe3a0c083], [0x7ccd8, 0xebff0575], [0x7ce1c, 0xebfef887],
    [0x7ccfc, 0x0a0000ad], [0x7cd08, 0x0a0000c2], [0x7cf24, 0xe283300c], [0x7cf48, 0xe3a01004],
    [0x7cfc0, 0xe3e03022], [0x7d020, 0xe3e0300e], [0x7d00c, 0xe2888002], [0x7cef0, 0x0a00004d],
    [0x79098, 0xebff137b], [0x790b8, 0xebff1373], [0x790d8, 0xebff136b],
  ]) assert.equal(word(a), w, `Reviewed rendering instruction @${a.toString(16)}`);
  assert.equal(word(0xa6c40), 0xbe42c, 'Digi ctx GOT resolves _iIDMiniInfo');
  assert.equal(word(0xa7014), 0xbe430, 'LoadRes background selector GOT');
  const prefix = 0xa6900 + native.read(0x7e8a8, 4).readInt32LE();
  assert.equal(native.read(prefix, 14).toString('ascii'), 'i/IMG_MINI_B_\0');
  const targets = decodeBranchTable(native.read(0x78d48, 13 * 4), 0x78d48);
  const mapping = [0, 1, 2, ...targets.map((a) => { const w = word(a); assert.equal(w >>> 8, 0xe3a000); return w & 255; })];
  return { native, mapping, backingSize: word(0x7ccb8) & 255, backingColor: word(0x7d064),
    cursorColors: [word(0x790f0), word(0x790f4)], headerChild: word(0x7cc08) & 255,
    heldBrightness: ~ (word(0x7cfc0) & 255), cursorBrightness: ~ (word(0x7d020) & 255) };
}

export function packedDimensions(bytes) {
  assert.ok(bytes.length >= 6, 'Packed image header');
  const kind = bytes[0], count = bytes[1], width = bytes.readUInt16LE(2), height = bytes.readUInt16LE(4), depth = kind & 15;
  assert.ok([4, 8, 0x14, 0x18].includes(kind) && count > 0 && count <= 2 ** depth, 'Reviewed dimension-only packed format');
  assert.ok(width > 0 && height > 0 && width <= 240 && height <= 400, 'Reviewed packed bounds');
  assert.equal(bytes.length, 6 + 2 * count + Math.ceil(width * depth / 8) * height, 'Packed storage exact EOF');
  return { width, height };
}
export function originalDimensions(bytes, pin) {
  assert.equal(sha(bytes), pin.sha256, `Unreviewed original art ${pin.name}`);
  // A one-child MGR record still has a group header; an IMG record does not.
  // The reviewed pin states that distinction instead of guessing from bytes.
  if (pin.children === 1 && !pin.grouped) return [packedDimensions(bytes)];
  assert.equal(bytes.readUInt32LE(), pin.children);
  let pos = 4; const out = [];
  for (let i = 0; i < pin.children; i += 1) {
    assert.ok(pos + 4 <= bytes.length); const length = bytes.readUInt32LE(pos); pos += 4;
    assert.ok(length > 0 && pos + length <= bytes.length);
    out.push(packedDimensions(bytes.subarray(pos, pos + length))); pos += length;
  }
  assert.equal(pos, bytes.length, 'Grouped art exact EOF'); return out;
}
export function loadOriginalArt(root, pins = ART_PINS) {
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets3/manifest.json'), 'utf8')), images = {}, evidence = [];
  for (const pin of pins) {
    const raw = readFileSync(resolve(root, '.analysis/rop3/analysis/records', pin.file)), dims = originalDimensions(raw, pin);
    const record = manifest.records.find((r) => r.name === pin.name); assert.ok(record); assert.equal(record.sha256, pin.sha256);
    assert.equal(record.imageIds.length, dims.length);
    images[pin.name] = dims.map((dim, child) => {
      const info = manifest.images.find((i) => i.id === record.imageIds[child]); assert.ok(info);
      assert.deepEqual([info.width, info.height], [dim.width, dim.height]);
      assert.match(info.src, /^\/assets3\/images\/[a-f0-9]{64}\.png$/);
      const png = readFileSync(resolve(root, 'public', info.src.slice(1)));
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [dim.width, dim.height]);
      return Object.freeze({ ...dim, name: pin.name, record: pin.name, child });
    });
    evidence.push({ ...pin, dimensions: dims, png_check: 'IHDR dimensions only; decoded pixel equivalence NOT checked' });
  }
  return { images, evidence };
}

function validate(s) {
  if (s.slot !== 10 || !Array.isArray(s.tiles) || s.tiles.length !== 16 || new Set(s.tiles).size !== 16
    || !s.tiles.every((v) => Number.isInteger(v) && v >= 0 && v < 16)
    || !Number.isInteger(s.cursor) || s.cursor < 0 || s.cursor > 15 || !Number.isInteger(s.held) || s.held < -1 || s.held > 15
    || ![0, 1, 2].includes(s.swapStage) || (s.swapStage === 2 && s.held === -1)) throw new RangeError('Reviewed Grasp render state');
}
const cell = (i) => [58 + (i % 4) * 32, 175 + Math.floor(i / 4) * 32];
export function nativeGraspContent(s, c, images) {
  validate(s);
  const tile = (child, x, y, brightness = 0) => ({ child, x, y, ...images[GRASP][child], brightness });
  const clean = ({ child, x, y, width, height, brightness }) => ({ child, x, y, width, height, brightness });
  const tiles = [], glyphs = [];
  for (let i = 0; i < 16; i += 1) {
    if (s.swapStage === 2 && (i === s.held || i === s.cursor)) continue;
    const [x, y] = cell(i), held = s.swapStage === 0 && i === s.held, cursor = s.swapStage === 0 && i === s.cursor;
    tiles.push(clean(tile(c.mapping[s.tiles[i]], x, y + (held ? 2 : 0), held ? c.heldBrightness : cursor ? c.cursorBrightness : 0)));
    if (cursor && !held) glyphs.push({ ...clean(tile(s.tiles[i] + 12, x + 3, y + 3)), blendMode: 4 });
  }
  const [x, y] = cell(s.cursor), header = images[GRASP][c.headerChild];
  return { header: [{ child: c.headerChild, x: 120 - (header.width >> 1), y: 96, width: header.width, height: header.height }],
    backing: [{ x: 54, y: 171, w: c.backingSize, h: c.backingSize, color: rgb(c.backingColor) }], tiles, glyphs,
    cursor: s.swapStage === 0 ? [30, 28, 26].map((size, i) => ({ kind: 'outline', x: x + i - 1, y: y + i - 1, w: size, h: size, color: rgb(c.cursorColors[i === 2 ? 1 : 0]) })) : [] };
}
function paintContent(painter, plan, art) {
  const recorder = recordingContext(), draw = recorder.ctx.drawImage;
  const knownImages = new Set(Object.values(art.images).flat());
  Object.defineProperty(recorder.ctx, 'filter', { get: () => 'none', set: (v) => assert.equal(v, 'none', 'New color processing needs review') });
  recorder.ctx.drawImage = function (img, ...args) {
    assert.ok(knownImages.has(img), 'Transformed/new image requires pixel/color review');
    assert.equal(this.globalAlpha, 1, 'Selected image alpha requires review');
    assert.equal(this.globalCompositeOperation, 'source-over', 'New blending requires review');
    draw.call(this, img, ...args);
  };
  painter.paintRoP3Minigame(recorder.ctx, plan, art); recorder.assertBalanced(); return recorder.calls;
}
// Projection of the port's native leaf ops (GM_DrawEffect / DM_FillRectRGB /
// DM_DrawRectRGB / DM_ChangeHSB) into the reference component vocabulary.
function webGraspContent(painter, state, art) {
  const plan = painter.describeRoP3MinigameDraw(state), hsb = new Map();
  const out = { header: [], backing: [], tiles: [], glyphs: [], cursor: [] }, sequence = [];
  for (const d of plan.draws) {
    if (d.k === 'restorePal' && d.src === GRASP) hsb.delete(d.c);
    else if (d.k === 'hsb' && d.src === GRASP) { assert.deepEqual([d.h, d.s], [0, 0], 'Hue/saturation change requires review'); hsb.set(d.c, d.b); }
    else if (d.k === 'eff' && d.src === GRASP) {
      assert.deepEqual([d.mir, d.rot, d.sx, d.sy, d.alpha255], [16, 0, 100, 100, 255], 'Transformed effect requires review');
      const img = art.images[GRASP][d.c];
      assert.ok([9, 17].includes(d.anchor), 'Reviewed anchors');
      const box = { child: d.c, x: d.anchor === 17 ? d.x - (img.width >> 1) : d.x, y: d.y, width: img.width, height: img.height };
      sequence.push({ child: box.child, x: box.x, y: box.y });
      if (d.c === 28) out.header.push(box);
      else if (d.c < 12) { assert.equal(d.blend, 0); out.tiles.push({ ...box, brightness: hsb.get(d.c) ?? 0 }); }
      else out.glyphs.push({ ...box, brightness: hsb.get(d.c) ?? 0, blendMode: d.blend });
    } else if (d.k === 'fill' && d.w === 131) out.backing.push({ x: d.x, y: d.y, w: d.w, h: d.h, color: rgb(d.rgb) });
    else if (d.k === 'rect') out.cursor.push({ kind: 'outline', x: d.x, y: d.y, w: d.w, h: d.h, color: rgb(d.rgb) });
  }
  // The painter must accept the plan (fails closed on missing/wrong-size art).
  painter.validateRoP3MinigameArt({ ...plan, draws: plan.draws.filter((d) => d.src === GRASP) }, art);
  // Native draw order (glyph follows its cursor tile); not part of the compared components.
  Object.defineProperty(out, 'sequence', { value: sequence, enumerable: false });
  return out;
}
function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
export async function runRenderAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-minigame-fast-audit.mjs', 'rop3-gauge-clock-fast-audit.mjs', 'rop2-primitive-fast-audit.mjs', 'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((f) => resolve(HERE, f))];
  const hashes = files.map((f) => sha(readFileSync(f)));
  const contract = readRenderContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32'))), art = loadOriginalArt(root);
  const load = (file) => import(pathToFileURL(resolve(root, file)).href);
  const [rules, painter, artContract] = await Promise.all(['src/packs/rop3/domain/minigames/index.js', 'src/packs/rop3/presentation/render/minigame.js', 'src/packs/rop3/domain/minigames/contract.js'].map(load));
  const hostModules = await loadRop3AuditHostModules(load);
  const host = extractGaugeHost(readRop3HostSources(root)), live = createRop3MiniHost(host, rules, painter, artContract, hostModules);
  const checks = [], traces = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, fields: {}, samples: [] }; checks.push(row);
    return (input, expected, actual) => {
      row.cases += 1; if (same(expected, actual)) return; row.mismatches += 1;
      for (const k of Object.keys(expected)) if (!same(expected[k], actual[k])) row.fields[k] = (row.fields[k] ?? 0) + 1;
      if (row.samples.length < 3) row.samples.push({ input, expected, actual });
    };
  };
  const mapping = check('grasp-tile-art-mapping', 'All16 tile values, original MOV-return branch table versus port mapping');
  for (let value = 0; value < 16; value += 1) mapping({ value }, { child: contract.mapping[value] }, { child: artContract.graspRealImgIdx(value) });
  const panel = check('digi-background-panel', 'Slots4/5 x phases-1..3 x back-1/4; actual full painter drawImage presence, independent of prior phase defects');
  for (const slot of [4, 5]) for (const phase of [-1, 0, 1, 2, 3]) for (const backImgIdx of [-1, 4]) {
    let roll = 0; const state = { ...rules.createMiniGame(slot, { rng: () => roll++ % 12, backImgIdx }), phase, len: 3, cmd: [0, 1, 2], input: [], popup: 'play' };
    const plan = painter.describeRoP3MinigameDraw(state);
    const banks = { ...art.images, ...Object.fromEntries(Object.entries(artContract.ART_CHILD_SIZES).filter(([name]) => !art.images[name]).map(([name, sizes]) => [name, sizes.map(([width, height], child) => Object.freeze({ name, record: name, child, width, height }))])) };
    const calls = paintContent(painter, plan, { images: banks }), actual = calls.filter((call) => call.kind === 'image' && call.src === PANEL).length;
    panel({ slot, phase, backImgIdx }, { panelImages: backImgIdx === 4 ? 1 : 0 }, { panelImages: actual });
  }
  const render = check('grasp-content-components', '16 board rotations x16 cursors x(17 held stage0,1 held stage1,16 held stage2): 8704 selected-content frames; not16! or pixel comparisons');
  for (let rotation = 0; rotation < 16; rotation += 1) for (let cursor = 0; cursor < 16; cursor += 1) for (const swapStage of [0, 1, 2]) {
    const heldValues = swapStage === 1 ? [-1] : Array.from({ length: swapStage === 2 ? 16 : 17 }, (_, i) => i - (swapStage === 2 ? 0 : 1));
    for (const held of heldValues) {
      const s = { ...rules.createMiniGame(10), tiles: Array.from({ length: 16 }, (_, i) => (rotation + i) % 16), cursor, held, swapStage };
      render({ rotation, cursor, held, swapStage }, nativeGraspContent(s, contract, art.images), webGraspContent(painter, s, art));
    }
  }
  const livePanel = check('actual-host-digi-panel', 'Fresh slots4/5, supplied loaded original panel bank/back4, intro then after Enter+one pump; actual painter calls, no browser or VM loading');
  for (const slot of [4, 5]) {
    let roll = 0; live.start(slot, { ctx: { rng: () => roll++ % 12 }, closeIntro: false, env: { backImgIdx: 4 }, images: art.images }); live.paint();
    for (const phase of ['intro', 'play']) {
      if (phase === 'play') { live.key('Enter'); await live.pump(150); }
      const actual = { panelImages: live.images().filter((call) => call.src === PANEL).length };
      livePanel({ slot, phase }, { panelImages: 1 }, actual); traces.push({ kind: 'digi-panel', slot, phase, expected: { panelImages: 1 }, actual });
    }
  }
  const liveGrasp = check('actual-host-grasp-render', 'Fresh slot10 select/move/swap/recover; compare PRE-update native rendering against actual pump/paint, no injected board');
  live.start(10, { images: art.images });
  let native = rules.createMiniGame(10); const frames = [];
  // Native key/phase behavior was independently established by the preceding
  // audit. Keep this short route explicit: no dependency on web rules for it.
  for (const [i, key] of [null, 'Enter', 'ArrowRight', 'Enter', null].entries()) {
    if (key === 'Enter') { if (native.held === -1) native.held = native.cursor; else native.swapStage = 2; }
    if (key === 'ArrowRight') native.cursor += 1;
    if (key) live.key(key);
    const expected = nativeGraspContent(native, contract, art.images);
    if (native.swapStage > 0) {
      if (native.swapStage === 2) [native.tiles[native.held], native.tiles[native.cursor]] = [native.tiles[native.cursor], native.tiles[native.held]];
      native.swapStage -= 1; native.held = -1;
    }
    await live.pump(150 + i * 50); const actual = webGraspContent(painter, live.state(), art);
    // Assert actual host's observed image boxes agree with the isolated
    // painter projection, so the projection is not a disconnected fixture.
    const observed = live.images().filter((call) => call.src === GRASP).map(({ child, args }) => ({ child, x: args[0], y: args[1] }));
    const projected = actual.sequence;
    assert.deepEqual(observed, projected, 'Host/painter image sequence requires review');
    liveGrasp({ frame: i + 1, key }, expected, actual); frames.push({ frame: i + 1, key, expected, actual });
  }
  traces.push({ kind: 'grasp-render', frames });
  const after = measureSource ? fingerprint(root) : null, unchanged = same(hashes, files.map((f) => sha(readFileSync(f))));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'digi-panel-and-grasp-render-components',
    status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, native_sha256: contract.native.sha256, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), host_sha256: host.hashes, original_art: art.evidence,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks, host_traces: traces,
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Original CPU/device/browser, raster pixels, decoded original-vs-PNG color equivalence, native HSB numerical output or glyph blend4 output',
      'Selected primitive/color-processing calls are not full-frame pixel equivalence; alternate equivalent drawing implementations require review',
      'Digi blink/lamp art mode animation and other backgrounds; only original script back4 and absent-back control considered',
      'Grasp outer GUI/chrome conditional bank, popup/font/audio; boards are16 rotations, not all16! states or full routes',
      'Host art supplied as dimensions-only originals; actual async asset fetch and full VM load/return excluded; slot5 has no known original script site',
    ] };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-digi-grasp-render-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++], value = resolve(args[i]); if (option === '--root') root = value; else output = value;
  }
  const result = await runRenderAudit(root), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' }); process.stdout.write(json); process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
