// Wave 3A (`w3a-extra`), migrated to canonical `createCflUiExtraForm` +
// `drawCflUiForm` (Forms 48..52 loaded from real shipped `gameui.png` blobs
// `1_47.bin`..`1_51.bin`): `SPR 470:0:0` at (-159, -79) plus the `#00436f`
// alpha-128 navy scrim (never an opaque black base or SET_72 panorama),
// Form 48 close X before top numerals, medallions with cropped SET_30/32:1
// unread badges, baked titles, fixed SET_507 counters and the two-colour
// progress footer; Forms 49/50 right 466:45/467:9 list panels with 21px
// scroll pips, masked `??????` locked rows, and selection-gated detail
// text; Forms 51/52 folder rail/titles/counts/unread badges and 22:14 list;
// sidebar/rail/header drawn after close X on sub-forms; Form 51 hidden
// 929:0 stamp and `imgSet` selection payload; Form 52 playing row styling
// and rest jukebox 468:6; scroll arrow appear->idle promotion; headless,
// minimal-ctx, null-assets, and pure-draw safety.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
} from '../../../src/packs/rop5/render/form-paint.js';
import {
  CFL_UI_EVENT,
  CFL_UI_TOUCH_TYPE,
  drawCflUiForm,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiExtraForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import {
  buildRoP5ExtraState,
  createRoP5ExtraView,
  ROP5_EXTRA_CATEGORY,
  rop5ExtraActivate,
  rop5ExtraPageCount,
  rop5ExtraRows,
} from '../../../src/packs/rop5/ui/screens.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const PRESS = CFL_UI_TOUCH_TYPE.PRESS;
const RELEASE_IN = CFL_UI_TOUCH_TYPE.RELEASE_IN;

const PARSED_FORMS = Object.freeze({
  48: realParsedForm(48),
  49: realParsedForm(49),
  50: realParsedForm(50),
  51: realParsedForm(51),
  52: realParsedForm(52),
});

function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const texts = [];
  const draws = [];
  const scales = [];
  const translates = [];
  const rects = [];
  let saves = 0;
  let restores = 0;
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save() {
      saves += 1;
    },
    restore() {
      restores += 1;
    },
    translate(x, y) {
      translates.push([x, y]);
    },
    scale(x, y) {
      scales.push([x, y]);
    },
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    rect(x, y, w, h) {
      rects.push({ x, y, w, h });
    },
    clip: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push({ args, alpha: this.globalAlpha });
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return {
    ctx, fills, strokes, texts, draws, scales, translates, rects,
    counts: () => ({ saves, restores }),
  };
}

/** Fake sprite/image assets that record every spriteSet/imageAt lookup. */
function recordingAssets(seen, opts = {}) {
  const nullSets = opts.nullSets ?? [];
  const customImageAt = typeof opts.imageAt === 'function' ? opts.imageAt : null;
  return {
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      if (nullSets.includes(setNo)) return null;
      return {
        frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
        links: [{ flags: 0, index: 0 }],
        spriteDatas: Array.from({ length: 512 }, () => ({
          cuts: [{ frame: 0, dx: 0, dy: 0, duration: 0, link: 0 }],
          cutCount: 1,
        })),
        datas: null,
      };
    },
    spriteImage: (setNo, idx) => ({ setNo, idx, width: 8, height: 8 }),
    imageAt(setNo, imgNo) {
      seen.push({ type: 'imageAt', setNo, imgNo });
      if (customImageAt) return customImageAt(setNo, imgNo);
      return { w: 10, h: 10, drawable: { setNo, imgNo, width: 10, height: 10 } };
    },
  };
}

function renderExtra(form, assets = null, rec = recordingCtx()) {
  const ops = [];
  drawCflUiForm(rec.ctx, form, assets, { traceSink: (op) => ops.push(op) });
  return { rec, ops };
}

function fireKey(ctrl, touchType) {
  assert.ok(ctrl, 'control exists for keypress');
  return ctrl.fireEvent(CFL_UI_EVENT.KEYPRESS, {
    sender: ctrl,
    touchType,
    regIndex: ctrl.regIndex ?? null,
  });
}

function spriteOpAt(ops, setNo, dataIdx, x = null, y = null) {
  return ops.find((op) => op.kind === 'sprite'
    && op.setNo === setNo
    && op.dataIdx === dataIdx
    && (x === null || op.x === x)
    && (y === null || op.y === y)) ?? null;
}

function digitText(rec, drawable, glyphW, y, minX = 0) {
  const rows = rec.draws.filter((draw) => draw.args[0] === drawable
    && draw.args.length >= 9
    && draw.args[6] === y
    && draw.args[5] >= minX);
  rows.sort((a, b) => a.args[5] - b.args[5]);
  return rows.map((draw) => String(Math.round(draw.args[1] / glyphW))).join('');
}

function assertNoWireframes(rec) {
  for (const fill of rec.fills) {
    assert.notEqual(fill.style, '#162236', 'no #162236 wireframe fill');
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
  }
  assert.ok(!rec.fills.some((fill) => fill.x === 0 && fill.y === 0 && fill.h === 50),
    'no fake 50px header bar');
}

function assertNoSyntheticPanel(rec) {
  assert.ok(rec.fills.every((fill) => fill.style === '#00436f'),
    'only the native navy scrim fill, no synthetic detail plate');
  assert.ok(!rec.fills.some((fill) => fill.style === 'rgba(10, 14, 20, 0.94)'),
    'no synthetic detail-plate fill');
}

function assertNavyScrim(rec, ops) {
  assert.equal(rec.fills.length, 1, 'exactly one scrim fillRect');
  assert.equal(rec.fills[0].style, '#00436f', 'navy scrim colour');
  assert.ok(Math.abs(rec.fills[0].alpha - 128 / 255) < 1e-9, 'navy scrim alpha 128/255');
  assert.deepEqual(
    { x: rec.fills[0].x, y: rec.fills[0].y, w: rec.fills[0].w, h: rec.fills[0].h },
    { x: 0, y: 0, w: 960, h: 640 },
    'navy scrim covers the full surface',
  );
  const rectOp = ops.find((op) => op.kind === 'rect');
  assert.ok(rectOp, 'navy scrim rect trace op emitted');
  assert.equal(rectOp.color, '#00436f');
  assert.equal(rectOp.alphaByte, 128);
  assert.equal(rectOp.alpha, 128);
  assert.deepEqual(rectOp.box, [0, 0, 960, 640]);
  assert.deepEqual(rectOp.clip, [0, 0, 960, 640]);
}

function folderDrawables() {
  return {
    digits15: { img: 'digits23-15' },
    slash16: { img: 'slash23-16' },
    digits17: { img: 'digits23-17' },
    digits18: { img: 'digits23-18' },
    pipActive: { img: 'pip20' },
    pipIdle: { img: 'pip21' },
    badge23: { img: 'badge23-23' },
    iconOpen: { img: 'icon29' },
    iconPlaying: { img: 'icon27' },
    iconLocked: { img: 'icon28' },
    endOpen: { img: '508:34' },
    endLocked: { img: '508:31' },
    achOpen: { img: '509:33' },
    achLocked: { img: '509:30' },
  };
}

function folderAssets(seen, d) {
  return recordingAssets(seen, {
    imageAt: (setNo, imgNo) => {
      if (setNo === 23 && imgNo === 15) return { w: 110, h: 15, drawable: d.digits15 };
      if (setNo === 23 && imgNo === 16) return { w: 11, h: 15, drawable: d.slash16 };
      if (setNo === 23 && imgNo === 17) return { w: 170, h: 22, drawable: d.digits17 };
      if (setNo === 23 && imgNo === 18) return { w: 170, h: 22, drawable: d.digits18 };
      if (setNo === 23 && imgNo === 20) return { w: 24, h: 22, drawable: d.pipActive };
      if (setNo === 23 && imgNo === 21) return { w: 24, h: 22, drawable: d.pipIdle };
      if (setNo === 23 && imgNo === 23) return { w: 88, h: 57, drawable: d.badge23 };
      if (setNo === 23 && imgNo === 29) return { w: 55, h: 59, drawable: d.iconOpen };
      if (setNo === 23 && imgNo === 27) return { w: 55, h: 59, drawable: d.iconPlaying };
      if (setNo === 23 && imgNo === 28) return { w: 55, h: 59, drawable: d.iconLocked };
      if (setNo === 508 && imgNo === 34) return { w: 55, h: 50, drawable: d.endOpen };
      if (setNo === 508 && imgNo === 31) return { w: 55, h: 50, drawable: d.endLocked };
      if (setNo === 509 && imgNo === 33) return { w: 55, h: 50, drawable: d.achOpen };
      if (setNo === 509 && imgNo === 30) return { w: 55, h: 50, drawable: d.achLocked };
      if (setNo === 21) return { w: 102, h: 98, drawable: { img: `folder21-${imgNo}` } };
      return null;
    },
  });
}

function taggedItems(groups) {
  const items = [];
  let id = 0;
  for (const group of groups) {
    for (let i = 0; i < group.count; i += 1) {
      const unlocked = i < (group.unlocked ?? 0);
      items.push({
        id,
        title: unlocked ? `${group.folder} ${i + 1}` : null,
        description: '설명',
        unlocked,
        categoryName: group.folder,
        unread: unlocked && i === 0 && group.unread === true,
      });
      id += 1;
    }
  }
  return items;
}

