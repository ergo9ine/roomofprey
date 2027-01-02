// Consolidated unit suite (1 source file): tests/unit/platform/asset-completeness-rop123.test.js
import { assertEvidence, checkCatalogBytes, checkCode, checkDecisions, checkEvidence, checkJsonSet, checkNative, checkPinSources, checkProvenance, checkReferences, checkSpritePairing, checkTextLayers, checkTree, classifyConsumption, decodeLinkedBank, Findings, formatReport, INLINE_BANK_OVERRIDES, inlineBanks1, loadModules, loadPack, nativeNameStrings, nativeStringUsers, NEVER_REQUESTED_DEFS, PACKS, PAIR_OVERRIDES, parseElf, readZip, refRecord, REPO_ROOT, runAll, scanLiterals, scanSources, SIZE_PINS, stemMatches, UNCONSUMED_DECISIONS } from "../../../tools/asset-completeness-rop123.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { before } from "node:test";

/** Packs 1-3 (검은방 1/2/3) asset COMPLETENESS: tools/asset-completeness-rop123.mjs run over the
 *  tracked tree, plus negative controls proving each check can fail.
 *
 *  `npm run assets:verify` proves bytes (VFS reconstruction, every manifest file hashes to its
 *  record). This suite proves coverage above the manifest:
 *   - nothing on disk is unnamed, nothing named is missing, the dist size pins hold;
 *   - every VFS data record is carried (name + hash + size + sha256, and for the text / catalog /
 *     font layers the decoded content itself) by a served JSON or an inline bank, or is declared dead;
 *   - the original's guest ELF (inside the APK) names the stems the ORIGINAL can request: every VFS
 *     record no stem names is declared dead, every stem naming nothing is declared native-absent;
 *   - every id the data requests (maps, scenes, sprites, scripts decoded with the pack decoders,
 *     catalogs, minigame contracts) resolves to an existing record and file: 0 dangling;
 *   - every sprite definition with a drawable part has its paired image container, children in range;
 *   - every VFS record the port never requests carries a declared decision (dead / native-used but
 *     unwired / out of scope / extract-time), checked against the guest functions that name it;
 *   - scripts/build.mjs into a scratch dir ships every file of each pack byte for byte.
 *  Whole run: about 5 s.
 */

let report;
before(async () => {
  report = await runAll({ build: true });
}, { timeout: 120_000 });

const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Deep-clone the parts of a loaded pack a control mutates, re-deriving the lookup maps. */
function clonePack(pack, mutate) {
  const manifest = structuredClone(pack.manifest);
  const json = structuredClone(pack.json);
  mutate({ manifest, json });
  const recs = new Map();
  for (const r of manifest.records) if (r.name) recs.set(r.name, r);
  return {
    ...pack, manifest, json, recs,
    images: new Map(manifest.images.map((i) => [i.id, i])),
    audio: new Map(manifest.audio.map((a) => [a.name, a])),
  };
}

test('the whole checker passes: no failure in any section', () => {
  assert.deepEqual(report.failures, []);
  assert.deepEqual(Object.keys(report.packs), ['1', '2', '3']);
  assert.match(formatReport(report), /ALL CHECKS PASSED/);
});

/* ------------------------------------------------------------------ per-pack pins -------------- */

