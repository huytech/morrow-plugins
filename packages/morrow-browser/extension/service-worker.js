let socket
let connectedTabId
let debuggerAttached = false
let bridgeEnabled = true
let reconnectTimer
let keepAliveTimer

const DEBUGGER_VERSION = '1.3'
const MAX_SNAPSHOT_NODES = 500
const INTERACTIVE_ROLES = new Set([
  'button', 'checkbox', 'combobox', 'link', 'listbox', 'menuitem', 'option', 'radio',
  'searchbox', 'slider', 'spinbutton', 'switch', 'tab', 'textbox', 'treeitem',
])
const CURSOR_SOURCE = `(() => {
  const CURSOR_ID = '__morrow_browser_cursor__';
  function ensureCursor() {
    let cursor = document.getElementById(CURSOR_ID);
    if (cursor) return cursor;
    if (!document.documentElement) return null;
    cursor = document.createElement('div');
    cursor.id = CURSOR_ID;
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('width', '30');
    svg.setAttribute('height', '36');
    svg.setAttribute('viewBox', '0 0 30 36');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNs, 'path');
    path.setAttribute('d', 'M3 2.5v25.2l6.5-6.1 4.3 10.3 5-2.1-4.4-10.1h9.1L3 2.5Z');
    path.setAttribute('fill', '#4D6BFE');
    path.setAttribute('stroke', 'white');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    const pulse = document.createElement('span');
    pulse.dataset.pulse = '';
    cursor.append(svg, pulse);
    Object.assign(cursor.style, {
      position: 'fixed', left: '12px', top: '12px', width: '30px', height: '36px',
      pointerEvents: 'none', zIndex: '2147483647', opacity: '0',
      filter: 'drop-shadow(0 3px 4px rgba(15,23,42,.45))',
      transform: 'translate(-4px, -3px)',
      transition: 'left 260ms cubic-bezier(.22,.8,.25,1), top 260ms cubic-bezier(.22,.8,.25,1), opacity 120ms ease'
    });
    Object.assign(pulse.style, {
      position: 'absolute', left: '1px', top: '1px', width: '18px', height: '18px',
      border: '3px solid rgba(77,107,254,.95)', borderRadius: '50%', opacity: '0'
    });
    document.documentElement.appendChild(cursor);
    return cursor;
  }
  globalThis.__morrowCursorMove = (x, y, clicked = false) => {
    const cursor = ensureCursor();
    if (!cursor) return;
    if (cursor.style.opacity !== '0') {
      const trail = document.createElement('span');
      Object.assign(trail.style, {
        position: 'fixed', left: cursor.style.left, top: cursor.style.top,
        width: '7px', height: '7px', borderRadius: '50%', background: 'rgba(77,107,254,.65)',
        pointerEvents: 'none', zIndex: '2147483646', transform: 'translate(-50%, -50%)'
      });
      document.documentElement.appendChild(trail);
      trail.animate([{ opacity: .75, transform: 'translate(-50%, -50%) scale(1)' }, { opacity: 0, transform: 'translate(-50%, -50%) scale(.2)' }], { duration: 420, easing: 'ease-out' }).finished.finally(() => trail.remove());
    }
    cursor.style.left = x + 'px';
    cursor.style.top = y + 'px';
    cursor.style.opacity = '1';
    if (clicked) {
      const pulse = cursor.querySelector('[data-pulse]');
      pulse.animate([{ opacity: .95, transform: 'scale(.35)' }, { opacity: 0, transform: 'scale(2.3)' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
      cursor.animate([{ transform: 'translate(-4px, -3px) scale(1)' }, { transform: 'translate(-4px, -3px) scale(.82)' }, { transform: 'translate(-4px, -3px) scale(1)' }], { duration: 220, easing: 'ease-out' });
    }
  };
  ensureCursor();
})();`

