#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditPackConfig } from './pack-config.mjs';

export const ROP1_DIMENSIONS = Object.freeze([
  'vm-functions',
  'vm-conditions',
  'room-draw',
  'map-effects',
  'cursor-input',
  'hud-chrome',
  'title-startup',
  'secondary-menu',
  'dialogue-text',
  'choice-select',
  'items-inventory',
  'notebook-minimap',
  'minigames',
  'saves-profile',
  'audio',
  'endings-gameover',
  'timer-clock',
  'opening-intro',
  'resources-content',
  'host-lifecycle',
  'viewport-fit',
]);

const VERDICTS = new Set(['CONFIRMED', 'REFUTED', 'UNCERTAIN']);
const SEVERITIES = new Set(['blocker', 'major', 'minor', 'cosmetic']);
const SHA256 = /^[a-f0-9]{64}$/;

function countBy(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  return counts;
}

export function unwrapWorkflowPayload(input) {
  let value = input;
  for (let depth = 0; depth < 3; depth += 1) {
    if (typeof value === 'string') {
      value = JSON.parse(value);
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value) && value.result !== undefined) {
      value = value.result;
      continue;
    }
    break;
  }
  return value;
}

function attachCurrentSourceCheck(report, payload, currentSource) {
  if (currentSource === undefined) return report;
  const errors = [...report.errors];
  const expected = payload.schema_version === 3
    ? payload.source_guard?.before
    : Array.isArray(payload.summary?.source_fingerprints) && payload.summary.source_fingerprints.length === 1
      ? payload.summary.source_fingerprints[0]
      : null;
  if (!SHA256.test(currentSource || '')) errors.push('current source fingerprint could not be calculated');
  else if (currentSource !== expected) errors.push(`current source fingerprint does not match audited source (${currentSource} != ${String(expected)})`);
  return {
    ...report,
    status: errors.length === 0 ? 'COMPLETE' : 'INCOMPLETE',
    errors,
    counts: { ...report.counts, current_source_fingerprint: currentSource || null },
  };
}

