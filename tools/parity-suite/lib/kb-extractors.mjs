// Method 01 (static structural diff) extractors: KB JSON loaders, real-JS
// opcode spec normalizers, and KB-vs-JS comparators. Black-box rule: product
// behavior is read only through imported JS module exports; the only files
// read as data are reference KB JSON, staged public/ assets, and gameui blobs.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createFinding } from './report-schema.mjs';

export const STATIC_DIFF_METHOD = 'static-diff';

const PACKS = [1, 2, 3, 4, 5, 6];
const MAX_DETAILED_MISSING_ASSETS = 50;
const MAX_TRIAGE_CLUSTERS = 15;
const MAX_NAMING_EXAMPLES = 50;
const LIB_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(LIB_DIR, '..', '..', '..');

const JS_OPCODE_MODULES = Object.freeze({
  1: 'src/platform/classic/script.js',
  2: 'src/packs/rop2/domain/opcode.js',
  3: 'src/packs/rop3/domain/opcode.js',
  4: 'src/packs/rop4/domain/opcode.js',
  5: 'src/packs/rop5/core/opcodes.js',
  6: 'src/packs/rop6/core/opcodes.js',
});

const JS_FORMS_MODULES = Object.freeze({
  5: 'src/packs/rop5/ui/forms.js',
  6: 'src/packs/rop6/ui/forms.js',
});

const CLASSIC_KEYS = Object.freeze({
  1: Object.freeze({ max: 'FUNCTION_OPCODE_MAX', cmax: 'CONDITION_CODE_MAX', fw: 'FUNCTION_WIDTHS', cw: 'CONDITION_WIDTHS', geometry: 'ROP1_GEOMETRY' }),
  2: Object.freeze({ max: 'FUNCTION_OPCODE_MAX_ROP2', cmax: 'CONDITION_CODE_MAX_ROP2', fw: 'FUNCTION_WIDTHS_ROP2', cw: 'CONDITION_WIDTHS_ROP2', geometry: 'ROP2_GEOMETRY' }),
  3: Object.freeze({ max: 'FUNCTION_OPCODE_MAX_ROP3', cmax: 'CONDITION_CODE_MAX_ROP3', fw: 'FUNCTION_WIDTHS_ROP3', cw: 'CONDITION_WIDTHS_ROP3', geometry: 'ROP3_GEOMETRY', dead: 'DEAD_FUNCTION_OPS_ROP3' }),
  4: Object.freeze({ max: 'FUNCTION_OPCODE_MAX_ROP4', cmax: 'CONDITION_CODE_MAX_ROP4', fw: 'FUNCTION_WIDTHS_ROP4', cw: 'CONDITION_WIDTHS_ROP4', geometry: 'ROP4_GEOMETRY' }),
});

const DEFAULT_RECORD_FIELDS = Object.freeze(['index', 'name', 'bytes', 'sha12', 'loc', 'subpath']);
const DEFAULT_SYMBOL_FIELDS = Object.freeze(['va', 'size', 'name', 'mode', 'src', 'kind']);
const MYST_STRUCT_FIELDS = Object.freeze(['via', 'cs', 'fwd', 'argc', 'cnt']);
const MYST_NAMING_FIELDS = Object.freeze(['n', 'calls']);
const CORPUS_FIELDS = Object.freeze(['cmds', 'blocks', 'chunks', 'distinctOps', 'totalBytes', 'version', 'chunkTag', 'file']);

// Ordered subsystem keywords for the symbol triage queue (first match wins).
const SUBSYSTEMS = Object.freeze([
  Object.freeze(['save-load-option', Object.freeze(['save', 'load', 'option'])]),
  Object.freeze(['switch-flag-event', Object.freeze(['switch', 'flag', 'event'])]),
  Object.freeze(['mini-qte-puzzle', Object.freeze(['mini', 'qte', 'puzzle'])]),
  Object.freeze(['ui-menu-form', Object.freeze(['ui', 'menu', 'form'])]),
  Object.freeze(['net-shop-rank', Object.freeze(['net', 'network', 'shop', 'rank'])]),
  Object.freeze(['audio-sound-bgm', Object.freeze(['audio', 'sound', 'bgm'])]),
  Object.freeze(['script-vm-opcode', Object.freeze(['script', 'vm', 'opcode'])]),
]);

function coercePack(value) {
  if (typeof value === 'number' && Number.isInteger(value) && PACKS.includes(value)) return value;
  if (typeof value === 'string' && /^[1-6]$/.test(value.trim())) return Number(value.trim());
  return null;
}

function assertPack(value) {
  const pack = coercePack(value);
  if (pack === null) {
    throw new RangeError(`invalid pack "${value}"; expected an integer in 1..6`);
  }
  return pack;
}

// Accepts the documented (root, pack) order and the swapped (pack, root?) order.
function splitRootPack(first, second) {
  const firstPack = coercePack(first);
  if (firstPack !== null && typeof second !== 'number') {
    return { pack: firstPack, root: typeof second === 'string' && second !== '' ? second : DEFAULT_ROOT };
  }
  if (typeof first === 'string' && first !== '') {
    return { pack: assertPack(second), root: first };
  }
  return { pack: assertPack(second), root: DEFAULT_ROOT };
}

