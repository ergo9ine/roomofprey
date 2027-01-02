#!/usr/bin/env node
// Exhaust the original room records at a deliberately pre-C0 render boundary.
// This is NOT a fabricated normal-play reachability claim.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRop1AuditContext, extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadDialogueChoiceModules } from './rop1-dialogue-choice-fast-audit.mjs';
import { readCursorCorpus } from './rop1-cursor-fast-audit.mjs';
import { runAuditPool } from './rop1-recheck-batch.mjs';
import { createSoftwareCanvas, runCpuJob, NATIVE_BOOT, nativeFrameBytes, compare565, sha, saveNativeFrame } from './rop1-cpu-render-harness.mjs';

const ROOM_HOST_NAMES = Object.freeze([...HOST_NAMES, 'mapSpriteDraws', 'placedDrawsForScene', 'normalizePlacedFrame', 'cursorForSnapshot',
  // Pack1 room input is owned by the room's NativeCursorInput contact and the
  // scheduled Process; these real owners execute, never a stub.
  'currentNativeCursorOwner', 'consumeNativeWorldPoint', 'processNativeCursorInput', 'syncNativeCursorMovementMode',
  'nativeCursorPaintReceipt', 'releaseNativeRoomKey']);

const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
export const ROOM_BOOT = [...NATIVE_BOOT, 'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch'];
export function roomCommands(ids, frameCount = 3) {
  const commands = ROOM_BOOT.map(call => ({ call }));
  for (const id of ids) {
    commands.push({ call: 'onMsgLoadMap', args: [id] }, { call: 'GameFrame_SetElementFunc' });
    for (let frame = 0; frame < frameCount; frame++) commands.push({ call: 'GameFrame_Render' }, { frame: `room-${id}-${frame}` });
  }
  return commands;
}
export function entryCommands(ids, frameCount = 12) {
  const commands = [...ROOM_BOOT, 'createItem'].map(call => ({ call }));
  commands.push({ watch: 'EventMgr_onFunctions' });
  let elapsed = 0;
  for (const id of ids) {
    commands.push({ call: 'onMsgLoadMap', args: [id] }, { call: 'onMsgMapLoaded' });
    for (let frame = 0; frame < frameCount; frame++) commands.push({ clock_ms: 100000 + (elapsed += 55) },
      { call: 'MainFrame_Process' }, { call: 'MainFrame_Render' }, { frame: `entry-${id}-${frame}` });
  }
  return commands;
}
/**
 * Load the room fixture modules without the retired product singleton source.
 * @param {string} root
 * @returns {Promise<any>}
 */
async function loadSoftwareRoomModules(root) {
  const m = await loadDialogueChoiceModules(root);
  for (const [key, path] of Object.entries({
    renderer: 'tests/helpers/legacy-canvas2d-renderer.js',
    cursor: 'src/packs/rop1/presentation/render/native-cursor.js',
    catalog: 'src/resources/catalogs.js',
  })) {
    m[key] = await import(pathToFileURL(resolve(root, path)).href);
  }
  m.spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
  // Match the app constructor and checkpoint-load dependency. Its absence
  // silently disables same-profile row clearing.
  m.originalContext = {
    ...readCursorCorpus(root).context,
    characterData: {
      profileOfRow: (rowId) => m.catalog.getCharacterProfile(m.catalogs, rowId),
      profileName: (id) => m.catalog.getProfileName(m.catalogs, id),
    },
  };
  return m;
}