const PIN = {
  1: {
    images: 692, audio: 20, records: 522, children: 707, data: 235,
    claims: { 'maps.json': 71, 'sprites.json': 139, 'catalogs.json': 8, 'catalogs.json(alternate)': 1, 'linked-text.json': 2, 'font.json': 4, 'minigames.json': 1, 'src/resources (inline text)': 4 },
    declaredNotServed: ['(vfs-name-catalog)', 'i/RDI6', 't/RTH', 't/_T_M', 't/_T_MD', 't/_T_R'],
    refs: { requested: 441, kinds: { audio: 20, images: 203, def: 122, range: 26, map: 70 } },
    pairing: { definitions: 139, paired: 139, noDrawable: 0 },
    native: { stems: 71, referenced: 494, vfsNames: 521, unreferenced: 27, absent: [] },
    code: { named: 406, unresolved: [] },
    tiers: { unconsumed: 29, literal: 44, json: 87, template: 342, stem: 20 },
    decisions: [['dead-in-original', 23], ['dead-in-original', 4], ['dead-in-original', 1], ['extract-time-only', 1]],
    portOnly: [],
    content: { groups: 7, rows: 229, banks: 4, strings: 65 },
    hardcodedAudio: 0, json: { runtime: 6, referenceOnly: 1 }, reach: [336, 328, 8],
  },
  2: {
    images: 1305, audio: 44, records: 1111, children: 1412, data: 577,
    claims: { 'maps.json': 203, 'sprites.json': 460, 'catalogs.json': 8, 'linked-text.json': 6, 'font.json': 6, 'minigames.json': 1, 'content.json(textBanks)': 8 },
    declaredNotServed: ['(vfs-name-catalog)'],
    refs: { requested: 1063, kinds: { audio: 44, images: 452, def: 334, room: 47, scene: 153, range: 33 } },
    pairing: { definitions: 351, paired: 351, noDrawable: 0 },
    native: { stems: 74, referenced: 1106, vfsNames: 1110, unreferenced: 4, absent: ['ic/IMG_EFF_', 's/SPR_FGI_'] },
    code: { named: 886, unresolved: ['s/SPR_FGI_…'] },
    tiers: { json: 215, template: 776, unconsumed: 5, literal: 105, paired: 5, stem: 5 },
    decisions: [['dead-in-original', 4], ['extract-time-only', 1]],
    portOnly: [],
    content: { groups: 8, rows: 529, banks: 7, strings: 182 },
    hardcodedAudio: 44, json: { runtime: 6, referenceOnly: 3 }, reach: [823, 815, 8],
  },
  3: {
    images: 1653, audio: 49, records: 1411, children: 1787, data: 771,
    claims: { 'maps.json': 271, 'sprites.json': 889, 'catalogs.json': 11, 'linked-text.json': 13, 'font.json': 6, 'shell-records.json': 19, 'particles.json': 17, 'content.json(textBanks)': 13 },
    declaredNotServed: ['(vfs-name-catalog)'],
    refs: { requested: 1255, kinds: { images: 514, def: 388, room: 49, audio: 47, scene: 204, record: 13, range: 40 } },
    pairing: { definitions: 448, paired: 425, noDrawable: 23 },
    native: { stems: 105, referenced: 1393, vfsNames: 1410, unreferenced: 17, absent: ['fgi/IMG_FGI_', 's/SPR_FGI_'] },
    code: { named: 1118, unresolved: ['fgi/IMG_FGI_…', 's/SPR_FGI_…'] },
    tiers: { unconsumed: 18, template: 1035, literal: 83, json: 274, paired: 1 },
    decisions: [['dead-in-original', 14], ['dead-in-original', 1], ['out-of-scope-network', 2], ['extract-time-only', 1]],
    portOnly: ['i/IMG_EC', 's/SPR_EC_0', 't/T_HELP'],
    content: { groups: 11, rows: 1021, banks: 13, strings: 391 },
    hardcodedAudio: 49, json: { runtime: 10, referenceOnly: 0 }, reach: [1003, 950, 52],
  },
};

