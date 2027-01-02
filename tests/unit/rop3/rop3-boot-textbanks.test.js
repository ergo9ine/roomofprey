// @ts-check
/**
 * P3-G01 regression: `mergeRop3BootTextBanks` must keep the boot's canonical
 * text banks (`t/T_CASH`, `t/T_NET`, `t/T_SURVEY`, ...) even when the
 * shell-records load failed and `c.state.art.content` stayed null, instead
 * of dropping every boot bank with the early return.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { mergeRop3BootTextBanks } from '../../../src/packs/rop3/adapters/session.js';

/** @param {string} label @returns {any} */
function bank(label) {
  return { count: 1, entries: [label] };
}

/** @param {any} content @returns {any} */
function ctxWithContent(content) {
  return { state: { art: { content } } };
}

/** @param {any} textBanks @returns {any} */
function rop3WithTextBanks(textBanks) {
  return { pack3: { contentJson: { textBanks } } };
}

test('P3-G01: boot banks merge over shell banks without losing shell-only banks', () => {
  const shellCash = bank('shell-cash');
  const shellOnly = bank('shell-only');
  const bootCash = bank('boot-cash');
  const bootNet = bank('boot-net');
  const bootSurvey = bank('boot-survey');
  const c = ctxWithContent({ textBanks: { 't/T_CASH': shellCash, 't/SHELL_ONLY': shellOnly } });

  mergeRop3BootTextBanks(c, rop3WithTextBanks({
    't/T_CASH': bootCash,
    't/T_NET': bootNet,
    't/T_SURVEY': bootSurvey,
  }));

  assert.deepEqual(c.state.art.content.textBanks, {
    't/T_CASH': bootCash,
    't/T_NET': bootNet,
    't/T_SURVEY': bootSurvey,
    't/SHELL_ONLY': shellOnly,
  });
  assert.equal(c.state.art.content.textBanks['t/T_CASH'], bootCash, 'boot bank wins over shell bank');
  assert.equal(c.state.art.content.textBanks['t/SHELL_ONLY'], shellOnly, 'shell-only bank survives');
});

test('P3-G01: shell load failure (content null) still exposes every boot bank', () => {
  const bootCash = bank('boot-cash');
  const bootNet = bank('boot-net');
  const bootSurvey = bank('boot-survey');
  const bootBanks = {
    't/T_CASH': bootCash,
    't/T_NET': bootNet,
    't/T_SURVEY': bootSurvey,
  };
  const c = ctxWithContent(null);

  mergeRop3BootTextBanks(c, rop3WithTextBanks(bootBanks));

  assert.deepEqual(c.state.art.content, { textBanks: bootBanks });
  assert.equal(c.state.art.content.textBanks['t/T_CASH'], bootCash);
  assert.equal(c.state.art.content.textBanks['t/T_NET'], bootNet);
  assert.equal(c.state.art.content.textBanks['t/T_SURVEY'], bootSurvey);
});

test('P3-G01: missing or non-object content is initialized from the boot banks', () => {
  const bootCash = bank('boot-cash');

  const noBanks = ctxWithContent({});
  mergeRop3BootTextBanks(noBanks, rop3WithTextBanks({ 't/T_CASH': bootCash }));
  assert.deepEqual(noBanks.state.art.content, { textBanks: { 't/T_CASH': bootCash } });

  const nonObject = ctxWithContent('unloaded');
  mergeRop3BootTextBanks(nonObject, rop3WithTextBanks({ 't/T_CASH': bootCash }));
  assert.deepEqual(nonObject.state.art.content, { textBanks: { 't/T_CASH': bootCash } });
});

test('P3-G01: invalid boot banks leave content untouched and fabricate nothing', () => {
  const shellBanks = { 't/SHELL_ONLY': bank('shell-only') };
  const c = ctxWithContent({ textBanks: shellBanks });

  mergeRop3BootTextBanks(c, rop3WithTextBanks(null));
  mergeRop3BootTextBanks(c, rop3WithTextBanks([bank('not-a-bank-map')]));
  mergeRop3BootTextBanks(c, { pack3: { contentJson: {} } });
  mergeRop3BootTextBanks(c, null);

  assert.deepEqual(c.state.art.content, { textBanks: shellBanks });
  assert.equal(c.state.art.content.textBanks, shellBanks);

  const failed = ctxWithContent(null);
  mergeRop3BootTextBanks(failed, rop3WithTextBanks(undefined));
  assert.equal(failed.state.art.content, null, 'no boot banks means no fabricated content');
});
