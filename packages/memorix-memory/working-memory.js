import { createHash, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'

const MAX_KEY_CHARS = 120
const MAX_VALUE_CHARS = 2_000
const MAX_REASON_CHARS = 500
const MAX_PROMPT_CHARS = 6_000
const SENSITIVE_MARKERS = [
  'api_key=', 'api key:', 'apikey=', 'password=', 'password:', 'passwd=', 'secret=', 'secret:',
  'access_token=', 'access token:', 'refresh_token=', 'refresh token:', 'authorization: bearer ',
  'github_pat_', 'ghp_',
]

function cleanText(value, limit) {
  if (typeof value !== 'string') return ''
  const text = value.replaceAll(/\s+/gu, ' ').trim()
  return text.length <= limit ? text : text.slice(0, limit)
}

function validNote(value) {
  return value !== null && typeof value === 'object'
    && typeof value.id === 'string' && typeof value.key === 'string'
    && typeof value.value === 'string' && typeof value.reason === 'string'
    && ['active', 'resolved', 'superseded'].includes(value.status)
    && typeof value.createdAt === 'string' && typeof value.updatedAt === 'string'
}

function validEpisode(value) {
  return value !== null && typeof value === 'object'
    && typeof value.id === 'string' && typeof value.key === 'string'
    && typeof value.problem === 'string' && typeof value.reason === 'string'
    && ['pending', 'resolved'].includes(value.status)
    && (value.resolution === undefined || typeof value.resolution === 'string')
    && (value.evidence === undefined || typeof value.evidence === 'string')
    && typeof value.createdAt === 'string' && typeof value.updatedAt === 'string'
}

function validScope(value) {
  return value !== null && typeof value === 'object'
    && typeof value.label === 'string'
    && Array.isArray(value.notes) && value.notes.every(validNote)
    && Array.isArray(value.episodes) && value.episodes.every(validEpisode)
}

function sameKey(left, right) {
  return left.localeCompare(right, undefined, { sensitivity: 'accent' }) === 0
}

function containsSensitive(...values) {
  const text = values.join(' ').toLocaleLowerCase('en-US')
  return SENSITIVE_MARKERS.some(marker => text.includes(marker))
    || text.startsWith('sk-') || [' sk-', '=sk-', ':sk-'].some(marker => text.includes(marker))
}

export function normalizeWorkingScope(value) {
  if (typeof value !== 'string' || value.trim() === '') return 'global'
  return value.trim().replaceAll('\\', '/').replaceAll(/\/+$/gu, '').toLocaleLowerCase('en-US') || 'global'
}

export function scopeForSession(session) {
  return normalizeWorkingScope(session?.header?.cwd)
}

export function workingScopeTag(scope) {
  return createHash('sha256').update(normalizeWorkingScope(scope)).digest('hex').slice(0, 12)
}

export function defaultWorkingMemoryPath(env = process.env) {
  return env.MORROW_WORKING_MEMORY_PATH?.trim() || join(homedir(), '.memorix', 'morrow-working-memory.json')
}

export class WorkingMemoryStore {
  static async open(path = defaultWorkingMemoryPath()) {
    const scopes = new Map()
    try {
      const decoded = JSON.parse(await readFile(path, 'utf8'))
      if (decoded?.version === 1 && Array.isArray(decoded.notes) && decoded.notes.every(validNote)
        && Array.isArray(decoded.episodes) && decoded.episodes.every(validEpisode)) {
        scopes.set('global', scopeRecord('global', decoded.notes, decoded.episodes))
      } else if (decoded?.version === 2 && decoded.scopes !== null && typeof decoded.scopes === 'object'
        && Object.values(decoded.scopes).every(validScope)) {
        for (const [key, value] of Object.entries(decoded.scopes)) {
          scopes.set(normalizeWorkingScope(key), scopeRecord(value.label, value.notes, value.episodes))
        }
      } else {
        throw new Error('invalid working-memory document')
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') throw new Error(`Could not read Morrow working memory ${path}: ${String(error)}`)
    }
    return new WorkingMemoryStore(path, scopes)
  }

  constructor(path, scopes = new Map()) {
    this.path = path
    this.scopes = scopes
    this.writes = Promise.resolve()
  }

  bucket(scope = 'global', create = false) {
    const key = normalizeWorkingScope(scope)
    let bucket = this.scopes.get(key)
    if (bucket === undefined && create) {
      bucket = scopeRecord(scope)
      this.scopes.set(key, bucket)
    }
    return bucket
  }

  allNotes(status = 'all', scope = 'global') {
    const bucket = this.bucket(scope)
    if (bucket === undefined) return []
    return [...bucket.notes.values()]
      .filter(item => status === 'all' || item.status === status)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(item => structuredClone(item))
  }

  allEpisodes(status = 'all', scope = 'global') {
    const bucket = this.bucket(scope)
    if (bucket === undefined) return []
    return [...bucket.episodes.values()]
      .filter(item => status === 'all' || item.status === status)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(item => structuredClone(item))
  }

  snapshot(scope = 'global') {
    return { notes: this.allNotes('all', scope), episodes: this.allEpisodes('all', scope) }
  }

  async applyPlan(plan, scope = 'global') {
    const bucket = this.bucket(scope, true)
    let changed = false
    for (const change of plan.noteChanges ?? []) changed = this.applyNote(bucket, change) || changed
    for (const change of plan.episodeChanges ?? []) changed = this.applyEpisode(bucket, change) || changed
    if (changed) await this.persist()
  }

  applyNote(bucket, change) {
    const key = cleanText(change?.key, MAX_KEY_CHARS)
    if (key === '') return false
    const existing = [...bucket.notes.values()].find(item => sameKey(item.key, key))
    const now = new Date().toISOString()
    if (change.action === 'resolve' || change.action === 'supersede') {
      if (existing === undefined) return false
      bucket.notes.set(existing.id, {
        ...existing,
        value: cleanText(change.value, MAX_VALUE_CHARS) || existing.value,
        status: change.action === 'resolve' ? 'resolved' : 'superseded',
        reason: cleanText(change.reason, MAX_REASON_CHARS) || existing.reason,
        updatedAt: now,
      })
      return true
    }
    const value = cleanText(change.value, MAX_VALUE_CHARS)
    if (change.action !== 'upsert' || value === '' || containsSensitive(key, value, change.reason)) return false
    const item = {
      id: existing?.id ?? randomUUID(), key, value, status: 'active',
      reason: cleanText(change.reason, MAX_REASON_CHARS),
      createdAt: existing?.createdAt ?? now, updatedAt: now,
    }
    bucket.notes.set(item.id, item)
    return true
  }

  applyEpisode(bucket, change) {
    const key = cleanText(change?.key, MAX_KEY_CHARS)
    if (key === '') return false
    const existing = [...bucket.episodes.values()].find(item => sameKey(item.key, key))
    const now = new Date().toISOString()
    if (change.action === 'open') {
      const problem = cleanText(change.problem, MAX_VALUE_CHARS)
      if (problem === '' || containsSensitive(key, problem, change.reason)) return false
      const item = {
        id: existing?.id ?? randomUUID(), key, problem, status: 'pending',
        reason: cleanText(change.reason, MAX_REASON_CHARS),
        createdAt: existing?.createdAt ?? now, updatedAt: now,
      }
      bucket.episodes.set(item.id, item)
      return true
    }
    if (change.action !== 'resolve' || existing === undefined || existing.status !== 'pending') return false
    const resolution = cleanText(change.resolution, MAX_VALUE_CHARS)
    const evidence = cleanText(change.evidence, MAX_VALUE_CHARS)
    if (resolution === '' || evidence === ''
      || containsSensitive(key, existing.problem, resolution, evidence, change.reason)) return false
    bucket.episodes.set(existing.id, {
      ...existing, status: 'resolved', resolution, evidence,
      reason: cleanText(change.reason, MAX_REASON_CHARS) || existing.reason,
      updatedAt: now,
    })
    return true
  }

  promptText(scope = 'global') {
    const active = this.allNotes('active', scope)
    if (active.length === 0) return ''
    const lines = [
      '## Morrow Project Memory',
      `Scope: ${scope}`,
      'Apply active notes only inside this workspace. Long-term lessons are retrieved from Memorix when relevant.',
    ]
    if (active.length > 0) {
      lines.push('### Active Notes')
      for (const item of active) if (!pushBounded(lines, `- ${item.key}: ${item.value}`)) break
    }
    return lines.join('\n')
  }

  persist() {
    const scopes = {}
    for (const [key, bucket] of [...this.scopes.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      scopes[key] = {
        label: bucket.label,
        notes: [...bucket.notes.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        episodes: [...bucket.episodes.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      }
    }
    const document = JSON.stringify({ version: 2, scopes }, null, 2) + '\n'
    this.writes = this.writes.then(async () => {
      await mkdir(dirname(this.path), { recursive: true })
      const temporary = `${this.path}.${process.pid}.${randomUUID()}.tmp`
      await writeFile(temporary, document, 'utf8')
      await rename(temporary, this.path)
    })
    return this.writes
  }

  close() { return this.writes }
}

function scopeRecord(label, notes = [], episodes = []) {
  return {
    label: typeof label === 'string' && label.trim() !== '' ? label : 'global',
    notes: new Map(notes.map(item => [item.id, structuredClone(item)])),
    episodes: new Map(episodes.map(item => [item.id, structuredClone(item)])),
  }
}

function pushBounded(lines, line) {
  if ([...lines, line].join('\n').length > MAX_PROMPT_CHARS) return false
  lines.push(line)
  return true
}

export const testing = { cleanText, containsSensitive, validEpisode, validNote, validScope }
