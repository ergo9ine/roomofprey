// @ts-check
/* GAME-PACK 3 (RoP3) server-packet layer — Network_netLibCB dispatch, the
 *  sendRank / sendCommonServer frame builders, the Rank / Common receive
 *  parsers (incl. Network_decoding), Network_setMyData, the survey opener,
 *  the MTX purchase-completion chain and the DSP result mapping.
 *
 *  Pure (no DOM, no I/O, no timers): every function is a hand-decoded port
 *  of guest3.arm32 (= v6 APK assets/guest/libroomofprey3.arm32), verified
 *  by running the guest under Unicorn (Guest3). The host owns the globals
 *  object (see createRoP3NetGlobals); functions mutate it in place and
 *  return a frozen outcome descriptor whose `calls` trace names the native
 *  callees the host must perform (socket writes, saves, state changes).
 *  NetMenu state application itself lives in netmenu.js
 *  (rop3NetChangeState); this module only decides the target state.
 *
 *  Native framing (all re-read this batch; probe = Unicorn Guest3 run):
 *  - Network_netLibCB @0x7fa98 (256 B): event 1 with r1!=0 -> Network_Error;
 *    event 1 r1==0 stores the event value (1) in the conn byte @0x7fad0
 *    (Network_Close @0x7f6c8 stores 0), then s8(getServerType)!=0 ->
 *    Network_sendCommonServer @0x7f868, ==0 -> Network_sendRank @0x7f358
 *    (arg s8 rankType). Event 0xa with len<=0 (signed) -> Error; else
 *    allocPacket @0x7f6bc (0x404 B), memset 0x100, memcpy(len): serverType
 *    s8==0 -> Network_Rank_onReceiveData(s8 rankType) then free+Close;
 *    ==1 -> Network_Common_onReceiveData and RETURN (persistent: no
 *    free/close); else Common then free+Close. Other events: no-op.
 *  - Network_Rank_onReceiveData @0x7fa1c: packet[0]!='S' (0x53) -> Error,
 *    ret 0. rankType==2 -> state 8 + Close, ret 1. Else
 *    Network_decoding @0x7ed70 over the receive buffer, then state =
 *    rankType+3 (probe: rankType 0->3, 1->4, -1->2), Close, ret 1.
 *  - Network_Common_onReceiveData @0x7f77c: packet[0]&0x80 -> Error.
 *    Dispatches on the live s8(getServerType()), NOT a packet byte:
 *    type 1: packet[0]<=1 -> Network_buyComp @0x7f70c else Error;
 *    type 4: (packet[0]-2)<=1 (unsigned) else Error, stores the serverType
 *    byte to a Network byte global, then getSmsAccept()!=0 -> state 21
 *    else 22; type 5: UM_JavaByteToInt32 @0x8f598 (big-endian s32) at
 *    packet+1 and packet+serverType -> s16 pair -> NetMenu_setOpenSurvey
 *    @0x82308 -> state = serverType (5); other types: plain return.
 *  - Network_decoding @0x7ed70: scans the first 0x100 buffer bytes with an
 *    s8 ':' counter; the token after the colon seen while the counter is
 *    5 is ATOI @0x7ed28-stored to records[0].rankNum (probe: ':77:' -> 77);
 *    counter 6 reads ONE byte after its colon and ATOIs that 1-char
 *    string into _iRankCnt (the list count); counter 8 (terminal) parses
 *    that many list rows into records[1..] — rankNum, phone (last 4
 *    chars), then playTime/percent/clearCnt (rankType 0) or the rank
 *    timer (rankType !=0). All guest-executed (audit-fix probes).
 *  - Network_setMyData @0x7fb98: myData.playTime = rankType==1 ?
 *    trunc(playTimeMs/1000) : 359999 (0x57e3f); myData+0x10 =
 *    PlaytimeForRank; +8 = compPercent byte; +9 = rankType byte; when the
 *    clear byte (s8)==8: svAnswer[qIdx]=answer0, svAnswer[qIdx+1]=answer1.
 *  - sendRank sprintf @0x969f0 formats (probe-logged): inner
 *    '%s%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d|%d' over ('/skt/wipi/'
 *    @0xa05d8, playTime, percent, clearCnt, rankTimer, svAnswer0..9),
 *    then nENCRYPTER_Encrypt @0x40d58 (key '1234' via nENCRYPTER_Init
 *    @0x40db0) turns it into uppercase hex + key-sum checksum;
 *    per-rankType line 'gameid=%s&action=S|R|B1/3&param=%s&alias=pt&min=%s'
 *    (rt 0), alias=rt (1), 'gameid=%s&action=S&param=%s&alias=survey&min=%s'
 *    (2), gameid 'pr3', min = _chPhoneNum, trailing '\n'; outer '%s %s'
 *    with 'RANKING'. The whole 0x200-byte buffer is written with flag 1.
 *  - sendCommonServer: type 5 -> 'GET_SERVER_DATE'; type 4 ->
 *    'SMSAGREE %s G1000142 %s %s' (phone, smsAccept?'Y':'N', model —
 *    probe frame 'SMSAGREE  G1000142 Y LOCALMODEL'); other types write an
 *    all-zero 0x40 frame. Write result: -0x13 or >0 is success, else
 *    Network_Error (@0x7f8d0).
 *  - MTX_Result_CB @0x7f9d4: result -9 or 0 -> GameData_setCashSwitch
 *    (selIdx,1) -> GameData_saveType(1) -> state 12 -> Close; any other
 *    result -> Error. Network_buyComp @0x7f70c is the same chain,
 *    unconditional. saveType(1) @0x4f144 = saveCashData+saveItemData.
 *  - GameData_setCashSwitch @0x4f1a4 + CASH_PRICE @0xa8020 (u16 LE
 *    500,500,500,700,1200): selIdx>4 (signed) no-op; first setSwitch(sel,
 *    value). value==1: sel0->set(4,2); sel1/2->set(3,2),set(4,2);
 *    sel3->set(1,1),set(2,1),set(4,2); sel4->set(0..3,1) (probe cash
 *    vectors in the tests). value==2: sel1/2 also set(3,2),set(4,2).
 *    Shared tail: cash slot1 owned & collItem0 unset -> popup 0xa6 +
 *    collItem0=1; slot2 owned & collItem1 unset -> popup 0xa7 + =1.
 *  - Dsp_result @0x37888 (probe): result word 0->Close+state35,
 *    1->40, 2->41, 4->42, 6->38, 7->43 (each after DSP_Close);
 *    3/5->Close only; anything else -> nothing (not even Close).
 *  - DSPLibCB @0x3796c (probe): finished byte==1 or result==-110 (-0x6e)
 *    -> no-op; result<0 -> Dsp_Error(event); else event 1: result==0 ?
 *    (word 0->DSP_UploadCheck, 1->DSP_SaveFileList, else none) :
 *    (word=2, Dsp_Error, DSP_Close); 2->state37; 3->DSP_Upload;
 *    4->DSP_Finish; 5->DSP_Delete; 6->DSP_Finish; 7->finished=1 then
 *    Dsp_result; 8->DSP_Close; other events no-op.
 */

