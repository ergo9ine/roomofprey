/** Packs 2/3 scene-to-room mapping + background reachability + pool bindings.
 *
 *  Owns ONLY this file + tests/fixtures/packs23-rooms/. Reads (never writes):
 *  public/assets2|3/{maps,manifest,sprites}.json, frozen ending routes under
 *  tests/fixtures/rop2|3-routes/, and the pin fixture
 *  tests/fixtures/packs23-rooms/rooms.json. No browser, no sweep, no src/
 *  edits, no restaging. Never opens/views an image: evidence is ids, counts,
 *  offsets and hashes only.
 *
 *  DERIVATION (pack 2's mapping — the job's denominator):
 *  RoP2 splits RoP1's monolithic mf record (.analysis/rop2/PORT_PLAN.md:34:
 *  "header byte[3]=scene 0..46 links scene->room"): each of the 156 ms scene
 *  banks carries header.scene selecting its owning room core, several scenes
 *  sharing one room. Committed join: src/game/rop2/scenario.js:8-11 (comment),
 *  :55-57 (validateScene throws without header.scene), :87 (byRoom.get(
 *  header.scene), throws on unknown link). Live engine agreement:
 *  src/game/rop2/vm-rop2.js:294-301 (enterMap tracks scene.header.scene as
 *  rop2RoomId) and src/game/rop2/boot.js:288-296 + :511-519 (renderer
 *  re-anchors to backgroundName(scene.imageId) on every scene change).
 *  Pack 3 is the same shape with the byte renamed: header.room (SCR[3]),
 *  src/game/rop3/scenario.js:61-71 + :99-105. NOTHING about pack 2 is
 *  underivable — the prior audit's UNKNOWN was stale (its own payload test
 *  already relied on these committed backgroundName resolutions).
 *
 *  What each test proves:
 *  1. p2 join succeeds through the committed loader; the full 156-entry
 *     scene->room table equals the pin (any staged byte moving fails loudly).
 *  2. p2 background reachability, stated the way p3's was: 30/30 routes visit
 *     49/156 scenes -> 32/47 rooms -> 31/46 background images, with the
 *     engine's own bank.room agreeing with header.scene on all 3042 steps.
 *  3. p3 background reachability re-stated from the same walker: 20/20 routes
 *     visit 21/221 scenes -> 15/50 rooms, backgrounds 1/1 (single shared bg).
 *     [SB-17 U-Z1] ending 11 re-frozen UNREACHED (scene 60 F0 hides zone 8):
 *     scenes 58/60/68 and rooms 103/27/6 left the visited union.
 *  4. p2 per-image pool bindings under the NATIVE contract
 *     (src/resources/rop2/sprites.js:88-93 overlayNamesForPlacement, disasm
 *     cited: placement byte is ABSOLUTE, must be PRESENT in the room pool,
 *     byte 0 = none): visited rooms bind 459 records / 365 served images,
 *     zero missing. Filed, not fixed: src/render/rop2/room.js:31-36 reads the
 *     placement as an INDEX into imageResources and resolves only 7/58
 *     overlays corpus-wide (51 OOR -> fail-closed null) where the native
 *     contract resolves 58/58. Both numbers are pinned; the diff lives in
 *     .analysis/packs23/rooms.md. Doors bind no pool image anywhere
 *     (61/61 byte 0 = none under both readings).
  *  5. p3 pool bindings under the same native contract
  *     (src/resources/rop3/sprites.js:338-343): 36/36 objects resolve; the
  *     render path is WIRED (src/render/rop3/room.js overlayResourceNames3 +
  *     planRoomSprites3) and re-measures 36/36 where the historical index
  *     reading resolved 2/36 (kept in the fixture as history).
 *     Visited rooms bind 257 records / 234 served images with 7 named
 *     unstaged ino/MGR_NO_* containers pinned (15 corpus-wide, all with
 *     +230 twins present, selected by the port's rop3RoomSpritePair (P3-C09)). p3 boot paints background only
 *     (boot.js renderRoom), so per-image PIXEL reachability stays UNKNOWN;
 *     the bgi/ bank is global (Map_loadBgi) = reachable-shared. Doors 69/69
 *     none, same as p2.
 *  6. Dead-content ledger: unvisited scenes/rooms/backgrounds are UNEVALUATED,
 *     never dead (no pack-4-style refs proven); op47 never fired on the frozen
 *     p2 routes (bgImageId null on all 3042 steps) so dynamic swaps are
 *     unevaluated; which container CHILD ever blits is UNKNOWN both packs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { loadRoP2Scenario, backgroundName as backgroundName2 } from '../src/game/rop2/scenario.js';
import { loadRoP3Scenario, backgroundName as backgroundName3 } from '../src/game/rop3/scenario.js';
import { overlayNamesForPlacement } from '../src/resources/rop2/sprites.js';
import { overlayNamesForPlacement3, spritePair, rop3RoomSpritePair } from '../src/resources/rop3/sprites.js';
import { spriteResourceNames, overlayResourceNames } from '../src/render/rop2/room.js';
import { overlayResourceNames3 } from '../src/render/rop3/room.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PINS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'packs23-rooms', 'rooms.json'), 'utf8'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const sha256hex = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

/** Same walker as the packs23 text/image audits: bank.mapId ?? beforeMap. */
function routeVisitedScenes(pack) {
  const dir = path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`);
  const files = fs.readdirSync(dir).filter((f) => /^ending-\d+\.json$/.test(f));
  const visited = new Set();
  let withSteps = 0;
  let steps = 0;
  for (const f of files) {
    const j = readJson(path.join(dir, f));
    if (!j.steps?.length) continue;
    withSteps += 1;
    for (const st of j.steps) {
      steps += 1;
      const m = st?.bank?.mapId ?? st?.beforeMap ?? null;
      if (Number.isInteger(m)) visited.add(m);
    }
  }
  return { files: files.length, withSteps, steps, visited: [...visited].sort((a, b) => a - b) };
}

function manifestByName(pack) {
  const manifest = readJson(path.join(ROOT, 'public', `assets${pack}`, 'manifest.json'));
  return new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));
}

/* ---------- 1. pack 2 mapping: derived, not guessed ---------- */
test('packs23 rooms p2: scene->room mapping derives from committed data (header.scene)', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets2', 'maps.json'));
  assert.equal(mapsJson.format, 'roomofprey2-map-audit-v1');
  // The committed loader THROWS on any scene without a room link or with an
  // unknown link (scenario.js:55-57, :87-90) — success IS the proof.
  const scenario = loadRoP2Scenario(mapsJson);
  assert.equal(scenario.mapCount, 47);
  assert.equal(scenario.sceneCount, 156);
  assert.equal(scenario.byRoom.size, 47);
  assert.equal(scenario.byScene.size, 156);
  const table = [...scenario.byScene.entries()].map(([sceneId, s]) => [sceneId, s.roomId])
    .sort((a, b) => a[0] - b[0]);
  assert.deepEqual(table, PINS.pack2.sceneToRoom, 'p2 full scene->room table pinned');
  // Every scene links a known room; every room is linked by >=1 scene.
  for (const [sceneId, roomId] of table) {
    assert.ok(scenario.byRoom.has(roomId), `p2 scene ${sceneId} links known room ${roomId}`);
  }
  const linkedRooms = new Set(table.map(([, r]) => r));
  assert.equal(linkedRooms.size, 47, 'p2 all 47 rooms are linked by >=1 scene');
});

/* ---------- 2. pack 2 background reachability, pack-3 phrasing ---------- */
test('packs23 rooms p2: 30/30 routes visit 49/156 scenes -> 32/47 rooms -> 31/46 backgrounds', () => {
  const { files, withSteps, steps, visited } = routeVisitedScenes(2);
  assert.equal(files, 30, 'p2 frozen route file census');
  assert.equal(withSteps, 30, 'p2 routes with steps');
  assert.deepEqual(visited, PINS.pack2.visitedScenes, 'p2 visited-scene union pinned');
  assert.equal(visited.length, 49, 'p2 visited scenes 49/156');
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets2', 'maps.json'));
  const scenario = loadRoP2Scenario(mapsJson);
  const rooms = [...new Set(visited.map((s) => scenario.byScene.get(s).roomId))].sort((a, b) => a - b);
  assert.deepEqual(rooms, PINS.pack2.visitedRooms, 'p2 visited rooms pinned');
  assert.equal(rooms.length, 32, 'p2 visited rooms 32/47');
  // Live engine agreement: every frozen step's bank.room equals the committed
  // header.scene link (vm-rop2.js:294-301 rop2RoomId). A single mismatch names
  // the step and fails.
  const dir = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
  let agree = 0;
  const mism = [];
  let bgNull = 0;
  for (const f of fs.readdirSync(dir).filter((x) => /^ending-\d+\.json$/.test(x))) {
    const j = readJson(path.join(dir, f));
    for (const st of j.steps || []) {
      const mid = st?.bank?.mapId ?? st?.beforeMap ?? null;
      const want = scenario.byScene.get(mid)?.roomId;
      if (st?.bank?.room === want) agree += 1;
      else mism.push(`${f}#${st?.n}: bank.room ${st?.bank?.room} != header.scene link ${want}`);
      if ((st?.bank ?? {}).bgImageId === null || (st?.bank ?? {}).bgImageId === undefined) bgNull += 1;
    }
  }
  assert.equal(steps, PINS.pack2.steps, 'p2 frozen step census pinned (3042)');
  assert.deepEqual(mism, [], 'p2 bank.room == header.scene on every frozen step');
  assert.equal(agree, 3042, 'p2 live room agreement 3042/3042');
  // Backgrounds: room.imageId -> mt/IMG_M_%02d (backgroundName, scenario.js:22-25).
  // Rooms 0 and 39 share imageId 0, so 32 rooms -> 31 distinct backgrounds.
  const byName = manifestByName(2);
  const bgImageIds = [...new Set(rooms.map((r) => scenario.byRoom.get(r).imageId))].sort((a, b) => a - b);
  assert.deepEqual(bgImageIds, PINS.pack2.reachedBgImageIds, 'p2 reached background imageIds pinned');
  assert.equal(bgImageIds.length, 31, 'p2 backgrounds reachable 31/46');
  assert.deepEqual(PINS.pack2.totalBgImageIds.length, 46, 'p2 total distinct backgrounds 46');
  assert.deepEqual(
    [scenario.byRoom.get(0).imageId, scenario.byRoom.get(39).imageId], [0, 0],
    'p2 rooms 0 and 39 share mt/IMG_M_00 (the 32->31 step)',
  );
  for (const id of bgImageIds) {
    const rec = byName.get(backgroundName2(id));
    assert.ok(rec && rec.imageIds.length === 1, `p2 background ${backgroundName2(id)} is a single served image`);
  }
  // op47 (Map_changeMapImage) never fired on the frozen routes: every step's
  // bank.bgImageId is null, so every background painted was the static room
  // one. Dynamic swaps are UNEVALUATED, not dead.
  assert.equal(bgNull, 3042, 'p2 op47 never fired on frozen routes (bgImageId null x3042)');
});