for (const n of [1, 2, 3]) {
  test(`pack ${n}: tree is exactly what the manifest names; images/audio/records/dist pins`, () => {
    const t = report.packs[n].tree;
    assert.deepEqual([t.files, t.bytes], [SIZE_PINS[n].files, SIZE_PINS[n].bytes]);
    assert.deepEqual([t.images, t.audio, t.records, t.imageChildren], [PIN[n].images, PIN[n].audio, PIN[n].records, PIN[n].children]);
    assert.deepEqual([t.orphans, t.missing], [[], []]);
    assert.equal(t.referenceRuntimeFiles, SIZE_PINS[n].files, 'reference manifest runtime.files == disk tree');
    assert.deepEqual(report.pins[n], { test: true, docs: true }, 'tests/rop6-build.test.js and docs/EXTRACTED_ASSETS.md quote the same pin');
  });

  test(`pack ${n}: the runtime JSON set exists; hard-coded audio tables equal the manifest`, () => {
    const r = report.packs[n];
    assert.deepEqual([r.json.runtime.length, r.json.referenceOnly.length], [PIN[n].json.runtime, PIN[n].json.referenceOnly]);
    assert.equal(r.hardcodedAudio.tracks, PIN[n].hardcodedAudio);
  });

  test(`pack ${n}: every VFS data record is carried by a served JSON / inline bank or declared dead`, () => {
    const p = report.packs[n].provenance;
    assert.equal(p.dataRecords, PIN[n].data);
    assert.deepEqual(p.claims, PIN[n].claims);
    assert.deepEqual(p.uncovered.map((u) => u.name).sort(), [...PIN[n].declaredNotServed].sort());
    for (const u of p.uncovered) assert.ok(u.reason && u.reason.length > 20, `${u.name} carries its reason`);
  });

  test(`pack ${n}: the served catalogs / text / font carry the VFS records' content`, () => {
    const c = report.packs[n].content;
    assert.deepEqual([c.catalogs.groups, c.catalogs.rows, c.text.banks, c.text.strings], [PIN[n].content.groups, PIN[n].content.rows, PIN[n].content.banks, PIN[n].content.strings]);
    assert.deepEqual(c.font, { ascii: 1045, hangul: 2350 });
  });

  test(`pack ${n}: referenced vs present - every requested id resolves, 0 dangling`, () => {
    const r = report.packs[n].refs;
    assert.equal(r.requested, PIN[n].refs.requested);
    assert.equal(r.resolved, r.requested, 'referenced == present');
    assert.deepEqual(r.byKind, PIN[n].refs.kinds);
    assert.deepEqual([r.dangling, r.nativeAbsent], [[], []]);
    assert.ok(r.stats['func chunks'] > 1000, 'the decoders walked the script corpus');
  });

  test(`pack ${n}: data-driven families - which present records no enumerated id requests`, () => {
    const r = report.packs[n].reach;
    assert.deepEqual([r.familyRecords, r.demanded, r.undemanded.length], PIN[n].reach);
    for (const nm of r.undemanded) assert.ok(loaded[n].recs.has(nm), `${nm} is present`);
  });

  test(`pack ${n}: sprite definitions pair to image containers, every part child in range`, () => {
    const p = report.packs[n].pairing;
    assert.deepEqual([p.definitions, p.paired, p.noDrawable], [PIN[n].pairing.definitions, PIN[n].pairing.paired, PIN[n].pairing.noDrawable]);
    assert.deepEqual(p.problems, []);
  });

  test(`pack ${n}: guest ELF stems vs VFS records; src/ names resolve`, () => {
    const r = report.packs[n];
    const x = PIN[n].native;
    assert.deepEqual([r.native.stems, r.native.referenced, r.native.vfsNames, r.native.unreferencedRecords.length], [x.stems, x.referenced, x.vfsNames, x.unreferenced]);
    assert.deepEqual(r.native.absentStems, x.absent);
    assert.equal(r.code.evidence.size, PIN[n].code.named);
    assert.deepEqual(r.codeFindings.unresolved.map((u) => u.name), PIN[n].code.unresolved);
  });

  test(`pack ${n}: every record the port never requests has a declared decision`, () => {
    const r = report.packs[n];
    const tiers = {};
    for (const row of r.consumption.rows) tiers[row.tier ?? 'unconsumed'] = (tiers[row.tier ?? 'unconsumed'] ?? 0) + 1;
    assert.deepEqual(tiers, PIN[n].tiers);
    assert.deepEqual(r.decisions.decisions.map((d) => [d.cls, d.count]), PIN[n].decisions);
    assert.deepEqual(r.decisions.portOnly, PIN[n].portOnly);
    assert.equal(r.decisions.decisions.reduce((t, d) => t + d.count, 0), tiers.unconsumed);
    assert.equal(UNCONSUMED_DECISIONS[n].length, PIN[n].decisions.length);
  });
}

