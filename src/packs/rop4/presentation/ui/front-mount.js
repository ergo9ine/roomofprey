// @ts-check
/**
 * Browser mount of the pack-4 front end (src/ui/rop4/frontend.js): the title / main menu / game start / slot picker / options /
 * help / save-slot frames run as the shipped GameImpl frame manager and are painted straight onto the 400x240 canvas (the draw
 * list of every native frame through the byte-exact 565 painter). Nothing else owns the screen while a frame is up.
 *
 *  - one native frame per period of `SDKConfig::setMaxFPS` (fresh 30 fps = 33 ms; `SetMaxFPS` requests re-time the loop, as
 *    SDKMIDlet::run 0x741c0 does with 1000 / fps);
 *  - pointer / key input is forwarded as `GameImpl::appPointer* / appKey*` (the host latches and the frame handles it at the start of
 *    its next update); the touch point is `(int)((raw - margin) / touchScale)` clamped to the surface
 *    (v6 197 0x3c878 admission; browser-adaptive projection uses the current canvas rect);
 *  - platform requests of the frames (PlaySound / StopSound / SM_Pause / SM_Resume / PlayGameBgMusic / Vibrate / Exit /
 *    FS_SaveOptionData / RotateFramebuffer / ExternalFrame ...) are handed to the page's `hooks`;
 *  - an accessibility / automation mirror: transparent buttons exactly over the native collision rectangles of the live frame
 *    (`data-rop4-control`), forwarding pointer events to the same input path - no zone exists that the native frame does not have.
 *
 * Pure DOM-free logic lives in `frontLabel` / `mirrorEntries` / `touchPoint` (unit tested); the DOM glue takes everything it needs
 * from its arguments.
 */
import { createFrontEnd } from './frontend.js';
import { FRAME } from './frame-controller.js';
import { createGameHud } from './frames/game-hud.js';
import { EpisodeBuy4 } from './episode-buy.js';
import { Rop4Renderer, getRop4RendererForCanvas } from '../render/index.js';
import { createGestureGate, observeHostLayout } from '../../../../ui/gesture-gate.js';

/** Phase names the page publishes (canvas.dataset.rop4Phase) per frame class. */
export const FRONT_PHASE = Object.freeze({
  TitleFrame: 'splash', MenuFrame: 'menu', GameStart: 'gamestart', NewLoad: 'newload', Option: 'options', Help: 'help',
  SelSaveSlotFrame: 'saveslot', ExternalFrame: 'external', Inventory: 'inventory',
  // the collection / notebook frames (GameImpl frames 4..9, 14, 15, 16..19)
  CharMenu: 'charhub', ProfileBase: 'profile', CollectDetail: 'collectdetail', Keyword: 'keyword', ColEnd: 'gallery', Mission: 'mission',
  Timeline: 'timeline', MiniMap: 'minimap', CostumePageBase: 'costume', CostumePageList: 'costume', CostumePageIndividually: 'costume', CostumePageBuy: 'costume',
  BuyCollection: 'shop', Community: 'community', Contact: 'contact', MiniGamePage: 'minigamepage', Redeem: 'redeem', EpisodeBuy4: 'episodebuy',
});

