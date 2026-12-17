// Source compilation only: importing this module never imports or runs a pack
// host. A saved single-module string is the synthetic/pre-cutover fixture
// shape; the modular Pack-1 host is admitted as an array of `{ path, source }`
// records, each compiled in its own original lexical realm.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parse } from 'acorn';
import { analyze } from 'eslint-scope';

const sha = text => createHash('sha256').update(text).digest('hex');
const astOf = text => parse(text, { ecmaVersion: 'latest', sourceType: 'module', ranges: true, locations: true });
const GLOBALS = new Set(['Object', 'Array', 'Number', 'String', 'Boolean', 'Math', 'Date', 'Promise', 'Map', 'Set', 'WeakMap',
  'WeakSet', 'Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'RegExp', 'Symbol', 'Reflect', 'Intl', 'BigInt',
  'Uint8Array', 'Uint8ClampedArray', 'Uint16Array', 'Uint32Array', 'Int8Array', 'Int16Array', 'Int32Array', 'Float32Array',
  'Float64Array', 'ArrayBuffer', 'DataView', 'JSON', 'undefined', 'Infinity', 'NaN', 'globalThis', 'parseInt', 'parseFloat',
  'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'URL', 'URLSearchParams', 'AbortController',
  'setTimeout', 'clearTimeout', 'queueMicrotask', 'structuredClone']);

// Single-module fixture roots. Modular Pack-1 callers pass each host lane's
// own roots because the former app declarations are split across
// `src/packs/rop1/index.js` and `src/packs/rop1/host/*.js`.
export const NORMAL_APP_ROOTS = Object.freeze(['boot', 'buildTitleMenu', 'drawTitle', 'frameLoop', 'createPaintOwner', 'currentProfile',
  'applyOptionsLive', 'titleFreshFlow', 'enterGame', 'syncTitleLayer', 'refreshTitleMount', 'syncChrome', 'syncPanels',
  'renderGame', 'commitMenuComposition', 'preflightMenuComposition', 'openNativeMenu', 'closeNativeMenu',
  'ensureSecondaryLayer', 'closeSecondary', 'advanceInput', 'gameStep', 'processEffects', 'createPlacedSpriteTracker',
  'createPortraitTracker', 'syncChoiceOwner', 'isRoomIdle']);

// These owners must be bound to throwing boundary functions by an execution host,
// not silently omitted/no-op'd. Cleanup/query code can still run its actual body.
export const NORMAL_APP_EXCLUDED = Object.freeze(['buildInspector', 'titleContinueFlow', 'titleNewCycleFlow',
  'openRankingOverlay', 'openExitOverlay', 'routeRankingKey', 'paintRankingOverlay', 'planFreshReplacement',
  'saveToSlot', 'loadFromSlot', 'quickSave', 'ackQuickSave', 'quitMenuSave',
  'ensureGameOverOwner', 'stepGameOverOwner', 'drainGameOverCompletion', 'ensureCreditsOwner', 'stepCreditsOwner', 'drainCreditsCompletion',
  'mountMinigame', 'onMiniExit', 'checkMiniRoomExpiry', 'toggleMinimap',
  'toggleSoundMuted', 'toggleFullscreen', 'startRoP2', 'startRoP3', 'startRoP4', 'startRoP5', 'startRoP6',
  'mountSeriesSelector', 'mountComingSoon']);
export const NORMAL_APP_AUDIO_EFFECTS = Object.freeze(['ensureTrack', 'unlockAudio', 'playEffectSound', 'stopBgmPlayback']);
export const NORMAL_APP_SUPPLIED = Object.freeze(['document', 'window', 'location', 'navigator', 'performance', 'console',
  'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage', 'fetch', 'audioOwner']);
const SUPPLIED = new Set(NORMAL_APP_SUPPLIED), EXCLUDED = new Set(NORMAL_APP_EXCLUDED), AUDIO = new Set(NORMAL_APP_AUDIO_EFFECTS);

