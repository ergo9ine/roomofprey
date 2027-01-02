// @ts-check
/**
 * Pack 4 storage bridge: the save/profile/options transport over
 * `ports.storage`, the three-slot writer, and the QuickSave frame host
 * (`QuickSave::Init/Process/ProcessSave/PostRender/QuickQuit`).
 *
 * `ports.storage` is the synchronous Web-Storage-shaped port; the pack's
 * `roomofprey4.*` keys and JSON envelopes are unchanged.
 */

import {
  peekRoP4Run, loadRoP4Profile, saveRoP4Profile, ROP4_OPTION_DEFAULTS,
  peekRoP4Slot, hasRoP4SlotSave, saveRoP4Slot, loadRoP4Slot,
  saveRoP4SlotEvent, loadRoP4SlotEvent, copyRoP4SlotEvent,
  saveRoP4KGame, markRoP4FirstSave, hasRoP4FirstSave, rop4SlotEventKey, writeRoP4SaveGroup,
} from '../application/save.js';
import { ROP4_COUNTER_SAVE, ROP4_MISSION_ALL_ID } from '../domain/common-record.js';
import { enterGameFromSave } from '../application/title-flow.js';
import { createRoP4QuickSave, rop4QuickSaveRefused, rop4QuickSaveShouldBumpCounter } from '../presentation/ui/quick-save.js';
import { applyRoP4Patch } from '../domain/patches/policy.js';
import { loadRoP4SpriteDef } from '../presentation/render/sprite-def.js';
import { paintRop4QuickSave565 } from '../presentation/render/index.js';
import { paintNativeMetricsRun, getNativeMxFont } from '../presentation/render/native-font.js';

/** @param {any} host @returns {void} */
export function createRop4StorageBridge(host) {
  installStorageCore(host);
  installOptions(host);
  installQuickSaveOpen(host);
  installQuickSaveFrame(host);
}

/** @param {any} host @returns {any} */
function installStorageCore(host) {
  host.storageOf = () => {
    try { return host.ports.storage ?? null; } catch { return null; }
  };

  host.publishSave = /** @param {any} key @param {any} value @returns {any} */ (key, value) => {
    try {
      if (value === null || value === undefined) delete host.canvas.dataset[key];
      else host.canvas.dataset[key] = String(value);
    } catch { /* expected: dataset publish is best-effort */ }
  };

  host.hasRunSaveDirect = () => {
    try {
      const storage = host.storageOf();
      if (!storage) return false;
      const peeked = peekRoP4Run(storage);
      return !!peeked && peeked.ok === true;
    } catch { return false; }
  };

  host.slotHasSave = /** @param {any} slot @returns {any} */ (slot) => {
    const storage = host.storageOf();
    if (!storage) return false;
    try { return hasRoP4SlotSave(storage, { slot }); } catch { return false; }
  };

  host.saveCostumeRecords = /** @param {any} boot @returns {any} */ (boot) => performSaveGroup(host, host.storageOf(), /** @param {any} store @returns {any} */ (store) => {
    if (!boot?.saveCostume(store)) throw new Error('rop4 saves: costume refused');
    if (!host.rop4Boot && !boot.saveProfile(store)) throw new Error('rop4 saves: profile refused');
  });

  // SelSaveSlotFrame::DoSaveSlot @0xc8160 / QuickSave::ProcessSave @0xc5ee0-@0xc5f0c.
  host.doSaveSlot = /** @param {any} slot @param {any} _ @returns {any} */ (slot, { onQuit: onQuitOverride = null, mode = 1, onPerformed = null } = {}) => {
    const storage = host.storageOf();
    if (!host.rop4Boot) return false;
    void host.quickSaveBegin({
      mode,
      slot,
      perform: () => {
        const ok = performSaveGroup(host, storage, /** @param {any} store @param {any} publish @returns {any} */ (store, publish) => {
          if (!hasRoP4FirstSave(store) && !markRoP4FirstSave(store)) throw new Error('rop4 saves: marker refused');
          saveRoP4Slot(store, host.rop4Boot.session, { slot, publish });
          saveKGame(host, store, slot, publish);
          if (!host.rop4Boot.saveProfile(store)) throw new Error('rop4 saves: profile refused');
          if (!host.rop4Boot.saveCostume(store)) throw new Error('rop4 saves: costume refused');
          if (mode === 1 && store.getItem(rop4SlotEventKey(host.playSlot))
              && !copyRoP4SlotEvent(store, /** @type {any} */ ({ from: host.playSlot, to: slot }))) {
            throw new Error('rop4 saves: event copy refused');
          }
        });
        return ok;
      },
      // [ROP4-B44] The observer runs inside quickSaveBegin's perform wrapper,
      // after any deferred-bump rollback, so it never sees a failed count.
      onPerformed,
      onQuit: onQuitOverride ?? (async () => {}),
    });
    return true;
  };

  host.shellSaveRefusal = () => {
    const session = host.rop4Boot?.session ?? null;
    const vmIdle = session !== null && session.wait === null && !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0)
      && session.pendingRequest == null && session.pendingMapId == null;
    const hud = host.hudSync();
    if (vmIdle && host.rop4QuickSave === null && hud !== null && hud.state === 3) return null;
    const where = hud === null ? 'covered' : `state ${hud.state}`;
    return `shell save refused: the GameFrame is not in state 3 (${where}, vm ${vmIdle ? 'idle' : 'busy'}; Touch_Proc @0x94cc8)`;
  };

}

