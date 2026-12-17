// Wave 2 Job 4 (`w2-gamemenu-options-paint`): native Form 4 (`1_3.bin`
// GameMenu), Form 13 (`1_12.bin` SystemMenu), and Form 14 (`1_13.bin`
// Options) art painters — hydrated native sprites, native OnDraw texts,
// zero fake top bars and zero wireframe button plates.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP5_FORM4_HYDRATION,
  ROP5_FORM13_HYDRATION,
  ROP5_GAMEMENU_REQUIRED_SETS,
  ROP5_SYSTEMMENU_REQUIRED_SETS,
  paintRoP5GameMenu,
  paintRoP5SystemMenu,
} from '../../../src/packs/rop5/render/gamemenu-paint.js';
import {
  ROP5_FORM14_HYDRATION,
  ROP5_OPTIONS_REQUIRED_SETS,
  rop5OptionsActiveRegs,
  paintRoP5Options,
} from '../../../src/packs/rop5/render/options-paint.js';
import { roP5HudFormOps, roP5HudLayout } from '../../../src/packs/rop5/ui/hud.js';

const PLAN = Object.freeze({ viewW: 960, viewH: 640 });

function recordingCtx() {
  const fills = [];
  const strokes = [];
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
      texts.push({ text: String(text), x, y, style: this.fillStyle, font: this.font });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, fills, strokes, texts, draws };
}