import { rop3NetErrorOutcome } from '../domain/net-errors.js';
import { applyRoP3Patch } from '../domain/patches/policy.js';

/* ============================== constants =============================== */

export const ROP3_NETPACKET_NATIVE = Object.freeze({
  netLibCB: 0x7fa98,
  sendRank: 0x7f358,
  sendCommonServer: 0x7f868,
  rankOnReceiveData: 0x7fa1c,
  commonOnReceiveData: 0x7f77c,
  decoding: 0x7ed70,
  setMyData: 0x7fb98,
  buyComp: 0x7f70c,
  mtxResultCB: 0x7f9d4,
  setOpenSurvey: 0x82308,
  javaByteToInt32: 0x8f598,
  dspResult: 0x37888,
  dspLibCB: 0x3796c,
  cashPrice: 0xa8020,
});

/** Both frame buffers are written in full, zero-padded (probe). */
export const ROP3_RANK_FRAME_BYTES = 0x200;
export const ROP3_COMMON_FRAME_BYTES = 0x40;
/* allocPacket @0x7f6bc size; netLibCB memsets only the first 0x100. */
export const ROP3_PACKET_ALLOC_BYTES = 0x404;
export const ROP3_RECV_SCAN_BYTES = 0x100;
/* CASH_PRICE @0xa8020, five u16 LE prices by selIdx 0..4. */
export const ROP3_CASH_PRICE = Object.freeze([500, 500, 500, 700, 1200]);
/** Rank record stride 0x14; the port keeps this many list slots. */
export const ROP3_RANK_RECORD_COUNT = 20;

/* Dsp_result @0x37888 state targets by result word (null = no state). */
/** @type {any} */
export const ROP3_DSP_RESULT_STATE = Object.freeze({
  0: 35, 1: 40, 2: 41, 3: null, 4: 42, 5: null, 6: 38, 7: 43,
});

/* ============================ byte helpers ============================== */

/**
 * @param {any} v
 */
const s8 = (v) => ((v << 24) >> 24);
/**
 * @param {any} v
 */
const s16 = (v) => ((v << 16) >> 16);
/**
 * @param {any} v
 */
const u8 = (v) => (v & 0xff);

/**
 * @param {any} kind
 * @param {any} extra
 */