/** Row labels of the controls (the native screens draw them in art; the mirror needs a name). */
const LABELS = Object.freeze({
  TitleFrame: { '0.0': '터치하여 시작' },
  MenuFrame: {
    '0.0': '시작', '0.1': '컬렉션', '0.2': '옵션', '0.3': '상점', '0.4': '도움말', '0.5': '게임문의', '0.6': '커뮤니티',
    '3.0': 'EP.2', '4.0': 'EP.3',
  },
  Option: { '8.0': '닫기', '6.0': '데이터 저장', '26.0': '업데이트' },
  Help: { '3.0': '돌아가기', '14.0': '닫기', '7.0': '다음', '8.0': '이전', '9.0': '항목 1', '10.0': '항목 2', '11.0': '항목 3', '12.0': '항목 4', '13.0': '항목 5' },
  SelSaveSlotFrame: { '4.0': '슬롯 1', '5.0': '슬롯 2', '6.0': '슬롯 3', '3.0': '돌아가기', '11.0': '닫기', '8.0': '닫기', '9.0': '확인', '10.0': '취소' },
  GameStart: { '3.0': '새 게임', '3.1': '이어하기', '3.2': '선물', '3.3': '데이터 삭제', '4.0': '돌아가기', '9.0': '돌아가기', '6.0': '닫기', '7.0': '확인', '8.0': '취소' },
  NewLoad: { '4.0': '슬롯 1', '5.0': '슬롯 2', '6.0': '슬롯 3', '3.0': '돌아가기', '8.0': '닫기', '9.0': '확인', '10.0': '취소', '11.0': '메인으로' },
  // the collection hub (CharMenu scene 4) and the notebook pages that hang off it (side buttons 4..7: profile / keyword / ending / mission)
  // (4.0 is the hub's own tab, drawn highlighted: it must not share the main menu's '컬렉션' label; 9 = the character picture, 12 = 자세히 보기)
  CharMenu: { '4.0': '캐릭터', '5.0': '키워드', '6.0': '엔딩', '7.0': '미션', '8.0': '의상', '9.0': '프로필', '12.0': '자세히 보기', '10.0': '▶', '11.0': '◀', '23.0': '닫기' },
  // the costume pages (CostumePageList @0x5d5b0 / CostumePageIndividually @0x5c594 / CostumePageBuy @0x5a994)
  CostumePageList: {
    '3.0': '돌아가기', '6.0': '캐릭터 코스튬', '7.0': '세트 1', '8.0': '세트 2', '9.0': '세트 3', '10.0': '세트 4', '11.0': '세트 5', '12.0': '개별구입',
    '13.0': '기본 복장', '32.0': '변경완료', '34.0': '닫기',
  },
  // the in-game inventory (Inventory @0xa1090: comp 1 the three buttons, comp 2 the eight item cells, 25 close, 26 / 27 page arrows, 28 cancel)
  Inventory: {
    '1.0': '분해', '1.1': '조합', '1.2': '전달', '3.0': '전달 확인', '5.0': '다음 캐릭터', '6.0': '이전 캐릭터', '14.0': '탭 닫기', '25.0': '닫기', '26.0': '다음 쪽', '27.0': '이전 쪽', '28.0': '취소',
    '2.0': '아이템 1', '2.1': '아이템 2', '2.2': '아이템 3', '2.3': '아이템 4', '2.4': '아이템 5', '2.5': '아이템 6', '2.6': '아이템 7', '2.7': '아이템 8',
  },
  CostumePageIndividually: { '3.0': '돌아가기', '21.0': '닫기' },
  CostumePageBuy: { '12.0': '구입', '13.0': '돌아가기', '14.0': '닫기' },
  BuyCollection: { '3.0': '돌아가기', '22.0': '닫기' },
  Community: { '3.0': '돌아가기', '10.0': '닫기' },
  Contact: { '3.0': '돌아가기', '14.0': '닫기' },
  MiniGamePage: { '3.0': '돌아가기', '9.0': '메인으로' },
  Redeem: { '9.0': '닫기' },
  ProfileBase: { '4.0': '프로필', '5.0': '키워드', '6.0': '엔딩', '7.0': '미션', '21.0': '더보기', '22.0': '돌아가기', '23.0': '닫기' },
  Keyword: { '4.0': '프로필', '5.0': '키워드', '6.0': '엔딩', '7.0': '미션', '9.0': '전체', '10.0': '탭 1', '11.0': '탭 2', '12.0': '탭 3', '13.0': '다음 쪽', '14.0': '이전 쪽', '16.0': '더보기', '29.0': '닫기' },
  ColEnd: { '4.0': '프로필', '5.0': '키워드', '6.0': '엔딩', '7.0': '미션', '9.0': '전체', '10.0': '탭 1', '11.0': '탭 2', '12.0': '탭 3', '13.0': '다음 쪽', '14.0': '이전 쪽', '16.0': '더보기', '29.0': '닫기' },
  Mission: { '4.0': '프로필', '5.0': '키워드', '6.0': '엔딩', '7.0': '미션', '9.0': '전체', '10.0': '탭 1', '11.0': '탭 2', '31.0': '탭 3', '12.0': '다음 쪽', '13.0': '이전 쪽', '15.0': '더보기', '28.0': '닫기' },
  CollectDetail: { '4.0': '프로필', '5.0': '키워드', '6.0': '엔딩', '7.0': '미션', '11.0': '다음 항목', '12.0': '이전 항목', '13.0': '그림', '14.0': '돌아가기', '15.0': '닫기' },
});

/** Cells of the list frames (Keyword 17..28, ColEnd 17..28, Mission 16..27, ProfileBase 11..20): numbered by their position on the page. */
const CELL_BASE = Object.freeze({ Keyword: [17, 28, '항목'], ColEnd: [17, 28, '항목'], Mission: [16, 27, '항목'], ProfileBase: [11, 20, '프로필'] });

export function frontLabel(/** @type {any} */ frameName, /** @type {any} */ comp, /** @type {any} */ j) {
  const named = (/** @type {any} */ (LABELS))[frameName]?.[`${comp}.${j}`];
  if (named) return named;
  const cell = (/** @type {any} */ (CELL_BASE))[frameName];
  if (cell && comp >= cell[0] && comp <= cell[1]) return `${cell[2]} ${comp - cell[0] + 1}`;
  return `${frameName} ${comp}.${j}`;
}

/** Map native modal fields once at the browser boundary, without page-local aliases. */
export function activePopup(/** @type {any} */ frame) {
  const dsp = frame?.host?.dsp;
  if (dsp?.getPopup?.() && typeof dsp.pop?.checkTouchPosition === 'function') return dsp.pop;
  const on = frame.popupOn ?? frame.popupFlag
    ?? (typeof frame.inputMode === 'number' && (frame.inputMode === 2 || frame.popupState === 11));
  const popup = frame.popup ?? frame.pop;
  return on && typeof popup?.checkTouchPosition === 'function' ? popup : null;
}

