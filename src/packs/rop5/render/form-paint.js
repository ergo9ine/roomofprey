/** RoP5 shared UI overlay painters: TalkBox/NamePlate/TalkS chrome (`P5-5`) and
 *  router/modal form-stack canvas rendering (`P5-4`).
 *
 * Pure planning + canvas 2D painting over canonical 960x640 design space.
 * Missing sprite sets or drawables silent-skip (matching `cGameSprite::Draw`
 * @0x192aac), and mock contexts without text/rect primitives degrade cleanly.
 *
 * @module render/rop5/form-paint
 */
import { roP5AnchoredLayout } from '../ui/coords.js';
import { ROP5_ID_HIDDEN } from '../ui/forms.js';
import { getRoP5Text } from '../core/tables.js';
import { formatGameOverText } from '../ui/gameover.js';
import { isRoP5TypingEnd, printAnchorFor, printTextBox, ROP5_PRINT_MARGIN, typewriterLineClip } from '../ui/dialogue.js';
import { layoutRoP5Text, lineHeightRoP5, paintRoP5Text } from './text.js';
import { paintRoP5Scene, resolveRoP5MarkerSprite } from './scene.js';

const TALK_SPRITE_SET = 5;

/** Warm core play-loop TalkBox (`Sprite 5`) and Form-1 HUD (`Sprite 3`/`231`) sets. */
export function rop5WarmPlayMount(mount) {
  if (!mount?.assets?.spriteSet) return;
  mount.assets.spriteSet(TALK_SPRITE_SET);
  mount.assets.spriteSet(3);
  mount.assets.spriteSet(231);
}

/**
 * Anchored screen-space text box for TalkS (`1_1.bin` reg 32/33), TalkB (`1_5.bin` reg 17),
 * and TalkNa (`1_6.bin`). Preserves raw `ROP5_TALKBOX` constants unchanged while adapting
 * cleanly to `(viewW, viewH)`.
 */
export function anchoredRoP5TalkBox(form, uiSize = 'big', viewW = 960, viewH = 640) {
  const key = typeof form === 'string' ? form.toUpperCase() : '';
  const base = printTextBox(form, key === 'S' ? uiSize : undefined);
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : 960;
  const H = Number.isFinite(viewH) && viewH > 0 ? viewH : 640;
  if (key === 'S') {
    const w = Math.max(100, W - 128 - ROP5_PRINT_MARGIN.S);
    const y = uiSize === 'small' ? Math.max(0, H - 121) : Math.max(0, H - 167);
    return { ...base, w, origin: { x: base.origin.x, y } };
  }
  if (key === 'B') {
    const w = Math.max(100, W - 128 - ROP5_PRINT_MARGIN.B);
    const h = Math.max(100, H - 130);
    return { ...base, w, h, origin: { x: 78, y: 87 } };
  }
  if (key === 'NA') {
    const w = Math.max(100, W - ROP5_PRINT_MARGIN.NA);
    return { ...base, w, h: H, origin: { x: 0, y: 0 } };
  }
  return base;
}

/**
 * Anchored screen-space NamePlate text rect (`1_1.bin` reg 16/21/26/31):
 * big L `(19, H-229=411)`, big R `(W-205=755, 411)`, small L `(19, H-174=466)`,
 * small R `(W-205=755, 466)`.
 */
export function anchoredRoP5NamePlate(side = 'L', uiSize = 'big', viewW = 960, viewH = 640) {
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : 960;
  const H = Number.isFinite(viewH) && viewH > 0 ? viewH : 640;
  const small = uiSize === 'small';
  const absX = side === 'R' ? Math.max(0, W - 205) : 19;
  const absY = small ? Math.max(0, H - 174) : Math.max(0, H - 229);
  return { w: 186, h: 46, absX, absY };
}

