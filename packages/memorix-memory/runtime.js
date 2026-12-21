import { spawn } from 'node:child_process'
import { access, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const MEMORIX_HTTP_PORT = 3211
export const MEMORIX_HTTP_URL = `http://127.0.0.1:${MEMORIX_HTTP_PORT}/mcp`

function sleep(ms, signal) {
  signal?.throwIfAborted()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, ms)
    function done() {
      signal?.removeEventListener('abort', aborted)
      resolve()
    }
    function aborted() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal?.addEventListener('abort', aborted, { once: true })
  })
}

async function exists(path) {
  try { await access(path); return true } catch { return false }
}

function legacyRuntime(cliPath, nodeExe = process.execPath) {
  return { nodeExe, cliPath, packageRoot: dirname(dirname(cliPath)), source: 'legacy' }
}

export async function resolveMemorixRuntime(env = process.env) {
  const localAppData = env.LOCALAPPDATA?.trim()
  if (localAppData) {
    const runtimeRoot = join(localAppData, 'Morrow Memory', 'runtime')
    const runtime = {
      nodeExe: join(runtimeRoot, 'node', 'node.exe'),
      cliPath: join(runtimeRoot, 'app', 'node_modules', 'memorix', 'dist', 'cli', 'index.js'),
      packageRoot: join(runtimeRoot, 'app'),
      source: 'morrow-memory',
    }
    if (await exists(runtime.nodeExe) && await exists(runtime.cliPath)) return runtime
  }

  const explicit = env.MORROW_MEMORIX_LAUNCHER?.trim()
  if (explicit && await exists(explicit)) return legacyRuntime(explicit, env.MORROW_MEMORIX_NODE?.trim() || process.execPath)
  for (const directory of (env.PATH ?? '').split(delimiter).filter(Boolean)) {
    const candidate = join(directory, 'node_modules', 'morrow-memorix-runtime', 'bin', 'morrow-memorix.cjs')
    if (await exists(candidate)) return legacyRuntime(candidate)
  }
  throw new Error('Morrow Memory runtime was not found; open Morrow Memory and run Runtime > Install / repair')
}

async function sdkModules(runtime) {
  const require = createRequire(join(runtime.packageRoot, 'package.json'))
  const [{ Client }, { StreamableHTTPClientTransport }] = await Promise.all([
    import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/index.js')).href),
    import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/streamableHttp.js')).href),
  ])
  return { Client, StreamableHTTPClientTransport }
}

async function connectClient(runtime, signal) {
  signal?.throwIfAborted()
  const { Client, StreamableHTTPClientTransport } = await sdkModules(runtime)
  signal?.throwIfAborted()
  const client = new Client({ name: 'morrow-memory-background', version: '0.4.1' })
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(MEMORIX_HTTP_URL)))
    signal?.throwIfAborted()
    return client
  } catch (error) {
    await client.close().catch(() => undefined)
    throw error
  }
}

async function waitForClient(child, runtime, signal, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  let lastError
  while (Date.now() < deadline) {
    signal?.throwIfAborted()
    if (child?.exitCode !== null) throw new Error(`Memorix HTTP process exited with code ${child.exitCode}`)
    try { return await connectClient(runtime, signal) } catch (error) {
      signal?.throwIfAborted()
      lastError = error
    }
    await sleep(250, signal)
  }
  throw new Error(`Memorix HTTP service did not become ready: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}

export class MemorixControlPlane {
  static async start(ctx, { signal } = {}) {
    signal?.throwIfAborted()
    const runtime = await resolveMemorixRuntime()
    signal?.throwIfAborted()
    try {
      const client = await connectClient(runtime, signal)
      return new MemorixControlPlane(ctx, client, undefined)
    } catch { /* start a Morrow-owned service below */ }
    signal?.throwIfAborted()

    const home = process.env.DSH_HOME?.trim() || join(homedir(), '.morrow-next')
    const scope = process.env.MORROW_MEMORIX_SCOPE?.trim() || join(home, 'memorix', 'shared-workspace')
    await mkdir(scope, { recursive: true })
    const child = spawn(runtime.nodeExe, [runtime.cliPath, 'serve-http', '--host', '127.0.0.1', '--port', String(MEMORIX_HTTP_PORT), '--cwd', scope, '--mode', 'micro'], {
      env: process.env,
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    })
    let diagnostic = ''
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', chunk => { diagnostic = `${diagnostic}${chunk}`.slice(-4000) })
    try {
      const client = await waitForClient(child, runtime, signal)
      return new MemorixControlPlane(ctx, client, child, () => diagnostic)
    } catch (error) {
      child.kill()
      throw new Error(`${error instanceof Error ? error.message : String(error)}${diagnostic ? `\n${diagnostic}` : ''}`)
    }
  }

  constructor(ctx, client, child, diagnostic = () => '') {
    this.ctx = ctx
    this.client = client
    this.child = child
    this.diagnostic = diagnostic
  }

  async dispose() {
    await this.client.close().catch(error => {
      this.ctx.logger.warn(`morrow-memory: closing background MCP client failed: ${String(error)}`)
    })
    if (this.child === undefined || this.child.exitCode !== null) return
    let exited = false
    const exit = new Promise(resolve => this.child.once('exit', () => { exited = true; resolve() }))
    this.child.kill()
    await Promise.race([
      exit,
      sleep(5_000),
    ])
    if (!exited) {
      this.ctx.logger.warn(`morrow-memory: Memorix HTTP process did not stop promptly${this.diagnostic() ? `: ${this.diagnostic()}` : ''}`)
    }
  }
}

export const testing = { legacyRuntime }
