// @ts-check
/** Pack-4 Network result boundary. Policy answers never write GameData directly.
 * Raw guest callers and native addresses are in network-inventory.md.
 * A plain framehost can omit offlineService to replay the APK's no-reply path;
 * the browser front end supplies it. Requests remain visible in host.requests.
 */
import { rop4RequestPolicy } from './offline-service.js';
import { getActiveRoP4PatchPolicy } from '../../domain/patches/policy.js';
import { NO_RECORD } from '../../domain/minigames/synchro.js';

const s8 = (/** @type {any} */ v) => (v & 0xff) << 24 >> 24;

/** GameData::SetSwitchBuyComp 0x917cc; costume grants belong to page state 2. */
export function applyRoP4PurchaseResult(/** @type {any} */ host, /** @type {any} */ item) {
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

function netClose(/** @type {any} */ S, /** @type {any} */ target) {
  if (target && 'connectAt' in target) target.connectAt = null;
}

function netMiniSubmission(/** @type {any} */ S) {
  const payload = S.payload;
  if (!payload.miniData || payload.miniPlayed === false) return null;
  const { round } = payload.miniData;
  // Preserve an explicitly measured 64-bit result while logging the native LOW32 argument.
  const timeMs = payload.miniTimeMs ?? payload.miniData.timeMs;
  const noTime = timeMs === NO_RECORD || timeMs === null || timeMs === undefined;
  if (payload.miniPlayed !== true && round === 1 && noTime) return null;
  return noTime ? { round } : { round, timeMs };
}

function netRankError(/** @type {any} */ target) {
  if (target?.id === 26) target?.popupState?.(1);
  else target?.rankConnectFailPopup?.();
}

/** Network_Error server arms by pending kind (0/1 rank, 3 purchase, 4 SMS, 20/21 user log). */
const NETWORK_ERROR_HANDLERS = Object.freeze({
  0: (/** @type {any} */ _S, /** @type {any} */ target) => netRankError(target),
  1: (/** @type {any} */ _S, /** @type {any} */ target) => netRankError(target),
  3: (/** @type {any} */ S, /** @type {any} */ target) => {
    if (target?.id === 19) target?.setBuyPopupState?.(3); // @0xb866c..b867c
    else target?.setBuyComp?.(S.payload.cashItem, false, 3);
  },
  4: (/** @type {any} */ _S, /** @type {any} */ target) => target?.setSMSResult?.(2),
  20: (/** @type {any} */ _S, /** @type {any} */ target) => target?.setUserLogError?.(0),
  21: (/** @type {any} */ _S, /** @type {any} */ target) => target?.setUserLogError?.(0),
});

function netDispatchError(/** @type {any} */ S, /** @type {any} */ target, /** @type {any} */ server) {
  if (server === 5 && target?.id >= 20 && target.id <= 22) {
    // @0xb8518..b853c: catalogue patch failures use this precise native arm.
    S.net.episodePatchResult(S.payload.patch, 0, null, target);
    return;
  }
  if (typeof target?.networkError === 'function') { target.networkError(); return; }
  const handler = (/** @type {any} */ (NETWORK_ERROR_HANDLERS))[server];
  if (handler) { handler(S, target); return; }
  target?.setPopupState?.(6, -1);
}

function attachNetworkBasics(/** @type {any} */ S, /** @type {any} */ _net) {
  const host = S.host;
  const payload = S.payload;
  return {
    /** @this {any} */ setServerType(/** @type {any} */ type) { payload.serverType = s8(type); host.request('Network_setServerType', s8(type)); },
    /** @this {any} */ setSmsAccept(/** @type {any} */ accept) { payload.smsAccept = !!accept; host.request('Network_setSmsAccept', !!accept); },
    /** @this {any} */ setMyData(/** @type {any} */ time, /** @type {any} */ completion, /** @type {any} */ allClear) {
      // @0xb4a70 / Community @0x55e78: completion gd+0x192a and clear-count bytes. Native serialization sends
      // seconds only when allClear==1; keep the actual input milliseconds locally.
      payload.myData = { playTimeMs: Number(time), completion: s8(completion), allClear: s8(allClear) };
      host.request('Network_setMyData', time, s8(completion), s8(allClear));
    },
    /** @this {any} */ setMiniData(/** @type {any} */ round, /** @type {any} */ time, /** @type {any} */ record = null) {
      payload.miniData = { round, timeMs: time };
      payload.miniPlayed = record?.played;
      payload.miniTimeMs = record?.lastTimeMs;
      host.request('Network_setMiniData', round, time);
    },
    /** @this {any} */ rankingSubmission(/** @type {any} */ board) {
      if (board === 'mini') return netMiniSubmission(S);
      if (board === 'total') return payload.myData ? { ...payload.myData } : null;
      throw new RangeError(`rop4 ranking submission: unknown board ${board}`);
    },
    /** Read-only ranking requests must not reuse a previous submission. */
    /** @this {any} */ clearRankingSubmission(/** @type {any} */ board) {
      if (board === 'total') delete payload.myData;
      else if (board === 'mini') { delete payload.miniData; delete payload.miniPlayed; delete payload.miniTimeMs; }
      else throw new RangeError(`rop4 ranking submission: unknown board ${board}`);
    },
    /** Frame disposal cancels its reply without reporting a native failure. */
    /** @this {any} */ cancel(/** @type {any} */ target) { if (S.pending?.target === target) { netClose(S, target); S.pending = null; } },
    /** @this {any} */ setCashItem(/** @type {any} */ item) { payload.cashItem = s8(item); host.request('Network_setCashItem', s8(item)); },
    /** @this {any} */ setRedeemCode(/** @type {any} */ code) { payload.redeemCode = String(code); host.request('Network_setRedeemCode', String(code)); },
    /** @this {any} */ setMyPhoneNum() { host.request('Network_setMyPhoneNum'); },
    /** @this {any} */ patchInit(/** @type {any} */ type) { payload.patch = s8(type); payload.episode = s8(type); host.request('Patch_InitPatchNetwork', type); },
    /** @this {any} */ requestEPDownload(/** @type {any} */ part) { payload.episode = s8(part); payload.patch = s8(part); host.request('Network_RequestEPDownload', s8(part)); },
  };
}

function attachNetworkConnect(/** @type {any} */ S, /** @type {any} */ net) {
  const host = S.host;
  const payload = S.payload;
  const offline = S.offline;
  return {
    /** Logs and validates synchronously, replies on a later event-loop tick. */
    /** @this {any} */ connect(/** @type {any} */ kind, /** @type {any} */ target = null) {
      rop4RequestPolicy(kind);
      host.request('Network_Connect', kind);
      const request = { generation: ++S.generation, kind, target: target ?? host.frame, payload: { ...payload }, started: host.now() };
      S.pending = request;
      if (!offline) return null;
      // Rank submission uses the player's actual current record, never sample rows.
      if (kind === 0 && payload.myData) offline.records.record('total', payload.myData);
      if (kind === 1 && payload.miniData) {
        // FS_InitMiniGame @0x8f0e8 has round1 / NO_RECORD before any play.
        // Synchro loss stores the same sentinel, but its played flag is set.
        const record = netMiniSubmission(S);
        if (record) offline.records.record('mini', record);
      }
      const promise = offline.request(kind, request.payload, (/** @type {any} */ answer) => {
        if (S.pending !== request) return; // superseded reply cannot answer another purchase
        net.deliver(answer, request);
      });
      promise.catch((/** @type {any} */ error) => host.services.networkError?.(error));
      return promise;
    },
    /** @this {any} */ deliver(/** @type {any} */ answer, /** @type {any} */ request = S.pending) {
      if (!request) return;
      const target = request.target;
      if (answer.kind === 2) { net.mtxResult(answer.result, answer.error, target, request); return; }
      S.pending = null;
      netClose(S, target);
      switch (answer.kind) {
        case 0: case 1: net.rankFeed(answer.board, answer.rows, target, answer.header); break;
        case 5: net.patchResult(answer.status, answer.message, answer.episode, target); break;
        case 4: case 6: case 20: case 21: net.commonReceive(answer.kind, answer.status ?? answer.header ?? answer.result, target, answer.text); break;
        default: rop4RequestPolicy(answer.kind);
      }
    },
    /** MTX_Result_CB 0xb8698: pending && (error == -9 || result == 0). */
    /** @this {any} */ mtxResult(/** @type {any} */ result, /** @type {any} */ error, /** @type {any} */ target = S.pending?.target, /** @type {any} */ request = S.pending) {
      if (!request || request.kind !== 2 || S.pending !== request) return false;
      S.pending = null;
      netClose(S, target);
      host.request('MTX_Result_CB', result, error);
      if (error !== -9 && result !== 0) { net.error(target, 3); return false; }
      const item = request.payload.cashItem;
      applyRoP4PurchaseResult(host, item);
      if (typeof target?.nativeResultMTX === 'function') target.nativeResultMTX(result, error);
      else if (item >= 6 && item <= 41) target?.setBuyPopupState?.(2);
      else target?.setBuyComp?.(item, true, -1);
      return true;
    },
    /** @this {any} */ nativeResultMTX(/** @type {any} */ result, /** @type {any} */ error) { return net.mtxResult(result, error); },
  };
}

function attachNetworkResults(/** @type {any} */ S, /** @type {any} */ net) {
  const host = S.host;
  const payload = S.payload;
  const offline = S.offline;
  return {
    /** Common reply dispatcher 0xb86dc: coupon -37 is the native invalid arm. */
    /** @this {any} */ commonReceive(/** @type {any} */ kind, /** @type {any} */ status, /** @type {any} */ target = host.frame, /** @type {any} */ text = '') {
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
    /** @this {any} */ successRedeem(/** @type {any} */ code, /** @type {any} */ target = host.frame) {
      host.request('Network_SuccessRedeem', code);
      if (code !== -37) throw new RangeError(`rop4 offline coupon: no verified local reward for result ${code}`);
      net.commonReceive(6, code, target);
    },
    /** Patch_Result 0xb5d40, 50 = latest (51 is insufficient space). */
    /** @this {any} */ patchResult(/** @type {any} */ status, /** @type {any} */ message = null, /** @type {any} */ episode = payload.episode, /** @type {any} */ target = host.frame) {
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
    /** @this {any} */ episodePatchResult(/** @type {any} */ episode, /** @type {any} */ status, /** @type {any} */ message = null, /** @type {any} */ target = host.frame) {
      host.request('EpisodePatchResult', episode, status, message);
      target?.episodePatchResult?.(episode, status, message);
    },
    /** @this {any} */ saveEpisodeVersion(/** @type {any} */ episode, /** @type {any} */ version) {
      host.request('FS_SaveEpisodeVersion', episode, version);
      return host.fs?.saveEpisodeVersion?.(episode, version) ?? offline?.versions.save(episode, version);
    },
    /** @this {any} */ rankFeed(/** @type {any} */ board, /** @type {any} */ rows, /** @type {any} */ target = host.frame, /** @type {any} */ header = 0x53) {
      host.request(board === 'mini' ? 'Network_MiniRank_onReceiveData' : 'Network_Rank_onReceiveData', header, rows);
      if (header !== 0x53) { net.error(target, board === 'mini' ? 1 : 0); return; }
      host.localRanks ??= {};
      host.localRanks[board] = rows.map((/** @type {any} */ row) => ({ ...row }));
      target?.rankFeed?.(board, host.localRanks[board]);
      target?.setConnectState?.(0);
      if (target?.id === 26) {
        target.setConnectFlag?.(false);
        target.setPopupFlag?.(false);
        host.cVar.c8 = 26;
        host.changeFrame(2, 23); // @0xb8e04..0c
      }
    },
  };
}

function attachNetworkErrors(/** @type {any} */ S, /** @type {any} */ net) {
  const host = S.host;
  return {
    /** @this {any} */ error(/** @type {any} */ target = S.pending?.target ?? host.frame, /** @type {any} */ server = S.pending?.kind === 2 ? 3 : S.pending?.kind) {
      S.pending = null;
      netClose(S, target);
      host.request('Network_Error', server);
      netDispatchError(S, target, server);
    },
    /** @this {any} */ checkConnTime() {
      if (S.pending && S.pending.kind !== 5 && host.now() - S.pending.started > 0x7530) net.error();
    },
  };
}

export function createRoP4Network(/** @type {any} */ host, /** @type {any} */ offline = null) {
  /** @type {any} */ const S = {
    host, offline,
    payload: { cashItem: 0, smsAccept: false, episode: 0, patch: 0 },
    pending: null,
    generation: 0,
    net: null,
  };
  const net = {
    offline,
    /** @this {any} */ get pending() { return S.pending; },
    /** @this {any} */ get payload() { return { ...S.payload }; },
  };
  S.net = net;
  Object.assign(
    net,
    attachNetworkBasics(S, net),
    attachNetworkConnect(S, net),
    attachNetworkResults(S, net),
    attachNetworkErrors(S, net),
  );
  return net;
}
