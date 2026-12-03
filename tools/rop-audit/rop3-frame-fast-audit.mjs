#!/usr/bin/env node

// Main-reviewed common frame calls and real app mount. Not native CPU/pixels.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { parse } from 'espree';
import { readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';
import { RETURN_RECORDS, readReturnRecord, setupOriginalPressRoute } from './rop3-return-fast-audit.mjs';
import { recordingContext } from './rop2-primitive-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = (b) => createHash('sha256').update(b).digest('hex');
export const FRAME_RECORDS = Object.freeze([
  { name: 'mf/FILE_M_22', file: '0587-cc0fe6b6.bin', size: 125, sha256: '3436c80c947fe723b04467b13705193212159eb85f6787a8b28c33ca9fafce77' },
  { name: 'mt/IMG_M_00', file: '0814-1e10a11d.bin', size: 78544, sha256: '42a42e140157f2b916da359ba5a4c0d6a9b61602261f9e2724a53a45c8d9ed70' },
]);

export function readFrameContract(bytes) {
  const native = readReviewedRop3Native(bytes), word = (a) => native.read(a, 4).readUInt32LE();
  const branch = (a, target) => {
    const w = word(a); assert.equal((w >>> 25) & 7, 5);
    assert.equal((a + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target);
  };
  for (const [a, w] of [
    [0x39260, 0xe92d4ff0], [0x39264, 0xe24dd024], // 36 saved +36 local bytes: incoming stack+0 at sp+0x48
    [0x39268, 0xe5dd704c], [0x39270, 0xe1a04003], [0x39284, 0xe59d3050], [0x392f8, 0xe59de048],
    [0x392b0, 0xe3a0c0ff], [0x392b4, 0xe00c0c97], [0x394c0, 0x51eb851f],
    [0x7de68, 0xe1d6c4fe], [0x7de70, 0xe1d634fc], [0x7de80, 0xe58dc000],
    [0x7de84, 0xe3a0c03c], [0x7de88, 0xe58d7008], [0x7de8c, 0xe58dc004],
    [0x7e098, 0xe1d6c4fe], [0x7e09c, 0xe1d634fc], [0x7e0a8, 0xe58dc000],
    [0x7e0b0, 0xe3a0c03c], [0x7e0b4, 0xe58dc004], [0x7e0b8, 0xe58d7008],
    [0x7dde0, 0xe3a07000], [0x7e704, 0xe2888030], [0x726e8, 0xe1d300d5],
  ]) assert.equal(word(a), w, `Reviewed frame instruction @${a.toString(16)}`);
  for (const [a, target] of [[0x7de04, 0x3e2b4], [0x7de64, 0x39a78], [0x7e094, 0x39a78],
    [0x7de90, 0x39260], [0x7e0bc, 0x39260], [0x7e6fc, 0x726d4], [0x7e710, 0x76f78]]) branch(a, target);
  const got = 0x7dda8 + 8 + native.read(0x7e0d4, 4).readInt32LE(); assert.equal(got, 0xa6900);
  const lcd = word(got + native.read(0x7e0dc, 4).readInt32LE()); assert.equal(lcd, 0xbc1d4);
  const spans = [[0x7dd98, 848], [0x39260, 616], [0x7e5cc, 752], [0x726d4, 36], [0x76f78, 268]];
  return { native, lcd, widthOffset: 0x4c, heightOffset: 0x4e, dimPercent: word(0x7de84) & 255,
    dimByte: Math.trunc((word(0x7de84) & 255) * 255 / 100),
    reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

export function nativeFrameFills(c, width = 240, height = 400) {
  assert.ok(Number.isInteger(width) && width > 0 && width <= 32767 && Number.isInteger(height) && height > 0 && height <= 32767);
  return [1, c.dimByte / 255].map((alpha) => ({ kind: 'fill', x: 0, y: 0, w: width, h: height, color: '#000000', alpha, composite: 'source-over' }));
}

export function extractFrameHost(source) {
  const names = new Set(['mountRoP3Minigame', 'ensureRoP3MiniArt', 'parseRoP3MiniTexts', 'paintRoP3MiniFrame',
    'rop3MiniStep', 'rop3MiniTextFn', 'rop3MiniRoomEnv', 'rop3MiniKeyForEvent', 'rop3PaintFrame']), found = new Map();
  const add = (name, text) => { assert.equal(found.has(name), false, `Duplicate frame seam ${name}`); found.set(name, text); };
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'FunctionDeclaration' && names.has(n.id?.name)) add(n.id.name, source.slice(...n.range));
    if (n.type === 'VariableDeclarator' && n.id?.name === 'rop3Session') {
      const p = n.init?.properties?.find((p) => p.key?.name === 'minigameCreateCtx'); assert.ok(p?.method);
      add('minigameCreateCtx', `const rop3Session=({${source.slice(...p.range)}});`);
    }
    for (const v of Object.values(n)) { if (Array.isArray(v)) v.forEach((x) => x?.type && walk(x)); else if (v?.type) walk(v); }
  };
  walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  for (const name of [...names, 'minigameCreateCtx']) assert.ok(found.has(name), `Missing frame seam ${name}`);
  return { source: [...found.values()].join('\n'), hashes: Object.fromEntries([...found].map(([n, t]) => [n, sha(t.replace(/\r\n/g, '\n'))])) };
}

export function createFrameRenderer(manifest) {
  const recorder = recordingContext(), loads = [];
  return { ...recorder, loads, async loadImage(src, format) {
    const matches = manifest.images.filter((i) => src.endsWith(i.src)); assert.equal(matches.length, 1, 'Unique frame image metadata');
    const i = matches[0]; loads.push({ src, format, width: i.width, height: i.height });
    return { name: src, src, width: i.width, height: i.height }; // dimension-only, never decoded pixels
  } };
}

export function createMountedFrameHost(h, boot, renderer, modules, fetchJson, touchLayouts) {
  const [rules, painter, contract, touch, layouts, sprite] = modules;
  const canvas = { dataset: {} }, noop = () => {}, surface = { status: () => ({ mounted: false, running: false }) };
  let lastPlan, clockMs = 0;
  const bindings = { rop3Mini: null, rop3MiniTexts: null, rop3HostArt: null, rop3: boot, renderer, canvas, fetchJson,
    Uint8Array, // Match the real app's single realm for the sprite parser's instanceof guard.
    rop3TouchLayouts: touchLayouts, createRoP3Stu: layouts.createRoP3Stu, rop3MiniStuPages: touch.stuPagesForSlot,
    createRoP3MiniGame: rules.createMiniGame, stepRoP3MiniGame: rules.stepMiniGame, rop3MiniKeyPressed: rules.miniKeyPressed, rop3MiniKeyReleased: rules.miniKeyReleased, rop3MiniTouch: rules.miniTouch, rop3MiniFrame: rules.miniFrame, rop3MiniTimerRemaining: rules.timerRemaining, rop3WorldNav: null,  ROP3_MG_KEY: rules.KEY,
    artRecordRoP3: contract.artRecord, imbRecordRoP3: contract.imbRecord, parseSpriteRecord3: sprite.parseSpriteRecord3,
    publishRoP3MiniState: noop, publishRoP3VmState: noop,
    rop3Host: { audio: { handle: noop }, gameover: surface, credits: surface }, gate: { isCurrent: () => true }, token: 1,
    resolveRoP3Minigame() { throw new Error('Result confirmation and VM return are outside this frame pass'); },
    describeRoP3MinigameDraw(...args) { lastPlan = painter.describeRoP3MinigameDraw(...args); return lastPlan; },
    validateRoP3MinigameArt: painter.validateRoP3MinigameArt, paintRoP3Minigame: painter.paintRoP3Minigame,
  };
  const actual = vm.runInNewContext(`${h.source}\n({ mount:mountRoP3Minigame,paint:rop3PaintFrame,
    state:()=>rop3Mini?.state,art:()=>rop3Mini?.art,env:()=>rop3Mini?.env,stu:()=>rop3Mini?.stu,
    key:(key)=>rop3MiniStep({type:'key',key:rop3MiniKeyForEvent({key})}),
    tick:(nowMs)=>rop3MiniStep({type:'tick',nowMs,frames:1}) })`, bindings);
  const check = () => { assert.ok(!canvas.dataset.rop3MiniError, canvas.dataset.rop3MiniError); assert.ok(!canvas.dataset.rop3HostError, canvas.dataset.rop3HostError); };
  return { state: actual.state, dataset: canvas.dataset,
    async mount() {
      actual.mount(); for (let i = 0; !actual.art() && !canvas.dataset.rop3MiniError && i < 1000; i += 1) await Promise.resolve();
      check(); assert.ok(actual.art(), 'Actual async art loader must settle'); assert.ok(actual.stu(), 'Actual touch-page setup must succeed');
      assert.ok(actual.art().texts?.['t/T_TOUCH_MINI']?.length === 70 && !canvas.dataset.rop3MiniTextError, 'Do not certify a degraded text-bank mount');
    },
    key(key) { actual.key(key); check(); },
    tick() { clockMs += 50; actual.tick(clockMs); check(); },
    paint() {
      renderer.calls.length = 0; lastPlan = null; actual.paint(); check(); renderer.assertBalanced();
      assert.equal(canvas.dataset.rop3MiniArt, 'painted'); assert.ok(lastPlan);
      return { popup: actual.state().popup, env: { ...actual.env() }, plan: lastPlan,
        loaded_records: Object.keys(actual.art().images), calls: structuredClone(renderer.calls),
        attached_pages: [...actual.stu().attachedPages] };
    } };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runFrameAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-return-fast-audit.mjs', 'rop3-minigame-fast-audit.mjs', 'rop2-primitive-fast-audit.mjs', 'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((f) => resolve(HERE, f))];
  const hashes = files.map((f) => sha(readFileSync(f))), c = readFrameContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const load = (p) => import(pathToFileURL(resolve(root, p)).href), read = (p) => JSON.parse(readFileSync(resolve(root, 'public/assets3', p)));
  const modules = await Promise.all(['src/packs/rop3/core/minigames/index.js', 'src/packs/rop3/render/minigame.js', 'src/packs/rop3/core/minigames/contract.js',
    'src/packs/rop3/core/minigames/touch.js', 'src/packs/rop3/resources/touch-layout.js', 'src/packs/rop3/render/sprite.js'].map(load));
  const [rules, painter] = modules, { createRoP3Boot } = await load('src/packs/rop3/core/boot.js');
  const manifest = read('manifest.json'), maps = read('maps.json'), pin = RETURN_RECORDS[0];
  const originalScript = readReturnRecord(readFileSync(resolve(root, '.analysis/rop3/analysis/records', pin.file)), pin, maps.scenes.find((s) => s.id === 39));
  for (const p of FRAME_RECORDS) {
    const b = readFileSync(resolve(root, '.analysis/rop3/analysis/records', p.file)); assert.equal(b.length, p.size); assert.equal(sha(b), p.sha256);
    const staged = manifest.records.find((r) => r.name === p.name); assert.equal(staged.sha256, p.sha256);
  }
  const room = maps.maps.find((m) => m.id === originalScript.room), background = manifest.records.find((r) => r.name === `mt/IMG_M_${String(room.imageId).padStart(2, '0')}`);
  assert.equal(room.imageId, readFileSync(resolve(root, '.analysis/rop3/analysis/records', FRAME_RECORDS[0].file))[1]);
  assert.equal(background.name, FRAME_RECORDS[1].name); // scene39 room22's reviewed raw image record
  const bgImages = background.imageIds.map((id) => manifest.images.find((i) => i.id === id).src);
  const host = extractFrameHost(readFileSync(resolve(root, 'src/packs/rop3/index.js'), 'utf8'));
  const checks = [], check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (input, expected, actual) => { row.cases += 1; if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      row.mismatches += 1; if (row.samples.length < 3) row.samples.push({ input, expected, actual });
    } };
  };
  const black = check('common-black-clear-control', '16 slots x4 seeded phases x2 backdrop selectors; selected paint primitives, not reachable paths');
  const dim = check('common-screen-dim', 'Same128 contexts: full LCD black dim geometry/alpha, not RGB565 raster equivalence');
  const expected = nativeFrameFills(c);
  for (let slot = 0; slot < 16; slot += 1) for (const popup of ['intro', 'play', 'success', 'failure']) for (const backImgIdx of [-1, 0]) {
    // Explicit synthetic component inputs, including unused slot5 and phases not ordinarily reachable.
    let seed = 41; const rng = (lo, hi) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return lo + seed % (hi - lo + 1); };
    const state = { ...rules.createMiniGame(slot, { answer: [0, 1, 2, 3], rng, nowMs: 0 }), popup };
    const plan = painter.describeRoP3MinigameDraw(state, { backImgIdx }), r = recordingContext();
    // native leaf vocabulary: the full-LCD DM_FillRectRGB clear and DM_FillRectAlphaRGB dim
    painter.paintRoP3Minigame(r.ctx, { ...plan, draws: plan.draws.filter((d) => (d.k === 'fill' || d.k === 'fillA') && d.x === 0 && d.y === 0 && d.w === 240 && d.h === 400) }, {}); r.assertBalanced();
    black({ slot, popup, backImgIdx }, expected.slice(0, 1), r.calls.slice(0, 1));
    dim({ slot, popup, backImgIdx }, expected.slice(1), r.calls.slice(1));
  }
  const hostBackground = check('actual-mount-room-background', 'Actual original scene39 slot7 success/failure: intro, first PLAY, result frames, no New Game route');
  const hostDim = check('actual-mount-screen-dim', 'Same6 complete app paint calls; common prefix fills only, no canvas pixels');
  const traces = [], layouts = modules[4].loadTouchLayouts(read('shell-records.json'));
  for (const outcome of ['success', 'failure']) {
    const renderer = createFrameRenderer(manifest), boot = await createRoP3Boot({ renderer, fetchJson: async (p) => read(p), href: 'http://audit.invalid/' });
    const setup = await setupOriginalPressRoute(boot), mounted = createMountedFrameHost(host, boot, renderer, modules, async (p) => read(p), layouts);
    await mounted.mount(); const frames = [mounted.paint()]; mounted.key('Enter'); frames.push(mounted.paint());
    let ticks = 0, presses = 0;
    while (mounted.state().popup === 'play' && ticks < 160) {
      if (outcome === 'success') { mounted.key('Enter'); presses += 1; }
      if (mounted.state().popup === 'play') { mounted.tick(); ticks += 1; }
    }
    assert.equal(mounted.state().popup, outcome, 'Actual mounted reducer must reach result without state injection'); frames.push(mounted.paint());
    for (const f of frames) {
      const input = { outcome, popup: f.popup };
      hostBackground(input, 1, f.calls.filter((r) => r.kind === 'image' && bgImages.some((s) => r.src.endsWith(s))).length);
      const prefix = f.calls.slice(0, f.calls.findIndex((r, i) => i > 0 && r.kind === 'fill' && r.alpha !== 1) + 1).filter((r) => r.kind === 'fill');
      hostDim(input, expected, prefix);
    }
    traces.push({ outcome, setup, presses, ticks, frames, loaded_images: renderer.loads, background: background.name });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((p, i) => hashes[i] === sha(readFileSync(p)));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'common-minigame-frame-and-actual-mount', status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    native_sha256: c.native.sha256, reviewed_native: c.reviewed, original_records: [pin, ...FRAME_RECORDS], host_sha256: host.hashes,
    tool_sha256: Object.fromEntries(files.map((p, i) => [p, hashes[i]])), checks, traces,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), duration_ms: Math.round(performance.now() - started),
    not_checked: ['Seeded128 component contexts include unreachable phases/backdrop combinations and unused slot5; not128 gameplay routes',
      'Host routes start locally at scene39;13 explicit setup confirmations; not New Game, all saves or other original launch sites',
      'Dimension-only raster objects and recorded Canvas calls, not original CPU, decoded pixels, RGB565 blending, fonts or audio',
      'Touch pages are initialized but physical gestures/key DOM delivery and frame scheduling are not exercised',
      'Other background-scroll/anchor cases, HUD/timer paint, async loading races, global clock restoration and result confirmation remain unchecked'] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-frame-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runFrameAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