/** Lexical scope analysis, rather than substring/name matching. */
export function freeNames(text) {
  assert.equal(typeof text, 'string');
  const ast = astOf(text);
  const scope = analyze(ast, { ecmaVersion: 2022, sourceType: 'module', optimistic: true, ignoreEval: true });
  return [...new Set(scope.globalScope.through.map(reference => reference.identifier.name))].sort();
}

function patternNames(node) {
  if (!node) return [];
  if (node.type === 'Identifier') return [node.name];
  if (node.type === 'RestElement') return patternNames(node.argument);
  if (node.type === 'AssignmentPattern') return patternNames(node.left);
  if (node.type === 'ArrayPattern') return node.elements.flatMap(patternNames);
  if (node.type === 'ObjectPattern') return node.properties.flatMap(p => patternNames(p.type === 'RestElement' ? p.argument : p.value));
  throw new Error(`Unsupported application binding pattern ${node.type}`);
}

function sourceRecord(source, node) {
  const text = source.slice(node.start, node.end);
  return { text, start: node.start, end: node.end, line: node.loc.start.line, column: node.loc.start.column,
    end_line: node.loc.end.line, end_column: node.loc.end.column, sha256: sha(text) };
}

function indexSource(source) {
  const ast = astOf(source), definitions = new Map(), imports = new Map();
  const reserve = (name, row) => {
    assert.ok(!definitions.has(name) && !imports.has(name), `Duplicate top-level application binding: ${name}`);
    (row.kind === 'import' ? imports : definitions).set(name, row);
  };
  for (const statement of ast.body) {
    const declaration = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration?.type === 'FunctionDeclaration' || declaration?.type === 'ClassDeclaration') {
      assert.ok(declaration.id?.name, 'Anonymous top-level declaration is unsupported');
      reserve(declaration.id.name, { kind: declaration.type === 'FunctionDeclaration' ? 'function' : 'class', node: declaration,
        names: [declaration.id.name], exported: statement !== declaration });
    } else if (declaration?.type === 'VariableDeclaration') {
      const names = declaration.declarations.flatMap(v => patternNames(v.id));
      const row = { kind: 'initializer', node: declaration, names, exported: statement !== declaration,
        destructured: declaration.declarations.some(v => v.id.type !== 'Identifier') };
      for (const name of names) reserve(name, row);
    } else if (statement.type === 'ImportDeclaration') {
      for (const specifier of statement.specifiers) reserve(specifier.local.name, { kind: 'import', node: specifier,
        statement, name: specifier.local.name, source: statement.source.value,
        exported: specifier.type === 'ImportNamespaceSpecifier' ? '*' : specifier.type === 'ImportDefaultSpecifier' ? 'default'
          : specifier.imported.name ?? specifier.imported.value, import_kind: specifier.type });
    }
  }
  return { ast, definitions, imports };
}

function listenerRegistration(statement, objectName, eventName) {
  const call = statement.type === 'ExpressionStatement' ? statement.expression : null;
  return call?.type === 'CallExpression' && call.callee.type === 'MemberExpression' && !call.callee.computed
    && call.callee.object.type === 'Identifier' && call.callee.object.name === objectName
    && call.callee.property.name === 'addEventListener' && call.arguments[0]?.type === 'Literal'
    && call.arguments[0].value === eventName;
}

function callRegistration(statement, functionName) {
  return statement.type === 'ExpressionStatement' && statement.expression.type === 'CallExpression'
    && statement.expression.callee.type === 'Identifier' && statement.expression.callee.name === functionName;
}

function containsIdentifierCall(node, name) {
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === name) return true;
  return Object.entries(node).some(([key, value]) => !['loc', 'range', 'start', 'end'].includes(key)
    && (Array.isArray(value) ? value.some(n => containsIdentifierCall(n, name)) : containsIdentifierCall(value, name)));
}

