/**
 * Pure-Node zero-DOM Pack-4 RGB565 parity audit harness: reads the real
 * staged files under `public/assets4/` from disk and verifies 0-diff
 * pixel parity between the legacy RGBA painters and their RGB565 twins
 * (`Rop4Fb565` + `rop4-draw.js` leaves) across 6 surface families:
 * room composition, UI gfx draw list, dialogue step & plate, timer HUD,
 * gameover roll frame, and credits roll frame. Comparisons against
 * legacy RGBA writers that composite over an existing background seed
 * both lanes from the exact same RGB565 words (bit-replicate expansion)
 * so quantization cannot create false diffs, and every case requires
 * `painted > 0` so a vacuous 0-diff pass is impossible.
 *
 * Run the smoke set (room scene 0, UI gfx paint, timer HUD) with:
 * `node tools/rop-audit/rop4-fb565-harness.mjs --smoke`
 * Run all families with: `node tools/rop-audit/rop4-fb565-harness.mjs --all`
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  Rop4Fb565,
  Rop4Renderer,
  paintRop4GfxOps565,
  paintRop4DialogueStep565,
  paintRop4Plate565,
  paintRop4TimerHud565,
  paintRop4GameOverFrame565,
} from '../../src/packs/rop4/presentation/render/index.js';
import { paintRoom4, surface565ToRgba4 } from '../../src/packs/rop4/presentation/render/room-painter.js';
import { createOpPainter } from '../../src/packs/rop4/presentation/render/op-painter.js';
import { dialogueSteps, paintDialogueStep, paintPlate } from '../../src/packs/rop4/presentation/render/dialogue-painter.js';
import { buildRoP4TimerHud, paintRoP4TimerHud } from '../../src/packs/rop4/presentation/render/timer-hud.js';
import {
  resolveRoP4GameOverFrame,
  paintRoP4GameOverFrame,
  rop4GameOverMaxFrames,
} from '../../src/packs/rop4/presentation/render/game-over.js';
import {
  rop4CreditsRollFromText,
  rop4CreditsNativeLineCount,
  rop4CreditsLayout,
  createRoP4CreditsState,
  paintRoP4CreditsFrame565,
} from '../../src/packs/rop4/presentation/render/credits.js';
import { createMxFont, createCp949Encoder } from '../../src/packs/rop4/presentation/render/mx-text.js';
import { expandStagedChild } from '../../src/packs/rop4/presentation/render/images.js';
import { createUiAssets } from '../../src/packs/rop4/presentation/assets/ui-assets.js';
import { initCameraVar4 } from '../../src/packs/rop4/domain/camera.js';
import { createRoP4CameraFx } from '../../src/packs/rop4/domain/state.js';
import { createSurface4 } from '../../src/packs/rop4/presentation/render/prim565.js';
import { loadRoP4SpriteDef } from '../../src/packs/rop4/presentation/render/sprite-def.js';
import { Gfx } from '../../src/packs/rop4/presentation/render/ui-gfx.js';
import { prepareImage } from '../../src/packs/rop4/presentation/render/ui565.js';

const FB_WIDTH = 400;
const FB_HEIGHT = 240;
const FB_PIXELS = FB_WIDTH * FB_HEIGHT;

/** Repository root (two levels above `tools/rop-audit/`). */
export const DEFAULT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);

/** Resolve a root given as a path string or file URL to an absolute path. */
function toRootAbsolute(root) {
  const text = root instanceof URL ? root.href : String(root ?? '');
  if (text.startsWith('file://')) return fileURLToPath(new URL(text));
  return path.resolve(text);
}

/** Drop any query/fragment suffix from an asset URL. */
function stripUrlSuffix(url) {
  return String(url).split('?')[0].split('#')[0];
}

