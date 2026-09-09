// Verdict, readable table and baseline comparison for the gate report.
// Pure functions over the report object (see gateReport() in rop6-gate.mjs).

// stage status: pass | fail | incomplete | skipped
// lane/file statuses: pass | known-red | fail | timeout | error | incomplete | blocked | missing | skipped
export function stageStatusFromItems(items) {
  const statuses = items.map((i) => i.status);
  if (statuses.some((s) => s === 'fail' || s === 'timeout' || s === 'missing')) return 'fail';
  if (statuses.some((s) => s === 'error' || s === 'incomplete' || s === 'blocked')) return 'incomplete';
  return 'pass';
}

// -> { status: PASS|FAIL|INCOMPLETE, exitCode, reasons[] }
export function decideOverall(stages) {
  const reasons = [];
  let fail = false;
  let incomplete = false;
  for (const s of stages) {
    if (s.status === 'fail') {
      fail = true;
      reasons.push(`${s.id}: fail`);
    } else if (s.status === 'incomplete') {
      incomplete = true;
      reasons.push(`${s.id}: incomplete`);
    }
  }
  if (fail) return { status: 'FAIL', exitCode: 1, reasons };
  if (incomplete) return { status: 'INCOMPLETE', exitCode: 1, reasons };
  return { status: 'PASS', exitCode: 0, reasons };
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined) return '';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const rest = Math.round(s - m * 60);
  return `${m}m${String(rest).padStart(2, '0')}s`;
}

const WORD = {
  pass: 'PASS',
  fail: 'FAIL',
  'known-red': 'KNOWN-RED',
  timeout: 'TIMEOUT',
  error: 'ERROR',
  incomplete: 'INCOMPLETE',
  blocked: 'BLOCKED',
  missing: 'MISSING',
  skipped: 'SKIP',
};

function word(status) {
  return WORD[status] || String(status).toUpperCase();
}

