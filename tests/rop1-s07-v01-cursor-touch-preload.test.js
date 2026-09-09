// S07-V01: loader-6 tick loads cursor banks + HUD touch before the first room paint.
// Native: LoadFrame_Process 0x4d6d4 state 2 0x4d808 calls loadCommon 0x5bf24 (GM_LoadImage 0x40ecc 'c/RPT_Touch');
//   state 6 0x4d774 calls Cursor_loadCursor 0x31bec (SS_LoadSpriteColl 0x5d8e4 for c/_SPR_C_0+c/_IMG_C_0 and c/_SPR_C_1+c/_IMG_C_1)
//   and loadGameEtc 0x5bebc (Gbm_CreateGbmData/MI_LoadImageAll for p/RMNI,p/RMNT,p/_IMG_G_UI) before onMsgLoadMap 0x50bfc.
// Port: preflightStartupCommon (c/RPT_Touch) and preflightNativeCursorLoad (c/_IMG_C_0/c/_IMG_C_1) resolve the same
//   cache keys/options as the consumers (Renderer.loadCursor renderer.js:574/580 and HUD strip renderer.js:1126) inside
//   the existing barriers, so the first room paint and the foot-cursor paint hit the cache with no fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadManifest, singleImage, groupChildren } from '../src/resources/assets.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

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

function makeDelayedRenderer({ presentation = {}, touchSrc } = {}) {
  const cache = new Map();
  const fetches = [];
  let releaseTouch;
  const touchDelayed = new Promise((resolve) => { releaseTouch = resolve; });
  const renderer = {
    cache,
    fetches,
    presentation,
    releaseTouch,
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return cache.get(key);
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      const p = (async () => {
        if (url === touchSrc) await touchDelayed;
        const canvas = { width: 1, height: 1, __key: key };
        return canvas;
      })();
      cache.set(key, p);
      return p;
    },
  };
  return renderer;
}

function expectedKeysForRecord(name, renderer) {
  const record = manifest.recordByName.get(name);
  assert.ok(record, `manifest record ${name} must exist`);
  return (record.imageIds ?? []).map((id) => {
    const img = manifest.imageById.get(id);
    assert.ok(img, `image ${id} for ${name} must exist`);
    // consumer keys: cursor uses {nativeRgb565: !presentation}, others use no options
    if (name === 'c/_IMG_C_0' || name === 'c/_IMG_C_1') {
      const nativeRgb565 = !!renderer.presentation ? false : true;
      const nativePng565 = img.format === 'png' && nativeRgb565;
      return `${img.src}${nativePng565 ? '::native-png-565' : ''}`;
    }
    return img.src;
  });
}

function loadAppFunctions(names, context) {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const extracted = extractHostFunctions(source, names).source;
  vm.runInContext(extracted, context);
  return context;
}

test('S07-V01: pack1 startup common preloads c/RPT_Touch with HUD consumer key (loadCommon 0x5bf24)', async () => {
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
  // production path: real host preflight
  await context.preflightStartupCommon('boot');
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  const expectedKey = touchRec.src; // no options => plain src
  assert.ok(renderer.cache.has(expectedKey), `cache must hold c/RPT_Touch key ${expectedKey} after startup common preflight`);
  // S19-01: loadCommon 0x5bf24 also decodes p/RMGC (8 children); boot now
  // preloads 1 touch strip + 8 page-end/notebook arrow children.
  // S07-01 round 2: loadCommon 0x5bf24 also decodes p/RMI (71 children, 66
  // unique srcs) via MI_LoadImageAll 0x52400 at 0x5bfe8, but the port runs
  // those loads as a fire-and-forget batch (preflightStartupRmiIcons) that
  // starts only after the title art preflight resolves, NOT inside this
  // Promise.all: a failed icon must not reject the boot preflight (whose
  // caller would raise the frame error over the title) and the 66 fetches
  // must not compete with the title art. So this barrier still fetches
  // exactly 9 here (1 touch strip + 8 p/RMGC children).
  assert.equal(renderer.fetches.length, 9, 'touch strip plus 8 p/RMGC children; p/RMI runs deferred after the title art');
  assert.equal(renderer.fetches[0].url, touchRec.src);
  assert.equal(renderer.fetches[0].format, touchRec.format);
  // first room HUD load hits cache (no new fetch)
  const before = renderer.fetches.length;
  await renderer.loadImage(touchRec.src, touchRec.format);
  assert.equal(renderer.fetches.length, before, 'HUD strip consumer must hit cache with no fetch');
});

