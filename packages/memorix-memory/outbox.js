import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { planMemory } from './profile-extractor.js'
import { RECALL_SOURCE } from './recall.js'
import { scopeForSession, workingScopeTag } from './working-memory.js'

const MAX_CANDIDATE_CHARS = 16_000
const STORE_TOOL = 'memorix_store'
const RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 600_000]
const CAPTURE_TURN_ENDS = new Set(['completed', 'max-tokens', 'error', 'blocked'])
const SENSITIVE_MARKERS = [
  'api_key=', 'api key:', 'apikey=', 'password=', 'password:', 'passwd=', 'secret=', 'secret:',
  'access_token=', 'access token:', 'refresh_token=', 'refresh token:', 'authorization: bearer ',
  'github_pat_', 'ghp_',
]

export function defaultOutboxPath() {
  const home = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  return join(home, 'storages', 'morrow-memory-outbox.json')
}

function validJob(value) {
  return value !== null && typeof value === 'object'
    && typeof value.id === 'string' && typeof value.sessionId === 'string'
    && Number.isInteger(value.turn) && value.turn > 0
    && typeof value.title === 'string' && typeof value.narrative === 'string'
    && typeof value.userText === 'string'
    && (value.assistantText === undefined || typeof value.assistantText === 'string')
    && typeof value.createdAt === 'string' && typeof value.updatedAt === 'string'
    && Number.isInteger(value.attempts) && value.attempts >= 0
    && typeof value.nextAttemptAt === 'string'
    && (value.profileProcessed === undefined || typeof value.profileProcessed === 'boolean')
    && (value.profileManaged === undefined || typeof value.profileManaged === 'boolean')
    && (value.provider === undefined || typeof value.provider === 'string')
    && (value.model === undefined || typeof value.model === 'string')
    && (value.toolOutcomes === undefined || Array.isArray(value.toolOutcomes))
    && (value.turnOutcome === undefined || (value.turnOutcome !== null && typeof value.turnOutcome === 'object'))
    && (value.scope === undefined || typeof value.scope === 'string')
    && (value.relatedMemory === undefined || typeof value.relatedMemory === 'string')
    && (value.memoryPlan === undefined || (value.memoryPlan !== null && typeof value.memoryPlan === 'object'))
    && (value.profileApplied === undefined || typeof value.profileApplied === 'boolean')
    && (value.workingApplied === undefined || typeof value.workingApplied === 'boolean')
    && (value.lessonStoredKeys === undefined || Array.isArray(value.lessonStoredKeys))
    && (value.lastError === undefined || typeof value.lastError === 'string')
}

export class JsonOutbox {
  static async open(path = defaultOutboxPath()) {
    let records = []
    try {
      const decoded = JSON.parse(await readFile(path, 'utf8'))
      if (!Array.isArray(decoded) || !decoded.every(validJob)) throw new Error('invalid outbox records')
      records = decoded
    } catch (error) {
      if (error?.code !== 'ENOENT') throw new Error(`Could not read Memorix outbox ${path}: ${errorText(error)}`)
    }
    return new JsonOutbox(path, records)
  }

  constructor(path, records = []) {
    this.path = path
    this.records = new Map(records.map(record => [record.id, record]))
    this.writes = Promise.resolve()
  }

  get(id) { return this.records.get(id) }
  entries() { return this.records.entries() }

  put(id, record) {
    this.records.set(id, structuredClone(record))
    return this.persist()
  }

  delete(id) {
    this.records.delete(id)
    return this.persist()
  }

  persist() {
    const snapshot = JSON.stringify([...this.records.values()], null, 2) + '\n'
    this.writes = this.writes.then(async () => {
      await mkdir(dirname(this.path), { recursive: true })
      const temporary = `${this.path}.${process.pid}.${randomUUID()}.tmp`
      await writeFile(temporary, snapshot, 'utf8')
      await rename(temporary, this.path)
    })
    return this.writes
  }

  close() { return this.writes }
}

function textBlocks(content) {
  return (content ?? []).flatMap(block => block?.type === 'text' && typeof block.text === 'string' ? [block.text] : [])
}

