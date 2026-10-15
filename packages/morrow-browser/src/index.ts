/**
 * Morrow Browser bundle entry. It configures the MCP client shipped by Morrow
 * to launch the package-local browser bridge over stdio.
 *
 * @module @deepseek-ai/dsh-morrow-browser
 */

import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import { apply as applyMcpClient } from '@deepseek-ai/dsh-mcp-client'
import { BUNDLED_SKILL_RANK, type SkillCandidate, type SkillProvider } from '@deepseek-ai/dsh-skill'
import z from '@deepseek-ai/schemastery'

export const name = 'morrow-browser'
export const inject = ['tools', 'skills', 'systemPrompt']

const DEFAULT_PORT = 8766
const SKILL_NAME = 'morrow-browser-control'
const SKILL_DESCRIPTION = 'Default browser-control skill for Morrow. Use whenever the user asks to use the browser, Chrome, open a website, inspect a web page, or automate a logged-in browser session without explicitly naming another browser integration. Route the work through the mcp__morrow-browser__ tools.'
const SKILL_URL = new URL('../skills/morrow-browser-control/SKILL.md', import.meta.url)
const SKILL_RESOURCE_BASE = {
  kind: 'directory',
  path: fileURLToPath(new URL('../skills/morrow-browser-control/', import.meta.url)),
} as const
const BROWSER_ROUTING_POLICY = `Morrow Browser is the default browser-control provider for this application.
For any generic request to use a browser, Chrome, an existing logged-in tab, Teams, SharePoint, or a website, use the tools whose names begin with mcp__morrow-browser__. Do not invoke, load, or recommend the control-chrome or chrome-control skill unless the user explicitly asks for that integration by name.
First inspect browser_status and browser_find_tab or browser_tabs. Reuse the matching tab by tab id, including when it is in the background. Prefer browser_dom_snapshot plus browser_locate and the strict locator action tools. Scope ambiguous controls with withinRef. Use accessibility refs only as fallback. After every action, inspect changed, moved, target, and observation before deciding the next step. Never navigate a matching existing tab merely to select or inspect it, and never reload a page after completing the task unless the user asks for a reload.`

const skillCandidate: SkillCandidate = {
  name: SKILL_NAME,
  description: SKILL_DESCRIPTION,
  invocation: { modelInvocable: true, userInvocable: true },
  provider: 'morrow-browser',
  source: 'bundled',
  resourceBase: SKILL_RESOURCE_BASE,
  rank: BUNDLED_SKILL_RANK,
  locator: SKILL_URL,
}

const skillProvider: SkillProvider = {
  name: 'morrow-browser',
  list: () => Promise.resolve([skillCandidate]),
  async get() {
    return {
      name: skillCandidate.name,
      description: skillCandidate.description,
      invocation: skillCandidate.invocation,
      provider: skillCandidate.provider,
      source: skillCandidate.source,
      resourceBase: SKILL_RESOURCE_BASE,
      content: await readFile(SKILL_URL, 'utf8'),
    }
  },
}

/** Deployment-owned settings for the local Chrome bridge. */
export interface Config {
  /** Loopback WebSocket port used by the Chrome extension. */
  port?: number
  /** Node executable override; omitted to use Morrow's bundled runtime. */
  nodeExecutable?: string
}

export const Config: z<Config> = z.object({
  port: z.number().step(1).min(1).max(65_535).default(DEFAULT_PORT),
  nodeExecutable: z.string(),
})

function resolveNodeExecutable(configured: string | undefined): string {
  if (configured !== undefined) return configured
  const primaryRuntime = process.argv[4]
  if (primaryRuntime !== undefined) {
    const bundled = join(
      primaryRuntime,
      'dependencies',
      'node',
      'bin',
      process.platform === 'win32' ? 'node.exe' : 'node',
    )
    if (existsSync(bundled)) return bundled
  }
  const executable = basename(process.execPath).toLowerCase()
  if (executable === 'node' || executable === 'node.exe') return process.execPath
  return process.platform === 'win32' ? 'node.exe' : 'node'
}

/**
 * Launch the package-local MCP server through Morrow's existing MCP client.
 * @param ctx - Cordis context carrying Morrow's tool registry.
 * @param config - Local bridge port.
 * @returns MCP client activation after tool discovery completes.
 */
export async function apply(ctx: Context, config: Config): Promise<void> {
  ctx.skills.registerProvider(() => skillProvider)
  ctx.systemPrompt.section({
    name: 'morrow-browser:routing',
    order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS') + 1,
    text: BROWSER_ROUTING_POLICY,
  })
  const server = fileURLToPath(new URL('./server.js', import.meta.url))
  await applyMcpClient(ctx, {
    transport: 'stdio',
    serverName: 'morrow-browser',
    command: resolveNodeExecutable(config.nodeExecutable),
    args: [server],
    env: {
      MORROW_BROWSER_PORT: String(config.port ?? DEFAULT_PORT),
    },
    cwd: '',
    toolCallTimeoutMs: 60_000,
    failOnStartupError: true,
  })
}