test('S07-V01: pack1 loader-6 barrier preloads both cursor banks with exact loadCursor keys (Cursor_loadCursor 0x31bec)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer,
  });
  loadAppFunctions(['preflightNativeCursorLoad'], context);
  const result = context.preflightNativeCursorLoad();
  assert.ok(result && typeof result.then === 'function', 'pack1 cursor preload must return a promise');
  await result;
  const keys0 = expectedKeysForRecord('c/_IMG_C_0', renderer);
  const keys1 = expectedKeysForRecord('c/_IMG_C_1', renderer);
  assert.equal(keys0.length, 7, 'c/_IMG_C_0 has 7 children in shipped manifest');
  assert.equal(keys1.length, 6, 'c/_IMG_C_1 has 6 children in shipped manifest');
  for (const k of [...keys0, ...keys1]) {
    assert.ok(renderer.cache.has(k), `cache must hold cursor key ${k} after loader-6 barrier`);
  }
  // verify foot bank was preloaded (first foot paint would otherwise fetch)
  // simulate a foot-cursor loadCursor request: load same keys again => no new fetch
  const before = renderer.fetches.length;
  for (const k of keys1) {
    // find src for k (strip suffix if any)
    const src = k.split('::')[0];
    // consumer would pass nativeRgb565:false (presentation truthy) => no suffix
    await renderer.loadImage(src, 'png', { nativeRgb565: false });
  }
  assert.equal(renderer.fetches.length, before, 'foot-cursor consumer must hit cache with no fetch');
  // also verify examine bank hits
  for (const k of keys0) {
    const src = k.split('::')[0];
    await renderer.loadImage(src, 'png', { nativeRgb565: false });
  }
  assert.equal(renderer.fetches.length, before, 'examine-cursor consumer must hit cache with no fetch');
});

test('S07-V01: packs 2-6 are unchanged (no preload, same barrier is inert)', async () => {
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

test('S07-V01: cursor preload uses the exact nativeRgb565 option of Renderer.loadCursor (png suffix matches)', async () => {
  // When presentation is truthy (production pack1), nativeRgb565 is false => no suffix.
  // The preload must compute !presentation, not a hardcoded true, or the room would re-fetch.
  const rendererTruthy = makeRenderer({ presentation: { present: () => true } });
  const ctxTruthy = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer: rendererTruthy,
  });
  loadAppFunctions(['preflightNativeCursorLoad'], ctxTruthy);
  await ctxTruthy.preflightNativeCursorLoad();
  // all cursor fetches with presentation truthy must have nativeRgb565 false
  const cursorFetches = rendererTruthy.fetches.filter(f => {
    const rec0 = manifest.recordByName.get('c/_IMG_C_0');
    const rec1 = manifest.recordByName.get('c/_IMG_C_1');
    const srcs = new Set([...rec0.imageIds, ...rec1.imageIds].map(id => manifest.imageById.get(id).src));
    return srcs.has(f.url);
  });
  assert.ok(cursorFetches.length > 0, 'cursor fetches must exist');
  for (const f of cursorFetches) {
    assert.equal(f.options.nativeRgb565, false, 'with presentation truthy the consumer key has no png-565 suffix');
    assert.ok(!f.key.includes('::native-png-565'), 'key must not carry suffix when presentation is truthy');
  }

  // When presentation is falsy (headless harness without native565), nativeRgb565 is true => suffix present,
  // and the consumer (Renderer.loadCursor with !presentation) would request the suffixed key.
  const rendererFalsy = makeRenderer({ presentation: null });
  const ctxFalsy = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer: rendererFalsy,
  });
  loadAppFunctions(['preflightNativeCursorLoad'], ctxFalsy);
  await ctxFalsy.preflightNativeCursorLoad();
  const cursorFetchesFalsy = rendererFalsy.fetches.filter(f => {
    const rec0 = manifest.recordByName.get('c/_IMG_C_0');
    const rec1 = manifest.recordByName.get('c/_IMG_C_1');
    const srcs = new Set([...rec0.imageIds, ...rec1.imageIds].map(id => manifest.imageById.get(id).src));
    return srcs.has(f.url);
  });
  assert.ok(cursorFetchesFalsy.length > 0, 'cursor fetches (falsy) must exist');
  for (const f of cursorFetchesFalsy) {
    assert.equal(f.options.nativeRgb565, true, 'with presentation falsy the consumer key carries png-565 suffix');
    assert.ok(f.key.includes('::native-png-565'), 'key must carry suffix when presentation is falsy');
  }
});