const SCREEN_TITLES = Object.freeze({
  route: '회색도시 — 챕터 선택',
  options: '환경 설정',
  gameMenu: '게임 메뉴',
  menu: '시스템 메뉴',
  popup: '알림',
  popupItem: '아이템 획득',
  popupInfo: '정보 획득',
  popupChar: '인물 정보',
  collection: '컬렉션',
  inquiry: '심문',
  subs: '추리',
  insight: '통찰',
  gameover: 'GAME OVER',
  confirm: '확인',
  extra: '엑스트라',
  shop: '상점 (오프라인 모두 보유)',
  invitation: '초대 (오프라인)',
  friend: '친구 (오프라인)',
  profile: '프로필',
});

const PANEL_LABELS = Object.freeze({
  CancelBtn: '닫기',
  CancelBut: '닫기',
  CloseBtn: '닫기',
  pnlTouch_CloseBtn: '닫기',
  LeftButton: '예',
  RightButton: '아니오',
  pnlTouch_LeftBtn: '예',
  pnlTouch_RightBtn: '아니오',
  YesBtn: '예',
  NoBtn: '아니오',
  OkBtn: '확인',
  ConfirmBtn: '확인',
  AllTouch: '터치하여 계속',
  SaveBut: '저장하기',
  LoadBut: '불러오기',
  StoryBut: '스토리',
  SystemBut: '시스템',
  OptionBtn: '환경 설정',
  CollectionBtn: '컬렉션',
  ExtraBtn: '엑스트라',
  ShopBtn: '상점',
  InvitationBtn: '초대',
  FriendBtn: '친구',
  ProfileBtn: '프로필',
  TitleBtn: '타이틀로',
  MainMenuBtn: '챕터 선택',
  DefaultBtn: '초기화',
  RetryBtn: '다시 시도',
  GiveUpBtn: '포기하기',
  IntuBut: '직감',
  BackBtn: '뒤로',
  NextBtn: '다음',
  PrevBtn: '이전',
});

const SAVE_POPUP_LABELS = Object.freeze({
  0: '저장하시겠습니까?',
  1: '저장중입니다..',
  2: '게임 저장이 완료되었습니다.',
});

function talkSpriteOp(role, x, y, dataIdx) {
  return { kind: 'sprite', stage: 'uiOverlay', role, x, y, sprite: { setNo: TALK_SPRITE_SET, dataIdx, cutIdx: 0 } };
}

function talkSChromeOps(W, H, smallUi, names) {
  const boxY = smallUi ? Math.max(0, H - 157) : Math.max(0, H - 245);
  const ops = [
    { kind: 'rect', stage: 'uiOverlay', role: 'talk-box-scrim', el: { color: 0x0b0f18, alpha: 0.62, box: { x: 0, y: boxY, w: W, h: H - boxY } } },
    talkSpriteOp('talk-box', 0, boxY, smallUi ? 3 : 0),
  ];
  for (const nm of names ?? []) {
    const right = nm?.side === 'R';
    const plateX = right ? (smallUi ? W - 257 : W - 368) : 0;
    const plateY = smallUi ? Math.max(0, H - 202) : Math.max(0, H - 277);
    const dataIdx = right ? (smallUi ? 15 : 12) : (smallUi ? 9 : 6);
    ops.push(talkSpriteOp('talk-nameplate', plateX, plateY, dataIdx));
  }
  const autoX = Math.max(0, Math.round(W / 2) - 33);
  const logX = Math.max(0, Math.round(W / 2) + 145);
  const btnY = Math.max(0, H - 37);
  const skipX = Math.max(0, W - 116);
  const skipY = Math.max(0, H - 57);
  // TalkS corner buttons (1_1.bin): legible slate plate + bright white sprite states (21/42/46).
  ops.push({ kind: 'rect', stage: 'uiOverlay', role: 'talk-btn-plate', el: { color: 0x162236, alpha: 0.85, box: { x: autoX + 4, y: btnY + 3, w: 166, h: 31 } } });
  ops.push({ kind: 'rect', stage: 'uiOverlay', role: 'talk-btn-plate', el: { color: 0x162236, alpha: 0.85, box: { x: logX + 4, y: btnY + 3, w: 166, h: 31 } } });
  ops.push({ kind: 'rect', stage: 'uiOverlay', role: 'talk-btn-plate', el: { color: 0x162236, alpha: 0.85, box: { x: skipX + 2, y: skipY + 3, w: 112, h: 43 } } });
  ops.push(talkSpriteOp('talk-auto', autoX, btnY, 42));
  ops.push(talkSpriteOp('talk-backlog', logX, btnY, 46));
  ops.push(talkSpriteOp('talk-skip', skipX, skipY, 21));
  return ops;
}

