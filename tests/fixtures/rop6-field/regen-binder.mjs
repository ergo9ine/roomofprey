/* Regenerate tests/fixtures/rop6-field/binder-joins.json — the P6-AD binder
 * joins, re-derived THIS run from the guest binary + the shipped blobs (job
 * rop6-ui2). Run: node tests/fixtures/rop6-field/regen-binder.mjs */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { parseRoP6Field } from '../../../src/packs/rop6/render/field.js';

const BIN = '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32';
const D = fs.readFileSync(BIN);
const INFO = fs.readFileSync('public/assets6/blobs/gameui.png/0.bin');
const u32f = (off) => D.readUInt32LE(off); // code seg: file == va
const u32v = (va) => D.readUInt32LE(va < 0x916264 ? va : va - 0x1000);
const cstr = (a) => { const z = D.indexOf(0, a); return D.subarray(a, z).toString('latin1'); };
const poolAt = (off) => {
  const o = 12 + off;
  if (o < 12 || o >= INFO.length) return null;
  let z = o; while (z < INFO.length && INFO[z] !== 0) z += 1;
  const s = INFO.subarray(o, z);
  if (!s.length || [...s].some((c) => c < 0x20 || c > 0x7e)) return null;
  return s.toString('latin1');
};

function ins(start, words) {
  const r = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--bin', BIN, 'dis', `0x${start.toString(16)}`, String(words), 'thumb'], { encoding: 'utf-8' });
  const out = [];
  for (const l of r.stdout.replace(/\r/g, '').split('\n')) {
    const m = l.match(/^([0-9a-f]{8})\s+((?:[0-9a-f]{2}\s+)+)(.*)$/);
    if (!m) continue;
    out.push([parseInt(m[1], 16), m[3].split('<')[0].trim().replace(/\s+/g, ' ')]);
  }
  return out;
}