test('pack 3: EventMgr_loadFace @0x43aac pairs s/SPR_CH_09/10 with i/MGR_CH_03/04 (PAIR_OVERRIDES)', () => {
  const p = report.packs[3].pairing;
  assert.deepEqual(p.analysis.get('s/SPR_CH_09').images, ['i/MGR_CH_03']);
  assert.deepEqual(p.analysis.get('s/SPR_CH_10').images, ['i/MGR_CH_04']);
  assert.deepEqual(PAIR_OVERRIDES[3]['s/SPR_CH_09'].images, ['i/MGR_CH_03']);
  assert.deepEqual(PAIR_OVERRIDES[3]['s/SPR_CH_10'].images, ['i/MGR_CH_04']);
  assert.deepEqual(Object.keys(NEVER_REQUESTED_DEFS[3]), []);
});

test('pack 3: the three kinds of records nothing consumes are told apart (pack 3 isolate)', () => {
  const classes = Object.fromEntries(Object.entries(report.packs[3].decisions.decisions.reduce((o, d) => ({ ...o, [d.cls]: (o[d.cls] ?? 0) + d.count }), {})));
  assert.deepEqual(classes, { 'dead-in-original': 15, 'out-of-scope-network': 2, 'extract-time-only': 1 });
  const pack = loaded[3];
  for (const d of report.packs[3].decisions.decisions) {
    if (d.cls !== 'native-used-port-unwired') continue;
    for (const nm of d.names) assert.ok(pack.recs.has(nm), `${nm} is in the manifest`);
  }
});

test('the three kinds of records nothing consumes are told apart: dead vs unwired vs out of scope', () => {
  const classes = (n) => Object.fromEntries(Object.entries(report.packs[n].decisions.decisions.reduce((o, d) => ({ ...o, [d.cls]: (o[d.cls] ?? 0) + d.count }), {})));
  assert.deepEqual(classes(1), { 'dead-in-original': 28, 'extract-time-only': 1 });
  assert.deepEqual(classes(2), { 'dead-in-original': 4, 'extract-time-only': 1 });
  assert.deepEqual(classes(3), { 'dead-in-original': 15, 'out-of-scope-network': 2, 'extract-time-only': 1 });
  // the unwired ones are PRESENT on disk (manifest + file): this is a feature gap, never a missing asset
  for (const n of [2, 3]) {
    const pack = loaded[n];
    for (const d of report.packs[n].decisions.decisions) {
      if (d.cls !== 'native-used-port-unwired') continue;
      for (const nm of d.names) assert.ok(pack.recs.has(nm), `${nm} is in the manifest`);
    }
  }
});

test('observations cite source literals that still hold (they fail the day the port wires the records)', () => {
  assert.deepEqual(report.packs[1].observations, []);
  assert.equal(report.packs[2].observations.length, 1);
  assert.equal(report.packs[3].observations.length, 2);
  assert.match(report.packs[3].observations[0].text, /100 script sites/);
  assert.deepEqual(report.packs[3].observations.map((o) => o.id), ['evt-sprites', 'closeup-images']);
});

test('the APK carries no game data outside the VFS (res/9T.png launcher icon, mtouchdevice.txt device list)', () => {
  assert.deepEqual(report.packs[1].apk.members, ['assets/data.vfs.mp3', 'res/9T.png']);
  assert.deepEqual(report.packs[2].apk.members, ['assets/data.vfs.mp3', 'assets/mtouchdevice.txt', 'res/9T.png']);
  assert.deepEqual(report.packs[3].apk.members, ['assets/data.vfs.mp3', 'assets/mtouchdevice.txt', 'res/9T.png']);
});

test('I. build: scripts/build.mjs ships every pack-1..3 file byte for byte; the worker cannot filter', () => {
  const b = report.build;
  for (const n of [1, 2, 3]) assert.deepEqual(b.dist[n], { files: SIZE_PINS[n].files, bytes: SIZE_PINS[n].bytes, lost: 0, changed: 0, extra: 0 });
  assert.deepEqual(b.sw, { sameOriginOnly: true, cacheFirstEverything: true, noPackPaths: true });
});