const DOM_RUNTIME_SOURCE = `(() => {
  if (globalThis.__morrowDomRuntime?.version === 1) return;
  const refs = new Map();
  let sequence = 0;
  let generation = 0;
  const interactiveRoles = new Set(['button','checkbox','combobox','link','listbox','menuitem','option','radio','searchbox','slider','spinbutton','switch','tab','textbox','treeitem']);
  const normalize = (value) => String(value ?? '').replace(/\\s+/g, ' ').trim();
  const visible = (element) => {
    if (!(element instanceof Element)) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return Boolean(rect.width && rect.height && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0);
  };
  const roleOf = (element) => {
    const explicit = normalize(element.getAttribute('role')).toLowerCase();
    if (explicit) return explicit;
    const tag = element.tagName.toLowerCase();
    if (tag === 'button') return 'button';
    if (tag === 'a' && element.hasAttribute('href')) return 'link';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'select') return element.multiple ? 'listbox' : 'combobox';
    if (tag === 'option') return 'option';
    if (tag === 'input') {
      const type = (element.getAttribute('type') || 'text').toLowerCase();
      if (type === 'checkbox') return 'checkbox';
      if (type === 'radio') return 'radio';
      if (type === 'range') return 'slider';
      if (['button','submit','reset','image'].includes(type)) return 'button';
      if (type === 'search') return 'searchbox';
      return 'textbox';
    }
    return '';
  };
  const nameOf = (element) => {
    const aria = normalize(element.getAttribute('aria-label'));
    if (aria) return aria;
    const labelledBy = normalize(element.getAttribute('aria-labelledby'));
    if (labelledBy) {
      const text = labelledBy.split(/\\s+/).map((id) => normalize(document.getElementById(id)?.innerText || document.getElementById(id)?.textContent)).filter(Boolean).join(' ');
      if (text) return text;
    }
    const labels = element.labels ? Array.from(element.labels).map((label) => normalize(label.innerText || label.textContent)).filter(Boolean).join(' ') : '';
    return labels || normalize(element.getAttribute('alt')) || normalize(element.getAttribute('title')) || normalize(element.innerText || element.textContent).slice(0, 240);
  };
  const isInteractive = (element, role) => interactiveRoles.has(role) || element.matches('button,a[href],input,textarea,select,summary,[contenteditable="true"],[tabindex]');
  const register = (element) => {
    for (const [ref, candidate] of refs) if (candidate === element) return ref;
    const ref = 'dom' + generation + '_' + (++sequence);
    refs.set(ref, element);
    return ref;
  };
  const describe = (element) => {
    const role = roleOf(element);
    const rect = element.getBoundingClientRect();
    const name = nameOf(element);
    const text = normalize(element.innerText || element.textContent).slice(0, 240);
    const disabled = Boolean(element.disabled || element.getAttribute('aria-disabled') === 'true');
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const hit = document.elementFromPoint(center.x, center.y);
    const obscured = Boolean(hit && hit !== element && !element.contains(hit));
    return {
      ref: register(element), tag: element.tagName.toLowerCase(), role,
      ...(name ? { name } : {}), ...(text && text !== name ? { text } : {}),
      ...(element.getAttribute('aria-label') ? { label: normalize(element.getAttribute('aria-label')) } : {}),
      ...(element.getAttribute('placeholder') ? { placeholder: normalize(element.getAttribute('placeholder')) } : {}),
      ...(element.getAttribute('data-testid') ? { testId: normalize(element.getAttribute('data-testid')) } : {}),
      ...(element.getAttribute('href') ? { href: element.href } : {}),
      ...(typeof element.value === 'string' ? { value: element.value.slice(0, 240) } : {}),
      interactive: isInteractive(element, role), visible: visible(element), enabled: !disabled, obscured,
      actionable: visible(element) && !disabled && !obscured,
      rect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      ...(element.getAttribute('aria-selected') != null ? { selected: element.getAttribute('aria-selected') === 'true' } : {}),
      ...(element.getAttribute('aria-expanded') != null ? { expanded: element.getAttribute('aria-expanded') === 'true' } : {}),
      ...(element.checked !== undefined ? { checked: Boolean(element.checked) } : {})
    };
  };
  const matches = (element, options) => {
    if (!visible(element)) return false;
    const role = roleOf(element);
    const name = nameOf(element);
    const text = normalize(element.innerText || element.textContent).slice(0, 240);
    const label = normalize(element.getAttribute('aria-label'));
    const placeholder = normalize(element.getAttribute('placeholder'));
    const testId = normalize(element.getAttribute('data-testid'));
    if (options.interactiveOnly !== false && !isInteractive(element, role)) return false;
    const compare = (actual, expected) => {
      if (!expected) return true;
      const left = normalize(actual).toLocaleLowerCase();
      const right = normalize(expected).toLocaleLowerCase();
      return options.exact === false ? left.includes(right) : left === right;
    };
    return compare(role, options.role) && compare(name, options.name) && compare(text || name, options.text) &&
      compare(label, options.label) && compare(placeholder, options.placeholder) && compare(testId, options.testId);
  };
  const allElements = (root = document.body) => Array.from(root?.querySelectorAll?.('*') ?? []).filter((element) => element.id !== '__morrow_browser_cursor__' && !element.closest('#__morrow_browser_cursor__'));
  globalThis.__morrowDomRuntime = {
    version: 1,
    snapshot(options = {}) {
      const requestedRoot = options.rootRef ? refs.get(options.rootRef) : undefined;
      const rootRefStale = Boolean(options.rootRef && (!requestedRoot || !requestedRoot.isConnected));
      const root = rootRefStale ? document.body : requestedRoot || document.body;
      refs.clear(); sequence = 0; generation += 1;
      const max = Math.max(1, Math.min(500, Number(options.max) || 250));
      const nodes = [];
      for (const element of allElements(root)) {
        if (!visible(element)) continue;
        const descriptor = describe(element);
        const meaningfulText = Boolean(descriptor.name || descriptor.text) && element.children.length === 0;
        const meaningfulContainer = Boolean(descriptor.testId || element.hasAttribute('role') || element.hasAttribute('aria-label'));
        if (options.interactiveOnly !== false ? !descriptor.interactive : !descriptor.interactive && !meaningfulText && !meaningfulContainer) continue;
        nodes.push(descriptor);
        if (nodes.length >= max) break;
      }
      return {
        url: location.href,
        title: document.title,
        nodes,
        truncated: nodes.length >= max,
        ...(rootRefStale ? { rootRefRecovered: true, requestedRootRef: options.rootRef } : {})
      };
    },
    locate(options = {}) {
      const max = Math.max(1, Math.min(50, Number(options.limit) || 25));
      const found = [];
      const root = options.withinRef ? refs.get(options.withinRef) : document.body;
      if (!root) throw new Error('DOM scope ref is stale. Take a fresh browser_dom_snapshot.');
      for (const element of allElements(root)) {
        if (!matches(element, options)) continue;
        found.push(describe(element));
        if (found.length >= max) break;
      }
      return { count: found.length, matches: found, truncated: found.length >= max };
    },
    inspect(ref) {
      const element = refs.get(ref);
      if (!element || !element.isConnected) throw new Error('DOM ref is stale. Take a fresh browser_dom_snapshot.');
      return describe(element);
    },
    point(ref, scroll = true) {
      const element = refs.get(ref);
      if (!element || !element.isConnected) throw new Error('DOM ref is stale. Take a fresh browser_dom_snapshot.');
      if (scroll) element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const descriptor = describe(element);
      return { ...descriptor, x: descriptor.rect.x + descriptor.rect.width / 2, y: descriptor.rect.y + descriptor.rect.height / 2 };
    },
    focus(ref) {
      const element = refs.get(ref);
      if (!element || !element.isConnected) throw new Error('DOM ref is stale. Take a fresh browser_dom_snapshot.');
      element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      element.focus();
      return describe(element);
    },
    click(ref) {
      const element = refs.get(ref);
      if (!element || !element.isConnected) throw new Error('DOM ref is stale. Take a fresh browser_dom_snapshot.');
      element.click();
      return describe(element);
    },
    drag(fromRef, toRef) {
      const source = refs.get(fromRef);
      const target = refs.get(toRef);
      if (!source?.isConnected || !target?.isConnected) throw new Error('DOM drag ref is stale. Take a fresh browser_dom_snapshot.');
      const dataTransfer = new DataTransfer();
      source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer }));
      target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer }));
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer }));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
      source.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer }));
      return { source: describe(source), target: describe(target) };
    },
    scroll(ref, amount) {
      const source = refs.get(ref);
      if (!source || !source.isConnected) throw new Error('DOM ref is stale. Take a fresh browser_dom_snapshot.');
      const canScroll = (element) => element.scrollHeight > element.clientHeight + 1 && /(auto|scroll|overlay)/.test(getComputedStyle(element).overflowY);
      const candidates = [];
      for (let element = source; element; element = element.parentElement) candidates.push(element);
      candidates.push(...Array.from(source.querySelectorAll('*')));
      const target = candidates.find(canScroll) || candidates.find((element) => element.scrollHeight > element.clientHeight + 1);
      if (!target) return { moved: false, reason: 'No scrollable element found' };
      const before = target.scrollTop;
      target.scrollBy({ top: amount, behavior: 'instant' });
      const after = target.scrollTop;
      return { moved: before !== after, before, after, max: Math.max(0, target.scrollHeight - target.clientHeight), target: describe(target) };
    }
  };
})();`