/** The tap zones of a native modal popup (BigPopup buttons), by its mode. */
function popupMirrorEntries(/** @type {any} */ pp) {
  const m = pp.mode;
  const rect = (/** @type {any} */ dx, /** @type {any} */ dy) => ({ x: pp.x + dx, y: pp.y + dy, w: 0x30, h: 0x20 });
  if (m === 0 || m === 3) {
    return [{ comp: -1, j: 0, label: '예', rect: rect(-0x33, 0x21) }, { comp: -1, j: 1, label: '아니오', rect: rect(0xc, 0x21) }];
  }
  if (m === 1) return [{ comp: -1, j: 0, label: '확인', rect: rect(-0x12, 0x1e) }];
  return [];
}

/** Whether component `c` is a live touch candidate (activated or single, collision on, at least one rectangle). */
function mirrorComponentLive(/** @type {any} */ c) {
  return (c.activated || c.single) && c.collision && c.frames.length > 0;
}

/** Whether frame `name`'s component `i` stays hidden behind its popup / zoom state (handlers return, no zone). */
function mirrorComponentHidden(/** @type {any} */ frame, /** @type {any} */ name, /** @type {any} */ i) {
  // hidden popup components stay hit-testable natively but their handlers return (GameStart state 0 / NewLoad no popup)
  if (name === 'GameStart' && (frame.state === 1 ? ![6, 7, 8].includes(i) : [5, 6, 7, 8].includes(i))) return true;
  if (name === 'SelSaveSlotFrame' && (frame.warn ? ![8, 9, 10].includes(i) : [8, 9, 10].includes(i))) return true;
  if (name === 'NewLoad' && (frame.popup ? ![8, 9, 10].includes(i) : [8, 9, 10].includes(i))) return true;
  // CollectDetail with a zoomed picture: every release but comp 14's is swallowed (CollectDetail::onReleasedComponent @0x54140)
  return name === 'CollectDetail' && frame.zoom && i !== 14;
}

/** The live tap zones of a frame (UICore::touch candidates: activated or single, collision on, at least one rectangle). */
export function mirrorEntries(/** @type {any} */ frame, /** @type {any} */ screen = { w: 400, h: 240 }) {
  const ui = frame.ui;
  const out = [];
  const name = frame.constructor.name;
  // Native modal handlers consume touches before the underlying component handlers.
  const pp = activePopup(frame);
  if (pp) return popupMirrorEntries(pp);
  // TitleFrame::TouchProc @0xcdb34 reacts to ANY release (no component): the whole surface is its zone
  if (frame.constructor.name === 'TitleFrame') {
    return [{ comp: 0, j: 0, label: frontLabel('TitleFrame', 0, 0), rect: { x: 0, y: 0, w: screen.w, h: screen.h } }];
  }
  for (let i = 0; i < ui.size; i += 1) {
    const c = ui.comp(i);
    if (!mirrorComponentLive(c)) continue;
    if (mirrorComponentHidden(frame, name, i)) continue;
    for (let j = 0; j < c.frames.length; j += 1) {
      const r = ui.collisionRect(i, j);
      if (r.w < 0 || r.h <= 0) continue; // Event_Collision_Check @0xd0150 never hits a rectangle without height (y + h >= py > y)
      out.push({ comp: i, j, label: frontLabel(name, i, j), rect: { x: r.x, y: r.y, w: r.w, h: r.h } });
    }
  }
  return out;
}

/** Compute aspect-ratio-preserving letterbox projection from client rect to logical w x h surface. */
function rop4RectProjection(/** @type {any} */ rect, /** @type {any} */ w, /** @type {any} */ h) {
  const rw = Math.max(1, rect.width);
  const rh = Math.max(1, rect.height);
  const scale = Math.min(rw / w, rh / h);
  return {
    scale,
    marginX: (rw - w * scale) * 0.5,
    marginY: (rh - h * scale) * 0.5,
  };
}

/** MainActivity$GameSurface.onTouchEvent: truncation toward zero, clamped to the surface. */
export function touchPoint(/** @type {any} */ clientX, /** @type {any} */ clientY, /** @type {any} */ rect, /** @type {any} */ w, /** @type {any} */ h) {
  const { scale, marginX, marginY } = rop4RectProjection(rect, w, h);
  const x = Math.max(0, Math.min(w - 1, Math.trunc((clientX - rect.left - marginX) / scale)));
  const y = Math.max(0, Math.min(h - 1, Math.trunc((clientY - rect.top - marginY) / scale)));
  return { x, y };
}

/**
 * [P4-G06] The live Redeem keypad frame when the front end's top frame is
 * Redeem (frame 29) in keypad mode — the only frame that consumes physical
 * character keys. Identity is the `cGVar.redeem` cell `createRedeem` stores
 * (`CreateFrame 0x98338`), with the class-name arm for harnesses.
 * @param {any} fe @returns {any|null}
 */
