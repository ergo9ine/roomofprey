#!/usr/bin/env node
// Original ARM normal map entry + process/render versus the actual web VM and
// software Canvas. Directly supplied map entries are not a fresh-game route.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { runAuditPool } from './rop1-recheck-batch.mjs';
import { entryCommands, makeSoftwareRoom } from './rop1-scene-cpu-audit.mjs';
import { compare565, nativeFrameBytes, runCpuJob, saveNativeFrame, verifyCpuRuntime } from './rop1-cpu-render-harness.mjs';
import { extractHostFunctions } from './rop1-audio-fast-audit.mjs';
import { verifyNativeCommands, compareExpanded565 } from './rop1-mini-action-pixel-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));

export function entryFrameLabel(label) {
  const match = /^entry-(\d+)-(\d+)$/.exec(label ?? '');
  assert.ok(match, `Unexpected native frame label: ${label}`);
  return { map: Number(match[1]), frame: Number(match[2]) };
}

const CURSOR_GETTERS = ['getCursorX', 'getCursorY', 'getCursorShow', 'Cursor_getCursorType', 'getCursorMotion'];
export function entryCursorCommands(ids, frameCount = 12) {
  return entryCommands(ids, frameCount).flatMap(command => command.frame
    ? [...CURSOR_GETTERS.map(call => ({ call })), command] : [command]);
}

export function verifyEntryNative(root, native, ids, frameCount) {
  verifyNativeCommands(native, entryCursorCommands(ids, frameCount));
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  verifyCpuRuntime(native);
}

export function nativeCursorFrames(native) {
  const states = new Map(), pending = new Map();
  for (const row of native.observations) {
    if (CURSOR_GETTERS.includes(row.call)) pending.set(row.call, row.r0);
    if (row.frame) {
      assert.equal(pending.size, CURSOR_GETTERS.length, `Cursor getters missing at ${row.frame}`);
      states.set(row.frame, { x: pending.get('getCursorX') | 0, y: pending.get('getCursorY') | 0,
        visible: pending.get('getCursorShow') !== 0, type: pending.get('Cursor_getCursorType'), motion: pending.get('getCursorMotion') });
      pending.clear();
    }
  }
  return states;
}

