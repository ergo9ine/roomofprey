/** RoP6 (grey-city 2) bridge debug console: the shipped unreachable-content
 * gateway, byte-exact. The bridge app opens this console by itself the first
 * time the guest touches the coupon flow, and its `clear all` / `clear n`
 * commands unlock every story + collection element or jump to part-completion
 * 1-6. That is the shipped design, not a harness win.
 *
 * [p6-EB]. Owned file. Re-derived from the bridge bytes (NOT from the DC/AV20
 * records, though both were used as a map and every address below was re-read):
 *   so  = D:/p6-brief/bridge/libmoderncity2_bridge.so (AArch64, vaddr == file
 *         offset in .text/.rodata; disassembled with capstone ARM64)
 *   dex = D:/p6-brief/bridge/classes.dex (DEX 038; cited by dexdump -d -l plain
 *         code offsets, string@XXXX = dex string-table indices)
 * Scratch probes: D:/p6-brief/tmp-EB/ (eb.py disassembler, q*.py dex probes).
 * This file is ASCII-only by design: every non-ASCII codepoint lives in the
 * fromCharCode table below, transcribed from the bytes cited per row.
 *
 * NATIVE PATH (all .so vaddrs):
 *   gates     : fn @0x1db410, called from frame() @0x25a090 every frame. Three
 *               string gates over the exchange struct filled by @0x21f050
 *               (@0x1dc2ec), evaluated only when the exchange flag byte
 *               [sp,#0x1b8]==1 (@0x1dc2f0-2f8):
 *               1. len==6 (@0x1dc310) + "coup"/"on" immediates (@0x1dc32c-44)
 *               2. len>=20 (@0x1dc36c) + sliding memchr 'm' (@0x43f040) for
 *                  "moderncity://command" from x24/x25/w26 immediates
 *                  (@0x1dc378-3a0), compared @0x1dc3b8-3cc
 *               3. len>=18 (@0x1dc400) + sliding memchr 'V' for
 *                  "VerifyCouponA.aspx" from immediates (@0x1dc408-42c),
 *                  compared @0x1dc440-50
 *               Any hit -> latch check @0x1dc480 ([state+0x490c] bit0):
 *               set -> normal path (stores [state+0x4900]/[state+0x4904]
 *               @0x1dc490-4a8); clear (tbz @0x1dc48c, sole branch into
 *               @0x1dc928) -> stores [state+0x4908], sets [state+0x490c]=1,
 *               sole BL @0x1dc938 -> show helper @0x256524.
 *   submit JNI : commandConsoleSubmitted @0x25a580. Runtime null
 *               ([0x467fb8], @0x25a5bc) or [0x4680e0] bit0 clear (@0x25a5c8)
 *               -> returns the no-runtime blob @0x128634 ("ERROR\n"+47 B).
 *               Else jstring->UTF8 (@0x259538) -> dispatch @0x1deafc
 *               (@0x25a600, its sole BL) -> NewStringUTF. Catch-all @0x25a714
 *               (cmp w21,#1; log @0x259a54) returns NULL on any C++ exception.
 *   dispatch   : @0x1deafc (sole BL @0x25a600). Entry guard @0x1deb2c-3c:
 *               [state+0x4860]!=1 or latch bit0 clear -> RETURNS the
 *               unlatched blob @0x128083 ("ERROR\n"+56 B) via a normal ret
 *               (@0x1deb9c-1debfc; no __cxa_throw on the path -- DC's
 *               "THROWS" wording is wrong, AV20's "returns" is right).
 *               Else parser @0x22038c (@0x1deb58, sole BL).
 *   parser     : @0x22038c-0x220bfc (sole BL @0x1deb58). Normalisation
 *               @0x220428-0x22064c: byte loop; A-Z lowercased (sub/cmp/csel
 *               @0x220554-60); whitespace = mask 0x100002600 + ccmp ls
 *               @0x220454-64, i.e. {\t,\n,\r,space} -- \v \f are NOT
 *               whitespace and pass through; runs collapse to one 0x20
 *               (@0x220548) emitted only when content precedes (leading runs
 *               dropped via w8==0 @0x22046c; trailing runs never emitted).
 *               Length routing @0x220668-6ec: 0->help @0x220808; 4->"help"
 *               immediates @0x2207e4 (0x706c6568); 6->"status" @0x220684
 *               ("stat" 0x74617473 + "us" 0x7375); 10->"export log" @0x22075c;
 *               11->"export save" @0x220848; 13->"export report" @0x2206e8;
 *               everything else -> the string-equals chain @0x22088c
 *               (@0x1de2ac: strlen-then-memcmp): "import save" @0x11dfda ->
 *               (1,6); "undo import" @0x11dfe6 -> (1,7); "clear all"
 *               @0x123a55 -> (1,2) n=6 flag=1 (@0x220910-38; (1,2), NOT
 *               (2,2) -- AV20 correction 1, re-verified); "clear " prefix
 *               @0x12838d via len>=6 + memcmp6 @0x20a170 -> int parse
 *               @0x1e5fbc (optional '-', zero-skip, 1-10 digits, strict int32
 *               @0x1e61f0-208, full consumption cmp x20,x0 @0x220ad8) + range
 *               1..6 (sub/cmn/b.ls @0x220ae4-ec; valid=1..6 re-proved from
 *               flags) -> (1,2) n flag=0, body to_string(n)+@0x129932;
 *               "reset" @0x125bec -> (1,9); "clear "+bad -> (0,0)+@0x130b64;
 *               else (0,0)+@0x12d280. Every command literal has exactly ONE
 *               ADRP xref in the whole .text, all inside the parser (probe
 *               q7) -- the vocabulary is closed by construction.
 *   heads      : @0x1dec84-0x1dee98. Default "NONE" (0x454e4f4e @0x1dec84);
 *               kind bit0 clear -> "ERROR" (0x4f525245+'R' @0x1dece4);
 *               sub 1 -> "STATUS" (@0x1dedac), 3 -> "EXPORT_SAVE" (@0x123780),
 *               4 -> "EXPORT_LOG" (@0x1277a9), 5 -> "EXPORT_REPORT"
 *               (@0x11f296), 6 -> "IMPORT_SAVE" (@0x12da7c), 7 ->
 *               "UNDO_IMPORT" (@0x12e5bb), 8 -> "RESTART" (@0x1dee2c),
 *               9 -> "RESET" (@0x1ded84). All 9 spellings independently
 *               confirmed in the dex string table (string@0e74/184e/1a14/
 *               190f/1910/0e7f/0e7d/0e7e/0fb1/1b67).
 *   (kind,sub) : parser writes kind=strb [x23], sub=str [x23,#4], n=[x23,
 *               #0x20], flag=strb [x23,#0x24]. (1,1) appends the @0x1df170
 *               output (@0x1deb7c, sole BL). (1,2) runs the applier
 *               @0x1e0904 (@0x1dec24, sole BL): success -> forced sub=8
 *               (RESTART); failure zeroes kind/sub (@0x1dec58-5c) -> ERROR
 *               head (AV20 correction 2). Response = head + 0x0a + body
 *               (@0x1dee9c-1deee0).
 *   re-arm     : for kind-set sub>=2 (native tests sub ONLY via b.lo
 *               @0x1dee58-5c; kind-clear bypasses straight to @0x1dee9c, so
 *               the module's kind check is structural, not behavioural --
 *               AV25 C3): copy word [0x4908]->[0x4900] + byte [0x490c]->
 *               [0x4904] (@0x1dee74-80), then clear [0x490c] ONLY if ==1
 *               (@0x1dee84-98; AV20 correction 4).
 *   cancel JNI : commandConsoleCancelled @0x25a764 -> @0x1e1314 (@0x25a7a0,
 *               sole BL): if [0x490c]==1, same word+byte copy (@0x1e1328-44)
 *               and conditional clear (@0x1e1348-5c). So dismissing without
 *               a terminal command re-arms exactly like a terminal command.
 *
 * STATUS BODY (two parts, concatenated by @0x1d372c; fragments in
 * ROP6_CONSOLE_STRINGS with .so offsets; labels insert BEFORE the number
 * via basic_string::insert(0) @0x43f050 -- PLT-resolved via GOT):
 *   part 1 (@0x222614, sole BL @0x2206c8; x0 = state+0x878):
 *     ST_P1_A + str(c6) + ST_P1_B + ST_P1_C +
 *     (ep>=0 ? str(ep+1)+ST_P1_D : ST_NONE) + ST_P1_E +
 *     (mo>=0 ? str(mo) : ST_NONE) + ST_P1_F + str(pts)
 *     c6 = nonzero-count of 6 u32 @+0x294..0x2a8 (@0x222640-88, SIMD);
 *     ep = s32@+0x24 (tbnz bit31 @0x22271c -> ST_NONE immediates
 *     EC9786EC9D8C @0x222758-74); mo = s32@+0x2c (@0x2227c8); pts =
 *     s32@+0x40 via to_string(int) (@0x222844-4c).
 *   part 2 (@0x1df170, sole BL @0x1deb7c): counts over the snapshot struct
 *     built by @0x1e62e0 (@0x1df1a4). Short-vector fallback: 64-B ST_FB
 *     (@0x12dabc @0x1df1e4, tbz [sp,#0x400] @0x1df1ac). Normal shape
 *     (values via to_string(unsigned long) @0x43f280 -- GOT-resolved):
 *       ST_Q1 <x0> ST_Q2 <x21> ST_Q3 <x22> "/" <v1len> ST_Q5 <x23> ST_Q6
 *       <x20> ST_Q7 <x24+x25+x26> ST_Q8 <x24> ST_Q9 <x25> ST_Q10 <x26>
 *       ST_Q11 <x27> ST_Q12 <pct> "%"
 *     x0  = ==3 over V0[0:6]      (V0 @ sp+0x408/0x410; x0 survives to
 *           to_string @0x1df95c -- no BL and no x0 write on @0x1df1b4-95c,
 *           mechanically scanned);
 *     x21 = ==3 over V0[6:]       (SIMD cmeq-3 @0x1df23c-2c8);
 *     x22 = NEITHER 0 NOR -1 over V1, v1len = |V1| (V1 @ sp+0x4a0/0x4a8;
 *           SIMD add(-1)+cmhi @0x1df35c-68 + sub/cmn/cinc-lo tail
 *           @0x1df3bc-8 -- same rule as x23/x20/x24/x25/x26, NOT ==3;
 *           AV25 C1, re-verified);
 *     x23/x20/x24/x25/x26 = count of entries that are NEITHER 0 NOR -1
 *           (scalar sub/cmn/cinc-lo @0x1df4ac + matching SIMD; V2..V6 @
 *           sp+0x4d0/0x4d8, 0x4e8/0x4f0, 0x500/0x508, 0x518/0x520,
 *           0x530/0x538);
 *     x27 = sum over stride-0x34 records of V7 of (w0>=w@0x28 ? u8@0x30
 *           : 0) (V7 @ sp+0x548/0x550; loop @0x1df8f0-958, tail @0x1df938-58);
 *     pct = (x24+x25+x26+x20)*100//760 (magic multiply @0x1dfd28-64;
 *           divisor 760 = 163+597 verified over 0..2000 in tmp-EB).
 *     The V0..V7 -> offline-server-state-field mapping is P6-EA's (they own
 *     offline-server.js and @0x1e62e0's layout); this module owns the shape.
 *
 * CLEAR APPLIER (@0x1e0904-0x1e1314, sole BL @0x1dec24; x0=state, w1=n,
 * w2b=flag, x3=out-string). Entry: [state+0x108]/[state+0x16c] + stride-0x30
 * table scans (@0x1e0938-0x1e0a68); any miss -> FAIL_NOT_READY (@0x1280f3,
 * 0x68 B) + return 0 (@0x1e0bd0-0x1e0be8). h = [sp,#0xd0] = the FIRST
 * @0x1daf48 result, NONZERO on the only write-reaching path (@0x1e0a54;
 * the zero paths @0x1e0950/@0x1e0adc/@0x1e0a28 all die at cbz w25
 * @0x1e0a8c; single store @0x1e0958; AV25 C2, re-verified); h2 =
 * [sp,#0xcc] = the second result (@0x1e0a88). Snapshot @0x1e62e0
 * (@0x1e0b24); null -> FAIL_UNREAD (@0x13011d, 0x28 B) + return 0
 * (@0x1e0cc4-dc). Dimension mismatch (@0x1e0b9c/ac) throws "Goal XLS/save
 * dimensions disagree" (@0x1e1174). Loop1 (@0x1e0bb8-0x1e0c1c): per
 * element i, v1<n (vec [sp,#0x178]) AND v1<=1 -> #1 (sel [state,#0x124],
 * len 4, [h,h+0x31378,i,2]); v2<=1 (vec [sp,#0x190]) -> #2 (same sel,
 * [h,h+0x31667,i,2]). Flag fork (@0x1e0ce0): flag ? x25=snapLen : x25=n;
 * loop i in [0,x25): #3 (sel [state,#0x110], len 4, [h,i,3,0]; the d64
 * is u64 @0x11abd8 = 3). Flag set only: per-vector loops #4 (sel
 * [state,#0x120], len 4, [h,h+0x3296a,i,1]; h via the [sp,#0xa8] pointer
 * @0x1e0d74/78), #5 (sel [state,#0x138], len 5, [h,i,1,0,1]; d64 =
 * u64 @0x11a2e0 = 1), #6/#7/#8 (sel [state,#0x140], len 6, [h,0/1/2,i,
 * UNSTAMPED,UNSTAMPED,1]; u64 1 also -> [x23,#0xc]) + the record loop
 * (#9 sel #0x150 [h,recIdx,rec@0x28], #10 sel #0x148 [h,recIdx,rec@0x2c],
 * #11 sel #0x160 [h,recIdx,0], #12 sel #0x158 [h,recIdx,2]; h via the
 * [sp,#0x78]/[sp,#0x80] pointers; a clear flag byte throws "Challenge
 * XLS row has no valid completion state" @0x1e112c; empty vector skips
 * @0x1e0f64; the trip bound is L*0x4EC4EC4EC4EC4EC5 mod 2^64
 * (@0x1e0f68-84/@0x1e104c-6c) -- unreachable for L>=1, EA decision).
 * Tail: #13 (sel [state,#0x170], len 2, [h2,3]); #14 (same sel, [h2,5])
 * iff the flag byte ([sp,#0xd4] via ptr @0x1e10a0-a8). x1 = obj+0x4820
 * on all 14. Commit @0x2221bc(state+0x878, n, flag) (@0x1e10e8, sole
 * BL); commit 0 -> FAIL_COMMIT (@0x11ff02, 0x42 B) + return 0
 * (@0x1e10f8-114); success -> return 1. Both throws are CAUGHT
 * in-applier (@0x1e1228 landing pad): body = FAIL_EXC_PREFIX (@0x12dafd,
 * 55 B) + ex.what() -> out-string, return 0 (@0x1e124c-1e12cc). All 14
 * writes go through @0x1d9980(x0=obj+0x1f0, x1=obj+off, w2=selector,
 * x3=payload, w4=len, w5=0); the selector -> state-field map is EA's.
 *
 * JAVA SIDE (dex class #15 CommandConsoleBridge):
 *   show() @040378: posts showInternal @0403b0 (guards: !finishing/
 *   !destroyed, dialog null-or-not-showing @0403c0-ec). Dialog: title
 *   string@0x3211, help TextView = R$string.console_help_hint (arsc, ids
 *   only) @04043a, gray 0xFF444444, selectable; EditText hint dex "help"
 *   @040482, inputType 0x00080001, IME 6 (SEND); terminalSubmission=false
 *   @0404b0; negative string@0x325b (null listener = auto-dismiss);
 *   positive string@0x3264 with null listener REWIRED on show to execute
 *   (lambda$showInternal$3 @0402f0: getButton(-1) -> setOnClickListener,
 *   so submit does NOT auto-dismiss) + IME-action listener; dismiss
 *   listener lambda$showInternal$4 @04034c: dialog=null; if
 *   !terminalSubmission -> commandConsoleCancelled() (@04036a); reset
 *   terminalSubmission=false.
 *   execute @03ffc8 (activity, edit, output): response =
 *   commandConsoleSubmitted(input) (@03ffe8). null (if-nez @03fff4, i.e.
 *   nonzero continues) -> output = string@0x3200 red 0xFFFF0000, stay open.
 *   Else split at first \n (indexOf @04000e): no newline -> head=ERROR,
 *   body=whole (@040018-22). ERROR/NONE -> inline output (ERROR red, else
 *   0xFF444444) @040204-1a, stay open. STATUS -> output = body (+ "\n" +
 *   maintenanceStatus() @04009e iff activity is MainActivity @040074),
 *   gray, input CLEARED (@0400c2-c6), stay open. Anything else:
 *   terminalSubmission=true, dismiss, then RESET -> confirmReset @03fee0
 *   (title 0x325a, message body+string@0x029b, negative 0x325b/null,
 *   positive 0x3212 -> lambda$confirmReset$6 @040244 ->
 *   resetApplicationDataSafely else clearApplicationUserData); RESTART ->
 *   non-cancelable dialog (setCancelable(false) @040140; message
 *   body+string@0x029d; positive 0x3264 -> lambda$execute$5 @040284 ->
 *   restartGameSafely else recreate); EXPORT_SAVE/LOG/REPORT ->
 *   saveTransfer().requestExport(SAVE/LOG/REPORT) @040180-d2 (null-safe:
 *   saveTransfer null -> nothing @04017a); IMPORT_SAVE -> requestImport();
 *   UNDO_IMPORT -> requestUndo(). Unknown heads: dismissed, nothing.
 *   maintenanceStatus (MainActivity @042fac): string@0x324d iff the undo
 *   file exists else string@0x324e (DC S2c; not re-derived here -- the
 *   port's save-transfer lane owns it).
 *
 * PORT CONTRACT: createRoP6Console(hooks) models the latch + words, the
 * parser, the head writer, the status format and the dialog dispatch. The
 * offline-server state (latch-external words' meaning, @0x1e62e0 vectors,
 * the 14 applier writes, commit @0x2221bc) is P6-EA's behind hooks.
 */