function readJsonFile(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function kbDirFor(root, pack) {
  return join(root, 'reference', 'kb', `rop${pack}`);
}

function defaultRuntimeRel(pack) {
  return pack === 1 ? 'public/assets' : `public/assets${pack}`;
}

async function importRepoModule(root, relPath) {
  return import(pathToFileURL(join(root, relPath)).href);
}

/**
 * Loads the four KB JSON files for one pack from reference/kb/rop<pack>/.
 * Primary signature: loadPackKb(root, pack). The swapped (pack, root?) order
 * is tolerated for callers that only know the pack-number-first convention.
 * Returns { pack, opcodes, assets, symbols, xrefs } (plus long-name aliases),
 * where each payload is the parsed JSON document for that file.
 */
export function loadPackKb(root, pack) {
  const split = splitRootPack(root, pack);
  const dir = kbDirFor(split.root, split.pack);
  const opcodes = readJsonFile(join(dir, 'opcodes-and-formats.json'));
  const assets = readJsonFile(join(dir, 'assets-index.json'));
  const symbols = readJsonFile(join(dir, 'symbols.json'));
  const xrefs = readJsonFile(join(dir, 'xrefs-summary.json'));
  return {
    pack: split.pack,
    opcodes,
    assets,
    symbols,
    xrefs,
    opcodesAndFormats: opcodes,
    assetsIndex: assets,
    xrefsSummary: xrefs,
  };
}

function classicSpecFromModule(pack, mod) {
  const keys = CLASSIC_KEYS[pack];
  const geometry = keys.geometry ? mod[keys.geometry] : null;
  const pick = (name, geometryField) => {
    if (mod[name] !== undefined) return mod[name];
    return geometry ? geometry[geometryField] : undefined;
  };
  const functionOpcodeMax = pick(keys.max, 'functionOpcodeMax');
  const conditionCodeMax = pick(keys.cmax, 'conditionCodeMax');
  const functionWidths = pick(keys.fw, 'functionWidths');
  const conditionWidths = pick(keys.cw, 'conditionWidths');
  if (functionOpcodeMax === undefined || functionWidths === undefined) {
    throw new Error(
      `opcode module ${JS_OPCODE_MODULES[pack]} for pack ${pack} is missing expected classic exports (${keys.max}, ${keys.fw})`,
    );
  }
  const deadRaw = keys.dead ? mod[keys.dead] : undefined;
  return {
    family: 'classic',
    pack,
    module: JS_OPCODE_MODULES[pack],
    functionOpcodeMax,
    conditionCodeMax: conditionCodeMax ?? null,
    functionWidths: [...normalizeWidths(functionWidths)],
    conditionWidths: [...normalizeWidths(conditionWidths)],
    opcodes: null,
    threadTable: null,
    deadFunctionOps: Array.isArray(deadRaw) ? [...deadRaw] : [],
    corpus: null,
  };
}

function mystSpecFromModule(pack, mod) {
  const opcodesName = pack === 5 ? 'ROP5_OPCODES' : 'ROP6_OPCODES';
  const maxName = pack === 5 ? 'ROP5_MAX_OP' : 'ROP6_MAX_OP';
  const opcodes = mod[opcodesName];
  if (!opcodes || typeof opcodes !== 'object' || mod[maxName] === undefined) {
    throw new Error(
      `opcode module ${JS_OPCODE_MODULES[pack]} for pack ${pack} is missing expected myst exports (${opcodesName}, ${maxName})`,
    );
  }
  return {
    family: 'myst',
    pack,
    module: JS_OPCODE_MODULES[pack],
    functionOpcodeMax: mod[maxName],
    conditionCodeMax: null,
    functionWidths: null,
    conditionWidths: null,
    opcodes,
    threadTable: pack === 6 && mod.ROP6_THREAD_TABLE ? { ...mod.ROP6_THREAD_TABLE } : null,
    deadFunctionOps: [],
    corpus: pack === 6 && mod.ROP6_CORPUS ? { ...mod.ROP6_CORPUS } : null,
  };
}

/**
 * Dynamically imports the REAL opcode module for pack 1..6 and normalizes it
 * to { family, functionOpcodeMax, conditionCodeMax, functionWidths,
 * conditionWidths, opcodes, threadTable, deadFunctionOps, ... }.
 * Myst packs carry the max in functionOpcodeMax and the table in opcodes.
 */
export async function loadPackJsOpcodeSpec(pack, root) {
  const split = splitRootPack(pack, root);
  const mod = await importRepoModule(split.root, JS_OPCODE_MODULES[split.pack]);
  if (split.pack <= 4) return classicSpecFromModule(split.pack, mod);
  return mystSpecFromModule(split.pack, mod);
}

function isPlainObjectValue(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

// Accepts the KB opcodes file directly, a loadPackKb() wrapper, or a bare table.
function unwrapKbOps(kbOps) {
  if (!isPlainObjectValue(kbOps)) return {};
  if (isPlainObjectValue(kbOps.opcodesAndFormats)) return kbOps.opcodesAndFormats;
  const looksLikeFile = kbOps.functionWidths !== undefined
    || kbOps.functionOpcodeMax !== undefined
    || kbOps.maxOpcode !== undefined
    || kbOps.geometry !== undefined;
  if (looksLikeFile) return kbOps;
  if (isPlainObjectValue(kbOps.opcodes)) {
    const inner = kbOps.opcodes;
    const innerLooksLikeFile = inner.functionWidths !== undefined
      || inner.maxOpcode !== undefined
      || inner.opcodes !== undefined;
    if (innerLooksLikeFile) return inner;
  }
  return kbOps;
}

function unwrapKbAssets(kbAssets) {
  if (!isPlainObjectValue(kbAssets)) return {};
  if (Array.isArray(kbAssets.records)) return kbAssets;
  if (isPlainObjectValue(kbAssets.assets) && Array.isArray(kbAssets.assets.records)) return kbAssets.assets;
  if (isPlainObjectValue(kbAssets.assetsIndex) && Array.isArray(kbAssets.assetsIndex.records)) {
    return kbAssets.assetsIndex;
  }
  return kbAssets;
}

function unwrapBinaryDoc(doc) {
  if (!isPlainObjectValue(doc)) return {};
  if (isPlainObjectValue(doc.binaries)) return doc;
  for (const key of ['symbols', 'xrefs', 'xrefsSummary']) {
    if (isPlainObjectValue(doc[key]) && isPlainObjectValue(doc[key].binaries)) return doc[key];
  }
  return doc;
}

// Normalizes array-vs-object width tables to a plain number array by index.
export function normalizeWidths(value) {
  if (Array.isArray(value)) return [...value];
  if (isPlainObjectValue(value)) {
    return Object.keys(value)
      .filter((key) => /^\d+$/.test(key))
      .sort((a, b) => Number(a) - Number(b))
      .map((key) => value[key]);
  }
  return [];
}

function kbClassicField(kb, field) {
  if (kb[field] !== undefined) return kb[field];
  if (isPlainObjectValue(kb.geometry)) return kb.geometry[field];
  return undefined;
}

function kbOpsLocation(pack) {
  return `reference/kb/rop${pack}/opcodes-and-formats.json`;
}

function defectFinding(pack, kind, title, detail, location, extra) {
  return createFinding({
    pack,
    method: STATIC_DIFF_METHOD,
    kind,
    severity: 'defect',
    title,
    detail,
    location,
    extra,
  });
}

function compareWidthArray(pack, acc, options) {
  const { kbArr, jsArr, kind, label, deadOps } = options;
  const checked = Math.max(kbArr.length, jsArr.length);
  let mismatches = 0;
  for (let index = 0; index < checked; index += 1) {
    const kbValue = index < kbArr.length ? kbArr[index] : undefined;
    const jsValue = index < jsArr.length ? jsArr[index] : undefined;
    if (kbValue === jsValue) continue;
    if (deadOps.has(index)) {
      acc.deadWidthDivergences.push({ label, opcode: index, kb: kbValue ?? null, js: jsValue ?? null });
      continue;
    }
    mismatches += 1;
    acc.findings.push(defectFinding(
      pack,
      kind,
      `${label}[${index}] width mismatch: KB ${kbValue ?? 'absent'} vs JS ${jsValue ?? 'absent'}`,
      `Static structural diff for pack ${pack}: ${label} entry ${index} differs between KB and the imported JS opcode spec. Operands are decoded with the JS width at runtime, so a KB/JS divergence means the KB geometry cannot describe the shipped decoder (or vice versa).`,
      `${kbOpsLocation(pack)}#${label}[${index}]`,
      { field: label, opcode: index, kb: kbValue ?? null, js: jsValue ?? null },
    ));
  }
  return { checked, mismatches };
}

function compareClassic(pack, kb, jsSpec) {
  const acc = { findings: [], deadWidthDivergences: [] };
  const kbMax = kbClassicField(kb, 'functionOpcodeMax');
  const kbConditionMax = kbClassicField(kb, 'conditionCodeMax');
  if (typeof kbMax === 'number' && typeof jsSpec.functionOpcodeMax === 'number' && kbMax !== jsSpec.functionOpcodeMax) {
    acc.findings.push(defectFinding(
      pack,
      'opcode-max-mismatch',
      `functionOpcodeMax mismatch: KB ${kbMax} vs JS ${jsSpec.functionOpcodeMax}`,
      `Pack ${pack} KB declares functionOpcodeMax=${kbMax} but the imported JS opcode spec declares ${jsSpec.functionOpcodeMax}.`,
      `${kbOpsLocation(pack)}#functionOpcodeMax`,
      { field: 'functionOpcodeMax', kb: kbMax, js: jsSpec.functionOpcodeMax },
    ));
  }
  if (typeof kbConditionMax === 'number' && typeof jsSpec.conditionCodeMax === 'number' && kbConditionMax !== jsSpec.conditionCodeMax) {
    acc.findings.push(defectFinding(
      pack,
      'condition-mismatch',
      `conditionCodeMax mismatch: KB ${kbConditionMax} vs JS ${jsSpec.conditionCodeMax}`,
      `Pack ${pack} KB declares conditionCodeMax=${kbConditionMax} but the imported JS opcode spec declares ${jsSpec.conditionCodeMax}.`,
      `${kbOpsLocation(pack)}#conditionCodeMax`,
      { field: 'conditionCodeMax', kb: kbConditionMax, js: jsSpec.conditionCodeMax },
    ));
  }
  const kbDead = Array.isArray(kb.deadFunctionOps) ? kb.deadFunctionOps.map(Number) : [];
  const jsDead = Array.isArray(jsSpec.deadFunctionOps) ? jsSpec.deadFunctionOps.map(Number) : [];
  const deadUnion = new Set([...kbDead, ...jsDead]);
  const deadDivergences = [...deadUnion].filter((op) => kbDead.includes(op) !== jsDead.includes(op)).sort((a, b) => a - b);
  const functionResult = compareWidthArray(pack, acc, {
    kbArr: normalizeWidths(kbClassicField(kb, 'functionWidths')),
    jsArr: normalizeWidths(jsSpec.functionWidths),
    kind: 'opcode-width-mismatch',
    label: 'functionWidths',
    deadOps: deadUnion,
  });
  const conditionResult = compareWidthArray(pack, acc, {
    kbArr: normalizeWidths(kbClassicField(kb, 'conditionWidths')),
    jsArr: normalizeWidths(jsSpec.conditionWidths),
    kind: 'condition-mismatch',
    label: 'conditionWidths',
    deadOps: new Set(),
  });
  const metrics = {
    family: 'classic',
    functionOpcodeMax: { kb: kbMax ?? null, js: jsSpec.functionOpcodeMax ?? null },
    conditionCodeMax: { kb: kbConditionMax ?? null, js: jsSpec.conditionCodeMax ?? null },
    functionWidthsChecked: functionResult.checked,
    functionWidthMismatches: functionResult.mismatches,
    conditionWidthsChecked: conditionResult.checked,
    conditionWidthMismatches: conditionResult.mismatches,
    deadFunctionOps: { kb: kbDead, js: jsDead, divergences: deadDivergences },
    deadWidthDivergences: acc.deadWidthDivergences,
  };
  return { findings: acc.findings, metrics };
}

function normalizePark(value) {
  if (value === true || value === 1) return 1;
  if (value === false || value === 0 || value === null || value === undefined) return 0;
  return value ? 1 : 0;
}

function compareMystEntry(pack, opKey, kbEntry, jsEntry, acc) {
  const op = Number(opKey);
  if (!isPlainObjectValue(kbEntry)) {
    acc.missing.push(op);
    acc.findings.push(defectFinding(
      pack,
      'opcode-missing',
      `Opcode ${op} present in JS table but absent in KB`,
      `Pack ${pack} JS opcode table defines opcode ${op} (${jsEntry?.n ?? 'unnamed'}) but the KB opcode table has no entry ${opKey}.`,
      `${kbOpsLocation(pack)}#opcodes.${opKey}`,
      { opcode: op, presentIn: 'js', absentIn: 'kb' },
    ));
    return;
  }
  if (!isPlainObjectValue(jsEntry)) {
    acc.missing.push(op);
    acc.findings.push(defectFinding(
      pack,
      'opcode-missing',
      `Opcode ${op} present in KB but absent in JS table`,
      `Pack ${pack} KB opcode table defines opcode ${op} (${kbEntry.n ?? 'unnamed'}) but the imported JS opcode spec has no entry ${opKey}.`,
      `${kbOpsLocation(pack)}#opcodes.${opKey}`,
      { opcode: op, presentIn: 'kb', absentIn: 'js' },
    ));
    return;
  }
  for (const field of MYST_STRUCT_FIELDS) {
    if (!(field in kbEntry) || !(field in jsEntry)) continue;
    if (kbEntry[field] === jsEntry[field]) continue;
    acc.specMismatches += 1;
    acc.findings.push(defectFinding(
      pack,
      'opcode-width-mismatch',
      `Opcode ${op} ${field} mismatch: KB ${JSON.stringify(kbEntry[field])} vs JS ${JSON.stringify(jsEntry[field])}`,
      `Pack ${pack} opcode ${op} (${kbEntry.n ?? jsEntry.n ?? 'unnamed'}) field ${field} differs between KB and the imported JS opcode spec.`,
      `${kbOpsLocation(pack)}#opcodes.${opKey}.${field}`,
      { opcode: op, field, kb: kbEntry[field] ?? null, js: jsEntry[field] ?? null },
    ));
  }
  if ('park' in kbEntry || 'park' in jsEntry) {
    const kbPark = normalizePark(kbEntry.park);
    const jsPark = normalizePark(jsEntry.park);
    if (kbPark !== jsPark) {
      acc.specMismatches += 1;
      acc.findings.push(defectFinding(
        pack,
        'opcode-width-mismatch',
        `Opcode ${op} park mismatch: KB ${kbPark} vs JS ${jsPark}`,
        `Pack ${pack} opcode ${op} park flag (thread-park predicate) differs between KB and the imported JS opcode spec after boolean/number normalization.`,
        `${kbOpsLocation(pack)}#opcodes.${opKey}.park`,
        { opcode: op, field: 'park', kb: kbPark, js: jsPark },
      ));
    }
  }
  for (const field of MYST_NAMING_FIELDS) {
    if (!(field in kbEntry) || !(field in jsEntry)) continue;
    if (JSON.stringify(kbEntry[field]) === JSON.stringify(jsEntry[field])) continue;
    acc.namingDivergenceCount += 1;
    if (acc.namingDivergences.length < MAX_NAMING_EXAMPLES) {
      acc.namingDivergences.push({ opcode: op, field, kb: kbEntry[field] ?? null, js: jsEntry[field] ?? null });
    }
  }
}

function compareMystCorpus(pack, kb, jsSpec, acc) {
  const kbCorpus = isPlainObjectValue(kb.corpus) ? kb.corpus : null;
  const jsCorpus = isPlainObjectValue(jsSpec.corpus) ? jsSpec.corpus : null;
  const divergences = [];
  if (kbCorpus && jsCorpus) {
    for (const field of CORPUS_FIELDS) {
      if (!(field in kbCorpus) || !(field in jsCorpus)) continue;
      if (kbCorpus[field] === jsCorpus[field]) continue;
      divergences.push({ field, kb: kbCorpus[field] ?? null, js: jsCorpus[field] ?? null });
    }
  }
  if (divergences.length > 0) {
    acc.findings.push(createFinding({
      pack,
      method: STATIC_DIFF_METHOD,
      kind: 'corpus-mismatch',
      severity: 'warning',
      title: `Corpus coverage mismatch (${divergences.map((d) => d.field).join(', ')})`,
      detail: `Pack ${pack} KB corpus stats diverge from the imported JS corpus record. This is a coverage-statistic drift, not a decoder-spec defect.`,
      location: `${kbOpsLocation(pack)}#corpus`,
      extra: { divergences },
    }));
  }
  return { kb: kbCorpus, js: jsCorpus, divergences };
}

function compareMyst(pack, kb, jsSpec) {
  const acc = {
    findings: [],
    missing: [],
    specMismatches: 0,
    namingDivergences: [],
    namingDivergenceCount: 0,
  };
  const kbTable = isPlainObjectValue(kb.opcodes) ? kb.opcodes : {};
  const jsTable = isPlainObjectValue(jsSpec.opcodes) ? jsSpec.opcodes : {};
  if (typeof kb.maxOpcode === 'number' && typeof jsSpec.functionOpcodeMax === 'number' && kb.maxOpcode !== jsSpec.functionOpcodeMax) {
    acc.findings.push(defectFinding(
      pack,
      'opcode-max-mismatch',
      `maxOpcode mismatch: KB ${kb.maxOpcode} vs JS ${jsSpec.functionOpcodeMax}`,
      `Pack ${pack} KB declares maxOpcode=${kb.maxOpcode} but the imported JS opcode spec declares ${jsSpec.functionOpcodeMax}.`,
      `${kbOpsLocation(pack)}#maxOpcode`,
      { field: 'maxOpcode', kb: kb.maxOpcode, js: jsSpec.functionOpcodeMax },
    ));
  }
  const jsOpcodeCount = Object.keys(jsTable).length;
  if (typeof kb.opcodeCount === 'number' && kb.opcodeCount !== jsOpcodeCount) {
    acc.findings.push(defectFinding(
      pack,
      'opcode-max-mismatch',
      `opcodeCount mismatch: KB ${kb.opcodeCount} vs JS ${jsOpcodeCount}`,
      `Pack ${pack} KB declares opcodeCount=${kb.opcodeCount} but the imported JS opcode table has ${jsOpcodeCount} entries.`,
      `${kbOpsLocation(pack)}#opcodeCount`,
      { field: 'opcodeCount', kb: kb.opcodeCount, js: jsOpcodeCount },
    ));
  }
  const opKeys = [...new Set([...Object.keys(kbTable), ...Object.keys(jsTable)])]
    .sort((a, b) => Number(a) - Number(b));
  for (const opKey of opKeys) {
    compareMystEntry(pack, opKey, kbTable[opKey], jsTable[opKey], acc);
  }
  const corpus = compareMystCorpus(pack, kb, jsSpec, acc);
  const metrics = {
    family: 'myst',
    maxOpcode: { kb: kb.maxOpcode ?? null, js: jsSpec.functionOpcodeMax ?? null },
    opcodeCount: { kb: kb.opcodeCount ?? null, js: jsOpcodeCount },
    opcodesChecked: opKeys.length,
    missingOpcodes: acc.missing,
    specMismatches: acc.specMismatches,
    namingDivergences: acc.namingDivergences,
    namingDivergenceCount: acc.namingDivergenceCount,
    corpus,
    threadTable: jsSpec.threadTable
      ? { base: jsSpec.threadTable.base ?? null, lo: jsSpec.threadTable.lo ?? null, hi: jsSpec.threadTable.hi ?? null }
      : null,
  };
  return { findings: acc.findings, metrics };
}

/**
 * Compares KB opcode geometry against the normalized JS spec for one pack.
 * Classic (1-4): functionOpcodeMax, conditionCodeMax, every functionWidths
 * and conditionWidths entry (dead ops for pack 3 never raise defects).
 * Myst (5-6): every KB opcode against the JS table on structural spec fields
 * (via/cs/fwd/argc/cnt/park); pure name/calls label drift is reported in
 * metrics.namingDivergences only, since labels are not decoder geometry.
 * Returns { findings, metrics }.
 */
export function compareOpcodeSpecs(pack, kbOps, jsSpec) {
  const resolvedPack = assertPack(pack);
  const kb = unwrapKbOps(kbOps);
  const spec = isPlainObjectValue(jsSpec) ? jsSpec : {};
  const family = spec.family || (kb.maxOpcode !== undefined || isPlainObjectValue(kb.opcodes) && kb.opcodes?.['0']?.n !== undefined ? 'myst' : 'classic');
  if (family === 'myst') return compareMyst(resolvedPack, kb, spec);
  return compareClassic(resolvedPack, kb, spec);
}

function recordFieldIndex(fields, name, fallback) {
  const index = fields.indexOf(name);
  return index >= 0 ? index : fallback;
}

function recordValue(record, fields, name, fallbackIndex) {
  if (Array.isArray(record)) return record[recordFieldIndex(fields, name, fallbackIndex)];
  if (isPlainObjectValue(record)) return record[name];
  return undefined;
}

function statOrNull(filePath) {
  try {
    return statSync(filePath);
  } catch {
    /* expected: missing staged files are reported as findings by callers, not thrown */
    return null;
  }
}

function walkDiskFiles(rootAbs) {
  const result = { files: 0, bytes: 0, errors: 0 };
  if (!statOrNull(rootAbs)) return result;
  const stack = [rootAbs];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      /* expected: unreadable staged directories inflate the error count in metrics */
      result.errors += 1;
      continue;
    }
    for (const entry of entries) {
      const entryPath = join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(entryPath);
        continue;
      }
      const stat = statOrNull(entryPath);
      if (stat && stat.isFile()) {
        result.files += 1;
        result.bytes += stat.size;
      }
    }
  }
  return result;
}

