/** Packs 2/3 text audit: every served string vs the raw source bytes.
 *
 *  Owns ONLY this file + tests/fixtures/packs23-textaudit/. Reads (never writes):
 *  public/assets2|3/maps.json (scene strings), public/assets2|3/linked-text.json
 *  (t/T_* shell banks), raw VFS dumps under .analysis/rop2|3/analysis/records/
 *  via .analysis/rop2|3/assets/manifest.json, frozen ending routes under
 *  tests/fixtures/rop2|3-routes/ending-N.json, and the committed renderers
 *  src/render/rop2/text.js + src/render/rop3/text.js (+ the pack-2 host paging
 *  API in src/game/rop2/boot.js). No browser, no sweep, no src/ edits.
 *
 *  WHAT THE BYTE COMPARISON PROVES (honest scope): each served string is
 *  compared against a fresh walk of the RAW record bytes under the documented
 *  framing (RoP2 8-byte SCR header / RoP3 7-byte header, cond+func banks, u8
 *  count + u8 lengths with the NUL INSIDE the declared length; linked banks
 *  [u16 total][u16 count][u16 offsets][NUL CP949]). That framing is the
 *  maps2.py / build_rop3_assets.py grammar reimplemented in-test — there is
 *  NO committed JS scene-string decoder to compare against, and served scene
 *  entries carry no hex/offsets, so this is NOT an independent-decoder check.
 *  What anchors it: every scene walks to exact EOF, every string carries its
 *  inline NUL, served byteLength == record size, and served counts match the
 *  walked counts. A port-to-itself round-trip could pass with wrong bytes;
 *  this cannot — the bytes come from the APK dumps.
 *
 *  KNOWN DECODER-LABEL LIMIT (pinned, not a defect): Node's euc-kr is KS X
 *  1001-only, so one valid CP949 string (pack 3 s173 e18, 쫒 = A669, a CP949
 *  extension row) throws under fatal euc-kr. It is verified separately via a
 *  strict python cp949 decode of the exact raw slice. Any FURTHER euc-kr
 *  throw is a loud failure.
 *
 *  KNOWN SOURCE PADDING (pinned, not a defect): t/T_MINI + t/T_TOUCH_MINI
 *  carry 56 single-NUL (size-1, text '') reserved slots. The source genuinely
 *  carries them; served '' is faithful. They are dead padding, excluded from
 *  the linked N/N with their ids pinned.
 *
 *  What each test proves (and what would be a real defect):
 *  1. N/N decode: every served string's raw slice ends 00, has no interior
 *     00, decodes (fatal) to exactly the served text, is non-empty (outside
 *     pinned padding), and carries no U+FFFD. ANY other failure names bank +
 *     offset and fails loudly.
 *  2. No rewording: served text == raw decode everywhere (mismatch list
 *     empty) — the port renders different words nowhere.
 *  3. Paging: multi-page counts pinned; whole-stream == paged-stream for ALL
 *     strings; every empty last page is a trailing-blank `;` split (pinned
 *     lists), never a lost tail; the pack-2 host fix (page API + tap advance)
 *     is walked over EVERY multi-page string, not just the 47 known sites.
 *  4. Boundaries: longest strings named, buckets populated with a smooth tail
 *     (a truncation bug makes a cliff), every scene's last string ends at EOF,
 *     u8-length edge counts pinned (max wire < 255 everywhere).
 *  5. Reachability: fraction of scene strings in scenes walked by the frozen
 *     ending routes; the rest is dead content, reported, not dressed as a gap.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { layoutRoP2Text, tokenizeRoP2, DIALOGUE_WIDTH as W2 } from '../src/render/rop2/text.js';
import { layoutRoP3Text, tokenizeRoP3, DIALOGUE_WIDTH as W3 } from '../src/render/rop3/text.js';
import {
  ROP2_DIALOGUE_LINES_PER_PAGE, rop2DialoguePageView, rop2DialogueAdvance,
} from '../src/game/rop2/boot.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PIN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'packs23-textaudit', 'tallies.json'), 'utf8'));
const FATAL = new TextDecoder('euc-kr', { fatal: true });
const LOOSE = new TextDecoder('euc-kr');
const PYTHON = process.env.ROOMOFPREY_PYTHON ?? 'C:/Users/ergo9/AppData/Roaming/uv/python/cpython-3.14.7-windows-x86_64-none/python.exe';

const PACK = {
  2: { headerLen: 8, layout: layoutRoP2Text, tokenize: tokenizeRoP2, width: W2, scenePrefix: 'ms/SCR_M_' },
  3: { headerLen: 7, layout: layoutRoP3Text, tokenize: tokenizeRoP3, width: W3, scenePrefix: 'ms/SCR_M_' },
};

function loadServed(pack) {
  return {
    maps: JSON.parse(fs.readFileSync(path.join(ROOT, 'public', `assets${pack}`, 'maps.json'), 'utf8')),
    linked: JSON.parse(fs.readFileSync(path.join(ROOT, 'public', `assets${pack}`, 'linked-text.json'), 'utf8')),
  };
}
function manifestByName(pack) {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', `rop${pack}`, 'assets', 'manifest.json'), 'utf8'));
  return new Map(m.records.filter((r) => r.name).map((r) => [r.name, r]));
}
function readRaw(pack, rec) {
  const dir = path.join(ROOT, '.analysis', `rop${pack}`, 'analysis', 'records');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${String(rec.index).padStart(4, '0')}-`));
  assert.ok(f, `raw dump for record ${rec.index} (${rec.name}) present`);
  const bytes = new Uint8Array(fs.readFileSync(path.join(dir, f)));
  assert.equal(bytes.length, rec.size, `${rec.name}: dump size == manifest size`);
  return bytes;
}
const pad2 = (id) => String(id).padStart(2, '0');

/** Fresh walk of one scene record under the documented framing. */
function walkScene(bytes, headerLen, label) {
  let pos = headerLen;
  const banks = [];
  for (let b = 0; b < 2; b += 1) {
    // maps2.py / build_rop3_assets.py rule verbatim: width > 1 -> u16 lengths,
    // else u8 (width 0 occurs on empty banks; it still means u8).
    const width = bytes[b];
    const count = bytes[pos]; pos += 1;
    const lens = [];
    for (let i = 0; i < count; i += 1) {
      if (width > 1) { lens.push(bytes[pos] | (bytes[pos + 1] << 8)); pos += 2; }
      else { lens.push(bytes[pos]); pos += 1; }
    }
    const chunks = [];
    for (const len of lens) { chunks.push({ start: pos, len }); pos += len; }
    banks.push({ width, count, chunks });
  }
  const count = bytes[pos]; pos += 1;
  const lens = Array.from(bytes.subarray(pos, pos + count)); pos += count;
  const strings = [];
  for (const len of lens) { strings.push({ start: pos, len, raw: bytes.subarray(pos, pos + len) }); pos += len; }
  return { cond: banks[0], func: banks[1], strings, consumed: pos, size: bytes.length };
}