function debuggee() {
  if (!connectedTabId) throw new Error('No Chrome tab is connected')
  return { tabId: connectedTabId }
}

function send(method, params = {}) {
  if (!debuggerAttached) throw new Error('Chrome debugger is not attached to the selected tab')
  return chrome.debugger.sendCommand(debuggee(), method, params)
}

function stopKeepAlive() {
  clearInterval(keepAliveTimer)
  keepAliveTimer = undefined
}

function startKeepAlive() {
  stopKeepAlive()
  keepAliveTimer = setInterval(() => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'heartbeat', timestamp: Date.now() }))
  }, 20_000)
}

function waitForSocketOpen() {
  return new Promise((resolve, reject) => {
    if (socket?.readyState === WebSocket.OPEN) return resolve()
    const timeout = setTimeout(() => reject(new Error('Timed out connecting to Morrow')), 5_000)
    socket?.addEventListener('open', () => { clearTimeout(timeout); resolve() }, { once: true })
    socket?.addEventListener('error', () => {
      clearTimeout(timeout)
      reject(new Error('Could not connect. Check that the Morrow Browser plugin is enabled.'))
    }, { once: true })
  })
}

function popupMessage() {
  if (!bridgeEnabled) return 'Automatic bridge connection disabled'
  if (!connectedTabId) {
    return socket?.readyState === WebSocket.OPEN
      ? 'Connected to Morrow; agent may open or select a tab'
      : 'Waiting for Morrow; agent may open or select a tab after connection'
  }
  if (!debuggerAttached) return `Tab ${connectedTabId} selected; debugger detached`
  if (socket?.readyState === WebSocket.OPEN) return `Connected to tab ${connectedTabId}`
  return `Tab ${connectedTabId} selected; waiting for Morrow`
}

function popupStatus() {
  const message = popupMessage()
  if (!bridgeEnabled) return { state: 'disabled', message }
  if (socket?.readyState === WebSocket.OPEN && debuggerAttached && connectedTabId) return { state: 'connected', message, tabId: connectedTabId }
  if (socket?.readyState === WebSocket.OPEN) return { state: 'connected', message }
  if (connectedTabId) return { state: 'selected', message, tabId: connectedTabId }
  return { state: 'waiting', message }
}

async function attachDebugger(tabId) {
  if (debuggerAttached && connectedTabId === tabId) return
  if (debuggerAttached) await detachDebugger()
  connectedTabId = tabId
  await chrome.debugger.attach({ tabId }, DEBUGGER_VERSION)
  debuggerAttached = true
  try {
    await Promise.all([
      send('DOM.enable'),
      send('Runtime.enable'),
      send('Page.enable'),
      send('Accessibility.enable'),
    ])
    await send('Page.addScriptToEvaluateOnNewDocument', { source: CURSOR_SOURCE })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: DOM_RUNTIME_SOURCE })
    await send('Runtime.evaluate', { expression: CURSOR_SOURCE })
    await send('Runtime.evaluate', { expression: DOM_RUNTIME_SOURCE })
  } catch (error) {
    await detachDebugger()
    throw error
  }
}

function isControllableUrl(url) {
  return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://') || url === 'about:blank')
}

async function listTabs() {
  const tabs = await chrome.tabs.query({})
  return {
    selectedTabId: connectedTabId,
    tabs: tabs
      .filter((tab) => tab.id && isControllableUrl(tab.url))
      .map((tab) => ({
        tabId: tab.id,
        windowId: tab.windowId,
        active: Boolean(tab.active),
        selected: tab.id === connectedTabId,
        lastAccessed: tab.lastAccessed,
        title: tab.title,
        url: tab.url,
      })),
  }
}

async function findTab(query, shouldSelect = true) {
  const needle = String(query).trim().toLocaleLowerCase()
  if (!needle) throw new Error('Tab search query is required')
  const tokens = needle.split(/\s+/).filter(Boolean)
  const { tabs } = await listTabs()
  const matches = tabs
    .map((tab) => {
      const title = String(tab.title ?? '').toLocaleLowerCase()
      const url = String(tab.url ?? '').toLocaleLowerCase()
      let hostname = ''
      try { hostname = new URL(tab.url).hostname.toLocaleLowerCase() } catch { /* Invalid or blank URL. */ }
      let score = 0
      if (title === needle) score += 100
      if (url === needle) score += 100
      if (hostname === needle) score += 90
      if (title.startsWith(needle)) score += 55
      if (title.includes(needle)) score += 40
      if (url.includes(needle)) score += 30
      const tokenHits = tokens.filter((token) => title.includes(token) || url.includes(token)).length
      if (tokens.length && tokenHits === tokens.length) score += 25 + tokenHits
      else score += tokenHits * 3
      if (tab.selected) score += 8
      return { ...tab, score }
    })
    .filter((tab) => tab.score > 0)
    .sort((left, right) => right.score - left.score || (right.lastAccessed ?? 0) - (left.lastAccessed ?? 0))
  if (!matches.length) return { found: false, query, matches: [] }
  const best = matches[0]
  if (shouldSelect) await selectTab(best.tabId)
  return { found: true, query, selected: Boolean(shouldSelect), best, matches: matches.slice(0, 10) }
}

async function autoSelectActiveTab() {
  if (connectedTabId && debuggerAttached) return connectedTabId
  const activeTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  const candidate = activeTabs.find((tab) => tab.id && isControllableUrl(tab.url))
    ?? (await chrome.tabs.query({ active: true })).find((tab) => tab.id && isControllableUrl(tab.url))
  if (!candidate?.id) throw new Error('No controllable Chrome tab is available. Open a web page or use browser_open_tab.')
  await attachDebugger(candidate.id)
  return candidate.id
}

async function selectTab(tabId) {
  const tab = await chrome.tabs.get(tabId)
  if (!isControllableUrl(tab.url)) throw new Error(`Tab ${tabId} cannot be controlled: ${tab.url ?? 'unknown URL'}`)
  await attachDebugger(tabId)
  return { selected: true, tabId, title: tab.title, url: tab.url }
}

