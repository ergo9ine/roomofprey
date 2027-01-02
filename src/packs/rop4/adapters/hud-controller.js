// @ts-check
/**
 * Pack 4 in-game HUD controller: the GameFrame side bar / system menu seam,
 * the Inventory frame seam, the collect-popup drain, and the native-period
 * HUD pump (`createDynamicIntervalLoop`).
 */

import { createDynamicIntervalLoop } from '../../../runtime/lifecycle.js';
import { createInvSeam } from '../domain/inventory-seam.js';
import { createLiveInvCells } from '../domain/inventory-live-cells.js';
import { createInvTables4 } from '../domain/inventory-tables.js';
import { ROP4_COUNTER_MENU } from '../domain/common-record.js';
import { isItemCursor4, changeCursor4, changeHandCursor4 } from '../domain/cursor-type.js';
import { CUR4 } from '../domain/cursor-move.js';
import { menuPauseLatch4 } from '../presentation/render/controls.js';
import { getNativeMxFont } from '../presentation/render/native-font.js';
import { createCp949Encoder } from '../presentation/render/mx-text.js';
import { scenarioEntryOf } from './frontend-bridge.js';

/** @param {any} host @returns {void} */
export function createRop4HudController(host) {
  installHudCells(host);
  installHudInventory(host);
  installHudState(host);
  installHudPump(host);
  installHudInput(host);
  installHudLoop(host);
}