// Heads, exactly as the writer emits them (@0x1dec84-0x1dee98) and the dex
// string table spells them (string@0e74/184e/1a14/190f/1910/0e7f/0e7d/0e7e/
// 0fb1/1b67). Bodies are \u escapes transcribed from the .so/.dex bytes
// cited per row (D:/p6-brief/tmp-EB/strings.txt regenerates them; the test
// pins every row's byte length and codepoints).
export const ROP6_CONSOLE_HEADS = Object.freeze({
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

// Dialog text colors (execute @03fff0 red / @040046 gray).
export const ROP6_CONSOLE_RED = 0xffff0000;
export const ROP6_CONSOLE_GRAY = 0xff444444;

// Gate literals: the 6-byte token (@0x1dc310-44), the 20-byte URL and the
// 18-byte aspx name (immediates @0x1dc378-3a0 / @0x1dc408-42c). The served
// coupon URL is the same string by construction (offline JSON @0x12e99a,
// COUPON_URL field, 138 B verified).
export const ROP6_CONSOLE_TOKEN = 'coupon';
export const ROP6_CONSOLE_COMMAND_URL = 'moderncity://command';
export const ROP6_CONSOLE_ASPX = 'VerifyCouponA.aspx';

// Non-ASCII codepoints via fromCharCode (keeps this file ASCII-only).
const C = String.fromCharCode;

// Generated from the bridge bytes by D:/p6-brief/tmp-EB/q9.py -- content
// transcribed verbatim; every row's bytes are verified against the .so/dex
// by the [p6-EB] procedure (record EB-console.md) and pinned by length +
// first/last codepoint in tests/rop6-console.test.js.
export const ROP6_CONSOLE_STRINGS = Object.freeze({
  // Help blob @0x11f4f6, 489 B (memcpy len 0x1e9 @0x22082c).
  HELP: C(0xc0ac,0xc6a9,0xd560) + ' ' + C(0xc218) + ' ' + C(0xc788,0xb294) + ' ' + C(0xba85,0xb839,0xc5b4) + '\n' + 'status          ' + C(0xd604,0xc7ac) + ' ' + C(0xc9c4,0xd589) + ' ' + C(0xc0c1,0xd0dc) + ' ' + C(0xbcf4,0xae30) + '\n' + 'export save     ' + C(0xc138,0xc774,0xbe0c) + ' ' + C(0xd30c,0xc77c) + ' ' + C(0xb0b4,0xbcf4,0xb0b4,0xae30) + '\n' + 'export log      ' + C(0xc624,0xb958) + ' ' + C(0xae30,0xb85d) + ' ' + C(0xb0b4,0xbcf4,0xb0b4,0xae30) + '\n' + 'export report   ' + C(0xc138,0xc774,0xbe0c) + ' ' + C(0xd30c,0xc77c,0xacfc) + ' ' + C(0xc624,0xb958) + ' ' + C(0xae30,0xb85d) + ' ' + C(0xb0b4,0xbcf4,0xb0b4,0xae30) + '\n' + 'import save     ' + C(0xc138,0xc774,0xbe0c) + ' ' + C(0xd30c,0xc77c) + ' ' + C(0xbd88,0xb7ec,0xc624,0xae30) + '\n' + 'undo import     ' + C(0xc774,0xc804) + ' ' + C(0xc138,0xc774,0xbe0c,0xb85c) + ' ' + C(0xb418,0xb3cc,0xb9ac,0xae30) + '\n' + 'clear all       ' + C(0xbaa8,0xb4e0) + ' ' + C(0xc774,0xc57c,0xae30,0xc640) + ' ' + C(0xc218,0xc9d1) + ' ' + C(0xc694,0xc18c) + ' ' + C(0xc5f4,0xae30) + '\n' + 'clear n         n' + C(0xbd80,0xae4c,0xc9c0) + ' ' + C(0xc644,0xb8cc,0xb85c) + ' ' + C(0xbcc0,0xacbd) + '(1~6, ' + C(0xc218,0xc9d1) + ' ' + C(0xc694,0xc18c) + ' ' + C(0xc720,0xc9c0) + ')' + '\n' + 'reset           ' + C(0xbaa8,0xb4e0) + ' ' + C(0xae30,0xb85d) + ' ' + C(0xc9c0,0xc6b0,0xae30),
  // Parser bodies: export save @0x12c7fb (0x3c B @0x220a08), export log
  // @0x12657e (0x39 B @0x2207d0), export report @0x12b42a (via @0x1df0dc
  // @0x220748), import save @0x12b478 (@0x2208bc), undo import @0x1270e1
  // (@0x2208f4).
  BODY_EXPORT_SAVE: C(0xc138,0xc774,0xbe0c) + ' ' + C(0xd30c,0xc77c,0xc744) + ' ' + C(0xc800,0xc7a5,0xd560) + ' ' + C(0xd3f4,0xb354,0xb97c) + ' ' + C(0xc120,0xd0dd,0xd574) + ' ' + C(0xc8fc,0xc138,0xc694) + '.',
  BODY_EXPORT_LOG: C(0xc624,0xb958) + ' ' + C(0xae30,0xb85d,0xc744) + ' ' + C(0xc800,0xc7a5,0xd560) + ' ' + C(0xd3f4,0xb354,0xb97c) + ' ' + C(0xc120,0xd0dd,0xd574) + ' ' + C(0xc8fc,0xc138,0xc694) + '.',
  BODY_EXPORT_REPORT: C(0xc138,0xc774,0xbe0c) + ' ' + C(0xd30c,0xc77c,0xacfc) + ' ' + C(0xc624,0xb958) + ' ' + C(0xae30,0xb85d,0xc744) + ' ' + C(0xbcf4,0xad00,0xd560) + ' ' + C(0xd3f4,0xb354,0xb97c) + ' ' + C(0xc120,0xd0dd,0xd574) + ' ' + C(0xc8fc,0xc138,0xc694) + '.',
  BODY_IMPORT_SAVE: C(0xbd88,0xb7ec,0xc62c) + ' ' + C(0xc138,0xc774,0xbe0c) + ' ' + C(0xd30c,0xc77c,0xc744) + ' ' + C(0xc120,0xd0dd,0xd574) + ' ' + C(0xc8fc,0xc138,0xc694) + '.',
  BODY_UNDO_IMPORT: C(0xc774,0xc804) + ' ' + C(0xc138,0xc774,0xbe0c,0xb97c) + ' ' + C(0xbcf5,0xad6c,0xd569,0xb2c8,0xb2e4) + '.',
  // Clear-all success @0x120b0e, 93 B (@0x22092c).
  BODY_CLEAR_ALL: C(0xbaa8,0xb4e0) + ' ' + C(0xc774,0xc57c,0xae30,0xc640) + ' ' + C(0xc218,0xc9d1) + ' ' + C(0xc694,0xc18c,0xb97c) + ' ' + C(0xc5f4,0xc5c8,0xc2b5,0xb2c8,0xb2e4) + '.' + '\n' + C(0xd3ec,0xc778,0xd2b8,0xb294) + ' ' + C(0xadf8,0xb300,0xb85c) + ' ' + C(0xc720,0xc9c0,0xb429,0xb2c8,0xb2e4) + '.',
  // Clear-n suffix @0x129932, 117 B, appended after to_string(n) (@0x220b04).
  CLEARN_SUFFIX: C(0xbd80,0xae4c,0xc9c0) + ' ' + C(0xc644,0xb8cc,0xd55c) + ' ' + C(0xc0c1,0xd0dc,0xb85c) + ' ' + C(0xbcc0,0xacbd,0xd588,0xc2b5,0xb2c8,0xb2e4) + '.' + '\n' + C(0xae30,0xc874) + ' ' + C(0xc774,0xd6c4) + ' ' + C(0xc9c4,0xd589,0xacfc) + ' ' + C(0xc218,0xc9d1) + ' ' + C(0xc694,0xc18c,0xb294) + ' ' + C(0xadf8,0xb300,0xb85c) + ' ' + C(0xc720,0xc9c0,0xb429,0xb2c8,0xb2e4) + '.',
  // Clear with a bad number @0x130b64, 70 B (@0x22099c).
  BODY_CLEAR_BAD: C(0xbd80) + ' ' + C(0xbc88,0xd638,0xb294) + ' 1' + C(0xbd80,0xd130) + ' 6' + C(0xae4c,0xc9c0) + ' ' + C(0xc785,0xb825,0xd560) + ' ' + C(0xc218) + ' ' + C(0xc788,0xc2b5,0xb2c8,0xb2e4) + '.' + '\n' + C(0xc608) + ': clear 3',
  // Reset @0x130bab, 47 B (@0x220a4c).
  BODY_RESET: C(0xbaa8,0xb4e0) + ' ' + C(0xc9c4,0xd589) + ' ' + C(0xae30,0xb85d,0xacfc) + ' ' + C(0xc124,0xc815,0xc744) + ' ' + C(0xc9c0,0xc6c1,0xb2c8,0xb2e4) + '.',
  // Unknown command @0x12d280, 109 B (@0x220a60).
  BODY_UNKNOWN: C(0xc785,0xb825,0xd55c) + ' ' + C(0xba85,0xb839,0xc5b4,0xb97c) + ' ' + C(0xcc3e,0xc744) + ' ' + C(0xc218) + ' ' + C(0xc5c6,0xc2b5,0xb2c8,0xb2e4) + '.' + '\n' + 'help' + C(0xc5d0,0xc11c) + ' ' + C(0xc0ac,0xc6a9,0xd560) + ' ' + C(0xc218) + ' ' + C(0xc788,0xb294) + ' ' + C(0xba85,0xb839,0xc5b4,0xb97c) + ' ' + C(0xd655,0xc778,0xd558,0xc138,0xc694) + '.',
  // Applier failures: save not ready @0x1280f3 (0x68 B @0x1e0bd0);
  // snapshot unread @0x13011d (0x28 B @0x1e0cc4).
  FAIL_NOT_READY: C(0xac8c,0xc784) + ' ' + C(0xc138,0xc774,0xbe0c,0xac00) + ' ' + C(0xc544,0xc9c1) + ' ' + C(0xc900,0xbe44,0xb418,0xc9c0) + ' ' + C(0xc54a,0xc558,0xc2b5,0xb2c8,0xb2e4) + '. ' + C(0xba54,0xc778) + ' ' + C(0xd654,0xba74,0xc5d0,0xc11c) + ' ' + C(0xb2e4,0xc2dc) + ' ' + C(0xc2dc,0xb3c4,0xd574) + ' ' + C(0xc8fc,0xc138,0xc694) + '.',
  FAIL_UNREAD: C(0xc9c4,0xd589) + ' ' + C(0xae30,0xb85d,0xc744) + ' ' + C(0xc77d,0xc9c0) + ' ' + C(0xbabb,0xd588,0xc2b5,0xb2c8,0xb2e4) + '.',
  // Commit fail @0x11ff02 (0x42 B @0x1e1100); caught-exception prefix
  // @0x12dafd (55 B @0x1e124c); the two thrown messages (@0x1e112c /
  // @0x1e1174), appended after the prefix by the landing pad.
  FAIL_COMMIT: C(0xbcc0,0xacbd) + ' ' + C(0xb0b4,0xc6a9,0xc744) + ' ' + C(0xbcf4,0xc870) + ' ' + C(0xc138,0xc774,0xbe0c,0xc5d0) + ' ' + C(0xc800,0xc7a5,0xd558,0xc9c0) + ' ' + C(0xbabb,0xd588,0xc2b5,0xb2c8,0xb2e4) + '.',
  FAIL_EXC_PREFIX: C(0xc9c4,0xd589) + ' ' + C(0xae30,0xb85d) + ' ' + C(0xbcc0,0xacbd) + ' ' + C(0xc911) + ' ' + C(0xc624,0xb958,0xac00) + ' ' + C(0xbc1c,0xc0dd,0xd588,0xc2b5,0xb2c8,0xb2e4) + ': ',
  EXC_CHALLENGE: 'Challenge XLS row has no valid completion state',
  EXC_DIMENSIONS: 'Goal XLS/save dimensions disagree',
  // Fallback blobs (complete HEAD + "\n" + BODY responses, returned as-is):
  // no runtime @0x128634, 53 B (@0x25a668); unlatched @0x128083, 62 B,
  // normal ret @0x1deb9c-1debfc (@0x1deba4).
  BLOB_NORUNTIME: 'ERROR' + '\n' + C(0xac8c,0xc784) + ' ' + C(0xb7f0,0xd0c0,0xc784,0xc774) + ' ' + C(0xc2e4,0xd589) + ' ' + C(0xc911,0xc774) + ' ' + C(0xc544,0xb2d9,0xb2c8,0xb2e4) + '.',
  BLOB_UNLATCHED: 'ERROR' + '\n' + C(0xba85,0xb839) + ' ' + C(0xc785,0xb825,0xcc3d,0xc774) + ' ' + C(0xd65c,0xc131,0xd654,0xb418,0xc5b4) + ' ' + C(0xc788,0xc9c0) + ' ' + C(0xc54a,0xc2b5,0xb2c8,0xb2e4) + '.',
  // Status part-2 short-vector fallback @0x12dabc, 64 B (@0x1df1e4).
  ST_FB: '\n' + C(0xb85c,0xceec) + ' ' + C(0xc9c4,0xd589,0x00b7,0xc218,0xc9d1) + ' ' + C(0xae30,0xb85d,0xc744) + ' ' + C(0xc544,0xc9c1) + ' ' + C(0xc77d,0xc744) + ' ' + C(0xc218) + ' ' + C(0xc5c6,0xc2b5,0xb2c8,0xb2e4) + '.',
  // Status part-1 fragments (@0x222614): A @0x122585 (24 B, insert-at-0
  // @0x2226a8), B @0x11c469 "/6", C @0x11eab3 (69 B), D @0x12259e, E
  // @0x123a5f (22 B), F @0x12f489 (19 B).
  ST_P1_A: C(0xc774,0xc57c,0xae30) + '\n' + C(0xbcf8,0xd3b8) + ' ' + C(0xc644,0xb8cc) + ' ',
  ST_P1_B: '/6',
  ST_P1_C: ' ' + C(0x00b7) + ' ' + C(0xc804,0xd3b8) + ' ' + C(0xad6c,0xb9e4,0xb428) + ' ' + C(0x00b7) + ' ' + C(0xc804,0xd3b8) + ' ' + C(0xc74c,0xc131) + ' ' + C(0xad6c,0xb9e4,0xb428) + '\n' + C(0xd604,0xc7ac) + ' ' + C(0xc5d0,0xd53c,0xc18c,0xb4dc) + ': ',
  ST_P1_D: C(0xbc88),
  ST_P1_E: ' ' + C(0x00b7) + ' ' + C(0xb9c8,0xc9c0,0xb9c9) + ' ' + C(0xbbf8,0xc158) + ': ',
  ST_P1_F: '\n' + '\n' + C(0xc7ac,0xd654) + '\n' + C(0xd3ec,0xc778,0xd2b8) + ' ',
  // Placeholder for negative ep/motion: NOT .rodata -- immediate-built
  // (EC9786EC9D8C @0x222758-74 / @0x2227d8-f4).
  ST_NONE: C(0xc5c6,0xc74c),
  // Status part-2 fragments (@0x1df170): Q1 @0x11c253 (23 B, insert-at-0
  // @0x1df978), Q2 @0x11f2a4, Q3 @0x1280dd, Q4 @0x11feb4 "/", Q5 @0x11cb25,
  // Q6 @0x11d50b, Q7 @0x12cffc, Q8 @0x124d4a, Q9 @0x12f180, Q10 @0x1297b0,
  // Q11 @0x12234c, Q12 @0x1259f5, Q13 @0x11de64 "%".
  ST_Q1: '\n' + C(0xb85c,0xceec) + ' ' + C(0xae30,0xb85d) + ': ' + C(0xbcf8,0xd3b8) + ' ',
  ST_Q2: '/6 ' + C(0x00b7) + ' ' + C(0xc678,0xc804) + ' ',
  ST_Q3: '/18 ' + C(0x00b7) + ' ' + C(0xbbf8,0xc158) + ' ' + C(0xae30,0xb85d) + ' ',
  ST_Q4: '/',
  ST_Q5: '\n' + '\n' + C(0xc218,0xc9d1) + '\n' + C(0xc904,0xac70,0xb9ac) + ' ',
  ST_Q6: '/222 ' + C(0x00b7) + ' ' + C(0xc778,0xbb3c) + ' ',
  ST_Q7: '/597' + '\n' + C(0xc218,0xc9d1,0xd488) + ' ',
  ST_Q8: '/163 (' + C(0xc5d4,0xb529) + ' ',
  ST_Q9: '/103 ' + C(0x00b7) + ' ' + C(0xc6d0,0xd654) + ' ',
  ST_Q10: '/30 ' + C(0x00b7) + ' ' + C(0xc0ac,0xc6b4,0xb4dc) + ' ',
  ST_Q11: '/30)' + '\n' + C(0xb3c4,0xc804,0xacfc,0xc81c) + ' ',
  ST_Q12: '/99 ' + C(0x00b7) + ' ' + C(0xc804,0xccb4) + ' ' + C(0xb2ec,0xc131,0xb3c4) + ' ',
  ST_Q13: '%',
  // Dex dialog strings (CommandConsoleBridge.execute @03ffc8): reset
  // confirm suffix @0x029b (59 B), restart suffix @0x029d (55 B),
  // null-response body @0x3200 (39 B), console title @0x3211 (16 B),
  // reset confirm OK @0x3212, undo-state lines @0x324d/0x324e (40 B),
  // reset title @0x325a, cancel @0x325b, OK @0x3264.
  DEX_RESET_SUFFIX: '\n' + '\n' + C(0xb0b4,0xbcf4,0xb0b4,0xc9c0) + ' ' + C(0xc54a,0xc740) + ' ' + C(0xae30,0xb85d,0xc740) + ' ' + C(0xb418,0xb3cc,0xb9b4) + ' ' + C(0xc218) + ' ' + C(0xc5c6,0xc2b5,0xb2c8,0xb2e4) + '.',
  DEX_RESTART_SUFFIX: '\n' + '\n' + C(0xd655,0xc778,0xc744) + ' ' + C(0xb204,0xb974,0xba74) + ' ' + C(0xac8c,0xc784,0xc744) + ' ' + C(0xb2e4,0xc2dc) + ' ' + C(0xc2dc,0xc791,0xd569,0xb2c8,0xb2e4) + '.',
  DEX_NULL_BODY: C(0xacb0,0xacfc,0xb97c) + ' ' + C(0xd655,0xc778,0xd558,0xc9c0) + ' ' + C(0xbabb,0xd588,0xc2b5,0xb2c8,0xb2e4) + '.',
  DEX_TITLE: C(0xba85,0xb839,0xc5b4) + ' ' + C(0xc785,0xb825),
  DEX_RESET_OK: C(0xbaa8,0xb450) + ' ' + C(0xc9c0,0xc6b0,0xae30),
  DEX_MNT_YES: C(0xc774,0xc804) + ' ' + C(0xc138,0xc774,0xbe0c,0xb85c) + ' ' + C(0xb418,0xb3cc,0xb9ac,0xae30) + ': ' + C(0xac00,0xb2a5),
  DEX_MNT_NO: C(0xc774,0xc804) + ' ' + C(0xc138,0xc774,0xbe0c,0xb85c) + ' ' + C(0xb418,0xb3cc,0xb9ac,0xae30) + ': ' + C(0xc5c6,0xc74c),
  DEX_RESET_TITLE: C(0xcc98,0xc74c,0xbd80,0xd130) + ' ' + C(0xc2dc,0xc791),
  DEX_CANCEL: C(0xcde8,0xc18c),
  DEX_OK: C(0xd655,0xc778),
});

// Input normalisation, exactly the @0x220428-0x22064c byte loop: ASCII A-Z
// lowercased (@0x220554-60); whitespace runs (mask 0x100002600 + ccmp ls =
// {\t, \n, \r, space} -- 0x0b/0x0c pass through) collapse to one 0x20
// emitted only after content (@0x22046c/@0x220548). Operates per UTF-16 code
// unit; units >= 0x80 map to UTF-8 bytes >= 0x80, which the native loop
// leaves untouched, so the result is identical for every input.
export function roP6ConsoleNormalize(text) {
  let out = '';
  let pendingSpace = false;
  let hasContent = false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x09 || code === 0x0a || code === 0x0d || code === 0x20) {
      pendingSpace = true;
    } else {
      if (pendingSpace && hasContent) out += ' ';
      pendingSpace = false;
      out += (code >= 0x41 && code <= 0x5a) ? String.fromCharCode(code + 0x20)
        : text[i];
      hasContent = true;
    }
  }
  return out;
}

