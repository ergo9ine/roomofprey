/** P6-EA offline-server port: byte-exact bridge composer as a state machine.
 *
 *  Owns ONLY this file (plus src/game/rop6/offline-server.js).
 *  Rules/addresses: `.analysis/rop6/audit/EA-offline-server.md`.
 *  Every expectation below cites the bridge VA or .rodata literal it comes
 *  from; literals were machine-audited against libmoderncity2_bridge.so.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6OfflineServer, __test } from '../src/game/rop6/offline-server.js';

const {
  blankState, parseBridgeInt, paramInt, paramValue, syncGate, satAdd,
  sortedInsert, sortedHas, serializeChapters, serializeEndings,
  serializeVectors, serializeProfiles, buildProfile, buildBadges,
  gachaDraw, gachaEnable, presentApply, theatreFlag, ROUTES, FN_MAP,
  bannerAssetFor, BANNER_URL_PREFIX, BANNER_NAMES,
  STATIC_FN, PRICE_FILM, PRICE_TOKEN, PRICE_CASH, IAP_TABLE, FILM_TABLE,
  TOKEN_TABLE, CASH_TABLE, PRESENT_TABLE, EXTRA_BOUNDS, claimReader,
  countNeither, countEq3, L_FINAL_4107, L_FINAL_4108,
} = __test;

function fresh() {
  return createRoP6OfflineServer();
}

function body(s, url, params) {
  const r = s.request(url, params);
  assert.equal(r.code, 200);
  return r.body;
}

// ---- A. state + parsers ----

test('fresh state is all zeros (loader failure skips memcpy @0x221a38)', () => {
  const st = blankState();
  for (const k of ['profile', 'curEp', 'lastClearEp', 'lastClearMs', 'nextMs',
    'lastClearCh', 'film', 'token', 'cash', 'watch', 'intuition', 'coupon',
    'rng', 'push', 'receive', 'discard', 'syncInit', 'bonusFlag', 'txnIdx',
    'txnOpen', 'txnNext']) {
    assert.equal(st[k], 0, k);
  }
  assert.equal(st.pieces.length, 41);
  assert.equal(st.scores.length, 41);
  assert.equal(st.status.length, 30);
  assert.equal(st.cleared.length, 64);
  assert.equal(st.ending.length, 55);
  assert.equal(st.goal.length, 751);
  assert.deepEqual(st.presents, []);
  assert.deepEqual(st.medals, []);
});

test('int parser @0x1e5fbc: strict int32, 11th digit fails, no wrap', () => {
  assert.deepEqual(parseBridgeInt('123&', 0), { value: 123, end: 3 });
  assert.deepEqual(parseBridgeInt('-42', 0), { value: -42, end: 3 });
  assert.deepEqual(parseBridgeInt('0007', 0), { value: 7, end: 4 });
  assert.deepEqual(parseBridgeInt('-0', 0), { value: 0, end: 2 });
  assert.deepEqual(parseBridgeInt('000', 0), { value: 0, end: 3 }); // all-zero ok
  assert.deepEqual(parseBridgeInt('00000000001', 0), { value: 1, end: 11 }); // zeros free
  assert.equal(parseBridgeInt('', 0), null);
  assert.equal(parseBridgeInt('-', 0), null);
  assert.equal(parseBridgeInt('x', 0), null);
  // an 11th significant digit fails (w1=0x22 @0x1e61c8/@0x1e621c).
  assert.equal(parseBridgeInt('12345678901234', 0), null);
  assert.equal(parseBridgeInt('12345678901', 0), null); // 11 significant
  assert.equal(parseBridgeInt('0000000000012345678901', 0), null); // zeros free, 11 count
  // int32 range enforced, never wrapped (@0x1e6200/@0x1e6208).
  assert.equal(parseBridgeInt('4294967297', 0), null);
  assert.equal(parseBridgeInt('2147483648', 0), null);
  assert.deepEqual(parseBridgeInt('2147483647', 0), { value: 2147483647, end: 10 });
  assert.deepEqual(parseBridgeInt('-2147483648', 0), { value: -2147483648, end: 11 });
  assert.equal(parseBridgeInt('-2147483649', 0), null);
  assert.equal(parseBridgeInt('12x', 0).value, 12);
});

test('param readers: first occurrence, &-cut, fail-to-default @0x22dee8', () => {
  assert.equal(paramInt('a=1&i=42&i=7', 'i=', -1), 42);
  assert.equal(paramInt('a=1', 'i=', -1), -1);
  assert.equal(paramInt('i=&a=1', 'i=', -1), -1);
  assert.equal(paramInt('i=xyz', 'i=', 9), 9);
  assert.equal(paramValue('fn=Login&x=1', 'fn='), 'Login');
  assert.equal(paramValue('x=1', 'fn='), null);
});

test('satAdd matches the sub/cmp/csel @0x2253c8 (cap 1000000000)', () => {
  assert.equal(satAdd(0, 3000), 3000);
  assert.equal(satAdd(1000000000, 1), 1000000000);
  assert.equal(satAdd(999999990, 10), 1000000000);
  assert.equal(satAdd(5, 0), 5);
  assert.equal(satAdd(999999000, 1000), 1000000000, 'exact 1e9: no cap taken');
  assert.equal(satAdd(999999001, 1000), 1000000000, 'exact 1e9: cap taken');
});

test('sorted set helpers match lower_bound insert-or-probe', () => {
  const v = [3, 7];
  assert.equal(sortedInsert(v, 5), 1);
  assert.deepEqual(v, [3, 5, 7]);
  assert.equal(sortedInsert(v, 5), 0);
  assert.equal(sortedHas(v, 7), true);
  assert.equal(sortedHas(v, 6), false);
});

// ---- B. game routes ----

test('router census: 43 matched URLs + 88 legacy fn names + hybrid 44th', () => {
  assert.equal(ROUTES.length, 43);
  assert.equal(FN_MAP.size, 88);
  assert.equal(STATIC_FN.length, 14);
  const s = fresh();
  assert.equal(body(s, '/auth/statusAccountPortability', ''), '{"RST":1,"result_code":0}');
  assert.equal(body(s, '/nothing/here', ''), '{"RST":1,"result_code":0}');
  assert.equal(body(s, '/nothing/here', 'fn=Bogus'), '{"RST":1,"result_code":0}');
});

test('login body byte-exact on fresh state (@0x2239bc)', () => {
  const s = fresh();
  assert.equal(body(s, '/auth/login', ''), '{\n'
    + '            "result_code":0,\n'
    + '            "message_desc":"",\n'
    + '            "token":{\n'
    + '                "access_token":"myst2-offline-access",\n'
    + '                "refresh_token":"myst2-offline-refresh"\n'
    + '            },\n'
    + '            "warning":0,\n'
    + '            "terms_version":0,\n'
    + '            "account_portability_active_flag":0,\n'
    + '            "coupon_view_active_flag":1,\n'
    + '            "ap_join_lock_day":0,\n'
    + '            "ap_lock_day":0,\n'
    + '            "updated_push_switch":0,\n'
    + '            "result_switch":1,\n'
    + '            "button":{\n'
    + '                "theatre_onoff":0,\n'
    + '                "recommend_onoff":0\n'
    + '            },\n'
    + '            "badge":{\n'
    + '                "post_count":0,\n'
    + '                "new_episode_onoff":0,\n'
    + '                "shop_event_onoff":0,\n'
    + '                "eventnoti_badge":0\n'
    + '            },\n'
    + '            "banner_count":0,\n'
    + '            "banner_list":[],\n'
    + '            "banner_url":"",\n'
    + '            "remain_sec":0,\n'
    + '            "info":{\n'
    + '                "platform_user_id":"offline",\n'
    + '                "point_amount":0,\n'
    + '                "episode_dc_coupon_count":0,\n'
    + '                "account_portability_registered":0\n'
    + '            },\n'
    + '            "platform_user_id":"offline",\n'
    + '            "episode_dc_coupon_count":0,\n'
    + '            "account_portability_registered":0,\n'
    + '            "cpa":{\n'
    + '                "cpa_1":0,\n'
    + '                "cpa_2":-1,\n'
    + '                "cpa_3":-1\n'
    + '            },\n'
    + '            "forcibly_sync_flag":0,\n'
    + '            "external_link_enable":0,\n'
    + '            "external_link_url":"",\n'
    + '            "brandshop_enable":0,\n'
    + '            "brandshop_url":"",\n'
    + '            "policy_addition_enable":0,\n'
    + '            "policy_addition_url":"",\n'
    + '            "account_portability_id":"",\n'
    + '            "account_portability_email":""\n'
    + '        }');
});

test('checkMarket 5-region vs checkDisplay 6-region (@0x223640/@0x223f10)', () => {
  const s = fresh();
  const m = body(s, '/auth/checkMarket', '');
  const d = body(s, '/auth/checkDisplay', '');
  assert.equal(m, d); // same shape AND same flags on fresh state
  assert.ok(m.indexOf('"updated_push_switch":0') >= 0);
  assert.ok(m.indexOf('"theatre_onoff":0') >= 0);
  assert.ok(m.indexOf('"banner_list":[]\n        }') >= 0);
  assert.equal(m.indexOf('episode_items'), -1);
  // display calls the 6-region helper (bl @0x222c54 @0x223f68): content_2
  // lights theatre for display only; market/login inline-scan 5 regions.
  s.state.content[2][7] = 9;
  assert.ok(body(s, '/auth/checkDisplay', '').indexOf('"theatre_onoff":1') >= 0);
  assert.ok(body(s, '/auth/checkMarket', '').indexOf('"theatre_onoff":0') >= 0);
  assert.ok(body(s, '/auth/login', '').indexOf('"theatre_onoff":0') >= 0);
  s.state.content[0][0] = 1;
  assert.ok(body(s, '/auth/checkMarket', '').indexOf('"theatre_onoff":1') >= 0);
});

test('setPushSwitch stores 0/1, rejects the rest (@0x223944)', () => {
  const s = fresh();
  assert.equal(body(s, '/option/setPushSwitch', 'cps=1'),
    '{"result_code":0,"message_desc":"","updated_push_switch":1}');
  assert.equal(s.state.push, 1);
  assert.equal(body(s, '/option/setPushSwitch', 'cps=2'),
    '{"result_code":-1,"message_desc":"잘못된 알림 설정입니다."}');
  assert.equal(s.state.push, 1);
  assert.equal(body(s, '/option/setPushSwitch', ''), '{"result_code":0,"message_desc":"","updated_push_switch":1}');
});

test('myInfo/userStatus double-point shapes (@0x22406c/@0x2240b8)', () => {
  const s = fresh();
  s.state.cash = 123;
  assert.equal(body(s, '/user/myInfo', ''),
    '{"result_code":0,"message_desc":"","info":{"platform_user_id":"offline","point_amount":123,"episode_dc_coupon_count":0,"account_portability_registered":0}}');
  assert.equal(body(s, '/user/status', ''),
    '{"result_code":0,"message_desc":"","info":{"platform_user_id":"offline","point_amount":123,"point_amout":123,"episode_dc_coupon_count":0,"account_portability_registered":0}}');
});

test('lobby: +10 consume, post_count const 0, double close (@0x2242e0)', () => {
  const s = fresh();
  s.state.bonusFlag = 1;
  s.state.cash = 50;
  const b = body(s, '/lobby/status', '');
  assert.equal(s.state.bonusFlag, 0);
  assert.equal(s.state.cash, 60);
  assert.ok(b.indexOf('"theatre_onoff":0') >= 0);
  assert.ok(b.indexOf('"post_count":0') >= 0);
  assert.ok(b.indexOf('"point_amount":60,\n                "point_amout":60,') >= 0);
  assert.ok(b.endsWith('            }\n        }'));
  // capped consume
  s.state.bonusFlag = 1;
  s.state.cash = 999999999;
  body(s, '/lobby/status', '');
  assert.equal(s.state.cash, 1000000000);
});

test('theatre flag reads state, helper scans content_2 (@0x222c54)', () => {
  const s = fresh();
  assert.equal(theatreFlag(s.state, false), 0);
  assert.equal(theatreFlag(s.state, true), 0);
  s.state.cleared[63] = 1;
  assert.equal(theatreFlag(s.state, false), 1);
  assert.equal(theatreFlag(s.state, true), 1);
  s.state.cleared[63] = 0;
  s.state.content[2][50] = 7; // helper-only region
  assert.equal(theatreFlag(s.state, false), 0);
  assert.equal(theatreFlag(s.state, true), 1);
  s.state.content[2][50] = 0;
  s.state.summary[0] = 1;
  assert.equal(theatreFlag(s.state, false), 1);
});

test('episode/status switch is 3 iff cleared (@0x224570)', () => {
  const s = fresh();
  let b = body(s, '/episode/status', '');
  assert.equal((b.match(/"episode_switch":2/g) || []).length, 64);
  s.state.cleared[0] = 1;
  s.state.cleared[63] = 9; // any nonzero
  b = body(s, '/episode/status', '');
  assert.equal((b.match(/"episode_switch":3/g) || []).length, 2);
  assert.ok(b.indexOf('{"item_local_idx":0,') >= 0);
  assert.ok(b.endsWith('],"extra_episode_items":[],"episode_voices":[]},"full_voice_pack_purchasable":0}'));
});

test('episode/clear: sync gate first, stp writes, t_ep echo (@0x2248b4)', () => {
  const s = fresh();
  const bad = '{"result_code":4001,"message_desc":"동기화 데이터가 올바르지 않습니다."}';
  assert.equal(body(s, '/episode/clear', 'c_i=1|9999'), bad); // gate rejects first
  assert.equal(s.state.syncInit, 0);
  assert.equal(body(s, '/episode/clear', 'c_ep_i=3&c_ms_i=7&t_ep_i=4'),
    '{"result_code":0,"message_desc":"","next_episode_idx":4,"next_episode_switch":2}');
  assert.equal(s.state.curEp, 3);
  assert.equal(s.state.lastClearEp, 3);
  assert.equal(s.state.cleared[3], 1);
  assert.equal(s.state.lastClearMs, 7);
  assert.equal(s.state.nextMs, 8);
  // missing t_ep -> idx -1, switch 0
  assert.equal(body(s, '/episode/clear', 'c_ep_i=3'),
    '{"result_code":0,"message_desc":"","next_episode_idx":-1,"next_episode_switch":0}');
});

test('mission/clear: 10000-capped pair, +0x24 iff changed (@0x2249c8)', () => {
  const s = fresh();
  assert.equal(body(s, '/mission/clear', 'c_ep_i=2&cl_ms_i=10000'),
    '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.curEp, 2);
  assert.equal(s.state.lastClearMs, 10000);
  assert.equal(s.state.nextMs, 10000); // min(10000, c+1)
  assert.equal(body(s, '/mission/clear', 'c_ep_i=2&cl_ms_i=4'),
    '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.lastClearMs, 4); // +0x2c unconditional
  assert.equal(s.state.nextMs, 10000); // +0x30 max
  assert.equal(body(s, '/mission/clear', 'c_ep_i=99&cl_ms_i=10001'),
    '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.curEp, 2); // out-of-range c_ep ignored
  assert.equal(s.state.lastClearMs, 4); // out-of-range c ignored
});

test('sync/up applies fields; t_s-only never arms syncInit (@0x22dffc)', () => {
  const s = fresh();
  const bad = '{"result_code":4001,"message_desc":"동기화 데이터가 올바르지 않습니다."}';
  // bare 't_s=' also matches the 's=' extractor (first 's=' sits inside
  // 't_s='), whose value '0|3' fails full-consume -> the gate rejects.
  assert.equal(body(s, '/sync/up', 't_s=0|3'), bad);
  assert.equal(s.state.tutorial[0], 0);
  // with a preceding clean s=, both apply; syncInit arms via the main path
  assert.equal(body(s, '/sync/up', 's=9&t_s=0|3'), '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.tutorial[0], 0xc0); // MSB-first 2-bit set
  assert.equal(s.state.summary[1], 0x40); // s bit 9
  assert.equal(s.state.syncInit, 1);
  assert.equal(body(s, '/sync/up', 's_s=0^8'), '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.select[0], 0x80);
  assert.equal(s.state.select[1], 0x80);
  // malformed record rejects the whole gate
  assert.equal(body(s, '/sync/up', 'g_i=1|4'), bad);
  assert.equal(body(s, '/sync/up', 's_s=1504'), bad);
  assert.equal(body(s, '/sync/up', 's=504'), bad);
  assert.equal(body(s, '/sync/up', 'c_i=0|1'), bad);
  assert.equal(body(s, '/sync/up', 'c_i=4|604'), bad);
  assert.equal(body(s, '/sync/up', 's_s='), bad); // empty value rejects
  assert.equal(body(s, '/sync/up', 's=9&t_s=204|1'), bad); // idx bound
});

test('c_i slots clamp to exactly 1..4; set-to-1 MSB-first (@0x22e110)', () => {
  const s = fresh();
  const bad = '{"result_code":4001,"message_desc":"동기화 데이터가 올바르지 않습니다."}';
  assert.equal(body(s, '/sync/up', 'c_i=5|0'), bad); // sub/cmn/b.lo rejects
  assert.equal(body(s, '/sync/up', 'c_i=7|0'), bad);
  assert.equal(body(s, '/sync/up', 'c_i=0|0'), bad);
  body(s, '/sync/up', 'c_i=1|0'); // content_0[0]
  assert.equal(s.state.content[0][0] & 0xc0, 0x40); // ORR @0x22e3c8
  body(s, '/sync/up', 'c_i=4|0'); // content_3[0]
  assert.equal(s.state.content[3][0] & 0xc0, 0x40);
  body(s, '/sync/up', 'c_i=2|7'); // content_1[1], shift 0
  assert.equal(s.state.content[1][1] & 3, 1);
});

test('sync/down: empty leg, then full blobs round-trip (@0x22e698)', () => {
  const s = fresh();
  assert.equal(body(s, '/sync/down', ''), '{"result_code":0,"message_desc":"","c_i":[]}');
  body(s, '/sync/up', 'c_i=1|0^2|7&g_i=0|3&s_s=0&s=1&t_s=4|2');
  const b = body(s, '/sync/down', '');
  assert.ok(b.indexOf('"c_i":["') >= 0);
  assert.ok(b.indexOf('],"ms_i":"') >= 0);
  assert.ok(b.indexOf('","s_s":"') >= 0);
  assert.ok(b.indexOf('","s":"') >= 0);
  assert.ok(b.indexOf('","t_s":"') >= 0);
  assert.ok(b.endsWith('"}'));
  // c_i has exactly 4 blobs (content_0/1/2/3, full); blobs decode back
  const m = b.match(/"c_i":\["([^"]*)","([^"]*)","([^"]*)","([^"]*)"\]/);
  assert.ok(m);
  assert.equal(Buffer.from(m[1], 'base64')[0], s.state.content[0][0]);
  assert.equal(Buffer.from(m[2], 'base64').length, 51);
  assert.equal(Buffer.from(m[3], 'base64').length, 51);
  assert.equal(Buffer.from(m[4], 'base64').length, 151); // content_3 @0x22e84c
  assert.equal(Buffer.from(m[4], 'base64')[0], s.state.content[3][0]);
  const ms = b.match(/"ms_i":"([^"]*)"/)[1];
  assert.equal(Buffer.from(ms, 'base64').length, 751);
  assert.equal(Buffer.from(ms, 'base64')[0], s.state.goal[0]);
  const ss = b.match(/"s_s":"([^"]*)"/)[1];
  assert.equal(Buffer.from(ss, 'base64').length, 188);
  const sm = b.match(/"s":"([^"]*)"/)[1];
  assert.equal(Buffer.from(sm, 'base64').length, 63);
  const ts = b.match(/"t_s":"([^"]*)"/)[1];
  assert.equal(Buffer.from(ts, 'base64').length, 51);
  assert.equal(Buffer.from(ts, 'base64')[1], s.state.tutorial[1]);
});

test('shop/status items carry the exact IAP table (@0x224bb0)', () => {
  assert.deepEqual(IAP_TABLE.map((e) => [e.amount, e.bonus, e.badge, e.krw]), [
    [3000, 0, 0, 3300], [10000, 0, 0, 11000], [30000, 1500, 1, 33000],
    [50000, 3500, 1, 55000], [80000, 8000, 1, 88000],
  ]);
  assert.deepEqual(TOKEN_TABLE, [[500, 5], [1100, 10], [3500, 30], [7500, 60], [15000, 100]]);
  assert.deepEqual(FILM_TABLE, [[8, 8], [16, 15], [55, 50], [110, 95], [220, 190]]);
  const s = fresh();
  const b = body(s, '/shop/status', '');
  assert.ok(b.indexOf('"result_point":0,') >= 0); // numeric, no quote
  assert.ok(b.indexOf('"item_idx_market":4,"point_amount":80000,"bonus_amount":8000,"badge_switch":1,"item_price_krw":88000,') >= 0);
  assert.ok(b.indexOf('"product_id":"myst2.local.points.3000"') >= 0);
  // priceText bytes are exact UTF-8 (원 U+C6D0 = ec 9b 90)
  assert.deepEqual(Array.from(Buffer.from(IAP_TABLE[0].priceText, 'utf8')),
    [0x33, 0x33, 0x30, 0x30, 0xec, 0x9b, 0x90]);
});

test('IAP txn ids start at 0; endIap grants sat-capped (@0x225220)', () => {
  const s = fresh();
  let b = body(s, '/shop/beginIapTransaction', 'i=2');
  assert.ok(b.indexOf('"transaction_id":0,') >= 0);
  assert.ok(b.indexOf('"product_id":"myst2.local.points.30000"') >= 0);
  b = body(s, '/shop/beginIapTransaction', 'i=4');
  assert.ok(b.indexOf('"transaction_id":1,') >= 0);
  assert.equal(s.state.txnOpen, 1);
  assert.equal(s.state.txnIdx, 4);
  assert.equal(body(s, '/shop/endIapTransaction', ''),
    '{"result_code":0,"message_desc":"","result_point":88000}');
  assert.equal(s.state.cash, 88000);
  assert.equal(s.state.txnOpen, 0);
  // invalid leg clears the flag
  s.state.txnOpen = 1;
  assert.equal(body(s, '/shop/beginIapTransaction', 'i=5'),
    '{"result_code":-1,"message_desc":"잘못된 상품입니다."}');
  assert.equal(s.state.txnOpen, 0);
  // grant caps at 1000000000 (w9 @0x2253c8/cc, str @0x2253e8)
  s.state.cash = 999999990;
  body(s, '/shop/beginIapTransaction', 'i=0');
  body(s, '/shop/endIapTransaction', '');
  assert.equal(s.state.cash, 1000000000);
});

test('echo routes: purchase/quest/giftbox/costume/plain-OK', () => {
  const s = fresh();
  s.state.cash = 77;
  assert.equal(body(s, '/shop/purchaseItem', ''), '{"result_code":0,"message_desc":"","result_point":77}');
  assert.equal(body(s, '/pparoo/purchasePoint', ''), '{"result_code":0,"message_desc":"","result_point":77}');
  assert.equal(body(s, '/quest/reward', ''), '{"result_code":0,"message_desc":"","result_point":77}');
  const g = body(s, '/giftbox/receive', '');
  assert.equal(g, body(s, '/giftbox/receiveAll', '')); // identical bodies
  assert.equal(g, '{"result_code":0,"message_desc":"","result":{"count":0,"expire_day":0,"list":[]},"result_point":77,"episode_dc_coupon_count":0}');
  assert.equal(body(s, '/costume/status', ''),
    '{"result_code":0,"message_desc":"","costume_status":{"update_costume":0,"costume_items":[]}}');
  const ok = '{"result_code":0,"message_desc":""}';
  for (const u of ['/tutorial/done', '/ping/status', '/sync/login', '/quest/update',
    '/costume/wear', '/costume/update']) {
    assert.equal(body(s, u, ''), ok, u);
  }
});

test('static error bodies are byte-exact Korean', () => {
  const s = fresh();
  // Dumped from the .so (step 3); each pinned with its byte length.
  const b4101 = body(s, '/auth/beginAccountPortability', '');
  assert.equal(b4101, '{"result_code":4101,"message_desc":"계정 이동 서비스는 오프라인판에서 사용할 수 없습니다."}');
  assert.equal(Buffer.byteLength(b4101, 'utf8'), 114); // @0x11f6e0
  assert.equal(body(s, '/auth/endAccountPortability', ''), b4101); // shared leg @0x223ef4
  const b4104 = body(s, '/user/delete', '');
  assert.equal(b4104, '{"result_code":4104,"message_desc":"데이터 초기화는 명령어 입력의 reset을 사용해 주세요."}');
  assert.equal(Buffer.byteLength(b4104, 'utf8'), 110); // @0x122f8f
  const b4102 = body(s, '/episode/applyDiscountCoupon', '');
  assert.equal(b4102, '{"result_code":4102,"message_desc":"모든 에피소드가 이미 구매되어 할인 쿠폰이 필요하지 않습니다."}');
  assert.equal(Buffer.byteLength(b4102, 'utf8'), 124); // @0x128fac
  const b4105 = body(s, '/event/reward', '');
  assert.equal(b4105, '{"result_code":4105,"message_desc":"종료된 온라인 이벤트입니다."}');
  assert.equal(Buffer.byteLength(b4105, 'utf8'), 77); // @0x12267e
  const b4106 = body(s, '/referral/submit', '');
  assert.equal(b4106, '{"result_code":4106,"message_desc":"종료된 추천인 서비스입니다."}');
  assert.equal(Buffer.byteLength(b4106, 'utf8'), 77); // @0x12bdfb
  assert.equal(body(s, '/auth/issueUUID', ''),
    '{"result_code":0,"message_desc":"","uuid":"offline","warning":0}');
  assert.equal(body(s, '/auth/refreshToken', ''),
    '{"result_code":0,"message_desc":"","token":{"access_token":"myst2-offline-access","refresh_token":"myst2-offline-refresh"}}');
  assert.equal(body(s, '/lobby/eventNoti', ''),
    '{"result_code":0,"message_desc":"","event_flag":0}');
  assert.equal(body(s, '/event/status', ''), '{"result_code":0,"message_desc":"","status":0}');
  assert.equal(body(s, '/event/marketUrl', ''), '{"result_code":0,"message_desc":"","url":""}');
  // Body refs: status = refer_share texts (281B @0x11eb9e), share = chat (84B @0x12019b).
  const share = body(s, '/referral/share', '');
  assert.equal(share, '{"result_code":0,"message_desc":"","chat":{"link_text":"","text":"","image_url":""}}');
  assert.equal(Buffer.byteLength(share, 'utf8'), 84);
  const status = body(s, '/referral/status', '');
  assert.ok(status.indexOf('"refer_share_4":""') >= 0);
  assert.equal(Buffer.byteLength(status, 'utf8'), 281);
});

test('episode/begin+verify bounds (@0x22486c/@0x22482c)', () => {
  const s = fresh();
  assert.equal(body(s, '/episode/begin', 'e_i=5'), '{"result_code":0,"message_desc":""}');
  assert.equal(s.state.curEp, 5);
  assert.equal(body(s, '/episode/verify', 'i=63'), '{"result_code":0,"message_desc":""}');
  const bad = '{"result_code":-1,"message_desc":"잘못된 에피소드입니다."}';
  assert.equal(body(s, '/episode/begin', 'e_i=64'), bad);
  assert.equal(body(s, '/episode/begin', ''), bad);
  assert.equal(body(s, '/episode/verify', 'i=64'), bad);
  assert.equal(s.state.curEp, 5);
});

// ---- C. legacy fns ----

test('Login/newLogin full profile body (@0x2372b0)', () => {
  const s = fresh();
  s.state.profile = 3;
  s.state.scores[2] = 44;
  s.state.film = 1;
  s.state.token = 2;
  s.state.cash = 3;
  s.state.receive = 1;
  s.state.coupon = 4;
  const want = '{"RST":1,"U_ID":1,"PROFILE_NUM":3,"PROFILE_SCORE":44,"MAX_FILM":5,"FILM":1,"FILM_USE_DT":0,"TOKEN":2,"CASH":3,"GIFT_CNT":0,"GIFT_TOKEN_WATING_TIME":0,"INVITE_BONUS_TOKEN":0,"SOCIAL_SCORE":0,"PUSH_ADMISSION_YN":0,"RECHARGE_NOTI":0,"TABTOPAY":0,"PROG":0,"COUPON_VISIBLE":1,"CPI_TYPE":0,"CAULY":0,"RECEIVE_MSG_YN":"Y","CPI":"0","GATCHA_COUPON":4}';
  assert.equal(body(s, '/legacy', 'fn=Login'), want);
  assert.equal(body(s, '/legacy', 'fn=newLogin'), want);
  assert.equal(buildProfile(s.state, 3, 44), want);
});

test('SetLeaderProfile stores unconditionally, even garbage (@0x225704)', () => {
  const s = fresh();
  body(s, '/legacy', 'fn=SetLeaderProfile&pindex=99');
  assert.equal(s.state.profile, 99);
  assert.ok(body(s, '/legacy', 'fn=Login').indexOf('"PROFILE_NUM":99,"PROFILE_SCORE":0') >= 0);
});

test('chapter serializers: echo keys, %03zu, bare numerics (@0x2360fc)', () => {
  const st = blankState();
  st.status[0] = 1;
  st.complete[29] = 1;
  const cs = serializeChapters('STATUS_', st.status);
  assert.ok(cs.startsWith('{"RST":1,"CHAPTER_000":0,"STATUS_000":1,'));
  assert.ok(cs.indexOf('"CHAPTER_029":29,"STATUS_029":0}') >= 0);
  const cc = serializeEndings(st.complete);
  assert.ok(cc.startsWith('{"RST":1,"ENDING_IDX_000":0,"STATUS_000":0,'));
  const s = fresh();
  s.state.status[0] = 1;
  assert.ok(body(s, '/legacy', 'fn=ChapterStatus').indexOf('"STATUS_000":1') >= 0);
  s.state.complete[29] = 1;
  assert.ok(body(s, '/legacy', 'fn=CheckClearChapter').indexOf('"COMPLETE_YN_029":1') >= 0);
});

test('CheckLastClearChapter: negative -> RST:0 (@0x2258cc)', () => {
  const s = fresh();
  s.state.lastClearCh = -1;
  assert.equal(body(s, '/legacy', 'fn=CheckLastClearChapter'), '{"RST":0}');
  s.state.lastClearCh = 7;
  assert.equal(body(s, '/legacy', 'fn=CheckLastClearChapter'), '{"RST":1,"CHAPTER":7,"NAME":""}');
});

test('ending toggle + bounds (@0x22597c)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=OnOffEndingFlag&endingIndex=54'), '{"RST":1}');
  assert.equal(s.state.ending[54], 1);
  assert.equal(body(s, '/legacy', 'fn=OnOffEndingFlag&endingIndex=54'), '{"RST":1}');
  assert.equal(s.state.ending[54], 0);
  assert.equal(body(s, '/legacy', 'fn=OnOffEndingFlag&endingIndex=55'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=OnOffEndingFlag&endingIndex=-1'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=NextMission'), '{"RST":1,"MISSION_IDX":0}');
});

test('vectors skip empties, compact ordinals, type values (@0x236968)', () => {
  const v = [[], [5, 3], [], [9]];
  assert.equal(serializeVectors('COLLECT_TYPE_', 'COLLECT_ID_', v),
    '{"RST":1,"COLLECT_TYPE_000":1,"COLLECT_ID_000":[5,3],"COLLECT_TYPE_001":3,"COLLECT_ID_001":[9]}');
  assert.equal(serializeVectors('EXTRA_TYPE_', 'EXTRA_INDEX_', [[], [], [], []]), '{"RST":1}');
  const s = fresh();
  body(s, '/legacy', 'fn=GetCollection&collection=1%7C5%5E3%7C9');
  assert.deepEqual(s.state.collections, [[], [5], [], [9]]);
  assert.ok(body(s, '/legacy', 'fn=CollectionList').indexOf('"COLLECT_ID_001":[9]') >= 0);
  // bad records skipped, bounds enforced (id <= 1000000)
  body(s, '/legacy', 'fn=GetExtra&extra=4%7C1%5E0%7C1000001%5E2%7C8');
  assert.deepEqual(s.state.extras, [[], [], [8], []]);
});

test('ExtraInfo Y/N + per-type bounds [55,47,113,39] (@0x225abc)', () => {
  assert.deepEqual(EXTRA_BOUNDS, [55, 47, 113, 39]);
  const s = fresh();
  s.state.extras[0] = [3];
  assert.equal(body(s, '/legacy', 'fn=ExtraInfo&extraType=0&extraIndex=3'),
    '{"RST":1,"PURCHASE_YN":"Y","UNIT":"TOKEN","PRICE":0}');
  assert.equal(body(s, '/legacy', 'fn=ExtraInfo&extraType=0&extraIndex=4'),
    '{"RST":1,"PURCHASE_YN":"N","UNIT":"TOKEN","PRICE":0}');
  assert.equal(body(s, '/legacy', 'fn=ExtraInfo&extraType=0&extraIndex=55'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=ExtraInfo&extraType=4&extraIndex=0'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=BuyExtra&extraType=1&extraIndex=46'), '{"RST":1}');
  assert.deepEqual(s.state.extras[1], [46]);
  assert.equal(body(s, '/legacy', 'fn=BuyExtra&extraType=1&extraIndex=47'), '{"RST":0}');
});

test('profiles: 42 rows, row0 zeros, off-by-one reads, OOB row41 (@0x236e24)', () => {
  const s = fresh();
  s.state.pieces[1] = 1; // shown under row 1 (reads pieces[w], not w-1)
  s.state.scores[0] = 7; // shown under row 41 PIECE (OOB -> scores[0])
  s.state.status[0] = 9; // shown under row 41 SCORE (OOB -> status[0])
  const b = body(s, '/legacy', 'fn=HaveProfileImage');
  assert.ok(b.startsWith('{"RST":1,"U_ID":1,"PROFILE_CNT":42,"PROFILE_IDX_000":0,"PROFILE_PIECE_000":0,"PROFILE_SCORE_000":0,"PROFILE_PRICE_000":0,"PROFILE_MAX_000":0,'));
  assert.ok(b.indexOf('"PROFILE_IDX_001":1,"PROFILE_PIECE_001":1,') >= 0);
  assert.ok(b.indexOf('"PROFILE_PRICE_001":1000,"PROFILE_MAX_001":50,') >= 0);
  assert.ok(b.indexOf('"PROFILE_PRICE_012":0,') >= 0);
  assert.ok(b.indexOf('"PROFILE_IDX_041":41,"PROFILE_PIECE_041":5,"PROFILE_SCORE_041":9,') >= 0); // min(5,7)=5
  assert.ok(b.endsWith('"PROFILE_MAX_041":50}'));
  assert.equal(serializeProfiles(s.state), b);
});

test('BuyProfileImage legs: cost/valid/funds/max (@0x225c84)', () => {
  const s = fresh();
  s.state.token = 5000;
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=1'),
    '{"RST":1,"TOKEN":4000,"PURCHACE_PROFILE_INDEX":1,"PROFILE_PIECE":1}');
  assert.equal(s.state.pieces[0], 1);
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=1'), '{"RST":0}'); // maxed
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=12'), '{"RST":0}'); // cost 0
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=0'), '{"RST":0}'); // invalid
  s.state.token = 999;
  assert.equal(body(s, '/legacy', 'fn=BuyProfileImage&pindex=2'), '{"RST":0}'); // funds
});

test('GachaRun costs, determinism, prize application (@0x221350)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=GachaRun&gType=2'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=GachaRun&gType=0'), '{"RST":0}'); // broke
  s.state.token = 1000;
  const b1 = body(s, '/legacy', 'fn=GachaRun&gType=0');
  assert.ok(b1.startsWith('{"RST":1,"TOKEN":500,"GATCHA_COUPON":0,"ITEM_TYPE":'));
  assert.ok(b1.indexOf(',"B_GATCHA_ENABLE":') >= 0);
  // deterministic: same rng + funds -> same body
  const s2 = fresh();
  s2.state.token = 1000;
  assert.equal(body(s2, '/legacy', 'fn=GachaRun&gType=0'), b1);
  // coupon path
  const s3 = fresh();
  s3.state.coupon = 1;
  const b3 = body(s3, '/legacy', 'fn=GachaRun&gType=0');
  assert.equal(s3.state.coupon, 0);
  assert.ok(b3.indexOf('"TOKEN":0,') >= 0);
  // gType=1 costs 1000
  const s4 = fresh();
  s4.state.token = 1500;
  body(s4, '/legacy', 'fn=GachaRun&gType=1');
  assert.equal(s4.state.token, 500);
  assert.equal(gachaEnable(blankState()), 1);
  const maxed = blankState();
  maxed.pieces.fill(5);
  maxed.scores.fill(50);
  assert.equal(gachaEnable(maxed), 0);
});

test('MissionClear legacy: max, no 10000 cap (@0x226a98)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=MissionClear&mindex=20000'), '{"RST":1}');
  assert.equal(s.state.nextMs, 20001);
  assert.equal(body(s, '/legacy', 'fn=MissionClear&mindex=5'), '{"RST":1}');
  assert.equal(s.state.nextMs, 20001);
  assert.equal(body(s, '/legacy', 'fn=MissionClear&mindex=-1'), '{"RST":1}');
  assert.equal(body(s, '/legacy', 'fn=ReturnBadEnding'), '{"RST":1,"TOKEN":0}');
});

test('Present claim once, dup echoes with qty 0 (@0x23224c)', () => {
  assert.deepEqual(Object.keys(PRESENT_TABLE).map(Number).sort((a, b) => a - b),
    [1218, 1221, 1222, 1223, 1388]);
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=Present&itemIndex=777'),
    '{"RST":1,"ITEM_TYPE":-1,"QTY":0,"TOTAL_QTY":0,"PROFILE_CARD_IDX":0}');
  assert.equal(body(s, '/legacy', 'fn=Present&itemIndex=1218'),
    '{"RST":1,"ITEM_TYPE":5,"QTY":10,"TOTAL_QTY":10,"PROFILE_CARD_IDX":0}');
  assert.equal(s.state.cash, 10);
  assert.equal(body(s, '/legacy', 'fn=Present&itemIndex=1218'),
    '{"RST":1,"ITEM_TYPE":5,"QTY":0,"TOTAL_QTY":10,"PROFILE_CARD_IDX":0}');
  assert.deepEqual(s.state.presents, [1218]);
  body(s, '/legacy', 'fn=Present&itemIndex=1388');
  assert.equal(s.state.coupon, 1);
  body(s, '/legacy', 'fn=Present&itemIndex=1223');
  assert.equal(s.state.pieces[10], 1); // profile 11, min(max, 0+1)
});

test('YNReceiveMessage: 1/Y/y -> 1 else 0, keyed off +0x58 (@0x226f34)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=YNReceiveMessage&ynReceive=1'),
    '{"RST":1,"RECEIVE_MSG_YN":"Y"}');
  assert.equal(body(s, '/legacy', 'fn=YNReceiveMessage&ynReceive=y'),
    '{"RST":1,"RECEIVE_MSG_YN":"Y"}');
  assert.equal(body(s, '/legacy', 'fn=YNReceiveMessage&ynReceive=N'),
    '{"RST":1,"RECEIVE_MSG_YN":"N"}');
  assert.equal(s.state.receive, 0);
  assert.equal(body(s, '/legacy', 'fn=YNReceiveMessage'), '{"RST":1,"RECEIVE_MSG_YN":"N"}');
});

test('GetProperty consumes +10 and echoes film/token/cash (@0x227070)', () => {
  const s = fresh();
  s.state.bonusFlag = 1;
  s.state.film = 2;
  s.state.token = 3;
  assert.equal(body(s, '/legacy', 'fn=GetProperty'),
    '{"RST":1,"MAX_FILM":5,"FILM":2,"TOKEN":3,"CASH":10}');
  assert.equal(s.state.bonusFlag, 0);
});

test('voice/watch/intuition/take/token echoes and purchases', () => {
  const s = fresh();
  s.state.cash = 9;
  assert.equal(body(s, '/legacy', 'fn=BuyVoice'), '{"RST":1,"CASH":9}');
  assert.equal(body(s, '/legacy', 'fn=BuyAllVoice'), '{"RST":1,"CASH":9}');
  assert.equal(body(s, '/legacy', 'fn=VoiceValue'), '{"RST":1,"CASH":9}');
  assert.equal(body(s, '/legacy', 'fn=AllVoiceValue'),
    '{"RST":1,"BUYING_POSSIBLE":"N","CASH":9,"PART1_PURCHASE_YN":"Y","NO_PAID_CNT":0}');
  assert.equal(body(s, '/legacy', 'fn=GetWatchIntuition'), '{"RST":1,"INTUITION":0,"WATCH":0}');
  assert.equal(body(s, '/legacy', 'fn=GetToken'), '{"RST":1,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=GetRevengeCharge'), '{"RST":1,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=TakeTokenS'), '{"RST":1,"GET_TOKEN":0,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=TakeTokenM'), '{"RST":1,"GET_TOKEN":0,"TOKEN":0}');
  s.state.token = 60;
  assert.equal(body(s, '/legacy', 'fn=BuyWatch'), '{"RST":1,"WATCH":1,"TOKEN":50}');
  assert.equal(body(s, '/legacy', 'fn=BuyIntuition'), '{"RST":1,"INTUITION":1,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=BuyWatch'), '{"RST":1,"WATCH":1,"TOKEN":0}'); // broke: echo
  assert.equal(body(s, '/legacy', 'fn=UseWatch'), '{"RST":1,"WATCH":0,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=UseIntuition'), '{"RST":1,"INTUITION":0,"TOKEN":0}');
  assert.equal(body(s, '/legacy', 'fn=UseWatch'), '{"RST":1,"WATCH":0,"TOKEN":0}'); // clamped
});

test('BuyFilm index fold + funds; TradeToken overshoot; BuyToken (@0x2277d8)', () => {
  const s = fresh();
  s.state.cash = 100;
  assert.equal(body(s, '/legacy', 'fn=BuyFilm&findex=0'), '{"RST":1,"FILM":8,"CASH":92}');
  assert.equal(body(s, '/legacy', 'fn=BuyFilm&findex=5'), '{"RST":1,"FILM":16,"CASH":84}'); // 5->0
  assert.equal(body(s, '/legacy', 'fn=BuyFilm&findex=10'), '{"RST":0}');
  s.state.cash = 7;
  assert.equal(body(s, '/legacy', 'fn=BuyFilm&findex=0'), '{"RST":0}');
  // TradeToken
  assert.equal(body(s, '/legacy', 'fn=TradeToken'), '{"RST":1,"TOKEN":1000,"FILM":6}');
  assert.equal(s.state.token, 1000);
  assert.equal(s.state.film, 6);
  s.state.token = 999999500;
  s.state.film = 10;
  body(s, '/legacy', 'fn=TradeToken');
  assert.equal(s.state.token, 1000000000); // min(...,999999000)+1000
  // BuyToken
  s.state.cash = 100;
  assert.equal(body(s, '/legacy', 'fn=BuyToken&tindex=10'),
    '{"RST":1,"TOKEN":1000000000,"CASH":95}'); // grant sat-caps at 1e9
  assert.equal(body(s, '/legacy', 'fn=BuyToken&tindex=9'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=BuyToken&tindex=15'), '{"RST":0}');
});

test('GetDealID clamp + BuyCash deal/cindex legs and tails (@0x227b10)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=GetDealID&cindex=2'),
    '{"RST":1,"DEAL_ID":2,"PRODUCT_ID":"myst_and_cash_002"}');
  assert.equal(body(s, '/legacy', 'fn=GetDealID3&cindex=99'),
    '{"RST":1,"DEAL_ID":4,"PRODUCT_ID":"myst_and_cash_004"}');
  assert.equal(body(s, '/legacy', 'fn=GetDealID&cindex=-3'),
    '{"RST":1,"DEAL_ID":1,"PRODUCT_ID":"myst_and_cash_001"}');
  assert.deepEqual(CASH_TABLE.map((e) => e.total), [10, 50, 110, 350, 700]);
  assert.equal(body(s, '/legacy', 'fn=BuyCash2&dealid=3'),
    '{"RST":1,"CASH":110,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=BuyCash3&dealid=5'),
    '{"RST":1,"CASH":810,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=BuyCash&cindex=1'),
    '{"RST":1,"CASH":820,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=BuyCash&dealid=5'), '{"RST":0}'); // exact ignores dealid
  assert.equal(body(s, '/legacy', 'fn=BuyCashTTP&dealid=1'),
    '{"RST":1,"CASH":830,"PRICE":"0","CURRENCY":"KRW","MSG":""}');
  assert.equal(body(s, '/legacy', 'fn=BuyCashTTP&dealid=6'), '{"RST":0}');
  assert.equal(body(s, '/legacy', 'fn=SendCashTTP'),
    '{"RST":1,"CASH":830,"PRICE":"0","CURRENCY":"KRW","MSG":""}');
  assert.equal(body(s, '/legacy', 'fn=AllCPIPay'),
    '{"RST":1,"GET_CASH":0,"TOTAL_CASH":830,"MSG":""}');
});

test('chapters: clear quirk, start/open share, revenge legs (@0x227df4)', () => {
  const s = fresh();
  assert.equal(body(s, '/legacy', 'fn=ClearChapter&chapter=2'), '{"RST":1}');
  assert.equal(s.state.complete[2], 1);
  assert.equal(s.state.lastClearCh, 2);
  assert.equal(s.state.status[3], 1); // STATUS[ch+1] quirk
  assert.equal(body(s, '/legacy', 'fn=ClearChapter&chapter=29'), '{"RST":1}'); // ignored
  assert.equal(body(s, '/legacy', 'fn=StartChapter&chapter=4'), '{"RST":1}');
  assert.equal(s.state.status[4], 1);
  assert.equal(body(s, '/legacy', 'fn=OpenChapter&chapter=5'), '{"RST":1}');
  assert.equal(s.state.status[5], 1);
  assert.equal(body(s, '/legacy', 'fn=RevengeChapter&rindex=152'),
    '{"RST":1,"REVENGE_FILM":0,"FILM":0}');
  assert.equal(body(s, '/legacy', 'fn=RevengeChapter&rindex=150'),
    '{"RST":0,"REVENGE_FILM":0,"FILM":0}');
  s.state.nextMs = 10;
  assert.equal(body(s, '/legacy', 'fn=RevengeChapter&mindex=9'),
    '{"RST":1,"REVENGE_FILM":0,"FILM":0}');
});

test('retired purchases echo only; gifts branch on profile (@0x226594)', () => {
  const s = fresh();
  s.state.token = 11;
  s.state.film = 12;
  s.state.cash = 13;
  assert.equal(body(s, '/legacy', 'fn=BuyBeginning'), '{"RST":1,"ITEM_TYPE":2,"REST":11,"TOKEN":11}');
  assert.equal(body(s, '/legacy', 'fn=BuyTargetFilm'), '{"RST":1,"FILM":12}');
  assert.equal(body(s, '/legacy', 'fn=BuyRevengeChapter'), '{"RST":1,"REVENGE_FILM":0,"FILM":12}');
  assert.equal(body(s, '/legacy', 'fn=BuyMaxFilmSlot'), '{"RST":1,"MAX_FILM":5,"CASH":13}');
  assert.equal(body(s, '/legacy', 'fn=ReviewReward'), '{"RST":1,"SEND_CASH":0,"CASH":13}');
  s.state.profile = 0; // invalid -> ITEM_TYPE leg
  assert.equal(body(s, '/legacy', 'fn=RecieveGift'),
    '{"RST":1,"ITEM_TYPE":2,"ITEM_IDX":0,"QTY":1,"TOTAL":11,"SCORE":0,"TOTAL_SCORE":0}');
  s.state.profile = 1; // valid -> shared gift body
  const g = body(s, '/legacy', 'fn=RecieveGift');
  assert.equal(g, body(s, '/legacy', 'fn=InviteFriend'));
  assert.ok(g.indexOf('"TOTAL_PROFILE_SCORE":0,"TOTAL_TOKEN":11}') >= 0);
});

test('static-OK/FAIL/special fn legs', () => {
  const s = fresh();
  for (const n of ['IsShowTerm', 'AgreeTerm', 'ChangeDevice', 'PushOnOff', 'PPIReward',
    'FriendsList', 'GetFriendInfo', 'RecieveAll', 'Boast', 'CheckGift', 'UserDropOut',
    'CPIPay', 'ChapterContinue', 'SendMessage', 'SyncIncorrectData', 'ChangeEBC']) {
    assert.equal(body(s, '/legacy', `fn=${n}`), '{"RST":1}', n);
  }
  for (const n of ['SetLog', 'ProfileValue', 'IsReviewReward', 'IsServerChecking', 'DailyReward']) {
    assert.equal(body(s, '/legacy', `fn=${n}`), '{"RST":0}', n);
  }
  assert.equal(body(s, '/legacy', 'fn=ExistUser'), '{"RST":1,"REMAIN_TIME":0}');
  assert.equal(body(s, '/legacy', 'fn=RegUser'), '{"RST":1,"U_ID":1}');
  assert.equal(body(s, '/legacy', 'fn=SendCash'), '{"RST":1,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=SendCash3'), '{"RST":1,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=SendToken'), '{"RST":1,"PRICE":"0","CURRENCY":"KRW"}');
  assert.equal(body(s, '/legacy', 'fn=GetURL2'), body(s, '/legacy', 'fn=GetURL'));
  assert.ok(body(s, '/legacy', 'fn=GetURL').indexOf('"COUPON_URL":"moderncity://command"') >= 0);
  assert.ok(body(s, '/legacy', 'fn=DefineKakaoMessage').indexOf('"BOAST_MSG":""') >= 0);
  assert.equal(body(s, '/legacy', 'fn=TargetFilmVolume'),
    '{"RST":1,"PURCHASE_YN":"Y","PRICE":0,"FILM_USE_DT":0}');
});

// ---- D. fallback / theater / hybrid ----

test('price lists are the exact static views (@0x44e378/88/98)', () => {
  assert.equal(PRICE_FILM,
    '{"RST":1,"VALUE_000":8,"DISC_000":8,"VALUE_001":16,"DISC_001":15,"VALUE_002":55,"DISC_002":50,"VALUE_003":110,"DISC_003":95,"VALUE_004":220,"DISC_004":190}');
  assert.equal(PRICE_TOKEN,
    '{"RST":1,"VALUE_000":500,"DISC_000":5,"VALUE_001":1100,"DISC_001":10,"VALUE_002":3500,"DISC_002":30,"VALUE_003":7500,"DISC_003":60,"VALUE_004":15000,"DISC_004":100}');
  assert.equal(PRICE_CASH,
    '{"RST":1,"VALUE_000":"10","DISC_000":"1100","VALUE_001":"50","DISC_001":"5000","VALUE_002":"110","DISC_002":"10000","VALUE_003":"350","DISC_003":"30000","VALUE_004":"700","DISC_004":"50000"}');
  const s = fresh();
  assert.equal(body(s, '/x', 'fn=GetTokenPriceList'), PRICE_TOKEN);
  assert.equal(body(s, '/x', 'fn=GetTokenPriceList2'), PRICE_TOKEN);
  assert.equal(body(s, '/x', 'fn=GetFilmPriceList'), PRICE_FILM);
  assert.equal(body(s, '/x', 'fn=GetFilmPriceList2'), PRICE_FILM);
  assert.equal(body(s, '/x', 'fn=GetCashPriceList'), PRICE_CASH);
});

test('badge string: 26 items, v14=0, closed STR (@0x237e68)', () => {
  const b = buildBadges();
  assert.ok(b.startsWith('{"RST":1,"BADGE_000":0,"BADGE_STR_000":"","BADGEREC_000":0,'));
  assert.ok(b.indexOf('"BADGE_014":3,"BADGE_STR_014":"","BADGEREC_014":0,') >= 0);
  assert.ok(b.indexOf('"BADGE_015":3,"BADGE_STR_015":"","BADGEREC_015":1,') >= 0);
  assert.ok(b.indexOf('"BADGE_023":3,"BADGE_STR_023":"100+10","BADGEREC_023":0,') >= 0);
  assert.ok(b.indexOf('"BADGE_024":3,"BADGE_STR_024":"300+50","BADGEREC_024":1,') >= 0);
  assert.ok(b.endsWith('"BADGE_025":3,"BADGE_STR_025":"500+200","BADGEREC_025":0}'));
  const s = fresh();
  assert.equal(body(s, '/x', 'fn=BadgeStatus'), b);
  assert.equal(body(s, '/x', 'fn=BadgeStatus2'), b);
});

test('14-entry static map bodies (@0x44e3a8)', () => {
  assert.deepEqual(STATIC_FN.map((e) => e[0]), ['CheckReciveBox', 'GetSocailPoint',
    'IsVoice', 'CheckTakeTokenM', 'CheckTakeTokenS', 'IsBeginning', 'GetMaxValue',
    'GetGachaList', 'ynGacha', 'GetSocialPoint', 'InviteCount', 'RewardByInvite',
    'InvitedList', 'MailBoxLimitMessage']);
  const s = fresh();
  assert.equal(body(s, '/x', 'fn=CheckReciveBox'), '{"RST":1}');
  assert.equal(body(s, '/x', 'fn=IsBeginning'),
    '{"RST":1,"NEED_TOKEN_YN":"N","ITEM_TYPE":-1,"QTY":0}');
  assert.equal(body(s, '/x', 'fn=GetMaxValue'),
    '{"RST":1,"UNIT_000":"TOKEN","PRICE_000":10,"UNIT_001":"TOKEN","PRICE_001":50,"UNIT_002":"CASH","PRICE_002":1}');
  assert.equal(body(s, '/x', 'fn=GetGachaList'), '{"RST":1,"A_PRICE":500,"B_PRICE":1000}');
  assert.equal(body(s, '/x', 'fn=ynGacha'), '{"RST":1}');
  assert.equal(body(s, '/x', 'fn=GetSocialPoint'), '{"RST":1,"SOCIAL_POINT":0}');
  assert.equal(body(s, '/x', 'fn=InviteCount'), '{"RST":1,"INVITE_COUNT":0}');
  assert.equal(body(s, '/x', 'fn=RewardByInvite'),
    '{"RST":1,"INVITE_COUNT_0":10,"UNIT_0":"FILM","QTY_0":5,"INVITE_COUNT_1":20,"UNIT_1":"TOKEN","QTY_1":10,"INVITE_COUNT_2":30,"UNIT_2":"CASH","QTY_2":1}');
  assert.equal(body(s, '/x', 'fn=MailBoxLimitMessage'), '{"RST":1,"MSG":""}');
});

test('theater: expandSlot 4201 at the composer key; upload + phantoms 9001', () => {
  const s = fresh();
  assert.equal(body(s, '/theater/expandSlot', ''),
    '{"result_code":4201,"message_desc":"로컬 극장 슬롯은 이미 최대 확장 상태입니다."}');
  const unmapped = '{"result_code":9001,"message_desc":"Unmapped local Theater route."}';
  assert.equal(body(s, '/theater/upload', ''), unmapped, '/theater/upload: zero hits in the image');
  assert.equal(body(s, '/theater/addStory', ''), unmapped, 'phantom key: 9001 is bridge-exact, never a placeholder');
  assert.equal(body(s, '/theater/myscore', ''), unmapped, 'phantom key');
  assert.equal(body(s, '/theaterboard/list', ''), unmapped, 'unmapped catch-all @0x2286e0');
});

// ---- E. finalizer ----

test('finalizer: 4107 default, pair rank, min-1e9 grant, dup-aware (@0x222d24)', () => {
  const s = fresh();
  const bad = '{"result_code":4107,"message_desc":"도전과제 보상 정보를 확인할 수 없습니다."}';
  assert.equal(L_FINAL_4107, bad);
  assert.equal(L_FINAL_4108, '{"result_code":4108,"message_desc":"도전과제 보상을 저장하지 못했습니다."}');
  assert.equal(s.finalizerStep({ idx: 99, grade: 0, pair: 1, cash: 5 }).body, bad);
  assert.equal(s.finalizerStep({ idx: 0, grade: 3, pair: 4, cash: 5 }).body, bad);
  assert.equal(s.finalizerStep({ idx: 0, grade: 1, pair: 1, cash: 5 }).body, bad); // pair!=grade+1
  assert.equal(s.finalizerStep({ idx: 0, grade: 0, pair: 1, cash: 0 }).body, bad);
  assert.equal(s.finalizerStep({ idx: 0, grade: 0, pair: 1, cash: 1000001 }).body, bad);
  assert.deepEqual(s.state.medals, []);
  const r = s.finalizerStep({ idx: 10, grade: 2, pair: 3, cash: 500 });
  assert.equal(r.code, 200);
  // updated_rank echoes the PAIR (w21=w3 @0x222e24-28), not the key.
  assert.equal(r.body, '{"result_code":0,"message_desc":"","result_point":500,"updated_rank":3,"updated_reward_switch":0}');
  assert.deepEqual(s.state.medals, [32]); // key = idx*3+grade still
  // dup claim: same body shape, no double grant
  const r2 = s.finalizerStep({ idx: 10, grade: 2, pair: 3, cash: 500 });
  assert.equal(r2.body, r.body);
  assert.equal(s.state.cash, 500);
  // grant cap is min(1e9, cash+grant) exactly (@0x220ef4-10)
  s.state.cash = 999999995;
  s.finalizerStep({ idx: 0, grade: 0, pair: 1, cash: 10 });
  assert.equal(s.state.cash, 1000000000);
  s.state.cash = 999999990;
  s.finalizerStep({ idx: 1, grade: 0, pair: 1, cash: 1000000 });
  assert.equal(s.state.cash, 1000000000); // not 1000999990
});

// ---- F. state file codec (moderncity_state_v1.dat, key=value text) ----

test('serialize emits the exact 43-line writer format (@0x234cd0)', () => {
  const s = fresh();
  const f = s.serialize();
  const lines = f.split('\n');
  assert.equal(lines.length, 44); // 43 lines + trailing '' after final \n
  assert.equal(lines[0], 'MODERNCITY_OFFLINE_STATE_V1');
  assert.equal(lines[1], 'selected_profile=0');
  assert.equal(lines[2], 'current_episode=0');
  assert.equal(lines[14], 'push_switch=0');
  assert.equal(lines[15], 'receive_messages=0');
  assert.equal(lines[16], `profile_pieces=${new Array(41).fill(0).join(',')}`);
  assert.equal(lines[18], 'profile_contract_fixed=1');
  assert.equal(lines[19], 'discard_story_saves_on_load=0');
  assert.equal(lines[24], 'claimed_presents=');
  assert.equal(lines[25], 'claimed_challenge_rewards=');
  assert.equal(lines[26], 'server_sync_initialized=0');
  assert.equal(lines[27], `server_content_snapshot_0=${'00'.repeat(51)}`);
  assert.equal(lines[30], `server_content_snapshot_3=${'00'.repeat(151)}`);
  assert.equal(lines[31], `server_goal_snapshot=${'00'.repeat(751)}`);
  assert.equal(lines[35], 'collection_0=');
  assert.equal(lines[36], 'extra_0=');
  assert.equal(lines[41], 'collection_3=');
  assert.equal(lines[42], 'extra_3=');
  assert.equal(lines[43], '');
  // no CR anywhere; ints print signed decimal
  s.state.curEp = -1;
  s.state.cash = 1000000000;
  const f2 = s.serialize();
  assert.ok(f2.indexOf('current_episode=-1\n') >= 0);
  assert.ok(f2.indexOf('cash=1000000000\n') >= 0);
  assert.equal(f2.indexOf('\r'), -1);
});

test('serialize/load round-trips a played state byte-exact', () => {
  const s = fresh();
  body(s, '/option/setPushSwitch', 'cps=1');
  body(s, '/episode/clear', 'c_ep_i=3&c_ms_i=7&t_ep_i=4');
  body(s, '/sync/up', 'c_i=1|0&s_s=5&t_s=4|2');
  body(s, '/legacy', 'fn=SetLeaderProfile&pindex=4');
  body(s, '/legacy', 'fn=ClearChapter&chapter=2');
  body(s, '/legacy', 'fn=GetCollection&collection=1%7C5');
  body(s, '/legacy', 'fn=Present&itemIndex=1218');
  body(s, '/shop/beginIapTransaction', 'i=1');
  s.finalizerStep({ idx: 1, grade: 1, pair: 2, cash: 100 });
  s.state.content[2][7] = 0xab;
  s.state.goal[750] = 0xff;
  s.state.rng = 1297703764; // in loader range [1,0x7ffffffe]; rng 0 is rejected (see below)
  const snap = s.serialize();
  const s2 = fresh();
  assert.equal(s2.load(snap), true);
  assert.equal(s2.serialize(), snap);
  assert.deepEqual(s2.state.medals, [4]);
  assert.deepEqual(s2.state.presents, [1218]);
  assert.equal(s2.state.content[2][7], 0xab);
  assert.equal(s2.state.goal[750], 0xff);
  // runtime-only fields are NOT persisted (D8): txn triple stays fresh.
  assert.equal(s2.state.txnNext, 0);
  assert.equal(s2.state.bonusFlag, 0);
  // factory initial takes the file body too
  const s3 = createRoP6OfflineServer(snap);
  assert.equal(s3.serialize(), snap);
});

test('load: presets, last-wins, unknown keys, unterminated tail (@0x232718)', () => {
  const s = fresh();
  // minimal file: header + one int + presents line (sync 0 -> gate skipped).
  const f = 'MODERNCITY_OFFLINE_STATE_V1\ncash=500\ncash=700\nbogus_key=1\nclaimed_presents=\n';
  assert.equal(s.load(f), true);
  assert.equal(s.state.cash, 700); // dup int: last wins
  assert.equal(s.state.film, 5); // preset (missing key)
  assert.equal(s.state.curEp, -1); // preset
  assert.equal(s.state.watch, 3); // preset
  assert.equal(s.state.rng, 1297703764); // preset 0x4D596354
  assert.equal(s.state.aaf, 0); // presents line present (empty counts)
  // unterminated final line is dropped (getline eofbit -> exit @0x232a64).
  const s2 = fresh();
  assert.equal(s2.load('MODERNCITY_OFFLINE_STATE_V1\ncash=500'), true);
  assert.equal(s2.state.cash, 0); // dropped -> preset
  // bad header / garbage / empty fail without touching state.
  for (const bad of ['', 'not a state file\n', 'MODERNCITY_OFFLINE_STATE_V1', 'MODERNCITY_OFFLINE_STATE_V1\r\ncash=1\n']) {
    const sx = fresh();
    sx.state.cash = 42;
    assert.equal(sx.load(bad), false);
    assert.equal(sx.state.cash, 42);
  }
});

test('load: lenient ints skip, strict legs fail fatal, dups fatal', () => {
  // bad int value -> skip line, keep preset (lenient @0x232b00-style).
  let s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\ncash=lots\ncash=2000000000\nclaimed_presents=\n'), true);
  assert.equal(s.state.cash, 0); // preset kept
  // out-of-range int skipped; in-range kept (cleared line present, else
  // the [0x4c]-clear fixup would force curEp back to -1).
  s = fresh();
  const cleared64 = `episode_cleared=${new Array(64).fill(0).join(',')}\n`;
  assert.equal(s.load(`MODERNCITY_OFFLINE_STATE_V1\ncurrent_episode=64\ncurrent_episode=63\nclaimed_presents=\n${cleared64}`), true);
  assert.equal(s.state.curEp, 63);
  // strict legs fail the WHOLE load (state untouched).
  const strictBads = [
    'server_sync_initialized=2\n', // bad sync byte -> fatal @0x233354-68
    'server_sync_initialized=1\nserver_sync_initialized=1\n', // dup -> fatal
    'profile_pieces=1,2,3\n', // short fixed vector -> fatal
    'profile_scores=' + new Array(41).fill(51).join(',') + '\n', // over maxv
    'chapter_status=' + new Array(30).fill(2).join(',') + '\n', // over 1
    'server_goal_snapshot=zz\n', // bad hex -> fatal
    'server_goal_snapshot=' + '00'.repeat(750) + '\n', // short hex -> fatal
    'claimed_presents=1,1000000\n', // over 999999 -> fatal
    'collection_0=5,x\n', // bad claimed element -> fatal
  ];
  for (const extra of strictBads) {
    const sx = fresh();
    sx.state.cash = 42;
    assert.equal(sx.load(`MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\n${extra}`), false, extra.slice(0, 30));
    assert.equal(sx.state.cash, 42); // untouched
  }
  // dup fixed vector: last wins (no dup check).
  s = fresh();
  const v30a = new Array(30).fill(0).join(',');
  const v30b = new Array(30).fill(1).join(',');
  assert.equal(s.load(`MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\nchapter_status=${v30a}\nchapter_status=${v30b}\n`), true);
  assert.equal(s.state.status[0], 1);
});

test('load: fixups, snapshot gate, aaf, collection_3 blind (@0x233690)', () => {
  // profile clamp [0,41] + pieces clamp [0,price].
  let s = fresh();
  const pieces = new Array(41).fill(0);
  pieces[0] = 9; // price(1) = 1 -> clamped to 1
  pieces[20] = 9; // price(21) = 5 -> clamped to 5
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nselected_profile=1000\n'
    + `profile_pieces=${pieces.join(',')}\nclaimed_presents=\n`), true);
  assert.equal(s.state.profile, 41);
  assert.equal(s.state.pieces[0], 1);
  assert.equal(s.state.pieces[20], 5);
  // sync=1 requires the full 9-key snapshot set, else fatal.
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\nserver_sync_initialized=1\n'), false);
  // sync=1 with the full set loads.
  const full = ['MODERNCITY_OFFLINE_STATE_V1', 'claimed_presents=', 'server_sync_initialized=1',
    `server_content_snapshot_0=${'00'.repeat(51)}`, `server_content_snapshot_1=${'00'.repeat(51)}`,
    `server_content_snapshot_2=${'00'.repeat(51)}`, `server_content_snapshot_3=${'00'.repeat(151)}`,
    `server_goal_snapshot=${'11'.repeat(751)}`, `server_select_snapshot=${'00'.repeat(188)}`,
    `server_summary_snapshot=${'00'.repeat(63)}`, `server_tutorial_snapshot=${'00'.repeat(51)}`].join('\n') + '\n';
  s = fresh();
  assert.equal(s.load(full), true);
  assert.equal(s.state.syncInit, 1);
  assert.equal(s.state.goal[0], 0x11);
  // missing presents line -> aaf = 1 (boot-seed marker @0x233874).
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\ncash=5\n'), true);
  assert.equal(s.state.aaf, 1);
  assert.equal(s.state.ab0, 0);
  // collection_3/extra_3 NEVER parse (x24 covers 0..2): silently skipped.
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\ncollection_0=7\ncollection_3=8\nextra_3=9\n'), true);
  assert.deepEqual(s.state.collections[0], [7]);
  assert.deepEqual(s.state.collections[3], []);
  assert.deepEqual(s.state.extras[3], []);
  // missing contract line -> drop 30s from extras[1] (@0x2337b0).
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\nextra_1=30,31,30\n'), true);
  assert.deepEqual(s.state.extras[1], [31]);
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\nprofile_contract_fixed=1\nextra_1=30,31\n'), true);
  assert.deepEqual(s.state.extras[1], [30, 31]);
  // missing cleared line -> zero + mission/episode = -1 (@0x233714).
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\ncurrent_episode=5\nlast_clear_mission=9\n'), true);
  assert.equal(s.state.curEp, -1);
  assert.equal(s.state.lastClearMs, -1);
  // rng 0 is loader-rejected (range [1,0x7ffffffe] @0x233518): shipped lossy edge.
  s = fresh();
  assert.equal(s.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\ngacha_rng_state=0\n'), true);
  assert.equal(s.state.rng, 1297703764); // preset, not 0
});

// ---- G. router ----

test('game URL wins over fn; fn works on unknown URLs; substrings match', () => {
  const s = fresh();
  // full guest URL with ServerBase prefix still matches by substring
  assert.equal(body(s, 'https://offline/myst2/auth/login?x=1', 'fn=Login').indexOf('"updated_push_switch"') >= 0, true);
  // fn dispatch needs no game URL
  assert.equal(body(s, 'https://offline/old/game/login.php', 'fn=GetToken'), '{"RST":1,"TOKEN":0}');
  // giftbox overlap resolves to the shared body either way
  assert.equal(body(s, '/giftbox/receiveAll', ''), body(s, '/giftbox/receive', ''));
  // unknown fn on unknown URL -> hybrid, never 404/empty
  const r = s.request('/nope', 'fn=Nope');
  assert.equal(r.code, 200);
  assert.equal(r.body, '{"RST":1,"result_code":0}');
});

test('every ROUTES entry and FN_MAP name serves without throwing', () => {
  const s = fresh();
  for (const [path] of ROUTES) {
    const r = s.request(path, 'fn=Login&cps=1&i=1&e_i=1&c_ep_i=1&c_ms_i=1&t_ep_i=1&cl_ms_i=1&g_i=0|1&t_s=0|1&s_s=1&s=1&c_i=1|1');
    assert.equal(r.code, 200, path);
    assert.ok(r.body.length > 0, path);
  }
  for (const name of FN_MAP.keys()) {
    const r = s.request('/legacy', `fn=${name}&pindex=2&mindex=2&cindex=2&findex=2&tindex=11&dealid=2&chapter=2&endingIndex=2&extraType=1&extraIndex=2&itemIndex=1218&collection=1%7C2&extra=1%7C2&ynReceive=1&gType=0&rindex=152`);
    assert.equal(r.code, 200, name);
    assert.ok(r.body.length > 0, name);
  }
});

// ---- H. pump: guest HTTP never grants, console frames can ----

test('a guest claim never grants: /quest/reward is the echo only (@0x225590)', () => {
  const s = fresh();
  assert.equal(body(s, '/quest/reward', 'qi=22'), '{"result_code":0,"message_desc":"","result_point":0}');
  assert.deepEqual(s.state.medals, []);
  assert.equal(s.state.cash, 0);
  // even repeated claims with full params grant nothing
  body(s, '/quest/reward', 'qi=22&foo=bar');
  assert.deepEqual(s.state.medals, []);
});

test('never emitted: q_ra family absent; server_rank static 0 in lobby only', () => {
  const s = fresh();
  const params = 'fn=Login&cps=1&i=1&e_i=1&c_ep_i=1&c_ms_i=1&t_ep_i=1&cl_ms_i=1&g_i=0|1&s_s=1&s=1&c_i=1|1';
  const bodies = [];
  for (const [path] of ROUTES) bodies.push([path, body(s, path, params)]);
  for (const name of FN_MAP.keys()) bodies.push([`fn=${name}`, body(s, '/legacy', `fn=${name}`)]);
  for (const [where, b] of bodies) {
    for (const k of ['q_ra', 'q_re', 'q_di', 'q_dc', 'server_applied_qinfo']) {
      assert.equal(b.indexOf(k), -1, `${where} leaks ${k}`);
    }
  }
  // server_rank occurs only in /lobby/status, value 0 (@0x123b11 template).
  for (const [where, b] of bodies) {
    if (where === '/lobby/status') {
      assert.ok(b.indexOf('"server_rank":0') >= 0);
    } else {
      assert.equal(b.indexOf('server_rank'), -1, where);
    }
  }
  // episode/status: 64 items + empty extra/voices, no challenge keys.
  const ep = body(s, '/episode/status', '');
  assert.equal((ep.match(/"episode_switch":/g) || []).length, 64);
  assert.ok(ep.indexOf('"extra_episode_items":[]') >= 0);
  assert.ok(ep.indexOf('"episode_voices":[]') >= 0);
  assert.equal(ep.indexOf('updated_rank'), -1);
});

test('claim reader @0x220d50: gates, skips, success triple', () => {
  assert.equal(claimReader(3, true, [[0, 1], [0, 1], [0, 1]]), null); // w0>2
  assert.equal(claimReader(-1, true, [[0, 1], [0, 1], [0, 1]]), null);
  assert.equal(claimReader(1, false, [[0, 1], [0, 1], [0, 1]]), null); // w1 bit0
  assert.equal(claimReader(1, true, [[-1, 0], [-1, 0], [-1, 0]]), null); // dead blob
  // skip pair1 (second 0), take pair2.
  assert.deepEqual(claimReader(1, true, [[5, 5], [7, 0], [9, 42]]),
    { hi: 3, lo: 2, cash: 42 });
  // negative first skips even with positive second.
  assert.deepEqual(claimReader(0, true, [[-5, 9], [3, 7], [0, 0]]),
    { hi: 2, lo: 1, cash: 7 });
});

test('consoleFrame T1 miss: no claim block entry, body null (@0x1dcbfc)', () => {
  const s = fresh();
  const guest = { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: [1, 1, 1, 1, 1, 1] };
  for (const t of ['', 'hello', '/quest/reward', 'qi=22', '/quest/rewar qi=22']) {
    const r = s.consoleFrame(t, guest);
    assert.equal(r.body, null, t);
    assert.equal(r.granted, false);
  }
  assert.deepEqual(s.state.medals, []);
});

test('consoleFrame T2 legs: strict parse, terminator, 0..98 (@0x1dc984/@0x1dd048)', () => {
  const s = fresh();
  const guest = { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: [1, 1, 1, 1, 1, 1] };
  const bad = L_FINAL_4107;
  // unparsable qi -> zero path -> leg-1 4107.
  assert.equal(s.consoleFrame('/quest/reward?qi=', guest).body, bad);
  assert.equal(s.consoleFrame('/quest/reward?qi=x', guest).body, bad);
  // bad terminator (not EOS/&) -> 4107.
  assert.equal(s.consoleFrame('/quest/reward?qi=22x', guest).body, bad);
  assert.equal(s.consoleFrame('/quest/reward?qi=22 ', guest).body, bad);
  // out of range -> 4107.
  assert.equal(s.consoleFrame('/quest/reward?qi=99', guest).body, bad);
  assert.equal(s.consoleFrame('/quest/reward?qi=-1', guest).body, bad);
  assert.equal(s.consoleFrame('/quest/reward?qi=4294967297', guest).body, bad); // strict: fail
  // '&' terminator is accepted (then T3 fails: no retA).
  assert.equal(s.consoleFrame('/quest/reward?qi=22&x=1', {}).body, bad);
  assert.deepEqual(s.state.medals, []);
});

test('consoleFrame T3..T6 legs each fail to the latched 4107', () => {
  const s = fresh();
  const bad = L_FINAL_4107;
  const line = '/quest/reward?qi=22';
  const goodU16 = [0x0001, 0x0002, 0x0003, 0x0004, 0x0005, 0x0006];
  // T3: retA must be 1 exactly.
  for (const retA of [undefined, 0, 2, -1]) {
    const r = s.consoleFrame(line, { retA, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: goodU16 });
    assert.equal(r.body, bad, `retA=${retA}`);
  }
  // T4: region-1 coverage triple.
  for (const region1 of [{}, { hit: true, ret3: 0, nonEmpty: true }, { hit: true, ret3: 8, nonEmpty: false }, { hit: false, ret3: 8, nonEmpty: true }]) {
    const r = s.consoleFrame(line, { retA: 1, region1, u16: goodU16 });
    assert.equal(r.body, bad, JSON.stringify(region1));
  }
  // T5: six u16 loads.
  for (const u16 of [undefined, [1, 2, 3], [1, 1, 1, 1, 1, 0x10000], [1, 1, 1, 1, 1, -1]]) {
    const r = s.consoleFrame(line, { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16 });
    assert.equal(r.body, bad, JSON.stringify(u16));
  }
  // T6: both pairs invalid (first<0 / second<=0 in sxth terms).
  const deadPairs = [0x0001, 0x0002, 0x8000, 0x0004, 0x0005, 0x0000];
  const r = s.consoleFrame(line, { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: deadPairs });
  assert.equal(r.body, bad);
  assert.deepEqual(s.state.medals, []);
  assert.equal(s.state.cash, 0);
});

test('consoleFrame satisfying T1..T6 grants server-side only (@0x1dcbd0)', () => {
  const s = fresh();
  const guest = {
    retA: 1,
    region1: { hit: true, ret3: 8, nonEmpty: true },
    u16: [0x0001, 0x0002, 0x0003, 100, 0x0005, 200],
  };
  const r = s.consoleFrame('/quest/reward?qi=22', guest);
  assert.equal(r.granted, true);
  // pair1 wins (first 0x0003>=0, second 100>=1): grade=1, pair=2, cash=100.
  assert.equal(r.body, '{"result_code":0,"message_desc":"","result_point":100,"updated_rank":2,"updated_reward_switch":0}');
  assert.deepEqual(s.state.medals, [67]); // key = 22*3+1
  assert.equal(s.state.cash, 100);
  // the grant is guest-invisible: HTTP still echoes, medals persist.
  assert.equal(body(s, '/quest/reward', 'qi=22'), '{"result_code":0,"message_desc":"","result_point":100}');
  // dup frame: same latch, no double grant.
  const r2 = s.consoleFrame('/quest/reward?qi=22', guest);
  assert.equal(r2.body, r.body);
  assert.equal(s.state.cash, 100);
  // pair2 wins when pair1 is dead.
  const s2 = fresh();
  const g2 = { retA: 1, region1: { hit: true, ret3: 8, nonEmpty: true }, u16: [1, 1, 0x8001, 5, 7, 50] };
  const r3 = s2.consoleFrame('/quest/reward?qi=5&z=9', g2);
  assert.equal(r3.granted, true);
  assert.equal(r3.body, '{"result_code":0,"message_desc":"","result_point":50,"updated_rank":3,"updated_reward_switch":0}');
  assert.deepEqual(s2.state.medals, [17]); // key = 5*3+2
});

// ---- I. console hooks: status + clear ----

function demoSnapshot() {
  return {
    h: 0x1000, h2: 0x2000,
    v0: [3, 0, 3, -1, 5, 3, 3, 7], // x0: 3 over [0:6]; x21: 1 over [6:]
    v1: [0, 1, -1, 1], // x22: 2 neither; v1len 4
    loopVec: [0, 3, 9, 1], gateVec1: [1, 0, 2, 1], // dim 4 == |v1|
    v2: [1, 0], v3: [], v4: [3], v5: [], v6: [2, 2], v7: [],
  };
}

test('countNeither/countEq3 match the @0x1df170 loops', () => {
  assert.equal(countNeither([0, -1, 1, 2, -2, 0]), 3); // 0 AND -1 excluded
  assert.equal(countNeither([]), 0);
  assert.equal(countEq3([3, 3, 1], 0), 2);
  assert.equal(countEq3([3, 3, 1], 2), 0);
});

test('getStatus: p1 from server words, p2 null without snapshot (@0x222614)', () => {
  const s = fresh();
  s.state.cleared[0] = 1;
  s.state.cleared[5] = 9; // any nonzero; [6] must not count
  s.state.cleared[6] = 1;
  s.state.curEp = 4;
  s.state.lastClearMs = 7;
  s.state.cash = 123;
  let st = s.getStatus();
  assert.deepEqual(st.p1, { done6: 2, episode: 4, motion: 7, points: 123 });
  assert.equal(st.p2, null); // ST_FB fallback shape
  s.setGuestSnapshot(demoSnapshot());
  st = s.getStatus();
  assert.deepEqual(st.p1, { done6: 2, episode: 4, motion: 7, points: 123 });
  assert.deepEqual(st.p2, {
    x0: 3, x21: 1, x22: 2, v1len: 4, x23: 1, x20: 0, x24: 1, x25: 0, x26: 2, x27: 0,
  });
  s.setGuestSnapshot(null);
  assert.equal(s.getStatus().p2, null);
});

test('getStatus x27: unsigned w0>=w28 sums the u8 flag (@0x1df8f0)', () => {
  const s = fresh();
  s.setGuestSnapshot({
    h: 1, v0: [], v1: [], loopVec: [], gateVec1: [], v2: [], v3: [], v4: [], v5: [], v6: [],
    v7: [
      { w0: 10, w28: 10, w2c: 0, flag: 3 }, // 10>=10 unsigned: +3
      { w0: -1, w28: 5, w2c: 0, flag: 4 }, // 0xffffffff>=5: +4
      { w0: 2, w28: 9, w2c: 0, flag: 6 }, // 2<9: +0
    ],
  });
  assert.equal(s.getStatus().p2.x27, 7);
});

test('applyClear entry: not-ready, unread, dimension throw (@0x1e0904)', () => {
  const s = fresh();
  assert.deepEqual(s.applyClear('all'), { ok: false, reason: 'not-ready' });
  s.setGuestSnapshot({ h: 0 });
  assert.deepEqual(s.applyClear(3), { ok: false, reason: 'not-ready' });
  s.setGuestSnapshot({ h: 7, unread: true });
  assert.deepEqual(s.applyClear(3), { ok: false, reason: 'unread' });
  s.setGuestSnapshot({ h: 7, loopVec: [0], gateVec1: [0], v1: [] });
  const r = s.applyClear(3);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'exception');
  assert.equal(r.message, 'Goal XLS/save dimensions disagree');
  // nothing applied on any failure path
  assert.equal(s.state.discard, 0);
  assert.equal(s.state.curEp, 0);
});

test('applyClear(3): #1-#3 + #13 journal, commit effects, no #14 (@0x2221bc)', () => {
  const s = fresh();
  s.setGuestSnapshot(demoSnapshot());
  const r = s.applyClear(3);
  assert.equal(r.ok, true);
  // loop1 over [0,3,9,1] with n=3: i=0 (0<3, g1 1<=1 -> #1, g2 0<=1 -> #2),
  // i=1 (3<3 false -> skip both), i=2 (9<3 false), i=3 (1<3, #1 + #2).
  const kinds = r.writes.map((w) => w.write);
  assert.deepEqual(kinds, [1, 2, 1, 2, 3, 3, 3, 13]);
  assert.deepEqual(r.writes[0], { write: 1, selOff: 0x124, len: 4, payload: [0x1000, 0x32378, 0, 2] });
  assert.deepEqual(r.writes[1], { write: 2, selOff: 0x124, len: 4, payload: [0x1000, 0x32667, 0, 2] });
  assert.deepEqual(r.writes[4], { write: 3, selOff: 0x110, len: 4, payload: [0x1000, 0, 3, 0] });
  assert.deepEqual(r.writes[7], { write: 13, selOff: 0x170, len: 2, payload: [0x2000, 3] });
  // commit: k=1..3 set [0..2], status[3]=1 (n!=6), maxes, curEp/lastMs/nextMs/discard.
  assert.deepEqual(s.state.status.slice(0, 5), [1, 1, 1, 1, 0]);
  assert.deepEqual(s.state.complete.slice(0, 4), [1, 1, 1, 0]);
  assert.deepEqual(s.state.cleared.slice(0, 4), [1, 1, 1, 0]);
  assert.equal(s.state.lastClearCh, 2);
  assert.equal(s.state.lastClearEp, 2);
  assert.equal(s.state.curEp, -1);
  assert.equal(s.state.lastClearMs, -1);
  assert.equal(s.state.nextMs, 0);
  assert.equal(s.state.discard, 1);
  // gate polarity: signed v<n admits negatives, unsigned gates reject them.
  const s2 = fresh();
  s2.setGuestSnapshot({
    h: 0x1000, h2: 0, v0: [], v1: [-1], loopVec: [-5], gateVec1: [-1],
    v2: [], v3: [], v4: [], v5: [], v6: [], v7: [],
  });
  const r2 = s2.applyClear(1);
  // -5<1 but both gates fail unsigned: no #1/#2; the single #3 + #13 remain.
  assert.deepEqual(r2.writes.map((w) => w.write), [3, 13]);
  assert.deepEqual(r2.writes[0], { write: 3, selOff: 0x110, len: 4, payload: [0x1000, 0, 3, 0] });
});

test('applyClear(all): full 14-journal, U residue, skips, commit (@0x1e0904)', () => {
  const s = fresh();
  const snap = demoSnapshot();
  snap.v7 = [{ w0: 1, w28: 40, w2c: 50, flag: 1 }];
  s.setGuestSnapshot(snap);
  const r = s.applyClear('all');
  assert.equal(r.ok, true);
  const kinds = r.writes.map((w) => w.write);
  // loop1 (n=6): i=0,1,3 pass v<6 (i=2: 9<6 false); g1: 1,0,2,1 -> #1
  // at 0,1,3; g2=v1: 0,1,-1,1 -> #2 at 0,1,3.
  // #3 x |V0|=8; #4 x |V2|=2; #5 x |V3|=0; #6 x |V4|=1; #7 x 0; #8 x |V6|=2;
  // #9-12 x 1 record; #13, #14.
  assert.deepEqual(kinds, [1, 2, 1, 2, 1, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 6, 8, 8, 9, 10, 11, 12, 13, 14]);
  const w4 = r.writes.find((w) => w.write === 4);
  assert.deepEqual(w4, { write: 4, selOff: 0x120, len: 4, payload: [0x1000, 0x3396a, 0, 1] });
  // U residue: #5 ran 0 iters, #3 ran 8 -> [0xe4]=0, [0xe8]=older-stack 0.
  const w6 = r.writes.find((w) => w.write === 6);
  assert.deepEqual(w6.payload, [0x1000, 0, 0, 0, 0, 1]);
  assert.deepEqual(w6.side, { x23c: 1 });
  const w8 = r.writes.filter((w) => w.write === 8);
  assert.deepEqual(w8[1].payload, [0x1000, 2, 1, 0, 0, 1]);
  assert.deepEqual(r.writes.find((w) => w.write === 9),
    { write: 9, selOff: 0x150, len: 3, payload: [0x1000, 0, 40] });
  assert.deepEqual(r.writes.find((w) => w.write === 10),
    { write: 10, selOff: 0x148, len: 3, payload: [0x1000, 0, 50] });
  assert.deepEqual(r.writes.find((w) => w.write === 11),
    { write: 11, selOff: 0x160, len: 3, payload: [0x1000, 0, 0] });
  assert.deepEqual(r.writes.find((w) => w.write === 12),
    { write: 12, selOff: 0x158, len: 3, payload: [0x1000, 0, 2] });
  assert.deepEqual(r.writes.find((w) => w.write === 14),
    { write: 14, selOff: 0x170, len: 2, payload: [0x2000, 5] });
  // commit flag-set: cleared[0..23]=1 (3 x stp q0 @0x2222b4-bc), lastClearEp=23, NO status[6].
  assert.equal(s.state.cleared.slice(0, 24).every((v) => v === 1), true);
  assert.equal(s.state.cleared[24], 0);
  assert.equal(s.state.status[6], 0);
  assert.equal(s.state.lastClearEp, 23);
  assert.equal(s.state.lastClearCh, 5);
  // U = [0,1] once #5 ran >= 1 iter.
  const s2 = fresh();
  const snap2 = demoSnapshot();
  snap2.v3 = [9];
  snap2.v4 = [1];
  s2.setGuestSnapshot(snap2);
  const r2 = s2.applyClear('all');
  assert.deepEqual(r2.writes.find((w) => w.write === 5),
    { write: 5, selOff: 0x138, len: 5, payload: [0x1000, 0, 1, 0, 1] });
  assert.deepEqual(r2.writes.find((w) => w.write === 6).payload, [0x1000, 0, 0, 0, 1, 1]);
});

test('applyClear record loop: skip-if-empty, throw-on-clear, no commit (@0x1e0f90)', () => {
  const s = fresh();
  const snap = demoSnapshot();
  snap.v7 = [
    { w0: 1, w28: 40, w2c: 50, flag: 3 }, // bit0 set: writes fire
    { w0: 2, w28: 41, w2c: 51, flag: 2 }, // bit0 clear: throw
    { w0: 3, w28: 42, w2c: 52, flag: 1 }, // never reached
  ];
  s.setGuestSnapshot(snap);
  const r = s.applyClear('all');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'exception');
  assert.equal(r.message, 'Challenge XLS row has no valid completion state');
  // record 0's four writes executed; record 1 threw; no #13/#14, no commit.
  const kinds = r.writes.map((w) => w.write);
  assert.ok(kinds.indexOf(9) >= 0 && kinds.indexOf(12) >= 0);
  assert.equal(kinds.indexOf(13), -1);
  assert.equal(kinds.indexOf(14), -1);
  assert.equal(r.writes.filter((w) => w.write === 9).length, 1);
  assert.equal(s.state.discard, 0); // commit skipped
  assert.equal(s.state.curEp, 0);
  assert.deepEqual(s.state.cleared.slice(0, 6), [0, 0, 0, 0, 0, 0]);
});

test('applyClear commit guard: n > 6 fails after journaling (@0x2221dc)', () => {
  const s = fresh();
  s.setGuestSnapshot(demoSnapshot());
  const r = s.applyClear(7); // unreachable from the parser (1..6 gate); faithful anyway
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'commit');
  assert.ok(r.writes.length > 0); // #1-#3 + #13 journaled before the commit check
  assert.equal(s.state.discard, 0);
});

test('console hook wiring: status + clear flow through createRoP6Console', async () => {
  const { createRoP6Console } = await import('../src/game/rop6/console.js');
  const s = fresh();
  s.setGuestSnapshot(demoSnapshot());
  const con = createRoP6Console({
    applyClear: (which) => s.applyClear(which),
    getStatus: () => s.getStatus(),
  });
  con.open({ token: 'coupon', ready: true, word: 0 });
  const st = con.submit('status');
  assert.equal(st.head, 'STATUS');
  assert.ok(st.body.indexOf('/6') >= 0);
  const cl = con.submit('clear 3');
  assert.equal(cl.head, 'RESTART');
  assert.equal(s.state.discard, 1);
  assert.equal(s.state.lastClearEp, 2);
});

// ---- J. step-2 state bytes (retired JSON path -> text codec) ----

test('aaf/ab0 carried in state, never in the file', () => {
  const s = fresh();
  assert.equal(s.state.aaf, 0);
  assert.equal(s.state.ab0, 0);
  // the saver writes no aaf/ab0 keys (runtime-only, like the txn triple).
  assert.equal(s.serialize().indexOf('aaf'), -1);
  assert.equal(s.serialize().indexOf('ab0'), -1);
  // load() recomputes aaf (presents-missing -> 1) and zeroes ab0.
  const s2 = fresh();
  s2.state.aaf = 9;
  s2.state.ab0 = 9;
  assert.equal(s2.load('MODERNCITY_OFFLINE_STATE_V1\nclaimed_presents=\n'), true);
  assert.equal(s2.state.aaf, 0);
  assert.equal(s2.state.ab0, 0);
  const s3 = fresh();
  assert.equal(s3.load('MODERNCITY_OFFLINE_STATE_V1\ncash=1\n'), true);
  assert.equal(s3.state.aaf, 1);
});

// ---- K. Round 10: the bodies the net legs parse (presence + absence) ----

test('net-leg bodies: token{}/point_items/txn keys present, season/fvp objects absent', () => {
  const s = fresh();
  // auth/login (T7): nested token{} WITHOUT client_reset_sec (L_LOGIN_HEAD
  // @0x12507e) -> T7 saves access/refresh, reset_sec skips.
  const login = JSON.parse(body(s, '/auth/login', 'uuid=x'));
  assert.equal(login.token.access_token, 'myst2-offline-access');
  assert.equal(login.token.refresh_token, 'myst2-offline-refresh');
  assert.equal(login.token.client_reset_sec, undefined);
  // auth/refreshToken (T8): same nested shape (L_REFRESH @0x11cdfb).
  const ref = JSON.parse(body(s, '/auth/refreshToken', ''));
  assert.equal(ref.token.access_token, 'myst2-offline-access');
  assert.equal(ref.token.client_reset_sec, undefined);
  // shop/status (T21): 5 point_items + full_voice_pack_purchasable INT, but
  // NEITHER season_pass_status NOR full_voice_pack_status objects (L_SHOP_*
  // @0x12c8ae) -> the T21 leg tails after the items (@0x198d8e/@0x198dd8).
  const shop = JSON.parse(body(s, '/shop/status', ''));
  assert.equal(shop.point_status.point_items.length, 5);
  assert.equal(shop.full_voice_pack_purchasable, 0);
  assert.equal(shop.season_pass_status, undefined);
  assert.equal(shop.full_voice_pack_status, undefined);
  // shop/beginIapTransaction (T27): transaction_id + product_id (L_TXN_MID
  // @0x130321 / L_PID_MID @0x12e97e) -> the far leg @0x19a6b0 runs.
  const begin = JSON.parse(body(s, '/shop/beginIapTransaction', 'i=2'));
  assert.equal(typeof begin.transaction_id, 'number');
  assert.equal(begin.product_id, 'myst2.local.points.30000');
  // giftbox/receive (T39): result{} + result_point + coupon count
  // (L_GIFT_HEAD @0x12b56c / L_GIFT_TAIL @0x129038), count 0 -> no item.
  const gr = JSON.parse(body(s, '/giftbox/receive', 'pi=7&ni=0'));
  assert.equal(gr.result.count, 0);
  assert.equal(typeof gr.result_point, 'number');
  assert.equal(gr.episode_dc_coupon_count, 0);
});

// ---- L. Round 10 step b: theater dispatch + banner route ----

test('theater statics serve byte-exact bodies at composer keys (rows disassembled)', () => {
  const s = fresh();
  assert.equal(body(s, '/theater/expandSlot', '').indexOf('"result_code":4201'), 1, 'row @0x228034 (key @0x1279e7) -> 4201 @0x12fa54');
  const sd = body(s, '/theaterboard/storyData', '');
  assert.equal(sd.indexOf('"result_code":4202'), 1, 'storyData @0x228150 (key @0x125d0f)');
  assert.ok(sd.indexOf('.theater') >= 0, 'storyData, not story (longest-first == composer order)');
  assert.equal(body(s, '/theaterboard/story', '').indexOf('"result_code":4202'), 1, 'story @0x228174 (key @0x11e1d0)');
  assert.equal(body(s, '/theaterboard/play', '').indexOf('"result_code":4203'), 1, 'board writes serve 0x12aafd (play row @0x228228->@0x228240)');
  assert.equal(body(s, '/theaterboard/like/3', '').indexOf('"result_code":4203'), 1, 'like write, not a read');
  const empty = '{"result_code":0,"message_desc":"","page_max_count":1,"best_entry_idx":[],"entries":[]}';
  for (const k of ['all/', 'mystory', 'playranking', 'likeranking', 'eventapplied']) {
    assert.equal(body(s, `/theaterboard/${k}`, ''), empty, `${k}: board-empty 87B @0x12d44b via @0x23f2cc`);
  }
});

test('theater live legs delegate to the built-in TM server (H1)', () => {
  const s = fresh();
  assert.equal(body(s, '/theater/status', '').indexOf('"result_code":0'), 1, 'status is live, not 9001');
  assert.equal(body(s, '/theater/mystory', '').indexOf('"result_code":0'), 1, 'mystory is live');
  assert.equal(body(s, '/theater/story/1', '').indexOf('"result_code":1'), 1, 'hStory is live (no longer shadowed by static 4202)');
  const created = body(s, '/theater/createstory', 'st=Hi');
  assert.ok(created.indexOf('"story_slot_count":1') >= 0, 'create echoes the item through decoded params');
  assert.ok(body(s, '/theater/mystory', '').indexOf('"story_slot_count":1') >= 0, 'theater state persists across requests');
  s.registerTheaterDispatch((url) => (url.indexOf('/theater/status') >= 0 ? '{"result_code":0,"stub":1}' : null));
  assert.equal(body(s, '/theater/status', ''), '{"result_code":0,"stub":1}', 'hook override wins');
  s.registerTheaterDispatch(null);
  assert.equal(body(s, '/theater/status', '').indexOf('"result_code":0'), 1, 'null restores the built-in TM wiring');
});

test('theater status echoes live cash; .dat persists next to the EA save', () => {
  const s = fresh();
  s.state.cash = 12345;
  assert.ok(body(s, '/theater/status', '').indexOf('"result_point":12345') >= 0, 'server+0x40 echo is live per request');
  body(s, '/theater/createstory', 'st=Persist');
  const dat = s.theaterDat();
  const t = fresh();
  assert.deepEqual(t.loadTheaterDat(dat), { ok: true });
  assert.ok(body(t, '/theater/mystory', '').indexOf('"story_slot_count":1') >= 0, 'adopted state serves');
  assert.ok(t.loadTheaterDat('GARBAGE').refusal, 'bad magic refuses by name');
  assert.ok(body(t, '/theater/mystory', '').indexOf('"story_slot_count":1') >= 0, 'refusal leaves state untouched');
  assert.ok(s.serialize().indexOf('MODERNCITY_OFFLINE_STATE_V1') === 0, 'the EA state file shape is untouched');
});

test('banner route: 6 _0 names resolve, _%d names 404, no bytes ship', () => {
  assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}shop_0.png`), 'banners/shop_0.png');
  assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}deep/shop_left_0.png?x=1#y`), 'banners/shop_left_0.png', 'last segment + strip @0x216014-78');
  assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}shop_1.png`), null, 'SET_07-pattern _%d names hit the 404 leg @0x216224-44');
  assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}episelect_1.png`), null);
  assert.equal(bannerAssetFor('https://other/path/shop_0.png'), null, 'prefix gate @0x215d7c');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const n of [...BANNER_NAMES, 'shop_1.png', 'episelect_1.png']) {
    assert.equal(fs.existsSync(path.join(root, 'public', 'assets6', 'banners', n)), false, `${n}: no staged bytes -> stand-in`);
  }
});
