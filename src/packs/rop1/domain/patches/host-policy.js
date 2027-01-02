// @ts-check
/**
 * Pack 1 host patch-policy seam (declarative `ROP1-B*` catalog).
 *
 * Catalogs every canonical `ROP1-B\d+` patch ID used across
 * `src/packs/rop1/` by primary domain. Each ID is assigned once, to the
 * domain of the most specific file that references it (overlay tables
 * first, then the owning host/render lane); the catalog/help text overlay
 * IDs fold into `dialogue` and the script-overlay IDs into `script`.
 * IDs within each domain are deduplicated and sorted numerically.
 *
 * `resolveRop1Policy` mirrors the host precedence exactly: a bare
 * PatchPolicy, then a `{ policy }` deps bag (lane plumbing in
 * `host/room-paint.js`), then the host context seams
 * `state.policy.value` and `state.session.session.effectivePatchPolicy()`
 * (`host/state.js:rop1PolicyOf`), then the process-wide active policy.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / render / ui dependencies.
 */

import { getActivePatchPolicy } from './policy.js';

/** Canonical Pack-1 behavioral patch id (`ROP1-B` followed by digits). */
export const ROP1_B_PATCH_RE = /^ROP1-B\d+$/;

/** Telemetry channel/path banks for state patches (mirrors host seams). */
export const ROP1_PATCH_STATE_CHANNELS = Object.freeze(['state']);
export const ROP1_PATCH_STATE_PATHS = Object.freeze(['state']);
export const ROP1_PATCH_VISUAL_CHANNELS = Object.freeze(['visual']);
export const ROP1_PATCH_VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);

/**
 * @typedef {'render' | 'audio' | 'input' | 'menus' | 'saves' | 'room' | 'title' | 'terminal' | 'minigames' | 'dialogue' | 'script'} Rop1PatchDomain
 */

/**
 * @typedef {object} Rop1PatchCatalogEntry
 * @property {Rop1PatchDomain} domain
 * @property {'visual' | 'state'} defaultChannel
 * @property {readonly string[]} ids
 */

/**
 * @typedef {object} Rop1PatchDomainEvaluation
 * @property {string} domain
 * @property {'visual' | 'state'} defaultChannel
 * @property {string} mode
 * @property {readonly string[]} enabled
 * @property {readonly string[]} disabled
 */

/**
 * @typedef {object} Rop1PatchAdapter
 * @property {() => ReturnType<typeof getActivePatchPolicy>} resolvePolicy
 * @property {(id: unknown) => boolean} isEnabled
 * @property {(id: unknown, site: unknown, detail?: unknown, visual?: unknown) => boolean} fire
 * @property {(domain: unknown) => Rop1PatchDomainEvaluation} evaluateDomain
 */

/** Every Pack-1 patch domain, in catalog order. */
export const ROP1_PATCH_DOMAINS = /** @type {readonly Rop1PatchDomain[]} */ (
  Object.freeze(['render', 'audio', 'input', 'menus', 'saves', 'room', 'title', 'terminal', 'minigames', 'dialogue', 'script'])
);

/**
 * Canonical Pack-1 patch catalog: each domain maps to its default
 * telemetry channel and its deduplicated, numerically sorted patch IDs.
 * @type {Readonly<Record<Rop1PatchDomain, Rop1PatchCatalogEntry>>}
 */