export async function compareEntryGroup(root, native, ids, frameCount, imageDir, shotIds, shotFrames = new Set([0, frameCount - 1]), effectShift = null) {
  assert.equal(native.status, 'CALLS_RETURNED');
  if (effectShift != null) {
    assert.ok(Number.isInteger(effectShift.dx) && Number.isInteger(effectShift.dy) && Number.isInteger(effectShift.whenId));
  }
  const frames = native.observations.filter(row => row.frame);
  assert.equal(frames.length, ids.length * frameCount, 'Original frame count');
  const cursorStates = nativeCursorFrames(native);
  const host = await makeSoftwareRoom(root), rows = [], images = [];
  let shiftedOnce = false;
  try {
    // Both controlled boot fixtures start with a black logical framebuffer.
    // Canvas defaults to transparent black whereas the native RGB565 surface
    // has no alpha. Initialize ONCE, not per map; later no-paint frames must
    // keep the prior web pixels. This is not a fresh-game/title paint claim.
    const bootContext = host.canvas.getContext('2d');
    bootContext.fillStyle = '#000';
    bootContext.fillRect(0, 0, 240, 400);
    // The shared pre-C0 host never needed the room-title floor badge.
    // Restore the production function and its real imported dependency for
    // active C0 frames; a stub here would hide differences in maps 0..33.
    const appSource = readFileSync(resolve(root, 'src/app.js'), 'utf8');
    const minimap = await import(pathToFileURL(resolve(root, 'src/game/minimap.js')).href);
    host.c.minimapAddress = minimap.minimapAddress;
    vm.runInContext(extractHostFunctions(appSource, ['roomFloorForMap', 'mapTitleText', 'tickDialogueReveal']).source, host.c);
    // The shared scene harness normally stops before C0. Restore the real VM
    // methods for this separate normal-entry audit; do not change game files.
    assert.ok(Object.hasOwn(host.session, 'evaluateAndQueue') && Object.hasOwn(host.session, 'pump'));
    delete host.session.evaluateAndQueue;
    delete host.session.pump;
    // Run the actual app owner instead of copying its frame/counter rules.
    // The adapter owns only software paint completion and post-paint receipts;
    // DOM/audio/real scheduling still remain outside this pixel domain.
    host.c.playEffectSound = () => {};
    let painting = null, sceneAtPaint = null, paintedEffect = null;
    host.c.renderGame = () => {
      if (host.c.lastSnap?.skipping || host.c.lastSnap?.wait === 'loader') return;
      const live = host.c.lastSnap?.effectSprite ?? null;
      paintedEffect = live ? {
        id: live.id,
        imageBankId: Object.hasOwn(live, 'imageBankId') ? live.imageBankId : null,
      } : null;
      sceneAtPaint = host.c.buildSceneState(host.c.lastSnap);
      painting = host.renderer.render(sceneAtPaint);
    };
    let currentMap = null, expectedIndex = 0;
    for (const frame of frames) {
      const label = entryFrameLabel(frame.frame);
      assert.equal(label.map, ids[Math.floor(expectedIndex / frameCount)], 'Original map order');
      assert.equal(label.frame, expectedIndex % frameCount, 'Original frame order');
      expectedIndex++;
      if (label.map !== currentMap) {
        host.session.enterMap(label.map);
        host.c.processEffects(host.session.drainEffects(), 1);
        host.c.placedSprites.reset();
        host.c.pageIndex = 0;
        host.c.revealShown = 0;
        host.c.lastDialogueKey = null;
        host.c.gameFrame = 0;
        host.c.portraits.reset();
        host.c.lastSnap = host.session.snapshot();
        host.c.lastMapId = label.map;
        currentMap = label.map;
      }
      painting = null;
      sceneAtPaint = null;
      paintedEffect = null;
      host.c.gameStep(1);
      if (painting) assert.equal((await painting).status, 'painted');
      const snapshot = host.session.snapshot();
      const heldFrame = painting === null;
      const scene = sceneAtPaint;
      const actualImage = host.canvas.getContext('2d').getImageData(0, 0, 240, 400);
      const pixels = actualImage.data;
      const comparison = compare565(nativeFrameBytes(frame), pixels);
      const nativeCursor = cursorStates.get(frame.frame);
      const row = { supplied_map: label.map, frame: label.frame, web_map: snapshot.mapId, web_wait: snapshot.wait,
        web_error: snapshot.error, web_frame_held: heldFrame, web_mainframe: host.c.gameFrame,
        painted_effect: paintedEffect,
        effect_sprite_id: snapshot.effectSprite?.id ?? null,
        effect_image_bank: snapshot.effectSprite?.imageBankId ?? null,
        native_cursor: nativeCursor, web_cursor: snapshot.cursor, ...comparison,
        exported_rgba_control: compareExpanded565(nativeFrameBytes(frame), pixels) };
      rows.push(row);
      if (shotIds.has(label.map) && shotFrames.has(label.frame)) {
        const stem = `entry-${label.map}-${label.frame}`;
        const originalPath = resolve(imageDir, `${stem}-native.png`), webPath = resolve(imageDir, `${stem}-web.png`);
        saveNativeFrame(host.env.api, frame, originalPath);
        writeFileSync(webPath, host.canvas.toBuffer('image/png'), { flag: 'wx' });
        images.push({ supplied_map: label.map, frame: label.frame,
          original_path: originalPath, original_sha256: sha(readFileSync(originalPath)),
          web_path: webPath, web_sha256: sha(readFileSync(webPath)) });
      }
      // Same VM snapshot, reveal count, game frame and sprite bank. Change only
      // the cursor fields read from the original CPU; no pixel masking and no
      // animation acknowledgement until BOTH paints have finished.
      const aligned = { ...snapshot, cursor: { ...snapshot.cursor, x: nativeCursor.x, y: nativeCursor.y,
        visible: nativeCursor.visible, type: nativeCursor.type } };
      if (!heldFrame) {
        const controlScene = host.c.buildSceneState(aligned);
        assert.equal((await host.renderer.render(controlScene)).status, 'painted');
      }
      row.cursor_aligned = compare565(nativeFrameBytes(frame), host.canvas.getContext('2d').getImageData(0, 0, 240, 400).data);
      if (shotIds.has(label.map) && shotFrames.has(label.frame)) {
        const path = resolve(imageDir, `entry-${label.map}-${label.frame}-cursor-aligned.png`);
        writeFileSync(path, host.canvas.toBuffer('image/png'), { flag: 'wx' });
        Object.assign(images.at(-1), { cursor_aligned_path: path, cursor_aligned_sha256: sha(readFileSync(path)) });
      }
      // Approved ROP1-B12 (S03-05) negative control. One production
      // renderer.render of the same scene with the effect origin shifted.
      // The corrected native frame stays the expected image, so a displaced
      // sprite must differ. The real framebuffer is restored afterwards and
      // didRender is not called for this paint.
      if (effectShift && !shiftedOnce && paintedEffect?.id === effectShift.whenId && scene?.effectSprite) {
        const fx = scene.effectSprite;
        const shiftedScene = { ...scene, effectSprite: { ...fx, x: fx.x + effectShift.dx, y: fx.y + effectShift.dy } };
        assert.equal((await host.renderer.render(shiftedScene)).status, 'painted');
        row.displaced_control = { dx: effectShift.dx, dy: effectShift.dy,
          ...compare565(nativeFrameBytes(frame), host.canvas.getContext('2d').getImageData(0, 0, 240, 400).data) };
        shiftedOnce = true;
      }
      // Keep the actual WEB framebuffer, not the cursor-aligned control, for
      // a later no-paint event-end frame. No original pixels are injected.
      host.canvas.getContext('2d').putImageData(actualImage, 0, 0);
      if (heldFrame) continue; // No paint means no render acknowledgement.
      host.session.didRender();
      if (scene.face !== null && host.c.gameFrame % 3 === 1) host.c.portraits.step();
      for (const advance of scene.placedAdvances) host.c.placedSprites.commit(advance.resourceId, advance.rendered);
    }
    return { rows, images, canvas_runtime: host.env.runtime };
  } finally { host.env.restore(); }
}