/* ------------------------------------------------------------------ negative controls ---------- */

const mods = await loadModules(REPO_ROOT);
const inline = inlineBanks1(mods);
const lits = scanSources(REPO_ROOT);
const loaded = { 1: loadPack(REPO_ROOT, 1), 2: loadPack(REPO_ROOT, 2), 3: loadPack(REPO_ROOT, 3) };
const allRecs = { 1: loaded[1].recs, 2: loaded[2].recs, 3: loaded[3].recs };

test('control A: a manifest image with no file, and a file no manifest names, are both caught', () => {
  const bad = clonePack(loaded[1], ({ manifest }) => {
    manifest.images.push({ ...manifest.images[0], id: 'f'.repeat(64), src: `/assets/images/${'f'.repeat(64)}.png`, occurrences: [] });
    manifest.images.splice(1, 1); // drops images[1]: its PNG becomes an orphan (and a record loses a child)
  });
  const F = new Findings();
  const t = checkTree(bad, F);
  assert.equal(t.missing.length, 1);
  assert.equal(t.orphans.length, 1);
  assert.ok(F.failures.some((f) => /not on disk/.test(f)) && F.failures.some((f) => /orphan file/.test(f)));
});

test('control B: a map that names a missing background, and a script op that names one, are dangling', async () => {
  const bad1 = clonePack(loaded[1], ({ json }) => { json.maps.maps[0].imageId = 99; });
  const F1 = new Findings();
  const pair1 = checkSpritePairing(bad1, F1, mods);
  const r1 = await checkReferences(bad1, F1, mods, pair1.analysis);
  assert.ok(r1.dangling.some((d) => d.key === 'images|mt/_IMG_M_99'), 'map imageId 99');
  const bad2 = clonePack(loaded[2], ({ json }) => { json.maps.scenes[0].functions.chunks[0].hex += '2f63'; }); // op47 (map image) id 0x63
  const F2 = new Findings();
  const pair2 = checkSpritePairing(bad2, F2, mods);
  const r2 = await checkReferences(bad2, F2, mods, pair2.analysis);
  assert.ok(r2.dangling.some((d) => d.key === 'images|mt/IMG_M_99'), 'scripted op47 id 99');
  assert.ok(F2.failures.some((f) => /DANGLING/.test(f)));
  const bad3 = clonePack(loaded[3], ({ json }) => { json.maps.scenes[0].functions.chunks[0].hex += '5c63'; }); // op92 (SFX) id 0x63
  const F3 = new Findings();
  const r3 = await checkReferences(bad3, F3, mods, checkSpritePairing(bad3, F3, mods).analysis);
  assert.ok(r3.dangling.some((d) => d.key === 'audio|snd/S_EFF_99.ogg'), 'scripted op92 SFX 99');
});

test('control C: a sprite definition dropped from sprites.json, or a catalog byte flipped, breaks provenance', async () => {
  const bad = clonePack(loaded[1], ({ json }) => { json.sprites.sprites.splice(0, 1); });
  const F = new Findings();
  await checkProvenance(bad, F, inline);
  assert.ok(F.failures.some((f) => /c\/_SPR_C_0.*not declared dead/.test(f)));
  const bad2 = clonePack(loaded[2], ({ json }) => { const row = json.catalogs.groups['0'].rows[0]; row.hex = row.hex.slice(0, -2) + (row.hex.endsWith('00') ? '01' : '00'); });
  const F2 = new Findings();
  checkCatalogBytes(bad2, F2);
  assert.ok(F2.failures.some((f) => /do not reassemble/.test(f)));
  const bad3 = clonePack(loaded[3], ({ json }) => { json['linked-text'].banks['t/T_S'].entries[0].text += '!'; });
  const F3 = new Findings();
  checkTextLayers(bad3, F3);
  assert.ok(F3.failures.some((f) => /t\/T_S: served strings differ/.test(f)));
});