export const ROP1_PATCH_CATALOG = Object.freeze({
  render: Object.freeze({
    domain: 'render',
    defaultChannel: 'visual',
    ids: Object.freeze([
      'ROP1-B13', 'ROP1-B21', 'ROP1-B66', 'ROP1-B83',
      'ROP1-B99', 'ROP1-B106', 'ROP1-B111', 'ROP1-B133',
      'ROP1-B142', 'ROP1-B143', 'ROP1-B155', 'ROP1-B156',
      'ROP1-B161', 'ROP1-B224', 'ROP1-B266', 'ROP1-B268',
      'ROP1-B285', 'ROP1-B286',
    ]),
  }),
  audio: Object.freeze({
    domain: 'audio',
    defaultChannel: 'state',
    ids: Object.freeze([
      'ROP1-B23', 'ROP1-B51', 'ROP1-B58', 'ROP1-B59',
      'ROP1-B60', 'ROP1-B75', 'ROP1-B94', 'ROP1-B95',
      'ROP1-B96', 'ROP1-B109', 'ROP1-B110', 'ROP1-B146',
      'ROP1-B159', 'ROP1-B246',
    ]),
  }),
  input: Object.freeze({
    domain: 'input',
    defaultChannel: 'state',
    ids: Object.freeze([
      'ROP1-B06', 'ROP1-B14', 'ROP1-B69', 'ROP1-B89',
      'ROP1-B90', 'ROP1-B91', 'ROP1-B92', 'ROP1-B93',
      'ROP1-B198', 'ROP1-B231', 'ROP1-B340',
    ]),
  }),
  menus: Object.freeze({
    domain: 'menus',
    defaultChannel: 'visual',
    ids: Object.freeze([
      'ROP1-B08', 'ROP1-B10', 'ROP1-B18', 'ROP1-B20',
      'ROP1-B25', 'ROP1-B27', 'ROP1-B32', 'ROP1-B33',
      'ROP1-B37', 'ROP1-B38', 'ROP1-B41', 'ROP1-B82',
      'ROP1-B88', 'ROP1-B98', 'ROP1-B104', 'ROP1-B105',
      'ROP1-B114', 'ROP1-B123', 'ROP1-B128', 'ROP1-B135',
      'ROP1-B136', 'ROP1-B147', 'ROP1-B148', 'ROP1-B165',
      'ROP1-B166', 'ROP1-B209', 'ROP1-B210', 'ROP1-B215',
      'ROP1-B216', 'ROP1-B217', 'ROP1-B220', 'ROP1-B221',
      'ROP1-B226', 'ROP1-B233', 'ROP1-B262', 'ROP1-B282',
      'ROP1-B287', 'ROP1-B312',
    ]),
  }),
  saves: Object.freeze({
    domain: 'saves',
    defaultChannel: 'state',
    ids: Object.freeze([
      'ROP1-B19', 'ROP1-B55', 'ROP1-B63', 'ROP1-B65',
      'ROP1-B67', 'ROP1-B68', 'ROP1-B73', 'ROP1-B76',
      'ROP1-B77', 'ROP1-B79', 'ROP1-B80', 'ROP1-B81',
      'ROP1-B108', 'ROP1-B112', 'ROP1-B116', 'ROP1-B122',
      'ROP1-B124', 'ROP1-B149',
    ]),
  }),
  room: Object.freeze({
    domain: 'room',
    defaultChannel: 'visual',
    ids: Object.freeze([
      'ROP1-B120', 'ROP1-B129', 'ROP1-B137', 'ROP1-B140',
      'ROP1-B227', 'ROP1-B228', 'ROP1-B234', 'ROP1-B237',
      'ROP1-B240', 'ROP1-B245', 'ROP1-B253', 'ROP1-B255',
      'ROP1-B261', 'ROP1-B267', 'ROP1-B273', 'ROP1-B325',
      'ROP1-B347', 'ROP1-B361', 'ROP1-B380', 'ROP1-B410',
    ]),
  }),
  title: Object.freeze({
    domain: 'title',
    defaultChannel: 'visual',
    ids: Object.freeze([
      'ROP1-B11', 'ROP1-B50', 'ROP1-B54', 'ROP1-B56',
      'ROP1-B78', 'ROP1-B85', 'ROP1-B132', 'ROP1-B134',
      'ROP1-B242', 'ROP1-B289',
    ]),
  }),
  terminal: Object.freeze({
    domain: 'terminal',
    defaultChannel: 'visual',
    ids: Object.freeze([
      'ROP1-B53', 'ROP1-B118', 'ROP1-B139', 'ROP1-B145',
      'ROP1-B239', 'ROP1-B259',
    ]),
  }),
  minigames: Object.freeze({
    domain: 'minigames',
    defaultChannel: 'visual',
    ids: Object.freeze([
      'ROP1-B70', 'ROP1-B121', 'ROP1-B256', 'ROP1-B330',
    ]),
  }),
  dialogue: Object.freeze({
    domain: 'dialogue',
    defaultChannel: 'visual',
    ids: Object.freeze([
      'ROP1-B22', 'ROP1-B24', 'ROP1-B119', 'ROP1-B126',
      'ROP1-B157', 'ROP1-B163', 'ROP1-B164', 'ROP1-B235',
      'ROP1-B241', 'ROP1-B254', 'ROP1-B263', 'ROP1-B264',
      'ROP1-B265', 'ROP1-B288', 'ROP1-B292', 'ROP1-B293',
      'ROP1-B294', 'ROP1-B295', 'ROP1-B296', 'ROP1-B297',
      'ROP1-B298', 'ROP1-B299', 'ROP1-B300', 'ROP1-B301',
      'ROP1-B302', 'ROP1-B303', 'ROP1-B304', 'ROP1-B305',
      'ROP1-B306', 'ROP1-B307', 'ROP1-B308', 'ROP1-B309',
      'ROP1-B310', 'ROP1-B311', 'ROP1-B313', 'ROP1-B315',
      'ROP1-B316', 'ROP1-B317', 'ROP1-B318', 'ROP1-B319',
      'ROP1-B320', 'ROP1-B321', 'ROP1-B322', 'ROP1-B327',
      'ROP1-B331', 'ROP1-B332', 'ROP1-B334', 'ROP1-B335',
      'ROP1-B336', 'ROP1-B337', 'ROP1-B338', 'ROP1-B339',
      'ROP1-B345', 'ROP1-B348', 'ROP1-B349', 'ROP1-B350',
      'ROP1-B351', 'ROP1-B352', 'ROP1-B353', 'ROP1-B354',
      'ROP1-B355', 'ROP1-B356', 'ROP1-B357', 'ROP1-B358',
      'ROP1-B362', 'ROP1-B363', 'ROP1-B364', 'ROP1-B365',
      'ROP1-B366', 'ROP1-B367', 'ROP1-B368', 'ROP1-B369',
      'ROP1-B370', 'ROP1-B371', 'ROP1-B372', 'ROP1-B374',
      'ROP1-B375', 'ROP1-B376', 'ROP1-B377', 'ROP1-B378',
      'ROP1-B381', 'ROP1-B382', 'ROP1-B388', 'ROP1-B389',
      'ROP1-B390', 'ROP1-B391', 'ROP1-B393', 'ROP1-B394',
      'ROP1-B395', 'ROP1-B396', 'ROP1-B397', 'ROP1-B398',
      'ROP1-B399', 'ROP1-B400', 'ROP1-B401', 'ROP1-B403',
      'ROP1-B404', 'ROP1-B405', 'ROP1-B406', 'ROP1-B407',
      'ROP1-B408',
    ]),
  }),
  script: Object.freeze({
    domain: 'script',
    defaultChannel: 'state',
    ids: Object.freeze([
      'ROP1-B17', 'ROP1-B167', 'ROP1-B168', 'ROP1-B169',
      'ROP1-B170', 'ROP1-B171', 'ROP1-B172', 'ROP1-B173',
      'ROP1-B174', 'ROP1-B175', 'ROP1-B176', 'ROP1-B177',
      'ROP1-B178', 'ROP1-B180', 'ROP1-B181', 'ROP1-B182',
      'ROP1-B183', 'ROP1-B184', 'ROP1-B185', 'ROP1-B186',
      'ROP1-B187', 'ROP1-B188', 'ROP1-B189', 'ROP1-B190',
      'ROP1-B191', 'ROP1-B192', 'ROP1-B193', 'ROP1-B194',
      'ROP1-B195', 'ROP1-B196', 'ROP1-B197', 'ROP1-B199',
      'ROP1-B200', 'ROP1-B201', 'ROP1-B202', 'ROP1-B203',
      'ROP1-B204', 'ROP1-B205', 'ROP1-B206', 'ROP1-B207',
      'ROP1-B208', 'ROP1-B222', 'ROP1-B223', 'ROP1-B248',
      'ROP1-B269', 'ROP1-B270', 'ROP1-B271', 'ROP1-B272',
      'ROP1-B275', 'ROP1-B276', 'ROP1-B277', 'ROP1-B283',
      'ROP1-B284', 'ROP1-B328', 'ROP1-B333', 'ROP1-B383',
      'ROP1-B384', 'ROP1-B385',
    ]),
  }),
});