// The "clear " rest parser: @0x1e5fbc (optional '-', zero-skip, 1+ ASCII
// digits, strict int32 @0x1e61f0-208) + full consumption (cmp x20,x0
// @0x220ad8). Returns the int32 value or null when the native parse fails
// (empty, sign-only, non-digit, >10 significant digits, int32 overflow).
// The 1..6 range gate lives in submit(), like the native sub/cmn/b.ls
// @0x220ae4-ec.
export function roP6ConsoleParseClearNumber(rest) {
  if (!/^-?[0-9]+$/.test(rest)) return null;
  const value = Number(rest);
  if (!Number.isSafeInteger(value) || value < -2147483648 || value > 2147483647) {
    return null;
  }
  return value | 0; // int32: no negative zero (native w-regs @0x1e60cc-d8).
}

// Status part 1 (@0x222614): ST_P1_A + str(c6) + "/6" + ST_P1_C +
// (ep+1 + ST_P1_D | ST_NONE) + ST_P1_E + (mo | ST_NONE) + ST_P1_F + str(pts).
// p1 = { done6, episode, motion, points }; episode/motion are the signed
// state words (tbnz bit31 @0x22271c/@0x2227c8 selects ST_NONE); points is
// the signed word via to_string(int) (@0x222844-4c).
export function roP6ConsoleStatusPart1(p1) {
  const S = ROP6_CONSOLE_STRINGS;
  const ep = (Number.isInteger(p1.episode) && p1.episode >= 0)
    ? String((p1.episode + 1) | 0) + S.ST_P1_D
    : S.ST_NONE;
  const mo = (Number.isInteger(p1.motion) && p1.motion >= 0)
    ? String(p1.motion | 0)
    : S.ST_NONE;
  return S.ST_P1_A + String(p1.done6) + S.ST_P1_B + S.ST_P1_C + ep + S.ST_P1_E +
    mo + S.ST_P1_F + String(p1.points | 0);
}

