/** RoP6 console proof: the bridge debug console's 12 commands, gates, latch,
 * status shape and dialog dispatch.
 *
 * [p6-EB]. Owns ONLY this file. The strings live in src/game/rop6/console.js
 * as fromCharCode tables transcribed from the .so/dex bytes (see the header
 * there for every address); this suite pins every row's UTF-8 byte length +
 * first/last codepoint (values from D:/p6-brief/tmp-EB/q9.py, which also
 * verified the module's full bytes against the .so/dex -- ALL 50 ROWS
 * BYTE-EXACT), then proves the gates, the latch, the parser, the status
 * assembly and the per-head host actions through the real factory.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_CONSOLE_HEADS,
  ROP6_CONSOLE_RED,
  ROP6_CONSOLE_GRAY,
  ROP6_CONSOLE_TOKEN,
  ROP6_CONSOLE_COMMAND_URL,
  ROP6_CONSOLE_ASPX,
  ROP6_CONSOLE_STRINGS,
  roP6ConsoleNormalize,
  roP6ConsoleParseClearNumber,
  roP6ConsoleStatusPart1,
  roP6ConsoleStatusPart2,
  createRoP6Console,
} from '../src/game/rop6/console.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FFFD = String.fromCharCode(0xfffd);
const utf8len = (s) => Buffer.from(s, 'utf8').length;
const firstLast = (s) => [s.charCodeAt(0), s.charCodeAt(s.length - 1)];

// Every string row: [key, utf8 bytes, first codepoint, last codepoint].
// Lengths are the native memcpy/NUL spans (@0x22082c 0x1e9, @0x220a08 0x3c,
// @0x2207d0 0x39, @0x1e0bd0 0x68, @0x1e0cc4 0x28, @0x1e1100 0x42, ...).
const ROW_PINS = [
  ['HELP', 489, 0xc0ac, 0xae30],
  ['BODY_EXPORT_SAVE', 60, 0xc138, 0x002e],
  ['BODY_EXPORT_LOG', 57, 0xc624, 0x002e],
  ['BODY_EXPORT_REPORT', 77, 0xc138, 0x002e],
  ['BODY_IMPORT_SAVE', 50, 0xbd88, 0x002e],
  ['BODY_UNDO_IMPORT', 36, 0xc774, 0x002e],
  ['BODY_CLEAR_ALL', 93, 0xbaa8, 0x002e],
  ['CLEARN_SUFFIX', 117, 0xbd80, 0x002e],
  ['BODY_CLEAR_BAD', 70, 0xbd80, 0x0033],
  ['BODY_RESET', 47, 0xbaa8, 0x002e],
  ['BODY_UNKNOWN', 109, 0xc785, 0x002e],
  ['FAIL_NOT_READY', 104, 0xac8c, 0x002e],
  ['FAIL_UNREAD', 40, 0xc9c4, 0x002e],
  ['FAIL_COMMIT', 66, 0xbcc0, 0x002e],
  ['FAIL_EXC_PREFIX', 55, 0xc9c4, 0x0020],
  ['EXC_CHALLENGE', 47, 0x0043, 0x0065],
  ['EXC_DIMENSIONS', 33, 0x0047, 0x0065],
  ['BLOB_NORUNTIME', 53, 0x0045, 0x002e],
  ['BLOB_UNLATCHED', 62, 0x0045, 0x002e],
  ['ST_FB', 64, 0x000a, 0x002e],
  ['ST_P1_A', 24, 0xc774, 0x0020],
  ['ST_P1_B', 2, 0x002f, 0x0036],
  ['ST_P1_C', 69, 0x0020, 0x0020],
  ['ST_P1_D', 3, 0xbc88, 0xbc88],
  ['ST_P1_E', 22, 0x0020, 0x0020],
  ['ST_P1_F', 19, 0x000a, 0x0020],
  ['ST_NONE', 6, 0xc5c6, 0xc74c],
  ['ST_Q1', 23, 0x000a, 0x0020],
  ['ST_Q2', 13, 0x002f, 0x0020],
  ['ST_Q3', 21, 0x002f, 0x0020],
  ['ST_Q4', 1, 0x002f, 0x002f],
  ['ST_Q5', 19, 0x000a, 0x0020],
  ['ST_Q6', 15, 0x002f, 0x0020],
  ['ST_Q7', 15, 0x002f, 0x0020],
  ['ST_Q8', 13, 0x002f, 0x0020],
  ['ST_Q9', 15, 0x002f, 0x0020],
  ['ST_Q10', 17, 0x002f, 0x0020],
  ['ST_Q11', 18, 0x002f, 0x0020],
  ['ST_Q12', 24, 0x002f, 0x0020],
  ['ST_Q13', 1, 0x0025, 0x0025],
  ['DEX_RESET_SUFFIX', 59, 0x000a, 0x002e],
  ['DEX_RESTART_SUFFIX', 55, 0x000a, 0x002e],
  ['DEX_NULL_BODY', 39, 0xacb0, 0x002e],
  ['DEX_TITLE', 16, 0xba85, 0xb825],
  ['DEX_RESET_OK', 16, 0xbaa8, 0xae30],
  ['DEX_MNT_YES', 40, 0xc774, 0xb2a5],
  ['DEX_MNT_NO', 40, 0xc774, 0xc74c],
  ['DEX_RESET_TITLE', 19, 0xcc98, 0xc791],
  ['DEX_CANCEL', 6, 0xcde8, 0xc18c],
  ['DEX_OK', 6, 0xd655, 0xc778],
];

test('rop6-console: all 50 string rows pinned by bytes + edge codepoints', () => {
  assert.equal(Object.keys(ROP6_CONSOLE_STRINGS).length, ROW_PINS.length);
  for (const [key, len, first, last] of ROW_PINS) {
    const s = ROP6_CONSOLE_STRINGS[key];
    assert.equal(typeof s, 'string', key);
    assert.equal(utf8len(s), len, `${key} utf8 bytes`);
    assert.deepEqual(firstLast(s), [first, last], `${key} edge codepoints`);
    assert.equal(s.indexOf(FFFD), -1, `${key} no U+FFFD`);
    assert.equal(s.indexOf('\x00'), -1, `${key} no NUL`);
  }
});

test('rop6-console: heads, colors and gate literals', () => {
  assert.deepEqual(ROP6_CONSOLE_HEADS, {
    NONE: 'NONE',
    ERROR: 'ERROR',
    STATUS: 'STATUS',
    EXPORT_SAVE: 'EXPORT_SAVE',
    EXPORT_LOG: 'EXPORT_LOG',
    EXPORT_REPORT: 'EXPORT_REPORT',
    IMPORT_SAVE: 'IMPORT_SAVE',
    UNDO_IMPORT: 'UNDO_IMPORT',
    RESTART: 'RESTART',
    RESET: 'RESET',
  });
  assert.equal(ROP6_CONSOLE_RED, 0xffff0000);
  assert.equal(ROP6_CONSOLE_GRAY, 0xff444444);
  assert.equal(ROP6_CONSOLE_TOKEN, 'coupon');
  assert.equal(ROP6_CONSOLE_TOKEN.length, 6);
  assert.equal(ROP6_CONSOLE_COMMAND_URL, 'moderncity://command');
  assert.equal(ROP6_CONSOLE_COMMAND_URL.length, 20);
  assert.equal(ROP6_CONSOLE_ASPX, 'VerifyCouponA.aspx');
  assert.equal(ROP6_CONSOLE_ASPX.length, 18);
});

test('rop6-console: module file is clean ASCII (no NUL, no FFFD, LF)', () => {
  const raw = fs.readFileSync(path.join(HERE, '..', 'src', 'game', 'rop6', 'console.js'));
  assert.equal(raw.indexOf(0), -1, 'no NUL bytes');
  assert.ok(raw.every((b) => b < 0x80), 'ascii only');
  const text = raw.toString('utf8');
  assert.equal(text.indexOf(FFFD), -1, 'no U+FFFD');
  assert.equal(text.indexOf('\r'), -1, 'LF only');
});

test('rop6-console: normalization (lowercase + whitespace collapse)', () => {
  assert.equal(roP6ConsoleNormalize('STATUS'), 'status');
  assert.equal(roP6ConsoleNormalize('  Export   SAVE\t'), 'export save');
  assert.equal(roP6ConsoleNormalize('\t\r\n  HELP\n\n'), 'help');
  assert.equal(roP6ConsoleNormalize(''), '');
  assert.equal(roP6ConsoleNormalize('   '), '');
  // \v \f are NOT whitespace (@0x220454 mask 0x100002600): pass through.
  assert.equal(roP6ConsoleNormalize('a\vb\fc'), 'a\vb\fc');
  // Non-ASCII passes through untouched (UTF-8 bytes >= 0x80).
  const kor = ROP6_CONSOLE_STRINGS.ST_NONE;
  assert.equal(roP6ConsoleNormalize(`  ${kor} `), kor);
  // Digits and punctuation survive; case folds only A-Z.
  assert.equal(roP6ConsoleNormalize('Clear 3!'), 'clear 3!');
});

test('rop6-console: clear-number parse (strict int32, full consumption)', () => {
  assert.equal(roP6ConsoleParseClearNumber('1'), 1);
  assert.equal(roP6ConsoleParseClearNumber('6'), 6);
  assert.equal(roP6ConsoleParseClearNumber('01'), 1);
  assert.equal(roP6ConsoleParseClearNumber('00000000000000001'), 1);
  assert.equal(roP6ConsoleParseClearNumber('0'), 0);
  assert.equal(roP6ConsoleParseClearNumber('-1'), -1);
  assert.equal(roP6ConsoleParseClearNumber('-0'), 0);
  assert.equal(roP6ConsoleParseClearNumber('2147483647'), 2147483647);
  assert.equal(roP6ConsoleParseClearNumber(''), null);
  assert.equal(roP6ConsoleParseClearNumber('-'), null);
  assert.equal(roP6ConsoleParseClearNumber('+1'), null);
  assert.equal(roP6ConsoleParseClearNumber('3x'), null);
  assert.equal(roP6ConsoleParseClearNumber('1 2'), null);
  assert.equal(roP6ConsoleParseClearNumber(' 3'), null);
  assert.equal(roP6ConsoleParseClearNumber('2147483648'), null);
  assert.equal(roP6ConsoleParseClearNumber('99999999999999999999'), null);
  assert.equal(roP6ConsoleParseClearNumber('4294967297'), null);
});

function armedConsole(hooks = {}) {
  const con = createRoP6Console(hooks);
  assert.equal(con.armed, false);
  const opened = con.open({ token: 'coupon' });
  assert.equal(opened.opened, true);
  assert.equal(con.armed, true);
  return con;
}

test('rop6-console: the three open gates + latch + ready precondition', () => {
  const a = createRoP6Console();
  assert.deepEqual(a.open({ token: 'coupon' }), { opened: true, armed: true });
  // Latched: a second hit takes the normal path, no reopen (@0x1dc480).
  assert.deepEqual(a.open({ token: 'coupon' }), { opened: false, armed: true });

  const b = createRoP6Console();
  assert.deepEqual(
    b.open({ url: 'https://x/moderncity://command?y=1' }),
    { opened: true, armed: true },
  );
  const c = createRoP6Console();
  assert.deepEqual(
    c.open({ url: '/shop/VerifyCouponA.aspx?id=9' }),
    { opened: true, armed: true },
  );
  // Miss: nothing opens (@0x1dc490 normal path).
  const d = createRoP6Console();
  assert.deepEqual(d.open({ token: 'couponX', url: '/nothing' }), {
    opened: false,
    armed: false,
  });
  // Gates compare RAW bytes: case differs -> miss (no normalization).
  const e = createRoP6Console();
  assert.deepEqual(e.open({ token: 'COUPON' }), { opened: false, armed: false });
  const f = createRoP6Console();
  assert.deepEqual(
    f.open({ url: 'MODERNCITY://COMMAND' }),
    { opened: false, armed: false },
  );
  // Exchange flag byte clear (@0x1dc2f0): gates not evaluated.
  const g = createRoP6Console();
  assert.deepEqual(g.open({ token: 'coupon', ready: false }), {
    opened: false,
    armed: false,
  });
  // Missing fields behave as empty strings.
  const h = createRoP6Console();
  assert.deepEqual(h.open({}), { opened: false, armed: false });
  assert.deepEqual(h.open(), { opened: false, armed: false });
});

test('rop6-console: every command head + body + dismiss rule', () => {
  const S = ROP6_CONSOLE_STRINGS;
  const H = ROP6_CONSOLE_HEADS;
  const calls = [];
  const status = {
    p1: { done6: 3, episode: 4, motion: 12, points: 1500 },
    p2: null,
  };
  const con = armedConsole({
    applyClear: (which) => {
      calls.push(which);
      return { ok: true };
    },
    getStatus: () => status,
    getMaintenanceStatus: () => S.DEX_MNT_YES,
  });
  // help + empty share the (1,0) NONE leg (@0x220808).
  for (const input of ['help', '', '  HELP  ']) {
    const r = con.submit(input);
    assert.equal(r.head, H.NONE, input);
    assert.equal(r.body, S.HELP, input);
    assert.equal(r.action.dismiss, false, input);
    assert.equal(r.action.type, 'inline', input);
    assert.equal(r.action.color, ROP6_CONSOLE_GRAY, input);
    assert.equal(con.armed, true, `${input} stays armed (sub 0 < 2)`);
  }
  // status (1,1): part1 + fallback part2 here; stays armed.
  {
    const r = con.submit('STATUS');
    assert.equal(r.head, H.STATUS);
    assert.equal(r.body, roP6ConsoleStatusPart1(status.p1) + S.ST_FB);
    assert.equal(r.action.type, 'status');
    assert.equal(r.action.dismiss, false);
    assert.equal(r.action.clearInput, true);
    assert.equal(r.action.maintenance, S.DEX_MNT_YES);
    assert.equal(con.armed, true);
  }
  // Transfers: terminal, re-arming.
  const transfers = [
    ['export save', H.EXPORT_SAVE, S.BODY_EXPORT_SAVE, 'save'],
    ['export log', H.EXPORT_LOG, S.BODY_EXPORT_LOG, 'log'],
    ['export report', H.EXPORT_REPORT, S.BODY_EXPORT_REPORT, 'report'],
    ['import save', H.IMPORT_SAVE, S.BODY_IMPORT_SAVE, null],
    ['undo import', H.UNDO_IMPORT, S.BODY_UNDO_IMPORT, null],
  ];
  for (const [input, head, body, kind] of transfers) {
    const r = con.submit(input);
    assert.equal(r.head, head, input);
    assert.equal(r.body, body, input);
    assert.equal(r.action.dismiss, true, input);
    if (kind !== null) assert.equal(r.action.kind, kind, input);
    assert.equal(con.armed, false, `${input} re-arms (sub>=2)`);
    con.open({ token: 'coupon' });
  }
  // Unknown -> ERROR + help pointer; stays armed (kind 0 skips re-arm).
  {
    const r = con.submit('frobnicate');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BODY_UNKNOWN);
    assert.equal(r.action.color, ROP6_CONSOLE_RED);
    assert.equal(con.armed, true);
  }
  // 'clear' alone (len 5 < prefix 6 @0x20a170) is unknown, not clear-bad.
  {
    const r = con.submit('clear');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BODY_UNKNOWN);
  }
  // reset (1,9): confirm action, terminal.
  {
    const r = con.submit('reset');
    assert.equal(r.head, H.RESET);
    assert.equal(r.body, S.BODY_RESET);
    assert.equal(r.action.type, 'confirm-reset');
    assert.equal(r.action.title, S.DEX_RESET_TITLE);
    assert.equal(r.action.message, S.BODY_RESET + S.DEX_RESET_SUFFIX);
    assert.equal(r.action.ok, S.DEX_RESET_OK);
    assert.equal(r.action.cancel, S.DEX_CANCEL);
    assert.equal(con.armed, false);
    con.open({ token: 'coupon' });
  }
  // clear all -> applyClear('all') -> RESTART; clear n -> applyClear(n).
  {
    const r = con.submit('clear all');
    assert.equal(r.head, H.RESTART);
    assert.equal(r.body, S.BODY_CLEAR_ALL);
    assert.equal(r.action.type, 'restart');
    assert.equal(r.action.cancelable, false);
    assert.equal(r.action.message, S.BODY_CLEAR_ALL + S.DEX_RESTART_SUFFIX);
    assert.equal(r.action.ok, S.DEX_OK);
    assert.equal(con.armed, false);
    con.open({ token: 'coupon' });
  }
  {
    const r = con.submit('  CLEAR   3 ');
    assert.equal(r.head, H.RESTART);
    assert.equal(r.body, '3' + S.CLEARN_SUFFIX);
    assert.equal(con.armed, false);
    con.open({ token: 'coupon' });
  }
  assert.deepEqual(calls, ['all', 3]);
  // 'clear ' with a trailing space normalizes to 'clear' (len 5 < prefix 6
  // @0x20a170), so it is unknown -- the empty rest is unreachable after the
  // trim. Proved here, not assumed.
  {
    const r = con.submit('clear ');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BODY_UNKNOWN);
  }
  // Bad numbers -> the 1..6 ERROR body, no hook call, stays armed.
  for (const input of ['clear 0', 'clear 7', 'clear -1', 'clear x', 'clear 3x', 'clear +1']) {
    const before = calls.length;
    const r = con.submit(input);
    assert.equal(r.head, H.ERROR, input);
    assert.equal(r.body, S.BODY_CLEAR_BAD, input);
    assert.equal(calls.length, before, `${input} never reaches the applier`);
    assert.equal(con.armed, true, `${input} stays armed`);
  }
});

test('rop6-console: clear failures keep ERROR + armed, map the four bodies', () => {
  const S = ROP6_CONSOLE_STRINGS;
  const H = ROP6_CONSOLE_HEADS;
  const cases = [
    [{ ok: false, reason: 'not-ready' }, S.FAIL_NOT_READY],
    [{ ok: false, reason: 'unread' }, S.FAIL_UNREAD],
    [{ ok: false, reason: 'commit' }, S.FAIL_COMMIT],
    [
      { ok: false, reason: 'exception', message: S.EXC_CHALLENGE },
      S.FAIL_EXC_PREFIX + S.EXC_CHALLENGE,
    ],
    [
      { ok: false, reason: 'exception', message: S.EXC_DIMENSIONS },
      S.FAIL_EXC_PREFIX + S.EXC_DIMENSIONS,
    ],
  ];
  for (const [result, body] of cases) {
    const seen = [];
    const con = armedConsole({
      applyClear: (which) => {
        seen.push(which);
        return result;
      },
    });
    const r = con.submit('clear 2');
    assert.equal(r.head, H.ERROR, result.reason);
    assert.equal(r.body, body, result.reason);
    assert.equal(r.action.dismiss, false, result.reason);
    assert.deepEqual(seen, [2]);
    assert.equal(con.armed, true, `${result.reason} skips the re-arm`);
  }
});

test('rop6-console: status part shapes, none-legs, fallback and percent', () => {
  const S = ROP6_CONSOLE_STRINGS;
  // Part 1 legs: ep+1 + "bern"-suffix vs ST_NONE (tbnz bit31 @0x22271c).
  const full = roP6ConsoleStatusPart1({ done6: 6, episode: 0, motion: 0, points: 0 });
  assert.ok(full.startsWith(S.ST_P1_A + '6' + S.ST_P1_B + S.ST_P1_C));
  assert.ok(full.includes('1' + S.ST_P1_D), 'episode 0 shows 1+lessly');
  assert.ok(full.endsWith(S.ST_P1_F + '0'));
  const nones = roP6ConsoleStatusPart1({ done6: 0, episode: -1, motion: -5, points: -7 });
  assert.ok(nones.includes(S.ST_NONE + S.ST_P1_E + S.ST_NONE));
  assert.ok(nones.endsWith(S.ST_P1_F + '-7'), 'points is to_string(int)');
  // Part 2: null -> the 64-B fallback (tbz @0x1df1ac).
  assert.equal(roP6ConsoleStatusPart2(null), S.ST_FB);
  assert.equal(roP6ConsoleStatusPart2(undefined), S.ST_FB);
  // Part 2: full shape with all slots + pct = (24+25+26+20)*100//760.
  const p2 = {
    x0: 6, x21: 18, x22: 5, v1len: 18, x23: 200, x20: 500,
    x24: 100, x25: 25, x26: 20, x27: 42,
  };
  const body = roP6ConsoleStatusPart2(p2);
  const expect = S.ST_Q1 + '6' + S.ST_Q2 + '18' + S.ST_Q3 + '5' + S.ST_Q4 +
    '18' + S.ST_Q5 + '200' + S.ST_Q6 + '500' + S.ST_Q7 + '145' + S.ST_Q8 +
    '100' + S.ST_Q9 + '25' + S.ST_Q10 + '20' + S.ST_Q11 + '42' + S.ST_Q12 +
    '84' + S.ST_Q13;
  assert.equal(body, expect);
  // pct edges: 0 and the full house (163+597)*100//760 = 100.
  const zero = roP6ConsoleStatusPart2({
    x0: 0, x21: 0, x22: 0, v1len: 0, x23: 0, x20: 0,
    x24: 0, x25: 0, x26: 0, x27: 0,
  });
  assert.ok(zero.endsWith(S.ST_Q12 + '0' + S.ST_Q13));
  const max = roP6ConsoleStatusPart2({
    x0: 6, x21: 18, x22: 18, v1len: 18, x23: 222, x20: 597,
    x24: 103, x25: 30, x26: 30, x27: 99,
  });
  assert.ok(max.endsWith(S.ST_Q12 + '100' + S.ST_Q13));
});

test('rop6-console: submit gates, cancel, and the hook-throw null path', () => {
  const S = ROP6_CONSOLE_STRINGS;
  const H = ROP6_CONSOLE_HEADS;
  // Unlatched submit -> the @0x128083 blob (normal ret @0x1deb9c).
  {
    const con = createRoP6Console();
    const r = con.submit('help');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BLOB_UNLATCHED.slice('ERROR\n'.length));
    assert.equal(r.action.color, ROP6_CONSOLE_RED);
    assert.equal(con.armed, false);
  }
  // Disabled console ([state+0x4860]!=1 @0x1deb2c) -> same blob.
  {
    const con = createRoP6Console({ isConsoleEnabled: () => false });
    con.open({ token: 'coupon' });
    assert.equal(con.armed, true);
    const r = con.submit('help');
    assert.equal(r.body, S.BLOB_UNLATCHED.slice('ERROR\n'.length));
  }
  // No runtime (JNI cbz @0x25a5bc) -> the @0x128634 blob.
  {
    const con = createRoP6Console({ isRuntimeReady: () => false });
    const r = con.submit('help');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.BLOB_NORUNTIME.slice('ERROR\n'.length));
  }
  // A throwing hook maps onto the JNI catch-all: red DEX_NULL_BODY (@03fff4
  // null leg), no re-arm, latch untouched.
  {
    const con = armedConsole({
      getStatus: () => {
        throw new Error('boom');
      },
    });
    const r = con.submit('status');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.DEX_NULL_BODY);
    assert.equal(r.action.color, ROP6_CONSOLE_RED);
    assert.equal(con.armed, true);
  }
  // Missing applyClear on a clear command -> same null path (not a crash).
  {
    const con = armedConsole();
    const r = con.submit('clear 1');
    assert.equal(r.head, H.ERROR);
    assert.equal(r.body, S.DEX_NULL_BODY);
    assert.equal(con.armed, true);
  }
  // cancel() re-arms like a terminal command (@0x1e1314); unarmed cancel
  // is a no-op. cancel() is what Java calls on a non-terminal dismiss
  // (@040362-36a).
  {
    const con = armedConsole();
    assert.deepEqual(con.cancel(), { reArmed: true, armed: false });
    assert.equal(con.armed, false);
    assert.deepEqual(con.cancel(), { reArmed: false, armed: false });
    // Re-armed: the coupon flow opens it again.
    assert.deepEqual(con.open({ token: 'coupon' }), { opened: true, armed: true });
  }
  // submit() rejects non-strings loudly (programmer error, no native path).
  {
    const con = armedConsole();
    assert.throws(() => con.submit(null), TypeError);
    assert.throws(() => con.submit(42), TypeError);
  }
  // STATUS without a maintenance hook: body alone (non-MainActivity shape
  // @040074), input still cleared.
  {
    const status = { p1: { done6: 1, episode: 1, motion: 1, points: 1 }, p2: null };
    const con = armedConsole({ getStatus: () => status });
    const r = con.submit('status');
    assert.equal(r.action.maintenance, null);
    assert.equal(r.action.clearInput, true);
    assert.equal(r.body, roP6ConsoleStatusPart1(status.p1) + S.ST_FB);
  }
});
