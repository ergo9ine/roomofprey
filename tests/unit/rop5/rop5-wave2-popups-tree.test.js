// Wave 2 Job 5 (`w2-popups-tree-anim`): native Form 8 / 28 / 29 / 59 popup
// painters, SET_32 choice chrome, and FormTree `stepAnimations` +
// `activeRegs` controller support.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form, ROP5_ID_HIDDEN } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { createRop5FormTree } from '../../../src/packs/rop5/ui/form-tree.js';
import {
  ROP5_FORM8_HYDRATION,
  ROP5_FORM28_HYDRATION,
  ROP5_FORM29_HYDRATION,
  ROP5_FORM59_HYDRATION,
  ROP5_POPUP_REQUIRED_SETS,
  paintRoP5NativeInfoPopup,
  paintRoP5NativeModal,
  planRoP5ChoiceChromeOps,
} from '../../../src/packs/rop5/render/popup-paint.js';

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
    rect: noop,
    clip: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect() {},
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle });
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
  return { ctx, fills, texts, draws };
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
    spriteImage: (setNo, idx) => ({ setNo, idx }),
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

/** Rest sprite pairs authored in a form blob (`idWord & 0x3000000 === 0`). */
function restSpritePairs(formId) {
  const form = parseRoP5Form(blobBytes('gameui.png', formId - 1), { formIndex: formId - 1 });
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
  assert.deepEqual(hydrationPairs(ROP5_FORM28_HYDRATION), ['85:3', '85:0', '85:6', '1022:0']);
  assert.deepEqual(hydrationPairs(ROP5_FORM29_HYDRATION), ['86:3', '86:0', '86:6', '1022:0']);
  // Every hydrated pair is a rest leaf (`& 0x3000000 === 0`) in its form blob.
  for (const pair of hydrationPairs(ROP5_FORM28_HYDRATION)) {
    assert.ok(restSpritePairs(28).includes(pair), `form 28 rest leaf ${pair}`);
  }
  for (const pair of hydrationPairs(ROP5_FORM29_HYDRATION)) {
    assert.ok(restSpritePairs(29).includes(pair), `form 29 rest leaf ${pair}`);
  }
  // The appear/close neighbours are NOT rest leaves and NOT hydrated.
  for (const pair of ['85:4', '85:5', '85:1', '85:2', '85:7', '85:8']) {
    assert.ok(!restSpritePairs(28).includes(pair), `form 28 non-rest ${pair}`);
    assert.ok(!hydrationPairs(ROP5_FORM28_HYDRATION).includes(pair), `85:${pair} not hydrated`);
  }
  for (const pair of ['86:4', '86:5', '86:1', '86:2', '86:7', '86:8']) {
    assert.ok(!restSpritePairs(29).includes(pair), `form 29 non-rest ${pair}`);
    assert.ok(!hydrationPairs(ROP5_FORM29_HYDRATION).includes(pair), `86:${pair} not hydrated`);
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
  const skip28 = ROP5_FORM28_HYDRATION.sprites.find((s) => s.set === 1022);
  assert.equal(skip28.role, 'form-skip');
  assert.equal(ROP5_FORM28_HYDRATION.sprites.find((s) => s.data === 6).role, 'modal-item-frame');

  assert.deepEqual([...ROP5_FORM8_HYDRATION.panels], ['cusUIDraw', 'SmallTxt_B', 'SmallTxt_S', 'MediumTxt_B', 'MediumTxt_S', 'LeftButtonTxt', 'RightButtonTxt', 'AllTouch', 'LeftButton', 'RightButton']);
  assert.deepEqual(hydrationPairs(ROP5_FORM8_HYDRATION), ['27:3', '27:7', '27:9', '27:13']);
  assert.equal(ROP5_FORM8_HYDRATION.sprites.find((s) => s.data === 9).panel, 'LeftButton');
  assert.equal(ROP5_FORM8_HYDRATION.sprites.find((s) => s.data === 13).panel, 'RightButton');
  assert.equal(ROP5_FORM8_HYDRATION.sprites.find((s) => s.data === 3).role, 'modal-card');
  assert.equal(ROP5_FORM8_HYDRATION.sprites.find((s) => s.data === 7).role, 'modal-icon');

  assert.deepEqual([...ROP5_FORM59_HYDRATION.panels], ['pnlBg', 'pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn']);
  assert.deepEqual(hydrationPairs(ROP5_FORM59_HYDRATION), ['906:0', '906:7']);
  const close59 = ROP5_FORM59_HYDRATION.sprites.find((s) => s.data === 7);
  assert.equal(close59.panel, 'pnlTouch_CloseBtn');
  assert.equal(close59.role, 'form-cancel');

  assert.deepEqual([...ROP5_POPUP_REQUIRED_SETS], [27, 28, 32, 85, 86, 564, 906, 918, 1022]);
  for (const bank of [ROP5_FORM8_HYDRATION, ROP5_FORM28_HYDRATION, ROP5_FORM29_HYDRATION, ROP5_FORM59_HYDRATION]) {
    assert.ok(Object.isFrozen(bank), 'hydration bank frozen');
    assert.ok(bank.sprites.every((s) => Object.isFrozen(s)), 'sprite entries frozen');
    assert.deepEqual([...bank.hideSets], []);
  }
  assert.ok(Object.isFrozen(ROP5_POPUP_REQUIRED_SETS));
});

