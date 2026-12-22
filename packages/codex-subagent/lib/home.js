import { homedir } from 'node:os'
import { join } from 'node:path'

export function defaultCodexHome() {
  const configured = process.env.MORROW_CODEX_HOME?.trim()
  return configured || join(homedir(), '.codex-morrow')
}