async function openTab(url, background = false) {
  const tab = await chrome.tabs.create({ url, active: !background })
  if (!tab.id) throw new Error('Chrome did not return an id for the new tab')
  await attachDebugger(tab.id)
  return { opened: true, selected: true, background: Boolean(background), tabId: tab.id, title: tab.title, url: tab.url ?? url }
}

async function closeTab(tabId) {
  const wasSelected = tabId === connectedTabId
  if (wasSelected) {
    await detachDebugger()
    connectedTabId = undefined
  }
  await chrome.tabs.remove(tabId)
  return { closed: true, tabId, selectedTabClosed: wasSelected }
}

async function detachDebugger() {
  if (!connectedTabId || !debuggerAttached) {
    debuggerAttached = false
    return
  }
  const target = { tabId: connectedTabId }
  debuggerAttached = false
  try { await chrome.debugger.detach(target) } catch { /* Already detached or closed. */ }
}

function axValue(value) {
  return value?.value === undefined ? undefined : value.value
}

async function evaluateValue(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || 'Page script failed')
  return response.result?.value
}

async function callDom(method, ...args) {
  await evaluateValue(DOM_RUNTIME_SOURCE)
  return evaluateValue(`globalThis.__morrowDomRuntime[${JSON.stringify(method)}](...${JSON.stringify(args)})`)
}

async function snapshotDom(options = {}) {
  return callDom('snapshot', options)
}

async function snapshotAccessibility() {
  const tab = await chrome.tabs.get(connectedTabId)
  const { nodes = [] } = await send('Accessibility.getFullAXTree')
  const items = []
  for (const node of nodes) {
    if (node.ignored || !node.backendDOMNodeId) continue
    const role = String(axValue(node.role) ?? '')
    const name = String(axValue(node.name) ?? '')
    const value = axValue(node.value)
    const properties = {}
    for (const property of node.properties ?? []) {
      if (['disabled', 'checked', 'selected', 'expanded', 'focused'].includes(property.name)) {
        properties[property.name] = axValue(property.value)
      }
    }
    const hasProperties = Object.keys(properties).length > 0
    if (!role && !name && value === undefined && !hasProperties) continue
    if (['generic', 'group', 'none', 'application'].includes(role) && !name && value === undefined && !hasProperties) continue
    items.push({
      ref: `ax${node.backendDOMNodeId}`,
      role,
      ...(INTERACTIVE_ROLES.has(role) ? { interactive: true } : {}),
      ...(name ? { name } : {}),
      ...(value === undefined || value === '' ? {} : { value }),
      ...properties,
    })
    if (items.length >= MAX_SNAPSHOT_NODES) break
  }
  return { url: tab.url, title: tab.title, nodes: items, truncated: items.length >= MAX_SNAPSHOT_NODES }
}

function resolveRef(ref) {
  const match = /^ax(\d+)$/.exec(String(ref))
  if (!match) throw new Error(`Invalid element ref: ${ref}. Run browser_snapshot again.`)
  return Number(match[1])
}

async function callOnNode(backendNodeId, functionDeclaration, args = []) {
  const resolved = await send('DOM.resolveNode', { backendNodeId })
  const objectId = resolved?.object?.objectId
  if (!objectId) throw new Error('Element is no longer available. Run browser_snapshot again.')
  try {
    const response = await send('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration,
      arguments: args.map((value) => ({ value })),
      returnByValue: true,
      awaitPromise: true,
    })
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.text || 'Page script failed')
    return response.result?.value
  } finally {
    await send('Runtime.releaseObject', { objectId }).catch(() => {})
  }
}

async function elementCenter(backendNodeId) {
  return callOnNode(backendNodeId, `function () {
    const source = this.nodeType === Node.ELEMENT_NODE ? this : this.parentElement;
    if (!source) throw new Error('Element is not attached');
    const selector = 'button, a[href], input, textarea, select, summary, [role="button"], [role="link"], [role="tab"], [role="treeitem"], [role="menuitem"], [role="checkbox"], [role="radio"], [role="switch"], [tabindex]';
    const target = source.closest(selector) || source;
    target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) throw new Error('Element has no visible box');
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    return {
      x, y,
      tag: target.tagName?.toLowerCase(),
      role: target.getAttribute?.('role'),
      label: target.getAttribute?.('aria-label') || target.innerText?.trim().slice(0, 160) || '',
      disabled: Boolean(target.disabled || target.getAttribute?.('aria-disabled') === 'true'),
      obscured: Boolean(hit && hit !== target && !target.contains(hit)),
      hitTag: hit?.tagName?.toLowerCase(),
      hitLabel: hit?.getAttribute?.('aria-label') || hit?.innerText?.trim().slice(0, 80) || ''
    };
  }`)
}

async function inspectElement(backendNodeId) {
  return callOnNode(backendNodeId, `function () {
    const source = this.nodeType === Node.ELEMENT_NODE ? this : this.parentElement;
    if (!source) throw new Error('Element is not attached');
    const selector = 'button, a[href], input, textarea, select, summary, [role="button"], [role="link"], [role="tab"], [role="treeitem"], [role="menuitem"], [role="checkbox"], [role="radio"], [role="switch"], [tabindex]';
    const target = source.closest(selector) || source;
    const rect = target.getBoundingClientRect();
    const style = getComputedStyle(target);
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = rect.width && rect.height ? document.elementFromPoint(x, y) : null;
    const disabled = Boolean(target.disabled || target.getAttribute?.('aria-disabled') === 'true');
    const visible = Boolean(rect.width && rect.height && style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0);
    const obscured = Boolean(visible && hit && hit !== target && !target.contains(hit));
    return {
      tag: target.tagName?.toLowerCase(),
      role: target.getAttribute?.('role'),
      label: target.getAttribute?.('aria-label') || target.innerText?.trim().slice(0, 160) || '',
      visible,
      enabled: !disabled,
      obscured,
      actionable: visible && !disabled && !obscured,
      rect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      hit: obscured ? {
        tag: hit?.tagName?.toLowerCase(),
        label: hit?.getAttribute?.('aria-label') || hit?.innerText?.trim().slice(0, 80) || ''
      } : undefined
    };
  }`)
}

async function inspectRef(ref) {
  return String(ref).startsWith('dom') ? callDom('inspect', ref) : inspectElement(resolveRef(ref))
}