/**
 * View an unknown policy source as a string-keyed record, or `null` when
 * the source is not object-like.
 * @param {unknown} value
 * @returns {Record<string, unknown> | null}
 */
function asRecord(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' && typeof value !== 'function') return null;
  return /** @type {Record<string, unknown>} */ (value);
}

/**
 * Resolve the effective Pack-1 PatchPolicy for `source` in host order: a
 * bare PatchPolicy, a `{ policy }` deps bag, the host context's explicit
 * `state.policy.value`, the live session's effective policy, then the
 * process-wide active policy.
 * @param {unknown} source
 * @returns {ReturnType<typeof getActivePatchPolicy>}
 */
export function resolveRop1Policy(source) {
  const record = asRecord(source);
  if (record && typeof record.isEnabled === 'function' && typeof record.patchFired === 'function') {
    return /** @type {ReturnType<typeof getActivePatchPolicy>} */ (source);
  }
  const depsPolicy = record?.policy;
  const depsRecord = asRecord(depsPolicy);
  if (depsRecord && typeof depsRecord.isEnabled === 'function') {
    return /** @type {ReturnType<typeof getActivePatchPolicy>} */ (depsPolicy);
  }
  const state = asRecord(record?.state);
  const explicit = asRecord(state?.policy)?.value;
  if (explicit) {
    return /** @type {ReturnType<typeof getActivePatchPolicy>} */ (explicit);
  }
  const sessionHandle = asRecord(asRecord(state?.session)?.session);
  const effective = sessionHandle?.effectivePatchPolicy;
  const sessionPolicy = typeof effective === 'function' ? effective.call(sessionHandle) : null;
  if (sessionPolicy) {
    return /** @type {ReturnType<typeof getActivePatchPolicy>} */ (sessionPolicy);
  }
  return getActivePatchPolicy();
}