function outcome(kind, extra = {}) {
  const calls = Object.freeze((extra.calls || []).map(/** @param {any} c */ (c) => Object.freeze(c)));
  return Object.freeze({ kind, ...extra, calls });
}

function zeroRecord() {
  return { rankNum: 0, playTime: 0, percent: 0, clearCnt: 0, phone: '', timer: 0 };
}

/* ============================== globals ================================= */

/* The Network_* guest globals (Network_initGlobal @0x7f280 zero state).
 *  serverType/rankType are s8 bytes (setters truncate like the guest:
 *  setServerType stores u8, getServerType sign-extends); smsAccept is u8.
 *  `cash`/`collItem` mirror the GameData switch banks setCashSwitch writes;
 *  `rankCount` is decoding's list-count byte. */
/**
 * @param {any} init
 */
export function createRoP3NetGlobals(init = {}) {
  const g = {
    serverType: 0,
    rankType: -1,
    smsAccept: 0,
    cashValue: 0,
    connFlag: 0,
    commonStoredByte: 0,
    percent: 0,
    clearCnt: 0,
    svAnswers: new Array(10).fill(0),
    records: Array.from({ length: ROP3_RANK_RECORD_COUNT }, zeroRecord),
    rankCount: 0,
    myData: { playTime: 0, rankTimer: 0, percent: 0, rankTypeByte: -1, phone: '', min: '' },
    selIdx: 0,
    surveyA: 0,
    surveyB: 0,
    surveyAnswer: 5,
    cash: [0, 0, 0, 0, 0],
    collItem: [0, 0, 0, 0],
    dspResultWord: 0,
    dspFinished: false,
  };
  return Object.assign(g, init);
}

/* Network_initGlobal @0x7f280: net bytes to zero, rankType to -1, list
 *  records zeroed (the guest's zero loop); GameData-side fields survive
 *  on the port exactly as the guest's GameData does. */
/**
 * @param {any} g
 */
export function rop3NetInitGlobal(g) {
  g.serverType = 0;
  g.rankType = -1;
  g.smsAccept = 0;
  g.cashValue = 0;
  g.connFlag = 0;
  g.commonStoredByte = 0;
  g.rankCount = 0;
  g.records = Array.from({ length: ROP3_RANK_RECORD_COUNT }, zeroRecord);
  return g;
}

/**
 * @param {any} g
 */
export const rop3GetServerType = (g) => s8(g.serverType);
/**
 * @param {any} g
 */
export const rop3GetRankType = (g) => s8(g.rankType);
/**
 * @param {any} g
 * @param {any} v
 */
export function rop3SetServerType(g, v) { g.serverType = u8(v); }
/**
 * @param {any} g
 * @param {any} v
 */
export function rop3SetRankType(g, v) { g.rankType = s8(v); }
/**
 * @param {any} g
 * @param {any} v
 */
export function rop3SetSmsAccept(g, v) { g.smsAccept = u8(v); }
/* Network_setCashValue @0x7ebdc: flag==0 stores v, else stores -1. */
/**
 * @param {any} g
 * @param {any} v
 * @param {any} flag
 */
export function rop3SetCashValue(g, v, flag) { g.cashValue = (flag | 0) === 0 ? (v | 0) : -1; }

/* ============================ leaf parsers ============================== */

/* ATOI @0x7ed28 (guest-executed): no sign handling — a first byte that
 *  is 0 or whose (byte-0x30) unsigned exceeds 9 returns 0 ('-5' -> 0);
 *  digits accumulate in 32 bits and wrap ('4294967296' -> 0,
 *  '2147483648' -> -2147483648, '9999999999' -> 1410065407). */
/**
 * @param {any} text
 */
export function rop3Atoi(text) {
  let n = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (c === 0) break;
    const d = c - 0x30;
    if (d < 0 || d > 9) break;
    n = (n * 10 + d) >>> 0;
  }
  return n >= 0x80000000 ? n - 0x100000000 : n;
}

/* nENCRYPTER_Encrypt2 @0x40b8c with the sendRank key (nENCRYPTER_Init
 *  @0x40db0 = SetKeyStr @0x40d88; sendRank's key string is '1234',
 *  probe-logged). Per byte: the key index pre-increments (the first
 *  byte uses key[1]) and wraps at the key length; out is the XOR byte
 *  as two uppercase hex chars ("0%X" for x<=0xf, else "%X"). After the
 *  last byte, (sum of the key bytes used) & 0xff is appended the same
 *  way. Guest-executed: '' -> '00', 'A' -> '7332'. */
export const ROP3_RANK_ENCRYPT_KEY = '1234';
/**
 * @param {any} plain
 */
