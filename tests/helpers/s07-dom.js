export function menuDocument() {
  const doc = { activeElement: null };
  doc.createElement = tag => {
    const listeners = new Map();
    const el = {
      tagName: tag.toUpperCase(), children: [], attrs: {}, style: {}, textContent: '',
      parentNode: null,
      setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; },
      removeAttribute(k) { delete this.attrs[k]; },
      append(...nodes) { for (const n of nodes) { n.parentNode = this; this.children.push(n); } },
      replaceChildren() { for (const n of this.children) n.parentNode = null; this.children = []; },
      removeChild(n) { this.children.splice(this.children.indexOf(n), 1); n.parentNode = null; },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      getBoundingClientRect: () => ({ left: 10, top: 20, width: 480, height: 800 }),
      focus() { doc.activeElement = this; },
      fire(type, data = {}) {
        const event = { type, target: this, detail: 0, defaultPrevented: false, ...data,
          preventDefault() { this.defaultPrevented = true; },
          stopPropagation() { this.cancelBubble = true; } };
        for (let node = this; node; node = node.parentNode) {
          for (const fn of [...(node._listeners.get(type) ?? [])]) fn(event);
          if (event.cancelBubble) break;
        }
        return event;
      },
      _listeners: listeners,
    };
    return el;
  };
  return doc;
}

export const button = (stage, id) => stage.children.find(n => n.attrs['data-control'] === id || n.attrs['data-action'] === id);
export const pointer = (x, y, pointerId = 7) => ({ pointerId, pointerType: 'touch', button: 0, clientX: 10 + x * 2, clientY: 20 + y * 2 });