/** Fake scene assets: records every (setNo, dataIdx) the scene painter resolves. */
function recordingAssets(seen) {
  return {
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      const datas = Array.from({ length: 512 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }));
      const proxied = new Proxy(datas, {
        get(target, prop, receiver) {
          if (typeof prop === 'string' && /^\d+$/.test(prop)) {
            seen.push({ type: 'data', setNo, dataIdx: Number(prop) });
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      return {
        frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
        links: [{ flags: 0 }],
        spriteDatas: proxied,
        datas: proxied,
      };
    },
    spriteImage: (setNo, idx) => ({ setNo, idx }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    measure: () => 8,
  };
}

function seenData(seen, setNo) {
  return seen.filter((entry) => entry.type === 'data' && entry.setNo === setNo).map((entry) => entry.dataIdx);
}

const spr = (setNo, dataIdx, x = 0, y = 0, panel = null) => ({
  kind: 'sprite',
  stage: 'uiForm',
  x,
  y,
  ...(panel ? { panel, role: 'form-card' } : {}),
  sprite: { setNo, dataIdx, cutIdx: 0 },
});

function assertNoWireframes(fills) {
  for (const fill of fills) {
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
    assert.notEqual(fill.style, '#162236');
  }
}

function hydrationPairs(hydration) {
  return hydration.sprites.map((sprite) => `${sprite.set}:${sprite.data}`);
}

test('wave2-gamemenu: FORM4 hydration covers SET_4 + SET_10 panels + SET_263 cancel', () => {
  const pairs = hydrationPairs(ROP5_FORM4_HYDRATION);
  for (const pair of ['4:0', '4:3', '4:7', '4:11', '4:15', '4:19', '4:22', '4:25', '4:28', '263:0', '10:0', '10:3', '10:12', '10:9']) {
    assert.ok(pairs.includes(pair), `missing ${pair}`);
  }
  // Native Z-order: labels (19/22/25/28) BEFORE circles (3/7/11/15),
  // then 263 + badge, then the SET_10 panels.
  const at = (pair) => pairs.indexOf(pair);
  assert.ok(at('4:0') < at('4:19') && at('4:19') < at('4:3'), '4:0, labels before circles');
  assert.ok(at('4:28') < at('4:3') && at('4:15') < at('263:0'), 'labels, circles, then cancel');
  assert.ok(at('263:0') < at('30:0') && at('30:2') < at('10:0'), 'badge after cancel, before panels');
  assert.ok(at('10:0') < at('10:3') && at('10:12') < at('10:9'), 'panel order 10:0,10:3,10:12,10:9');
  const cancel = ROP5_FORM4_HYDRATION.sprites.find((sprite) => sprite.set === 263 && sprite.data === 0);
  assert.equal(cancel.role, 'form-cancel');
  assert.equal(cancel.panel, 'CancelBut');
  const mainGoal = ROP5_FORM4_HYDRATION.sprites.find((sprite) => sprite.set === 10 && sprite.data === 0);
  assert.equal(mainGoal.role, 'form-panel');
  assert.equal(mainGoal.panel, 'MainGoalText');
  const location = ROP5_FORM4_HYDRATION.sprites.find((sprite) => sprite.set === 10 && sprite.data === 12);
  assert.equal(location.panel, 'LocationText');
  assert.deepEqual([...ROP5_FORM4_HYDRATION.hideSets], [30]);
  assert.deepEqual([...ROP5_GAMEMENU_REQUIRED_SETS], [4, 10, 263, 30]);
  assert.ok(Object.isFrozen(ROP5_FORM4_HYDRATION));
  assert.ok(Object.isFrozen(ROP5_GAMEMENU_REQUIRED_SETS));
});

test('wave2-gamemenu: paintRoP5GameMenu paints SET_4/SET_10/SET_263, pressed swap, goal/location texts', () => {
  const seen = [];
  const { ctx, fills, texts } = recordingCtx();
  const frame = {
    screen: 'gameMenu',
    formId: 4,
    pressedPanel: 'SaveBut',
    unreadCount: 3,
    gameMenuMeta: {
      mainGoal: '탑형 남자를 찾아라',
      subGoals: ['단서 찾기', { text: '증거 수집', cleared: true }, '심문하기', '추가 목표', '다섯번째 목표'],
      location: '회색도시 — 사건 현장',
    },
    buttons: [{ panel: 'CollBut', rect: { x: 652, y: 162, w: 189, h: 118 } }],
    spriteOps: [
      spr(4, 0, 513, -49),
      spr(4, 3, 514, -39, 'SaveBut'),
      spr(4, 7, 518, -40, 'StoryBut'),
      spr(4, 11, 514, -44, 'CollBut'),
      spr(4, 15, 516, -44, 'SystemBut'),
      spr(263, 0, 851, 0, 'CancelBut'),
      spr(10, 0, 0, 0),
      spr(10, 3, 0, 30),
      spr(10, 12, -159, 451),
      spr(10, 9, 0, 540),
    ],
  };
  const painted = paintRoP5GameMenu(ctx, frame, PLAN, recordingAssets(seen));
  assert.ok(painted > 0, 'sprites + texts painted');
  assert.ok(seenData(seen, 4).includes(5), 'SaveBut pressed variant 4:5');
  assert.ok(!seenData(seen, 4).includes(3), 'SaveBut rest 4:3 swapped out');
  for (const data of [7, 11, 15]) assert.ok(seenData(seen, 4).includes(data), `4:${data} painted`);
  assert.ok(seenData(seen, 263).includes(0), '263:0 cancel painted');
  for (const data of [0, 3, 12, 9]) assert.ok(seenData(seen, 10).includes(data), `10:${data} painted`);
  const paintedTexts = texts.map((entry) => entry.text);
  assert.ok(paintedTexts.includes('탑형 남자를 찾아라'), 'main goal text');
  assert.ok(paintedTexts.includes('단서 찾기'));
  assert.ok(paintedTexts.includes('증거 수집'));
  assert.ok(paintedTexts.includes('심문하기'));
  assert.ok(paintedTexts.includes('추가 목표'));
  assert.ok(!paintedTexts.includes('다섯번째 목표'), 'sub-goals capped at 4');
  assert.ok(paintedTexts.includes('회색도시 — 사건 현장'), 'location text');
  // Headless mock has no IMG 32:1 strip, so the badge falls back to slot1 text.
  assert.ok(paintedTexts.includes('3'), 'unread badge digits (headless text fallback)');
  assert.deepEqual(
    fills.find((fill) => fill.style === '#353c23'),
    { x: 0, y: 0, w: 960, h: 640, style: '#353c23', alpha: 204 / 255 },
    'native #353c23 scrim at alpha 204 (FillFullAlphaRect 80%)',
  );
  assert.ok(!paintedTexts.includes('게임 메뉴'), 'no fake top bar title');
  assert.equal(texts.find((entry) => entry.text === '증거 수집').style, '#8c96a0', 'cleared sub-goal colour');
  assert.equal(texts.find((entry) => entry.text === '단서 찾기').style, '#ffffff', 'active sub-goal colour');
  assert.equal(texts.find((entry) => entry.text === '탑형 남자를 찾아라').style, '#ffffff', 'main-goal colour');
  assert.equal(texts.find((entry) => entry.text === '회색도시 — 사건 현장').style, '#ffffff', 'location colour');
  assertNoWireframes(fills);

  // CancelBut press swaps the SET_263 rest face to its pressed variant.
  const seen2 = [];
  const second = recordingCtx();
  paintRoP5GameMenu(second.ctx, { ...frame, pressedPanel: 'CancelBut' }, PLAN, recordingAssets(seen2));
  assert.ok(seenData(seen2, 263).includes(2), 'CancelBut pressed variant 263:2');
  assert.ok(!seenData(seen2, 263).includes(0), '263:0 swapped out when pressed');
  assertNoWireframes(second.fills);
});

test('wave3-gamemenu: IMG 32:1 crops 11x16 digits inside SET_30 badge, no full strip or duplicate text', () => {
  const strip = { tag: 'strip32' };
  const liveAssets = (seen) => {
    const assets = recordingAssets(seen);
    assets.imageAt = (setNo, imgNo) => (setNo === 32 && imgNo === 1 ? { drawable: strip, w: 110, h: 16 } : null);
    return assets;
  };
  const frame = {
    screen: 'gameMenu',
    formId: 4,
    pressedPanel: null,
    unreadCount: 3,
    gameMenuMeta: { mainGoal: '목표', subGoals: [], location: '현장' },
    buttons: [{ panel: 'CollBut', rect: { x: 652, y: 162, w: 189, h: 118 } }],
    spriteOps: [spr(4, 0, 513, -49), spr(4, 11, 514, -44, 'CollBut')],
  };

  const seen = [];
  const live = recordingCtx();
  paintRoP5GameMenu(live.ctx, frame, PLAN, liveAssets(seen));
  const digitDraws = live.draws.filter((args) => args[0] === strip);
  assert.deepEqual(
    digitDraws,
    [[strip, 33, 0, 11, 16, 813, 162, 11, 16]],
    'digit 3 cropped at sx=33, centred in the 801,153 35x34 badge',
  );
  assert.ok(!live.texts.some((entry) => entry.text === '3'), 'no duplicate slot1 badge text when bitmap digits paint');
  assert.ok(!digitDraws.some((args) => args.length === 4 && args[3] === 110), 'never the uncropped 110x16 strip');
  assert.ok(seenData(seen, 30).includes(1), 'SET_30 1-digit badge variant painted');

  const seen12 = [];
  const twelve = recordingCtx();
  paintRoP5GameMenu(twelve.ctx, { ...frame, unreadCount: 12 }, PLAN, liveAssets(seen12));
  assert.deepEqual(
    twelve.draws.filter((args) => args[0] === strip),
    [
      [strip, 11, 0, 11, 16, 808, 162, 11, 16],
      [strip, 22, 0, 11, 16, 819, 162, 11, 16],
    ],
    'digits 1,2 cropped and centred in the 796,153 46x34 badge',
  );
  assert.ok(seenData(seen12, 30).includes(0), 'SET_30 2-digit badge variant painted');

  const zeroAlpha = recordingCtx();
  paintRoP5GameMenu(zeroAlpha.ctx, { ...frame, scrimAlpha: 0 }, PLAN, liveAssets([]));
  assert.equal(
    zeroAlpha.fills.find((fill) => fill.style === '#353c23')?.alpha,
    0,
    'explicit scrimAlpha 0 paints the scrim at alpha 0 (native probe trace)',
  );

  const headless = recordingCtx();
  paintRoP5GameMenu(headless.ctx, frame, PLAN, null);
  assert.ok(!headless.fills.some((fill) => fill.style === '#353c23'), 'no scrim without live assets');
  assert.ok(headless.texts.some((entry) => entry.text === '3'), 'headless fallback keeps the badge count as text');
  assert.ok(!headless.draws.some((args) => args[0] === strip), 'headless paints no digit strip');
});

test('wave2-systemmenu: FORM13 hydration and paintRoP5SystemMenu (SET_18/21/263, pressed swap)', () => {
  const pairs = hydrationPairs(ROP5_FORM13_HYDRATION);
  for (const pair of ['21:23', '17:23', '21:0', '21:3', '18:0', '18:3', '18:16', '18:20', '18:23', '18:26', '18:30', '18:33', '18:36', '18:40', '18:43', '263:0']) {
    assert.ok(pairs.includes(pair), `missing ${pair}`);
  }
  const cancel = ROP5_FORM13_HYDRATION.sprites.find((sprite) => sprite.set === 263);
  assert.equal(cancel.panel, 'CancelBtn');
  assert.equal(cancel.role, 'form-cancel');
  assert.deepEqual([...ROP5_FORM13_HYDRATION.hideSets], []);
  assert.deepEqual([...ROP5_SYSTEMMENU_REQUIRED_SETS], [17, 18, 21, 263]);

  const seen = [];
  const { ctx, fills, strokes, texts } = recordingCtx();
  const frame = {
    screen: 'menu',
    formId: 13,
    pressedPanel: 'HelpBtn',
    buttons: [{ panel: 'HelpBtn', rect: { x: 423, y: 264, w: 140, h: 140 } }],
    spriteOps: [
      spr(21, 23, -159, -79),
      spr(17, 23, -159, -79),
      spr(21, 0, 0, 0),
      spr(21, 3, 349, 548),
      spr(18, 0, 0, 0),
      spr(18, 3, -17, 3),
      spr(18, 16, 223, 264, 'OptionBtn'),
      spr(18, 26, 423, 264, 'HelpBtn'),
      spr(18, 36, 623, 264, 'MainMenuBtn'),
      spr(263, 0, 851, 0, 'CancelBtn'),
    ],
  };
  const painted = paintRoP5SystemMenu(ctx, frame, PLAN, recordingAssets(seen));
  assert.ok(painted > 0);
  assert.ok(seenData(seen, 18).includes(28), 'HelpBtn pressed variant 18:28');
  assert.ok(!seenData(seen, 18).includes(26), 'HelpBtn rest 18:26 swapped out');
  assert.ok(seenData(seen, 18).includes(16), '18:16 OptionBtn rest painted');
  assert.ok(seenData(seen, 18).includes(36), '18:36 MainMenuBtn rest painted');
  for (const data of [23, 0, 3]) assert.ok(seenData(seen, 21).includes(data), `21:${data} painted`);
  assert.ok(seenData(seen, 17).includes(23), '17:23 painted');
  assert.ok(seenData(seen, 263).includes(0), '263:0 cancel painted');
  assert.ok(!texts.some((entry) => entry.text === '시스템 메뉴'), 'no fake header bar');
  assert.equal(strokes.length, 0, 'native sprite swap owns press; no synthetic strokeRect border');
  assertNoWireframes(fills);
});

test('wave2-options: rop5OptionsActiveRegs gameplay vs sound and pressed swaps', () => {
  const gameplay = rop5OptionsActiveRegs('gameplay');
  const sound = rop5OptionsActiveRegs('sound');
  for (const reg of [4, 7, 109, 112, 115, 118, 121, 125]) {
    assert.ok(gameplay.has(reg), `gameplay chrome ${reg}`);
    assert.ok(sound.has(reg), `sound chrome ${reg}`);
  }
  for (const reg of [133, 136, 13, 17, 21, 27, 31, 35, 41, 44, 49, 53]) {
    assert.ok(gameplay.has(reg), `gameplay reg ${reg}`);
    assert.ok(!sound.has(reg), `sound excludes gameplay reg ${reg}`);
  }
  for (const reg of [129, 140, 64, 68, 72, 78, 82, 86, 92, 96, 100, 106]) {
    assert.ok(sound.has(reg), `sound reg ${reg}`);
    assert.ok(!gameplay.has(reg), `gameplay excludes sound reg ${reg}`);
  }
  assert.deepEqual([...rop5OptionsActiveRegs()].sort((a, b) => a - b), [...gameplay].sort((a, b) => a - b));

  const cancelPressed = rop5OptionsActiveRegs('gameplay', 'CancelBtn');
  assert.ok(cancelPressed.has(122) && !cancelPressed.has(121), 'CancelBtn 121->122 (263:1)');
  const defaultPressed = rop5OptionsActiveRegs('sound', 'DefaultBtn');
  assert.ok(defaultPressed.has(126) && !defaultPressed.has(125), 'DefaultBtn 125->126 (28:20)');
  const stepPressed = rop5OptionsActiveRegs('gameplay', 'GamePlay_Line1_LBtn');
  assert.ok(stepPressed.has(14) && !stepPressed.has(13), 'L step 13->14 (28:1)');
  const rightPressed = rop5OptionsActiveRegs('sound', 'Sound_Line3_RBtn');
  assert.ok(rightPressed.has(101) && !rightPressed.has(100), 'R step 100->101 (28:5)');
  const accountPressed = rop5OptionsActiveRegs('gameplay', 'Touch_CustomerCenterBtn');
  assert.ok(accountPressed.has(55) && !accountPressed.has(53), 'account 53->55 (28:59)');
});

test('wave2-options: FORM14 hydration covers chrome + tabs + rows and required sets', () => {
  const pairs = hydrationPairs(ROP5_FORM14_HYDRATION);
  for (const pair of ['21:23', '17:23', '17:15', '21:0', '21:3', '28:23', '28:26', '263:0', '28:19', '28:29', '28:33', '28:36', '28:40', '28:0', '28:8', '28:4']) {
    assert.ok(pairs.includes(pair), `missing ${pair}`);
  }
  for (const pair of ['470:0', '28:30', '28:34', '28:37', '28:41']) {
    assert.ok(!pairs.includes(pair), `native rest hydration has no ghost ${pair}`);
  }
  assert.deepEqual([...ROP5_OPTIONS_REQUIRED_SETS], [21, 17, 28, 263]);
  assert.ok(Object.isFrozen(ROP5_OPTIONS_REQUIRED_SETS));
});

test('wave2-options: paintRoP5Options supplements coarse ops (gameplay labels/values, no wireframes)', () => {
  const seen = [];
  const { ctx, fills, texts } = recordingCtx();
  const frame = {
    screen: 'options',
    formId: 14,
    pressedPanel: null,
    spriteOps: [spr(470, 0, -159, -79), spr(21, 23, -159, -79), spr(17, 23, -159, -79)],
    optionRows: [
      { tab: 'gameplay', title: '텍스트 속도', value: '5' },
      { tab: 'gameplay', title: '진동', value: 'OFF' },
      { tab: 'gameplay', title: '게임 알림', value: 'OFF' },
    ],
    buttons: [{ panel: 'DefaultBtn', rect: { x: 784, y: 571, w: 213, h: 75 } }],
  };
  const painted = paintRoP5Options(ctx, frame, PLAN, recordingAssets(seen));
  assert.ok(painted > 0);
  assert.ok(!seenData(seen, 470).includes(0), '470:0 is not native Options rest background');
  assert.ok(seenData(seen, 21).includes(23), '21:23 native background painted');
  assert.ok(seenData(seen, 263).includes(0), '263:0 CancelBtn supplemented');
  for (const data of [33, 36, 0, 8, 4, 19]) assert.ok(seenData(seen, 28).includes(data), `28:${data} painted`);
  assert.ok(!seenData(seen, 28).includes(29) && !seenData(seen, 28).includes(40), 'sound-active tab sprites not on gameplay page');
  for (const data of [30, 34, 37, 41]) assert.ok(!seenData(seen, 28).includes(data), `ghost tab-transition 28:${data} not leaked`);
  const paintedTexts = texts.map((entry) => entry.text);
  for (const text of ['텍스트 속도', '진동', '게임 알림', '5', 'OFF']) {
    assert.ok(paintedTexts.includes(text), `painted text ${text}`);
  }
  for (const text of ['푸시 알림', '켜짐', '꺼짐']) {
    assert.ok(!paintedTexts.includes(text), `legacy toggle text ${text} not painted`);
  }
  for (const text of ['게임 플레이', '사운드', '기본값']) {
    assert.ok(!paintedTexts.includes(text), `baked sprite label ${text} not repainted`);
  }
  assert.ok(!paintedTexts.includes('환경 설정'), 'no fake header bar');
  assertNoWireframes(fills);
});

test('wave2-options: paintRoP5Options filters form-tree ops to the sound tab and swaps pressed cancel', () => {
  const seen = [];
  const { ctx, fills, texts } = recordingCtx();
  const frame = {
    screen: 'options',
    formId: 14,
    pressedPanel: 'CancelBtn',
    spriteOps: [
      spr(470, 0, -159, -79),
      spr(28, 29, 0, 430, 'GamePlayBtnA'),
      spr(28, 40, 0, 525, 'SoundBtnA'),
      spr(28, 33, 0, 430, 'GamePlayBtnA'),
      spr(28, 36, 0, 525, 'SoundBtnA'),
      spr(28, 0, 448, 198, 'GamePlay_Line1_LBtn'),
      spr(28, 0, 448, 233, 'Sound_Line1_LBtn'),
      spr(263, 0, 851, 0, 'CancelBtn'),
    ],
    optionRows: [
      { tab: 'sound', title: '배경음', value: '40%' },
      { tab: 'sound', title: '효과음', value: '60%' },
      { tab: 'sound', title: '음성', value: '100%' },
    ],
    buttons: [{ panel: 'DefaultBtn', rect: { x: 784, y: 571, w: 213, h: 75 } }],
  };
  const painted = paintRoP5Options(ctx, frame, PLAN, recordingAssets(seen));
  assert.ok(painted > 0);
  assert.ok(seenData(seen, 28).includes(29), 'inactive GamePlay tab 28:29');
  assert.ok(seenData(seen, 28).includes(40), 'active Sound tab 28:40');
  assert.ok(!seenData(seen, 28).includes(33), 'gameplay-active tab filtered out');
  assert.ok(!seenData(seen, 28).includes(36), 'sound-inactive tab filtered out');
  assert.ok(seenData(seen, 263).includes(1), 'CancelBtn pressed variant 263:1');
  assert.ok(!seenData(seen, 263).includes(0), '263:0 swapped out when pressed');
  const paintedTexts = texts.map((entry) => entry.text);
  for (const text of ['배경음', '효과음', '음성', '40%', '60%', '100%']) {
    assert.ok(paintedTexts.includes(text), `painted text ${text}`);
  }
  for (const text of ['게임 플레이', '사운드', '기본값']) {
    assert.ok(!paintedTexts.includes(text), `baked sprite label ${text} not repainted`);
  }
  assertNoWireframes(fills);
});

test('wave2-options: live sprites suppress baked tab/default labels, headless keeps them', () => {
  const frame = {
    screen: 'options',
    formId: 14,
    pressedPanel: null,
    spriteOps: [spr(470, 0, -159, -79)],
    optionRows: [
      { tab: 'gameplay', title: '진동', value: 'OFF' },
      { tab: 'gameplay', title: '게임 알림', value: 'OFF' },
    ],
    buttons: [{ panel: 'DefaultBtn', rect: { x: 784, y: 571, w: 213, h: 75 } }],
  };
  const liveSeen = [];
  const live = recordingCtx();
  paintRoP5Options(live.ctx, frame, PLAN, recordingAssets(liveSeen));
  const liveTexts = live.texts.map((entry) => entry.text);
  for (const text of ['게임 플레이', '사운드', '기본값']) {
    assert.ok(!liveTexts.includes(text), `live sprites own baked label ${text}`);
  }
  for (const text of ['진동', '게임 알림', 'OFF']) {
    assert.ok(liveTexts.includes(text), `live row text ${text} still painted`);
  }
  for (const text of ['푸시 알림', '켜짐', '꺼짐']) {
    assert.ok(!liveTexts.includes(text), `legacy toggle text ${text} not painted`);
  }
  assert.ok(!seenData(liveSeen, 470).includes(0), '470:0 frame op dropped from native rest paint');

  const headless = recordingCtx();
  paintRoP5Options(headless.ctx, frame, PLAN, null);
  const headlessTexts = headless.texts.map((entry) => entry.text);
  for (const text of ['게임 플레이', '사운드', '기본값', '진동', '게임 알림', 'OFF']) {
    assert.ok(headlessTexts.includes(text), `headless fallback text ${text}`);
  }
});

test('wave3-options: default gameplay rows are 게임 알림/OFF and rest hydration leaks no ghost transitions', () => {
  const seen = [];
  const { ctx, texts } = recordingCtx();
  const frame = {
    screen: 'options',
    formId: 14,
    pressedPanel: null,
    spriteOps: [
      spr(28, 30, 0, 430, 'GamePlayBtnA'),
      spr(28, 34, 0, 430, 'GamePlayBtnA'),
      spr(28, 37, 0, 525, 'SoundBtnA'),
      spr(28, 41, 0, 525, 'SoundBtnA'),
    ],
    optionRows: [],
    buttons: [{ panel: 'DefaultBtn', rect: { x: 784, y: 571, w: 213, h: 75 } }],
  };
  paintRoP5Options(ctx, frame, PLAN, recordingAssets(seen));
  const paintedTexts = texts.map((entry) => entry.text);
  for (const text of ['진동', '게임 알림', 'OFF']) {
    assert.ok(paintedTexts.includes(text), `default painted text ${text}`);
  }
  for (const text of ['푸시 알림', '켜짐', '꺼짐']) {
    assert.ok(!paintedTexts.includes(text), `legacy default text ${text} not painted`);
  }
  for (const data of [30, 34, 37, 41]) {
    assert.ok(!seenData(seen, 28).includes(data), `rest ghost transition 28:${data} not painted`);
  }
  assert.ok(seenData(seen, 28).includes(33), 'gameplay-active tab 28:33 supplemented');
  assert.ok(seenData(seen, 28).includes(36), 'sound-inactive tab 28:36 supplemented');

  // An explicitly live tab-transition op is the only unmatched transition allowed through.
  const liveSeen = [];
  const live = recordingCtx();
  const liveFrame = {
    ...frame,
    spriteOps: [{ ...spr(28, 30, 0, 430, 'GamePlayBtnA'), role: 'tab-transition', sprite: { setNo: 28, dataIdx: 30, cutIdx: 2 } }],
  };
  paintRoP5Options(live.ctx, liveFrame, PLAN, recordingAssets(liveSeen));
  assert.ok(seenData(liveSeen, 28).includes(30), 'live tab-transition 28:30 paints');
});

test('wave3-hud: Form 1 bottom buttons at native coordinates, pass panel hidden, badge digits are 11x16', () => {
  const surface = { width: 960, height: 640 };
  const ops = roP5HudFormOps({
    surface,
    passVisible: false,
    backVisible: true,
    observeVisible: true,
    talkVisible: true,
    unreadCount: 3,
  });
  const byRole = (role) => ops.find((op) => op.role === role);
  assert.deepEqual([byRole('hud-menubut').x, byRole('hud-menubut').y], [851, 0], 'menuBut 231:0 at (851,0)');
  assert.deepEqual(byRole('hud-menubut').sprite, { setNo: 231, dataIdx: 0, cutIdx: 0 });
  assert.deepEqual([byRole('hud-back').x, byRole('hud-back').y], [264, 585], 'backBtn 6:0 at (264,585)');
  assert.deepEqual(byRole('hud-back').sprite, { setNo: 6, dataIdx: 0, cutIdx: 0 });
  // Ops sit at the anchored containers; the 919/8 sprite frame parts
  // carry (+50,+46)/(+101,+106) internally, so the painted art lands
  // at (-1,555) / (850,547) with no double offset here.
  assert.deepEqual([byRole('hud-observe').x, byRole('hud-observe').y], [-51, 509], 'observeBtn 919:0 container at (-51,509), art renders at (-1,555)');
  assert.deepEqual(byRole('hud-observe').sprite, { setNo: 919, dataIdx: 0, cutIdx: 0 });
  assert.deepEqual([byRole('hud-talk').x, byRole('hud-talk').y], [749, 441], 'talkBtn 8:0 container at (749,441), art renders at (850,547)');
  assert.deepEqual(byRole('hud-talk').sprite, { setNo: 8, dataIdx: 0, cutIdx: 0 });
  assert.equal(byRole('hud-pass'), undefined, 'passPanel 3:0 hidden when passVisible is false');
  assert.equal(byRole('hud-item'), undefined, 'no item slot in the native rest state');

  const digits = byRole('hud-unread-count');
  assert.equal(digits.setNo, 32, 'unread digits from IMG 32:1');
  assert.equal(digits.imgNo, 1);
  assert.deepEqual([digits.width, digits.height], [11, 16], 'single 11x16 digit cell, never the 110x16 strip');
  assert.deepEqual(digits.box, { x: 930, y: 9, w: 11, h: 16 });
  assert.equal(digits.count, 3);

  const layout = roP5HudLayout(null, surface);
  assert.deepEqual(layout.backBtn, { x: 264, y: 585, w: 113, h: 55 });
  assert.deepEqual(layout.observeBtn, { x: -51, y: 509, w: 84, h: 85 });
  assert.deepEqual(layout.talkBtn, { x: 749, y: 441, w: 99, h: 85 });
  assert.deepEqual(layout.menuArt, { x: 851, y: 0, w: 109, h: 110 });
});