// Status part 2 (@0x1df170): null (snapshot missing, tbz @0x1df1ac) -> the
// 64-B ST_FB fallback; else the Q1..Q13 shape with pct =
// (x24+x25+x26+x20)*100//760 (@0x1dfd28-64; //760 verified against the
// magic multiply over 0..2000). Slot derivations are in the header block.
export function roP6ConsoleStatusPart2(p2) {
  const S = ROP6_CONSOLE_STRINGS;
  if (p2 === null || p2 === undefined) return S.ST_FB;
  const group163 = p2.x24 + p2.x25 + p2.x26;
  const pct = Math.floor(((group163 + p2.x20) * 100) / 760);
  return S.ST_Q1 + String(p2.x0) + S.ST_Q2 + String(p2.x21) + S.ST_Q3 +
    String(p2.x22) + S.ST_Q4 + String(p2.v1len) + S.ST_Q5 + String(p2.x23) +
    S.ST_Q6 + String(p2.x20) + S.ST_Q7 + String(group163) + S.ST_Q8 +
    String(p2.x24) + S.ST_Q9 + String(p2.x25) + S.ST_Q10 + String(p2.x26) +
    S.ST_Q11 + String(p2.x27) + S.ST_Q12 + String(pct) + S.ST_Q13;
}

// Split a fallback blob at the first "\n" the way execute does (indexOf
// @04000e; no newline -> head=ERROR, body=whole @040018-22).
function splitFallback(blob) {
  const idx = blob.indexOf('\n');
  if (idx < 0) return { head: ROP6_CONSOLE_HEADS.ERROR, body: blob };
  return { head: blob.slice(0, idx), body: blob.slice(idx + 1) };
}

