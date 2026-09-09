export function menuDocument() {
  const doc = { activeElement: null };
  doc.createElement = tag => {
    const el = { tagName: tag.toUpperCase(), children: [], attrs: {}, style: {}, listeners: {},
      isConnected: true, hidden: false, disabled: false,
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      getAttribute(k) { return this.attrs[k] ?? null; },
      append(child) { this.children.push(child); },
      removeChild(child) { this.children.splice(this.children.indexOf(child), 1); child.isConnected = false; },
      addEventListener(type, listener) { (this.listeners[type] ??= []).push(listener); },
      focus() { doc.activeElement = this; },
      contains(child) { return this === child || this.children.some(el => el.contains?.(child)); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
      querySelector(selector) {
        const attributes = [...selector.matchAll(/\[([^=]+)="([^"]+)"\]/g)];
        return this.children.find(child => child.tagName === 'BUTTON'
          && attributes.every(([, key, value]) => child.attrs[key] === value)) ?? null;
      },
      fire(type, extra = {}) {
        const event = { target: this, cancelable: true, detail: 0,
          preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...extra };
        for (const listener of this.listeners[type] ?? []) listener(event);
        return event;
      },
    };
    Object.defineProperty(el, 'firstChild', { get: () => el.children[0] ?? null });
    return el;
  };
  return { doc, layer: doc.createElement('div') };
}