export function rop3EncryptRankParam(plain) {
  const key = ROP3_RANK_ENCRYPT_KEY;
  let ki = 0;
  let sum = 0;
  let out = '';
  for (let i = 0; i < plain.length; i += 1) {
    ki += 1;
    if (ki >= key.length) ki = 0;
    const k = key.charCodeAt(ki);
    sum += k;
    out += (plain.charCodeAt(i) ^ k).toString(16).toUpperCase().padStart(2, '0');
  }
  out += (sum & 0xff).toString(16).toUpperCase().padStart(2, '0');
  return out;
}

/* Item_insertItem @0x69510: insert at the first empty slot of the
 *  16-slot bag; a full bag keeps nothing (returns false — the native
 *  grant is lost while the collection bit still sets). The port's live
 *  inventory is a dense s8 list, so the first empty slot is the end;
 *  ids ride in s8 form (166 -> -90, 167 -> -89). */
/**
 * @param {any} itemSlots
 * @param {any} itemId
 */
export function rop3InsertItem(itemSlots, itemId) {
  if (!Array.isArray(itemSlots) || itemSlots.length >= 16) return false;
  itemSlots.push(itemId >= 128 ? itemId - 256 : itemId);
  return true;
}

/* UM_JavaByteToInt32 @0x8f598: big-endian s32 (first byte signed). */
/**
 * @param {any} bytes
 * @param {any} off
 */
export function rop3JavaByteToInt32(bytes, off) {
  const b0 = bytes[off] | 0;
  const hi = b0 >= 0x80 ? b0 - 0x100 : b0;
  return (hi << 24) | ((bytes[off + 1] | 0) << 16) | ((bytes[off + 2] | 0) << 8) | (bytes[off + 3] | 0);
}

/**
 * @param {any} bytes
 * @param {any} start
 */
function tokenAt(bytes, start) {
  let end = start;
  while (end < bytes.length && bytes[end] !== 0x0a && bytes[end] !== 0) end += 1;
  let text = '';
  for (let i = start; i < end; i += 1) text += String.fromCharCode(bytes[i]);
  return { text, end };
}

/* ============================== setMyData =============================== */

/* SurveyQ_getSurveyQIdx @0x80104: sel*3 natively, sel*2 patched. */
/**
 * @param {any} surveySel
 * @param {any} policy
 */
export function rop3SurveyQIdx(surveySel, policy = null) {
  const sel = s8(surveySel);
  if (applyRoP3Patch(policy, 'ROP3-B29', 'netCodec:surveyQIdxStride2', { surveySel: sel })) return sel * 2;
  return sel * 3;
}

/* Network_setMyData @0x7fb98 writes _cRankData[0] (GOT 0x5ac -> 0xbe574) in place:
 *  +4 = s8(_iClearCnt)==1 ? trunc(_lPlayTime/1000) : 359999 (ldrsb GOT 0x354 = _iClearCnt @0x7fbac,
 *  literal 0x57e3f @0x7fc8c); +0x10 = GameFrame_getRankTimerLimit() @0x7fbc8 (seconds: 600 or
 *  (600000 - GameFrame+0x50)/1000, @0x4ffec); CollMain_checkCompPercent(0) @0x7fbd4; +9 = _iClearCnt,
 *  +8 = _iCompPercent @0x7fbfc/@0x7fc00; s8(_iConnType)==8 (GOT 0xb08 @0x7fbd8) -> the two
 *  setSvAnswerSwitch writes + saveCashData @0x7fc28-@0x7fc80. rankNum (+0) and phone (+0xa) are NOT written. */
/**
 * @param {any} g
 * @param {any} live
 * @param {any} policy
 */
export function rop3SetMyData(g, live = {}, policy = null) {
  const clear = s8(live.clearCnt || 0);
  const r0 = g.records[0];
  r0.playTime = clear === 1 ? (Math.trunc((live.playTimeMs || 0) / 1000) | 0) : 359999; // signed __aeabi_ldivmod @0x7fc20, low word @0x7fbc4 [R#16]
  r0.timer = (live.rankTimer ?? 600) | 0;
  r0.percent = s8(u8(live.percent || 0));
  r0.clearCnt = clear;
  g.myData = { playTime: r0.playTime, rankTimer: r0.timer, percent: u8(live.percent || 0), rankTypeByte: rop3GetRankType(g), phone: String(live.phone || ''), min: String(live.phone || '') };
  g.percent = u8(live.percent || 0);
  g.clearCnt = clear;
  const svWrites = [];
  if (s8(live.connType ?? 0) === 8) {
    const q = (live.surveySel !== undefined && !Number.isInteger(live.surveyQIdx))
      ? rop3SurveyQIdx(live.surveySel, policy)
      : ((live.surveyQIdx || 0) | 0);
    const a0 = s8(live.selectAnswer0 || 0);
    const a1 = s8(live.selectAnswer1 || 0);
    if (q >= 0 && q < g.svAnswers.length) { g.svAnswers[q] = a0; svWrites.push([q, a0]); }
    if (q + 1 >= 0 && q + 1 < g.svAnswers.length) { g.svAnswers[q + 1] = a1; svWrites.push([q + 1, a1]); }
  }
  return Object.freeze({ svWrites: Object.freeze(svWrites.map(/** @param {any} w */ (w) => Object.freeze(w))), saveCash: s8(live.connType ?? 0) === 8 });
}

