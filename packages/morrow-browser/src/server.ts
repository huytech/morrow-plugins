#!/usr/bin/env node

import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { WebSocket, WebSocketServer } from 'ws'
import { z } from 'zod'

const port = Number(process.env.MORROW_BROWSER_PORT ?? '8766')
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('MORROW_BROWSER_PORT must be an integer from 1 to 65535')
}

type ExtensionResponse = {
  id: string
  ok: boolean
  result?: unknown
  error?: string
}

let extensionSocket: WebSocket | undefined
const pending = new Map<string, {
  resolve: (value: unknown) => void
  reject: (reason: Error) => void
  timer: NodeJS.Timeout
}>()

const socketServer = new WebSocketServer({ host: '127.0.0.1', port })
let socketFailure: Error | undefined

socketServer.on('error', (error) => {
  socketFailure = error
  console.error(`Morrow Browser WebSocket failed on 127.0.0.1:${port}: ${error.message}`)
})

socketServer.on('connection', (socket, request) => {
  const origin = request.headers.origin ?? ''
  if (!origin.startsWith('chrome-extension://')) {
    socket.close(1008, 'Chrome extension origin required')
    return
  }

  extensionSocket?.close(1000, 'Replaced by a new extension connection')
  extensionSocket = socket
  console.error(`Morrow Browser extension connected on 127.0.0.1:${port}`)

  socket.on('message', (rawMessage) => {
    let message: ExtensionResponse
    try {
      message = JSON.parse(rawMessage.toString()) as ExtensionResponse
    } catch {
      return
    }
    const requestState = pending.get(message.id)
    if (!requestState) return
    clearTimeout(requestState.timer)
    pending.delete(message.id)
    if (message.ok) requestState.resolve(message.result)
    else requestState.reject(new Error(message.error ?? 'Extension request failed'))
  })

  socket.on('close', () => {
    if (extensionSocket === socket) extensionSocket = undefined
  })
})

function callExtension(action: string, payload: Record<string, unknown> = {}): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (!extensionSocket || extensionSocket.readyState !== WebSocket.OPEN) {
      reject(new Error('Chrome is not connected. Open the Morrow Browser extension and connect the current tab.'))
      return
    }
    const id = randomUUID()
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`Chrome extension request timed out: ${action}`))
    }, 30_000)
    pending.set(id, { resolve, reject, timer })
    extensionSocket.send(JSON.stringify({ id, action, payload }))
  })
}

function toolResult(value: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
  }
}

const server = new McpServer({ name: 'morrow-browser', version: '1.1.4' })

server.tool('browser_status', 'Show Chrome extension and selected-tab status', {}, async () => ({
  content: [{
    type: 'text' as const,
    text: JSON.stringify(socketFailure !== undefined
      ? { connected: false, error: socketFailure.message, port }
      : extensionSocket?.readyState === WebSocket.OPEN
        ? await callExtension('status')
        : { connected: false, port, message: 'Open the Morrow Browser extension and connect the current tab.' }, null, 2),
  }],
}))

server.tool('browser_tabs', 'List available Chrome tabs before selecting the best tab to control', {}, async () =>
  toolResult(await callExtension('tabs')))

server.tool('browser_find_tab', 'Find a Chrome tab by words from its title or URL and select the best match automatically', {
  query: z.string().min(1),
  select: z.boolean().default(true),
}, async ({ query, select }) => toolResult(await callExtension('findTab', { query, select })))

server.tool('browser_open_tab', 'Open a new Chrome tab and select it for browser control', {
  url: z.string().url().default('about:blank'),
  background: z.boolean().default(false),
}, async ({ url, background }) => toolResult(await callExtension('openTab', { url, background })))

server.tool('browser_select_tab', 'Select an existing Chrome tab for browser control', {
  tabId: z.number().int().positive(),
}, async ({ tabId }) => toolResult(await callExtension('selectTab', { tabId })))

server.tool('browser_close_tab', 'Close a Chrome tab by id', {
  tabId: z.number().int().positive(),
}, async ({ tabId }) => toolResult(await callExtension('closeTab', { tabId })))

server.tool('browser_snapshot', 'Read the connected tab and interactive elements', {}, async () =>
  toolResult(await callExtension('snapshot')))

server.tool('browser_dom_snapshot', 'Read a compact visible DOM snapshot with stable per-snapshot refs, semantic attributes, geometry, and actionability; prefer this for locating controls', {
  interactiveOnly: z.boolean().default(true),
  max: z.number().int().min(1).max(500).default(250),
  rootRef: z.string().min(1).optional(),
}, async ({ interactiveOnly, max, rootRef }) => toolResult(await callExtension('domSnapshot', { interactiveOnly, max, rootRef })))

const locatorShape = {
  role: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  text: z.string().min(1).optional(),
  label: z.string().min(1).optional(),
  placeholder: z.string().min(1).optional(),
  testId: z.string().min(1).optional(),
  withinRef: z.string().min(1).optional(),
  exact: z.boolean().default(true),
  interactiveOnly: z.boolean().default(true),
}

server.tool('browser_locate', 'Resolve a semantic locator and inspect match count, visibility, enabled state, obstruction, and actionability before acting', locatorShape,
  async (locator) => toolResult(await callExtension('locate', locator)))

server.tool('browser_click_locator', 'Strictly click one unique actionable element by role and accessible name/text; refuses zero, ambiguous, hidden, disabled, or obscured matches', locatorShape,
  async (locator) => toolResult(await callExtension('clickLocator', locator)))

