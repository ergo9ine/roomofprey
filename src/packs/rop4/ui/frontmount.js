/**
 * Browser mount of the pack-4 front end (src/ui/rop4/frontend.js): the title / main menu / game start / slot picker / options /
 * help / save-slot frames run as the shipped GameImpl frame manager and are painted straight onto the 400x240 canvas (the draw
 * list of every native frame through the byte-exact 565 painter). Nothing else owns the screen while a frame is up.
 *
 *  - one native frame per period of `SDKConfig::setMaxFPS` (fresh 30 fps = 33 ms; `SetMaxFPS` requests re-time the loop, as
 *    SDKMIDlet::run @0x741c0 does with 1000 / fps);
 *  - pointer / key input is forwarded as `GameImpl::appPointer* / appKey*` (the host latches and the frame handles it at the start of
 *    its next update); the touch point is `(int)((raw - margin) / touchScale)` clamped to the surface
 *    (v6 197 @0x3c878 admission; browser-adaptive projection uses the current canvas rect);
 *  - platform requests of the frames (PlaySound / StopSound / SM_Pause / SM_Resume / PlayGameBgMusic / Vibrate / Exit /
 *    FS_SaveOptionData / RotateFramebuffer / ExternalFrame ...) are handed to the page's `hooks`;
 *  - an accessibility / automation mirror: transparent buttons exactly over the native collision rectangles of the live frame
 *    (`data-rop4-control`), forwarding pointer events to the same input path - no zone exists that the native frame does not have.
 *
 * Pure DOM-free logic lives in `frontLabel` / `mirrorEntries` / `touchPoint` (unit tested); the DOM glue takes everything it needs
 * from its arguments.
 */
import { createFrontEnd } from './frontend.js';
import { FRAME } from './framehost.js';
import { createGameHud } from './frames/gamehud.js';
import { EpisodeBuy4 } from './episode-buy.js';
import { Rop4Renderer, getRop4RendererForCanvas } from '../render/index.js';
import { createGestureGate, observeHostLayout } from '../../../ui/gesture-gate.js';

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

export function frontLabel(frameName, comp, j) {
  const named = LABELS[frameName]?.[`${comp}.${j}`];
  if (named) return named;
  const cell = CELL_BASE[frameName];
  if (cell && comp >= cell[0] && comp <= cell[1]) return `${cell[2]} ${comp - cell[0] + 1}`;
  return `${frameName} ${comp}.${j}`;
}

/** Map native modal fields once at the browser boundary, without page-local aliases. */
export function activePopup(frame) {
  const dsp = frame?.host?.dsp;
  if (dsp?.getPopup?.() && typeof dsp.pop?.checkTouchPosition === 'function') return dsp.pop;
  const on = frame.popupOn ?? frame.popupFlag
    ?? (typeof frame.inputMode === 'number' && (frame.inputMode === 2 || frame.popupState === 11));
  const popup = frame.popup ?? frame.pop;
  return on && typeof popup?.checkTouchPosition === 'function' ? popup : null;
}