export function auditWorkflowResult(input, expectedDimensions = ROP1_DIMENSIONS, options = {}) {
  const payload = unwrapWorkflowPayload(input);
  const errors = [];
  const warnings = [];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { status: 'INCOMPLETE', errors: ['workflow result is not an object'], warnings, counts: {} };
  }
  const expectedPack = options.expectedPack ?? 1;
  const reportedPack = payload.pack ?? 1; // legacy v2/v3 results were pack-1-only
  if (reportedPack !== expectedPack) {
    return { status: 'INCOMPLETE', errors: [`pack mismatch: expected ${expectedPack}, got ${reportedPack}`], warnings, counts: {} };
  }
  if (payload.schema_version === 3) {
    return attachCurrentSourceCheck(
      auditV3WorkflowPayload(payload, expectedDimensions),
      payload,
      options.currentSourceFingerprint,
    );
  }
  if (payload.schema_version !== 2) errors.push(`schema_version must be 2 (got ${String(payload.schema_version)})`);
  if (payload.status !== 'COMPLETE') errors.push(`workflow status is ${String(payload.status)}, not COMPLETE`);

  const surfaces = Array.isArray(payload.surfaces) ? payload.surfaces : [];
  if (!Array.isArray(payload.surfaces)) errors.push('surfaces is missing or is not an array');
  const dimensions = surfaces.map((surface) => surface && surface.dimension);
  const dimensionCounts = countBy(dimensions);
  for (const dimension of expectedDimensions) {
    const count = dimensionCounts.get(dimension) || 0;
    if (count === 0) errors.push(`missing surface: ${dimension}`);
    if (count > 1) errors.push(`duplicate surface: ${dimension} (${count})`);
  }
  for (const dimension of dimensionCounts.keys()) {
    if (!expectedDimensions.includes(dimension)) errors.push(`unexpected surface: ${String(dimension)}`);
  }

  const fingerprints = [];
  const findings = [];
  for (const surface of surfaces) {
    if (!surface || typeof surface !== 'object') {
      errors.push('surface entry is not an object');
      continue;
    }
    const label = surface.dimension || '<unknown>';
    if (surface.finder_status !== 'COMPLETE') errors.push(`${label}: finder_status=${String(surface.finder_status)}`);
    if (!SHA256.test(surface.source_before || '')) errors.push(`${label}: invalid source_before fingerprint`);
    if (!SHA256.test(surface.source_after || '')) errors.push(`${label}: invalid source_after fingerprint`);
    if (surface.source_before !== surface.source_after) errors.push(`${label}: finder source drift`);
    if (surface.source_before) fingerprints.push(surface.source_before);
    if (surface.source_after) fingerprints.push(surface.source_after);
    if (Array.isArray(surface.duplicate_finding_ids) && surface.duplicate_finding_ids.length > 0) {
      errors.push(`${label}: duplicate finding ids reported (${surface.duplicate_finding_ids.join(', ')})`);
    }
    if (!Array.isArray(surface.findings)) {
      errors.push(`${label}: findings is not an array`);
      continue;
    }
    const ids = countBy(surface.findings.map((finding) => finding && finding.id));
    for (const [id, count] of ids) {
      if (!id) errors.push(`${label}: finding without id`);
      else if (count > 1) errors.push(`${label}: duplicate finding id ${id} (${count})`);
    }
    for (const finding of surface.findings) {
      if (!finding || typeof finding !== 'object') {
        errors.push(`${label}: finding entry is not an object`);
        continue;
      }
      const findingLabel = `${label}:${finding.id || '<unknown>'}`;
      findings.push({ ...finding, dimension: label });
      if (finding.verification_status !== 'COMPLETE') {
        errors.push(`${findingLabel}: verification_status=${String(finding.verification_status)}`);
      }
      const verdict = finding.verdict;
      if (!verdict || typeof verdict !== 'object') {
        errors.push(`${findingLabel}: verdict is missing`);
        continue;
      }
      if (!VERDICTS.has(verdict.verdict)) errors.push(`${findingLabel}: invalid verdict ${String(verdict.verdict)}`);
      if (verdict.source_before !== surface.source_before || verdict.source_after !== surface.source_before) {
        errors.push(`${findingLabel}: verifier source does not match finder source`);
      }
      if (verdict.source_before) fingerprints.push(verdict.source_before);
      if (verdict.source_after) fingerprints.push(verdict.source_after);
    }
    const completed = surface.findings.filter((finding) => finding && finding.verification_status === 'COMPLETE').length;
    if (surface.verification_planned !== surface.findings.length) {
      errors.push(`${label}: verification_planned does not equal findings length`);
    }
    if (surface.verification_completed !== completed) {
      errors.push(`${label}: verification_completed tally mismatch`);
    }
    if (surface.verification_failed !== surface.findings.length - completed) {
      errors.push(`${label}: verification_failed tally mismatch`);
    }
  }

  const uniqueFingerprints = [...new Set(fingerprints)];
  if (uniqueFingerprints.length !== 1) {
    errors.push(`expected exactly one source fingerprint, found ${uniqueFingerprints.length}`);
  }

  const confirmed = findings.filter((finding) => finding.verdict && finding.verdict.verdict === 'CONFIRMED').length;
  const refuted = findings.filter((finding) => finding.verdict && finding.verdict.verdict === 'REFUTED').length;
  const uncertain = findings.filter((finding) => finding.verdict && finding.verdict.verdict === 'UNCERTAIN').length;
  const completed = findings.filter((finding) => finding.verification_status === 'COMPLETE').length;
  const counts = {
    expected_surfaces: expectedDimensions.length,
    surfaces: surfaces.length,
    findings: findings.length,
    verification_completed: completed,
    verification_failed: findings.length - completed,
    confirmed,
    refuted,
    uncertain,
    source_fingerprints: uniqueFingerprints,
  };

  const summary = payload.summary;
  if (!summary || typeof summary !== 'object') {
    errors.push('summary is missing');
  } else {
    const expectedSummary = {
      expected_surfaces: expectedDimensions.length,
      surfaces: surfaces.filter((surface) => surface && surface.finder_status === 'COMPLETE').length,
      failed_surfaces: surfaces.filter((surface) => !surface || surface.finder_status !== 'COMPLETE').length,
      reported_findings: findings.length,
      verification_planned: findings.length,
      verification_completed: completed,
      verification_failed: findings.length - completed,
      duplicate_finding_ids: surfaces.reduce(
        (sum, surface) => sum + (Array.isArray(surface?.duplicate_finding_ids) ? surface.duplicate_finding_ids.length : 0),
        0,
      ),
      confirmed,
      refuted,
      uncertain,
    };
    for (const [key, expected] of Object.entries(expectedSummary)) {
      if (summary[key] !== expected) errors.push(`summary.${key}=${String(summary[key])}, expected ${expected}`);
    }
    if (summary.status !== payload.status) errors.push('summary.status does not match top-level status');
    const summaryFingerprints = Array.isArray(summary.source_fingerprints) ? summary.source_fingerprints : [];
    if (JSON.stringify(summaryFingerprints) !== JSON.stringify(uniqueFingerprints)) {
      errors.push('summary.source_fingerprints does not match observed fingerprints');
    }
  }

  if (Array.isArray(payload.unverified) && payload.unverified.length > 0) {
    errors.push(`top-level unverified contains ${payload.unverified.length} finding(s)`);
  }
  if (!Array.isArray(payload.unverified)) warnings.push('top-level unverified array is missing');
  const expectedTopLevel = {
    confirmed: findings.filter((finding) => finding.verification_status === 'COMPLETE' && finding.verdict?.verdict === 'CONFIRMED'),
    uncertain: findings.filter((finding) => finding.verification_status === 'COMPLETE' && finding.verdict?.verdict === 'UNCERTAIN'),
    refuted: findings.filter((finding) => finding.verification_status === 'COMPLETE' && finding.verdict?.verdict === 'REFUTED'),
  };
  for (const [key, expected] of [['confirmed', confirmed], ['uncertain', uncertain], ['refuted', refuted]]) {
    if (!Array.isArray(payload[key])) errors.push(`top-level ${key} array is missing`);
    else {
      if (payload[key].length !== expected) errors.push(`top-level ${key} count mismatch`);
      const expectedKeys = expectedTopLevel[key].map((finding) => `${finding.dimension}:${finding.id}`).sort();
      const actualKeys = payload[key].map((finding) => `${finding?.dimension}:${finding?.id}`).sort();
      if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys)) {
        errors.push(`top-level ${key} membership mismatch`);
      }
    }
  }
  return attachCurrentSourceCheck(
    { status: errors.length === 0 ? 'COMPLETE' : 'INCOMPLETE', errors, warnings, counts },
    payload,
    options.currentSourceFingerprint,
  );
}

