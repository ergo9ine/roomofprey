// S19-01: first-load stalls on p/_IMG_G_UI and p/RMGC in the opening.
// Native: LoadFrame_Process 0x4d6d4 state 2 (0x4d808) calls loadCommon 0x5bf24,
// which decodes the boot-resident banks; state 6 (0x4d774) calls
// MenuFrame_Finalize 0x4d790 then loadGameEtc 0x5bebc then Cursor_loadCursor
// 0x31bec before onMsgLoadMap 0x50bfc (0x4d73c). EventMgr_drawDnArrow 0x36114
// draws p/RMGC child 4 (mov r1, #4; bl Gbm_DrawGbmImg 0x3f094).
// Port: p/_IMG_G_UI is already preloaded by preflightNativeCursorLoad
// (S07-V01); p/RMGC must be resident at boot via preflightStartupCommon
// (the loadCommon counterpart), so no opening frame after the loader frame
// waits for a fetch. Both banks are requested with the plain loadImage keys
// their consumers use (renderer.js HUD/arrow, resolveAcquisitionArt).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadManifest, singleImage, groupChildren } from '../src/resources/assets.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });

function makeRenderer({ presentation = {} } = {}) {
  const cache = new Map();
  const fetches = [];
  const renderer = {
    cache,
    fetches,
    presentation,
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      const canvas = { width: 1, height: 1, __key: key };
      cache.set(key, canvas);
      return Promise.resolve(canvas);
    },
  };
  return renderer;
}

function loadAppFunctions(names, context) {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const extracted = extractHostFunctions(source, names).source;
  vm.runInContext(extracted, context);
  return context;
}

function consumerKeysForRecord(name) {
  const record = manifest.recordByName.get(name);
  assert.ok(record, `manifest record ${name} must exist`);
  return (record.imageIds ?? []).map((id) => {
    const img = manifest.imageById.get(id);
    assert.ok(img, `image ${id} for ${name} must exist`);
    return img.src; // consumers use plain loadImage(url, format): no options
  });
}

test('S19-01: pack-1 boot common preloads every p/RMGC child with consumer keys (loadCommon 0x5bf24)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate: { isCurrent: () => true },
    splashLive: () => true,
  });
  loadAppFunctions(['preflightStartupCommon'], context);
  // Production path: real host preflight at boot.
  const value = await context.preflightStartupCommon('boot');
  assert.equal(value, true, 'pack-1 startup common must resolve true when the gate is current');
  // p/RMGC child 4 is the 9x7 page-end arrow (EventMgr_drawDnArrow 0x36114);
  // all 8 children must already be resident with plain consumer keys.
  const rmgcKeys = consumerKeysForRecord('p/RMGC');
  assert.equal(rmgcKeys.length, 8, 'p/RMGC has 8 children in the shipped manifest');
  for (const k of rmgcKeys) {
    assert.ok(renderer.cache.has(k), `cache must hold p/RMGC key ${k} after boot common preflight`);
  }
  // The first page-end arrow must hit the cache with no fetch.
  const before = renderer.fetches.length;
  const fourth = groupChildren(manifest, 'p/RMGC')[4];
  await renderer.loadImage(fourth.src, fourth.format);
  assert.equal(renderer.fetches.length, before, 'p/RMGC[4] arrow consumer must hit cache with no fetch');
  // cursor banks and HUD bank stay on their own barriers (S07-V01).
  const rmgcSrcs = new Set(groupChildren(manifest, 'p/RMGC').map((i) => i.src));
  assert.ok(renderer.fetches.some((f) => rmgcSrcs.has(f.url)), 'boot common must fetch p/RMGC');
});

test('S19-01: packs 2-6 stay inert (no p/RMGC preload, same barrier is inert)', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const renderer = makeRenderer({ presentation: {} });
    const context = vm.createContext({
      GAME_PACK: { id: pack },
      manifest,
      singleImage,
      groupChildren,
      renderer,
      gate: { isCurrent: () => true },
      splashLive: () => true,
    });
    loadAppFunctions(['preflightStartupCommon', 'preflightNativeCursorLoad'], context);
    const r1 = await context.preflightStartupCommon('boot');
    assert.equal(r1, null, `pack ${pack} startup common must be inert`);
    const r2 = context.preflightNativeCursorLoad();
    assert.equal(r2, null, `pack ${pack} cursor preload must be inert`);
    assert.equal(renderer.cache.size, 0, `pack ${pack} must not populate cache`);
    assert.equal(renderer.fetches.length, 0, `pack ${pack} must not fetch`);
  }
});