/** The live tap zones of a frame (UICore::touch candidates: activated or single, collision on, at least one rectangle). */
export function mirrorEntries(frame, screen = { w: 400, h: 240 }) {
  const ui = frame.ui;
  const out = [];
  const name = frame.constructor.name;
  // Native modal handlers consume touches before the underlying component handlers.
  const pp = activePopup(frame);
  if (pp) {
    const m = pp.mode;
    const rect = (dx, dy) => ({ x: pp.x + dx, y: pp.y + dy, w: 0x30, h: 0x20 });
    if (m === 0 || m === 3) {
      return [{ comp: -1, j: 0, label: '예', rect: rect(-0x33, 0x21) }, { comp: -1, j: 1, label: '아니오', rect: rect(0xc, 0x21) }];
    }
    if (m === 1) return [{ comp: -1, j: 0, label: '확인', rect: rect(-0x12, 0x1e) }];
    return [];
  }
  // TitleFrame::TouchProc @0xcdb34 reacts to ANY release (no component): the whole surface is its zone
  if (frame.constructor.name === 'TitleFrame') {
    return [{ comp: 0, j: 0, label: frontLabel('TitleFrame', 0, 0), rect: { x: 0, y: 0, w: screen.w, h: screen.h } }];
  }
  for (let i = 0; i < ui.size; i += 1) {
    const c = ui.comp(i);
    if (!(c.activated || c.single) || !c.collision || c.frames.length <= 0) continue;
    // hidden popup components stay hit-testable natively but their handlers return (GameStart state 0 / NewLoad no popup)
    if (name === 'GameStart' && (frame.state === 1 ? ![6, 7, 8].includes(i) : [5, 6, 7, 8].includes(i))) continue;
    if (name === 'SelSaveSlotFrame' && (frame.warn ? ![8, 9, 10].includes(i) : [8, 9, 10].includes(i))) continue;
    if (name === 'NewLoad' && (frame.popup ? ![8, 9, 10].includes(i) : [8, 9, 10].includes(i))) continue;
    // CollectDetail with a zoomed picture: every release but comp 14's is swallowed (CollectDetail::onReleasedComponent @0x54140)
    if (name === 'CollectDetail' && frame.zoom && i !== 14) continue;
    for (let j = 0; j < c.frames.length; j += 1) {
      const r = ui.collisionRect(i, j);
      if (r.w < 0 || r.h <= 0) continue; // Event_Collision_Check @0xd0150 never hits a rectangle without height (y + h >= py > y)
      out.push({ comp: i, j, label: frontLabel(name, i, j), rect: { x: r.x, y: r.y, w: r.w, h: r.h } });
    }
  }
  return out;
}