/* ---------- 3. pack 3 background reachability, same walker ---------- */
test('packs23 rooms p3: 20/20 routes visit 21/221 scenes -> 15/50 rooms, backgrounds 1/1', () => {
  const { files, withSteps, visited } = routeVisitedScenes(3);
  assert.equal(files, 20, 'p3 frozen route file census');
  assert.equal(withSteps, 20, 'p3 routes with steps');
  assert.deepEqual(visited, PINS.pack3.visitedScenes, 'p3 visited-scene union pinned');
  assert.equal(visited.length, 21, 'p3 visited scenes 21/221');
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets3', 'maps.json'));
  const scenario = loadRoP3Scenario(mapsJson);
  const rooms = [...new Set(visited.map((s) => scenario.byScene.get(s).roomId))].sort((a, b) => a - b);
  assert.deepEqual(rooms, PINS.pack3.visitedRooms, 'p3 visited rooms pinned');
  assert.equal(rooms.length, 15, 'p3 visited rooms 15/50');
  const byName = manifestByName(3);
  const bgIds = new Set(rooms.map((r) => byName.get(backgroundName3(scenario.byRoom.get(r).imageId)).imageIds[0]));
  assert.equal(bgIds.size, 1, 'p3 all visited rooms share the one background image: 1/1 reachable');
});