function talkBChromeOps(W, H) {
  const skipX = Math.max(0, W - 116);
  const skipY = Math.max(0, H - 57);
  const logX = Math.max(0, W - 513);
  const autoX = Math.max(0, W - 335);
  const btnY = Math.max(0, H - 37);
  return [
    { kind: 'rect', stage: 'uiOverlay', role: 'talk-box-b-scrim', el: { color: 0x080b12, alpha: 0.72, box: { x: 0, y: 0, w: W, h: H } } },
    talkSpriteOp('talk-box-b', Math.round((W - 1280) / 2), 0, 26),
    { kind: 'rect', stage: 'uiOverlay', role: 'talk-btn-plate', el: { color: 0x162236, alpha: 0.85, box: { x: logX + 4, y: btnY - 6, w: 168, h: 33 } } },
    { kind: 'rect', stage: 'uiOverlay', role: 'talk-btn-plate', el: { color: 0x162236, alpha: 0.85, box: { x: autoX + 4, y: btnY - 6, w: 168, h: 33 } } },
    { kind: 'rect', stage: 'uiOverlay', role: 'talk-btn-plate', el: { color: 0x162236, alpha: 0.85, box: { x: skipX + 2, y: skipY + 3, w: 112, h: 43 } } },
    talkSpriteOp('talk-backlog', logX, btnY, 46),
    talkSpriteOp('talk-auto', autoX, btnY, 42),
    talkSpriteOp('talk-skip', skipX, skipY, 21),
  ];
}

function choiceBandOps(W, choiceRows) {
  const ops = [];
  if (!Array.isArray(choiceRows)) return ops;
  for (const row of choiceRows) {
    const r = row?.touch ?? row?.text;
    if (!r) continue;
    const x = Math.max(0, r.x);
    const w = Math.min(W - x, r.w - (x - r.x));
    if (w <= 0 || r.h <= 0) continue;
    ops.push({ kind: 'rect', stage: 'uiOverlay', role: 'choice-band', el: { color: 0x0c1628, alpha: 0.84, box: { x, y: r.y, w, h: r.h } } });
  }
  return ops;
}

/**
 * Plan TalkBox (`1_1.bin` TalkS / `1_5.bin` TalkB / `1_6.bin` TalkNa),
 * NamePlate (`Sprite 5` datas 6/9/12/15), TalkS corner controls (Skip/Auto/BackLog),
 * and Choice row backdrop plates on the `uiOverlay` stage BEFORE dialogue text.
 */
export function planRoP5TalkChrome({
  printForm = null,
  smallUi = false,
  names = [],
  choiceRows = null,
  surface = { width: 960, height: 640 },
} = {}) {
  const W = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const H = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  const key = typeof printForm === 'string' ? printForm.toUpperCase() : '';
  let ops = [];
  if (key === 'S') {
    ops = talkSChromeOps(W, H, smallUi, names);
  } else if (key === 'B') {
    ops = talkBChromeOps(W, H);
  } else if (key === 'NA') {
    ops = [talkSpriteOp('talk-skip', Math.max(0, W - 116), Math.max(0, H - 57), 21)];
  }
  return [...ops, ...choiceBandOps(W, choiceRows)];
}

/**
 * Assemble anchored play-loop talk overlay fields (`print`, `names`, `marker`,
 * `talkChrome`, `choice`) so `boot.js`'s `sceneView` stays lean and TalkS text
 * + NamePlate + advance marker land inside the anchored bottom dialogue box.
 */
