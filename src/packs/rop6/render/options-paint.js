// RoP6 (grey-city 2) Option paint (gap G7): draw ops for form 22.
//
// Op shapes + the raster executor are shared with the sibling surface lane
// (talkextras-paint.js): `text` ops carry the resolved string + style (the
// host canvas draws them through the shipped font); `marker` ops fill the
// device's own placement boxes so layout is proven numerically; `sprite-state`
// ops carry visibility + the ChangeState word per __ShowCommonUI @0x17b020
// (cflUiSpriteGroup::ChangeState @0x1bc430; every leg in the four callers
// passes 0/1, so state = visible ? 1 : 0). [P1-21] every `text` op also
// carries its cell's finite clip width `w` (the cell rect's `w`), so the
// host never clips/wraps against `w: 0`.
//
// NATIVE GROUND (main binary, THUMB):
// - Tab text (OnDraw_TabBtnText @0x17ab60): struct title (struct+0x1c @0x17abc0),
//   size 18 ([sp]=0x12 @0x17abbc), active tab white (mov.w r2,#-1 @0x17aba2),
//   inactive 0xffbed3d7 (movw/movt @0x17ab8c-94), centered (asr halves
//   @0x17abc2-64) in the m_pnlTabBtnN_TextArea panels.
// - Row titles (OnDraw_GameOption_Title @0x17abdc / Sound @0x17acc9): row+0x14
//   (@0x17ac34/@0x17ad22), size 20 ([sp]=0x14 @0x17ac2e/@0x17ad1c), color
//   0xff818fa1 (movw/movt @0x17ac0c-10/@0x17acfa-fe).
// - Row center labels (CenterText @0x17ac4c / @0x17ad39): [begin+value*4] with
//   the 0 <= value < (end-begin)/4 guard (@0x17ac6c-7a), size 18 (0x12
//   @0x17acac), color 0xff4b5868 (movw/movt @0x17ac8a-92).
// - Account titles (OnDraw_AccountOption_Title @0x17adb5): field idx from
//   [+0x30] (guard <= 3 @0x17adc0-64), rows this+0x4a8+0x2c*i (mla+add
//   @0x17adc8-0x17add0), title at row+0x14 (@0x17ae0c), size 20 (@0x17ae06-08),
//   color 0xff818fa1 (@0x17ade4-88). The CenterText echoes (@0x17ae25: size 17
//   @0x17ae88, colors 0xff4b5868/0xff101c1f @0x17ae52-70) draw RUNTIME input
//   strings — refused, nothing painted. The account notice (@6248) likewise.
// - Network tab paints no sheet text: zero OnDraw_Network* symbols exist; its
//   text-capable panels (m_pnlUserID_TitleArea @3332, m_pnlUserID_TextArea
//   @3448) show runtime strings. Strip-only by record, not by omission.
// - Alpha: all draws pass ldrb [this+0x398] (appear progress) into @0x192b4c;
//   the port renders fully-appeared (100).

import {
  blitRoP6ImageOps,
  countRoP6RasterPx,
  createRoP6Raster,
} from './talk-extras-painter.js';
import {
  ROP6_OPTION_ACCOUNT_TITLES,
  ROP6_OPTION_BUTTONS,
  ROP6_OPTION_GAME_ROWS,
  ROP6_OPTION_SOUND_ROWS,
  ROP6_OPTION_TABS,
  ROP6_OPTION_TAB_TEXT,
} from '../ui/options.js';
import { ROP6_FONT_SLOTS } from './text.js'; // [p6-TXT] RC2-04 device font slots

export { blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster };

/** Tab text style (OnDraw_TabBtnText @0x17ab60). [p6-TXT] RC2-04: slot 1
 *  = 28 px (theater @0x1cc164: SetNOLFontColor(1,..) `movs r1,#1` @0x1cc1a0;
 *  DrawString(w>>1, h>>1, w, 0x12) @0x1cc1bc-ce); 18 was the align 0x12. */
export const ROP6_OPTION_TAB_STYLE = Object.freeze({
  size: ROP6_FONT_SLOTS[1].size, slot: 1, active: 0xffffffff, inactive: 0xffbed3d7, align: 'center',
});

