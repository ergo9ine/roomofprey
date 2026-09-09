// S07-01: item-icon bank p/RMI is resident from the boot loader in the APK.
// Native: LoadFrame_Process 0x4d6d4 state 2 at 0x4d808 calls loadCommon
// 0x5bf24, which at 0x5bfe8 calls MI_LoadImageAll 0x52400 with 'p/RMI'
// at 0x6e8b8 (and _itemIcon 0x90fa8); LoadFrame_Process 0x4d808 +
// loadCommon 0x5bf24/0x5bfe8/0x52400/0x6e8b8 are pinned below from the
// shipped ELF. The port resolves the same bank only when the first
// notebook / item popup is painted (resolveNativeMenuAssets /
// resolveAcquisitionArt), so the first frame waits. The fix preloads
// every p/RMI child at boot with the plain loadImage keys the notebook /
// item-list / acquisition consumers use (no options), so the first
// notebook open issues no p/RMI request. Round 2: the loads run as a
// fire-and-forget batch (preflightStartupRmiIcons) that starts only after
// the title art preflight resolves — never inside preflightStartupCommon's
// Promise.all — so one failed icon cannot reject the boot preflight (whose
// caller would raise the frame error over the title) and the 66 fetches
// never compete with the title art for connections.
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

function makeRejectingRenderer({ rejectRmi = false } = {}) {
  const cache = new Map();
  const fetches = [];
  const rmiSrcs = new Set(groupChildren(manifest, 'p/RMI').map((i) => i.src));
  const renderer = {
    cache,
    fetches,
    presentation: {},
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      if (rejectRmi && rmiSrcs.has(url)) return Promise.reject(new Error(`fetch failed: ${url}`));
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

test('S07-01: pack-1 common preloads touch+RMGC; deferred RMI batch covers every p/RMI child with consumer keys (loadCommon 0x5bf24)', async () => {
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
  // Production path: real host preflight at boot. Round 2: common carries
  // only the touch strip + p/RMGC (still inside its Promise.all, as before);
  // p/RMI runs as its own fire-and-forget batch started only after the title
  // art preflight resolves, so common must fetch no p/RMI child at all.
  const value = await context.preflightStartupCommon('boot');
  assert.equal(value, true, 'pack-1 startup common must resolve true when the gate is current');
  const rmiChildren = groupChildren(manifest, 'p/RMI');
  assert.equal(rmiChildren.length, 71, 'p/RMI has 71 children in the shipped manifest');
  const rmiKeys = consumerKeysForRecord('p/RMI');
  assert.equal(rmiKeys.length, 71, 'p/RMI has 71 consumer keys in the shipped manifest');
  const uniqKeys = new Set(rmiKeys);
  assert.equal(uniqKeys.size, 66, 'p/RMI has 66 unique srcs in the shipped manifest');
  // Boot keeps the S07-V01 touch strip and the S19-01 p/RMGC bank.
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  assert.ok(renderer.cache.has(touchRec.src), 'cache must hold c/RPT_Touch after boot common');
  const rmgcKeys = consumerKeysForRecord('p/RMGC');
  assert.equal(rmgcKeys.length, 8, 'p/RMGC has 8 children in the shipped manifest');
  for (const k of rmgcKeys) {
    assert.ok(renderer.cache.has(k), `cache must hold p/RMGC key ${k} after boot common`);
  }
  // 1 touch + 8 RMGC in that boot order; no p/RMI fetch is issued by common.
  assert.equal(renderer.fetches.length, 9, 'boot common fetches touch strip plus p/RMGC only, never p/RMI');
  assert.equal(renderer.fetches[0].url, touchRec.src);
  const rmiSrcs = new Set(rmiChildren.map((image) => image.src));
  assert.ok(renderer.fetches.every((f) => !rmiSrcs.has(f.url)), 'no p/RMI fetch may start inside preflightStartupCommon');
  for (const k of uniqKeys) {
    assert.equal(renderer.cache.has(k), false, 'p/RMI key must not be cached before the deferred batch');
  }
  // Fire-and-forget batch (production: started from the title .then at boot).
  loadAppFunctions(['preflightStartupRmiIcons'], context);
  const started = context.preflightStartupRmiIcons();
  assert.equal(started, true, 'deferred p/RMI batch must start for pack 1');
  for (const k of uniqKeys) {
    assert.ok(renderer.cache.has(k), `cache must hold p/RMI key ${k} after the deferred batch`);
  }
  // The first notebook / item-list paint (preflightMenuComposition via
  // resolveNativeMenuAssets.loadUrls) must hit the cache for every p/RMI
  // child with no new fetch. Consumer loop is the production consumer
  // (plain loadImage(url, format), no options).
  const before = renderer.fetches.length;
  for (const item of rmiChildren.map((image) => ({ url: image.src, format: image.format }))) {
    await renderer.loadImage(item.url, item.format);
  }
  assert.equal(renderer.fetches.length, before, 'first notebook p/RMI consumer must hit cache with no fetch');
  // The acquisition popup consumer (resolveAcquisitionArt, plain keys)
  // must also hit for sampled item ids.
  for (const id of [0, 5, 70]) {
    const item = rmiChildren[id];
    const beforeAcquire = renderer.fetches.length;
    await renderer.loadImage(item.src, item.format);
    assert.equal(renderer.fetches.length, beforeAcquire, `acquisition p/RMI[${id}] consumer must hit cache with no fetch`);
  }
});

test('S07-01: packs 2-6 stay inert (no p/RMI preload, same barrier is inert)', async () => {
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
    loadAppFunctions(['preflightStartupCommon', 'preflightStartupRmiIcons'], context);
    const value = await context.preflightStartupCommon('boot');
    assert.equal(value, null, `pack ${pack} startup common must be inert`);
    const started = context.preflightStartupRmiIcons();
    assert.equal(started, null, `pack ${pack} deferred p/RMI batch must be inert`);
    assert.equal(renderer.cache.size, 0, `pack ${pack} must not populate cache`);
    assert.equal(renderer.fetches.length, 0, `pack ${pack} must not fetch`);
  }
  // Missing renderer / manifest guards: inert null, never a throw (the boot
  // call site runs inside the title .then whose catch would raise the frame
  // error over the title).
  const noRenderer = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren });
  loadAppFunctions(['preflightStartupRmiIcons'], noRenderer);
  assert.equal(noRenderer.preflightStartupRmiIcons(), null, 'missing renderer must be inert (null), not throw');
  const badRenderer = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren, renderer: {} });
  loadAppFunctions(['preflightStartupRmiIcons'], badRenderer);
  assert.equal(badRenderer.preflightStartupRmiIcons(), null, 'renderer without loadImage must be inert');
  const noManifest = vm.createContext({ GAME_PACK: { id: 1 }, manifest: {}, groupChildren, renderer: makeRenderer({ presentation: {} }) });
  loadAppFunctions(['preflightStartupRmiIcons'], noManifest);
  assert.equal(noManifest.preflightStartupRmiIcons(), null, 'manifest without recordByName must be inert');
});

