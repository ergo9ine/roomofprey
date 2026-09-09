// S07-01: a secondary leaf waits only for the banks its own plan draws.
// Native: MenuFrame_select 0x51f54 (addls pc on row: row 1 -> bl
// OptionMenu_init 0x5b4ac at 0x51f98 and b OptionMenu_OnMsgOpen 0x5a908 at
// 0x51fa4; row 2 -> b HelpMenu_OnMsgOpen 0x49b6c at 0x51fac) calls no loader
// on either path; loadCommon 0x5bf24 (loader state 2 at 0x4d808) never loads
// p/RMPF; the only reader of the "p/RMPF" literal (0x6e360) is
// CharInfoMenu_init 0x2f4ec (bl CharInfo_getImgIdx 0x4a5c4 at 0x2f520,
// add r1,#"p/RMPF" at 0x2f534, b MI_LoadImage 0x522ec at 0x2f540), which
// decodes ONE portrait child synchronously per opened character-detail page.
// The port's resolveSecondaryArt loaded all five groups for every leaf, so
// the first title Options/Help open fetched 8 p/RMPF PNGs it never draws.
// Now p/RMPF resolves only when the leaf plan draws a portrait; every drawn
// bank is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadManifest, groupChildren } from '../src/resources/assets.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import * as render from '../src/render/native-secondary-menu.js';
import * as ui from '../src/ui/native-secondary-menu.js';
import * as cat from '../src/resources/catalogs.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });
const catalogs = cat.loadCatalogs(JSON.parse(
  fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8'),
));
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

const rmpfSrcs = new Set(groupChildren(manifest, 'p/RMPF').map((i) => i.src));
assert.equal(groupChildren(manifest, 'p/RMPF').length, 8, 'shipped manifest has 8 p/RMPF children');

function makeRenderer({ hangRmpf = false } = {}) {
  const fetches = [];
  const cache = new Map();
  return {
    fetches, cache,
    font: { drawGlyph() {} },
    loadImage(url, format, options = {}) {
      fetches.push(url);
      if (cache.has(url)) return Promise.resolve(cache.get(url));
      if (hangRmpf && rmpfSrcs.has(url)) return new Promise(() => {}); // never settles
      const canvas = { width: 1, height: 1 };
      cache.set(url, canvas);
      return Promise.resolve(canvas);
    },
  };
}

function contextFor(renderer, plans) {
  const c = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest, renderer,
    MENU_IMAGE_LOAD_CONCURRENCY: 8,
    childItems: (name) => groupChildren(manifest, name).map((image) => ({ url: image.src, format: image.format })),
    secondary: { kind: 'options', phase: 'nogame', owner: { isLive: () => true } },
    buildSecondaryPlan: () => plans.current,
    secondaryRenderPoint: () => null,
    isLiveFor: () => true,
    notifyPreflightFailure: (m) => { c.__failures.push(m); },
  });
  c.__failures = [];
  vm.runInContext(extractHostFunctions(source, [
    'loadMenuImagesBounded', 'resolveSecondaryArt', 'assertSecondaryArtReady', 'prepareSecondaryOverlay',
  ]).source, c);
  return c;
}

const plans = { current: null };
{
  const leaf = ui.createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame' });
  plans.options = render.optionsPlan(leaf, new Array(15).fill('x'), null, { packId: 1 });
}
plans.help = render.helpPlan(ui.createHelpMenu({ phase: 'nogame' }));
{
  const charStates = new Array(25).fill(0); charStates[0] = 1;
  const rows = ui.buildCharacterRows(charStates, catalogs);
  const detail = ui.createCharacterDetail({ row: rows[0].row, listIndex: 0, page: 0, catalogs, revision: 1 });
  plans.charDetail = render.characterDetailPlan(detail);
}
const drawsPortrait = (plan) => plan.ops.some((op) => op?.art === 'p/RMPF');
assert.equal(drawsPortrait(plans.options), false, 'options plan never draws p/RMPF');
assert.equal(drawsPortrait(plans.help), false, 'help plan never draws p/RMPF');
assert.equal(drawsPortrait(plans.charDetail), true, 'character-detail plan draws p/RMPF');

const rmpfFetches = (renderer) => renderer.fetches.filter((u) => rmpfSrcs.has(u));

test('S07-01: opening title Options first fetches no p/RMPF and never waits for one', async () => {
  const renderer = makeRenderer({ hangRmpf: true });
  const c = contextFor(renderer, plans);
  plans.current = plans.options;
  const ready = await Promise.race([
    c.prepareSecondaryOverlay(),
    new Promise((resolve, reject) => setTimeout(() => reject(new Error('options prepare waited for p/RMPF')), 2000)),
  ]);
  assert.equal(ready.status, 'ready', 'options leaf must be ready without any p/RMPF response');
  assert.equal(rmpfFetches(renderer).length, 0, 'options open must issue no p/RMPF request');
  assert.equal(Array.isArray(ready.groups['p/RMPF']), true, 'options groups carry an empty portrait bank');
  assert.equal(ready.groups['p/RMPF'].length, 0, 'options portrait bank is empty');
  assert.deepEqual(c.__failures, []);
});

