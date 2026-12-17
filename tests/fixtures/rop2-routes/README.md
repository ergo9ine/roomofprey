# RoP2 route chain (TRACKED fixtures)

> [문서 허브](../../../docs/README.md) · [QA·검증](../../../docs/QA_AND_VERIFICATION.md)

The generator chain that produced the 30 frozen browser-gate routes —
previously only in the gitignored `.analysis/rop2/routes/` — is tracked here:

- `ending-0..29.json` — the frozen VERIFIED-MODEL routes (per-step bank
  oracles, terminal, site, picks, navigation) that the browser gate replays;
- `derive.mjs` (beam search), `freeze.mjs` (route + replay freezing),
  `navwalk.mjs`, `lib.mjs` (legal-facade harness), `_replay.mjs` +
  `replay-ending-N.mjs` (self-checking model replays),
  `gen-browser-data.mjs` + `gen-fast-data.mjs` (the two QA embeds),
  `gen-text-oracle.mjs` (the fast-text oracle embed),
  `extract-invariants.mjs` + `invariants.json` (VM-INDEPENDENT static
  invariants), `guards.mjs` (native cond-case semantics transcription),
  `vm-stamp.json` (VM fingerprint, computed by the shared
  `tests/fixtures/lib/vm-hash.mjs`), `endings-meta.json`
  (trimmed native ending spec: sites + bank bits), `hub-open.json` /
  `hub-walk.json` / `room-dims.json` (chain inputs), `derived.json`
  (per-ending derivation status), `chain-paths.mjs` (tracked data
  locations) and `regen.mjs` (`npm run rop2:regen` entry point);
- the `.analysis/rop2/routes/` originals stay as the in-place analysis
  working area (scratch logs, derived.json); this directory is the reviewed,
  executed-by-CI chain.

## Regenerating

    npm run rop2:regen            # embeds + invariants + vm-hash stamp (seconds)
    npm run rop2:regen -- --derive # + full beam re-derive/freeze (minutes; only
                                   # after a deliberate VM-semantics change)

Requires staged pack data (`public/assets2/` — see `scripts/stage-rop2-pack.mjs`);
it fails loudly with instructions when absent.

## Reviewing the diff (one paragraph)

`git diff` after a regen should touch only *generated* artifacts: the two
embeds `tests/headless/rop2-ending-routes-data.mjs` and
`tests/headless/rop2-fast-routes-data.mjs` (wholly GENERATED — the
`@GENERATED-DO-NOT-EDIT@` marker means never hand-edit the body; read their
diff, not the files), `invariants.json`, `vm-stamp.json`, the embed `vm-hash`
header line, and — only with `--derive` — the frozen `ending-N.json` step
streams. Review order: (1) `git diff --stat` — anything outside generated
paths or the chain scripts is a bug in the regen; (2) diff
`ending-N.json`/invariants at the semantic level (`node -e` or
`git diff -w` filtered to `site`/`terminal`/`bank` key lines, not the
315k-line embeds) and confirm each changed oracle is a deliberate consequence
of the VM change you are landing; (3) the embed body must then be *exactly*
what the tracked fixtures replay to —
`tests/unit/rop2/rop2-routes-freshness.test.js` re-checks that byte-equality
and the vm-hash stamp, and the `rop2-ending-invariants` suite consolidated
into `tests/unit/rop2/rop2-core-fast-p1.test.js` re-audits every route
against the static scenario gates without ever running the VM.