/** True when `resolved` stays inside `base` (or equals it). */
function isInside(base, resolved) {
  const rel = path.relative(base, resolved);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/**
 * Map an asset URL to a file under `<root>/public/`: `assets4/...` and
 * `/assets4/...` resolve to `<root>/public/assets4/...`. The resolved
 * path must stay inside its base directory, so `..` traversal escapes
 * are rejected instead of reading arbitrary files.
 */
function resolveFetchPath(rootAbs, url) {
  const raw = stripUrlSuffix(url ?? '');
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(raw) || /^(?:data|blob):/i.test(raw)) {
    throw new Error(`rop4-fb565-harness: refusing non-file asset URL ${String(url)}`);
  }
  const rel = raw.replace(/^\/+/, '').replace(/^\.\//, '');
  if (!rel) throw new Error(`rop4-fb565-harness: empty asset URL ${String(url)}`);
  const publicAbs = path.join(rootAbs, 'public');
  let base = publicAbs;
  let candidate = path.join(publicAbs, rel);
  if (rel.startsWith('public/')) {
    base = rootAbs;
    candidate = path.join(rootAbs, rel);
  }
  const resolved = path.resolve(candidate);
  if (!isInside(base, resolved)) {
    throw new Error(`rop4-fb565-harness: asset URL escapes root: ${String(url)}`);
  }
  return resolved;
}

/** `fetchJson(url)` backed by `node:fs/promises` under `<rootAbs>/public/`. */
function createNodeFetchJson(rootAbs) {
  return async (url) => {
    const file = resolveFetchPath(rootAbs, url);
    return JSON.parse(await readFile(file, 'utf8'));
  };
}

/** Read + parse one staged JSON asset (`assets4/...`) under `rootAbs`. */
async function readStagedJson(rootAbs, rel) {
  return JSON.parse(await readFile(resolveFetchPath(rootAbs, rel), 'utf8'));
}

/**
 * Compare two RGBA buffers pixel by pixel in one O(N) plain index loop
 * (never `assert.deepEqual` on TypedArrays). Returns
 * `{ diffPixels, firstDiff }` where `firstDiff` is `null` on parity,
 * else `{ index, x, y, actual: [r,g,b,a], expected: [r,g,b,a] }` for
 * the first mismatching pixel.
 */
export function diffRgba(a, b, w, h) {
  const width = Number.isInteger(w) && w > 0 ? w : FB_WIDTH;
  const height = Number.isInteger(h) && h > 0 ? h : FB_HEIGHT;
  const total = width * height;
  let diffPixels = 0;
  let firstDiff = null;
  for (let i = 0; i < total; i += 1) {
    const o = i * 4;
    if (a[o] === b[o] && a[o + 1] === b[o + 1] && a[o + 2] === b[o + 2] && a[o + 3] === b[o + 3]) continue;
    diffPixels += 1;
    if (firstDiff === null) {
      firstDiff = {
        index: i,
        x: i % width,
        y: Math.floor(i / width),
        actual: [a[o], a[o + 1], a[o + 2], a[o + 3]],
        expected: [b[o], b[o + 1], b[o + 2], b[o + 3]],
      };
    }
  }
  return { diffPixels, firstDiff };
}

/** Count RGB565 words that are not zero. */
function countNonZeroWords(words) {
  let count = 0;
  for (let i = 0; i < words.length; i += 1) {
    if (words[i] !== 0) count += 1;
  }
  return count;
}

/** Count pixels whose RGBA bytes differ between `a` and `b` (plain loop). */
function countChangedPixels(a, b) {
  let count = 0;
  const total = Math.min(a.length, b.length) >> 2;
  for (let i = 0; i < total; i += 1) {
    const o = i * 4;
    if (a[o] !== b[o] || a[o + 1] !== b[o + 1] || a[o + 2] !== b[o + 2] || a[o + 3] !== b[o + 3]) count += 1;
  }
  return count;
}

/** Bit-replicate RGBA expansion of RGB565 words (`surface565ToRgba4`). */
function expandWordsToRgba(words) {
  const out = new Uint8ClampedArray(FB_PIXELS * 4);
  surface565ToRgba4({ w: FB_WIDTH, h: FB_HEIGHT, px: words }, out);
  return out;
}

/** Fresh `Rop4Fb565` seeded with a copy of `words`. */
function seedFb565(words) {
  const fb = new Rop4Fb565(FB_WIDTH, FB_HEIGHT);
  fb.words.set(words);
  return fb;
}

/** One audit case verdict: exact 0-diff plus a non-vacuous paint. */
function makeCase(name, diff, painted, extra = {}) {
  return {
    name,
    ...extra,
    ok: diff.diffPixels === 0 && painted > 0,
    painted,
    diffPixels: diff.diffPixels,
    firstDiff: diff.firstDiff,
  };
}

/** Parse the mock-ctx `fillStyle` forms the legacy painters assign. */
function parseFillStyle(style) {
  const s = String(style ?? '');
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [0, 1, 2].map((k) => Number.parseInt(hex[k] + hex[k], 16));
    }
    if (hex.length >= 6) {
      return [0, 2, 4].map((k) => Number.parseInt(hex.slice(k, k + 2), 16));
    }
    return [0, 0, 0];
  }
  const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(s);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return [0, 0, 0];
}

