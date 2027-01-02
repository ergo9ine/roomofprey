#!/usr/bin/env node
// Original linked bytes + reviewed ARM text layout versus the actual mounted
// popup painter. Records drawing calls, NOT native/system-font screen pixels.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readAssetVfs, nameHash } from './rop1-assets-fast-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { HOST_NAMES, createMiniExitDomFactory, createMiniExitHost, loadMiniExitModules, prepareOutcome } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { APPROVED_POPUP_TEXT_OVERRIDES } from '../../src/packs/rop1/domain/minigames/constants.js';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = x => createHash('sha256').update(x).digest('hex');
export const POPUP_CAUSE = 'P1-MINI-POPUP-SYSTEM-TEXT';
export function readMiniPopupContract(bytes) {
  const n = readReviewedNative(bytes), w = a => n.read(a, 4).readUInt32LE();
  const branch = (a, target) => { const v = w(a); assert.equal((v >>> 25) & 7, 5); assert.equal((a + 8 + ((v & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const [a, target] of [[0x56204, 0x5dcc0], [0x53a10, 0x5dc44], [0x53ab4, 0x5dc44],
    [0x53a44, 0x48efc], [0x53ae8, 0x48efc], [0x48f34, 0x48570], [0x488ec, 0x47a58], [0x48cd4, 0x47a58]]) branch(a, target);
  for (const [a, value] of [[0x56200, 0xe3a00002], [0x5394c, 0x93a0b010], [0x53a2c, 0xe3a03055],
    [0x53a28, 0xe3a0cffa], [0x48f2c, 0xe3a0c000], [0x4886c, 0xe353003b], [0x48ddc, 0xe282200f],
    [0x48a70, 0xe284300a], [0x48d50, 0xe28cc00b], [0x48910, 0xe2800007], [0x48944, 0xe3500000]])
    assert.equal(w(a), value, `Reviewed ARM ${a.toString(16)}`);
  assert.equal((0x561f8 + w(0x564a8)) >>> 0, 0x766b0);
  const filename = (0x766b0 + w(0x564b0)) >>> 0;
  assert.equal(n.read(filename, 13).toString('ascii'), 't/_T_M_TOUCH\0');
  const spans = [[0x5390c, 0x1fc], [0x561d0, 0x38], [0x48efc, 0x44], [0x48570, 0x970]];
  return { native_sha256: n.sha256, text_bank: 2, filename_address: filename,
    reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })),
    rules: ['DrawText3 calls AnchorH2 with left alignment, offset0 and byte cap1000; drawing stops at NUL',
      'Korean extent10/advance11, ASCII extent6/advance7, leading spaces skipped, wrap/newline advances15',
      'Semicolon is a line break, not a visible glyph; original bitmap tables draw individual pixels'] };
}

export function readMiniPopupTexts(vfs) {
  const record = readAssetVfs(vfs).find(r => r.hash === nameHash('t/_T_M_TOUCH')); assert.ok(record);
  const b = record.bytes; assert.equal(b.length, 448); assert.equal(b.readUInt16LE(), b.length); assert.equal(b.readUInt16LE(2), 20);
  const decoder = new TextDecoder('euc-kr', { fatal: true }), entries = []; let end = 44;
  for (let i = 0; i < 20; i++) {
    const start = b.readUInt16LE(4 + 2 * i); assert.equal(start, end);
    end = b.indexOf(0, start); assert.ok(end >= start);
    const bytes = b.subarray(start, end); entries.push({ id: i, offset: start, bytes, text: decoder.decode(bytes), sha256: sha(bytes) }); end++;
  }
  assert.equal(end, b.length);
  return { record: { index: record.index, size: record.size, sha256: record.sha256 }, entries };
}

// Independent CP949 encoder for declared approved corrections: a reverse
// table built with the platform TextDecoder('euc-kr') (never the port's
// layout function), so a declared entry's expectation is laid out from
// its corrected bytes with this tool's own bounded byte model.
let CP949_REV = null;
export function cp949BytesOfText(text) {
  if (!CP949_REV) {
    CP949_REV = new Map();
    const dec = new TextDecoder('euc-kr', { fatal: true });
    for (let b = 0x20; b <= 0x7e; b += 1) {
      const ch = String.fromCharCode(b);
      if (!CP949_REV.has(ch)) CP949_REV.set(ch, [b]);
    }
    for (let lead = 0x81; lead <= 0xfe; lead += 1) {
      for (let trail = 0x41; trail <= 0xfe; trail += 1) {
        if (trail === 0x7f) continue;
        let s;
        try { s = dec.decode(new Uint8Array([lead, trail])); }
        catch { continue; }
        if (s.length !== 1) continue;
        if (!CP949_REV.has(s)) CP949_REV.set(s, [lead, trail]);
      }
    }
  }
  const out = [];
  for (const ch of String(text)) {
    const bytes = CP949_REV.get(ch);
    if (!bytes) throw new Error(`cp949BytesOfText: unencodable ${JSON.stringify(ch)}`);
    out.push(...bytes);
  }
  return Buffer.from(out);
}

// Bounded to the actual popup corpus: no icons, color escapes, arbitrary text,
// center/right alignment, byte offsets or native heap reads are silently guessed.
export function layoutMiniPopupBytes(bytes, x = 80, y = 149, width = 85) {
  assert.ok(Number.isInteger(width) && width >= 11); assert.ok(bytes.length < 1000);
  const decoder = new TextDecoder('euc-kr', { fatal: true }), glyphs = [], lines = ['']; let pen = 0, row = 0, at = 0;
  while (at < bytes.length) {
    const b = bytes[at]; assert.ok(b !== 0 && ![38, 124, 123, 125, 36, 92].includes(b), 'Only reviewed popup corpus');
    const korean = Boolean(b & 128);
    if (korean) assert.ok(b >= 0xb0 && b <= 0xc8 && bytes[at + 1] >= 0xa1 && bytes[at + 1] <= 0xfe);
    else assert.ok(b >= 32 && b <= 126);
    if (b === 32 && pen === 0) { at++; continue; }
    if (pen + (korean ? 10 : 6) > width || b === 59) {
      row++; lines.push(''); pen = 0;
      if (b === 59) at++;
      continue;
    }
    const size = korean ? 2 : 1, ch = decoder.decode(bytes.subarray(at, at + size));
    glyphs.push({ byte_offset: at, ch, x: x + pen, y: y + 15 * row, ascii_baseline_delta: korean ? 0 : 2 });
    lines[row] += ch; pen += korean ? 11 : 7; at += size;
  }
  return { lines, glyphs, consumed_bytes: at };
}
export function nativeMiniPopupPlan(id, popup, texts) {
  assert.ok(Number.isInteger(id) && id >= 0 && id <= 6 && [0, 2, 3].includes(popup));
  const base = id < 5 ? id * 4 : 16, y = popup === 0 ? 137 : 170;
  return { box: [70, y, 100, popup === 0 ? 120 : 54], lines: [
    { text_id: base + popup, x: 80, y: y + 12, color: 'rgb(232,173,74)' },
    ...(popup === 0 ? [{ text_id: base + 1, x: 80, y: y + 60, color: 'rgb(255,255,255)' }] : []),
  ].map(l => ({ ...l, text: texts.entries[l.text_id].text, width: 85, ...layoutMiniPopupBytes(texts.entries[l.text_id].bytes, l.x, l.y) })) };
}

export async function replayMiniPopups(root, host, modules, texts) {
  const factory = createMiniExitDomFactory(root), rows = [];
  const cases = Array.from({ length: 7 }, (_, id) => [id, 'instructions'])
    .concat([0, 1, 2, 4, 5, 6].map(id => [id, 'success']), [2, 4, 5, 6].map(id => [id, 'failure']));
  for (const [id, outcome] of cases) {
    const arrowRecord = modules.assets.groupChildren(modules.manifest, 'p/RMGC')[4];
    const env = factory({ imageDims: new Map([[arrowRecord.src, { w: 9, h: 7 }]]) });
    const frames = [], owners = new WeakMap(), create = env.dom.document.createElement; let h;
    env.dom.document.createElement = tag => {
      const e = create(tag); if (tag === 'canvas') {
        const c = e.getContext('2d'), get = c.getImageData.bind(c); c.canvas = e; let frame;
        c.getImageData = (x, y, w, height) => {
          if (w === 100 && [120, 54].includes(height)) {
            frame = { box: [x, y, w, height], text: [], glyphs: [], glyph_pixels: 0, arrows: [] };
            frames.push(frame); owners.set(c, frame);
            // Synthetic white input to observe the production alpha path.
            // This call recorder does not claim to rasterize the composed UI.
            return { width: w, height, data: new Uint8ClampedArray(w * height * 4).fill(255) };
          }
          return get(x, y, w, height);
        };
        c.putImageData = (image, x, y) => {
          if (frame && x === frame.box[0] && y === frame.box[1]) frame.alpha_pixel = [...image.data.slice(0, 4)];
        };
        c.fillRect = (x, y, w, height) => {
          if (frame && w === 1 && height === 1) frame.glyph_pixels++;
        };
        c.fillText = (text, x, y, maxWidth) => { if (frame) frame.text.push({ text, x, y, maxWidth, color: c.fillStyle, font: c.font ?? null }); };
        c.drawImage = (image, x, y) => { if (frame && image.width === 9 && image.height === 7) frame.arrows.push({ x, y }); };
      } return e;
    };
    try {
      h = createMiniExitHost(host, modules, env, id, { nativeRgb565Presentation: false, beforeMount(c) {
        c.childItems = name => name === 'p/RMGC' ? [null, null, null, null, { url: arrowRecord.src, format: arrowRecord.format }] : [];
        c.bitmapFont = { ...modules.bitmapFont, drawGlyph(ctx, ch, x, y, color) {
          const owner = owners.get(ctx); if (owner) owner.glyphs.push({ ch, x, y, color });
          return modules.bitmapFont.drawGlyph(ctx, ch, x, y, color);
        } };
      } });
      env.dom.flushImages();
      // Decode/promise chain only, never an extra controller/game tick.
      for (let i = 0; i < 8; i++) await Promise.resolve();
      if (outcome !== 'instructions') prepareOutcome(h, id, outcome).finish();
      const popup = outcome === 'instructions' ? 0 : outcome === 'success' ? 2 : 3;
      assert.equal(h.mounted.session.popup, popup); frames.length = 0; h.advance(50);
      const actual = frames.at(-1); assert.ok(actual, 'Actual popup frame required');
      const expected = nativeMiniPopupPlan(id, popup, texts);
      // Declared approved differences (ROP1-B318/B319): expected glyphs for
      // those text_ids come from the tool's own byte model applied to the
      // CP949 bytes of the corrected string; every other line still
      // compares against VFS bytes.
      for (const l of expected.lines) {
        const d = (APPROVED_POPUP_TEXT_OVERRIDES ?? {})[l.text_id];
        if (d) {
          l.text = d.corrected;
          const laid = layoutMiniPopupBytes(cp949BytesOfText(d.corrected), l.x, l.y, l.width);
          l.lines = laid.lines;
          l.glyphs = laid.glyphs;
        }
      }
      assert.deepEqual(actual.box, expected.box, 'Geometry is a control, not this finding');
      assert.deepEqual(actual.alpha_pixel, [104, 112, 104, 255], 'Native alpha140 RGB565 arithmetic on supplied white');
      assert.equal(actual.text.length, 0, 'System font must never replace the original bitmap font');
      const expectedGlyphs = expected.lines.flatMap(l => l.glyphs.map(g => ({ ch: g.ch, x: g.x, y: g.y, color: l.color })));
      assert.deepEqual(actual.glyphs, expectedGlyphs, 'Every original glyph, color and H2 wrap position must match');
      const arrowY = expected.box[1] + expected.box[3] - 11 - (h.ctx.gameFrame % 6 === 1 ? 1 : 0);
      assert.deepEqual(actual.arrows, [{ x: 158, y: arrowY }], 'Actual shared arrow must draw for every family');
      const observations = expected.lines.map(line => {
        return { text_id: line.text_id, original_text: line.text, expected_lines: line.lines, expected_glyphs: line.glyphs.length,
          actual_glyphs: actual.glyphs.filter(g => g.color === line.color), system_text_call: false, missing_native_wrap: false,
          literal_semicolon: false, truncated_characters: 0 };
      });
      rows.push({ id, outcome, popup, original_entry: h.entry, actual_box: actual.box, bitmap_glyph_pixels: actual.glyph_pixels,
        alpha_pixel: actual.alpha_pixel, arrow: actual.arrows[0], observations });
    } finally { try { h?.close(); } finally { env.restore(); } }
  }
  return rows;
}

function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runMiniPopupAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const start = performance.now(), names = readdirSync(HERE).filter(n => /^(rop1-.*\.mjs|source-fingerprint\.mjs)$/.test(n)).sort();
  const hashes = names.map(n => sha(readFileSync(resolve(HERE, n)))), before = measureSource ? fingerprint(root) : null;
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), native = readMiniPopupContract(readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'));
  const texts = readMiniPopupTexts(readPack1ApkMember(apk, 'assets/data.vfs.mp3'));
  const constants = await import(pathToFileURL(resolve(root, 'src/packs/rop1/domain/minigames/constants.js')).href);
  // Declared approved differences (ROP1-B318/B319): bundled strings accept
  // exactly the APPROVED_POPUP_TEXT_OVERRIDES corrections, attributed.
  const expected = texts.entries.map(e => e.text);
  for (const [i, d] of Object.entries(constants.APPROVED_POPUP_TEXT_OVERRIDES ?? {})) {
    assert.equal(constants.INSTRUCTION_TEXTS[Number(i)], d.corrected, `Declared popup ${i} (${d.approved}) is truthful`);
    expected[Number(i)] = d.corrected;
  }
  assert.deepEqual([...constants.INSTRUCTION_TEXTS], expected, 'Source strings are a separate control');
  const host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES), modules = await loadMiniExitModules(root);
  const corpus = readVmCorpus(root, modules), rows = await replayMiniPopups(root, host, modules, texts), after = measureSource ? fingerprint(root) : null;
  const unchanged = names.every((n, i) => sha(readFileSync(resolve(HERE, n))) === hashes[i]) && sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))) === sha(apk);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged), obs = rows.flatMap(r => r.observations);
  const summary = { original_texts: texts.entries.length, text_data_differences: 0, mounted_popups: rows.length,
    observed_text_calls: obs.length, system_text_calls: obs.filter(o => o.system_text_call).length,
    missing_native_wrap: obs.filter(o => o.missing_native_wrap).length, literal_semicolon_calls: obs.filter(o => o.literal_semicolon).length,
    truncated_characters: obs.reduce((s, o) => s + o.truncated_characters, 0), bitmap_glyph_pixels: rows.reduce((s, r) => s + r.bitmap_glyph_pixels, 0) };
  return { schema_version: 1, pack: 1, audit_kind: 'original-mini-popup-text-and-mounted-painter-calls',
    status: sealed ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after,
    tools_unchanged: unchanged, tool_sha256: Object.fromEntries(names.map((n, i) => [n, hashes[i]])), apk_sha256: sha(apk), native,
    text_record: texts.record, host_function_lf_sha256: host.hashes_lf, corpus: { maps: corpus.maps, raw_map_digest: corpus.raw_map_digest },
    summary, causes: [], resolved_causes: [POPUP_CAUSE], rows,
    not_checked: ['Seventeen popups are earned through actual app/view UI controls after original room entry with supplied prior flags/items; not a fresh-game route',
      'Canvas call recording with supplied clock/DOM, original bitmap font and synthetic decoded arrow; no native CPU, Android or browser pixels',
      'Glyph coordinates/colors, alpha140 white-input result and arrow draw phase are checked; composed background and actual arrow pixels are certified only by the separate native CPU popup primitive audit',
      'Native text layout is a reviewed bounded model of this20-entry corpus, not arbitrary linked-text/H2/H3 parity',
      'No24-character truncation occurs for these original strings; do not report a hypothetical truncation as another bug',
      'Font choice, width compression and visible semicolons/wrapping are one missing bitmap-layout path, not24 independent bugs'], duration_ms: Math.round(performance.now() - start) };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const k = args[i]; if (!['--root', '--output'].includes(k) || seen.has(k) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(k); if (k === '--root') root = args[++i]; else output = args[++i];
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence');
  const r = await runMiniPopupAudit(root); if (output) writeFileSync(output, JSON.stringify(r, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(output ? { output, status: r.status, summary: r.summary, causes: r.causes, duration_ms: r.duration_ms } : r, null, 2));
  process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : r.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
