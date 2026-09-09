import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CANDIDATE_IDS, CANDIDATE_GROUPS, classifyNotebookCandidates, extractNotebookHost, readNotebookItemsContract, nativeUseState, nativeTransferLatch,
  nativeKeywordTouch, nativeChoiceOverviewTouch, loadNotebookItemsModules, makeNotebookItemsHost, replayItemCursor,
  replayDisabledTransfer, replayTransferLatch, replayKeywordGrid, replayKeywordCategory, replayChoiceOverview,
  readKeywordCorpus, reviewedNotebookCss, auditNotebookChrome, runNotebookItemsAudit,
} from '../tools/rop-audit/rop1-notebook-items-fast-audit.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bytes = readFileSync(resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32'));
const host = extractNotebookHost(readFileSync(resolve(ROOT, 'src/app.js'), 'utf8'));
const m = await loadNotebookItemsModules(ROOT); m.host = host;
const plain = x => JSON.parse(JSON.stringify(x));
const emptyUse = { useData: [-1, -1, -1], useCursorIdx: -1, cursorType: 0 };
function replacement(source, from, to) { assert.equal(source.split(from).length, 2); return source.replace(from, to); }

test('native bytes, GOT aliases, complete direct-call scan and unknown-binary rejection', () => {
  const proof = readNotebookItemsContract(bytes);
  assert.equal(proof.reviewed.length, 36); assert.equal(proof.enableLiterals.length, 9);
  assert.deepEqual(proof.directReferences[0x4bcfc], [0x2f1ec]);
  const changed = Buffer.from(bytes); changed[0x4b924] ^= 1;
  assert.throws(() => readNotebookItemsContract(changed), /Unreviewed native/);
});
test('ten recovered IDs map to six root groups, two visual refutations and an unresolved boundary', () => {
  assert.equal(new Set(CANDIDATE_IDS).size, 10); assert.equal(CANDIDATE_GROUPS.length, 10);
  assert.equal(CANDIDATE_GROUPS.filter(r => r.finding !== null).length, 7);
  assert.equal(new Set(CANDIDATE_GROUPS.map(r => r.finding).filter(Boolean)).size, 6);
  assert.ok(CANDIDATE_GROUPS.every(r => !r.normal_route_proven));
  const zero = Object.fromEntries(['item_cursor_state_differences', 'disabled_transfer_tuple_differences', 'transfer_latch_differences',
    'keyword_touch_differences', 'keyword_category_differences', 'choice_body_differences', 'choice_tab_coordinate_differences'].map(k => [k, 0]));
  const clear = classifyNotebookCandidates(zero, { verdict: 'chrome-review' }, { verdict: 'boundary-review' });
  assert.ok(clear.filter(r => r.finding).every(r => r.verdict === 'CHECKED_CASES_MATCH'), 'do not bake current mismatches into later verdicts');
  assert.throws(() => classifyNotebookCandidates({}, {}, {}), /Missing verdict evidence/);
});
test('native use-cursor index is the ITEM TYPE, not the inventory slot, and key3 preserves after key1', () => {
  const used = nativeUseState([13, 14], emptyUse, 'use', 1);
  assert.deepEqual(used, { useData: [14, 1, 0], useCursorIdx: 14, cursorType: 1 });
  const reset = nativeUseState([13, 14], used, 'reset');
  assert.deepEqual(nativeUseState([13, 14], reset, 'cycle'), { useData: [14, 1, -1], useCursorIdx: 14, cursorType: 1 });
  assert.deepEqual(nativeUseState([13, 14], used, 'cycle').useData, [13, 0, -1]);
  assert.throws(() => nativeUseState([], emptyUse, 'cycle'));
  assert.throws(() => nativeUseState([13], { ...emptyUse, cursorType: 2 }, 'cycle'));
});
test('real item-menu confirmation, actual key1/key3 app functions, no array-rebuilt output', () => {
  const rows = replayItemCursor(host, m); assert.equal(rows.length, 10);
  assert.ok(rows.every(r => r.stages.length === 3));
  assert.ok(rows.every(r => r.stages[0].tuple_equal));
  assert.equal(rows[0].stages.at(-1).tuple_equal, true, 'one-item control keeps same tuple even when index differs');
  for (const row of rows) for (const stage of row.stages) assert.equal(stage.equal, JSON.stringify(stage.expected) === JSON.stringify(stage.actual));
});