function inlineAction(color) {
  return { type: 'inline', dismiss: false, color };
}

// Map an applyClear failure onto the applier's out-string bodies
// (@0x1e0bd0 / @0x1e0cc4 / @0x1e1100 / @0x1e124c). reason 'exception' carries
// the caught message (one of the two EXC_* rows in practice).
function clearFailBody(result) {
  const S = ROP6_CONSOLE_STRINGS;
  switch (result.reason) {
    case 'not-ready': return S.FAIL_NOT_READY;
    case 'unread': return S.FAIL_UNREAD;
    case 'commit': return S.FAIL_COMMIT;
    case 'exception': return S.FAIL_EXC_PREFIX + String(result.message);
    default:
      throw new TypeError(`roP6Console: bad applyClear reason ${String(result && result.reason)}`);
  }
}

// Match the normalised input onto (kind, sub, n) exactly like the parser's
// length routing + equals chain. Returns { kind, sub, body, n, flag } where
// n/flag are set only for sub 2.
function matchCommand(norm) {
  const S = ROP6_CONSOLE_STRINGS;
  switch (norm) {
    case '': // len 0 -> help @0x220808 (shared leg @0x220808).
    case 'help': // len 4 immediates @0x2207e4.
      return { kind: 1, sub: 0, body: S.HELP };
    case 'status': // len 6 immediates @0x220684.
      return { kind: 1, sub: 1, body: null };
    case 'export log': // len 10 @0x22075c.
      return { kind: 1, sub: 4, body: S.BODY_EXPORT_LOG };
    case 'export save': // len 11 @0x2209cc.
      return { kind: 1, sub: 3, body: S.BODY_EXPORT_SAVE };
    case 'export report': // len 13 @0x2206e8.
      return { kind: 1, sub: 5, body: S.BODY_EXPORT_REPORT };
    case 'import save': // equals @0x22088c.
      return { kind: 1, sub: 6, body: S.BODY_IMPORT_SAVE };
    case 'undo import': // equals @0x2208c4.
      return { kind: 1, sub: 7, body: S.BODY_UNDO_IMPORT };
    case 'clear all': // equals @0x2208fc -> (1,2) n=6 flag=1 @0x220910-38.
      return { kind: 1, sub: 2, body: S.BODY_CLEAR_ALL, n: 6, flag: 1 };
    case 'reset': // equals @0x220a1c.
      return { kind: 1, sub: 9, body: S.BODY_RESET };
    default:
      break;
  }
  // "clear " prefix @0x220940 (len>=6 + memcmp6 @0x20a170).
  if (norm.length >= 6 && norm.slice(0, 6) === 'clear ') {
    const value = roP6ConsoleParseClearNumber(norm.slice(6));
    if (value === null || value < 1 || value > 6) {
      return { kind: 0, sub: 0, body: S.BODY_CLEAR_BAD };
    }
    return {
      kind: 1,
      sub: 2,
      body: String(value) + S.CLEARN_SUFFIX,
      n: value,
      flag: 0,
    };
  }
  return { kind: 0, sub: 0, body: S.BODY_UNKNOWN };
}

