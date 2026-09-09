/** RoP6 coupon-flow entry proof: the guest verify-URL build, the served
 * GetURL route, the three raw gates + latch through the real console, the
 * form-28 coupon strip, the form-37 recommend field + submit, and status /
 * clear-all through the real console surface.
 *
 * [p6-EB step 2]. Owns ONLY this file. Addresses: guest
 * libmyst2.original.4a6c17d3.arm32 (THUMB) + bridge
 * libmoderncity2_bridge.so (AArch64, vaddr == file offset) + bridge
 * classes.dex. Form geometry pins the shipped blobs
 * (public/assets6/blobs/gameui.png/0.bin + 1_27/1_36/1_24.bin).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_COUPON_URL_FMT,
  ROP6_COUPON_VERIFY_BASE,
  ROP6_COUPON_VERIFY_PARAMS,
  ROP6_COUPON_URL_BUFFER,
  ROP6_NET_TABLE,
  roP6CouponVerifyUrl,
  roP6NetParams,
  createRoP6Net,
} from '../src/game/rop6/net.js';
import { createRoP6OfflineServer } from '../src/game/rop6/offline-server.js';
import {
  ROP6_CONSOLE_TOKEN,
  ROP6_CONSOLE_COMMAND_URL,
  ROP6_CONSOLE_ASPX,
  ROP6_CONSOLE_RED,
  ROP6_CONSOLE_GRAY,
  ROP6_CONSOLE_STRINGS,
  createRoP6Console,
} from '../src/game/rop6/console.js';
import {
  ROP6_COUPON_FORM,
  ROP6_RECOMMEND_FORM,
  ROP6_RECOMMEND_POPUP_ORIGIN,
  ROP6_COUPON_CELLS,
  ROP6_RECOMMEND_CELLS,
  mountRoP6CouponPanel,
  mountRoP6Recommend,
} from '../src/ui/rop6/coupon.js';
import { mountRoP6ConsoleScreen } from '../src/ui/rop6/consolescreen.js';
import { mountRoP6MainMenuHub } from '../src/ui/rop6/mainmenu.js';
import { createRoP6Boot } from '../src/game/rop6/boot.js';
import { createRoP6GameSwitch } from '../src/game/rop6/save.js';
import { getRoP6Text } from '../src/game/rop6/tables.js';
import { roP6EpisodeRowsModel } from '../src/ui/rop6/screens.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const GUI = path.join(A6, 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GUI, '0.bin')));
const F28 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_27.bin')));
const F37 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_36.bin')));
const F25 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_24.bin')));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));

test('rop6 coupon: ServerData::GetCouponUrl build is byte-exact', () => {
  // Pool @0x14f378-82 -> fmt @0x7b0c08 + base @0x7b0c10 + params @0x7b0c50.
  assert.equal(ROP6_COUPON_URL_FMT, '%s%s');
  assert.equal(ROP6_COUPON_VERIFY_BASE, 'http://ppi-kakao.four33.co.kr:10001/events/VerifyCouponA.aspx?');
  assert.equal(ROP6_COUPON_VERIFY_PARAMS, 'ssn=%d&aid=%s');
  assert.equal(ROP6_COUPON_URL_BUFFER, 300); // memset 0x12c @0x14f2de
  const url = roP6CouponVerifyUrl(0, 'AB12CD');
  assert.equal(url, 'http://ppi-kakao.four33.co.kr:10001/events/VerifyCouponA.aspx?ssn=0&aid=AB12CD');
  assert.equal(url.length, ROP6_COUPON_VERIFY_BASE.length + 'ssn=0&aid=AB12CD'.length);
  // %d truncates to int32; aid passes through RAW (the gate reads raw bytes).
  assert.ok(roP6CouponVerifyUrl(1.9, 'x y Z').endsWith('ssn=1&aid=x y Z'));
  assert.ok(roP6CouponVerifyUrl(Number.NaN, '').endsWith('ssn=0&aid='));
  assert.ok(roP6CouponVerifyUrl(-3, null).endsWith('ssn=-3&aid='));
  // The built URL trips gate 3 (aspx) and NOT gate 2 (served scheme).
  assert.ok(url.indexOf(ROP6_CONSOLE_ASPX) >= 0);
  assert.equal(url.indexOf(ROP6_CONSOLE_COMMAND_URL), -1);
});

test('rop6 coupon: the GetURL route is already modelled (138-B JSON)', () => {
  const server = createRoP6OfflineServer();
  for (const fn of ['GetURL', 'GetURL2']) {
    const r = server.request('fn', `fn=${fn}`);
    assert.equal(r.code, 200);
    assert.equal(r.body.length, 138); // @0x12e99a content bytes (+NUL = 139)
    assert.equal(Buffer.from(r.body, 'utf8').length, 138);
    const json = JSON.parse(r.body);
    assert.equal(json.COUPON_URL, 'moderncity://command'); // @0x12e9e6, sole occurrence
    assert.equal(json.RST, 1);
    assert.equal(json.NOTICE_URL, '');
  }
});

test('rop6 coupon: the three gates fire on RAW bytes, misses take the normal path', () => {
  // Gate 1: len==6 + "coup"/"on" (@0x1dc310-44) = exact equality, raw.
  assert.deepEqual(createRoP6Console().open({ token: 'coupon', ready: true }), { opened: true, armed: true });
  for (const bad of ['Coupon', 'COUPON', 'coupon ', ' coupon', 'coupo', 'coupons', '']) {
    const c = createRoP6Console();
    assert.deepEqual(c.open({ token: bad, ready: true }), { opened: false, armed: false }, `token ${JSON.stringify(bad)} misses`);
  }
  // Gate 2: len>=20 + memchr 'm' + 20-B compare (@0x1dc36c-3cc) = substring.
  const needle2 = ROP6_CONSOLE_COMMAND_URL;
  assert.equal(needle2.length, 20);
  for (const url of [needle2, `xx${needle2}`, `${needle2}yy`, `a${needle2}b`]) {
    assert.equal(createRoP6Console().open({ token: '', url, ready: true }).opened, true, `url ${JSON.stringify(url)} hits`);
  }
  for (const url of ['', 'moderncity://comman', 'moderncity://commandx'.slice(0, 19), 'MODERNCITY://COMMAND']) {
    assert.equal(createRoP6Console().open({ token: '', url, ready: true }).opened, false, `url ${JSON.stringify(url)} misses`);
  }
  // Gate 3: len>=18 + memchr 'V' + 18-B compare (@0x1dc400-64) = substring.
  assert.equal(ROP6_CONSOLE_ASPX.length, 18);
  const built = roP6CouponVerifyUrl(0, 'TOKEN9');
  assert.equal(createRoP6Console().open({ token: '', url: built, ready: true }).opened, true, 'the guest-built verify URL trips gate 3 alone');
  for (const url of ['VerifyCouponA.asp', 'verifycoupona.aspx', 'VerifyCouponA.aspx'.slice(0, 17)]) {
    assert.equal(createRoP6Console().open({ token: '', url, ready: true }).opened, false, `url ${JSON.stringify(url)} misses`);
  }
  // The exchange flag ([sp,#0x1b8]==1 @0x1dc2f0-2f8) gates the cascade.
  const c = createRoP6Console();
  assert.deepEqual(c.open({ token: 'coupon', url: built, ready: false }), { opened: false, armed: false });
  // Non-strings never throw (miss as empty).
  assert.deepEqual(createRoP6Console().open({ ready: true }).opened, false);
  assert.deepEqual(createRoP6Console().open({ token: null, url: 42, ready: true }).opened, false);
});

test('rop6 coupon: the latch is one-shot (show @0x1dc928, re-show @0x1dc490)', () => {
  const c = createRoP6Console();
  assert.deepEqual(c.open({ token: ROP6_CONSOLE_TOKEN, ready: true }), { opened: true, armed: true });
  // Hit while latched: normal path, no re-show.
  assert.deepEqual(c.open({ token: ROP6_CONSOLE_TOKEN, ready: true }), { opened: false, armed: true });
  assert.equal(c.armed, true);
  // Cancel re-arms (@0x1e1314); the next hit shows again.
  assert.deepEqual(c.cancel(), { reArmed: true, armed: false });
  assert.deepEqual(c.open({ token: ROP6_CONSOLE_TOKEN, ready: true }), { opened: true, armed: true });
});

test('rop6 coupon: form-28 strip twins, guard chain and rects', () => {
  assert.equal(ROP6_COUPON_FORM, 28);
  const byRole = new Map(ROP6_COUPON_CELLS.map((cell) => [cell.role, cell]));
  assert.deepEqual(byRole.get('add-touch').rect, { x: 13, y: 324, w: 188, h: 53 });
  assert.equal(byRole.get('add-touch').blob, 4368);
  // sic: the shipped Use twin name is "UsnBtn".
  assert.equal(byRole.get('use-touch').name, 'm_pnlTouch_DiscountCoupon_UsnBtn');
  assert.deepEqual(byRole.get('use-touch').rect, { x: -135, y: 59, w: 277, h: 74 });
  assert.deepEqual(byRole.get('count').rect, { x: 61, y: 338, w: 88, h: 24 });
  const panel = mountRoP6CouponPanel(F28, INFO, { count: 3, selected: 1, indexCount: 6, entryType: 2, busy254: 0 });
  assert.equal(panel.formId, 28);
  assert.equal(panel.count, 3);
  // AddBtn center (107,350) -> RecommendMenu::Create, no guards.
  const add = panel.tap(107, 350);
  assert.equal(add.hit, 'm_pnlTouch_DiscountCoupon_AddBtn');
  assert.equal(add.intents[0].type, 'coupon-add');
  assert.match(add.intents[0].cite, /@0x186cfa/);
  // Use twin as-authored (0,90): guards pass -> task-20 intent.
  const use = panel.tap(0, 90);
  assert.equal(use.hit, 'm_pnlTouch_DiscountCoupon_UsnBtn');
  assert.equal(use.intents[0].type, 'coupon-use');
  assert.equal(use.intents[0].index, 1);
  // The guard chain, one leg at a time (@0x187551).
  const legs = [
    [{ busy254: 7 }, 'coupon-use-blocked', 'busy254'],
    [{ selected: 9 }, 'coupon-use-blocked', 'index'],
    [{ count: 0 }, 'coupon-use-empty', undefined],
    [{ entryType: 1 }, 'coupon-use-blocked', 'entry-type'],
  ];
  for (const [opts, type, why] of legs) {
    const p = mountRoP6CouponPanel(F28, INFO, { count: 3, selected: 1, indexCount: 6, entryType: 2, busy254: 0, ...opts });
    const t = p.tap(0, 90);
    assert.equal(t.intents[0].type, type, JSON.stringify(opts));
    if (why) assert.equal(t.intents[0].why, why);
  }
  // Header-frame offset applies to the Use twin only.
  const off = mountRoP6CouponPanel(F28, INFO, { count: 1, selected: 0, indexCount: 1, entryType: 2, busy254: 0, panelOffset: { x: 500, y: 0 } });
  assert.equal(off.tap(-100, 90).hit, null);
  assert.equal(off.tap(400, 90).hit, 'm_pnlTouch_DiscountCoupon_UsnBtn');
  assert.equal(off.tap(107, 350).hit, 'm_pnlTouch_DiscountCoupon_AddBtn', 'absolute twin ignores the offset');
  // Mission rows are not coupon hits.
  assert.equal(panel.tap(640, 700).hit, null);
  // Bad blobs refuse by name (the mainmenu precedent).
  assert.ok(mountRoP6CouponPanel(new Uint8Array(8), INFO).refusal.startsWith('rop6-coupon-bad-blob'));
  assert.ok(mountRoP6CouponPanel(F28, INFO.slice(0, 64)).refusal.startsWith('rop6-coupon-cell-absent'));
});

test('rop6 coupon: form-37 field, submit gate, twins and refusals', () => {
  assert.equal(ROP6_RECOMMEND_FORM, 37);
  assert.deepEqual({ ...ROP6_RECOMMEND_POPUP_ORIGIN }, { x: 640, y: 384 });
  const byRole = new Map(ROP6_RECOMMEND_CELLS.map((cell) => [cell.role, cell]));
  assert.deepEqual(byRole.get('input-touch').rect, { x: -149, y: -196, w: 500, h: 73 });
  assert.deepEqual(byRole.get('submit-touch').rect, { x: 350, y: -196, w: 125, h: 73 });
  assert.deepEqual(byRole.get('field').rect, { x: -131, y: -177, w: 330, h: 35 });
  const rec = mountRoP6Recommend(F37, INFO, {});
  assert.equal(rec.formId, 37);
  // Design twins = author + origin.
  assert.deepEqual(rec.twins['input-touch'], { x: 491, y: 188, w: 500, h: 73 });
  assert.deepEqual(rec.twins['submit-touch'], { x: 990, y: 188, w: 125, h: 73 });
  assert.deepEqual(rec.twins.field, { x: 509, y: 207, w: 330, h: 35 });
  // Fresh buffer submits empty (the @0x17184c skip, no network).
  assert.deepEqual(rec.submit().intents[0].type, 'recommend-submit-empty');
  // Focus tap -> type -> submit carries the id + task 0x30.
  const focus = rec.tap(741, 224);
  assert.equal(focus.intents[0].type, 'recommend-focus');
  assert.deepEqual(rec.type('TOKEN9'), { text: 'TOKEN9', empty: false });
  const sub = rec.tap(1052, 224);
  assert.equal(sub.intents[0].type, 'recommend-submit');
  assert.equal(sub.intents[0].id, 'TOKEN9');
  assert.equal(sub.intents[0].task, 0x30);
  // The 1px input/submit seam (design x=990) resolves to submit (z).
  assert.equal(rec.tap(990, 224).intents[0].type, 'recommend-submit');
  // Copy / close / help twins.
  assert.equal(rec.tap(1052, 374).intents[0].type, 'recommend-copy');
  assert.equal(rec.tap(178, 131).intents[0].type, 'recommend-close');
  assert.equal(rec.tap(1093, 130).intents[0].type, 'recommend-help');
  // SNS twins refuse by name with the address.
  const sns = rec.tap(545, 541);
  assert.equal(sns.intents[0].type, 'recommend-refused');
  assert.equal(sns.intents[0].name, 'recommend-sns-link0');
  assert.match(sns.intents[0].cite, /@0x1cfd85/);
  assert.equal(rec.tap(689, 541).intents[0].name, 'recommend-sns-link1');
  assert.equal(rec.tap(832, 541).intents[0].name, 'recommend-sns-link2');
  // The dim BG eats silently (no intent).
  assert.equal(rec.tap(10, 10).hit, null);
  assert.ok(mountRoP6Recommend(new Uint8Array(8), INFO).refusal.startsWith('rop6-coupon-bad-blob'));
});

test('rop6 coupon: net legs for tasks 19/20/48 + hub invite opens recommend', () => {
  assert.deepEqual({ ...ROP6_NET_TABLE[19] }, { task: 19, path: 'episode/status', post: false });
  assert.deepEqual({ ...ROP6_NET_TABLE[20] }, { task: 20, path: 'episode/applyDiscountCoupon', post: true });
  assert.deepEqual({ ...ROP6_NET_TABLE[48] }, { task: 48, path: 'referral/submit', post: true });
  assert.equal(roP6NetParams(20, { args: { i: 3 } }), 'i=3');
  assert.equal(roP6NetParams(48, {}), '');
  // InviteBtn @0x190229 opens form 37 (visible with inviteCount>0).
  const hub = mountRoP6MainMenuHub(F25, INFO, { server: { invite: 1 } });
  assert.deepEqual(hub.intentsFor('invite'), [{
    type: 'mainmenu-open',
    screen: 'recommend',
    arm: 0,
    cite: 'm_sgInviteBtn @0x190229 -> RecommendMenu::Create @0x1725e8 direct (form 37: r1=0x25 @0x172604)',
  }]);
  const hidden = mountRoP6MainMenuHub(F25, INFO, {});
  assert.deepEqual(hidden.intentsFor('invite'), [], 'inviteCount 0 hides the twin (CI gate, unchanged)');
});

test('rop6 coupon: status + clear-all through the real surface (J1 shape)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const T = b.tables;
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: T });
  const login = net.runLoginChain();
  assert.equal(login.ok, true);
  const totals = () => {
    const m = roP6EpisodeRowsModel({
      records: T.sheets.SET_15.rows, count: T.sheets.SET_15.count,
      textAt: (o) => getRoP6Text(T, o),
      epiStateOf: (i) => gs.getEpiState(i), continueOf: () => false,
      goalRecords: T.sheets.SET_16.rows, goalCount: T.sheets.SET_16.count,
      clearStateOf: (j) => gs.getClearGoalState(j),
    });
    let listed = 0;
    for (const r of m.rows) listed += (r.listedMissions || []).length;
    return { tabs: m.tabs.length, listed };
  };
  assert.deepEqual(totals(), { tabs: 0, listed: 0 }, 'fresh menu is empty (J1)');
  // Task 48 answers 4106 (rStatic @0x225690) -> popup + tail, no throw; the
  // submit leg still opens the coupon URL through the gate afterwards.
  const sub = net.referralSubmit();
  assert.equal(sub.result, 4106);
  assert.equal(sub.popup.task, 48);
  // The console opens through the gate on the guest-built URL alone (gate 3).
  const screen = mountRoP6ConsoleScreen({ hooks: net.consoleHooks() });
  const built = roP6CouponVerifyUrl(0, 'TOKEN9');
  assert.deepEqual(screen.show({ token: '', url: built, ready: true }), { opened: true, armed: true });
  assert.deepEqual(screen.show({ token: 'coupon', ready: true }).already, true, 'a showing dialog never re-shows (@0403c0-ec)');
  // status shows the real state (p1 = live server words; p2 = ST_FB: the
  // loop lane feeds no snapshot), clears the input, stays open, gray.
  screen.type('status');
  const st = screen.submit();
  assert.equal(st.head, 'STATUS');
  assert.ok(st.body.includes('/6'), 'p1 done6/6 slot present');
  assert.ok(st.body.endsWith(ROP6_CONSOLE_STRINGS.ST_FB) || st.body.includes(ROP6_CONSOLE_STRINGS.ST_FB), 'p2 null -> ST_FB fallback');
  assert.equal(st.cleared, true);
  assert.equal(st.dismissed, false);
  assert.deepEqual(st.output.color, ROP6_CONSOLE_GRAY);
  assert.equal(screen.view.showing, true);
  // An error head renders red and stays open.
  screen.type('clear 99');
  const bad = screen.submit();
  assert.equal(bad.head, 'ERROR');
  assert.deepEqual(bad.output.color, ROP6_CONSOLE_RED);
  assert.equal(screen.view.showing, true);
  // clear all runs the applier through the hooks -> RESTART + dismiss, and
  // the episode menu lists every story (J1: tabs 6 / listed 94).
  screen.type('clear all');
  const done = screen.submit();
  assert.equal(done.head, 'RESTART');
  assert.equal(done.dismissed, true);
  assert.equal(screen.view.showing, false);
  assert.deepEqual(totals(), { tabs: 6, listed: 94 }, 'clear all opens every story (J1 reproduced)');
  // A dismissed dialog refuses submit; a fresh show + non-terminal dismiss
  // re-arms (cancel @0x1e1314).
  assert.equal(screen.submit().refusal, 'rop6-consolescreen-not-showing');
  const screen2 = mountRoP6ConsoleScreen({ hooks: net.consoleHooks() });
  screen2.show({ token: 'coupon', ready: true });
  screen2.type('help');
  const help = screen2.submit();
  assert.equal(help.head, 'NONE');
  assert.deepEqual(help.output.color, ROP6_CONSOLE_GRAY);
  assert.deepEqual(screen2.dismiss(), { dismissed: true, reArmed: true });
  // Paint ops carry the dex dialog chrome.
  const ops = screen2.ops();
  assert.equal(ops.title, ROP6_CONSOLE_STRINGS.DEX_TITLE);
  assert.equal(ops.hint, ROP6_CONSOLE_STRINGS.HELP);
  assert.equal(ops.ok, ROP6_CONSOLE_STRINGS.DEX_OK);
  assert.equal(ops.cancel, ROP6_CONSOLE_STRINGS.DEX_CANCEL);
});