test('S07-01: opening title Help first fetches no p/RMPF', async () => {
  const renderer = makeRenderer();
  const c = contextFor(renderer, plans);
  plans.current = plans.help;
  const ready = await c.prepareSecondaryOverlay();
  assert.equal(ready.status, 'ready');
  assert.equal(rmpfFetches(renderer).length, 0, 'help open must issue no p/RMPF request');
  assert.equal(ready.groups['p/RMPF'].length, 0, 'help portrait bank is empty');
  // preflight over the fresh plan passes with the empty bank (nothing drawn).
  assert.equal(renderer.fetches.length > 0, true, 'leaf still resolves its drawn banks');
});

test('S07-01: the character-detail page still resolves and draws its portrait', async () => {
  const renderer = makeRenderer();
  const c = contextFor(renderer, plans);
  plans.current = plans.charDetail;
  const ready = await c.prepareSecondaryOverlay();
  assert.equal(ready.status, 'ready');
  assert.equal(rmpfFetches(renderer).length, 8, 'character-detail resolves all 8 portrait children');
  const portraitOp = ready.plan.ops.find((op) => op.op === 'image' && op.art === 'p/RMPF');
  assert.ok(portraitOp, 'character-detail plan draws its portrait');
  assert.ok(ready.groups['p/RMPF'][portraitOp.child], `portrait child ${portraitOp.child} must be loaded`);
});

test('S07-01: pack-1 help leaf waits only for its own bank (c/RPT1) and skips other banks', async () => {
  const renderer = makeRenderer();
  const rmSrcs = new Map();
  for (const name of ['p/RMGC', 'p/RMGM', 'p/RMKW', 'p/RMPF', 'c/RPT1']) {
    rmSrcs.set(name, new Set(groupChildren(manifest, name).map((i) => i.src)));
  }
  const c = contextFor(renderer, plans);
  plans.current = plans.help;
  const ready = await c.prepareSecondaryOverlay();
  assert.equal(ready.status, 'ready');
  // Help draws only c/RPT1 (body-lines + cancel glyph via image op); other
  // banks must not be fetched.
  for (const name of ['p/RMGC', 'p/RMGM', 'p/RMKW']) {
    const hits = renderer.fetches.filter((u) => rmSrcs.get(name).has(u));
    assert.equal(hits.length, 0, `help leaf must not fetch ${name}`);
  }
  assert.equal(ready.groups['p/RMGC'].length, 0, 'omitted p/RMGC is empty');
  assert.equal(ready.groups['p/RMGM'].length, 0, 'omitted p/RMGM is empty');
  assert.equal(ready.groups['p/RMKW'].length, 0, 'omitted p/RMKW is empty');
  assert.ok(ready.groups['c/RPT1'].length > 0, 'help leaf loads c/RPT1');
});

test('S07-01: Packs 2-6 keep resolving all five groups for the same options plan', async () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const renderer = makeRenderer();
    const leaf = ui.createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame' });
    const optPlan = render.optionsPlan(leaf, new Array(15).fill('x'), null, { packId });
    const c = vm.createContext({
      GAME_PACK: { id: packId },
      manifest, renderer,
      MENU_IMAGE_LOAD_CONCURRENCY: 8,
      childItems: (name) => groupChildren(manifest, name).map((image) => ({ url: image.src, format: image.format })),
    });
    vm.runInContext(extractHostFunctions(source, ['loadMenuImagesBounded', 'resolveSecondaryArt']).source, c);
    const groups = await c.resolveSecondaryArt(optPlan);
    assert.equal(groups['p/RMGC'].length, groupChildren(manifest, 'p/RMGC').length, `pack ${packId} p/RMGC must be full`);
    assert.equal(groups['p/RMGM'].length, groupChildren(manifest, 'p/RMGM').length, `pack ${packId} p/RMGM must be full`);
    assert.equal(groups['p/RMKW'].length, groupChildren(manifest, 'p/RMKW').length, `pack ${packId} p/RMKW must be full`);
    assert.equal(groups['p/RMPF'].length, 8, `pack ${packId} p/RMPF must be full even for an options plan`);
    assert.equal(groups['c/RPT1'].length, groupChildren(manifest, 'c/RPT1').length, `pack ${packId} c/RPT1 must be full`);
    // No-arg call also keeps all five groups for Packs 2-6.
    const noArg = await c.resolveSecondaryArt();
    assert.equal(noArg['p/RMPF'].length, 8, `pack ${packId} no-arg p/RMPF must be full`);
  }
});