test('S07-01 round 2: a rejected p/RMI fetch leaves preflightStartupCommon resolved and raises no boot error', async () => {
  // Production path: real host preflight with every p/RMI loadImage rejecting
  // (a failed icon / the pack-1 load timeout). At the base this same renderer
  // rejects preflightStartupCommon (66 p/RMI loads in its Promise.all), and
  // boot's .catch -> reportError puts the frame error over the title. After
  // the fix common never awaits p/RMI, so it resolves and boot stays silent.
  const renderer = makeRejectingRenderer({ rejectRmi: true });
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
  const pre = context.preflightStartupCommon('boot');
  let reported = null;
  try {
    await pre;
  } catch (error) {
    if (context.gate.isCurrent('boot')) reported = error;
  }
  assert.equal(reported, null, 'boot must raise no frame error for a rejected p/RMI fetch');
  assert.equal(await pre, true, 'preflightStartupCommon must resolve true when only p/RMI rejects');
  // Touch + p/RMGC still load through common.
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  assert.ok(renderer.cache.has(touchRec.src), 'touch strip must be in cache after common');
  const rmiSrcs = new Set(groupChildren(manifest, 'p/RMI').map((i) => i.src));
  assert.ok(renderer.fetches.every((f) => !rmiSrcs.has(f.url)), 'common must issue no p/RMI request');
  // The deferred batch itself swallows every rejection: it starts, attempts
  // every p/RMI child, and never throws (unhandled rejections would fail
  // this test run).
  loadAppFunctions(['preflightStartupRmiIcons'], context);
  const started = context.preflightStartupRmiIcons();
  assert.equal(started, true, 'deferred p/RMI batch must start even when every icon fetch rejects');
  const rmiAttempts = renderer.fetches.filter((f) => rmiSrcs.has(f.url));
  assert.equal(rmiAttempts.length, 71, 'every p/RMI child is attempted with the consumer key even when all fail');
  await new Promise((resolve) => setTimeout(resolve, 30));
});