/* ============================ frame builders ============================ */

/**
 * @param {any} text
 * @param {any} size
 */
function frameFromText(text, size) {
  const frame = new Uint8Array(size);
  const bytes = new TextEncoder().encode(text);
  frame.set(bytes.subarray(0, size));
  return frame;
}

/* Network_sendRank @0x7f358: builds the RANKING line for rankTypes
 *  0/1/2 and writes the whole 0x200-byte frame with flag 1 (probe).
 *  The param is NOT plaintext: the guest formats
 *  '/skt/wipi/<playTime>|<percent>|<clearCnt>|<rankTimer>|<sv0..9>'
 *  ('/skt/wipi/' @0xa05d8 is the %s literal) and runs it through
 *  nENCRYPTER_Encrypt; min= is the handset phone (_chPhoneNum). */
export const ROP3_RANK_PARAM_PREFIX = '/skt/wipi/';
/**
 * @param {any} g
 */
export function rop3SendRank(g) {
  const rankType = rop3GetRankType(g);
  if (rankType !== 0 && rankType !== 1 && rankType !== 2) {
    throw new RangeError(`rop3SendRank: unsupported rankType ${rankType} (guest arms cover 0/1/2)`);
  }
  const sv = g.svAnswers.map(/** @param {any} v */ (v) => s8(v));
  const plain = `${ROP3_RANK_PARAM_PREFIX}${g.myData.playTime | 0}|${g.percent | 0}|${g.clearCnt | 0}|${g.myData.rankTimer | 0}|${sv.join('|')}`;
  const param = rop3EncryptRankParam(plain);
  const line = rankType === 2
    ? `gameid=pr3&action=S&param=${param}&alias=survey&min=${g.myData.phone}\n`
    : `gameid=pr3&action=S|R|B1/3&param=${param}&alias=${rankType === 1 ? 'rt' : 'pt'}&min=${g.myData.phone}\n`;
  const text = `RANKING ${line}`;
  const frame = frameFromText(text, ROP3_RANK_FRAME_BYTES);
  return outcome('rank-frame', {
    text, frame,
    calls: [['MX_netSocketWrite', frame, ROP3_RANK_FRAME_BYTES, 1]],
  });
}

/* Network_sendCommonServer @0x7f868: type 5 asks for the server date,
 *  type 4 reports the SMS agreement; every other type still writes an
 *  all-zero 0x40 frame. `env` = { phone, model } (handset strings). */
/**
 * @param {any} g
 * @param {any} env
 */
export function rop3SendCommon(g, env = {}) {
  const serverType = rop3GetServerType(g);
  let text = '';
  if (serverType === 5) text = 'GET_SERVER_DATE';
  else if (serverType === 4) text = `SMSAGREE ${env.phone || ''} G1000142 ${g.smsAccept !== 0 ? 'Y' : 'N'} ${env.model || ''}`;
  const frame = frameFromText(text, ROP3_COMMON_FRAME_BYTES);
  return outcome('common-frame', {
    text, frame,
    calls: [['MX_netSocketWrite', frame, ROP3_COMMON_FRAME_BYTES, 1]],
  });
}

/* sendCommonServer's write-result gate @0x7f8d0: -0x13 (-19) or any
 *  positive return is success; anything else runs Network_Error. */
/**
 * @param {any} g
 * @param {any} mxRet
 */
export function rop3CommonWriteOutcome(g, mxRet) {
  if (mxRet === -0x13 || mxRet > 0) return outcome('sent');
  return rop3NetErrorOutcome(g.serverType);
}

/* =============================== decoding =============================== */

/* Network_decoding @0x7ed70 over the receive buffer (the guest reads
 *  its global buffer from offset 0; Rank has already checked 'S').
 *  Guest-executed grammar: an s8 ':' counter over the first 0x100
 *  bytes. Counter 5: the token after the colon (to '\n') is ATOI'd
 *  into records[0].rankNum (the player's own row). Counter 6: ONE byte
 *  after the colon, ATOI'd as a 1-char string, becomes _iRankCnt (the
 *  list count; g.rankCount here). Counter 8 (terminal): for each of
 *  rankCount rows, successive '\n' tokens fill records[1+idx] —
 *  rankNum, phone (last 4 chars of the token), then for rankType 0
 *  playTime/percent/clearCnt, for rankType !=0 the rank timer. A
 *  rankCount <= 0 parses no rows. Native reads past a missing '\n'
 *  into adjacent memory; the port ends tokens at '\n', NUL, or the
 *  buffer end instead (fail-safe, noted in the batch report). */