export function redeemKeyFrame(/** @type {any} */ fe) {
  const frame = fe?.frame ?? null;
  if (!frame) return null;
  if (frame === fe?.host?.cGVar?.redeem) return frame;
  return frame.constructor?.name === 'Redeem' && typeof frame.physicalKey === 'function' ? frame : null;
}

const keyMask = (/** @type {any} */ event) => {
  const k = event.key;
  if (k === 'Escape' || k === 'Backspace' || k === 'Clear' || k === 'CLR') return 0x80000; // MENU_KEY.CANCEL
  if (k === 'Enter' || k === ' ' || event.code === 'Digit5' || event.code === 'Numpad5') return 0x10; // MENU_KEY.OK
  if (k === 'ArrowUp') return 1;
  if (k === 'ArrowDown') return 2;
  if (k === 'ArrowLeft') return 4;
  if (k === 'ArrowRight') return 8;
  return null;
};

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas the 400x240 game canvas
 * @param {HTMLElement} o.shell the pack-4 shell element (holds the mirror)
 * @param {(path: string) => Promise<object>} o.fetchJson
 * @param {object|null} o.font native MX font
 * @param {object} o.services { fs, game, csv, loadDataFile } device facades
 * @param {object} o.hooks page seams: sound(entry), exit(), vibrate(ms), optionsRead(), optionsWrite(bytes), external(id, ctl),
 *   onFrame(name, frame), periodChanged(periodMs), isCurrent(), error(error), openUrl(url, kind), episodeBuyReturn()
 */
export function createFrontMount(/** @type {any} */ { canvas, shell, fetchJson, font = null, services = {}, hooks = {}, gf = null, inv = null, renderer = null, gesture = createGestureGate(), lcd = { w: 400, h: 240 }, now = () => performance.now() }) {
  const activeRenderer = renderer
    ?? (canvas ? (getRop4RendererForCanvas(canvas) ?? new Rop4Renderer(canvas, { width: lcd.w, height: lcd.h })) : null);
  /** @type {any} */ const S = {
    canvas, shell, fetchJson, font, services, hooks, gf, inv, lcd, now, gesture, activeRenderer,
    fe: null, ensurePromise: null, timer: null, active: false, layout: null, lastSig: '', frameRef: null,
    rgba: null, episodeModal: null, episodeBase: null,
    listeners: [], redeemHeldKeys: new Set(), mirrorNodes: [],
    keyTarget: typeof document !== 'undefined' ? document : globalThis,
    controller: null, onDown: null, onMove: null, onUp: null, onKeyDown: null, onKeyUp: null,
  };
  const controller = createFrontMountController(S);
  S.controller = controller;
  attachFrontMountHandlers(S);
  return controller;
}

function fmInputLive(/** @type {any} */ S) {
  return S.active && S.fe !== null && (S.hooks.inputLive?.() ?? true)
    && (typeof document === 'undefined' || document.hidden !== true);
}

function fmDeliverTouchUp(/** @type {any} */ S, /** @type {any} */ entry) {
  if (!S.active || !S.fe) return;
  fmFeedPointer(S, 'release', entry.x, entry.y);
  fmDispatchRequests(S);
}

function fmCancelTouches(/** @type {any} */ S) {
  for (const entry of S.gesture.cancel()) fmDeliverTouchUp(S, entry);
}

async function fmEnsure(/** @type {any} */ S) {
  if (S.fe) return S.fe;
  if (!S.ensurePromise) {
    S.ensurePromise = createFrontEnd({ fetchJson: S.fetchJson, root: 'assets4', font: S.font, now: S.now,
      services: { ...S.services, networkError: (/** @type {any} */ error) => S.hooks.error?.(error) }, lcd: S.lcd, factories: { [FRAME.GAME]: createGameHud } })
      .then((/** @type {any} */ created) => {
        created.host.gf = S.gf;
        created.host.inv = S.inv; // the Item / Cursor / GameData seam of the Inventory frame (src/game/rop4/invseam4.js)
        S.fe = created;
        return created;
      })
      .catch((/** @type {any} */ err) => {
        S.ensurePromise = null;
        throw err;
      });
  }
  return S.ensurePromise;
}

function fmPoint(/** @type {any} */ S, /** @type {any} */ event) {
  return touchPoint(event.clientX, event.clientY, S.canvas.getBoundingClientRect(), Number(S.canvas.width) || S.lcd.w, Number(S.canvas.height) || S.lcd.h);
}

// EventMgr's BigPopup consumes the host touch cells directly. The HUD stays
// frozen while op22 owns this modal, including during its network replies.
function fmFeedPointer(/** @type {any} */ S, /** @type {any} */ kind, /** @type {any} */ x, /** @type {any} */ y) {
  if (S.episodeModal) {
    if (S.episodeModal.active && ['press', 'release', 'drag'].includes(kind)) {
      S.fe.host.cVar[kind] = { x, y, flags: 0 };
    }
  } else S.fe.pointer(kind, x, y);
}

