#!/usr/bin/env node

// Actual VM -> extracted app scene owner -> actual Renderer, without a browser.
// Canvas/image decoding and unrelated HUD/device owners are explicit doubles.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRop1AuditContext, extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { HOST_NAMES, loadDialogueChoiceModules } from './rop1-dialogue-choice-fast-audit.mjs';
import { readVmCorpus, vmFixture, executeOne, replaySkipWrites } from './rop1-vm-boundaries-fast-audit.mjs';
import { readCursorCorpus, nativeViewport } from './rop1-cursor-fast-audit.mjs';
import { stepNpcScene } from './rop1-npc-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = x => createHash('sha256').update(x).digest('hex');
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tally = () => ({ cases: 0, differences: 0, examples: [] });
function compare(t, input, expected, actual) {
  t.cases++; if (!same(expected, actual)) { t.differences++; if (t.examples.length < 6) t.examples.push({ input, expected, actual }); }
}
export const CANDIDATE_IDS = Object.freeze([
  'focus-spot-steady-centre-follows-cursor', 'sprite-draw-order-definition-vs-load-time-y-sort',
  'map-effects-and-iris-painted-under-cursor-and-badge', 'tobj-bobj-dobj-evtobj-art-unpainted',
  'default-list-cull-rule-unmodelled', 'shake-offset-applied-to-mask-centres',
  'badge-painted-under-persistent-cover', 'sprites-clipped-to-show-rect-only-in-port',
  'covered-latch-missing-at-cover-blind-out-end', 'flashlight-survives-map-load',
  'cover-blind-setter-under-skip-mutates-covered', 'shake-extra-jitter-frame',
  'steady-spot-published-on-cursor', 'effects-painted-under-cursor', 'direct-focus-camera-applied-in-handler',
]);

export function readRoomEffectContract(bytes) {
  const native = readReviewedNative(bytes), word = at => native.read(at, 4).readUInt32LE();
  const branch = (at, expected) => { const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, expected); };
  for (const pair of [[0x4d1f4, 0x4cffc], [0x4d200, 0x4d064], [0x509d8, 0x4d1b0], [0x50a20, 0x4d1b0],
    [0x50a74, 0x509d8], [0x4f7b0, 0x4fa9c], [0x4f9c4, 0x4fa14], [0x4fa0c, 0x3a21c],
    [0x4fb38, 0x30a98], [0x50270, 0x4f5bc], [0x50274, 0x4fb64], [0x4fb80, 0x4ff20],
    [0x4fb88, 0x4fe00], [0x4fb90, 0x4fd24], [0x4fbe0, 0x346d4], [0x4fc64, 0x4fb38],
    [0x50f40, 0x50d54], [0x51074, 0x50ebc], [0x396a8, 0x39510], [0x37e80, 0x50cd4],
    [0x50da8, 0x4ead4], [0x50db8, 0x4eb28], [0x3a390, 0x3a3cc], [0x526e8, 0x340fc], [0x34180, 0x5f4e0]]) branch(...pair);
  for (const [at, expected] of [[0x50928, 0xe5c2504e], [0x50948, 0xe5c2504c], [0x50ec8, 0x05c3104c],
    [0x50edc, 0x05c3204c], [0x50f48, 0xe5c32042], [0x50f4c, 0xe5c32043],
    [0x4f128, 0xe5837030], [0x4f12c, 0xe5836034]]) assert.equal(word(at), expected, `ARM word @${at.toString(16)}`);
  const spans = [
    ['list insertion and stable initial y sort', 0x4cffc, 0x280],
    ['default-list draw/cull', 0x4f930, 0x174], ['draw entry/covered', 0x4f71c, 0x9c],
    ['cursor badge effects and mask centers', 0x4fb24, 0x300], ['flash paint', 0x4ff20, 0x80],
    ['badge return', 0x5025c, 0x1c], ['load reset and list placement', 0x50920, 0x158],
    ['effect completion and shake', 0x50e94, 0xc8], ['normal/skip completion', 0x51054, 0x3c],
    ['direct focus setter', 0x4f08c, 0xe0], ['direct focus camera process', 0x50d58, 0x74],
    ['direct focus phases', 0x51090, 0x2c], ['event render tick', 0x39688, 0x4c], ['movie effect gate before processor', 0x37e74, 0x18],
    ['animation draw and counter write', 0x3a21c, 0x114], ['door art guard', 0x3a358, 0x78],
    ['door resource sentinel', 0x3a4c8, 0x14], ['normal sprite image dispatch', 0x5264c, 0xc8],
    ['platform image dispatch', 0x340fc, 0x90],
  ];
  return { native, reviewed: spans.map(([label, address, size]) => ({ label, address, size, sha256: sha(native.read(address, size)) })) };
}