export function rop5BuildPlayTalkOverlay({
  print, printWindow, printForm, rawNames, choiceState, choiceOpen, choiceRows, choiceColorsOf,
  smallUi, surface, tables, playFont, printStyle, measureBytes,
}) {
  const uiSize = smallUi ? 'small' : 'big';
  const activePrint = Boolean(print && printWindow);
  const anchoredBox = activePrint ? anchoredRoP5TalkBox(printForm, uiSize, surface.width, surface.height) : null;
  const names = (rawNames ?? []).map((nm) => ({
    ...nm,
    plate: anchoredRoP5NamePlate(nm.side ?? 'L', uiSize, surface.width, surface.height),
  }));
  const activeChoiceRows = choiceState && choiceOpen ? choiceRows : null;
  const talkChrome = planRoP5TalkChrome({
    printForm: activePrint ? printForm : null,
    smallUi,
    names,
    choiceRows: activeChoiceRows,
    surface,
  });
  let marker = null;
  if (activePrint && isRoP5TypingEnd(print.tw)) {
    marker = {
      endX: anchoredBox.origin.x + (print.tw.cursorX ?? 0),
      height: anchoredBox.origin.y + (print.tw.current + 1) * playFont.height,
      sprite: resolveRoP5MarkerSprite(tables, { smallUi }),
    };
  }
  const resolvedAnchor = activePrint && print.align !== undefined
    ? (printAnchorFor(print.align, anchoredBox.w, anchoredBox.h) ?? print.anchor)
    : print?.anchor;
  const printPlan = activePrint ? {
    bytes: print.bytes,
    form: printForm,
    box: anchoredBox,
    maxLines: print.maxLines,
    anchor: resolvedAnchor,
    ...(print.align !== undefined ? { align: print.align } : {}),
    font: { ...playFont, measure: measureBytes },
    style: { ...printStyle },
    clips: print.layout.lines.map((_, i) => typewriterLineClip(print.tw, i)),
  } : null;
  const choicePlan = choiceState && choiceOpen ? {
    mode: choiceState.mode,
    answers: choiceState.answers.map((a) => ({ text: a.text })),
    colors: choiceState.answers.map((_, i) => choiceColorsOf(i)),
    font: { ...playFont, measure: measureBytes },
    rows: activeChoiceRows,
  } : null;
  return { print: printPlan, names, talkChrome, marker, choice: choicePlan };
}

function collectVisibleFormSprites(form, W, H) {
  if (!form || !Array.isArray(form.children)) return [];
  const layout = roP5AnchoredLayout(form, W, H);
  const ops = [];
  const walk = (control) => {
    if ((control.idWord & ROP5_ID_HIDDEN) !== 0) return;
    if (control.kind === 3 && control.tail && control.tail.spriteSetId >= 0 && control.tail.spriteIndex >= 0) {
      const rect = layout.get(control) ?? { x: control.x, y: control.y };
      ops.push({
        kind: 'sprite',
        x: rect.x,
        y: rect.y,
        sprite: { setNo: control.tail.spriteSetId, dataIdx: control.tail.spriteIndex, cutIdx: 0 },
      });
      return;
    }
    for (const child of control.children ?? []) walk(child);
  };
  for (const top of form.children) walk(top);
  return ops;
}

function safeTableText(tables, offset) {
  if (!tables || !Number.isInteger(offset) || offset < 0) return '';
  try {
    return getRoP5Text(tables, 'pool', offset);
  } catch (err) {
    void err; // out-of-range offset stays blank
    return '';
  }
}

function routeChapterTitleMap(tables) {
  const map = new Map();
  const sheet = tables?.sheets?.SET_32;
  if (!sheet || sheet.stride < 0x18) return map;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  for (let r = 0; r < sheet.count; r += 1) {
    const o = r * sheet.stride;
    const idx = dv.getInt16(o + 0, true);
    const kind = dv.getInt16(o + 2, true);
    if (kind === 0 || idx < 0) continue;
    const sum = safeTableText(tables, dv.getUint32(o + 0x14, true)).split(/\r?\n/)[0] ?? '';
    map.set(idx, sum);
  }
  return map;
}