function actualRegistrations(ast) {
  const rows = [], requireOne = (name, predicate) => {
    const matches = ast.body.filter(predicate);
    assert.equal(matches.length, 1, `Exactly one actual registration required: ${name}`);
    rows.push({ name, node: matches[0] });
  };
  requireOne('global-keydown', n => listenerRegistration(n, 'document', 'keydown'));
  requireOne('global-keyup', n => listenerRegistration(n, 'document', 'keyup'));
  requireOne('canvas-pointerdown', n => listenerRegistration(n, 'canvas', 'pointerdown'));
  for (const name of ['installBackGestureClr', 'installMarginTouchClamp', 'installGhostClickFilter'])
    requireOne(name, n => callRegistration(n, name));
  requireOne('installFocusModality', n => n.type === 'TryStatement'
    && n.block.body.some(s => callRegistration(s, 'installFocusModality')));
  requireOne('renderer-effects-host', n => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression'
    && n.expression.callee.type === 'MemberExpression' && n.expression.callee.object.name === 'renderer'
    && n.expression.callee.property.name === 'setEffectsHost');
  requireOne('series-entry-gate', n => n.type === 'IfStatement' && containsIdentifierCall(n, 'boot')
    && containsIdentifierCall(n, 'startRoP2'));
  return rows.sort((a, b) => a.node.start - b.node.start);
}