const RE = {
  ldrpc: /^ldr\.w (r\d+), \[pc, #0x([0-9a-f]+)\]$/,
  addpc: /^add (r\d+), pc$/,
  blfind: /^bl #0x113150$/,
  strr4: /^str\.w r2, \[r4, #0x([0-9a-f]+)\]$/,
  ldr94: /^ldr\.w r3, \[r3, #0x94\]$/,
  blx3: /^blx r3$/,
  ldr2x: /^ldr r2, \[(r\d+), r2\]$/,
  ldr2pc: /^ldr\.w r2, \[pc, #0x([0-9a-f]+)\]$/,
  movr1: /^movs r1, #(?:0x)?([0-9a-f]+)$/,
  ldr0r4: /^ldr\.w r0, \[r4, #0x([0-9a-f]+)\]$/,
};
const m = (re, b) => (b ? re.exec(b) : null);
const pcLit = (a, imm) => u32f(((a + 4) & ~3) + imm);

const stubs = {};
{
  const r = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--bin', BIN, 'sym', 'cBaseForm'], { encoding: 'utf-8' });
  for (const line of r.stdout.replace(/\r/g, '').split('\n')) {
    const mm = line.match(/^([0-9a-f]{8}) size=12\s+(_Z\d+cBaseForm\S+)/);
    if (mm) stubs[parseInt(mm[1], 16)] = mm[2];
  }
}
const T_BASE = 0x93c888;

function extract(fnStart, fnBytes, clsName) {
  const insAll = ins(fnStart, Math.max(8, Math.ceil(fnBytes / 2) + 32)).filter(([a]) => a < fnStart + fnBytes);
  const bases = {};
  insAll.forEach(([a, b], k) => {
    const mm = m(RE.ldrpc, b);
    if (!mm) return;
    const val = pcLit(a, parseInt(mm[2], 16));
    for (const [a2, b2] of insAll.slice(k + 1, k + 24)) {
      const m2 = m(RE.addpc, b2);
      if (m2 && m2[1] === mm[1]) { bases[mm[1]] = (val + a2 + 4) >>> 0; break; }
    }
  });
  const lookups = [];
  insAll.forEach(([a, b], k) => {
    if (!m(RE.blfind, b)) return;
    let name = null;
    for (let j = Math.max(0, k - 16); j < k; j += 1) {
      const mj = m(RE.ldrpc, insAll[j][1]);
      if (!mj || mj[1] !== 'r1') continue;
      const val = pcLit(insAll[j][0], parseInt(mj[2], 16));
      for (let j2 = j + 1; j2 < k; j2 += 1) {
        const m2 = m(RE.addpc, insAll[j2][1]);
        if (m2 && m2[1] === 'r1') { name = cstr(val + insAll[j2][0] + 4); break; }
      }
    }
    let member = null;
    for (let j = k + 1; j < Math.min(k + 16, insAll.length); j += 1) {
      const m2 = m(RE.strr4, insAll[j][1]);
      if (m2) { member = parseInt(m2[1], 16); break; }
      if (/^bl(x)? /.test(insAll[j][1])) break;
    }
    if (name && member !== null) lookups.push({ site: a, name, member });
  });
  const binds = [];
  insAll.forEach(([a, b], k) => {
    if (!m(RE.ldr94, b)) return;
    if (!m(RE.blx3, insAll[k + 1] ? insAll[k + 1][1] : null)) return;
    const mi = m(RE.ldr2x, insAll[k - 1] ? insAll[k - 1][1] : null);
    if (!mi) return;
    const tab = bases[mi[1]];
    if (tab === undefined) return;
    let lit = null; let idm = null; let memm = null;
    for (let j = k - 2; j > Math.max(-1, k - 9); j -= 1) {
      const mj = m(RE.ldr2pc, insAll[j][1]);
      if (mj && lit === null) lit = pcLit(insAll[j][0], parseInt(mj[1], 16));
      const mk = m(RE.movr1, insAll[j][1]);
      if (mk && idm === null) idm = parseInt(mk[1], 16);
      const mm2 = m(RE.ldr0r4, insAll[j][1]);
      if (mm2 && memm === null) memm = parseInt(mm2[1], 16);
    }
    if (lit === null || idm === null || memm === null) return;
    const slot = (tab + lit) >>> 0;
    const idx = (slot - T_BASE) / 4;
    const stub = u32v(slot);
    const rest = (stubs[stub] || '').replace(/^_Z\d+/, '');
    const mm = rest.startsWith(clsName) ? /^(.+)__(On[A-Za-z]+)P/.exec(rest.slice(clsName.length + 2)) : null;
    binds.push({ site: a, member: memm, id: idm, idx, stub, name: mm ? mm[1] : null, event: mm ? mm[2] : null });
  });
  return { lookups, binds };
}

function formElements(formId) {
  const bytes = fs.readFileSync(`public/assets6/blobs/gameui.png/1_${formId - 1}.bin`);
  const form = parseRoP6Form(bytes, { formIndex: formId - 1 });
  const rows = [];
  const walk = (c, ax, ay) => {
    const x = ax + c.runtimeX;
    const y = ay + c.runtimeY;
    const raw = c.offset + 0x14 <= bytes.length ? bytes.readUInt32LE(c.offset + 0x10) : 0xffffffff;
    if (raw !== 0xffffffff) {
      const nm = poolAt(raw);
      if (nm) rows.push({ name: nm, offset: c.offset, kind: c.kind, id16: c.id16, x, y, w: c.runtimeW, h: c.runtimeH });
    }
    for (const k of c.children) walk(k, x, y);
  };
  for (const c of form.children) walk(c, 0, 0);
  return rows;
}

// ---- derived keypad binds (no [tab,r2] load — fn from a GOT-like slot) ----
function keypadDerivedBinds() {
  const fnStart = 0x1a8db4; const fnBytes = 472;
  const i2 = ins(fnStart, fnBytes / 2 + 32).filter(([a]) => a < fnStart + fnBytes);
  const sites = [];
  i2.forEach(([a, b], k) => {
    if (!m(RE.ldr94, b)) return;
    if (!m(RE.blx3, i2[k + 1] ? i2[k + 1][1] : null)) return;
    const mm = (m(RE.ldr0r4, i2[k - 2] ? i2[k - 2][1] : null) || m(RE.ldr0r4, i2[k - 3] ? i2[k - 3][1] : null) || m(RE.ldr0r4, i2[k - 4] ? i2[k - 4][1] : null) || m(RE.ldr0r4, i2[k - 5] ? i2[k - 5][1] : null));
    if (!mm) return;
    sites.push({ site: [2,3,4,5].map((q) => i2[k - q] && m(RE.ldr0r4, i2[k - q][1]) ? i2[k - q][0] : null).find((x) => x !== null && x !== undefined), member: parseInt(mm[1], 16), id: 1, fnSlot: 0x93d8e0 });
  });
  const KEY_AT = { 0x128: 0, 0x100: 1, 0x104: 2, 0x108: 3, 0x10c: 4, 0x110: 5, 0x114: 6, 0x118: 7, 0x11c: 8, 0x120: 9, 0x124: 10, 0x12c: 11 };
  const CHAR_AT = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#'];
  return sites.map((s) => ({ ...s, key: KEY_AT[s.member] ?? null, char: KEY_AT[s.member] === undefined ? null : CHAR_AT[KEY_AT[s.member]] }));
}

// ---- field census over all 542 blobs ----
function fieldCensus() {
  let children = 0; let hasEvent = 0; let zoom100 = 0;
  const types = {}; const scripts = new Set();
  for (const f of fs.readdirSync('public/assets6/blobs/slm.png/')) {
    if (!f.startsWith('1_')) continue;
    const p = parseRoP6Field(fs.readFileSync(`public/assets6/blobs/slm.png/${f}`), parseInt(f.slice(2)));
    for (const c of p.children) {
      children += 1;
      types[c.typeName] = (types[c.typeName] || 0) + 1;
      if (c.zoom === 100) zoom100 += 1;
      if (c.hasEvent === true) { hasEvent += 1; scripts.add(c.scriptNum); }
    }
  }
  const sk = [...scripts].sort((a, b) => a - b);
  return { children, types, hasEvent, zoom100, firingScriptNums: sk.length, minScript: sk[0] ?? null, maxScript: sk[sk.length - 1] ?? null };
}

const talent = extract(0x12b034, 8928, 'cBaseFormTalent');
const keypad = extract(0x116cbc, 4294, 'cBaseFormMiniGame_Keypad');
const charmenu = extract(0x121144, 9770, 'cBaseFormCharacterMenu');
const charmenuDerived = extract(0x180f70, 1816, 'CharacterMenu');
const keypadDerived = keypadDerivedBinds();

const elTalent = formElements(23);
const elKeypad = formElements(11);
const elCos = formElements(20);
const cellOf = (rows, name) => rows.filter((r) => r.name === name).map((r) => ({ offset: r.offset, id16: r.id16, rect: [r.x, r.y, r.w, r.h] }));

const out = {
  source: 'libmyst2.original.4a6c17d3.arm32 + public/assets6/blobs/{gameui,slm}.png',
  marker: '[p6-AD-binder-fixture]',
  stubTable: { base: T_BASE, entries: 447, first: u32v(T_BASE), last: u32v(T_BASE + 446 * 4) },
  pool: { infoOffA: INFO.readUInt32LE(4), poolSizeBytes: INFO.length - INFO.readUInt32LE(4) },
  talent: {
    lookups: talent.lookups.length,
    binds: talent.binds.length,
    namedElements: elTalent.length,
    answerCells: ['_sgYesBut0', '_sgYesBut1', '_sgNoBut0', '_sgNoBut1'].map((n) => ({ name: n, cells: cellOf(elTalent, n) })),
    skipCell: cellOf(elTalent, '_sgSkipBut'),
    cancelCell: cellOf(elTalent, '_sgCancelBut'),
    bindCheck: [
      { member: 0x108, id: 2, name: '_sgYesBut0', event: 'OnAction' },
      { member: 0x144, id: 2, name: '_sgYesBut1', event: 'OnAction' },
      { member: 0x110, id: 2, name: '_sgNoBut0', event: 'OnAction' },
      { member: 0x148, id: 2, name: '_sgNoBut1', event: 'OnAction' },
    ].map((w) => ({ ...w, ...(() => { const b = talent.binds.find((x) => x.member === w.member && x.id === 2); return b ? { site: b.site, stub: b.stub, idx: b.idx, ok: b.name === w.name } : { ok: false }; })() })),
  },
  keypad: {
    lookups: keypad.lookups.length,
    baseBinds: keypad.binds.length,
    namedElements: elKeypad.length,
    derivedDigitBinds: keypadDerived.map((s) => ({ site: s.site, member: s.member, id: s.id, key: s.key, char: s.char, name: (keypad.lookups.find((l) => l.member === s.member) || {}).name ?? null, fnSlot: s.fnSlot })),
    digitCells: ['Key0', 'Key1', 'Key2', 'Key3', 'Key4', 'Key5', 'Key6', 'Key7', 'Key8', 'Key9', 'KeyStar', 'KeySharp'].map((n) => ({ name: `m_pnlTouch_${n}`, cells: cellOf(elKeypad, `m_pnlTouch_${n}`) })),
  },
  charmenu: {
    lookups: charmenu.lookups.length,
    baseBinds: charmenu.binds.length,
    derivedBinds: charmenuDerived.binds.length,
    namedElements: elCos.length,
    derivedBindCheck: charmenuDerived.binds.map((b) => ({ site: b.site, member: b.member, id: b.id, stubAddr: b.stub })),
    arrowCells: ['m_pnlTouch_Costume_Head_LeftBtn', 'm_pnlTouch_Costume_Head_RightBtn', 'm_pnlTouch_Costume_Body_LeftBtn', 'm_pnlTouch_Costume_Body_RightBtn', 'm_pnlTouch_CharacterList_LeftBtn', 'm_pnlTouch_CharacterList_RightBtn'].map((n) => ({ name: n, cells: cellOf(elCos, n) })),
    twinBinds: ['m_sgCostume_Head_LeftBtn', 'm_sgCostume_Head_RightBtn', 'm_sgCostume_Body_LeftBtn', 'm_sgCostume_Body_RightBtn', 'm_sgCharacterList_LeftBtn', 'm_sgCharacterList_RightBtn'].map((n) => {
      const b = charmenu.binds.find((x) => x.name === n && x.event === 'OnAction');
      return b ? { name: n, site: b.site, member: b.member, stub: b.stub, idx: b.idx } : { name: n, ok: false };
    }),
  },
  fieldCensus: fieldCensus(),
};
fs.writeFileSync('tests/fixtures/rop6-field/binder-joins.json', `${JSON.stringify(out, null, 1)}\n`);
console.log('wrote tests/fixtures/rop6-field/binder-joins.json');
console.log(JSON.stringify({ talent: out.talent.bindCheck, derivedBindCheck: out.charmenu.derivedBindCheck, census: out.fieldCensus }, null, 1));
