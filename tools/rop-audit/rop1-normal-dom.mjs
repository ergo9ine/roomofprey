// Platform-only DOM and RAF adapters for the actual module host.
// Promoted from the reviewed normal-menu and ID6 platform helpers; no game imports.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const inputNodeIds = new WeakMap();
let nextInputNodeId = 0;
export function inputNodeInfo(doc, node) {
  if (!node) return null;
  if (!inputNodeIds.has(node)) inputNodeIds.set(node, ++nextInputNodeId);
  return { node_id: inputNodeIds.get(node), tag: node === doc ? '#document' : node.tagName ?? null,
    id: node.id ?? null, control: node.getAttribute?.('data-control') ?? null,
    menu_action: node.getAttribute?.('data-menu-action') ?? null,
    disabled: Boolean(node.disabled || node.getAttribute?.('disabled') != null),
    connected: node === doc || node.isConnected === true, active: doc.activeElement === node };
}
const disabledOrInert = node => {
  for (let n = node; n?.tagName; n = n._parent) {
    if (n.getAttribute?.('inert') != null) return 'inert';
    if (n === node && (n.disabled || n.getAttribute?.('disabled') != null)) return 'disabled';
  }
  return null;
};
// Bounded keyboard platform adapter. No GameSession/app actions are called here.
// The default activation belongs to the original keydown BUTTON, never a new
// focus target selected by a handler. Only Enter-on-keydown is supplied; Space
// activation, OS trusted input, links, forms and browser navigation are NOT modelled.
export function dispatchFocusedKey(doc, spec, observe = () => {}) {
  assert.ok(['keydown', 'keyup'].includes(spec.type));
  const target = doc.activeElement ?? doc.body;
  assert.ok(target && target.isConnected === true, 'Focused keyboard target must be connected');
  const before = inputNodeInfo(doc, target);
  const event = { type: spec.type, key: spec.key, code: spec.code, target, bubbles: true, cancelable: true,
    repeat: spec.repeat === true, ctrlKey: spec.ctrlKey === true, altKey: spec.altKey === true,
    metaKey: spec.metaKey === true, isComposing: spec.isComposing === true };
  observe({ phase: 'keyboard-before', type: spec.type, key: spec.key, target: before, active: inputNodeInfo(doc, doc.activeElement) });
  target.dispatchEvent(event);
  let reason = 'not-enter-keydown', activated = false;
  if (spec.type === 'keydown' && spec.key === 'Enter' && spec.code === 'Enter') {
    reason = event.defaultPrevented ? 'prevented' : event.ctrlKey || event.altKey || event.metaKey || event.isComposing ? 'modified-or-composing'
      : event.repeat ? 'repeat' : target.tagName !== 'BUTTON' ? 'not-button'
        : target.isConnected !== true ? 'original-target-disconnected' : disabledOrInert(target) ?? 'activate';
    if (reason === 'activate') {
      activated = true;
      observe({ phase: 'default-enter-click-before', target: inputNodeInfo(doc, target), active: inputNodeInfo(doc, doc.activeElement) });
      target.dispatchEvent({ type: 'click', target, bubbles: true, cancelable: true, detail: 0, button: 0, buttons: 0 });
      observe({ phase: 'default-enter-click-after', target: inputNodeInfo(doc, target), active: inputNodeInfo(doc, doc.activeElement) });
    }
  }
  const result = { type: spec.type, key: spec.key, code: spec.code, target: before,
    active_after: inputNodeInfo(doc, doc.activeElement), original_target_after: inputNodeInfo(doc, target),
    defaultPrevented: Boolean(event.defaultPrevented), default_activation: { activated, reason, keydown_target: before } };
  observe({ phase: 'keyboard-after', ...result });
  return result;
}