test('S07-01 round 2: boot wires the p/RMI batch after the title art preflight, not inside common', () => {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  // Common must not reference the p/RMI bank literal at all: no fetch for it
  // can start before the title art resolves through that path.
  const defs = [
    'async function preflightStartupCommon',
    'function preflightStartupRmiIcons',
  ];
  const idx = defs.map((d) => source.indexOf(d));
  assert.ok(idx.every((i) => i >= 0), 'both boot preflights must be defined');
  // Slice only common's own text (the deferred batch's doc comment cites the
  // 'p/RMI' literal and sits between the two definitions).
  const commonEnd = source.indexOf('/** S07-01:', idx[0]);
  assert.ok(commonEnd > idx[0], 'deferred batch doc comment must follow common');
  const commonBody = source.slice(idx[0], commonEnd);
  assert.ok(!commonBody.includes("'p/RMI'"), 'preflightStartupCommon must not load p/RMI');
  // Boot chains the batch off the title preflight resolution (the production
  // path that guarantees the 66 fetches start only after the title art).
  const titleThen = source.indexOf('preflightStartupTitleArt(token).then(');
  assert.ok(titleThen >= 0, 'boot must chain the title art preflight');
  const titleCatch = source.indexOf('}).catch(', titleThen);
  assert.ok(titleCatch > titleThen, 'title chain must have a catch');
  const chained = source.slice(titleThen, titleCatch);
  assert.ok(chained.includes('preflightStartupRmiIcons()'), 'p/RMI batch must start inside the title .then');
  // The batch's only call site is that chain (definition + one call).
  const calls = source.split('preflightStartupRmiIcons()').length - 1;
  assert.equal(calls, 2, 'preflightStartupRmiIcons must be defined once and called once (in the title .then)');
});

test('S07-01: APK pins loadCommon at boot with p/RMI via MI_LoadImageAll (0x5bf24/0x5bfe8/0x52400/0x6e8b8)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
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
  const blTo = (at) => {
    const w = elf.readUInt32LE(at);
    assert.equal(w >>> 24, 0xeb, `bl at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  // LoadFrame_Process 0x4d6d4 state 2 at 0x4d808 calls loadCommon 0x5bf24.
  assert.equal(blTo(0x4d808), 0x5bf24, 'loader state 2 must call loadCommon');
  // loadCommon 0x5bf24 at 0x5bfe8 calls MI_LoadImageAll 0x52400 for p/RMI
  // (and at 0x5bffc for p/RMKW).
  assert.equal(blTo(0x5bfe8), 0x52400, 'loadCommon must call MI_LoadImageAll for p/RMI');
  assert.equal(blTo(0x5bffc), 0x52400, 'loadCommon must call MI_LoadImageAll for p/RMKW');
  const readStr = (at) => {
    let e = at;
    while (e < at + 32 && elf[e] !== 0) e += 1;
    return elf.subarray(at, e).toString('latin1');
  };
  assert.equal(readStr(0x6e8b8), 'p/RMI');
  assert.equal(readStr(0x6e8c0), 'p/RMKW');
  assert.equal(readStr(0x6e8b0), 'p/RMGC');
  assert.equal(groupChildren(manifest, 'p/RMI').length, 71, 'shipped manifest has 71 p/RMI children');
});