function fmPaintNow(/** @type {any} */ S) {
  const canvas = S.canvas;
  const lcd = S.lcd;
  if (!S.fe) return;
  if (S.activeRenderer && typeof S.fe.paintFb === 'function') {
    if (S.episodeModal) {
      S.activeRenderer.restoreSnapshot('episode');
      const g = S.fe.host.gfx;
      g.reset();
      S.episodeModal.draw(g);
      S.fe.paintOverFb(S.activeRenderer.fb, g.ops);
      S.activeRenderer.present();
    } else {
      S.fe.paintFb(S.activeRenderer.fb);
      S.activeRenderer.present();
    }
    return;
  }
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return;
  if (!S.rgba) S.rgba = new Uint8ClampedArray(lcd.w * lcd.h * 4);
  if (S.episodeModal) {
    S.rgba.set(S.episodeBase);
    const g = S.fe.host.gfx;
    g.reset();
    S.episodeModal.draw(g);
    S.fe.paintOver(S.rgba, g.ops);
  } else S.fe.paint(S.rgba);
  if (typeof ImageData === 'function') ctx.putImageData(new ImageData(S.rgba, lcd.w, lcd.h), 0, 0);
  else { const img = ctx.createImageData(lcd.w, lcd.h); img.data.set(S.rgba); ctx.putImageData(img, 0, 0); }
}

function fmDispatchRequests(/** @type {any} */ S) {
  for (const req of [...S.fe.takeRequests(), ...S.fe.host.takeRequests()]) {
    const [kind, a, b, c] = req;
    switch (kind) {
      case 'PlaySound': S.hooks.sound?.({ kind, id: a, loop: b, arg: c }); break;
      case 'StopSound': case 'SM_Pause': case 'SM_Resume': case 'PlayGameBgMusic': S.hooks.sound?.({ kind }); break;
      case 'Vibrate': S.hooks.vibrate?.(a); break;
      case 'Exit': S.hooks.exit?.(); break;
      case 'FS_SaveOptionData': S.hooks.optionsWrite?.([...S.fe.host.options]); break;
      case 'SetMaxFPS': fmSchedule(S); S.hooks.periodChanged?.(S.fe.periodMs); break;
      case 'ExternalFrame': S.hooks.external?.(a, S.controller); break;
      default: break; // Network_* / Patch_* have already been dispatched through host.network's local result boundary.
    }
  }
}

function fmClearMirror(/** @type {any} */ S) {
  for (const b of S.mirrorNodes.splice(0)) b.remove();
  S.lastSig = '';
}

function fmSyncMirror(/** @type {any} */ S) {
  const frame = S.episodeModal ? { constructor: EpisodeBuy4, popupOn: S.episodeModal.active, popup: S.episodeModal.popup } : S.fe.frame;
  if (!frame) { fmClearMirror(S); return; }
  const entries = mirrorEntries(frame, S.lcd);
  const cr = S.canvas.getBoundingClientRect();
  const sig = `${frame.constructor.name}|${Math.round(cr.left)},${Math.round(cr.top)},${Math.round(cr.width)}|${entries.map((/** @type {any} */ e) => `${e.comp}.${e.j}@${e.rect.x},${e.rect.y},${e.rect.w},${e.rect.h}`).join(';')}`;
  if (sig === S.lastSig) return;
  S.lastSig = sig;
  fmClearMirror(S);
  S.lastSig = sig;
  const w = Number(S.canvas.width) || S.lcd.w;
  const h = Number(S.canvas.height) || S.lcd.h;
  const head = document.createElement('p');
  head.setAttribute('data-rop4-mirror', 'head');
  head.textContent = `검은방 4 — ${frame.constructor.name}`;
  head.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;margin:0;';
  S.shell.appendChild(head);
  S.mirrorNodes.push(head);
  const { scale, marginX, marginY } = rop4RectProjection(cr, w, h);
  for (const e of entries) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = e.label;
    b.setAttribute('aria-label', e.label);
    b.setAttribute('data-rop4-control', e.label);
    b.setAttribute('data-rop4-mirror', `${e.comp}.${e.j}`);
    b.tabIndex = 0;
    b.style.cssText = `position:fixed;left:${cr.left + marginX + e.rect.x * scale}px;top:${cr.top + marginY + e.rect.y * scale}px;width:${Math.max(1, e.rect.w * scale)}px;height:${Math.max(1, e.rect.h * scale)}px;`
      + 'opacity:0;margin:0;padding:0;border:0;background:transparent;font-size:1px;cursor:pointer;touch-action:none;z-index:5;';
    b.addEventListener('pointerdown', S.onDown);
    b.addEventListener('pointermove', S.onMove);
    b.addEventListener('pointerup', S.onUp);
    b.addEventListener('pointercancel', S.onUp);
    b.addEventListener('click', (/** @type {any} */ ev) => {
      // keyboard activation (Enter / Space): a press + release at the zone centre
      if (ev.detail || !fmInputLive(S)) return;
      const x = e.rect.x + (e.rect.w >> 1);
      const y = e.rect.y + (e.rect.h >> 1);
      fmFeedPointer(S, 'press', x, y); fmFeedPointer(S, 'release', x, y);
      fmDispatchRequests(S);
    });
    S.shell.appendChild(b);
    S.mirrorNodes.push(b);
  }
}