/** Row title style (OnDraw_*_Title @0x17abdc/@0x17acc9). [p6-TXT] slot 0 =
 *  38 px (theater Game title @0x1cc1e0: SetNOLFontColor(0, 0xff818fa1)
 *  @0x1cc20e-20), DrawString(w, h>>1, w, 0x14) = RIGHT-aligned at the panel's
 *  right edge, v-centred (@0x1cc22e-40; Sound title @0x1cc31c-2e); the old
 *  20 was that align byte 0x14 read as a size. */
export const ROP6_OPTION_TITLE_STYLE = Object.freeze({ size: ROP6_FONT_SLOTS[0].size, slot: 0, color: 0xff818fa1, align: 'right' });

/** Row center-label style (CenterText @0x17ac4c/@0x17ad39). [p6-TXT] slot 0
 *  = 38 px (theater @0x1cc250: SetNOLFontColor(0, 0xff4b5868) @0x1cc288-9e;
 *  DrawString(w>>1, h>>1, w, 0x12) @0x1cc2ac-bc). */
export const ROP6_OPTION_CENTER_STYLE = Object.freeze({ size: ROP6_FONT_SLOTS[0].size, slot: 0, color: 0xff4b5868, align: 'center' });

const rectCx = (r) => r.x + (r.w >> 1);
const rectCy = (r) => r.y + (r.h >> 1);

/** [P6-UI-23] Localized captions the native OnDraw leaves to runtime data.
 *  Network copy row + Account value rows need offline placeholders in the
 *  port; these strings carry the same intent without inventing server data. */
export const ROP6_OPTION_EXTRA_LABELS = Object.freeze({
  networkUid: '아이디',
  offlineUid: '오프라인 UID',
  accountPlaceholder: '오프라인 계정',
});

/** [P6-UI-23] Form 22 network text cells. `m_pnlUserID_TitleArea` sits to the
 *  LEFT of the black UID well (`m_sgUserID_BG` at x479); `m_pnlUserID_TextArea`
 *  is the runtime string well inside it (x497..930). Keeping these rects here
 *  pins the caption to the native cells instead of the copy-button edge. */
export const ROP6_OPTION_NETWORK_AREAS = Object.freeze({
  title: Object.freeze({ x: 204, y: 505, w: 249, h: 45 }),
  text: Object.freeze({ x: 497, y: 506, w: 433, h: 45 }),
});

/** [P6-UI-23] In-Game Option panels already carry native form art, so the
 *  host suppresses its debug cell outlines there entirely. Standalone (and
 *  explicit `view.debugMarkers`) keeps them; when they do paint in-game they
 *  use this panel-matching slate instead of stark `#818fa1` / white. */
export const ROP6_OPTION_DEBUG_MARKER_COLOR = 0xff262c34;

export function rop6OptionMarkerColor(color, inGame) {
  return inGame ? ROP6_OPTION_DEBUG_MARKER_COLOR : color;
}

/** Form 22 tab sprite offsets (`NoAct`/`Act` buttons, `SelEffect`, `SelFrameEff`). */
export const ROP6_OPT_TAB_OFFSETS = Object.freeze([
  Object.freeze({ noAct: 312, act: 360, selEff: 476, selFrame: 7072 }),
  Object.freeze({ noAct: 564, act: 612, selEff: 728, selFrame: 7156 }),
  Object.freeze({ noAct: 816, act: 864, selEff: 980, selFrame: 7240 }),
  Object.freeze({ noAct: 1068, act: 1116, selEff: 1232, selFrame: 7324 }),
]);

/** Game & sound row L/R arrow SpriteGroup blob offsets (`1_21.bin`). */
export const ROP6_OPT_ARROW_BLOBS = Object.freeze(new Set([
  1500, 1700, 1816, 2016, 2132, 2332,
  3912, 4112, 4228, 4428, 4544, 4744,
]));

/** Game row-2 (List2) art blobs: centreBg @2216 + L/R arrows @2132/@2332. */
export const ROP6_OPT_FULLVIEW_BLOBS = Object.freeze(new Set([2132, 2216, 2332]));

