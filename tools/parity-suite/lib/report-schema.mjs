import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const REPORT_SCHEMA_VERSION = 'parity-audit-v1';

export const SEVERITIES = Object.freeze(['defect', 'warning', 'triage', 'info']);

export const METHOD_STATUSES = Object.freeze(['ok', 'findings', 'error', 'blocked', 'skipped']);

export const PARITY_METHODS = Object.freeze([
  'static-diff',
  'invariants',
  'catch-probe',
  'continuity',
  'lockstep',
]);

export function createFinding({
  pack,
  method,
  kind,
  severity = 'defect',
  title,
  detail = '',
  location = null,
  reproducer = null,
  extra = null,
} = {}) {
  if (!SEVERITIES.includes(severity)) {
    throw new TypeError(
      `Invalid severity "${severity}"; expected one of: ${SEVERITIES.join(', ')}`,
    );
  }
  return Object.freeze({ pack, method, kind, severity, title, detail, location, reproducer, extra });
}

export function summarizeFindings(findings) {
  const counts = { total: 0, defect: 0, warning: 0, triage: 0, info: 0, byKind: {} };
  const list = Array.isArray(findings) ? findings : [];
  for (const finding of list) {
    if (!finding || typeof finding !== 'object') continue;
    counts.total += 1;
    if (SEVERITIES.includes(finding.severity)) counts[finding.severity] += 1;
    if (finding.kind != null && finding.kind !== '') {
      const kind = String(finding.kind);
      counts.byKind[kind] = (counts.byKind[kind] || 0) + 1;
    }
  }
  return counts;
}

function resolveStatus(status, ok, findingsCount) {
  if (status == null || status === '') {
    if (ok) return 'ok';
    return findingsCount > 0 ? 'findings' : 'error';
  }
  if (!METHOD_STATUSES.includes(status)) {
    throw new TypeError(
      `Invalid status "${status}"; expected one of: ${METHOD_STATUSES.join(', ')}`,
    );
  }
  return status;
}

export function createMethodReport({
  pack,
  method,
  ok,
  status,
  startedAt,
  durationMs = 0,
  metrics = {},
  findings = [],
  artifacts = {},
} = {}) {
  const safeFindings = Array.isArray(findings) ? findings : [];
  const okValue = Boolean(ok);
  return {
    schema: REPORT_SCHEMA_VERSION,
    pack,
    method,
    ok: okValue,
    status: resolveStatus(status, okValue, safeFindings.length),
    startedAt,
    durationMs,
    counts: summarizeFindings(safeFindings),
    metrics,
    findings: safeFindings,
    artifacts,
  };
}

export function writeJsonReport(outPath, report) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return outPath;
}

export function defaultPackOutDir(root, pack) {
  return join(root, '.analysis', 'parity-audit', `pack${pack}`);
}

function packSortKey(pack) {
  const match = String(pack ?? '').match(/\d+/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
}

function normalizePackReports(packReports) {
  const byPack = new Map();
  const ensure = (pack) => {
    const key = String(pack);
    if (!byPack.has(key)) byPack.set(key, { pack, methods: new Map() });
    return byPack.get(key);
  };
  const add = (pack, method, report) => {
    if (pack == null || !method || !report || typeof report !== 'object') return;
    ensure(pack).methods.set(String(method), report);
  };
  const list = Array.isArray(packReports) ? packReports : [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    if (entry.methods && typeof entry.methods === 'object' && !Array.isArray(entry.methods)) {
      for (const [method, report] of Object.entries(entry.methods)) {
        add(entry.pack ?? report?.pack, method, report);
      }
    } else if (Array.isArray(entry.reports)) {
      for (const report of entry.reports) add(entry.pack ?? report?.pack, report?.method, report);
    } else if (entry.method) {
      add(entry.pack, entry.method, entry);
    }
  }
  return [...byPack.values()].sort(
    (a, b) => packSortKey(a.pack) - packSortKey(b.pack) || String(a.pack).localeCompare(String(b.pack)),
  );
}

function countsFor(report) {
  if (report?.counts && typeof report.counts === 'object') {
    return {
      defect: Number(report.counts.defect) || 0,
      warning: Number(report.counts.warning) || 0,
      triage: Number(report.counts.triage) || 0,
      info: Number(report.counts.info) || 0,
    };
  }
  const summary = summarizeFindings(report?.findings);
  return { defect: summary.defect, warning: summary.warning, triage: summary.triage, info: summary.info };
}

function statusFor(report) {
  return typeof report?.status === 'string' && report.status ? report.status : '—';
}

function cellFor(report) {
  if (!report) return '—';
  const counts = countsFor(report);
  return `${counts.defect}/${counts.warning}/${counts.triage} · ${statusFor(report)}`;
}

function compactText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function collectDefects(packs) {
  const defects = [];
  for (const packEntry of packs) {
    for (const [method, report] of packEntry.methods.entries()) {
      const findings = Array.isArray(report?.findings) ? report.findings : [];
      for (const finding of findings) {
        if (finding?.severity === 'defect') defects.push({ pack: packEntry.pack, method, finding });
      }
    }
  }
  defects.sort(
    (a, b) =>
      packSortKey(a.pack) - packSortKey(b.pack) ||
      String(a.pack).localeCompare(String(b.pack)) ||
      a.method.localeCompare(b.method),
  );
  return defects;
}

function defectLine(defect, index) {
  const { pack, method, finding } = defect;
  const title = compactText(finding.title) || '(제목 없음)';
  const kind = finding.kind ? ` · ${compactText(finding.kind)}` : '';
  const location =
    finding.location == null
      ? ''
      : ` · ${compactText(typeof finding.location === 'string' ? finding.location : JSON.stringify(finding.location))}`;
  const detail = finding.detail ? ` — ${compactText(finding.detail)}` : '';
  return `${index + 1}. pack ${pack} · ${method}${kind} — ${title}${location}${detail}`;
}

export function renderSummaryMarkdown(packReports) {
  const packs = normalizePackReports(packReports);
  const defects = collectDefects(packs);
  const lines = [
    `# 패리티 감사 요약 (${REPORT_SCHEMA_VERSION})`,
    '',
    `총 ${packs.length}개 팩의 보고서에서 확정 결함(defect) ${defects.length}건을 집계했다.`,
    '',
    '## 팩 × 메서드 매트릭스',
    '',
    '셀 표기는 `defect/warning/triage · status` 이며, `—`는 보고서가 없음을 뜻한다.',
    '',
    `| 팩 | ${PARITY_METHODS.join(' | ')} |`,
    `| --- | ${PARITY_METHODS.map(() => '---').join(' | ')} |`,
  ];
  for (const packEntry of packs) {
    const cells = PARITY_METHODS.map((method) => cellFor(packEntry.methods.get(method)));
    lines.push(`| pack ${packEntry.pack} | ${cells.join(' | ')} |`);
  }
  lines.push('', '## 확정 결함 목록 (defect)', '');
  if (defects.length === 0) {
    lines.push('- 확정 결함이 없다.');
  } else {
    defects.slice(0, 50).forEach((defect, index) => lines.push(defectLine(defect, index)));
  }
  return `${lines.join('\n')}\n`;
}