/** @param {any} host @param {any} store @param {any} slot @param {any} publish @returns {any} */
function saveKGame(host, store, slot, publish) {
  if (!saveRoP4KGame(store, host.rop4Boot.session.kgame4Record(), { slot, publish })) {
    throw new Error('rop4 saves: K record refused');
  }
}

/** @param {any} host @param {any} storage @param {any} prepare @returns {any} */
function performSaveGroup(host, storage, prepare) {
  const updates = new Map();
  try {
    writeRoP4SaveGroup(storage, /** @param {any} store @returns {any} */ (store) => prepare(store, /** @param {any} key @param {any} value @returns {any} */ (key, value) => updates.set(key, value)));
  } catch (error) {
    for (const key of ['rop4SaveStored', 'rop4KGameStored', 'rop4SlotEventStored']) host.publishSave(key, null);
    host.publishSave('rop4SaveError', String((/** @type {any} */ (error))?.message ?? error).slice(0, 300));
    return false;
  }
  for (const [key, value] of updates) host.publishSave(key, value);
  host.publishSave('rop4SaveError', null);
  return true;
}

/**
 * [ROP4-B44] Capture the exact prior state `bumpCounter4(ROP4_COUNTER_SAVE)`
 * mutates, just before the deferred bump: the SAVE counter byte (and counter
 * length), the two mission-bank bytes holding mission 8 and the chained
 * all-missions 23 (and mission length, which `setBit4` can extend), and the
 * collect-popup queue length (the bump only appends). The returned rollback
 * writes those values back in place, so the array references and everything
 * queued before the bump survive untouched. Lanes a sparse stub does not
 * provide are simply absent from the capture.
 * @param {any} session
 * @returns {() => void}
 */
function captureSaveCounterBump(session) {
  const counters = session?.game?.counterBytes4;
  const mission = session?.game?.missionBytes4;
  const popups = session?.collectPopups4;
  const missionBytes = [ROP4_COUNTER_SAVE.mission, ROP4_MISSION_ALL_ID].map((id) => id >> 3);
  const priorCounter = counters?.[ROP4_COUNTER_SAVE.index];
  const priorCounterLength = Array.isArray(counters) ? counters.length : null;
  const priorMissionBytes = missionBytes.map((i) => mission?.[i]);
  const priorMissionLength = Array.isArray(mission) ? mission.length : null;
  const priorPopupLength = Array.isArray(popups) ? popups.length : 0;
  return () => {
    if (counters) counters[ROP4_COUNTER_SAVE.index] = priorCounter;
    if (priorCounterLength !== null) counters.length = priorCounterLength;
    if (mission) missionBytes.forEach((byte, n) => { mission[byte] = priorMissionBytes[n]; });
    if (priorMissionLength !== null) mission.length = priorMissionLength;
    const queue = Array.isArray(popups) ? popups : session?.collectPopups4;
    if (Array.isArray(queue)) queue.length = priorPopupLength;
  };
}

