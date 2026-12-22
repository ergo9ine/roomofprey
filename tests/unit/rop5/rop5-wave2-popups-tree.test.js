// Wave 2 Job 5 (`w2-popups-tree-anim`): native Form 8 / 28 / 29 / 59 popup
// adapters (`cfl-ui`), SET_32 choice chrome (`choice-chrome.js`), and
// FormTree `stepAnimations` + `activeRegs` controller support.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form, ROP5_ID_HIDDEN } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { createRop5FormTree } from '../../../src/packs/rop5/ui/form-tree.js';
import { planRoP5ChoiceChromeOps } from '../../../src/packs/rop5/render/choice-chrome.js';
import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
} from '../../../src/packs/rop5/render/form-paint.js';
import { CFL_UI_EVENT, drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiPopupForm, createCflUiRouteMapForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { createCflUiItemInfoPopupForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const PLAN = Object.freeze({ viewW: 960, viewH: 640 });

function blobBytes(kind, n) {
  return new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', kind, `1_${n}.bin`)));
}

function recordingCtx() {
  const fills = [];
  const texts = [];
  const draws = [];
  const rects = [];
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
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    rect(x, y, w, h) { rects.push([x, y, w, h]); },
    clip: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect() {},
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
  };
  return { ctx, fills, texts, draws, rects };
}

/** Destination `[x, y]` of a drawImage call (9-arg blit or 5-arg part). */
function destOf(args) {
  return args.length >= 9 ? [args[5], args[6]] : [args[1], args[2]];
}

/**
 * Assets over the REAL staged sprite sets: records every (set, dataIdx)
 * the scene painter resolves, and serves the raw item image 982/0.
 */
function realAssets() {
  const cache = new Map();
  const seen = [];
  const imageCalls = [];
  const spriteSet = (setNo) => {
    if (!cache.has(setNo)) {
      let wrapped;
      try {
        const parsed = parseRoP5SpriteSet(blobBytes('sprite.png', setNo), setNo, { allowTrailing: true });
        const proxied = new Proxy(parsed.spriteDatas, {
          get(target, prop, receiver) {
            if (typeof prop === 'string' && /^\d+$/.test(prop)) seen.push([setNo, Number(prop)]);
            return Reflect.get(target, prop, receiver);
          },
        });
        wrapped = { ...parsed, spriteDatas: proxied, datas: proxied };
      } catch {
        wrapped = { header: {}, links: [], frames: [], spriteDatas: [], datas: [] };
      }
      cache.set(setNo, wrapped);
    }
    return cache.get(setNo);
  };
  const assets = {
    spriteSet,
    spriteImage: (setNo, idx) => ({ setNo, idx, w: 8, h: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt(setNo, imgNo) {
      imageCalls.push([setNo, imgNo]);
      if (setNo === 982 && imgNo === 0) {
        return { drawable: { tag: 'crowbar-982-0', setNo, idx: imgNo }, w: 80, h: 60 };
      }
      return { drawable: { setNo, idx: imgNo }, w: 8, h: 8 };
    },
    measure: () => 8,
  };
  return {
    assets,
    imageCalls,
    seenData: (setNo) => seen.filter(([s]) => s === setNo).map(([, d]) => d),
    reset: () => { seen.length = 0; imageCalls.length = 0; },
  };
}

const spr = (setNo, dataIdx, x = 0, y = 0, panel = null) => ({
  kind: 'sprite',
  stage: 'uiForm',
  x,
  y,
  ...(panel ? { panel } : {}),
  sprite: { setNo, dataIdx, cutIdx: 0 },
});

const hydrationPairs = (hydration) => hydration.sprites.map((s) => `${s.set}:${s.data}`);

function parsedForm(formId) {
  return parseRoP5Form(blobBytes('gameui.png', formId - 1), { formIndex: formId - 1 });
}

function drawForm(ctx, form, assets) {
  const trace = [];
  drawCflUiForm(ctx, form, assets, { traceSink: (op) => trace.push(op) });
  return trace;
}

function fireSpriteEnds(form) {
  for (let reg = 0; reg < (form.regOrder?.length ?? 0); reg += 1) {
    const ctrl = form.controlByReg(reg);
    if (!ctrl || ctrl.isHidden?.()) continue;
    const handler = ctrl.handlers?.get(CFL_UI_EVENT.SPRITE_END);
    if (typeof handler === 'function') handler({ sender: ctrl, form, eventId: CFL_UI_EVENT.SPRITE_END });
  }
}

/** Rest sprite pairs authored in a form blob (`idWord & 0x3000000 === 0`). */
function restSpritePairs(formId) {
  const form = parsedForm(formId);
  const pairs = [];
  const walk = (controls) => {
    for (const control of controls ?? []) {
      const setNo = control.tail?.spriteSetId;
      const dataIdx = control.tail?.spriteIndex;
      if (Number.isInteger(setNo) && Number.isInteger(dataIdx)
        && ((control.idWord ?? 0) & 0x3000000) === 0) {
        const pair = `${setNo}:${dataIdx}`;
        if (!pairs.includes(pair)) pairs.push(pair);
      }
      walk(control.children);
    }
  };
  walk(form.children);
  return pairs;
}

function parsedSet(setNo) {
  return parseRoP5SpriteSet(blobBytes('sprite.png', setNo), setNo, { allowTrailing: true });
}

test('wave2-popups: hydration banks pin the rest cuts of 1_27/1_28 + sprite datas', () => {
  const form8Hydration = ROP5_FORM_HYDRATION[8];
  const form28Hydration = ROP5_FORM_HYDRATION[28];
  const form29Hydration = ROP5_FORM_HYDRATION[29];
  const form59Hydration = ROP5_FORM_HYDRATION[59];
  const popupRequiredSets = ROP5_FORM_REQUIRED_SETS[8];

  assert.deepEqual(hydrationPairs(form28Hydration), ['85:3', '85:0', '85:6', '1022:0']);
  assert.deepEqual(hydrationPairs(form29Hydration), ['86:3', '86:0', '86:6', '1022:0']);
  // Every hydrated pair is a rest leaf (`& 0x3000000 === 0`) in its form blob.
  for (const pair of hydrationPairs(form28Hydration)) {
    assert.ok(restSpritePairs(28).includes(pair), `form 28 rest leaf ${pair}`);
  }
  for (const pair of hydrationPairs(form29Hydration)) {
    assert.ok(restSpritePairs(29).includes(pair), `form 29 rest leaf ${pair}`);
  }
  // The appear/close neighbours are NOT rest leaves and NOT hydrated.
  for (const pair of ['85:4', '85:5', '85:1', '85:2', '85:7', '85:8']) {
    assert.ok(!restSpritePairs(28).includes(pair), `form 28 non-rest ${pair}`);
    assert.ok(!hydrationPairs(form28Hydration).includes(pair), `85:${pair} not hydrated`);
  }
  for (const pair of ['86:4', '86:5', '86:1', '86:2', '86:7', '86:8']) {
    assert.ok(!restSpritePairs(29).includes(pair), `form 29 non-rest ${pair}`);
    assert.ok(!hydrationPairs(form29Hydration).includes(pair), `86:${pair} not hydrated`);
  }
  // In 1_85.bin / 1_86.bin the rest datas are single-cut settled frames;
  // appear (4), slide-in (1) and close (5/2/8) datas are multi-cut.
  for (const setNo of [85, 86]) {
    const parsed = parsedSet(setNo);
    for (const dataIdx of [3, 0, 6]) {
      assert.equal(parsed.spriteDatas[dataIdx].cuts.length, 1, `${setNo}:${dataIdx} single rest cut`);
    }
    for (const dataIdx of [4, 1, 5, 2, 8]) {
      assert.ok(parsed.spriteDatas[dataIdx].cuts.length > 1, `${setNo}:${dataIdx} animated, not rest`);
    }
  }
  const skip28 = form28Hydration.sprites.find((s) => s.set === 1022);
  assert.equal(skip28.role, 'form-skip');
  assert.equal(form28Hydration.sprites.find((s) => s.data === 6).role, 'modal-item-frame');

  assert.deepEqual([...form8Hydration.panels], ['cusUIDraw', 'SmallTxt_B', 'SmallTxt_S', 'MediumTxt_B', 'MediumTxt_S', 'LeftButtonTxt', 'RightButtonTxt', 'AllTouch', 'LeftButton', 'RightButton']);
  assert.deepEqual(hydrationPairs(form8Hydration), ['27:3', '27:7', '27:9', '27:13']);
  assert.equal(form8Hydration.sprites.find((s) => s.data === 9).panel, 'LeftButton');
  assert.equal(form8Hydration.sprites.find((s) => s.data === 13).panel, 'RightButton');
  assert.equal(form8Hydration.sprites.find((s) => s.data === 3).role, 'modal-card');
  assert.equal(form8Hydration.sprites.find((s) => s.data === 7).role, 'modal-icon');

  assert.deepEqual([...form59Hydration.panels], ['pnlBg', 'pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn']);
  assert.deepEqual(hydrationPairs(form59Hydration), ['906:0', '906:7']);
  const close59 = form59Hydration.sprites.find((s) => s.data === 7);
  assert.equal(close59.panel, 'pnlTouch_CloseBtn');
  assert.equal(close59.role, 'form-cancel');

  assert.deepEqual([...popupRequiredSets], [27, 28, 32, 85, 86, 564, 906, 918, 1022]);
  for (const formId of [8, 28, 29, 59]) {
    assert.deepEqual([...ROP5_FORM_REQUIRED_SETS[formId]], [...popupRequiredSets], `form ${formId} required sets`);
    assert.ok(Object.isFrozen(ROP5_FORM_REQUIRED_SETS[formId]), `form ${formId} required sets frozen`);
  }
  for (const bank of [form8Hydration, form28Hydration, form29Hydration, form59Hydration]) {
    assert.ok(Object.isFrozen(bank), 'hydration bank frozen');
    assert.ok(bank.sprites.every((s) => Object.isFrozen(s)), 'sprite entries frozen');
    assert.deepEqual([...bank.hideSets], []);
  }
});

test('wave2-popups: info popup Form 28 paints 85 rest sprites + crowbar 982/0 at (211,277), no card overwrite', () => {
  const { assets, imageCalls, seenData } = realAssets();
  const { ctx, fills, texts, draws } = recordingCtx();
  const desc = '단단한 금속 막대입니다. 낡은 자물쇠를 부수는 데 사용할 수 있습니다.';
  const adapter = createCflUiItemInfoPopupForm(parsedForm(28), {
    surface: SURFACE,
    phase: 'idle',
    info: { imgSet: 982, imgNo: 0, title: '쇠지렛대', text: desc, acquire: '아이템을 획득했습니다.' },
  });
  const trace = drawForm(ctx, adapter.form, assets);
  assert.ok(trace.length > 0, 'sprites + image + texts painted');
  for (const dataIdx of [3, 0, 6]) assert.ok(seenData(85).includes(dataIdx), `85:${dataIdx} painted`);
  for (const dataIdx of [4, 5, 1, 2, 7, 8]) assert.ok(!seenData(85).includes(dataIdx), `85:${dataIdx} appear/close not painted`);
  assert.ok(seenData(1022).includes(0), '1022:0 skip painted');

  assert.ok(imageCalls.some(([s, i]) => s === 982 && i === 0), 'raw imageAt(982, 0) requested');
  const crowbar = draws.find((args) => args[0]?.tag === 'crowbar-982-0');
  assert.ok(crowbar, 'crowbar drawable painted');
  const [dx, dy] = destOf(crowbar);
  const cw = crowbar.length >= 9 ? crowbar[7] : crowbar[3];
  const ch = crowbar.length >= 9 ? crowbar[8] : crowbar[4];
  assert.deepEqual([dx + cw / 2, dy + ch / 2], [211, 277], 'crowbar centred in the reg-10 icon rect');

  // Native Forms 28/29 draw no dim rect at all: the band sprites are
  // the first ops (no fillRect anywhere in the native trace).
  assert.equal(fills.length, 0, `no dim/cards fill, got ${JSON.stringify(fills)}`);

  assert.ok(!texts.some((t) => t.text === '아이템을 획득했습니다.'),
    'no synthetic acquire banner (native 85:0 badge owns the header)');
  assert.ok(!texts.some((t) => t.style === '#ffcf70'), 'no synthetic gold banner text');
  const title = texts.find((t) => t.text === '쇠지렛대');
  assert.ok(title, 'item title text');
  assert.equal(title.style, '#ecba22', 'native name ink #ecba22');
  assert.equal(title.x, 310, 'title at the native reg-11 name column');
  assert.ok(texts.some((t) => t.text === desc && t.style === '#eb7410'), 'wrapped description painted');
});

test('wave2-popups: info popup Form 29 paints 86 rest sprites, no synthetic acquire banner, no card overwrite', () => {
  const { assets, imageCalls, seenData, reset } = realAssets();
  const initial = recordingCtx();
  const adapter = createCflUiItemInfoPopupForm(parsedForm(29), {
    surface: SURFACE,
    phase: 'idle',
    info: { title: '사건 파일', text: '범인의 단서가 적힌 파일입니다.' },
  });
  const initialTrace = drawForm(initial.ctx, adapter.form, assets);
  assert.ok(initialTrace.length > 0);
  for (const dataIdx of [3, 0, 6]) assert.ok(seenData(86).includes(dataIdx), `86:${dataIdx} painted`);
  for (const dataIdx of [4, 5, 1, 2, 7, 8]) assert.ok(!seenData(86).includes(dataIdx), `86:${dataIdx} appear/close not painted`);
  // Form 29 starts its skip sprite in appear (1022:2) and transitions to idle (1022:0) on SPRITE_END.
  assert.ok(seenData(1022).includes(2), 'Form 29 skip starts in appear 1022:2');
  reset();
  fireSpriteEnds(adapter.form);
  const { ctx, fills, texts, draws } = recordingCtx();
  const trace = drawForm(ctx, adapter.form, assets);
  assert.ok(trace.length > 0);
  for (const dataIdx of [3, 0, 6]) assert.ok(seenData(86).includes(dataIdx), `86:${dataIdx} painted`);
  for (const dataIdx of [4, 5, 1, 2, 7, 8]) assert.ok(!seenData(86).includes(dataIdx), `86:${dataIdx} appear/close not painted`);
  assert.ok(seenData(1022).includes(0), '1022:0 skip painted after SPRITE_END');
  assert.equal(imageCalls.length, 0, 'no imgSet on the frame -> no raw image blit');
  assert.ok(draws.length > 0, 'native sprites painted');
  assert.equal(fills.length, 0, 'native Forms 29 draws no dim rect');
  assert.ok(!texts.some((t) => t.text === '아이템을 획득했습니다.'),
    'no synthetic acquire banner (native 86:0 badge owns the header)');
  assert.ok(!texts.some((t) => t.style === '#ffcf70'), 'no synthetic gold banner text');
  assert.ok(texts.some((t) => t.text === '사건 파일'), 'info title painted');
  assert.ok(texts.some((t) => t.text === '범인의 단서가 적힌 파일입니다.'), 'info description painted');
});

test('wave2-popups: modal Form 59 paints 906:0 card, 906:3 plates, and 906:7 close, no card overwrite', () => {
  const { assets, seenData } = realAssets();
  const { ctx, fills, texts, draws } = recordingCtx();
  const adapter = createCflUiPopupForm(parsedForm(59), {
    surface: SURFACE,
    formId: 59,
    mode: 'yesno',
    bodyText: '저장하시겠습니까?',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const trace = drawForm(ctx, adapter.form, assets);
  assert.ok(trace.length > 0);
  // Rest plates are 906:3; 906:4 is the 9-cut appear whose cut 0 is
  // transparent, so it is never the idle plate. 906:7 is the close X.
  for (const dataIdx of [0, 3, 7]) assert.ok(seenData(906).includes(dataIdx), `906:${dataIdx} painted`);
  assert.ok(!seenData(906).includes(4), '906:4 appear plate never paints as rest');
  assert.ok(!seenData(906).includes(29) && !seenData(906).includes(20), 'no CostToken art outside gameover/timeup');

  const plateDests = draws
    .filter((args) => args[0]?.setNo === 906 && args[0]?.idx === 1)
    .map((args) => destOf(args));
  assert.ok(plateDests.some(([x, y]) => x === 304 && y === 395), `left plate reg 9 at (304,395), got ${JSON.stringify(plateDests)}`);
  assert.ok(plateDests.some(([x, y]) => x === 506 && y === 395), 'right plate reg 15 at (506,395)');
  const closeDraw = draws.find((args) => args[0]?.setNo === 906 && args[0]?.idx === 3);
  assert.ok(closeDraw, '906:7 close X painted');
  assert.deepEqual(destOf(closeDraw), [634, 120], 'close X at its anchored rect');

  assert.equal(fills.length, 1, `only the scrim fills, got ${JSON.stringify(fills)}`);
  assert.equal(fills[0].style, '#000000', 'native Form 59 scrim is black at 204/255');
  assert.equal(fills[0].alpha, 204 / 255, 'native Form 59 scrim alpha 204/255');
  const paintedTexts = texts.map((t) => t.text);
  // Native Form 59 anchors (ingame_smallpopup_59.json, align 18 = centre):
  // body centre y268 and label centre y430 at 24px give baselines
  // 268-24/2+19=275 and 430-24/2+19=437 (the ok-only popup shares y437).
  assert.ok(paintedTexts.includes('저장하시겠습니까?'), 'modal body');
  const body = texts.find((t) => t.text === '저장하시겠습니까?');
  assert.ok(body, 'modal body text');
  assert.equal(body.y, 275, 'one-line body at the native centred baseline y=275');
  const yes = texts.find((t) => t.text === '예');
  assert.ok(yes, 'yes label');
  assert.deepEqual([yes.x, yes.y], [373, 437], 'yes label in the slot-1 label rect on its 906:3 plate');
  assert.equal(yes.style, '#ffd598', 'yes label native ink');
  const no = texts.find((t) => t.text === '아니오');
  assert.ok(no, 'no label');
  assert.equal(no.y, 437, 'no label at the native centred baseline y=437');
  assert.equal(no.style, '#ffd598', 'no label native ink');
  assert.ok(!paintedTexts.includes('닫기'), 'close X art speaks, no text label over it');
});

test('wave2-popups: modal Form 59 single button uses the centred reg-21 906:3 plate', () => {
  const { assets, seenData } = realAssets();
  const { ctx, fills, texts, draws } = recordingCtx();
  const adapter = createCflUiPopupForm(parsedForm(59), {
    surface: SURFACE,
    formId: 59,
    mode: 'ok',
    bodyText: '게임 저장이 완료되었습니다.',
    yesLabel: '확인',
  });
  const trace = drawForm(ctx, adapter.form, assets);
  assert.ok(trace.length > 0);
  assert.ok(seenData(906).includes(3), '906:3 centred rest plate painted');
  assert.ok(!seenData(906).includes(4), '906:4 appear plate never paints as rest');
  assert.ok(seenData(906).includes(7), '906:7 close painted');
  assert.ok(!seenData(906).includes(29) && !seenData(906).includes(20), 'no CostToken art on a plain popup');
  const plateDests = draws
    .filter((args) => args[0]?.setNo === 906 && args[0]?.idx === 1)
    .map((args) => destOf(args));
  assert.ok(plateDests.some(([x, y]) => x === 403 && y === 395), `centred plate reg 21 at (403,395), got ${JSON.stringify(plateDests)}`);
  assert.ok(!plateDests.some(([x]) => x === 304 || x === 506), 'no side plates for one button');
  assert.equal(fills.length, 1, 'only the scrim fills');
  const ok = texts.find((t) => t.text === '확인');
  assert.ok(ok, 'ok label');
  assert.deepEqual([ok.x, ok.y], [467.5, 437], 'ok label centred in the slot-1 label rect on the 906:3 plate');
  assert.equal(ok.style, '#98d5ff', 'ok label native ink');

  // Notice mode hides all button plates while keeping the 906:0 card and 906:7
  // close X (`createCflUiPopupForm` does not expose `onlyText` close-X suppression
  // or `CostToken` `906:29`/`906:20`).
  const notice = realAssets();
  const noticeCtx = recordingCtx();
  const noticeAdapter = createCflUiPopupForm(parsedForm(59), {
    surface: SURFACE,
    formId: 59,
    mode: 'notice',
    bodyText: '게임 저장이 완료되었습니다.',
  });
  drawForm(noticeCtx.ctx, noticeAdapter.form, notice.assets);
  assert.ok(notice.seenData(906).includes(0) && notice.seenData(906).includes(7), 'notice keeps card + close X');
  assert.ok(!notice.seenData(906).includes(3), 'notice hides all button rest plates');
  assert.ok(!notice.seenData(906).includes(29) && !notice.seenData(906).includes(20), 'no CostToken art in notice mode');
});

test('wave2-popups: modal Form 8 paints 27:3/6/9/13 without card or wireframe overwrite', () => {
  const { assets, seenData } = realAssets();
  const { ctx, fills, texts } = recordingCtx();
  const adapter = createCflUiPopupForm(parsedForm(8), {
    surface: SURFACE,
    formId: 8,
    mode: 'yesno',
    bodyText: '계속하려면 터치하세요.',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const trace = drawForm(ctx, adapter.form, assets);
  assert.ok(trace.length > 0);
  // Rest emblem reg 11 (27:6) is visible while appear reg 12 (27:7) stays hidden;
  // band 27:3 and button plates 27:9/27:13 paint as rest.
  for (const dataIdx of [3, 6, 9, 13]) assert.ok(seenData(27).includes(dataIdx), `27:${dataIdx} painted`);
  assert.ok(!seenData(27).includes(7), '27:7 appear emblem stays hidden at rest');
  assert.equal(fills.length, 1, `only the scrim fills, got ${JSON.stringify(fills)}`);
  // Native Form 8 scrim (common_popup N000): FillFullAlphaRect(0,0,0,80) is
  // '#000000' at alpha 204/255, not an opaque rgba tint at alpha 255.
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].style],
    [0, 0, 960, 640, '#000000']);
  assert.equal(fills[0].alpha, 204 / 255, 'Form 8 scrim paints at globalAlpha 204/255');
  const yes = texts.find((t) => t.text === '예');
  assert.ok(yes, 'yes label');
  assert.deepEqual([yes.x, yes.y], [319.5, 457], 'yes label in the slot-0 big (38px) label rect on the 27:9 plate (442 - 25 + 40 = 457)');
  const no = texts.find((t) => t.text === '아니오');
  assert.ok(no, 'no label');
  assert.deepEqual([no.x, no.y], [649.5, 457], 'no label in the slot-0 big (38px) label rect on the 27:13 plate');
  assert.ok(texts.some((t) => t.text === '계속하려면 터치하세요.'), 'prompt body');
  assert.ok(!texts.some((t) => t.text === '알림'), 'no separate Form 8 title over the prompt');
});

test('wave2-popups: Form 8 type 0 AllTouch keeps band+emblem, no bogus buttons (empty & non-empty body)', () => {
  // Native common_popup N000/N001: 80% black scrim, then the 27:6 emblem.
  // Type 0 notice mode keeps the 27:3 band + 27:6 emblem + clean text,
  // with no button plates or labels shown.
  for (const body of ['', '터치하여 계속하세요.']) {
    const { assets, seenData } = realAssets();
    const { ctx, fills, texts } = recordingCtx();
    const adapter = createCflUiPopupForm(parsedForm(8), {
      surface: SURFACE,
      formId: 8,
      mode: 'notice',
      popupType: 0,
      bodyText: body,
      yesLabel: '예',
      noLabel: '아니오',
    });
    const trace = drawForm(ctx, adapter.form, assets);
    assert.ok(trace.length > 0, `type 0 body=${JSON.stringify(body)} paints`);
    assert.ok(seenData(27).includes(3), 'native band 27:3 painted on type 0');
    assert.ok(seenData(27).includes(6), 'rest emblem 27:6 painted on type 0');
    assert.ok(!seenData(27).includes(7), '27:7 appear emblem stays hidden on type 0');
    assert.ok(!seenData(27).includes(9) && !seenData(27).includes(13),
      'no Left/Right button plates shown on type 0');
    assert.equal(fills.length, 1, `only the native scrim fills, got ${JSON.stringify(fills)}`);
    assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].style],
      [0, 0, 960, 640, '#000000']);
    assert.equal(fills[0].alpha, 204 / 255, 'type 0 scrim is #000000 at alpha 204');
    assert.ok(!texts.some((t) => t.text === '예' || t.text === '아니오'),
      'no bogus button labels on type 0');
    if (body) {
      assert.ok(texts.some((t) => t.text === body), 'non-empty type 0 body text paints cleanly');
    } else {
      assert.equal(texts.length, 0, 'empty type 0 body paints band+icon with no text');
    }
  }
});

test('wave2-popups: Form 8 native order — band, stripped body (#080908 type-1), emblem, buttons', () => {
  const { assets, seenData } = realAssets();
  const rec = recordingCtx();
  const events = [];
  const baseFill = rec.ctx.fillText;
  rec.ctx.fillText = function (...args) {
    events.push({ type: 'text', text: String(args[0]), style: this.fillStyle, font: this.font });
    return baseFill.apply(this, args);
  };
  const baseStroke = rec.ctx.strokeText;
  rec.ctx.strokeText = function (...args) {
    events.push({ type: 'stroke', text: String(args[0]), style: this.strokeStyle });
    return baseStroke.apply(this, args);
  };
  const baseDraw = rec.ctx.drawImage;
  rec.ctx.drawImage = function (...args) {
    events.push({ type: 'draw', setNo: args[0]?.setNo, idx: args[0]?.idx });
    return baseDraw.apply(this, args);
  };
  const adapter = createCflUiPopupForm(parsedForm(8), {
    surface: SURFACE,
    formId: 8,
    mode: 'yesno',
    popupType: 1,
    bodyText: '\x072게임 저장\x0b이 완료되었습니다.',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const trace = drawForm(rec.ctx, adapter.form, assets);
  assert.ok(trace.length > 0);
  for (const dataIdx of [3, 6, 9, 13]) assert.ok(seenData(27).includes(dataIdx), `27:${dataIdx} painted`);
  assert.equal(rec.fills.length, 1, 'only the scrim fills');
  assert.deepEqual([rec.fills[0].style, rec.fills[0].alpha], ['#000000', 204 / 255]);
  // Raw \x07<d> / \x0b colour tags are stripped into styled runs before painting.
  assert.ok(!rec.texts.some((t) => /[\x07\x0b]/.test(t.text)), 'no raw colour-tag controls paint');
  assert.ok(rec.texts.some((t) => t.text === '게임 저장' && t.style === '#0f6edf'), 'highlight run painted in tag color');
  assert.ok(rec.texts.some((t) => t.text === '이 완료되었습니다.' && t.style === '#ff7800'), 'trailing run painted in type-1 orange');
  const bodyStroke = events.find((e) => e.type === 'stroke' && e.text === '게임 저장');
  assert.ok(bodyStroke, 'body text is stroked');
  assert.equal(bodyStroke.style, '#080908', 'type-1 body outline is the native #080908 (DrawMediumTxt pool)');
  const bodyIdx = events.findIndex((e) => e.type === 'text' && e.text === '게임 저장');
  assert.ok(bodyIdx > 0, 'body text event located');
  assert.ok(events.slice(0, bodyIdx).some((e) => e.type === 'draw' && e.setNo === 27),
    '27:3 band draws before the body text');
  assert.ok(events.slice(bodyIdx + 1).some((e) => e.type === 'draw' && e.setNo === 27),
    '27:6 emblem (and buttons) draw after the body text');
});

test('wave2-popups: Form 8 type-1 SET_1183 intuition digits render genuine single/two-digit clamped counts', () => {
  const { assets, imageCalls, seenData, reset } = realAssets();
  const baseImageAt = assets.imageAt;
  assets.imageAt = (setNo, imgNo) => {
    if (setNo === 1183 && imgNo === 9) {
      return { drawable: { setNo: 1183, idx: 9, tag: 'digits9' }, w: 200, h: 27 };
    }
    if (setNo === 1183 && imgNo === 10) {
      return { drawable: { setNo: 1183, idx: 10, tag: 'plus10' }, w: 20, h: 27 };
    }
    return baseImageAt(setNo, imgNo);
  };
  const intuAdapter = (intuitionCount) => createCflUiPopupForm(parsedForm(8), {
    surface: SURFACE,
    formId: 8,
    mode: 'yesno',
    popupType: 1,
    intuitionCount,
    bodyText: '이 실마리를 대입하시겠습니까?',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const digitDrawsOf = (draws) => draws
    .filter((args) => args[0]?.tag === 'digits9')
    .map((args) => ({ sx: args[1], sy: args[2], sw: args[3], sh: args[4], dx: args[5], dy: args[6], dw: args[7], dh: args[8] }));

  // Single digit: one 20x27 crop (digit 5 -> src x 100) at x906 y107,
  // no `+` glyph.
  {
    const { ctx, draws } = recordingCtx();
    drawForm(ctx, intuAdapter(5).form, assets);
    assert.ok(seenData(918).includes(16) && seenData(918).includes(10), 'intuition panel + icon sprites paint');
    assert.deepEqual(digitDrawsOf(draws), [
      { sx: 100, sy: 0, sw: 20, sh: 27, dx: 906, dy: 107, dw: 20, dh: 27 },
    ], 'single digit 5 at (906,107)');
    assert.ok(!draws.some((args) => args[0]?.tag === 'plus10'), 'no + glyph at or below 99');
  }
  reset();

  // Two digits: 20x27 crops (src x=digit*20) at 18px advance, no `+` glyph.
  {
    const { ctx, draws } = recordingCtx();
    drawForm(ctx, intuAdapter(12).form, assets);
    assert.deepEqual(digitDrawsOf(draws), [
      { sx: 20, sy: 0, sw: 20, sh: 27, dx: 897, dy: 107, dw: 20, dh: 27 },
      { sx: 40, sy: 0, sw: 20, sh: 27, dx: 915, dy: 107, dw: 20, dh: 27 },
    ], 'two digits 12 at 18px steps (897,915)');
    assert.ok(!draws.some((args) => args[0]?.tag === 'plus10'), 'no + glyph at 12');
  }
  reset();

  // Clamped: 109 renders the native 99 digits plus the 1183:10 glyph.
  {
    const { ctx, draws } = recordingCtx();
    drawForm(ctx, intuAdapter(109).form, assets);
    assert.deepEqual(digitDrawsOf(draws), [
      { sx: 180, sy: 0, sw: 20, sh: 27, dx: 887, dy: 107, dw: 20, dh: 27 },
      { sx: 180, sy: 0, sw: 20, sh: 27, dx: 905, dy: 107, dw: 20, dh: 27 },
    ], '109 clamps to the 99 digit crops');
    const plus = draws.find((args) => args[0]?.tag === 'plus10');
    assert.ok(plus, 'clamped count appends the 1183:10 + glyph');
    assert.deepEqual(destOf(plus), [924, 107], '+ glyph past the two-digit box');
  }
  reset();

  // Non-positive counts hide the whole intuition cluster.
  for (const count of [0, -3]) {
    const { ctx, draws } = recordingCtx();
    drawForm(ctx, intuAdapter(count).form, assets);
    assert.ok(!seenData(918).length, `count ${count} paints no 918 intuition sprites`);
    assert.ok(!imageCalls.some(([s]) => s === 1183), `count ${count} requests no 1183 art`);
    assert.deepEqual(digitDrawsOf(draws), [], `count ${count} paints no digits`);
    reset();
  }
});

test('wave2-popups: headless draw (assets null) silent-skips sprites, paints scrim + labels without wireframe cards', () => {
  const modal = recordingCtx();
  const modalAdapter = createCflUiPopupForm(parsedForm(59), {
    surface: SURFACE,
    formId: 59,
    mode: 'yesno',
    bodyText: '저장하시겠습니까?',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const modalTrace = drawForm(modal.ctx, modalAdapter.form, null);
  assert.ok(modalTrace.length > 0);
  assert.equal(modal.fills.length, 1, 'headless Form 59 paints only the scrim fill');
  assert.deepEqual([modal.fills[0].style, modal.fills[0].alpha], ['#000000', 204 / 255]);
  assert.ok(modal.texts.some((t) => t.text === '저장하시겠습니까?'), 'headless Form 59 body');
  assert.ok(modal.texts.some((t) => t.text === '예'), 'headless Form 59 yes label');
  assert.ok(!modal.texts.some((t) => t.text === '닫기'), 'no synthetic close label');

  const form8 = recordingCtx();
  const form8Adapter = createCflUiPopupForm(parsedForm(8), {
    surface: SURFACE,
    formId: 8,
    mode: 'yesno',
    bodyText: '계속하려면 터치하세요.',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const form8Trace = drawForm(form8.ctx, form8Adapter.form, null);
  assert.ok(form8Trace.length > 0);
  assert.equal(form8.fills.length, 1, 'headless Form 8 paints only the scrim fill');
  assert.deepEqual([form8.fills[0].style, form8.fills[0].alpha], ['#000000', 204 / 255]);
  assert.ok(form8.texts.some((t) => t.text === '계속하려면 터치하세요.'), 'headless Form 8 body');
  assert.ok(form8.texts.some((t) => t.text === '예'), 'headless Form 8 yes label');

  const info = recordingCtx();
  const infoAdapter = createCflUiItemInfoPopupForm(parsedForm(28), {
    surface: SURFACE,
    phase: 'idle',
    info: { title: '쇠지렛대', text: '단단한 금속 막대입니다.' },
  });
  const infoTrace = drawForm(info.ctx, infoAdapter.form, null);
  assert.ok(infoTrace.length > 0);
  assert.equal(info.fills.length, 0, 'headless Form 28 paints no fallback card or scrim');
  assert.ok(!info.texts.some((t) => t.text === '아이템을 획득했습니다.'),
    'no synthetic acquire banner text');
  assert.ok(info.texts.some((t) => t.text === '쇠지렛대'), 'headless title text');
  assert.ok(info.texts.some((t) => t.text === '단단한 금속 막대입니다.'), 'headless description text');
});

test('wave2-popups: planRoP5ChoiceChromeOps emits SET_32 rest/pressed at the anchored x', () => {
  const rows = [
    { touch: { x: 0, y: 160, w: 1350, h: 80 }, text: { x: 100, y: 168, w: 1140, h: 64 } },
    { text: { x: 100, y: 260, w: 1140, h: 64 } },
    {},
  ];
  const ops = planRoP5ChoiceChromeOps(960, rows);
  // Native driver chrome: 3 row plates + SET_564 + question TalkBox +
  // timer sprite/digits (1 + 8) = 14 ops.
  assert.equal(ops.length, 14, '3 rows + backlog + TalkBox + timer chrome');
  const chrome = ops.slice(0, 3);
  for (const op of chrome) {
    assert.equal(op.kind, 'sprite');
    assert.equal(op.stage, 'uiOverlay');
    assert.equal(op.sprite.setNo, 32);
    assert.equal(op.sprite.cutIdx, 0);
    assert.equal(op.x, -159, 'x = round((960-1350)/2)+36 on 960');
    assert.equal(op.role, 'choice-chrome');
  }
  assert.deepEqual(chrome.map((op) => op.sprite.dataIdx), [1, 1, 1], 'rest data 1 (32:1)');
  assert.deepEqual(chrome.map((op) => op.y), [157, 249, 166], 'y = text y - 11 (native plate container anchor)');
  assert.deepEqual(ops[3], {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-backlog',
    x: 0,
    y: 0,
    rect: { x: 0, y: 0, w: 160, h: 80 }, // native _pnlInfoBut rect (Form 18 reg 62 / Form 19 reg 80)
    clip: { x: 0, y: 0, w: 143, h: 46 },
    sprite: { setNo: 564, dataIdx: 0, cutIdx: 0 },
  }, 'backlog chrome anchored on the native _pnlInfoBut rect');

  const pressed = planRoP5ChoiceChromeOps(960, rows, 1);
  assert.deepEqual(pressed.slice(0, 3).map((op) => op.sprite.dataIdx), [1, 0, 1], 'pressed row animates as data 0');
  assert.equal(pressed[3].sprite.dataIdx, 0, 'backlog stays at rest data 0');

  const backlogPressed = planRoP5ChoiceChromeOps(960, rows, -1, { backlogPressed: true });
  assert.equal(backlogPressed[3].sprite.dataIdx, 3, 'pressed backlog chrome is SET_564:3');

  const intuition = planRoP5ChoiceChromeOps(960, rows, -1, { intuition: true });
  assert.equal(intuition.length, 19, 'intuition cluster appends icon + per-row buttons + count plate');
  assert.deepEqual(intuition[14], {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-intuition-icon',
    x: 849,
    y: 70,
    clip: { x: 849, y: 70, w: 56, h: 47 },
    sprite: { setNo: 918, dataIdx: 12, cutIdx: 0 },
  });

  const wide = planRoP5ChoiceChromeOps(1136, rows);
  assert.equal(wide[0].x, Math.round((1136 - 1350) / 2) + 36);
  assert.equal(wide[0].x, -71, 'anchored x on a 1136-wide surface');
  assert.equal(wide[3].x, 0, 'backlog chrome stays at the origin on any width');
  assert.deepEqual(planRoP5ChoiceChromeOps(960, null), []);
  assert.deepEqual(planRoP5ChoiceChromeOps(960, undefined), []);
});

// ---------------------------------------------------------------------------
// FormTree: stepAnimations + activeRegs
// ---------------------------------------------------------------------------

function syntheticSprite(overrides = {}) {
  return {
    kind: 3,
    idWord: 0x4001,
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    children: [],
    tail: { spriteSetId: 9, spriteIndex: 0 },
    ...overrides,
  };
}

function syntheticTree(children, extra = {}) {
  const form = {
    formId: 90,
    header: { idWord: 0, x: 0, y: 0, w: 960, h: 640 },
    children,
    regOrder: children,
  };
  return createRop5FormTree(form, { surface: SURFACE, ...extra });
}

test('wave2-popups: FormTree.stepAnimations cycles cuts, wraps, and skips 0x800000 + hidden nodes', () => {
  const looping = syntheticSprite({ x: 0 });
  const frozen = syntheticSprite({ x: 120, idWord: 0x4001 | 0x800000 });
  const hidden = syntheticSprite({ x: 240, idWord: ROP5_ID_HIDDEN | 0x4001 });
  const tree = syntheticTree([looping, frozen, hidden]);
  const node0 = tree.nodeByReg(0);
  const node1 = tree.nodeByReg(1);
  const node2 = tree.nodeByReg(2);
  assert.equal(node0.cutTick, 0, 'cutTick starts at 0');
  assert.equal(node0.cutIdx, 0);

  const parsed = {
    spriteDatas: [{
      cuts: [{ duration: 0 }, { duration: 1 }, { duration: 0 }],
    }],
  };
  const lookup = new Map([[9, parsed]]);

  tree.markClean();
  assert.equal(tree.stepAnimations(lookup), true, 'duration 0 advances on the first tick');
  assert.equal(node0.cutIdx, 1);
  assert.equal(node0.cutTick, 0);
  assert.equal(node0.dirty, true, 'advanced node marked dirty');
  assert.equal(tree.dirty, true, 'tree marked dirty');

  tree.markClean();
  assert.equal(tree.stepAnimations(lookup), false, 'duration 1 holds for one more tick');
  assert.equal(node0.cutIdx, 1);
  assert.equal(node0.cutTick, 1);
  assert.equal(tree.dirty, false, 'no advance -> tree stays clean');

  assert.equal(tree.stepAnimations(lookup), true, 'tick passes duration -> advance');
  assert.equal(node0.cutIdx, 2);
  assert.equal(tree.stepAnimations(lookup), true, 'duration 0 wraps to the first cut');
  assert.equal(node0.cutIdx, 0);

  // Function lookup form.
  assert.equal(tree.stepAnimations((setId) => lookup.get(setId)), true);
  assert.equal(node0.cutIdx, 1);

  // Collected sprite ops reflect the live cut index.
  const op = tree.collectVisibleSprites().find((entry) => entry.x === 0);
  assert.equal(op.sprite.cutIdx, 1);

  assert.equal(node1.cutIdx, 0, '0x800000 non-looping node never advances');
  assert.equal(node1.cutTick, 0);
  assert.equal(node2.cutIdx, 0, 'hidden node never advances');
  assert.equal(node2.cutTick, 0);

  assert.equal(tree.stepAnimations(null), false, 'no lookup -> no advance, no throw');
  assert.equal(tree.stepAnimations(new Map()), false, 'missing set -> no advance');

  const snap = tree.snapshot();
  assert.equal(snap.nodes[0].cutTick, node0.cutTick, 'snapshot carries cutTick');
  assert.equal(snap.nodes[0].cutIdx, node0.cutIdx, 'snapshot carries cutIdx');
});

test('wave2-popups: FormTree.applyHydration activeRegs filters sprite leaves, null preserves legacy', () => {
  const first = syntheticSprite({ x: 0, tail: { spriteSetId: 9, spriteIndex: 0 } });
  const second = syntheticSprite({ x: 120, tail: { spriteSetId: 9, spriteIndex: 1 } });
  const hiddenNode = syntheticSprite({ x: 240, idWord: ROP5_ID_HIDDEN | 0x4001, tail: { spriteSetId: 9, spriteIndex: 2 } });
  const tree = syntheticTree([first, second, hiddenNode]);

  const initial = tree.collectVisibleSprites().map((op) => op.sprite.dataIdx);
  assert.deepEqual(initial, [0, 1], 'legacy: visible sprites only, hidden leaf absent');

  // Set form: only reg 2 (the hidden leaf) is active -> it becomes visible.
  assert.equal(tree.applyHydration(null, 0, new Set([2])), true);
  assert.equal(tree.nodeByReg(2).effectiveVisible, true, 'active hidden leaf becomes visible');
  assert.equal(tree.nodeByReg(0).effectiveVisible, false, 'inactive sprite leaf stays hidden');
  assert.equal(tree.nodeByReg(1).effectiveVisible, false);
  assert.deepEqual(tree.collectVisibleSprites().map((op) => op.sprite.dataIdx), [2]);
  assert.deepEqual(tree.snapshot().activeRegs, [2]);

  // Re-applying the same active set is a no-op for version purposes.
  const version = tree.version;
  assert.equal(tree.applyHydration(null, 0, new Set([2])), false, 'same inputs -> no change');
  assert.equal(tree.version, version);

  // Array form converts to a Set.
  tree.applyHydration(null, 0, [0]);
  assert.deepEqual(tree.collectVisibleSprites().map((op) => op.sprite.dataIdx), [0], 'array activeRegs accepted');

  // Null restores the pre-existing behaviour exactly.
  tree.applyHydration(null, 0, null);
  assert.equal(tree.nodeByReg(2).effectiveVisible, false);
  assert.deepEqual(tree.collectVisibleSprites().map((op) => op.sprite.dataIdx), [0, 1]);
  assert.equal(tree.snapshot().activeRegs, null);

  // Two-arg legacy call: hydration still forces the hidden leaf visible.
  const hydration = { panels: [], sprites: [{ set: 9, data: 2, role: 'form-card' }], hideSets: [] };
  tree.applyHydration(hydration, 0);
  assert.equal(tree.nodeByReg(2).effectiveVisible, true, 'hydrated hidden leaf visible (legacy)');
  assert.ok(tree.collectVisibleSprites().some((op) => op.sprite.dataIdx === 2));
});

test('wave2-popups: FormTree activeRegs reveals an active panel but not its inactive sprite child', () => {
  const child = syntheticSprite({ x: 10, y: 10, tail: { spriteSetId: 9, spriteIndex: 0 } });
  const panel = {
    ...syntheticSprite({ kind: 8, x: 0, y: 0, w: 200, h: 200, tail: {} }),
    idWord: ROP5_ID_HIDDEN | 0x4001,
    children: [child],
  };
  const form = {
    formId: 90,
    header: { idWord: 0, x: 0, y: 0, w: 960, h: 640 },
    children: [panel],
    regOrder: [panel, child],
  };
  const tree = createRop5FormTree(form, { surface: SURFACE });
  assert.equal(tree.nodeByReg(0).effectiveVisible, false, 'hidden panel starts hidden');
  tree.applyHydration(null, 0, new Set([0]));
  assert.equal(tree.nodeByReg(0).effectiveVisible, true, 'active panel becomes visible');
  assert.equal(tree.nodeByReg(1).effectiveVisible, false, 'inactive sprite child stays hidden');
  assert.equal(tree.collectVisibleSprites().length, 0);
});

// ---------------------------------------------------------------------------
// Wave 6B-1: Form 8 leading-newline body, Form 29 panel styles + draw-count
// fade, no-timer intuition choice variant, Form 43 corner unread badges
// ---------------------------------------------------------------------------

test('wave6b1-popups: Form 8 type-1 body with a leading newline paints under the panel clip', () => {
  const { assets } = realAssets();
  const { ctx, texts } = recordingCtx();
  // Spy on the actual canvas clip state at the body fillText, not the trace plan.
  const clipStack = [[]];
  let pendingRect = null;
  let clipsAtBodyFill = null;
  const baseSave = ctx.save;
  const baseRestore = ctx.restore;
  const baseRect = ctx.rect;
  const baseClip = ctx.clip;
  const baseFillText = ctx.fillText;
  ctx.save = function (...args) {
    clipStack.push([...clipStack.at(-1)]);
    return baseSave.apply(this, args);
  };
  ctx.restore = function (...args) {
    if (clipStack.length > 1) clipStack.pop();
    return baseRestore.apply(this, args);
  };
  ctx.rect = function (...args) {
    pendingRect = args.slice(0, 4);
    return baseRect.apply(this, args);
  };
  ctx.clip = function (...args) {
    if (pendingRect) clipStack.at(-1).push(pendingRect);
    pendingRect = null;
    return baseClip.apply(this, args);
  };
  ctx.fillText = function (...args) {
    if (String(args[0]) === '이 실마리를 대입하시겠습니까?') {
      clipsAtBodyFill = [...clipStack.at(-1)];
    }
    return baseFillText.apply(this, args);
  };
  const adapter = createCflUiPopupForm(parsedForm(8), {
    surface: SURFACE,
    formId: 8,
    mode: 'yesno',
    popupType: 1,
    intuitionCount: 5,
    bodyText: '\n이 실마리를 대입하시겠습니까?',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const trace = drawForm(ctx, adapter.form, assets);
  const body = texts.find((t) => t.text === '이 실마리를 대입하시겠습니까?');
  assert.ok(body, 'second paragraph line paints (leading newline no longer truncates the body)');
  assert.equal(body.style, '#ff7800', 'type-1 orange ink');
  assert.equal(body.y, 362, 'blank first paragraph line shifts the second line down (native y=264+58+40)');
  const bodyOp = trace.find((op) => op.kind === 'text' && op.role === 'body');
  assert.deepEqual(
    bodyOp?.clip,
    [81, 264, 800, 117],
    'body paints under the native panel clip (81,264,800,117)',
  );
  assert.ok(clipsAtBodyFill, 'body fillText observed by the canvas clip spy');
  const hasClip = (wanted) => clipsAtBodyFill.some(
    (clip) => clip.every((value, idx) => value === wanted[idx]),
  );
  assert.ok(hasClip([81, 264, 800, 117]), 'actual ctx clips the body at [81,264,800,117] at fillText time');
  assert.ok(!hasClip([79, 295, 804, 54]), 'body is not clipped by the too-small inner [79,295,804,54]');
  assert.ok(
    clipsAtBodyFill.every(([, y, , h]) => y + h > 368),
    'no active clip bottom cuts the body line at y368 (inner bottom would be 349)',
  );
});

test('wave6b1-popups: Form 29 panels use the swapped styles and the fade-step lane', () => {
  const { assets } = realAssets();
  const sentence = '인물 정보가 컬렉션에 추가되었습니다.';
  const caption = '양시백 - 채무';
  const info = { kind: 'info', title: sentence, text: caption, imgSet: 982, imgNo: 0, page: 0 };
  const first = recordingCtx();
  const fadedAdapter = createCflUiItemInfoPopupForm(parsedForm(29), {
    surface: SURFACE,
    phase: 'idle',
    fadeStep: 1,
    info,
  });
  drawForm(first.ctx, fadedAdapter.form, assets);
  const upper = first.texts.find((t) => t.text === sentence);
  const lower = first.texts.find((t) => t.text === caption);
  assert.ok(upper && lower, 'both Form 29 texts paint untruncated');
  assert.equal(upper.style, '#eb7410', 'upper FileName panel draws the sentence in the small orange style');
  assert.equal(lower.style, '#ecba22', 'lower FileDsc panel draws the caption in the big yellow style');
  assert.equal(upper.alpha, 0.1, 'first fade step paints at 10% alpha (fadeStep 1)');
  assert.equal(lower.alpha, 0.1, 'both texts share the fade step');

  const settled = recordingCtx();
  const settledAdapter = createCflUiItemInfoPopupForm(parsedForm(29), {
    surface: SURFACE,
    phase: 'idle',
    info,
  });
  drawForm(settled.ctx, settledAdapter.form, assets);
  assert.equal(
    settled.texts.find((t) => t.text === sentence).alpha,
    1,
    'without a fade step Form 29 settles at full alpha',
  );
});

test('wave6b1-popups: no-timer intuition choice variant emits 918:10 + 1183 digits + 918:0 + 918:13 without timer chrome', () => {
  const rows = [
    { text: { x: 100, y: 168, w: 1140, h: 64 } },
    { text: { x: 100, y: 260, w: 1140, h: 64 } },
    { text: { x: 100, y: 340, w: 1140, h: 64 } },
  ];
  const ops = planRoP5ChoiceChromeOps(960, rows, -1, {
    tick: 45, intuition: true, choiceTimer: { active: false }, intuitionCount: 109, intuitionTick: 26,
  });
  assert.ok(!ops.some((op) => op.sprite?.setNo === 11), 'no 11:0 timer sprite without an active timer');
  assert.ok(!ops.some((op) => op.el?.setNo === 656), 'no 656 timer digits without an active timer');
  const icon = ops.find((op) => op.role === 'choice-intuition-icon');
  assert.deepEqual(
    { x: icon.x, y: icon.y, sprite: icon.sprite },
    { x: 849, y: 70, sprite: { setNo: 918, dataIdx: 10, cutIdx: 0 } },
    'settled 918:10 icon on the three-row form',
  );
  const plus = ops.find((op) => op.role === 'choice-intuition-plus');
  assert.equal(plus.kind, 'blit');
  assert.deepEqual(plus.el.box, { x: 939, y: 79 }, '1183:10 + glyph past the clamped run');
  const digits = ops.filter((op) => op.role === 'choice-intuition-digit');
  assert.deepEqual(
    digits.map((op) => [op.el.sx, op.el.box.x, op.el.box.y]),
    [[171, 900, 79], [171, 919, 79]],
    '109 clamps to the 99 digit crops at 19px steps',
  );
  const buttons = ops.filter((op) => op.role === 'choice-intuition');
  assert.deepEqual(buttons.map((op) => op.sprite), [
    { setNo: 918, dataIdx: 0, cutIdx: 26 },
    { setNo: 918, dataIdx: 0, cutIdx: 26 },
    { setNo: 918, dataIdx: 0, cutIdx: 26 },
  ], '918:0 row buttons at the native anim cut');
  const plate = ops.find((op) => op.role === 'choice-intuition-count');
  assert.deepEqual(
    { x: plate.x, y: plate.y, sprite: plate.sprite },
    { x: 879, y: 117, sprite: { setNo: 918, dataIdx: 13, cutIdx: 0 } },
    '918:13 count plate',
  );
  // The timed variant is unchanged: timer chrome plus 918:12/2/15.
  const timed = planRoP5ChoiceChromeOps(960, rows, -1, { tick: 45, intuition: true });
  assert.ok(timed.some((op) => op.sprite?.setNo === 11), 'legacy default still plans the timer');
  assert.equal(
    timed.find((op) => op.role === 'choice-intuition-icon').sprite.dataIdx,
    12,
    'timed variant keeps the 918:12 icon',
  );
});

test('wave6b1-popups: Form 43 corner badges interleave with the corner sprites and draw SET_32 counts', () => {
  const { assets, seenData } = realAssets();
  const { ctx, draws } = recordingCtx();
  const adapter = createCflUiRouteMapForm(parsedForm(43), {
    surface: SURFACE,
    extraCount: 64,
    collectionCount: 186,
  });
  drawForm(ctx, adapter.form, assets);
  assert.ok(seenData(30).includes(0), 'two-digit extra badge uses SET_30:0');
  assert.ok(seenData(30).includes(2), 'three-digit collection badge uses SET_30:2');
  const digitDraws = draws
    .filter((args) => args[0]?.setNo === 32)
    .map((args) => ({ sx: args[1], dx: args[5], dy: args[6] }));
  assert.deepEqual(
    digitDraws.filter((d) => d.dy === 533),
    [{ sx: 66, dx: 23, dy: 533 }, { sx: 44, dx: 32, dy: 533 }],
    'extra count 64 at y533 starting x23',
  );
  assert.deepEqual(
    digitDraws.filter((d) => d.dy === 451),
    [
      { sx: 11, dx: 24, dy: 451 },
      { sx: 88, dx: 33, dy: 451 },
      { sx: 66, dx: 42, dy: 451 },
    ],
    'collection count 186 at y451 starting x24',
  );
  const firstIndexOf = (pred) => draws.findIndex(pred);
  const extraDigitIdx = firstIndexOf((args) => args[0]?.setNo === 32);
  const shopIdx = firstIndexOf((args) => args[0]?.setNo === 460 && args[0]?.idx === 17);
  const collectionIdx = firstIndexOf((args) => args[0]?.setNo === 460 && args[0]?.idx === 31);
  const collectionDigitIdx = firstIndexOf((args) => args[0]?.setNo === 32 && args[6] === 451);
  assert.ok(extraDigitIdx >= 0 && shopIdx >= 0 && extraDigitIdx < shopIdx, 'extra badge paints before the Shop corner');
  assert.ok(collectionDigitIdx > collectionIdx, 'collection badge paints after the Collection corner');
});