test('wave2-popups: info popup Form 28 paints 85 rest sprites + crowbar 982/0 at (211,277), no card overwrite', () => {
  const { assets, imageCalls, seenData } = realAssets();
  const { ctx, fills, texts, draws } = recordingCtx();
  const desc = '단단한 금속 막대입니다. 낡은 자물쇠를 부수는 데 사용할 수 있습니다.';
  const frame = {
    screen: 'popupItem',
    formId: 28,
    title: '아이템 획득',
    info: { imgSet: 982, imgNo: 0, title: '쇠지렛대', text: desc, acquire: '아이템을 획득했습니다.' },
    spriteOps: [spr(85, 3, 0, 145), spr(85, 0, 0, 147), spr(85, 6, 116, 188), spr(1022, 0, 844, 583)],
  };
  const painted = paintRoP5NativeInfoPopup(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'sprites + image + texts painted');
  for (const dataIdx of [3, 0, 6]) assert.ok(seenData(85).includes(dataIdx), `85:${dataIdx} painted`);
  for (const dataIdx of [4, 5, 1, 2, 7, 8]) assert.ok(!seenData(85).includes(dataIdx), `85:${dataIdx} appear/close not painted`);
  assert.ok(seenData(1022).includes(0), '1022:0 skip painted');

  assert.ok(imageCalls.some(([s, i]) => s === 982 && i === 0), 'raw imageAt(982, 0) requested');
  const crowbar = draws.find((args) => args[0]?.tag === 'crowbar-982-0');
  assert.ok(crowbar, 'crowbar drawable painted');
  const [dx, dy] = destOf(crowbar);
  assert.deepEqual([dx + crowbar[7] / 2, dy + crowbar[8] / 2], [211, 277], 'crowbar centred in the reg-10 icon rect');

  // The ONLY fill is the native full-screen black dim (paintBlackDim:
  // '#000000' at globalAlpha 0.8): no opaque card, no orange banner rect.
  assert.equal(fills.length, 1, `only the scrim fills, got ${JSON.stringify(fills)}`);
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].style],
    [0, 0, 960, 640, '#000000']);
  assert.equal(fills[0].alpha, 0.8, 'black dim paints at globalAlpha 0.8');

  assert.ok(!texts.some((t) => t.text === '아이템을 획득했습니다.'),
    'no synthetic acquire banner (native 85:0 badge owns the header)');
  assert.ok(!texts.some((t) => t.style === '#ffcf70'), 'no synthetic gold banner text');
  const title = texts.find((t) => t.text === '쇠지렛대');
  assert.ok(title, 'item title text');
  assert.equal(title.style, '#ffffff');
  assert.equal(title.x, 310, 'title at the native reg-11 name column');
  assert.ok(texts.some((t) => t.text === desc && t.style === '#ffffff'), 'wrapped description painted');
});

