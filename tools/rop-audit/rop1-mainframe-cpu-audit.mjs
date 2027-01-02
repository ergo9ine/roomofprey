#!/usr/bin/env node
// Counter-owner seam only. No rendered original route is claimed here.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, verifyCpuRuntime, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { HOST_NAMES } from './rop1-dialogue-choice-fast-audit.mjs';
import { createRop1AuditContext, extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';

const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));

export function mainframeCommands() {
  const commands = [...ROOM_BOOT.map(call => ({ call })),
    { call: 'onMsgLoadMap', args: [8] }, { call: 'GameFrame_SetElementFunc' }];
  for (let tick = 1; tick <= 1004; tick++) {
    commands.push({ call: 'MainFrame_Process' });
    if (tick >= 999) commands.push({ read: { symbol: 'mainFrame', size: 4 } });
  }
  return commands;
}

/**
 * One quiet room fixture: the counter advances on a plain Process tick.
 * @returns {any}
 */
function mainframeMap() {
  return {
    id: 0, musicId: 0, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
    functions: { chunks: [] }, strings: { entries: [] },
  };
}

/**
 * Run one tick loop on a live modular host context.
 * @param {any} c
 * @returns {number[]}
 */
function mainframeCounters(c) {
  const counters = [];
  for (let tick = 1; tick <= 1004; tick++) {
    c.gameStep(1);
    if (tick >= 999) counters.push(c.gameFrame);
  }
  return counters;
}

/**
 * Isolated negative-control box: execute only the mutated counter extract
 * against a one-field screen shim, never the product singleton or a live host.
 * @param {string} source
 * @returns {number[]}
 */
function runMainframeCounterControl(source) {
  const screen = { gameFrame: 0 };
  const advance = vm.runInNewContext(`${source}\nadvanceMainFrameCounter`, {
    screenBucket: () => screen,
    MAIN_FRAME_WRAP: 1000,
  });
  const counters = [];
  for (let tick = 1; tick <= 1004; tick++) {
    advance({});
    if (tick >= 999) counters.push(screen.gameFrame);
  }
  return counters;
}

export async function compareMainframe(root, native) {
  verifyNativeCommands(native, mainframeCommands()); verifyCpuRuntime(native);
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const expected = native.observations.filter(r => r.read?.symbol === 'mainFrame')
    .map(r => Buffer.from(r.hex, 'hex').readUInt32LE());
  assert.deepEqual(expected, [999, 1000, 1001, 0, 1, 2]);
  const sources = readRop1HostSources(root);
  // Hashes/pinning only: the live host below is the real modular lane stack.
  const host = extractHostFunctions(sources, HOST_NAMES);
  const core = await import(pathToFileURL(resolve(root, 'src/packs/rop1/application/vm.js')).href);
  const session = new core.GameSession({
    mapsJson: { maps: [mainframeMap()] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
  });
  const c = createRop1AuditContext({
    session, screen: 'game', request: 1, paused: false, halt: null, GAME_PACK: { id: 1, audio: null },
    gate: { issue: () => 1, isCurrent: (token) => token === 1 },
    ports: {
      createPlayer(src) {
        return {
          src, currentTime: 0,
          play() {}, pause() {}, load() {},
          removeAttribute(name) { if (name === 'src') this.src = ''; },
        };
      },
    },
    renderer: null, canvas: null, dom: { canvas: null },
    queueNativeFrameLoad: () => null, notify: () => {}, pauseWithBoundary: (error) => { throw error; },
    bgmEnabled: true, muted: false, playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null,
    lastSnap: null, lastMapId: null, gameFrame: 0, pageIndex: 0, revealShown: 0,
    lastDialogueKey: null, lastPlacedMapId: null,
  });
  session.loadMap(0);
  const actual = mainframeCounters(c);
  assert.deepEqual(actual, expected, 'Live modular host must reproduce original MainFrame wrap');
  const counter = extractHostFunctions(sources, ['advanceMainFrameCounter']);
  const needle = 'screen.gameFrame > MAIN_FRAME_WRAP';
  assert.equal(counter.source.split(needle).length, 2, 'One production room wrap guard');
  const unbounded = runMainframeCounterControl(counter.source.replace(needle, 'false'));
  assert.deepEqual(unbounded, [999, 1000, 1001, 1002, 1003, 1004]);
  assert.notDeepEqual(unbounded, expected, 'Removing the product guard must fail');
  return { native: expected, web: actual, unbounded_negative_control: unbounded, ticks: 1004,
    compared_counter_observations: expected.length, host_function_lf_sha256: host.hashes_lf,
    counter_guard: { module: 'src/packs/rop1/adapters/frame-loop.js', guard: needle, control: 'isolated-mutated-extract' } };
}

export async function runMainframeAudit(root, output, nativePath = null) {
  root = resolve(root); output = resolve(output); assert.ok(!existsSync(output), 'Fresh output required');
  const before = fingerprint(root);
  if (nativePath) { nativePath = resolve(nativePath); assert.ok(existsSync(nativePath)); }
  else { nativePath = `${output}.native.json`; await runCpuJob(root, mainframeCommands(), nativePath); }
  const bytes = readFileSync(nativePath), native = JSON.parse(bytes), nativeHash = sha(bytes);
  const result = await compareMainframe(root, native), after = fingerprint(root);
  verifyCpuRuntime(native);
  assert.equal(sha(readFileSync(nativePath)), nativeHash, 'Native artifact changed during audit');
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const report = { schema_version: 1, kind: 'pack1-mainframe-wrap-counter-seam',
    status: before.fingerprint === after.fingerprint ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE',
    source_before: before, source_after: after, native_artifact: { path: nativePath, sha256: nativeHash },
    original_apk_sha256: native.apk_sha256, ...result, full_pack_parity: 'NOT_PROVEN',
    not_checked: ['Native fixture executes process only, not MainFrame_Render or a full normal-play route',
      'Host fixture holds one textbox; cross-owner rendered pixels and physical Android/browser output remain separate'] };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }); return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), seen = new Set(); let output, native;
  for (let i = 0; i < args.length; i += 2) {
    assert.ok(['--output', '--native'].includes(args[i]) && !seen.has(args[i]) && args[i + 1]);
    seen.add(args[i]); if (args[i] === '--output') output = args[i + 1]; else native = args[i + 1];
  }
  assert.ok(output, '--output required');
  const report = await runMainframeAudit(process.cwd(), output, native);
  console.log(JSON.stringify({ output, status: report.status, counters: report.web, control: report.unbounded_negative_control }));
  if (report.status === 'INCOMPLETE') process.exitCode = 2;
}