/** @param {any} host @returns {any} */
function installHudCells(host) {
  host.cursorCells = () => {
    const g = host.rop4Boot?.session?.game ?? null;
    const blk = host.rop4Cursor?.blk ?? null;
    const foot = blk !== null && ((blk[CUR4.type] << 24) >> 24) === 2;
    return {
      type: foot ? 2 : ((g?.cursorType ?? 0) & 0xff),
      item: Number.isInteger(g?.cursorItem4) ? g.cursorItem4 : (g?.useData?.[0] ?? -1),
      show: blk === null ? true : blk[CUR4.draw] !== 0,
      footPrev: blk === null ? 0x64 : blk[CUR4.footPrev],
    };
  };

  host.cursorApply = /** @param {any} c @returns {any} */ (c) => {
    const g = host.rop4Boot?.session?.game;
    if (!g) return;
    if (c.type !== 2) g.cursorType = c.type;
    g.cursorItem4 = c.item;
  };

  host.collectBytes = /** @param {any} text @returns {any} */ (text) => {
    host.cp949 ??= createCp949Encoder(getNativeMxFont());
    return host.cp949(String(text ?? ''));
  };

  host.createHudGf = () => {
    const gf = {
      cGByte: /** @param {any} o @returns {any} */ (o) => (o === 9 ? host.hudCg9 : o === 0xf ? ((host.rop4Boot?.session?.game?.contextFlag ?? 0) & 0xff) : 0),
      cGSet: /** @param {any} o @param {any} v @returns {any} */ (o, v) => { if (o === 9) host.hudCg9 = v & 0xff; },
      gd: /** @param {any} o @returns {any} */ (o) => {
        const g = host.rop4Boot?.session?.game ?? null;
        if (!g) return 0;
        if (o === 0) return (g.heroChar ?? 0) & 0xff;
        if (o === 0x1855) return (g.contextByte ?? g.heroChar ?? 0) & 0xff;
        if (o >= 0x1878 && o <= 0x187a) return (g.menuFlags4?.[o - 0x1878] ?? 0) & 0xff;
        if (o === 0x187b) return (g.menuByte4 ?? 0) & 0xff;
        if (o === 0x192b) return (g.counterBytes4?.[ROP4_COUNTER_MENU.index] ?? 0) & 0xff;
        return 0;
      },
      gdSet: /** @param {any} o @param {any} v @returns {any} */ (o, v) => {
        const g = host.rop4Boot?.session?.game;
        if (!g) return;
        if (o === 0x1855) g.contextByte = ((v & 0xff) << 24) >> 24;
        else if (o === 0x192b && g.counterBytes4) g.counterBytes4[ROP4_COUNTER_MENU.index] = v & 0xff;
      },
      cursor: {
        isItemCursor: () => isItemCursor4(host.cursorCells()),
        itemIdx: () => host.cursorCells().item,
        setShow() {}, checkObject() {},
        changeCursor: /** @param {any} dir @returns {any} */ (dir) => { const c = host.cursorCells(); changeCursor4(c, dir); host.cursorApply(c); },
        changeHandCursor: () => { const c = host.cursorCells(); changeHandCursor4(c); host.cursorApply(c); },
      },
      timerPause() {}, insTimerPause() {}, allTimerPause() {},
      camera: () => {
        const fx = host.rop4Boot?.session?.game?.cameraFx4;
        return { x: fx?.viewX ?? 18, y: fx?.viewY ?? 0, w: fx?.viewW ?? 324, h: fx?.viewH ?? 240 };
      },
      isHero: () => {
        const g = host.rop4Boot?.session?.game;
        return !g || ((g.contextByte ?? g.heroChar ?? 0) << 24 >> 24) === ((g.heroChar ?? 0) << 24 >> 24);
      },
      haveItem: /** @param {any} i @returns {any} */ (i) => (host.rop4Boot?.session?.game?.itemSlots ?? []).includes(i),
      timerHud: () => {
        const s = host.rop4Boot?.session;
        const t = s?.game?.insTimer4 ?? null;
        if (!s || !t) return null;
        return { limit: t.accMs !== 0, show: (s.timerShow4 | 0) !== 0, remain: s.timerRemain4(host.effectiveClockMs()) ?? 0 };
      },
      useCharName: () => {
        const g = host.rop4Boot?.session?.game;
        return host.collectBytes(host.content.chars?.[(g?.contextByte ?? g?.heroChar ?? 0) & 0xff]?.name);
      },
      skipping: () => host.rop4Boot?.session?.skipping === true,
      collectStrings: /** @param {any} kind @param {any} id @returns {any} */ (kind, id) => {
        switch (kind) {
          case 0: return { name: host.collectBytes(host.content.items?.[id]?.name) };
          case 1: return { char: host.collectBytes(host.content.chars?.[Math.trunc(id / 10)]?.name), profile: host.collectBytes(host.content.profiles?.[id]?.subject) };
          case 2: return { name: host.collectBytes(host.content.keywords?.[id]?.subject) };
          case 3: return { name: host.collectBytes(host.content.chars?.[id]?.name) };
          default: return { name: host.collectBytes(host.content.missions?.[id]?.title) };
        }
      },
      miniMapGate: () => {
        const entry = scenarioEntryOf(host.rop4Boot?.scenario, host.rop4Boot?.currentSceneId);
        return Number.isInteger(entry) ? (host.content?.rooms?.[entry]?.episode ?? 0) : 0;
      },
      setMissionSwitch: /** @param {any} i @param {any} v @returns {any} */ (i, v) => { host.rop4Boot?.session?.setMissionSwitch4?.(i, v); },
      playGameBgMusic: () => {
        const last = host.rop4Boot?.audioHost?.lastRequestedBgm;
        return Number.isInteger(last) && last >= 0 && last <= 0x15 ? last : -1;
      },
      stopSound: () => { host.frontMount?.fe?.host.stopSound(); },
      checkAndDoEvent: /** @param {any} _trigger @param {any} eventId @returns {any} */ (_trigger, eventId) => { void host.hudDoEvent(eventId); },
    };
    host.hudGf = gf;
    return gf;
  };

}

/** @param {any} host @returns {any} */
function installHudInventory(host) {
  host.createInventorySeam = () => {
    host.invCells = createLiveInvCells(() => host.rop4Boot?.session?.game ?? null, () => host.rop4Cursor?.blk ?? null);
    host.invSeam = createInvSeam({
      tables: createInvTables4(host.content, host.collectBytes),
      bag: host.invCells.bag,
      cursorCells: host.invCells.cursorCells,
      gdCells: host.invCells.gdCells,
      camera: () => host.hudGf.camera(),
      skipping: () => host.hudGf.skipping(),
      playSound: /** @param {any} a @returns {any} */ (...a) => host.frontMount?.fe?.host.playSound(...a),
      hooks: {
        checkEventValue: () => host.rop4Boot?.session?.eventWouldFire?.(2) ?? false,
        playGameBgMusic: () => host.hudGf.playGameBgMusic(),
        stopSound: () => { host.frontMount?.fe?.host.stopSound(); },
      },
    });
    return host.invSeam;
  };

}