test('wave2-popups: info popup Form 29 paints 86 rest sprites, no synthetic acquire banner, no card overwrite', () => {
  const { assets, imageCalls, seenData } = realAssets();
  const { ctx, fills, texts, draws } = recordingCtx();
  const frame = {
    screen: 'popupInfo',
    formId: 29,
    title: '정보 획득',
    info: { title: '사건 파일', text: '범인의 단서가 적힌 파일입니다.' },
    spriteOps: [spr(86, 3, 0, 169), spr(86, 0, 0, 177), spr(86, 6, 90, 196), spr(1022, 0, 844, 583)],
  };
  const painted = paintRoP5NativeInfoPopup(ctx, frame, PLAN, assets);
  assert.ok(painted > 0);
  for (const dataIdx of [3, 0, 6]) assert.ok(seenData(86).includes(dataIdx), `86:${dataIdx} painted`);
  for (const dataIdx of [4, 5, 1, 2, 7, 8]) assert.ok(!seenData(86).includes(dataIdx), `86:${dataIdx} appear/close not painted`);
  assert.ok(seenData(1022).includes(0), '1022:0 skip painted');
  assert.equal(imageCalls.length, 0, 'no imgSet on the frame -> no raw image blit');
  assert.ok(draws.length > 0, 'native sprites painted');
  assert.equal(fills.length, 1, 'only the scrim fills');
  assert.equal(fills[0].style, '#000000', 'native black dim, not an rgba scrim');
  assert.equal(fills[0].alpha, 0.8, 'black dim paints at globalAlpha 0.8');
  assert.ok(!texts.some((t) => t.text === '아이템을 획득했습니다.'),
    'no synthetic acquire banner (native 86:0 badge owns the header)');
  assert.ok(!texts.some((t) => t.style === '#ffcf70'), 'no synthetic gold banner text');
  assert.ok(texts.some((t) => t.text === '사건 파일'), 'info title painted');
  assert.ok(texts.some((t) => t.text === '범인의 단서가 적힌 파일입니다.'), 'info description painted');
});

const MODAL_CARD = Object.freeze({ x: 251, y: 116, w: 457, h: 391 });

test('wave2-popups: modal Form 59 supplements 906:3 plates + 906:7 close, no card overwrite', () => {
  const { assets, seenData } = realAssets();
  const { ctx, fills, texts, draws } = recordingCtx();
  const frame = {
    screen: 'popup',
    formId: 59,
    modalTitle: '알림',
    body: '저장하시겠습니까?',
    card: { ...MODAL_CARD },
    buttons: [
      { panel: 'pnlTouch_LeftBtn', label: '예', rect: { x: 247, y: 380, w: 230, h: 109 } },
      { panel: 'pnlTouch_RightBtn', label: '아니오', rect: { x: 477, y: 380, w: 230, h: 109 } },
      { panel: 'pnlTouch_CloseBtn', label: '닫기', rect: { x: 664, y: 126, w: 32, h: 32 } },
    ],
    // The hydrated tree bank carries only the card; plates/close are supplemented.
    spriteOps: [spr(906, 0, 251, 116)],
  };
  const painted = paintRoP5NativeModal(ctx, frame, PLAN, assets);
  assert.ok(painted > 0);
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
  assert.equal(fills[0].style, 'rgba(3, 6, 12, 0.62)');
  const paintedTexts = texts.map((t) => t.text);
  assert.ok(paintedTexts.includes('알림'), 'modal title');
  assert.ok(paintedTexts.includes('저장하시겠습니까?'), 'modal body');
  const yes = texts.find((t) => t.text === '예');
  assert.ok(yes, 'yes label');
  assert.deepEqual([yes.x, yes.y], [373, 436.5], 'yes label in the slot-1 label rect on its 906:3 plate');
  assert.ok(texts.some((t) => t.text === '아니오'), 'no label');
  assert.ok(!paintedTexts.includes('닫기'), 'close X art speaks, no text label over it');
});