function headFor(kind, sub) {
  const H = ROP6_CONSOLE_HEADS;
  if ((kind & 1) === 0) return H.ERROR; // @0x1dece4.
  switch (sub) {
    case 1: return H.STATUS;
    case 3: return H.EXPORT_SAVE;
    case 4: return H.EXPORT_LOG;
    case 5: return H.EXPORT_REPORT;
    case 6: return H.IMPORT_SAVE;
    case 7: return H.UNDO_IMPORT;
    case 8: return H.RESTART;
    case 9: return H.RESET;
    default: return H.NONE; // sub 0 (and unreachable 2) @0x1dec84.
  }
}

// The host action per head, mirroring execute @03ffc8 (dismiss = anything
// but inline/status; terminalSubmission=true precedes the dismiss @0400ce).
function actionFor(head, body, hooks) {
  const H = ROP6_CONSOLE_HEADS;
  const S = ROP6_CONSOLE_STRINGS;
  switch (head) {
    case H.ERROR:
      return inlineAction(ROP6_CONSOLE_RED);
    case H.NONE:
      return inlineAction(ROP6_CONSOLE_GRAY);
    case H.STATUS: {
      let maintenance = null;
      if (typeof hooks.getMaintenanceStatus === 'function') {
        maintenance = hooks.getMaintenanceStatus();
      }
      return {
        type: 'status',
        dismiss: false,
        color: ROP6_CONSOLE_GRAY,
        clearInput: true,
        maintenance,
      };
    }
    case H.RESET:
      return {
        type: 'confirm-reset',
        dismiss: true,
        title: S.DEX_RESET_TITLE,
        message: body + S.DEX_RESET_SUFFIX,
        ok: S.DEX_RESET_OK,
        cancel: S.DEX_CANCEL,
      };
    case H.RESTART:
      return {
        type: 'restart',
        dismiss: true,
        cancelable: false,
        message: body + S.DEX_RESTART_SUFFIX,
        ok: S.DEX_OK,
      };
    case H.EXPORT_SAVE:
      return { type: 'export', dismiss: true, kind: 'save' };
    case H.EXPORT_LOG:
      return { type: 'export', dismiss: true, kind: 'log' };
    case H.EXPORT_REPORT:
      return { type: 'export', dismiss: true, kind: 'report' };
    case H.IMPORT_SAVE:
      return { type: 'import', dismiss: true };
    case H.UNDO_IMPORT:
      return { type: 'undo-import', dismiss: true };
    default:
      return { type: 'dismiss', dismiss: true };
  }
}