function fullSourceClockInventory(source, ast) {
  const scope = analyze(ast, { ecmaVersion: 2022, sourceType: 'module', optimistic: true, ignoreEval: true });
  const free = new Map(scope.globalScope.through.map(r => [r.identifier.start, r.identifier.name]));
  const clockNames = new Set(['Date', 'performance']);
  const schedulingNames = new Set(['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'queueMicrotask']);
  const clockReferences = [], clockCalls = [], schedulingReferences = [], asyncFunctions = [], awaits = [];
  const location = node => ({ start: node.start, end: node.end, line: node.loc.start.line, column: node.loc.start.column,
    end_line: node.loc.end.line, end_column: node.loc.end.column });
  const functionIdentity = (node, parent) => ({ type: node.type,
    name: node.id?.name ?? (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier' ? parent.id.name : null)
      ?? (parent?.type === 'Property' && !parent.computed ? parent.key.name ?? parent.key.value : null)
      ?? `<${node.type}@${node.loc.start.line}:${node.loc.start.column}>`,
    async: node.async === true, generator: node.generator === true, ...location(node) });
  function visit(node, parent, ancestry) {
    if (!node || typeof node !== 'object' || typeof node.type !== 'string') return;
    const isFunction = ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(node.type);
    const own = isFunction ? functionIdentity(node, parent) : null;
    const chain = own ? [...ancestry, own] : ancestry;
    if (own?.async) asyncFunctions.push({ ...own, ancestors: ancestry });
    if (node.type === 'AwaitExpression') awaits.push({ ...sourceRecord(source, node), functions: chain });
    if (node.type === 'Identifier' && free.has(node.start)) {
      const row = { name: node.name, ...location(node), functions: chain };
      if (clockNames.has(node.name)) clockReferences.push(row);
      if (schedulingNames.has(node.name)) schedulingReferences.push(row);
    }
    if (node.type === 'CallExpression' || node.type === 'NewExpression') {
      const callee = node.callee;
      const direct = callee.type === 'Identifier' && free.get(callee.start) === callee.name;
      const member = callee.type === 'MemberExpression' && callee.object.type === 'Identifier'
        && free.get(callee.object.start) === callee.object.name;
      const name = direct ? callee.name : member ? `${callee.object.name}.${callee.computed ? callee.property.value ?? '[computed]' : callee.property.name}` : null;
      if (name && (name === 'Date' || name.startsWith('Date.') || name.startsWith('performance.') || schedulingNames.has(name)))
        clockCalls.push({ name, invocation: node.type === 'NewExpression' ? 'construct' : 'call', argument_count: node.arguments.length,
          ...sourceRecord(source, node), functions: chain });
    }
    for (const [key, value] of Object.entries(node)) {
      if (['loc', 'range', 'start', 'end'].includes(key)) continue;
      if (Array.isArray(value)) for (const child of value) visit(child, node, chain);
      else visit(value, node, chain);
    }
  }
  visit(ast, null, []);
  return { scope: 'FULL_CURRENT_MODULE_SOURCE_NOT_ONLY_SELECTED_UNITS', clock_references: clockReferences,
    scheduler_references: schedulingReferences, calls: clockCalls, async_functions: asyncFunctions, awaits,
    unknown_async_boundaries: 'Every await requires runtime settlement evidence; source presence is not proof of completion.',
    imported_module_clocks: 'NOT_ANALYZED_BY_THIS_MODULE_SOURCE_INVENTORY; the host must inventory linked module sources independently.' };
}

/**
 * Compile saved module source dependency closures without evaluating any app
 * initializer or import. A single string keeps the synthetic/pre-cutover
 * fixture contract byte-for-byte; an array of `{ path, source }` records admits
 * the modular Pack-1 host as separate provenance-preserving modules. Options
 * support source-only unit fixtures; a real host uses the boot-first-room
 * default roots/registrations and validates with those same defaults. The
 * original series-entry unit (not an invented boot call) drives boot;
 * successful compilation is not a runtime boot receipt.
 */
export function extractNormalAppClosure(source, options = {}) {
  const sources = packSourceRecords(source);
  if (sources) return extractPackClosure(sources, options);
  return extractSourceClosure(source, options);
}

function packSourceRecords(source) {
  if (typeof source === 'string') return null;
  assert.ok(Array.isArray(source) && source.length > 0 && source.length <= 64, 'Application source string or bounded Pack-1 source records');
  assert.equal(Object.getPrototypeOf(source), Array.prototype, 'Plain Pack-1 source list');
  const paths = new Set();
  return source.map(value => {
    assert.ok(value && Object.getPrototypeOf(value) === Object.prototype, 'Plain Pack-1 source record');
    assert.deepEqual(Reflect.ownKeys(value).sort(), ['path', 'source'], 'Exact Pack-1 source fields');
    const descriptors = Object.getOwnPropertyDescriptors(value);
    for (const name of ['path', 'source']) assert.ok(Object.hasOwn(descriptors[name], 'value') && descriptors[name].enumerable, 'Own Pack-1 source field ' + name);
    assert.equal(typeof value.path, 'string'); assert.ok(value.path.length > 0 && value.path.length <= 512, 'Bounded Pack-1 source path');
    assert.equal(typeof value.source, 'string'); assert.ok(value.source.length > 0, 'Non-empty Pack-1 source');
    assert.ok(!paths.has(value.path), 'Duplicate Pack-1 source path'); paths.add(value.path);
    return { path: value.path, source: value.source };
  });
}

function extractPackClosure(sources, options) {
  const modules = sources.map(({ path, source }) => {
    const closure = extractSourceClosure(source, options);
    return { path, source_sha256: closure.source_sha256, source_bytes: closure.source_bytes,
      source_utf16_length: closure.source_utf16_length, closure };
  });
  return {
    schema: 'rop1-normal-pack-closure-v1', status: 'SOURCE_CLOSURES_COMPILED_NOT_EXECUTED',
    sources: modules.map(row => ({ path: row.path, source_sha256: row.source_sha256, source_bytes: row.source_bytes })),
    source_bytes: modules.reduce((total, row) => total + row.source_bytes, 0), modules,
    lexical_binding_policy: 'EACH_MODULE_COMPILED_IN_ITS_OWN_ORIGINAL_LEXICAL_REALM',
    boot_boundary: {
      entry: 'MODULAR_PACK1_HOST_SOURCES_NOT_YET_EXECUTED',
      original_boot_executed: false, splash_handoff_proven: false, audio_playback_proven: false,
      functions: 'Retain each modular Pack-1 source path with its original offsets; never concatenate modules into an anonymous app bundle.',
      initializers: 'Compile every module declaration in its own original source order; imports stay separate module edges.',
      registrations: 'Install each module\'s exact registrations in its own lexical realm; execute the modular entrypoint, never a synthetic host call.',
      prohibited: ['save/load/replacement writes', 'minigame execution', 'terminal owner execution', 'other-pack execution'],
      not_proven: ['boot and splash until runtime receipts', 'omitted top-level statements', 'physical browser/OS input', 'audio', 'whole-game or 1px parity'],
    },
  };
}

function extractSourceClosure(source, { roots = NORMAL_APP_ROOTS, includeRegistrations = true } = {}) {
  assert.equal(typeof source, 'string');
  assert.ok(source.length > 0 && Array.isArray(roots) && roots.length > 0 && roots.every(n => typeof n === 'string' && n.length > 0));
  assert.equal(new Set(roots).size, roots.length, 'Duplicate closure root');
  assert.equal(typeof includeRegistrations, 'boolean');
  const { ast, definitions, imports } = indexSource(source);
  const registrations = includeRegistrations ? actualRegistrations(ast) : [];
  const units = new Map(), neededImports = new Map(), usedSupplied = new Set(), usedExcluded = new Set(), usedAudio = new Set(), usedGlobals = new Set();
  const resolution = new Map();
  const bindingSource = name => {
    const row = definitions.get(name) ?? imports.get(name);
    if (!row) return null;
    return { name, original_kind: row.kind, declaration_kind: row.kind === 'initializer' ? row.node.kind : row.kind,
      ...sourceRecord(source, row.kind === 'import' ? row.statement : row.node) };
  };
  function add(name) {
    if (resolution.has(name)) return;
    if (SUPPLIED.has(name)) {
      assert.ok(name === 'audioOwner' || (!definitions.has(name) && !imports.has(name)),
        `Unsupported shadowed platform application binding: ${name}`);
      usedSupplied.add(name); resolution.set(name, 'supplied'); return;
    }
    if (EXCLUDED.has(name)) { usedExcluded.add(name); resolution.set(name, 'excluded-throw'); return; }
    if (AUDIO.has(name)) { usedAudio.add(name); resolution.set(name, 'audio-excluded-record'); return; }
    // An app declaration must shadow even a familiar intrinsic/global name.
    const imported = imports.get(name), declaration = definitions.get(name);
    if (imported) {
      assert.ok(!/\/(?:rop[2-6])(?:\/|\.)/i.test(imported.source), `Unsupported other-pack import dependency: ${name}`);
      neededImports.set(name, imported); resolution.set(name, 'import'); return;
    }
    if (!declaration) {
      assert.ok(GLOBALS.has(name), `Unbound actual application identifier: ${name}`);
      usedGlobals.add(name); resolution.set(name, 'intrinsic'); return;
    }
    assert.ok(!declaration.destructured, `Unsupported destructured application dependency: ${name}`);
    assert.notEqual(declaration.kind, 'class', `Unsupported class application dependency: ${name}`);
    // The full declaration is the executable unit. Splitting a multi-binding
    // declaration would lose shared initializer order/declaration semantics.
    assert.ok(declaration.names.every(n => !SUPPLIED.has(n) && !EXCLUDED.has(n) && !AUDIO.has(n)),
      `Mixed supplied/excluded and actual declaration: ${declaration.names.join(', ')}`);
    const id = `${declaration.kind}:${declaration.node.start}-${declaration.node.end}`;
    for (const binding of declaration.names) resolution.set(binding, 'unit');
    if (units.has(id)) return;
    const unit = { id, name: declaration.names[0], names: [...declaration.names], kind: declaration.kind,
      declaration_kind: declaration.kind === 'initializer' ? declaration.node.kind : 'function', exported: declaration.exported,
      ...sourceRecord(source, declaration.node) };
    if (declaration.kind === 'initializer') unit.declarators = declaration.node.declarations.map(v => ({ name: v.id.name,
      has_initializer: v.init !== null, initializer: v.init === null ? null : sourceRecord(source, v.init),
      start: v.start, end: v.end, line: v.loc.start.line, column: v.loc.start.column }));
    unit.dependencies = freeNames(unit.text);
    units.set(id, unit);
    for (const dependency of unit.dependencies) add(dependency);
  }
  for (const name of roots) add(name);
  const registrationUnits = registrations.map(({ name, node }) => ({ id: `registration:${node.start}-${node.end}`,
    name, kind: 'registration', ...sourceRecord(source, node), dependencies: freeNames(source.slice(node.start, node.end)) }));
  for (const unit of registrationUnits) for (const dependency of unit.dependencies) add(dependency);
  const orderedUnits = [...units.values()].sort((a, b) => a.start - b.start);
  const supplied = [...usedSupplied].sort(), excluded = [...usedExcluded].sort(), audio = [...usedAudio].sort();
  return {
    schema: 'rop1-normal-app-closure-v1', status: 'SOURCE_CLOSURE_COMPILED_NOT_EXECUTED', source_sha256: sha(source),
    source_bytes: Buffer.byteLength(source), source_utf16_length: source.length,
    configuration: { profile: 'boot-first-room', roots: [...roots], include_registrations: includeRegistrations },
    units: orderedUnits, functions: orderedUnits.filter(u => u.kind === 'function'),
    initializers: orderedUnits.filter(u => u.kind === 'initializer'), registrations: registrationUnits,
    imports: [...neededImports.values()].sort((a, b) => a.node.start - b.node.start).map(row => ({ name: row.name,
      source: row.source, exported: row.exported, import_kind: row.import_kind, ...sourceRecord(source, row.node),
      declaration: sourceRecord(source, row.statement) })),
    supplied, supplied_bindings: supplied.map(name => ({ name, declaration: bindingSource(name) })),
    excluded, excluded_bindings: excluded.map(name => ({ name, binding_policy: 'THROW_ON_INVOCATION', declaration: bindingSource(name) })),
    side_effects: audio, audio_effect_bindings: audio.map(name => ({ name, binding_policy: 'RECORD_EXCLUDED_AUDIO_NOT_PLAYED', declaration: bindingSource(name) })),
    intrinsics: [...usedGlobals].sort(), resolutions: [...resolution].sort(([a], [b]) => a.localeCompare(b)).map(([name, owner]) => ({ name, owner })),
    lexical_binding_policy: 'EXECUTE_EXACT_DECLARATIONS_IN_SHARED_LEXICAL_REALM_NOT_CTX_PROPERTIES',
    clock_inventory: fullSourceClockInventory(source, ast),
    boot_boundary: {
      entry: 'ACTUAL_SERIES_ENTRY_GATE_AND_BOOT_DECLARATIONS_NOT_YET_EXECUTED',
      original_boot_executed: false, splash_handoff_proven: false, audio_playback_proven: false,
      supplied_app_bindings_retain_original_declaration_kind: true,
      functions: 'Retain separate original source filenames/offsets; never concatenate into an anonymous app bundle.',
      initializers: 'Execute complete actual declarations in original source order. No context-property assignment substitutes; uninitialized declarations remain uninitialized/undefined according to declaration semantics.',
      registrations: 'Install these exact units in original order after declarations. Execute original series-entry gate, never assign screen/request/resource state from the host. Non-selected other-pack branches throw if reached.',
      prohibited: ['save/load/replacement writes', 'minigame execution', 'terminal owner execution', 'other-pack execution'],
      not_proven: ['boot and splash until runtime receipts', 'omitted top-level statements', 'physical browser/OS input', 'audio', 'whole-game or 1px parity'],
    },
  };
}

/** Regenerate from authoritative source and independently compare every field.
 * A modular Pack-1 source list returns per-module totals instead of pretending
 * the split host lanes are one anonymous application module. */
export function validateNormalAppClosure(source, manifest, options = {}) {
  const expected = extractNormalAppClosure(source, options);
  assert.deepEqual(manifest, expected, 'Application source-extraction manifest differs from current exact closure');
  if (expected.schema === 'rop1-normal-pack-closure-v1') {
    const closures = expected.modules.map(row => row.closure);
    return { status: 'SOURCE_CLOSURE_REGENERATED_AND_MATCHED', schema: expected.schema,
      sources: expected.modules.length, units: closures.reduce((n, row) => n + row.units.length, 0),
      imports: closures.reduce((n, row) => n + row.imports.length, 0),
      registrations: closures.reduce((n, row) => n + row.registrations.length, 0),
      game_execution_proven: false, boot_proven: false };
  }
  return { status: 'SOURCE_CLOSURE_REGENERATED_AND_MATCHED', source_sha256: expected.source_sha256,
    units: expected.units.length, imports: expected.imports.length, registrations: expected.registrations.length,
    game_execution_proven: false, boot_proven: false };
}