function labelForRow(row, screen, chapterTitles, vmView = null) {
  if (vmView?.labels) {
    if ((row.kind === 'yes' || row.panel === 'pnlTouch_LeftBtn') && vmView.labels.yes) return String(vmView.labels.yes);
    if ((row.kind === 'no' || row.panel === 'pnlTouch_RightBtn') && vmView.labels.no) return String(vmView.labels.no);
  }
  if (typeof row.label === 'string' && row.label.trim().length > 0) return row.label.trim();
  if (typeof row.text === 'string' && row.text.trim().length > 0) return row.text.trim();
  const panel = String(row.panel ?? '');
  if (PANEL_LABELS[panel]) return PANEL_LABELS[panel];
  if (panel.startsWith('node-')) {
    const idx = Number.parseInt(panel.slice(5), 10);
    if (Number.isInteger(idx)) {
      const hint = chapterTitles.get(idx);
      return hint ? `EP.${idx + 1} ${hint.slice(0, 14)}` : `에피소드 ${idx + 1}`;
    }
  }
  if (screen === 'options') {
    if (panel.includes('Bgm')) return 'BGM';
    if (panel.includes('Eff')) return '효과음';
    if (panel.includes('Voice')) return '음성';
    if (panel.includes('Text')) return '텍스트 속도';
  }
  return panel || screen;
}

function vmViewBodyText(view) {
  if (!view) return '';
  for (const key of ['notice', 'body', 'title', 'question']) {
    if (typeof view[key] === 'string' && view[key]) return view[key];
  }
  if (typeof view.text === 'string' && view.text) {
    return formatGameOverText(view.text, view.cost);
  }
  if (view.screen === 'gameover' && typeof view.textRefusal === 'string' && view.textRefusal) {
    return formatGameOverText(view.textRefusal, view.cost);
  }
  return '';
}

function popupFrameBodyText(router, info) {
  if (info?.popupText) return String(info.popupText);
  const st = router.popupStateOf?.();
  if (st?.type === 0) return SAVE_POPUP_LABELS[st.mode] ?? '저장 처리 중...';
  return (st?.type === 1 || st?.type === 2) ? '선택을 확정하시겠습니까?' : '계속하려면 터치하세요.';
}

function optionFrameBodyText(router) {
  const opt = router.optionStateOf?.();
  if (!opt) return '';
  return `BGM ${opt.bg ?? 40}%  |  효과음 ${opt.eff ?? 60}%  |  음성 ${opt.voice ?? 100}%`;
}

function bodyTextForFrame(frame, router, vmView = null) {
  const info = router.frameInfoOf?.(frame.screen) ?? null;
  if (frame.screen === 'popup') return popupFrameBodyText(router, info);
  const vmText = vmViewBodyText(vmView ?? router.vmViewOf?.(frame.screen) ?? null);
  if (vmText) return vmText;
  if (frame.screen === 'options') {
    const optText = optionFrameBodyText(router);
    if (optText) return optText;
  }
  return info?.notice ? String(info.notice) : '';
}

function planRouterFrameButtons(rows, screen, W, H, chapterTitles, vmView = null) {
  const buttons = [];
  for (const row of rows) {
    if (row?.kind === 'card') continue;
    const r = row?.rect;
    if (!r || r.w <= 0 || r.h <= 0 || (r.w >= W && r.h >= H)) continue;
    buttons.push({
      panel: row.panel,
      rect: { x: r.x, y: r.y, w: r.w, h: r.h },
      label: labelForRow(row, screen, chapterTitles, vmView),
    });
  }
  return buttons;
}

/**
 * Plan draw primitives for every mounted router frame on `router.stackOf()`.
 * Skips `timeup` because `scene.js` already owns its dedicated `timeup` op.
 */
