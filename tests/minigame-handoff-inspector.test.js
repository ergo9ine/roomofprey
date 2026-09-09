/** Minigame-handoff inspector regression (host/VM seam, no browser).
 *
 * Real-browser evidence (.analysis/qa/fresh-ending1-final): the fresh route
 * reached the genuine minigame0 handoff, but `#inspector pre` stayed at the
 * pre-tick `yieldTo` snapshot for 30s because gameStep()'s mount branch
 * returns before renderGame (which owns the inspector refresh) and the
 * frameLoop early-returns while the pack is mounted.
 *
 * Contract under test, via genuine parser ASTs (ESLint Linter, no regex
 * shape claims, no new deps):
 *  1. gameStep()'s `snap.wait === 'minigame'` branch refreshes the
 *     read-only inspector behind the existing INSPECT gate.
 *  2. That branch performs no room advancement or paint acknowledgement:
 *     no session.tick, no didRender, no renderGame.
 *  3. buildInspector() renders the current snapshot (lastSnap).
 * Negative canaries prove the rule is not blind.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Linter } from 'eslint';

const SRC = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function visit(node, cb) {
  if (!node || typeof node.type !== 'string') return;
  cb(node);
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const child = node[key];
    if (Array.isArray(child)) {
      for (const item of child) visit(item, cb);
    } else if (child && typeof child.type === 'string') {
      visit(child, cb);
    }
  }
}

const isSnapWaitMinigame = (node) => node
  && node.type === 'BinaryExpression'
  && node.operator === '==='
  && ((node.left?.type === 'MemberExpression'
    && node.left.object?.name === 'snap'
    && node.left.property?.name === 'wait'
    && node.right?.value === 'minigame')
    || (node.right?.type === 'MemberExpression'
      && node.right.object?.name === 'snap'
      && node.right.property?.name === 'wait'
      && node.left?.value === 'minigame'));

const testHasMinigame = (node) => {
  if (node?.type === 'LogicalExpression') return isSnapWaitMinigame(node.left) || isSnapWaitMinigame(node.right);
  return isSnapWaitMinigame(node);
};

function branchCalls(branch, names) {
  const found = new Set();
  visit(branch, (node) => {
    if (node.type !== 'CallExpression') return;
    const callee = node.callee;
    if (callee.type === 'Identifier' && names.has(callee.name)) found.add(callee.name);
    if (callee.type === 'MemberExpression' && !callee.computed && names.has(callee.property?.name)) {
      found.add(callee.property.name);
    }
  });
  return found;
}

function branchHasInspectRefresh(branch) {
  let ok = false;
  visit(branch, (node) => {
    if (node.type === 'IfStatement'
      && node.test?.type === 'Identifier'
      && node.test.name === 'INSPECT'
      && branchCalls(node, new Set(['buildInspector'])).has('buildInspector')) {
      ok = true;
    }
  });
  return ok;
}

const handoffRule = {
  create(context) {
    return {
      'Program:exit'(program) {
        let gameStep = null;
        let inspector = null;
        visit(program, (node) => {
          if (node.type === 'FunctionDeclaration' && node.id?.name === 'gameStep') gameStep = node;
          if (node.type === 'FunctionDeclaration' && node.id?.name === 'buildInspector') inspector = node;
        });
        if (!gameStep) {
          context.report({ node: program, message: 'handoff: gameStep() not found' });
          return;
        }
        let branch = null;
        visit(gameStep, (node) => {
          if (node.type === 'IfStatement' && testHasMinigame(node.test)) branch = node.consequent;
        });
        if (!branch) {
          context.report({ node: gameStep, message: 'handoff: snap.wait === minigame branch not found' });
          return;
        }
        const calls = branchCalls(branch, new Set(['mountMinigame', 'renderGame', 'tick', 'didRender']));
        if (!calls.has('mountMinigame')) {
          context.report({ node: branch, message: 'handoff: mount branch must mount the pack view' });
        }
        if (!branchHasInspectRefresh(branch)) {
          context.report({ node: branch, message: 'handoff: mount branch must refresh the read-only inspector behind the INSPECT gate' });
        }
        for (const forbidden of ['renderGame', 'tick', 'didRender']) {
          if (calls.has(forbidden)) {
            context.report({ node: branch, message: `handoff: mount branch must not advance or paint the room (${forbidden})` });
          }
        }
        if (!inspector) {
          context.report({ node: program, message: 'handoff: buildInspector() not found' });
          return;
        }
        let readsSnap = false;
        visit(inspector, (node) => {
          if (node.type === 'Identifier' && node.name === 'lastSnap') readsSnap = true;
        });
        if (!readsSnap) {
          context.report({ node: inspector, message: 'handoff: buildInspector() must render the current snapshot' });
        }
      },
    };
  },
};

function lint(code) {
  const linter = new Linter();
  return linter.verify(code, {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    plugins: { handoff: { rules: { seam: handoffRule } } },
    rules: { 'handoff/seam': 'error' },
  });
}

test('gameStep minigame branch refreshes the inspector with no room advance', () => {
  const messages = lint(SRC);
  assert.deepEqual(messages.map((m) => m.message), []);
});

test('negative canary: missing refresh is reported', () => {
  const bad = `function gameStep() {
    const snap = session.snapshot();
    if (snap.wait === 'minigame' && !mg) {
      mountMinigame(snap.pendingRequest?.id);
      return;
    }
  }
  function buildInspector() {
    if (!manifest) return;
    render(lastSnap);
  }`;
  const messages = lint(bad).map((m) => m.message);
  assert.ok(messages.some((m) => m.includes('INSPECT gate')), `expected refresh report, got ${JSON.stringify(messages)}`);
});

test('negative canary: room paint in the mount branch is reported', () => {
  const bad = `function gameStep() {
    const snap = session.snapshot();
    if (snap.wait === 'minigame' && !mg) {
      mountMinigame(snap.pendingRequest?.id);
      if (INSPECT) buildInspector();
      renderGame(token);
      return;
    }
  }
  function buildInspector() {
    if (!manifest) return;
    render(lastSnap);
  }`;
  const messages = lint(bad).map((m) => m.message);
  assert.ok(messages.some((m) => m.includes('renderGame')), `expected paint report, got ${JSON.stringify(messages)}`);
});
