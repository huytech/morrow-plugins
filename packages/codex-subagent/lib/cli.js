#!/usr/bin/env node

import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { childEnvironment, codexExecutable } from './command.js'
import { defaultCodexHome } from './home.js'

const USAGE = `Usage:
  morrow codex login
  morrow codex status`

export function runCodexCli(args, spawnProcess = spawn) {
  const [action, ...rest] = args
  if ((action !== 'login' && action !== 'status') || rest.length > 0) {
    process.stderr.write(`${USAGE}\n`)
    return Promise.resolve(2)
  }
  const nativeArgs = action === 'login' ? ['login'] : ['login', 'status']
  return new Promise((resolve, reject) => {
    const child = spawnProcess(codexExecutable(), nativeArgs, {
      cwd: homedir(),
      env: childEnvironment(defaultCodexHome()),
      stdio: 'inherit',
      windowsHide: false,
    })
    child.once('error', reject)
    child.once('close', code => resolve(code ?? 1))
  })
}

if (import.meta.main) {
  try {
    process.exitCode = await runCodexCli(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`morrow codex: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