export function planRoP5RouterStack(router, { surface = { width: 960, height: 640 }, tables = null } = {}) {
  const stack = router?.stackOf?.() ?? [];
  if (stack.length === 0) return { frames: [], viewW: 960, viewH: 640 };
  const W = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const H = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  const chapterTitles = routeChapterTitleMap(tables);
  const frames = [];
  for (const frame of stack) {
    if (frame.screen === 'timeup') continue;
    const form = router.formOf?.(frame.formId) ?? null;
    const rows = router.rowsOf?.(frame.screen) ?? [];
    const vmView = router.vmViewOf?.(frame.screen) ?? null;
    const opaque = frame.screen === 'route' || frame.screen === 'collection';
    frames.push({
      screen: frame.screen,
      formId: frame.formId,
      title: SCREEN_TITLES[frame.screen] ?? frame.screen,
      body: bodyTextForFrame(frame, router, vmView),
      scrimAlpha: opaque ? 0.92 : 0.72,
      spriteOps: collectVisibleFormSprites(form, W, H),
      buttons: planRouterFrameButtons(rows, frame.screen, W, H, chapterTitles, vmView),
    });
  }
  return { frames, viewW: W, viewH: H };
}

function drawTextCentered(ctx2d, spec) {
  if (typeof ctx2d.fillText !== 'function' || !spec.text) return 0;
  ctx2d.save();
  try {
    ctx2d.font = `bold ${spec.fontSize}px "RoP5NanumGothic", sans-serif`;
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    if (typeof ctx2d.strokeText === 'function') {
      ctx2d.lineWidth = 3;
      ctx2d.strokeStyle = spec.outline;
      ctx2d.strokeText(spec.text, spec.x, spec.y, spec.maxW);
    }
    ctx2d.fillStyle = spec.fill;
    ctx2d.fillText(spec.text, spec.x, spec.y, spec.maxW);
    return 1;
  } finally {
    ctx2d.restore();
  }
}

function paintFrameButtons(ctx2d, buttons) {
  let painted = 0;
  const canRect = typeof ctx2d.fillRect === 'function';
  const canStroke = typeof ctx2d.strokeRect === 'function';
  for (const btn of buttons) {
    const r = btn.rect;
    if (canRect) {
      ctx2d.fillStyle = 'rgba(22, 34, 54, 0.88)';
      ctx2d.fillRect(r.x, r.y, r.w, r.h);
      painted += 1;
    }
    if (canStroke) {
      ctx2d.lineWidth = 1.5;
      ctx2d.strokeStyle = 'rgba(196, 214, 240, 0.78)';
      ctx2d.strokeRect(r.x + 1, r.y + 1, Math.max(1, r.w - 2), Math.max(1, r.h - 2));
    }
    const fontSize = Math.max(12, Math.min(18, Math.floor(r.h * 0.42)));
    painted += drawTextCentered(ctx2d, {
      text: btn.label,
      x: r.x + Math.round(r.w / 2),
      y: r.y + Math.round(r.h / 2),
      maxW: Math.max(16, r.w - 10),
      fontSize,
      fill: '#eef4ff',
      outline: '#080c14',
    });
  }
  return painted;
}

/**
 * Paint all mounted router/modal forms onto `ctx2d` in canonical 960x640 space.
 * Returns total paint ops executed (`> 0` whenever a router screen is open).
 */
