import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const bridgePort = 18766
const chromePath = 'C:\\Users\\huy.np\\AppData\\Local\\ms-playwright\\chromium-1234\\chrome-win64\\chrome.exe'
const tempRoot = await mkdtemp(join(tmpdir(), 'morrow-browser-e2e-'))
const profileDir = join(tempRoot, 'profile')
const extensionDir = join(tempRoot, 'extension')
const sourceExtension = resolve('extension')
let chrome
let client
let httpServer

const fixture = `<!doctype html><html><head><title>Morrow Browser E2E</title></head><body>
  <main data-testid="workspace">
    <button aria-label="Open panel" id="open">Open panel</button>
    <input aria-label="Message" placeholder="Type message">
    <div id="status" role="status">Idle</div>
    <div data-testid="scroll-box" style="height:80px;overflow-y:auto"><div style="height:800px">Scrollable content</div></div>
    <div data-testid="drag-source" draggable="true" style="width:80px;height:40px">Drag me</div>
    <div data-testid="drop-target" style="width:100px;height:50px;margin-left:180px">Drop here</div>
  </main>
  <script>
    const openButton = document.getElementById('open');
    const statusNode = document.getElementById('status');
    statusNode.textContent = 'Ready';
    openButton.addEventListener('click', () => { statusNode.textContent = 'Panel opened'; openButton.setAttribute('aria-expanded', 'true') });
    const source = document.querySelector('[data-testid="drag-source"]');
    const target = document.querySelector('[data-testid="drop-target"]');
    source.addEventListener('dragstart', (event) => event.dataTransfer.setData('text/plain', 'morrow'));
    target.addEventListener('dragover', (event) => event.preventDefault());
    target.addEventListener('drop', (event) => { event.preventDefault(); statusNode.textContent = 'Dropped ' + event.dataTransfer.getData('text/plain') });
  </script>
</body></html>`

function parseResult(result) {
  const block = result.content?.find((item) => item.type === 'text')
  if (!block) return undefined
  if (result.isError) throw new Error(block.text)
  return JSON.parse(block.text)
}

async function call(name, args = {}) {
  return parseResult(await client.callTool({ name, arguments: args }))
}

async function waitForConnection() {
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    const status = await call('browser_status').catch(() => undefined)
    if (status?.connected) return status
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250))
  }
  throw new Error('Temporary Chrome extension did not connect')
}

try {
  await cp(sourceExtension, extensionDir, { recursive: true })
  const workerPath = join(extensionDir, 'service-worker.js')
  const worker = await readFile(workerPath, 'utf8')
  await writeFile(workerPath, worker.replaceAll('ws://127.0.0.1:8766', `ws://127.0.0.1:${bridgePort}`))

  httpServer = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(fixture)
  })
  await new Promise((resolvePromise) => httpServer.listen(0, '127.0.0.1', resolvePromise))
  const address = httpServer.address()
  const fixtureUrl = `http://127.0.0.1:${address.port}/`

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [resolve('lib/server.js')],
    env: { ...process.env, MORROW_BROWSER_PORT: String(bridgePort) },
  })
  client = new Client({ name: 'morrow-browser-e2e', version: '1.0.0' })
  await client.connect(transport)

  chrome = spawn(chromePath, [
    `--user-data-dir=${profileDir}`,
    `--load-extension=${extensionDir}`,
    `--disable-extensions-except=${extensionDir}`,
    '--window-position=-32000,-32000', '--window-size=800,600', '--no-first-run', '--disable-sync', '--disable-default-apps', 'about:blank',
  ], { stdio: 'ignore', windowsHide: true })

  await waitForConnection()
  await call('browser_open_tab', { url: fixtureUrl, background: true })
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 600))

  const snapshot = await call('browser_dom_snapshot', { interactiveOnly: false, max: 100 })
  assert.equal(snapshot.title, 'Morrow Browser E2E')
  assert.ok(snapshot.nodes.some((node) => node.testId === 'workspace'))
  const ready = await call('browser_find_text', { text: 'Ready', exact: false, limit: 10 })
  assert.equal(ready.found, true)

  const click = await call('browser_click_locator', { role: 'button', name: 'Open panel', exact: true, interactiveOnly: true })
  assert.equal(click.clicked, true)
  assert.equal(click.cursor.shown, true)
  const opened = await call('browser_find_text', { text: 'Panel opened', exact: false, limit: 10 })
  if (!opened.found) console.error('Click verification failed', JSON.stringify({ click, opened }, null, 2))
  assert.equal(opened.found, true)

  const fill = await call('browser_fill_locator', { placeholder: 'Type message', value: 'hello morrow', exact: true, interactiveOnly: true })
  assert.equal(fill.target.value, 'hello morrow')

  const fresh = await call('browser_dom_snapshot', { interactiveOnly: false, max: 100 })
  const scrollBox = fresh.nodes.find((node) => node.testId === 'scroll-box')
  const dragSource = fresh.nodes.find((node) => node.testId === 'drag-source')
  const dropTarget = fresh.nodes.find((node) => node.testId === 'drop-target')
  assert.ok(scrollBox && dragSource && dropTarget)
  const scroll = await call('browser_scroll', { ref: scrollBox.ref, deltaY: 300 })
  assert.equal(scroll.moved, true)
  const drag = await call('browser_drag', { fromRef: dragSource.ref, toRef: dropTarget.ref, steps: 12 })
  assert.equal(drag.dragged, true)

  console.log('Browser E2E tests passed')
} finally {
  await client?.close().catch(() => {})
  if (chrome?.pid) {
    spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 500))
  }
  if (httpServer) await new Promise((resolvePromise) => httpServer.close(resolvePromise))
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await rm(tempRoot, { recursive: true, force: true })
      break
    } catch (error) {
      if (attempt === 4) throw error
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 300))
    }
  }
}