function pipDraws(rec, d) {
  return rec.draws.filter((draw) => draw.args[0] === d.pipActive || draw.args[0] === d.pipIdle);
}

function rowIconImgs(ops, setNo) {
  return ops.filter((op) => op.role === 'rowIcon' && op.setNo === setNo).map((op) => op.imgNo);
}

function realExtraTables() {
  return parseRoP5Tables(new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin',
  ))));
}

test('wave3-extra: FORM48 hydration carries 470:0, 22:*, 465:* and required sets from form-paint', () => {
  const hydration48 = ROP5_FORM_HYDRATION[48];
  const required48 = ROP5_FORM_REQUIRED_SETS[48];
  const pairs = hydration48.sprites.map((sprite) => `${sprite.set}:${sprite.data}`);
  const expected = [
    ['470:0', 'form-background', undefined],
    ['22:0', 'form-rail', undefined],
    ['465:0', 'form-header', undefined],
    ['22:23', 'form-cancel', 'ExtraCancel'],
    ['465:43', 'form-banner', undefined],
    ['465:3', 'form-card', 'EndingBtn'],
    ['465:7', 'form-card', 'AchievementBtn'],
    ['465:11', 'form-card', 'ArtworkBtn'],
    ['465:15', 'form-card', 'SoundBtn'],
    ['465:31', 'form-card', 'EndingBtn'],
    ['465:34', 'form-card', 'AchievementBtn'],
    ['465:37', 'form-card', 'ArtworkBtn'],
    ['465:40', 'form-card', 'SoundBtn'],
    ['465:19', 'form-card', 'EndingBtn'],
    ['465:22', 'form-card', 'AchievementBtn'],
    ['465:25', 'form-card', 'ArtworkBtn'],
    ['465:28', 'form-card', 'SoundBtn'],
  ];
  for (const [pair, role, panel] of expected) {
    assert.ok(pairs.includes(pair), `missing sprite ${pair}`);
    const entry = hydration48.sprites.find((s) => `${s.set}:${s.data}` === pair);
    assert.equal(entry.role, role, `${pair} role`);
    assert.equal(entry.panel, panel, `${pair} panel`);
  }
  assert.deepEqual(
    [...hydration48.panels],
    ['pnlBG', 'pnlTitle', 'EndingBtn', 'AchievementBtn', 'ArtworkBtn', 'SoundBtn'],
  );
  assert.deepEqual([...hydration48.hideSets], [30]);
  assert.deepEqual(
    [...required48],
    [22, 30, 72, 263, 465, 466, 467, 468, 469, 470, 929],
  );
  assert.ok(Object.isFrozen(hydration48));
  assert.ok(Object.isFrozen(hydration48.panels));
  assert.ok(Object.isFrozen(hydration48.sprites));
  assert.ok(Object.isFrozen(hydration48.hideSets));
  assert.ok(Object.isFrozen(required48));
});

test('wave3-extra: Form 48 hub paints 470:0 + navy scrim, close X, native Z-order, SET_507 counters, badges and progress footer', () => {
  const seen = [];
  const extra = createCflUiExtraForm(PARSED_FORMS[48], {
    surface: SURFACE,
    categoryCounts: [[1, 2], [1, 2], [1, 2], [1, 2]],
    unreadCounts: [0, 0, 0, 0],
  });
  const { rec, ops } = renderExtra(extra.form, recordingAssets(seen));
  assertNavyScrim(rec, ops);
  assertNoWireframes(rec);
  assertNoSyntheticPanel(rec);

  assert.equal(ops.filter((op) => op.setNo === 72).length, 0, 'native Extra never paints SET_72');
  assert.equal(rec.scales.length, 0, 'no scaled SET_72 panorama');
  assert.equal(ops[0]?.kind, 'sprite', '470:0 is the first op');
  assert.equal(ops[0]?.setNo, 470);
  assert.equal(ops[0]?.dataIdx, 0);
  assert.equal(ops[0]?.x, -159);
  assert.equal(ops[0]?.y, -79);

  const at = (op) => ops.indexOf(op);
  const bg = spriteOpAt(ops, 470, 0, -159, -79);
  const closeX = spriteOpAt(ops, 22, 23, 851, 0);
  const firstTop = spriteOpAt(ops, 465, 31, 159, 189);
  const firstMedallion = spriteOpAt(ops, 465, 3, 207, 225);
  const firstTitle = spriteOpAt(ops, 465, 19, 210, 376);
  const lastTitle = spriteOpAt(ops, 465, 28, 698, 376);
  const rail = spriteOpAt(ops, 22, 0, 0, -79);
  const header = spriteOpAt(ops, 465, 0, 0, 0);
  const banner = spriteOpAt(ops, 465, 43, 326, 565);
  assert.ok(bg && closeX && firstTop && firstMedallion && firstTitle && lastTitle && rail && header && banner,
    'Form 48 rest art landmarks emitted');
  assert.ok(at(closeX) < at(firstTop), 'close X 22:23 before top numerals');
  assert.ok(at(firstTop) < at(firstMedallion), 'top numerals before medallions');
  assert.ok(at(firstMedallion) < at(firstTitle), 'medallions before baked titles');
  assert.ok(at(lastTitle) < at(rail), 'baked titles before left rail');
  assert.ok(at(rail) < at(header), 'rail before header 465:0');
  assert.ok(at(header) < at(banner), 'header before bottom plate 465:43');

  const sprite465 = ops.filter((op) => op.kind === 'sprite' && op.setNo === 465);
  assert.equal(sprite465.length, 14, '465 header + banner + 4 medallions + 4 top numerals + 4 titles');
  assert.ok(sprite465.every((op) => op.alpha === 255), 'hub art stays at full brightness');
  for (const [x, y] of [[207, 225], [380, 225], [557, 225], [724, 225]]) {
    assert.ok(sprite465.some((op) => op.x === x && op.y === y), `medallion at (${x}, ${y})`);
  }
  for (const x of [159, 332, 509, 676]) {
    assert.ok(sprite465.some((op) => op.x === x && op.y === 189), `top numeral at (${x}, 189)`);
  }
  for (const x of [210, 353, 552, 698]) {
    assert.ok(sprite465.some((op) => op.x === x && op.y === 376), `baked title at (${x}, 376)`);
  }
  assert.equal(ops.filter((op) => op.setNo === 30).length, 0, 'zero unread hides all SET_30 badges');

  // Rest/overlay hydration state on the real form.
  for (const reg of [2, 6, 9, 12, 15, 18, 25, 32, 39, 46, 49, 52, 55, 62, 65, 68]) {
    assert.equal(extra.form.controlByReg(reg).isHidden(), false, `rest reg ${reg} visible`);
  }
  for (const reg of [3, 4, 5, 7, 8, 10, 11, 13, 14, 16, 17, 19, 20, 21, 69, 70]) {
    assert.equal(extra.form.controlByReg(reg).isHidden(), true, `overlay reg ${reg} hidden`);
  }

  // Two-colour progress footer text.
  const textOps = ops.filter((op) => op.kind === 'text');
  assert.deepEqual(textOps.map((op) => op.text), ['엑스트라 달성도', '50% (4/8)']);
  assert.equal(textOps[0].color, '#0c84c8');
  assert.equal(textOps[1].color, '#84e4f5');
  assert.deepEqual(textOps[0].clip, [354, 587, 341, 32]);
  assert.deepEqual(textOps[1].clip, [354, 587, 341, 32]);

  // Bitmap SET_507 counters at native starts (y=411) for default 8/254 (2/55, 2/47, 2/113, 2/39).
  const digits507 = { img: 'digits507' };
  const slash507 = { img: 'slash507' };
  const badge32 = { img: 'badge32' };
  const hubAssets = (lookupSeen) => recordingAssets(lookupSeen, {
    imageAt: (setNo, idx) => {
      if (setNo === 507 && idx === 13) return { w: 110, h: 21, drawable: digits507 };
      if (setNo === 507 && idx === 14) return { w: 11, h: 21, drawable: slash507 };
      if (setNo === 32 && idx === 1) return { w: 110, h: 16, drawable: badge32 };
      return null;
    },
  });

  const nativeExtra = createCflUiExtraForm(PARSED_FORMS[48], {
    surface: SURFACE,
    unlocked: 8,
    total: 254,
  });
  const nativeRun = renderExtra(nativeExtra.form, hubAssets([]));
  const slashDraws = nativeRun.rec.draws.filter((draw) => draw.args[0] === slash507);
  assert.deepEqual(
    slashDraws.map((draw) => [draw.args[1], draw.args[2]]),
    [[274, 411], [444, 411], [618, 411], [785, 411]],
    'SET_507:14 slashes land at native x coordinates y=411',
  );
  assert.equal(digitText(nativeRun.rec, digits507, 11, 411, 250).slice(0, 4), '0255', 'ending counter 02/55');
  const artworkDigits = nativeRun.rec.draws
    .filter((draw) => draw.args[0] === digits507 && draw.args[6] === 411 && draw.args[5] >= 590 && draw.args[5] < 700)
    .sort((a, b) => a.args[5] - b.args[5])
    .map((draw) => String(Math.round(draw.args[1] / 11))).join('');
  assert.equal(artworkDigits, '02113', 'artwork counter keeps 2-digit unlocked + 3-digit total 02/113');
  assert.deepEqual(
    nativeRun.ops.filter((op) => op.kind === 'text').map((op) => op.text),
    ['엑스트라 달성도', '3% (8/254)'],
  );
  const counterOps = nativeRun.ops.filter((op) => op.setNo === 507);
  assert.equal(counterOps.length, 12, '8 counter digits + 4 slash image ops');
  const nativeTitleEnd = nativeRun.ops.indexOf(spriteOpAt(nativeRun.ops, 465, 28, 698, 376));
  const nativeRailIdx = nativeRun.ops.indexOf(spriteOpAt(nativeRun.ops, 22, 0, 0, -79));
  for (const op of counterOps) {
    const idx = nativeRun.ops.indexOf(op);
    assert.ok(idx > nativeTitleEnd && idx < nativeRailIdx, 'SET_507 counter between titles and rail');
  }

  // Unread badges: SET_30:* width variants (2 -> 30:1, 15 -> 30:0, 120 -> 30:2, 1 -> 30:1) + cropped 32:1 digits.
  const badgeExtra = createCflUiExtraForm(PARSED_FORMS[48], {
    surface: SURFACE,
    categoryCounts: [[2, 55], [15, 47], [120, 113], [1, 39]],
    unreadCounts: [2, 15, 120, 1],
  });
  const badgeRun = renderExtra(badgeExtra.form, hubAssets([]));
  const badgeSprites = badgeRun.ops.filter((op) => op.kind === 'sprite' && op.setNo === 30);
  assert.deepEqual(
    badgeSprites.map((op) => [op.dataIdx, op.x, op.y]),
    [[1, 306, 225], [0, 474, 225], [2, 640, 225], [1, 823, 225]],
    'SET_30 badge variants for 2/15/120/1 at native 1_47.bin positions',
  );
  const badgeNums = badgeRun.ops.filter((op) => op.kind === 'number' && op.setNo === 32);
  assert.deepEqual(
    badgeNums.map((op) => [op.value, op.digits, op.box[0], op.box[1]]),
    [[2, 1, 328, 243], [15, 2, 507, 243], [120, 3, 684, 243], [1, 1, 845, 243]],
    'SET_32 unread trace boxes match native right-aligned coordinates',
  );
  const badgeDigitDraws = badgeRun.rec.draws.filter((draw) => draw.args[0] === badge32);
  assert.equal(badgeDigitDraws.length, 7, '1 + 2 + 3 + 1 cropped digit draws');
  assert.ok(badgeDigitDraws.every((draw) => draw.args.length >= 9 && draw.args[3] === 11 && draw.args[4] === 16),
    'badge digits cropped to 11x16, never the uncropped 110x16 strip');
  assert.ok(badgeDigitDraws.every((draw) => draw.args[7] === 11 && draw.args[8] === 16),
    'badge destination glyphs stay 11x16');

  // setState clears badges to 0 cleanly; bare Form 48 still defaults to hub 0/254.
  badgeExtra.setState({ unreadCounts: [0, 0, 0, 0] });
  const clearedRun = renderExtra(badgeExtra.form, hubAssets([]));
  assert.equal(clearedRun.ops.filter((op) => op.setNo === 30 || op.setNo === 32).length, 0,
    'setState unreadCounts=0 clears all badges');
  const bareExtra = createCflUiExtraForm(PARSED_FORMS[48], { surface: SURFACE });
  const bareRun = renderExtra(bareExtra.form, recordingAssets([]));
  assert.ok(spriteOpAt(bareRun.ops, 465, 3, 207, 225), 'bare Form 48 paints hub medallions');
  assert.equal(bareRun.ops.filter((op) => op.setNo === 466).length, 0, 'bare Form 48 paints no sub-form');
  assert.ok(bareRun.ops.some((op) => op.kind === 'text' && op.text === '0% (0/254)'));

  // Release-in-only touch wiring on hub category panels (74..77) and close (73).
  const picked = [];
  const closes = [];
  const wired = createCflUiExtraForm(PARSED_FORMS[48], {
    surface: SURFACE,
    onSelectCategory: (arg) => picked.push(arg),
    onClose: (arg) => closes.push(arg),
  });
  for (const reg of [74, 75, 76, 77]) {
    assert.equal(fireKey(wired.form.controlByReg(reg), PRESS), false);
    assert.equal(fireKey(wired.form.controlByReg(reg), RELEASE_IN), true);
  }
  assert.deepEqual(picked.map((arg) => arg.formId), [49, 50, 51, 52]);
  assert.equal(fireKey(wired.form.controlByReg(73), PRESS), false);
  assert.equal(fireKey(wired.form.controlByReg(73), RELEASE_IN), true);
  assert.deepEqual(closes, [{ reason: 'cancel' }]);
});

