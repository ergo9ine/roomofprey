/** Same-page minigame frame observation (tracked QA code, SCENARIOS owner).
 *
 * Read-only DOM geometry reader for the EXISTING fresh chain: at each
 * actual mini0..5 mounted/input-ready boundary and its actual normal
 * teardown, using that SAME page. No new browser/context, no extra input,
 * no solver change, no state mutation, no .analysis import.
 *
 * Records through the existing ctx.record path; keeps every previous
 * action/oracle intact. The maintained chain runs with ?inspect=1, so
 * these observations prove mini/frame ownership ONLY and are reported as
 * inspect-only (never as normal-URL outside-controls proof).
 */
import assert from 'node:assert/strict';

/** Read-only frame/mini geometry on the live page (no writes, no events). */
export async function readMiniFrame(page, { label }) {
  assert.ok(label);
  return page.evaluate(({ label }) => {
    const frame = document.querySelector('.frame-wrap');
    const canvas = document.getElementById('game');
    const rect = (e) => {
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
    };
    const f = rect(frame);
    const tol = 0.75;
    const visible = (e) => {
      if (!e?.getClientRects().length) return false;
      for (let p = e; p; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (p.hidden || s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse' || Number(s.opacity) === 0) return false;
      }
      const r = rect(e);
      return r.w > 0 && r.h > 0;
    };
    const inside = (e) => {
      if (!frame?.contains(e)) return false;
      const r = rect(e);
      return r.x >= f.x - tol && r.y >= f.y - tol && r.right <= f.right + tol && r.bottom <= f.bottom + tol;
    };
    const miniPanel = document.querySelector('#panel-minigame');
    const controls = miniPanel
      ? [...miniPanel.querySelectorAll('button,input,select,[tabindex]')].filter(visible).map((e) => {
        const r = rect(e);
        return { tag: e.tagName, text: (e.textContent ?? '').trim().slice(0, 60), rect: r, contained: inside(e) };
      })
      : [];
    return {
      label,
      url: location.href,
      inspect: new URLSearchParams(location.search).get('inspect') === '1',
      frame: f,
      canvas: {
        rect: rect(canvas),
        width: canvas?.width ?? null,
        height: canvas?.height ?? null,
        hidden: !!canvas?.hidden,
        visible: visible(canvas),
      },
      miniPanel: miniPanel ? {
        hidden: !!miniPanel.hidden,
        visible: visible(miniPanel),
        contained: inside(miniPanel),
        rect: rect(miniPanel),
        inFrame: !!frame?.contains(miniPanel),
        controls,
      } : null,
      viewport: { w: innerWidth, h: innerHeight },
    };
  }, { label });
}

/** Assert ownership on the observed geometry (read-only proof).
 *
 * Entry: mini panel visible, contained in the primary frame with at
 * least one visible contained input; world canvas hidden only while the
 * mini owns it. Teardown: panel hidden/removed, room canvas visibly
 * restored. In inspect mode the outside-controls negative is NOT
 * asserted (diagnostic geometry only, honestly labeled).
 */
export function assertMiniFrameOwned(obs, { phase, miniId }) {
  assert.ok(obs && typeof obs === 'object');
  assert.ok(obs.frame && obs.frame.w > 0 && obs.frame.h > 0, `${obs.label}: primary frame exists`);
  assert.equal(obs.canvas.width, 240);
  assert.equal(obs.canvas.height, 400);
  assert.ok(Math.abs(obs.frame.w / obs.frame.h - 0.6) < 0.002, `${obs.label}: frame keeps 240:400 aspect`);
  if (phase === 'entry') {
    assert.ok(obs.miniPanel, `${obs.label}: mini panel present at entry`);
    assert.equal(obs.miniPanel.hidden, false, `${obs.label}: mini panel open at entry`);
    assert.equal(obs.miniPanel.visible, true, `${obs.label}: mini panel visibly rendered`);
    assert.equal(obs.miniPanel.inFrame, true, `${obs.label}: mini panel owned by .frame-wrap`);
    assert.equal(obs.miniPanel.contained, true, `${obs.label}: mini panel inside the primary frame`);
    assert.ok(obs.miniPanel.controls.length > 0, `${obs.label}: mini entry exposes real inputs`);
    assert.ok(
      obs.miniPanel.controls.every((c) => c.contained),
      `${obs.label}: every visible mini input inside the frame`,
    );
    assert.equal(obs.canvas.hidden, true, `${obs.label}: world canvas hidden while the mini owns it`);
  } else {
    assert.ok(!obs.miniPanel || obs.miniPanel.hidden === true || obs.miniPanel.visible === false, `${obs.label}: mini panel hidden/removed after teardown`);
    assert.equal(obs.canvas.hidden, false, `${obs.label}: room canvas unhidden after return`);
    assert.equal(obs.canvas.visible, true, `${obs.label}: room canvas visibly restored`);
  }
  return { ...obs, phase, observedMini: miniId ?? null, inspectOnly: obs.inspect === true };
}