test('control D: a truncated image container fails the part-child range check', () => {
  const bad = clonePack(loaded[2], ({ manifest }) => {
    const rec = manifest.records.find((r) => r.name === 'ino/IMG_NO_00');
    rec.imageIds = rec.imageIds.slice(0, 0);
  });
  const F = new Findings();
  const p = checkSpritePairing(bad, F, mods);
  assert.ok(p.problems.some((x) => /sno\/SPR_NO_00: part child \d+ but ino\/IMG_NO_00 holds 0 children|paired image ino\/IMG_NO_00/.test(x)), p.problems.join('\n'));
});

test('control E: a record the port stops naming (or a new one nobody decided on) fails the consumption check', async () => {
  const pack = loaded[1];
  const F0 = new Findings();
  const prov = await checkProvenance(pack, F0, inline);
  const pairing = checkSpritePairing(pack, F0, mods);
  const refs = await checkReferences(pack, F0, mods, pairing.analysis);
  const code = checkCode(pack, lits, allRecs);
  const native = checkNative(pack, F0, new Map());
  assert.deepEqual(F0.failures, []);
  code.evidence.delete('p/RMI'); // pretend src/ never names the item icon sheet
  const cons = classifyConsumption(pack, { prov, refs, code, pairing, native });
  const F = new Findings();
  checkDecisions(pack, F, cons, native);
  assert.ok(F.failures.some((f) => /p\/RMI.*no declared decision/.test(f)), F.failures.join('\n'));
});

test('pack 1 inline bank t/RTH_TOUCH pins Approved ROP1-B22, ROP1-B24, ROP1-B241, ROP1-B254 and ROP1-B382 while rejecting unapproved edits', async () => {
  // loadCommon 0x5bf50 loads bank 3 't/RTH_TOUCH' (0x6e870, VFS record 468);
  // HelpMenu_setText 0x499c8..0x49a18 reads entries topic+8 (9, 12, 13 and 15).
  const okF = new Findings();
  await checkProvenance(loaded[1], okF, inline);
  checkEvidence(REPO_ROOT, loaded[1], okF);
  assert.deepEqual(okF.failures, []);
  assert.equal(inline['t/RTH_TOUCH'][13], '이메일 :;nostalgic9ine@gmail.com');
  const rawRthTouch = decodeLinkedBank(refRecord(loaded[1], loaded[1].recs.get('t/RTH_TOUCH')));
  for (const [idx, badText] of [
    [9, rawRthTouch[9]],
    [12, rawRthTouch[12]],
    [13, rawRthTouch[13]],
    [15, rawRthTouch[15]],
    [8, `${inline['t/RTH_TOUCH'][8]}!`],
  ]) {
    const mutated = { ...inline, 't/RTH_TOUCH': inline['t/RTH_TOUCH'].map((s, i) => (i === idx ? badText : s)) };
    const F = new Findings();
    await checkProvenance(loaded[1], F, mutated);
    assert.deepEqual(F.failures, ['pack1.provenance: inline bank t/RTH_TOUCH: module strings differ from the decoded VFS record']);
  }
});