test('wave2-popups: modal Form 59 single button uses the centred reg-21 906:3 plate', () => {
  const { assets, seenData } = realAssets();
  const { ctx, fills, texts, draws } = recordingCtx();
  const frame = {
    screen: 'popup',
    formId: 59,
    modalTitle: '알림',
    body: '게임 저장이 완료되었습니다.',
    card: { ...MODAL_CARD },
    buttons: [{ panel: 'OkBtn', label: '확인', rect: { x: 477, y: 380, w: 230, h: 109 } }],
    spriteOps: [spr(906, 0, 251, 116)],
  };
  const painted = paintRoP5NativeModal(ctx, frame, PLAN, assets);
  assert.ok(painted > 0);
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
  assert.deepEqual([ok.x, ok.y], [467.5, 436.5], 'ok label centred in the slot-1 label rect on the 906:3 plate');

  // OnlyText mode: the 906:7 close X is suppressed (present only when not
  // OnlyText); card + centred 906:3 plate remain.
  const only = realAssets();
  const onlyCtx = recordingCtx();
  paintRoP5NativeModal(onlyCtx.ctx, {
    ...frame, onlyText: true, spriteOps: [spr(906, 0, 251, 116)],
  }, PLAN, only.assets);
  assert.ok(only.seenData(906).includes(3), 'OnlyText keeps the 906:3 plate');
  assert.ok(!only.seenData(906).includes(7), 'OnlyText suppresses the 906:7 close X');

  // CostToken mode (gameover/timeup): 906:29 emblem + 906:20 cost art are
  // supplemented around the close X and the centred plate.
  const cost = realAssets();
  const costCtx = recordingCtx();
  paintRoP5NativeModal(costCtx.ctx, {
    ...frame,
    screen: 'gameover',
    vmView: { cost: 100 },
    spriteOps: [spr(906, 0, 251, 116)],
  }, PLAN, cost.assets);
  for (const dataIdx of [0, 7, 29, 20, 3]) {
    assert.ok(cost.seenData(906).includes(dataIdx), `CostToken 906:${dataIdx} painted`);
  }
  assert.ok(costCtx.texts.some((t) => t.text === '100'), 'cost count painted');
});

test('wave2-popups: modal Form 8 paints 27:3/6/9/13 without card or wireframe overwrite', () => {
  const { assets, seenData } = realAssets();
  const { ctx, fills, texts } = recordingCtx();
  const frame = {
    screen: 'popup',
    formId: 8,
    modalTitle: '알림',
    body: '계속하려면 터치하세요.',
    card: { ...MODAL_CARD },
    buttons: [
      { panel: 'LeftButton', label: '예', rect: { x: 190, y: 408, w: 262, h: 75 } },
      { panel: 'RightButton', label: '아니오', rect: { x: 530, y: 408, w: 262, h: 75 } },
    ],
    spriteOps: [
      spr(27, 3, -159, 152),
      spr(27, 7, 412, 180),
      spr(27, 9, 190, 408, 'LeftButton'),
      spr(27, 13, 530, 408, 'RightButton'),
    ],
  };
  const painted = paintRoP5NativeModal(ctx, frame, PLAN, assets);
  assert.ok(painted > 0);
  // The authored 27:7 emblem sprite is normalised to rest 27:6 by
  // form8EmblemOp; band 27:3 and button plates 27:9/27:13 paint as rest.
  for (const dataIdx of [3, 6, 9, 13]) assert.ok(seenData(27).includes(dataIdx), `27:${dataIdx} painted`);
  assert.ok(!seenData(27).includes(7), '27:7 is normalised to the 27:6 emblem, never painted raw');
  assert.equal(fills.length, 1, `only the scrim fills, got ${JSON.stringify(fills)}`);
  // Native Form 8 scrim (common_popup N000): FillFullAlphaRect(0,0,0,80) is
  // '#000000' at alpha 204/255, not an opaque rgba tint at alpha 255.
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].style],
    [0, 0, 960, 640, '#000000']);
  assert.equal(fills[0].alpha, 204 / 255, 'Form 8 scrim paints at globalAlpha 204/255');
  const yes = texts.find((t) => t.text === '예');
  assert.ok(yes, 'yes label');
  assert.deepEqual([yes.x, yes.y], [319.5, 458], 'yes label in the slot-0 small label rect on the 27:9 plate');
  const no = texts.find((t) => t.text === '아니오');
  assert.ok(no, 'no label');
  assert.deepEqual([no.x, no.y], [649.5, 458], 'no label on the 27:13 plate');
  assert.ok(texts.some((t) => t.text === '계속하려면 터치하세요.'), 'prompt body');
  assert.ok(!texts.some((t) => t.text === '알림'), 'no separate Form 8 title over the prompt');
});