test('notebook fixture preserves queued Process ownership and records actual selection effects', () => {
  const h = makeNotebookItemsHost(host, m), c = h.ctx;
  assert.equal(c.openNativeMenu(2), true);
  assert.equal(c.nativeMenu.isOpen(), false);
  assert.equal(c.pendingNativeMenuOpen.session, h.session);
  h.process();
  assert.equal(c.nativeMenu.isOpen(), true);
  assert.equal(c.nativeMenu.snapshot().tab, 2);
  assert.equal(c.gameFrame, 1);
  assert.equal(c.timerRun.remainingMs, 60000 - c.gameTickMs);
  c.armedUseSlot = 1; c.transferDraft = { controlled: true }; c.useCursorArmed = true;
  c.processEffects([{ type: 'useClear' }], c.request);
  assert.equal(c.armedUseSlot, null);
  assert.equal(c.transferDraft, null);
  assert.equal(c.useCursorArmed, false, 'execute the actual dispatcher, not a no-op drain');
  assert.deepEqual(h.events.at(-1), { type: 'process-effects', effects: [{ type: 'useClear' }] });
});
test('native sticky transfer byte recognizes state1 only, while ordinary state2 display is not transfer eligibility', () => {
  for (const value of [0, 1, 2, 3]) {
    const states = Array(25).fill(0); states[24] = value;
    assert.equal(nativeTransferLatch(0, states), value === 1 ? 0 : -2);
    assert.equal(nativeTransferLatch(-2, states), -2);
  }
  assert.throws(() => nativeTransferLatch(1, Array(25).fill(0)));
});
test('Approved ROP1-B148 (S11-01): disabled transfer restores the armed tuple before refusing to open its owner', () => {
  const rows = replayDisabledTransfer(host, m); assert.equal(rows.length, 8);
  // The APK clears at ItemPopupList_select 0x4b79c before its disabled-transfer
  // gate; Approved ROP1-B148 restores the tuple because no item changed, and
  // the refused transfer keeps the popup open.
  const disabled = rows.filter(r => r.effect === 'transfer-disabled');
  assert.equal(disabled.length, 6);
  for (const r of disabled) {
    assert.deepEqual(r.after, r.before, 'the refused transfer leaves the tuple exactly as it found it');
    assert.equal(r.popup_open, true);
  }
  // A completed/open transfer keeps the native clear and re-arms [type,slot,-1].
  for (const r of rows.filter(r => r.effect === 'transfer-open')) assert.ok(r.tuple_equal);
  const missingRestore = { ...host, source: replacement(host.source,
    "      if (session?.gamePack?.id === 1 && typeof restorePopupArmedTuple === 'function') {\n        const restored = restorePopupArmedTuple(session);\n        if (restored) { armedUseSlot = restored.armedUseSlot; useCursorArmed = restored.useCursorArmed; }\n      }",
    '') };
  assert.ok(replayDisabledTransfer(missingRestore, m).some(r => r.effect === 'transfer-disabled'
    && r.before.useData[0] >= 0 && JSON.stringify(r.after) !== JSON.stringify(r.before)),
    'removing the ROP1-B148 restore must drop the armed tuple again');
});
test('latch observations include original row-color intent and repeated popup re-entry', () => {
  const rows = replayTransferLatch(host, m); assert.equal(rows.length, 4);
  assert.ok(rows.at(-1).stages.every(r => r.equal));
  for (const row of rows) for (const stage of row.stages) {
    assert.equal(stage.web_disabled, stage.gray_label_requested);
    assert.equal(stage.equal, stage.web_disabled === stage.expected_disabled);
  }
});
test('native keyword table uses page-local cells, inclusive 12x14 zones, and last-row blank cells', () => {
  const keywordStates = Array(80).fill(3);
  const state = m.secondary.createKeywordMenu({ keywordStates, catalogs: m.catalogs, category: 0, selectedIndex: 25, focus: 'grid' });
  assert.equal(nativeKeywordTouch(state, 66, 138).selectedIndex, 0);
  assert.equal(nativeKeywordTouch(state, 78, 152).selectedIndex, 0);
  assert.equal(nativeKeywordTouch(state, 79, 138).selectedIndex, 25);
  assert.equal(nativeKeywordTouch(state, 88, 138).selectedIndex, 1, 'blank page2 cell is accepted natively');
  const first = m.secondary.createKeywordMenu({ keywordStates, catalogs: m.catalogs, category: 2, selectedIndex: 10, focus: 'grid' });
  assert.equal(nativeKeywordTouch(first, 88, 178).selectedIndex, 11, 'record invalid native selection without simulating later memory reads');
  assert.throws(() => nativeKeywordTouch({ ...state, count: 81 }, 66, 138));
  assert.throws(() => nativeKeywordTouch({ ...state, page: 0 }, 66, 138));
});
test('all 80 list selections and two foci, six cell-boundary points; actual host route cases are separate', () => {
  const result = replayKeywordGrid(host, m);
  assert.equal(result.comparisons, 80 * 2 * 25 * 6); assert.equal(result.host_rows.length, 42);
  assert.ok(result.examples.some(r => r.page === 1));
  assert.ok(result.host_rows.some(r => r.actual.detailId !== null), 'same-cell success must actually open a detail');
  assert.equal(result.host_rows.filter(r => !r.equal).length, result.host_rows.filter(r => JSON.stringify(r.expected) !== JSON.stringify(r.actual)).length);
});
test('category reinit covers current/different category, first/page2 selections and both focus states', () => {
  const rows = replayKeywordCategory(host, m); assert.equal(rows.length, 39);
  assert.ok(rows.filter(r => r.kind === 'selection-reset' && (r.target !== r.category || r.selectedIndex === 0)).every(r => r.equal));
  assert.ok(rows.some(r => r.before.page === 1));
  assert.equal(rows.filter(r => r.kind === 'read-mark-list-rebuild').length, 3);
});
test('native choice-reference tab strip includes boundaries and excludes overview body', () => {
  assert.deepEqual(nativeChoiceOverviewTouch(1, 13, 117), { tab: 1, secondary: 'char' });
  assert.deepEqual(nativeChoiceOverviewTouch(1, 28, 132), { tab: 1, secondary: 'char' });
  assert.deepEqual(nativeChoiceOverviewTouch(1, 12, 117), { tab: 1, secondary: null });
  assert.deepEqual(nativeChoiceOverviewTouch(1, 13, 139), { tab: 2, secondary: null });
  assert.deepEqual(nativeChoiceOverviewTouch(2, 100, 150), { tab: 2, secondary: null });
});
test('real choice VM + canvas host + mounted DOM callbacks retain the choice; ordinary body controls work', () => {
  const result = replayChoiceOverview(host, m); assert.equal(result.comparisons, 40 * 112 * 2);
  assert.equal(result.body_rows.length, 4); assert.ok(result.ordinary_controls.every(r => r.equal));
  assert.equal(result.mounted_rects.length, 2); assert.ok(result.mounted_rects.every(r => r.tabs.length === 5));
});
test('positive host-only choice fix clears coordinate/body-canvas differences but still audits independent DOM layer', () => {
  let source = host.source;
  // This positive control audits the choice-reference host fix against the
  // APK's inclusive icon zones. Approved ROP1-B136 (S08-01) deliberately
  // makes the production menu zones strict; restore the native inclusive
  // choice strip here so the unrelated host-fix comparison stays exact.
  if (source.includes('const tab = overviewTabAt(x, y, snap.choiceRef === true, packId);')) {
    source = replacement(source, 'const tab = overviewTabAt(x, y, snap.choiceRef === true, packId);',
      'const tab = snap.choiceRef ? [0, 1, 2, 3, 4].findIndex(t => x >= 13 && x <= 28 && y >= 95 + 22 * t && y <= 110 + 22 * t) : overviewTabAt(x, y);');
    // Approved ROP1-B165 (S10-03): the improved Pack-1 port accepts the preview
    // page in the choice-reference overview; the APK's GMenuFrame_checkTouchPoint
    // 0x3b39c..0x3b3e0 never runs the note test there. Restore that native
    // gate too so the host-fix comparison stays against the APK.
    // Approved ROP1-B216 (S05-T09): Pack 1 now passes the visible preview tab
    // to inOverviewContent (drawn bag/character/keyword edges); this positive
    // control restores the APK's single native 67,120,130,130 note rectangle
    // and its choice gate so the host-fix comparison stays exact.
    source = replacement(source, 'if (inOverviewContent(x, y, packId === 1 ? snap.tab : null) && (snap.choiceRef !== true || packId === 1)) {',
      'if (snap.choiceRef !== true && inOverviewContent(x, y)) {');
  }
  const result = replayChoiceOverview({ ...host, source }, m);
  assert.equal(result.differences, 0); assert.ok(result.body_rows.filter(r => r.method === 'canvas').every(r => r.equal));
  assert.ok(result.ordinary_controls.every(r => r.equal));
  assert.equal(result.body_rows.filter(r => r.method === 'dom').length, 2);
});
test('both raw keyword catalogs and every raw map section are bound; ID80 is not fabricated', () => {
  const corpus = readKeywordCorpus(ROOT, m);
  assert.deepEqual(corpus.records.map(r => r.rows), [80, 80]);
  assert.deepEqual(corpus.records[0].category_counts, [26, 43, 11]);
  assert.equal(corpus.maps, 71); assert.equal(corpus.chunks, 1017); assert.equal(corpus.instructions, 9540);
  assert.equal(corpus.keyword_commands, 162); assert.deepEqual(corpus.writes80, []); assert.equal(corpus.max_id, 79);
  assert.equal(corpus.model_accepts_81_zero_tail, true); assert.match(corpus.enabled80_error, /no row 80/);
  assert.equal(corpus.verdict, 'BOUNDARY_DIFFERENCE_NORMAL_CONTENT_LOSS_NOT_PROVEN');
});
test('actual nativeMenu initializer and syncChrome respect normal/inspect boundary; CSS hides visual status only', () => {
  const rows = auditNotebookChrome(ROOT, host, m);
  // S22-10 (ef9a8d3e) and S06-V02 (757889657) add unreviewed CSS overrides, keeping verdict at REVIEW_REQUIRED.
  assert.equal(rows.verdict, 'REVIEW_REQUIRED'); assert.equal(rows.status_keeps_aria_live, true);
  assert.equal(rows.minimap_rows[0].button_hidden, true); assert.equal(rows.minimap_rows[1].button_hidden, false);
  assert.ok(rows.minimap_rows.every(r => r.minimap_toggles === 0));
  const h = makeNotebookItemsHost(host, m); assert.equal(h.ctx.nativeMenu.isOpen(), false);
  // Approved ROP1-B129 (S11-02, round 14): port starts from reset tuple {-1,-1,-1}.
  assert.deepEqual(plain(h.session.game.useData), [-1, -1, -1]); assert.equal(Object.keys(host.initializers).length, 2);
});
test('unreviewed CSS override cannot inherit an old visually-hidden verdict', () => {
  const css = readFileSync(resolve(ROOT, 'public/styles.css'), 'utf8');
  // S22-10 adds the Pack1 available-surface fit (host 0x1a9e64..0x1a9ea4);
  // S06-V02 adds the Pack1 transparent native-layer outline suppression.
  // Keep the original sealed CSS as the positive control by removing only
  // those additions. The changed product must NOT inherit its reviewed seal.
  // S15-04 (QuitMenu_ProcessSave 0x5b8d4 calls GameData_SaveGame 0x3be64 at
  // 0x5b90c; the QuitMenu cancel zone from MainFrame_checkPointCancel 0x4dc94
  // is (W-0x34,H-0x20,0x32,0x1e) = (188,368,50,30) and reaches the 8 px rim
  // outside #frame-error): the approved CSS addition is ONLY the comment
  // delta, the #secondary-menu-layer pointer-events block and the pack-1
  // focus rule. The pre-existing #native-menu-layer rule stays hashed.
  function stripToSealed(inputCss) {
    const start = inputCss.indexOf('/* Pack 1: fit the full logical frame inside the safe-area content box.');
    const end = inputCss.indexOf('/* Diagnostic mode only (?inspect=1):', start);
    assert.ok(start >= 0 && end > start);
    let sealed = inputCss.slice(0, start) + inputCss.slice(end);

    const v02Start = sealed.indexOf('/* Pack-1 transparent native layers (S06-V02):');
    const v02End = sealed.indexOf('#secondary-menu-layer button[disabled],', v02Start);
    if (v02Start >= 0 && v02End > v02Start) {
      sealed = sealed.slice(0, v02Start) + sealed.slice(v02End);
    }
    const rkStart = sealed.indexOf('html[data-pack="1"] #native-ranking-layer button:focus-visible,');
    const rkEnd = sealed.indexOf('/* Exit adapter stage:', rkStart);
    if (rkStart >= 0 && rkEnd > rkStart) {
      sealed = sealed.slice(0, rkStart) + sealed.slice(rkEnd);
    }
    // S23-V01 adds a pack-1 z-index for the browser exit adapter so it paints
    // above the WebGL presenter. Strip that reviewed addition too so the
    // original seal stays the positive control.
    const v01Rule = `/* S23-V01: the pack-1 visible image is the WebGL presenter canvas (z-index
   auto, appended to main.stage after .frame-wrap). The browser exit adapter
   must paint above it; packs 2-6 keep their present paint order. */
html[data-pack="1"] #native-exit-layer {
  z-index: 10;
}

`;
    if (sealed.includes(v01Rule)) sealed = sealed.replace(v01Rule, '');
    // S15-04 adds the visible recovery panel's modal isolation next to the
    // Approved ROP1-B08 correction: the covered secondary layer never takes
    // hits and Pack 1 draws no focus ring on the recovery buttons. Strip
    // exactly that approved addition so the original seal stays the positive
    // control; the product file must still never inherit the seal.
    const s1504NewComment = `/* While the recovery panel shows, the transparent layers beneath it never
   intercept pointer hits (the host additionally marks them inert; this rule
   holds even across a layer remount). S15-04: the live secondary leaf
   (QuitMenu etc.) mounts its own wrapper with inline pointer-events:auto
   and its cancel zone reaches into the 8-px rim outside the panel, so both
   the layer and its descendants must be forced off. */`;
    const s1504OldComment = `/* While the recovery panel shows, the transparent notebook layer beneath
   it never intercepts pointer hits (the host additionally marks it inert;
   this rule holds even across a layer remount). */`;
    sealed = replacement(sealed, s1504NewComment, s1504OldComment);
    const s1504Secondary = `.frame-wrap:has(#frame-error:not([hidden])) #secondary-menu-layer,
.frame-wrap:has(#frame-error:not([hidden])) #secondary-menu-layer * {
  pointer-events: none !important;
}

`;
    sealed = replacement(sealed, s1504Secondary, '');
    const s1504Focus = `/* S15-04 / owner rule 2026-11-02: Pack 1 draws no browser focus ring, not
   even for Tab. The recovery panel can receive programmatic focus when a
   failure opens over a focused native layer, and Tab can reach it, so keep
   the visible recovery buttons on their native border in Pack 1. Packs 2-6
   keep the ring above. */
html[data-pack="1"] #frame-error button:focus-visible {
  border-color: #888;
  outline: none;
}

`;
    assert.ok(sealed.includes(s1504Focus), 'S15-04 pack-1 recovery focus rule found');
    sealed = sealed.replace(s1504Focus, '');
    // S15-V02 follow-up: pack-1 frame-error panels mark the selected action
    // with inverted colours (the native two-option popups always draw the
    // selected option) because pack 1 draws no focus ring. Strip exactly
    // that approved addition so the original seal stays the positive
    // control; the product file must still never inherit the seal.
    const s15v02Selected = `/* S15-V02 follow-up: pack-1 frame-error panels mark the selected action with
   inverted colours (the native two-option popups always draw the selected
   option) because pack 1 draws no focus ring. */
html[data-pack="1"] #frame-error button.is-selected {
  background: var(--fg);
  color: #161616;
  border-color: var(--fg);
}
html[data-pack="1"] #frame-error button.is-selected:hover,
html[data-pack="1"] #frame-error button.is-selected:focus-visible {
  background: var(--fg);
  color: #161616;
  border-color: var(--fg);
  outline: none;
}

`;
    if (sealed.includes(s15v02Selected)) sealed = sealed.replace(s15v02Selected, '');
    // S24-08 adds the visible boot-loading text over the black frame,
    // pack-1-only and self-retiring; the clipped #status above remains
    // the live region and the seal is unchanged. Strip exactly that
    // addition.
    const s24Boot = `/* S24-08: visible boot indication over the black 240x400 frame, from
 * the first paint until enterStartupSplash or the error panel removes
 * it. Pack 1 only and self-retiring: hidden by default, shown only
 * under html[data-pack="1"], so packs 2-6 never see it. Plain centred
 * text only; the clipped #status above remains the live region. */
#boot-loading {
  display: none;
}
html[data-pack="1"] #boot-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  padding: 16px;
  color: #ffffff;
  font: 14px/20px sans-serif;
  text-align: center;
  pointer-events: none;
}

`;
    assert.ok(sealed.includes(s24Boot), 'S24-08 boot-loading rule found');
    sealed = sealed.replace(s24Boot, '');
    return sealed;
  }
  const sealedCss = stripToSealed(css);
  assert.equal(reviewedNotebookCss(sealedCss).reviewed, true);
  assert.equal(reviewedNotebookCss(sealedCss).css_lf_sha256, '273508cfdeb2fdf44eab49678be72bf23976cf07ac441d5426a9416bf6aa2a7c');
  // S15-04 round 3: the strip must not hide edits to the pre-existing
  // #native-menu-layer rule (QuitMenu_ProcessSave 0x5b8d4 / setPopupMsg
  // 0x516d8 modal; MainFrame_checkPointCancel 0x4dc94). It stays inside the
  // hashed text, so mutating it in the product CSS breaks the seal.
  const nativeRule = `.frame-wrap:has(#frame-error:not([hidden])) #native-menu-layer,
.frame-wrap:has(#frame-error:not([hidden])) #native-menu-layer button {
  pointer-events: none;
}`;
  assert.equal(css.split(nativeRule).length, 2, 'S15-04: native-menu-layer rule occurs exactly once in the product CSS');
  assert.equal(sealedCss.split(nativeRule).length, 2, 'S15-04: native-menu-layer rule stays inside the hashed text');
  const mutatedSealed = stripToSealed(css.replace(nativeRule, nativeRule.replace('pointer-events: none;', 'pointer-events: auto;')));
  assert.equal(reviewedNotebookCss(mutatedSealed).reviewed, false, 'S15-04 strip must not hide edits to the pre-existing #native-menu-layer rule');
  assert.equal(reviewedNotebookCss(css).reviewed, false);
  assert.notEqual(reviewedNotebookCss(css).css_lf_sha256, reviewedNotebookCss(sealedCss).css_lf_sha256);
  assert.equal(reviewedNotebookCss(sealedCss.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n')).reviewed, true);
  assert.equal(reviewedNotebookCss(`${sealedCss}\n#status { clip: auto !important; }`).reviewed, false);
  assert.equal(reviewedNotebookCss(`${sealedCss}\n/* unreviewed epoch, even without a status override */`).reviewed, false);
  assert.equal(reviewedNotebookCss(sealedCss.replace('clip: rect(0 0 0 0)', 'clip: rect(1px 1px 1px 1px)')).reviewed, false);
  assert.equal(reviewedNotebookCss('').ordinary_status_clipped_by_css, false);
});
test('without source seals the complete bounded audit stays INCOMPLETE; duplicate ESM root is refused', async () => {
  const result = await runNotebookItemsAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true); assert.equal(result.summary.candidates_reviewed, 10);
  await assert.rejects(runNotebookItemsAudit(ROOT, { measureSource: false }), /fresh process/);
});