/**
 * Pure-JS mock 2d context over an RGBA buffer: `fillStyle` + `fillRect`
 * (the only surface `paintDialogueStep` / `paintPlate` touch, via
 * `paintOpsCtx`). Seeded from `bgRgba`; `data` is the painted buffer.
 */
function createMockCtx(bgRgba) {
  const data = new Uint8ClampedArray(bgRgba);
  const ctx = {
    width: FB_WIDTH,
    height: FB_HEIGHT,
    data,
    fillStyle: '#000',
    fillRect(x, y, w, h) {
      const [r, g, b] = parseFillStyle(ctx.fillStyle);
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(FB_WIDTH, Math.trunc(x) + Math.trunc(w));
      const y1 = Math.min(FB_HEIGHT, Math.trunc(y) + Math.trunc(h));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const o = (yy * FB_WIDTH + xx) * 4;
          data[o] = r;
          data[o + 1] = g;
          data[o + 2] = b;
          data[o + 3] = 255;
        }
      }
    },
  };
  return ctx;
}

/* --------------------------------------------------------------------- room */

/**
 * Case 1 (one scene): `paintRoom4` + `surface565ToRgba4` vs a headless
 * `Rop4Renderer` framebuffer seeded with the same `room.fb.px` words
 * and expanded with `toWorkingRgba()`, over the real staged room photo
 * (`scene_<id>.json` -> `bgAsset` under `public/assets4/images/`).
 * Returns the case plus the room words (the shared seed background).
 */
async function auditRoomScene(rootAbs, sceneId) {
  const group = await readStagedJson(rootAbs, `assets4/images/scene_${sceneId}.json`);
  const bgAsset = group.bgAsset;
  const doc = await readStagedJson(rootAbs, `assets4/images/${bgAsset}.json`);
  const bgChild = doc.children[0];
  const fx = createRoP4CameraFx();
  initCameraVar4(fx, { lcdW: FB_WIDTH, lcdH: FB_HEIGHT, imgW: bgChild.w, imgH: bgChild.h });
  const room = paintRoom4({ fx, bgChild });
  const expected = new Uint8ClampedArray(FB_PIXELS * 4);
  surface565ToRgba4(room.fb, expected);
  const renderer = new Rop4Renderer(null);
  renderer.fb.words.set(room.fb.px);
  const actual = renderer.fb.toWorkingRgba();
  const painted = countNonZeroWords(room.fb.px);
  const result = makeCase(`room-scene-${sceneId}`, diffRgba(actual, expected, FB_WIDTH, FB_HEIGHT), painted, {
    scene: sceneId,
    bgAsset,
    bgW: bgChild.w,
    bgH: bgChild.h,
  });
  return { result, words: Uint16Array.from(room.fb.px) };
}

/* ----------------------------------------------------------------------- UI */