test('S19-01: pack-1 loader-6 barrier preloads p/_IMG_G_UI (already resident at base)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer,
  });
  loadAppFunctions(['preflightNativeCursorLoad'], context);
  await context.preflightNativeCursorLoad();
  const uiKeys = consumerKeysForRecord('p/_IMG_G_UI');
  assert.equal(uiKeys.length, 6, 'p/_IMG_G_UI has 6 children in the shipped manifest');
  for (const k of uiKeys) {
    assert.ok(renderer.cache.has(k), `cache must hold p/_IMG_G_UI key ${k} after loader-6 barrier`);
  }
  const before = renderer.fetches.length;
  const ui = groupChildren(manifest, 'p/_IMG_G_UI')[5];
  await renderer.loadImage(ui.src, ui.format);
  assert.equal(renderer.fetches.length, before, 'p/_IMG_G_UI[5] SKIP-label consumer must hit cache with no fetch');
});

test('S19-01: APK pins loadCommon at boot and loadGameEtc in loader 6 (p/RMGC, p/_IMG_G_UI)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  // Uncompressed entry reader (zip local header walk).
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
  let elf = null;
  for (let i = 0; i < total; i += 1) {
    assert.equal(apkBytes.readUInt32LE(pos), 0x02014b50);
    const compSize = apkBytes.readUInt32LE(pos + 20);
    const nameLen = apkBytes.readUInt16LE(pos + 28);
    const extraLen = apkBytes.readUInt16LE(pos + 30);
    const commentLen = apkBytes.readUInt16LE(pos + 32);
    const localOff = apkBytes.readUInt32LE(pos + 42);
    const name = apkBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === 'assets/guest/libroomofprey1.arm32') {
      const localNameLen = apkBytes.readUInt16LE(localOff + 26);
      const localExtraLen = apkBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      elf = apkBytes.subarray(start, start + compSize);
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(elf, 'guest ELF must exist');
  // LoadFrame_Process 0x4d6d4: state 2 -> loadCommon 0x5bf24 (bl at 0x4d808),
  // state 6 -> MenuFrame_Finalize 0x521b0 (0x4d790), loadGameEtc 0x5bebc
  // (0x4d794), Cursor_loadCursor 0x31bec (0x4d798).
  const blTo = (at) => {
    const w = elf.readUInt32LE(at);
    assert.equal(w >>> 24, 0xeb, `bl at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  assert.equal(blTo(0x4d808), 0x5bf24, 'loader state 2 must call loadCommon');
  assert.equal(blTo(0x4d790), 0x521b0, 'loader state 6 must call MenuFrame_Finalize');
  assert.equal(blTo(0x4d794), 0x5bebc, 'loader state 6 must call loadGameEtc');
  assert.equal(blTo(0x4d798), 0x31bec, 'loader state 6 must call Cursor_loadCursor');
  // EventMgr_drawDnArrow 0x36114: child 4 through Gbm_DrawGbmImg 0x3f094.
  assert.equal(elf.readUInt32LE(0x36168), 0xe3a01004, 'mov r1, #4 (p/RMGC child 4)');
  assert.equal(blTo(0x36170), 0x3f094, 'bl Gbm_DrawGbmImg');
  // The bank literals live beside the rodata: p/RMGC at 0x6e8b0.
  const readStr = (at) => {
    let e = at;
    while (e < at + 32 && elf[e] !== 0) e += 1;
    return elf.subarray(at, e).toString('latin1');
  };
  assert.equal(readStr(0x6e8b0), 'p/RMGC');
  assert.equal(readStr(0x6e850), 'p/_IMG_G_UI');
  // p/RMGC child 4 is the 9x7 arrow.
  const rmgc = groupChildren(manifest, 'p/RMGC');
  assert.deepEqual([rmgc[4].width, rmgc[4].height], [9, 7]);
});