/** Form 22 per-tab SpriteGroup blob offsets indexed by tab `0..3`. */
export const ROP6_OPT_TAB_SPRITES = Object.freeze([
  Object.freeze([1384, 1500, 1584, 1700, 1816, 1900, 2016, 2132, 2216, 2332]),
  Object.freeze([3796, 3912, 3996, 4112, 4228, 4312, 4428, 4544, 4628, 4744]),
  Object.freeze([3168, 3252, 3400, 3516]),
  Object.freeze([5160, 5276, 5392, 5556, 5672, 5836, 5952, 6116, 6200, 6364]),
]);

/** Form 22 bottom-bar button SpriteGroup blob offsets (`1_21.bin`). */
export const ROP6_OPT_BOTTOM_BLOBS = Object.freeze({
  m_sgDefaultBtn: 6652,
  m_sgDefaultBtn_Center: 6736,
  // m_sgHelpBtn (@6820, set 92 data 22, image 10 is a genuine 1x1): the
  // member at +0x270 is never Show()-touched by __ShowCommonUI (@T
  // 0x1cc624 legs touch +0x268/+0x26c/+0x274 only for this bar); __Appear
  // merely ChangeState(0)s it (@T 0x1cd31c). It therefore rides the
  // game/sound bottom bar between Center and MainMenuBtn in blob order,
  // pixel-invisible at 1x1 scaled 20% but still drawn by the guest.
  m_sgHelpBtn: 6820,
  m_sgMainMenuBtn: 6904,
  m_sgCancelBtn: 6988,
});

function pushOptionTabTextAndMarkerOps(ops, shot, strings, markers, inGame, layout) {
  const tabText = layout?.tabText || ROP6_OPTION_TAB_TEXT;
  for (let i = 0; i < 4; i += 1) {
    // Logged-out frames hide the account tab (button + title), matching the
    // model tap gate (`accountAllowed` in ui/options.js snapshot.loggedIn).
    if (i === 3 && shot.loggedIn === false) continue;
    const area = tabText[i];
    ops.push({
      t: 'text', str: strings.tab[i], cx: rectCx(area), cy: rectCy(area), w: area.w,
      color: i === shot.tab ? ROP6_OPTION_TAB_STYLE.active : ROP6_OPTION_TAB_STYLE.inactive,
      size: ROP6_OPTION_TAB_STYLE.size, slot: ROP6_OPTION_TAB_STYLE.slot, align: 'center', cite: 'OnDraw_TabBtnText @0x17ab60',
      clip: { x: area.x, y: area.y, w: area.w, h: area.h },
    });
    if (!markers) continue;
    ops.push({
      t: 'marker', x: area.x, y: area.y, w: area.w, h: area.h,
      color: rop6OptionMarkerColor(i === shot.tab ? 0xffffffff : 0xffbed3d7, inGame),
      cite: `tab${i}-text-box @${area.blob}`,
    });
  }
  if (!markers) return;
  const activeTab = ROP6_OPTION_TABS[shot.tab];
  ops.push({
    t: 'marker', x: activeTab.rect.x, y: activeTab.rect.y, w: activeTab.rect.w, h: activeTab.rect.h,
    color: rop6OptionMarkerColor(0xff4b5868, inGame), cite: `active-tab-box @${activeTab.blob}`,
  });
}