// a throwing frame handler must never escape from the pointer / key listener (tick() reports through the same hook)
function fmGuarded(/** @type {any} */ S, /** @type {any} */ fn) {
  return (/** @type {any} */ event) => { try { fn(S, event); } catch (error) { S.hooks.error?.(error); } };
}

function fmOnDownRaw(/** @type {any} */ S, /** @type {any} */ event) {
  if (!fmInputLive(S) || event.button > 0) return;
  S.layout?.sample();
  event.preventDefault?.();
  const p = fmPoint(S, event);
  const admission = S.gesture.pointerDown(event, p.x, p.y);
  for (const entry of admission.flushed) fmDeliverTouchUp(S, entry);
  if (!admission.admitted) return;
  try { event.target.setPointerCapture?.(event.pointerId); } catch { /* expected: pointer capture is optional where unsupported */ }
  fmFeedPointer(S, 'press', p.x, p.y);
  fmDispatchRequests(S);
}

function fmOnMoveRaw(/** @type {any} */ S, /** @type {any} */ event) {
  if (!fmInputLive(S)) return;
  S.layout?.sample();
  const p = fmPoint(S, event);
  if (!S.gesture.pointerMove(event, p.x, p.y).deliver) return;
  fmFeedPointer(S, 'drag', p.x, p.y);
  fmDispatchRequests(S);
}

function fmOnUpRaw(/** @type {any} */ S, /** @type {any} */ event) {
  if (!fmInputLive(S)) return;
  if (event.type === 'pointercancel') { fmCancelTouches(S); return; }
  if (!S.gesture.pointerUp(event).deliver) return;
  fmDeliverTouchUp(S, fmPoint(S, event));
}

function fmOnKeyDownRaw(/** @type {any} */ S, /** @type {any} */ event) {
  if (!fmInputLive(S)) return;
  // v6 lambda188 (@0x3cea8) drops key DOWN/UP while a pause is requested.
  if (typeof document !== 'undefined' && document.hidden === true) return;
  // [P4-G06] in Redeem keypad mode, physical character keys type into the
  // keypad directly (before the native-mask early-out: letters/digits have
  // no MENU_KEY mask) and are never delivered as OK/CANCEL to the frame.
  if (!S.episodeModal && !event.repeat) {
    const redeem = redeemKeyFrame(S.fe);
    if (redeem && redeem.physicalKey(event.key, event.code ?? null)) {
      S.redeemHeldKeys.add(`${event.key}|${event.code ?? ''}`);
      event.preventDefault?.(); event.stopImmediatePropagation?.();
      fmDispatchRequests(S);
      return;
    }
  }
  const code = keyMask(event);
  if (code === null || event.repeat) return;
  if (S.episodeModal) {
    if (code === 0x80000) {
      S.episodeModal.back();
      event.preventDefault?.(); event.stopImmediatePropagation?.();
    }
    return;
  }
  // the native key handlers of the front end: MenuFrame honours CANCEL only (IsCancelKey @0xabccc); the others are `bx lr`
  S.fe.key('press', code);
  fmDispatchRequests(S);
  if (code === 0x80000) { event.preventDefault?.(); event.stopImmediatePropagation?.(); }
}

function fmOnKeyUpRaw(/** @type {any} */ S, /** @type {any} */ event) {
  if (!fmInputLive(S)) return;
  // v6 lambda188 (@0x3cea8): a hidden key UP is dropped, never delivered.
  if (typeof document !== 'undefined' && document.hidden === true) return;
  // [P4-G06] a keyup whose keydown Redeem consumed never reaches fe.key.
  const heldId = `${event.key}|${event.code ?? ''}`;
  if (!S.episodeModal && S.redeemHeldKeys.has(heldId)) { S.redeemHeldKeys.delete(heldId); return; }
  const code = keyMask(event);
  if (code === null) return;
  if (S.episodeModal) return;
  S.fe.key('release', code);
  fmDispatchRequests(S);
}

function attachFrontMountHandlers(/** @type {any} */ S) {
  S.onDown = fmGuarded(S, fmOnDownRaw);
  S.onMove = fmGuarded(S, fmOnMoveRaw);
  S.onUp = fmGuarded(S, fmOnUpRaw);
  S.onKeyDown = fmGuarded(S, fmOnKeyDownRaw);
  S.onKeyUp = fmGuarded(S, fmOnKeyUpRaw);
}

