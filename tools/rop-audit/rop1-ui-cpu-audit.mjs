#!/usr/bin/env node
// Original ARM startup/menu/minigame frames vs actual production painters.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { HOST_NAMES, ENTRY, loadMiniExitModules, createMiniExitDomFactory, createMiniExitHost } from './rop1-mini-exit-fast-audit.mjs';
import { runAuditPool } from './rop1-recheck-batch.mjs';
import { createSoftwareCanvas, runCpuJob, NATIVE_BOOT, nativeFrameBytes, compare565, sha, saveNativeFrame, canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
export function uiCommands(kind) {
  if (Number.isInteger(kind)) {
    const commands = ROOM_BOOT.map(call => ({ call }));
    commands.push({ call: 'onMsgLoadMap', args: [ENTRY[kind].map] }, { call: 'MiniGame_LoadMiniGame', args: [kind] }, { call: 'MiniGame_LoadRes' },
      { call: 'MiniGame_SetElementFunc' }, { call: 'MiniGame_Render' }, { frame: `mini-${kind}-intro` },
      { call: 'MiniGame_KeyPressed', args: [53] });
    for (let f = 0; f < 6; f++) {
      commands.push({ clock_ms: 100050 + f * 50 }, { call: 'MiniGame_Process' }, { call: 'MiniGame_Render' }, { frame: `mini-${kind}-play-${f}` });
      if (f === 0) commands.push({ call: 'MiniGame_KeyReleased', args: [53] });
    }
    return commands;
  }
  assert.equal(kind, 'menus');
  const commands = [...NATIVE_BOOT, 'loadCommon', 'HandsOnFrame_Initialize', 'HandsOnFrame_SetElementFunc', 'HandsOnFrame_Render'].map(call => ({ call }));
  commands.push({ frame: 'splash' });
  commands.push(...['LoadFrame_loadtitleBack', 'MenuFrame_Initialize', 'NewGameSub_LoadInit', 'MenuFrame_SetElementFunc'].map(call => ({ call })));
  for (let row = 0; row < 5; row++) {
    for (let frame = 0; frame < 14; frame++) commands.push({ call: 'MenuFrame_Render' }, { frame: `main-${row}-${frame}` });
    commands.push({ call: 'MenuFrame_KeyPressed', args: [56] });
  }
  commands.push({ call: 'MenuFrame_KeyPressed', args: [53] });
  for (let row = 0; row < 3; row++) {
    for (let frame = 0; frame < 14; frame++) commands.push({ call: 'NewGame_Render' }, { frame: `new-${row}-${frame}` });
    commands.push({ call: 'NewGame_KeyPressed', args: [56] });
  }
  return commands;
}
async function compareMenus(root, native, prefix) {
  const m = await loadMiniExitModules(root), env = createSoftwareCanvas(root);
  try {
    const [paint, ui, splash] = await Promise.all(['src/packs/rop1/presentation/render/native-title-menu.js', 'src/packs/rop1/presentation/ui/native-title-menu.js', 'src/packs/rop1/presentation/render/native-startup-splash.js'].map(p => import(pathToFileURL(resolve(root, p)).href)));
    const canvas = env.createCanvas(240, 400), renderer = new m.renderer.Renderer(canvas); renderer.setFont(m.bitmapFont);
    const group = async name => Promise.all(m.assets.groupChildren(m.manifest, name).map(i => renderer.loadImage(i.src, i.format)));
    const single = m.assets.singleImage(m.manifest, 'i/RTBP'), assets = { background: await renderer.loadImage(single.src, single.format) };
    for (const [key, name] of Object.entries({ rmm: 's/RMM', rmno: 's/RMNO', rmmt: 'p/RMMT', rmgm: 'p/RMGM', rmkw: 'p/RMKW', rpt1: 'c/RPT1' })) assets[key] = await group(name);
    const sprites = { rcm: m.sprites.get('s/RCM'), rcno: m.sprites.get('s/RCNO') };
    const owner = ui.createNativeTitleMenu({ createdAt: 0, now: () => 100000 });
    const hands = await group('p/RMH'), rows = []; let previousRow;
    owner.pressKey('ok'); assert.equal(owner.state.view, 'main');
    for (const frame of native.observations.filter(r => r.frame)) {
      const label = frame.frame;
      if (label === 'splash') splash.paintStartupSplashFrame(renderer.ctx, hands[4], hands[5]);
      else {
        const [, view, rowString, n] = /^(main|new)-(\d+)-(\d+)$/.exec(label), row = Number(rowString);
        if (view === 'new' && owner.state.view === 'main') { owner.pressKey('down'); owner.pressKey('ok'); previousRow = undefined; }
        if (previousRow !== undefined && row !== previousRow) owner.pressKey('down');
        assert.equal(owner.state.view, view); assert.equal(view === 'main' ? owner.state.mainSelected : owner.state.newSelected, row);
        const plan = (view === 'main' ? paint.mainMenuPlan : paint.newGamePlan)(owner.state, sprites);
        paint.paintMenuPlan(renderer, assets, plan); owner.commitPaint(plan); previousRow = row; void n;
      }
      const row = { label, ...compare565(nativeFrameBytes(frame), renderer.ctx.getImageData(0, 0, 240, 400).data) }; rows.push(row);
      if (prefix && (label === 'splash' || label.endsWith('-0'))) {
        saveNativeFrame(env.api, frame, `${prefix}-${label}-native.png`); writeFileSync(`${prefix}-${label}-web.png`, canvas.toBuffer('image/png'), { flag: 'wx' });
      }
    }
    return rows;
  } finally { env.restore(); }
}
// Preserve the existing event/capture fixture, replacing only its no-op canvas
// with the real CPU Canvas2D implementation. No browser or CSS layout engine.
export function createRasterMiniEnvironment(root) {
  const env = createMiniExitDomFactory(root)(), raster = createSoftwareCanvas(root), canvases = [];
  env.dom.document.createElement = tag => {
    if (tag !== 'canvas') return new env.support.El(tag);
    const c = raster.createCanvas(300, 150), e = new env.support.El(tag);
    Object.assign(c, e);
    for (const name of Object.getOwnPropertyNames(env.support.El.prototype)) {
      if (name === 'constructor') continue;
      const d = Object.getOwnPropertyDescriptor(env.support.El.prototype, name);
      if (typeof d.value === 'function') c[name] = d.value;
      else Object.defineProperty(c, name, d);
    }
    c.getBoundingClientRect = () => ({ left: 0, top: 0, width: c.width, height: c.height });
    canvases.push(c); return c;
  };
  globalThis.document = env.dom.document;
  return { ...env, raster, canvases, restore() { raster.restore(); env.restore(); } };
}
async function compareMini(root, native, id, prefix) {
  const m = await loadMiniExitModules(root), host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const env = createRasterMiniEnvironment(root); let h;
  try {
    h = createMiniExitHost(host, m, env, id, { beforeMount(c) {
      c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
    } });
    // Real decode promises must finish; this turn flush is not a fake success.
    await env.raster.settle();
    assert.equal(h.walk(e => /불러오지 못|그림 일부가 없어|그림을 찾을 수 없|크기가 다릅니다/.test(e.textContent ?? '')).length, 0);
    const frames = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400); assert.equal(frames.length, 1);
    const canvas = frames[0], ctx = canvas.getContext('2d'), rows = [];
    const control = env.raster.createCanvas(240, 400), controlCtx = control.getContext('2d');
    const loader = new m.renderer.Renderer(control);
    const hudUi = await Promise.all(m.assets.groupChildren(m.manifest, 'p/_IMG_G_UI').map(i => loader.loadImage(i.src, i.format)));
    for (const frame of native.observations.filter(r => r.frame)) {
      if (frame.frame.endsWith('play-0')) h.click('확인');
      if (frame.frame.includes('-play-')) h.advance(50);
      const snap = h.mounted.session.snapshot();
      const expected = nativeFrameBytes(frame), row = { label: frame.frame, popup: snap.popup, state: snap, ...compare565(expected, ctx.getImageData(0, 0, 240, 400).data) };
      controlCtx.drawImage(canvas, 0, 0); m.miniView.paintOuterBands(controlCtx, hudUi);
      row.outer_art_control = { scope: 'Counterfactual post-paint outer-band call only, mounted production frame/state unchanged', ...compare565(expected, controlCtx.getImageData(0, 0, 240, 400).data) };
      rows.push(row);
      if (prefix && (frame.frame.endsWith('intro') || frame.frame.endsWith('play-0'))) {
        saveNativeFrame(env.raster.api, frame, `${prefix}-${frame.frame}-native.png`);
        writeFileSync(`${prefix}-${frame.frame}-web.png`, canvas.toBuffer('image/png'), { flag: 'wx' });
      }
    }
    return rows;
  } finally { try { h?.close(); } finally { env.restore(); } }
}
async function main() {
  let root = process.cwd(), output, kinds = ['menus', 0, 1, 2, 3, 4, 5, 6]; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; assert.ok(['--root', '--output', '--kinds'].includes(flag) && !flags.has(flag) && args[i + 1]); flags.add(flag);
    const value = args[++i]; if (flag === '--root') root = resolve(value); else if (flag === '--output') output = resolve(value); else kinds = value.split(',').map(x => x === 'menus' ? x : Number(x));
  }
  assert.ok(output && !existsSync(output) && kinds.length && new Set(kinds).size === kinds.length && kinds.every(k => k === 'menus' || Number.isInteger(k) && k >= 0 && k <= 6));
  const dir = `${output}.d`; assert.ok(!existsSync(dir)); mkdirSync(dir);
  const before = fingerprint(root), started = performance.now();
  const jobs = await runAuditPool(kinds, 3, async kind => {
    const output = resolve(dir, `native-${kind}.json`), native = await runCpuJob(root, uiCommands(kind), output);
    console.log(JSON.stringify({ finished_native: kind })); return { output, native };
  });
  const failures = jobs.filter(j => j.error).map(j => ({ kind: j.job, error: j.error })), rows = [];
  for (const j of jobs.filter(j => j.value)) {
    try { rows.push(...await (j.job === 'menus' ? compareMenus(root, j.value.native, resolve(dir, 'ui')) : compareMini(root, j.value.native, j.job, resolve(dir, 'ui')))); }
    catch (error) { failures.push({ kind: j.job, error: error.stack }); }
  }
  const after = fingerprint(root), summary = { planned_owners: kinds, frames: rows.length, equal_frames: rows.filter(r => r.different_pixels === 0).length,
    differing_pixels: rows.reduce((n, r) => n + r.different_pixels, 0) };
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-startup-menu-minigame-canvas', full_pack_parity: 'NOT_PROVEN',
    status: failures.length || before.fingerprint !== after.fingerprint ? 'INCOMPLETE' : summary.differing_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    source_before: before, source_after: after, rows, summary, failures,
    software_canvas_runtime: canvasRuntimeEvidence(),
    native_artifacts: jobs.filter(j => j.value).map(j => ({ kind: j.job, path: j.value.output, sha256: sha(readFileSync(j.value.output)) })),
    not_checked: ['Native startup/main/new loops and seven minigame intro/idle frames; not every success/failure/hold state',
      'Real mounted web minigame with supplied DOM events, 50ms clock and software Skia, not CSS layout or physical input',
      'Native mini loader calls supplied directly; web mini entry uses documented supplied prior bits/items from separate host audit',
      'Canvas system fonts remain backend dependent and are not treated as original bitmap-font parity'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary, failures, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : result.status === 'DIFFERENCES_FOUND' ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