async function observeCompact() {
  const tab = await chrome.tabs.get(connectedTabId)
  const { nodes = [] } = await send('Accessibility.getFullAXTree')
  const state = nodes
    .filter((node) => !node.ignored && node.backendDOMNodeId)
    .map((node) => {
      const properties = Object.fromEntries((node.properties ?? [])
        .filter((property) => ['focused', 'selected', 'checked', 'expanded'].includes(property.name))
        .map((property) => [property.name, axValue(property.value)]))
      return {
        ref: `ax${node.backendDOMNodeId}`,
        role: String(axValue(node.role) ?? ''),
        name: String(axValue(node.name) ?? ''),
        ...properties,
      }
    })
    .filter((node) => node.focused || node.selected || node.checked !== undefined || node.expanded !== undefined)
    .slice(0, 20)
  return { url: tab.url, title: tab.title, state }
}

async function locateElements({ role, name, text, label, placeholder, testId, withinRef, exact = true, interactiveOnly = true }) {
  const domResult = await callDom('locate', { role, name, text, label, placeholder, testId, withinRef, exact, interactiveOnly, limit: 25 })
  if (domResult.count > 0) {
    return {
      locator: { ...(role ? { role } : {}), ...(name ? { name } : {}), ...(text ? { text } : {}), ...(label ? { label } : {}), ...(placeholder ? { placeholder } : {}), ...(testId ? { testId } : {}), ...(withinRef ? { withinRef } : {}), exact: Boolean(exact), interactiveOnly: Boolean(interactiveOnly) },
      engine: 'dom',
      ...domResult,
    }
  }
  if (label || placeholder || testId || withinRef) {
    return {
      locator: { ...(role ? { role } : {}), ...(name ? { name } : {}), ...(text ? { text } : {}), ...(label ? { label } : {}), ...(placeholder ? { placeholder } : {}), ...(testId ? { testId } : {}), ...(withinRef ? { withinRef } : {}), exact: Boolean(exact), interactiveOnly: Boolean(interactiveOnly) },
      engine: 'dom',
      ...domResult,
    }
  }
  const needle = String(name ?? text ?? '').trim().toLocaleLowerCase()
  if (!role && !needle) throw new Error('Locator requires role, name, or text')
  const normalizedRole = role ? String(role).trim().toLocaleLowerCase() : ''
  const { nodes = [] } = await send('Accessibility.getFullAXTree')
  const rawMatches = nodes.filter((node) => {
    if (node.ignored || !node.backendDOMNodeId) return false
    const nodeRole = String(axValue(node.role) ?? '').toLocaleLowerCase()
    const nodeName = String(axValue(node.name) ?? '').trim().toLocaleLowerCase()
    if (normalizedRole && nodeRole !== normalizedRole) return false
    if (interactiveOnly && !INTERACTIVE_ROLES.has(nodeRole)) return false
    if (!needle) return true
    return exact ? nodeName === needle : nodeName.includes(needle)
  })
  const inspected = await Promise.all(rawMatches.slice(0, 25).map(async (node) => {
    const ref = `ax${node.backendDOMNodeId}`
    try {
      return {
        ref,
        role: String(axValue(node.role) ?? ''),
        name: String(axValue(node.name) ?? ''),
        ...(await inspectElement(node.backendDOMNodeId)),
      }
    } catch (error) {
      return { ref, role: String(axValue(node.role) ?? ''), name: String(axValue(node.name) ?? ''), actionable: false, error: error instanceof Error ? error.message : String(error) }
    }
  }))
  const unique = []
  const signatures = new Set()
  for (const match of inspected) {
    const rect = match.rect ?? {}
    const signature = [match.tag, match.role, match.label, Math.round(rect.x ?? -1), Math.round(rect.y ?? -1), Math.round(rect.width ?? -1), Math.round(rect.height ?? -1)].join('|')
    if (signatures.has(signature)) continue
    signatures.add(signature)
    unique.push(match)
  }
  return {
    locator: { ...(role ? { role } : {}), ...(name ? { name } : {}), ...(text ? { text } : {}), ...(label ? { label } : {}), ...(placeholder ? { placeholder } : {}), ...(testId ? { testId } : {}), ...(withinRef ? { withinRef } : {}), exact: Boolean(exact), interactiveOnly: Boolean(interactiveOnly) },
    engine: 'accessibility', count: unique.length,
    matches: unique,
    truncated: rawMatches.length > 25,
  }
}

async function clickLocator(locator) {
  const located = await locateElements(locator)
  if (located.count === 0) throw new Error('Locator matched no elements. Take a fresh browser_snapshot and rebuild the locator.')
  if (located.count > 1) throw new Error(`Locator is ambiguous: ${located.count} elements matched. Add a role or use an exact name.`)
  const match = located.matches[0]
  if (!match.actionable) throw new Error(`Locator target is not actionable${match.error ? `: ${match.error}` : ''}`)
  const result = await clickRef(match.ref)
  return { ...result, locator: located.locator }
}

async function fillLocator(locator, value, submit = false) {
  const located = await locateElements(locator)
  if (located.count === 0) throw new Error('Locator matched no elements. Take a fresh browser_dom_snapshot and rebuild the locator.')
  if (located.count > 1) throw new Error(`Locator is ambiguous: ${located.count} elements matched. Scope it with withinRef or add a stronger attribute.`)
  const match = located.matches[0]
  if (!match.actionable) throw new Error('Locator target is not actionable')
  const result = await typeInto(match.ref, value, submit)
  return { ...result, locator: located.locator, engine: located.engine }
}