// Bound header walk for the layers/doors that verifyMapRecord intentionally skips.
export function readRoomHeader(bytes, map) {
  let p = 0;
  const u8 = () => { assert.ok(p < bytes.length, 'Truncated room header'); return bytes[p++]; };
  const u16 = () => u8() | (u8() << 8);
  const vector = () => Array.from({ length: u8() }, u8);
  assert.equal(u8(), map.musicId); assert.equal(u8(), map.imageId);
  vector(); vector(); assert.deepEqual(vector(), map.imageResources);
  const objects = {};
  for (const layer of ['default', 'top', 'bottom']) {
    objects[layer] = Array.from({ length: u8() }, () => ({ offset: p, resourceIndex: u8(), x: u16(), y: u16() }));
    assert.deepEqual(objects[layer], map.objects[layer]);
  }
  const doors = Array.from({ length: u8() }, () => ({ offset: p, resourceIndex: u8(), x: u16(), y: u16(), eventId: u8() }));
  assert.deepEqual(doors, map.doors); assert.deepEqual(vector(), map.spriteResources);
  assert.equal(u8(), map.sprites.length);
  return { objects, doors };
}

export function nativeInitialOrder(items) {
  const list = [];
  for (const [index, item] of items.entries()) {
    assert.ok(Number.isInteger(item.y) && item.y >= 0 && item.y < 32768, 'Reviewed positive signed16 corpus y');
    // addFirstNode + sort scans past equal y, so ties retain load order.
    let at = 0; while (at < list.length && items[list[at]].y <= item.y) at++;
    list.splice(at, 0, index);
  }
  return list;
}
export function nativeCullDraw({ left, top, right, bottom }, { x, y, w, h }) {
  assert.ok([left, top, right, bottom, x, y, w, h].every(Number.isInteger));
  if (left >= x) return true;
  if (right < x + w && top >= y) return true;
  return bottom < y + h;
}
export function nativeCoverCompletion(opcode, packed) {
  assert.ok([41, 45].includes(opcode)); assert.ok(Number.isInteger(packed) && packed >= 0 && packed <= 255);
  return packed > 99;
}
export function nativeShakeFinish(count, call) {
  assert.ok(Number.isInteger(count) && count >= 0 && count <= 255);
  assert.ok(Number.isInteger(call) && call >= 1 && call <= count + 2);
  // tickMovie tests effOn BEFORE procCamera. Completion does NOT resume
  // the interpreter in that same call; the next movie tick observes it.
  return { offsetCleared: call >= count + 1, resume: call === count + 2 };
}

