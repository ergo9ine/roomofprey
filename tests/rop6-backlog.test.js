/**
 * RoP6 (회색도시 2) BackLog screen (gap G6) — in-block dialogue history.
 * Real ev.backlog lines from block 2009 through the real session, real
 * SET_13 names, real form-29 bytes; every behaviour cites the guest binary
 * (see src/ui/rop6/backlog.js + the CB record).
 * Run: node --test tests/rop6-backlog.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../src/game/rop6/script.js';
import { parseRoP6Tables, getRoP6Text } from '../src/game/rop6/tables.js';
import { createRoP6Session, rop6ChunksFromDecode } from '../src/game/rop6/vm.js';
import {
  mountRoP6BacklogScreen, rop6BacklogSameCharacter, rop6BacklogNameColor,
  ROP6_BACKLOG_RECTS, ROP6_BACKLOG_COLOR_SAME, ROP6_BACKLOG_COLOR_OTHER,
} from '../src/ui/rop6/backlog.js';
import { planRoP6Backlog, paintRoP6Backlog, paintRoP6BacklogScrollbar } from '../src/render/rop6/backlog-paint.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6AdjustFormTree } from '../src/ui/rop6/summary.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const BIN = path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest', 'libmyst2.original.4a6c17d3.arm32');
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));
const B = fs.readFileSync(BIN);

// ---- minimal ELF32 reader (the rop6-vm.test.js idiom) ----
const phoff = B.readUInt32LE(0x1c);
const SEGS = [];
for (let i = 0, n = B.readUInt16LE(0x2c); i < n; i += 1) {
  const e = phoff + i * B.readUInt16LE(0x2a);
  if (B.readUInt32LE(e) !== 1) continue;
  SEGS.push({ v: B.readUInt32LE(e + 8), o: B.readUInt32LE(e + 4), m: B.readUInt32LE(e + 16) });
}
const offOf = (va) => {
  for (const s of SEGS) if (s.v <= va && va < s.v + s.m) return s.o + (va - s.v);
  throw new Error(`vaddr 0x${va.toString(16)} in no PT_LOAD`);
};
const u16 = (va) => B.readUInt16LE(offOf(va));

// ---- the loop's REAL ev.backlog on block 2009 (34 op64 print lines) ----
function realBacklog2009() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const chunks = rop6ChunksFromDecode(decoded);
  void parseRoP6Script;
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(2009);
  // Non-verdict releases mirror regen-reachability.mjs releaseVerb ('delay' is
  // tick-driven; verdict/net kinds never appear on block 2009).
  const verbs = {
    text: 'advanceText', printpopup: 'resolvePrintPopup', itempop: 'closePopup', mono: 'resolveMono',
    field: 'resolveField', fieldzoom: 'resolveField', camera: 'resolveCamera', camera2: 'resolveCamera',
    obj: 'resolveObj', fadestate: 'resolveFade', effect: 'resolveEffect', cover: 'resolveCover',
    effwait: 'resolveEffWait', staff: 'resolveStaff', cutin: 'resolveCutIn', talk: 'resolveTalk',
    goal: 'resolveGoal', flashlight: 'resolveFlashLight',
  };
  // The loop clears the log where the device does (H-CB2 live: op72/73, op3,
  // fireBlock). Block 2009's scene-ending op73 wipes the 34 lines at the last
  // tick, so read the log at its peak — the fullest log the device would show.
  let peak = [];
  for (let i = 0; i < 6000; i += 1) {
    const st = sess.tick(1000 + i * 16);
    for (const w of st.waits || []) {
      if (w === 'choice') sess.answerChoice(0); // a PLAYER tap
      else if (verbs[w]) sess[verbs[w]]();
    }
    const snap = sess.vmPrintState().backlog; // frozen copies — safe to keep
    if (snap.length > peak.length) peak = snap;
    if (st.status === 'done' || st.status === 'seam' || st.status === 'refused') break;
  }
  return { peak, final: sess.vmPrintState().backlog };
}
let D2009 = null;
const drive2009 = () => (D2009 ??= realBacklog2009());
const backlog2009 = () => drive2009().peak;

const ffds = (s) => [...s].filter((ch) => ch === '\uFFFD').length;

function makeCtx(w = 1280, h = 768) {
  const ink = new Uint8Array(w * h);
  return {
    ink, texts: [],
    setFill() {},
    fillRect(x, y, rw, rh) {
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.ceil(x + rw));
      const y1 = Math.min(h, Math.ceil(y + rh));
      for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) ink[yy * w + xx] = 1;
    },
    text(str, x, y, rw, rh) {
      this.texts.push(String(str));
      this.fillRect(x, y, Math.min(rw, 60), Math.min(rh, 12));
    },
    drawImage(art, x, y, rw, rh) { this.fillRect(x, y, rw, rh); void art; },
  };
}
const inkPx = (ctx) => ctx.ink.reduce((a, b) => a + b, 0);

test('rop6 backlog: guest record bytes pinned (stLogData + voice gate)', () => {
  assert.equal(u16(0x15d176), 0x201c, 'movs r0,#0x1c — operator new(28) @0x15d176');
  assert.equal(u16(0x15d18a), 0x8005, 'strh r5,[r0] — speaker s16 at +0 @0x15d18a');
  assert.equal(u16(0x15d196), 0xf8a4, 'strh.w r8,[r4,#2] — voice s16 at +2 @0x15d196');
  assert.equal(u16(0x15d5e2), 0x2b00, 'cmp r3,#0 — voice>=0 gate @0x15d5e2');
  assert.equal(u16(0x15d5e4), 0xdb2f, 'blt (voice<0 -> return) @0x15d5e4');
});

test('rop6 backlog: block 2009 logs 34 real lines; screen opens at the bottom', () => {
  const bl = backlog2009();
  assert.equal(bl.length, 34);
  assert.equal(drive2009().final.length, 0, 'scene-ending op73 clears via Reset @0x15d1f8 (H-CB2 live, H-AS6a)');
  let hangul = 0;
  for (const e of bl) {
    assert.ok(Number.isInteger(e.speaker) && Number.isInteger(e.voice));
    assert.ok(e.text.length > 0 && ffds(e.text) === 0);
    if ([...e.text].some((ch) => { const c = ch.codePointAt(0); return c >= 0xac00 && c <= 0xd7a3; })) hangul += 1;
  }
  assert.ok(hangul > 20, `Hangul lines ${hangul}`);
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  const rows = scr.rows();
  assert.equal(rows.length, 34);
  assert.ok(scr.totalLines() >= 34); // +1 name header per speaker>=0 line @0x15d6e4-8e
  assert.ok(scr.maxScroll() > 0, '34 lines overflow the 662px area');
  assert.equal(scr.scroll(), scr.maxScroll()); // opens at total-1 @0x15d7a2-ae
  const w = scr.window();
  assert.equal(w.last, scr.totalLines() - 1); // the tail (latest line) is visible
});

test('rop6 backlog: speaker names resolve from SET_13; oob refuses by name', () => {
  const bl = backlog2009();
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  const s13 = T.sheets.SET_13;
  assert.equal(s13.count, 59);
  let named = 0;
  for (let i = 0; i < bl.length; i += 1) {
    const { name, refusal } = scr.nameOf(i);
    if (bl[i].speaker >= 0 && bl[i].speaker < 59) {
      assert.ok(name && name.length > 0 && !refusal, `row ${i} named`);
      assert.equal(ffds(name), 0);
      named += 1;
    }
  }
  assert.ok(named > 0, 'at least one real speaker name resolved');
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset, s13.rows.byteLength);
  assert.equal(scr.nameOf(0).name, bl[0].speaker >= 0 ? getRoP6Text(T, dv.getUint32(bl[0].speaker * s13.stride, true)) : null);
  const oob = mountRoP6BacklogScreen({ tables: T, lines: [{ speaker: 9999, voice: 1, text: 'x' }] });
  assert.deepEqual(oob.nameOf(0), { name: '???', refusal: null }); // fixed literal @0x7b10c8 (@0x15db8e leg)
  assert.deepEqual(oob.nameOf(7), { name: null, refusal: 'rop6-backlog-row-oob' });
  const lit = [0, 1, 2, 3].map((i) => B[offOf(0x7b10c8) + i]); // the literal's bytes
  assert.deepEqual(lit, [0x3f, 0x3f, 0x3f, 0x00]);
});

test('rop6 backlog: CheckSameCharacter rule (EventChar @0x161418) incl. -1 guards', () => {
  assert.equal(rop6BacklogSameCharacter(-1, 5), false); // `cbnz r3 -> 0` @0x161432
  assert.equal(rop6BacklogSameCharacter(5, -1), false);
  assert.equal(rop6BacklogSameCharacter(101, 201), true); // %100 classes @0x161434-5c
  assert.equal(rop6BacklogSameCharacter(101, 202), false);
  assert.equal(rop6BacklogNameColor(101, 201), ROP6_BACKLOG_COLOR_SAME); // @0x163dc0
  assert.equal(rop6BacklogNameColor(101, 202), ROP6_BACKLOG_COLOR_OTHER); // @0x163dba
  assert.equal(rop6BacklogNameColor(-1, 201), ROP6_BACKLOG_COLOR_OTHER); // narration via op64
  // Mono entries carry the loop-tagged SAME colour (SetMono @0x163a1c), NOT the rule.
  const mono = mountRoP6BacklogScreen({ tables: T, lines: [{ speaker: -1, voice: -1, text: 'mono', color: ROP6_BACKLOG_COLOR_SAME }] });
  assert.equal(mono.rows()[0].color, ROP6_BACKLOG_COLOR_SAME);
  assert.equal(mono.rows()[0].hasVoice, false); // voice<0: no button @0x15d5e2-84
  assert.equal(mono.rows()[0].height, mono.rows()[0].textLines); // no name header @0x15d6e4
});

test('rop6 backlog: voice taps replay the line id; close dismisses', () => {
  const bl = backlog2009();
  const voicedIdx = bl.findIndex((e) => e.voice >= 0);
  assert.ok(voicedIdx >= 0, 'block 2009 has voiced lines (op64 s16@+10)');
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  scr.scrollToBottom();
  const rows = scr.paintRows();
  const v = rows[voicedIdx];
  assert.ok(v.voiceRect, 'voiced line has a button rect');
  const tap = scr.tap(v.voiceRect.x + 50, v.voiceRect.y + 50);
  assert.equal(tap.kind, 'replay-voice'); // OnAction_LogDataVoiceBtn @0x15da19
  assert.equal(tap.voice, bl[voicedIdx].voice); // ChPlaySound(2,voice,0,1) @0x13dc94
  // A voiceless line never replays (the @0x15da2e-32 no-op leg).
  const plain = mountRoP6BacklogScreen({ tables: T, lines: [{ speaker: 3, voice: -1, text: 'quiet' }] });
  assert.equal(plain.rows()[0].hasVoice, false);
  assert.equal(plain.tap(plain.paintRows()[0].bodyRect.x + 5, plain.paintRows()[0].bodyRect.y + 5).kind, 'none');
  // Close bar (bottom): touch (482,703,393,65) over visual (552,705,258,63).
  assert.deepEqual(ROP6_BACKLOG_RECTS.closeTouch, { x: 482, y: 703, w: 393, h: 65 });
  const cc = scr.tap(600, 730);
  assert.equal(cc.kind, 'close'); // CloseBtn @0x15d825 -> ... -> SetDead @0x1be43c
  assert.equal(scr.tap(640, 384).kind, 'none');
});

test('rop6 backlog: drag scroll clamps 0..max; paint inks rules/names/bodies/voices', () => {
  const bl = backlog2009();
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  assert.deepEqual(scr.dragBy(NaN), { kind: 'none', refusal: 'rop6-backlog-drag-nan' });
  scr.dragBy(-100000);
  assert.equal(scr.scroll(), 0); // SetMaxLine clamp @0x19d15c
  scr.dragBy(100000);
  assert.equal(scr.scroll(), scr.maxScroll());
  const plan = planRoP6Backlog(scr);
  assert.ok(plan.rules.length >= 10, `rule rows every 60px (${plan.rules.length})`); // __DrawLine loop @0x15dce8-f0
  assert.ok(plan.rules.every((r) => r.set === 0x146));
  assert.ok(plan.rows.length > 0);
  const ctx = makeCtx();
  const res = paintRoP6Backlog(ctx, plan);
  assert.ok(res.texts > 0 && res.voices > 0 && res.rules === plan.rules.length);
  assert.ok(inkPx(ctx) > 20000, `ink landed (${inkPx(ctx)} px)`);
  assert.ok(ctx.texts.some((t) => t.length > 4));
  const sctx = makeCtx();
  const sb = paintRoP6BacklogScrollbar(sctx, scr);
  assert.ok(sb.thumb && sb.thumb.h >= 20 && sb.thumb.h < ROP6_BACKLOG_RECTS.scrollBody.h);
  // Empty log: no texts, no voices — a blank buffer FAILS the ink bar.
  const empty = mountRoP6BacklogScreen({ tables: T, lines: [] });
  assert.equal(empty.totalLines(), 0);
  assert.deepEqual(paintRoP6BacklogScrollbar(makeCtx(), empty), { thumb: null });
  const ectx = makeCtx();
  const eres = paintRoP6Backlog(ectx, planRoP6Backlog(empty));
  assert.equal(eres.texts, 0);
  assert.equal(eres.voices, 0);
  assert.ok(inkPx(ectx) < inkPx(ctx), 'empty log paints strictly less ink');
});

// [p6-VPF] F6: host art suppresses the voice fills (the host paints 326:7).
test('rop6 backlog VPF: voice art probe routes fills vs drawImage', () => {
  const bl = backlog2009();
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  const plan = planRoP6Backlog(scr);
  assert.ok(plan.rows.some((r) => r.voiceRect), 'fixture rows carry voice buttons');
  // No probe: legacy fills (a blank buffer still fails).
  const fctx = makeCtx();
  const fres = paintRoP6Backlog(fctx, plan);
  assert.ok(fres.voicesFill === fres.voices && fres.voicesFill > 0 && fres.voicesArt === 0);
  // Probe set: no voice fills; one drawImage per voice rect.
  const draws = [];
  const actx = makeCtx();
  actx.drawImage = (img, x, y, w, h) => { draws.push([x, y, w, h]); };
  const ares = paintRoP6Backlog(actx, plan, { voice: () => ({}) });
  assert.ok(ares.voicesArt === ares.voices && ares.voicesArt > 0 && ares.voicesFill === 0);
  assert.equal(draws.length, ares.voices);
  assert.ok(draws.every((d) => d[2] === 72 && d[3] === 72), 'native 72x72 clones');
  // Throwing probe: fills survive (never blank, never throw).
  const tres = paintRoP6Backlog(makeCtx(), plan, { voice: () => { throw new Error('x'); } });
  assert.ok(tres.voicesFill === tres.voices && tres.voicesFill > 0);
});

test('rop6 backlog: tree adjust reproduces the baked runtime rects from form-29 bytes', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_28.bin')));
  const form = parseRoP6Form(bytes, { formIndex: 28 });
  const adj = rop6AdjustFormTree(form, bytes);
  const at = (off) => {
    const r = adj.get(off);
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  };
  assert.deepEqual(at(160), { ...ROP6_BACKLOG_RECTS.contents }); // 0x00
  assert.deepEqual(at(228), { ...ROP6_BACKLOG_RECTS.scrollBase }); // 0x80 right
  assert.deepEqual(at(332), { ...ROP6_BACKLOG_RECTS.scrollBody }); // 0x01 h-fill, r7=9
  assert.deepEqual(at(304), { x: 1232, y: 21, w: 34, h: 10 }); // top cap
  assert.deepEqual(at(400), { x: 1232, y: 673, w: 34, h: 10 }); // bottom cap
  assert.deepEqual(at(548), { ...ROP6_BACKLOG_RECTS.closeTouch }); // 0x08 bottom
});