export async function makeSoftwareRoom(root) {
  const m = await loadSoftwareRoomModules(root);
  const hud = await import(pathToFileURL(resolve(root, 'src/platform/classic/native-hud.js')).href);
  const { createPack1NativeRandom } = await import(pathToFileURL(resolve(root, 'src/packs/rop1/domain/native-random.js')).href);
  const session = new m.core.GameSession({ ...m.originalContext, clearCount: 0, nativeRandom: createPack1NativeRandom() });
  const deferred = [];
  // Stop before C0, matching onMsgLoadMap BEFORE GameFrame_Process. No authored
  // resource bytes or game methods on disk are changed. Report this seam.
  session.evaluateAndQueue = (_map, _chunk, id) => { deferred.push({ map: session.mapId, chunk: id }); return []; };
  session.pump = () => {};
  const env = createSoftwareCanvas(root), canvas = env.createCanvas(240, 400), renderer = new m.renderer.Renderer(canvas);
  renderer.setFont(m.bitmapFont);
  const c = createRop1AuditContext({
    session, screen: 'game', request: 1, paused: false, halt: null,
    gate: { issue: () => 1, isCurrent: (token) => token === 1 },
    // Real modular audio/room lanes execute; only browser media I/O is doubled
    // so no Audio object, DOM or audible output is required.
    ports: {
      createPlayer(src) {
        return {
          src, currentTime: 0,
          play() {}, pause() {}, load() {},
          removeAttribute(name) { if (name === 'src') this.src = ''; },
        };
      },
    },
    renderer, canvas, dom: { canvas },
    // Display/time/gesture I/O and asynchronous frame loading stay inert.
    queueNativeFrameLoad: () => null,
    notify: () => {}, pauseWithBoundary: (error) => { throw error; },
    bgmEnabled: true, muted: false, playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null,
    lastSnap: null, lastMapId: null, gameFrame: 0, pageIndex: 0, revealShown: 0,
    lastDialogueKey: null, lastPlacedMapId: null,
    maps: session.mapsById, imageDimensions: Object.fromEntries(session.imageDims),
    manifest: m.manifest, sprites: m.sprites, catalogs: m.catalogs, bitmapFont: m.bitmapFont,
    iconItems: m.assets.groupChildren(m.manifest, 'c/RPT1').map((i) => ({ url: i.src, format: i.format })),
    resolveSceneLayout: m.actions.resolveSceneLayout,
    ...hud,
  });
  // The real portrait/placed-sprite trackers live on the lane runtime; expose
  // the same handles the former app closure read as flat globals.
  c.portraits = c.runtime.portraits;
  c.placedSprites = c.runtime.placedSprites;
  const host = extractHostFunctions(readRop1HostSources(root), ROOM_HOST_NAMES);
  return { m, c, session, deferred, env, canvas, renderer, host_sha256: sha(host.source) };
}
export async function compareRooms(root, natives, imagePrefix = null) {
  const h = await makeSoftwareRoom(root), rows = []; let priorMap;
  try {
    for (const native of natives) for (const frame of native.observations.filter(r => r.frame)) {
      const match = /^room-(\d+)-(\d+)$/.exec(frame.frame); assert.ok(match);
      const mapId = Number(match[1]), n = Number(match[2]);
      if (mapId !== priorMap) { h.session.enterMap(mapId); h.c.placedSprites.reset(); priorMap = mapId; }
      h.c.gameFrame = n;
      const snap = h.session.snapshot(), scene = h.c.buildSceneState(snap);
      assert.equal((await h.renderer.render(scene)).status, 'painted');
      for (const advance of scene.placedAdvances) h.c.placedSprites.commit(advance.resourceId, advance.rendered);
      const pixels = h.canvas.getContext('2d').getImageData(0, 0, 240, 400).data;
      rows.push({ map: mapId, frame: n, snapshot: { camera: snap.camera, cursor: snap.cursor, wait: snap.wait },
        scene_geometry: { mapW: scene.map.mapW, mapH: scene.map.mapH, sprites: scene.map.sprites.length },
        ...compare565(nativeFrameBytes(frame), pixels) });
      if (imagePrefix && n === 0) {
        saveNativeFrame(h.env.api, frame, `${imagePrefix}-native-${mapId}.png`);
        writeFileSync(`${imagePrefix}-web-${mapId}.png`, h.canvas.toBuffer('image/png'), { flag: 'wx' });
      }
    }
    return { rows, deferred_C0: h.deferred, host_sha256: h.host_sha256, software_canvas_runtime: h.env.runtime, software_canvas_package_sha256: h.env.package_sha256,
      summary: { maps: new Set(rows.map(r => r.map)).size, frames: rows.length,
        equal_frames: rows.filter(r => r.different_pixels === 0).length, differing_pixels: rows.reduce((n, r) => n + r.different_pixels, 0) } };
  } finally { h.env.restore(); }
}
async function main() {
  let root = process.cwd(), output, ids, nativeInput, images = false, entry = false;
  const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; assert.ok(!flags.has(flag)); flags.add(flag);
    if (flag === '--images') { images = true; continue; }
    if (flag === '--entry') { entry = true; continue; }
    assert.ok(['--root', '--output', '--ids', '--native-input'].includes(flag) && args[i + 1]);
    const value = args[++i]; if (flag === '--root') root = resolve(value); else if (flag === '--output') output = resolve(value);
    else if (flag === '--native-input') nativeInput = resolve(value); else ids = value.split(',').map(Number);
  }
  assert.ok(output && !existsSync(output)); const outDir = `${output}.d`; assert.ok(!existsSync(outDir)); mkdirSync(outDir);
  const before = fingerprint(root), started = performance.now();
  const allIds = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'))).maps.map(m => m.id).sort((a, b) => a - b);
  ids ??= allIds; assert.ok(ids.length && new Set(ids).size === ids.length && ids.every(id => allIds.includes(id)));
  let jobs;
  if (nativeInput) jobs = [{ value: { output: nativeInput, native: JSON.parse(readFileSync(nativeInput)) } }];
  else {
    const groups = Array.from({ length: Math.ceil(ids.length / 6) }, (_, i) => ids.slice(i * 6, i * 6 + 6));
    jobs = await runAuditPool(groups, 3, async (group, index) => {
      const path = resolve(outDir, `native-${index}.json`), native = await runCpuJob(root, entry ? entryCommands(group) : roomCommands(group), path);
      console.log(JSON.stringify({ finished_maps: group, frames: native.observations.filter(r => r.frame).length }));
      return { output: path, native };
    });
  }
  const failures = jobs.filter(j => j.error).map(j => ({ maps: j.job, error: j.error }));
  const natives = jobs.filter(j => j.value).map(j => j.value.native);
  const entryFrames = natives.flatMap(n => n.observations.filter(r => r.frame));
  const comparison = entry ? { summary: { maps: new Set(entryFrames.map(f => /^entry-(\d+)-/.exec(f.frame)[1])).size,
    frames: entryFrames.length, different_pixels: null },
    original_calls: natives.flatMap(n => n.observed_calls), frame_sha256: Object.fromEntries(entryFrames.map(f => [f.frame, f.sha256])) }
    : await compareRooms(root, natives, images ? resolve(outDir, 'room') : null);
  const after = fingerprint(root);
  const result = { schema_version: 1, pack: 1, audit_kind: entry ? 'original-arm-c0-all-room-entry-smoke' : 'original-arm-pre-c0-room-corpus-render', full_pack_parity: 'NOT_PROVEN',
    status: failures.length || comparison.summary.maps !== ids.length || nativeInput || before.fingerprint !== after.fingerprint ? 'INCOMPLETE' : entry ? 'NATIVE_ENTRY_DOMAIN_EXECUTED' : comparison.summary.differing_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    entry_smoke_only: entry,
    source_before: before, source_after: after, imported_development_evidence: nativeInput ?? null, failures, ...comparison,
    native_artifacts: jobs.filter(j => j.value).map(j => ({ path: j.value.output, sha256: sha(readFileSync(j.value.output)) })),
    not_checked: [entry ? 'Original onMsgMapLoaded C0 and active-owner process/render12frames per room; supplied loader order/prior state, not a fresh-game route or web comparison'
      : 'All authored room records at pre-C0: supplied room loader calls, not normal route entry or exhaustive dynamic room states',
      entry ? 'Active original process/render owner executes; this entry smoke does not compare web pixels' : 'GameFrame_Render executes original ARM; production web scene-builder and renderer execute on software Canvas2D',
      'Native game/renderer instructions are unchanged; original resource loaders run below the explicit resource adapter',
      entry ? 'Normal native loader finalization calls onMsgMapLoaded (0x3c004); calling only GameFrame_Process does not dispatch C0'
        : 'Web C0 evaluation/pump deliberately deferred; no native GameFrame_Process called before these baseline frames',
      'RGB565 CPU buffer vs software Skia only; Android compositor, browser color management and physical output are separate'],
    duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, failures, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : result.status === 'DIFFERENCES_FOUND' ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