function walkLinked(bytes, label) {
  const total = bytes[0] | (bytes[1] << 8);
  const count = bytes[2] | (bytes[3] << 8);
  assert.equal(total, bytes.length, `${label}: total u16 == record size`);
  const offs = [];
  for (let i = 0; i < count; i += 1) offs.push(bytes[4 + 2 * i] | (bytes[5 + 2 * i] << 8));
  assert.equal(offs[0], 4 + 2 * count, `${label}: first string at offset-table end`);
  return offs.map((start, i) => ({
    start, end: i + 1 < count ? offs[i + 1] : total, raw: bytes.subarray(start, i + 1 < count ? offs[i + 1] : total),
  }));
}

/** Strict python-cp949 decode of exception slices (Node euc-kr is KS X 1001-only). */
function verifyCp949Exceptions(cases) {
  if (cases.length === 0) return [];
  const payload = JSON.stringify(cases.map((c) => ({ label: c.label, hex: Buffer.from(c.raw).toString('hex'), text: c.served })));
  const script = 'import json,sys; cs=json.loads(sys.stdin.buffer.read().decode("utf-8")); out=[];\n'
    + 'for c in cs:\n'
    + '    try: dec=bytes.fromhex(c["hex"]).decode("cp949")\n'
    + '    except Exception as e: out.append(c["label"]+": python cp949 threw "+str(e)); continue\n'
    + '    if dec != c["text"]: out.append(c["label"]+": python cp949 decode != served text")\n'
    + 'print(json.dumps(out))';
  const res = execFileSync(PYTHON, ['-c', script], { input: payload, encoding: 'utf8' });
  return JSON.parse(res);
}

function glyphStream(tokenize, text) {
  const out = [];
  for (const t of tokenize(text)) if (t.type === 'glyph' && t.char !== ' ') out.push(t.char);
  return out;
}
function pageGlyphs(page) {
  const out = [];
  for (const l of page.lines) for (const it of l.items) if (it.kind === 'glyph' && it.char !== ' ') out.push(it.char);
  return out;
}
const allGlyphs = (layout) => pageGlyphs({ lines: layout.pages.flatMap((p) => p.lines) });