/**
 * True when canonical Pack-1 patch `id` is enabled under the resolved
 * policy. Non-canonical ids are rejected before any policy call.
 * @param {unknown} source
 * @param {unknown} id
 * @returns {boolean}
 */
export function isRop1PatchEnabled(source, id) {
  if (typeof id !== 'string' || !ROP1_B_PATCH_RE.test(id)) return false;
  try {
    return resolveRop1Policy(source)?.isEnabled?.(id) === true;
  } catch {
    /* expected: a detached harness policy may reject an unapproved id */
    return false;
  }
}

/**
 * Emit structured `patchFired` telemetry for an enabled canonical Pack-1
 * patch. Emits only when enabled and never under `'strict-original'`; the
 * `visual` flag selects the state vs visual channel/path bank.
 * @param {unknown} source
 * @param {unknown} id
 * @param {unknown} site
 * @param {unknown} [detail]
 * @param {unknown} [visual]
 * @returns {boolean}
 */
export function fireRop1Patch(source, id, site, detail = null, visual = false) {
  if (typeof id !== 'string' || !ROP1_B_PATCH_RE.test(id)) return false;
  const policy = resolveRop1Policy(source);
  if (!policy || policy.mode === 'strict-original') return false;
  if (policy.isEnabled?.(id) !== true) return false;
  policy.patchFired?.({
    id,
    site: typeof site === 'string' ? site : '',
    detail,
    channels: visual ? ROP1_PATCH_VISUAL_CHANNELS : ROP1_PATCH_STATE_CHANNELS,
    paths: visual ? ROP1_PATCH_VISUAL_PATHS : ROP1_PATCH_STATE_PATHS,
  });
  return true;
}

/**
 * Evaluate every catalog ID of `domain` under the resolved policy.
 * @param {unknown} source
 * @param {unknown} domain
 * @returns {Rop1PatchDomainEvaluation}
 */
export function evaluateRop1PatchDomain(source, domain) {
  const catalog = /** @type {Readonly<Record<string, Rop1PatchCatalogEntry>>} */ (ROP1_PATCH_CATALOG);
  const entry = typeof domain === 'string' ? catalog[domain] : undefined;
  if (!entry) {
    throw new RangeError(`ROP1_PATCH_CATALOG: unknown domain '${String(domain)}'`);
  }
  const policy = resolveRop1Policy(source);
  /** @type {string[]} */
  const enabled = [];
  /** @type {string[]} */
  const disabled = [];
  for (const id of entry.ids) {
    if (isRop1PatchEnabled(source, id)) enabled.push(id);
    else disabled.push(id);
  }
  return Object.freeze({
    domain: entry.domain,
    defaultChannel: entry.defaultChannel,
    mode: policy?.mode ?? 'patched',
    enabled: Object.freeze(enabled),
    disabled: Object.freeze(disabled),
  });
}

/**
 * Bundle the policy seam for `source` as a frozen adapter whose
 * `evaluateDomain` partitions a catalog domain by enabled state.
 * @param {unknown} source
 * @returns {Rop1PatchAdapter}
 */
export function createRop1PatchAdapter(source) {
  return Object.freeze({
    /** @returns {ReturnType<typeof getActivePatchPolicy>} */
    resolvePolicy() {
      return resolveRop1Policy(source);
    },
    /**
     * @param {unknown} id
     * @returns {boolean}
     */
    isEnabled(id) {
      return isRop1PatchEnabled(source, id);
    },
    /**
     * @param {unknown} id
     * @param {unknown} site
     * @param {unknown} [detail]
     * @param {unknown} [visual]
     * @returns {boolean}
     */
    fire(id, site, detail = null, visual = false) {
      return fireRop1Patch(source, id, site, detail, visual);
    },
    /**
     * @param {unknown} domain
     * @returns {Rop1PatchDomainEvaluation}
     */
    evaluateDomain(domain) {
      return evaluateRop1PatchDomain(source, domain);
    },
  });
}
