#!/usr/bin/env node

// Reviewed ARM draw calls and actual web host/painter, not CPU or pixel parity.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodeBranchTable, readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';
import { nativeDigiCreate, nativeDigiStart, nativeDigiKey, nativeDigiFrame, readDigiGraspContract } from './rop3-digi-grasp-fast-audit.mjs';
import { loadOriginalArt } from './rop3-digi-grasp-render-fast-audit.mjs';
import { recordingContext } from './rop2-primitive-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost, loadRop3AuditHostModules, readRop3HostSources } from './rop3-gauge-clock-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set(), ART = 'i/MGR_MINI_04';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const digit = (v) => Number.isInteger(v) && v >= 0 && v < 12;
const rgb = (n) => `#${n.toString(16).padStart(6, '0')}`;
export const DIGI_ART_PIN = Object.freeze({ name: ART, file: '0096-06f94bd2.bin',
  sha256: '3518a54bc578219a08fc2cd8fb42cc7879b7cc32209dbe204ccdc6b8c45036d9', children: 2 });

export function readDigiRenderContract(bytes) {
  const native = readReviewedRop3Native(bytes), word = (a) => native.read(a, 4).readUInt32LE();
  for (const [a, w] of [
    [0x7c250, 0x1a0001a5], [0x7c2d4, 0xe286600a], [0x7c2d8, 0xe28c200b], [0x7c2dc, 0xe3a0e013],
    [0x7c2e0, 0xe3a0c401], [0x7c2e8, 0xe24ccea5], [0x7c2fc, 0xebff07ec], [0x7c408, 0xe3a03004],
    [0x7c460, 0xebff7eda], [0x7c46c, 0x1affffcb], [0x7c4b0, 0xe2822001], [0x7c4bc, 0xe3510463],
    [0x7c4c4, 0xc3a02000], [0x7c558, 0xe3a0a401], [0x7c578, 0xe24aaea5], [0x7c580, 0xe3a08013],
    [0x7c594, 0xe35c0000], [0x7c5c8, 0xe281100a], [0x7c5cc, 0xe282200b], [0x7c5d8, 0x01a0c00a],
    [0x7c5dc, 0x13a0c000], [0x7c5f4, 0xebff072e], [0x7c638, 0xe3a01001], [0x7c640, 0xe1d9e0f6],
    [0x7c658, 0xe1d020f8], [0x7c67c, 0xe3a03002], [0x7c6dc, 0xebff7e3b], [0x7c708, 0x0a00002e],
    [0x7c764, 0xe3a03004], [0x7c7c0, 0xebff7e02], [0x7c858, 0xe3a01000], [0x7c878, 0xe3a02004],
    [0x7c8d0, 0xebff7dbe], [0x7c8dc, 0xeafffee7], [0x7c940, 0xeafffe65], [0x7a518, 0xe5c3401a],
    [0x7d8a8, 0xe5c3101a], [0x7d8ac, 0xe583000c], [0x5c014, 0xe5dd8094], [0x5c050, 0xe58d8034],
    [0x5c074, 0xebffff39], [0x5bd70, 0xe5dd706c], [0x5bde4, 0x1a000049], [0x5bf70, 0xeafffcc1],
  ]) assert.equal(word(a), w, `Reviewed Digi render instruction @${a.toString(16)}`);
  assert.deepEqual(decodeBranchTable(native.read(0x7c224, 16), 0x7c224), [0x7c550, 0x7c550, 0x7c260, 0x7c234]);
  // Corrected GOT reader: ADD7c1ec, X slot literal7c954, Y7c95c.
  assert.equal(word(0xa6900 + word(0x7c954)), 0xa8184);
  assert.equal(word(0xa6900 + word(0x7c95c)), 0xa818c);
  const shorts = (a, count) => Array.from({ length: count }, (_, i) => native.read(a + i * 2, 2).readInt16LE());
  return { native, x: shorts(0xa8184, 4), y: shorts(0xa818c, 5),
    inset: [word(0x7c2d4) & 255, word(0x7c2d8) & 255], size: word(0x7c2dc) & 255,
    litColor: 0x1000000 - 0xa50, darkColor: 0, cellMode: word(0x7c408) & 255, indicatorMode: word(0x7c67c) & 255 };
}

