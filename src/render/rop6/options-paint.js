// RoP6 (grey-city 2) Option paint (gap G7): draw ops for form 22.
//
// Op shapes + the raster executor are shared with the sibling surface lane
// (talkextras-paint.js): `text` ops carry the resolved string + style (the
// host canvas draws them through the shipped font); `marker` ops fill the
// device's own placement boxes so layout is proven numerically; `sprite-state`
// ops carry visibility + the ChangeState word per __ShowCommonUI @0x17b020
// (cflUiSpriteGroup::ChangeState @0x1bc430; every leg in the four callers
// passes 0/1, so state = visible ? 1 : 0).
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
} from './talkextras-paint.js';
import {
  ROP6_OPTION_ACCOUNT_TITLES,
  ROP6_OPTION_BUTTONS,
  ROP6_OPTION_GAME_ROWS,
  ROP6_OPTION_SOUND_ROWS,
  ROP6_OPTION_TABS,
  ROP6_OPTION_TAB_TEXT,
} from '../../ui/rop6/options.js';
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

/**
 * Draw ops for one option-screen frame.
 *
 * @param {object} args
 * @param {object} args.shot — createRoP6OptionScreen().snapshot().
 * @param {object} args.strings — resolved labels (same object the screen took).
 * @param {object} [args.view] — visibility flags { mode, centerDefault,
 *   canExitToMain, createArg } (mirrors the screen's constructor args; the
 *   shot's own `createArg` wins when present).
 * @returns ops[] — `text` (str/cx/cy/color/size/align/cite), `marker`
 *   (x/y/w/h/color — placement boxes), `sprite-state` (name/visible/state).
 */