export function paintRoP5RouterStack(ctx2d, router, assets, opts = {}) {
  const plan = planRoP5RouterStack(router, opts);
  if (plan.frames.length === 0) return 0;
  let painted = 0;
  const canRect = typeof ctx2d?.fillRect === 'function';
  for (const frame of plan.frames) {
    if (canRect) {
      ctx2d.save();
      try {
        ctx2d.globalAlpha = frame.scrimAlpha;
        ctx2d.fillStyle = '#090d16';
        ctx2d.fillRect(0, 0, plan.viewW, plan.viewH);
      } finally {
        ctx2d.restore();
      }
      painted += 1;
    }
    if (frame.spriteOps.length > 0 && assets) {
      painted += paintRoP5Scene(ctx2d, { ops: frame.spriteOps, viewW: plan.viewW, viewH: plan.viewH }, assets);
    }
    if (canRect) {
      ctx2d.fillStyle = 'rgba(12, 18, 30, 0.9)';
      ctx2d.fillRect(0, 0, plan.viewW, 50);
      painted += 1;
    }
    painted += drawTextCentered(ctx2d, {
      text: frame.title,
      x: Math.round(plan.viewW / 2),
      y: 25,
      maxW: plan.viewW - 40,
      fontSize: 20,
      fill: '#f3e5bd',
      outline: '#080c14',
    });
    if (frame.body) {
      const lines = frame.body.split(/\r?\n/);
      const baseY = frame.screen === 'popup' ? Math.round(plan.viewH * 0.42) : 78;
      for (let i = 0; i < lines.length; i += 1) {
        painted += drawTextCentered(ctx2d, {
          text: lines[i],
          x: Math.round(plan.viewW / 2),
          y: baseY + i * 26,
          maxW: plan.viewW - 80,
          fontSize: 17,
          fill: '#e8effa',
          outline: '#080c14',
        });
      }
    }
    painted += paintFrameButtons(ctx2d, frame.buttons);
  }
  return painted;
}

const EXTRAPOP_HEADERS = Object.freeze({
  1: '도전과제 달성',
  2: '아트워크 등록',
  3: '사운드트랙 등록',
});

const EXTRAPOP_MEASURE_FALLBACK = (_b, _pos, len) => (len >= 3 ? 16 : 8);

function resolveRoP5PoolStr(tables, sheet, rowIdx, stride, colOff) {
  const s = tables?.sheets?.[sheet];
  if (!s?.rows || rowIdx < 0 || rowIdx >= (s.count ?? 0)) return null;
  const off = rowIdx * stride + colOff;
  if (off + 4 > s.rows.byteLength) return null;
  const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  const poolOff = dv.getUint32(off, true);
  try {
    return getRoP5Text(tables, 'pool', poolOff);
  } catch {
    return null;
  }
}

function resolveExtraPopTextSpecs(drawn, tables, hh) {
  const kind = drawn.kind | 0;
  const idx = drawn.idx | 0;
  const header = resolveRoP5PoolStr(tables, 'SET_39', 0x3b + kind, 4, 0)
    ?? EXTRAPOP_HEADERS[kind]
    ?? '';
  let rowTitle = null;
  let tokenText = null;
  if (kind === 1) {
    const title = drawn.title ?? resolveRoP5PoolStr(tables, 'SET_10', idx, 12, 0);
    if (title) rowTitle = `${String(idx + 1).padStart(2, '0')}. ${title}`;
    const s10 = tables?.sheets?.SET_10;
    if (s10?.rows && idx >= 0 && idx < (s10.count ?? 0) && idx * 12 + 8 <= s10.rows.byteLength) {
      const dv = new DataView(s10.rows.buffer, s10.rows.byteOffset, s10.rows.byteLength);
      const token = dv.getInt16(idx * 12 + 6, true);
      const unit = resolveRoP5PoolStr(tables, 'SET_39', 0x31, 4, 0) ?? '토큰';
      if (token > 0) tokenText = `+${token}${unit}`;
    }
  } else if (kind === 2 || kind === 3) {
    const sheet = kind === 2 ? 'SET_13' : 'SET_11';
    const title = drawn.title ?? resolveRoP5PoolStr(tables, sheet, idx, 16, 8);
    if (title) rowTitle = `${String(idx + 1).padStart(2, '0')}. ${title}`;
  }
  const font = { height: 14, lineHeight: 0, letterSpace: 0 };
  const enc = new TextEncoder();
  const headerH = header ? lineHeightRoP5(font.height, font.lineHeight, layoutRoP5Text(enc.encode(header), 0, 0, 0x0c, font, EXTRAPOP_MEASURE_FALLBACK, 230).lines.length) : 0;
  const specs = [];
  if (header) specs.push({ text: header, x: 242, y: hh - 40, fill: '#ffffff', stroke: '#000000' });
  const titleY = hh - 35 + headerH;
  if (rowTitle) specs.push({ text: rowTitle, x: 242, y: titleY, fill: '#fcff00', stroke: '#000000' });
  if (tokenText) specs.push({ text: tokenText, x: 342, y: titleY + 47, fill: '#fcff00', stroke: '#947818' });
  return { specs, font, enc };
}