test('pack 1 inline override evidence names every approval each replacement carries', () => {
  // The same override string can carry several approved corrections: entry 9 corrects the duplicate
  // 인물파일파일 (B22), the missing map-touch space (B254) and the joined notebook names (B327) plus the B348 action spacing and the B382 icon spacing;
  // entry 12 corrects KET (B24), the double space (B254) and 어플리케이션->애플리케이션 (B313).
  // entry 3 (title 게임진행방식) is only B348; entry 15 carries B254, B288 and B348. HelpMenu_setText 0x499c8 selects bank3[topic+8] (0x499e8..0x49a18), HelpMenu_Render 0x49d1c 0x49da4..0x49db4 reads title.
  const ov = INLINE_BANK_OVERRIDES[1]['t/RTH_TOUCH'];
  const pairs = (o) => (Array.isArray(o.evidence[0]) ? o.evidence : [o.evidence]);
  assert.equal(ov[3].approvedId, 'ROP1-B348');
  assert.deepEqual(pairs(ov[3]).map(([, text]) => text), ['Approved ROP1-B348 (S08-R32-01)']);
  // Approved ROP1-B382 (S08-03) retarget: entry 9 also carries the icon-label spacing.
  assert.equal(ov[9].approvedId, 'ROP1-B22 + ROP1-B254 + ROP1-B327 + ROP1-B348 + ROP1-B382');
  assert.deepEqual(pairs(ov[9]).map(([, text]) => text), ['Approved ROP1-B22 (S08-02)', 'Approved ROP1-B254 (S08-Y03)', 'Approved ROP1-B327 (S08-01)', 'Approved ROP1-B348 (S08-R32-01)', 'Approved ROP1-B382 (S08-03)']);
  assert.equal(ov[12].approvedId, 'ROP1-B24 + ROP1-B254 + ROP1-B313');
  assert.deepEqual(pairs(ov[12]).map(([, text]) => text), ['Approved ROP1-B24 (S08-R3-02)', 'Approved ROP1-B254 (S08-Y03)', 'Approved ROP1-B313 (S08-01)']);
  assert.equal(ov[10].approvedId, 'ROP1-B288');
  assert.deepEqual(pairs(ov[10]).map(([, text]) => text), ['Approved ROP1-B288 (S08-02)']);
  assert.equal(ov[15].approvedId, 'ROP1-B254 + ROP1-B288 + ROP1-B348');
  assert.deepEqual(pairs(ov[15]).map(([, text]) => text), ['Approved ROP1-B254 (S08-Y03)', 'Approved ROP1-B288 (S08-02)', 'Approved ROP1-B348 (S08-R32-01)']);
  // B22 is marked once, where getHelpBody returns the corrected body; no duplicate above entry 9.
  const src = fs.readFileSync(path.join(REPO_ROOT, 'src/packs/rop1/domain/patches/help-overlay.js'), 'utf8');
  assert.equal(src.split('Approved ROP1-B22 (S08-02)').length - 1, 1);
  assert.equal(src.split('Approved ROP1-B288 (S08-02)').length - 1, 2);
  assert.equal(src.split('Approved ROP1-B348 (S08-R32-01)').length - 1, 3);
});

test('control G: a multi-evidence override fails when any one marker is missing', () => {
  const fake = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR ?? '/tmp'), 'ev-'));
  try {
    fs.writeFileSync(path.join(fake, 'help.js'), 'Approved ROP1-B22 (S08-02)\nApproved ROP1-B254 (S08-Y03)\n');
    const ok = new Findings();
    assertEvidence(fake, [['help.js', 'Approved ROP1-B22 (S08-02)'], ['help.js', 'Approved ROP1-B254 (S08-Y03)']], ok, 'ev', 'both');
    assert.deepEqual(ok.failures, []);
    const F = new Findings();
    assertEvidence(fake, [['help.js', 'Approved ROP1-B22 (S08-02)'], ['help.js', 'Approved ROP1-B24 (S08-R3-02)']], F, 'ev', 'missing');
    assert.deepEqual(F.failures, ["ev: missing: evidence 'Approved ROP1-B24 (S08-R3-02)' not found in help.js"]);
  } finally { fs.rmSync(fake, { recursive: true, force: true }); }
});