test('S07-01: mid-await char-list -> char-detail loads the portrait without a false preflight failure', async () => {
  const owner = ui.createMenuOwner('char-race');
  const charStates = new Array(25).fill(0); charStates[0] = 1;
  const rows = ui.buildCharacterRows(charStates, catalogs);
  const leaf = ui.withOwner(ui.createCharacterList({ rows }), owner, 0);
  const detail = ui.createCharacterDetail({ row: rows[0].row, listIndex: 0, page: 0, catalogs, portraitCount: 8 });
  let releaseRmgc;
  const rmgcGate = new Promise((r) => { releaseRmgc = r; });
  const rmgcFirst = groupChildren(manifest, 'p/RMGC')[0].src;
  const c = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    MENU_IMAGE_LOAD_CONCURRENCY: 8,
    childItems: (name) => groupChildren(manifest, name).map((image) => ({ url: image.src, format: image.format })),
    renderer: {
      font: { drawGlyph() {} },
      async loadImage(url) {
        if (url === rmgcFirst) await rmgcGate;
        return { width: 1, height: 1 };
      },
    },
    secondary: { kind: 'char', phase: 'ingame', owner, leaf, detail: null, renderPoint: null },
    secondaryRenderPoint: () => null,
    isLiveFor: ui.isLiveFor,
    characterDetailPlan: render.characterDetailPlan,
    characterListPlan: render.characterListPlan,
    session: { nativeCheckColorPrv: false },
    notifyPreflightFailure: (m) => c.__failures.push(m),
    console: { error() {} },
  });
  c.__failures = [];
  vm.runInContext(extractHostFunctions(source, [
    'loadMenuImagesBounded', 'resolveSecondaryArt', 'buildSecondaryPlan', 'assertSecondaryArtReady', 'prepareSecondaryOverlay',
  ]).source, c);
  const pending = c.prepareSecondaryOverlay();
  // While resolveSecondaryArt(char-list) is awaiting p/RMGC, open the detail in place.
  ui.advanceOwner(owner);
  c.secondary.detail = ui.restampState(detail, owner);
  releaseRmgc();
  const result = await pending;
  assert.equal(result.status, 'ready', 'mid-await transition must resolve the portrait bank and be ready');
  assert.deepEqual(c.__failures, [], 'mid-await transition must not raise a false preflight failure');
  assert.ok(result.plan.ops.some((op) => op.art === 'p/RMPF'), 're-checked plan draws p/RMPF');
  assert.ok(result.groups['p/RMPF'].length === 8, 'portrait bank survives the re-resolve');
});

test('S07-01: APK pins the portrait-on-demand rule (0x51f54/0x5b4ac/0x5a908/0x49b6c/0x2f4ec/0x522ec/0x6e360)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) { t.skip('roomofprey1_64bit_v6.apk absent'); return; }
  const apkBytes = fs.readFileSync(apkPath);
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  let elf = null;
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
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
  const word = (at) => elf.readUInt32LE(at);
  const bTo = (at, opcode = 0xeb) => {
    const w = word(at);
    assert.equal(w >>> 24, opcode, `branch at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  // MenuFrame_select 0x51f54: row 1 -> OptionMenu_init + OptionMenu_OnMsgOpen;
  // row 2 -> HelpMenu_OnMsgOpen. Neither path calls a loader.
  assert.equal(bTo(0x51f98), 0x5b4ac, 'row 1 must call OptionMenu_init');
  assert.equal(bTo(0x51fa4, 0xea), 0x5a908, 'row 1 must branch to OptionMenu_OnMsgOpen');
  assert.equal(bTo(0x51fac, 0xea), 0x49b6c, 'row 2 must branch to HelpMenu_OnMsgOpen');
  // CharInfoMenu_init 0x2f4ec is the sole p/RMPF reader: ONE child per page.
  assert.equal(bTo(0x2f520), 0x4a5c4, 'CharInfoMenu_init must call CharInfo_getImgIdx');
  assert.equal(bTo(0x2f540, 0xea), 0x522ec, 'CharInfoMenu_init must tail-call MI_LoadImage');
  const readStr = (at) => {
    let e = at;
    while (e < at + 32 && elf[e] !== 0) e += 1;
    return elf.subarray(at, e).toString('latin1');
  };
  assert.equal(readStr(0x6e360), 'p/RMPF', 'the sole p/RMPF literal');
  assert.equal(groupChildren(manifest, 'p/RMPF').length, 8, 'shipped manifest has 8 p/RMPF children');
});