function compactText(value, limit = MAX_CANDIDATE_CHARS) {
  const text = value.replaceAll(/\s+/gu, ' ').trim()
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`
}

function candidateTitle(userText, scope = 'global') {
  const prefix = `[morrow-scope:${workingScopeTag(scope)}]`
  const text = compactText(userText, Math.max(1, 95 - prefix.length))
  return text === '' ? `${prefix} Completed Morrow conversation` : `${prefix} ${text}`
}

function candidateNarrative(userText, assistantText, toolOutcomes = [], turnOutcome = { kind: 'completed' }, scope = 'global') {
  return compactText([
    'Automatically captured completed Morrow turn. Memorix Formation must conservatively decide whether this contains durable user-confirmed facts, preferences, decisions, constraints, fixes, or handoff context. Discard routine chat, speculation, secrets, and reconstructable details.',
    `Workspace scope: morrow-scope:${workingScopeTag(scope)}`,
    `Turn outcome: ${JSON.stringify(turnOutcome)}`,
    toolOutcomes.length === 0 ? '' : `Tool outcomes: ${JSON.stringify(toolOutcomes)}`,
    `User:\n${userText}`,
    assistantText === '' ? '' : `Assistant:\n${assistantText}`,
  ].filter(Boolean).join('\n\n'))
}

function retryDelay(attempts) {
  return RETRY_DELAYS_MS[Math.min(attempts, RETRY_DELAYS_MS.length - 1)]
}

function errorText(error) {
  return error instanceof Error ? error.message : String(error)
}

function safeDetail(value) {
  const text = compactText(value, 800)
  const normalized = text.toLocaleLowerCase('en-US')
  const secret = SENSITIVE_MARKERS.some(marker => normalized.includes(marker))
    || normalized.startsWith('sk-') || [' sk-', '=sk-', ':sk-'].some(marker => normalized.includes(marker))
  return secret ? '[redacted sensitive detail]' : text
}

function summarizeToolResult(event, calls) {
  const callId = event.data.message.toolCallId
  const tool = calls.get(callId) ?? 'unknown'
  const failed = event.data.message.isError === true
  const detail = failed ? safeDetail([
    event.data.error?.code,
    event.data.error?.name,
    event.data.error?.reason,
    textBlocks(event.data.message.content).join(' '),
  ].filter(Boolean).join(': ')) : ''
  return { tool, status: failed ? 'error' : 'success', ...(detail === '' ? {} : { detail }) }
}

function summarizeTurnEnd(reason) {
  if (reason.kind !== 'error') return { kind: reason.kind }
  return {
    kind: 'error',
    ...(reason.error?.code ? { code: String(reason.error.code) } : {}),
    ...(reason.error?.message ? { message: safeDetail(String(reason.error.message)) } : {}),
  }
}

async function callStore(client, args) {
  const result = await client.callTool({ name: STORE_TOOL, arguments: args })
  if (result.isError) {
    const text = result.content?.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n')
    throw new Error(text || 'Memorix store failed')
  }
  return result
}

export class BackgroundMemoryCapture {
  static async create(ctx, client, profileStore, workingStore) {
    const jobs = await JsonOutbox.open()
    const capture = new BackgroundMemoryCapture(ctx, jobs, client, profileStore, workingStore)
    capture.start()
    return capture
  }

  constructor(ctx, jobs, client, profileStore, workingStore, memoryPlanner = planMemory) {
    this.ctx = ctx
    this.jobs = jobs
    this.client = client
    this.profileStore = profileStore
    this.workingStore = workingStore
    this.memoryPlanner = memoryPlanner
    this.turns = new Map()
    this.disposers = []
    this.abort = new AbortController()
    this.drain = Promise.resolve()
    this.timer = undefined
    this.stopped = false
  }

  start() {
    this.disposers.push(this.ctx.on('session/event', (session, event) => { this.observe(session, event) }))
    this.wake()
  }

  observe(session, event) {
    const sessionId = String(session.id)
    if (event.type === 'turn/start') {
      this.turns.set(sessionId, {
        turn: event.data.turn, users: [], assistants: [], calls: new Map(),
        profileCalls: new Set(), profileManaged: false, toolOutcomes: [], relatedMemory: [],
      })
      return
    }
    const turn = this.turns.get(sessionId)
    if (turn === undefined) return
    if (event.type === 'user/message' && event.data.source.kind === 'user') {
      turn.users.push(...textBlocks(event.data.content))
      return
    }
    if (event.type === 'user/message' && event.data.source.kind === RECALL_SOURCE) {
      turn.relatedMemory.push(...textBlocks(event.data.content))
      return
    }
    if (event.type === 'assistant/message' && event.data.turn === turn.turn) {
      turn.assistants.push(...textBlocks(event.data.message.content))
      return
    }
    if (event.type === 'tool/call' && event.data.turn === turn.turn) {
      turn.calls.set(event.data.callId, event.data.name)
      if (event.data.name === 'morrow_profile') turn.profileCalls.add(event.data.callId)
      return
    }
    if (event.type === 'tool/result' && event.data.turn === turn.turn) {
      turn.toolOutcomes.push(summarizeToolResult(event, turn.calls))
      if (turn.profileCalls.has(event.data.message.toolCallId) && event.data.message.isError !== true) {
        turn.profileManaged = true
      }
      return
    }
    if (event.type !== 'turn/end' || event.data.turn !== turn.turn) return
    this.turns.delete(sessionId)
    if (!CAPTURE_TURN_ENDS.has(event.data.reason.kind)) return
    const userText = compactText(turn.users.join('\n'))
    if (userText === '') return
    const assistantText = compactText(turn.assistants.join('\n'))
    let route
    try { route = this.ctx.agents?.get(session.id)?.model?.current() } catch { route = undefined }
    void this.enqueue(sessionId, turn.turn, userText, assistantText, route, turn.profileManaged,
      turn.toolOutcomes, summarizeTurnEnd(event.data.reason), scopeForSession(session),
      compactText(turn.relatedMemory.join('\n'), 4_000))
  }

  async enqueue(sessionId, turn, userText, assistantText, route, profileManaged = false,
    toolOutcomes = [], turnOutcome = { kind: 'completed' }, scope = 'global', relatedMemory = '') {
    const id = `${sessionId}:${turn}`
    if (this.jobs.get(id) !== undefined) return
    const now = new Date().toISOString()
    await this.jobs.put(id, {
      id,
      sessionId,
      turn,
      title: candidateTitle(userText, scope),
      narrative: candidateNarrative(userText, assistantText, toolOutcomes, turnOutcome, scope),
      userText,
      assistantText,
      profileProcessed: false,
      profileManaged,
      toolOutcomes,
      turnOutcome,
      scope,
      relatedMemory,
      ...(route?.provider && route?.model ? { provider: route.provider, model: route.model } : {}),
      createdAt: now,
      updatedAt: now,
      attempts: 0,
      nextAttemptAt: now,
    })
    this.wake()
  }

  wake() {
    if (this.stopped) return
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = undefined
      this.drain = this.drain.then(() => this.drainDue()).catch(error => {
        this.ctx.logger.warn(`morrow-memory: background drain failed: ${errorText(error)}`)
      })
    }, 0)
  }

  async drainDue() {
    if (this.stopped) return
    const now = Date.now()
    let nextWake
    for (const [, job] of [...this.jobs.entries()].sort((a, b) => a[1].createdAt.localeCompare(b[1].createdAt))) {
      const due = Date.parse(job.nextAttemptAt)
      if (due > now) {
        nextWake = nextWake === undefined ? due : Math.min(nextWake, due)
        continue
      }
      let current = job
      try {
        this.abort.signal.throwIfAborted()
        if (current.profileProcessed !== true) {
          if (current.memoryPlan === undefined) {
            const memoryPlan = await this.createMemoryPlan(current)
            current = { ...current, memoryPlan, updatedAt: new Date().toISOString() }
            await this.jobs.put(current.id, current)
          }
          if (current.profileApplied !== true) {
            await this.applyProfilePlan(current)
            current = { ...current, profileApplied: true, updatedAt: new Date().toISOString() }
            await this.jobs.put(current.id, current)
          }
          if (current.workingApplied !== true) {
            await this.applyWorkingPlan(current)
            current = { ...current, workingApplied: true, updatedAt: new Date().toISOString() }
            await this.jobs.put(current.id, current)
          }
          current = await this.storeVerifiedLessons(current)
          current = { ...current, profileProcessed: true, updatedAt: new Date().toISOString() }
          await this.jobs.put(current.id, current)
        }
        await callStore(this.client, {
          entityName: `workspace-${workingScopeTag(current.scope)}`,
          type: 'discovery',
          title: current.title,
          narrative: current.narrative,
          facts: [current.userText],
          visibility: 'project',
        })
        await this.jobs.delete(job.id)
      } catch (error) {
        const attempts = job.attempts + 1
        const nextAttemptAt = new Date(Date.now() + retryDelay(attempts - 1)).toISOString()
        await this.jobs.put(job.id, {
          ...current,
          attempts,
          nextAttemptAt,
          updatedAt: new Date().toISOString(),
          lastError: errorText(error).slice(0, 500),
        })
        nextWake = nextWake === undefined ? Date.parse(nextAttemptAt) : Math.min(nextWake, Date.parse(nextAttemptAt))
      }
    }
    if (!this.stopped && nextWake !== undefined) {
      this.timer = setTimeout(() => {
        this.timer = undefined
        this.wake()
      }, Math.max(0, nextWake - Date.now()))
    }
  }

  async createMemoryPlan(job) {
    if (job.provider === undefined || job.model === undefined) return
    return this.memoryPlanner(
      this.ctx,
      { provider: job.provider, model: job.model },
      job,
      this.profileStore?.all() ?? [],
      this.workingStore?.snapshot(job.scope) ?? { notes: [], episodes: [] },
      this.abort.signal,
    )
  }

  async applyProfilePlan(job) {
    const plan = job.memoryPlan ?? { profileItems: [] }
    if (job.profileManaged !== true && this.profileStore !== undefined) {
      for (const candidate of plan.profileItems) {
        try {
          await this.profileStore.upsert(candidate, candidate.status, job.id)
        } catch (error) {
          if (!String(error).includes('Secrets and credentials')) throw error
        }
      }
    }
  }

  async applyWorkingPlan(job) {
    if (this.workingStore !== undefined) {
      await this.workingStore.applyPlan(job.memoryPlan ?? { noteChanges: [], episodeChanges: [] }, job.scope)
    }
  }

  async storeVerifiedLessons(job) {
    let current = job
    const stored = new Set(job.lessonStoredKeys ?? [])
    const changes = job.memoryPlan?.episodeChanges ?? []
    for (const change of changes) {
      if (change.action !== 'resolve' || stored.has(change.key)) continue
      const tag = workingScopeTag(job.scope)
      await callStore(this.client, {
        entityName: `workspace-${tag}`,
        type: 'problem-solution',
        title: `[morrow-scope:${tag}] ${compactText(change.problem, 72)}`,
        narrative: `Problem: ${change.problem}\nResolution: ${change.resolution}\nEvidence: ${change.evidence}`,
        facts: [change.resolution, change.evidence],
        concepts: ['morrow', 'verified-lesson'],
        topicKey: `morrow/${tag}/lesson/${change.key}`,
        visibility: 'project',
      })
      stored.add(change.key)
      current = { ...current, lessonStoredKeys: [...stored], updatedAt: new Date().toISOString() }
      await this.jobs.put(current.id, current)
    }
    return current
  }

  async dispose() {
    this.stopped = true
    this.abort.abort(new Error('Morrow memory plugin stopped'))
    if (this.timer !== undefined) clearTimeout(this.timer)
    for (const dispose of this.disposers.splice(0)) dispose()
    await this.drain
    await this.jobs.close()
  }
}

export const testing = {
  candidateNarrative, candidateTitle, compactText, retryDelay, safeDetail, summarizeToolResult, summarizeTurnEnd, validJob,
}