// Conventional DOM platform operations only; no gameplay/controller operations.
// The actual mounted menu controls still run their original code and listeners.
export function enhanceDom(env, observe = () => {}) {
  const E = env.support.El, doc = env.dom.document, prototype = E.prototype;
  const matches = (node, selector) => selector.split(',').some(part => {
    const s = part.trim(); assert.ok(s && !/[ >+~:]/.test(s), `Unsupported DOM selector ${s}`);
    const m = /^(\w+)?(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)(?:=["']?([^"'\]]+)["']?)?\])?$/.exec(s);
    assert.ok(m, `Unsupported DOM selector ${s}`);
    return (!m[1] || node.tagName === m[1].toUpperCase()) && (!m[2] || node.id === m[2])
      && (!m[3] || String(node.className).split(/\s+/).includes(m[3]))
      && (!m[4] || (m[5] === undefined ? node.getAttribute(m[4]) !== null : node.getAttribute(m[4]) === m[5]));
  });
  const walk = node => (node.children ?? []).flatMap(child => [child, ...walk(child)]);
  let focused = null;
  const retireFocus = subtree => {
    if (!focused || !(subtree === focused || walk(subtree).includes(focused))) return;
    const old = inputNodeInfo(doc, focused); focused = null;
    observe({ phase: 'focus-retired-by-removal', removed_subtree: inputNodeInfo(doc, subtree), previous_focus: old });
  };
  Object.assign(prototype, {
    setAttribute(k, v) { this._attrs.set(k, String(v)); if (k === 'id') this.id = String(v); if (k === 'class') this.className = String(v); },
    getAttribute(k) { return k === 'id' && this.id ? this.id : k === 'class' && this.className ? this.className : this._attrs.get(k) ?? null; },
    append(...nodes) { for (const node of nodes) { assert.ok(node && typeof node === 'object');
      if (node._parent) node._parent.removeChild(node);
      this.children.push(node); node._parent = this; } },
    appendChild(node) { this.append(node); return node; },
    removeChild(node) { const at = this.children.indexOf(node); assert.ok(at >= 0); retireFocus(node);
      this.children.splice(at, 1); node._parent = null; return node; },
    replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); },
    remove() { this._parent?.removeChild(this); },
    contains(node) { return node === this || walk(this).includes(node); },
    querySelectorAll(selector) { return walk(this).filter(node => matches(node, selector)); },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; },
    closest(selector) { for (let n = this; n?.tagName; n = n._parent) if (matches(n, selector)) return n; return null; },
    focus() { if (this.isConnected !== true || disabledOrInert(this)) {
      observe({ phase: 'focus-refused', target: inputNodeInfo(doc, this) }); return; }
      focused = this; observe({ phase: 'focus', target: inputNodeInfo(doc, this) }); },
    blur() { if (focused === this) { const old = inputNodeInfo(doc, this); focused = null;
      observe({ phase: 'blur', target: old }); } },
    removeAttribute(name) { this._attrs.delete(name); },
    dispatchEvent(event) {
      event.target ??= this; event.currentTarget = this; event.preventDefault ??= function () { this.defaultPrevented = true; };
      event.stopPropagation = function () { this.propagationStopped = true; };
      event.stopImmediatePropagation = function () { this.propagationStopped = true; this.immediateStopped = true; };
      // DOM event propagation uses the dispatch-start ancestor path, even if
      // a listener removes its target. Default activation still rechecks the
      // original target's live connectivity after propagation completes.
      const eventPath = [];
      for (let node = this; node; node = node._parent) eventPath.push(node);
      for (const node of eventPath) {
        event.currentTarget = node;
        for (const [listenerIndex, listener] of [...(node._listeners ?? [])].entries()) if (listener.type === event.type) {
          const identity = { type: event.type, key: event.key ?? null, current_target: inputNodeInfo(doc, node),
            target: inputNodeInfo(doc, event.target), listener_index: listenerIndex, listener_sha256: sha(String(listener.fn)) };
          observe({ phase: 'listener-before', ...identity, defaultPrevented: Boolean(event.defaultPrevented), active: inputNodeInfo(doc, doc.activeElement) });
          try { listener.fn.call(node, event); }
          finally { observe({ phase: 'listener-after', ...identity, defaultPrevented: Boolean(event.defaultPrevented), active: inputNodeInfo(doc, doc.activeElement) }); }
          if (event.immediateStopped) break;
        }
        if (event.bubbles === false || event.propagationStopped) break;
      }
      return event.defaultPrevented !== true;
    },
  });
  Object.defineProperty(prototype, 'innerHTML', { configurable: true,
    get() { return this._html ?? ''; },
    set(value) { assert.equal(String(value), '', 'Nonempty HTML parsing outside this bounded DOM adapter');
      this.replaceChildren(); this._html = ''; } });
  for (const [name, get] of Object.entries({ firstChild() { return this.children[0] ?? null; },
    lastChild() { return this.children.at(-1) ?? null; }, ownerDocument() { return doc; },
    childNodes() { return this.children; }, parentElement() { return this._parent?.tagName ? this._parent : null; },
    isConnected() { let n = this; while (n && n !== doc) n = n._parent; return n === doc; },
    dataset() { return new Proxy({}, { get: (_, k) => this.getAttribute('data-' + String(k).replace(/[A-Z]/g, x => '-' + x.toLowerCase())),
      set: (_, k, v) => { this.setAttribute('data-' + String(k).replace(/[A-Z]/g, x => '-' + x.toLowerCase()), v); return true; } }); },
    classList() { const node = this; return { contains: x => String(node.className).split(/\s+/).includes(x),
      add(...xs) { node.className = [...new Set([...String(node.className).split(/\s+/), ...xs])].filter(Boolean).join(' '); },
      remove(...xs) { node.className = String(node.className).split(/\s+/).filter(x => !xs.includes(x)).join(' '); },
      toggle(x, force) { const has = this.contains(x), on = force === undefined ? !has : force; on ? this.add(x) : this.remove(x); return on; } }; },
  })) Object.defineProperty(prototype, name, { configurable: true, get });
  const originalCreate = doc.createElement.bind(doc);
  doc.createElement = tag => { const element = originalCreate(tag);
    // Canvas receives copied prototype descriptors in the existing raster host.
    element.style.setProperty = function (k, v) { this[k] = String(v); };
    element.style.removeProperty = function (k) { delete this[k]; };
    return element; };
  doc.createTextNode = text => { const n = doc.createElement('span'); n.nodeType = 3; n.textContent = String(text); return n; };
  doc._listeners = []; doc._parent = null;
  doc.addEventListener = prototype.addEventListener; doc.removeEventListener = prototype.removeEventListener;
  doc.dispatchEvent = prototype.dispatchEvent;
  doc.body = doc.createElement('body'); doc.body._parent = doc;
  doc.documentElement = doc.body;
  Object.defineProperty(doc, 'activeElement', { configurable: true, get() { return focused ?? doc.body; } });
  doc.querySelectorAll = selector => doc.body.querySelectorAll(selector);
  doc.querySelector = selector => doc.body.querySelector(selector);
  doc.getElementById = id => walk(doc.body).find(node => node.id === id) ?? null;
  return { create(tag, id, parent = doc.body) { const node = doc.createElement(tag); node.id = id; parent.append(node); return node; }, walk };
}