test('control F: an unreferenced file in the pack json set, and a stale pin source, are caught', () => {
  const F = new Findings();
  checkJsonSet(loaded[2], F, [], []); // neither the registry nor any literal names the fetched JSON
  assert.ok(F.failures.some((f) => /content\.json: neither the registry bootFiles nor a string literal/.test(f)));
  const F1 = new Findings();
  checkJsonSet(loaded[2], F1, [...mods.registry.ROP2_PACK.bootFiles], [{ kind: 'string', scope: 2, file: 'src/packs/rop2/adapters/boot.js', value: 'catalogs.json' }]);
  assert.ok(F1.failures.some((f) => /reference-only catalogs\.json is named by src\/packs\/rop2\/host\/boot\.js/.test(f)));
  const F2 = new Findings();
  const fake = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR ?? '/tmp'), 'pins-'));
  try {
    fs.mkdirSync(path.join(fake, 'tests', 'unit', 'rop6'), { recursive: true });
    fs.mkdirSync(path.join(fake, 'docs'));
    fs.writeFileSync(path.join(fake, 'tests', 'unit', 'rop6', 'rop6-build.test.js'), "'assets': { n: 1, bytes: 1 }");
    fs.writeFileSync(path.join(fake, 'docs', 'EXTRACTED_ASSETS.md'), '| 1 | `public/assets/` | 1 | 1 |');
    checkPinSources(fake, F2);
    assert.equal(F2.failures.length, 6, 'all three packs fail in both places');
  } finally { fs.rmSync(fake, { recursive: true, force: true }); }
});

/* ------------------------------------------------------------------ unit tests of the helpers -- */

test('scanLiterals is comment-, regex- and template-aware', () => {
  const src = [
    "const a = 'p/RMI'; // 'c/COMMENT'",
    '/* "s/BLOCK" */ const re = /["\'`]x\\/y/g;',
    'const t = `mt/_IMG_M_${a.b ? `nested/${1}` : "q"}_end`;',
    "const d = 4 / 2, e = \"a'b\";",
  ].join('\n');
  const got = scanLiterals(src);
  const strings = got.filter((l) => l.kind === 'string').map((l) => l.value);
  assert.deepEqual(strings, ['p/RMI', 'q', "a'b"]);
  const tpl = got.filter((l) => l.kind === 'template').map((l) => l.parts);
  assert.deepEqual(tpl, [['nested/', ''], ['mt/_IMG_M_', '_end']]);
});

test('stemMatches: exact, numeric tail, printf template; generic %s never counts', () => {
  assert.ok(stemMatches('i/IMG_GUI', 'i/IMG_GUI'));
  assert.ok(stemMatches('mt/IMG_M_', 'mt/IMG_M_07'));
  assert.ok(stemMatches('i/IMG_MINI_', 'i/IMG_MINI_04_T'));
  assert.ok(stemMatches('snd/S_BG_%02d.ogg', 'snd/S_BG_03.ogg'));
  assert.ok(!stemMatches('s/%s', 's/SPR_X'));
  assert.ok(!stemMatches('s/SPR_TITLE', 's/SPR_TITLESPR'));
  assert.ok(!stemMatches('i/IMG_C_', 'i/IMG_CH_00'));
});

test('APK -> VFS -> guest ELF chain: the zip reader inflates the VFS to the pinned container hash', () => {
  for (const n of [1, 2, 3]) {
    const zip = readZip(path.join(REPO_ROOT, PACKS[n].apk));
    const ref = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, PACKS[n].ref, 'manifest.json'), 'utf8'));
    const vfs = zip.read('assets/data.vfs.mp3');
    assert.equal(vfs.length, ref.source.container.bytes, `pack ${n} VFS length`);
    assert.equal(sha(vfs), ref.source.container.sha256, `pack ${n} VFS sha256 == reference container pin`);
    const elf = parseElf(zip.read(`assets/guest/libroomofprey${n}.arm32`));
    assert.ok(elf.funcs.length > 1500, 'symbols read');
    const names = nativeNameStrings(zip.read(`assets/guest/libroomofprey${n}.arm32`));
    assert.ok(names.includes(n === 1 ? 'snd/_S_BG_%02d.ogg' : 'snd/S_BG_%02d.ogg'));
  }
  const elf1 = parseElf(readZip(path.join(REPO_ROOT, PACKS[1].apk)).read('assets/guest/libroomofprey1.arm32'));
  assert.deepEqual(nativeStringUsers(elf1, 'snd/_S_BG_%02d.ogg'), ['LoadBGMSound']);
  assert.deepEqual(nativeStringUsers(elf1, 'i/RDI6_touch'), ['ItemData_loadItemData']);
});
