/** Bounded ID0 host presentation: move into the frame area + restore. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { presentId0Mini, restoreId0Mini } from '../src/minigames/present.js';

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.hidden = false;
    this.id = '';
    this.className = '';
  }
  get firstChild() { return this.children[0] ?? null; }
  get nextSibling() {
    if (!this.parentNode) return null;
    const sibs = this.parentNode.children;
    return sibs[sibs.indexOf(this) + 1] ?? null;
  }
  append(...nodes) {
    for (const n of nodes) {
      if (n.parentNode) n.parentNode.removeChild(n);
      n.parentNode = this;
      this.children.push(n);
    }
    return nodes[0] ?? null;
  }
  appendChild(n) { return this.append(n); }
  insertBefore(n, ref) {
    if (n.parentNode) n.parentNode.removeChild(n);
    n.parentNode = this;
    const at = ref ? this.children.indexOf(ref) : -1;
    if (at < 0) this.children.push(n);
    else this.children.splice(at, 0, n);
    return n;
  }
  removeChild(n) {
    const at = this.children.indexOf(n);
    if (at >= 0) this.children.splice(at, 1);
    n.parentNode = null;
    return n;
  }
}

const order = (panels, frameWrap) => ({
  panels: panels.children.map((c) => c.id),
  frame: frameWrap.children.map((c) => c.id),
});

function host() {
  const frameWrap = new El('div');
  const gameCanvas = new El('canvas');
  gameCanvas.id = 'game';
  frameWrap.append(gameCanvas);
  const panels = new El('div');
  const miniPanel = new El('section');
  miniPanel.id = 'panel-minigame';
  const other = new El('section');
  other.id = 'panel-popup';
  panels.append(other, miniPanel);
  return { frameWrap, gameCanvas, panels, miniPanel };
}

describe('minigames present: ID0 primary-surface swap + restore', () => {
  it('presents the panel first in the frame area and hides the room canvas', () => {
    const env = host();
    const token = presentId0Mini(env);
    assert.ok(token, 'token issued');
    assert.equal(env.miniPanel.parentNode, env.frameWrap);
    assert.equal(env.frameWrap.firstChild, env.miniPanel);
    assert.equal(env.gameCanvas.hidden, true);
    assert.deepEqual(order(env.panels, env.frameWrap).panels, ['panel-popup']);
  });

  it('restore returns the panel to its recorded slot and unhides the canvas', () => {
    const env = host();
    const before = order(env.panels, env.frameWrap);
    const token = presentId0Mini(env);
    assert.equal(restoreId0Mini(env, token), true);
    assert.deepEqual(order(env.panels, env.frameWrap), before);
    assert.equal(env.gameCanvas.hidden, false);
    assert.equal(env.miniPanel.parentNode, env.panels);
  });

  it('double present is a no-op; restore without a token fails closed', () => {
    const env = host();
    const token = presentId0Mini(env);
    assert.equal(presentId0Mini(env), null);
    assert.equal(restoreId0Mini(env, null), false);
    assert.equal(restoreId0Mini(env, undefined), false);
    // Panel still presented; canvas still hidden.
    assert.equal(env.miniPanel.parentNode, env.frameWrap);
    assert.equal(env.gameCanvas.hidden, true);
    assert.equal(restoreId0Mini(env, token), true);
  });

  it('incomplete env never throws and never moves nodes', () => {
    const env = host();
    assert.equal(presentId0Mini(null), null);
    assert.equal(presentId0Mini({}), null);
    assert.equal(presentId0Mini({ ...env, gameCanvas: null }), null);
    assert.equal(env.miniPanel.parentNode, env.panels);
    assert.equal(env.gameCanvas.hidden, false);
    assert.equal(restoreId0Mini(env, { parent: env.panels, next: null, gameWasHidden: false }), true);
  });

  it('respects a canvas that was already hidden before presentation', () => {
    const env = host();
    env.gameCanvas.hidden = true;
    const token = presentId0Mini(env);
    assert.equal(restoreId0Mini(env, token), true);
    assert.equal(env.gameCanvas.hidden, true);
  });
});