function normalizeSurfaceSize(surface) {
  const W = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const H = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  return { W, H };
}

function paintExtraPopTexts(ctx2d, drawn, assets, tables, hh) {
  if ((drawn.state !== 2 && drawn.state !== 3) || typeof ctx2d.fillText !== 'function') return 0;
  const measure = typeof assets.measure === 'function' ? assets.measure : EXTRAPOP_MEASURE_FALLBACK;
  const { specs, font, enc } = resolveExtraPopTextSpecs(drawn, tables, hh);
  let painted = 0;
  for (const sp of specs) {
    const plan = layoutRoP5Text(enc.encode(sp.text), sp.x, sp.y, 0x0c, font, measure, 230);
    painted += paintRoP5Text(ctx2d, plan, {
      size: 14,
      family: 'RoP5NanumGothic, sans-serif',
      fill: sp.fill,
      stroke: sp.stroke,
    });
  }
  return painted;
}

/**
 * Paint `extraPop.drawn()` (`DrawExtraPopSpr @0x10b264`, `SET_40[59] = 295`)
 * above the scene/router stack in canonical 960x640 design space.
 */
export function paintRoP5ExtraPop(ctx2d, drawn, assets, opts = {}) {
  if (!ctx2d || !drawn || !assets) return 0;
  const { W, H } = normalizeSurfaceSize(opts.surface);
  const hh = H >> 1;
  const sprite = {
    setNo: drawn.set ?? drawn.setNo ?? 295,
    dataIdx: drawn.action ?? drawn.dataIdx ?? 0,
    cutIdx: drawn.cut ?? drawn.cutIdx ?? 0,
  };
  const painted = paintRoP5Scene(ctx2d, {
    ops: [{ kind: 'sprite', x: drawn.x ?? 0, y: drawn.y ?? hh, sprite }],
    viewW: W,
    viewH: H,
  }, assets);
  return painted + paintExtraPopTexts(ctx2d, drawn, assets, opts.tables ?? null, hh);
}

/**
 * Paint `chapter-clear-direction` (`1_463.bin` set `463` data `57`) AFTER
 * `paintRoP5RouterStack` so the badge renders above the `0.92` route scrim.
 */
export function paintRoP5ChapterClearDirection(ctx2d, dirOrFx, assets, opts = {}) {
  if (!ctx2d || !dirOrFx || !assets) return 0;
  const surface = opts.surface ?? { width: 960, height: 640 };
  const W = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const H = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  const first = Array.isArray(dirOrFx) ? dirOrFx[0] : dirOrFx;
  if (!first) return 0;
  let op = null;
  if (first.kind === 'sprite' && first.sprite) {
    op = { kind: 'sprite', x: first.x ?? (W >> 1), y: first.y ?? (H >> 1), sprite: first.sprite };
  } else if (first.active && Number.isInteger(first.setNo)) {
    op = {
      kind: 'sprite',
      x: first.x ?? (W >> 1),
      y: first.y ?? (H >> 1),
      sprite: { setNo: first.setNo, dataIdx: first.dataIdx ?? 57, cutIdx: first.cutIdx ?? 0 },
    };
  }
  if (!op) return 0;
  return paintRoP5Scene(ctx2d, { ops: [op], viewW: W, viewH: H }, assets);
}