function hasCompleteVerification(finding) {
  if (!finding || finding.verification_status !== 'COMPLETE' || !SEVERITIES.has(finding.severity)) return false;
  const votes = finding.verification_votes;
  if (!Array.isArray(votes)) return false;
  const primary = votes.filter((vote) => vote?.role === 'primary');
  if (primary.length !== 1) return false;
  const override = primary[0]?.verdict?.severity_override;
  const severity = override === 'none' ? finding.severity : override;
  if (!SEVERITIES.has(severity)) return false;
  const required = ['blocker', 'major'].includes(finding.severity) || ['blocker', 'major'].includes(severity) ? 2 : 1;
  if (finding.verification_required !== required || votes.length !== required) return false;
  const roles = required === 2 ? ['primary', 'secondary'] : ['primary'];
  const verdict = primary[0]?.verdict?.verdict;
  return VERDICTS.has(verdict) && finding.verdict?.verdict === verdict && roles.every((role) => {
    const matching = votes.filter((vote) => vote?.role === role);
    const vote = matching[0];
    return matching.length === 1 && vote.status === 'COMPLETE'
      && vote.verdict?.id === finding.id && vote.verdict.verdict === verdict
      && (vote.verdict.severity_override === 'none' || SEVERITIES.has(vote.verdict.severity_override));
  });
}

