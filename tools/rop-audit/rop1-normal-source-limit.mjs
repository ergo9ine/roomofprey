// One shared per-module source-byte bound for every normal product audit lane.
//
// Modular Pack 1 spreads the product host over `src/packs/rop1/index.js`, its
// descriptor and the lanes under `src/packs/rop1/host/`. The old 2 MiB
// (2 * 1024 * 1024) cap left almost no headroom and tripped on ordinary batch
// growth, which is a tooling bound problem rather than a product defect. This
// value raises all per-module source admissions that those Pack-1 modules (and
// the small minigame controller module) pass through to the same documented
// bound with real headroom, without removing the bound: an unbounded or hostile
// source is still rejected.
//
// Aggregate bounds that sum per-module source bytes must stay >= this value; the
// existing NORMAL_RAF_EVIDENCE_LIMITS.max_source_bytes (64 MiB) already is.
export const NORMAL_SOURCE_MODULE_LIMIT_BYTES = 8 * 1024 * 1024;