function validate(s) {
  if (![4, 5].includes(s.slot) || ![-1, 0, 1, 2, 3].includes(s.phase)) throw new RangeError('Reviewed Digi rendering domain');
  if (s.phase === -1) {
    if (s.popup !== 'intro' || s.pos !== 0 || s.last !== -9999) throw new RangeError('Reviewed Digi intro state');
    return;
  }
  if (s.popup !== 'play' || !Number.isInteger(s.round) || s.round < 0 || s.round > 2
    || s.len !== (s.slot === 4 ? 3 : 5) + s.round || !Array.isArray(s.cmd) || s.cmd.length !== s.len
    || !s.cmd.every(digit) || new Set(s.cmd).size !== s.len || !Number.isInteger(s.pos) || s.pos < 0 || s.pos > s.len
    || !Array.isArray(s.input) || s.input.length < s.pos || !s.input.slice(0, s.pos).every(digit)
    || (s.pos === 0 ? s.last !== -9999 : s.last !== s.input[s.pos - 1])
    || !Number.isInteger(s.echoCounter) || s.echoCounter < -1 || s.echoCounter > 99
    || (s.phase < 3 && (s.pos !== 0 || s.echoCounter !== -1))
    || (s.phase === 2 && (!Number.isInteger(s.playIdx) || s.playIdx < 0 || s.playIdx >= s.len))
    || (s.pos === s.len && s.echoCounter !== -1)) throw new RangeError('Reviewed Digi rendering domain');
}
export function nativeDigiContent(s, c, images, origin = { ox: 120, oy: 200 }) {
  validate(s);
  if (!Number.isInteger(origin.ox) || !Number.isInteger(origin.oy)) throw new RangeError('Integer origin required');
  const fills = [], cells = [], indicator = [], order = [];
  const cell = (i) => [origin.ox + c.x[i % 3], origin.oy + c.y[Math.floor(i / 3)]];
  const lamp = (i, color) => { const [x, y] = cell(i); fills.push({ x: x + c.inset[0], y: y + c.inset[1], w: c.size, h: c.size, color: rgb(color) }); order.push('fill'); };
  const face = (i) => { const [x, y] = cell(i); cells.push({ child: 0, x, y, width: images[ART][0].width, height: images[ART][0].height }); order.push('cell'); };
  const echo = s.phase === 3 && s.last !== -9999 && s.echoCounter !== -1;
  if (s.phase === 0 || s.phase === 1) for (let i = 0; i < 12; i += 1) lamp(i, s.phase === 0 ? c.litColor : c.darkColor);
  if (s.phase === 2) lamp(s.cmd[s.playIdx], c.litColor);
  if (echo) lamp(s.last, c.litColor);
  // The shared panel belongs BETWEEN these two passes. Its known omission
  // is audited elsewhere and deliberately not counted a second time here.
  if (s.phase === 0) for (let i = 0; i < 12; i += 1) face(i);
  if (s.phase === 2) face(s.cmd[s.playIdx]);
  if (s.phase === 3) {
    indicator.push({ child: 1, x: origin.ox + c.x[3], y: origin.oy + c.y[4], width: images[ART][1].width, height: images[ART][1].height });
    order.push('indicator'); if (echo) face(s.last);
  }
  return { fills, cells, indicator, order,
    effectModes: { cell: cells.length ? [c.cellMode] : [], indicator: indicator.length ? [c.indicatorMode] : [] } };
}

export function nativeDigiEchoKey(s, key) {
  const next = nativeDigiKey(s, key);
  if (next.pos !== s.pos) next.echoCounter = -1;
  return next;
}
export function nativeDigiEchoFrame(s, rng, contract) {
  if (!Number.isInteger(s.echoCounter) || s.echoCounter < -1 || s.echoCounter > 99) throw new RangeError('Reviewed echo counter');
  const next = nativeDigiFrame(s, rng, contract);
  if (next.round !== s.round) next.echoCounter = -1;
  else if (s.phase === 3) next.echoCounter = s.echoCounter === 99 ? 0 : s.echoCounter + 1;
  return next;
}