/**
 * @param {any} g
 * @param {any} buf
 */
export function rop3DecodeRank(g, buf) {
  /**
   * @param {any} i
   */
  const byteAt = (i) => (i < buf.length ? buf[i] : 0);
  const rankType = rop3GetRankType(g);
  let field = 0;
  let pos = 0;
  while (pos <= 0xff) {
    if (byteAt(pos) !== 0x3a) { pos += 1; continue; }
    const c = s8(field);
    if (c === 5) {
      const tok = tokenAt(buf, pos + 1);
      g.records[0].rankNum = rop3Atoi(tok.text);
      field = s8(field + 1);
      pos = tok.end + 1;
      continue;
    }
    if (c === 6) {
      const ch = String.fromCharCode(byteAt(pos + 1));
      g.rankCount = s8(rop3Atoi(ch));
      field = s8(field + 1);
      pos += 1;
      continue;
    }
    if (c === 8) {
      const count = s8(g.rankCount);
      let p = pos;
      for (let idx = 0; idx < count && idx + 1 < g.records.length; idx += 1) {
        const rec = g.records[idx + 1];
        let tok = tokenAt(buf, p + 1);
        rec.rankNum = rop3Atoi(tok.text);
        p = tok.end;
        tok = tokenAt(buf, p + 1);
        rec.phone = tok.text.slice(-4);
        p = tok.end;
        if (rankType === 0) {
          tok = tokenAt(buf, p + 1); rec.playTime = rop3Atoi(tok.text); p = tok.end;
          tok = tokenAt(buf, p + 1); rec.percent = s8(rop3Atoi(tok.text)); p = tok.end;
          tok = tokenAt(buf, p + 1); rec.clearCnt = s8(rop3Atoi(tok.text)); p = tok.end;
        } else {
          tok = tokenAt(buf, p + 1); rec.timer = rop3Atoi(tok.text); p = tok.end;
        }
      }
      return g.records; // the counter-8 arm returns from decoding
    }
    field = s8(field + 1);
    pos += 1;
  }
  return g.records;
}

/* ============================ receive paths ============================= */

/* Network_Rank_onReceiveData @0x7fa1c (packet read from the buffer). */
/**
 * @param {any} g
 * @param {any} buf
 */
export function rop3RankOnReceive(g, buf) {
  const rankType = rop3GetRankType(g);
  if ((buf[0] | 0) !== 0x53) {
    return outcome('error-state', { ...rop3NetErrorOutcome(g.serverType), ret: 0 });
  }
  if (rankType === 2) {
    return outcome('state', {
      to: 8, ret: 1,
      calls: [['NetMenu_changeNetState', 0, 8], ['Network_Close']],
    });
  }
  rop3DecodeRank(g, buf);
  const to = rankType + 3;
  return outcome('state', {
    to, ret: 1,
    calls: [['NetMenu_changeNetState', 0, to], ['Network_Close']],
  });
}

/* NetMenu_setOpenSurvey @0x82308 answer mapping (probe-verified):
 *  a==2010: b 6..9->0, 10..12->1, else 5; a==2011: b 1..3->2, 4..6->3,
 *  7..9->4, else 5; any other a -> 5. Then setSurveyMenu(1). */
/**
 * @param {any} a
 * @param {any} b
 */
export function rop3SurveyAnswerFor(a, b) {
  const x = s16(a);
  const y = s16(b);
  if (x === 2010) {
    if (y >= 6 && y <= 9) return 0;
    if (y >= 10 && y <= 12) return 1;
    return 5;
  }
  if (x === 2011) {
    if (y >= 1 && y <= 3) return 2;
    if (y >= 4 && y <= 6) return 3;
    if (y >= 7 && y <= 9) return 4;
    return 5;
  }
  return 5;
}

/**
 * @param {any} g
 * @param {any} a
 * @param {any} b
 */
export function rop3SetOpenSurvey(g, a, b) {
  g.surveyA = s16(a);
  g.surveyB = s16(b);
  g.surveyAnswer = rop3SurveyAnswerFor(a, b);
  return outcome('survey-open', {
    answer: g.surveyAnswer,
    calls: [['NetMenu_setSurveyMenu', 1]],
  });
}