// createRoP6Console(hooks) -> { open, submit, cancel, armed }.
//
// hooks.applyClear(which): which is 'all' or 1..6; must run the applier
// effect (P6-EA: the 14 @0x1d9980 writes + commit @0x2221bc) and return
// { ok: true } or { ok: false, reason, message? } with reason in
// 'not-ready' | 'unread' | 'commit' | 'exception' (the four out-string
// bodies; 'exception' appends message after FAIL_EXC_PREFIX).
// hooks.getStatus(): { p1: { done6, episode, motion, points },
// p2: null | { x0,x21,x22,v1len,x23,x20,x24,x25,x26,x27 } } (slot
// derivations in the header; EA binds the state fields).
// hooks.getMaintenanceStatus(): string | null (null = non-MainActivity
// shape @040074: STATUS shows the body alone).
// hooks.isRuntimeReady(): default true (JNI null-runtime leg @0x25a660).
// hooks.isConsoleEnabled(): default true ([state+0x4860]==1 @0x1deb2c).
//
// State mirrors [state+0x4900] (u32) / [state+0x4904] (u8) /
// [state+0x4908] (u32) / [state+0x490c] (the latch byte, 0/1). The words
// are opaque exchange echoes; open() takes one via exchange.word.
export function createRoP6Console(hooks = {}) {
  const S = ROP6_CONSOLE_STRINGS;
  const H = ROP6_CONSOLE_HEADS;
  const state = { w4900: 0, w4904: 0, w4908: 0, latch: 0 };

  function isRuntimeReady() {
    if (typeof hooks.isRuntimeReady === 'function') return hooks.isRuntimeReady();
    return true;
  }

  function isConsoleEnabled() {
    if (typeof hooks.isConsoleEnabled === 'function') return hooks.isConsoleEnabled();
    return true;
  }

  // The exact re-arm copy shared by the dispatch terminal leg (@0x1dee74-98)
  // and cancel (@0x1e1314-5c): word [0x4908]->[0x4900] + byte [0x490c]->
  // [0x4904], then clear [0x490c] only if ==1.
  function rearm() {
    state.w4900 = state.w4908 >>> 0;
    state.w4904 = state.latch & 1;
    if (state.latch === 1) state.latch = 0;
  }

  // The gate fn @0x1db410: exchange = { token, url, ready, word }. ready
  // is the [sp,#0x1b8]==1 precondition (@0x1dc2f0-2f8); token/url are the
  // RAW exchange strings (gates compare bytes, never normalised). ready
  // defaults to true when omitted (convenience only -- hosts should pass
  // it explicitly; AV25 C4).
  function open(exchange = {}) {
    const token = typeof exchange.token === 'string' ? exchange.token : '';
    const url = typeof exchange.url === 'string' ? exchange.url : '';
    const word = (exchange.word | 0) >>> 0;
    if (exchange.ready === false) return { opened: false, armed: state.latch === 1 };
    const hit = token === ROP6_CONSOLE_TOKEN ||
      url.indexOf(ROP6_CONSOLE_COMMAND_URL) >= 0 ||
      url.indexOf(ROP6_CONSOLE_ASPX) >= 0;
    if (hit && state.latch === 0) {
      // Show path @0x1dc928-38: store [0x4908], set [0x490c]=1, show().
      state.w4908 = word;
      state.latch = 1;
      return { opened: true, armed: true };
    }
    // Normal path @0x1dc490-4a8 (miss, or hit while latched).
    state.w4900 = word;
    state.w4904 = 1;
    return { opened: false, armed: state.latch === 1 };
  }

  // submit() models commandConsoleSubmitted + dispatch + execute: returns
  // { head, body, action }. A throwing hook maps onto the JNI catch-all
  // (@0x25a714 -> null -> execute's red string@0x3200 path, no re-arm).
  function submit(text) {
    if (typeof text !== 'string') {
      throw new TypeError('roP6Console.submit expects a string');
    }
    if (!isRuntimeReady()) {
      const split = splitFallback(S.BLOB_NORUNTIME);
      return { head: split.head, body: split.body, action: inlineAction(ROP6_CONSOLE_RED) };
    }
    if (!isConsoleEnabled() || state.latch !== 1) {
      const split = splitFallback(S.BLOB_UNLATCHED);
      return { head: split.head, body: split.body, action: inlineAction(ROP6_CONSOLE_RED) };
    }
    try {
      const norm = roP6ConsoleNormalize(text);
      const matched = matchCommand(norm);
      let { kind, sub, body } = matched;
      if (kind === 1 && sub === 1) {
        const status = hooks.getStatus();
        body = roP6ConsoleStatusPart1(status.p1) + roP6ConsoleStatusPart2(status.p2);
      } else if (kind === 1 && sub === 2) {
        if (typeof hooks.applyClear !== 'function') {
          throw new TypeError('roP6Console: clear needs hooks.applyClear');
        }
        const result = hooks.applyClear(matched.flag === 1 ? 'all' : matched.n);
        if (result && result.ok) {
          sub = 8; // forced RESTART @0x1dec2c-34.
        } else {
          kind = 0; // zeroed kind/sub @0x1dec58-5c -> ERROR head.
          sub = 0;
          body = clearFailBody(result || {});
        }
      }
      const head = headFor(kind, sub);
      if ((kind & 1) !== 0 && sub >= 2) rearm(); // @0x1dee58-98.
      return { head, body, action: actionFor(head, body, hooks) };
    } catch (error) {
      void error;
      return { head: H.ERROR, body: S.DEX_NULL_BODY, action: inlineAction(ROP6_CONSOLE_RED) };
    }
  }

  // cancel() models commandConsoleCancelled -> @0x1e1314 (Java only calls
  // it when dismissing without a terminal command @040362-36a; the native
  // JNI additionally gates on runtime+enabled @0x25a78c/98, which a live
  // dialog implies -- call on non-terminal dismiss only; AV25 C4).
  function cancel() {
    if (state.latch === 1) {
      state.w4900 = state.w4908 >>> 0;
      state.w4904 = state.latch & 1;
      if (state.latch === 1) state.latch = 0;
      return { reArmed: true, armed: false };
    }
    return { reArmed: false, armed: false };
  }

  return {
    open,
    submit,
    cancel,
    get armed() {
      return state.latch === 1;
    },
  };
}
