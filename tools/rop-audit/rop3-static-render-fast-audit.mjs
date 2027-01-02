#!/usr/bin/env node

// Directly reviewed ARM call semantics. No native CPU, browser or raster oracle.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';
import { nativeAnaAnswer, rawStream } from './rop3-ana-fast-audit.mjs';
import { loadOriginalArt } from './rop3-digi-grasp-render-fast-audit.mjs';
import { recordingContext } from './rop2-primitive-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost, loadRop3AuditHostModules, readRop3HostSources, rop3SourceTexts } from './rop3-gauge-clock-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const CAL = 'i/MGR_MINI_01', LIGHT = 'i/MGR_MINI_02', PUZZLE = 'i/MGR_MINI_11', RULE = 'i/MGR_MINI_12', GUI = 'i/MGR_GUI', TIMER = 'i/MGR_TIMER';
const SLOTS = [1, 2, 3, 11, 12], sha = (b) => createHash('sha256').update(b).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const STATIC_ART_PINS = Object.freeze([
  { name: CAL, file: '0094-06f94bcf.bin', children: 2, sha256: '5d28e359d98ffdd5a4d6d7dc7feecc6a038f263db726f1d96d39aa808b892c29' },
  { name: LIGHT, file: '0095-06f94bd0.bin', children: 4, sha256: '79a38bba58ae8534a10a022452ab051e50d2fdd278717f3cfb554b31a9d89fdb' },
  { name: PUZZLE, file: '0100-06f94bf0.bin', children: 8, sha256: '70da446531270e43a108b74f80b0d4d179551f1fc66c51b7434c371d672b06e8' },
  { name: RULE, file: '0101-06f94bf1.bin', children: 1, grouped: true, sha256: '23969352bc9ce1491750e06e5d0c848f6909d326692033f09375a116867be370' },
  { name: GUI, file: '0082-ec20aea7.bin', children: 31, sha256: 'c1f26087b6f1bedde40ce1fb85ac7a1d9923115352713e9c61ecee58082afb6a' },
  { name: TIMER, file: '0110-77ebb8a3.bin', children: 2, sha256: 'ae9b50fcd30ed5cf4d1dbf077d9d7427b51c91fdd7f13ee7a87c5f2ba35c52bf' },
]);

