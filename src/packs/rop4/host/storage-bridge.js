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
  saveRoP4KGame, markRoP4FirstSave,
} from '../core/save.js';
import { ROP4_COUNTER_SAVE } from '../core/common-record.js';
import { enterGameFromSave } from '../core/titleflow.js';
import { createRoP4QuickSave, rop4QuickSaveRefused, rop4QuickSaveShouldBumpCounter } from '../ui/quicksave.js';
import { loadRoP4SpriteDef } from '../render/spritedef.js';
import { paintNativeMetricsRun } from '../render/nativefont.js';

/** @param {any} host @returns {void} */
export function createRop4StorageBridge(host) {
  installStorageCore(host);
  installOptions(host);
  installQuickSaveOpen(host);
  installQuickSaveFrame(host);
}

function installStorageCore(host) {
  host.storageOf = () => {
    try { return host.ports.storage ?? null; } catch { return null; }
  };

  host.publishSave = (key, value) => {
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

  host.slotHasSave = (slot) => {
    const storage = host.storageOf();
    if (!storage) return false;
    try { return hasRoP4SlotSave(storage, { slot }); } catch { return false; }
  };

  // SelSaveSlotFrame::DoSaveSlot @0xc8160 / QuickSave::ProcessSave @0xc5ee0-@0xc5f0c.
  host.doSaveSlot = (slot, { onQuit: onQuitOverride = null, mode = 1, onPerformed = null } = {}) => {
    const storage = host.storageOf();
    if (!storage || !host.rop4Boot) return false;
    void host.quickSaveBegin({
      mode,
      slot,
      perform: () => {
        let ok = false;
        try {
          markRoP4FirstSave(storage);
          const saved = saveRoP4Slot(storage, host.rop4Boot.session, { slot, publish: host.publishSave });
          saveRoP4KGame(storage, host.rop4Boot.session.kgame4Record(), { slot, publish: host.publishSave });
          host.rop4Boot.saveProfile(storage);
          host.rop4Boot.saveCostume(storage);
          if (mode === 1) copyRoP4SlotEvent(storage, { from: host.playSlot, to: slot });
          host.publishSave('rop4SaveStored', `checkpoint@${saved.key}`);
          host.publishSave('rop4SaveError', null);
          ok = true;
        } catch (error) {
          host.publishSave('rop4SaveError', String(error?.message ?? error).slice(0, 300));
        }
        if (typeof onPerformed === 'function') onPerformed(ok);
      },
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

  host.optionsWrite = (next) => {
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
      host.publishSave('rop4OptionsError', String(error?.message ?? error).slice(0, 300));
    }
  };

}

/** [P4-G02] The popup line for a QuickSave machine snapshot (native t_ko strings by phase). */
function quickSaveMessageText(mode, m) {
  if (m.msgId === 21) return '저장 불가능';
  if (m.state >= 3) {
    const done = {
      18: '1번 슬롯 저장 완료', 19: '2번 슬롯 저장 완료', 20: '3번 슬롯 저장 완료',
      23: '저장 완료', 76: '컬렉션 저장 완료', 27: '상태 저장 완료', 25: '시간제한 설정 완료',
    };
    return done[m.msgId] ?? '저장되었습니다';
  }
  if (mode === 3) return '컬렉션 저장 중';
  if (mode === 4) return '상태 저장 중';
  if (mode === 5 || mode === 6) return '시간제한 설정 중';
  return '저장 중';
}

/** [P4-G02] The save spinner (the first `df2136_0` action's frame cycle, driven by the machine anim counter). */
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
    const ctx = host.canvasCtx?.() ?? null;
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    const w = Number(host.canvas.width) > 0 ? Number(host.canvas.width) : 400;
    const h = Number(host.canvas.height) > 0 ? Number(host.canvas.height) : 240;
    const snap = q?.snap;
    if (snap && snap.width === w && snap.height === h && typeof ctx.putImageData === 'function') {
      try { ctx.putImageData(snap, 0, 0); } catch { /* expected: a stale snapshot never blocks the popup */ }
    }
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
    const tx = bx + 48;
    const ty = by + (boxH >> 1) - 5;
    try {
      paintNativeMetricsRun(ctx, quickSaveMessageText(q.mode, m), { x: tx, y: ty, top: true, color: 0xffffff });
    } catch {
      ctx.fillStyle = '#ffffff';
      ctx.fillText?.(quickSaveMessageText(q.mode, m), tx, ty + 9);
    }
  } catch { /* expected: the QuickSave paint is best-effort chrome */ }
}

function installQuickSaveOpen(host) {
  host.quickSaveFrames = async () => {
    if (host.quickSaveDef === null) {
      try {
        const { def } = await loadRoP4SpriteDef((p) => host.fetchJson(String(p).replace(/^\/assets4\//, '')), 'df2136_0');
        host.quickSaveDef = { 1: def.actions[1].subs[0].seqCount - 1, 2: def.actions[2].subs[0].seqCount - 1 };
      } catch {
        host.quickSaveDef = {};
      }
    }
    return host.quickSaveDef;
  };

  host.quickSavePerform = (mode) => {
    const session = host.rop4Boot.session;
    if (mode === 5) {
      const rec = session.exportRoP4SlotEvent();
      saveRoP4SlotEvent(host.storageOf(), rec, { slot: host.playSlot, publish: host.publishSave });
    } else if (mode === 2) {
      const storage = host.storageOf();
      const ending = session.quickSave4?.endingId;
      let store = 'skipped';
      try {
        store = host.rop4Boot.saveProfile(storage) ? 'stored' : 'refused';
        saveRoP4KGame(storage, session.kgame4Record(), { slot: host.playSlot, publish: host.publishSave });
      } catch (error) {
        store = `error:${String(error?.message ?? error).slice(0, 120)}`;
      }
      if (Number.isInteger(ending)) {
        const raw = session.profile?.endings ?? [];
        const bank = Uint8Array.from(Array.from({ length: 11 }, (_, i) => (raw[i] | 0) & 0xff));
        const kg192E = session.game?.kgame4?.allClear192E === 1 ? 1 : 0;
        const mission22 = ((session.game?.missionBytes4?.[2] ?? 0) >> 6) & 1;
        host.publishSurface('rop4EndingStore', `${ending}:${store}:192E=${kg192E}:m22=${mission22}:${[...bank].join(',')}`);
      }
    }
  };

  host.quickSaveBegin = async ({ mode, slot = host.playSlot, perform, onQuit }) => {
    if (!host.gate.isCurrent(host.token) || host.rop4QuickSave !== null || !host.rop4Boot) return;
    const frames = await host.quickSaveFrames();
    if (!host.gate.isCurrent(host.token) || host.rop4QuickSave !== null) return;
    const lockByte = host.rop4Boot.session.game?.menuByte4 ?? 0;
    const noSave = rop4QuickSaveRefused(mode, lockByte);
    if (rop4QuickSaveShouldBumpCounter(mode, lockByte, host.rop4PatchPolicy)) {
      host.rop4Boot.session.bumpCounter4(ROP4_COUNTER_SAVE);
    }
    let optAnim = true;
    try { optAnim = host.optionsRead()[10] === 1; } catch { /* expected: default option byte 1 */ }
    let snap = null;
    try {
      const ctx = host.canvasCtx();
      if (ctx && typeof ctx.getImageData === 'function') snap = ctx.getImageData(0, 0, host.canvas.width, host.canvas.height);
    } catch { /* expected: QuickSave::Init CopyFrameBuffer @0xc60c0 is best-effort */ }
    host.rop4QuickSave = {
      mode, snap, onQuit,
      machine: createRoP4QuickSave({ mode, optAnim, noSave, slot, maxFrames: frames, perform }),
    };
    host.canvas.dataset.rop4QuickSave = `${mode}:open`;
    host.pumpEnsure();
  };

}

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
    host.canvas.dataset.rop4QuickSave = `${q.mode}:state${m.state}:mot${m.mot}:f${m.anim}:t${m.counter}:msg${m.msgId}`;
    paintQuickSaveCanvas(host, q, m); // [P4-G02] real pixels, not just the dataset line
  };

  host.normalSaveFree = (mode) => { host.frontMount?.hud?.frame?.normalSaveFree(mode); };

  host.quickSaveQuit = async () => {
    const q = host.rop4QuickSave;
    if (q === null || !host.rop4Boot) return;
    host.rop4QuickSave = null;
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

  host.quickSaveRelease = (kind) => {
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
    paramBytes: stored.paramBytes4.map((v) => v & 0xff),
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
    host.publishSave('rop4SaveError', String(error?.message ?? error).slice(0, 300));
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