test('S07-V01: pack1 loader-6 barrier preloads loadGameEtc records with consumer keys (loadGameEtc 0x5bebc)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer,
  });
  loadAppFunctions(['preflightNativeCursorLoad'], context);
  await context.preflightNativeCursorLoad();
  // loadGameEtc 0x5bebc (literals 0x5bf08..0x5bf20 -> 0x6e840 p/RMNI, 0x6e848 p/RMNT, 0x6e850 p/_IMG_G_UI)
  // is drawn by the port from the same cache with no options (menu preflight src/app.js:12763,
  // HUD ui src/render/renderer.js:1123): every child key must already be resident.
  for (const name of ['p/RMNI', 'p/RMNT', 'p/_IMG_G_UI']) {
    const keys = expectedKeysForRecord(name, renderer);
    assert.ok(keys.length > 0, `${name} must have children in shipped manifest`);
    for (const k of keys) {
      assert.ok(renderer.cache.has(k), `cache must hold ${name} key ${k} after loader-6 barrier`);
    }
    const srcs = new Set(keys.map((k) => k.split('::')[0]));
    const rec = manifest.recordByName.get(name);
    const formats = new Set(rec.imageIds.map((id) => manifest.imageById.get(id).format));
    const before = renderer.fetches.length;
    for (const id of rec.imageIds) {
      const image = manifest.imageById.get(id);
      assert.ok(srcs.has(image.src), `consumer url ${image.src} for ${name} must be among preloaded keys`);
      await renderer.loadImage(image.src, image.format);
    }
    assert.equal(renderer.fetches.length, before, `${name} consumer must hit cache with no fetch`);
    assert.equal(formats.size >= 1, true);
  }
});

test('S07-V01: barriers wire the preloads beside (not inside) the title preflight', () => {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  // Boot wires the startup common preflight beside splash/title; processEffects
  // queues the cursor preflight into the same loader-6 barrier as the map load.
  assert.match(source, /preflightStartupCommon\(token\)/, 'boot must call preflightStartupCommon');
  assert.match(source, /queueNativeFrameLoad\(effectsSession, token, preflightNativeCursorLoad\(\)\)/, 'mapEnter barrier must queue preflightNativeCursorLoad');
  assert.match(source, /queueNativeFrameLoad\(effectsSession, token, preflightNativeMapLoad\(effect\.mapId\)\)/, 'mapEnter barrier must keep preflightNativeMapLoad');
  // The title preflight body stays apart from the new preloads (r25-S20-fix owns its calls).
  const titleBody = source.slice(source.indexOf('async function preflightStartupTitleArt'));
  const titleEnd = titleBody.indexOf('return true;\n}\n');
  const titleFn = titleBody.slice(0, titleEnd);
  assert.ok(!titleFn.includes("'c/RPT_Touch'"), 'preflightStartupTitleArt must not load c/RPT_Touch');
  assert.ok(!titleFn.includes('_IMG_C_0') && !titleFn.includes('_IMG_C_1'), 'preflightStartupTitleArt must not load cursor banks');
  // S07-V01 fix2: boot no longer uses splashLive gate for the touch preflight; the join is via gate only.
  const bootTouch = source.slice(source.indexOf('loadCommon c/RPT_Touch preflight beside'));
  assert.ok(!bootTouch.includes("splashLive(token)) return;"), 'boot touch preflight must not use the dead splashLive .then gate');
  assert.match(source, /if \(!gate\.isCurrent\(token\)\) return null;/, 'preflightStartupCommon must gate on gate.isCurrent, not splashLive');
});

