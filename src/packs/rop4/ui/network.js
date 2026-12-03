/** Pack-4 Network result boundary. Policy answers never write GameData directly.
 * Raw guest callers and native addresses are in network-inventory.md.
 * A plain framehost can omit offlineService to replay the APK's no-reply path;
 * the browser front end supplies it. Requests remain visible in host.requests.
 */
import { rop4RequestPolicy } from './offline-service.js';
import { getActiveRoP4PatchPolicy } from '../core/patches/policy.js';
import { NO_RECORD } from '../core/minigames/synchro.js';

const s8 = v => (v & 0xff) << 24 >> 24;

/** GameData::SetSwitchBuyComp @0x917cc; costume grants belong to page state 2. */
export function applyRoP4PurchaseResult(host, item) {
  let type;
  let bits;
  if (item >= 0 && item <= 5) {
    type = item < 3 ? 0 : 1;
    const choice = item % 3;
    bits = choice === 2 ? [0, 1] : [choice];
  } else if (item >= 42 && item <= 44) {
    type = 2;
    bits = item === 44 ? [0, 1] : [item - 42];
  } else return; // 6..41 are granted only by CostumePageBuy::purchaseDone
  for (const bit of bits) host.game?.setBuyItem(type, bit, 1);
  host.fs?.saveDataType?.(1); // @0x918d4 -> @0x8f060 -> FS_SaveCashData
}

