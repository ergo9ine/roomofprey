#!/usr/bin/env node
/** Instant (< 50 ms) 6-APK Knowledge Base query CLI (`npm run kb:query`).
 *
 * Reads tracked compact JSON summaries under `reference/kb/rop{1..6}/` directly
 * without ever opening an APK. Touches `.cache/apk-kb/` only for `--full`
 * SQLite instruction-level xrefs/strings or `--dis` raw disassembly slices.
 *
 * Usage:
 *   node tools/apk-kb/query.mjs --pack 1 --addr 0x3c878
 *   node tools/apk-kb/query.mjs --pack 1 --sym GameFrame_checkTouchPoint
 *   node tools/apk-kb/query.mjs --pack 1 dwarf GameData
 *   node tools/apk-kb/query.mjs --pack 4 jni NativeBridge_touch
 *   node tools/apk-kb/query.mjs --pack 5 dex AudioBridge
 *   node tools/apk-kb/query.mjs --pack 6 xref 0x148bbc --bin guest_theater
 *   node tools/apk-kb/query.mjs --pack 6 op 182
 *   node tools/apk-kb/query.mjs --pack 1 --asset c/RPT
 *   node tools/apk-kb/query.mjs --pack 1 --str title
 *   node tools/apk-kb/query.mjs --pack 6 --meta
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');

const MODE_LABELS = { a: 'arm', t: 'thumb', 6: 'aarch64' };
const SRC_LABELS = { s: 'symtab', d: 'dynsym' };
const KIND_LABELS = { f: 'func', o: 'obj', j: 'jni', u: 'other' };

const hex = (n) => `0x${Number(n).toString(16)}`;

function readKbJson(root, packId, filename) {
  const file = path.join(root, 'reference', 'kb', `rop${packId}`, filename);
  if (!existsSync(file)) {
    throw new Error(`KB artifact missing: ${file} (run \`npm run kb:build\` first)`);
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

function parseAddr(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const s = String(val).trim();
  if (/^0x[0-9a-f]+$/i.test(s)) return Number.parseInt(s, 16);
  if (/^\d+$/.test(s)) return Number.parseInt(s, 10);
  return null;
}

/** O(log N) binary search in sorted symbols array `[va, size, name, mode, src, kind]`. */
function findSymbolAt(symbols, rawVa) {
  const va = rawVa & ~1;
  let lo = 0;
  let hi = symbols.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (symbols[mid][0] <= va) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (idx < 0) return null;

  // Scan back past duplicate/alias starts or enclosing functions overlapping va
  let best = null;
  let bestIdx = -1;
  for (let i = idx; i >= 0 && i >= idx - 32; i -= 1) {
    const s = symbols[i];
    const start = s[0];
    const size = s[1];
    const span = size > 0 ? size : 4;
    if (start <= va && va < start + span) {
      if (
        best === null
        || start > best[0]
        || (start === best[0] && span < (best[1] || 4))
        || (start === best[0] && s[4] === 's' && best[4] !== 's')
      ) {
        best = s;
        bestIdx = i;
      }
    }
  }
  // Fallback: nearest preceding function if unsized
  if (best === null) {
    for (let i = idx; i >= 0 && i >= idx - 8; i -= 1) {
      const s = symbols[i];
      if (s[5] === 'f' || s[5] === 'j') {
        const nextStart = i + 1 < symbols.length ? symbols[i + 1][0] : s[0] + 0x10000;
        if (va < nextStart && va - s[0] < 0x10000) {
          best = s;
          bestIdx = i;
          break;
        }
      }
    }
  }
  if (!best) return null;
  return {
    symIdx: bestIdx,
    va: best[0],
    vaHex: hex(best[0]),
    size: best[1],
    offset: va - best[0],
    offsetHex: `+${hex(va - best[0])}`,
    name: best[2],
    mode: MODE_LABELS[best[3]] ?? best[3],
    source: SRC_LABELS[best[4]] ?? best[4],
    kind: KIND_LABELS[best[5]] ?? best[5],
  };
}

