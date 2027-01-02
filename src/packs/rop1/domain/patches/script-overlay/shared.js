// @ts-check

/** Shared condition-node helpers and patch-policy channels for script overlay. */

export const SCRIPT_STATE_CHANNELS = Object.freeze(['state']);
export const SCRIPT_STATE_PATHS = Object.freeze(['state']);
export const SCRIPT_VISUAL_CHANNELS = Object.freeze(['visual']);
export const SCRIPT_VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);
export const SCRIPT_STATE_VISUAL_CHANNELS = Object.freeze(['state', 'visual']);
export const SCRIPT_STATE_VISUAL_PATHS = Object.freeze(['state', 'visual.framebuffer', 'visual.draws']);

/**
 * Approved pack-1 condition-table corrections (round 21, ROP1-B167..B178).
 * The shipped VFS chunks in public/assets/maps.json are byte-equal to the APK
 * and are never edited; the parsed AST is normalized here for pack 1 only,
 * the same way loadFunctionChunk patches function chunks. Every patch first
 * checks that the whole chunk is byte-identical to the shipped asset it was
 * derived from (PACK1_CONDITION_HEX), then checks the exact shipped branch
 * table (condition codes, operands and function ids in file order) so a
 * different asset is left untouched.
 */
/**
 * @typedef {object} ScriptConditionNode
 * @property {string} kind
 * @property {number} code
 * @property {Uint8Array} operands
 * @property {boolean} [ifAbsent]
 */

/**
 * @typedef {object} Pack1ConditionPatch
 * @property {number} mapId
 * @property {number} chunkId
 * @property {string} approvedId
 * @property {(nodes: any[]) => void} apply
 */

/**
 * @param {number} code
 * @param {Iterable<number>} operands
 * @returns {ScriptConditionNode}
 */
export function conditionNode(code, operands) {
  return { kind: 'cond', code, operands: Uint8Array.from(operands) };
}

/**
 * @param {any[]} branch
 * @returns {string}
 */
export function conditionSignature(branch) {
  return branch.map((node) => {
    if (node.kind === 'func') return `f${node.id}`;
    if (node.kind === 'cond') return `c${node.code}[${Array.from(node.operands).join(',')}]`;
    return '?';
  }).join(' ');
}

/**
 * @param {{ kind?: string, branches: any[][] }} node
 * @param {string[]} signatures
 * @returns {boolean}
 */
export function branchTableMatches(node, signatures) {
  return node?.kind === 'branch' && node.branches.length === signatures.length
    && node.branches.every((branch, index) => conditionSignature(branch) === signatures[index]);
}

/**
 * @param {Iterable<number>} bytes
 * @returns {string}
 */
export function bytesToHex(bytes) {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/**
 * Wrap a bare shipped function stream (the only node) as the B202 two-arm
 * table: COND 6(1) -> wrongFn first, then the shipped stream. Used by the
 * Approved ROP1-B222/B223 corrections below; the guard is the caller's.
 */
/**
 * @param {any[]} nodes
 * @param {number} wrongFn
 * @returns {boolean}
 */
export function wrapBareStreamWithItemGuard(nodes, wrongFn) {
  if (nodes.length !== 1 || nodes[0]?.kind !== 'func') return false;
  const target = nodes[0];
  nodes.length = 0;
  nodes.push({
    kind: 'branch',
    offset: 0,
    byteOffset: 0,
    count: 2,
    branchCount: 2,
    branches: [
      [conditionNode(6, [1]), { kind: 'func', id: wrongFn }],
      [{ kind: 'func', id: target.id, offset: target.offset, byteOffset: target.byteOffset }],
    ],
  });
  return true;
}

/** Insert COND 6(1) -> wrongFn as the first alternative of a shipped table. */
/**
 * @param {any} table
 * @param {number} wrongFn
 * @returns {boolean}
 */
export function prependItemGuard(table, wrongFn) {
  if (table?.kind !== 'branch') return false;
  table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: wrongFn }]);
  return true;
}