/* ---------- 4. pack 2 per-image pool bindings (native contract) ---------- */
test('packs23 rooms p2: visited rooms bind 459 records / 365 served images, zero missing', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets2', 'maps.json'));
  const scenario = loadRoP2Scenario(mapsJson);
  const byName = manifestByName(2);
  // Native contract corpus-wide: placement byte absolute + present in pool
  // (overlayNamesForPlacement, sprites.js:88-93) resolves 58/58.
  let nativeOk = 0;
  const nativeBad = [];
  for (const room of scenario.byRoom.values()) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        const hit = overlayNamesForPlacement(o.resourceIndex, room.imageResources);
        if (hit) nativeOk += 1;
        else nativeBad.push(`room ${room.id}/${grp} byte ${o.resourceIndex} pool [${room.imageResources}]`);
      }
    }
  }
  assert.equal(nativeOk, 58, 'p2 native overlay bindings resolve 58/58');
  assert.deepEqual(nativeBad, [], 'p2 no overlay placement lacks its pool byte');
  // The divergence this once filed as measurement-only is FIXED: the render path
  // reads the absolute byte now, so pack 2 resolves 58/58 instead of 7/58. The
  // old numbers are kept in the fixture as history, and the live assertion moved
  // to the fixed behaviour — a fix has to move a pin or the pin was decoration.
  assert.deepEqual(PINS.pack2.overlayIndexReading, { resolved: 7, nulled: 51 },
    'historical: what the index reading resolved before the room.js fix');
  let indexOk = 0;
  for (const room of scenario.byRoom.values()) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        if (overlayResourceNames(o, room.imageResources)) indexOk += 1;
      }
    }
  }
  // Re-measured after the room.js fix: the render path resolves EVERY placement
  // now, where the index reading resolved 7. Moving back toward 7 means 21
  // visited pack-2 rooms silently stopped drawing their overlays again.
  assert.equal(indexOk, 58, 'p2 render path re-measured at 58/58 post-fix (was 7/58)');
  // Doors bind no pool image: all 61 carry byte 0 = none under both readings.
  let doorBytes = 0;
  for (const room of scenario.byRoom.values()) {
    for (const d of room.doors) {
      if (d.resourceIndex !== 0) doorBytes += 1;
    }
  }
  assert.equal(doorBytes, 0, 'p2 doors 61/61 byte 0 (hit/event markers, no pool art)');
  // Visited-room pool: bg + placed-sprite pairs + native overlay pairs.
  const P = PINS.pack2.pool;
  const recs = new Set();
  for (const roomId of PINS.pack2.visitedRooms) {
    const room = scenario.byRoom.get(roomId);
    recs.add(backgroundName2(room.imageId));
    for (const s of room.sprites) {
      const names = spriteResourceNames(s.resourceId);
      recs.add(names.definition);
      recs.add(names.container);
    }
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        const hit = overlayNamesForPlacement(o.resourceIndex, room.imageResources);
        if (hit) {
          recs.add(hit.definition);
          recs.add(hit.container);
        }
      }
    }
  }
  assert.equal(recs.size, P.recordCount, 'p2 visited-room bound records 459');
  const missing = [...recs].filter((n) => !byName.has(n));
  assert.deepEqual(missing, [], 'p2 zero bound records missing from the manifest');
  assert.deepEqual(P.missingRecords, [], 'p2 missing-record pin is empty');
  const served = [...new Set([...recs].flatMap((n) => byName.get(n)?.imageIds ?? []))].sort();
  assert.equal(served.length, P.servedCount, 'p2 visited rooms bind 365 served images');
  assert.equal(sha256hex(served.join('\n')), P.servedDigest, 'p2 bound served-image digest pinned');
});