test('S07-V01: slow c/RPT_Touch completing after splash->title handoff does not surface a false fatal (handoffSplashToTitle 0x4d808 family)', async () => {
  // Production path: preflightStartupCommon with a faithful splashLive that mirrors src/app.js splashLive
  // (splash !== null && !splash.retired && screen === 'splash' && gate.isCurrent). handoff sets splash=null
  // and screen='title' without advancing the gate, so splashLive flips false while gate.isCurrent stays true.
  // The fixed preflight must resolve (not throw startup-splash superseded) and boot's reportError must stay silent,
  // leaving #frame-error.hidden true and the title functional.
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  const renderer = makeDelayedRenderer({ presentation: {}, touchSrc: touchRec.src });
  let splash = { retired: false };
  let screen = 'splash';
  const gate = { isCurrent: (token) => token === 1 };
  const splashLive = (token) => splash !== null && !splash.retired && screen === 'splash' && gate.isCurrent(token);
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate,
    splashLive,
  });
  loadAppFunctions(['preflightStartupCommon'], context);
  const pre = context.preflightStartupCommon(1);
  // handoffSplashToTitle performs splash=null; screen='title' before the fetch resolves
  splash = null;
  screen = 'title';
  renderer.releaseTouch();
  // At the base this rejected with Error('startup-splash superseded') and boot's
  // gate.isCurrent-gated reportError surfaced #status="오류: startup-splash superseded" with
  // #frame-error.hidden=false on a healthy title. The fix resolves cleanly (true) or is silent.
  const value = await pre;
  assert.equal(value, true, 'preflight must resolve true when gate is still current after handoff (no superseded throw)');
  assert.ok(renderer.cache.has(touchRec.src), 'touch strip must be in cache after delayed resolve');
  // Simulate boot catch: reportError only on rejection gated by gate.isCurrent. No rejection => no #frame-error.
  let reported = null;
  try {
    await pre;
  } catch (error) {
    if (gate.isCurrent(1)) reported = error;
  }
  assert.equal(reported, null, 'boot must not report startup-splash superseded as fatal after healthy handoff');
});

test('S07-V01: gate-superseded touch preflight returns null silently instead of throwing (boot catch stays silent)', async () => {
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  const renderer = makeDelayedRenderer({ presentation: {}, touchSrc: touchRec.src });
  const gate = { isCurrent: (token) => token === 1 };
  const splashLive = (token) => token === 1;
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate,
    splashLive,
  });
  loadAppFunctions(['preflightStartupCommon'], context);
  const pre = context.preflightStartupCommon(1);
  // Supersede the token while the fetch is pending (next boot/generation)
  renderer.releaseTouch();
  // Re-create with superseded gate: need a fresh token mismatch
  // Use a second call where gate.isCurrent is false for the token
  const gate2 = { isCurrent: (token) => false };
  const ctx2 = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate: gate2,
    splashLive,
  });
  // Direct call with superseded gate after load: should return null, not throw
  const renderer2 = makeDelayedRenderer({ presentation: {}, touchSrc: touchRec.src });
  const ctx3 = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer: renderer2,
    gate: gate2,
    splashLive,
  });
  loadAppFunctions(['preflightStartupCommon'], ctx3);
  const p = ctx3.preflightStartupCommon(1);
  renderer2.releaseTouch();
  const v = await p;
  assert.equal(v, null, 'gate-superseded preflight must return null silently');
});