export function createRoP4Network(host, offline = null) {
  const payload = { cashItem: 0, smsAccept: false, episode: 0, patch: 0 };
  let pending = null;
  let generation = 0;
  const targetOf = target => target ?? host.frame;
  const close = target => { if (target && 'connectAt' in target) target.connectAt = null; };
  const miniSubmission = () => {
    if (!payload.miniData || payload.miniPlayed === false) return null;
    const { round } = payload.miniData;
    // Preserve an explicitly measured 64-bit result while logging the native LOW32 argument.
    const timeMs = payload.miniTimeMs ?? payload.miniData.timeMs;
    const noTime = timeMs === NO_RECORD || timeMs === null || timeMs === undefined;
    if (payload.miniPlayed !== true && round === 1 && noTime) return null;
    return noTime ? { round } : { round, timeMs };
  };
  const net = {
    offline,
    get pending() { return pending; },
    get payload() { return { ...payload }; },
    setServerType(type) { payload.serverType = s8(type); host.request('Network_setServerType', s8(type)); },
    setSmsAccept(accept) { payload.smsAccept = !!accept; host.request('Network_setSmsAccept', !!accept); },
    setMyData(time, completion, allClear) {
      // @0xb4a70 / Community @0x55e78: completion gd+0x192a and clear-count bytes. Native serialization sends
      // seconds only when allClear==1; keep the actual input milliseconds locally.
      payload.myData = { playTimeMs: Number(time), completion: s8(completion), allClear: s8(allClear) };
      host.request('Network_setMyData', time, s8(completion), s8(allClear));
    },
    setMiniData(round, time, record = null) {
      payload.miniData = { round, timeMs: time };
      payload.miniPlayed = record?.played;
      payload.miniTimeMs = record?.lastTimeMs;
      host.request('Network_setMiniData', round, time);
    },
    rankingSubmission(board) {
      if (board === 'mini') return miniSubmission();
      if (board === 'total') return payload.myData ? { ...payload.myData } : null;
      throw new RangeError(`rop4 ranking submission: unknown board ${board}`);
    },
    /** Read-only ranking requests must not reuse a previous submission. */
    clearRankingSubmission(board) {
      if (board === 'total') delete payload.myData;
      else if (board === 'mini') { delete payload.miniData; delete payload.miniPlayed; delete payload.miniTimeMs; }
      else throw new RangeError(`rop4 ranking submission: unknown board ${board}`);
    },
    /** Frame disposal cancels its reply without reporting a native failure. */
    cancel(target) { if (pending?.target === target) { close(target); pending = null; } },
    setCashItem(item) { payload.cashItem = s8(item); host.request('Network_setCashItem', s8(item)); },
    setRedeemCode(code) { payload.redeemCode = String(code); host.request('Network_setRedeemCode', String(code)); },
    setMyPhoneNum() { host.request('Network_setMyPhoneNum'); },
    patchInit(type) { payload.patch = s8(type); payload.episode = s8(type); host.request('Patch_InitPatchNetwork', type); },
    requestEPDownload(part) { payload.episode = s8(part); payload.patch = s8(part); host.request('Network_RequestEPDownload', s8(part)); },
    /** Logs and validates synchronously, replies on a later event-loop tick. */
    connect(kind, target = null) {
      rop4RequestPolicy(kind);
      host.request('Network_Connect', kind);
      const request = { generation: ++generation, kind, target: targetOf(target), payload: { ...payload }, started: host.now() };
      pending = request;
      if (!offline) return null;
      // Rank submission uses the player's actual current record, never sample rows.
      if (kind === 0 && payload.myData) offline.records.record('total', payload.myData);
      if (kind === 1 && payload.miniData) {
        // FS_InitMiniGame @0x8f0e8 has round1 / NO_RECORD before any play.
        // Synchro loss stores the same sentinel, but its played flag is set.
        const record = miniSubmission();
        if (record) offline.records.record('mini', record);
      }
      const promise = offline.request(kind, request.payload, answer => {
        if (pending !== request) return; // superseded reply cannot answer another purchase
        net.deliver(answer, request);
      });
      promise.catch(error => host.services.networkError?.(error));
      return promise;
    },
    deliver(answer, request = pending) {
      if (!request) return;
      const target = request.target;
      if (answer.kind === 2) { net.mtxResult(answer.result, answer.error, target, request); return; }
      pending = null;
      close(target);
      switch (answer.kind) {
        case 0: case 1: net.rankFeed(answer.board, answer.rows, target, answer.header); break;
        case 5: net.patchResult(answer.status, answer.message, answer.episode, target); break;
        case 4: case 6: case 20: case 21: net.commonReceive(answer.kind, answer.status ?? answer.header ?? answer.result, target, answer.text); break;
        default: rop4RequestPolicy(answer.kind);
      }
    },
    /** MTX_Result_CB @0xb8698: pending && (error == -9 || result == 0). */
    mtxResult(result, error, target = pending?.target, request = pending) {
      if (!request || request.kind !== 2 || pending !== request) return false;
      pending = null;
      close(target);
      host.request('MTX_Result_CB', result, error);
      if (error !== -9 && result !== 0) { net.error(target, 3); return false; }
      const item = request.payload.cashItem;
      applyRoP4PurchaseResult(host, item);
      if (typeof target?.nativeResultMTX === 'function') target.nativeResultMTX(result, error);
      else if (item >= 6 && item <= 41) target?.setBuyPopupState?.(2);
      else target?.setBuyComp?.(item, true, -1);
      return true;
    },
    nativeResultMTX(result, error) { return net.mtxResult(result, error); },
    /** Common reply dispatcher @0xb86dc: coupon -37 is the native invalid arm. */
    commonReceive(kind, status, target = host.frame, text = '') {
      host.request('Network_Common_onReceiveData', kind, status);
      if (kind === 6) {
        if (status !== -37) throw new RangeError(`rop4 offline coupon: unsupported result ${status}`);
        target?.setPopupState?.(3, -1); // @0xb8a20..34, text 386; never grants
      } else if (kind === 20) net.connect(21, target); // @0xb89b8..c4
      else if (kind === 21) {
        if ((status & 0x80) !== 0) target?.setUserLogError?.(0);
        else {
          host.request('SetUserLogResult', 1, text);
          target?.setUserLogResult?.(1, text); // @0xb87bc -> TitleFrame @0xcd9b4
        }
      } else if (kind === 4 && (status === 2 || status === 3)) {
        const result = payload.smsAccept ? 0 : 1;
        host.request('SetSMSResult', result);
        target?.setSMSResult?.(result); // @0xb89cc..d4
      }
    },
    /** No coupon success is issued by local policy; keep the entry point explicit. */
    successRedeem(code, target = host.frame) {
      host.request('Network_SuccessRedeem', code);
      if (code !== -37) throw new RangeError(`rop4 offline coupon: no verified local reward for result ${code}`);
      net.commonReceive(6, code, target);
    },
    /** Patch_Result @0xb5d40, 50 = latest (51 is insufficient space). */
    patchResult(status, message = null, episode = payload.episode, target = host.frame) {
      host.request('Patch_Result', status, message);
      if (typeof target?.patchResult === 'function') target.patchResult(status, message, episode);
      else if (typeof target?.setUpdateState === 'function') {
        target.setPopupState(true);
        target.setUpdateState(status === 50 ? 4 : status === 0 ? 6 : 8, message);
      } else if (typeof target?.changeEpBuyPopState === 'function') target.changeEpBuyPopState(status === 50 || status === 0 ? 3 : 6);
      else if (typeof target?.episodePatchResult === 'function') {
        // PORT_POLICY (ROP4-D02): episode art is already bundled. Deliver its successful cached
        // completion through the native EpisodePatchResult(0) arm. The APK's 50
        // branch only targets EventMgr, so calling EpisodePatchResult(50) would strand it.
        const active = host?.patchPolicy ?? getActiveRoP4PatchPolicy();
        const remap = status === 50 && active.isEnabled('ROP4-D02');
        if (remap) active.patchFired({ id: 'ROP4-D02', site: 'network.patchResult', detail: { episode, status } });
        net.episodePatchResult(episode, remap ? 0 : status, message, target);
      }
    },
    episodePatchResult(episode, status, message = null, target = host.frame) {
      host.request('EpisodePatchResult', episode, status, message);
      target?.episodePatchResult?.(episode, status, message);
    },
    saveEpisodeVersion(episode, version) {
      host.request('FS_SaveEpisodeVersion', episode, version);
      return host.fs?.saveEpisodeVersion?.(episode, version) ?? offline?.versions.save(episode, version);
    },
    rankFeed(board, rows, target = host.frame, header = 0x53) {
      host.request(board === 'mini' ? 'Network_MiniRank_onReceiveData' : 'Network_Rank_onReceiveData', header, rows);
      if (header !== 0x53) { net.error(target, board === 'mini' ? 1 : 0); return; }
      host.localRanks ??= {};
      host.localRanks[board] = rows.map(row => ({ ...row }));
      target?.rankFeed?.(board, host.localRanks[board]);
      target?.setConnectState?.(0);
      if (target?.id === 26) {
        target.setConnectFlag?.(false);
        target.setPopupFlag?.(false);
        host.cVar.c8 = 26;
        host.changeFrame(2, 23); // @0xb8e04..0c
      }
    },
    error(target = pending?.target ?? host.frame, server = pending?.kind === 2 ? 3 : pending?.kind) {
      pending = null;
      close(target);
      host.request('Network_Error', server);
      if (server === 5 && target?.id >= 20 && target.id <= 22) {
        // @0xb8518..b853c: catalogue patch failures use this precise native arm.
        net.episodePatchResult(payload.patch, 0, null, target);
      } else if (typeof target?.networkError === 'function') target.networkError();
      else if (server === 0 || server === 1) {
        if (target?.id === 26) target?.popupState?.(1);
        else target?.rankConnectFailPopup?.();
      }
      else if (server === 3) {
        if (target?.id === 19) target?.setBuyPopupState?.(3); // @0xb866c..b867c
        else target?.setBuyComp?.(payload.cashItem, false, 3);
      }
      else if (server === 20 || server === 21) target?.setUserLogError?.(0);
      else if (server === 4) target?.setSMSResult?.(2);
      else target?.setPopupState?.(6, -1);
    },
    checkConnTime() {
      if (pending && pending.kind !== 5 && host.now() - pending.started > 0x7530) net.error();
    },
  };
  return net;
}