function pushOptionRowOps(ops, shot, strings, markers, inGame, layout) {
  const rowSet = shot.tab === 0 ? shot.game : shot.tab === 1 ? shot.sound : null;
  const rowGeom = shot.tab === 0 ? (layout?.gameRows || ROP6_OPTION_GAME_ROWS) : shot.tab === 1 ? (layout?.soundRows || ROP6_OPTION_SOUND_ROWS) : null;
  const rowTitles = shot.tab === 0 ? strings.gameTitle : shot.tab === 1 ? strings.soundTitle : null;
  if (!rowSet || !rowGeom) return;
  // List2 gate (OptionMenu::__Appear @0x17bc54: [ServerData+0x2e5]==0
  // hides the row-2 controls): game row 2 paints nothing when off.
  const fullviewOn = shot.fullviewAllowed !== false && shot.serverFullview !== false;
  for (let i = 0; i < 3; i += 1) {
    if (shot.tab === 0 && i === 2 && !fullviewOn) continue;
    const g = rowGeom[i];
    const s = rowSet[i];
    ops.push({
      t: 'text', str: rowTitles[i], cx: g.title.x + g.title.w, cy: rectCy(g.title), w: g.title.w,
      color: ROP6_OPTION_TITLE_STYLE.color, size: ROP6_OPTION_TITLE_STYLE.size, slot: ROP6_OPTION_TITLE_STYLE.slot,
      align: ROP6_OPTION_TITLE_STYLE.align, cite: 'OnDraw_*_Title @0x17abdc/@0x17acc9',
      clip: { x: g.title.x, y: g.title.y, w: g.title.w, h: g.title.h },
    });
    if (s.label !== null && s.label !== undefined) {
      ops.push({
        t: 'text', str: s.label, cx: rectCx(g.center), cy: rectCy(g.center), w: g.center.w,
        color: ROP6_OPTION_CENTER_STYLE.color, size: ROP6_OPTION_CENTER_STYLE.size, slot: ROP6_OPTION_CENTER_STYLE.slot,
        align: 'center', cite: 'CenterText @0x17ac4c/@0x17ad39',
        clip: { x: g.center.x, y: g.center.y, w: g.center.w, h: g.center.h },
      });
    }
    if (markers) {
      ops.push({
        t: 'marker', x: g.center.x, y: g.center.y, w: g.center.w, h: g.center.h,
        color: rop6OptionMarkerColor(0xff4b5868, inGame), cite: `row${i}-center-box @${g.blobs.center}`,
      });
    }
  }
}

function pushOptionNetworkOps(ops, strings) {
  const A = ROP6_OPTION_NETWORK_AREAS;
  ops.push({
    t: 'text', str: strings.networkUid ?? ROP6_OPTION_EXTRA_LABELS.networkUid,
    cx: A.title.x + 8, cy: rectCy(A.title), w: A.title.w, color: ROP6_OPTION_TITLE_STYLE.color,
    size: ROP6_OPTION_TITLE_STYLE.size, slot: ROP6_OPTION_TITLE_STYLE.slot,
    align: 'left', cite: 'm_pnlUserID_TitleArea left caption (beside the black UID well)',
  });
  ops.push({
    t: 'text', str: strings.offlineUid ?? ROP6_OPTION_EXTRA_LABELS.offlineUid,
    cx: rectCx(A.text), cy: rectCy(A.text), w: A.text.w, color: ROP6_OPTION_CENTER_STYLE.color,
    size: ROP6_OPTION_CENTER_STYLE.size, slot: ROP6_OPTION_CENTER_STYLE.slot,
    align: 'center', cite: 'm_pnlUserID_TextArea offline UID placeholder',
  });
}

function pushOptionAccountOps(ops, strings, markers, inGame, layout) {
  const titles = layout?.accountTitles || ROP6_OPTION_ACCOUNT_TITLES;
  for (let i = 0; i < 4; i += 1) {
    const box = titles[i];
    ops.push({
      t: 'text', str: strings.accountTitle[i], cx: box.x + box.w, cy: rectCy(box), w: box.w,
      color: ROP6_OPTION_TITLE_STYLE.color, size: ROP6_OPTION_TITLE_STYLE.size, slot: ROP6_OPTION_TITLE_STYLE.slot,
      align: ROP6_OPTION_TITLE_STYLE.align, cite: 'OnDraw_AccountOption_Title @0x17adb5',
    });
    ops.push({
      t: 'text', str: strings.accountPlaceholder ?? ROP6_OPTION_EXTRA_LABELS.accountPlaceholder,
      cx: box.x + box.w + 28, cy: rectCy(box), w: box.w, color: 0xffeceff4,
      size: ROP6_OPTION_CENTER_STYLE.size, slot: ROP6_OPTION_CENTER_STYLE.slot,
      align: 'left', cite: 'offline account placeholder (runtime input echo refused)',
    });
    if (markers) {
      ops.push({
        t: 'marker', x: box.x, y: box.y, w: box.w, h: box.h,
        color: rop6OptionMarkerColor(0xff818fa1, inGame), cite: `account-title-box @${box.blob}`,
      });
    }
  }
}

