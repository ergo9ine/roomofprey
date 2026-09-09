import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { auditPackConfig } from '../tools/rop-audit/pack-config.mjs';
import { generateWorkflow } from '../tools/rop-audit/generate-workflow.mjs';
import { auditWorkflowResult, ROP1_DIMENSIONS } from '../tools/rop-audit/verify-result.mjs';

const HASH = 'd'.repeat(64);
const wrap = (source) => new Function(`return async function({agent, parallel, log}) {\n${source.replace(/^export const meta =/m, 'const meta =')}\n}`)();

test('pack scopes preserve pack 1 and add the distinct pack-4 battle/QTE owner', () => {
  assert.deepEqual(auditPackConfig(1).dimensions.map((d) => d.key), ROP1_DIMENSIONS);
  assert.equal(auditPackConfig(2).dimensions.length, 21);
  assert.equal(auditPackConfig(3).dimensions.length, 21);
  assert.equal(auditPackConfig(4).dimensions.length, 22);
  assert.equal(auditPackConfig(3).binary, '.analysis/rop3/native/guest3.arm32');
  assert.throws(() => auditPackConfig(0), /pack must/);
  assert.throws(() => generateWorkflow(1), /dedicated pack-1/);
  assert.throws(() => generateWorkflow(2, { workers: 5 }), /workers/);
});

for (const pack of [2, 3, 4]) {
  test(`pack ${pack} uses its own native/record/guard paths and passes the same result gate`, async () => {
    const source = generateWorkflow(pack, { workers: 2 });
    assert.doesNotMatch(source, /[\u0000-\u0008\u000b-\u001f\u007f]/);
    assert.doesNotMatch(source, /\.analysis\/rop1/);
    assert.ok(source.includes(auditPackConfig(pack).binary));
    assert.match(source, new RegExp(`source-fingerprint.mjs --pack ${pack}`));
    assert.ok(source.includes('table <cmp-instruction-VA-before-addls>'));
    assert.ok(!source.includes('table <addls-instruction-VA>'));
    const result = await wrap(source)({
      log() {},
      parallel: (tasks) => Promise.all(tasks.map((task) => task())),
      async agent(prompt, options) {
        if (options.label.startsWith('snapshot:')) return { fingerprint: HASH };
        assert.ok(prompt.includes(`.analysis/rop${pack}`));
        assert.ok(prompt.includes('ORIGINAL'));
        return { findings: [], coverage: { checked: ['unit fixture only'], not_checked: [] } };
      },
    });
    assert.equal(result.pack, pack);
    assert.equal(result.status, 'COMPLETE');
    const keys = auditPackConfig(pack).dimensions.map((d) => d.key);
    assert.equal(auditWorkflowResult(result, keys, { expectedPack: pack, currentSourceFingerprint: HASH }).status, 'COMPLETE');
    const wrongPack = auditWorkflowResult(result, keys, { expectedPack: 1 });
    assert.equal(wrongPack.status, 'INCOMPLETE');
    assert.match(wrongPack.errors[0], /pack mismatch/);
    assert.equal(auditWorkflowResult({ ...result, pack: undefined }, keys, { expectedPack: pack }).status, 'INCOMPLETE');
  });
}

test('rolling lanes start item 5 while item 1 is still pending, with at most four active agents', async () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-full-audit.workflow.js', import.meta.url), 'utf8');
  let active = 0;
  let peak = 0;
  let firstPending = false;
  let fifthStartedBeforeFirstFinished = false;
  let finderStarts = 0;
  let releaseFirst;
  const gate = new Promise((resolve) => { releaseFirst = resolve; });
  // A timer only prevents the old wave-barrier implementation from hanging the
  // test. The assertion observes ordering, not an elapsed-time threshold.
  const rescue = setTimeout(releaseFirst, 1000);
  let result;
  try {
    result = await wrap(source)({
      log() {},
      parallel: (tasks) => Promise.all(tasks.map((task) => task())),
      async agent(_prompt, options) {
        if (options.label.startsWith('snapshot:')) return { fingerprint: HASH };
        active += 1;
        peak = Math.max(peak, active);
        const ordinal = ++finderStarts;
        if (ordinal === 1) {
          firstPending = true;
          await gate;
          firstPending = false;
        }
        if (ordinal === 5) {
          fifthStartedBeforeFirstFinished = firstPending;
          releaseFirst();
        }
        await Promise.resolve();
        active -= 1;
        return { findings: [], coverage: { checked: ['queue fixture only'], not_checked: [] } };
      },
    });
  } finally {
    clearTimeout(rescue);
    releaseFirst();
  }
  assert.equal(fifthStartedBeforeFirstFinished, true);
  assert.ok(peak <= 4, `peak ${peak}`);
  assert.equal(finderStarts, ROP1_DIMENSIONS.length);
  assert.equal(result.status, 'COMPLETE');
  assert.deepEqual(result.surfaces.map((surface) => surface.dimension), ROP1_DIMENSIONS);
});

test('a missing parallel lane cannot delete queued surface slots', async () => {
  const source = generateWorkflow(2);
  const result = await wrap(source)({
    log() {},
    parallel: async () => [],
    agent: async () => ({ fingerprint: HASH }),
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.surfaces.length, 21);
  assert.ok(result.surfaces.every((surface) => surface.finder_status === 'FAILED'));
  assert.equal(auditWorkflowResult(result, auditPackConfig(2).dimensions.map((d) => d.key), { expectedPack: 2 }).status, 'INCOMPLETE');
});