test('wave3-extra: Forms 49..52 sub-forms render SET_466..469, never the hub or SET_72', () => {
  const subforms = [
    { formId: 49, setNo: 466, sidebar: 6, closeReg: 67, title: '엔딩 A', panel: [466, 45, 379, 25], hasJukebox: false },
    { formId: 50, setNo: 467, sidebar: 6, closeReg: 64, title: '첫 도전', panel: [467, 9, 379, 25], hasJukebox: false },
    { formId: 51, setNo: 469, sidebar: 3, closeReg: 83, title: '일러스트 1', panel: [22, 14, 340, 90], hasJukebox: false },
    { formId: 52, setNo: 468, sidebar: 3, closeReg: 87, title: '메인 테마', panel: [22, 14, 340, 90], hasJukebox: true },
  ];
  for (const def of subforms) {
    const seen = [];
    const extra = createCflUiExtraForm(PARSED_FORMS[def.formId], {
      surface: SURFACE,
      unlocked: 1,
      total: 2,
      items: [
        { title: def.title, description: '설명 문장', unlocked: true },
        { title: null, description: null, unlocked: false },
      ],
    });
    const { rec, ops } = renderExtra(extra.form, recordingAssets(seen));
    assertNavyScrim(rec, ops);
    assertNoWireframes(rec);
    assertNoSyntheticPanel(rec);
    assert.equal(ops.filter((op) => op.setNo === 72).length, 0, `Form ${def.formId} never paints SET_72`);
    assert.equal(ops.filter((op) => op.setNo === 465).length, 0, `Form ${def.formId} never paints hub 465`);
    assert.equal(ops.filter((op) => op.setNo === 929).length, 0, `Form ${def.formId} list view paints no 929 stamp`);
    assert.ok(spriteOpAt(ops, 470, 0, -159, -79), `Form ${def.formId} paints 470:0 vignette`);
    assert.ok(spriteOpAt(ops, def.panel[0], def.panel[1], def.panel[2], def.panel[3]),
      `Form ${def.formId} list panel`);
    assert.ok(spriteOpAt(ops, 22, 6) === null && spriteOpAt(ops, 22, 10) === null,
      `Form ${def.formId} 2-item list paints no scroll arrows`);
    assert.ok(spriteOpAt(ops, 22, 7) === null && spriteOpAt(ops, 22, 11) === null,
      `Form ${def.formId} 2-item list hides appear arrows`);
    const closeX = spriteOpAt(ops, 22, 23, 851, 0);
    // The ending sidebar slides in on 466:7, then changes to the idle 466:6.
    const sidebar = spriteOpAt(ops, def.setNo, def.formId === 49 ? 7 : def.sidebar, 0, -63);
    if (def.formId === 49) {
      assert.equal(extra.form.controlByReg(59).fireEvent(CFL_UI_EVENT.SPRITE_END, {}), true);
      const settled = renderExtra(extra.form, recordingAssets([]));
      assert.ok(spriteOpAt(settled.ops, def.setNo, def.sidebar, 0, -63), 'ending sidebar at rest');
      assert.equal(spriteOpAt(settled.ops, def.setNo, 7), null);
    }
    const rail = spriteOpAt(ops, 22, 0, 0, -79);
    const header = spriteOpAt(ops, def.setNo, 0, 0, 0);
    assert.ok(closeX && sidebar && rail && header, `Form ${def.formId} chrome sprites emitted`);
    assert.ok(ops.indexOf(closeX) < ops.indexOf(sidebar), `Form ${def.formId} close X before sidebar`);
    assert.ok(ops.indexOf(sidebar) < ops.indexOf(rail), `Form ${def.formId} sidebar before rail`);
    assert.ok(ops.indexOf(rail) < ops.indexOf(header), `Form ${def.formId} rail before header`);
    assert.ok(ops.some((op) => op.kind === 'text' && op.text === def.title), `Form ${def.formId} row title`);
    assert.equal(ops.filter((op) => op.role === 'detailTitle' || op.role === 'detailDescription').length, 0,
      `Form ${def.formId} emits no detail text before selection`);
    if (def.hasJukebox) {
      assert.ok(spriteOpAt(ops, 468, 6, 0, 540), 'Form 52 rest jukebox 468:6 at (0, 540)');
      assert.equal(spriteOpAt(ops, 468, 7), null, 'Form 52 playing jukebox 468:7 hidden at rest');
    }

    // Bare sub-form (no items) still resolves to its own formId/header.
    const bare = createCflUiExtraForm(PARSED_FORMS[def.formId], { surface: SURFACE });
    const bareRun = renderExtra(bare.form, recordingAssets([]));
    assert.equal(bare.formId, def.formId);
    assert.ok(spriteOpAt(bareRun.ops, def.setNo, 0, 0, 0), `bare Form ${def.formId} header`);
    assert.equal(bareRun.ops.filter((op) => op.setNo === 465).length, 0);

    // Close button fires on RELEASE_IN only.
    const closes = [];
    const closeable = createCflUiExtraForm(PARSED_FORMS[def.formId], {
      surface: SURFACE,
      onClose: (arg) => closes.push(arg),
    });
    assert.equal(fireKey(closeable.form.controlByReg(def.closeReg), PRESS), false);
    assert.equal(fireKey(closeable.form.controlByReg(def.closeReg), RELEASE_IN), true);
    assert.deepEqual(closes, [{ reason: 'cancel' }]);
  }
});

