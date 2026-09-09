// S24-08 harness strictness: the two-script HTML form passes only when the
// inline element equals the single declared pack-flag script.
// Native rule: the shipped boot-loading pack flag is the exact inline
// <script> in public/index.html (before the stylesheet, before the module
// entry). Any edited or substituted inline script must fail the audit pin.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  assertNormalHtmlScripts,
  S24_08_PACK_FLAG_SCRIPT,
  S24_08_PACK_FLAG_SHA256,
} from '../tools/rop-audit/rop1-normal-html-script.mjs';
import { enhanceNormalDom } from '../tools/rop-audit/rop1-normal-dom.mjs';
import { mountNormalHtml } from '../tools/rop-audit/rop1-normal-gameplay-host.mjs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const PACK_FLAG_RE = /<script>\/\* S24-08[\s\S]*?<\/script>/;

function fixture() {
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.id = ''; this.className = ''; this.children = [];
      this._attrs = new Map(); this._listeners = []; this._parent = null;
      this.style = {}; this.textContent = ''; this.hidden = false; this.disabled = false;
    }
    addEventListener(type, fn) { this._listeners.push({ type, fn }); }
    removeEventListener(type, fn) { this._listeners = this._listeners.filter(r => r.type !== type || r.fn !== fn); }
  }
  const document = { createElement: tag => new El(tag) };
  const env = { support: { El }, dom: { document, window: {} } };
  const dom = { ...enhanceNormalDom(env, () => {}), document };
  return { dom, document };
}

describe('S24-08 normal HTML script pin', () => {
  it('declared constant equals the shipped inline element', () => {
    const i = html.indexOf('<script>');
    const j = html.indexOf('</script>', i) + '</script>'.length;
    const element = html.slice(i, j);
    assert.equal(element, S24_08_PACK_FLAG_SCRIPT, 'shipped element equals the declared pin');
    assert.equal(sha(element), S24_08_PACK_FLAG_SHA256, 'declared sha matches the shipped element');
    assert.match(html, /tools\/rop-audit\/rop1-normal-html-script\.mjs/, 'index.html cites the declaring helper');
  });

  it('current public/index.html passes both the helper and the host mount', () => {
    assert.doesNotThrow(() => assertNormalHtmlScripts(html));
    const { dom } = fixture();
    assert.doesNotThrow(() => mountNormalHtml(html, dom));
  });

  it('loose substitutes are rejected by helper and mount', () => {
    const bads = [
      html.replace(PACK_FLAG_RE, "<script>/* S24-08 */ setAttribute('data-pack','2'); document.title='x'</script>"),
      html.replace(PACK_FLAG_RE, '<script>/* S24-08 data-pack */ localStorage.clear()</script>'),
      html.replace('if(id===1)', 'if(id===2)'),
      html.replace(' or ?game=2..99.', ' or ?game=2..99. */'),
    ];
    for (const bad of bads) {
      assert.notEqual(bad, html, 'Negative control must actually change the source');
      assert.throws(() => assertNormalHtmlScripts(bad), /declared pinned script/, 'helper rejects a non-declared inline script');
      assert.throws(() => mountNormalHtml(bad, fixture().dom), /declared pinned script/, 'mountNormalHtml rejects a non-declared inline script');
    }
  });

  it('saved one-script fixtures stay valid', () => {
    const one = html.replace(S24_08_PACK_FLAG_SCRIPT + '\n', '');
    assert.equal((one.match(/<script\b[^>]*>/gi) ?? []).length, 1, 'fixture has exactly the module entry');
    assert.doesNotThrow(() => assertNormalHtmlScripts(one));
  });

  it('moving the flag after the stylesheet or swapping the module entry fails', () => {
    const afterCss = html
      .replace(S24_08_PACK_FLAG_SCRIPT + '\n', '')
      .replace('<link rel="stylesheet" href="styles.css">', '<link rel="stylesheet" href="styles.css">\n' + S24_08_PACK_FLAG_SCRIPT);
    assert.throws(() => assertNormalHtmlScripts(afterCss), /before the stylesheet/);
    const badEntry = html.replace('src="src/entry.js"', 'src="src/other.js"');
    assert.throws(() => assertNormalHtmlScripts(badEntry));
  });

  it('all three harness sites delegate to the shared helper', () => {
    for (const name of ['rop1-normal-boot-evidence.mjs', 'rop1-normal-evidence.mjs', 'rop1-normal-gameplay-host.mjs']) {
      const src = readFileSync(new URL(`../tools/rop-audit/${name}`, import.meta.url), 'utf8');
      assert.match(src, /assertNormalHtmlScripts/, `${name} calls the shared helper`);
      assert.match(src, /from '\.\/rop1-normal-html-script\.mjs'/, `${name} imports the shared helper`);
      assert.doesNotMatch(src, /assert\.match\(inlineBody, \/S24-08\//, `${name} no longer matches only the S24-08 token`);
    }
  });
});