test('S07-V01: slow c/RPT_Touch is joined by the loader-6 barrier via renderer.cache (no first-room stall, zero fetch on HUD/foot paint)', async () => {
  // Production path: preflightNativeCursorLoad inside the loader-6 barrier (processEffects mapEnter ->
  // queueNativeFrameLoad -> nativeFrameLoadBarrier). The barrier must await a still-in-flight boot
  // c/RPT_Touch load without re-fetching, and the first room HUD + foot-cursor paints must hit the cache.
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  const renderer = makeDelayedRenderer({ presentation: {}, touchSrc: touchRec.src });
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer,
  });
  loadAppFunctions(['preflightNativeCursorLoad'], context);
  // Boot has already started c/RPT_Touch (still pending)
  const bootTouch = renderer.loadImage(touchRec.src, touchRec.format);
  assert.equal(renderer.fetches.length, 1, 'boot must have started exactly one touch fetch');
  // Loader-6 barrier runs while touch is pending
  const barrier = context.preflightNativeCursorLoad();
  assert.ok(barrier && typeof barrier.then === 'function', 'loader-6 barrier must return a promise for pack 1');
  let barrierSettled = false;
  barrier.then(() => { barrierSettled = true; }, () => { barrierSettled = true; });
  // Give microtasks a chance: cursor/etc loads are immediate, touch is delayed.
  // At the base the barrier settled immediately (without joining touch); the fix keeps it pending.
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(barrierSettled, false, 'loader-6 barrier must not settle before the delayed c/RPT_Touch resolves (join via cache)');
  assert.equal(renderer.fetches.filter((f) => f.url === touchRec.src).length, 1, 'barrier must join the same cached promise without re-fetching');
  renderer.releaseTouch();
  await barrier;
  await bootTouch;
  assert.equal(barrierSettled, true, 'barrier must settle after touch resolves');
  // End-to-end mapEnter barrier + Renderer cache hit: first room HUD + foot-cursor paints are zero-fetch.
  const touchKeys = [touchRec.src];
  for (const k of touchKeys) assert.ok(renderer.cache.has(k), `cache must hold HUD key ${k} after barrier`);
  const before = renderer.fetches.length;
  await renderer.loadImage(touchRec.src, touchRec.format);
  assert.equal(renderer.fetches.length, before, 'first room HUD strip must hit cache with no fetch after barrier join');
  const keys1 = expectedKeysForRecord('c/_IMG_C_1', renderer);
  for (const k of keys1) {
    assert.ok(renderer.cache.has(k), `cache must hold cursor key ${k} after loader-6 barrier with join`);
    const src = k.split('::')[0];
    await renderer.loadImage(src, 'png', { nativeRgb565: false });
  }
  assert.equal(renderer.fetches.length, before, 'foot-cursor consumer must hit cache with no fetch after barrier join (nativeRgb565 false with presentation)');
});

test('S07-V01: preflightNativeCursorLoad guards renderer/manifest readiness (queueEntryRecordLoad sibling)', async () => {
  // Production path: preflightNativeCursorLoad must return null instead of throwing when renderer or manifest is not ready.
  // At the base it dereferenced renderer.presentation and manifest.recordByName without guards.
  const noRenderer = vm.createContext({ GAME_PACK: { id: 1 }, manifest });
  loadAppFunctions(['preflightNativeCursorLoad'], noRenderer);
  assert.equal(noRenderer.preflightNativeCursorLoad(), null, 'missing renderer must be inert (null), not throw');
  const badRenderer = vm.createContext({ GAME_PACK: { id: 1 }, manifest, renderer: {} });
  loadAppFunctions(['preflightNativeCursorLoad'], badRenderer);
  assert.equal(badRenderer.preflightNativeCursorLoad(), null, 'renderer without loadImage must be inert');
  const noManifest = vm.createContext({ GAME_PACK: { id: 1 }, manifest: {}, renderer: makeRenderer({ presentation: {} }) });
  loadAppFunctions(['preflightNativeCursorLoad'], noManifest);
  assert.equal(noManifest.preflightNativeCursorLoad(), null, 'manifest without recordByName must be inert');
});