export function catalogCharacterData(m) {
  assert.ok(m.catalogs && typeof m.catalog.getCharacterProfile === 'function' && typeof m.catalog.getProfileName === 'function');
  return Object.freeze({ profileOfRow: row => m.catalog.getCharacterProfile(m.catalogs, row),
    profileName: id => m.catalog.getProfileName(m.catalogs, id) });
}
export async function loadRoomModules(root) {
  const m = await loadDialogueChoiceModules(root);
  for (const [key, path] of Object.entries({ renderer: 'tests/helpers/legacy-canvas2d-renderer.js', cursor: 'src/packs/rop1/presentation/render/native-cursor.js', catalog: 'src/resources/catalogs.js' }))
    m[key] = await import(pathToFileURL(resolve(root, path)).href);
  m.spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
  // Match the app constructor and checkpoint-load dependency. Its absence
  // silently disables same-profile row clearing, polluting earned menu forks.
  m.originalContext = { ...readCursorCorpus(root).context, characterData: catalogCharacterData(m) };
  // The catalog-backed identity wiring moved from the app shell into the
  // Pack-1 boot lane; pin the boot source, never the retired app.js.
  const wiring = readFileSync(resolve(root, 'src/packs/rop1/adapters/boot/payloads.js'), 'utf8')
    .match(/c\.state\.session\.characterData = \{\s*profileOfRow: (?:\/\*\*[^*]*\*\/\s*)?\(rowId\) => getCharacterProfile\(catalogs, rowId\),\s*profileName: (?:\/\*\*[^*]*\*\/\s*)?\(id\) => getProfileName\(catalogs, id\),\s*\};/);
  assert.ok(wiring, 'Review changed Pack-1 boot character catalog wiring before reusing this harness');
  m.catalogContext = { mode: 'app', loader_sha256: sha(readFileSync(fileURLToPath(import.meta.url))),
    catalog_module_sha256_lf: sha(readFileSync(resolve(root, 'src/resources/catalogs.js'), 'utf8').replace(/\r\n/g, '\n')),
    catalog_asset_sha256: sha(readFileSync(resolve(root, 'public/assets/catalogs.json'))),
    boot_wiring_sha256_lf: sha(wiring[0].replace(/\r\n/g, '\n')) };
  return m;
}
export const ROOM_HOST_NAMES = Object.freeze([...HOST_NAMES, 'mapSpriteDraws', 'placedDrawsForScene', 'normalizePlacedFrame', 'cursorForSnapshot',
  // Pack1 room input is queued on the room's NativeCursorInput owner and consumed by the scheduled
  // Render/Process (731b6076, 16c8763f): the real owners are extracted, never stubbed.
  'currentNativeCursorOwner', 'consumeNativeWorldPoint', 'processNativeCursorInput', 'syncNativeCursorMovementMode',
  'nativeCursorPaintReceipt', 'releaseNativeRoomKey']);
export function extractRoomHost(source = readRop1HostSources()) {
  return extractHostFunctions(source, ROOM_HOST_NAMES);
}
export function makeRoomHost(host, m, w = 640, h = 640) {
  void host; // Hash/extraction identity only; execution uses the installed modular lanes.
  const session = vmFixture(m, w, h);
  // Preserve the reviewed harness's pack-neutral scene policy. The retired app
  // host read a flat `GAME_PACK`; the modular room lane prefers the live
  // session descriptor, so both cells must agree on the neutral control pack.
  session.gamePack = { id: 0, audio: null };
  const c = createRop1AuditContext({
    gate: { issue: () => 1, isCurrent: (token) => token === 1 },
    session, request: 1, screen: 'game', paused: false, halt: null,
    GAME_PACK: { id: 0, audio: null },
    maps: session.mapsById, imageDimensions: { 0: { w, h } },
    manifest: m.manifest, sprites: m.sprites, bitmapFont: m.bitmapFont, catalogs: m.catalogs,
    iconItems: [], iconAdvances: m.scene.exactIconAdvances(m.assets.groupChildren(m.manifest, 'c/RPT1').slice(0, 9).map(i => i.width)),
    renderer: null,
  });
  c.session = session;
  c.pack = { id: 0, audio: null }; // Neutral scene policy even when a caller supplies a Pack-1 session.
  c.portraits = c.api.createPortraitTracker();
  return { ctx: c, session };
}
export function makeRecordingRenderer(m) {
  const ops = [], stack = [], context = { globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000' };
  // This harness traces owners/coordinates, not final pixels. Supply a
  // synthetic opaque surface for the real mask routine; the CPU pixel
  // audit independently verifies its output against DM_MaskShape.
  context.canvas = { width: 240, height: 400 };
  context.getImageData = (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255), width: w, height: h });
  context.putImageData = () => {};
  for (const key of ['beginPath', 'rect', 'clip', 'arc', 'fill', 'fillRect', 'strokeRect', 'translate', 'scale', 'setTransform', 'clearRect'])
    context[key] = (...args) => ops.push({ op: key, args, color: context.fillStyle, alpha: context.globalAlpha });
  context.save = () => { stack.push([context.globalAlpha, context.fillStyle]); };
  context.restore = () => { assert.ok(stack.length); [context.globalAlpha, context.fillStyle] = stack.pop(); };
  context.drawImage = (im, ...args) => ops.push({ op: 'image', url: im.url, args, alpha: context.globalAlpha });
  const r = new m.renderer.Renderer({ getContext: () => context }); r.setFont(m.bitmapFont);
  const images = new Map([...m.manifest.imageById.values()].map(im => [im.src, im]));
  r.loadImage = async url => { const im = images.get(url); assert.ok(im, `Unbound image ${url}`);
    // Native Pack-1 screen-image clipping reads the decoded source; the
    // recorder supplies an explicitly synthetic opaque readback surface.
    const source = { url, width: im.width, height: im.height };
    source.getContext = () => ({ getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) }) });
    return source; };
  const effect = r.paintMapEffect, cursor = r.paintCursor, mask = r.paintMask;
  r.paintMask = function (...args) { ops.push({ op: 'mask', args }); return mask.apply(this, args); };
  r.paintMapEffect = function (...args) { ops.push({ op: 'effect', kind: args[0].kind }); return effect.apply(this, args); };
  r.paintCursor = function (...args) { if (args[1]) ops.push({ op: 'cursor' }); return cursor.apply(this, args); };
  return { renderer: r, ops, stack };
}
async function paint(m, scene) {
  const rec = makeRecordingRenderer(m), result = await rec.renderer.render(scene);
  assert.equal(result.status, 'painted'); assert.equal(rec.stack.length, 0);
  return { ...rec, geometry: result.geometry };
}