export function enhanceNormalDom(env,observe=()=>{}) {
  const dom=enhanceDom(env,observe),doc=env.dom.document,win=env.dom.window,P=env.support.El.prototype;
  const captures=new Map();
  const options=x=>typeof x==='boolean'?{capture:x}:x??{};
  function addEventListener(type,fn,opts={}) {
    assert.equal(typeof fn,'function');const o=options(opts);this._listeners??=[];
    if(o.signal?.aborted)return;
    if(this._listeners.some(x=>x.type===type&&x.fn===fn&&Boolean(x.capture)===Boolean(o.capture)))return;
    const row={type,fn,capture:o.capture===true,once:o.once===true,passive:o.passive===true,signal:o.signal??null};
    this._listeners.push(row);
    if(o.signal)o.signal.addEventListener('abort',()=>{this._listeners=this._listeners.filter(x=>x!==row);},{once:true});
    observe({phase:'listener-registered',type,capture:row.capture,once:row.once,signal:Boolean(row.signal),target:inputNodeInfo(doc,this),sha256:sha(String(fn))});
  }
  function removeEventListener(type,fn,opts={}) {
    const capture=options(opts).capture===true;
    this._listeners=(this._listeners??[]).filter(x=>!(x.type===type&&x.fn===fn&&Boolean(x.capture)===capture));
  }
  function dispatchEvent(event) {
    assert.ok(event&&typeof event.type==='string');
    let target=this;
    if(['pointerup','pointercancel','pointermove'].includes(event.type)&&captures.has(event.pointerId))target=captures.get(event.pointerId);
    // This bounded CPU DOM has no browser lostpointercapture implementation.
    // A retired capture cannot silently receive successful recorded input.
    if(target!==this)assert.equal(target.isConnected,true,'Retired pointer capture target; no implicit retargeting');
    event.target=target;event.currentTarget=null;event.eventPhase=0;
    event.defaultPrevented=Boolean(event.defaultPrevented);event.propagationStopped=false;event.immediateStopped=false;
    let passive=false;
    event.preventDefault=function(){if(this.cancelable!==false&&!passive)this.defaultPrevented=true;};
    event.stopPropagation=function(){this.propagationStopped=true;};
    event.stopImmediatePropagation=function(){this.propagationStopped=true;this.immediateStopped=true;};
    const path=[];for(let n=target;n;n=n._parent){assert.ok(!path.includes(n),'Cyclic event ancestry');path.push(n);}
    event.composedPath=()=>[...path];
    const call=(node,capture,phase)=>{
      event.currentTarget=node;event.eventPhase=phase;
      for(const row of [...(node._listeners??[])]) {
        if(row.type!==event.type||Boolean(row.capture)!==capture||row.signal?.aborted||!node._listeners.includes(row))continue;
        if(row.once)node._listeners=node._listeners.filter(x=>x!==row);
        passive=row.passive;
        const identity={type:event.type,key:event.key??null,event_phase:phase,capture,current_target:inputNodeInfo(doc,node),target:inputNodeInfo(doc,target),listener_sha256:sha(String(row.fn))};
        observe({phase:'listener-before',...identity,defaultPrevented:event.defaultPrevented});
        try{row.fn.call(node,event);}finally{passive=false;observe({phase:'listener-after',...identity,defaultPrevented:event.defaultPrevented});}
        if(event.immediateStopped)break;
      }
    };
    try {
      for(const node of path.slice(1).reverse()){call(node,true,1);if(event.propagationStopped)break;}
      if(!event.propagationStopped){call(target,true,2);if(!event.immediateStopped)call(target,false,2);}
      if(event.bubbles!==false&&!event.propagationStopped)for(const node of path.slice(1)){call(node,false,3);if(event.propagationStopped)break;}
      return !event.defaultPrevented;
    } finally {
      if(['pointerup','pointercancel'].includes(event.type))captures.delete(event.pointerId);
      event.currentTarget=null;event.eventPhase=0;
    }
  }
  Object.assign(P,{addEventListener,removeEventListener,dispatchEvent,
    click(){if(this.disabled||this.getAttribute?.('disabled')!==null)return;this.dispatchEvent({type:'click',bubbles:true,cancelable:true,button:0,buttons:0,detail:0});},
    insertBefore(node,reference){if(reference===null||reference===undefined)return this.appendChild(node);
      assert.equal(reference._parent,this);if(node===reference)return node;if(node._parent)node._parent.removeChild(node);
      this.children.splice(this.children.indexOf(reference),0,node);node._parent=this;return node;},
    setPointerCapture(id){assert.ok(Number.isInteger(id)&&this.isConnected);captures.set(id,this);observe({phase:'pointer-capture-set',id,target:inputNodeInfo(doc,this)});},
    releasePointerCapture(id){if(captures.get(id)===this)captures.delete(id);},
    hasPointerCapture(id){return captures.get(id)===this;},
  });
  Object.defineProperty(P,'nextSibling',{configurable:true,get(){const list=this._parent?.children??[],i=list.indexOf(this);return i>=0?list[i+1]??null:null;}});
  for(const node of [doc,win])Object.assign(node,{addEventListener,removeEventListener,dispatchEvent});
  win._listeners=[];win._parent=null;doc._parent=win;
  const history=[];win.history={pushState(state,title,url){history.push({state:structuredClone(state),title,url});observe({phase:'platform-history-push',state,title,url});}};
  win.emit=(type,event={})=>win.dispatchEvent({type,bubbles:false,cancelable:true,...event});
  return {...dom,history,captureCount:()=>captures.size,clearCaptures:()=>captures.clear(),
    limits:['No trusted OS events/CSS hit testing/ShadowRoot retargeting.','Listener errors fail the audit instead of reporting-and-continuing as a browser.','Pointer capture is explicit for the bounded fixture; no synthetic compatibility click or implicit touch capture.','Back history sentinel is recorded only; no browser navigation is driven.']};
}