/* ---------- 5. pack 3 per-image pool bindings ---------- */
test('packs23 rooms p3: visited rooms bind 257 records / 234 served images; 7 unstaged twins pinned', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets3', 'maps.json'));
  const scenario = loadRoP3Scenario(mapsJson);
  const byName = manifestByName(3);
  // Native contract corpus-wide resolves 36/36 (sprites.js:338-343).
  let nativeOk = 0;
  for (const room of scenario.byRoom.values()) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        if (overlayNamesForPlacement3(o.resourceIndex, room.imageResources)) nativeOk += 1;
      }
    }
  }
  assert.equal(nativeOk, 36, 'p3 native overlay bindings resolve 36/36');
  assert.deepEqual(PINS.pack3.overlayIndexReading, { resolved: 2, nulled: 34 },
    'historical: what the index reading resolved before the rop3/room.js wiring');
  let wiredOk = 0;
  for (const room of scenario.byRoom.values()) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        if (overlayResourceNames3(o, room.imageResources)) wiredOk += 1;
      }
    }
  }
  // Re-measured after the rop3/room.js wiring: the render path resolves EVERY
  // placement now, where the index reading resolved 2. Moving back toward 2
  // means the call site was cut or the pool got subscripted again, and 12
  // visited pack-3 rooms silently stop drawing their overlays.
  assert.equal(wiredOk, 36, 'p3 render path re-measured at 36/36 post-wiring (was 2/36)');
  // Doors bind no pool image: 69/69 byte 0.
  let doorBytes = 0;
  for (const room of scenario.byRoom.values()) {
    for (const d of room.doors) {
      if (d.resourceIndex !== 0) doorBytes += 1;
    }
  }
  assert.equal(doorBytes, 0, 'p3 doors 69/69 byte 0 (hit/event markers, no pool art)');
  // Visited-room pool via the plain pairing (spritePair default, no 2nd set).
  const P = PINS.pack3.pool;
  const recs = new Set();
  for (const roomId of PINS.pack3.visitedRooms) {
    const room = scenario.byRoom.get(roomId);
    recs.add(backgroundName3(room.imageId));
    for (const s of room.sprites) {
      const pair = spritePair(s.resourceId);
      recs.add(pair.definition);
      recs.add(pair.image);
    }
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        const hit = overlayNamesForPlacement3(o.resourceIndex, room.imageResources);
        if (hit) {
          recs.add(hit.definition);
          recs.add(hit.container);
        }
      }
    }
  }
  assert.equal(recs.size, P.recordCount, 'p3 visited-room bound records 257');
  const missing = [...recs].filter((n) => !byName.has(n)).sort();
  assert.deepEqual(missing, P.missingRecords, 'p3 7 unstaged ino/MGR_NO_* containers pinned');
  // Every unstaged container has a +230 twin staged (both def and image); the
  // port's rop3RoomSpritePair selects the twins (P3-C09) — measured below.
  const twins = P.missingRecords.map((n) => {
    const id = Number(n.split('_').pop());
    return `ino/MGR_NO_${String(id + 230)}`;
  });
  for (const t of twins) {
    assert.ok(byName.has(t), `p3 +230 twin staged: ${t}`);
  }
  assert.equal(twins.length, 7, 'p3 seven +230 twins staged (plain pairing; the port selects them, below)');
  const served = [...new Set([...recs].filter((n) => byName.has(n)).flatMap((n) => byName.get(n).imageIds ?? []))].sort();
  assert.equal(served.length, P.servedCount, 'p3 visited rooms bind 234 served images');
  assert.equal(sha256hex(served.join('\n')), P.servedDigest, 'p3 bound served-image digest pinned');
  // [P3-C09] the port's selector (s8 room byte > 99 -> +230 once, @0x847a4/@0x848b8) resolves every
  // visited second-set room (112/114/115/117/119/121) to staged twins.
  const portRecs = new Set();
  for (const roomId of PINS.pack3.visitedRooms) {
    const room = scenario.byRoom.get(roomId);
    portRecs.add(backgroundName3(room.imageId));
    for (const s of room.sprites) {
      const pair = rop3RoomSpritePair(s.resourceId, roomId);
      portRecs.add(pair.definition);
      portRecs.add(pair.image);
    }
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        const hit = overlayNamesForPlacement3(o.resourceIndex, room.imageResources);
        if (hit) { portRecs.add(hit.definition); portRecs.add(hit.container); }
      }
    }
  }
  assert.equal(portRecs.size, 259, 'p3 visited rooms bind 259 records through the port selector');
  assert.deepEqual([...portRecs].filter((n) => !byName.has(n)), [], 'the port selector leaves no unstaged record');
  const portServed = [...new Set([...portRecs].flatMap((n) => byName.get(n).imageIds ?? []))].sort();
  assert.equal(portServed.length, 239);
  assert.equal(sha256hex(portServed.join('\n')), '73dc265b1439e6df38f569b8cbf059395ce1d16ec3ca4260e5366bb4af9ff662');
  // The bgi/ bank is global (Map_loadBgi, sprites.js:318-325): reachable-shared.
  for (const i of [0, 1, 2]) {
    assert.ok(byName.has(`bgi/IMG_BGI_0${i}`), `p3 global bgi bank member staged: bgi/IMG_BGI_0${i}`);
  }
});

/* ---------- 6. dead-content ledger: unevaluated, never dead ---------- */
test('packs23 rooms: unvisited content is unevaluated ledger, no dead content declared', () => {
  // Pack 2: 107 scenes, 15 rooms, 15 background images unvisited — stated, not
  // hidden, and NOT dead (no pack-4-style refs proven; failure to reach is not
  // proof of unreachability).
  assert.equal(156 - PINS.pack2.visitedScenes.length, 107, 'p2 unvisited scenes 107 (unevaluated)');
  assert.equal(47 - PINS.pack2.visitedRooms.length, 15, 'p2 unvisited rooms 15 (unevaluated)');
  assert.equal(
    PINS.pack2.totalBgImageIds.length - PINS.pack2.reachedBgImageIds.length, 15,
    'p2 unvisited background images 15 (unevaluated)',
  );
  // Pack 3: 200 scenes, 35 rooms unvisited — same ledger.
  assert.equal(221 - PINS.pack3.visitedScenes.length, 200, 'p3 unvisited scenes 200 (unevaluated)');
  assert.equal(50 - PINS.pack3.visitedRooms.length, 35, 'p3 unvisited rooms 35 (unevaluated)');
});