export function readStaticContract(bytes) {
  const native = readReviewedRop3Native(bytes), word = (a) => native.read(a, 4).readUInt32LE();
  for (const [a, w] of [
    [0x78e30, 0xe3a01012], [0x78e74, 0xebff8c55], [0x78ea0, 0x03a01005], [0x78ea8, 0xebff855b],
    [0x78f18, 0x03a01005], [0x78f28, 0xebff853b], [0x78f38, 0xe2466051], [0x78f98, 0xe2455044],
    [0x78fb0, 0xe3510063], [0x78fc4, 0xe3a0c009], [0x78fcc, 0xebff8512], [0x7924c, 0x1a00007d],
    [0x79310, 0xebff8a92], [0x79408, 0xebff8af0], [0x79438, 0xe58dc000], [0x7943c, 0xebff83f6],
    [0x79550, 0xebff8a02], [0x79554, 0xeaffff46], [0x797ac, 0xe3a0e011], [0x797bc, 0xe2433047],
    [0x797d0, 0xebff8311], [0x79810, 0x1afffff7], [0x7989c, 0xe58d2024], [0x798d0, 0xebff89be],
    [0x79904, 0xe2433052], [0x7990c, 0xe24bb069], [0x79938, 0xe0633152], [0x79a08, 0xebff88d4],
    [0x79a90, 0xebff88b2], [0x79ccc, 0xebff81d2], [0x79ce4, 0xe3580006], [0x79d20, 0xe3a03017],
    [0x79d64, 0xebff1169], [0x79d7c, 0xebff1042], [0x79da4, 0xebfffe2e], [0x79dbc, 0xebfffe28],
    [0x79de4, 0xebfffde9], [0x79e08, 0xeafffde0], [0x7da60, 0xe3a00001], [0x7d8d8, 0xe3a00000],
  ]) assert.equal(word(a), w, 'Reviewed static rendering instruction @' + a.toString(16));
  for (const [literal, target] of [
    [0x79570, 0xa815c], [0x79568, 0xa8160], [0x79574, 0xa8164], [0x79578, 0xa8162],
    [0x79580, 0xa8166], [0x79584, 0xa8168], [0x79e1c, 0xa816c], [0x79e20, 0xa8178],
    [0x78ec4, 0xbcba8], [0x78ff4, 0xbcba8], [0x7958c, 0xbcba8], [0x50eb4, 0xbcba8],
  ]) assert.equal(word(0xa6900 + word(literal)), target, 'Reviewed GOT target');
  const text = (literal) => native.read(0xa6900 + native.read(literal, 4).readInt32LE(), 32).toString('ascii').split('\0')[0];
  assert.equal(text(0x50eb8), GUI); assert.equal(text(0x7e8b0), TIMER);
  assert.equal(word(0x79e24), 0x2e8ba2e9, 'Counter strip signed division by11');
  const shorts = (a, count) => Array.from({ length: count }, (_, i) => native.read(a + i * 2, 2).readInt16LE());
  const units = Array.from({ length: 4 }, (_, i) => [...native.read(0xa04b4 + i * 6, 6)]);
  const stamps = Array.from({ length: 17 }, (_, i) => [...native.read(0xa03a4 + i * 16, 16)]);
  assert.ok(units.flat().every((i) => i < 17)); assert.ok(stamps.flat().every((b) => b === 0 || b === 1));
  return { native, monthX: shorts(0xa815c, 2), monthY: shorts(0xa8160, 1)[0],
    day: shorts(0xa8162, 4), lightX: shorts(0xa816c, 5), lightY: shorts(0xa8178, 5),
    units, stamps, starts: Array.from({ length: 6 }, (_, i) => [...native.read(0xa04cc + i * 9, 9)]),
    counterColors: [word(0x79e2c), word(0x79e30)], arrowColor: word(0x79e38) };
}
const goodCode = (a) => Array.isArray(a) && a.length === 4 && a.every((d) => Number.isInteger(d) && d >= 0 && d <= 9) && a[0] <= 1;
function validTiles(a) {
  if (!Array.isArray(a) || a.length !== 9 || !same([...a].sort((x, y) => x - y), [0, 1, 2, 3, 4, 5, 6, 7, 99])) throw new RangeError('Reviewed puzzle permutation');
}
export function imageBox(images, src, child, x, y, anchor = 9, clip = null) {
  const im = images[src]?.[child]; assert.ok(im, 'Original image dimensions required');
  const [sx, sy, w, h] = clip || [0, 0, im.width, im.height];
  assert.ok([sx, sy, w, h, x, y, anchor].every(Number.isInteger));
  assert.ok(sx >= 0 && sy >= 0 && w > 0 && h > 0 && sx + w <= im.width && sy + h <= im.height);
  if (anchor & 0x10) x -= w >> 1; else if (anchor & 0x20) x -= w;
  if (anchor & 2) y -= h >> 1; else if (anchor & 4) y -= h;
  return { src, child, sx, sy, w, h, x, y };
}
// The shipped build's _isTouchPhone (0xb3357) is 1, so the default (non-variant)
// expectations use the touch GUI child 28; the keypad child 5 stays a checked variant.
export const SHIPPED_TOUCH = true;
// The LCD is RGB565: DM_FillRectRGB stores the 565-packed colour.
const q565 = (css) => { const n = parseInt(String(css).slice(1), 16), r = (n >> 19) & 31, g = (n >> 10) & 63, b = (n >> 3) & 31;
  return `#${(((r << 3) | (r >> 2)) << 16 | ((g << 2) | (g >> 4)) << 8 | ((b << 3) | (b >> 2))).toString(16).padStart(6, '0')}`; };