/** @param {any} host @returns {any} */
function installOptions(host) {
  host.optionsRead = () => {
    if (host.optionsBytes) return [...host.optionsBytes];
    if (host.residentBoot()) {
      host.optionsBytes = host.residentBoot().getOptions();
      return [...host.optionsBytes];
    }
    const storage = host.storageOf();
    if (!storage) {
      host.optionsBytes = [...ROP4_OPTION_DEFAULTS];
      return [...host.optionsBytes];
    }
    try {
      const prof = loadRoP4Profile(storage);
      host.optionsBytes = Array.isArray(prof?.options) && prof.options.length === 11
        ? [...prof.options] : [...ROP4_OPTION_DEFAULTS];
    } catch {
      host.optionsBytes = [...ROP4_OPTION_DEFAULTS];
    }
    return [...host.optionsBytes];
  };

  host.optionsWrite = /** @param {any} next @returns {any} */ (next) => {
    host.optionsBytes = [...next];
    try {
      if (host.rop4Boot) {
        host.rop4Boot.setOptions(host.optionsBytes);
        host.rop4Boot.saveOptionsProfile(host.storageOf());
        return;
      }
      host.residentBoot()?.setOptions(host.optionsBytes);
      const storage = host.storageOf();
      if (!storage) return;
      let endings = new Array(11).fill(0);
      try {
        const prof = loadRoP4Profile(storage);
        if (Array.isArray(prof?.endings) && prof.endings.length === 11) endings = [...prof.endings];
      } catch {
        /* expected: fresh device keeps the native missing-file default bank */
      }
      saveRoP4Profile(storage, { endings, options: [...host.optionsBytes] });
    } catch (error) {
      host.publishSave('rop4OptionsError', String((/** @type {any} */ (error))?.message ?? error).slice(0, 300));
    }
  };

}

/** [P4-G02] The popup line for a QuickSave machine snapshot (native t_ko strings by phase). */
/** @param {any} mode @param {any} m @returns {any} */
function quickSaveMessageText(mode, m) {
  if (m.msgId === 21) return '저장 불가능';
  if (m.state >= 3) {
    const done = {
      18: '1번 슬롯 저장 완료', 19: '2번 슬롯 저장 완료', 20: '3번 슬롯 저장 완료',
      23: '저장 완료', 76: '컬렉션 저장 완료', 27: '상태 저장 완료', 25: '시간제한 설정 완료',
    };
    return (/** @type {any} */ (done))[m.msgId] ?? '저장되었습니다';
  }
  if (mode === 3) return '컬렉션 저장 중';
  if (mode === 4) return '상태 저장 중';
  if (mode === 5 || mode === 6) return '시간제한 설정 중';
  return '저장 중';
}

/** [P4-G02] The save spinner (the first `df2136_0` action's frame cycle, driven by the machine anim counter). */
/** @param {any} ctx @param {any} cx @param {any} cy @param {any} anim @param {any} done @returns {any} */
function paintQuickSaveSpinner(ctx, cx, cy, anim, done) {
  if (done) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 2, cy - 2, 5, 5);
    return;
  }
  const active = (((anim | 0) % 8) + 8) % 8;
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    ctx.fillStyle = i === active ? '#ffffff' : '#777777';
    ctx.fillRect(Math.round(cx + Math.cos(angle) * 9) - 1, Math.round(cy + Math.sin(angle) * 9) - 1, 3, 3);
  }
}

/**
 * [P4-G02] Real canvas rendering of the active QuickSave popup (Form 13):
 * the frozen `CopyFrameBuffer` snapshot restored, then a dark centred box
 * with a filled (never stroked-wireframe) border, the spinner and the
 * phase message through the MX font (host-rasteriser fallback inside
 * `paintNativeMetricsRun`). Best-effort: painting never breaks the pump.
 * @param {any} host @param {any} q @param {any} m @returns {void}
 */
function paintQuickSaveCanvas(host, q, m) {
  try {
    if (host.renderer) {
      paintQuickSaveFb(host, q, m);
      return;
    }
    const ctx = quickSaveCanvasCtx(host);
    if (ctx === null) return;
    const w = Number(host.canvas.width) > 0 ? Number(host.canvas.width) : 400;
    const h = Number(host.canvas.height) > 0 ? Number(host.canvas.height) : 240;
    restoreQuickSaveSnap(ctx, q, w, h);
    const at = paintQuickSaveBox(ctx, w, h, m);
    paintQuickSaveText(ctx, q, m, at);
  } catch { /* expected: the QuickSave paint is best-effort chrome */ }
}

/** @param {any} host @returns {any} */
function quickSaveCanvasCtx(host) {
  const ctx = host.canvasCtx?.() ?? null;
  return ctx && typeof ctx.fillRect === 'function' ? ctx : null;
}

/** @param {any} ctx @param {any} q @param {any} w @param {any} h @returns {any} */
function restoreQuickSaveSnap(ctx, q, w, h) {
  const snap = q?.snap;
  if (snap && snap.width === w && snap.height === h && typeof ctx.putImageData === 'function') {
    try { ctx.putImageData(snap, 0, 0); } catch { /* expected: a stale snapshot never blocks the popup */ }
  }
}