test('wave3-extra: locked rows mask as ?????? in native grey with locked icons and baseImg 18', () => {
  const d = folderDrawables();
  const cases = [
    { formId: 49, openTitle: '엔딩 A', openIcon: d.endOpen, lockIcon: d.endLocked, textX: 580, iconX: 525 },
    { formId: 50, openTitle: '첫 도전', openIcon: d.achOpen, lockIcon: d.achLocked, textX: 580, iconX: 525 },
    { formId: 51, openTitle: '일러스트 1', openIcon: d.iconOpen, lockIcon: d.iconLocked, textX: 510, iconX: 455 },
    { formId: 52, openTitle: '메인 테마', openIcon: d.iconOpen, lockIcon: d.iconLocked, textX: 510, iconX: 455 },
  ];
  for (const entry of cases) {
    const extra = createCflUiExtraForm(PARSED_FORMS[entry.formId], {
      surface: SURFACE,
      items: [
        { title: entry.openTitle, description: '공개 설명', unlocked: true },
        { title: '숨겨진 제목', description: '숨겨진 조건', unlocked: false },
      ],
    });
    const { rec, ops } = renderExtra(extra.form, folderAssets([], d));
    const texts = ops.filter((op) => op.kind === 'text');
    const openRow = texts.find((op) => op.text === entry.openTitle);
    const lockRow = texts.find((op) => op.text === '??????');
    assert.ok(openRow && openRow.x === entry.textX && openRow.color === '#01c2ee',
      `Form ${entry.formId} unlocked row`);
    assert.ok(lockRow && lockRow.x === entry.textX && lockRow.color === '#7d7d7d',
      `Form ${entry.formId} locked row masked ?????? in #7d7d7d`);
    assert.ok(!texts.some((op) => op.text === '숨겨진 제목' || op.text === '???' || op.text === '잠김'),
      `Form ${entry.formId} never leaks raw locked title or old mask`);

    const rowNums = ops.filter((op) => op.role === 'rowNumber');
    assert.deepEqual(
      rowNums.map((op) => [op.value, op.baseImg, op.digits, op.leadingZero]),
      [[1, 17, 2, true], [2, 18, 2, true]],
      `Form ${entry.formId} row number strips use 23:17 open / 23:18 locked`,
    );
    assert.ok(rec.draws.some((draw) => draw.args[0] === entry.openIcon && draw.args[1] === entry.iconX),
      `Form ${entry.formId} unlocked row icon`);
    assert.ok(rec.draws.some((draw) => draw.args[0] === entry.lockIcon && draw.args[1] === entry.iconX),
      `Form ${entry.formId} locked row icon`);
    assertNoWireframes(rec);
    assertNoSyntheticPanel(rec);
  }
});

test('wave3-extra: Forms 49/50 detail texts stay in the left callout, track selection, and gate replay on release-in', () => {
  const cases = [
    { formId: 49, title: '엔딩 A', desc: '엔딩 설명 문장', rowReg: 46, closeReg: 67 },
    { formId: 50, title: '첫 도전', desc: '도전과제 설명 문장', rowReg: 43, closeReg: 64 },
  ];
  for (const entry of cases) {
    const items = [
      { title: entry.title, description: entry.desc, unlocked: true },
      { title: '잠김 항목', description: '아직 잠긴 조건', unlocked: false },
    ];
    const unselected = createCflUiExtraForm(PARSED_FORMS[entry.formId], {
      surface: SURFACE,
      selectedIndex: -1,
      items,
    });
    const unselRun = renderExtra(unselected.form, recordingAssets([]));
    assert.equal(unselRun.ops.filter((op) => op.x < 580 && op.kind === 'text').length, 0,
      `Form ${entry.formId} paints no left callout text before selection`);
    assert.ok(unselRun.ops.filter((op) => op.role === 'itemTitle').every((op) => op.x === 580),
      `Form ${entry.formId} list rows stay at x=580 clear of sidebar and callout`);

    const selects = [];
    const replays = [];
    const selected = createCflUiExtraForm(PARSED_FORMS[entry.formId], {
      surface: SURFACE,
      selectedIndex: 0,
      items,
      onSelectItem: (arg) => selects.push(arg),
      onReplay: (arg) => replays.push(arg),
    });
    const selRun = renderExtra(selected.form, recordingAssets([]));
    assertNoSyntheticPanel(selRun.rec);
    assertNoWireframes(selRun.rec);
    const detailTitle = selRun.ops.find((op) => op.role === 'detailTitle');
    const detailDesc = selRun.ops.find((op) => op.role === 'detailDescription');
    assert.ok(detailTitle && detailTitle.text === entry.title && detailTitle.color === '#01c2ee',
      `Form ${entry.formId} detailTitle emitted`);
    assert.deepEqual(detailTitle.box, [122, 113, 308, 50]);
    assert.ok(detailDesc && detailDesc.text === entry.desc && detailDesc.color === '#01c2ee',
      `Form ${entry.formId} detailDescription emitted`);
    assert.deepEqual(detailDesc.box, [122, 194, 308, 235]);
    assert.ok(selRun.ops.some((op) => op.role === 'itemTitle' && op.text === entry.title && op.x === 580),
      `Form ${entry.formId} keeps selected row in the right list`);

    // Switching to locked item dims detail text to native locked grey.
    assert.equal(fireKey(selected.form.controlByReg(entry.rowReg), PRESS), false);
    assert.equal(selects.length, 0);
    assert.equal(fireKey(selected.form.controlByReg(entry.rowReg), RELEASE_IN), true);
    assert.equal(selects.length, 1);
    assert.equal(selects[0].index, 1);
    const lockedRun = renderExtra(selected.form, recordingAssets([]));
    assert.equal(lockedRun.ops.find((op) => op.role === 'detailTitle')?.color, '#7d7d7d');
    assert.equal(lockedRun.ops.find((op) => op.role === 'detailDescription')?.color, '#7d7d7d');
    assert.ok(lockedRun.ops.some((op) => op.role === 'itemTitle' && op.text === '??????' && op.color === '#7d7d7d'));

    if (entry.formId === 49) {
      const replayCtrl = selected.form.controlByReg(26);
      assert.equal(fireKey(replayCtrl, PRESS), false);
      assert.equal(replays.length, 0);
      assert.equal(fireKey(replayCtrl, RELEASE_IN), true);
      assert.equal(replays.length, 1);
      assert.equal(replays[0].kind, 'replay');
      assert.equal(replays[0].panel, 'ReplayBtn');
    }
  }
});

test('wave3-extra: sub-form scroll arrows hide on 2 items and promote appear->idle across pagination', () => {
  const sevenItems = () => Array.from({ length: 7 }, (_, i) => ({
    id: i, title: `항목 ${i + 1}`, description: '설명', unlocked: i < 2,
  }));
  const defs = [
    { formId: 49, arrowX: 614, upIdle: 31, upAppear: 32, downIdle: 36, downAppear: 37 },
    { formId: 50, arrowX: 614, upIdle: 28, upAppear: 29, downIdle: 33, downAppear: 34 },
    { formId: 51, arrowX: 622, upIdle: 43, upAppear: 44, downIdle: 49, downAppear: 50 },
    { formId: 52, arrowX: 622, upIdle: 42, upAppear: 43, downIdle: 48, downAppear: 49 },
  ];
  for (const def of defs) {
    const extra = createCflUiExtraForm(PARSED_FORMS[def.formId], {
      surface: SURFACE,
      items: sevenItems(),
      page: 0,
    });
    assert.equal(extra.form.controlByReg(def.upIdle).isHidden(), true, `Form ${def.formId} page 0 up idle hidden`);
    assert.equal(extra.form.controlByReg(def.upAppear).isHidden(), true, `Form ${def.formId} page 0 up appear hidden`);
    assert.equal(extra.form.controlByReg(def.downAppear).isHidden(), false, `Form ${def.formId} page 0 down appear shown`);
    assert.equal(extra.form.controlByReg(def.downIdle).isHidden(), true, `Form ${def.formId} page 0 down idle waits for SPRITE_END`);

    extra.form.controlByReg(def.downAppear).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
    const page0Run = renderExtra(extra.form, recordingAssets([]));
    assert.ok(spriteOpAt(page0Run.ops, 22, 10, def.arrowX, 460),
      `Form ${def.formId} page 0 down idle 22:10 at (${def.arrowX}, 460)`);
    assert.equal(spriteOpAt(page0Run.ops, 22, 6), null, `Form ${def.formId} page 0 omits up arrow`);
    assert.equal(page0Run.ops.filter((op) => op.setNo === 466 && (op.dataIdx === 24 || op.dataIdx === 28)).length, 0);
    assert.equal(page0Run.ops.filter((op) => op.setNo === 467 && (op.dataIdx === 27 || op.dataIdx === 31)).length, 0);

    extra.setState({ page: 1 });
    assert.equal(extra.form.controlByReg(def.downIdle).isHidden(), true, `Form ${def.formId} page 1 down hidden`);
    assert.equal(extra.form.controlByReg(def.upAppear).isHidden(), false, `Form ${def.formId} page 1 up appear shown`);
    extra.form.controlByReg(def.upAppear).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
    const page1Run = renderExtra(extra.form, recordingAssets([]));
    assert.ok(spriteOpAt(page1Run.ops, 22, 6, def.arrowX, 98),
      `Form ${def.formId} page 1 up idle 22:6 at (${def.arrowX}, 98)`);
    assert.equal(spriteOpAt(page1Run.ops, 22, 10), null, `Form ${def.formId} page 1 omits down arrow`);
  }
});

