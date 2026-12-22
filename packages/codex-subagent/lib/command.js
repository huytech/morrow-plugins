import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { defaultCodexHome } from './home.js'

export const name = 'command-codex-auth'
export const inject = ['commands']

const TARGETS = {
  'darwin-arm64': ['@openai/codex-darwin-arm64', 'aarch64-apple-darwin', 'codex'],
  'darwin-x64': ['@openai/codex-darwin-x64', 'x86_64-apple-darwin', 'codex'],
  'linux-arm64': ['@openai/codex-linux-arm64', 'aarch64-unknown-linux-musl', 'codex'],
  'linux-x64': ['@openai/codex-linux-x64', 'x86_64-unknown-linux-musl', 'codex'],
  'win32-arm64': ['@openai/codex-win32-arm64', 'aarch64-pc-windows-msvc', 'codex.exe'],
  'win32-x64': ['@openai/codex-win32-x64', 'x86_64-pc-windows-msvc', 'codex.exe'],
}

export const internals = {
  platform: process.platform,
  arch: process.arch,
  mkdir,
  spawn,
  writeFile,
}

export function codexExecutable() {
  const target = TARGETS[`${internals.platform}-${internals.arch}`]
  if (target === undefined) throw new Error(`Codex does not support ${internals.platform}/${internals.arch}.`)
  const [platformPackage, triple, executable] = target
  const localRequire = createRequire(import.meta.url)
  const codexManifest = localRequire.resolve('@openai/codex/package.json')
  const codexRequire = createRequire(codexManifest)
  let vendorRoot
  try {
    vendorRoot = join(dirname(codexRequire.resolve(`${platformPackage}/package.json`)), 'vendor')
  } catch {
    vendorRoot = join(dirname(codexManifest), 'vendor')
  }
  const resolved = join(vendorRoot, triple, 'bin', executable)
  if (!existsSync(resolved)) throw new Error(`The Codex executable is missing from the plugin package: ${resolved}`)
  return resolved
}

export function childEnvironment(home) {
  const env = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || /(?:KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL)/iu.test(key)) continue
    if (key.toUpperCase() === 'ELECTRON_RUN_AS_NODE') continue
    env[key] = value
  }
  env.CODEX_HOME = home
  return env
}

export function runStatus(executable, home, signal) {
  return new Promise((resolve, reject) => {
    const child = internals.spawn(executable, ['login', 'status'], {
      cwd: homedir(),
      env: childEnvironment(home),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    const stdout = []
    const stderr = []
    const timeout = setTimeout(() => child.kill(), 10_000)
    const abort = () => child.kill()
    signal.addEventListener('abort', abort, { once: true })
    child.stdout.on('data', chunk => stdout.push(chunk))
    child.stderr.on('data', chunk => stderr.push(chunk))
    child.once('error', reject)
    child.once('close', (code) => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
      if (signal.aborted) {
        reject(new Error('Codex status check was cancelled.'))
        return
      }
      const output = Buffer.concat([...stdout, ...stderr]).toString('utf8').trim()
      resolve({ code, output })
    })
  })
}

function windowsPowerShell() {
  const systemRoot = process.env.SystemRoot || process.env.WINDIR
  const bundled = systemRoot === undefined
    ? undefined
    : join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  return bundled !== undefined && existsSync(bundled) ? bundled : 'powershell.exe'
}

function loginScript() {
  return [
    "$Host.UI.RawUI.WindowTitle = 'Morrow Codex Login'",
    "Write-Host 'Morrow is opening Codex sign-in in your browser.' -ForegroundColor Yellow",
    "Write-Host 'Keep this window open until sign-in finishes.'",
    '& $env:MORROW_CODEX_EXECUTABLE login',
    '$loginCode = $LASTEXITCODE',
    "if ($loginCode -eq 0) { Write-Host ''; Write-Host 'Codex sign-in completed. You can return to Morrow.' -ForegroundColor Green; Start-Sleep -Seconds 2; exit 0 }",
    "Write-Host ''; Write-Host ('Codex sign-in failed with exit code ' + $loginCode + '.') -ForegroundColor Red",
    "Read-Host 'Press Enter to close'",
    'exit $loginCode',
  ].join('\r\n') + '\r\n'
}

export async function launchWindowsLogin(executable, home) {
  await internals.mkdir(home, { recursive: true })
  const scriptPath = join(home, 'morrow-codex-login.ps1')
  await internals.writeFile(scriptPath, loginScript(), 'utf8')
  const launcher = [
    '$arguments = @(',
    "  '-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass',",
    "  '-File', $env:MORROW_CODEX_LOGIN_SCRIPT",
    ')',
    'Start-Process -FilePath $env:MORROW_POWERSHELL -ArgumentList $arguments -WindowStyle Normal',
  ].join('\n')
  return new Promise((resolve, reject) => {
    const powershell = windowsPowerShell()
    const child = internals.spawn(powershell, ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', launcher], {
      cwd: homedir(),
      env: {
        ...childEnvironment(home),
        MORROW_CODEX_EXECUTABLE: executable,
        MORROW_CODEX_LOGIN_SCRIPT: scriptPath,
        MORROW_POWERSHELL: powershell,
      },
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    })
    const stderr = []
    child.stderr.on('data', chunk => stderr.push(chunk))
    child.once('error', reject)
    child.once('close', (code) => {
      if (code === 0) {
        resolve()
        return
      }
      const detail = Buffer.concat(stderr).toString('utf8').trim()
      reject(new Error(detail || `PowerShell launcher exited with code ${String(code)}.`))
    })
  })
}