/** @param {any} ctx @param {any} w @param {any} h @param {any} m @returns {any} */
function paintQuickSaveBox(ctx, w, h, m) {
  const boxW = Math.min(320, w);
  const boxH = Math.min(84, h);
  const bx = Math.round((w - boxW) / 2);
  const by = Math.round((h - boxH) / 2);
  ctx.fillStyle = 'rgba(8, 8, 8, 0.88)';
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.fillStyle = '#cbc4ba';
  ctx.fillRect(bx, by, boxW, 1);
  ctx.fillRect(bx, by + boxH - 1, boxW, 1);
  ctx.fillRect(bx, by, 1, boxH);
  ctx.fillRect(bx + boxW - 1, by, 1, boxH);
  paintQuickSaveSpinner(ctx, bx + 26, by + (boxH >> 1), m.anim, m.state >= 3);
  return { x: bx + 48, y: by + (boxH >> 1) - 5 };
}

/** @param {any} ctx @param {any} q @param {any} m @param {any} at @returns {any} */
function paintQuickSaveText(ctx, q, m, at) {
  try {
    paintNativeMetricsRun(ctx, quickSaveMessageText(q.mode, m), /** @type {any} */ ({ x: at.x, y: at.y, top: true, color: 0xffffff }));
  } catch {
    ctx.fillStyle = '#ffffff';
    ctx.fillText?.(quickSaveMessageText(q.mode, m), at.x, at.y + 9);
  }
}

/** @param {any} host @param {any} q @param {any} m @returns {any} */
function paintQuickSaveFb(host, q, m) {
  if (q?.snap instanceof Uint16Array && host.renderer.hasSnapshot('quicksave')) {
    host.renderer.restoreSnapshot('quicksave');
  }
  const label = quickSaveMessageText(q.mode, m);
  const detail = '';
  paintRop4QuickSave565(host.renderer.fb, m, { font: getNativeMxFont(), label, detail });
  if (host.renderer._presentBatchDepth === 0) {
    host.renderer._presentDirty = false;
    host.renderer.present();
  }
}

/** @param {any} host @returns {any} */
function captureQuickSaveSnap(host) {
  try {
    if (host.renderer) return host.renderer.captureSnapshot('quicksave');
    const ctx = host.canvasCtx();
    return ctx && typeof ctx.getImageData === 'function'
      ? ctx.getImageData(0, 0, host.canvas.width, host.canvas.height) : null;
  } catch { return null; }
}

