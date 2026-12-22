import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { crc32 } from 'node:zlib';
import { buildRop6Review, main, ROP6_REVIEW_FORMAT, ROP6_REVIEW_USAGE } from '../../../tools/diff-harness/rop6_review.mjs';
import { loadPopupDiagnostics } from '../../../tools/diff-harness/rop6_review_diagnostics.mjs';
import { renderRop6Review } from '../../../tools/diff-harness/rop6_review_report.mjs';

const REVIEW_SCRIPT = fileURLToPath(new URL('../../../tools/diff-harness/rop6_review.mjs', import.meta.url));
/** @param {any} t test context @returns {string} fresh temp directory */
function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rop6-review-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
/** @param {string[]} args arguments for the review script @returns {any} spawn result */
function runCli(args) { return spawnSync(process.execPath, [REVIEW_SCRIPT, ...args], { encoding: 'utf8' }); }
/** @param {string} html rendered report @returns {any} parsed embedded data */
function embeddedData(html) {
  const marker = '<script type="application/json" id="rop6-data">';
  const start = html.indexOf(marker);
  const end = html.indexOf('</script>', start + marker.length);
  assert.notEqual(start, -1); assert.notEqual(end, -1);
  return JSON.parse(html.slice(start + marker.length, end));
}
/** @param {string} html rendered report @returns {string} html without the embedded data block */
function outsideEmbeddedData(html) {
  const marker = '<script type="application/json" id="rop6-data">';
  const start = html.indexOf(marker);
  const end = html.indexOf('</script>', start + marker.length);
  assert.notEqual(start, -1); assert.notEqual(end, -1);
  return `${html.slice(0, start)}${html.slice(end)}`;
}
/** @param {string} type chunk type @param {Buffer} data chunk data @returns {Buffer} png chunk */
function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBytes = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])) >>> 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}
/** @param {number[]} [idat] idat payload bytes @returns {Buffer} structurally valid png at the surface size */
function validPng(idat = [1, 2, 3]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1280, 0);
  ihdr.writeUInt32BE(768, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', Buffer.from(idat)), pngChunk('IEND', Buffer.alloc(0))]);
}
const POPUP_IDS = Object.freeze(['ok', 'yn', 'bronze', 'silver', 'gold', 'points', 'cap', 'negative']);
const POPUP_TICKS = Object.freeze([1, 5, 8, 9, 10, 12, 16, 30, 45, 46, 50, 53, 54]);
const POPUP_OPS = Object.freeze({
  ok: [5, 6, 7, 8, 8, 8, 9, 6, 6, 4, 4, 4, 1],
  yn: [6, 7, 8, 9, 9, 9, 9, 6, 6, 4, 4, 4, 1],
  bronze: [8, 9, 10, 12, 12, 12, 14, 10, 10, 8, 8, 8, 2],
  silver: [8, 9, 10, 12, 12, 12, 14, 10, 10, 8, 8, 8, 2],
  gold: [8, 9, 10, 12, 12, 12, 14, 10, 10, 8, 8, 8, 2],
  points: [13, 14, 15, 17, 17, 17, 18, 15, 15, 7, 7, 7, 2],
  cap: [15, 16, 17, 19, 19, 19, 20, 17, 17, 7, 7, 7, 2],
  negative: [10, 11, 12, 14, 14, 14, 15, 12, 12, 7, 7, 7, 2],
});
const POPUP_READS = Object.freeze([
  'popup/popup.json',
  ...POPUP_IDS.flatMap((id) => [`popup/${id}.native.png`, `popup/${id}.web.png`]),
]);
/** @returns {any} fresh popup document with its png bytes by canonical path */
function popupSample() {
  const pngs = new Map();
  const cases = POPUP_IDS.map((id, index) => {
    const png = validPng([index + 1, 2, 3]);
    const sha256 = createHash('sha256').update(png).digest('hex');
    pngs.set(`popup/${id}.native.png`, png);
    pngs.set(`popup/${id}.web.png`, png);
    const frames = POPUP_TICKS.map((tick, tickIndex) => ({
      tick, nativeOps: POPUP_OPS[id][tickIndex], webOps: POPUP_OPS[id][tickIndex], rawDiffPixels: 0,
    }));
    return {
      id, nativeFile: `${id}.native.png`, webFile: `${id}.web.png`,
      nativePngSha256: sha256, webPngSha256: sha256, frames, rawDiffPixels: 0,
    };
  });
  const doc = {
    format: 'rop6-popup-review-v1',
    ok: true,
    ticks: [...POPUP_TICKS],
    elfSha256: {
      theater: '5579f07661438243aa19ca02af8fd28e68f5b6d34eedcb39774edef542ac72a6',
      original: '4a6c17d30ed8ebfd4829195be01f3cae22d259d8664eff9e790a21026aa595d9',
    },
    caseCount: 8,
    frameCount: 104,
    nativeOpsByVariant: { theater: 1010, original: 1010 },
    totalRawDiffPixels: 0,
    cases,
  };
  return { doc, pngs };
}
/** @returns {any} expected popup summary for the sample cases */
function expectedPopup() {
  return {
    caseCount: 8,
    frameCount: 104,
    nativeOps: 1010,
    rawDiffPixels: 0,
    cases: POPUP_IDS.map((id) => ({
      id,
      frameCount: 13,
      nativeOps: POPUP_OPS[id].reduce((sum, ops) => sum + ops, 0),
      rawDiffPixels: 0,
      native: `popup/${id}.native.png`,
      web: `popup/${id}.web.png`,
    })),
  };
}
/** @param {any} doc popup document @param {Map<string, Buffer>} pngs png bytes by canonical path @returns {any} recording confined reader stub */
function popupStub(doc, pngs) {
  const stub = { reads: [], errors: [] };
  stub.readJson = (rel, label) => {
    stub.reads.push(rel);
    if (rel === 'popup/popup.json') return doc;
    stub.errors.push(`${label} is missing`);
    return undefined;
  };
  stub.readPng = (rel, label) => {
    stub.reads.push(rel);
    const png = pngs.get(rel);
    if (png === undefined) stub.errors.push(`${label} is missing`);
    return png ?? null;
  };
  stub.error = (message) => { stub.errors.push(message); };
  return stub;
}
/** @param {any} t test context @returns {string} review directory with an empty visual screens list */
function episodeTickReview(t) {
  const dir = tempDir(t);
  const review = path.join(dir, 'review');
  fs.mkdirSync(path.join(review, 'visual'), { recursive: true });
  const report = {
    format: 'rop6-visual-parity-v1',
    minSsim: 0.92,
    viewport: [1280, 768],
    deviceScaleFactor: 1,
    fontsLoaded: { RoP6NanumGothic: true },
    summary: { total: 16, compared: 16, captured: 16, unreachable: 0 },
    screens: [],
  };
  fs.writeFileSync(path.join(review, 'visual/report.json'), JSON.stringify(report));
  return review;
}