/** @param {any} host @returns {any} */
function installHudState(host) {
  host.hudBlocked = () => {
    const d = host.canvas.dataset;
    return host.rop4Event !== null || (host.rop4Mini !== null && host.rop4Mini.ready) || host.rop4QuickSave !== null
      || d.rop4EndingPrompt !== undefined || host.rop4AppHidden;
  };

  host.hudSync = () => {
    if (!host.rop4Boot || host.canvas.dataset.rop4Phase !== 'game' || !host.frontMount.hud.live) return null;
    const hud = host.frontMount.hud.frame;
    if (hud.state === 4) return hud;
    // SetSituDraw @0x93e1c sets GameFrame+0xd0. The flag can change on
    // op119 or on a map load, including Continue into an already idle room.
    const situ = host.rop4Boot.session.game?.situDrawOn4 === 1 ? 1 : 0;
    if (hud.delivery !== situ) {
      hud.delivery = situ;
      if (hud.state === 3) hud.syncSituButton();
      host.hudSig = '';
    }
    const idle = (host.rop4Boot.session.wait ?? null) === null && !host.hudBlocked();
    if (idle) {
      if (hud.state !== 3) { hud.setGFState(3); host.hudSig = ''; }
      return hud;
    }
    if (hud.state === 3) hud.holdState();
    return null;
  };

  host.hudPublishRects = /** @param {any} hud @returns {any} */ (hud) => {
    const d = host.canvas.dataset;
    if (!hud || (hud.state !== 3 && hud.state !== 4)) {
      if (d.rop4HudRects !== undefined) delete d.rop4HudRects;
      host.hudRectSig = '';
      return;
    }
    const rect = /** @param {any} i @param {any} j @returns {any} */ (i, j = 0) => { try { return { ...hud.ui.collisionRect(i, j) }; } catch { return null; } };
    const out = hud.state === 4
      ? { state: 4, rows: [0, 1, 2, 3].map((j) => rect(0xd, j)), back: rect(0x11) }
      : { state: 3, buttons: Object.fromEntries([4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => [i, rect(i)])) };
    const sig = JSON.stringify(out);
    if (sig !== host.hudRectSig) { host.hudRectSig = sig; d.rop4HudRects = sig; }
  };

  host.hudPublish = /** @param {any} hud @returns {any} */ (hud) => {
    const d = host.canvas.dataset;
    if (hud && hud.state === 4) {
      // SelectMenu(6, 1) tail: StopSound + AllTimerPause(1) @0x91d88 (the state-4 entry).
      if (d.rop4SystemMenu === undefined) { d.rop4SystemMenu = 'open'; d.rop4MenuPause = menuPauseLatch4('open'); }
    } else if (d.rop4SystemMenu !== undefined) {
      delete d.rop4SystemMenu;
      delete d.rop4MenuPause; // SetGFState(3): AllTimerPause(0) every room frame (@0x96850)
    }
    if (hud && hud.lock) d.rop4MenuLock = hud.lockStr?.id === 12 ? 'menu:@0x95228' : 'save:@0x95228';
    else delete d.rop4MenuLock;
    const card = hud?.collect?.ch?.find(/** @param {any} c @returns {any} */ (c) => c.active) ?? null;
    if (card) d.rop4CollectPopup = `${card.cls}:${card.idx}`;
    else if (d.rop4CollectPopup !== undefined) delete d.rop4CollectPopup;
    host.hudPublishRects(hud);
  };

  host.collectDrain = /** @param {any} hud @returns {any} */ (hud) => {
    const q = host.rop4Boot?.session?.collectPopups4;
    if (!Array.isArray(q) || q.length === 0) return;
    for (const e of q.splice(0)) {
      try { hud.collect.set(e.kind, e.id); } catch (error) { host.canvas.dataset.rop4TapError = `collect-popup:${String((/** @type {any} */ (error))?.message ?? error).slice(0, 200)}`; }
    }
  };

}