export function replayRoomState(m, corpus) {
  const cover = tally(), activeSkip = tally(), focus = tally(), focusActualMaps = tally(), shakeEnd = tally(), shakeResume = tally();
  focusActualMaps.sites = [];
  for (const site of corpus.sites.filter(s => [41, 45].includes(s.opcode))) {
    for (const skipAfterStart of [false, true]) {
      const s = vmFixture(m); executeOne(s, site.opcode, site.operands); let ticks = 0;
      if (skipAfterStart) s.skipping = true;
      for (; s.wait === 'mapEffect' && ticks < 300; ticks++) s.tick();
      assert.ok(ticks < 300); assert.equal(s.snapshot().error, null);
      compare(skipAfterStart ? activeSkip : cover, site, nativeCoverCompletion(site.opcode, site.operands[0]), s.snapshot().covered);
    }
  }
  for (const count of [...new Set(corpus.sites.filter(s => s.opcode === 49).map(s => s.operands[0])), 0, 255].sort((a, b) => a - b)) {
    const s = vmFixture(m); executeOne(s, 49, [count]); const rows = [];
    for (let call = 1; call <= count + 2; call++) {
      s.tick(); const snap = s.snapshot();
      rows.push({ call, dx: snap.shake?.dx ?? 0, dy: snap.shake?.dy ?? 0, wait: snap.wait });
      compare(shakeResume, { count, call }, nativeShakeFinish(count, call).resume, snap.wait !== 'shake');
      if (call === count + 1) compare(shakeEnd, { count, call }, [0, 0], [snap.shake?.dx ?? 0, snap.shake?.dy ?? 0]);
    }
    if (count === 3) shakeEnd.trace_count3 = rows;
  }
  for (const site of corpus.sites.filter(s => s.opcode === 3 && s.operands[0] !== 0)) {
    const s = vmFixture(m), before = { ...s.camera }; executeOne(s, 3, site.operands);
    compare(focus, site, before, s.camera);
    const map = m.mapsJson.maps.find(map => map.id === site.map), dims = m.originalContext.imageDimensions[map.imageId];
    const view = nativeViewport(dims.w, dims.h), actual = vmFixture(m, dims.w, dims.h);
    actual.camera = { ...view.camera }; executeOne(actual, 3, site.operands);
    compare(focusActualMaps, site, view.camera, actual.camera);
    focusActualMaps.sites.push({ ...site, dims, maxscroll: view.maxscroll, initial_camera: view.camera, web_after_setter: { ...actual.camera } });
  }
  const flashlight = tally();
  for (const map of m.mapsJson.maps) {
    const s = vmFixture(m), blank = { ...map, conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] } };
    s.mapsById.set(map.id, blank);
    // Use a geometry-only cloned map: isolating load ownership from any C0 write.
    s.imageDims.set(map.imageId, { w: 640, h: 640 });
    executeOne(s, 5, [1]); s.enterMap(map.id);
    compare(flashlight, { map: map.id, entry_script: 'blank control' }, false, s.snapshot().flashlight);
  }
  return { cover, active_skip_completion: activeSkip, flashlight_load: flashlight, shake_terminal_offset: shakeEnd,
    shake_resume_tick: shakeResume, direct_focus_setter: focus, direct_focus_actual_map_geometry: focusActualMaps };
}