const fill565 = (list) => list.map((f) => ({ ...f, color: q565(f.color) }));
export function nativeExitImage(images, touch = false) {
  assert.equal(typeof touch, 'boolean');
  return imageBox(images, GUI, touch ? 28 : 5, 240, 400, 0x24);
}
export function nativeCalendarImages(answer, c, images, touch = false) {
  if (!goodCode(answer)) throw new RangeError('Reviewed four-digit calendar answer');
  const [b0, b1, b2, b3] = answer, strip = images[CAL][1], w = strip.width / 10, out = [];
  if (b0 !== 0) out.push(imageBox(images, CAL, 1, 120 + c.monthX[0], 200 + c.monthY, 9, [w * b0, 0, w, strip.height]));
  // The nonzero arm branches BACK to79274: b1 is still drawn after b0.
  out.push(imageBox(images, CAL, 1, 120 + c.monthX[1], 200 + c.monthY, 9, [w * b1, 0, w, strip.height]));
  const n = b2 * 10 + b3 - 1, row = Math.trunc(n / 7), col = n - row * 7;
  out.push(imageBox(images, CAL, 0, 120 + c.day[0] + c.day[1] * col, 200 + c.day[2] + c.day[3] * row));
  out.push(nativeExitImage(images, touch)); return out;
}
export function generatedCalendarCodes() {
  const out = [];
  for (let a = 0; a <= 1; a += 1) for (let b = 0; b <= 9; b += 1) {
    if (a === 0 ? b === 0 : b !== 0 && b !== 2) continue;
    const forced = a === 0 && b === 1 ? 2 : a === 0 && b === 2 ? 1 : a === 1 && b === 2 ? 0 : a === 1 && b === 0 ? 2 : null;
    for (let d = 0; d <= 2; d += 1) for (let e = 0; e <= (d === 2 ? 8 : 9); e += 1) {
      const code = [a, b, d, e]; if (new Set(code).size !== 4 || (forced !== null && d !== forced)) continue;
      const prefix = [a, a ? b : b - 1, ...(forced === null ? [d] : []), e];
      assert.deepEqual(nativeAnaAnswer(rawStream(prefix).rng), code, 'Every declared code has a native RNG witness'); out.push(code);
    }
  }
  return out;
}
export function nativePuzzleImages(tiles, images, touch = false) {
  validTiles(tiles);
  return [nativeExitImage(images, touch), ...tiles.flatMap((v, i) => v === 99 ? [] : [imageBox(images, PUZZLE, v, 52 + (i % 3) * 45, 119 + Math.floor(i / 3) * 45)])];
}
export function nativeRuleImages(images, touch = false) {
  return [imageBox(images, RULE, 0, 120, 200, 0x12), nativeExitImage(images, touch)];
}
function validateLight(s) {
  if (!Number.isInteger(s.variant) || s.variant < 0 || s.variant > 3 || !Number.isInteger(s.combo) || s.combo < 0 || s.combo > 5
    || !Number.isInteger(s.mask) || s.mask < 0 || s.mask > 65535 || !Number.isInteger(s.attempts) || s.attempts < 0 || s.attempts > 5
    || !['play', 'success', 'failure'].includes(s.popup)) throw new RangeError('Reviewed Light domain');
}
export function nativeLightStep(s, key, c) {
  validateLight(s); assert.equal(s.popup, 'play'); const r = { ...s };
  if (key === -4) r.combo = (r.combo + 1) % 6;
  else if (key === -3) r.combo = (r.combo + 5) % 6;
  else if (key === -5) {
    const stamp = c.stamps[c.units[r.variant][r.combo]].reduce((n, b, i) => n | b << i, 0);
    r.mask ^= stamp; if (r.attempts > 0) r.attempts -= 1;
    r.popup = r.mask === 65535 ? 'success' : r.attempts === 0 ? 'failure' : 'play';
  } else throw new RangeError('Graph uses only reviewed LEFT/RIGHT/OK');
  return r;
}
export function lightReachableGraph(c, variant) {
  const first = { variant, mask: 0, attempts: 5, combo: 0, popup: 'play' }; validateLight(first);
  const nodes = [{ state: first, parent: -1, key: null }], seen = new Set([JSON.stringify(first)]); let edges = 0;
  for (let at = 0; at < nodes.length; at += 1) {
    if (nodes[at].state.popup !== 'play') continue;
    for (const key of [-3, -4, -5]) {
      const next = nativeLightStep(nodes[at].state, key, c), id = JSON.stringify(next); edges += 1;
      if (!seen.has(id)) { seen.add(id); nodes.push({ state: next, parent: at, key }); }
    }
    if (nodes.length > 4 * 64 * 6 * 6) throw new Error('Light state graph did not close');
  }
  const route = (popup) => {
    let at = nodes.findIndex((n) => n.state.popup === popup); assert.ok(at >= 0, 'Native terminal reachable: ' + popup);
    const keys = []; while (nodes[at].parent !== -1) { keys.push(nodes[at].key); at = nodes[at].parent; } return keys.reverse();
  };
  return { nodes, edges, routes: { success: route('success'), failure: route('failure') } };
}
export function nativeLightImages(s, c, images) {
  validateLight(s);
  const out = [imageBox(images, LIGHT, 0, 120, 129, 0x11)];
  for (let i = 0; i < 16; i += 1) if ((s.mask >>> i) & 1) out.push(imageBox(images, LIGHT, 1, 120 + c.lightX[i % 4], 200 + c.lightY[Math.floor(i / 4)]));
  const strip = images[TIMER][1], w = strip.width / 11;
  out.push(imageBox(images, TIMER, 1, 38, 95, 9, [0, 0, w, strip.height]));
  out.push(imageBox(images, TIMER, 1, 38 + w, 95, 9, [w * s.attempts, 0, w, strip.height]));
  for (let unit = 0; unit < 6; unit += 1) for (let bit = 0; bit < 16; bit += 1) {
    const child = c.stamps[c.units[s.variant][unit]][bit] ? 3 : 2;
    out.push(imageBox(images, LIGHT, child, 120 + c.lightX[4] + 7 + 23 * unit + 4 * (bit % 4), 200 + c.lightY[4] + 3 + 4 * Math.floor(bit / 4)));
  }
  return out;
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export function nativeLightCounterFills(attempts, c) {
  if (!Number.isInteger(attempts) || attempts < 0 || attempts > 5) throw new RangeError('Reviewed attempt range');
  // Inner solid fills only; Constant_drawRoundRect backing is a separate diagnostic.
  return Array.from({ length: 5 }, (_, i) => ({ x: 38 + i * 12, y: 112, w: 11, h: 2, color: hex(c.counterColors[i < attempts ? 0 : 1]) }));
}
export function nativeLightArrows(combo, c) {
  if (!Number.isInteger(combo) || combo < 0 || combo > 5) throw new RangeError('Reviewed combo range');
  const out = [], bx = 120 + c.lightX[4] + 23 * combo, by = 200 + c.lightY[4];
  const fill = (x, y, w, color) => out.push({ x, y, w, h: 1, color });
  for (const [x, y, left] of [[bx, by + 7, true], [bx + 25, by + 7, false]]) {
    for (let i = 0; i < 4; i += 1) fill(x + (left ? 3 - i : 0), y + i, i + 1, '#ffffff');
    for (let i = 0; i < 3; i += 1) fill(x + (left ? 1 + i : 0), y + 4 + i, 3 - i, '#ffffff');
  }
  for (const [x, y, upper] of [[bx + 9, by - 8, true], [bx + 9, by + 23, false]]) {
    for (let i = 0; i < 6; i += 1) fill(x + (upper ? i : 5 - i), y + i, upper ? 11 - i * 2 : 1 + i * 2, hex(c.arrowColor));
  }
  return out;
}
export function webStaticContent(painter, state, art, omit = []) {
  // MiniGame_Render common frame (black clear, room image, 60 % dim, imb back,
  // GameFrame_drawTimer) and DrawPopUp leaf ops are outside the selected content.
  const isCommon = (d) => (d.k === 'fill' && d.x === 0 && d.y === 0 && d.w === 240 && d.h === 400) || (d.k === 'fillA' && d.alphaPct === 60)
    || (d.k === 'img' && (d.src === 'room' || d.src === 'imb' || /^i\/IMG_MINI_B_/.test(d.src))) || d.src === 'i/MGR_MINI_POP'
    || (d.k === 'fillA' && d.alphaPct === 90) || (d.k === 'fill' && d.w === 146 && d.h === 1) || ['roomTimer', 'color', 'text', 'textOutline', 'dnArrow', 'blendFill'].includes(d.k); // blendFill: DM_FillRectBlendingRGB3 backing (excluded scope)
  const p = painter.describeRoP3MinigameDraw(state), r = recordingContext(), known = new Set(Object.values(art.images).flat()), originalDraw = r.ctx.drawImage;
  r.ctx.drawImage = function (im, ...args) {
    assert.ok(known.has(im), 'Selected original art required'); assert.equal(this.globalAlpha, 1); assert.equal(this.globalCompositeOperation, 'source-over');
    originalDraw.call(this, im, ...args);
  };
  Object.defineProperty(r.ctx, 'filter', { get: () => 'none', set: (v) => assert.equal(v, 'none', 'New pixel filter needs review') });
  painter.paintRoP3Minigame(r.ctx, { ...p, draws: p.draws.filter((d) => !isCommon(d) && !omit.includes(d.k)) }, art); r.assertBalanced();
  const images = [], fills = [], other = [];
  for (const call of r.calls) {
    if (call.kind === 'image') {
      const im = art.images[call.src]?.[call.child]; assert.ok(im); const a = call.args;
      assert.ok(a.length === 2 || a.length === 8, 'New image transform needs review');
      if (a.length === 8) assert.deepEqual(a.slice(6), a.slice(2, 4), 'Only unscaled clips reviewed');
      images.push(a.length === 2 ? imageBox(art.images, call.src, call.child, ...a) : imageBox(art.images, call.src, call.child, a[4], a[5], 9, a.slice(0, 4)));
    } else if (call.kind === 'fill') {
      assert.equal(call.alpha, 1, 'Selected fill alpha requires review');
      assert.equal(call.composite, 'source-over', 'Selected fill blending requires review');
      fills.push({ x: call.x, y: call.y, w: call.w, h: call.h, color: call.color });
    }
    else other.push(call);
  }
  return { images, fills, other };
}
export function solvePuzzleStarts(starts) {
  starts.forEach(validTiles); const goal = [0, 1, 2, 3, 4, 5, 6, 7, 99], keyOf = (a) => a.join(',');
  const goalKey = keyOf(goal), pending = new Set(starts.map(keyOf)), seen = new Map([[goalKey, null]]), queue = [goal];
  pending.delete(goalKey);
  for (let at = 0; at < queue.length && pending.size; at += 1) {
    const board = queue[at], blank = board.indexOf(99), parent = keyOf(board);
    for (const i of [blank - 3, blank + 3, blank - 1, blank + 1]) {
      if (i < 0 || i >= 9 || (Math.abs(i - blank) === 1 && Math.floor(i / 3) !== Math.floor(blank / 3))) continue;
      const next = [...board]; [next[i], next[blank]] = [next[blank], next[i]]; const id = keyOf(next);
      if (seen.has(id)) continue;
      seen.set(id, { next: parent, key: String(blank + 1) }); queue.push(next); pending.delete(id);
    }
    if (seen.size > 181440) throw new Error('Puzzle reachability exceeded reviewed parity class');
  }
  assert.equal(pending.size, 0, 'Every original initial board must be solved by legal keys');
  return starts.map((board) => { const route = []; let at = keyOf(board); while (at !== goalKey) { const edge = seen.get(at); route.push(edge.key); at = edge.next; } return route; });
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
export function inspectMiniArtLoader(source, extraSources = []) {
  const texts = rop3SourceTexts(source, extraSources), functions = [];
  for (const text of texts) {
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (n.type === 'FunctionDeclaration') functions.push({ name: n.id?.name, node: n, text });
      for (const v of Object.values(n)) { if (Array.isArray(v)) v.forEach((x) => x?.type && visit(x)); else if (v?.type) visit(v); }
    };
    visit(parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  }
  const found = functions.filter(({ name }) => name === 'ensureRoP3MiniArt');
  assert.equal(found.length, 1);
  const records = [], calls = new Set();
  const scan = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression') {
      const name = node.callee?.name;
      if (name) calls.add(name);
      if (name === 'loadRecord' && node.arguments[0]?.type === 'Literal') records.push(node.arguments[0].value);
      if (name === 'loadRop3MiniRecord' && node.arguments[2]?.type === 'Literal') records.push(node.arguments[2].value);
    }
    for (const v of Object.values(node)) { if (Array.isArray(v)) v.forEach((x) => x?.type && scan(x)); else if (v?.type) scan(v); }
  };
  scan(found[0].node);
  // The modular loader delegates the sprite atlas to loadRop3MiniSpriteArt;
  // its literal record is part of the same mount, not a dynamic branch.
  for (const fn of functions) {
    if (!fn.name || fn.name === 'ensureRoP3MiniArt' || !calls.has(fn.name)) continue;
    scan(fn.node);
  }
  return { sha256: sha(found[0].text.slice(...found[0].node.range).replace(/\r\n/g, '\n')), literal_records: [...new Set(records)], scope: 'AST inspection only; dynamic branches and async fetch not executed' };
}
async function census(root, load) {
  const [{ loadRoP3Scenario }, { decodeRoP3FunctionChunk }] = await Promise.all([load('src/packs/rop3/domain/scenario.js'), load('src/packs/rop3/domain/opcode.js')]);
  const data = loadRoP3Scenario(JSON.parse(readFileSync(resolve(root, 'public/assets3/maps.json'))));
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets3/manifest.json'))), sites = []; let chunks = 0;
  for (const [scene, room] of data.byScene) for (const chunk of room.functions.chunks) {
    chunks += 1;
    for (const op of decodeRoP3FunctionChunk(chunk.hex)) {
      if (op.opcode !== 23 || !SLOTS.includes(op.operands[0])) continue;
      const name = 'ms/SCR_M_' + String(scene).padStart(2, '0'), rec = manifest.records.find((r) => r.name === name); assert.ok(rec);
      const file = String(rec.index).padStart(4, '0') + '-' + rec.hash + '.bin', raw = readFileSync(resolve(root, '.analysis/rop3/analysis/records', file));
      assert.equal(sha(raw), rec.sha256); assert.equal(raw.length, rec.size);
      const code = Buffer.from(chunk.hex, 'hex'), at = raw.indexOf(code); assert.ok(at >= 0 && raw.indexOf(code, at + 1) === -1);
      sites.push({ scene, room: room.roomId, chunk: chunk.id, offset: op.offset, record_offset: at + op.offset, operands: [...op.operands], file, sha256: rec.sha256 });
    }
  }
  return { chunks, sites, scope: 'Static original-record sites, not full-story reachability' };
}
function* permutations() {
  const a = [0, 1, 2, 3, 4, 5, 6, 7, 99];
  for (;;) {
    yield [...a]; let i = a.length - 2; while (i >= 0 && a[i] >= a[i + 1]) i -= 1;
    if (i < 0) return;
    let j = a.length - 1; while (a[j] <= a[i]) j -= 1; [a[i], a[j]] = [a[j], a[i]];
    for (let lo = i + 1, hi = a.length - 1; lo < hi; lo += 1, hi -= 1) [a[lo], a[hi]] = [a[hi], a[lo]];
  }
}
const lightView = (s) => ({ variant: s.variant, mask: s.mask ?? s.bulbs.reduce((m, b, i) => m | b << i, 0), attempts: s.attempts, combo: s.combo, popup: s.popup });
const puzzleView = (s) => ({ tiles: [...s.tiles], popup: s.popup });
function puzzleKey(s, key) {
  if (key === null) return s;
  const i = Number(key) - 1, blank = s.tiles.indexOf(99);
  assert.ok(i >= 0 && i < 9 && (Math.abs(i - blank) === 3 || (Math.abs(i - blank) === 1 && Math.floor(i / 3) === Math.floor(blank / 3))));
  const tiles = [...s.tiles]; [tiles[i], tiles[blank]] = [tiles[blank], tiles[i]];
  return { ...s, tiles, popup: tiles.every((v, at) => at === 0 || tiles[at - 1] < v) ? 'success' : 'play' };
}