// One queue/clock for app context and imported MiniGameController. No direct
// frame/controller tick calls; only callbacks actually registered with RAF run.
export function createSharedFrameQueue({clock,observe=()=>{},ownershipObserve=null}) {
  assert.equal(typeof clock.now,'function');assert.equal(typeof clock.advance,'function');
  assert.ok(ownershipObserve===null||typeof ownershipObserve==='function','Optional metadata observer only');
  let ownershipIndex=0;
  const own=(kind,data={})=>{if(ownershipObserve)ownershipObserve(structuredClone({index:ownershipIndex++,kind,clock_ms:clock.now(),...data}));};
  let next=0;const pending=new Map();
  const request=(role,fn,ownership=null)=>{assert.ok(['app','imported-mini'].includes(role));assert.equal(typeof fn,'function');
    const retained=ownership===null?null:structuredClone(ownership),id=++next;
    pending.set(id,{role,fn});observe({kind:'raf-request',id,role,clock_ms:clock.now()});own('raf-request',{id,role,ownership:retained});return id;};
  const cancel=(id,ownership=null)=>{const retained=ownership===null?null:structuredClone(ownership),old=pending.get(id);
    pending.delete(id);observe({kind:'raf-cancel',id,role:old?.role??null,clock_ms:clock.now()});own('raf-cancel',{id,role:old?.role??null,ownership:retained});};
  function pulse(nextTime) {
    assert.ok(Number.isSafeInteger(nextTime)&&nextTime>clock.now());clock.advance(nextTime);
    const ids=[...pending.keys()],ran=[],cancelled=[];
    own('raf-pulse-begin',{started:ids});
    try {
      for(const id of ids){const row=pending.get(id);if(!row){cancelled.push(id);continue;}pending.delete(id);
        observe({kind:'raf-callback',id,role:row.role,clock_ms:nextTime});own('raf-callback',{id,role:row.role});row.fn(nextTime);ran.push({id,role:row.role});}
    } catch(error) {own('raf-pulse-failed',{started:ids,ran,cancelled,error:String(error?.stack??error)});throw error;}
    const value={clock_ms:nextTime,started:ids,ran,cancelled,pending:[...pending].map(([id,x])=>({id,role:x.role}))};
    own('raf-pulse-end',{started:ids,ran,cancelled,pending:value.pending});return value;
  }
  function installImportedGlobals(target=globalThis) {
    const keys=['requestAnimationFrame','cancelAnimationFrame'];const old=keys.map(k=>[k,Object.getOwnPropertyDescriptor(target,k)]);
    for(const[k,d]of old)assert.ok(d?d.configurable===true:Object.isExtensible(target),'RAF platform descriptor cannot be replaced: '+k);
    Object.defineProperty(target,keys[0],{configurable:true,value:fn=>request('imported-mini',fn)});
    Object.defineProperty(target,keys[1],{configurable:true,value:cancel});let restored=false;
    return ()=>{assert.equal(restored,false);for(const[k,d]of old)if(d)Object.defineProperty(target,k,d);else delete target[k];restored=true;};
  }
  return {appRequest:fn=>request('app',fn),cancel,pulse,installImportedGlobals,
    ownedRequest:(role,fn,receipt)=>{assert.ok(ownershipObserve,'Owned queue metadata must be enabled');assert.ok(receipt&&typeof receipt==='object');return request(role,fn,receipt);},
    ownedCancel:(id,receipt)=>{assert.ok(ownershipObserve,'Owned queue metadata must be enabled');assert.ok(receipt&&typeof receipt==='object');return cancel(id,receipt);},
    pending:()=>[...pending].map(([id,x])=>({id,role:x.role})),clear:()=>{own('raf-clear',{pending:[...pending].map(([id,x])=>({id,role:x.role}))});pending.clear();}};
}

export function assertFrameOwners(queue,c) {
  const rows=queue.pending();assert.equal(rows.filter(x=>x.role==='app').length,1,'Actual app loop generation');
  const mini=c.mg?.controller;const expected=mini&&!mini.destroyed&&mini.active&&!mini.finished&&mini._frameId!==null?1:0;
  assert.equal(rows.filter(x=>x.role==='imported-mini').length,expected,'Actual mounted mini RAF generation');
  if(expected)assert.ok(rows.some(x=>x.role==='imported-mini'&&x.id===mini._frameId));
  return {app:1,mini:expected};
}
