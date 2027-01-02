#!/usr/bin/env node

// Main-reviewed ARM popup call semantics. This is not a native CPU/raster oracle.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readReviewedRop3Native } from './rop3-minigame-fast-audit.mjs';
import { rawStream } from './rop3-ana-fast-audit.mjs';
import { loadOriginalArt } from './rop3-digi-grasp-render-fast-audit.mjs';
import { createRop3MiniHost, extractGaugeHost, loadRop3AuditHostModules, readRop3HostSources, rop3SourceTexts } from './rop3-gauge-clock-fast-audit.mjs';
import { recordingContext } from './rop2-primitive-fast-audit.mjs';
import { imageBox, lightReachableGraph, readStaticContract, solvePuzzleStarts } from './rop3-static-render-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set(), POP = 'i/MGR_MINI_POP';
const sha = (b) => createHash('sha256').update(b).digest('hex'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PHASES = ['intro', 'success', 'failure'], makeCtx = () => ({ answer: [0, 1, 2, 3], rng: rawStream().rng });
export const POP_ART_PIN = Object.freeze({ name: POP, file: '0102-e62351fd.bin', children: 2, sha256: 'd977819bbd149912f553b7b645449c1e8352c3a6c1a2afe01eff7a3d51a5606e' });
export const POP_TEXT_PINS = Object.freeze([
  { bank: 4, name: 't/T_MINI', file: '1400-764cce28.bin', sha256: 'd802f2da584d8f797d739177ed0ffbeb5906d2b0bea5327371671b665992d14a' },
  { bank: 11, name: 't/T_TOUCH_MINI', file: '1406-9142ceea.bin', sha256: '488042fe7f3dc1fd545a338a6d36ed7feba9426a750a5f403748966cb7561347' },
]);

export function readPopupContract(bytes) {
  const native = readReviewedRop3Native(bytes), word = (a) => native.read(a, 4).readUInt32LE();
  const branch = (a, target) => {
    const w = word(a); assert.equal((w >>> 25) & 7, 5, 'Reviewed ARM B/BL');
    assert.equal((a + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target, 'Reviewed popup call target');
  };
  branch(0x7a598, 0x3a074); assert.equal(word(0x7a590), 0xe3a0005a);
  assert.equal(word(0x3a094), 0x51eb851f); // signed multiply-high /100 after multiply by255
  for (const a of [0x7a67c, 0x7a700, 0x7a7e4, 0x7a870, 0x7a9a0, 0x7aa40, 0x7ab34, 0x7abb8, 0x7ac5c, 0x7ad04, 0x7ad8c]) branch(a, 0x5bfd0);
  branch(0x7a8f4, 0x39260); branch(0x7aa70, 0x3e2b4);
  branch(0x7d628, 0x7b268); branch(0x7d674, 0x7d538); branch(0x7d6b4, 0x790f8);
  branch(0x7d570, 0x4eef4); branch(0x7d5a0, 0x6d750); branch(0x7d5a8, 0x7d444);
  for (const [literal, name] of [[0x7d0e8, 't/T_MINI'], [0x7d0ec, 't/T_TOUCH_MINI']]) {
    const at = 0xa6900 + native.read(literal, 4).readInt32LE();
    assert.equal(native.read(at, 24).toString('ascii').split('\0')[0], name);
  }
  assert.equal(word(0x7d0bc), 0xe3a00004); assert.equal(word(0x7d0cc), 0xe3a0000b);
  assert.equal(word(0x7ade8), 0x13a0700b); assert.equal(word(0x7adec), 0x03a07004);
  const reviewed = [[0x7a570, 2104], [0x7ada8, 1216], [0x7b268, 140], [0x7d5d4, 248], [0x7d538, 156], [0x3a074, 36]];
  return { native, alphaPct: 90, alpha255: nativeAlpha255(90), fillRgb: word(0x7ada0), dividerRgb: word(0x7ada4),
    titleOutlineRgb: word(0x7b258), bodyRgb: word(0x7b25c), bodyOutlineRgb: word(0x7b260),
    success: [...native.read(0xa8114, 16)], failure: [...native.read(0xa8124, 16)],
    reviewed: reviewed.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}
export function nativeAlpha255(percent) {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new RangeError('Reviewed alpha percent0..100');
  return Math.trunc(percent * 255 / 100);
}
export function popupSwitchBytes(bank) {
  // ELF .symtab: _switchEvent@0xb2f2c is94 bytes. The actual web bitGet
  // treats absent bytes as zero; JS holes versus stored zeros are not a
  // game-state difference. Compare every byte, without trimming high bits
  // or masking malformed values into apparently valid bytes.
  assert.ok(Array.isArray(bank) || bank instanceof Uint8Array, 'Reviewed event switch bank');
  assert.ok(bank.length <= 94, 'Event switch bank exceeds native94-byte capacity');
  return Array.from({ length: 94 }, (_, i) => {
    const value = bank[i] === undefined ? 0 : bank[i];
    assert.ok(Number.isInteger(value) && value >= 0 && value <= 255, 'Invalid event switch byte');
    return value;
  });
}
export function readPopupText(bytes, pin) {
  assert.equal(sha(bytes), pin.sha256, 'Unreviewed original popup text');
  assert.equal(bytes.readUInt16LE(), bytes.length, 'Text total exact EOF');
  const count = bytes.readUInt16LE(2); assert.equal(count, 70);
  const offsets = Array.from({ length: count }, (_, i) => bytes.readUInt16LE(4 + i * 2));
  assert.equal(offsets[0], 4 + count * 2); const decoder = new TextDecoder('euc-kr', { fatal: true });
  return offsets.map((at, i) => {
    const end = offsets[i + 1] ?? bytes.length;
    assert.ok(at >= 144 && end > at && end <= bytes.length); assert.equal(bytes[end - 1], 0);
    assert.equal(bytes.subarray(at, end - 1).includes(0), false, 'Exact per-entry NUL boundary');
    return decoder.decode(bytes.subarray(at, end - 1));
  });
}
export function extractPopupTextParser(source, extraSources = []) {
  const texts = rop3SourceTexts(source, extraSources), found = [], helpers = [];
  let parserText = null, helperText = null;
  for (const text of texts) {
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (n.type === 'FunctionDeclaration' && n.id?.name === 'parseRoP3MiniTexts') found.push({ node: n, text });
      if (n.type === 'FunctionDeclaration' && n.id?.name === 'readRop3MiniTextEntry') helpers.push({ node: n, text });
      for (const v of Object.values(n)) { if (Array.isArray(v)) v.forEach((x) => x?.type && walk(x)); else if (v?.type) walk(v); }
    };
    walk(parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  }
  assert.equal(found.length, 1, 'Actual text parser declaration');
  parserText = found[0].text.slice(...found[0].node.range);
  if (helpers.length > 0) helperText = helpers[0].text.slice(...helpers[0].node.range);
  return { sha256: sha(parserText.replace(/\r\n/g, '\n')), parse: vm.runInNewContext(`${helperText ? `${helperText}\n` : ''}(${parserText})`) };
}
function domain(slot, popup) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 15 || !PHASES.includes(popup)) throw new RangeError('Reviewed popup domain');
}
export function nativePopupText(slot, popup, entries) {
  domain(slot, popup); assert.equal(entries.length, 70);
  const base = slot === 3 ? 10 : slot === 5 ? 20 : slot === 7 ? 30 : slot === 9 ? 40 : slot >= 13 ? 0 : slot * 5;
  return { title: entries[base], body: popup === 'intro' ? [entries[base + 1], entries[base + 2]] : [entries[base + (popup === 'success' ? 3 : 4)]] };
}
export function nativePopupGate(slot, popup, key) {
  domain(slot, popup); if (!Number.isInteger(key) || key < -2147483648 || key > 2147483647) throw new RangeError('Reviewed signed popup key');
  const gate = [-5, 53, -16].includes(key), result = popup !== 'intro';
  return { popup: gate && !result ? 'play' : popup, done: gate && result, success: gate && popup === 'success',
    timerPaused: slot >= 6 && slot <= 9 ? !(gate && !result) : null };
}
const rgb = (n) => '#' + n.toString(16).padStart(6, '0');
export function nativePopupFrame(popup, c, images) {
  domain(0, popup); const intro = popup === 'intro', h0 = images[POP][0].height, w0 = images[POP][0].width;
  const w1 = images[POP][1].width, h1 = images[POP][1].height, y = 200 - (intro ? 90 : 45), insideH = h0 * (intro ? 2 : 1);
  const raw = [], add = (child, x, atY, flags, angle = 0, anchor = 9) => raw.push({ child, x, y: atY, flags, angle, anchor, alpha255: c.alpha255 });
  add(1, 8, y, 16); add(1, 8 + w1, y, 8);
  add(1, 8, y + h1 + insideH, 4);
  add(1, 8 + w1 + (w1 >> 1), y + h1 + insideH + (h1 >> 1), 16, 180, 0x12);
  add(0, 6, y + h1, 16);
  if (intro) {
    add(0, 6, y + h1 + h0, 4); add(0, 229, y + h1, 8);
    add(0, 229 + (w0 >> 1), y + h1 + h0 + (h0 >> 1), 16, 180, 0x12);
  } else add(0, 229, y + h1, 8);
  return { images: raw.map((p) => ({ ...imageBox(images, POP, p.child, p.x, p.y, p.anchor), alpha: p.alpha255 / 255 })),
    raw_image_calls: raw, fills: [
      { x: 6 + w0, y: y + h1, w: 216, h: insideH, color: rgb(c.fillRgb), alpha: c.alphaPct / 100, composite: 'source-over' },
      { x: 47, y: y + 38, w: 146, h: 1, color: rgb(c.dividerRgb), alpha: 1, composite: 'source-over' },
    ], text_call_diagnostic: { title: { centerX: 120, y: y + 22, width: 206, color: '#ffffff', outline: rgb(c.titleOutlineRgb) },
      first_body: { centerX: 120, y: y + 44, width: 206, color: rgb(c.bodyRgb), outline: rgb(c.bodyOutlineRgb) } } };
}
export function webPopupContent(painter, state, art, texts) {
  // DrawPopUp leaf ops: the MGR_MINI_POP frame (GM_DrawEffect), its 90 % fill
  // (DM_FillRectAlphaRGB) and 146x1 divider (DM_FillRectRGB); text ops are
  // resolved separately (glyph pixels are not compared here).
  const plan = painter.describeRoP3MinigameDraw(state, { texts });
  const selected = { ...plan, draws: plan.draws.filter((d) => d.src === POP || (d.k === 'fillA' && d.alphaPct === 90) || (d.k === 'fill' && d.w === 146 && d.h === 1)) };
  const bankName = { 4: 't/T_MINI', 11: 't/T_TOUCH_MINI' }, strings = plan.draws.filter((d) => d.k === 'textOutline' || d.k === 'text').map((d) => texts?.[bankName[d.text[0]]]?.[d.text[1]]);
  const r = recordingContext(), known = new Set(Object.values(art.images).flat()), draw = r.ctx.drawImage, alphas = [], fonts = [];
  r.ctx.drawImage = function (im, ...args) {
    assert.ok(known.has(im), 'Reviewed popup image only');
    assert.equal(this.globalCompositeOperation, 'source-over', 'New popup image blending requires review');
    alphas.push(this.globalAlpha); draw.call(this, im, ...args);
  };
  const font = { font: {}, layout(text, options) { return { pages: [{ text, options }] }; }, drawPage(ctx, f, page, x, y, options) { fonts.push({ ...page, x, y, draw_options: options }); return 1; } };
  Object.defineProperty(r.ctx, 'filter', { get: () => 'none', set: (v) => assert.equal(v, 'none', 'New popup filter requires review') });
  painter.paintRoP3Minigame(r.ctx, selected, { ...art, texts, font }); r.assertBalanced(); let at = 0;
  const imageCalls = [], fills = [];
  for (const call of r.calls) {
    if (call.kind === 'image') {
      const a = call.args; assert.ok(a.length === 2 || a.length === 8, 'Reviewed popup image call');
      if (a.length === 8) assert.deepEqual(a.slice(6), a.slice(2, 4), 'Popup scaling requires review');
      const box = a.length === 2 ? imageBox(art.images, call.src, call.child, ...a) : imageBox(art.images, call.src, call.child, a[4], a[5], 9, a.slice(0, 4));
      imageCalls.push({ ...box, alpha: alphas[at++] });
    } else if (call.kind === 'fill') { const { kind: ignored, ...fill } = call; void ignored; fills.push(fill); }
    else throw new Error('New popup drawing primitive requires review');
  }
  assert.ok([...alphas, ...fills.map((f) => f.alpha)].every((v) => Number.isFinite(v) && v >= 0 && v <= 1), 'Reviewed alpha fraction');
  assert.ok(fills.every((f) => f.composite === 'source-over'), 'New popup fill blending requires review');
  return { images: imageCalls, fills, fonts, text: strings.length ? [{ title: strings[0], body: strings.slice(1) }] : [] };
}
function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '3'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runPopupAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const start = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop3-minigame-fast-audit.mjs', 'rop3-ana-fast-audit.mjs', 'rop3-digi-grasp-render-fast-audit.mjs',
    'rop3-gauge-clock-fast-audit.mjs', 'rop3-static-render-fast-audit.mjs', 'rop2-primitive-fast-audit.mjs', 'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map((f) => resolve(HERE, f))];
  const hashes = files.map((f) => sha(readFileSync(f))), bytes = readFileSync(resolve(root, '.analysis/rop3/native/guest3.arm32')), c = readPopupContract(bytes);
  const art = loadOriginalArt(root, [POP_ART_PIN]), textBanks = POP_TEXT_PINS.map((p) => readPopupText(readFileSync(resolve(root, '.analysis/rop3/analysis/records', p.file)), p));
  const linked = JSON.parse(readFileSync(resolve(root, 'public/assets3/linked-text.json'))), hostSources = readRop3HostSources(root), parser = extractPopupTextParser(hostSources);
  const selectedTexts = parser.parse(linked), load = (f) => import(pathToFileURL(resolve(root, f)).href);
  const [rules, painter, artContract, session, registry, state] = await Promise.all(['src/packs/rop3/domain/minigames/index.js', 'src/packs/rop3/presentation/render/minigame.js',
    'src/packs/rop3/domain/minigames/contract.js', 'src/packs/rop3/application/vm.js', 'src/game/registry.js', 'src/packs/rop3/domain/state.js'].map(load));
  const checks = [], samples = [], traces = [], check = (id, scope) => {
    const r = { id, scope, cases: 0, mismatches: 0, samples: [] }; checks.push(r);
    return (expected, actual, input = {}) => { r.cases += 1; if (!same(expected, actual)) { r.mismatches += 1; if (r.samples.length < 2) r.samples.push({ input, expected, actual }); } };
  };
  const rawText = check('original-staged-text-control', 'Both70-entry original CP949 tables vs staged strings; exact framing and original SHA');
  for (let bank = 0; bank < 2; bank += 1) textBanks[bank].forEach((text, i) => rawText(text, linked.banks[POP_TEXT_PINS[bank].name].entries[i].text, { bank, i }));
  const gate = check('popup-key-gate-control', '16 slots x3 seeded popup phases x275 signed keys; common popup/done/verdict/timer gate ONLY, not input queuing or every phase reachability');
  const keys = [...Array.from({ length: 272 }, (_, i) => i - 16), -9999, -2147483648, 2147483647];
  for (let slot = 0; slot < 16; slot += 1) for (const popup of PHASES) for (const key of keys) {
    const s = { ...rules.createMiniGame(slot, makeCtx()), popup }, after = rules.stepMiniGame(s, key).state;
    gate(nativePopupGate(slot, popup, key), { popup: after.popup, done: after.done, success: after.success, timerPaused: after.timer?.paused ?? null }, { slot, popup, key });
  }
  const geometry = check('popup-frame-image-boxes', '16 slots x3 seeded phases, frame image call boxes only; transformed pixels and cross-primitive ordering excluded');
  const alpha = check('popup-image-alpha', 'Same48 contexts: distinct image alpha fractions, independently of missing pieces');
  const fills = check('popup-frame-fills', 'Same48 contexts: background and divider fill geometry/color/alpha calls');
  const textControl = check('popup-keypad-text-control', 'Same48 contexts: original bank4 title/body selection vs actual parser and painter');
  const touchText = check('popup-touch-text-bank', 'Same48 contexts: conditional native bank11 vs current keypad-only parser; not touch gesture execution');
  // The LCD is RGB565: DM_FillRectRGB/AlphaRGB store the 565-packed colour, so
// both sides are compared after the same 565 quantisation.
  const q565 = (css) => { const n = parseInt(css.slice(1), 16), r = (n >> 19) & 31, g = (n >> 10) & 63, b = (n >> 3) & 31;
    return `#${(((r << 3) | (r >> 2)) << 16 | ((g << 2) | (g >> 4)) << 8 | ((b << 3) | (b >> 2))).toString(16).padStart(6, '0')}`; };
  const fill565 = (list) => list.map((f) => ({ ...f, color: q565(f.color) }));
  const withoutAlpha = (list) => list.map(({ alpha: ignored, ...i }) => { void ignored; return i; });
  for (let slot = 0; slot < 16; slot += 1) for (const popup of PHASES) {
    const s = { ...rules.createMiniGame(slot, makeCtx()), popup }, native = nativePopupFrame(popup, c, art.images), web = webPopupContent(painter, s, art, selectedTexts), input = { slot, popup };
    geometry(withoutAlpha(native.images), withoutAlpha(web.images), input);
    alpha([c.alpha255 / 255], [...new Set(web.images.map((i) => i.alpha))], input); fills(fill565(native.fills), fill565(web.fills), input);
    textControl([nativePopupText(slot, popup, textBanks[0])], web.text, input); touchText([nativePopupText(slot, popup, textBanks[1])], web.text, input);
    if (slot === 0) samples.push({ popup, native, web });
  }
  const exit = check('vm-exit-switch-control', '16 slots x2 verdicts: actual op23 deferred VM launch and resolveMinigame, signed native tables, all94 logical event bytes and origin reload; synthetic map, no host/world rendering');
  for (let slot = 0; slot < 16; slot += 1) for (const success of [false, true]) {
    const hex = '17' + slot.toString(16).padStart(2, '0') + 'ff', chunk = (hex) => ({ id: 0, position: 0, length: hex.length / 2, hex });
    const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [chunk('00')] }, functions: { count: 1, chunks: [chunk(hex)] }, strings: { count: 0, entries: [] } };
    const g = new session.RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: registry.ROP3_PACK, clearCount: 0, endSections: null });
    g.enterMap(0); assert.equal(g.wait, 'yield'); g.tick(); assert.equal(g.wait, 'minigame');
    g.game.swEventBytes[1] |= 16; // Existing unrelated bit12 must survive the exit.
    const switchBytes = popupSwitchBytes(g.game.swEventBytes), raw = (success ? c.success : c.failure)[slot], bit = raw === 255 ? null : raw;
    if (bit !== null) switchBytes[bit >> 3] |= 1 << (bit & 7);
    g.resolveMinigame({ id: slot, outcome: success ? 'success' : 'failure' });
    const event = g.effects.filter((e) => e.type === 'minigameResult').at(-1);
    exit({ flagSet: bit, set: bit === null ? null : 1, mapId: 0, miniIdx: slot, wait: 'loader', switchBytes },
      { flagSet: event.flagSet, set: bit === null ? null : state.getSwitchEventRop3(g.game, bit), mapId: g.mapId, miniIdx: g.game.miniIdx,
        wait: g.wait, switchBytes: popupSwitchBytes(g.game.swEventBytes) }, { slot, success });
  }
  const hostModules = await loadRop3AuditHostModules(load), host = extractGaugeHost(hostSources), live = createRop3MiniHost(host, rules, painter, artContract, hostModules), sc = readStaticContract(bytes);
  const liveImages = check('actual-host-popup-frame', '13 fresh intros,6 original Puzzle successes,8 Light success/failure routes; actual keyboard/pump/painter, stop BEFORE result confirmation');
  const routes = [];
  for (let slot = 0; slot < 16; slot += 1) if (rules.createMiniGame(slot, makeCtx()).popup === 'intro') routes.push({ slot, ctx: makeCtx(), keys: [], target: 'intro' });
  solvePuzzleStarts(sc.starts).forEach((keys, variant) => routes.push({ slot: 11, ctx: { rng: () => variant }, keys, target: 'success', variant }));
  for (let variant = 0; variant < 4; variant += 1) for (const [target, keys] of Object.entries(lightReachableGraph(sc, variant).routes)) {
    routes.push({ slot: variant < 2 ? 2 : 3, ctx: { rng: () => variant }, keys: keys.map((k) => ({ '-3': 'ArrowLeft', '-4': 'ArrowRight', '-5': 'Enter' })[k]), target, variant });
  }
  for (const route of routes) {
    live.start(route.slot, { ctx: route.ctx, closeIntro: route.target !== 'intro', images: art.images });
    const frames = [];
    for (const [i, key] of [null, ...route.keys].entries()) { if (key) live.key(key); await live.pump(150 + i * 50); frames.push({ key, popup: live.state().popup }); }
    assert.equal(live.state().popup, route.target, 'Ordinary input reaches the declared popup');
    const expected = withoutAlpha(nativePopupFrame(route.target, c, art.images).images), actual = live.images().filter((i) => i.src === POP).map((i) => {
      assert.equal(i.args.length, 2, 'New host popup image transform requires review'); return imageBox(art.images, i.src, i.child, ...i.args);
    });
    liveImages(expected, actual, { slot: route.slot, target: route.target, variant: route.variant });
    traces.push({ slot: route.slot, variant: route.variant, target: route.target, frames, expected, actual });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = same(hashes, files.map((f) => sha(readFileSync(f))));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 3, audit_kind: 'popup-frame-alpha-text-gate-and-vm-exit',
    status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, native_sha256: c.native.sha256, reviewed_native: c.reviewed, original_art: art.evidence, original_text: POP_TEXT_PINS,
    text_parser_sha256: parser.sha256, host_sha256: host.hashes, tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), tools_unchanged: unchanged,
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks, samples, host_traces: traces,
    diagnostics: { typography: 'Native HF call anchors/colors vs recorded web font requests only; actual glyph metrics, outline and wrapping NOT compared',
      arrow: 'Native EventMgr_drawDnArrow called at LCD width+88; clipping/device geometry not reviewed here, NOT counted as a missing visible arrow',
      touch: 'Current parser explicitly models keypad bank4 even when comparing native touch bank11; conditional platform difference, not actual mobile testing',
      geometry: 'Image call boxes normalize anchors; flags/180-degree raster orientation remain in raw_image_calls, not pixel-certified; image/fill lists do not test cross-primitive ordering',
      alpha: 'Native90-percent fill is reference intent; native565 quantization versus Canvas0.9 output pixels NOT compared',
      switch_bytes: 'All94 logical bytes compared; absent JS bytes mean zero, while malformed values and over-capacity banks fail closed' },
    duration_ms: Math.round(performance.now() - start), not_checked: [
      'Original CPU/device/browser, complete pixels, image palette/alpha equivalence, rotations, blending quantization and true font rasterization',
      'All popup phase reachability:48 seeded contexts include impossible intro/result combinations; slot5 has no known original script launch',
      'Full host resolveRoP3Minigame, async room/art loading, post-result story branches, timer restoration, input queue/keyup/touch races',
      'VM32 controls use a synthetic map and supplied verdicts;27 host routes stop at the result card, not a full story/VM return claim',
      'No game code changed; matching gates/text/exit bits do not establish whole-family or whole-game parity',
    ] };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop3-popup-fast-audit.mjs [--root path] [--output new-file.json]');
    const option = args[i++], value = resolve(args[i]); if (option === '--root') root = value; else output = value;
  }
  const r = await runPopupAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((e) => { console.error(e.stack); process.exitCode = 2; });