function collectMissingRecords(pack, kb, runtimeAbs, referenceAbs) {
  const fields = Array.isArray(kb.recordFields) && kb.recordFields.length > 0
    ? kb.recordFields
    : [...DEFAULT_RECORD_FIELDS];
  const records = Array.isArray(kb.records) ? kb.records : [];
  const seen = new Set();
  const missing = [];
  const byLoc = { p: 0, r: 0, other: 0 };
  const uniqueByLoc = { p: 0, r: 0, other: 0 };
  for (const record of records) {
    const locRaw = recordValue(record, fields, 'loc', 4);
    const loc = locRaw === 'p' || locRaw === 'r' ? locRaw : 'other';
    byLoc[loc] += 1;
    const subpath = recordValue(record, fields, 'subpath', 5);
    if (typeof subpath !== 'string' || subpath === '') continue;
    const dedupeKey = `${loc}\0${subpath}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    uniqueByLoc[loc] += 1;
    const baseAbs = loc === 'p' ? runtimeAbs : referenceAbs;
    if (existsSync(join(baseAbs, subpath))) continue;
    missing.push({
      loc,
      subpath,
      name: recordValue(record, fields, 'name', 1) ?? null,
      index: recordValue(record, fields, 'index', 0) ?? null,
      base: loc === 'p' ? 'runtime' : 'reference',
    });
  }
  void pack;
  return { fields, recordsTotal: records.length, byLoc, uniqueByLoc, missing };
}

/**
 * Verifies the staged runtime root for a pack against the KB assets index:
 * every unique loc='p' record must exist under the runtime root (and every
 * loc='r' record under the reference root from locLegend). Missing files are
 * 'missing-runtime-asset' defects, capped at 50 detailed findings with the
 * exact total in metrics. KB counts/runtimeBytes drift vs disk is a warning.
 * Returns { findings, metrics }.
 */
function pickFirstRel(candidates) {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate !== '') return candidate;
  }
  return null;
}

function resolveAssetPaths(root, pack, kbAssets) {
  let baseRoot = root;
  let resolvedPack = pack;
  if (coercePack(baseRoot) !== null && typeof resolvedPack === 'string' && coercePack(resolvedPack) === null) {
    const swapped = resolvedPack;
    resolvedPack = baseRoot;
    baseRoot = swapped;
  }
  const packNumber = assertPack(resolvedPack);
  const rootAbs = resolve(typeof baseRoot === 'string' && baseRoot !== '' ? baseRoot : DEFAULT_ROOT);
  const kb = unwrapKbAssets(kbAssets);
  const legend = isPlainObjectValue(kb.locLegend) ? kb.locLegend : {};
  const runtimeRel = pickFirstRel([kb.runtimeRoot, legend.p]) || defaultRuntimeRel(packNumber);
  const referenceRel = pickFirstRel([legend.r, kb.referenceRoot]) || `reference/assets/rop${packNumber}`;
  return {
    packNumber,
    kb,
    runtimeRel,
    referenceRel,
    runtimeAbs: resolve(rootAbs, runtimeRel),
    referenceAbs: resolve(rootAbs, referenceRel),
  };
}

function missingAssetFindings(packNumber, missing, runtimeRel, referenceRel) {
  return missing.slice(0, MAX_DETAILED_MISSING_ASSETS).map((entry) => {
    const isRuntime = entry.loc === 'p';
    const baseRel = isRuntime ? runtimeRel : referenceRel;
    return defectFinding(
      packNumber,
      'missing-runtime-asset',
      isRuntime ? `Missing runtime asset: ${entry.subpath}` : `Missing reference asset: ${entry.subpath}`,
      `Pack ${packNumber} KB record ${entry.index ?? '?'} (${entry.name ?? 'unnamed'}) loc=${entry.loc} subpath=${entry.subpath} was not found under ${baseRel}. Detailed findings are capped at ${MAX_DETAILED_MISSING_ASSETS}; see metrics.missingTotal for the exact count.`,
      `${baseRel}/${entry.subpath}`,
      { loc: entry.loc, subpath: entry.subpath, name: entry.name, index: entry.index },
    );
  });
}

function assetCountFinding(packNumber, runtimeRel, kbRuntimeFiles, kbRuntimeBytes, disk) {
  const filesMismatch = kbRuntimeFiles !== null && kbRuntimeFiles !== disk.files;
  const bytesMismatch = kbRuntimeBytes !== null && kbRuntimeBytes !== disk.bytes;
  if (!filesMismatch && !bytesMismatch) return null;
  return createFinding({
    pack: packNumber,
    method: STATIC_DIFF_METHOD,
    kind: 'asset-count-mismatch',
    severity: 'warning',
    title: `Runtime asset count drift: KB files=${kbRuntimeFiles} bytes=${kbRuntimeBytes} vs disk files=${disk.files} bytes=${disk.bytes}`,
    detail: `Pack ${packNumber} staged file totals diverge from KB counts. Extra staged files (or pruned ones) change totals without any KB record going missing; this is reported as drift, while missing KB records above remain defects.`,
    location: runtimeRel,
    extra: { kbRuntimeFiles, kbRuntimeBytes, diskFiles: disk.files, diskBytes: disk.bytes },
  });
}

export function checkAssetCompleteness(root, pack, kbAssets) {
  const paths = resolveAssetPaths(root, pack, kbAssets);
  const { packNumber, kb, runtimeRel, referenceRel, runtimeAbs, referenceAbs } = paths;
  const runtimeStat = statOrNull(runtimeAbs);
  const runtimeRootExists = Boolean(runtimeStat && runtimeStat.isDirectory());
  const collected = collectMissingRecords(packNumber, kb, runtimeAbs, referenceAbs);
  const findings = missingAssetFindings(packNumber, collected.missing, runtimeRel, referenceRel);
  const disk = runtimeRootExists ? walkDiskFiles(runtimeAbs) : { files: 0, bytes: 0, errors: 0 };
  const counts = isPlainObjectValue(kb.counts) ? kb.counts : {};
  const kbRuntimeFiles = typeof counts.runtimeFiles === 'number' ? counts.runtimeFiles : null;
  const kbRuntimeBytes = typeof counts.runtimeBytes === 'number' ? counts.runtimeBytes : null;
  if (runtimeRootExists) {
    const warning = assetCountFinding(packNumber, runtimeRel, kbRuntimeFiles, kbRuntimeBytes, disk);
    if (warning) findings.push(warning);
  }
  const missingByLoc = { p: 0, r: 0, other: 0 };
  for (const entry of collected.missing) missingByLoc[entry.loc] += 1;
  const metrics = {
    runtimeRoot: runtimeRel,
    runtimeRootExists,
    referenceRoot: referenceRel,
    recordsTotal: collected.recordsTotal,
    recordsByLoc: collected.byLoc,
    uniqueSubpathsByLoc: collected.uniqueByLoc,
    recordFields: collected.fields,
    missingTotal: collected.missing.length,
    missingByLoc,
    detailedFindingsCap: MAX_DETAILED_MISSING_ASSETS,
    kbRuntimeFiles,
    kbRuntimeBytes,
    diskFiles: disk.files,
    diskBytes: disk.bytes,
    diskWalkErrors: disk.errors,
    countMatch: kbRuntimeFiles !== null ? kbRuntimeFiles === disk.files : null,
    bytesMatch: kbRuntimeBytes !== null ? kbRuntimeBytes === disk.bytes : null,
  };
  return { findings, metrics };
}

function tokenizeSymbolName(name) {
  if (typeof name !== 'string' || name === '') return [];
  const detached = name
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\d+/g, ' ')
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2');
  return detached.toLowerCase().split(/\s+/).filter(Boolean);
}

function tokenMatchesKeyword(token, keywords) {
  for (const keyword of keywords) {
    if (token === keyword) return true;
    if (keyword.length >= 3 && token.startsWith(keyword)) return true;
    if (keyword.length >= 4 && token.includes(keyword)) return true;
  }
  return false;
}

function subsystemForName(name) {
  const tokens = tokenizeSymbolName(name);
  if (tokens.length === 0) return null;
  for (const [subsystem, keywords] of SUBSYSTEMS) {
    if (tokens.some((token) => tokenMatchesKeyword(token, keywords))) return subsystem;
  }
  return null;
}

function xrefTotalsForBinary(binarySymbols, binaryXrefs) {
  const inXrefs = new Array(binarySymbols.length).fill(0);
  const outXrefs = new Array(binarySymbols.length).fill(0);
  let edgesInRange = 0;
  let edgesOutOfRange = 0;
  const graph = binaryXrefs && Array.isArray(binaryXrefs.callGraph) ? binaryXrefs.callGraph : [];
  for (const edge of graph) {
    if (!Array.isArray(edge) || edge.length < 3) continue;
    const caller = edge[0];
    const callee = edge[1];
    const count = typeof edge[2] === 'number' ? edge[2] : 1;
    const callerOk = Number.isInteger(caller) && caller >= 0 && caller < binarySymbols.length;
    const calleeOk = Number.isInteger(callee) && callee >= 0 && callee < binarySymbols.length;
    if (!callerOk || !calleeOk) {
      edgesOutOfRange += 1;
      continue;
    }
    edgesInRange += 1;
    outXrefs[caller] += count;
    inXrefs[callee] += count;
  }
  return { inXrefs, outXrefs, edgesInRange, edgesOutOfRange };
}

function emptyCluster(subsystem, binary) {
  return {
    subsystem,
    binary,
    symbols: 0,
    xrefs: 0,
    inXrefs: 0,
    outXrefs: 0,
    candidates: [],
  };
}

function clusterView(cluster) {
  const topSymbols = [...cluster.candidates]
    .sort((a, b) => b.xrefs - a.xrefs || String(a.name).localeCompare(String(b.name)))
    .slice(0, 5)
    .map((entry) => ({ name: entry.name, va: entry.va ?? null, xrefs: entry.xrefs }));
  return {
    subsystem: cluster.subsystem,
    binary: cluster.binary,
    symbols: cluster.symbols,
    xrefs: cluster.xrefs,
    inXrefs: cluster.inXrefs,
    outXrefs: cluster.outXrefs,
    topSymbols,
  };
}

/**
 * Groups KB symbols by subsystem keyword (first match in task order:
 * save/load/option, switch/flag/event, mini/qte/puzzle, ui/menu/form,
 * net/shop/rank, audio/sound/bgm, script/vm/opcode) and joins per-symbol
 * in/out xref totals from xrefs-summary callGraph edges. Clusters are keyed
 * by (subsystem, binary) and ranked by xref weight. The result is an audit
 * priority queue only: every finding carries severity 'triage' and is NOT a
 * confirmed defect. Returns { findings, triage, metrics }.
 */
export function buildSymbolTriageQueue(pack, kbSymbols, kbXrefs) {
  const packNumber = assertPack(pack);
  const symbolsDoc = unwrapBinaryDoc(kbSymbols);
  const xrefsDoc = unwrapBinaryDoc(kbXrefs);
  const fields = Array.isArray(symbolsDoc.fields) && symbolsDoc.fields.length > 0
    ? symbolsDoc.fields
    : [...DEFAULT_SYMBOL_FIELDS];
  const nameIndex = recordFieldIndex(fields, 'name', 2);
  const vaIndex = recordFieldIndex(fields, 'va', 0);
  const symbolBinaries = isPlainObjectValue(symbolsDoc.binaries) ? symbolsDoc.binaries : {};
  const xrefBinaries = isPlainObjectValue(xrefsDoc.binaries) ? xrefsDoc.binaries : {};
  const clusters = new Map();
  const subsystems = {};
  let totalSymbols = 0;
  let matchedSymbols = 0;
  let xrefEdges = 0;
  let xrefEdgesOutOfRange = 0;
  for (const [binaryName, binaryDoc] of Object.entries(symbolBinaries)) {
    const symbolList = binaryDoc && Array.isArray(binaryDoc.symbols) ? binaryDoc.symbols : [];
    const totals = xrefTotalsForBinary(symbolList, xrefBinaries[binaryName]);
    xrefEdges += totals.edgesInRange;
    xrefEdgesOutOfRange += totals.edgesOutOfRange;
    for (let index = 0; index < symbolList.length; index += 1) {
      totalSymbols += 1;
      const symbol = symbolList[index];
      const name = Array.isArray(symbol) ? symbol[nameIndex] : symbol?.name;
      const subsystem = subsystemForName(name);
      if (!subsystem) continue;
      matchedSymbols += 1;
      const key = `${subsystem}\0${binaryName}`;
      if (!clusters.has(key)) clusters.set(key, emptyCluster(subsystem, binaryName));
      const cluster = clusters.get(key);
      const inCount = totals.inXrefs[index];
      const outCount = totals.outXrefs[index];
      cluster.symbols += 1;
      cluster.inXrefs += inCount;
      cluster.outXrefs += outCount;
      cluster.xrefs += inCount + outCount;
      cluster.candidates.push({ name: name ?? null, va: Array.isArray(symbol) ? symbol[vaIndex] ?? null : null, xrefs: inCount + outCount });
      if (!subsystems[subsystem]) subsystems[subsystem] = { symbols: 0, xrefs: 0 };
      subsystems[subsystem].symbols += 1;
      subsystems[subsystem].xrefs += inCount + outCount;
    }
  }
  const ranked = [...clusters.values()]
    .map(clusterView)
    .sort((a, b) => b.xrefs - a.xrefs || b.symbols - a.symbols || a.subsystem.localeCompare(b.subsystem) || a.binary.localeCompare(b.binary));
  const triage = ranked.slice(0, MAX_TRIAGE_CLUSTERS);
  const findings = triage.map((cluster) => createFinding({
    pack: packNumber,
    method: STATIC_DIFF_METHOD,
    kind: 'symbol-triage-cluster',
    severity: 'triage',
    title: `Audit priority cluster ${cluster.subsystem}/${cluster.binary}: ${cluster.symbols} symbols, ${cluster.xrefs} xrefs`,
    detail: `Triage queue entry only — an audit priority hint derived from KB symbol names and xref weights, NOT a confirmed defect. Top symbols: ${cluster.topSymbols.map((s) => `${s.name} (${s.xrefs})`).join(', ') || '(none)'}.`,
    location: `reference/kb/rop${packNumber}/symbols.json:${cluster.binary}`,
    extra: { subsystem: cluster.subsystem, binary: cluster.binary, symbols: cluster.symbols, xrefs: cluster.xrefs },
  }));
  const metrics = {
    label: 'audit priority queue — NOT confirmed defects',
    clusters: triage,
    clusterCount: ranked.length,
    subsystems,
    totalSymbols,
    matchedSymbols,
    unmatchedSymbols: totalSymbols - matchedSymbols,
    xrefEdges,
    xrefEdgesOutOfRange,
  };
  return { findings, triage, metrics };
}

function sortGameUiBlobNames(names) {
  return names
    .filter((name) => /^1_\d+\.bin$/.test(name))
    .sort((a, b) => Number(a.slice(2).replace(/\.bin$/, '')) - Number(b.slice(2).replace(/\.bin$/, '')));
}

/**
 * Enumerates gameui form IDs for packs 5-6 from the staged
 * public/assets<pack>/blobs/gameui.png/ directory using the REAL imported
 * forms parser for the pack. On any layout/parse mismatch the binary format
 * is reported as an explicit caveat in metrics instead of raising.
 */
export async function enumerateGameUiForms(root, pack) {
  const packNumber = coercePack(pack);
  if (packNumber !== 5 && packNumber !== 6) {
    return { available: false, caveat: `pack ${pack} has no gameui forms enumeration (myst packs 5-6 only)` };
  }
  const rootAbs = resolve(typeof root === 'string' && root !== '' ? root : DEFAULT_ROOT);
  const sourceRel = `public/assets${packNumber}/blobs/gameui.png`;
  const dirAbs = join(rootAbs, 'public', `assets${packNumber}`, 'blobs', 'gameui.png');
  if (!existsSync(dirAbs)) {
    return { available: false, source: sourceRel, caveat: `staged gameui directory missing: ${sourceRel}` };
  }
  let stagedFiles = [];
  try {
    const mod = await importRepoModule(rootAbs, JS_FORMS_MODULES[packNumber]);
    const parse = packNumber === 5 ? mod.parseRoP5Forms : mod.parseRoP6Forms;
    if (typeof parse !== 'function') {
      throw new Error(`forms module ${JS_FORMS_MODULES[packNumber]} lacks the expected parser export`);
    }
    stagedFiles = readdirSync(dirAbs);
    const blobNames = sortGameUiBlobNames(stagedFiles);
    if (!stagedFiles.includes('0.bin') || blobNames.length === 0) {
      throw new Error('unexpected gameui layout: expected 0.bin info plus 1_<n>.bin form blobs');
    }
    const infoBytes = new Uint8Array(readFileSync(join(dirAbs, '0.bin')));
    const blobs = blobNames.map((name) => new Uint8Array(readFileSync(join(dirAbs, name))));
    const parsed = parse(infoBytes, blobs);
    const forms = (parsed.forms || []).map((form) => ({
      formIndex: form.formIndex ?? null,
      formId: form.formId ?? null,
    }));
    return {
      available: true,
      source: sourceRel,
      parserModule: JS_FORMS_MODULES[packNumber],
      count: parsed.count ?? forms.length,
      forms,
      formIds: forms.map((form) => form.formId),
    };
  } catch (err) {
    /* expected: staged gameui blobs may use a different binary layout; report the caveat in metrics rather than failing the structural diff */
    return {
      available: false,
      source: sourceRel,
      parserModule: JS_FORMS_MODULES[packNumber],
      stagedFiles: stagedFiles.length,
      caveat: `gameui enumeration unavailable: ${err?.message ?? String(err)} — binary format differs from imported parser expectations; only the staged file count (${stagedFiles.length}) is summarized`,
    };
  }
}