function fmTick(/** @type {any} */ S) {
  if (!S.active || !S.fe) return;
  if (S.hooks.isCurrent && !S.hooks.isCurrent()) { fmStop(S); return; }
  if (!fmInputLive(S)) return;
  try {
    if (S.episodeModal) {
      S.episodeModal.touchProc();
      fmDispatchRequests(S);
      if (!S.episodeModal.active) {
        fmStop(S);
        delete S.canvas.dataset.rop4Front;
        S.hooks.episodeBuyReturn?.();
        return;
      }
      fmPaintNow(S);
      fmSyncMirror(S);
      return;
    }
    S.fe.tick();
    fmDispatchRequests(S);
    if (!S.active) return;
    const top = S.fe.frame;
    if (top && top === fmHudFrame(S)) { // ReturnFrame landed on the GameFrame: the page owns the screen again
      fmStop(S);
      delete S.canvas.dataset.rop4Front;
      S.hooks.gameReturn?.();
      return;
    }
    fmPaintNow(S);
    const f = S.fe.frame;
    if (f !== S.frameRef) {
      S.frameRef = f;
      S.hooks.onFrame?.(f ? f.constructor.name : null, f);
    }
    fmSyncMirror(S);
  } catch (error) {
    S.hooks.error?.(error);
  }
}

function fmAttach(/** @type {any} */ S) {
  const add = (/** @type {any} */ target, /** @type {any} */ type, /** @type {any} */ fn, /** @type {any} */ opt = undefined) => { target.addEventListener(type, fn, opt); S.listeners.push([target, type, fn, opt]); };
  add(S.canvas, 'pointerdown', S.onDown);
  add(S.canvas, 'pointermove', S.onMove);
  add(S.canvas, 'pointerup', S.onUp);
  add(S.canvas, 'pointercancel', S.onUp);
  // GameSurface is the whole screen: a touch on a letterbox bar (the page background around the 400x240 box) lands on the nearest edge
  // pixel (onTouchEvent clamps to [0, 399] x [0, 239]); touchPoint() already clamps, so the bars feed the same handlers.
  if (typeof document !== 'undefined' && (/** @type {any} */ (document)).addEventListener) {
    const onBar = (/** @type {any} */ fn) => (/** @type {any} */ event) => {
      const t = event.target;
      if (t === S.canvas || !(t === document.body || t === document.documentElement || t?.classList?.contains?.('stage'))) return;
      fn(event);
    };
    add(document, 'pointerdown', onBar(S.onDown));
    add(document, 'pointermove', onBar(S.onMove));
    add(document, 'pointerup', onBar(S.onUp));
    add(document, 'pointercancel', onBar(S.onUp));
  }
  add(S.keyTarget, 'keydown', S.onKeyDown, true);
  add(S.keyTarget, 'keyup', S.onKeyUp, true);
  if (typeof window !== 'undefined') add(window, 'resize', () => { S.lastSig = ''; });
}

function fmSchedule(/** @type {any} */ S) {
  if (S.timer !== null) clearInterval(S.timer);
  S.timer = S.active ? setInterval(() => fmTick(S), S.fe ? S.fe.periodMs : 33) : null;
  if (S.timer !== null && typeof S.timer === 'object') S.timer.unref?.(); // node hosts (tests): never keep the process alive
}

function fmStop(/** @type {any} */ S) {
  S.active = false;
  S.layout?.disconnect();
  S.layout = null;
  if (S.timer !== null) { clearInterval(S.timer); S.timer = null; }
  fmClearMirror(S);
  for (const [target, type, fn, opt] of S.listeners.splice(0)) target.removeEventListener(type, fn, opt);
  S.episodeModal = null;
  S.episodeBase = null;
  S.activeRenderer?.clearSnapshot?.('episode');
}

/** The GameFrame HUD at the bottom of the frame stack (GameImpl ChangeFrame(1, 2) created it), or null. */
function fmHudFrame(/** @type {any} */ S) {
  let f = S.fe?.host.frame ?? null;
  while (f && f.prev) f = f.prev;
  return f && f.constructor.name === 'GameHud' ? f : null;
}

/** Own the canvas + input: run the frame loop (title / menu / pushed frames). */
function fmActivate(/** @type {any} */ S) {
  if (S.active) {
    // Idempotent re-entry (e.g. repeated resume()): keep the single listener set
    // and layout observer intact rather than stacking duplicates or leaking them.
    S.frameRef = null;
    S.canvas.dataset.rop4Front = '1';
    S.shell.hidden = false;
    fmSchedule(S);
    fmTick(S);
    return;
  }
  S.active = true;
  S.layout = observeHostLayout(S.canvas, () => {
    if (fmInputLive(S)) fmCancelTouches(S);
    S.lastSig = '';
  });
  S.frameRef = null;
  S.canvas.dataset.rop4Front = '1';
  fmAttach(S);
  S.shell.hidden = false;
  fmSchedule(S);
  fmTick(S);
}