/** Cash-tail grant: 0xa6 from cash slot 1 / coll 0, 0xa7 from slot 2 / coll 1.  @param {any} g @param {any} options @param {any} sel*/
function grantCashKeys(g, options, sel) {
  const want = [];
  if (g.cash[1] !== 0 && g.collItem[0] === 0) want.push([0, 0xa6]);
  if (g.cash[2] !== 0 && g.collItem[1] === 0) want.push([1, 0xa7]);
  if (Array.isArray(options?.itemSlots)) {
    const free = Math.max(0, 16 - options.itemSlots.length);
    if (want.length > free && applyRoP3Patch(options?.policy ?? null, 'ROP3-B29', 'netCodec:cashFullBagGuard', { sel, len: options.itemSlots.length })) {
      want.length = free;
    }
  }
  /** @type {any[]} */ const popups = [];
  for (const [idx, key] of want) { g.collItem[idx] = 1; popups.push(key); }
  return popups;
}

/* GameData_setCashSwitch @0x4f1a4 (probe-verified grant math).
 *  Mutates g.cash / g.collItem; returns the collection items the tail
 *  grants (Item_insertItem @0x69510 of 0xa6 for cash slot 1, 0xa7 for
 *  slot 2, each only once — the host inserts them into the live bag
 *  via rop3InsertItem before saveType(1) persists it). A selIdx
 *  outside 0..4 is a no-op (the guest's signed >4 return; negative
 *  indices would write out of bounds in the guest and fail closed here). */
/**
 * @param {any} g
 * @param {any} selIdx
 * @param {any} value
 * @param {any} options
 */
export function rop3ApplyCashSwitch(g, selIdx, value, options = {}) {
  const sel = s8(selIdx);
  /** @type {any[]} */ const popups = [];
  if (sel < 0 || sel > 4) return Object.freeze({ popups: Object.freeze(popups) });
  const v = u8(value);
  /**
   * @param {any} idx
   * @param {any} val
   */
  const set = (idx, val) => { g.cash[idx] = u8(val); };
  set(sel, v);
  if (v === 1) {
    if (sel === 0) set(4, 2);
    else if (sel === 1 || sel === 2) { set(3, 2); set(4, 2); }
    else if (sel === 3) { set(1, 1); set(2, 1); set(4, 2); }
    else if (sel === 4) { set(0, 1); set(1, 1); set(2, 1); set(3, 1); }
  } else if (v === 2) {
    if (sel === 1 || sel === 2) { set(3, 2); set(4, 2); }
  }
  popups.push(...grantCashKeys(g, options, sel));
  return Object.freeze({ popups: Object.freeze(popups) });
}

/* Network_buyComp @0x7f70c: grant the selected item, persist with
 *  saveType(1) (cash+item records), land on NetMenu state 12, close. */
/**
 * @param {any} g
 * @param {any} selIdx
 * @param {any} options
 */
export function rop3BuyComp(g, selIdx, options = {}) {
  const sel = s8(selIdx);
  const { popups } = rop3ApplyCashSwitch(g, sel, 1, options);
  return outcome('state', {
    to: 12,
    popups,
    inserts: popups, // Item_insertItem ids the host must add to the live bag
    calls: [
      ['GameData_setCashSwitch', sel, 1],
      ['GameData_saveType', 1],
      ['NetMenu_changeNetState', 0, 12],
      ['Network_Close'],
    ],
  });
}

/* MTX_Result_CB @0x7f9d4: only results -9 and 0 complete the purchase;
 *  every other result runs Network_Error with no grant and no save. */
/**
 * @param {any} g
 * @param {any} result
 * @param {any} selIdx
 * @param {any} options
 */
export function rop3MtxResult(g, result, selIdx, options = {}) {
  if (result === -9 || result === 0) return rop3BuyComp(g, selIdx, options);
  return rop3NetErrorOutcome(g.serverType);
}

/* Network_Common_onReceiveData @0x7f77c (dispatch on live serverType). */
/**
 * @param {any} g
 * @param {any} buf
 * @param {any} options
 */
export function rop3CommonOnReceive(g, buf, options = {}) {
  if ((buf[0] | 0) & 0x80) return rop3NetErrorOutcome(g.serverType);
  const serverType = rop3GetServerType(g);
  if (serverType === 1) {
    if ((buf[0] | 0) <= 1) return rop3BuyComp(g, g.selIdx | 0, options);
    return rop3NetErrorOutcome(g.serverType);
  }
  if (serverType === 4) {
    if ((((buf[0] | 0) - 2) >>> 0) > 1) return rop3NetErrorOutcome(g.serverType);
    g.commonStoredByte = u8(serverType);
    const to = g.smsAccept !== 0 ? 21 : 22;
    return outcome('state', {
      to,
      calls: [['NetMenu_changeNetState', 0, to]],
    });
  }
  if (serverType === 5) {
    const a = rop3JavaByteToInt32(buf, 1);
    const b = rop3JavaByteToInt32(buf, serverType);
    const open = rop3SetOpenSurvey(g, a, b);
    return outcome('state', {
      to: serverType,
      answer: open.answer,
      calls: [...open.calls, ['NetMenu_changeNetState', 0, serverType]],
    });
  }
  return outcome('ignored');
}

