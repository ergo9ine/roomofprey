// Strict, deliberately bounded canvas double for non-browser pixel audits.
// Only unscaled integer rectangles and binary-alpha image blits are certified.
import assert from 'node:assert/strict';

export function parseAuditColor(value) {
  let m;
  if ((m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value))) {
    const s = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
    const n = parseInt(s, 16); return [n >>> 16, (n >>> 8) & 255, n & 255, 255];
  }
  if ((m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?\)$/.exec(value))) {
    const rgba = [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 255 : Math.round(Number(m[4]) * 255)];
    assert.ok(rgba.every(x => x >= 0 && x <= 255)); return rgba;
  }
  throw new Error(`Unreviewed raster color: ${value}`);
}

export function attachAuditRaster(element, sources, errors = []) {
  let w = -1, h = -1, data, stack = [];
  const ops = [], state = { fillStyle: '#000', globalAlpha: 1, imageSmoothingEnabled: false };
  const ensure = () => {
    const nw = element.width, nh = element.height;
    assert.ok(Number.isInteger(nw) && Number.isInteger(nh) && nw >= 0 && nh >= 0 && nw * nh <= 240 * 640);
    if (nw !== w || nh !== h) { w = nw; h = nh; data = new Uint8ClampedArray(w * h * 4); stack = []; }
  };
  const blend = (at, rgba) => {
    const a = rgba[3] / 255 * state.globalAlpha, b = data[at + 3] / 255, out = a + b * (1 - a);
    if (out === 0) { data.fill(0, at, at + 4); return; }
    for (let k = 0; k < 3; k++) data[at + k] = Math.round((rgba[k] * a + data[at + k] * b * (1 - a)) / out);
    data[at + 3] = Math.round(out * 255);
  };
  const rectangle = (x, y, rw, rh, fn) => {
    ensure(); assert.ok([x, y, rw, rh].every(Number.isInteger), 'Integer raster rectangles only');
    assert.ok(rw >= 0 && rh >= 0);
    for (let yy = Math.max(0, y); yy < Math.min(h, y + rh); yy++)
      for (let xx = Math.max(0, x); xx < Math.min(w, x + rw); xx++) fn((yy * w + xx) * 4, xx - x, yy - y);
  };
  const api = {
    canvas: element, ...state,
    save() { stack.push({ ...state }); },
    restore() { if (stack.length) Object.assign(state, stack.pop()); },
    createImageData(width, height) {
      assert.ok(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width * height <= 240 * 640);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    clearRect(x, y, rw, rh) { rectangle(x, y, rw, rh, at => data.fill(0, at, at + 4)); ops.push({ kind: 'clear', x, y, w: rw, h: rh }); },
    fillRect(x, y, rw, rh) {
      const rgba = parseAuditColor(state.fillStyle);
      rectangle(x, y, rw, rh, at => blend(at, rgba)); ops.push({ kind: 'fill', x, y, w: rw, h: rh, rgba });
    },
    getImageData(x, y, width, height) {
      const out = api.createImageData(width, height);
      rectangle(x, y, width, height, (at, xx, yy) => out.data.set(data.subarray(at, at + 4), (yy * width + xx) * 4));
      return out;
    },
    putImageData(image, x, y) {
      assert.ok(image.data instanceof Uint8ClampedArray && image.data.length === image.width * image.height * 4);
      const before = w === 240 && h === 400 && x === 60 && y === 127 && image.width === 120 && image.height === 146
        ? api.getImageData(x, y, image.width, image.height).data : null;
      rectangle(x, y, image.width, image.height, (at, xx, yy) => {
        const q = (yy * image.width + xx) * 4; data.set(image.data.subarray(q, q + 4), at);
      });
      if (before) element.auditComposites.push({ before, put: new Uint8ClampedArray(image.data), backdrop: element.auditBackdrop });
      ops.push({ kind: 'put', x, y, w: image.width, h: image.height });
    },
    drawImage(image, ...args) {
      let source;
      if (image.auditRaster) { source = { width: image.width, height: image.height, data: image.auditRaster.pixels() }; }
      else source = sources.get(image.src);
      assert.ok(source, `Unprovided raster image ${image.src}`);
      let sx = 0, sy = 0, sw = source.width, sh = source.height, dx, dy, dw, dh;
      if (args.length === 2) { [dx, dy] = args; dw = sw; dh = sh; }
      else if (args.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = args;
      else throw new Error('Unreviewed drawImage arity');
      assert.ok([sx, sy, sw, sh, dx, dy, dw, dh].every(Number.isInteger));
      assert.equal(sw, dw, 'Unscaled image only'); assert.equal(sh, dh, 'Unscaled image only');
      assert.ok(sx >= 0 && sy >= 0 && sx + sw <= source.width && sy + sh <= source.height);
      if (element.width === 240 && element.height === 400 && dx === 60 && dy === 127 && sw === 120 && sh === 146)
        element.auditBackdrop = api.getImageData(60, 127, 120, 146).data;
      rectangle(dx, dy, dw, dh, (at, x, y) => {
        const q = ((sy + y) * source.width + sx + x) * 4, alpha = source.data[q + 3];
        assert.ok(alpha === 0 || alpha === 255, 'Binary image alpha only');
        if (alpha) blend(at, source.data.subarray(q, q + 4));
      });
      ops.push({ kind: 'draw', x: dx, y: dy, w: dw, h: dh, source: image.src ?? 'decoded-canvas' });
    },
  };
  for (const k of Object.keys(state)) Object.defineProperty(api, k, {
    get: () => state[k], set: value => {
      if (k === 'globalAlpha') assert.ok(Number.isFinite(value) && value >= 0 && value <= 1);
      state[k] = value;
    }, configurable: true,
  });
  for (const k of Object.keys(api)) if (typeof api[k] === 'function') {
    const fn = api[k]; api[k] = (...args) => { try { return fn(...args); } catch (e) { errors.push(`${k}: ${e.message}`); throw e; } };
  }
  // Popup text/path pixels are expressly outside the slate-picture comparison.
  // Record each ignored operation rather than silently presenting it as fidelity.
  for (const name of ['beginPath', 'closePath', 'rect', 'clip', 'strokeRect', 'moveTo', 'lineTo', 'stroke', 'fill', 'arc', 'fillText', 'strokeText'])
    api[name] = (...args) => ops.push({ kind: 'excluded', name, args });
  for (const name of ['translate', 'scale', 'setTransform', 'rotate']) api[name] = () => {
    const error = `Unreviewed transform ${name}`; errors.push(error); throw new Error(error);
  };
  Object.defineProperty(api, 'globalCompositeOperation', { get: () => 'source-over', set: value => {
    if (value !== 'source-over') { errors.push(`Unreviewed composite ${value}`); throw new Error(errors.at(-1)); }
  } });
  element.auditComposites = []; element.auditBackdrop = null;
  element.auditRaster = { ctx: api, ops, errors, pixels() { ensure(); return new Uint8ClampedArray(data); } };
  element.getContext = kind => kind === '2d' ? api : null;
  return element.auditRaster;
}

export function countPixelDifferences(a, b) {
  assert.equal(a.length, b.length); assert.equal(a.length % 4, 0);
  let differences = 0, first = null;
  for (let p = 0; p < a.length / 4; p++) {
    const i = p * 4;
    if (a[i + 3] !== b[i + 3] || (a[i + 3] && (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]))) {
      differences++; first ??= { pixel: p, expected: [...a.subarray(i, i + 4)], actual: [...b.subarray(i, i + 4)] };
    }
  }
  return { differences, first };
}