export async function runEntryPixelAudit(root, output, { ids, frameCount = 12, shotIds = [], shotFrames = null, nativeAudit = null } = {}) {
  root = resolve(root); output = resolve(output);
  assert.ok(!existsSync(output) && !existsSync(`${output}.d`), 'Fresh output required');
  assert.ok(Number.isInteger(frameCount) && frameCount >= 1 && frameCount <= 120);
  shotFrames ??= [...new Set([0, frameCount - 1])];
  assert.ok(Array.isArray(shotFrames) && shotFrames.length > 0 && new Set(shotFrames).size === shotFrames.length
    && shotFrames.every(frame => Number.isInteger(frame) && frame >= 0 && frame < frameCount), 'Invalid screenshot frames');
  const allIds = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'))).maps.map(map => map.id).sort((a, b) => a - b);
  ids ??= allIds;
  assert.ok(ids.length && new Set(ids).size === ids.length && ids.every(id => allIds.includes(id)));
  assert.ok(new Set(shotIds).size === shotIds.length && shotIds.every(id => ids.includes(id)));
  const imageDir = `${output}.d`; mkdirSync(imageDir);
  const before = fingerprint(root), started = performance.now(), apkPath = resolve(root, 'roomofprey1_64bit_v6.apk');
  const apkBefore = sha(readFileSync(apkPath));
  const toolPaths = [fileURLToPath(import.meta.url), 'rop1-scene-cpu-audit.mjs', 'rop1-cpu-render-harness.mjs',
    'rop1-recheck-batch.mjs', 'rop1-audio-fast-audit.mjs', 'source-fingerprint.mjs'].map(path => resolve(HERE, path));
  const toolBefore = toolPaths.map(path => sha(readFileSync(path)));
  const groups = Array.from({ length: Math.ceil(ids.length / 6) }, (_, index) => ids.slice(index * 6, index * 6 + 6));
  // Native outputs are immutable when only web code changes. Optional reuse
  // requires a sealed prior run, matching APK/ELF, artifact hashes and every
  // call/argument/clock. The web side is always rerun from the current source.
  let cached = null, cachedSha = null;
  if (nativeAudit) {
    nativeAudit = resolve(nativeAudit);
    const cachedBytes = readFileSync(nativeAudit);
    cachedSha = sha(cachedBytes);
    cached = JSON.parse(cachedBytes);
    assert.ok(['DIFFERENCES_FOUND', 'CHECKED_DOMAINS_MATCH'].includes(cached.status));
    assert.equal(cached.source_before.fingerprint, cached.source_after.fingerprint);
    assert.ok(cached.tools_unchanged && cached.apk_unchanged);
    assert.equal(cached.apk_sha256, apkBefore);
    assert.deepEqual(cached.supplied_maps, ids); assert.equal(cached.frame_count_per_map, frameCount);
    assert.equal(cached.native_artifacts.length, groups.length);
  }
  const jobs = await runAuditPool(groups, 3, async (group, index) => {
    if (cached) {
      const artifact = cached.native_artifacts[index], path = artifact.path;
      const bytes = readFileSync(path);
      assert.deepEqual(artifact.maps, group); assert.equal(sha(bytes), artifact.sha256);
      const native = JSON.parse(bytes);
      verifyEntryNative(root, native, group, frameCount);
      return { group, path, native, consumed_sha256: sha(bytes) };
    }
    const path = resolve(imageDir, `native-${index}.json`);
    await runCpuJob(root, entryCursorCommands(group, frameCount), path);
    const bytes = readFileSync(path), native = JSON.parse(bytes);
    verifyEntryNative(root, native, group, frameCount);
    assert.equal(native.apk_sha256, apkBefore, 'Same original APK for every job');
    return { group, path, native, consumed_sha256: sha(bytes) };
  });
  const failures = jobs.filter(job => job.error).map(job => ({ maps: job.job, error: job.error }));
  const rows = [], images = [], nativeArtifacts = [], runtimes = [];
  for (const job of jobs.filter(job => job.value)) {
    const { group, path, native, consumed_sha256 } = job.value;
    nativeArtifacts.push({ maps: group, path, sha256: consumed_sha256, guest_sha256: native.guest_sha256 });
    try {
      const compared = await compareEntryGroup(root, native, group, frameCount, imageDir, new Set(shotIds), new Set(shotFrames));
      verifyEntryNative(root, native, group, frameCount);
      rows.push(...compared.rows); images.push(...compared.images); runtimes.push(compared.canvas_runtime);
    } catch (error) { failures.push({ maps: group, error: String(error.stack ?? error) }); }
  }
  const after = fingerprint(root), toolsUnchanged = toolBefore.every((digest, index) => digest === sha(readFileSync(toolPaths[index])));
  const apkUnchanged = apkBefore === sha(readFileSync(apkPath));
  const nativeUnchanged = nativeArtifacts.every(a => sha(readFileSync(a.path)) === a.sha256)
    && (!nativeAudit || sha(readFileSync(nativeAudit)) === cachedSha);
  const sealed = before.fingerprint === after.fingerprint && toolsUnchanged && apkUnchanged && nativeUnchanged;
  const mapsCompared = [...new Set(rows.map(row => row.supplied_map))].sort((a, b) => a - b);
  const summary = { planned_maps: ids.length, compared_maps: mapsCompared.length, planned_frames: ids.length * frameCount,
    compared_frames: rows.length, equal_frames: rows.filter(row => row.different_pixels === 0).length,
    differing_frame_pixels: rows.reduce((sum, row) => sum + row.different_pixels, 0),
    exported_rgba_equal_frames: rows.filter(row => row.exported_rgba_control.different_pixels === 0).length,
    exported_rgba_differing_pixels: rows.reduce((sum, row) => sum + row.exported_rgba_control.different_pixels, 0),
    cursor_aligned_equal_frames: rows.filter(row => row.cursor_aligned.different_pixels === 0).length,
    cursor_aligned_differing_frame_pixels: rows.reduce((sum, row) => sum + row.cursor_aligned.different_pixels, 0),
    cursor_state_different_frames: rows.filter(row => ['x', 'y', 'visible', 'type'].some(k => row.web_cursor[k] !== row.native_cursor[k])).length,
    frames_with_web_error: rows.filter(row => row.web_error !== null).length };
  const complete = sealed && failures.length === 0 && rows.length === ids.length * frameCount && mapsCompared.length === ids.length;
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-normal-entry-vs-web-rgb565-pixels',
    status: !complete ? 'INCOMPLETE' : summary.equal_frames === summary.compared_frames ? 'CHECKED_DOMAINS_MATCH' : 'DIFFERENCES_FOUND',
    full_pack_parity: 'NOT_PROVEN', primary_pixel_domain: 'RGB565 framebuffer; separate PNG-export RGBA control is not an Android display oracle',
    source_before: before, source_after: after, tools_unchanged: toolsUnchanged,
    apk_unchanged: apkUnchanged, apk_sha256: apkBefore, frame_count_per_map: frameCount,
    native_unchanged: nativeUnchanged, reused_native_audit: nativeAudit ? { path: nativeAudit, sha256: cachedSha } : null,
    supplied_maps: ids, shot_maps: shotIds, shot_frames: shotFrames, native_artifacts: nativeArtifacts, canvas_runtime: runtimes[0] ?? null,
    summary, failures, rows, images,
    not_checked: ['Each group directly supplies map IDs after original/web boot; this is not a new-game route or all prior inventory/switch states',
      'Each controlled boot starts on an opaque black software surface corresponding to the zeroed RGB565 buffer; subsequent map entries never clear it. This is a fixture precondition, not production title-to-game coverage',
      'Original onMsgLoadMap/onMsgMapLoaded and web GameSession.enterMap then one process/tick per frame are paired; original 55ms clock and web tick cadence are not a physical timing equivalence proof',
      'Actual app gameStep/processEffects/VM/reveal/scene and software painter execute; renderGame asynchronous ownership/DOM/audio/timers are adapters, not full product-frame parity',
      'Minigame handoff, route input, menu overlay and real asynchronous render cancellation are not exercised by these supplied entries',
      'Skia Canvas RGB565 comparison excludes browser CSS/DOM/color management, Android compositor and physical display',
      `${frameCount} frames per map do not exhaust later animation, dialogue, mini-game, victory, failure or saved-profile states`],
    duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  return result;
}

async function main() {
  let root = process.cwd(), output, ids, shots = [], shotFrames = null, frameCount = 12, nativeAudit = null;
  const seen = new Set(), args = process.argv.slice(2);
  for (let index = 0; index < args.length; index++) {
    const key = args[index];
    assert.ok(['--root', '--output', '--ids', '--shots', '--shot-frames', '--frames', '--native-audit'].includes(key) && !seen.has(key) && args[index + 1]);
    seen.add(key); const value = args[++index];
    if (key === '--root') root = value;
    else if (key === '--output') output = value;
    else if (key === '--ids') ids = value.split(',').map(Number);
    else if (key === '--shots') shots = value.split(',').map(Number);
    else if (key === '--shot-frames') shotFrames = value.split(',').map(Number);
    else if (key === '--native-audit') nativeAudit = value;
    else frameCount = Number(value);
  }
  assert.ok(output, '--output NEW_FILE required');
  const result = await runEntryPixelAudit(root, output, { ids, shotIds: shots, shotFrames, frameCount, nativeAudit });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary,
    failures: result.failures, duration_ms: result.duration_ms }, null, 2));
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : result.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(error => { console.error(error.stack); process.exitCode = 2; });