function resolveOptionBottomStates(showBottom, ingameBar, inGame, view) {
  if (!showBottom) {
    return [
      { name: 'm_sgDefaultBtn', visible: false },
      { name: 'm_sgDefaultBtn_Center', visible: false },
      { name: 'm_sgMainMenuBtn', visible: false },
      { name: 'm_sgCancelBtn', visible: !inGame },
    ];
  }
  if (ingameBar) {
    return [
      { name: 'm_sgDefaultBtn', visible: true },
      { name: 'm_sgDefaultBtn_Center', visible: view.centerDefault === true },
      { name: 'm_sgMainMenuBtn', visible: view.canExitToMain !== false },
      { name: 'm_sgCancelBtn', visible: !inGame },
    ];
  }
  return [
    { name: 'm_sgDefaultBtn', visible: false },
    { name: 'm_sgDefaultBtn_Center', visible: true },
    { name: 'm_sgMainMenuBtn', visible: false },
    { name: 'm_sgCancelBtn', visible: !inGame },
  ];
}

/** Per-tab chrome sprites; row-2 centre art + L/R arrows hide with List2. */
function pushOptionTabSpriteOps(ops, shot) {
  const tabSprites = ROP6_OPT_TAB_SPRITES[shot.tab] || ROP6_OPT_TAB_SPRITES[3];
  const fullviewOn = shot.fullviewAllowed !== false && shot.serverFullview !== false;
  for (const blob of tabSprites) {
    if (!fullviewOn && shot.tab === 0 && ROP6_OPT_FULLVIEW_BLOBS.has(blob)) continue;
    const kind = ROP6_OPT_ARROW_BLOBS.has(blob) ? 'arrow' : 'tab-sprite';
    ops.push({ t: 'sprite', kind, tab: shot.tab, blob, state: 0, cite: `tab${shot.tab}-sprite@${blob}` });
  }
}