/** @param {any} host @returns {any} */
function installQuickSaveOpen(host) {
  host.quickSaveFrames = async () => {
    if (host.quickSaveDef === null) {
      try {
        const { def } = await loadRoP4SpriteDef(/** @param {any} p @returns {any} */ (p) => host.fetchJson(String(p).replace(/^\/assets4\//, '')), 'df2136_0');
        host.quickSaveDef = { 1: def.actions[1].subs[0].seqCount - 1, 2: def.actions[2].subs[0].seqCount - 1 };
      } catch {
        host.quickSaveDef = {};
      }
    }
    return host.quickSaveDef;
  };

  host.quickSavePerform = /** @param {any} mode @returns {any} */ (mode) => {
    const session = host.rop4Boot.session;
    if (mode === 5) {
      return performSaveGroup(host, host.storageOf(), /** @param {any} store @param {any} publish @returns {any} */ (store, publish) => {
        saveRoP4SlotEvent(store, session.exportRoP4SlotEvent(), { slot: host.playSlot, publish });
      });
    } else if (mode === 2) {
      const storage = host.storageOf();
      const ending = session.quickSave4?.endingId;
      const ok = performSaveGroup(host, storage, /** @param {any} staged @param {any} publish @returns {any} */ (staged, publish) => {
        if (!host.rop4Boot.saveProfile(staged)) throw new Error('rop4 saves: profile refused');
        saveKGame(host, staged, host.playSlot, publish);
      });
      const store = ok ? 'stored' : 'refused';
      if (Number.isInteger(ending)) {
        const raw = session.profile?.endings ?? [];
        const bank = Uint8Array.from(Array.from({ length: 11 }, (_, i) => (raw[i] | 0) & 0xff));
        const kg192E = session.game?.kgame4?.allClear192E === 1 ? 1 : 0;
        const mission22 = ((session.game?.missionBytes4?.[2] ?? 0) >> 6) & 1;
        host.publishSurface('rop4EndingStore', `${ending}:${store}:192E=${kg192E}:m22=${mission22}:${[...bank].join(',')}`);
      }
      return ok;
    }
    return true; // mode 6 reads the saved event on exit
  };

  host.quickSaveBegin = /** @param {any} _ @returns {Promise<any>} */ async ({ mode, slot = host.playSlot, perform, onQuit, onPerformed }) => {
    if (!host.gate.isCurrent(host.token) || host.rop4QuickSave !== null || !host.rop4Boot) return;
    const frames = await host.quickSaveFrames();
    if (!host.gate.isCurrent(host.token) || host.rop4QuickSave !== null) return;
    const lockByte = host.rop4Boot.session.game?.menuByte4 ?? 0;
    const noSave = rop4QuickSaveRefused(mode, lockByte);
    const session = host.rop4Boot.session;
    const legacyBump = rop4QuickSaveShouldBumpCounter(mode, lockByte, host.rop4PatchPolicy);
    // [ROP4-B44] Under the patch, an eligible (modes 0/1, not lock-refused) save
    // counts only when its synchronous perform completes: the Init bump below is
    // suppressed and re-applied inside the perform wrapper, snapshot-guarded so
    // a failed write rolls the counter/mission/popups back. Strict-original,
    // B44-disabled and lock-refused opens (the ROP4-B32 decision in legacyBump,
    // evaluated independently) keep the legacy pre-increment exactly as before.
    const deferBump = !noSave && legacyBump
      && applyRoP4Patch(host.rop4PatchPolicy, 'ROP4-B44', 'quicksave.countOnlyCompletedWrites', { mode, lockByte });
    if (legacyBump && !deferBump) {
      host.rop4Boot.session.bumpCounter4(ROP4_COUNTER_SAVE);
    }
    if (deferBump || typeof onPerformed === 'function') {
      // The one transaction boundary: the machine calls perform exactly once,
      // and this wrapper settles the outcome before the observer runs. A
      // deferred bump is captured, then rolled back once if the write returns
      // false or throws (a throwing bump likewise propagates, never a silent
      // uncounted success); a completed write keeps the bump already persisted
      // by the inner perform's profile write. The observer call sits outside
      // the try, so a throwing observer can never reverse a settled outcome.
      const innerPerform = typeof perform === 'function' ? perform : () => undefined;
      perform = /** @param {any} machine @returns {any} */ (machine) => {
        const rollback = deferBump ? captureSaveCounterBump(session) : null;
        let ok;
        try {
          if (deferBump) session.bumpCounter4(ROP4_COUNTER_SAVE);
          ok = innerPerform(machine);
        } catch (error) {
          if (rollback) rollback();
          throw error;
        }
        if (rollback && ok === false) rollback();
        if (typeof onPerformed === 'function') onPerformed(ok);
        return ok;
      };
    }
    let optAnim = true;
    try { optAnim = host.optionsRead()[10] === 1; } catch { /* expected: default option byte 1 */ }
    const snap = captureQuickSaveSnap(host);
    host.rop4QuickSave = {
      mode, snap, onQuit,
      machine: createRoP4QuickSave(/** @type {any} */ ({ mode, optAnim, noSave, slot, maxFrames: frames, perform })),
    };
    host.canvas.dataset.rop4QuickSave = `${mode}:open`;
    host.pumpEnsure();
  };

}

/** @param {any} host @returns {any} */
function installQuickSaveFrame(host) {
  host.quickSaveMount = async () => {
    const session = host.rop4Boot?.session;
    const mode = session?.quickSave4?.mode;
    if (mode !== 5 && mode !== 6 && mode !== 2) return;
    const endingId = session.quickSave4.endingId;
    if (Number.isInteger(endingId)) host.canvas.dataset.rop4EndingPrompt = String(endingId);
    await host.quickSaveBegin({
      mode,
      perform: () => host.quickSavePerform(mode),
      onQuit: async () => {
        let record = null;
        if (mode === 6) {
          try { record = loadRoP4SlotEvent(host.storageOf(), { slot: host.playSlot }); } catch { record = null; }
        }
        if (Number.isInteger(endingId)) {
          delete host.canvas.dataset.rop4EndingPrompt;
          host.publishSurface('rop4EndingDismiss', JSON.stringify({
            route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId,
          }));
        }
        session.resolveQuickSave4({ record });
        host.rop4Boot.syncSceneFromVm();
        await host.surfaceTail();
      },
    });
  };

  host.quickSavePaint = () => {
    const q = host.rop4QuickSave;
    if (q === null) return;
    const m = q.machine.snapshot();
    // An in-flight room repaint can finish between Init and the first ProcessSave.
    // State 1 has no rendered frame. Keep the room (and the open marker) until
    // ProcessSave advances to 2. A refused save starts at 0 and paints immediately.
    if (m.state === 1) return;
    host.canvas.dataset.rop4QuickSave = `${q.mode}:state${m.state}:mot${m.mot}:f${m.anim}:t${m.counter}:msg${m.msgId}`;
    paintQuickSaveCanvas(host, q, m); // [P4-G02] real pixels, not just the dataset line
  };

  host.normalSaveFree = /** @param {any} mode @returns {any} */ (mode) => { host.frontMount?.hud?.frame?.normalSaveFree(mode); };

  host.quickSaveQuit = async () => {
    const q = host.rop4QuickSave;
    if (q === null || !host.rop4Boot) return;
    host.rop4QuickSave = null;
    host.renderer?.clearSnapshot?.('quicksave');
    delete host.canvas.dataset.rop4QuickSave;
    if (q.mode === 0) host.normalSaveFree(0);
    await q.onQuit();
  };

  host.quickSaveFrame = () => {
    const q = host.rop4QuickSave;
    if (q === null) return;
    const m = q.machine.step();
    host.quickSavePaint();
    if (m.quit) void host.quickSaveQuit();
  };

  host.quickSaveTouch = () => {
    const q = host.rop4QuickSave;
    if (q === null) return null;
    host.frontMount?.fe?.host.touchInitAll();
    if (host.frontMount?.hud?.frame?.quickSaveLiftSwallowed(q.mode)) return 'swallow';
    host.normalSaveFree(q.mode);
    if (q.machine.touchRelease().quit) void host.quickSaveQuit();
    return 'release';
  };

  host.quickSaveRelease = /** @param {any} kind @returns {any} */ (kind) => {
    const q = host.rop4QuickSave;
    if (q === null) return false;
    if (kind !== 'key') { host.quickSaveTouch(); return true; }
    if (q.machine.keyRelease().quit) void host.quickSaveQuit();
    return true;
  };
}

/**
 * Restore a picked slot through the boot seam (Continue).
 * @param {any} host
 * @param {number} slot
 * @returns {{ stored: any, loaded: any, redrain: any, drift: string }}
 */
export function restoreRop4Slot(host, slot) {
  const peeked = peekRoP4Slot(host.storageOf(), { slot });
  if (!peeked || !peeked.ok) {
    throw new Error(`rop4 saves: ${peeked?.reason ?? `slot ${slot} is empty`}`);
  }
  const stored = peeked.envelope.checkpoint;
  enterGameFromSave({
    paramBytes: stored.paramBytes4.map(/** @param {any} v @returns {any} */ (v) => v & 0xff),
    eventBytes: stored.eventBytes.length > 0 ? stored.eventBytes : new Array(0xa3).fill(0),
    situBytes: stored.situBytes4.length > 0 ? stored.situBytes4 : new Array(8).fill(0),
    endingBytes: stored.endings,
  });
  const loaded = loadRoP4Slot(host.storageOf(), host.rop4Boot.session, {
    slot, publish: host.publishSave,
  });
  if (loaded === null) throw new Error(`rop4 saves: slot ${slot} load refused`);
  try {
    host.rop4Boot.applyStoredKGame(host.storageOf(), slot, { keepEmbedded: true });
    host.rop4Boot.applyStoredCommon(host.storageOf());
    host.rop4Boot.applyStoredCash(host.storageOf());
    host.rop4Boot.applyStoredCostume(host.storageOf());
    host.rop4Boot.session.startPlayTime4();
    host.rop4Boot.insertBonusItemInInventory(host.storageOf());
  } catch (error) {
    host.publishSave('rop4SaveError', String((/** @type {any} */ (error))?.message ?? error).slice(0, 300));
  }
  host.rop4Boot.syncSceneFromVm();
  host.publishSave('rop4SaveLoadedSlot', String(slot));
  const redrain = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  let drift = 'drift: none';
  try { drift = host.rop4Boot.driftLine(stored, host.rop4Boot.checkpoint()); } catch { drift = 'drift: unknown'; }
  host.publishSave('rop4SaveLoaded', `full:${host.rop4Boot.session.mapId}`);
  host.publishSave('rop4Drift', drift);
  host.publishSave('rop4SaveError', null);
  return { stored, loaded, redrain, drift };
}