/* ============================== netLibCB ================================ */

/* Network_netLibCB @0x7fa98: (event, len, data). Receive copies land in
 *  a 0x404-byte packet buffer (guest memsets 0x100 then memcpy(len);
 *  the port caps the copy at the allocation). serverType 1 receives
 *  stay persistent (no tail Close); all other receives close. */
/**
 * @param {any} g
 * @param {any} event
 * @param {any} len
 * @param {any} data
 * @param {any} options
 */
export function rop3NetLibCB(g, event, len, data, options = {}) {
  if (event === 1) {
    if ((len | 0) !== 0) return rop3NetErrorOutcome(g.serverType);
    g.connFlag = 1; // @0x7fad0 stores the event value (1) in the conn byte
    if (rop3GetServerType(g) !== 0) return rop3SendCommon(g, g.handset || {});
    return rop3SendRank(g);
  }
  if (event === 0x0a) {
    if ((len | 0) <= 0) return rop3NetErrorOutcome(g.serverType);
    const buf = new Uint8Array(ROP3_PACKET_ALLOC_BYTES);
    const src = data || new Uint8Array(0);
    buf.set(src.subarray(0, Math.min(len | 0, src.length, ROP3_PACKET_ALLOC_BYTES)));
    const serverType = rop3GetServerType(g);
    // tailClose is the netLibCB-level packet free/Close tail only:
    // serverType 1 skips it (buyComp's own Network_Close still runs
    // inside its call trace). Any Network_Close clears the conn byte.
    if (serverType === 0) {
      const res = rop3RankOnReceive(g, buf);
      g.connFlag = 0;
      return outcome(res.kind, { ...res, tailClose: true, calls: [...res.calls] });
    }
    const res = rop3CommonOnReceive(g, buf, options);
    if (res.calls.some(/** @param {any} c */ (c) => c[0] === 'Network_Close')) g.connFlag = 0;
    if (serverType === 1) return outcome(res.kind, { ...res, tailClose: false });
    g.connFlag = 0;
    return outcome(res.kind, {
      ...res,
      tailClose: true,
      calls: [...res.calls, ['Network_Close']],
    });
  }
  return outcome('ignored');
}

/* ================================= DSP ================================== */

/* Dsp_result @0x37888: DSP_Close first (except out-of-map results,
 *  which do nothing at all), then the mapped NetMenu state if any. */
/**
 * @param {any} g
 */
export function rop3DspResult(g) {
  const word = g.dspResultWord | 0;
  if (!(word in ROP3_DSP_RESULT_STATE)) return outcome('ignored');
  const to = ROP3_DSP_RESULT_STATE[word];
  const calls = [['DSP_Close']];
  if (to !== null) calls.push(['NetMenu_changeNetState', 0, to]);
  return outcome(to === null ? 'dsp-close' : 'state', { to, calls });
}

/* DSPLibCB @0x3796c: (event, result). See the header table; the
 *  finished byte and result==-110 gate everything, negative results run
 *  Dsp_Error(event). Event 7 marks finished then runs Dsp_result. */
/**
 * @param {any} g
 * @param {any} event
 * @param {any} result
 */
export function rop3DspLibCB(g, event, result) {
  const ev = event | 0;
  const res = result | 0;
  if (g.dspFinished) return outcome('ignored');
  if (res === -0x6e) return outcome('ignored');
  if (res < 0) return outcome('dsp-error', { calls: [['Dsp_Error', ev]] });
  switch (ev) {
    case 1: {
      if (res === 0) {
        const word = g.dspResultWord | 0;
        if (word === 0) return outcome('dsp-upload-check', { calls: [['DSP_UploadCheck']] });
        if (word === 1) return outcome('dsp-save-file-list', { calls: [['DSP_SaveFileList']] });
        return outcome('ignored');
      }
      g.dspResultWord = 2;
      return outcome('dsp-error', { calls: [['Dsp_Error', ev], ['DSP_Close']] });
    }
    case 2:
      return outcome('state', { to: 37, calls: [['NetMenu_changeNetState', 0, 37]] });
    case 3:
      return outcome('dsp-upload', { calls: [['DSP_Upload']] });
    case 4:
      return outcome('dsp-finish', { calls: [['DSP_Finish']] });
    case 5:
      return outcome('dsp-delete', { calls: [['DSP_Delete']] });
    case 6:
      return outcome('dsp-finish', { calls: [['DSP_Finish']] });
    case 7: {
      g.dspFinished = true;
      return rop3DspResult(g);
    }
    case 8:
      return outcome('dsp-close', { calls: [['DSP_Close']] });
    default:
      return outcome('ignored');
  }
}