function auditV3WorkflowPayload(payload, expectedDimensions) {
  const errors = [];
  const warnings = [];
  if (payload.status !== 'COMPLETE') errors.push(`workflow status is ${String(payload.status)}, not COMPLETE`);

  const guard = payload.source_guard;
  const sourceBefore = guard && guard.before;
  const sourceAfter = guard && guard.after;
  if (!guard || typeof guard !== 'object') errors.push('source_guard is missing');
  if (!SHA256.test(sourceBefore || '')) errors.push('source_guard.before is not a valid fingerprint');
  if (!SHA256.test(sourceAfter || '')) errors.push('source_guard.after is not a valid fingerprint');
  const sourceComparison = !SHA256.test(sourceBefore || '') || !SHA256.test(sourceAfter || '')
    ? 'UNVERIFIED' : sourceBefore === sourceAfter ? 'MATCH' : 'DIFFERENT';
  if (sourceComparison === 'DIFFERENT') errors.push('source guard detected drift');
  if (sourceComparison === 'UNVERIFIED') errors.push('source guard comparison is unverified (missing or invalid fingerprint)');
  if (guard && guard.status !== 'COMPLETE') errors.push(`source_guard.status=${String(guard.status)}`);

  const surfaces = Array.isArray(payload.surfaces) ? payload.surfaces : [];
  if (!Array.isArray(payload.surfaces)) errors.push('surfaces is missing or is not an array');
  const dimensionCounts = countBy(surfaces.map((surface) => surface && surface.dimension));
  for (const dimension of expectedDimensions) {
    const count = dimensionCounts.get(dimension) || 0;
    if (count === 0) errors.push(`missing surface: ${dimension}`);
    if (count > 1) errors.push(`duplicate surface: ${dimension} (${count})`);
  }
  for (const dimension of dimensionCounts.keys()) {
    if (!expectedDimensions.includes(dimension)) errors.push(`unexpected surface: ${String(dimension)}`);
  }

  const findings = [];
  const voteCoverage = [];
  for (const surface of surfaces) {
    if (!surface || typeof surface !== 'object') {
      errors.push('surface entry is not an object');
      continue;
    }
    const label = surface.dimension || '<unknown>';
    if (surface.finder_status !== 'COMPLETE') errors.push(`${label}: finder_status=${String(surface.finder_status)}`);
    if (surface.source_fingerprint !== sourceBefore) errors.push(`${label}: source_fingerprint does not match source guard`);
    if (!surface.coverage || !Array.isArray(surface.coverage.checked) || surface.coverage.checked.length === 0) {
      errors.push(`${label}: coverage.checked is empty or missing`);
    }
    if (!surface.coverage || !Array.isArray(surface.coverage.not_checked) || surface.coverage.not_checked.length > 0) {
      errors.push(`${label}: coverage.not_checked is missing or non-empty`);
    }
    if (Array.isArray(surface.duplicate_finding_ids) && surface.duplicate_finding_ids.length > 0) {
      errors.push(`${label}: duplicate finding ids reported (${surface.duplicate_finding_ids.join(', ')})`);
    }
    if (!Array.isArray(surface.findings)) {
      errors.push(`${label}: findings is not an array`);
      continue;
    }
    const ids = countBy(surface.findings.map((finding) => finding && finding.id));
    for (const [id, count] of ids) {
      if (!id) errors.push(`${label}: finding without id`);
      else if (count > 1) errors.push(`${label}: duplicate finding id ${id} (${count})`);
    }

    for (const finding of surface.findings) {
      if (!finding || typeof finding !== 'object') {
        errors.push(`${label}: finding entry is not an object`);
        continue;
      }
      const findingLabel = `${label}:${finding.id || '<unknown>'}`;
      findings.push({ ...finding, dimension: label });
      if (![1, 2].includes(finding.verification_required)) {
        errors.push(`${findingLabel}: verification_required must be 1 or 2`);
      }
      if (finding.verification_status !== 'COMPLETE') {
        errors.push(`${findingLabel}: verification_status=${String(finding.verification_status)}`);
      }
      const votes = Array.isArray(finding.verification_votes) ? finding.verification_votes : [];
      if (!Array.isArray(finding.verification_votes)) errors.push(`${findingLabel}: verification_votes is missing`);
      const requiredRoles = finding.verification_required === 2 ? ['primary', 'secondary'] : ['primary'];
      const roleCounts = countBy(votes.map((vote) => vote && vote.role));
      for (const role of requiredRoles) {
        const count = roleCounts.get(role) || 0;
        if (count !== 1) errors.push(`${findingLabel}: expected one ${role} vote, found ${count}`);
      }
      for (const [role, count] of roleCounts) {
        if (!requiredRoles.includes(role)) errors.push(`${findingLabel}: unexpected vote role ${String(role)}`);
        if (count > 1) errors.push(`${findingLabel}: duplicate ${String(role)} votes (${count})`);
      }
      for (const vote of votes) {
        if (!vote || typeof vote !== 'object') {
          errors.push(`${findingLabel}: vote entry is not an object`);
          continue;
        }
        voteCoverage.push(`${vote.role}|${label}|${finding.id}`);
        if (vote.status !== 'COMPLETE') errors.push(`${findingLabel}:${vote.role}: status=${String(vote.status)}`);
        if (!vote.verdict || typeof vote.verdict !== 'object') {
          errors.push(`${findingLabel}:${vote.role}: verdict is missing`);
        } else if (!VERDICTS.has(vote.verdict.verdict)) {
          errors.push(`${findingLabel}:${vote.role}: invalid verdict ${String(vote.verdict.verdict)}`);
        } else if (vote.verdict.severity_override !== 'none' && !SEVERITIES.has(vote.verdict.severity_override)) {
          errors.push(`${findingLabel}:${vote.role}: invalid severity override ${String(vote.verdict.severity_override)}`);
        }
        if (vote.verdict && vote.verdict.id !== finding.id) errors.push(`${findingLabel}:${vote.role}: verdict id does not match finding`);
      }
      const primary = votes.find((vote) => vote && vote.role === 'primary');
      const secondary = votes.find((vote) => vote && vote.role === 'secondary');
      if (!SEVERITIES.has(finding.severity)) errors.push(`${findingLabel}: invalid severity ${String(finding.severity)}`);
      const override = primary?.verdict?.severity_override;
      const primarySeverity = override && override !== 'none' ? override : finding.severity;
      const expectedRequired = ['blocker', 'major'].includes(finding.severity)
        || ['blocker', 'major'].includes(primarySeverity)
        ? 2
        : 1;
      if (finding.verification_required !== expectedRequired) {
        errors.push(`${findingLabel}: verification_required=${String(finding.verification_required)}, expected ${expectedRequired} from severity`);
      }
      if (!finding.verdict || finding.verdict.verdict !== primary?.verdict?.verdict) {
        errors.push(`${findingLabel}: resolved verdict does not match primary vote`);
      }
      if (finding.verification_required === 2
        && VERDICTS.has(primary?.verdict?.verdict) && VERDICTS.has(secondary?.verdict?.verdict)
        && primary?.verdict?.verdict !== secondary?.verdict?.verdict) {
        errors.push(`${findingLabel}: independent votes disagree`);
      }
      if (finding.verification_status === 'COMPLETE' && !hasCompleteVerification(finding)) {
        errors.push(`${findingLabel}: claimed COMPLETE without the required valid agreeing votes`);
      }
    }

    const completed = surface.findings.filter(hasCompleteVerification).length;
    if (surface.verification_planned !== surface.findings.length) {
      errors.push(`${label}: verification_planned does not equal findings length`);
    }
    if (surface.verification_completed !== completed) errors.push(`${label}: verification_completed tally mismatch`);
    if (surface.verification_failed !== surface.findings.length - completed) {
      errors.push(`${label}: verification_failed tally mismatch`);
    }
  }

  const batches = Array.isArray(payload.verification_batches) ? payload.verification_batches : [];
  if (!Array.isArray(payload.verification_batches)) errors.push('verification_batches is missing or is not an array');
  const batchCoverage = [];
  for (const batch of batches) {
    if (!batch || typeof batch !== 'object') {
      errors.push('verification batch entry is not an object');
      continue;
    }
    const label = `${batch.role || '<role>'}:${batch.dimension || '<surface>'}:${String(batch.batch_index)}`;
    if (!['primary', 'secondary'].includes(batch.role)) errors.push(`${label}: invalid batch role`);
    if (!expectedDimensions.includes(batch.dimension)) errors.push(`${label}: invalid batch dimension`);
    const expectedIds = Array.isArray(batch.expected_ids) ? batch.expected_ids : [];
    const returnedIds = Array.isArray(batch.returned_ids) ? batch.returned_ids : [];
    if (expectedIds.length < 1 || expectedIds.length > 4) errors.push(`${label}: batch size must be 1..4`);
    if (new Set(expectedIds).size !== expectedIds.length) errors.push(`${label}: duplicate expected id`);
    if (JSON.stringify(expectedIds) !== JSON.stringify(returnedIds)) errors.push(`${label}: returned ids do not exactly match expected ids`);
    if (batch.status !== 'COMPLETE') errors.push(`${label}: status=${String(batch.status)}`);
    if (!Array.isArray(batch.errors) || batch.errors.length > 0) errors.push(`${label}: batch errors are present or malformed`);
    for (const id of expectedIds) batchCoverage.push(`${batch.role}|${batch.dimension}|${id}`);
  }
  const batchCoverageCounts = countBy(batchCoverage);
  const voteCoverageCounts = countBy(voteCoverage);
  for (const key of new Set([...batchCoverageCounts.keys(), ...voteCoverageCounts.keys()])) {
    const batchCount = batchCoverageCounts.get(key) || 0;
    const voteCount = voteCoverageCounts.get(key) || 0;
    if (batchCount !== 1 || voteCount !== 1) {
      errors.push(`batch/vote coverage mismatch for ${key}: batches=${batchCount}, votes=${voteCount}`);
    }
  }

  const completedFindings = findings.filter(hasCompleteVerification);
  const completed = completedFindings.length;
  const votes = findings.flatMap((finding) => Array.isArray(finding.verification_votes) ? finding.verification_votes : []);
  const completedVotes = votes.filter((vote) => vote && vote.status === 'COMPLETE').length;
  const dual = findings.filter((finding) => finding.verification_required === 2).length;
  const disagreements = findings.filter((finding) => finding.verification_status === 'DISAGREEMENT').length;
  const confirmed = completedFindings.filter((finding) => finding.verdict.verdict === 'CONFIRMED').length;
  const refuted = completedFindings.filter((finding) => finding.verdict.verdict === 'REFUTED').length;
  const uncertain = completedFindings.filter((finding) => finding.verdict.verdict === 'UNCERTAIN').length;
  const primaryBatches = batches.filter((batch) => batch && batch.role === 'primary').length;
  const secondaryBatches = batches.filter((batch) => batch && batch.role === 'secondary').length;
  const uniqueFingerprints = [...new Set([sourceBefore, sourceAfter].filter(Boolean))];
  const counts = {
    expected_surfaces: expectedDimensions.length,
    surfaces: surfaces.length,
    findings: findings.length,
    verification_completed: completed,
    verification_failed: findings.length - completed,
    verification_votes: votes.length,
    verification_votes_completed: completedVotes,
    dual_verification_findings: dual,
    verification_disagreements: disagreements,
    verifier_batches: batches.length,
    confirmed,
    refuted,
    uncertain,
    source_guard_comparison: sourceComparison,
    source_fingerprints: uniqueFingerprints,
  };

  const summary = payload.summary;
  if (!summary || typeof summary !== 'object') {
    errors.push('summary is missing');
  } else {
    const expectedSummary = {
      expected_surfaces: expectedDimensions.length,
      surfaces: surfaces.filter((surface) => surface && surface.finder_status === 'COMPLETE').length,
      failed_surfaces: expectedDimensions.length - surfaces.filter((surface) => surface && surface.finder_status === 'COMPLETE').length,
      reported_findings: findings.length,
      verification_planned: findings.length,
      verification_completed: completed,
      verification_failed: findings.length - completed,
      verification_votes_planned: votes.length,
      verification_votes_completed: completedVotes,
      verification_votes_failed: votes.length - completedVotes,
      dual_verification_findings: dual,
      verification_disagreements: disagreements,
      duplicate_finding_ids: surfaces.reduce(
        (sum, surface) => sum + (Array.isArray(surface?.duplicate_finding_ids) ? surface.duplicate_finding_ids.length : 0),
        0,
      ),
      confirmed,
      refuted,
      uncertain,
      finder_agents: expectedDimensions.length,
      primary_verifier_batches: primaryBatches,
      secondary_verifier_batches: secondaryBatches,
      source_guard_calls: 2,
      agent_calls_planned: expectedDimensions.length + batches.length + 2,
    };
    for (const [key, expected] of Object.entries(expectedSummary)) {
      if (summary[key] !== expected) errors.push(`summary.${key}=${String(summary[key])}, expected ${expected}`);
    }
    if (summary.status !== payload.status) errors.push('summary.status does not match top-level status');
    const summaryFingerprints = Array.isArray(summary.source_fingerprints) ? summary.source_fingerprints : [];
    if (JSON.stringify(summaryFingerprints) !== JSON.stringify(uniqueFingerprints)) {
      errors.push('summary.source_fingerprints does not match observed fingerprints');
    }
  }

  if (Array.isArray(payload.unverified) && payload.unverified.length > 0) {
    errors.push(`top-level unverified contains ${payload.unverified.length} finding(s)`);
  }
  if (!Array.isArray(payload.unverified)) warnings.push('top-level unverified array is missing');
  const expectedTopLevel = {
    confirmed: completedFindings.filter((finding) => finding.verdict.verdict === 'CONFIRMED'),
    uncertain: completedFindings.filter((finding) => finding.verdict.verdict === 'UNCERTAIN'),
    refuted: completedFindings.filter((finding) => finding.verdict.verdict === 'REFUTED'),
  };
  for (const [key, expected] of [['confirmed', confirmed], ['uncertain', uncertain], ['refuted', refuted]]) {
    if (!Array.isArray(payload[key])) errors.push(`top-level ${key} array is missing`);
    else {
      if (payload[key].length !== expected) errors.push(`top-level ${key} count mismatch`);
      const expectedKeys = expectedTopLevel[key].map((finding) => `${finding.dimension}:${finding.id}`).sort();
      const actualKeys = payload[key].map((finding) => `${finding?.dimension}:${finding?.id}`).sort();
      if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys)) {
        errors.push(`top-level ${key} membership mismatch`);
      }
    }
  }
  return { status: errors.length === 0 ? 'COMPLETE' : 'INCOMPLETE', errors, warnings, counts };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node tools/rop-audit/verify-result.mjs <workflow-result.json> [--root <audited-worktree>] [--pack 1|2|3|4]');
    process.exit(2);
  }
  let root = process.cwd();
  let pack = 1;
  for (let index = 3; index < process.argv.length; index += 1) {
    if (process.argv[index] === '--root' && process.argv[index + 1]) root = resolve(process.argv[++index]);
    else if (process.argv[index] === '--pack' && process.argv[index + 1]) pack = Number(process.argv[++index]);
    else {
      console.error(`verify-result: unknown argument ${process.argv[index]}`);
      process.exit(2);
    }
  }
  let config;
  try { config = auditPackConfig(pack); } catch (error) {
    console.error(`verify-result: ${error.message}`);
    process.exit(2);
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`verify-result: ${error.message}`);
    process.exit(2);
  }
  const fingerprintTool = join(dirname(fileURLToPath(import.meta.url)), 'source-fingerprint.mjs');
  const fingerprintRun = spawnSync(process.execPath, [fingerprintTool, '--root', root, '--pack', String(pack)], {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
  });
  let currentSourceFingerprint;
  if (fingerprintRun.status === 0) {
    try {
      currentSourceFingerprint = JSON.parse(fingerprintRun.stdout).fingerprint;
    } catch {
      currentSourceFingerprint = null;
    }
  } else {
    currentSourceFingerprint = null;
  }
  const report = auditWorkflowResult(parsed, config.dimensions.map((entry) => entry.key), { currentSourceFingerprint, expectedPack: pack });
  if (fingerprintRun.status !== 0) {
    report.errors.push(`source fingerprint command failed: ${(fingerprintRun.stderr || '').trim() || `exit ${String(fingerprintRun.status)}`}`);
    report.status = 'INCOMPLETE';
  }
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exit(report.status === 'COMPLETE' ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