/** @param {any} host @returns {any} */
function installHudPump(host) {
  host.hudTick = (fromPause = false) => {
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot) {
      host.hudLoop.stop();
      return;
    }
    host.pumpRetime();
    if (host.rop4AppHidden && !fromPause) return;
    if (host.canvas.dataset.rop4Phase !== 'game') return;
    if (host.rop4Preview !== null) {
      void host.eventSync();
      host.previewCheck();
      if (host.rop4Boot === null) return;
    }
    const hud = host.hudSync();
    host.hudPublish(hud);
    const live = host.frontMount.hud.live ? host.frontMount.hud.frame : null;
    if (live) host.collectDrain(live);
    if (!hud && !(live && live.collect.active)) {
      if (host.hudOps !== null) { host.hudOps = null; host.hudSig = ''; void host.repaintFrame(); }
      return;
    }
    const ops = host.frontMount.hud.tick();
    if (ops === null) { host.hudOps = null; return; }
    const sig = JSON.stringify(ops);
    if (sig !== host.hudSig) { host.hudSig = sig; host.hudOps = ops; void host.repaintFrame(); }
  };

  host.hudPumpSchedule = () => {
    host.hudPeriod = host.pumpPeriodNow();
    if (host.rop4AppHidden || !host.rop4Boot) {
      host.hudLoop.stop();
      return;
    }
    if (!host.hudLoop.start()) host.hudLoop.retime();
  };

  host.hudPumpStart = () => {
    host.hudPumpSchedule();
    host.hudSig = '';
    host.hudOps = null;
    host.hudGesture = false;
  };

  host.hudPumpStop = () => {
    host.hudLoop.stop();
    host.hudOps = null;
    host.hudSig = '';
  };

}

/** @param {any} host @returns {any} */
function installHudInput(host) {
  host.hudPaintTail = /** @param {any} ctx @returns {any} */ (ctx) => {
    if (host.hudOps === null || !host.frontMount.hud.live) return;
    const hud = host.frontMount.hud.frame;
    if (hud.state !== 2 && hud.state !== 3 && hud.state !== 4) return;
    if (host.renderer && typeof host.frontMount.hud.paintOverFb === 'function') {
      host.frontMount.hud.paintOverFb(host.renderer.fb, host.hudOps);
      return;
    }
    const img = ctx.getImageData(0, 0, host.canvas.width, host.canvas.height);
    host.frontMount.hud.paintOver(img.data, host.hudOps);
    ctx.putImageData(img, 0, 0);
  };

  host.hudInput = /** @param {any} kind @param {any} x @param {any} y @returns {any} */ (kind, x, y) => {
    if (kind === 'press') {
      const hud = host.hudSync();
      if (!hud) return false;
      host.frontMount.hud.pointer('press', x, y);
      host.hudGesture = hud.pressed !== -1 || hud.lock !== 0 || hud.state === 4;
      if (host.hudGesture) host.hudTick();
      return host.hudGesture;
    }
    if (!host.hudGesture) return false;
    if (!host.frontMount.hud.live) { host.hudGesture = false; return false; }
    host.frontMount.hud.pointer(kind, x, y);
    if (kind === 'release') host.hudGesture = false;
    host.hudTick();
    return true;
  };

  host.hudLift = () => {
    const fe = host.frontMount.fe;
    if (!fe || !host.frontMount.hud.live) return false;
    const cancelled = host.frontMount.hud.frame.liftCancelsHold();
    fe.host.touchInitAll();
    return cancelled;
  };

  host.hudAppPause = () => {
    const hud = host.frontMount.hud.live ? host.frontMount.hud.frame : null;
    if (hud && hud.state !== 4) {
      if (hud.state !== 3) hud.setGFState(3);
      hud.selectMenu(6, 0);
      host.hudTick(true);
    }
  };

  host.hudReturn = () => {
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
    host.canvas.dataset.rop4Phase = 'game';
    host.hudSig = '';
    void host.repaintFrame();
  };

  host.hudDoEvent = /** @param {any} eventId @returns {Promise<any>} */ async (eventId) => {
    const session = host.rop4Boot?.session;
    if (!session || session.wait !== null || (session.funcQueue?.length ?? 0) > 0) return;
    if (session.dispatchDynamicEvent(255, eventId)) {
      host.canvas.dataset.rop4TapDispatch = `255:${eventId}:hud`;
      const after = host.rop4Boot.runToIdle(host.rop4LiveDrain);
      host.rop4Boot.syncSceneFromVm();
      const frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null });
      if (host.tailGone()) return;
      host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
      host.drainAudio();
      return;
    }
    await host.repaintFrame();
  };

}

/** @param {any} host @returns {any} */
function installHudLoop(host) {
  function rop4HudTick() {
    try { host.hudTick(); } catch { /* expected: the HUD pump never breaks the host */ }
  }
  host.hudLoop = createDynamicIntervalLoop({
    getPeriodMs: () => host.pumpPeriodNow(),
    setIntervalFn: (callback, periodMs) => {
      const handle = /** @type {any} */ (setInterval(callback, periodMs));
      if (handle && typeof handle.unref === 'function') handle.unref();
      return handle;
    },
    clearIntervalFn: (handle) => clearInterval(handle),
    onTick: rop4HudTick,
  });
}