async function dragRefs(fromRef, toRef, steps = 16) {
  const before = await observeCompact()
  const from = await inspectRef(fromRef)
  const to = await inspectRef(toRef)
  if (!from.visible || !from.enabled || from.obscured) throw new Error(`Drag source ${fromRef} is not actionable`)
  if (!to.visible || to.obscured) throw new Error(`Drag target ${toRef} is not visible or is obscured`)
  const start = { x: from.rect.x + from.rect.width / 2, y: from.rect.y + from.rect.height / 2 }
  const end = { x: to.rect.x + to.rect.width / 2, y: to.rect.y + to.rect.height / 2 }
  const path = Array.from({ length: Math.max(2, steps) }, (_, index) => {
    const progress = index / (Math.max(2, steps) - 1)
    const eased = progress * progress * (3 - 2 * progress)
    return { x: start.x + (end.x - start.x) * eased, y: start.y + (end.y - start.y) * eased }
  })
  const tab = await chrome.tabs.get(connectedTabId)
  if (String(fromRef).startsWith('dom') && String(toRef).startsWith('dom') && !tab.active) {
    await showCursor(start.x, start.y)
    await new Promise((resolve) => setTimeout(resolve, 160))
    await showCursor(start.x, start.y, true)
    await showCursor(end.x, end.y)
    await callDom('drag', fromRef, toRef)
    await new Promise((resolve) => setTimeout(resolve, 180))
    const observation = await observeCompact()
    return {
      dragged: true,
      changed: JSON.stringify(before) !== JSON.stringify(observation),
      method: 'dom-background',
      fromRef,
      toRef,
      points: path.length,
      source: { tag: from.tag, role: from.role, label: from.label },
      target: { tag: to.tag, role: to.role, label: to.label },
      observation,
    }
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: start.x, y: start.y, button: 'none', buttons: 0 })
  await showCursor(start.x, start.y)
  await new Promise((resolve) => setTimeout(resolve, 180))
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: start.x, y: start.y, button: 'left', buttons: 1, clickCount: 1 })
  await showCursor(start.x, start.y, true)
  let released = false
  let current = start
  try {
    for (const point of path.slice(1)) {
      current = point
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y, button: 'left', buttons: 1 })
      await showCursor(point.x, point.y)
      await new Promise((resolve) => setTimeout(resolve, 24))
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: end.x, y: end.y, button: 'left', buttons: 0, clickCount: 1 })
    released = true
  } finally {
    if (!released) {
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: current.x, y: current.y, button: 'left', buttons: 0, clickCount: 1 }).catch(() => {})
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 180))
  const observation = await observeCompact()
  return {
    dragged: true,
    changed: JSON.stringify(before) !== JSON.stringify(observation),
    method: 'cdp',
    fromRef,
    toRef,
    points: path.length,
    source: { tag: from.tag, role: from.role, label: from.label },
    target: { tag: to.tag, role: to.role, label: to.label },
    observation,
  }
}

async function clickRef(ref) {
  const before = await observeCompact()
  const isDomRef = String(ref).startsWith('dom')
  const point = isDomRef ? await callDom('point', ref, true) : await elementCenter(resolveRef(ref))
  if (point.disabled || point.enabled === false) throw new Error(`Element ${ref} is disabled`)
  if (point.obscured) throw new Error(`Element ${ref} is obscured by ${point.hitTag ?? point.hit?.tag ?? 'another element'} ${point.hitLabel ?? point.hit?.label ?? ''}`.trim())
  const tab = await chrome.tabs.get(connectedTabId)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y, button: 'none', buttons: 0 })
  const cursor = await showCursor(point.x, point.y)
  await new Promise((resolve) => setTimeout(resolve, 280))
  let method = 'cdp'
  if (isDomRef && !tab.active) {
    method = 'dom-background'
    await callDom('click', ref)
    await showCursor(point.x, point.y, true)
  } else {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1 })
    await showCursor(point.x, point.y, true)
    await new Promise((resolve) => setTimeout(resolve, 90))
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0, clickCount: 1 })
  }
  await new Promise((resolve) => setTimeout(resolve, 180))
  const observation = await observeCompact()
  return { clicked: true, changed: JSON.stringify(before) !== JSON.stringify(observation), method, ref, cursor, target: { tag: point.tag, role: point.role, label: point.label, x: point.x, y: point.y, rect: point.rect }, observation }
}

async function clickText(text, exact = false) {
  const needle = String(text).trim().toLocaleLowerCase()
  if (!needle) throw new Error('Click text is required')
  const { nodes = [] } = await send('Accessibility.getFullAXTree')
  const matches = nodes
    .filter((node) => !node.ignored && node.backendDOMNodeId)
    .map((node) => {
      const role = String(axValue(node.role) ?? '')
      const name = String(axValue(node.name) ?? '')
      const normalized = name.trim().toLocaleLowerCase()
      const isExact = normalized === needle
      const isMatch = exact ? isExact : normalized.includes(needle)
      let score = isExact ? 100 : isMatch ? 40 : 0
      if (INTERACTIVE_ROLES.has(role)) score += 30
      if (role === 'button' || role === 'tab' || role === 'treeitem' || role === 'link') score += 10
      return { node, role, name, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.name.length - right.name.length)
  if (!matches.length) throw new Error(`No accessibility element matched: ${text}`)
  const best = matches[0]
  const ref = `ax${best.node.backendDOMNodeId}`
  const result = await clickRef(ref)
  return { ...result, matched: { role: best.role, name: best.name }, candidates: matches.length }
}

async function showCursor(x, y, clicked = false) {
  const expression = `(() => {
    if (typeof globalThis.__morrowCursorMove !== 'function') ${CURSOR_SOURCE};
    globalThis.__morrowCursorMove(${JSON.stringify(x)}, ${JSON.stringify(y)}, ${JSON.stringify(clicked)});
    return Boolean(document.getElementById('__morrow_browser_cursor__'));
  })()`
  try {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || 'Cursor script failed')
    }
    return { shown: response.result?.value === true }
  } catch (error) {
    return { shown: false, error: error instanceof Error ? error.message : String(error) }
  }
}

const KEY_DEFINITIONS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
  PageUp: { key: 'PageUp', code: 'PageUp', windowsVirtualKeyCode: 33 },
  PageDown: { key: 'PageDown', code: 'PageDown', windowsVirtualKeyCode: 34 },
  Home: { key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 },
  End: { key: 'End', code: 'End', windowsVirtualKeyCode: 35 },
  Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
  Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 },
}

async function pressKey(keySpec) {
  const parts = String(keySpec).split('+')
  const keyName = parts.pop()
  const modifiers = parts.reduce((value, part) => value | ({ Alt: 1, Control: 2, Ctrl: 2, Meta: 4, Shift: 8 }[part] ?? 0), 0)
  const definition = KEY_DEFINITIONS[keyName] ?? (keyName.length === 1
    ? { key: keyName, text: modifiers ? undefined : keyName, windowsVirtualKeyCode: keyName.toUpperCase().charCodeAt(0) }
    : undefined)
  if (!definition) throw new Error(`Unsupported key: ${keySpec}`)
  const params = { ...definition, modifiers }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...params })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...params, text: undefined })
  return { pressed: keySpec }
}