/** Compute aspect-ratio-preserving letterbox projection from client rect to logical w x h surface. */
function rop4RectProjection(rect, w, h) {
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
export function touchPoint(clientX, clientY, rect, w, h) {
  const { scale, marginX, marginY } = rop4RectProjection(rect, w, h);
  const x = Math.max(0, Math.min(w - 1, Math.trunc((clientX - rect.left - marginX) / scale)));
  const y = Math.max(0, Math.min(h - 1, Math.trunc((clientY - rect.top - marginY) / scale)));
  return { x, y };
}

/**
 * [P4-G06] The live Redeem keypad frame when the front end's top frame is
 * Redeem (frame 29) in keypad mode — the only frame that consumes physical
 * character keys. Identity is the `cGVar.redeem` cell `createRedeem` stores
 * (`CreateFrame @0x98338`), with the class-name arm for harnesses.
 * @param {any} fe @returns {any|null}
 */
export function redeemKeyFrame(fe) {
  const frame = fe?.frame ?? null;
  if (!frame) return null;
  if (frame === fe?.host?.cGVar?.redeem) return frame;
  return frame.constructor?.name === 'Redeem' && typeof frame.physicalKey === 'function' ? frame : null;
}

const keyMask = (event) => {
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
export function createFrontMount({ canvas, shell, fetchJson, font = null, services = {}, hooks = {}, gf = null, inv = null, renderer = null, gesture = createGestureGate(), lcd = { w: 400, h: 240 }, now = () => performance.now() }) {
  const activeRenderer = renderer
    ?? (canvas ? (getRop4RendererForCanvas(canvas) ?? new Rop4Renderer(canvas, { width: lcd.w, height: lcd.h })) : null);
  let fe = null;
  let ensurePromise = null;
  let timer = null;
  let active = false;
  let layout = null;
  let lastSig = '';
  let frameRef = null;
  let rgba = null;
  let episodeModal = null;
  let episodeBase = null;
  const listeners = [];
  const redeemHeldKeys = new Set(); // [P4-G06] physical keys consumed by Redeem on keydown (their keyup must not reach fe.key)
  const keyTarget = typeof document !== 'undefined' ? document : globalThis;
  const inputLive = () => active && fe !== null && (hooks.inputLive?.() ?? true)
    && (typeof document === 'undefined' || document.hidden !== true);
  const deliverTouchUp = entry => {
    if (!active || !fe) return;
    feedPointer('release', entry.x, entry.y);
    dispatchRequests();
  };
  const cancelTouches = () => {
    for (const entry of gesture.cancel()) deliverTouchUp(entry);
  };

  const ensure = async () => {
    if (fe) return fe;
    if (!ensurePromise) {
      ensurePromise = createFrontEnd({ fetchJson, root: 'assets4', font, now,
        services: { ...services, networkError: error => hooks.error?.(error) }, lcd, factories: { [FRAME.GAME]: createGameHud } })
        .then((created) => {
          created.host.gf = gf;
          created.host.inv = inv; // the Item / Cursor / GameData seam of the Inventory frame (src/game/rop4/invseam4.js)
          fe = created;
          return created;
        })
        .catch((err) => {
          ensurePromise = null;
          throw err;
        });
    }
    return ensurePromise;
  };

  const point = (event) => touchPoint(event.clientX, event.clientY, canvas.getBoundingClientRect(), Number(canvas.width) || lcd.w, Number(canvas.height) || lcd.h);

  // EventMgr's BigPopup consumes the host touch cells directly. The HUD stays
  // frozen while op22 owns this modal, including during its network replies.
  const feedPointer = (kind, x, y) => {
    if (episodeModal) {
      if (episodeModal.active && ['press', 'release', 'drag'].includes(kind)) {
        fe.host.cVar[kind] = { x, y, flags: 0 };
      }
    } else fe.pointer(kind, x, y);
  };

  const paintNow = () => {
    if (!fe) return;
    if (activeRenderer && typeof fe.paintFb === 'function') {
      if (episodeModal) {
        activeRenderer.restoreSnapshot('episode');
        const g = fe.host.gfx;
        g.reset();
        episodeModal.draw(g);
        fe.paintOverFb(activeRenderer.fb, g.ops);
        activeRenderer.present();
      } else {
        fe.paintFb(activeRenderer.fb);
        activeRenderer.present();
      }
      return;
    }
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return;
    if (!rgba) rgba = new Uint8ClampedArray(lcd.w * lcd.h * 4);
    if (episodeModal) {
      rgba.set(episodeBase);
      const g = fe.host.gfx;
      g.reset();
      episodeModal.draw(g);
      fe.paintOver(rgba, g.ops);
    } else fe.paint(rgba);
    if (typeof ImageData === 'function') ctx.putImageData(new ImageData(rgba, lcd.w, lcd.h), 0, 0);
    else { const img = ctx.createImageData(lcd.w, lcd.h); img.data.set(rgba); ctx.putImageData(img, 0, 0); }
  };

  const dispatchRequests = () => {
    for (const req of [...fe.takeRequests(), ...fe.host.takeRequests()]) {
      const [kind, a, b, c] = req;
      switch (kind) {
        case 'PlaySound': hooks.sound?.({ kind, id: a, loop: b, arg: c }); break;
        case 'StopSound': case 'SM_Pause': case 'SM_Resume': case 'PlayGameBgMusic': hooks.sound?.({ kind }); break;
        case 'Vibrate': hooks.vibrate?.(a); break;
        case 'Exit': hooks.exit?.(); break;
        case 'FS_SaveOptionData': hooks.optionsWrite?.([...fe.host.options]); break;
        case 'SetMaxFPS': schedule(); hooks.periodChanged?.(fe.periodMs); break;
        case 'ExternalFrame': hooks.external?.(a, controller); break;
        default: break; // Network_* / Patch_* have already been dispatched through host.network's local result boundary.
      }
    }
  };

  const mirrorNodes = [];
  const clearMirror = () => {
    for (const b of mirrorNodes.splice(0)) b.remove();
    lastSig = '';
  };

  const syncMirror = () => {
    const frame = episodeModal ? { constructor: EpisodeBuy4, popupOn: episodeModal.active, popup: episodeModal.popup } : fe.frame;
    if (!frame) { clearMirror(); return; }
    const entries = mirrorEntries(frame, lcd);
    const cr = canvas.getBoundingClientRect();
    const sig = `${frame.constructor.name}|${Math.round(cr.left)},${Math.round(cr.top)},${Math.round(cr.width)}|${entries.map((e) => `${e.comp}.${e.j}@${e.rect.x},${e.rect.y},${e.rect.w},${e.rect.h}`).join(';')}`;
    if (sig === lastSig) return;
    lastSig = sig;
    clearMirror();
    lastSig = sig;
    const w = Number(canvas.width) || lcd.w;
    const h = Number(canvas.height) || lcd.h;
    const head = document.createElement('p');
    head.setAttribute('data-rop4-mirror', 'head');
    head.textContent = `검은방 4 — ${frame.constructor.name}`;
    head.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;margin:0;';
    shell.appendChild(head);
    mirrorNodes.push(head);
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
      b.addEventListener('pointerdown', onDown);
      b.addEventListener('pointermove', onMove);
      b.addEventListener('pointerup', onUp);
      b.addEventListener('pointercancel', onUp);
      b.addEventListener('click', (ev) => {
        // keyboard activation (Enter / Space): a press + release at the zone centre
        if (ev.detail || !inputLive()) return;
        const x = e.rect.x + (e.rect.w >> 1);
        const y = e.rect.y + (e.rect.h >> 1);
        feedPointer('press', x, y); feedPointer('release', x, y);
        dispatchRequests();
      });
      shell.appendChild(b);
      mirrorNodes.push(b);
    }
  };

  // a throwing frame handler must never escape from the pointer / key listener (tick() reports through the same hook)
  const guarded = (fn) => (event) => { try { fn(event); } catch (error) { hooks.error?.(error); } };
  const onDownRaw = (event) => {
    if (!inputLive() || event.button > 0) return;
    layout?.sample();
    event.preventDefault?.();
    const p = point(event);
    const admission = gesture.pointerDown(event, p.x, p.y);
    for (const entry of admission.flushed) deliverTouchUp(entry);
    if (!admission.admitted) return;
    try { event.target.setPointerCapture?.(event.pointerId); } catch { /* optional */ }
    feedPointer('press', p.x, p.y);
    dispatchRequests();
  };
  const onMoveRaw = (event) => {
    if (!inputLive()) return;
    layout?.sample();
    const p = point(event);
    if (!gesture.pointerMove(event, p.x, p.y).deliver) return;
    feedPointer('drag', p.x, p.y);
    dispatchRequests();
  };
  const onUpRaw = (event) => {
    if (!inputLive()) return;
    if (event.type === 'pointercancel') { cancelTouches(); return; }
    if (!gesture.pointerUp(event).deliver) return;
    deliverTouchUp(point(event));
  };
  const onKeyDownRaw = (event) => {
    if (!inputLive()) return;
    // v6 lambda188 (@0x3cea8) drops key DOWN/UP while a pause is requested.
    if (typeof document !== 'undefined' && document.hidden === true) return;
    // [P4-G06] in Redeem keypad mode, physical character keys type into the
    // keypad directly (before the native-mask early-out: letters/digits have
    // no MENU_KEY mask) and are never delivered as OK/CANCEL to the frame.
    if (!episodeModal && !event.repeat) {
      const redeem = redeemKeyFrame(fe);
      if (redeem && redeem.physicalKey(event.key, event.code ?? null)) {
        redeemHeldKeys.add(`${event.key}|${event.code ?? ''}`);
        event.preventDefault?.(); event.stopImmediatePropagation?.();
        dispatchRequests();
        return;
      }
    }
    const code = keyMask(event);
    if (code === null || event.repeat) return;
    if (episodeModal) {
      if (code === 0x80000) {
        episodeModal.back();
        event.preventDefault?.(); event.stopImmediatePropagation?.();
      }
      return;
    }
    // the native key handlers of the front end: MenuFrame honours CANCEL only (IsCancelKey @0xabccc); the others are `bx lr`
    fe.key('press', code);
    dispatchRequests();
    if (code === 0x80000) { event.preventDefault?.(); event.stopImmediatePropagation?.(); }
  };
  const onKeyUpRaw = (event) => {
    if (!inputLive()) return;
    // v6 lambda188 (@0x3cea8): a hidden key UP is dropped, never delivered.
    if (typeof document !== 'undefined' && document.hidden === true) return;
    // [P4-G06] a keyup whose keydown Redeem consumed never reaches fe.key.
    const heldId = `${event.key}|${event.code ?? ''}`;
    if (!episodeModal && redeemHeldKeys.has(heldId)) { redeemHeldKeys.delete(heldId); return; }
    const code = keyMask(event);
    if (code === null) return;
    if (episodeModal) return;
    fe.key('release', code);
    dispatchRequests();
  };

  const onDown = guarded(onDownRaw);
  const onMove = guarded(onMoveRaw);
  const onUp = guarded(onUpRaw);
  const onKeyDown = guarded(onKeyDownRaw);
  const onKeyUp = guarded(onKeyUpRaw);

  const tick = () => {
    if (!active || !fe) return;
    if (hooks.isCurrent && !hooks.isCurrent()) { stop(); return; }
    if (!inputLive()) return;
    try {
      if (episodeModal) {
        episodeModal.touchProc();
        dispatchRequests();
        if (!episodeModal.active) {
          stop();
          delete canvas.dataset.rop4Front;
          hooks.episodeBuyReturn?.();
          return;
        }
        paintNow();
        syncMirror();
        return;
      }
      fe.tick();
      dispatchRequests();
      if (!active) return;
      const top = fe.frame;
      if (top && top === hudFrame()) { // ReturnFrame landed on the GameFrame: the page owns the screen again
        stop();
        delete canvas.dataset.rop4Front;
        hooks.gameReturn?.();
        return;
      }
      paintNow();
      const f = fe.frame;
      if (f !== frameRef) {
        frameRef = f;
        hooks.onFrame?.(f ? f.constructor.name : null, f);
      }
      syncMirror();
    } catch (error) {
      hooks.error?.(error);
    }
  };

  function attach() {
    const add = (target, type, fn, opt) => { target.addEventListener(type, fn, opt); listeners.push([target, type, fn, opt]); };
    add(canvas, 'pointerdown', onDown);
    add(canvas, 'pointermove', onMove);
    add(canvas, 'pointerup', onUp);
    add(canvas, 'pointercancel', onUp);
    // GameSurface is the whole screen: a touch on a letterbox bar (the page background around the 400x240 box) lands on the nearest edge
    // pixel (onTouchEvent clamps to [0, 399] x [0, 239]); touchPoint() already clamps, so the bars feed the same handlers.
    if (typeof document !== 'undefined' && document.addEventListener) {
      const onBar = (fn) => (event) => {
        const t = event.target;
        if (t === canvas || !(t === document.body || t === document.documentElement || t?.classList?.contains?.('stage'))) return;
        fn(event);
      };
      add(document, 'pointerdown', onBar(onDown));
      add(document, 'pointermove', onBar(onMove));
      add(document, 'pointerup', onBar(onUp));
      add(document, 'pointercancel', onBar(onUp));
    }
    add(keyTarget, 'keydown', onKeyDown, true);
    add(keyTarget, 'keyup', onKeyUp, true);
    if (typeof window !== 'undefined') add(window, 'resize', () => { lastSig = ''; });
  }

  function schedule() {
    if (timer !== null) clearInterval(timer);
    timer = active ? setInterval(tick, fe ? fe.periodMs : 33) : null;
    if (timer !== null && typeof timer === 'object') timer.unref?.(); // node hosts (tests): never keep the process alive
  }

  function stop() {
    active = false;
    layout?.disconnect();
    layout = null;
    if (timer !== null) { clearInterval(timer); timer = null; }
    clearMirror();
    for (const [target, type, fn, opt] of listeners.splice(0)) target.removeEventListener(type, fn, opt);
    episodeModal = null;
    episodeBase = null;
    activeRenderer?.clearSnapshot?.('episode');
  }

  /** The GameFrame HUD at the bottom of the frame stack (GameImpl ChangeFrame(1, 2) created it), or null. */
  const hudFrame = () => {
    let f = fe?.host.frame ?? null;
    while (f && f.prev) f = f.prev;
    return f && f.constructor.name === 'GameHud' ? f : null;
  };

  /** Own the canvas + input: run the frame loop (title / menu / pushed frames). */
  function activate() {
    if (active) {
      // Idempotent re-entry (e.g. repeated resume()): keep the single listener set
      // and layout observer intact rather than stacking duplicates or leaking them.
      frameRef = null;
      canvas.dataset.rop4Front = '1';
      shell.hidden = false;
      schedule();
      tick();
      return;
    }
    active = true;
    layout = observeHostLayout(canvas, () => {
      if (inputLive()) cancelTouches();
      lastSig = '';
    });
    frameRef = null;
    canvas.dataset.rop4Front = '1';
    attach();
    shell.hidden = false;
    schedule();
    tick();
  }

  const controller = {
    deliverTouchUp,
    cancelTouches,
    get active() { return active; },
    get frameName() { return episodeModal ? 'EpisodeBuy4' : fe?.frame ? fe.frame.constructor.name : null; },
    get episodeBuy() { return episodeModal; },
    get fe() { return fe; },
    /** Present the native op22 modal over the current room; the frame stack does not change. */
    async presentEpisodeBuy(session) {
      if (episodeModal?.session === session && episodeModal.active) return true;
      await ensure();
      if (episodeModal?.session === session && episodeModal.active) return true;
      if (session.wait !== 'episodebuy' || !session.epBuy4) return false;
      if (active) stop();
      if (activeRenderer) activeRenderer.captureSnapshot('episode');
      else {
        const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        episodeBase = ctx?.getImageData?.(0, 0, lcd.w, lcd.h)?.data.slice()
          ?? rgba?.slice() ?? new Uint8ClampedArray(lcd.w * lcd.h * 4);
      }
      fe.host.touchInitAll();
      episodeModal = new EpisodeBuy4(fe.host, session);
      episodeModal.open();
      canvas.dataset.rop4Phase = FRONT_PHASE.EpisodeBuy4;
      activate();
      return true;
    },
    /** Start (or restart) the front end on frame `idx` (1 = title, 0 = main menu). */
    async show(idx = FRAME.TITLE) {
      await ensure();
      if (active) stop();
      const o = hooks.optionsRead?.();
      if (Array.isArray(o) && o.length === 11) for (let i = 0; i < 11; i += 1) fe.host.options[i] = o[i] & 0xff;
      fe.host.optionAllSetting(); // FS_Option_All_Setting @0x8cdc4: the stored speed byte re-times the loop before the first tick
      fe.host.cGVar.f0a = 0;
      fe.start(idx);
      activate();
    },
    /** Leave the front end (the game, a page-owned screen, ...): the frame stack stays, `resume()` re-enters it. */
    suspend() {
      stop();
      delete canvas.dataset.rop4Front;
    },
    /** Continue after a page-owned screen handed control back: ReturnFrame, then run again. */
    async resume({ popTo = true } = {}) {
      if (!fe) return;
      if (popTo) fe.host.changeFrame(3, 0);
      activate();
    },
    /**
     * The in-game HUD (GameFrame, UI scene 0): the frame the title's NewLoad created with ChangeFrame(1, 2). The page owns the room
     * and the canvas while it is the top frame; it forwards pointer events (`hud.pointer`), runs one native frame per applied FPS period
     * (`hud.tick`: GameImpl::update + draw, the HUD draw list comes back) and composites the list over its room frame
     * (`hud.paintOver`). A frame the HUD pushes (ChangeFrame(2, x): Option / Help / save slots / the collection frames ...) takes the
     * canvas through the ordinary frame loop and hands it back with ReturnFrame (`hooks.gameReturn`).
     */
    hud: {
      get frame() { return hudFrame(); },
      /** The HUD is the top frame (no pushed frame owns the screen). */
      get live() { return !active && fe !== null && hudFrame() !== null && fe.frame === hudFrame(); },
      /** One native frame of the HUD; null when a pushed frame took over (the loop then runs it). */
      tick() {
        if (!fe) return null;
        const h = hudFrame();
        if (!h || fe.frame !== h) return null;
        const ops = fe.tick();
        dispatchRequests();
        if (fe.frame !== h) { activate(); return null; }
        return ops;
      },
      pointer(kind, x, y) {
        if (!fe) return;
        fe.pointer(kind, x, y);
        dispatchRequests();
        if (fe.frame !== hudFrame() && !active) activate();
      },
      paintOver(rgbaFrame, ops) { fe.paintOver(rgbaFrame, ops); },
      paintOverFb(fb, ops) { fe.paintOverFb(fb, ops); },
      /** A page-owned frame the HUD pushed (inventory, ...) closed: ReturnFrame onto the GameFrame. */
      popExternal() {
        if (!fe) return;
        fe.host.changeFrame(3, 0);
        fe.host.framemgrProc();
        dispatchRequests();
      },
    },
    stop,
  };
  return controller;
}