test('wave3-extra: untagged 113-item Artwork partitions 27/4/82 (23 pips) and 39-item Soundtrack partitions 24/15 (20 pips)', () => {
  const d = folderDrawables();
  const artExtra = createCflUiExtraForm(PARSED_FORMS[51], {
    surface: SURFACE,
    unlocked: 0,
    total: 113,
    items: Array.from({ length: 113 }, (_, i) => ({
      id: i, title: `아트 ${i + 1}`, unlocked: false,
    })),
  });
  const artRun = renderExtra(artExtra.form, folderAssets([], d));
  assert.equal(digitText(artRun.rec, d.digits17, 17, 608, 900), '113', 'total renders full 113, never 13');
  assert.equal(digitText(artRun.rec, d.digits17, 17, 608), '00113', 'bottom counter padded 00/113');
  assert.ok(spriteOpAt(artRun.ops, 22, 32, 907, 609), 'bottom slash 22:32 at (907, 609)');
  assert.equal(artRun.ops.filter((op) => op.setNo === 929).length, 0, 'list view paints no 929 stamp');
  assert.equal(digitText(artRun.rec, d.digits15, 11, 228), '0027', 'folder 0 digits partition to 00/27');
  assert.equal(digitText(artRun.rec, d.digits15, 11, 347), '0004', 'folder 1 digits partition to 00/04');
  assert.equal(digitText(artRun.rec, d.digits15, 11, 466), '0082', 'folder 2 digits partition to 00/82');
  assert.equal(pipDraws(artRun.rec, d).length, 23, 'Artwork folder 0 emits 23 scroll pips (27 - 4)');
  assert.deepEqual(
    artRun.rec.draws.filter((draw) => draw.args[0] === d.slash16).map((draw) => [draw.args[1], draw.args[2]]),
    [[242, 228], [242, 347], [242, 466]],
    'every Artwork folder paints IMG 23:16 slash at x=242',
  );
  for (const [img, x, y] of [['folder21-1', 196, 124], ['folder21-2', 196, 243], ['folder21-4', 196, 362]]) {
    assert.ok(artRun.rec.draws.some((draw) => draw.args[0]?.img === img && draw.args[1] === x && draw.args[2] === y),
      `${img} folder icon at (${x}, ${y})`);
  }
  const story = artRun.ops.find((op) => op.role === 'folderTitle' && op.text === '스토리');
  assert.ok(story && story.anchorX === 247 && story.color === '#ffe700', 'selected folder 스토리');
  for (const label of ['보너스', '프로필']) {
    const entry = artRun.ops.find((op) => op.role === 'folderTitle' && op.text === label);
    assert.ok(entry && entry.anchorX === 247 && entry.color === '#b2b810', `idle folder ${label}`);
  }

  const soundExtra = createCflUiExtraForm(PARSED_FORMS[52], {
    surface: SURFACE,
    unlocked: 0,
    total: 39,
    items: Array.from({ length: 39 }, (_, i) => ({
      id: i, title: `곡 ${i + 1}`, unlocked: false,
    })),
  });
  const soundRun = renderExtra(soundExtra.form, folderAssets([], d));
  assert.equal(digitText(soundRun.rec, d.digits15, 11, 224), '0024', 'soundtrack folder 0 digits partition to 00/24 at y=224');
  assert.equal(digitText(soundRun.rec, d.digits15, 11, 343), '0015', 'soundtrack folder 1 digits partition to 00/15 at y=343');
  assert.equal(pipDraws(soundRun.rec, d).length, 20, 'Soundtrack folder 0 emits 20 scroll pips (24 - 4)');
  assert.equal(digitText(soundRun.rec, d.digits17, 17, 608), '0039', 'soundtrack counter padded 00/39');
  const bgm = soundRun.ops.find((op) => op.role === 'folderTitle' && op.text === 'BGM');
  assert.ok(bgm && bgm.anchorX === 247 && bgm.color === '#ffe700', 'selected BGM folder');
  assert.ok(!soundRun.rec.draws.some((draw) => draw.args[0]?.img === 'folder21-4'),
    'soundtrack paints only its two folders');
});

test('wave3-extra: live buildRoP5ExtraState assigns native SET_13 (27/4/82) and SET_11 (24/15) folders even when locked', () => {
  const tables = parseRoP5Tables(new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin',
  ))));
  const fresh = buildRoP5ExtraState(tables, null);
  const artFresh = fresh.categories[ROP5_EXTRA_CATEGORY.ARTWORK];
  const sndFresh = fresh.categories[ROP5_EXTRA_CATEGORY.SOUNDTRACK];

  assert.deepEqual(
    artFresh.folders.map((folder) => [folder.title, folder.unlocked, folder.total]),
    [['스토리', 0, 27], ['보너스', 0, 4], ['프로필', 0, 82]],
    'fresh Artwork state partitions SET_13 into 27 / 4 / 82 folders',
  );
  assert.deepEqual(
    sndFresh.folders.map((folder) => [folder.title, folder.unlocked, folder.total]),
    [['BGM', 0, 24], ['보너스', 0, 15]],
    'fresh Soundtrack state partitions SET_11 into 24 / 15 folders',
  );
  assert.ok(artFresh.items.every((item) => typeof item.folder === 'string' && Number.isInteger(item.folderIndex)));
  assert.ok(sndFresh.items.every((item) => typeof item.folder === 'string' && Number.isInteger(item.folderIndex)));
  assert.equal(artFresh.items[0].description, null, 'locked Artwork description stays masked');
  assert.equal(artFresh.items[27].folder, '보너스');
  assert.equal(artFresh.items[31].folder, '프로필');
  assert.equal(sndFresh.items[24].folder, '보너스');

  const d = folderDrawables();
  const artForm = createCflUiExtraForm(PARSED_FORMS[51], {
    surface: SURFACE,
    unlocked: artFresh.unlocked,
    total: artFresh.total,
    items: artFresh.items,
  });
  const artRun = renderExtra(artForm.form, folderAssets([], d));
  assert.equal(digitText(artRun.rec, d.digits15, 11, 228), '0027');
  assert.equal(digitText(artRun.rec, d.digits15, 11, 347), '0004');
  assert.equal(digitText(artRun.rec, d.digits15, 11, 466), '0082');
  assert.equal(pipDraws(artRun.rec, d).length, 23, 'live fresh Artwork emits 23 scroll pips');

  const sndForm = createCflUiExtraForm(PARSED_FORMS[52], {
    surface: SURFACE,
    unlocked: sndFresh.unlocked,
    total: sndFresh.total,
    items: sndFresh.items,
  });
  const sndRun = renderExtra(sndForm.form, folderAssets([], d));
  assert.equal(digitText(sndRun.rec, d.digits15, 11, 224), '0024');
  assert.equal(digitText(sndRun.rec, d.digits15, 11, 343), '0015');
  assert.equal(pipDraws(sndRun.rec, d).length, 20, 'live fresh Soundtrack emits 20 scroll pips');

  const seeded = buildRoP5ExtraState(tables, { 2: [0, 1], 3: [0, 1] }, { unread: true });
  const artBonusView = createRoP5ExtraView(seeded, { activeCategory: ROP5_EXTRA_CATEGORY.ARTWORK, folderIndex: 1 });
  assert.equal(rop5ExtraPageCount(artBonusView), 1, 'Artwork bonus folder (4 items) fits on 1 page');
  const artBonusItems = rop5ExtraRows(artBonusView, 960, 640).filter((row) => row.kind === 'item');
  assert.deepEqual(artBonusItems.map((row) => row.id), [27, 28, 29, 30], 'Artwork folder 1 exposes SET_13 rows 27..30');
  const sndFolderRows = rop5ExtraRows(
    createRoP5ExtraView(seeded, { activeCategory: ROP5_EXTRA_CATEGORY.SOUNDTRACK }),
    960,
    640,
  ).filter((row) => row.kind === 'folder');
  assert.deepEqual(sndFolderRows.map((row) => row.label), ['BGM', '보너스'], 'Soundtrack exposes native 2-folder rail');
});