export function showWindowsStatus(title, message, success) {
  const script = [
    'Add-Type -AssemblyName PresentationFramework',
    '$icon = if ($env:MORROW_CODEX_STATUS_SUCCESS -eq \'1\') {',
    '  [System.Windows.MessageBoxImage]::Information',
    '} else {',
    '  [System.Windows.MessageBoxImage]::Error',
    '}',
    '[System.Windows.MessageBox]::Show(',
    '  $env:MORROW_CODEX_STATUS_MESSAGE,',
    '  $env:MORROW_CODEX_STATUS_TITLE,',
    '  [System.Windows.MessageBoxButton]::OK,',
    '  $icon',
    ') | Out-Null',
  ].join('\n')
  return new Promise((resolve, reject) => {
    const child = internals.spawn(windowsPowerShell(), ['-NoLogo', '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      cwd: homedir(),
      detached: true,
      env: {
        ...childEnvironment(defaultCodexHome()),
        MORROW_CODEX_STATUS_MESSAGE: message,
        MORROW_CODEX_STATUS_SUCCESS: success ? '1' : '0',
        MORROW_CODEX_STATUS_TITLE: title,
      },
      stdio: 'ignore',
      windowsHide: true,
    })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

async function login(invocation) {
  if (invocation.rawInput.trim().length > 0) {
    return { kind: 'error', text: 'Usage: /codex-login' }
  }
  if (internals.platform !== 'win32') {
    return { kind: 'error', text: 'The guided Codex login command currently supports Morrow Desktop on Windows.' }
  }
  try {
    const home = defaultCodexHome()
    await launchWindowsLogin(codexExecutable(), home)
    return {
      kind: 'success',
      text: `Opened Codex sign-in in a separate window. Complete the browser login, then run /codex-status.\n\nCodex home: ${home}`,
    }
  } catch (error) {
    return { kind: 'error', text: `Could not open Codex sign-in: ${error instanceof Error ? error.message : String(error)}` }
  }
}

async function status(invocation) {
  if (invocation.rawInput.trim().length > 0) {
    return { kind: 'error', text: 'Usage: /codex-status' }
  }
  try {
    const home = defaultCodexHome()
    const result = await runStatus(codexExecutable(), home, invocation.signal)
    const detail = result.output || `Codex exited with code ${String(result.code)}.`
    if (internals.platform === 'win32') {
      await showWindowsStatus(
        'Morrow Codex Status',
        `${detail}\n\nCodex home: ${home}`,
        result.code === 0,
      )
    }
    return result.code === 0
      ? { kind: 'success', text: `${detail}\n\nCodex home: ${home}` }
      : { kind: 'error', text: `${detail}\n\nRun /codex-login to sign in.` }
  } catch (error) {
    const detail = `Could not check Codex login: ${error instanceof Error ? error.message : String(error)}`
    if (internals.platform === 'win32') {
      try {
        await showWindowsStatus('Morrow Codex Status', detail, false)
      } catch {}
    }
    return { kind: 'error', text: detail }
  }
}

export function apply(ctx) {
  ctx.effect(function* () {
    yield ctx.commands.register({
      name: 'codex-login',
      description: 'Sign in the Codex subagent',
      handler: login,
    })
    yield ctx.commands.register({
      name: 'codex-status',
      description: 'Check Codex subagent sign-in status',
      handler: status,
    })
  }, 'command-codex-auth lifecycle')
}