export function webDigiContent(painter, state, art, origin = { ox: 120, oy: 200 }) {
  // 2026-10-01 native-leaf port: the Digi content is the 19×19 lamp
  // DM_FillRectRGB calls and the GM_DrawEffect calls on i/MGR_MINI_04; the
  // reference model's last/echoCounter are the port's lastKey/flash words.
  const port = { ...state, lastKey: state.last ?? state.lastKey, flash: state.echoCounter ?? state.flash ?? 0, lcd: { ox: origin.ox, oy: origin.oy, w: 240, h: 400 } };
  const plan = painter.describeRoP3MinigameDraw(port, {});
  const selected = { ...plan, draws: plan.draws.filter((d) => (d.k === 'fill' && d.w === 0x13 && d.h === 0x13) || (d.k === 'eff' && d.src === ART)) }, r = recordingContext();
  const imageModes = [], known = new Set(art.images[ART]);
  Object.defineProperty(r.ctx, 'filter', { get: () => 'none', set: (v) => assert.equal(v, 'none', 'New color processing requires review') });
  const draw = r.ctx.drawImage;
  r.ctx.drawImage = function (img, ...args) {
    assert.ok(known.has(img), 'Transformed or unknown art requires review');
    assert.equal(this.globalAlpha, 1, 'New image alpha requires review');
    assert.equal(this.globalCompositeOperation, 'source-over', 'New image compositing requires review');
    // Native mode0+alpha255 routes to the ordinary blit. Other native modes
    // are retained as call semantics; numerical raster equivalence is NOT inferred.
    imageModes.push({ child: img.child, mode: 0 }); draw.call(this, img, ...args);
  };
  painter.paintRoP3Minigame(r.ctx, selected, art); r.assertBalanced();
  const fills = [], cells = [], indicator = [], order = [];
  for (const call of r.calls) {
    if (call.kind === 'fill') {
      assert.equal(call.alpha, 1); assert.equal(call.composite, 'source-over');
      const { x, y, w, h, color } = call; fills.push({ x, y, w, h, color }); order.push('fill');
    } else {
      assert.equal(call.kind, 'image', 'New selected primitive requires review');
      assert.equal(call.src, ART); assert.ok([0, 1].includes(call.child)); assert.equal(call.args.length, 2, 'Whole unscaled image required');
      const img = art.images[ART][call.child], box = { child: call.child, x: call.args[0], y: call.args[1], width: img.width, height: img.height };
      (call.child === 0 ? cells : indicator).push(box); order.push(call.child === 0 ? 'cell' : 'indicator');
    }
  }
  const modes = (child) => [...new Set(imageModes.filter((m) => m.child === child).map((m) => m.mode))];
  return { fills, cells, indicator, order, effectModes: { cell: modes(0), indicator: modes(1) } };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
const view = (s) => ({ phase: s.phase, tick: s.tick, playIdx: s.playIdx, pos: s.pos, round: s.round, last: s.last ?? null, echoCounter: s.echoCounter ?? null });
// The LCD is RGB565: compare fill colours as the 565 word the native
// DM_FillRectRGB stores (the prim565 painter paints the expanded word).
const q565 = (css) => {
  const n = Number.parseInt(String(css).slice(1), 16); if (!Number.isFinite(n)) return css;
  const r = (n >> 19) & 31, g = (n >> 10) & 63, b = (n >> 3) & 31, hx = (v) => v.toString(16).padStart(2, '0');
  return `#${hx((r << 3) | (r >> 2))}${hx((g << 2) | (g >> 4))}${hx((b << 3) | (b >> 2))}`;
};
const withoutModes = ({ effectModes: _modes, ...geometry }) => ({ ...geometry, ...(geometry.fills ? { fills: geometry.fills.map((f) => ({ ...f, color: q565(f.color) })) } : {}) });

export async function runDigiRenderAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-minigame-fast-audit.mjs', 'rop3-digi-grasp-fast-audit.mjs', 'rop3-digi-grasp-render-fast-audit.mjs',
    'rop3-gauge-clock-fast-audit.mjs', 'rop2-primitive-fast-audit.mjs', 'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((f) => resolve(HERE, f))];
  const hashes = files.map((f) => sha(readFileSync(f))), bytes = readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32'));
  const c = readDigiRenderContract(bytes), rulesContract = readDigiGraspContract(bytes), art = loadOriginalArt(root, [DIGI_ART_PIN]);
  const load = (f) => import(pathToFileURL(resolve(root, f)).href);
  const [rules, painter, artContract] = await Promise.all(['src/packs/rop3/domain/minigames/index.js', 'src/packs/rop3/presentation/render/minigame.js', 'src/packs/rop3/domain/minigames/contract.js'].map(load));
  const hostModules = await loadRop3AuditHostModules(load);
  const host = extractGaugeHost(readRop3HostSources(root)), live = createRop3MiniHost(host, rules, painter, artContract, hostModules);
  const checks = [], traces = [], modeDifferences = { cases: 0, mismatches: 0, samples: [] };
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, fields: {}, samples: [] }; checks.push(row);
    return (input, expected, actual) => {
      row.cases += 1;
      if (!same(expected.effectModes, actual.effectModes)) {
        modeDifferences.mismatches += 1;
        if (modeDifferences.samples.length < 3) modeDifferences.samples.push({ input, expected: expected.effectModes, actual: actual.effectModes });
      }
      modeDifferences.cases += 1;
      // Distinct effect-mode arguments do not alone prove distinct pixels.
      const e = withoutModes(expected), a = withoutModes(actual); if (same(e, a)) return;
      row.mismatches += 1;
      for (const k of Object.keys(e)) if (!same(e[k], a[k])) row.fields[k] = (row.fields[k] ?? 0) + 1;
      if (row.samples.length < 3) row.samples.push({ input, expected: e, actual: a });
    };
  };
  const compare = (fn, input, s) => fn(input, nativeDigiContent(s, c, art.images), webDigiContent(painter, s, art));
  const initial = check('same-state-intro-control', 'Two slots, explicit native phase-1 in BOTH renderers; prior actual-host intro phase bug excluded');
  for (const slot of [4, 5]) compare(initial, { slot }, { ...rules.createMiniGame(slot, { rng: () => 0 }), ...nativeDigiCreate(slot, rulesContract) });
  const flash = check('all-pad-flats', 'Slots4/5 x3 rounds x phases0/1 x4 ticks; full12-cell fill/image calls');
  const playback = check('playback-cell', 'Every playback index x12 rotated unique command streams x5 ticks, slots4/5 x3 rounds');
  const feedback = check('input-feedback', 'Every input prefix LENGTH, last digit0..11 and reachable counter-1..99; untyped prefixes ignored; final prefix only fresh counter-1');
  for (const slot of [4, 5]) for (let round = 0; round < 3; round += 1) {
    const len = rulesContract.digiBase[slot] + round;
    const base = { ...rules.createMiniGame(slot, { rng: () => 0 }), slot, round, len, cmd: Array.from({ length: len }, (_, i) => i),
      input: [], pos: 0, tick: 0, playIdx: 0, phase: 0, last: -9999, echoCounter: -1, popup: 'play' };
    for (const phase of [0, 1]) for (let tick = 0; tick < 4; tick += 1) compare(flash, { slot, round, phase, tick }, { ...base, phase, tick });
    for (let playIdx = 0; playIdx < len; playIdx += 1) for (let rotation = 0; rotation < 12; rotation += 1) for (let tick = 0; tick < 5; tick += 1) {
      const s = { ...base, phase: 2, playIdx, tick, cmd: base.cmd.map((i) => (i + rotation) % 12) };
      compare(playback, { slot, round, playIdx, rotation, tick }, s);
    }
    for (let pos = 0; pos <= len; pos += 1) for (const last of pos === 0 ? [-9999] : Array.from({ length: 12 }, (_, i) => i)) {
      for (let echoCounter = -1; echoCounter <= (pos === len ? -1 : 99); echoCounter += 1) {
        const s = { ...base, phase: 3, pos, last, echoCounter, input: pos === 0 ? [] : [...Array(pos - 1).fill(0), last] };
        compare(feedback, { slot, round, pos, last, echoCounter }, s);
      }
    }
  }
  const route = check('actual-host-digi-render', 'Fresh slots4/5, Enter then50ms callbacks; 12 rotations; two literal digits separated by frames;101 idle frames span counter wrap; native draws BEFORE update');
  for (const slot of [4, 5]) for (let rotation = 0; rotation < 12; rotation += 1) {
    let webRoll = rotation, nativeRoll = rotation;
    const rng = () => nativeRoll++ % 12;
    let s = { ...nativeDigiStart(nativeDigiCreate(slot, rulesContract), rng, rulesContract), echoCounter: -1 };
    live.start(slot, { ctx: { rng: () => webRoll++ % 12 }, images: art.images });
    const webOpen = 8 + 5 * (s.len + 1), frames = [];
    for (let frame = 1; frame <= webOpen + 106; frame += 1) {
      const inputAt = frame === webOpen + 1 ? 0 : frame === webOpen + 4 ? 1 : -1;
      const key = inputAt === -1 ? null : '123456789*0#'[s.cmd[inputAt]];
      if (key !== null) { live.key(key); s = nativeDigiEchoKey(s, key.charCodeAt(0)); }
      const beforeState = view(s), expected = nativeDigiContent(s, c, art.images);
      s = nativeDigiEchoFrame(s, rng, rulesContract);
      await live.pump(100 + 50 * frame);
      const actual = webDigiContent(painter, live.state(), art);
      const queues = { cell: [...actual.cells], indicator: [...actual.indicator] };
      const projectedImages = actual.order.filter((kind) => kind !== 'fill').map((kind) => {
        const { child, x, y } = queues[kind].shift(); return { child, args: [x, y] };
      });
      const observedImages = live.images().filter((i) => i.src === ART).map(({ child, args }) => ({ child, args }));
      assert.deepEqual(observedImages, projectedImages, 'Actual host image projection changed');
      const common = new Set(['#000000:0:0:240:400', '#000000:0:0:240:60']);
      assert.deepEqual(live.fills().filter((f) => !common.has(`${f.color}:${f.x}:${f.y}:${f.w}:${f.h}`) && f.w === 19 && f.h === 19), actual.fills, 'Actual host fill projection changed');
      route({ slot, rotation, frame, key }, expected, actual);
      if (rotation === 0 && ([1, 4, 5, 8, 9, 13, webOpen - 5, webOpen, webOpen + 1, webOpen + 2, webOpen + 4, webOpen + 5, webOpen + 104, webOpen + 105, webOpen + 106].includes(frame))) {
        frames.push({ frame, key, native_before: beforeState, native_after: view(s), web_after: view(live.state()), expected, actual });
      }
    }
    if (rotation === 0) traces.push({ slot, rotation, frames });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = same(hashes, files.map((f) => sha(readFileSync(f))));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'digi-lamp-playback-feedback-render',
    status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, native_sha256: c.native.sha256, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), host_sha256: host.hashes, original_art: art.evidence,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks, host_traces: traces,
    effect_mode_diagnostic: modeDifferences, duration_ms: Math.round(performance.now() - started), not_checked: [
      'Original CPU/device/browser and full-frame pixels; image colors/alpha and native mode2/4 raster output NOT checked',
      'Effect mode arguments recorded separately and EXCLUDED from mismatch totals; future alternate painter implementations need review',
      'Same-state prefix LENGTH/last-digit domain, not every12^N prefix; previous digits not read by native rendering',
      'Full-input key races, result-popup continuation, nonstandard origins on actual host, timer/font/audio, asset fetch and full VM routes',
      'Known missing panel and initial phase mismatch excluded from isolated content comparisons; host boundary shifts overlap prior P3-DIGI-PHASE',
      'Slot5 has no known original script call site;24 host traces are fresh minigame routes, not full story reachability',
    ] };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-digi-render-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++], value = resolve(args[i]); if (option === '--root') root = value; else output = value;
  }
  const result = await runDigiRenderAudit(root), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' }); process.stdout.write(json); process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
