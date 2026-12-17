# RoP3 route chain (TRACKED fixtures)

> [문서 허브](../../../docs/README.md) · [QA·검증](../../../docs/QA_AND_VERIFICATION.md)

The generator chain that produces the frozen RoP3 ending routes:

- `ending-N.json` — the frozen VERIFIED-MODEL routes (per-step bank oracles,
  terminal, site, picks, navigation) that the `rop3-routes` suite in
  `tests/unit/rop3/rop3-domain-p5.test.js` cold-replays;
- `derive.mjs` (goal-directed beam search), `freeze.mjs` (route freezing +
  cold-replay gate), `lib.mjs` (legal-facade harness + static corpus analysis),
  `_replay.mjs` (self-checking replayer, including the hotspot refusal);
- `extract-invariants.mjs` + `invariants.json` (VM-INDEPENDENT static invariants
  derived from the scenario bytes + the d/DI_05 section column);
- `guards.mjs` — the static per-code gate semantics (mirrored from RoP2; the
  `rop3-ending-invariants` suite in `tests/unit/rop3/rop3-core-fast-p1.test.js`
  may evaluate recorded banks against them without the VM);
- `vm-stamp.json` (VM fingerprint, computed by the shared
  `tests/fixtures/lib/vm-hash.mjs`), `regen.mjs` (regeneration entry point),
  `chain-paths.mjs` (data locations), `endings-meta.json` (vendored
  id/section/title), `derived.json`
  (per-ending derivation status: REACHED or UNREACHED with its blocking needs).

## Regenerating

    npm run rop3:regen             # metadata + invariants + vm-hash stamp (seconds)
    npm run rop3:regen -- --derive # + full beam derive/freeze (minutes; only after
                                   # a deliberate VM-semantics change)

Requires the staged pack data (`public/assets3/`); it fails loudly, never skips.

## The three correctness rules

1. **No oracle circularity.** Every route bank is produced by replaying the VM,
   so `invariants.json` is derived from the SCENARIO BYTES alone
   (`extract-invariants.mjs` never imports the VM) and `vm-stamp.json` FAILS the
   freshness test when any source under `src/packs/rop3/core/` (or
   `src/platform/event-vm/vm-core.js`) changes without a regen.
2. **No shortcut to an ending.** A `{door:N}` step may only fire where N is a
   live door/zone/sprite hotspot of the current scene; `_replay.mjs` REFUSES any
   other target, and `tests/unit/rop3/rop3-domain-p5.test.js` proves the refusal (including
   chunk 3, the timer-expiry dispatch, which is never a hotspot).
3. **Timer endings use the clock.** The chapter-timer endings (5, 7, 17, 22, 25)
   are reached by `{waitTimer}`, i.e. the VM's OWN `advanceGameClock` poll firing
   either the op34 tick alarm or `GameFrame_TimerGameOver` (chunk 3, trigger 255)
   — never a direct dispatch and never a door verb.

## Unreached endings are a FINDING

`derived.json` records every ending the search could not drive, with the
transitive gate needs that block it (the item-use `cursorType==1` + armed-item
chains the verb set does not yet model). They are not hidden and no fabricated
path is frozen for them.