function pad(text, width) {
  const s = String(text);
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

function padLeft(text, width) {
  const s = String(text);
  return s.length >= width ? s : ' '.repeat(width - s.length) + s;
}

// -> array of rows { stage, item, result, counts, time, note }
export function tableRows(report) {
  const rows = [];
  const hyg = report.stages.find((s) => s.id === 'hygiene');
  if (hyg && hyg.status !== 'skipped') {
    const c = hyg.checks || {};
    const row = (item, check, counts, note = '') => rows.push({
      stage: 'hygiene', item, result: check.status === 'pass' ? 'pass' : check.status === 'error' ? 'error' : 'fail', counts, time: '', note,
    });
    const deleted = hyg.deletedCount || 0;
    if (hyg.changedCount === 0 && deleted === 0) {
      rows.push({ stage: 'hygiene', item: 'changed files', result: hyg.status === 'pass' ? 'pass' : hyg.status, counts: '0 files', time: formatDuration(hyg.durationMs), note: hyg.note });
    } else {
      rows.push({
        stage: 'hygiene', item: 'scope', result: 'pass', counts: `${hyg.changedCount} files`, time: formatDuration(hyg.durationMs),
        note: `vs ${hyg.base.ref} ${hyg.base.sha.slice(0, 8)} (${hyg.base.how})${deleted > 0 ? `; ${deleted} deleted` : ''}`,
      });
      if (c.read && c.read.errors > 0) row('read', c.read, `${c.read.errors} unread`, 'not checked: see the findings');
      row('eslint', c.eslint, `${c.eslint.files} linted`, c.eslint.errors > 0 ? `${c.eslint.errors} error(s)` : c.eslint.warnings > 0 ? `${c.eslint.warnings} warning(s)` : '');
      row('U+FFFD', c.fffd, `${c.fffd.hits} hit(s)`, c.fffd.allowed > 0 ? `${c.fffd.allowed} allowlisted` : '');
      row('UTF-8', c.utf8, `${c.utf8.files} files`, c.utf8.invalid > 0 ? `${c.utf8.invalid} invalid` : '');
      row('CR', c.cr, `${c.cr.withCr} with CR`, c.cr.exempt > 0 ? `${c.cr.exempt} exempt` : '');
      const importsNote = [
        c.imports.unresolved > 0 ? `${c.imports.unresolved} unresolved` : c.imports.warnings > 0 ? `${c.imports.warnings} warning(s)` : '',
        c.imports.deleted > 0 ? `importers of ${c.imports.deleted} deleted file(s): ${c.imports.importersScanned} checked` : '',
      ].filter(Boolean).join('; ');
      row('imports', c.imports, `${c.imports.refs} refs`, importsNote);
      row('.analysis in src', c.analysis, `${c.analysis.hits} hit(s)`);
    }
  }
  const unit = report.stages.find((s) => s.id === 'unit');
  if (unit && unit.status !== 'skipped') {
    for (const f of unit.files) {
      const c = f.counts;
      let note = f.note || '';
      if (f.knownRed && f.knownRed.length > 0) note = `known-red: ${[...new Set(f.knownRed.map((k) => k.entry))].join(', ')}${note ? `; ${note}` : ''}`;
      if (f.attempts && f.attempts.length > 1) note = `${f.attempts.length} attempts (${f.attempts.map((a) => a.status).join(' -> ')})${note ? `; ${note}` : ''}`;
      rows.push({
        stage: 'unit', item: f.path, result: f.status, counts: c ? `${c.pass}/${c.tests}` : '-', time: formatDuration(f.durationMs), note,
      });
    }
    const t = unit.totals;
    rows.push({
      stage: 'unit', item: `TOTAL ${t.files} files`, result: unit.status === 'pass' ? 'pass' : unit.status === 'incomplete' ? 'incomplete' : 'fail',
      counts: `${t.pass}/${t.tests}`, time: formatDuration(unit.durationMs),
      note: [t.knownRed > 0 ? `${t.knownRed} known-red` : '', t.skipped > 0 ? `${t.skipped} skipped` : ''].filter(Boolean).join(', '),
    });
  }
  for (const id of ['browser', 'smoke']) {
    const st = report.stages.find((s) => s.id === id);
    if (!st || st.status === 'skipped') continue;
    for (const lane of st.lanes) {
      const c = lane.counts || { pass: 0, total: 0 };
      const notes = [];
      if (lane.reportDirRel || lane.reportDir) notes.push(lane.reportDirRel || lane.reportDir);
      if (lane.filterNote) notes.push(lane.filterNote);
      if (lane.attempts && lane.attempts.length > 1) notes.push(`${lane.attempts.length} attempts (${lane.attempts.map((a) => a.status).join(' -> ')})`);
      for (const n of (lane.notes || []).slice(0, 2)) notes.push(n.length > 110 ? `${n.slice(0, 109)}~` : n);
      rows.push({
        stage: id, item: `${lane.id} ${lane.module ? lane.module.split('/').pop() : ''}`.trim(), result: lane.status,
        counts: lane.status === 'blocked' || lane.status === 'skipped' ? '-' : `${c.pass}/${c.total}`, time: formatDuration(lane.durationMs), note: notes.filter(Boolean).join('; '),
      });
      for (const f of (lane.failures || []).slice(0, 6)) {
        rows.push({ stage: '', item: `  ${f.id}`, result: f.knownRed ? 'known-red' : 'fail', counts: '', time: '', note: String(f.text || '').replace(/\s+/g, ' ').slice(0, 160) });
      }
    }
  }
  const integ = report.stages.find((s) => s.id === 'integrity');
  if (integ) {
    const assets = integ.assetsWatched ? ` (+ ${integ.assetsWatched} staged asset files by stat)` : '';
    rows.push({
      stage: 'integrity', item: 'working tree', result: integ.status, counts: `${integ.watched} watched`, time: formatDuration(integ.durationMs),
      note: integ.changes.length === 0 ? `unchanged from start to end${assets}` : integ.changes.slice(0, 3).map((c) => c.path).join(', '),
    });
  }
  return rows;
}

// One changed path of the integrity stage: content hashes for what git lists,
// 'size:mtimeNs:fileId' signatures for the staged asset trees.
export function describeIntegrityChange(c) {
  if (c.kind !== 'assets') return `${c.before === null ? 'new' : c.before.slice(0, 8)} -> ${c.after === null ? 'gone' : c.after.slice(0, 8)}`;
  if (c.before === null) return 'appeared (staged asset tree: restaged?)';
  if (c.after === null) return 'vanished (staged asset tree: restaged?)';
  const [sb, mb, ib] = String(c.before).split(':');
  const [sa, ma, ia] = String(c.after).split(':');
  const what = [];
  if (sb !== sa) what.push(`size ${sb} -> ${sa} B`);
  if (mb !== ma) what.push('mtime moved');
  if (ib !== ia) what.push('file id changed (replaced)');
  return `${what.join(', ') || 'changed'} (staged asset tree, shared by hard links: restaged?)`;
}

export function renderTable(report) {
  const rows = tableRows(report);
  const widths = {
    stage: Math.max(5, ...rows.map((r) => r.stage.length)),
    item: Math.min(60, Math.max(4, ...rows.map((r) => r.item.length))),
    result: Math.max(6, ...rows.map((r) => word(r.result).length)),
    counts: Math.max(6, ...rows.map((r) => String(r.counts).length)),
    time: Math.max(4, ...rows.map((r) => r.time.length)),
  };
  const lines = [];
  lines.push(`ROP6 GATE  ${report.overall.status}  exit ${report.overall.exitCode}${report.partial ? `  (PARTIAL: only ${report.selection.only.join(',')})` : ''}`);
  lines.push(`worktree ${report.worktree}  branch ${report.branch}  head ${String(report.head).slice(0, 8)}  node ${report.node}  ${report.startedAt}  ${formatDuration(report.elapsedMs)}`);
  lines.push('');
  lines.push(`${pad('STAGE', widths.stage)}  ${pad('ITEM', widths.item)}  ${pad('RESULT', widths.result)}  ${padLeft('PASS/TOTAL', widths.counts)}  ${padLeft('TIME', widths.time)}  NOTE`);
  lines.push('-'.repeat(widths.stage + widths.item + widths.result + widths.counts + widths.time + 14));
  for (const r of rows) {
    lines.push(`${pad(r.stage, widths.stage)}  ${pad(r.item.length > widths.item ? `${r.item.slice(0, widths.item - 1)}~` : r.item, widths.item)}  ${pad(word(r.result), widths.result)}  ${padLeft(r.counts, widths.counts)}  ${padLeft(r.time, widths.time)}  ${r.note || ''}`.trimEnd());
  }
  lines.push('');
  const km = report.knownRedMatches || [];
  if (km.length > 0) {
    lines.push(`KNOWN-RED (allowlisted, not counted): ${km.length}`);
    const byEntry = new Map();
    for (const m of km) byEntry.set(m.entry, (byEntry.get(m.entry) || 0) + 1);
    for (const [entry, n] of byEntry) lines.push(`  ${entry} x${n}`);
  }
  for (const x of report.flaky || []) lines.push(`FLAKY ${x.stage} ${x.where}: passed only after a retry (${x.attempts.join(' -> ')})${x.firstFailure ? `; first failure: ${x.firstFailure}` : ''}`);
  for (const s of report.staleKnownRed || []) lines.push(`STALE known-red entry ${s.id}: ${s.why}`);
  for (const s of report.staleAllowlist || []) lines.push(`STALE U+FFFD allowlist entry ${s.file}${s.contains ? ` [${s.contains}]` : ''}: ${s.why}`);
  for (const l of report.leaks || []) lines.push(`LEAK killed ${l.name}#${l.pid} (child of ${l.label}): ${l.cmd}`);
  const integ2 = report.stages.find((s) => s.id === 'integrity');
  if (integ2) {
    for (const c of integ2.changes.slice(0, 20)) lines.push(`INTEGRITY ${c.path}: ${describeIntegrityChange(c)}`);
    if (integ2.changes.length > 20) lines.push(`INTEGRITY ... ${integ2.changes.length - 20} more changed path(s) in the JSON report`);
  }
  const hyg = report.stages.find((s) => s.id === 'hygiene');
  if (hyg && hyg.findings) {
    const bad = hyg.findings.filter((f) => f.severity === 'error');
    for (const f of bad.slice(0, 40)) lines.push(`  hygiene ${f.check} ${f.file}${f.line ? `:${f.line}` : ''} ${f.message}`);
    if (bad.length > 40) lines.push(`  ... ${bad.length - 40} more hygiene finding(s) in the JSON report`);
    const warns = hyg.findings.filter((f) => f.severity === 'warn');
    for (const f of warns.slice(0, 10)) lines.push(`  hygiene warn ${f.check} ${f.file}${f.line ? `:${f.line}` : ''} ${f.message}`);
    const exempt = (hyg.checks && hyg.checks.cr && hyg.checks.cr.exemptFiles) || [];
    for (const x of exempt.slice(0, 10)) lines.push(`  hygiene cr exempt ${x.file}: ${x.crs} CR byte(s), ${x.by}`);
    if (exempt.length > 10) lines.push(`  ... ${exempt.length - 10} more CR exemption(s) in the JSON report`);
  }
  const unit = report.stages.find((s) => s.id === 'unit');
  if (unit && unit.files) {
    for (const f of unit.files.filter((x) => x.status === 'fail' || x.status === 'error' || x.status === 'timeout')) {
      lines.push(`  unit ${f.path}: ${f.status}${f.note ? ` - ${f.note}` : ''}`);
      for (const x of (f.failures || []).slice(0, 5)) lines.push(`    - ${x.name}${x.line ? ` (line ${x.line})` : ''}: ${String(x.error || '').replace(/\s+/g, ' ').slice(0, 200)}`);
    }
  }
  if (report.environment) {
    const e = report.environment;
    lines.push('');
    const dist = e.dist.built ? (e.dist.builtAtStart === false ? 'built during this run (tests/rop6-build.test.js writes dist/)' : 'built') : 'not built';
    lines.push(`environment: pack-1 APK ${e.pack1Apk.present ? 'present' : 'absent'} (${e.pack1Apk.dependentSuites.length} suites name it${e.pack1Apk.present ? '' : '; they fail ENOENT here, red if run with --pack1'}), dist ${dist}`);
  }
  if (report.compare) lines.push('', ...renderCompare(report.compare));
  lines.push('');
  lines.push(`VERDICT: ${report.overall.status}${report.overall.reasons.length > 0 ? ` (${report.overall.reasons.join('; ')})` : ''}${(report.knownRedMatches || []).length > 0 ? `, ${(report.knownRedMatches || []).length} known-red allowed` : ''}  -> exit ${report.overall.exitCode}`);
  lines.push(`report: ${report.outDir}`);
  return `${lines.join('\n')}\n`.replaceAll(FFFD, '<U+FFFD>');
}

// The gate's own files never hold a literal U+FFFD: an eslint/acorn parse
// message can quote one from a file it could not decode, and the gate's
// hygiene stage (and every U+FFFD count) would then flag the report itself.
// JSON writes the \ufffd escape, which parses back to the same string.
const FFFD = String.fromCodePoint(0xfffd);

export function reportJsonText(report) {
  return `${JSON.stringify(report, null, 2).replaceAll(FFFD, '\\ufffd')}\n`;
}

// ---------------------------------------------------------------------------
// comparison with a baseline (a hand-entered baseline JSON or a previous
// gate-report.json)
// ---------------------------------------------------------------------------

export function normalizeBaseline(doc) {
  const out = { source: '', files: new Map(), groups: [], lanes: new Map() };
  if (!doc || typeof doc !== 'object') return out;
  if (doc.tool === 'rop6-gate') {
    out.source = `gate-report ${doc.runId || ''} (head ${String(doc.head || '').slice(0, 8)})`;
    const unit = (doc.stages || []).find((s) => s.id === 'unit');
    for (const f of (unit && unit.files) || []) {
      if (f.counts) out.files.set(f.path, { tests: f.counts.tests, pass: f.counts.pass });
    }
    for (const id of ['browser', 'smoke']) {
      const st = (doc.stages || []).find((s) => s.id === id);
      for (const l of (st && st.lanes) || []) if (l.counts && l.status !== 'skipped' && l.status !== 'blocked') out.lanes.set(l.id, { pass: l.counts.pass, total: l.counts.total });
    }
    return out;
  }
  out.source = doc.source || '';
  for (const [p, v] of Object.entries((doc.units && doc.units.files) || {})) out.files.set(p, { tests: v.tests, pass: v.pass });
  out.groups = ((doc.units && doc.units.groups) || []).map((g) => ({ ...g }));
  for (const [id, v] of Object.entries(doc.lanes || {})) out.lanes.set(id, { pass: v.pass, total: v.total });
  return out;
}

function sumFiles(unitFiles, names) {
  let tests = 0;
  let pass = 0;
  let files = 0;
  for (const n of names) {
    const f = unitFiles.get(n);
    if (!f) continue;
    files += 1;
    tests += f.tests;
    pass += f.pass;
  }
  return { files, tests, pass };
}

export function compareReports(report, baselineDoc) {
  const base = normalizeBaseline(baselineDoc);
  const unit = report.stages.find((s) => s.id === 'unit');
  const cur = new Map();
  for (const f of (unit && unit.files) || []) if (f.counts && f.status !== 'missing') cur.set(f.path, { tests: f.counts.tests, pass: f.counts.pass });
  // A run with --only, or without the unit stage, compares only what it ran: what it did not run is
  // out of scope (not "gone", not a mismatch).
  const unitRan = Boolean(unit && unit.status !== 'skipped' && unit.files && unit.files.length > 0);
  const partial = Boolean(report.partial);
  const cmp = { source: base.source, partial, units: null, lanes: [] };
  if (unitRan) {
    cmp.units = { perFile: { compared: 0, equal: 0, differing: [], onlyCurrent: [], onlyBaseline: [] }, groups: [] };
    for (const [p, b] of base.files) {
      const c = cur.get(p);
      if (!c) {
        if (!partial) cmp.units.perFile.onlyBaseline.push(p);
        continue;
      }
      cmp.units.perFile.compared += 1;
      if (c.tests === b.tests && c.pass === b.pass) cmp.units.perFile.equal += 1;
      else cmp.units.perFile.differing.push({ file: p, current: c, baseline: b });
    }
    for (const p of cur.keys()) if (!base.files.has(p)) cmp.units.perFile.onlyCurrent.push(p);
    for (const g of base.groups) {
      const entry = { name: g.name, baseline: { files: g.fileCount ?? (g.files ? g.files.length : null), tests: g.tests, pass: g.pass } };
      if (Array.isArray(g.files) && g.files.length > 0) {
        entry.missingFiles = g.files.filter((f) => !cur.has(f));
        if (partial && entry.missingFiles.length > 0) continue; // not all of the group's files ran: nothing to compare
        entry.current = sumFiles(cur, g.files);
        entry.equal = entry.current.tests === g.tests && entry.current.pass === g.pass && entry.missingFiles.length === 0;
      } else {
        if (partial) continue; // a figure of unknown composition only compares with a whole run
        const all = sumFiles(cur, [...cur.keys()]);
        entry.current = all;
        entry.equal = all.tests === g.tests && all.pass === g.pass && all.files === entry.baseline.files;
        entry.note = 'composition of the baseline figure is unknown: compared with the whole selected unit set';
      }
      cmp.units.groups.push(entry);
    }
  }
  const laneIds = new Set([...base.lanes.keys()]);
  for (const id of ['browser', 'smoke']) {
    const st = report.stages.find((s) => s.id === id);
    for (const l of (st && st.lanes) || []) laneIds.add(l.id);
  }
  for (const id of laneIds) {
    const b = base.lanes.get(id) || null;
    let c = null;
    for (const sid of ['browser', 'smoke']) {
      const st = report.stages.find((s) => s.id === sid);
      const l = ((st && st.lanes) || []).find((x) => x.id === id);
      if (l && l.counts && l.status !== 'skipped' && l.status !== 'blocked') c = { pass: l.counts.pass, total: l.counts.total };
    }
    cmp.lanes.push({ id, baseline: b, current: c, equal: b !== null && c !== null && b.pass === c.pass && b.total === c.total });
  }
  cmp.equal = (cmp.units === null || (cmp.units.perFile.differing.length === 0 && cmp.units.groups.every((g) => g.equal)))
    && cmp.lanes.every((l) => l.baseline === null || l.current === null || l.equal);
  return cmp;
}

export function renderCompare(cmp) {
  const lines = [`COMPARE with ${cmp.source || 'baseline'}${cmp.partial ? ' (partial run: only what ran is compared)' : ''}:`];
  const pf = cmp.units ? cmp.units.perFile : { compared: 0, equal: 0, differing: [], onlyCurrent: [], onlyBaseline: [] };
  if (pf.compared + pf.onlyBaseline.length > 0) {
    lines.push(`  unit files: ${pf.equal}/${pf.compared} equal per file${pf.differing.length > 0 ? `, ${pf.differing.length} differ` : ''}${pf.onlyBaseline.length > 0 ? `, ${pf.onlyBaseline.length} only in baseline` : ''}`);
    for (const d of pf.differing) lines.push(`    DIFF ${d.file}: now ${d.current.pass}/${d.current.tests}, baseline ${d.baseline.pass}/${d.baseline.tests}`);
    for (const p of pf.onlyBaseline) lines.push(`    GONE ${p} (in the baseline, not run now)`);
  }
  if (pf.onlyCurrent.length > 0) lines.push(`  unit files not in the baseline: ${pf.onlyCurrent.length} (${pf.onlyCurrent.slice(0, 6).join(', ')}${pf.onlyCurrent.length > 6 ? ', ...' : ''})`);
  for (const g of cmp.units ? cmp.units.groups : []) {
    lines.push(`  ${g.equal ? 'MATCH' : 'MISMATCH'} ${g.name}: now ${g.current.pass}/${g.current.tests} over ${g.current.files} files, baseline ${g.baseline.pass}/${g.baseline.tests}${g.baseline.files !== null ? ` over ${g.baseline.files} files` : ''}${g.note ? ` (${g.note})` : ''}`);
    if (g.missingFiles && g.missingFiles.length > 0) lines.push(`    not run now: ${g.missingFiles.join(', ')}`);
  }
  for (const l of cmp.lanes) {
    if (l.baseline === null) lines.push(`  lane ${l.id}: now ${l.current ? `${l.current.pass}/${l.current.total}` : 'not run'}, no baseline`);
    else if (l.current === null) {
      if (!cmp.partial) lines.push(`  lane ${l.id}: baseline ${l.baseline.pass}/${l.baseline.total}, not run now`);
    }
    else lines.push(`  ${l.equal ? 'MATCH' : 'MISMATCH'} lane ${l.id}: now ${l.current.pass}/${l.current.total}, baseline ${l.baseline.pass}/${l.baseline.total}`);
  }
  return lines;
}
