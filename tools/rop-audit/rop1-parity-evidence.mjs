// Independent saved-file checks. No game, Canvas, browser or native-code import.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { inflateSync } from 'node:zlib';
import { verifyPopupEvidenceProtocol } from './rop1-popup-evidence.mjs';
import { verifyLockEvidenceProtocol } from './rop1-lock-cpu-evidence.mjs';

export const digest = b => createHash('sha256').update(b).digest('hex');
export function createEvidenceBudget() {
  return { started: Date.now(), files: new Map(), raw_bytes: 0, decoded_bytes: 0, pairs: 0,
    decoded: new Map(), decode_cache_hits: 0,
    limits: { files: 8192, raw_bytes: 512 * 1024 * 1024, decoded_bytes: 768 * 1024 * 1024, pairs: 2048, wall_ms: 60000 } };
}
function checkpoint(budget) { assert.ok(Date.now() - budget.started <= budget.limits.wall_ms, 'Saved verification time budget'); }
function budgetRead(budget, base, path, expected, cap) {
  checkpoint(budget); path = containedFile(base, path);
  if (!budget.files.has(path)) {
    const size = lstatSync(path).size;
    assert.ok(budget.files.size < budget.limits.files && budget.raw_bytes + size <= budget.limits.raw_bytes, 'Saved evidence cumulative cap');
    budget.files.set(path, size); budget.raw_bytes += size;
  }
  const value = readEvidence(base, path, expected, cap); checkpoint(budget); return value;
}
function budgetDecode(budget, bytes) {
  checkpoint(budget);
  assert.ok(bytes.length >= 24);
  // Each caller still re-reads and hashes the saved bytes before this seam.
  // Reuse only byte-identical PNGs: never a pathname-only cache or a claim
  // that unsaved frames match. Resident decoded data remains under the cap.
  const key = digest(bytes), cached = budget.decoded.get(key);
  if (cached) { budget.decode_cache_hits++; return cached; }
  const size = bytes.readUInt32BE(16) * bytes.readUInt32BE(20) * 4;
  assert.ok(Number.isSafeInteger(size) && budget.decoded_bytes + size <= budget.limits.decoded_bytes, 'Saved decoded-byte cap');
  const value = decodePng(bytes); checkpoint(budget);
  budget.decoded_bytes += size; budget.decoded.set(key, value); return value;
}
export function containedFile(base, path) {
  base = realpathSync(resolve(base)); path = resolve(path);
  const rel = relative(base, path);
  assert.ok(rel && !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep), 'Evidence outside owned job directory');
  assert.ok(lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink(), 'Regular evidence file required');
  assert.equal(realpathSync(path), path, 'Evidence link/reparse target');
  return path;
}
export function readEvidence(base, path, expected, cap = 64 * 1024 * 1024) {
  path = containedFile(base, path);
  assert.ok(lstatSync(path).size <= cap, 'Evidence size cap');
  const bytes = readFileSync(path);
  if (expected !== undefined) { assert.match(expected, /^[0-9a-f]{64}$/); assert.equal(digest(bytes), expected, 'Evidence SHA changed'); }
  return { path, bytes, pin: { path, bytes: bytes.length, sha256: digest(bytes) } };
}
function crc32(b) {
  let c = 0xffffffff;
  for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); }
  return (c ^ 0xffffffff) >>> 0;
}
// Deliberately independent of the worker's Canvas/PNG exporter. Strict 8-bit
// RGB/RGBA noninterlaced PNG only; unsupported formats remain unverified.
export function decodePng(bytes) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length >= 45 && bytes.length <= 8 * 1024 * 1024);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  let at = 8, header, ended = false, idatStarted = false, idatEnded = false;
  const payload = [];
  while (at < bytes.length) {
    assert.ok(at + 12 <= bytes.length);
    const n = bytes.readUInt32BE(at), end = at + n + 12;
    assert.ok(end <= bytes.length);
    const type = bytes.toString('ascii', at + 4, at + 8), data = bytes.subarray(at + 8, at + 8 + n);
    assert.match(type, /^[A-Za-z]{4}$/); assert.equal(type[2], type[2].toUpperCase());
    assert.ok(!['acTL', 'fcTL', 'fdAT'].includes(type), 'Animated PNG needs a separate frame decoder');
    assert.equal(crc32(bytes.subarray(at + 4, at + 8 + n)), bytes.readUInt32BE(at + 8 + n), 'PNG CRC');
    if (!header) {
      assert.equal(type, 'IHDR'); assert.equal(n, 13);
      header = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), channels: data[9] === 2 ? 3 : data[9] === 6 ? 4 : 0 };
      assert.ok(header.width > 0 && header.height > 0 && header.width * header.height <= 1024 * 1024);
      assert.equal(data[8], 8); assert.ok(header.channels); assert.deepEqual([...data.subarray(10)], [0, 0, 0]);
    } else {
      assert.notEqual(type, 'IHDR', 'Duplicate PNG header');
      if (type === 'IDAT') { assert.ok(!idatEnded); idatStarted = true; payload.push(data); }
      else {
        if (idatStarted) idatEnded = true;
        if (type === 'IEND') { assert.equal(n, 0); assert.ok(idatStarted); ended = true; at = end; break; }
        assert.ok(type[0] === type[0].toLowerCase(), 'Unknown critical PNG chunk');
        assert.notEqual(type, 'tRNS', 'Transparency chunk requires a separate decoder');
      }
    }
    at = end;
  }
  assert.ok(ended); assert.equal(at, bytes.length, 'Trailing PNG bytes');
  const { width, height, channels } = header, stride = width * channels, expected = height * (stride + 1);
  const packed = Buffer.concat(payload), inflated = inflateSync(packed, { maxOutputLength: expected, info: true });
  assert.equal(inflated.engine.bytesWritten, packed.length, 'Trailing compressed PNG data');
  const raw = inflated.buffer; assert.equal(raw.length, expected);
  const scan = Buffer.alloc(height * stride), rgba = Buffer.alloc(width * height * 4);
  const paeth = (a, b, c) => { const p = a + b - c, x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c); return x <= y && x <= z ? a : y <= z ? b : c; };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]; assert.ok(filter <= 4, 'PNG filter');
    for (let x = 0; x < stride; x++) {
      const p = y * stride + x, a = x >= channels ? scan[p - channels] : 0, b = y ? scan[p - stride] : 0, c = y && x >= channels ? scan[p - stride - channels] : 0;
      scan[p] = (raw[y * (stride + 1) + x + 1] + [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][filter]) & 255;
    }
  }
  for (let p = 0; p < width * height; p++) {
    scan.copy(rgba, p * 4, p * channels, p * channels + 3);
    rgba[p * 4 + 3] = channels === 4 ? scan[p * channels + 3] : 255;
  }
  return { width, height, rgba };
}
export function pixelDifference(a, b) {
  assert.equal(a.length, b.length); assert.equal(a.length % 4, 0);
  let rgba = 0, rgb565 = 0, alpha = 0;
  for (let p = 0; p < a.length; p += 4) {
    if (a[p] !== b[p] || a[p + 1] !== b[p + 1] || a[p + 2] !== b[p + 2] || a[p + 3] !== b[p + 3]) rgba++;
    if ((a[p] >> 3) !== (b[p] >> 3) || (a[p + 1] >> 2) !== (b[p + 1] >> 2) || (a[p + 2] >> 3) !== (b[p + 2] >> 3) || a[p + 3] !== b[p + 3]) rgb565++;
    if (a[p + 3] !== b[p + 3]) alpha++;
  }
  return { rgba_different_pixels: rgba, rgb565_different_pixels: rgb565, alpha_different_pixels: alpha };
}
// Numeric saved-pixel classification, not a claim about display, cursors or
// production causes. It never masks pixels or changes comparison acceptance.
export function analyzeRgb565Representation(nativeRgba, webRgba, width, height) {
  assert.ok(Number.isSafeInteger(width) && width > 0 && Number.isSafeInteger(height) && height > 0
    && Number.isSafeInteger(width * height) && width * height <= 1024 * 1024, 'Representation dimensions');
  assert.ok(Buffer.isBuffer(nativeRgba) && Buffer.isBuffer(webRgba), 'Representation RGBA buffers');
  assert.equal(nativeRgba.length, width * height * 4); assert.equal(webRgba.length, nativeRgba.length);
  let rgba = 0, rgb565 = 0, alpha = 0, maxChannel = 0, canonicalMismatches = 0, opaquePair = true, bounds = null;
  for (let p = 0; p < nativeRgba.length; p += 4) {
    let different = false;
    for (let c = 0; c < 4; c++) {
      const d = Math.abs(nativeRgba[p + c] - webRgba[p + c]);
      maxChannel = Math.max(maxChannel, d); different ||= d !== 0;
    }
    if (different) {
      rgba++;
      const i = p / 4, x = i % width, y = Math.floor(i / width);
      if (!bounds) bounds = [x, y, x, y];
      else { bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y);
        bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y); }
    }
    if ((nativeRgba[p] >> 3) !== (webRgba[p] >> 3) || (nativeRgba[p + 1] >> 2) !== (webRgba[p + 1] >> 2)
      || (nativeRgba[p + 2] >> 3) !== (webRgba[p + 2] >> 3) || nativeRgba[p + 3] !== webRgba[p + 3]) rgb565++;
    if (nativeRgba[p + 3] !== webRgba[p + 3]) alpha++;
    if (nativeRgba[p] !== Math.round((nativeRgba[p] >> 3) * 255 / 31)
      || nativeRgba[p + 1] !== Math.round((nativeRgba[p + 1] >> 2) * 255 / 63)
      || nativeRgba[p + 2] !== Math.round((nativeRgba[p + 2] >> 3) * 255 / 31)) canonicalMismatches++;
    opaquePair &&= nativeRgba[p + 3] === 255 && webRgba[p + 3] === 255;
  }
  const classification = rgba === 0 ? 'EXACT_RGBA8'
    : rgb565 === 0 && opaquePair && canonicalMismatches === 0
      ? 'SAME_RGB565_BUCKET_RGBA8_DIFFERENCE' : 'UNCLASSIFIED_RGBA8_DIFFERENCE';
  return { rgba_different_pixels: rgba, rgb565_different_pixels: rgb565, alpha_different_pixels: alpha,
    rgba_max_channel_delta: maxChannel, difference_bounds: bounds,
    native_canonical_expansion_mismatches: canonicalMismatches, opaque_pair: opaquePair, classification,
    cursor_contamination: 'NOT_ASSESSED', physical_display: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN' };
}
export function inspectTerminal(t, worker, argv) {
  assert.ok(t && [0, 1].includes(t.exit_code), 'Integer worker comparison exit required');
  assert.equal(t.primary_wait, 0); assert.equal(t.signal, null);
  for (const key of ['assignedBeforeResume', 'resumed', 'fullRaw']) assert.equal(t[key], true, key);
  assert.equal(t.overflow, false); assert.equal(t.spawn_error, null); assert.equal(t.setup_error, null);
  assert.deepEqual(t.errors, []); assert.deepEqual(t.stop_reasons, []);
  assert.equal(t.cleanup.status, 'OBSERVED_SETTLED');
  assert.equal(t.cleanup.zero_query.activeProcesses, 0); assert.equal(t.cleanup.zero_query.assignedProcesses, 0);
  assert.deepEqual(t.cleanup.zero_query.livePids, []);
  for (const k of ['rawReadersSettled', 'watchdogSettled', 'jobClosed']) assert.equal(t.cleanup[k], true);
  assert.deepEqual(t.cleanup.close_errors, []); assert.equal(t.worker, worker); assert.deepEqual(t.worker_argv, argv);
  return t.exit_code;
}
export function verifySavedPictures(result, directory, budget = createEvidenceBudget()) {
  const shots = [], pins = [], used = new Set();
  let visits = 0;
  function visit(v, depth = 0) {
    checkpoint(budget); assert.ok(depth <= 32 && ++visits <= 100000, 'Saved JSON traversal cap');
    if (!v || typeof v !== 'object') return;
    if (typeof v.original === 'string' && typeof v.web === 'string' && typeof v.original_sha256 === 'string' && typeof v.web_sha256 === 'string') {
      const key = v.original + '\0' + v.web; assert.ok(!used.has(key), 'Duplicate picture pair'); used.add(key);
      assert.ok(++budget.pairs <= budget.limits.pairs, 'Saved pair cap');
      const a = budgetRead(budget, directory, v.original, v.original_sha256, 8 * 1024 * 1024), b = budgetRead(budget, directory, v.web, v.web_sha256, 8 * 1024 * 1024);
      const n = budgetDecode(budget, a.bytes), w = budgetDecode(budget, b.bytes); assert.deepEqual([n.width, n.height], [w.width, w.height]);
      const representation = analyzeRgb565Representation(n.rgba, w.rgba, n.width, n.height);
      pins.push(a.pin, b.pin); shots.push({ index: v.index, label: v.label, native: a.path, web: b.path, width: n.width, height: n.height,
        rgba_different_pixels: representation.rgba_different_pixels, rgb565_different_pixels: representation.rgb565_different_pixels,
        alpha_different_pixels: representation.alpha_different_pixels, representation });
      return;
    }
    if (Array.isArray(v)) for (const row of v) visit(row, depth + 1); else for (const row of Object.values(v)) visit(row, depth + 1);
  }
  visit(result.cases ?? result.rows ?? result.screenshots ?? []);
  for (const pin of pins) budgetRead(budget, directory, pin.path, pin.sha256, 8 * 1024 * 1024);
  return { shots, pins, verified_png_pairs: shots.length, all_frames_independently_verified: false,
    physical_android_rgba: 'NOT_PROVEN', scope: 'Every saved pair checked; missing/unsaved frames provide no pixel credit. PNG RGB565 packing is a control, not native framebuffer identity.' };
}