function selectBinaries(doc, binOpt, defaultGuestOnly = false) {
  const available = Object.keys(doc.binaries);
  if (binOpt && binOpt !== 'all') {
    if (!doc.binaries[binOpt]) {
      throw new Error(`Binary role ${JSON.stringify(binOpt)} not found in pack ${doc.pack} (available: ${available.join(', ')})`);
    }
    return [binOpt];
  }
  if (defaultGuestOnly && !binOpt) {
    return available.filter((k) => k === 'guest' || k === 'guest_theater');
  }
  return available;
}

export async function queryKb({
  root = REPO_ROOT,
  pack,
  cmd,
  value = '',
  bin = null,
  limit = 40,
  full = false,
  count = 40,
} = {}) {
  const t0 = performance.now();
  const packId = Number(pack);
  if (!Number.isInteger(packId) || packId < 1 || packId > 6) {
    throw new Error(`--pack must be 1..6 (got ${JSON.stringify(pack)})`);
  }

  let result;

  if (cmd === 'meta') {
    const manifest = readKbJson(root, packId, 'manifest.json');
    result = { pack: packId, cmd: 'meta', manifest };
  } else if (cmd === 'at' || cmd === 'addr') {
    const va = parseAddr(value);
    if (va === null) throw new Error(`Invalid virtual address: ${JSON.stringify(value)}`);
    const symDoc = readKbJson(root, packId, 'symbols.json');
    const roles = selectBinaries(symDoc, bin, true);
    const matches = [];
    for (const role of roles) {
      const hit = findSymbolAt(symDoc.binaries[role].symbols, va);
      if (hit) matches.push({ binary: role, ...hit });
    }
    if (matches.length === 0 && !bin && symDoc.binaries.bridge) {
      const hit = findSymbolAt(symDoc.binaries.bridge.symbols, va);
      if (hit) matches.push({ binary: 'bridge', ...hit });
    }
    result = { pack: packId, cmd: 'at', query: hex(va), matches };
  } else if (cmd === 'sym') {
    const needle = String(value).toLowerCase();
    if (!needle) throw new Error('sym query requires a non-empty search string');
    const symDoc = readKbJson(root, packId, 'symbols.json');
    const roles = selectBinaries(symDoc, bin, false);
    const matches = [];
    const importMatches = [];
    for (const role of roles) {
      const b = symDoc.binaries[role];
      for (const s of b.symbols) {
        if (s[2].toLowerCase().includes(needle)) {
          matches.push({
            binary: role,
            va: s[0],
            vaHex: hex(s[0]),
            size: s[1],
            name: s[2],
            mode: MODE_LABELS[s[3]] ?? s[3],
            source: SRC_LABELS[s[4]] ?? s[4],
            kind: KIND_LABELS[s[5]] ?? s[5],
          });
          if (matches.length >= limit) break;
        }
      }
      if (matches.length < limit) {
        for (const imp of b.imports ?? []) {
          if (imp.toLowerCase().includes(needle)) {
            importMatches.push({ binary: role, name: imp, kind: 'import' });
            if (importMatches.length >= limit) break;
          }
        }
      }
    }
    result = { pack: packId, cmd: 'sym', query: value, matches, importMatches };
  } else if (cmd === 'jni') {
    const needle = String(value || '').toLowerCase();
    const dexDoc = readKbJson(root, packId, 'dex-bridge.json');
    const bindings = dexDoc.jniBindings.filter(
      (b) => !needle
        || b.methodName.toLowerCase().includes(needle)
        || b.className.toLowerCase().includes(needle)
        || (b.bridgeSymbol && b.bridgeSymbol.toLowerCase().includes(needle))
        || b.expectedJniSymbol.toLowerCase().includes(needle),
    );
    result = {
      pack: packId,
      cmd: 'jni',
      query: value,
      dexSha256: dexDoc.dexSha256,
      totalBindings: dexDoc.jniBindings.length,
      matches: bindings.slice(0, limit).map((b) => ({
        ...b,
        bridgeVaHex: b.bridgeVa !== null ? hex(b.bridgeVa) : null,
      })),
    };
  } else if (cmd === 'dex') {
    const needle = String(value || '').toLowerCase();
    const dexDoc = readKbJson(root, packId, 'dex-bridge.json');
    const classes = [];
    for (const cls of dexDoc.classes) {
      const clsMatch = !needle || cls.name.toLowerCase().includes(needle);
      const matchingMethods = cls.methods.filter(
        (m) => clsMatch || m.name.toLowerCase().includes(needle) || m.proto.toLowerCase().includes(needle),
      );
      if (clsMatch || matchingMethods.length > 0) {
        const disMap = dexDoc.hostDisasm?.[cls.name] ?? {};
        classes.push({
          name: cls.name,
          super: cls.super,
          fields: cls.fields.length,
          methods: matchingMethods.slice(0, limit).map((m) => {
            const key = `${m.name}${m.proto}`;
            const insns = disMap[key];
            return {
              kind: m.kind,
              name: m.name,
              proto: m.proto,
              midx: m.midx,
              codeOff: m.codeOff,
              codeOffHex: m.codeOff ? hex(m.codeOff) : null,
              insnsCount: insns ? insns.length : (m.insnsSize ?? 0),
              disasmPreview: insns ? insns.slice(0, 12) : undefined,
            };
          }),
        });
      }
      if (classes.length >= limit) break;
    }
    result = { pack: packId, cmd: 'dex', query: value, dexSha256: dexDoc.dexSha256, stats: dexDoc.stats, classes };
  } else if (cmd === 'dwarf') {
    const needle = String(value || '').toLowerCase();
    const dwarfDoc = readKbJson(root, packId, 'dwarf.json');
    if (dwarfDoc.stripped) {
      result = { pack: packId, cmd: 'dwarf', query: value, stripped: true, structs: [], enums: [], functions: [] };
    } else {
      const structs = dwarfDoc.structs
        .filter((s) => !needle || s.n.toLowerCase().includes(needle))
        .slice(0, limit)
        .map((s) => ({
          name: s.n,
          byteSize: s.sz,
          kind: s.k === 's' ? 'struct' : s.k === 'c' ? 'class' : 'union',
          members: s.m.map(([mn, off, mt]) => ({ name: mn, offset: off, offsetHex: hex(off), type: mt })),
        }));
      const enums = dwarfDoc.enums
        .filter((e) => !needle || e.n.toLowerCase().includes(needle))
        .slice(0, limit)
        .map((e) => ({ name: e.n, byteSize: e.sz, values: e.e }));
      const files = dwarfDoc.files ?? [];
      const functions = [];
      for (const fn of dwarfDoc.functions) {
        if (!needle || fn[2].toLowerCase().includes(needle) || fn[3].toLowerCase().includes(needle)) {
          functions.push({
            lowPc: fn[0],
            lowPcHex: hex(fn[0]),
            highPc: fn[1],
            highPcHex: hex(fn[1]),
            name: fn[2],
            linkageName: fn[3],
            file: fn[4] >= 0 ? files[fn[4]] : null,
            line: fn[5],
            params: fn[6],
          });
          if (functions.length >= limit) break;
        }
      }
      result = { pack: packId, cmd: 'dwarf', query: value, stripped: false, structs, enums, functions };
    }
  } else if (cmd === 'xref') {
    const symDoc = readKbJson(root, packId, 'symbols.json');
    const xrefDoc = readKbJson(root, packId, 'xrefs-summary.json');
    const roles = selectBinaries(symDoc, bin, true);
    const addr = parseAddr(value);
    const needle = addr === null ? String(value).toLowerCase() : null;
    const targets = [];

    for (const role of roles) {
      const syms = symDoc.binaries[role].symbols;
      const xbin = xrefDoc.binaries[role];
      let targetIdx = -1;
      if (addr !== null) {
        const hit = findSymbolAt(syms, addr);
        if (hit) targetIdx = hit.symIdx;
      } else {
        targetIdx = syms.findIndex((s) => s[2].toLowerCase() === needle);
        if (targetIdx < 0) targetIdx = syms.findIndex((s) => s[2].toLowerCase().includes(needle));
      }
      if (targetIdx < 0) continue;
      const tsym = syms[targetIdx];
      const callers = [];
      const callees = [];
      for (const [cIdx, dIdx, cnt] of xbin.callGraph) {
        if (dIdx === targetIdx && callers.length < limit) {
          const cs = syms[cIdx];
          callers.push({ va: cs[0], vaHex: hex(cs[0]), name: cs[2], count: cnt });
        }
        if (cIdx === targetIdx && callees.length < limit) {
          const ds = syms[dIdx];
          callees.push({ va: ds[0], vaHex: hex(ds[0]), name: ds[2], count: cnt });
        }
      }
      const switches = xbin.switchTables.filter((st) => st.symIdx === targetIdx);
      const entry = {
        binary: role,
        target: { va: tsym[0], vaHex: hex(tsym[0]), size: tsym[1], name: tsym[2] },
        callers,
        callees,
        switchTables: switches.map((st) => ({ vaHex: hex(st.va), kind: st.kind, count: st.count, uniqueTargets: st.uniqueTargets })),
      };
      if (full) {
        const dbPath = path.join(root, '.cache', 'apk-kb', `rop${packId}`, 'edges-full.sqlite');
        if (existsSync(dbPath)) {
          const { DatabaseSync } = await import('node:sqlite');
          const db = new DatabaseSync(dbPath, { open: true, readOnly: true });
          try {
            const qVa = addr !== null ? (addr & ~1) : tsym[0];
            entry.instructionIncoming = db
              .prepare('SELECT src_va, dst_va, kind, caller_va FROM edges WHERE bin = ? AND (dst_va = ? OR callee_va = ?) LIMIT ?')
              .all(role, qVa, tsym[0], limit)
              .map((r) => ({ srcVaHex: hex(r.src_va), dstVaHex: hex(r.dst_va), kind: r.kind, callerVaHex: hex(r.caller_va) }));
          } finally {
            db.close();
          }
        }
      }
      targets.push(entry);
    }
    result = { pack: packId, cmd: 'xref', query: value, targets };
  } else if (cmd === 'str') {
    const needle = String(value || '').toLowerCase();
    if (!needle) throw new Error('str query requires a non-empty search string');
    const strDoc = readKbJson(root, packId, 'strings.json');
    const roles = selectBinaries(strDoc, bin, false);
    const matches = [];
    for (const role of roles) {
      for (const [va, text] of strDoc.binaries[role].strings) {
        if (text.toLowerCase().includes(needle)) {
          matches.push({ binary: role, va, vaHex: hex(va), text });
          if (matches.length >= limit) break;
        }
      }
    }
    result = { pack: packId, cmd: 'str', query: value, matches };
  } else if (cmd === 'op') {
    const opDoc = readKbJson(root, packId, 'opcodes-and-formats.json');
    const rawKey = String(value || '').trim();
    const numId = /^\d+$/.test(rawKey) ? rawKey : null;
    const matches = [];
    if (opDoc.vmFamily === 'cflScript') {
      if (numId !== null && opDoc.opcodes[numId]) {
        matches.push({ id: Number(numId), ...opDoc.opcodes[numId] });
      } else {
        const needle = rawKey.toLowerCase();
        for (const [id, row] of Object.entries(opDoc.opcodes)) {
          if (!needle || String(row.n).toLowerCase().includes(needle)) {
            matches.push({ id: Number(id), ...row });
            if (matches.length >= limit) break;
          }
        }
      }
    } else if (numId !== null) {
      const fnW = opDoc.functionWidths?.[numId];
      const condW = opDoc.conditionWidths?.[numId];
      const condName = opDoc.conditionNames?.[numId] ?? null;
      const sem = opDoc.functionSemantics?.[numId] ?? null;
      if (fnW !== undefined || condW !== undefined) {
        matches.push({ id: Number(numId), functionWidth: fnW ?? null, conditionWidth: condW ?? null, conditionName: condName, semantics: sem });
      }
    } else {
      const needle = rawKey.toLowerCase();
      for (const [id, w] of Object.entries(opDoc.functionWidths ?? {})) {
        const sem = opDoc.functionSemantics?.[id];
        const semText = sem ? JSON.stringify(sem).toLowerCase() : '';
        if (!needle || semText.includes(needle)) {
          matches.push({ id: Number(id), functionWidth: w, semantics: sem ?? null });
          if (matches.length >= limit) break;
        }
      }
    }
    result = {
      pack: packId,
      cmd: 'op',
      query: value,
      vmFamily: opDoc.vmFamily,
      sourceModules: opDoc.sourceModules,
      matches,
    };
  } else if (cmd === 'asset') {
    const needle = String(value || '').trim();
    const assetDoc = readKbJson(root, packId, 'assets-index.json');
    const byIdx = /^\d+$/.test(needle) ? Number(needle) : null;
    const lower = needle.toLowerCase();
    const matches = [];
    for (const r of assetDoc.records) {
      const [index, name, bytes, sha12, loc, subpath] = r;
      if (
        (byIdx !== null && index === byIdx)
        || (lower && (name.toLowerCase().includes(lower) || subpath.toLowerCase().includes(lower)))
        || !needle
      ) {
        const baseDir = assetDoc.locLegend[loc] ?? '';
        matches.push({
          index,
          name,
          bytes,
          sha256Prefix: sha12,
          path: baseDir ? `${baseDir}/${subpath}` : subpath,
        });
        if (matches.length >= limit) break;
      }
    }
    result = {
      pack: packId,
      cmd: 'asset',
      query: value,
      counts: assetDoc.counts,
      matches,
    };
  } else if (cmd === 'dis') {
    const va = parseAddr(value);
    if (va === null) throw new Error(`dis requires a virtual address (got ${JSON.stringify(value)})`);
    const manifest = readKbJson(root, packId, 'manifest.json');
    const role = bin || 'guest';
    const entry = role === 'bridge'
      ? manifest.bridge
      : manifest.guests.find((g) => g.role === role);
    if (!entry) throw new Error(`Binary role ${JSON.stringify(role)} not found in pack ${packId}`);
    const binAbs = path.join(root, entry.cachePath);
    if (!existsSync(binAbs)) {
      throw new Error(`Cached binary missing: ${binAbs} (run \`npm run kb:build -- --pack ${packId}\`)`);
    }
    const { selectAuditPython } = await import('./packs.mjs');
    const { spawnSync } = await import('node:child_process');
    const py = selectAuditPython({ root, requireCapstone: true });
    if (!py) throw new Error('Python with capstone is required for --dis');
    const script = [
      'import json, sys, struct',
      'from elftools.elf.elffile import ELFFile',
      'import capstone',
      'p, va, cnt, arch, mode_hint = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]',
      'with open(p, "rb") as f: data = f.read()',
      'with open(p, "rb") as f:',
      '    elf = ELFFile(f)',
      '    segs = [(s["p_vaddr"], s["p_offset"], s["p_filesz"]) for s in elf.iter_segments() if s["p_type"]=="PT_LOAD"]',
      'addr = (va & ~1) if arch == "arm32" else va',
      'off = next((o + addr - v for v, o, sz in segs if v <= addr < v + sz), None)',
      'if off is None: raise SystemExit(f"vaddr {hex(addr)} not in PT_LOAD")',
      'if arch == "aarch64": md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)',
      'elif (va & 1) or mode_hint == "thumb": md = capstone.Cs(capstone.CS_ARCH_ARM, capstone.CS_MODE_THUMB)',
      'else: md = capstone.Cs(capstone.CS_ARCH_ARM, capstone.CS_MODE_ARM)',
      'insns = [f"{i.address:08x}  {i.mnemonic:<8s} {i.op_str}".rstrip() for i in list(md.disasm(data[off:off + cnt * 4], addr))[:cnt]]',
      'print(json.dumps(insns))',
    ].join('\n');
    const r = spawnSync(py.exe, [...py.prefix, '-c', script, binAbs, String(va), String(count), entry.arch, entry.dominantMode ?? 'arm'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    if (r.status !== 0) throw new Error(r.stderr || r.stdout || 'disasm failed');
    result = { pack: packId, cmd: 'dis', binary: role, addr: hex(va), lines: JSON.parse(r.stdout) };
  } else {
    throw new Error(`Unknown query command: ${JSON.stringify(cmd)}`);
  }

  result.elapsedMs = Number((performance.now() - t0).toFixed(2));
  return result;
}

const FLAG_CMDS = new Map([
  ['--addr', 'at'],
  ['--at', 'at'],
  ['--sym', 'sym'],
  ['--jni', 'jni'],
  ['--dex', 'dex'],
  ['--dwarf', 'dwarf'],
  ['--xref', 'xref'],
  ['--str', 'str'],
  ['--op', 'op'],
  ['--asset', 'asset'],
  ['--dis', 'dis'],
]);
const POSITIONAL_CMDS = new Set(['meta', 'at', 'addr', 'sym', 'jni', 'dex', 'dwarf', 'xref', 'str', 'op', 'asset', 'dis']);

export function parseCliArgs(argv) {
  const opts = { pack: null, cmd: null, value: '', bin: null, limit: 40, json: false, full: false, count: 40 };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--pack' || a === '-p') { opts.pack = Number(argv[++i]); }
    else if (a === '--bin') { opts.bin = argv[++i]; }
    else if (a === '--limit') { opts.limit = Number(argv[++i]); }
    else if (a === '--count') { opts.count = Number(argv[++i]); }
    else if (a === '--json') { opts.json = true; }
    else if (a === '--full') { opts.full = true; }
    else if (a === '--meta') { opts.cmd = 'meta'; }
    else if (FLAG_CMDS.has(a)) { opts.cmd = FLAG_CMDS.get(a); opts.value = argv[++i] ?? ''; }
    else if (a.startsWith('--')) { throw new Error(`Unknown flag: ${a}`); }
    else { positional.push(a); }
  }
  if (!opts.cmd && positional.length > 0 && POSITIONAL_CMDS.has(positional[0])) {
    opts.cmd = positional[0] === 'addr' ? 'at' : positional[0];
    opts.value = positional[1] ?? '';
    if (opts.cmd === 'dis' && positional[2]) opts.count = Number(positional[2]);
  }
  if (!opts.pack) throw new Error('Missing required --pack <1..6>');
  if (!opts.cmd) throw new Error('Missing query command (e.g. --addr 0x..., --sym ..., --jni ..., --dex ..., --dwarf ..., --xref ..., --str ..., --op ..., --asset ..., --meta)');
  return opts;
}

function formatHuman(res) {
  const lines = [];
  if (res.cmd === 'at') {
    if (res.matches.length === 0) lines.push(`pack ${res.pack} @ ${res.query}: no symbol match`);
    for (const m of res.matches) {
      lines.push(`[${m.binary}] ${res.query} -> ${m.name}${m.offsetHex} (${m.vaHex} size=${m.size} ${m.mode} ${m.source} ${m.kind})`);
    }
  } else if (res.cmd === 'sym') {
    for (const m of res.matches) {
      lines.push(`[${m.binary}] ${m.vaHex.padEnd(10)} size=${String(m.size).padEnd(6)} ${m.mode.padEnd(7)} ${m.name}`);
    }
    for (const imp of res.importMatches) {
      lines.push(`[${imp.binary}] IMPORT     ${imp.name}`);
    }
    if (res.matches.length === 0 && res.importMatches.length === 0) lines.push(`No symbols matching ${JSON.stringify(res.query)}`);
  } else if (res.cmd === 'jni') {
    for (const b of res.matches) {
      lines.push(`${b.className}->${b.methodName}${b.proto} => ${b.bridgeSymbol ?? '(unmatched)'} @ ${b.bridgeVaHex ?? '-'}`);
    }
    if (res.matches.length === 0) lines.push(`No JNI bindings matching ${JSON.stringify(res.query)}`);
  } else if (res.cmd === 'dex') {
    for (const c of res.classes) {
      lines.push(`CLASS ${c.name} extends ${c.super ?? 'none'} (${c.fields} fields, ${c.methods.length} methods)`);
      for (const m of c.methods) {
        lines.push(`  ${m.kind.padEnd(7)} midx=${m.midx} code=${m.codeOffHex ?? 'native'} ${m.name}${m.proto}`);
      }
    }
  } else if (res.cmd === 'dwarf') {
    if (res.stripped) {
      lines.push(`pack ${res.pack}: DWARF stripped (no debug sections)`);
    } else {
      for (const s of res.structs) {
        lines.push(`${s.kind} ${s.name} (size=${s.byteSize}, ${s.members.length} members)`);
        for (const m of s.members.slice(0, 20)) lines.push(`  +${m.offsetHex.padEnd(6)} ${m.type} ${m.name}`);
      }
      for (const e of res.enums) lines.push(`enum ${e.name} (size=${e.byteSize}, ${e.values.length} values)`);
      for (const fn of res.functions) lines.push(`fn ${fn.lowPcHex}..${fn.highPcHex} ${fn.name}(${fn.params.join(', ')}) [${fn.file ?? '?'}:${fn.line}]`);
      if (res.structs.length === 0 && res.enums.length === 0 && res.functions.length === 0) {
        lines.push(`No DWARF matches for ${JSON.stringify(res.query)}`);
      }
    }
  } else if (res.cmd === 'xref') {
    for (const t of res.targets) {
      lines.push(`[${t.binary}] ${t.target.name} @ ${t.target.vaHex} (callers=${t.callers.length}, callees=${t.callees.length}, switches=${t.switchTables.length})`);
      for (const c of t.callers.slice(0, 15)) lines.push(`  <- ${c.vaHex} ${c.name} (x${c.count})`);
      for (const c of t.callees.slice(0, 15)) lines.push(`  -> ${c.vaHex} ${c.name} (x${c.count})`);
    }
    if (res.targets.length === 0) lines.push(`No xref target matching ${JSON.stringify(res.query)}`);
  } else if (res.cmd === 'str') {
    for (const m of res.matches) lines.push(`[${m.binary}] ${m.vaHex} ${JSON.stringify(m.text)}`);
    if (res.matches.length === 0) lines.push(`No strings matching ${JSON.stringify(res.query)}`);
  } else if (res.cmd === 'op') {
    for (const m of res.matches) lines.push(`op ${m.id}: ${JSON.stringify(m)}`);
    if (res.matches.length === 0) lines.push(`No opcode matching ${JSON.stringify(res.query)}`);
  } else if (res.cmd === 'asset') {
    for (const m of res.matches) lines.push(`#${m.index} ${m.name || '(unnamed)'} ${m.bytes} B sha=${m.sha256Prefix} -> ${m.path}`);
    if (res.matches.length === 0) lines.push(`No assets matching ${JSON.stringify(res.query)}`);
  } else if (res.cmd === 'dis') {
    for (const l of res.lines) lines.push(l);
  } else if (res.cmd === 'meta') {
    const mf = res.manifest;
    lines.push(`pack ${mf.pack} (${mf.slug}) apk=${mf.apk.name} (${mf.apk.bytes} B, sha256=${mf.apk.sha256})`);
    lines.push(`  container=${mf.container.entry} (${mf.container.bytes} B, sha256=${mf.container.sha256})`);
    for (const g of mf.guests) lines.push(`  ${g.role}: ${g.entry} (${g.bytes} B, ${g.dominantMode}, defined=${g.definedCount}, sha256=${g.sha256})`);
    lines.push(`  bridge: ${mf.bridge.entry} (${mf.bridge.bytes} B, dynsym=${mf.bridge.dynsymCount}, jni=${mf.bridge.jniExportsCount}, sha256=${mf.bridge.sha256})`);
    lines.push(`  dex: classes=${mf.dex.classCount}, host=${mf.dex.hostClassCount}, native=${mf.dex.nativeMethodCount}, sha256=${mf.dex.sha256}`);
  }
  lines.push(`(${res.elapsedMs} ms)`);
  return lines.join('\n');
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    const res = await queryKb(opts);
    if (opts.json) process.stdout.write(`${JSON.stringify(res)}\n`);
    else process.stdout.write(`${formatHuman(res)}\n`);
  } catch (err) {
    console.error(`kb:query FAIL: ${err.message}`);
    process.exit(1);
  }
}