function routeVisitedScenes(pack) {
  const dir = path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`);
  const files = fs.readdirSync(dir).filter((f) => /^ending-\d+\.json$/.test(f));
  const visited = new Set();
  let withSteps = 0;
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!j.steps?.length) continue;
    withSteps += 1;
    for (const st of j.steps) {
      const m = st?.bank?.mapId ?? st?.beforeMap ?? null;
      if (Number.isInteger(m)) visited.add(m);
    }
  }
  return { files: files.length, withSteps, visited };
}

for (const pack of [2, 3]) {
  const P = PACK[pack];
  const pin = pack === 2 ? PIN.pack2 : PIN.pack3;

  test(`packs23 textaudit p${pack}: scenes+linked decode N/N against raw dumps (CP949-fatal)`, () => {
    const { maps, linked } = loadServed(pack);
    const byName = manifestByName(pack);
    assert.equal(maps.scenes.length, pin.scenes, `p${pack} scene census`);
    const failures = [];
    const exceptions = [];
    let sceneN = 0;
    let empty = 0;
    for (const s of maps.scenes) {
      const name = `${P.scenePrefix}${pad2(s.id)}`;
      const raw = readRaw(pack, byName.get(name));
      assert.equal(s.byteLength, raw.length, `scene ${s.id} served byteLength == raw record size`);
      const w = walkScene(raw, P.headerLen, `p${pack} scene ${s.id}`);
      assert.equal(w.consumed, w.size, `p${pack} scene ${s.id} exact EOF`);
      assert.equal(w.strings.length, s.strings.count, `p${pack} scene ${s.id} string count`);
      assert.equal(w.cond.count, s.conditions.count, `p${pack} scene ${s.id} cond count (framing guard)`);
      assert.equal(w.func.count, s.functions.count, `p${pack} scene ${s.id} func count (framing guard)`);
      w.strings.forEach((ws, i) => {
        const e = s.strings.entries[i];
        const label = `s${s.id} e${e.id}`;
        sceneN += 1;
        if (ws.len !== e.byteLength) { failures.push(`${label}@${ws.start}: served byteLength ${e.byteLength} != raw ${ws.len}`); return; }
        if (ws.raw.length === 0 || ws.raw[ws.raw.length - 1] !== 0x00) { failures.push(`${label}@${ws.start}: missing NUL`); return; }
        for (let k = 0; k < ws.raw.length - 1; k += 1) {
          if (ws.raw[k] === 0x00) { failures.push(`${label}@${ws.start}: interior NUL`); return; }
        }
        const body = ws.raw.subarray(0, ws.raw.length - 1);
        let dec;
        try {
          dec = FATAL.decode(body);
        } catch {
          exceptions.push({ label, raw: Array.from(body), served: e.text });
          return;
        }
        if (dec.length === 0) { empty += 1; failures.push(`${label}@${ws.start}: decodes empty`); return; }
        if (LOOSE.decode(body).includes('�')) { failures.push(`${label}@${ws.start}: replacement char`); return; }
        if (dec !== e.text) { failures.push(`${label}@${ws.start}: served text != raw decode (rewording)`); }
      });
    }
    assert.equal(sceneN, pin.sceneStrings, `p${pack} scene string census`);
    // Pinned CP949-extension exceptions verified by strict python cp949, not trusted.
    assert.deepEqual(exceptions.map((c) => c.label).sort(), [...pin.cp949Exceptions].sort(), `p${pack} cp949-exception set is exactly the pinned one`);
    assert.deepEqual(verifyCp949Exceptions(exceptions), [], `p${pack} pinned exceptions decode strict-cp949 to the served text`);
    // Linked banks.
    let linkedN = 0;
    let linkedEmpty = 0;
    const emptyIds = {};
    for (const [name, bank] of Object.entries(linked.banks)) {
      const raw = readRaw(pack, byName.get(name));
      const entries = walkLinked(raw, `p${pack} ${name}`);
      assert.equal(entries.length, bank.count, `p${pack} ${name} count`);
      entries.forEach((we, i) => {
        const e = bank.entries[i];
        const label = `${name}[${e.id}]`;
        linkedN += 1;
        if (we.start !== e.byteOffset || we.end - we.start !== e.size) {
          failures.push(`${label}: served off/size ${e.byteOffset}/${e.size} != raw ${we.start}/${we.end - we.start}`);
          return;
        }
        if (we.raw[we.raw.length - 1] !== 0x00) { failures.push(`${label}: missing NUL`); return; }
        const body = we.raw.subarray(0, we.raw.length - 1);
        if (body.length === 0) {
          linkedEmpty += 1;
          (emptyIds[name] ??= []).push(e.id);
          if (e.text !== '') failures.push(`${label}: source-empty slot served non-empty`);
          return;
        }
        let dec;
        try { dec = FATAL.decode(body); }
        catch { failures.push(`${label}: CP949-fatal threw`); return; }
        if (dec.length === 0) { empty += 1; failures.push(`${label}: decodes empty`); return; }
        if (LOOSE.decode(body).includes('�')) { failures.push(`${label}: replacement char`); return; }
        if (dec !== e.text) { failures.push(`${label}: served text != raw decode (rewording)`); }
      });
    }
    assert.equal(linkedN, pin.linkedStrings, `p${pack} linked string census`);
    assert.equal(empty, 0, `p${pack} no empty scene-string decodes`);
    if (pack === 3) {
      assert.equal(linkedEmpty, pin.decodeEmpty, 'p3 56 source-empty linked slots');
      assert.deepEqual(emptyIds, pin.linkedEmptyBanks, 'p3 empty slots are exactly the pinned T_MINI/T_TOUCH_MINI padding');
    } else {
      assert.equal(linkedEmpty, 0, 'p2 has no empty linked strings');
    }
    assert.deepEqual(failures, [], `p${pack} no decode failure (bank + offset named above)`);
  });

  test(`packs23 textaudit p${pack}: paging — multi count pinned, no lost tail, fix covers all`, () => {
    const { maps } = loadServed(pack);
    let multi = 0;
    let trailingBlank = 0;
    const emptyLast = [];
    const multiLabels = [];
    for (const s of maps.scenes) {
      for (const e of s.strings.entries) {
        const label = `s${s.id} e${e.id}`;
        const expected = glyphStream(P.tokenize, e.text);
        const whole = P.layout(e.text, { width: P.width, maxLines: 999 });
        assert.deepEqual(allGlyphs(whole), expected, `${label}: layout preserves the string (no drop/dup/reorder)`);
        const paged = P.layout(e.text, { width: P.width, maxLines: 3 });
        assert.deepEqual(allGlyphs(paged), expected, `${label}: paged layout loses nothing between pages`);
        assert.equal(paged.pages.length, Math.ceil(whole.pages[0].lines.length / 3), `${label}: page count = ceil(lines/3)`);
        const page0 = pageGlyphs(paged.pages[0]).length;
        if (paged.pages.length > 1 && page0 < expected.length) {
          multi += 1;
          multiLabels.push({ label, text: e.text });
        } else if (paged.pages.length > 1) {
          trailingBlank += 1;
        }
        if (pageGlyphs(paged.pages[paged.pages.length - 1]).length === 0) emptyLast.push(label);
      }
    }
    assert.equal(multi, pin.multipage, `p${pack} content multi-page string count`);
    assert.equal(trailingBlank, pin.trailingBlankSplit, `p${pack} trailing-blank splits`);
    assert.deepEqual(emptyLast.sort(), [...pin.emptyLastPage].sort(), `p${pack} every empty last page is a pinned trailing-blank split — none is a lost tail`);
    // The pack-2 host fix walked generically: every multi-page string pages to
    // close-only-at-last through the committed host API (not just the 47 sites).
    if (pack === 2) {
      assert.equal(ROP2_DIALOGUE_LINES_PER_PAGE, 3, 'host page budget is the native default');
      for (const { label, text } of multiLabels) {
        const seen = [];
        // F1 moved the UNKNOWN-op default wrap to the native DEFAULT arm
        // (lcdW-20 @0x3c660 = 220, not the op37/41 arm's 200): a string that
        // is multi at 200 can be one page at 220 — and at ONE page the host
        // must close on the first tap (never spin). Move-back-means: pinning
        // '>1 page' here re-wraps the default arm at the 200 mis-width.
        let view = rop2DialoguePageView(text, 0);
        assert.ok(view && view.pageCount >= 1, `${label}: host view resolves at the live default arm`);
        for (let i = 0; i < view.pageCount; i += 1) {
          view = rop2DialoguePageView(text, i);
          assert.equal(rop2DialogueAdvance(view), i < view.pageCount - 1 ? 'page' : 'close', `${label} p${i}: tap pages until the last, closes only there`);
          seen.push(pageGlyphs(view.page).join(''));
        }
        assert.deepEqual(seen.join(''), glyphStream(P.tokenize, text).join(''), `${label}: host page walk reproduces the string exactly once`);
      }
    }
  });

  test(`packs23 textaudit p${pack}: boundaries — longest named, no cliff, last string at EOF`, () => {
    const { maps, linked } = loadServed(pack);
    let longest = { n: -1, label: '' };
    let sceneLongest = { n: -1, label: '' };
    const buckets = { '1-8': 0, '9-16': 0, '17-32': 0, '33-64': 0, '65-128': 0, '129+': 0 };
    let nearEdge = 0;
    for (const s of maps.scenes) {
      for (const e of s.strings.entries) {
        if (e.byteLength > longest.n) longest = { n: e.byteLength, label: `s${s.id} e${e.id}` };
        if (e.byteLength > sceneLongest.n) sceneLongest = { n: e.byteLength, label: `s${s.id} e${e.id}` };
        const k = e.byteLength <= 8 ? '1-8' : e.byteLength <= 16 ? '9-16' : e.byteLength <= 32 ? '17-32' : e.byteLength <= 64 ? '33-64' : e.byteLength <= 128 ? '65-128' : '129+';
        buckets[k] += 1;
        if (e.byteLength >= 250) nearEdge += 1;
      }
    }
    for (const bank of Object.values(linked.banks)) {
      for (const e of bank.entries) {
        const size = e.size ?? Buffer.from(e.text, 'utf8').length;
        if (e.size > longest.n) longest = { n: e.size, label: `${bankNameOf(linked, bank)}[${e.id}]` };
      }
    }
    function bankNameOf(linkedJson, bank) {
      return Object.keys(linkedJson.banks).find((k) => linkedJson.banks[k] === bank);
    }
    assert.equal(sceneLongest.n, pin.sceneLongest, `p${pack} longest scene wire`);
    assert.equal(sceneLongest.label, pin.sceneLongestLabel, `p${pack} longest scene identity`);
    assert.equal(longest.n, pin.longestWire, `p${pack} longest wire overall`);
    assert.equal(longest.label, pin.longestLabel, `p${pack} longest identity`);
    assert.deepEqual(buckets, pin.buckets, `p${pack} length distribution`);
    for (const [k, v] of Object.entries(buckets)) assert.ok(v > 0, `p${pack} bucket ${k} populated (${v})`);
    assert.ok(buckets['33-64'] > buckets['65-128'] && buckets['65-128'] > buckets['129+'], `p${pack} smooth tail, no cliff`);
    assert.equal(nearEdge, pin.nearU8EdgeCount, `p${pack} strings near the u8 length edge`);
    assert.ok(sceneLongest.n < 255, `p${pack} no scene string hits the u8 truncation edge`);
    // Last string of every scene ends exactly at EOF (walked raw offsets).
    const byName = manifestByName(pack);
    let ok = 0;
    const zeroString = [];
    for (const s of maps.scenes) {
      const raw = readRaw(pack, byName.get(`${P.scenePrefix}${pad2(s.id)}`));
      const w = walkScene(raw, P.headerLen, `p${pack} scene ${s.id}`);
      if (w.strings.length === 0) { zeroString.push(s.id); continue; }
      const last = w.strings[w.strings.length - 1];
      assert.equal(last.start + last.len, raw.length, `p${pack} scene ${s.id} last string ends at EOF`);
      ok += 1;
    }
    assert.equal(ok + zeroString.length, pin.scenes, `p${pack} all scenes end at EOF`);
    assert.deepEqual(zeroString, pin.zeroStringScenes, `p${pack} only the pinned scenes carry no text`);
  });

  test(`packs23 textaudit p${pack}: reachability — fraction of scene text on walked routes`, () => {
    const { maps, linked } = loadServed(pack);
    const { files, withSteps, visited } = routeVisitedScenes(pack);
    assert.equal(files, pin.routes.files, `p${pack} frozen route file census`);
    assert.equal(withSteps, pin.routes.withSteps, `p${pack} routes with steps`);
    assert.equal(visited.size, pin.routes.visitedScenes, `p${pack} visited-scene union`);
    let reach = 0;
    let tot = 0;
    for (const s of maps.scenes) {
      tot += s.strings.count;
      if (visited.has(s.id)) reach += s.strings.count;
    }
    assert.equal(tot, pin.sceneStrings, `p${pack} scene census`);
    assert.equal(reach, pin.routes.reachableStrings, `p${pack} reachable scene strings`);
    const pct = (100 * reach / tot).toFixed(1);
    assert.ok(reach > 0 && reach < tot, `p${pack} ${reach}/${tot} (${pct}%) scene strings on walked routes; remainder is untraveled dead content, not a defect`);
    assert.equal(Object.keys(linked.banks).length, pin.linkedBanks, `p${pack} linked-bank census (menu/shell text, reachable via menus)`);
  });
}