export function verifyMiniFrameEvidence(result, directory, pictures, budget = createEvidenceBudget()) {
  if (result.audit_kind !== 'original-arm-mini-input-earned-frame-comparison') return { applicable: false, all_frames_independently_verified: false };
  let frames = 0, rgbaDifferences = 0, rgb565Differences = 0, stateMatches = 0, rgbaMatches = 0, rgb565Matches = 0;
  const inputPins = [];
  for (const c of result.cases) {
    const artifact = result.native_artifacts.filter(a => a.case === c.plan.name); assert.equal(artifact.length, 1);
    checkpoint(budget); const raw = budgetRead(budget, directory, artifact[0].path, artifact[0].sha256);
    inputPins.push(raw.pin); const native = JSON.parse(raw.bytes);
    assert.equal(native.status, 'CALLS_RETURNED'); assert.equal(native.error, null);
    assert.deepEqual(native.runtime_before, native.runtime_after);
    const observations = native.observations, captures = []; let reads = [];
    for (const o of observations) {
      if (o.read || o.read_heap) reads.push(o);
      if (o.frame) { assert.equal(reads.length, 3); captures.push({ o, reads }); reads = []; }
    }
    assert.equal(reads.length, 0); assert.equal(captures.length, c.rows.length);
    assert.ok(captures.length > 0);
    // --all-shots is required to close this declared component frame domain.
    assert.equal(c.screenshots.length, captures.length, 'Unsaved mini frames remain unverified');
    const caseCounts = { frames: 0, observed_state_equal: 0, equal_frames: 0, exported_rgba_control_equal: 0, differing_frame_pixels: 0, exported_rgba_control_differing_frame_pixels: 0 };
    for (let i = 0; i < captures.length; i++) {
      checkpoint(budget);
      const { o, reads: r } = captures[i], row = c.rows[i];
      assert.equal(row.label, o.frame); assert.equal(r[0].read.symbol, '_iCurMiniIdx');
      assert.equal(r[0].read.size, 1); assert.match(r[0].hex, /^[0-9a-f]{2}$/);
      assert.equal(Buffer.from(r[0].hex, 'hex').readInt8(), c.plan.id, 'Native owner changed');
      assert.equal(r[1].read_heap.symbol, '_iIDMiniInfo'); assert.equal(r[1].allocation_size, 24);
      const layouts = [['_iIDMiniBreak', 68, 12], ['_iIDMiniDry', 392, 165], ['_iIDMiniPuz', 10, 10], ['_iIDMiniSla', 26, 26], ['_iIDMiniLock', 8, 7], ['_iIDMiniLock', 8, 7], ['_iIDMiniLock', 8, 7]];
      const [symbol, extent, length] = layouts[c.plan.id];
      assert.equal(r[2].read_heap.symbol, symbol); assert.equal(r[2].allocation_size, extent);
      for (const [v, size, allocation] of [[r[1], 13, 24], [r[2], length, extent]]) {
        assert.match(v.hex, new RegExp('^[0-9a-f]{' + size * 2 + '}$'));
        assert.equal(v.read_heap.size, size); assert.equal(v.read_heap.allocation_size, allocation);
        assert.ok(Number.isSafeInteger(v.pointer) && v.pointer >= 0x30000000 && v.pointer + allocation <= 0x34000000);
      }
      const info = Buffer.from(r[1].hex, 'hex'), data = Buffer.from(r[2].hex, 'hex'), state = { id: c.plan.id, popup: info.readInt8(12) };
      if (c.plan.id === 0) Object.assign(state, { selected: data[1], counters: [...data.subarray(2, 8)] });
      else if (c.plan.id === 1) Object.assign(state, { selected: data[0], heat: Array.from({ length: 6 }, (_, k) => Number(data.readBigInt64LE(8 + 8 * k))), stages: Array.from({ length: 6 }, (_, k) => data.readInt8(158 + k)), decayDelay: Array.from({ length: 6 }, (_, k) => Number(data.readBigInt64LE(56 + 8 * k))) });
      else if (c.plan.id === 2) state.board = [...data.subarray(0, 9)];
      else if (c.plan.id === 3) Object.assign(state, { selectedLayer: data[0], positions: [0, 1, 2].map(k => ({ x: data.readInt16LE(2 + 2 * k), y: data.readInt16LE(8 + 2 * k) })), limits: [0, 1, 2].map(k => ({ x: data.readInt16LE(14 + 2 * k), y: data.readInt16LE(20 + 2 * k) })) });
      else Object.assign(state, { selectedDigit: data[0], digits: [...data.subarray(1, 4)] });
      assert.deepEqual(row.native_state, state, 'Raw native heap projection');
      const differing = Object.keys(state).filter(k => JSON.stringify(state[k]) !== JSON.stringify(row.web_state[k]));
      assert.deepEqual(row.differing_state_fields, differing);
      if (!differing.length) { stateMatches++; caseCounts.observed_state_equal++; }
      assert.deepEqual([o.width, o.height, o.format], [240, 400, 'RGB565LE']);
      const compressed = Buffer.from(o.deflate_base64, 'base64'), decoded = inflateSync(compressed, { maxOutputLength: 192000, info: true });
      assert.equal(decoded.engine.bytesWritten, compressed.length, 'Trailing native compressed data');
      const framebuffer = decoded.buffer;
      assert.equal(framebuffer.length, 192000); assert.equal(digest(framebuffer), o.sha256);
      const shot = c.screenshots.find(s => s.index === i); assert.ok(shot); assert.equal(shot.label, row.label);
      const a = budgetDecode(budget, budgetRead(budget, directory, shot.original, shot.original_sha256, 8 * 1024 * 1024).bytes);
      const b = budgetDecode(budget, budgetRead(budget, directory, shot.web, shot.web_sha256, 8 * 1024 * 1024).bytes);
      assert.deepEqual([a.width, a.height, b.width, b.height], [240, 400, 240, 400]);
      for (let p = 0; p < 96000; p++) {
        const v = framebuffer.readUInt16LE(p * 2), q = p * 4;
        assert.equal(a.rgba[q], Math.round((v >>> 11) * 255 / 31));
        assert.equal(a.rgba[q + 1], Math.round(((v >>> 5) & 63) * 255 / 63));
        assert.equal(a.rgba[q + 2], Math.round((v & 31) * 255 / 31)); assert.equal(a.rgba[q + 3], 255);
      }
      const delta = pixelDifference(a.rgba, b.rgba);
      assert.equal(row.different_pixels, delta.rgb565_different_pixels);
      assert.equal(row.exported_rgba_control.different_pixels, delta.rgba_different_pixels);
      assert.equal(pictures.shots.find(s => s.native === shot.original)?.rgba_different_pixels, delta.rgba_different_pixels);
      frames++; rgbaDifferences += delta.rgba_different_pixels; rgb565Differences += delta.rgb565_different_pixels;
      caseCounts.frames++; caseCounts.differing_frame_pixels += delta.rgb565_different_pixels; caseCounts.exported_rgba_control_differing_frame_pixels += delta.rgba_different_pixels;
      if (!delta.rgb565_different_pixels) { rgb565Matches++; caseCounts.equal_frames++; }
      if (!delta.rgba_different_pixels) { rgbaMatches++; caseCounts.exported_rgba_control_equal++; }
    }
    for (const [key, value] of Object.entries(caseCounts)) if (Object.hasOwn(c.summary ?? {}, key)) assert.equal(c.summary[key], value, 'Mini case counter ' + key);
  }
  assert.ok(frames > 0, 'No empty mini PASS');
  assert.equal(frames, result.summary.frames);
  for (const [key, value] of Object.entries({ observed_state_equal: stateMatches, equal_frames: rgb565Matches, exported_rgba_control_equal: rgbaMatches, differing_frame_pixels: rgb565Differences, exported_rgba_control_differing_frame_pixels: rgbaDifferences }))
    if (Object.hasOwn(result.summary, key)) assert.equal(result.summary[key], value, 'Mini total counter ' + key);
  assert.equal(result.status, rgb565Differences || stateMatches !== frames ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', 'Mini verdict rederived from saved evidence');
  for (const pin of inputPins) budgetRead(budget, directory, pin.path, pin.sha256);
  return { applicable: true, all_frames_independently_verified: true, frames, rgba_different_frame_pixels: rgbaDifferences, rgb565_different_frame_pixels: rgb565Differences, inputPins,
    raw_native_command_ledger: 'WORKER_CHECKED_NOT_INDEPENDENTLY_REDERIVED', physical_android_rgba: 'NOT_PROVEN' };
}

/** Raw ARM framebuffer + exact native PNG + web PNG, not worker counters. */
export function verifyPopupFrameEvidence(result, directory, pictures, budget = createEvidenceBudget()) {
  if (result.audit_kind !== 'original-arm-mini-popup-primitive-frame-comparison') return { applicable: false, all_frames_independently_verified: false };
  assert.equal(result.schema_version, 1); assert.equal(result.pack, 1);
  assert.equal(result.full_pack_parity, 'NOT_PROVEN'); assert.equal(result.all_shots, true);
  assert.deepEqual(result.failures, []); assert.equal(result.sealed, true);
  assert.equal(result.native_unchanged, true); assert.equal(result.screenshots_unchanged, true);
  assert.equal(result.native_artifacts.length, 7);
  const nativeById = new Map(), inputPins = [];
  for (const artifact of result.native_artifacts) {
    assert.ok(Number.isInteger(artifact.id) && artifact.id >= 0 && artifact.id <= 6 && !nativeById.has(artifact.id));
    const raw = budgetRead(budget, directory, artifact.path, artifact.sha256);
    inputPins.push(raw.pin); nativeById.set(artifact.id, JSON.parse(raw.bytes));
  }
  const protocol = verifyPopupEvidenceProtocol(result, nativeById, { checkpoint: () => checkpoint(budget) });
  assert.equal(protocol.frames.length, 105); assert.equal(pictures.shots.length, 105);
  let different = 0, rgbaDifferent = 0, alphaDifferent = 0, equal = 0, rgbaEqual = 0;
  for (let i = 0; i < protocol.frames.length; i++) {
    checkpoint(budget);
    const f = protocol.frames[i], row = result.rows[i], s = row.screenshots, fb = f.framebuffer;
    assert.ok(Buffer.isBuffer(fb)); assert.equal(fb.length, 192000);
    assert.equal(s.index, i); assert.equal(s.label, f.label);
    const a = budgetDecode(budget, budgetRead(budget, directory, s.original, s.original_sha256, 8 * 1024 * 1024).bytes);
    const b = budgetDecode(budget, budgetRead(budget, directory, s.web, s.web_sha256, 8 * 1024 * 1024).bytes);
    assert.deepEqual([a.width, a.height, b.width, b.height], [240, 400, 240, 400]);
    let nonOpaque = 0, max = 0; const bounds = [240, 400, -1, -1], first = [], bands = { top: 0, picture: 0, version: 0, prompt: 0, bottom: 0 };
    for (let p = 0; p < 96000; p++) {
      const v = fb.readUInt16LE(p * 2), q = p * 4;
      assert.ok(a.rgba[q] === Math.round((v >>> 11) * 255 / 31)
        && a.rgba[q + 1] === Math.round(((v >>> 5) & 63) * 255 / 63)
        && a.rgba[q + 2] === Math.round((v & 31) * 255 / 31) && a.rgba[q + 3] === 255, 'Native PNG expansion');
      const packed = ((b.rgba[q] >> 3) << 11) | ((b.rgba[q + 1] >> 2) << 5) | (b.rgba[q + 2] >> 3);
      if (b.rgba[q + 3] !== 255) nonOpaque++;
      if (v === packed && b.rgba[q + 3] === 255) continue;
      const x = p % 240, y = Math.floor(p / 240);
      bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y); bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
      const delta = Math.max(Math.abs((v >>> 11) - (packed >>> 11)), Math.abs(((v >>> 5) & 63) - ((packed >>> 5) & 63)), Math.abs((v & 31) - (packed & 31)));
      max = Math.max(max, delta); bands[y < 75 ? 'top' : y < 245 ? 'picture' : y < 285 ? 'version' : y < 330 ? 'prompt' : 'bottom']++;
      if (first.length < 6) first.push({ x, y, expected565: v, actual565: packed, delta });
    }
    const delta = pixelDifference(a.rgba, b.rgba);
    const observed = pictures.shots.find(p => p.index === i && p.native === s.original && p.web === s.web);
    assert.ok(observed); for (const key of Object.keys(delta)) assert.equal(observed[key], delta[key]);
    const expected = { different_pixels: delta.rgb565_different_pixels, non_opaque_pixels: nonOpaque, max_component_delta: max,
      bounds: delta.rgb565_different_pixels ? bounds : null, bands, first, native_sha256: digest(fb), rgba_sha256: digest(b.rgba) };
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(row[key], value, 'Popup independently derived ' + key);
    different += delta.rgb565_different_pixels; rgbaDifferent += delta.rgba_different_pixels; alphaDifferent += delta.alpha_different_pixels;
    if (!delta.rgb565_different_pixels) equal++; if (!delta.rgba_different_pixels) rgbaEqual++;
  }
  const counts = { cases: 105, equal, differing_frame_pixels: different, screenshot_pairs: 105, png_files: 210 };
  for (const [key, value] of Object.entries(counts)) assert.equal(result.summary[key], value, 'Popup independently derived summary ' + key);
  assert.equal(result.status, different ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH');
  for (const pin of inputPins) budgetRead(budget, directory, pin.path, pin.sha256);
  return { applicable: true, all_frames_independently_verified: true, frames: 105, rgb565_different_frame_pixels: different,
    rgba_different_frame_pixels: rgbaDifferent, alpha_different_frame_pixels: alphaDifferent, rgb565_equal_frames: equal, rgba_equal_frames: rgbaEqual,
    inputPins, raw_native_command_ledger: 'INDEPENDENTLY_REDERIVED_FIXED_POPUP_PROTOCOL', input_counts: protocol.counts,
    audited_frame_domain: 'EXPLICIT_POPUP_PRIMITIVES_ON_SYNTHETIC_BACKGROUND_ONLY', full_pack_parity: 'NOT_PROVEN', physical_android_rgba: 'NOT_PROVEN' };
}

/** Independent saved lock owner/heap/565/PNG controls. No native execution. */
export function verifyLockFrameEvidence(result, directory, pictures, budget = createEvidenceBudget(), { expectedRuntime } = {}) {
  if (result.audit_kind !== 'actual-arm-lock-touch-key-hold-process-render') return { applicable: false, all_frames_independently_verified: false };
  assert.equal(result.all_shots, true, 'All lock PNGs required');
  assert.equal(result.source_sealed, true); assert.equal(result.native_unchanged, true);
  assert.equal(result.reused_native_audit, null, 'Fresh native lock admission only');
  assert.equal(result.web_view_control, null, 'No counterfactual web in accepted lock domain');
  assert.deepEqual(result.failures, []);
  assert.ok(Array.isArray(result.native_jobs) && result.native_jobs.length === 9);
  const natives = new Map(), inputPins = [];
  for (const artifact of result.native_jobs) {
    assert.ok(artifact.plan?.name && !natives.has(artifact.plan.name), 'Distinct lock native artifact');
    const raw = budgetRead(budget, directory, artifact.path, artifact.sha256);
    inputPins.push(raw.pin); natives.set(artifact.plan.name, JSON.parse(raw.bytes));
  }
  const protocol = verifyLockEvidenceProtocol(result, natives, { checkpoint: () => checkpoint(budget), expectedRuntime });
  assert.equal(protocol.frames.length, 615); assert.equal(pictures.shots.length, 615);
  const counts = () => ({ frames: 0, state_equal: 0, pixel_equal: 0, different_pixels: 0,
    exported_rgba_control_equal: 0, exported_rgba_max_channel_delta: 0 });
  const totals = counts(), perCase = result.cases.map(counts);
  let rgbaDifferent = 0, alphaDifferent = 0, pngBytes = 0;
  const pngBytesByCase = result.cases.map(() => 0);
  for (const f of protocol.frames) {
    checkpoint(budget);
    const c = result.cases[f.case_index], row = c.rows[f.frame_index], s = c.screenshots[f.frame_index];
    assert.deepEqual(row.native_before_render, f.before_render, 'Raw lock pre-render state');
    assert.deepEqual(row.native_after_render, f.after_render, 'Raw lock post-render state');
    const web = row.web;
    assert.ok(web && Object.keys(web).length === 2 && Number.isInteger(web.selectedDigit)
      && Array.isArray(web.digits) && web.digits.length === 3 && web.digits.every(d => Number.isInteger(d)), 'Web lock state shape');
    const stateEqual = web.selectedDigit === f.after_render.selectedDigit
      && JSON.stringify(web.digits) === JSON.stringify(f.after_render.digits);
    assert.equal(row.state_equal, stateEqual, 'Lock state verdict rederived');
    assert.equal(row.native_repeat_in_render, f.after_render.counter >= 0
      && JSON.stringify(f.before_render.digits) !== JSON.stringify(f.after_render.digits), 'Lock native repeat state');
    const fb = f.framebuffer;
    const nativePng = budgetRead(budget, directory, s.original, s.original_sha256, 8 * 1024 * 1024);
    const webPng = budgetRead(budget, directory, s.web, s.web_sha256, 8 * 1024 * 1024);
    assert.equal(s.original_bytes, nativePng.bytes.length); assert.equal(s.web_bytes, webPng.bytes.length);
    pngBytes += nativePng.bytes.length + webPng.bytes.length;
    pngBytesByCase[f.case_index] += nativePng.bytes.length + webPng.bytes.length;
    const a = budgetDecode(budget, nativePng.bytes), b = budgetDecode(budget, webPng.bytes);
    assert.deepEqual([a.width, a.height, b.width, b.height], [240, 400, 240, 400]);
    const bounds = [240, 400, -1, -1], first = [], bands = { top: 0, picture: 0, version: 0, prompt: 0, bottom: 0 };
    let nonOpaque = 0, max = 0, rgbaMax = 0, packedDifferent = 0, rgbaDifferentPixels = 0, alphaDifferentPixels = 0;
    for (let p = 0; p < 96000; p++) {
      const v = fb.readUInt16LE(p * 2), q = p * 4;
      // Every pixel still checked exactly; a failed expansion throws only on
      // the first offending pixel. Combining the channel censuses here avoids
      // a second whole-frame pass without relaxing any metric or tolerance.
      if (!(a.rgba[q] === Math.round((v >>> 11) * 255 / 31)
        && a.rgba[q + 1] === Math.round(((v >>> 5) & 63) * 255 / 63)
        && a.rgba[q + 2] === Math.round((v & 31) * 255 / 31) && a.rgba[q + 3] === 255)) assert.fail('Lock native PNG expansion');
      rgbaMax = Math.max(rgbaMax, Math.abs(a.rgba[q] - b.rgba[q]), Math.abs(a.rgba[q + 1] - b.rgba[q + 1]),
        Math.abs(a.rgba[q + 2] - b.rgba[q + 2]), 255 - b.rgba[q + 3]);
      if (a.rgba[q] !== b.rgba[q] || a.rgba[q + 1] !== b.rgba[q + 1] || a.rgba[q + 2] !== b.rgba[q + 2] || b.rgba[q + 3] !== 255) rgbaDifferentPixels++;
      if (b.rgba[q + 3] !== 255) alphaDifferentPixels++;
      const packed = ((b.rgba[q] >> 3) << 11) | ((b.rgba[q + 1] >> 2) << 5) | (b.rgba[q + 2] >> 3);
      if (b.rgba[q + 3] !== 255) nonOpaque++;
      if (v === packed && b.rgba[q + 3] === 255) continue;
      packedDifferent++;
      const x = p % 240, y = Math.floor(p / 240);
      bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y); bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
      const delta = Math.max(Math.abs((v >>> 11) - (packed >>> 11)), Math.abs(((v >>> 5) & 63) - ((packed >>> 5) & 63)), Math.abs((v & 31) - (packed & 31)));
      max = Math.max(max, delta); bands[y < 75 ? 'top' : y < 245 ? 'picture' : y < 285 ? 'version' : y < 330 ? 'prompt' : 'bottom']++;
      if (first.length < 6) first.push({ x, y, expected565: v, actual565: packed, delta });
    }
    const delta = { rgba_different_pixels: rgbaDifferentPixels, rgb565_different_pixels: packedDifferent, alpha_different_pixels: alphaDifferentPixels };
    const observed = pictures.shots.find(p => p.index === f.index && p.native === s.original && p.web === s.web);
    assert.ok(observed); for (const key of Object.keys(delta)) assert.equal(observed[key], delta[key]);
    const expected = { different_pixels: delta.rgb565_different_pixels, non_opaque_pixels: nonOpaque, max_component_delta: max,
      bounds: delta.rgb565_different_pixels ? bounds : null, bands, first, native_sha256: digest(fb), rgba_sha256: digest(b.rgba) };
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(row[key], value, 'Lock independently derived ' + key);
    assert.deepEqual(row.exported_rgba_control, { different_pixels: delta.rgba_different_pixels, max_channel_delta: rgbaMax });
    for (const aggregate of [totals, perCase[f.case_index]]) {
      aggregate.frames++; aggregate.state_equal += Number(stateEqual);
      aggregate.pixel_equal += Number(delta.rgb565_different_pixels === 0); aggregate.different_pixels += delta.rgb565_different_pixels;
      aggregate.exported_rgba_control_equal += Number(delta.rgba_different_pixels === 0);
      aggregate.exported_rgba_max_channel_delta = Math.max(aggregate.exported_rgba_max_channel_delta, rgbaMax);
    }
    rgbaDifferent += delta.rgba_different_pixels; alphaDifferent += delta.alpha_different_pixels;
  }
  for (let i = 0; i < perCase.length; i++) for (const [key, value] of Object.entries(perCase[i]))
    assert.equal(result.cases[i].summary[key], value, 'Lock independently derived case summary ' + key);
  function checkCoverage(v, frames, indices, pngBytes) {
    for (const [key, value] of Object.entries({ expected_frames: frames, observed_frames: frames, expected_indices: indices,
      exported_indices: indices, screenshot_pairs: frames, png_files: 2 * frames, png_bytes: pngBytes, complete: true, all_raw_frames_exported: true }))
      assert.deepEqual(v?.[key], value, 'Lock independently derived capture coverage ' + key);
  }
  for (let i = 0; i < perCase.length; i++) {
    assert.equal(result.cases[i].capture_policy, 'all-scheduled-raw-lock-frames');
    const indices = protocol.frames.filter(f => f.case_index === i).map(f => f.index);
    checkCoverage(result.cases[i].capture_coverage, perCase[i].frames, indices, pngBytesByCase[i]);
  }
  checkCoverage(result.capture_coverage, 615, protocol.frames.map(f => f.index), pngBytes);
  const nativeBytes = inputPins.reduce((n, p) => n + p.bytes, 0), recordedBudget = result.capture_coverage.evidence_budget;
  for (const [key, value] of Object.entries({ native_json_bytes: nativeBytes, png_bytes: pngBytes, raw_bytes: nativeBytes + pngBytes,
    decoded_png_bytes: 472320000, decoded_native_rgb565_bytes: 118080000, files: 1239, pairs: 615, within_limits: true,
    raw_limit_bytes: 536870912, decoded_limit_bytes: 805306368, files_limit: 8192, pairs_limit: 2048, png_file_limit_bytes: 8388608 }))
    assert.equal(recordedBudget?.[key], value, 'Lock independently derived recorded budget ' + key);
  for (const [key, value] of Object.entries({ plans: 9, completed: 9, ...totals }))
    assert.equal(result.summary[key], value, 'Lock independently derived total summary ' + key);
  assert.equal(result.status, totals.state_equal === 615 && !totals.different_pixels ? 'CHECKED_DOMAINS_MATCH' : 'DIFFERENCES_FOUND');
  for (const pin of inputPins) budgetRead(budget, directory, pin.path, pin.sha256);
  return { applicable: true, all_frames_independently_verified: true, frames: 615,
    rgb565_different_frame_pixels: totals.different_pixels, rgba_different_frame_pixels: rgbaDifferent, alpha_different_frame_pixels: alphaDifferent,
    rgb565_equal_frames: totals.pixel_equal, rgba_equal_frames: totals.exported_rgba_control_equal, observed_state_equal: totals.state_equal,
    inputPins, input_counts: protocol.counts, raw_native_command_ledger: 'INDEPENDENTLY_REDERIVED_FIXED_LOCK_PROTOCOL',
    runtime_inventory_admission: protocol.runtime_inventory_admission,
    audited_frame_domain: 'SUPPLIED_LOCK_ENTRY_FIXED_NINE_HOLD_RELEASE_PLANS_ONLY', full_pack_parity: 'NOT_PROVEN', physical_android_rgba: 'NOT_PROVEN' };
}