async function typeInto(ref, text, submit) {
  if (String(ref).startsWith('dom')) await callDom('focus', ref)
  else await callOnNode(resolveRef(ref), `function () {
    this.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    this.focus();
  }`)
  await pressKey('Control+A')
  await send('Input.insertText', { text })
  if (submit) await pressKey('Enter')
  await new Promise((resolve) => setTimeout(resolve, 120))
  const target = await inspectRef(ref).catch(() => undefined)
  return { typed: text.length, submitted: Boolean(submit), ref, ...(target ? { target } : {}), observation: await observeCompact() }
}

async function scrollPage(ref, deltaY) {
  if (ref) {
    if (String(ref).startsWith('dom')) return { ref, deltaY, ...(await callDom('scroll', ref, deltaY)) }
    const result = await callOnNode(resolveRef(ref), `function (amount) {
      const source = this.nodeType === Node.ELEMENT_NODE ? this : this.parentElement;
      if (!source) throw new Error('Element is not attached');
      const canScroll = (element) => {
        const style = getComputedStyle(element);
        return element.scrollHeight > element.clientHeight + 1 && /(auto|scroll|overlay)/.test(style.overflowY);
      };
      const ancestors = [];
      for (let element = source; element; element = element.parentElement) ancestors.push(element);
      const descendants = Array.from(source.querySelectorAll('*'));
      const target = ancestors.find(canScroll) || descendants.find(canScroll) ||
        ancestors.find((element) => element.scrollHeight > element.clientHeight + 1) ||
        descendants.find((element) => element.scrollHeight > element.clientHeight + 1);
      if (!target) return { moved: false, reason: 'No scrollable element found' };
      const before = { left: target.scrollLeft, top: target.scrollTop };
      target.scrollBy({ top: amount, behavior: 'instant' });
      const after = { left: target.scrollLeft, top: target.scrollTop };
      return {
        before,
        after,
        max: { left: Math.max(0, target.scrollWidth - target.clientWidth), top: Math.max(0, target.scrollHeight - target.clientHeight) },
        moved: before.left !== after.left || before.top !== after.top,
        target: {
          tag: target.tagName?.toLowerCase(),
          role: target.getAttribute?.('role'),
          label: target.getAttribute?.('aria-label') || ''
        }
      };
    }`, [deltaY])
    return { ref, deltaY, ...result }
  }
  const metrics = await send('Page.getLayoutMetrics')
  const viewport = metrics.cssLayoutViewport ?? metrics.layoutViewport
  const x = Math.max(1, Math.floor((viewport?.clientWidth ?? 2) / 2))
  const y = Math.max(1, Math.floor((viewport?.clientHeight ?? 2) / 2))
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY })
  return { deltaY }
}

async function waitForText(text, timeoutMs) {
  const started = Date.now()
  const needle = text.toLocaleLowerCase()
  do {
    const snapshot = await snapshotAccessibility()
    const matched = snapshot.nodes.find((node) => `${node.name ?? ''}\n${node.value ?? ''}`.toLocaleLowerCase().includes(needle))
    if (matched) return { matched: true, elapsedMs: Date.now() - started, node: matched }
    await new Promise((resolve) => setTimeout(resolve, 200))
  } while (Date.now() - started < timeoutMs)
  return { matched: false, elapsedMs: Date.now() - started, text }
}

async function waitForStableDom(timeoutMs = 1_500, quietMs = 180) {
  const expression = `new Promise((resolve) => {
    const timeoutMs = ${JSON.stringify(timeoutMs)};
    const quietMs = ${JSON.stringify(quietMs)};
    let changes = 0;
    let quietTimer;
    const finish = (stabilized) => {
      clearTimeout(timeoutTimer); clearTimeout(quietTimer); observer.disconnect();
      resolve({ stabilized, changes });
    };
    const settle = () => { clearTimeout(quietTimer); quietTimer = setTimeout(() => finish(true), quietMs); };
    const observer = new MutationObserver((records) => { changes += records.length; settle(); });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    const timeoutTimer = setTimeout(() => finish(false), timeoutMs);
    settle();
  })`
  try {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.text || 'DOM stability wait failed')
    return response.result?.value ?? { stabilized: false, changes: 0 }
  } catch (error) {
    return { stabilized: false, changes: 0, error: error instanceof Error ? error.message : String(error) }
  }
}

async function executeBatchStep(step) {
  const payload = step.payload ?? {}
  if (step.action === 'clickLocator') {
    try { return await clickLocator(payload) } catch (error) {
      if (!payload.withinRef || !String(error).includes('DOM scope ref is stale')) throw error
      return { ...(await clickLocator({ ...payload, withinRef: undefined })), recoveredScope: true }
    }
  }
  if (step.action === 'fillLocator') {
    try { return await fillLocator(payload, payload.value ?? '', payload.submit) } catch (error) {
      if (!payload.withinRef || !String(error).includes('DOM scope ref is stale')) throw error
      return { ...(await fillLocator({ ...payload, withinRef: undefined }, payload.value ?? '', payload.submit)), recoveredScope: true }
    }
  }
  if (step.action === 'clickText') return clickText(payload.text, payload.exact)
  if (step.action === 'pressKey') return pressKey(payload.key)
  if (step.action === 'scroll') return scrollPage(payload.ref, payload.deltaY ?? 600)
  if (step.action === 'findText') return findText(payload.text, payload.exact, payload.limit ?? 20)
  if (step.action === 'waitForText') return waitForText(payload.text, payload.timeoutMs ?? 5_000)
  if (step.action === 'domSnapshot') return snapshotDom(payload)
  throw new Error(`Unsupported batch action: ${step.action}`)
}

async function executeBatch({ steps = [], stopOnError = true, waitAfterAction = true }) {
  const results = []
  const mutating = new Set(['clickLocator', 'fillLocator', 'clickText', 'pressKey', 'scroll'])
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index]
    try {
      const result = await executeBatchStep(step)
      const stability = waitAfterAction && mutating.has(step.action) ? await waitForStableDom() : undefined
      results.push({ index, action: step.action, ok: true, result, ...(stability ? { stability } : {}) })
    } catch (error) {
      results.push({ index, action: step.action, ok: false, error: error instanceof Error ? error.message : String(error) })
      if (stopOnError) break
    }
  }
  return { completed: results.filter((result) => result.ok).length, requested: steps.length, results }
}