/** Hex string of a byte array (the stored-form of a gfx `text` op). */
function hexOf(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Real UI assets for the gfx cases: `createUiAssets` over the staged
 * `df2119_0` container (93x24 + 105x36 children, preloaded from disk
 * through the traversal-safe `fetchJson`), plus the op list both lanes
 * paint: `fill`, `fillA`, `fillBlend`, `region` (opaque + alpha),
 * `region2` (scaled), and a `text` op over CP949 bytes of a Korean
 * string (`enc` 0x41 C-string, the `uitext.js` leaf shape).
 */
async function loadUiGfxCase(rootAbs, font, encode) {
  const assets = createUiAssets({ fetchJson: createNodeFetchJson(rootAbs), root: 'assets4' });
  await assets.preloadContainers(['df2119_0']);
  const h0 = assets.handle('df2119_0', 0);
  const h1 = assets.handle('df2119_0', 1);
  const g = new Gfx();
  g.setColor(0x203040);
  g.fillRect(0, 0, FB_WIDTH, FB_HEIGHT);
  g.fillRectArgb(10, 10, 120, 60, 0x80c86432);
  g.fillRectBlend(150, 10, 120, 60, 3, 0xa04080c0);
  g.drawImage(h0, 20, 90, 0);
  g.alpha = 0x80;
  g.mode = 0;
  g.drawImage(h1, 180, 90, 0);
  g.alpha = 0xff;
  g.drawRegionScaled(h0, 0, 0, h0.w, h0.h, 0, 310, 180, 50, 50, 0);
  const textBytes = encode('검은방 4 OK');
  g.push({
    op: 'text', x: 16, y: 170, w: 360, id: null, enc: 0x41, hex: hexOf(textBytes),
    args: [0, 0, textBytes.length, 0, 0xffffff, 0, 0, 0, 1],
  });
  const prepared = new Map();
  const imageOf = (rec, child) => {
    const c = child === null || child === undefined ? 0 : child;
    const k = `${rec}:${c}`;
    if (!prepared.has(k)) prepared.set(k, prepareImage(assets.childData(rec, c)));
    return prepared.get(k);
  };
  return { assets, ops: g.ops, imageOf };
}

/**
 * Case 2: `createOpPainter.paint` (cleared frame) vs
 * `paintRop4GfxOps565` + `toWorkingRgba` over the same op list.
 */
function auditUiPaint(env, font) {
  const painter = createOpPainter({ assets: env.assets, font });
  const expected = new Uint8ClampedArray(FB_PIXELS * 4);
  painter.paint(expected, env.ops);
  const fb = new Rop4Fb565(FB_WIDTH, FB_HEIGHT);
  const receipt = paintRop4GfxOps565(fb, env.ops, { font, imageOf: env.imageOf });
  const actual = fb.toWorkingRgba();
  const cleared = new Uint8ClampedArray(FB_PIXELS * 4);
  for (let i = 0; i < FB_PIXELS; i += 1) cleared[i * 4 + 3] = 255;
  const painted = countChangedPixels(expected, cleared);
  return makeCase('ui-gfx-paint', diffRgba(actual, expected, FB_WIDTH, FB_HEIGHT), painted, {
    ops: env.ops.length,
    regionOps: receipt.regionOps,
    fillOps: receipt.fillOps,
    textOps: receipt.textOps,
  });
}

/**
 * Case 2b: `createOpPainter.paintOver` vs `paintRop4GfxOps565`, both
 * seeded from the exact same RGB565 background words (room scene 0).
 */
function auditUiPaintOver(env, font, bgWords, bgRgba) {
  const painter = createOpPainter({ assets: env.assets, font });
  const expected = new Uint8ClampedArray(bgRgba);
  painter.paintOver(expected, env.ops);
  const fb = seedFb565(bgWords);
  const receipt = paintRop4GfxOps565(fb, env.ops, { font, imageOf: env.imageOf });
  const actual = fb.toWorkingRgba();
  const painted = countChangedPixels(expected, bgRgba);
  return makeCase('ui-gfx-paintOver', diffRgba(actual, expected, FB_WIDTH, FB_HEIGHT), painted, {
    ops: env.ops.length,
    regionOps: receipt.regionOps,
    fillOps: receipt.fillOps,
    textOps: receipt.textOps,
  });
}

/* ----------------------------------------------------------------- dialogue */

/** First staged `t_ko` string in `[minLen, maxLen]` carrying Hangul. */
function pickKoreanString(strings, minLen, maxLen) {
  const found = (strings ?? []).find((s) => typeof s === 'string'
    && s.length >= minLen && s.length <= maxLen && /[\uAC00-\uD7A3]/.test(s));
  return found ?? (strings ?? []).find((s) => typeof s === 'string' && s.length >= minLen) ?? '';
}

/** Clipped pixel area of a dialogue bar rect (0 when there is none). */
function barPixels(bar) {
  if (!bar || !(bar.w > 0) || !(bar.h > 0)) return 0;
  const x0 = Math.max(0, bar.x);
  const y0 = Math.max(0, bar.y);
  const x1 = Math.min(FB_WIDTH, bar.x + bar.w);
  const y1 = Math.min(FB_HEIGHT, bar.y + bar.h);
  return Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
}

/**
 * Case 3: `paintDialogueStep` on a pure-JS mock `fillRect` RGBA canvas
 * vs `paintRop4DialogueStep565` on a seeded `Rop4Fb565`, over real
 * Korean dialogue bytes (`createCp949Encoder`, a pause step of op
 * 0x3f). Both lanes start from the exact same RGB565 background words.
 */
function auditDialogueStep(font, encode, strings, bgWords, bgRgba) {
  const text = pickKoreanString(strings, 20, 60);
  const half = Math.floor(text.length / 2);
  const bytes = encode(`${text.slice(0, half)}\`${text.slice(half)}`);
  const map = { w: 360, h: 240 };
  const { steps } = dialogueSteps(bytes, { op: 0x3f, mode: 0, map });
  const step = steps.find((s) => s.pauseCount >= 1) ?? steps[0];
  const ctx = createMockCtx(bgRgba);
  const recA = paintDialogueStep(ctx, font, bytes, step, { op: 0x3f, mode: 0, map });
  const fb = seedFb565(bgWords);
  const recB = paintRop4DialogueStep565(fb, font, bytes, step, { op: 0x3f, mode: 0, map });
  const painted = (recA.glyphs ?? 0) + barPixels(recA.bar);
  return makeCase('dialogue-step', diffRgba(fb.toWorkingRgba(), ctx.data, FB_WIDTH, FB_HEIGHT), painted, {
    stepIndex: step?.index ?? null,
    pauseCount: step?.pauseCount ?? null,
    glyphs: recA.glyphs ?? 0,
    glyphs565: recB.glyphs ?? 0,
    bar: recA.bar ?? null,
    textLength: text.length,
  });
}

/**
 * Case 3b: `paintPlate` (op77 caption) on the mock canvas vs
 * `paintRop4Plate565` on a seeded `Rop4Fb565`, same background words.
 */
function auditDialoguePlate(font, encode, strings, bgWords, bgRgba) {
  const text = pickKoreanString(strings, 6, 24);
  const bytes = encode(text);
  const map = { w: 360, h: 240 };
  const ctx = createMockCtx(bgRgba);
  const recA = paintPlate(ctx, font, bytes, { map });
  if (!recA) {
    return makeCase('dialogue-plate', { diffPixels: 0, firstDiff: null }, 0, {
      textLength: text.length,
      plate: null,
    });
  }
  const fb = seedFb565(bgWords);
  const recB = paintRop4Plate565(fb, font, bytes, { map });
  const painted = recA.glyphs ?? 0;
  return makeCase('dialogue-plate', diffRgba(fb.toWorkingRgba(), ctx.data, FB_WIDTH, FB_HEIGHT), painted, {
    textLength: text.length,
    glyphs: recA.glyphs ?? 0,
    glyphs565: recB?.glyphs ?? 0,
    start: recA.start ?? null,
    end: recA.end ?? null,
  });
}

/* ------------------------------------------------------------------- timer */

/**
 * Case 4: `paintRoP4TimerHud` on an RGBA buffer vs
 * `paintRop4TimerHud565` on a seeded `Rop4Fb565` (`df2119_0` frame +
 * `df2120_0` strip expanded from the staged children; both lanes start
 * from the exact same RGB565 background words).
 */
async function auditTimerHud(rootAbs, bgWords, bgRgba) {
  const frameChild = (await readStagedJson(rootAbs, 'assets4/images/df2119_0.json')).children[0];
  const stripChild = (await readStagedJson(rootAbs, 'assets4/images/df2120_0.json')).children[0];
  const frame = { w: frameChild.w, h: frameChild.h, rgba: expandStagedChild(frameChild) };
  const strip = { w: stripChild.w, h: stripChild.h, rgba: expandStagedChild(stripChild) };
  const plan = buildRoP4TimerHud({
    w: FB_WIDTH, h: FB_HEIGHT, remainingMs: 75430, show: 1, run: 1,
    stripW: strip.w, stripH: strip.h,
  });
  const target = { width: FB_WIDTH, height: FB_HEIGHT, data: new Uint8ClampedArray(bgRgba) };
  const recA = paintRoP4TimerHud(target, plan, { frame, strip });
  const fb = seedFb565(bgWords);
  const recB = paintRop4TimerHud565(fb, plan, { frame, strip });
  return makeCase('timer-hud', diffRgba(fb.toWorkingRgba(), target.data, FB_WIDTH, FB_HEIGHT), recA.painted, {
    text: plan.text,
    painted565: recB.painted,
    frame: `df2119_0 ${frame.w}x${frame.h}`,
    strip: `df2120_0 ${strip.w}x${strip.h}`,
  });
}

/* ---------------------------------------------------------------- gameover */

/**
 * Case 5: one real roll frame (`df1535_0` def + `df1499_0` children) —
 * `paintRoP4GameOverFrame` on an RGBA buffer vs
 * `paintRop4GameOverFrame565` on a seeded `Rop4Fb565`. The frame is
 * picked deterministically: the first (column, frame) in native roll
 * order whose blits carry alpha/blend and actually paint, else the
 * first painting frame. Both lanes start from the same RGB565 words.
 */
async function auditGameOver(rootAbs, bgWords, bgRgba) {
  const { def } = await loadRoP4SpriteDef(createNodeFetchJson(rootAbs), 'df1535_0');
  const children = (await readStagedJson(rootAbs, 'assets4/images/df1499_0.json')).children;
  const maxFrames = rop4GameOverMaxFrames(def);
  let chosen = null;
  let fallback = null;
  for (let column = 0; column < maxFrames.length && !chosen; column += 1) {
    for (let frame = 0; frame <= maxFrames[column]; frame += 1) {
      const resolved = resolveRoP4GameOverFrame({
        def, children, column, frame, w: FB_WIDTH, h: FB_HEIGHT,
      });
      if (resolved.blits.length === 0) continue;
      const probe = paintRop4GameOverFrame565(seedFb565(bgWords), resolved, children);
      if (probe.painted <= 0) continue;
      const blended = resolved.blits.some((b) => b.alpha < 255 || b.blendMode !== 0);
      if (!fallback) fallback = { column, frame, resolved, blended };
      if (blended) {
        chosen = { column, frame, resolved, blended };
        break;
      }
    }
  }
  const pick = chosen ?? fallback;
  if (!pick) {
    return makeCase('gameover-roll', { diffPixels: 0, firstDiff: null }, 0, { def: 'df1535_0' });
  }
  const target = { width: FB_WIDTH, height: FB_HEIGHT, data: new Uint8ClampedArray(bgRgba) };
  const recA = paintRoP4GameOverFrame(target, pick.resolved, children);
  const fb = seedFb565(bgWords);
  const recB = paintRop4GameOverFrame565(fb, pick.resolved, children);
  return makeCase('gameover-roll', diffRgba(fb.toWorkingRgba(), target.data, FB_WIDTH, FB_HEIGHT), recA.painted, {
    def: 'df1535_0',
    img: 'df1499_0',
    column: pick.column,
    frame: pick.frame,
    blits: pick.resolved.blits.length,
    blended: pick.blended,
    painted565: recB.painted,
  });
}

/* ----------------------------------------------------------------- credits */

/**
 * Case 6: `paintRoP4CreditsFrame565` on a plain `createSurface4(400,
 * 240)` surface + `surface565ToRgba4` vs the same paint on
 * `Rop4Fb565.asSurface4()` + `toWorkingRgba`, over the real roll text
 * (`data/t_ko.json` string 235 through `font-mx.json` glyphs) at a
 * mid-roll scroll offset with glyphs on screen.
 */
async function auditCredits(rootAbs, font, encode) {
  const tko = await readStagedJson(rootAbs, 'assets4/data/t_ko.json');
  const roll = rop4CreditsRollFromText(tko.strings[235]);
  const bytes = encode(roll.text);
  const metrics = { m2: 0, m4: 0, m6: 360, m8: 240 };
  const lineCount = rop4CreditsNativeLineCount(bytes, metrics.m6);
  const layout = rop4CreditsLayout(bytes, metrics);
  const state = createRoP4CreditsState({ roll, metrics, lineCount });
  const frameState = { ...state, scrollY: 100 };
  const surfA = createSurface4(FB_WIDTH, FB_HEIGHT);
  const outA = paintRoP4CreditsFrame565(surfA, frameState, { font, layout });
  const expected = new Uint8ClampedArray(FB_PIXELS * 4);
  surface565ToRgba4(surfA, expected);
  const fb = new Rop4Fb565(FB_WIDTH, FB_HEIGHT);
  const outB = paintRoP4CreditsFrame565(fb.asSurface4(), frameState, { font, layout });
  const actual = fb.toWorkingRgba();
  return makeCase('credits-roll', diffRgba(actual, expected, FB_WIDTH, FB_HEIGHT), outA.glyphs, {
    stringId: 235,
    lineCount,
    scrollY: frameState.scrollY,
    glyphs565: outB.glyphs,
    ops: outA.ops,
  });
}

/* ---------------------------------------------------------------------- main */

/**
 * Run the Pack-4 RGB565 parity audit over the real staged files under
 * `<root>/public/assets4/`. Smoke mode runs room scene 0, the UI gfx
 * `paint` case, and the timer HUD; all mode additionally runs extra
 * room scenes, UI `paintOver`, the dialogue step & plate, the gameover
 * roll frame, and the credits roll frame. Returns
 * `{ ok, mode, width, height, caseCount, totalDiffPixels, cases }`.
 */
export async function runRop4Fb565Audit({ root = DEFAULT_ROOT, smoke = false } = {}) {
  const rootAbs = toRootAbsolute(root);
  const fontJson = await readStagedJson(rootAbs, 'assets4/font-mx.json');
  const font = createMxFont(fontJson);
  const encode = createCp949Encoder(font);
  const cases = [];

  const room0 = await auditRoomScene(rootAbs, 0);
  cases.push(room0.result);
  const bgWords = room0.words;
  const bgRgba = expandWordsToRgba(bgWords);

  if (!smoke) {
    for (const sceneId of [1, 2, 3]) {
      cases.push((await auditRoomScene(rootAbs, sceneId)).result);
    }
  }

  const uiEnv = await loadUiGfxCase(rootAbs, font, encode);
  cases.push(auditUiPaint(uiEnv, font));
  if (!smoke) cases.push(auditUiPaintOver(uiEnv, font, bgWords, bgRgba));

  if (!smoke) {
    const tko = await readStagedJson(rootAbs, 'assets4/data/t_ko.json');
    cases.push(auditDialogueStep(font, encode, tko.strings, bgWords, bgRgba));
    cases.push(auditDialoguePlate(font, encode, tko.strings, bgWords, bgRgba));
  }

  cases.push(await auditTimerHud(rootAbs, bgWords, bgRgba));

  if (!smoke) {
    cases.push(await auditGameOver(rootAbs, bgWords, bgRgba));
    cases.push(await auditCredits(rootAbs, font, encode));
  }

  const totalDiffPixels = cases.reduce((sum, c) => sum + c.diffPixels, 0);
  return {
    ok: totalDiffPixels === 0 && cases.every((c) => c.ok),
    mode: smoke ? 'smoke' : 'all',
    width: FB_WIDTH,
    height: FB_HEIGHT,
    caseCount: cases.length,
    totalDiffPixels,
    cases,
  };
}

/* --------------------------------------------------------------------- CLI */

/** True only when this module is the process entry point. */
function isMainModule() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(entry)).href;
  } catch {
    /* expected: non-file entry probes fail closed */
    return false;
  }
}

if (isMainModule()) {
  const smoke = !process.argv.includes('--all');
  runRop4Fb565Audit({ root: DEFAULT_ROOT, smoke }).then(
    (report) => {
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) process.exitCode = 1;
    },
    (error) => {
      console.error(JSON.stringify({ ok: false, mode: smoke ? 'smoke' : 'all', error: String(error?.message ?? error) }));
      process.exitCode = 1;
    },
  );
}