test('wave2-popups: Form 8 type 0 AllTouch keeps band+emblem, no bogus buttons (empty & non-empty body)', () => {
  // Native common_popup N000/N001: 80% black scrim, then the 27:6 emblem.
  // Type 0 is the AllTouch default: even a frame carrying bogus
  // Left/Right buttons must keep the 27:3 band + 27:6/27:7 icon + clean
  // text, with no button plates or labels injected.
  for (const body of ['', '터치하여 계속하세요.']) {
    const { assets, seenData } = realAssets();
    const { ctx, fills, texts } = recordingCtx();
    const frame = {
      screen: 'popup',
      formId: 8,
      popupType: 0,
      body,
      buttons: [
        { panel: 'LeftButton', label: '예', rect: { x: 190, y: 408, w: 262, h: 75 } },
        { panel: 'RightButton', label: '아니오', rect: { x: 530, y: 408, w: 262, h: 75 } },
      ],
      spriteOps: [
        spr(27, 3, -159, 152),
        spr(27, 7, 412, 180),
        spr(27, 9, 190, 408, 'LeftButton'),
        spr(27, 13, 530, 408, 'RightButton'),
      ],
    };
    const painted = paintRoP5NativeModal(ctx, frame, PLAN, assets);
    assert.ok(painted > 0, `type 0 body=${JSON.stringify(body)} paints`);
    assert.ok(seenData(27).includes(3), 'native band 27:3 painted on type 0');
    assert.ok(seenData(27).includes(6), 'icon normalised to rest 27:6 on type 0');
    assert.ok(!seenData(27).includes(7), '27:7 never painted raw on type 0');
    assert.ok(!seenData(27).includes(9) && !seenData(27).includes(13),
      'no Left/Right button plates injected on type 0');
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

test('wave2-popups: Form 8 native order — band, stripped body (#501b1a), emblem, buttons', () => {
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
  const clean = '게임 저장이 완료되었습니다.';
  const frame = {
    screen: 'popup',
    formId: 8,
    body: '\x072게임 저장\x0b이 완료되었습니다.',
    buttons: [
      { panel: 'LeftButton', label: '예', rect: { x: 190, y: 408, w: 262, h: 75 } },
      { panel: 'RightButton', label: '아니오', rect: { x: 530, y: 408, w: 262, h: 75 } },
    ],
    spriteOps: [
      spr(27, 3, -159, 152),
      spr(27, 7, 412, 180),
      spr(27, 9, 190, 408, 'LeftButton'),
      spr(27, 13, 530, 408, 'RightButton'),
    ],
  };
  const painted = paintRoP5NativeModal(rec.ctx, frame, PLAN, assets);
  assert.ok(painted > 0);
  for (const dataIdx of [3, 6, 9, 13]) assert.ok(seenData(27).includes(dataIdx), `27:${dataIdx} painted`);
  assert.equal(rec.fills.length, 1, 'only the scrim fills');
  assert.deepEqual([rec.fills[0].style, rec.fills[0].alpha], ['#000000', 204 / 255]);
  // Raw \x07<d> / \x0b colour tags are stripped before painting.
  assert.ok(rec.texts.some((t) => t.text === clean), 'stripped body text paints as one clean run');
  assert.ok(!rec.texts.some((t) => /[\x07\x0b]/.test(t.text)), 'no raw colour-tag controls paint');
  const bodyStroke = events.find((e) => e.type === 'stroke' && e.text === clean);
  assert.ok(bodyStroke, 'body text is stroked');
  assert.equal(bodyStroke.style, '#501b1a', 'body outline is the native #501b1a');
  const bodyIdx = events.findIndex((e) => e.type === 'text' && e.text === clean);
  assert.ok(bodyIdx > 0, 'body text event located');
  assert.ok(events.slice(0, bodyIdx).some((e) => e.type === 'draw' && e.setNo === 27),
    '27:3 band draws before the body text');
  assert.ok(events.slice(bodyIdx + 1).some((e) => e.type === 'draw' && e.setNo === 27),
    '27:6 emblem (and buttons) draw after the body text');
});

test('wave2-popups: headless fallback (assets null) paints native card rects + labels, no synthetic banner', () => {
  const modal = recordingCtx();
  const modalFrame = {
    screen: 'popup', formId: 59, modalTitle: '알림', body: '저장하시겠습니까?',
    card: { ...MODAL_CARD },
    buttons: [
      { panel: 'pnlTouch_LeftBtn', label: '예', rect: { x: 247, y: 380, w: 230, h: 109 } },
      { panel: 'pnlTouch_CloseBtn', label: '닫기', rect: { x: 664, y: 126, w: 32, h: 32 } },
    ],
    spriteOps: [spr(906, 0, 251, 116)],
  };
  assert.ok(paintRoP5NativeModal(modal.ctx, modalFrame, PLAN, null) > 0);
  assert.ok(
    modal.fills.some((f) => f.style === 'rgba(11, 17, 29, 0.86)' && f.x === 268 && f.y === 137
      && f.w === 423 && f.h === 365),
    'fallback SET_906 card rect painted',
  );
  assert.ok(
    modal.fills.some((f) => f.style === 'rgba(22, 34, 54, 0.9)' && f.x === 403 && f.y === 395),
    'fallback centred button plate painted',
  );
  assert.ok(modal.texts.some((t) => t.text === '예'), 'fallback yes label');
  const closeLabel = modal.texts.find((t) => t.text === '닫기');
  assert.ok(closeLabel, 'fallback close label painted when no native close X');
  assert.deepEqual([closeLabel.x, closeLabel.y], [658.5, 160], 'close label centred in the close rect');

  const form8 = recordingCtx();
  const form8Frame = {
    screen: 'popup', formId: 8, modalTitle: '알림', body: '계속하려면 터치하세요.',
    card: { ...MODAL_CARD },
    buttons: [
      { panel: 'LeftButton', label: '예', rect: { x: 190, y: 408, w: 262, h: 75 } },
      { panel: 'RightButton', label: '아니오', rect: { x: 530, y: 408, w: 262, h: 75 } },
    ],
    spriteOps: [],
  };
  assert.ok(paintRoP5NativeModal(form8.ctx, form8Frame, PLAN, null) > 0);
  assert.ok(
    form8.fills.some((f) => f.style === 'rgba(11, 17, 29, 0.86)' && f.x === -159 && f.y === 152
      && f.w === 1280 && f.h === 276),
    'fallback SET_27 band painted',
  );
  assert.ok(
    form8.fills.some((f) => f.style === 'rgba(22, 34, 54, 0.9)' && f.x === 190 && f.y === 408),
    'fallback left button plate painted',
  );
  assert.ok(form8.texts.some((t) => t.text === '계속하려면 터치하세요.'), 'fallback Form 8 body');
  assert.ok(form8.texts.some((t) => t.text === '예'), 'fallback Form 8 yes label');

  const info = recordingCtx();
  const infoFrame = {
    screen: 'popupItem', formId: 28, title: '아이템 획득',
    info: { title: '쇠지렛대', text: '단단한 금속 막대입니다.' },
    spriteOps: [spr(85, 3, 0, 145)],
  };
  assert.ok(paintRoP5NativeInfoPopup(info.ctx, infoFrame, PLAN, null) > 0);
  assert.ok(
    info.fills.some((f) => f.style === 'rgba(11, 17, 29, 0.86)' && f.x === 72 && f.y === 64
      && f.w === 816 && f.h === 512),
    'fallback info card painted',
  );
  assert.ok(!info.fills.some((f) => String(f.style).includes('255, 166, 60')),
    'no synthetic acquire banner strip');
  assert.ok(!info.texts.some((t) => t.text === '아이템을 획득했습니다.'),
    'no synthetic acquire banner text');
  assert.ok(info.texts.some((t) => t.text === '쇠지렛대'), 'fallback title text');
  assert.ok(info.texts.some((t) => t.text === '단단한 금속 막대입니다.'), 'fallback description text');
});

test('wave2-popups: planRoP5ChoiceChromeOps emits SET_32 rest/pressed at the anchored x', () => {
  const rows = [
    { touch: { x: 0, y: 160, w: 1350, h: 80 }, text: { x: 100, y: 168, w: 1140, h: 64 } },
    { text: { x: 100, y: 260, w: 1140, h: 64 } },
    {},
  ];
  const ops = planRoP5ChoiceChromeOps(960, rows);
  // Three SET_32 row plates plus the always-appended SET_564 BackLog chrome.
  assert.equal(ops.length, 4, '3 SET_32 rows + SET_564 backlog chrome');
  const chrome = ops.slice(0, 3);
  for (const op of chrome) {
    assert.equal(op.kind, 'sprite');
    assert.equal(op.stage, 'uiOverlay');
    assert.equal(op.sprite.setNo, 32);
    assert.equal(op.sprite.cutIdx, 0);
    assert.equal(op.x, -159, 'x = round((960-1350)/2)+36 on 960');
    assert.equal(op.role, 'choice-chrome');
  }
  assert.deepEqual(chrome.map((op) => op.sprite.dataIdx), [0, 0, 0], 'rest data 0');
  assert.deepEqual(chrome.map((op) => op.y), [151, 251, 151], 'y = touch/text y - 9, default 160 - 9');
  assert.deepEqual(ops[3], {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-backlog',
    x: 0,
    y: 0,
    sprite: { setNo: 564, dataIdx: 0, cutIdx: 0 },
  }, 'backlog chrome at the top-left origin');

  const pressed = planRoP5ChoiceChromeOps(960, rows, 1);
  assert.deepEqual(pressed.slice(0, 3).map((op) => op.sprite.dataIdx), [0, 1, 0], 'pressed row is data 1');
  assert.equal(pressed[3].sprite.dataIdx, 0, 'backlog stays at rest data 0');

  const backlogPressed = planRoP5ChoiceChromeOps(960, rows, -1, { backlogPressed: true });
  assert.equal(backlogPressed[3].sprite.dataIdx, 3, 'pressed backlog chrome is SET_564:3');

  const intuition = planRoP5ChoiceChromeOps(960, rows, -1, { intuition: true });
  assert.equal(intuition.length, 5, 'intuition badge appends one SET_918 op');
  assert.deepEqual(intuition[4], {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-intuition',
    x: 820,
    y: 0,
    sprite: { setNo: 918, dataIdx: 0, cutIdx: 0 },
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