server.tool('browser_fill_locator', 'Strictly fill one unique actionable input located by role, name, label, placeholder, test id, or scoped container', {
  ...locatorShape,
  value: z.string(),
  submit: z.boolean().default(false),
}, async ({ value, submit, ...locator }) => toolResult(await callExtension('fillLocator', { ...locator, value, submit })))

server.tool('browser_drag', 'Drag from one visible snapshot ref to another along an animated mouse path; always releases the mouse button even when the drag fails', {
  fromRef: z.string().min(1),
  toRef: z.string().min(1),
  steps: z.number().int().min(2).max(60).default(16),
}, async ({ fromRef, toRef, steps }) => toolResult(await callExtension('drag', { fromRef, toRef, steps })))

server.tool('browser_navigate', 'Navigate the selected tab only when a different URL is required; selecting or reading an existing tab does not require navigation', {
  url: z.string().url(),
}, async ({ url }) => toolResult(await callExtension('navigate', { url })))

server.tool('browser_click', 'Click an element using a ref returned by browser_snapshot', {
  ref: z.string().min(1),
}, async ({ ref }) => toolResult(await callExtension('click', { ref })))

server.tool('browser_click_text', 'Find and click the best interactive element by its visible accessibility label; prefer this when the requested button, tab, chat, or link name is known', {
  text: z.string().min(1),
  exact: z.boolean().default(false),
}, async ({ text, exact }) => toolResult(await callExtension('clickText', { text, exact })))

server.tool('browser_type', 'Type into an element using a ref returned by browser_snapshot', {
  ref: z.string().min(1),
  text: z.string(),
  submit: z.boolean().default(false),
}, async ({ ref, text, submit }) => toolResult(await callExtension('type', { ref, text, submit })))

server.tool('browser_press_key', 'Press a keyboard key in the connected tab', {
  key: z.string().min(1),
}, async ({ key }) => toolResult(await callExtension('pressKey', { key })))

server.tool('browser_scroll', 'Scroll the page or a scrollable element returned by browser_snapshot', {
  ref: z.string().min(1).optional(),
  deltaY: z.number().int().min(-10_000).max(10_000).default(600),
}, async ({ ref, deltaY }) => toolResult(await callExtension('scroll', { ref, deltaY })))

server.tool('browser_find_text', 'Run a targeted text check in the current accessibility state without dumping or grepping a full snapshot', {
  text: z.string().min(1),
  exact: z.boolean().default(false),
  limit: z.number().int().min(1).max(50).default(20),
}, async ({ text, exact, limit }) => toolResult(await callExtension('findText', { text, exact, limit })))

server.tool('browser_wait', 'Wait until text appears in the connected tab accessibility snapshot', {
  text: z.string().min(1),
  timeoutMs: z.number().int().min(100).max(15_000).default(5_000),
}, async ({ text, timeoutMs }) => toolResult(await callExtension('waitForText', { text, timeoutMs })))

const batchLocator = z.object(locatorShape)
const batchStep = z.discriminatedUnion('action', [
  z.object({ action: z.literal('clickLocator'), payload: batchLocator }),
  z.object({ action: z.literal('fillLocator'), payload: batchLocator.extend({ value: z.string(), submit: z.boolean().default(false) }) }),
  z.object({ action: z.literal('clickText'), payload: z.object({ text: z.string().min(1), exact: z.boolean().default(false) }) }),
  z.object({ action: z.literal('pressKey'), payload: z.object({ key: z.string().min(1) }) }),
  z.object({ action: z.literal('scroll'), payload: z.object({ ref: z.string().min(1).optional(), deltaY: z.number().int().min(-10_000).max(10_000).default(600) }) }),
  z.object({ action: z.literal('findText'), payload: z.object({ text: z.string().min(1), exact: z.boolean().default(false), limit: z.number().int().min(1).max(50).default(20) }) }),
  z.object({ action: z.literal('waitForText'), payload: z.object({ text: z.string().min(1), timeoutMs: z.number().int().min(100).max(15_000).default(5_000) }) }),
  z.object({ action: z.literal('domSnapshot'), payload: z.object({ interactiveOnly: z.boolean().default(true), max: z.number().int().min(1).max(500).default(250), rootRef: z.string().min(1).optional() }) }),
])

server.tool('browser_batch', 'Execute up to 20 browser actions locally in one model round trip, with DOM-stability waits after mutations and safe stale-scope recovery for strict semantic locators', {
  steps: z.array(batchStep).min(1).max(20),
  stopOnError: z.boolean().default(true),
  waitAfterAction: z.boolean().default(true),
}, async ({ steps, stopOnError, waitAfterAction }) => toolResult(await callExtension('batch', { steps, stopOnError, waitAfterAction })))

server.tool('browser_screenshot', 'Capture the visible connected tab', {}, async () => {
  const result = await callExtension('screenshot') as { dataUrl?: string }
  if (!result.dataUrl) return toolResult(result)
  const [header = '', data = ''] = result.dataUrl.split(',', 2)
  const mimeType = header.match(/^data:(.*?);base64$/)?.[1] ?? 'image/png'
  return { content: [{ type: 'image' as const, data, mimeType }] }
})

await server.connect(new StdioServerTransport())
console.error(`Morrow Browser ready; waiting on ws://127.0.0.1:${port}`)

async function shutdown(): Promise<void> {
  for (const request of pending.values()) {
    clearTimeout(request.timer)
    request.reject(new Error('Morrow Browser is shutting down'))
  }
  pending.clear()
  extensionSocket?.close()
  socketServer.close()
  await server.close()
}

process.once('SIGINT', () => void shutdown())
process.once('SIGTERM', () => void shutdown())