export async function replayRoomRendering(host, m) {
  const h = makeRoomHost(host, m), s = h.session, c = h.ctx;
  s.camera = { x: 20, y: 30 }; s.game.cursor = { x: 150, y: 140 }; s.game.useData = [0, 0, 1];
  // Pack1 cursor mode is Process-owned (NativeCursorInput contact): select item mode through the actual setter,
  // not by writing game.cursorType under a retained examine contact.
  s.nativeCursorInput = new m.actions.NativeCursorInput(s.nativeDirectionKeys); s.setCursorType(1);
  const baseline = s.snapshot();
  const focus = tally(), masks = tally(), shake = tally(), badges = tally(), layers = [], clips = [];
  const sceneFor = changes => c.buildSceneState({ ...plain(baseline), ...changes });
  for (const phase of ['spot', 'hold', 'cancel']) {
    const scene = sceneFor({ focus: { x: 21, y: 54, spotX: 150, spotY: 140, phase, counter: phase === 'hold' ? 2 : 5 } });
    const drawn = await paint(m, scene), mask = drawn.ops.find(o => o.op === 'mask'); assert.ok(mask);
    compare(focus, { phase }, [1, 76], mask.args.slice(0, 2));
  }
  for (let dx = -5; dx <= 0; dx++) for (let dy = -5; dy <= 5; dy++) {
    const scene = sceneFor({ shake: { dx, dy }, flashlight: true, focus: { x: 21, y: 54, phase: 'spot', counter: 0 } });
    const drawn = await paint(m, scene);
    compare(masks, { dx, dy }, [[1, 76], [130, 162]], drawn.ops.filter(o => o.op === 'mask').map(o => o.args.slice(0, 2)));
    const cursorImage = drawn.ops.find(o => o.op === 'image' && o.url === scene.map.cursor.image.url);
    assert.ok(cursorImage);
    // Native selected-item anchor8 is resolved by the actual anchor helper;
    // compare displacement to a zero-shake recorded baseline, not hand-copied anchor arithmetic.
    if (dx === 0 && dy === 0) shake.zero = cursorImage.args;
    clips.push(drawn.ops.find(o => o.op === 'rect')?.args);
    shake.samples ??= []; shake.samples.push({ dx, dy, xy: cursorImage.args.slice(0, 2) });
  }
  for (const row of shake.samples) compare(shake, { dx: row.dx, dy: row.dy },
    [shake.zero[0] + row.dx, shake.zero[1] + row.dy], row.xy);
  delete shake.samples;
  const layerInputs = [
    { label: 'flash', mapEffect: { kind: 'flash', counter: 2, mode: 1 } },
    { label: 'cover', mapEffect: { kind: 'coverOut', type: 5, total: 5, counter: 2, speed: 1 } },
    { label: 'blind', mapEffect: { kind: 'blind', type: 5, total: 5, counter: 2, mode: 1 } },
    { label: 'focus', focus: { x: 21, y: 54, phase: 'spot', counter: 0 } },
  ];
  for (const input of layerInputs) {
    const scene = sceneFor(input), drawn = await paint(m, scene); assert.ok(scene.badge);
    const sequence = drawn.ops.flatMap(o => o.op === 'cursor' ? ['cursor'] : o.op === 'effect' ? ['effect']
      : o.op === 'mask' ? ['focus'] : o.op === 'image' && o.url === scene.badge.image.url ? ['badge'] : []);
    layers.push({ label: input.label, expected: ['cursor', 'badge', input.label === 'focus' ? 'focus' : 'effect'], actual: sequence });
  }
  for (const covered of [false, true]) {
    const scene = sceneFor({ covered }), drawn = await paint(m, scene); assert.ok(scene.badge);
    compare(badges, { covered }, !covered, drawn.ops.some(o => o.op === 'image' && o.url === scene.badge.image.url));
  }
  const vmShake = [];
  executeOne(s, 49, [3]);
  for (let call = 0; call <= 5; call++) {
    if (call) s.tick();
    const snap = s.snapshot(), scene = c.buildSceneState(snap), drawn = await paint(m, scene);
    const cursorDraw = drawn.ops.find(o => o.op === 'image' && o.url === scene.map.cursor.image.url); assert.ok(cursorDraw);
    vmShake.push({ call, vm_offset: [snap.shake?.dx ?? 0, snap.shake?.dy ?? 0], cursor_draw_xy: cursorDraw.args.slice(0, 2), wait: snap.wait });
  }
  return { focus_centers: focus, mask_centers_during_shake: masks, shake_delivery: shake, vm_shake_trace_count3: vmShake,
    effect_layer_order: layers, covered_badge: badges, observed_map_clips: [...new Map(clips.map(c => [JSON.stringify(c), c])).values()] };
}