test('wave3-extra: Form 51 folders derive 2/27, 0/4, 0/82 with badge, 23 pips, touch wiring and native Z-order', () => {
  const d = folderDrawables();
  const selects = [];
  const items = taggedItems([
    { folder: '스토리', count: 27, unlocked: 2, unread: true },
    { folder: '보너스', count: 4, unlocked: 0 },
    { folder: '프로필', count: 82, unlocked: 0 },
  ]);
  items[0].imgSet = 572;
  const extra = createCflUiExtraForm(PARSED_FORMS[51], {
    surface: SURFACE,
    unlocked: 2,
    total: 113,
    items,
    onSelectItem: (arg) => selects.push(arg),
  });
  extra.form.controlByReg(50).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  const { rec, ops } = renderExtra(extra.form, folderAssets([], d));

  assert.equal(digitText(rec, d.digits15, 11, 228), '0227', 'story folder 02/27');
  assert.equal(digitText(rec, d.digits15, 11, 347), '0004', 'bonus folder 00/04');
  assert.equal(digitText(rec, d.digits15, 11, 466), '0082', 'profile folder 00/82');
  const badges = rec.draws.filter((draw) => draw.args[0] === d.badge23);
  assert.equal(badges.length, 1, 'only story folder holds an unlocked unread item');
  assert.deepEqual(
    [badges[0].args[1], badges[0].args[2], badges[0].args[3], badges[0].args[4]],
    [203, 139, 88, 57],
    'Form 51 folder 0 unread badge 23:23 at (203, 139) 88x57',
  );
  assert.ok(ops.some((op) => op.role === 'itemTitle' && op.text === '스토리 1'));
  assert.ok(!ops.some((op) => op.role === 'itemTitle' && op.text === '보너스 1'));

  const pips = pipDraws(rec, d);
  assert.equal(pips.length, 23, '23 pips for 27 story items');
  assert.deepEqual([pips[0].args[1], pips[0].args[2]], [390, 147]);
  assert.deepEqual(pips.map((draw) => draw.args[2]), [
    147, 161, 174, 187, 200, 213, 226, 239, 252, 265, 278, 291,
    305, 318, 331, 344, 357, 370, 383, 396, 409, 422, 435,
  ], 'Form 51 overlaps 23 markers to stay inside the native rail');
  assert.equal(digitText(rec, d.digits17, 17, 608), '02113');
  assert.ok(spriteOpAt(ops, 22, 32, 907, 609));
  assert.equal(ops.filter((op) => op.setNo === 929).length, 0, '929:0 stamp stays hidden in list view');

  const at = (op) => ops.indexOf(op);
  const panel = spriteOpAt(ops, 22, 14, 340, 90);
  const pipOp = ops.find((op) => op.role === 'scrollPip');
  const downArrow = spriteOpAt(ops, 22, 10, 622, 460);
  const firstRow = ops.find((op) => op.role === 'rowNumber');
  const counter = ops.find((op) => op.role === 'listUnlocked');
  const header = spriteOpAt(ops, 469, 0, 0, 0);
  assert.ok(panel && pipOp && downArrow && firstRow && counter && header, '51 Z-order landmarks');
  assert.ok(at(panel) < at(pipOp), '51 panel 22:14 before pips');
  assert.ok(at(pipOp) < at(downArrow), '51 pips before down arrow');
  assert.ok(at(downArrow) < at(firstRow), '51 down arrow before list rows');
  assert.ok(at(firstRow) < at(counter), '51 rows before bottom counter');
  assert.ok(at(counter) < at(header), '51 counter before 469:0 header');

  // Row selection passes CG imgSet metadata; reg 89 fires kakao-story on RELEASE_IN only.
  assert.equal(fireKey(extra.form.controlByReg(55), PRESS), false);
  assert.equal(fireKey(extra.form.controlByReg(55), RELEASE_IN), true);
  assert.equal(selects[0].category, 2);
  assert.equal(selects[0].formId, 51);
  assert.equal(selects[0].item.imgSet, 572);
  assert.equal(fireKey(extra.form.controlByReg(89), PRESS), false);
  assert.equal(fireKey(extra.form.controlByReg(89), RELEASE_IN), true);
  assert.equal(selects[1].kind, 'kakao-story');
});

test('wave3-extra: Form 51 active folder filtering, explicit folders, and partially tagged native slices', () => {
  const d = folderDrawables();
  const items = taggedItems([
    { folder: '스토리', count: 2, unlocked: 2 },
    { folder: '보너스', count: 2, unlocked: 1, unread: true },
    { folder: '프로필', count: 1, unlocked: 0 },
  ]);
  const first = createCflUiExtraForm(PARSED_FORMS[51], {
    surface: SURFACE,
    unlocked: 3,
    total: 5,
    items,
  });
  const firstRun = renderExtra(first.form, folderAssets([], d));
  const badges = firstRun.rec.draws.filter((draw) => draw.args[0] === d.badge23);
  assert.equal(badges.length, 1, 'only bonus folder has an unlocked unread item');
  assert.deepEqual([badges[0].args[1], badges[0].args[2]], [203, 258], 'bonus badge at folder 1 y');

  first.setState({ folderIndex: 1 });
  const bonusRun = renderExtra(first.form, folderAssets([], d));
  assert.ok(bonusRun.ops.some((op) => op.role === 'itemTitle' && op.text === '보너스 1'));
  assert.ok(!bonusRun.ops.some((op) => op.role === 'itemTitle' && op.text === '스토리 1'));
  assert.equal(digitText(bonusRun.rec, d.digits17, 17, 608), '0305', 'bottom counter keeps category padded 03/05');

  // Explicit folder array overrides titles/counts/items cleanly.
  const explicit = createCflUiExtraForm(PARSED_FORMS[51], {
    surface: SURFACE,
    unlocked: 2,
    total: 9,
    folderIndex: 1,
    folders: [
      { title: '스토리', unlocked: 1, total: 5, unread: false, items: [] },
      {
        title: '보너스', unlocked: 1, total: 4, unread: true,
        items: [{ title: '항목 6', unlocked: true, unread: true }],
      },
      { title: '프로필', unlocked: 0, total: 0, unread: false, items: [] },
    ],
  });
  const expRun = renderExtra(explicit.form, folderAssets([], d));
  assert.ok(expRun.ops.some((op) => op.role === 'itemTitle' && op.text === '항목 6'));
  assert.equal(digitText(expRun.rec, d.digits17, 17, 608), '0209');
  const expBadges = expRun.rec.draws.filter((draw) => draw.args[0] === d.badge23);
  assert.equal(expBadges.length, 1);
  assert.deepEqual([expBadges[0].args[1], expBadges[0].args[2]], [203, 258]);

  // Partially tagged native-size 113-item catalogue slices contiguously into 27 / 4 / 82.
  const partialItems = Array.from({ length: 113 }, (_, i) => ({
    id: i,
    title: `작품 ${i + 1}`,
    unlocked: i === 27,
    unread: i === 27,
    ...(i === 0 ? { categoryName: '스토리' } : {}),
  }));
  const sliced = createCflUiExtraForm(PARSED_FORMS[51], {
    surface: SURFACE,
    folderIndex: 1,
    items: partialItems,
  });
  const slicedRun = renderExtra(sliced.form, folderAssets([], d));
  assert.equal(digitText(slicedRun.rec, d.digits15, 11, 228), '0027');
  assert.equal(digitText(slicedRun.rec, d.digits15, 11, 347), '0104');
  assert.equal(digitText(slicedRun.rec, d.digits15, 11, 466), '0082');
  assert.ok(slicedRun.ops.some((op) => op.role === 'itemTitle' && op.text === '작품 28'));
});