export async function runStaticRenderAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-minigame-fast-audit.mjs', 'rop3-ana-fast-audit.mjs', 'rop3-digi-grasp-render-fast-audit.mjs',
    'rop3-gauge-clock-fast-audit.mjs', 'rop2-primitive-fast-audit.mjs', 'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((f) => resolve(HERE, f))];
  const hashes = files.map((f) => sha(readFileSync(f))), c = readStaticContract(readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')));
  const art = loadOriginalArt(root, STATIC_ART_PINS), load = (f) => import(pathToFileURL(resolve(root, f)).href);
  const [rules, painter, artContract, nativeMg] = await Promise.all(['src/packs/rop3/domain/minigames/index.js', 'src/packs/rop3/presentation/render/minigame.js',
    'src/packs/rop3/domain/minigames/contract.js', 'src/packs/rop3/domain/minigames/native.js'].map(load));
  const hostSources = readRop3HostSources(root), host = extractGaugeHost(hostSources), loader = inspectMiniArtLoader(hostSources);
  const hostModules = await loadRop3AuditHostModules(load);
  const live = createRop3MiniHost(host, rules, painter, artContract, hostModules), scripts = await census(root, load), checks = [], traces = [];
  const check = (id, scope) => {
    const row = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(row);
    return (expected, actual, detail = () => ({})) => { row.cases += 1; if (same(expected, actual)) return; row.mismatches += 1;
      if (row.samples.length < 2) row.samples.push({ ...detail(), expected, actual }); };
  };
  const tables = check('static-coordinate-tables', 'All7 calendar and10 Light signed table entries, directly GOT-resolved');
  const original = [...c.monthX, c.monthY, ...c.day, ...c.lightX, ...c.lightY], g = artContract.GEO;
  const port = [g.calStripX1, g.calStripX0, g.calStripY, g.calDayFirstX, g.calDayGapX, g.calDayFirstY, g.calDayGapY, ...g.lightX, ...g.lightY];
  assert.equal(port.length, original.length); original.forEach((v, i) => tables(v, port[i], () => ({ index: i })));
  const codes = generatedCalendarCodes(), months = check('calendar-month', 'All118 distinct native-generatable answers, each with a direct RNG witness; month clips only');
  const days = check('calendar-day-control', 'Same118 answers, day image source and coordinates; excludes unverified blend-mode3 pixels');
  for (const answer of codes) {
    const state = rules.createMiniGame(1, { answer }), expected = nativeCalendarImages(answer, c, art.images, SHIPPED_TOUCH), actual = webStaticContent(painter, state, art).images;
    months(expected.filter((i) => i.src === CAL && i.child === 1), actual.filter((i) => i.src === CAL && i.child === 1), () => ({ answer }));
    days(expected.filter((i) => i.src === CAL && i.child === 0), actual.filter((i) => i.src === CAL && i.child === 0), () => ({ answer }));
  }
  const exits = check('peek-puzzle-exit-image', 'Calendar/Rule/Puzzle x native keypad/touch GUI child5/28; actual default web renderer, NOT touch input automation');
  for (const slot of [1, 11, 12]) for (const touch of [false, true]) {
    const state = rules.createMiniGame(slot, { answer: codes[0], rng: () => 0 });
    exits([nativeExitImage(art.images, touch)], webStaticContent(painter, state, art).images.filter((i) => i.src === GUI), () => ({ slot, touch }));
  }
  const rule = check('rule-board', 'One117x162 board centered with anchor0x12; not a second copy at Y+0x24');
  rule(nativeRuleImages(art.images, SHIPPED_TOUCH).filter((i) => i.src === RULE), webStaticContent(painter, rules.createMiniGame(12), art).images.filter((i) => i.src === RULE));
  const peekKeys = check('peek-clr-control', 'Slots1/12 x275 signed keys; CLR success/failure asymmetry; family reducer only, no VM return');
  for (const slot of [1, 12]) for (const key of [...Array.from({ length: 272 }, (_, i) => i - 16), -9999, -2147483648, 2147483647]) {
    const s = rules.createMiniGame(slot, { answer: codes[0] });
    if (key === -16) nativeMg.nativeArms.exitMiniGame(s, s.slot === 1 ? 1 : 0);
    const exit = s.done ? { success: !!s.success } : null;
    peekKeys(key === -16 ? { success: slot === 1 } : null, exit, () => ({ slot, key }));
  }
  const puzzle = check('puzzle-all-permutation-content', 'All9! valid boards, GUI exit followed by8 nonblank tile image calls; includes the unreachable parity class as render inputs');
  const tiles = check('puzzle-grid-control', 'Same9! boards, only exact3x3 grid calls; extra off-grid image remains a mismatch in the full-content check');
  const grid = (i) => i.src === PUZZLE && [52, 97, 142].includes(i.x) && [119, 164, 209].includes(i.y);
  const basePuzzle = rules.createMiniGame(11, { rng: () => 0 });
  for (const board of permutations()) {
    const expected = nativePuzzleImages(board, art.images, SHIPPED_TOUCH), actual = webStaticContent(painter, { ...basePuzzle, tiles: board, popup: 'play' }, art).images;
    puzzle(expected, actual, () => ({ board })); tiles(expected.filter(grid), actual.filter(grid), () => ({ board }));
  }
  const panel = check('light-panel', 'Four initial variants: child0 at centerX120/Y129 with anchor0x11');
  const bulbs = check('light-reachable-bulbs', 'Every unique reachable Light state incl result frames; selected child1 calls only');
  const lightFrame = check('light-reachable-images', 'Same reachable states; panel, lit bulbs,2 attempt digits,96 combination pixels; call boxes only');
  const thumbnails = check('light-combination-previews', 'Four variant banks x6 sixteen-bit previews, whole96-child call list per variant');
  const digits = check('light-attempt-digits', 'Four variants x attempts0..5: two9x14 clips of TIMER child1');
  const bars = check('light-attempt-fill', 'Same24 cases: five11x2 inner fills; rounded backings excluded');
  const arrows = check('light-selector-arrows', 'Four variants x6 positions,26 native solid row fills; frame/background outlines excluded');
  const edges = check('light-reachable-key-control', 'All LEFT/RIGHT/OK edges leaving reachable PLAY states, actual family reducer');
  const graphs = [], lightState = (s) => ({ ...rules.createMiniGame(s.variant < 2 ? 2 : 3, { rng: () => s.variant }),
    ...s, bulbs: Array.from({ length: 16 }, (_, i) => (s.mask >> i) & 1) });
  for (let variant = 0; variant < 4; variant += 1) {
    const graph = lightReachableGraph(c, variant); graphs.push(graph);
    const initial = graph.nodes[0].state, expected = nativeLightImages(initial, c, art.images), actual = webStaticContent(painter, lightState(initial), art).images;
    panel(expected.filter((i) => i.src === LIGHT && i.child === 0), actual.filter((i) => i.src === LIGHT && i.child === 0), () => ({ variant }));
    thumbnails(expected.filter((i) => i.src === LIGHT && i.child >= 2), actual.filter((i) => i.src === LIGHT && i.child >= 2), () => ({ variant }));
    for (const { state: s } of graph.nodes) {
      const expectedImages = nativeLightImages(s, c, art.images), web = webStaticContent(painter, lightState(s), art);
      bulbs(expectedImages.filter((i) => i.src === LIGHT && i.child === 1), web.images.filter((i) => i.src === LIGHT && i.child === 1), () => s);
      lightFrame(expectedImages, web.images, () => s);
      if (s.popup === 'play') for (const key of [-3, -4, -5]) {
        const webState = lightState(s); delete webState.mask; nativeMg.nativeArms.keyProcLight(webState, key);
        edges(lightView(nativeLightStep(s, key, c)), lightView(webState), () => ({ ...s, key }));
      }
    }
    for (let value = 0; value <= 5; value += 1) {
      const attemptsState = graph.nodes.find((n) => n.state.attempts === value)?.state;
      assert.ok(attemptsState, 'Counter value has a reachable witness');
      const web = webStaticContent(painter, lightState(attemptsState), art);
      digits(nativeLightImages(attemptsState, c, art.images).filter((i) => i.src === TIMER), web.images.filter((i) => i.src === TIMER), () => ({ variant, attempts: value }));
      bars(fill565(nativeLightCounterFills(value, c)), fill565(web.fills).filter((f) => f.y >= 111 && f.y <= 114 && f.x >= 37 && f.x < 100 && f.w === 11 && f.h === 2) /* fillFg rounded backing excluded */, () => ({ variant, attempts: value }));
      const selectionState = graph.nodes.find((n) => n.state.combo === value).state, selected = webStaticContent(painter, lightState(selectionState), art, ['rect']); // DM_DrawRectRGB frame: excluded scope
      arrows(fill565(nativeLightArrows(value, c)), fill565(selected.fills).filter((f) => f.h === 1 && f.w <= 11 && !(f.y >= 111 && f.y <= 114)) /* attempt-bar rounded backing excluded */, () => ({ variant, combo: value }));
    }
  }
  const hostState = check('actual-host-static-state', 'Three calendars, Rule, six original Puzzle solutions and eight Light success/failure routes; one key per50ms frame');
  const hostImages = check('actual-host-static-images', 'Same real host/painter routes, selected original image calls; no popup/GUI chrome other than specific exit icon');
  const routes = [
    ...[[0, 1, 2, 3], [1, 0, 2, 3], [1, 2, 0, 3]].map((answer) => ({ slot: 1, ctx: { answer }, keys: ['ArrowRight', 'Enter'] })),
    { slot: 12, ctx: {}, keys: ['ArrowRight', 'Enter'] },
    ...solvePuzzleStarts(c.starts).map((keys, variant) => ({ slot: 11, ctx: { rng: () => variant }, variant, keys })),
    ...graphs.flatMap((g, variant) => Object.entries(g.routes).map(([outcome, ks]) => ({ slot: variant < 2 ? 2 : 3, ctx: { rng: () => variant },
      variant, outcome, keys: ks.map((k) => ({ '-3': 'ArrowLeft', '-4': 'ArrowRight', '-5': 'Enter' })[k]) }))),
  ];
  for (const route of routes) {
    live.start(route.slot, { ctx: route.ctx, images: art.images }); const frames = [];
    let s = route.slot === 11 ? { tiles: c.starts[route.variant], popup: 'play' } : [2, 3].includes(route.slot) ? graphs[route.variant].nodes[0].state : { popup: 'play', exit: null };
    for (const [i, key] of [null, ...route.keys].entries()) {
      if (key) {
        if (route.slot === 11) s = puzzleKey(s, key);
        if ([2, 3].includes(route.slot)) s = nativeLightStep(s, { ArrowLeft: -3, ArrowRight: -4, Enter: -5 }[key], c);
        live.key(key);
      }
      await live.pump(150 + i * 50);
      const expected = route.slot === 1 ? nativeCalendarImages(route.ctx.answer, c, art.images, SHIPPED_TOUCH) : route.slot === 12 ? nativeRuleImages(art.images, SHIPPED_TOUCH)
        : route.slot === 11 ? nativePuzzleImages(s.tiles, art.images, SHIPPED_TOUCH) : nativeLightImages(s, c, art.images);
      const actual = webStaticContent(painter, live.state(), art).images;
      const observed = live.images().filter((im) => art.images[im.src]).map(({ src, child, args: a }) =>
        a.length === 2 ? imageBox(art.images, src, child, ...a) : imageBox(art.images, src, child, a[4], a[5], 9, a.slice(0, 4)));
      assert.deepEqual(observed, actual, 'Actual host draws must equal selected painter replay');
      const view = route.slot === 11 ? puzzleView : [2, 3].includes(route.slot) ? lightView : (x) => ({ popup: x.popup, exit: x.exit ?? (x.done ? { success: !!x.success } : null) });
      hostState(view(s), view(live.state()), () => ({ slot: route.slot, variant: route.variant, frame: i + 1, key }));
      hostImages(expected, actual, () => ({ slot: route.slot, variant: route.variant, frame: i + 1, key }));
      frames.push({ frame: i + 1, key, native_state: view(s), web_state: view(live.state()), images_match: same(expected, actual),
        native_images_sha256: sha(JSON.stringify(expected)), web_images_sha256: sha(JSON.stringify(actual)),
        ...(i === 0 || i === route.keys.length ? { expected, actual } : {}) });
    }
    traces.push({ slot: route.slot, variant: route.variant, target: route.outcome, answer: route.ctx.answer, frames });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = same(hashes, files.map((f) => sha(readFileSync(f))));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'calendar-rule-puzzle-light-render', status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_minigame_parity: 'NOT_PROVEN', source_before: before, source_after: after, native_sha256: c.native.sha256, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), host_sha256: host.hashes, asset_loader: loader, original_art: art.evidence, script_sites: scripts,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks, host_traces: traces,
    reachability: { calendar_codes: codes.length, light: graphs.map((g, variant) => ({ variant, states: g.nodes.length, edges: g.edges, routes: g.routes })) },
    diagnostics: { native_modes: { calendar_month: 0, calendar_day: 3, light_bulbs_and_digits: 4 },
      native_light_selector: 'Blended142x23 background,23x21 rounded and21x21 rectangular selector; not raster-compared or counted separately',
      native_attempt_backing: '13x4 rounded dark backing for remaining attempts; only11x2 inner fills compared',
      popup_background_font_audio: 'Excluded from selected content', touch: 'Native GUI child5/28 only; no actual touch gestures' },
    duration_ms: Math.round(performance.now() - started), not_checked: [
      'Original CPU/device/browser, full-frame pixel/color/alpha equivalence, native blend3/4 and transforms',
      'Async asset loading, actual touch/keyup races, full VM return and story reachability, other logical display dimensions',
      'RNG distribution or restored malformed calendar answers;9! puzzle rendering includes the unreachable parity class',
      'Light frame/backing primitive rasterization, popup/room/HUD/font/audio composition; image and selected fill calls are not whole-frame proof',
      'No game implementation changed; matched finite controls do not establish family or game parity',
    ] };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-static-render-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++], value = resolve(args[i]); if (option === '--root') root = value; else output = value;
  }
  const r = await runStaticRenderAudit(root), json = JSON.stringify(r, null, 2) + '\n';
  if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