function createFrontMountController(/** @type {any} */ S) {
  return {
    deliverTouchUp: (/** @type {any} */ entry) => fmDeliverTouchUp(S, entry),
    cancelTouches: () => fmCancelTouches(S),
    /** @this {any} */ get active() { return S.active; },
    /** @this {any} */ get frameName() { return S.episodeModal ? 'EpisodeBuy4' : S.fe?.frame ? S.fe.frame.constructor.name : null; },
    /** @this {any} */ get episodeBuy() { return S.episodeModal; },
    /** @this {any} */ get fe() { return S.fe; },
    /** Present the native op22 modal over the current room; the frame stack does not change. */
    /** @this {any} */ async presentEpisodeBuy(/** @type {any} */ session) {
      if (S.episodeModal?.session === session && S.episodeModal.active) return true;
      await fmEnsure(S);
      if (S.episodeModal?.session === session && S.episodeModal.active) return true;
      if (session.wait !== 'episodebuy' || !session.epBuy4) return false;
      if (S.active) fmStop(S);
      if (S.activeRenderer) S.activeRenderer.captureSnapshot('episode');
      else {
        const ctx = typeof S.canvas.getContext === 'function' ? S.canvas.getContext('2d') : null;
        S.episodeBase = ctx?.getImageData?.(0, 0, S.lcd.w, S.lcd.h)?.data.slice()
          ?? S.rgba?.slice() ?? new Uint8ClampedArray(S.lcd.w * S.lcd.h * 4);
      }
      S.fe.host.touchInitAll();
      S.episodeModal = new EpisodeBuy4(S.fe.host, session);
      S.episodeModal.open();
      S.canvas.dataset.rop4Phase = FRONT_PHASE.EpisodeBuy4;
      fmActivate(S);
      return true;
    },
    /** Start (or restart) the front end on frame `idx` (1 = title, 0 = main menu). */
    /** @this {any} */ async show(/** @type {any} */ idx = FRAME.TITLE) {
      await fmEnsure(S);
      if (S.active) fmStop(S);
      const o = S.hooks.optionsRead?.();
      if (Array.isArray(o) && o.length === 11) for (let i = 0; i < 11; i += 1) S.fe.host.options[i] = o[i] & 0xff;
      S.fe.host.optionAllSetting(); // FS_Option_All_Setting @0x8cdc4: the stored speed byte re-times the loop before the first tick
      S.fe.host.cGVar.f0a = 0;
      S.fe.start(idx);
      fmActivate(S);
    },
    /** Leave the front end (the game, a page-owned screen, ...): the frame stack stays, `resume()` re-enters it. */
    /** @this {any} */ suspend() {
      fmStop(S);
      delete S.canvas.dataset.rop4Front;
    },
    /** Continue after a page-owned screen handed control back: ReturnFrame, then run again. */
    /** @this {any} */ async resume(/** @type {any} */ { popTo = true } = {}) {
      if (!S.fe) return;
      if (popTo) S.fe.host.changeFrame(3, 0);
      fmActivate(S);
    },
    /**
     * The in-game HUD (GameFrame, UI scene 0): the frame the title's NewLoad created with ChangeFrame(1, 2). The page owns the room
     * and the canvas while it is the top frame; it forwards pointer events (`hud.pointer`), runs one native frame per applied FPS period
     * (`hud.tick`: GameImpl::update + draw, the HUD draw list comes back) and composites the list over its room frame
     * (`hud.paintOver`). A frame the HUD pushes (ChangeFrame(2, x): Option / Help / save slots / the collection frames ...) takes the
     * canvas through the ordinary frame loop and hands it back with ReturnFrame (`hooks.gameReturn`).
     */
    hud: {
      /** @this {any} */ get frame() { return fmHudFrame(S); },
      /** The HUD is the top frame (no pushed frame owns the screen). */
      /** @this {any} */ get live() { return !S.active && S.fe !== null && fmHudFrame(S) !== null && S.fe.frame === fmHudFrame(S); },
      /** One native frame of the HUD; null when a pushed frame took over (the loop then runs it). */
      /** @this {any} */ tick() {
        if (!S.fe) return null;
        const h = fmHudFrame(S);
        if (!h || S.fe.frame !== h) return null;
        const ops = S.fe.tick();
        fmDispatchRequests(S);
        if (S.fe.frame !== h) { fmActivate(S); return null; }
        return ops;
      },
      /** @this {any} */ pointer(/** @type {any} */ kind, /** @type {any} */ x, /** @type {any} */ y) {
        if (!S.fe) return;
        S.fe.pointer(kind, x, y);
        fmDispatchRequests(S);
        if (S.fe.frame !== fmHudFrame(S) && !S.active) fmActivate(S);
      },
      /** @this {any} */ paintOver(/** @type {any} */ rgbaFrame, /** @type {any} */ ops) { S.fe.paintOver(rgbaFrame, ops); },
      /** @this {any} */ paintOverFb(/** @type {any} */ fb, /** @type {any} */ ops) { S.fe.paintOverFb(fb, ops); },
      /** A page-owned frame the HUD pushed (inventory, ...) closed: ReturnFrame onto the GameFrame. */
      /** @this {any} */ popExternal() {
        if (!S.fe) return;
        S.fe.host.changeFrame(3, 0);
        S.fe.host.framemgrProc();
        fmDispatchRequests(S);
      },
    },
    stop: () => fmStop(S),
  };
}