/**
 * Build a structurally valid png at half the surface size.
 * @returns {Buffer} png bytes with a 640 by 480 header.
 */
function wrongSizePng() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(640, 0);
  ihdr.writeUInt32BE(480, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature, pngChunk('IHDR', ihdr),
    pngChunk('IDAT', Buffer.from([7, 8, 9])), pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Build a review directory with every expected visual screen image.
 * @param {any} t test context.
 * @returns {string} review directory path.
 */
function completeVisualReview(t) {
  const review = episodeTickReview(t);
  const visualDir = path.join(review, 'visual');
  const ids = [
    'screenrate_default', 'theater_story_default', 'theater_scene_default',
    'theater_storage_default', 'theater_board_default', 'postbox_default',
    'title_idle', 'mainmenu_rest', 'episode_menu_default', 'options_default',
    'shop_default', 'cashshop_default', 'costume_character_default',
    'collection_main', 'summary_default', 'ingame_hud',
  ];
  for (const id of ids) {
    for (const kind of ['ref', 'web', 'diff']) {
      fs.writeFileSync(path.join(visualDir, `${id}.${kind}.png`), validPng());
    }
  }
  const reportPath = path.join(visualDir, 'report.json');
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  report.screens = ids.map((id) => ({
    id,
    status: 'ok',
    nonBlackPixels: 1,
    refNonBlackPixels: 1,
    ssim: 0.99,
    compareRegion: id === 'postbox_default' ? [121, 119, 1018, 516] : null,
  }));
  fs.writeFileSync(reportPath, JSON.stringify(report));
  return review;
}

/**
 * Hash a fixed text marker.
 * @param {string} text marker text.
 * @returns {string} lowercase sha256 hex digest.
 */
function textSha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * Return the trusted elf digest for one variant name.
 * @param {string} name variant name.
 * @returns {string} elf sha256 hex digest.
 */
function warmElfSha256(name) {
  return name === 'theater'
    ? '5579f07661438243aa19ca02af8fd28e68f5b6d34eedcb39774edef542ac72a6'
    : '4a6c17d30ed8ebfd4829195be01f3cae22d259d8664eff9e790a21026aa595d9';
}

/**
 * Build one declared png object.
 * @param {Buffer} png png bytes.
 * @param {string} file declared file string.
 * @param {boolean} [withSize] true to include surface dimensions.
 * @returns {any} declared png object.
 */
function declaredPng(png, file, withSize = false) {
  const sha256 = createHash('sha256').update(png).digest('hex');
  return withSize ? { file, sha256, width: 1280, height: 768 } : { file, sha256 };
}

/**
 * Build one ssim comparison metric.
 * @param {number} ssim metric value.
 * @param {number[]} [region] metric region bounds.
 * @returns {any} comparison metric object.
 */
function diagnosticMetric(ssim, region = [0, 0, 1280, 768]) {
  return { width: 1280, height: 768, region: [...region], ssim };
}

/**
 * Build a distinct valid png from a small seed.
 * @param {number} seed seed below 95.
 * @returns {Buffer} structurally valid png bytes.
 */
function seededPng(seed) {
  return validPng([seed, seed + 80, seed + 160]);
}

/**
 * Build one tick 45 frame signature record.
 * @param {number} seed seed that varies the hashes and counts.
 * @returns {any} frame record.
 */
function warmFrame(seed) {
  return {
    tick: 45,
    opsSha256: textSha256(`warm ops ${seed}`),
    pixelsSha256: textSha256(`warm pixels ${seed}`),
    ops: 10 + seed,
    rendered: 10 + seed,
    skipped: 0,
    nonblackPixels: 1000 + seed,
  };
}

/**
 * Build the two agreeing variants for one menu screen.
 * @param {number} seed frame seed shared by both variants.
 * @returns {any[]} variant records.
 */
function warmAgreeingVariants(seed) {
  return ['theater', 'original'].map((name) => ({
    name, elfSha256: warmElfSha256(name), frames: [warmFrame(seed)],
  }));
}

/**
 * Build the two divergent variants for one cashshop section.
 * @param {number} seed frame seed for the theater variant.
 * @param {any} nativeByName declared native pngs by variant name.
 * @returns {any[]} variant records.
 */
function warmDivergentVariants(seed, nativeByName) {
  return ['theater', 'original'].map((name, index) => ({
    name,
    elfSha256: warmElfSha256(name),
    frames: [warmFrame(seed + index)],
    native: nativeByName[name],
  }));
}

/**
 * Write one png file inside a review fixture directory.
 * @param {string} review review directory path.
 * @param {string} rel relative png path.
 * @param {Buffer} png png bytes.
 * @returns {Buffer} the bytes that were written.
 */
function putReviewPng(review, rel, png) {
  const target = path.join(review, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, png);
  return png;
}

/**
 * Write one json file inside a review fixture directory.
 * @param {string} review review directory path.
 * @param {string} rel relative json path.
 * @param {any} doc document to serialize.
 * @returns {void}
 */
function putReviewJson(review, rel, doc) {
  const target = path.join(review, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(doc));
}

/**
 * Build the shared warm diagnostics header fields.
 * @param {string} format expected document format.
 * @returns {any} header fields.
 */
function warmHeader(format) {
  return {
    format,
    status: 'diagnostic-only',
    reference: 'offline guest raster',
    viewport: [1280, 768],
  };
}

/**
 * Write the menus diagnostics document and its native and web pngs.
 * Dismissed bytes for the two guide screens are generated but not written.
 * @param {string} review review directory path.
 * @returns {any} menus fixture handle with its document and png bytes by id.
 */
function buildMenusFixture(review) {
  let seed = 1;
  const nextPng = () => {
    const png = seededPng(seed);
    seed += 1;
    return png;
  };
  /** @type {Array<[string, number]>} */
  const specs = [
    ['collection_main', 21],
    ['summary_default', 19],
    ['mainmenu_rest', 25],
    ['title_idle', 33],
    ['options_default', 22],
  ];
  const dismissedIds = new Set(['collection_main', 'mainmenu_rest']);
  const webById = new Map();
  const dismissedById = new Map();
  const screens = specs.map(([id, formId]) => {
    const nativePng = putReviewPng(review, `menus/${id}.native.png`, nextPng());
    const webPng = putReviewPng(review, `visual/${id}.web.png`, nextPng());
    webById.set(id, webPng);
    if (dismissedIds.has(id)) dismissedById.set(id, nextPng());
    return {
      id,
      formId,
      tick: 45,
      variants: warmAgreeingVariants(seed),
      variantsAgree: true,
      native: declaredPng(nativePng, `${id}.native.png`),
      web: declaredPng(webPng, `../visual/${id}.web.png`, true),
      comparison: diagnosticMetric(0.99),
    };
  });
  const doc = { ...warmHeader('rop6-menu-review-v1'), screens };
  putReviewJson(review, 'menus/menus.json', doc);
  return { doc, webById, dismissedById };
}

/**
 * Write the episode diagnostics document and its png and sidecar files.
 * @param {string} review review directory path.
 * @returns {void}
 */
function buildEpisodeFixture(review) {
  let seed = 31;
  const nextPng = () => {
    const png = seededPng(seed);
    seed += 1;
    return png;
  };
  const sharedPng = putReviewPng(review, 'episode/shared.png', nextPng());
  const nativePng = putReviewPng(review, 'episode/native.png', nextPng());
  const diffPng = putReviewPng(review, 'episode/diff.png', nextPng());
  const webPng = putReviewPng(review, 'visual/episode_menu_default.web.png', nextPng());
  const tickPng = putReviewPng(review, 'visual/episode_menu_default.tick45.png', nextPng());
  const tickSha256 = createHash('sha256').update(tickPng).digest('hex');
  putReviewJson(review, 'visual/episode_menu_default.tick45.json', {
    format: 'rop6-episode-tick-v1',
    id: 'episode_menu_default',
    formId: 28,
    entryTick: 100,
    capturedTick: 145,
    tick: 45,
    width: 1280,
    height: 768,
    sha256: tickSha256,
  });
  const comparison = {
    whole: diagnosticMetric(0.99),
    bottom: diagnosticMetric(0.98, [0, 531, 1280, 152]),
    percentage: diagnosticMetric(0.97, [1196, 4, 74, 30]),
    voice: diagnosticMetric(0.96, [0, 687, 820, 81]),
  };
  /** @param {string} name variant name @returns {any} episode variant record */
  const episodeVariant = (name) => ({
    name,
    elfSha256: warmElfSha256(name),
    opsSha256: textSha256('episode ops'),
    pixelsSha256: textSha256('episode pixels'),
    ops: 10,
    rendered: 10,
    skipped: 0,
    nonblackPixels: 1000,
  });
  const doc = {
    ...warmHeader('rop6-episode-review-v1'),
    formId: 28,
    tick: 45,
    seed: { processTickCalls: 45 },
    variants: [episodeVariant('theater'), episodeVariant('original')],
    variantsAgree: true,
    sharedRaster: {
      source: 'web trace frame through the shared rasterizer',
      nativeOps: 10,
      sharedOps: 10,
      sharedRendered: 10,
      sharedSkipped: 0,
      differingPixels: 0,
      pixelsOver4: 0,
      maxChannelDelta: 0,
      ...declaredPng(sharedPng, 'shared.png'),
    },
    native: declaredPng(nativePng, 'native.png'),
    diff: declaredPng(diffPng, 'diff.png'),
    web: declaredPng(webPng, '../visual/episode_menu_default.web.png', true),
    comparison,
    alignedBrowser: {
      tick: 45,
      ...declaredPng(tickPng, '../visual/episode_menu_default.tick45.png', true),
      entryTick: 100,
      capturedTick: 145,
      comparison,
    },
  };
  putReviewJson(review, 'episode/episode.json', doc);
}

/**
 * Write the cashshop diagnostics document and its png files.
 * The cashshop web capture uses the first visit path in this fixture.
 * @param {string} review review directory path.
 * @returns {void}
 */
function buildCashFixture(review) {
  let seed = 51;
  const nextPng = () => {
    const png = seededPng(seed);
    seed += 1;
    return png;
  };
  const cardRegion = [131, 213, 998, 300];
  const modalRegion = [121, 119, 1018, 516];
  const theaterNative = putReviewPng(review, 'cashshop/theater.native.png', nextPng());
  const originalNative = putReviewPng(review, 'cashshop/original.native.png', nextPng());
  const shopTheaterNative = putReviewPng(review, 'cashshop/shop.theater.native.png', nextPng());
  const shopOriginalNative = putReviewPng(review, 'cashshop/shop.original.native.png', nextPng());
  const sharedPng = putReviewPng(review, 'cashshop/shared.png', nextPng());
  const cashWebPng = putReviewPng(review, 'visual/cashshop_default.web.png', nextPng());
  const shopWebPng = putReviewPng(review, 'visual/shop_default.web.png', nextPng());
  /** @param {number} ssim metric value @returns {any} cash comparison scores */
  const scores = (ssim) => ({
    whole: diagnosticMetric(ssim),
    cards: diagnosticMetric(ssim, cardRegion),
    modal: diagnosticMetric(ssim, modalRegion),
  });
  const doc = {
    ...warmHeader('rop6-cashshop-review-v1'),
    screen: 'cashshop_default',
    formId: 26,
    tick: 45,
    regions: { cards: cardRegion, modal: modalRegion, footerLineY: 626 },
    variants: warmDivergentVariants(61, {
      theater: declaredPng(theaterNative, 'theater.native.png'),
      original: declaredPng(originalNative, 'original.native.png'),
    }),
    variantAgreement: {
      footerLineY: 626,
      equalThroughY625: true,
      fullyEqual: false,
      differingPixels: 10,
      differingAtOrAboveFooterLine: 0,
      differingBeforeFooter: 0,
      differingBelowFooterLine: 10,
      differingFromFooter: 10,
    },
    sharedRaster: {
      source: 'web trace frame through the shared rasterizer',
      skipped: 0,
      ...declaredPng(sharedPng, 'shared.png'),
      cardsByVariant: {
        theater: { region: cardRegion, differingPixels: 0, maxChannelDelta: 0 },
        original: { region: cardRegion, differingPixels: 0, maxChannelDelta: 0 },
      },
    },
    web: declaredPng(cashWebPng, '../visual/cashshop_default.web.png', true),
    comparison: { theater: scores(0.99), original: scores(0.98) },
    shop: {
      id: 'shop_default',
      formId: 30,
      tick: 45,
      variants: warmDivergentVariants(71, {
        theater: declaredPng(shopTheaterNative, 'shop.theater.native.png'),
        original: declaredPng(shopOriginalNative, 'shop.original.native.png'),
      }),
      variantAgreement: {
        region: [866, 94, 198, 198],
        fullyEqual: false,
        differingPixels: 10,
        differingInsideRegion: 10,
        differingOutsideRegion: 0,
      },
      web: declaredPng(shopWebPng, '../visual/shop_default.web.png', true),
      comparison: { theater: diagnosticMetric(0.98), original: diagnosticMetric(0.97) },
    },
  };
  putReviewJson(review, 'cashshop/cashshop.json', doc);
}

/**
 * Write the full warm diagnostics fixture trio into one review directory.
 * @param {string} review review directory path.
 * @returns {any} menus fixture handle with its document and png bytes by id.
 */
function writeWarmFixtures(review) {
  buildEpisodeFixture(review);
  buildCashFixture(review);
  return buildMenusFixture(review);
}

test('imports expose the builder and renderer and reject misuse', (t) => {
  assert.equal(typeof buildRop6Review, 'function');
  assert.equal(typeof main, 'function');
  assert.equal(typeof renderRop6Review, 'function');
  assert.equal(ROP6_REVIEW_FORMAT, 'rop6-review-v1');
  assert.ok(ROP6_REVIEW_USAGE.includes('--dir') && ROP6_REVIEW_USAGE.includes('--help') && ROP6_REVIEW_USAGE.includes('--with-diagnostics'));
  assert.throws(() => buildRop6Review(''), TypeError);
  assert.throws(() => buildRop6Review(undefined), TypeError);
  const dir = tempDir(t);
  assert.throws(() => buildRop6Review(path.join(dir, 'missing')), /missing/);
  const file = path.join(dir, 'file.json');
  fs.writeFileSync(file, '{}');
  assert.throws(() => buildRop6Review(file), /not a folder/);
});

test('empty malformed and unsafe evidence fails closed', (t) => {
  const dir = tempDir(t);
  const empty = buildRop6Review(dir);
  assert.equal(empty.format, ROP6_REVIEW_FORMAT);
  assert.equal(empty.ok, false);
  assert.ok(empty.errors.length > 0 && empty.errors.every((entry) => typeof entry === 'string' && entry.length > 0));
  assert.equal(empty.source, null);
  assert.deepEqual(empty.forms, []);
  assert.deepEqual(empty.variants.map((variant) => variant.ok), [false, false]);
  assert.deepEqual(empty.traces, { static: null, events: null });
  fs.writeFileSync(path.join(dir, 'source.json'), '{broken');
  fs.writeFileSync(path.join(dir, 'forms-theater.json'), '[]');
  const frame = { scenario: 'title_idle', frame: 0, forms: [], ssim: 1, mismatchPct: 0, rmse: 0,
    ref: '../outside.ref.png', web: 'trace-images/title_idle.0.web.png', diff: 'trace-images/title_idle.0.diff.png' };
  for (const field of ['rawDiffPixels', 'nativeSkipped', 'webSkipped', 'nativeOps', 'webOps', 'nativePixels', 'webPixels']) frame[field] = 0;
  fs.writeFileSync(path.join(dir, 'trace-images.json'), JSON.stringify({ format: 'rop6-trace-images-v1', frames: [frame] }));
  const data = buildRop6Review(dir);
  assert.equal(data.ok, false);
  assert.ok(data.errors.some((entry) => entry.includes('malformed')));
  assert.ok(data.errors.some((entry) => entry.includes('must be an object')));
  assert.ok(data.errors.some((entry) => entry.includes('not confined')));
});

test('evidence symlink outside the review directory is rejected and not retained', (t) => {
  const dir = tempDir(t);
  const review = path.join(dir, 'review');
  fs.mkdirSync(review);
  const outside = path.join(dir, 'outside.json');
  fs.writeFileSync(outside, JSON.stringify({ marker: 'outside-secret-marker' }));
  fs.symlinkSync(outside, path.join(review, 'source.json'));
  const data = buildRop6Review(review);
  assert.equal(data.ok, false);
  assert.equal(data.source, null);
  assert.ok(data.errors.some((entry) => entry.includes('outside')));
  assert.equal(JSON.stringify(data).includes('outside-secret-marker'), false);
});

test('cli help succeeds and bad arguments exit with code 2', (t) => {
  const dir = tempDir(t);
  const help = runCli(['--help']);
  assert.equal(help.status, 0);
  assert.ok(help.stdout.includes('--dir'));
  const badArgs = [[], ['--bogus'], ['--dir'], ['--dir='], ['--dir', dir, '--dir', dir], ['--dir', path.join(dir, 'missing')], ['--dir', dir, '--with-diagnostics', '--with-diagnostics']];
  for (const args of badArgs) {
    const result = runCli(args);
    assert.equal(result.status, 2);
    assert.ok(result.stderr.length > 0);
  }
});

test('cli writes outputs on failure and refuses a symlinked output path', (t) => {
  const dir = tempDir(t);
  const zeros = { controls: 1, registered: 0, probes: 0, layoutMismatches: 0, hitMismatches: 0, treeMismatches: 0, spriteParts: 0, spriteMismatches: 0 };
  const row = { formId: 1, ...zeros, driver: 'tiny', layout: [{}], mismatches: [] };
  const audit = { format: 'rop6-form-audit-v1', variant: 'theater', surface: { width: 1280, height: 768 }, ok: false, totals: { forms: 56, ...zeros }, forms: [row] };
  fs.writeFileSync(path.join(dir, 'forms-theater.json'), JSON.stringify(audit));
  assert.deepEqual(buildRop6Review(dir).forms[0].layout, [{}]);
  assert.equal(runCli(['--dir', dir]).status, 1);
  const summary = JSON.parse(fs.readFileSync(path.join(dir, 'summary.json'), 'utf8'));
  assert.equal(summary.format, ROP6_REVIEW_FORMAT);
  assert.equal(summary.ok, false);
  assert.equal('layout' in summary.forms[0], false);
  const html = fs.readFileSync(path.join(dir, 'report.html'), 'utf8');
  assert.ok(html.startsWith('<!doctype html>'));
  assert.deepEqual(embeddedData(html).forms[0].layout, [{}]);
  const review = path.join(dir, 'review');
  fs.mkdirSync(review);
  const outside = path.join(dir, 'sentinel.txt');
  fs.writeFileSync(outside, 'sentinel');
  fs.symlinkSync(outside, path.join(review, 'summary.json'));
  assert.equal(runCli(['--dir', review]).status, 2);
  assert.equal(fs.readFileSync(outside, 'utf8'), 'sentinel');
  assert.equal(fs.existsSync(path.join(review, 'report.html')), false);
});

test('live theaterTabs and visible router pick are required', (t) => {
  const dir = tempDir(t);
  fs.mkdirSync(path.join(dir, 'live'));
  const snapshot = {
    stack: [{ formId: 33, source: 'titleHosts' }],
    targets: [{ key: 'router33:allover', source: 'runtime', visible: true, touchable: true }],
    draws: [{}],
  };
  const live = {
    format: 'rop6-live-audit-v1',
    ok: true,
    failures: [],
    panel: {
      toggle: true, overlayRects: 1, overlayPointerEventsNone: true,
      noInterference: true, exportFile: 'rop6-ui-audit.json', exportValid: true, disposal: true,
    },
    extras: { theaterTabs: { forms: [43, 44], picks: ['m_pnlBottomBar_Touch_SceneBtn'] } },
    screens: [{
      name: 'title', pickKey: 'router33:missing', png: 'title.png', pngWidth: 720, pngHeight: 432, snapshot,
    }],
  };
  fs.writeFileSync(path.join(dir, 'live/live.json'), JSON.stringify(live));
  const data = buildRop6Review(dir);
  assert.equal(data.ok, false);
  assert.ok(data.errors.some((entry) => entry.includes('theaterTabs')));
  assert.ok(data.errors.some((entry) => entry.includes('pickKey')));
});

test('renderer escapes untrusted text and paths without breaking embedded data', () => {
  const payload = '</script><script>alert("x&y")</script>';
  const evilPath = '../../outside</script><img src=x>.png';
  const nasty = `${payload} & < > \u2028\u2029`;
  const data = {
    format: ROP6_REVIEW_FORMAT, ok: false, errors: [nasty],
    forms: [{ formId: 1, driver: nasty, layout: [{ name: evilPath }], mismatches: [{ expected: nasty, actual: evilPath }] }],
    frames: [{ scenario: nasty, ref: evilPath, web: evilPath, diff: evilPath }],
    visual: [{ id: 'title_idle', note: nasty, error: evilPath }],
  };
  const html = renderRop6Review(data);
  assert.ok(html.startsWith('<!doctype html>'));
  for (const raw of [payload, evilPath, nasty, '\u2028', '\u2029']) assert.equal(html.includes(raw), false);
  for (const escaped of ['\\u003c/script\\u003e', '\\u0026', '\\u2028', '\\u2029']) assert.ok(html.includes(escaped));
  assert.equal(html.split('</script>').length - 1, 2);
  assert.equal(/https?:\/\//.test(html), false);
  assert.deepEqual(embeddedData(html), data);
  assert.equal(embeddedData(renderRop6Review(undefined)), null);
});

test('episode tick 45 pair is optional and validated when present', (t) => {
  const review = episodeTickReview(t);
  const visualDir = path.join(review, 'visual');
  const pngPath = path.join(visualDir, 'episode_menu_default.tick45.png');
  const jsonPath = path.join(visualDir, 'episode_menu_default.tick45.json');
  const png = validPng();
  const sidecar = {
    format: 'rop6-episode-tick-v1',
    id: 'episode_menu_default',
    formId: 28,
    entryTick: 100,
    capturedTick: 145,
    tick: 45,
    width: 1280,
    height: 768,
    sha256: createHash('sha256').update(png).digest('hex'),
  };
  const tickErrors = () => buildRop6Review(review).errors.filter((entry) => entry.includes('episode tick 45'));
  const writeSidecar = (value) => {
    fs.writeFileSync(jsonPath, typeof value === 'string' ? value : JSON.stringify(value));
  };
  assert.deepEqual(tickErrors(), []);
  fs.writeFileSync(pngPath, png);
  assert.ok(tickErrors().length > 0);
  writeSidecar(sidecar);
  assert.deepEqual(tickErrors(), []);
  writeSidecar({ ...sidecar, sha256: '0'.repeat(64) });
  assert.ok(tickErrors().length > 0);
  writeSidecar({ ...sidecar, capturedTick: 144 });
  assert.ok(tickErrors().length > 0);
  writeSidecar({ ...sidecar, extra: 1 });
  assert.ok(tickErrors().length > 0);
  writeSidecar('{broken');
  assert.ok(tickErrors().length > 0);
  const outside = path.join(path.dirname(review), 'outside-tick.json');
  fs.writeFileSync(outside, JSON.stringify({ ...sidecar, sha256: 'outside-marker' }));
  fs.rmSync(jsonPath);
  fs.symlinkSync(outside, jsonPath);
  const unsafe = buildRop6Review(review);
  assert.ok(unsafe.errors.some((entry) => entry.includes('episode tick 45')));
  assert.equal(JSON.stringify(unsafe).includes('outside-marker'), false);
  fs.rmSync(jsonPath);
  fs.rmSync(pngPath);
  writeSidecar(sidecar);
  assert.ok(tickErrors().length > 0);
});

test('dismissed cash guide png is optional and validated when present', (t) => {
  const review = episodeTickReview(t);
  const visualDir = path.join(review, 'visual');
  const rawPath = path.join(visualDir, 'cashshop_default.web.png');
  const dismissedPath = path.join(visualDir, 'cashshop_default.dismissed.png');
  const rawPng = validPng([1, 2, 3]);
  const dismissedErrors = () => buildRop6Review(review).errors.filter((entry) => entry.includes('dismissed cash guide'));
  fs.writeFileSync(rawPath, rawPng);
  const baseline = buildRop6Review(review).errors;
  assert.deepEqual(dismissedErrors(), []);
  fs.writeFileSync(dismissedPath, validPng([4, 5, 6]));
  assert.deepEqual(buildRop6Review(review).errors, baseline);
  fs.writeFileSync(dismissedPath, 'not a png');
  assert.ok(dismissedErrors().length > 0);
  const wrongSizeIhdr = Buffer.alloc(13);
  wrongSizeIhdr.writeUInt32BE(640, 0);
  wrongSizeIhdr.writeUInt32BE(480, 4);
  wrongSizeIhdr[8] = 8;
  wrongSizeIhdr[9] = 2;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const wrongSizePng = Buffer.concat([
    signature, pngChunk('IHDR', wrongSizeIhdr),
    pngChunk('IDAT', Buffer.from([7, 8, 9])), pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(dismissedPath, wrongSizePng);
  assert.ok(dismissedErrors().length > 0);
  fs.writeFileSync(dismissedPath, rawPng);
  assert.ok(dismissedErrors().length > 0);
});

test('dismissed menu guide pngs are optional and strict in the visual inventory', (t) => {
  const review = completeVisualReview(t);
  const visualDir = path.join(review, 'visual');
  const visualErrors = () => buildRop6Review(review).errors
    .filter((entry) => entry.includes('visual'));
  const dismissedErrors = (id) => buildRop6Review(review).errors
    .filter((entry) => entry.includes('dismissed') && entry.includes(id));
  assert.deepEqual(visualErrors(), []);
  const ids = ['mainmenu_rest', 'collection_main'];
  const distinctPng = validPng([9, 9, 9]);
  for (const id of ids) {
    fs.writeFileSync(path.join(visualDir, `${id}.dismissed.png`), distinctPng);
  }
  assert.deepEqual(visualErrors(), []);
  const mainmenuPath = path.join(visualDir, 'mainmenu_rest.dismissed.png');
  fs.writeFileSync(mainmenuPath, validPng());
  assert.ok(dismissedErrors('mainmenu_rest').length > 0);
  fs.writeFileSync(mainmenuPath, distinctPng);
  const collectionPath = path.join(visualDir, 'collection_main.dismissed.png');
  fs.writeFileSync(collectionPath, 'not a png');
  assert.ok(dismissedErrors('collection_main').length > 0);
  fs.writeFileSync(collectionPath, wrongSizePng());
  assert.ok(dismissedErrors('collection_main').length > 0);
  fs.rmSync(collectionPath);
  const outsidePng = path.join(path.dirname(review), 'outside-dismissed.png');
  fs.writeFileSync(outsidePng, validPng([8, 8, 8]));
  fs.symlinkSync(outsidePng, collectionPath);
  const symlinkErrors = dismissedErrors('collection_main');
  assert.ok(symlinkErrors.some((entry) => entry.includes('symlink')));
  fs.rmSync(collectionPath);
  assert.deepEqual(visualErrors(), []);
  const titlePath = path.join(visualDir, 'title_idle.dismissed.png');
  fs.writeFileSync(titlePath, distinctPng);
  assert.ok(buildRop6Review(review).errors
    .some((entry) => entry.includes('visual folder must contain exactly')));
  fs.rmSync(titlePath);
  assert.deepEqual(visualErrors(), []);
});

test('exported visual screens omit path fields and keep supported fields', (t) => {
  const review = episodeTickReview(t);
  const reportPath = path.join(review, 'visual', 'report.json');
  const sentinel = 'portable-sentinel';
  const expected = {
    id: 'cashshop_default', compareRegion: null, note: 'portable export note', status: 'ok',
    nonBlackPixels: 12345, refNonBlackPixels: 23456, ssim: 0.987, rmse: null, mismatchPct: 2.5,
    diffBbox: [10, 20, 30, 40], dismissedSha256: 'a'.repeat(64),
    navigationLog: ['opened cashshop_default'], fontsLoaded: { RoP6NanumGothic: true, slot0: null, slot1: true },
    error: null,
  };
  const rawScreen = { ...expected,
    goldenFixture: `/outside/${sentinel}/cashshop_default.json`,
    webPng: `visual/${sentinel}-cashshop_default.web.png`,
    refPng: `/outside/${sentinel}/cashshop_default.ref.png`,
    diffPng: `../outside/${sentinel}/cashshop_default.diff.png`,
    dismissedPng: `/outside/${sentinel}/cashshop_default.dismissed.png`,
    futurePng: `/outside/${sentinel}/cashshop_default.future.png`,
  };
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  report.screens = [rawScreen];
  fs.writeFileSync(reportPath, JSON.stringify(report));
  const rawText = fs.readFileSync(reportPath, 'utf8');
  assert.equal(runCli(['--dir', review]).status, 1);
  const summaryText = fs.readFileSync(path.join(review, 'summary.json'), 'utf8');
  const html = fs.readFileSync(path.join(review, 'report.html'), 'utf8');
  assert.deepEqual(JSON.parse(summaryText).visual, [expected]);
  assert.deepEqual(embeddedData(html).visual, [expected]);
  assert.equal(summaryText.includes(sentinel), false);
  assert.equal(html.includes(sentinel), false);
  assert.equal(fs.readFileSync(reportPath, 'utf8'), rawText);
});

test('warm menu diagnostics use dismissed captures only when detected', (t) => {
  const dir = tempDir(t);
  const review = path.join(dir, 'review');
  fs.mkdirSync(review, { recursive: true });
  const menus = writeWarmFixtures(review);
  const build = () => buildRop6Review(review, { withDiagnostics: true });
  const menuErrors = () => build().errors.filter((entry) => entry.includes('menus diagnostics'));
  const webFor = (id) => build().diagnostics.find((row) => row.id === id)?.web;
  const screenFor = (id) => menus.doc.screens.find((screen) => screen.id === id);
  const saveMenus = () => putReviewJson(review, 'menus/menus.json', menus.doc);
  assert.deepEqual(menuErrors(), []);
  assert.equal(build().diagnostics.length, 11);
  assert.equal(webFor('mainmenu_rest'), 'visual/mainmenu_rest.web.png');
  assert.equal(webFor('collection_main'), 'visual/collection_main.web.png');
  assert.equal(webFor('summary_default'), 'visual/summary_default.web.png');
  assert.equal(webFor('cashshop_default'), 'visual/cashshop_default.web.png');
  for (const id of ['mainmenu_rest', 'collection_main']) {
    const dismissedPng = menus.dismissedById.get(id);
    fs.writeFileSync(path.join(review, 'visual', `${id}.dismissed.png`), dismissedPng);
    screenFor(id).web = declaredPng(dismissedPng, `../visual/${id}.dismissed.png`, true);
  }
  saveMenus();
  assert.deepEqual(menuErrors(), []);
  assert.equal(build().diagnostics.length, 11);
  assert.equal(webFor('mainmenu_rest'), 'visual/mainmenu_rest.dismissed.png');
  assert.equal(webFor('collection_main'), 'visual/collection_main.dismissed.png');
  assert.equal(webFor('summary_default'), 'visual/summary_default.web.png');
  assert.equal(webFor('options_default'), 'visual/options_default.web.png');
  assert.equal(webFor('cashshop_default'), 'visual/cashshop_default.web.png');
  const mainmenuScreen = screenFor('mainmenu_rest');
  const mainmenuDecl = mainmenuScreen.web;
  mainmenuScreen.web = declaredPng(
    menus.webById.get('mainmenu_rest'),
    '../visual/mainmenu_rest.web.png',
    true,
  );
  saveMenus();
  assert.ok(menuErrors().some((entry) => entry.includes('mainmenu_rest')
    && entry.includes('image file is malformed')));
  assert.equal(build().diagnostics.length, 0);
  mainmenuScreen.web = mainmenuDecl;
  saveMenus();
  assert.deepEqual(menuErrors(), []);
  const collectionScreen = screenFor('collection_main');
  const collectionDecl = collectionScreen.web;
  const collectionWebSha256 = createHash('sha256')
    .update(menus.webById.get('collection_main')).digest('hex');
  collectionScreen.web = { ...collectionDecl, sha256: collectionWebSha256 };
  saveMenus();
  assert.ok(menuErrors().some((entry) => entry.includes('collection_main')
    && entry.includes('sha256 disagrees')));
  assert.equal(build().diagnostics.length, 0);
  collectionScreen.web = collectionDecl;
  saveMenus();
  fs.rmSync(path.join(review, 'visual', 'collection_main.dismissed.png'));
  assert.ok(menuErrors().some((entry) => entry.includes('collection_main')
    && entry.includes('image file is malformed')));
  assert.equal(build().diagnostics.length, 0);
});

test('warm diagnostics supplements are ignored by default and required on opt in', (t) => {
  const review = episodeTickReview(t);
  const ordinary = buildRop6Review(review);
  assert.equal('diagnostics' in ordinary, false);
  assert.deepEqual(buildRop6Review(review, { withDiagnostics: false }).errors, ordinary.errors);
  const opted = buildRop6Review(review, { withDiagnostics: true });
  assert.equal(opted.ok, false);
  assert.equal(Array.isArray(opted.diagnostics) && opted.diagnostics.length === 11, false);
  const extra = opted.errors.filter((entry) => !ordinary.errors.includes(entry));
  assert.ok(extra.length > 0);
  for (const term of [/episode/i, /menu/i, /cashshop|shop/i]) assert.ok(extra.some((entry) => term.test(entry)));
  assert.equal(runCli(['--dir', review]).status, 1);
  const defaultSummary = JSON.parse(fs.readFileSync(path.join(review, 'summary.json'), 'utf8'));
  assert.equal('diagnostics' in defaultSummary, false);
  assert.equal(runCli(['--dir', review, '--with-diagnostics']).status, 1);
  const optedSummary = JSON.parse(fs.readFileSync(path.join(review, 'summary.json'), 'utf8'));
  assert.equal(Array.isArray(optedSummary.diagnostics) && optedSummary.diagnostics.length === 11, false);
  const cliExtra = optedSummary.errors.filter((entry) => !defaultSummary.errors.includes(entry));
  for (const term of [/episode/i, /menu/i, /cashshop|shop/i]) assert.ok(cliExtra.some((entry) => term.test(entry)));
});

test('renderer keeps warm links to trusted literal paths and drops hostile ones', () => {
  const base = { format: ROP6_REVIEW_FORMAT, ok: false, errors: [], forms: [], frames: [], visual: [] };
  const diagnostics = [
    { id: 'episode_menu_default', formId: 28, variant: 'both', aligned: false, ssim: 0.87, native: 'episode/native.png', web: 'visual/episode_menu_default.web.png' },
    { id: 'collection_main', formId: 21, variant: 'both', aligned: false, ssim: 0.99, native: 'menus/collection_main.native.png', web: 'visual/collection_main.web.png' },
    { id: 'cashshop_default', formId: 26, variant: 'theater', aligned: false, ssim: 0.92, native: 'cashshop/theater.native.png', web: 'visual/cashshop_default.web.png', cardsSsim: 0.99, modalSsim: 0.97 },
    { id: 'cashshop_default', formId: 26, variant: 'original', aligned: false, ssim: 0.92, native: 'cashshop/original.native.png', web: 'visual/cashshop_default.dismissed.png', cardsSsim: 0.99, modalSsim: 0.97 },
  ];
  const html = renderRop6Review({ ...base, diagnostics });
  assert.deepEqual(embeddedData(html).diagnostics, diagnostics);
  const outside = outsideEmbeddedData(html);
  assert.match(outside, /episode.{0,2}native/);
  assert.match(outside, /menus.{0,2}\//);
  assert.match(outside, /cashshop.{0,2}\//);
  assert.match(outside, /native.{0,2}png/);
  for (const exactPath of ['visual/cashshop_default.web.png', 'visual/cashshop_default.dismissed.png']) {
    assert.ok(outside.includes(exactPath), exactPath);
  }
  const hostile = [
    { id: 'episode_menu_default', formId: 28, variant: 'both', aligned: true, ssim: 0.99, native: '../../outside.png', web: 'javascript:alert(1)' },
    { id: 'collection_main', formId: 21, variant: 'both', aligned: false, ssim: 0.99, native: 'menus/collection_main.native.png" onerror="alert(2)', web: '/visual/collection_main.web.png' },
    { id: 'cashshop_default', formId: 26, variant: 'original', aligned: false, ssim: 0.99, native: 'cashshop/original.native.png', web: 'visual/cashshop_default.dismissed.png.bak', cardsSsim: 0.99, modalSsim: 0.97 },
  ];
  const hostileHtml = renderRop6Review({ ...base, diagnostics: hostile });
  const hostileOutside = outsideEmbeddedData(hostileHtml);
  for (const bad of ['../../outside.png', 'javascript:alert(1)', 'onerror="alert(2)"', '/visual/collection_main.web.png', 'visual/cashshop_default.dismissed.png.bak']) {
    assert.equal(hostileOutside.includes(bad), false);
    assert.equal(hostileHtml.includes(`href="${bad}"`), false);
    assert.equal(hostileHtml.includes(`src="${bad}"`), false);
  }
  assert.equal(/(?:href|src)\s*=\s*"[^"]*(?:\.\.|javascript:|onerror)/i.test(hostileHtml), false);
  const defaultHtml = renderRop6Review(base);
  assert.equal('diagnostics' in embeddedData(defaultHtml), false);
  const defaultOutside = outsideEmbeddedData(defaultHtml);
  const attributes = [...defaultOutside.matchAll(/(?:href|src)\s*=\s*"([^"]*)"/g)].map((match) => match[1]);
  assert.equal(attributes.some((value) => /^(episode|menus|cashshop)\//.test(value)), false);
  // Run the emitted validator from the empty trusted render without mounting the page
  const clientStart = defaultHtml.lastIndexOf('<script>');
  const clientEnd = defaultHtml.lastIndexOf('</script>');
  assert.notEqual(clientStart, -1);
  assert.notEqual(clientEnd, -1);
  const clientJs = defaultHtml.slice(clientStart + '<script>'.length, clientEnd);
  assert.ok(clientJs.endsWith('pageBoot();'));
  const runnable = clientJs.slice(0, -'pageBoot();'.length) + 'pageDiagnosticRow;';
  const pageDiagnosticRow = new vm.Script(runnable).runInNewContext(Object.create(null));
  assert.equal(typeof pageDiagnosticRow, 'function');
  assert.equal(pageDiagnosticRow(diagnostics[2])?.web, 'visual/cashshop_default.web.png');
  assert.equal(pageDiagnosticRow(diagnostics[3])?.web, 'visual/cashshop_default.dismissed.png');
  assert.equal(pageDiagnosticRow(hostile[2]), null);
});

test('renderer allows dismissed menu captures only for their matching ids', () => {
  const base = {
    format: ROP6_REVIEW_FORMAT, ok: false, errors: [], forms: [], frames: [], visual: [],
  };
  /** @param {string} id @param {number} formId @param {string} web @returns {any} diagnostic row */
  const rowFor = (id, formId, web) => ({
    id, formId, variant: 'both', aligned: false, ssim: 0.99,
    native: `menus/${id}.native.png`, web,
  });
  const valid = [
    rowFor('mainmenu_rest', 25, 'visual/mainmenu_rest.web.png'),
    rowFor('mainmenu_rest', 25, 'visual/mainmenu_rest.dismissed.png'),
    rowFor('collection_main', 21, 'visual/collection_main.web.png'),
    rowFor('collection_main', 21, 'visual/collection_main.dismissed.png'),
  ];
  const html = renderRop6Review({ ...base, diagnostics: valid });
  const clientStart = html.lastIndexOf('<script>');
  const clientEnd = html.lastIndexOf('</script>');
  assert.notEqual(clientStart, -1);
  assert.notEqual(clientEnd, -1);
  const clientJs = html.slice(clientStart + '<script>'.length, clientEnd);
  assert.ok(clientJs.endsWith('pageBoot();'));
  const runnable = clientJs.slice(0, -'pageBoot();'.length) + 'pageDiagnosticRow;';
  const pageDiagnosticRow = new vm.Script(runnable).runInNewContext(Object.create(null));
  for (const row of valid) assert.equal(pageDiagnosticRow(row)?.web, row.web);
  const rejected = [
    rowFor('mainmenu_rest', 25, 'visual/collection_main.dismissed.png'),
    rowFor('collection_main', 21, 'visual/mainmenu_rest.dismissed.png'),
    rowFor('summary_default', 19, 'visual/summary_default.dismissed.png'),
    rowFor('title_idle', 33, 'visual/title_idle.dismissed.png'),
    rowFor('mainmenu_rest', 25, 'visual/mainmenu_rest.dismissed.png.bak'),
    rowFor('collection_main', 21, '../visual/collection_main.dismissed.png'),
    rowFor('mainmenu_rest', 25, '/visual/mainmenu_rest.dismissed.png'),
    {
      id: 'cashshop_default', formId: 26, variant: 'theater', aligned: false, ssim: 0.99,
      native: 'cashshop/theater.native.png', web: 'visual/mainmenu_rest.dismissed.png',
      cardsSsim: 0.99, modalSsim: 0.99,
    },
  ];
  for (const row of rejected) assert.equal(pageDiagnosticRow(row), null, row.web);
});

test('popup diagnostics load returns the verified aggregate summary', () => {
  const sample = popupSample();
  const stub = popupStub(sample.doc, sample.pngs);
  assert.equal(typeof loadPopupDiagnostics, 'function');
  assert.deepEqual(loadPopupDiagnostics(stub), expectedPopup());
  assert.deepEqual(stub.errors, []);
  assert.deepEqual([...new Set(stub.reads)].sort(), [...POPUP_READS].sort());
});

test('popup diagnostics rejects mutated evidence without trusting evidence paths', () => {
  const canonical = new Set(POPUP_READS);
  const zeroHash = '0'.repeat(64);
  const mutations = [
    ['unexpected id', (doc) => { doc.cases[0].id = 'bogus'; }],
    ['duplicate id', (doc) => { doc.cases[1].id = 'ok'; }],
    ['control paths', (doc) => {
      doc.cases[0].nativeFile = '../../outside.native.png';
      doc.cases[1].webFile = 'popup/../../outside.web.png';
    }],
    ['native hash change', (doc) => { doc.cases[0].nativePngSha256 = zeroHash; }],
    ['web hash change', (doc) => { doc.cases[2].webPngSha256 = zeroHash; }],
    ['missing age', (doc) => { doc.cases[0].frames.pop(); }],
    ['extra age', (doc) => { doc.cases[0].frames.push({ tick: 55, nativeOps: 1, webOps: 1, rawDiffPixels: 0 }); }],
    ['frame count mismatch', (doc) => { doc.frameCount = 103; }],
    ['ops count mismatch', (doc) => { doc.nativeOpsByVariant.theater = 1009; doc.nativeOpsByVariant.original = 1009; }],
    ['raw diff pixels', (doc) => {
      doc.cases[0].frames[0].rawDiffPixels = 1;
      doc.cases[0].rawDiffPixels = 1;
      doc.totalRawDiffPixels = 1;
    }],
    ['elf hash invalid', (doc) => { doc.elfSha256.theater = zeroHash; }],
  ];
  for (const [name, mutate] of mutations) {
    const sample = popupSample();
    mutate(sample.doc);
    const stub = popupStub(sample.doc, sample.pngs);
    assert.equal(loadPopupDiagnostics(stub), null, name);
    assert.ok(stub.errors.length > 0, name);
    assert.ok(stub.reads.every((rel) => canonical.has(rel)), name);
    assert.equal(stub.reads.some((rel) => rel.includes('outside') || rel.includes('bogus')), false, name);
  }
});

test('popup summary is present only with the diagnostics opt in', (t) => {
  const review = episodeTickReview(t);
  const sample = popupSample();
  fs.mkdirSync(path.join(review, 'popup'));
  for (const [rel, png] of sample.pngs) fs.writeFileSync(path.join(review, rel), png);
  fs.writeFileSync(path.join(review, 'popup/popup.json'), JSON.stringify(sample.doc));
  assert.equal('popup' in buildRop6Review(review), false);
  assert.deepEqual(buildRop6Review(review, { withDiagnostics: true }).popup, expectedPopup());
  assert.equal(runCli(['--dir', review]).status, 1);
  const defaultSummary = JSON.parse(fs.readFileSync(path.join(review, 'summary.json'), 'utf8'));
  assert.equal('popup' in defaultSummary, false);
  assert.equal(runCli(['--dir', review, '--with-diagnostics']).status, 1);
  const optedSummary = JSON.parse(fs.readFileSync(path.join(review, 'summary.json'), 'utf8'));
  assert.deepEqual(optedSummary.popup, expectedPopup());
});

test('form verdict labels name the creation route and forms 52 and 53 carry the offline warning', () => {
  const forms = [
    { formId: 52, driver: 'TheaterUI_DeclarePopup', verdict: 'local', layout: [], mismatches: [] },
    { formId: 53, driver: 'TheaterUI_BoardItemDetail', verdict: 'local', layout: [], mismatches: [] },
    { formId: 32, driver: 'CPAMenu', verdict: 'server-fed', layout: [], mismatches: [] },
  ];
  const html = renderRop6Review({ format: ROP6_REVIEW_FORMAT, ok: false, errors: [], forms, frames: [], visual: [] });
  assert.deepEqual(embeddedData(html).forms.map((form) => form.verdict), ['local', 'local', 'server-fed']);
  const outside = outsideEmbeddedData(html);
  for (const label of ['로컬 생성 경로', '서버 연동 경로', '생성 경로 없음']) assert.ok(outside.includes(label), label);
  for (const fragment of ['게시물 목록이 비어', '게시물 상세 화면(폼 53)', '서버 게시물 필요']) assert.ok(outside.includes(fragment), fragment);
  assert.equal(outside.includes('로컬에서 표시 가능'), false);
  assert.equal(outside.includes('오프라인 진입에는 서버 게시물'), false);
});