test('wave3-extra: Form 52 folders derive 2/24, 0/15, playing row highlight, rest jukebox 468:6, touch wiring and Z-order', () => {
  const d = folderDrawables();
  const replays = [];
  const items = taggedItems([
    { folder: 'BGM', count: 24, unlocked: 2, unread: true },
    { folder: '보너스', count: 15, unlocked: 0 },
  ]);
  const extra = createCflUiExtraForm(PARSED_FORMS[52], {
    surface: SURFACE,
    unlocked: 2,
    total: 39,
    playingIndex: 0,
    items,
    onReplay: (arg) => replays.push(arg),
  });
  extra.form.controlByReg(49).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  const { rec, ops } = renderExtra(extra.form, folderAssets([], d));

  assert.equal(digitText(rec, d.digits15, 11, 224), '0224', 'BGM folder 02/24 at y=224');
  assert.equal(digitText(rec, d.digits15, 11, 343), '0015', 'bonus folder 00/15 at y=343');
  const badges = rec.draws.filter((draw) => draw.args[0] === d.badge23);
  assert.equal(badges.length, 1);
  assert.deepEqual(
    [badges[0].args[1], badges[0].args[2], badges[0].args[3], badges[0].args[4]],
    [203, 119, 88, 57],
    'Form 52 folder 0 unread badge at (203, 119) 88x57',
  );
  const pips = pipDraws(rec, d);
  assert.equal(pips.length, 20, '20 pips for 24 BGM items');
  assert.deepEqual([pips[0].args[1], pips[0].args[2]], [390, 147]);
  assert.deepEqual(pips.map((draw) => draw.args[2]), [
    147, 163, 178, 193, 208, 223, 238, 254, 269, 284, 299, 314, 329, 345, 360, 375, 390, 405, 420, 435,
  ], 'Form 52 scroll markers span the 310px rail');
  assert.equal(digitText(rec, d.digits17, 17, 608), '0239');
  assert.ok(spriteOpAt(ops, 22, 32, 907, 609));

  // Playing row styling vs read-idle vs locked (locked never highlights as playing).
  // Row 0 is playing (23:27, white title); row 1 is idle and read (unread:false
  // from taggedItems), so it settles to the same 23:27 bitmap with a cyan title.
  const row0 = ops.find((op) => op.role === 'itemTitle' && op.text === 'BGM 1');
  const row1 = ops.find((op) => op.role === 'itemTitle' && op.text === 'BGM 2');
  assert.equal(row0?.color, '#ffffff', 'playing unlocked track title is white');
  assert.equal(row1?.color, '#01c2ee', 'non-playing unlocked track title is cyan');
  assert.ok(rec.draws.some((draw) => draw.args[0] === d.iconPlaying && draw.args[1] === 455 && draw.args[2] === 138),
    'playing icon 23:27 on row 0');
  assert.ok(rec.draws.some((draw) => draw.args[0] === d.iconPlaying && draw.args[1] === 455 && draw.args[2] === 210),
    'read idle icon settles to 23:27 on row 1');
  assert.ok(!rec.draws.some((draw) => draw.args[0] === d.iconOpen && draw.args[1] === 455),
    'no idle-unread 23:29 while row 0 plays and row 1 is read');

  extra.setState({ playingIndex: 2 });
  const lockedPlayRun = renderExtra(extra.form, folderAssets([], d));
  assert.equal(lockedPlayRun.ops.find((op) => op.role === 'itemTitle' && op.text === 'BGM 1')?.color, '#01c2ee');
  assert.equal(lockedPlayRun.ops.find((op) => op.role === 'itemTitle' && op.text === '??????')?.color, '#7d7d7d');
  assert.ok(lockedPlayRun.rec.draws.some((draw) => draw.args[0] === d.iconOpen && draw.args[2] === 138),
    'idle unread track returns to the 23:29 icon');
  assert.ok(!lockedPlayRun.rec.draws.some(
    (draw) => (draw.args[0] === d.iconPlaying || draw.args[0] === d.iconOpen) && draw.args[2] >= 282,
  ), 'locked tracks never show playing/open icons');
  assert.ok(lockedPlayRun.rec.draws.some((draw) => draw.args[0] === d.iconLocked && draw.args[1] === 455),
    'locked icon 23:28');

  const at = (op) => ops.indexOf(op);
  const panel = spriteOpAt(ops, 22, 14, 340, 90);
  const downArrow = spriteOpAt(ops, 22, 10, 622, 460);
  const firstRow = ops.find((op) => op.role === 'rowNumber');
  const pipOp = ops.find((op) => op.role === 'scrollPip');
  const counter = ops.find((op) => op.role === 'listUnlocked');
  const header = spriteOpAt(ops, 468, 0, 0, 0);
  const jukebox = spriteOpAt(ops, 468, 6, 0, 540);
  assert.ok(panel && downArrow && firstRow && pipOp && counter && header && jukebox, '52 Z-order landmarks');
  assert.ok(at(panel) < at(downArrow), '52 panel before down arrow');
  assert.ok(at(downArrow) < at(firstRow), '52 down arrow before rows');
  assert.ok(at(firstRow) < at(pipOp), '52 rows before pips');
  assert.ok(at(pipOp) < at(counter), '52 pips before counter');
  assert.ok(at(counter) < at(header), '52 counter before header');
  assert.ok(at(header) < at(jukebox), '52 header before rest jukebox 468:6 at (0, 540)');
  assert.equal(spriteOpAt(ops, 468, 7), null, 'playing jukebox 468:7 stays hidden at rest');

  // Play button reg 88 fires onReplay with kind 'play' on RELEASE_IN only.
  assert.equal(fireKey(extra.form.controlByReg(88), PRESS), false);
  assert.equal(replays.length, 0);
  assert.equal(fireKey(extra.form.controlByReg(88), RELEASE_IN), true);
  assert.equal(replays.length, 1);
  assert.equal(replays[0].kind, 'play');
  assert.equal(replays[0].panel, 'SoundPlayBtn');
});

test('wave3-extra: Forms 49/50 pips and counters use category totals with native Z-order', () => {
  const cases = [
    { formId: 49, panelSet: 466, panelData: 45, downAppear: 37, total: 55, pips: 51, secondY: 153, lastY: 436, counter: '0255' },
    { formId: 49, panelSet: 466, panelData: 45, downAppear: 37, total: 31, pips: 27, secondY: 159, lastY: 436, counter: '0231' },
    { formId: 50, panelSet: 467, panelData: 9, downAppear: 34, total: 71, pips: 67, secondY: 152, lastY: 435, counter: '0271' },
  ];
  for (const entry of cases) {
    const d = folderDrawables();
    const extra = createCflUiExtraForm(PARSED_FORMS[entry.formId], {
      surface: SURFACE,
      unlocked: 2,
      total: entry.total,
      items: Array.from({ length: entry.total }, (_, i) => ({
        id: i,
        title: i < 2 ? `항목 ${i + 1}` : null,
        description: '설명',
        unlocked: i < 2,
      })),
    });
    extra.form.controlByReg(entry.downAppear).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
    const { rec, ops } = renderExtra(extra.form, folderAssets([], d));
    const mode = `Form ${entry.formId} total=${entry.total}`;
    const pips = pipDraws(rec, d);
    assert.equal(pips.length, entry.pips, `${mode} pips are total-4`);
    assert.deepEqual([pips[0].args[1], pips[0].args[2]], [459, 147], `${mode} first pip`);
    assert.equal(pips[1].args[2], entry.secondY, `${mode} overlap uses the actual list length`);
    assert.ok(pips.every(({ args }, i) => i === 0 || args[2] > pips[i - 1].args[2]), `${mode} monotone rail`);
    assert.equal(pips[pips.length - 1].args[2], entry.lastY, `${mode} last pip y`);
    assert.equal(digitText(rec, d.digits17, 17, 608), entry.counter, `${mode} counter`);
    assert.ok(spriteOpAt(ops, 22, 32, 907, 609), `${mode} bottom slash`);

    const at = (op) => ops.indexOf(op);
    const panel = spriteOpAt(ops, entry.panelSet, entry.panelData, 379, 25);
    const arrow = spriteOpAt(ops, 22, 10, 614, 460);
    const firstRow = ops.find((op) => op.role === 'rowNumber');
    const pipOp = ops.find((op) => op.role === 'scrollPip');
    const counter = ops.find((op) => op.role === 'listUnlocked');
    const header = spriteOpAt(ops, entry.panelSet, 0, 0, 0);
    assert.ok(panel && arrow && firstRow && pipOp && counter && header, `${mode} Z-order landmarks`);
    assert.ok(at(panel) < at(arrow), `${mode} panel before down arrow`);
    assert.ok(at(arrow) < at(firstRow), `${mode} down arrow before rows`);
    assert.ok(at(firstRow) < at(pipOp), `${mode} rows before pips`);
    assert.ok(at(pipOp) < at(counter), `${mode} pips before counter`);
    assert.ok(at(counter) < at(header), `${mode} counter before header`);
  }
});

test('wave3-extra: headless, null-assets, minimal-ctx and pure-draw safety across all 5 Extra forms', () => {
  assert.doesNotThrow(() => {
    drawCflUiForm(recordingCtx().ctx, null, null);
  });
  for (const formId of [48, 49, 50, 51, 52]) {
    const extra = createCflUiExtraForm(PARSED_FORMS[formId], {
      surface: SURFACE,
      unlocked: formId === 48 ? 8 : 1,
      total: formId === 48 ? 254 : 2,
      items: formId === 48 ? [] : [
        { title: '항목 1', description: '설명', unlocked: true },
        { title: null, description: null, unlocked: false },
      ],
    });
    // Null ctx + null assets still emits trace ops cleanly.
    const headlessOps = [];
    assert.doesNotThrow(() => {
      drawCflUiForm(null, extra.form, null, { traceSink: (op) => headlessOps.push(op) });
    });
    assert.ok(headlessOps.length > 0, `Form ${formId} emits trace ops with null ctx/assets`);
    assert.equal(headlessOps.filter((op) => op.kind === 'sprite').length, 0,
      `Form ${formId} emits no sprites without assets`);

    // Minimal empty ctx object degrades cleanly without throwing.
    assert.doesNotThrow(() => {
      drawCflUiForm({}, extra.form, null);
    });

    // Recording ctx without assets paints zero drawImage calls and balanced save/restore.
    const headlessRec = recordingCtx();
    drawCflUiForm(headlessRec.ctx, extra.form, null);
    assert.equal(headlessRec.draws.length, 0, `Form ${formId} headless draws no bitmaps`);
    assert.equal(headlessRec.counts().saves, headlessRec.counts().restores,
      `Form ${formId} balanced save/restore without assets`);
    assertNoWireframes(headlessRec);
    assertNoSyntheticPanel(headlessRec);

    // Repeated pure draws with live assets never mutate anim/idWord/visibility/state.
    const sprite = extra.form.regOrder.find((ctrl) => ctrl.anim !== null);
    assert.ok(sprite, `Form ${formId} has animated sprite controls`);
    const before = {
      tick: sprite.anim.tick,
      cutIdx: sprite.anim.cutIdx,
      endFlag: sprite.anim.endFlag,
      idWord: sprite.idWord,
      hidden: sprite.isHidden(),
      state: extra.getState(),
    };
    const liveRec = recordingCtx();
    const assets = recordingAssets([]);
    for (let i = 0; i < 5; i += 1) drawCflUiForm(liveRec.ctx, extra.form, assets);
    assert.equal(liveRec.counts().saves, liveRec.counts().restores,
      `Form ${formId} balanced save/restore with live assets`);
    assert.equal(sprite.anim.tick, before.tick);
    assert.equal(sprite.anim.cutIdx, before.cutIdx);
    assert.equal(sprite.anim.endFlag, before.endFlag);
    assert.equal(sprite.idWord, before.idWord);
    assert.equal(sprite.isHidden(), before.hidden);
    assert.deepEqual(extra.getState(), before.state);
  }
});