export function replayInitialOrder(host, m) {
  const { ctx: c } = makeRoomHost(host, m), results = tally(); results.excluded = []; results.full_list_order = tally();
  for (const map of m.mapsJson.maps) {
    const layout = m.actions.resolveSceneLayout(map, {}), skipped = [];
    const actual = c.mapSpriteDraws(layout, skipped);
    const accepted = layout.sprites.flatMap((item, i) => c.mapSpriteDraws({ sprites: [item] }, []).length ? [i] : []);
    assert.equal(actual.length, accepted.length);
    if (skipped.length) results.excluded.push({ map: map.id, skipped });
    compare(results.full_list_order, { map: map.id }, nativeInitialOrder(map.sprites), layout.sprites.map(s => s.index));
    compare(results, { map: map.id }, nativeInitialOrder(map.sprites).filter(i => accepted.includes(i)).map(i => [map.sprites[i].x, map.sprites[i].y]), actual.map(d => [d.x, d.y]));
  }
  return results;
}
export function classifyRoomCandidates(s) {
  const keys = ['initial_order_differences', 'layer_order_differences', 'object_records', 'doors_with_art_index',
    'shake_mask_center_differences', 'shake_delivery_differences', 'covered_badge_differences', 'cover_completion_differences',
    'flashlight_load_differences', 'skip_setter_covered_differences', 'shake_terminal_differences', 'shake_resume_differences',
    'direct_focus_setter_differences', 'direct_focus_actual_map_differences', 'direct_focus_scrolling_sites', 'focus_center_differences'];
  for (const k of keys) assert.ok(Number.isInteger(s[k]) && s[k] >= 0, `Missing evidence: ${k}`);
  const difference = n => n > 0 ? 'DIFFERENCE_IN_STATED_DOMAIN' : 'NOT_REPRODUCED';
  const rows = [
    ['REFUTED_HOST_EXPOSURE', 'P1-FOCUS-HOST-FILTER', 'Actual host strips spotX/Y; stored focus center matches in three phases'],
    [difference(s.initial_order_differences), 'P1-INITIAL-Y-ORDER', 'Common renderable initial placements, not final overlapping pixels'],
    [difference(s.layer_order_differences), 'P1-DRAW-ORDER', 'Existing flash cause extended to blind/cover/focus and badge; joint route visibility not certified'],
    [s.object_records === 0 && s.doors_with_art_index === 0 ? 'NO_SHIPPED_ART_COUNTEREXAMPLE' : 'REVIEW_REQUIRED', null, 'Zero object records; door resource0 loads native image index -1'],
    ['REVIEW_REQUIRED', null, 'Native cull predicate reviewed; actual collision getter/corpus binding still pending'],
    [s.shake_mask_center_differences ? 'REVIEW_REQUIRED' : s.shake_delivery_differences ? 'REFUTED_CAUSE_REPLACED' : 'NOT_REPRODUCED',
      'P1-SHAKE-HOST-DROP', 'Masks stay fixed; inspect actual delivered room displacement separately'],
    [difference(s.covered_badge_differences), 'P1-COVERED-BADGE', 'Actual host gate supplies badge; scene renderer paints it despite covered map early return'],
    ['REVIEW_REQUIRED', null, 'Native normal image path has platform context clipping; do not infer LCD-only from a helper name'],
    [difference(s.cover_completion_differences), 'P1-COVER-END-LATCH', 'Original operand isolated completion; not a full route'],
    [difference(s.flashlight_load_differences), 'P1-FLASHLIGHT-LOAD-RESET', 'Blank-C0 map load ownership boundary; normal exit routes remain unproved'],
    [difference(s.skip_setter_covered_differences), 'P1-SKIP-COVER', 'Duplicate, freshly replayed existing skipped-setter discrepancy'],
    [difference(s.shake_terminal_differences), 'P1-SHAKE-TERMINAL-OFFSET', 'Offset state differs; claimed extra script resume delay is refuted'],
    ['REFUTED_HOST_EXPOSURE', 'P1-FOCUS-HOST-FILTER', 'Duplicate of the first focus candidate'],
    [difference(s.layer_order_differences), 'P1-DRAW-ORDER', 'Duplicate effect-layer cause, not four more game bugs'],
    [s.direct_focus_actual_map_differences || s.direct_focus_scrolling_sites ? 'REVIEW_REQUIRED' : 'NON_SCROLLING_SHIPPED_SITES',
      'P1-DIRECT-FOCUS-SETTER', 'All five shipped direct sites have zero scroll range; large-map setter difference is not a shipped camera-jump defect'],
  ];
  if (s.focus_center_differences) rows[0][0] = rows[12][0] = 'REVIEW_REQUIRED';
  if (s.shake_resume_differences) rows[11][0] = 'REVIEW_REQUIRED';
  return rows.map(([classification, cause, scope], i) => ({ id: CANDIDATE_IDS[i], classification, cause, scope }));
}
export async function replayOriginalLampExit(root, m, host, corpus) {
  const { context } = readCursorCorpus(root), rows = [];
  for (const [from, chunk, to] of [[24, 15, 22], [27, 11, 29]]) {
    const s = new m.core.GameSession(context); s.enterMap(from); let entrySteps = 0;
    while (s.wait && entrySteps < 2000) { stepNpcScene(s); entrySteps++; }
    assert.equal(s.wait, null); assert.equal(s.mapId, from); assert.equal(s.game.flashlight, true);
    const map = s.mapsById.get(from), original = map.functions.chunks[chunk];
    const instructions = m.script.decodeFunctionChunk(Buffer.from(original.hex, 'hex'));
    // Explicit original-function selection. We do NOT claim its event guard
    // was earned from a new game or activated through physical player input.
    s.funcQueue = [{ id: chunk, pc: 0, instructions }]; s.pump(); let steps = 0;
    while ((s.wait || s.mapId === from) && steps < 3000) { stepNpcScene(s); steps++; }
    assert.equal(s.wait, null); assert.equal(s.mapId, to); assert.equal(s.error, null);
    assert.equal(corpus.sites.filter(site => site.map === to && site.opcode === 5).length, 0);
    const { ctx: c } = makeRoomHost(host, m); Object.assign(c, { session: s, maps: s.mapsById, imageDimensions: context.imageDimensions });
    const scene = c.buildSceneState(s.snapshot()), drawn = await paint(m, scene);
    rows.push({ from, chunk, to, entry_steps: entrySteps, exit_and_destination_steps: steps, native_after_load_flashlight: false,
      web_after_destination_entry_flashlight: s.game.flashlight, host_flashlight: scene.map.flashlight,
      mask_arcs: drawn.ops.filter(o => o.op === 'arc').map(o => o.args.slice(0, 3)),
      scope: 'Original entry and selected exit function with supplied acknowledgements; event guard and full new-game route NOT proved' });
  }
  return rows;
}
function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runRoomEffectAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), names = ['rop1-room-effects-fast-audit.mjs', 'rop1-vm-boundaries-fast-audit.mjs', 'rop1-dialogue-choice-fast-audit.mjs',
    'rop1-audio-fast-audit.mjs', 'rop1-minigame-fast-audit.mjs', 'rop1-npc-fast-audit.mjs', 'rop1-cursor-fast-audit.mjs',
    'rop1-checkpoint-fast-audit.mjs', 'source-fingerprint.mjs'];
  const hashes = names.map(n => sha(readFileSync(resolve(HERE, n)))), before = measureSource ? fingerprint(root) : null;
  const proof = readRoomEffectContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const m = await loadRoomModules(root), host = extractRoomHost(readRop1HostSources(root)), corpus = readVmCorpus(root, m);
  const headers = m.mapsJson.maps.map(map => readRoomHeader(readFileSync(resolve(root, '.analysis/rop1/analysis/records', map.path.replace('/', '_') + '.bin')), map));
  const state = replayRoomState(m, corpus), rendering = await replayRoomRendering(host, m), initial_order = replayInitialOrder(host, m);
  const skipSetters = replaySkipWrites(m, corpus);
  const originalLampExits = await replayOriginalLampExit(root, m, host, corpus);
  const summary = { maps: corpus.maps, raw_map_digest: corpus.raw_map_digest,
    object_records: headers.reduce((n, h) => n + Object.values(h.objects).flat().length, 0), door_records: headers.reduce((n, h) => n + h.doors.length, 0),
    doors_with_art_index: headers.flatMap(h => h.doors).filter(d => d.resourceIndex !== 0).length,
    initial_order_differences: initial_order.differences, initial_definition_order_unsorted_maps: initial_order.full_list_order.differences,
    cover_completion_cases: state.cover.cases, cover_completion_differences: state.cover.differences,
    active_skip_completion_differences: state.active_skip_completion.differences, flashlight_load_differences: state.flashlight_load.differences,
    shake_terminal_cases: state.shake_terminal_offset.cases, shake_terminal_differences: state.shake_terminal_offset.differences,
    shake_resume_differences: state.shake_resume_tick.differences, direct_focus_setter_differences: state.direct_focus_setter.differences,
    direct_focus_actual_map_differences: state.direct_focus_actual_map_geometry.differences,
    direct_focus_scrolling_sites: state.direct_focus_actual_map_geometry.sites.filter(s => s.maxscroll.x !== 0 || s.maxscroll.y !== 0).length,
    focus_center_differences: rendering.focus_centers.differences, shake_mask_center_differences: rendering.mask_centers_during_shake.differences,
    shake_delivery_differences: rendering.shake_delivery.differences, covered_badge_differences: rendering.covered_badge.differences,
    layer_order_differences: rendering.effect_layer_order.filter(x => !same(x.expected, x.actual)).length,
    skip_setter_covered_differences: skipSetters.covered_only.differences };
  const candidates = classifyRoomCandidates(summary);
  const after = measureSource ? fingerprint(root) : null, unchanged = names.every((n, i) => sha(readFileSync(resolve(HERE, n))) === hashes[i]);
  return { schema_version: 1, pack: 1, audit_kind: 'room-draw-and-map-effects',
    status: before && after && before.fingerprint === after.fingerprint && unchanged
      ? Object.entries(summary).some(([k, v]) => k.endsWith('_differences') && v > 0) ? 'DIFFERENCES_FOUND' : 'REVIEW_REQUIRED' : 'INCOMPLETE',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(names.map((n, i) => [n, hashes[i]])), host_function_lf_sha256: host.hashes_lf,
    native_sha256: proof.native.sha256, reviewed_native: proof.reviewed, summary, candidates, initial_order, state, rendering, skip_setters: skipSetters,
    original_lamp_exits: originalLampExits,
    opcode_sites: Object.fromEntries([3, 5, 41, 45, 49].map(op => [op, corpus.sites.filter(s => s.opcode === op)])),
    not_checked: ['No original CPU/APK execution, decoded raster comparison, random-number equivalence or complete story routes',
      'Canvas recorder observes actual ordered draw requests, not alpha/clip/pixel output; image decoding and unrelated HUD/device owners are doubles',
      'Original operands replay in controlled maps; flashlight load uses blank C0 and controlled dimensions, not proved room transitions',
      'Initial order uses source placements and sequence0; later moves, visibility, overlaps and indirect native sort callers remain outside this census',
      'Cull predicate is reviewed but live collision getters and corpus cull reachability need further binding',
      'Normal native image path reaches platform 0x5f4e0; actual clip rectangle and final HUD occlusion are not yet certified',
      'Full timer, ending, lifecycle, minigame and remaining Pack1/2/3/4 scope remains incomplete'],
    duration_ms: Math.round(performance.now() - started) };
}
async function main() {
  let root = process.cwd(), output; const seen = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) { const key = args[i];
    if (!['--root', '--output'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(key); if (key === '--root') root = args[++i]; else output = args[++i];
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence');
  const r = await runRoomEffectAudit(root), json = JSON.stringify(r, null, 2);
  if (output) writeFileSync(output, `${json}\n`, { flag: 'wx' });
  console.log(output ? JSON.stringify({ output, status: r.status, summary: r.summary, duration_ms: r.duration_ms }, null, 2) : json);
  process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