function pushOptionBottomAndSpriteOps(ops, shot, states, { showBottom, ingameBar, inGame, view, emitMarkers, layout }) {
  for (const s of states) {
    ops.push({ t: 'sprite-state', ...s, state: s.visible ? 1 : 0, cite: '__ShowCommonUI @0x17b020 + ChangeState @0x1bc430' });
  }
  const B = layout?.buttons || ROP6_OPTION_BUTTONS;
  const markBtn = (key, on) => {
    if (!on || !emitMarkers) return;
    const r = B[key];
    ops.push({ t: 'marker', x: r.x, y: r.y, w: r.w, h: r.h, color: rop6OptionMarkerColor(0xff818fa1, inGame), cite: `${key}-touch-box @${r.blob}` });
  };
  if (showBottom && ingameBar) {
    markBtn('defaultBtn', true);
    markBtn('defaultCenter', view.centerDefault === true);
    markBtn('mainMenu', view.canExitToMain !== false);
  } else if (showBottom) {
    markBtn('defaultCenter', true);
  }
  markBtn('cancel', !inGame);

  // Shown chrome starts at state 0 through Show and ChangeState(0)
  // at @0x1bc5c2. SelEffect and SelFrameEff have no slot 0 so they
  // construct at state 1 (@0x24708e-9e). Cancel starts at state 0 and
  // settles from its set 71 slot 0 data 1 to slot 1 data 0.
  ops.push({ t: 'sprite', kind: 'bg', blob: 140, state: 0, cite: 'm_sgBackGround @140' });
  ops.push({ t: 'sprite', kind: 'bg', blob: 224, state: 0, cite: 'm_sgContentsAreaBG @224' });
  for (let i = 0; i < 4; i += 1) {
    if (i === 3 && shot.loggedIn === false) continue;
    const tOff = ROP6_OPT_TAB_OFFSETS[i];
    const active = i === shot.tab;
    ops.push({ t: 'sprite', kind: 'tab', tab: i, active, blob: active ? tOff.act : tOff.noAct, rect: ROP6_OPTION_TABS[i].rect, state: 0, cite: `tab${i}-sprite` });
    if (active) {
      ops.push({ t: 'sprite', kind: 'selEffect', tab: i, blob: tOff.selEff, state: 1, cite: `m_sgTabBtn${i}_SelEffect` });
      // SelFrameEff (blob 7072+) sits after the bottom bar in blob order;
      // its op is emitted last below, not beside the tab sprite.
    }
  }
  pushOptionTabSpriteOps(ops, shot);
  for (const s of states) {
    // HelpBtn sprite (no sprite-state op: __ShowCommonUI never shows or
    // hides +0x270) rides the bottom bar in blob order, just before
    // MainMenuBtn, on the game/sound tabs that show the bar.
    if (s.name === 'm_sgMainMenuBtn' && showBottom) {
      const helpBlob = ROP6_OPT_BOTTOM_BLOBS.m_sgHelpBtn;
      ops.push({ t: 'sprite', kind: 'bottom', name: 'm_sgHelpBtn', blob: helpBlob, state: 0, cite: `m_sgHelpBtn@${helpBlob}` });
    }
    if (!s.visible) continue;
    const blob = ROP6_OPT_BOTTOM_BLOBS[s.name];
    if (blob !== undefined) ops.push({ t: 'sprite', kind: 'bottom', name: s.name, blob, state: 0, cite: `${s.name}@${blob}` });
  }
  // SelFrameEff last: blob order 7072/7156/7240/7324 follows the bottom
  // bar (6652..6988) — the native frame draws it after the bottom sprites.
  const activeTab = ROP6_OPT_TAB_OFFSETS[shot.tab];
  if (activeTab) {
    ops.push({ t: 'sprite', kind: 'selFrameEff', tab: shot.tab, blob: activeTab.selFrame, state: 1, cite: `m_sgTabBtn${shot.tab}_SelFrameEff` });
  }
}

/**
 * Draw ops for one option-screen frame.
 *
 * @param {object} args
 * @param {object} args.shot — createRoP6OptionScreen().snapshot().
 * @param {object} args.strings — resolved labels (same object the screen took).
 * @param {object} [args.view] — visibility flags { mode, centerDefault,
 *   canExitToMain, createArg }.
 * @returns ops[] — `text`, `marker`, `sprite-state`, and `sprite` ops.
 */
export function optionOps({ shot, strings, view = {} } = {}) {
  if (!shot || typeof shot.tab !== 'number') throw new Error('option-paint: shot.tab is required');
  if (!strings) throw new Error('option-paint: strings is required');
  const ops = [];
  const mode = view.mode || shot.mode || 'ingame';
  const inGame = mode === 'ingame';
  const emitMarkers = view.debugMarkers === true || !inGame;
  const arg56c = (shot.createArg ?? view.createArg) ? 1 : 0;
  const ingameBar = inGame && arg56c === 0;
  const layout = shot.layout || null;
  // List2 gate: an explicit view.fullviewAllowed/serverFullview override
  // wins over the snapshot's; absent both, the row stays (legacy shots).
  const fvView = view.fullviewAllowed !== undefined ? view.fullviewAllowed : view.serverFullview;
  const laneShot = fvView === undefined ? shot : { ...shot, fullviewAllowed: fvView !== false, serverFullview: fvView !== false };
  pushOptionTabTextAndMarkerOps(ops, laneShot, strings, emitMarkers, inGame, layout);
  pushOptionRowOps(ops, laneShot, strings, emitMarkers, inGame, layout);
  if (shot.tab === 2) pushOptionNetworkOps(ops, strings);
  if (shot.tab === 3) pushOptionAccountOps(ops, strings, emitMarkers, inGame, layout);
  const showBottom = shot.tab === 0 || shot.tab === 1;
  const states = resolveOptionBottomStates(showBottom, ingameBar, inGame, view);
  pushOptionBottomAndSpriteOps(ops, laneShot, states, { showBottom, ingameBar, inGame, view, emitMarkers, layout });
  return ops;
}