test('wave3-extra: Form 50 achievement icons use the +4 NEW offset while unread and settle when read', () => {
  const mk = (unread) => [
    { id: 0, title: '업적 A', description: '조건 A', unlocked: true, unread, achievementIcon: 29 },
    { id: 1, title: '업적 B', description: '조건 B', unlocked: true, unread, achievementIcon: 28 },
    { id: 2, title: '업적 C', description: '조건 C', unlocked: true, unread, achievementIcon: 27 },
  ];
  const extra = createCflUiExtraForm(PARSED_FORMS[50], { surface: SURFACE, items: mk(true) });
  const unreadRun = renderExtra(extra.form, recordingAssets([]));
  assert.deepEqual(rowIconImgs(unreadRun.ops, 509), [33, 32, 31],
    'unread achievement icons 29/28/27 render as SET_509 33/32/31');
  extra.setState({ items: mk(false) });
  const readRun = renderExtra(extra.form, recordingAssets([]));
  assert.deepEqual(rowIconImgs(readRun.ops, 509), [29, 28, 27],
    'read achievement icons settle back to SET_509 29/28/27');
});

test('wave3-extra: Forms 51/52 read rows settle to SET_23:27 while unflagged rows keep 23:29', () => {
  for (const formId of [51, 52]) {
    const extra = createCflUiExtraForm(PARSED_FORMS[formId], {
      surface: SURFACE,
      items: [
        { id: 0, title: '읽은 항목', description: '설명', unlocked: true, unread: false },
        { id: 1, title: '표시 없는 항목', description: '설명', unlocked: true },
      ],
    });
    const { ops } = renderExtra(extra.form, recordingAssets([]));
    assert.deepEqual(rowIconImgs(ops, 23), [27, 29],
      `Form ${formId}: unread===false renders 23:27, unread===undefined keeps cfg 23:29`);
  }
});

test('wave3-extra: Ending/Achievement rows accept title-column taps and clear unread on select', () => {
  const tables = realExtraTables();
  const state = buildRoP5ExtraState(tables, { 0: [0], 1: [0] }, { unread: true });
  assert.equal(state.categories[1].items[0].achievementIcon, 29, 'real SET_10 row 0 maps to icon 29');
  assert.ok(!('achievementIcon' in state.categories[1].items[1]), 'locked achievement carries no icon');
  for (const category of [ROP5_EXTRA_CATEGORY.ENDING, ROP5_EXTRA_CATEGORY.ACHIEVEMENT]) {
    const view = createRoP5ExtraView(state, { activeCategory: category });
    const rows = rop5ExtraRows(view, 960, 640);
    const row = rows.find((r) => r.kind === 'item' && r.id === 0);
    assert.ok(row, `category ${category} first row exists`);
    assert.equal(row.hitRect, undefined, `category ${category} row carries no icon-only hitRect`);
    const hit = rows.find((r) => {
      const h = r.hitRect ?? r.rect;
      return r.kind === 'item' && 720 >= h.x && 720 < h.x + h.w
        && row.rect.y + 35 >= h.y && row.rect.y + 35 < h.y + h.h;
    });
    assert.equal(hit?.id, 0, `category ${category}: tap at title column x=720 hits row 0`);
    if (category === ROP5_EXTRA_CATEGORY.ACHIEVEMENT) {
      const before = createCflUiExtraForm(PARSED_FORMS[48], {
        surface: SURFACE,
        unreadCounts: view.categories.map((c) => c.unread),
      });
      const beforeBadges = renderExtra(before.form, recordingAssets([])).ops
        .filter((op) => op.kind === 'sprite' && op.setNo === 30).map((op) => op.x);
      assert.ok(beforeBadges.includes(479), 'AchievementBtn SET_30 badge (x=479, 1-digit) shows while unread');
    }
    const out = rop5ExtraActivate(view, row);
    assert.equal(out.view.categories[category].items[0].unread, false,
      `category ${category} item unread cleared`);
    assert.equal(out.view.categories[category].unread, 0,
      `category ${category} unread count decremented to 0`);
    assert.equal(out.view.selected, 0);
    assert.deepEqual(
      out.fx.filter((fx) => fx.type === 'extra-select'),
      [{ type: 'extra-select', category, index: 0 }],
      `category ${category} select fx preserved`,
    );
    if (category === ROP5_EXTRA_CATEGORY.ACHIEVEMENT) {
      const after = createCflUiExtraForm(PARSED_FORMS[48], {
        surface: SURFACE,
        unreadCounts: out.view.categories.map((c) => c.unread),
      });
      const afterBadges = renderExtra(after.form, recordingAssets([])).ops
        .filter((op) => op.kind === 'sprite' && op.setNo === 30).map((op) => op.x);
      assert.ok(!afterBadges.includes(479) && !afterBadges.includes(474),
        'AchievementBtn SET_30 badge hides once unread hits 0');
    }
  }
});

test('wave3-extra: Artwork and Soundtrack selects clear item and folder unread (play and stop branches)', () => {
  const tables = realExtraTables();
  const seeded = () => buildRoP5ExtraState(tables, { 2: [0], 3: [0] }, { unread: true });
  const assertRead = (view, category) => {
    const cat = view.categories[category];
    assert.equal(cat.items[0].unread, false, `category ${category} item read`);
    assert.equal(cat.unread, 0, `category ${category} unread count 0`);
    assert.equal(cat.folders[0].unread, false, `category ${category} folder badge cleared`);
    assert.equal(cat.folders[0].unreadCount, 0, `category ${category} folder unreadCount 0`);
    assert.equal(cat.folders[0].items[0].unread, false, `category ${category} folder entry read`);
    assert.equal(cat.folders[0].items[0], cat.items[0], `category ${category} folder entry is the read item`);
  };
  const itemRow = (view) => rop5ExtraRows(view, 960, 640).find((r) => r.kind === 'item' && r.id === 0);

  const artView = createRoP5ExtraView(seeded(), { activeCategory: ROP5_EXTRA_CATEGORY.ARTWORK });
  assert.equal(artView.categories[2].folders[0].unreadCount, 1, 'artwork folder starts with one unread');
  const artOut = rop5ExtraActivate(artView, itemRow(artView));
  assertRead(artOut.view, ROP5_EXTRA_CATEGORY.ARTWORK);
  assert.ok(artOut.fx.some((fx) => fx.type === 'extra-select' && fx.category === 2 && fx.index === 0));

  const sndView = createRoP5ExtraView(seeded(), { activeCategory: ROP5_EXTRA_CATEGORY.SOUNDTRACK });
  const sndOut = rop5ExtraActivate(sndView, itemRow(sndView));
  assertRead(sndOut.view, ROP5_EXTRA_CATEGORY.SOUNDTRACK);
  assert.equal(sndOut.view.playing, true, 'soundtrack item select starts playback');
  assert.ok(sndOut.fx.some((fx) => fx.type === 'extra-select' && fx.category === 3 && fx.index === 0 && fx.stop !== true));

  const stopView = createRoP5ExtraView(seeded(), {
    activeCategory: ROP5_EXTRA_CATEGORY.SOUNDTRACK, playing: true, playingIndex: 0, selected: 0,
  });
  const stopOut = rop5ExtraActivate(stopView, itemRow(stopView));
  assertRead(stopOut.view, ROP5_EXTRA_CATEGORY.SOUNDTRACK);
  assert.equal(stopOut.view.playing, false, 'soundtrack item reselect stops playback');
  assert.ok(stopOut.fx.some((fx) => fx.type === 'extra-select' && fx.category === 3 && fx.index === 0 && fx.stop === true));

  const btnView = createRoP5ExtraView(seeded(), {
    activeCategory: ROP5_EXTRA_CATEGORY.SOUNDTRACK, selected: 0,
  });
  const btnRow = rop5ExtraRows(btnView, 960, 640).find((r) => r.kind === 'play');
  const btnOut = rop5ExtraActivate(btnView, btnRow);
  assertRead(btnOut.view, ROP5_EXTRA_CATEGORY.SOUNDTRACK);
  assert.equal(btnOut.view.playing, true, 'sound button starts playback');
  assert.ok(btnOut.fx.some((fx) => fx.type === 'extra-select' && fx.category === 3 && fx.index === 0 && fx.stop !== true));

  const btnStopView = createRoP5ExtraView(seeded(), {
    activeCategory: ROP5_EXTRA_CATEGORY.SOUNDTRACK, playing: true, playingIndex: 0, selected: 0,
  });
  const btnStopRow = rop5ExtraRows(btnStopView, 960, 640).find((r) => r.kind === 'play');
  const btnStopOut = rop5ExtraActivate(btnStopView, btnStopRow);
  assertRead(btnStopOut.view, ROP5_EXTRA_CATEGORY.SOUNDTRACK);
  assert.equal(btnStopOut.view.playing, false, 'sound button stops playback');
  assert.ok(btnStopOut.fx.some((fx) => fx.type === 'extra-select' && fx.category === 3 && fx.index === 0 && fx.stop === true));
});