export function optionOps({ shot, strings, view = {} } = {}) {
  if (!shot || typeof shot.tab !== 'number') throw new Error('option-paint: shot.tab is required');
  if (!strings) throw new Error('option-paint: strings is required');
  const ops = [];
  const mode = view.mode || shot.mode || 'ingame';
  const inGame = mode === 'ingame';
  // [P6-C26] OptionMenu [0x56c] (the InGameMenu Create arg): the in-game
  // bottom-bar leg runs only when it is 0; otherwise __ShowCommonUI takes the
  // standalone-shaped leg (@T 0x1cc638-3e -> @T 0x1cc640-9e). Same rule as
  // the screen's hit list (options.js), read from the same snapshot.
  const arg56c = (shot.createArg ?? view.createArg) ? 1 : 0;
  const ingameBar = inGame && arg56c === 0;
  // Tab titles: all four always drawn (@0x17ab60 per TextArea panel).
  for (let i = 0; i < 4; i += 1) {
    const area = ROP6_OPTION_TAB_TEXT[i];
    ops.push({
      t: 'text', str: strings.tab[i], cx: rectCx(area), cy: rectCy(area),
      color: i === shot.tab ? ROP6_OPTION_TAB_STYLE.active : ROP6_OPTION_TAB_STYLE.inactive,
      size: ROP6_OPTION_TAB_STYLE.size, slot: ROP6_OPTION_TAB_STYLE.slot, align: 'center', cite: 'OnDraw_TabBtnText @0x17ab60',
    });
    ops.push({
      t: 'marker', x: area.x, y: area.y, w: area.w, h: area.h,
      color: i === shot.tab ? 0xffffffff : 0xffbed3d7, cite: `tab${i}-text-box @${area.blob}`,
    });
  }
  // Active-tab underline: the SelEffect sprite shows on the active tab
  // (ChangeState pairs per __ChangeTab @0x17ae9a); mark the tab button box.
  const activeTab = ROP6_OPTION_TABS[shot.tab];
  ops.push({
    t: 'marker', x: activeTab.rect.x, y: activeTab.rect.y, w: activeTab.rect.w, h: activeTab.rect.h,
    color: 0xff4b5868, cite: `active-tab-box @${activeTab.blob}`,
  });
  // Rows of the active game/sound tab: title + center label texts.
  const rowSet = shot.tab === 0 ? shot.game : shot.tab === 1 ? shot.sound : null;
  const rowGeom = shot.tab === 0 ? ROP6_OPTION_GAME_ROWS : shot.tab === 1 ? ROP6_OPTION_SOUND_ROWS : null;
  const rowTitles = shot.tab === 0 ? strings.gameTitle : shot.tab === 1 ? strings.soundTitle : null;
  if (rowSet && rowGeom) {
    for (let i = 0; i < 3; i += 1) {
      const g = rowGeom[i];
      const s = rowSet[i];
      ops.push({
        t: 'text', str: rowTitles[i], cx: g.title.x + g.title.w, cy: rectCy(g.title), // [p6-TXT] x = w, align 0x14 (@0x1cc22e-40)
        color: ROP6_OPTION_TITLE_STYLE.color, size: ROP6_OPTION_TITLE_STYLE.size, slot: ROP6_OPTION_TITLE_STYLE.slot,
        align: ROP6_OPTION_TITLE_STYLE.align, cite: 'OnDraw_*_Title @0x17abdc/@0x17acc9',
      });
      // A null label = the OnDraw range guard fails (@0x17ac6c-7a): nothing drawn.
      if (s.label !== null && s.label !== undefined) {
        ops.push({
          t: 'text', str: s.label, cx: rectCx(g.center), cy: rectCy(g.center),
          color: ROP6_OPTION_CENTER_STYLE.color, size: ROP6_OPTION_CENTER_STYLE.size, slot: ROP6_OPTION_CENTER_STYLE.slot,
          align: 'center', cite: 'CenterText @0x17ac4c/@0x17ad39',
        });
      }
      ops.push({
        t: 'marker', x: g.center.x, y: g.center.y, w: g.center.w, h: g.center.h,
        color: 0xff4b5868, cite: `row${i}-center-box @${g.blobs.center}`,
      });
    }
  }
  // Account tab: the four field titles (echoes/notice are runtime: refused).
  if (shot.tab === 3) {
    for (let i = 0; i < 4; i += 1) {
      const box = ROP6_OPTION_ACCOUNT_TITLES[i];
      ops.push({
        t: 'text', str: strings.accountTitle[i], cx: box.x + box.w, cy: rectCy(box), // [p6-TXT] same title leg (0x14)
        color: ROP6_OPTION_TITLE_STYLE.color, size: ROP6_OPTION_TITLE_STYLE.size, slot: ROP6_OPTION_TITLE_STYLE.slot,
        align: ROP6_OPTION_TITLE_STYLE.align, cite: 'OnDraw_AccountOption_Title @0x17adb5',
      });
      ops.push({
        t: 'marker', x: box.x, y: box.y, w: box.w, h: box.h,
        color: 0xff818fa1, cite: `account-title-box @${box.blob}`,
      });
    }
  }
  // Bottom bar visibility per the __ShowCommonUI legs (see options.js).
  const showBottom = shot.tab === 0 || shot.tab === 1;
  const states = [];
  if (showBottom) {
    if (ingameBar) {
      states.push({ name: 'm_sgDefaultBtn', visible: true });
      states.push({ name: 'm_sgDefaultBtn_Center', visible: view.centerDefault === true });
      states.push({ name: 'm_sgMainMenuBtn', visible: view.canExitToMain !== false });
    } else {
      states.push({ name: 'm_sgDefaultBtn', visible: false });
      states.push({ name: 'm_sgDefaultBtn_Center', visible: true });
      states.push({ name: 'm_sgMainMenuBtn', visible: false });
    }
  } else {
    states.push({ name: 'm_sgDefaultBtn', visible: false });
    states.push({ name: 'm_sgDefaultBtn_Center', visible: false });
    states.push({ name: 'm_sgMainMenuBtn', visible: false });
  }
  states.push({ name: 'm_sgCancelBtn', visible: !inGame });
  for (const s of states) {
    ops.push({ t: 'sprite-state', ...s, state: s.visible ? 1 : 0, cite: '__ShowCommonUI @0x17b020 + ChangeState @0x1bc430' });
  }
  // Marker the visible default/mainmenu/cancel touch boxes (hit-proven layout).
  const B = ROP6_OPTION_BUTTONS;
  const markBtn = (key, on) => {
    if (!on) return;
    const r = B[key];
    ops.push({ t: 'marker', x: r.x, y: r.y, w: r.w, h: r.h, color: 0xff818fa1, cite: `${key}-touch-box @${r.blob}` });
  };
  if (showBottom) {
    if (ingameBar) {
      markBtn('defaultBtn', true);
      markBtn('defaultCenter', view.centerDefault === true);
      markBtn('mainMenu', view.canExitToMain !== false);
    } else {
      markBtn('defaultCenter', true);
    }
  }
  markBtn('cancel', !inGame);
  return ops;
}