async function findText(text, exact = false, limit = 20) {
  const needle = String(text).trim().toLocaleLowerCase()
  if (!needle) throw new Error('Find text is required')
  const dom = await callDom('locate', { text, exact, interactiveOnly: false, limit })
  if (dom.count > 0) {
    const tab = await chrome.tabs.get(connectedTabId)
    return {
      text,
      exact: Boolean(exact),
      found: true,
      count: dom.count,
      matches: dom.matches,
      engine: 'dom',
      url: tab.url,
      title: tab.title,
      truncated: dom.truncated,
    }
  }
  const snapshot = await snapshotAccessibility()
  const matches = snapshot.nodes.filter((node) => {
    const haystack = `${node.name ?? ''}\n${node.value ?? ''}`.trim().toLocaleLowerCase()
    return exact ? haystack === needle : haystack.includes(needle)
  }).slice(0, limit)
  return {
    text,
    exact: Boolean(exact),
    found: matches.length > 0,
    count: matches.length,
    matches,
    engine: 'accessibility',
    url: snapshot.url,
    title: snapshot.title,
    truncated: snapshot.truncated || matches.length >= limit,
  }
}

async function connectSocket() {
  clearTimeout(reconnectTimer)
  if (!bridgeEnabled) return
  const saved = await chrome.storage.local.get(['serverUrl'])
  const serverUrl = !saved.serverUrl || saved.serverUrl === 'ws://127.0.0.1:8765' ? 'ws://127.0.0.1:8766' : saved.serverUrl
  if (serverUrl !== saved.serverUrl) await chrome.storage.local.set({ serverUrl })
  if (socket?.readyState === WebSocket.OPEN) return
  if (socket?.readyState === WebSocket.CONNECTING) return waitForSocketOpen()
  socket = new WebSocket(serverUrl)
  socket.onopen = startKeepAlive
  socket.onmessage = async (event) => {
    let request
    try {
      request = JSON.parse(event.data)
      const result = await handleRequest(request.action, request.payload || {})
      socket.send(JSON.stringify({ id: request.id, ok: true, result }))
    } catch (error) {
      if (request?.id && socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) }))
      }
    }
  }
  socket.onclose = () => {
    stopKeepAlive()
    socket = undefined
    if (bridgeEnabled) reconnectTimer = setTimeout(() => void connectSocket().catch(() => {}), 2_000)
  }
  await waitForSocketOpen()
}

async function handleRequest(action, payload) {
  if (action === 'status') {
    const tab = connectedTabId ? await chrome.tabs.get(connectedTabId).catch(() => undefined) : undefined
    return { connected: true, debuggerAttached, connectedTabId, url: tab?.url, title: tab?.title }
  }
  if (action === 'tabs') return listTabs()
  if (action === 'findTab') return findTab(payload.query, payload.select !== false)
  if (action === 'openTab') return openTab(payload.url ?? 'about:blank', payload.background)
  if (action === 'selectTab') return selectTab(payload.tabId)
  if (action === 'closeTab') return closeTab(payload.tabId)
  if (!connectedTabId && action !== 'navigate') await autoSelectActiveTab()
  if (!connectedTabId) {
    if (action === 'navigate') return openTab(payload.url)
    throw new Error('No Chrome tab is selected. Use browser_tabs, browser_open_tab, or browser_select_tab first.')
  }
  const tab = await chrome.tabs.get(connectedTabId)
  if (!debuggerAttached) throw new Error('Chrome debugger was detached. Reconnect the tab from the Morrow Browser extension.')
  if (action === 'snapshot') return snapshotAccessibility()
  if (action === 'domSnapshot') return snapshotDom(payload)
  if (action === 'locate') return locateElements(payload)
  if (action === 'clickLocator') return clickLocator(payload)
  if (action === 'fillLocator') return fillLocator(payload, payload.value ?? '', payload.submit)
  if (action === 'drag') return dragRefs(payload.fromRef, payload.toRef, payload.steps ?? 16)
  if (action === 'click') return clickRef(payload.ref)
  if (action === 'clickText') return clickText(payload.text, payload.exact)
  if (action === 'type') return typeInto(payload.ref, payload.text ?? '', payload.submit)
  if (action === 'pressKey') return pressKey(payload.key)
  if (action === 'scroll') return scrollPage(payload.ref, payload.deltaY ?? 600)
  if (action === 'findText') return findText(payload.text, payload.exact, payload.limit ?? 20)
  if (action === 'waitForText') return waitForText(payload.text, payload.timeoutMs ?? 5_000)
  if (action === 'batch') return executeBatch(payload)
  if (action === 'navigate') {
    if (tab.url === payload.url) return { navigating: false, unchanged: true, url: tab.url }
    await send('Page.navigate', { url: payload.url })
    return { navigating: true, url: payload.url }
  }
  if (action === 'screenshot') {
    const result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    return { dataUrl: `data:image/png;base64,${result.data}` }
  }
  throw new Error(`Unsupported browser action: ${action}`)
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  ;(async () => {
    if (message.type === 'popupStatus') return popupStatus()
    if (message.type === 'enableBridge') {
      bridgeEnabled = true
      await chrome.storage.local.set({ bridgeEnabled: true })
      await connectSocket()
      return popupStatus()
    }
    if (message.type === 'disconnect') {
      bridgeEnabled = false
      await chrome.storage.local.set({ bridgeEnabled: false })
      clearTimeout(reconnectTimer)
      stopKeepAlive()
      socket?.close(1000, 'Disconnected by user')
      socket = undefined
      await detachDebugger()
      connectedTabId = undefined
      return popupStatus()
    }
  })().then(sendResponse).catch((error) => sendResponse({ message: error instanceof Error ? error.message : String(error) }))
  return true
})

chrome.debugger.onDetach.addListener((source) => {
  if (source.tabId === connectedTabId) debuggerAttached = false
})

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId !== connectedTabId) return
  connectedTabId = undefined
  debuggerAttached = false
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'morrow-browser-reconnect' && bridgeEnabled && socket?.readyState !== WebSocket.OPEN) {
    void connectSocket().catch(() => {})
  }
})

void (async () => {
  const saved = await chrome.storage.local.get(['bridgeEnabled'])
  bridgeEnabled = saved.bridgeEnabled !== false
  await chrome.alarms.create('morrow-browser-reconnect', { periodInMinutes: 0.5 })
  if (bridgeEnabled) await connectSocket().catch(() => {})
})()
