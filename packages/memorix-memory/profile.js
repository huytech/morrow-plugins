import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'

const MAX_KEY_CHARS = 120
const MAX_CATEGORY_CHARS = 80
const MAX_VALUE_CHARS = 2_000
const MAX_REASON_CHARS = 500
const MAX_PROMPT_CHARS = 6_000
const SECRET_LABELS = ['api key', 'apikey', 'password', 'passwd', 'secret', 'access token', 'refresh token', 'credential']
const SECRET_VALUE_MARKERS = [
  'api_key=', 'api key:', 'apikey=', 'password=', 'password:', 'passwd=', 'secret=', 'secret:',
  'access_token=', 'access token:', 'refresh_token=', 'refresh token:', 'authorization: bearer ',
  'github_pat_', 'ghp_',
]

function cleanText(value, limit) {
  if (typeof value !== 'string') return ''
  const text = value.replaceAll(/\s+/gu, ' ').trim()
  return text.length <= limit ? text : text.slice(0, limit)
}

function validItem(value) {
  return value !== null && typeof value === 'object'
    && typeof value.id === 'string' && typeof value.key === 'string'
    && typeof value.value === 'string' && typeof value.category === 'string'
    && ['active', 'pending'].includes(value.status)
    && typeof value.reason === 'string' && typeof value.createdAt === 'string'
    && typeof value.updatedAt === 'string'
    && (value.confidence === undefined || (typeof value.confidence === 'number' && Number.isFinite(value.confidence)))
    && (value.evidenceCount === undefined || (Number.isInteger(value.evidenceCount) && value.evidenceCount > 0))
    && (value.lastEvidenceId === undefined || typeof value.lastEvidenceId === 'string')
}

function secretLike(key, category, value = '') {
  const label = `${key} ${category}`.toLocaleLowerCase('en-US')
  const content = value.toLocaleLowerCase('en-US')
  return SECRET_LABELS.some(term => label.includes(term))
    || SECRET_VALUE_MARKERS.some(term => content.includes(term))
    || content.startsWith('sk-') || [' sk-', '=sk-', ':sk-'].some(marker => content.includes(marker))
}

function normalizeInput(args) {
  const key = cleanText(args?.key, MAX_KEY_CHARS)
  const value = cleanText(args?.value, MAX_VALUE_CHARS)
  const category = cleanText(args?.category, MAX_CATEGORY_CHARS)
  const reason = cleanText(args?.reason, MAX_REASON_CHARS)
  const numericConfidence = Number(args?.confidence)
  const confidence = Number.isFinite(numericConfidence) ? Math.max(0, Math.min(1, numericConfidence)) : undefined
  if (key === '') throw new Error('Profile key is required.')
  if (value === '') throw new Error('Profile value is required.')
  if (secretLike(key, category, value)) throw new Error('Secrets and credentials cannot be stored in the Morrow profile.')
  return { key, value, category, reason, confidence }
}

export function defaultProfilePath(env = process.env) {
  return env.MORROW_PROFILE_PATH?.trim() || join(homedir(), '.memorix', 'morrow-profile.json')
}

export class ProfileStore {
  static async open(path = defaultProfilePath()) {
    let items = []
    try {
      const decoded = JSON.parse(await readFile(path, 'utf8'))
      if (decoded?.version !== 1 || !Array.isArray(decoded.items) || !decoded.items.every(validItem)) {
        throw new Error('invalid profile document')
      }
      items = decoded.items
    } catch (error) {
      if (error?.code !== 'ENOENT') throw new Error(`Could not read Morrow profile ${path}: ${String(error)}`)
    }
    return new ProfileStore(path, items)
  }

  constructor(path, items = []) {
    this.path = path
    this.items = new Map(items.map(item => [item.id, structuredClone(item)]))
    this.writes = Promise.resolve()
  }

  all(status = 'all') {
    return [...this.items.values()]
      .filter(item => status === 'all' || item.status === status)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(item => structuredClone(item))
  }

  find(reference) {
    const normalized = cleanText(reference, MAX_KEY_CHARS)
    return this.items.get(normalized)
      ?? [...this.items.values()].find(item => item.key.localeCompare(normalized, undefined, { sensitivity: 'accent' }) === 0)
  }

  findForWrite(key, status) {
    const matches = [...this.items.values()]
      .filter(item => item.key.localeCompare(key, undefined, { sensitivity: 'accent' }) === 0)
    if (status === 'pending') return matches.find(item => item.status === 'pending')
    return matches.find(item => item.status === 'active') ?? matches[0]
  }

  async upsert(args, status, evidenceId) {
    const input = normalizeInput(args)
    const existing = this.findForWrite(input.key, status)
    if (evidenceId !== undefined && existing?.lastEvidenceId === evidenceId) return structuredClone(existing)
    const now = new Date().toISOString()
    const item = {
      id: existing?.id ?? randomUUID(),
      key: input.key,
      value: input.value,
      category: input.category,
      status,
      reason: input.reason,
      confidence: input.confidence ?? existing?.confidence ?? (status === 'active' ? 1 : 0.65),
      evidenceCount: (existing?.evidenceCount ?? 0) + 1,
      ...(evidenceId === undefined ? {} : { lastEvidenceId: evidenceId }),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    this.items.set(item.id, item)
    if (status === 'active') {
      for (const candidate of [...this.items.values()]) {
        if (candidate.id !== item.id && candidate.status === 'pending' && sameKey(candidate.key, item.key)) {
          this.items.delete(candidate.id)
        }
      }
    }
    await this.persist()
    return structuredClone(item)
  }

  async approve(reference) {
    const normalized = cleanText(reference, MAX_KEY_CHARS)
    const existing = this.items.get(normalized)
      ?? [...this.items.values()].find(item => item.status === 'pending'
        && item.key.localeCompare(normalized, undefined, { sensitivity: 'accent' }) === 0)
      ?? this.find(normalized)
    if (existing === undefined) throw new Error(`Profile item was not found: ${reference}`)
    const item = { ...existing, status: 'active', confidence: 1, updatedAt: new Date().toISOString() }
    for (const candidate of [...this.items.values()]) {
      if (candidate.id !== item.id && candidate.status === 'active' && sameKey(candidate.key, item.key)) {
        this.items.delete(candidate.id)
      }
    }
    this.items.set(item.id, item)
    await this.persist()
    return structuredClone(item)
  }

  async remove(reference) {
    const existing = this.find(reference)
    if (existing === undefined) return false
    this.items.delete(existing.id)
    await this.persist()
    return true
  }

  promptText() {
    const active = this.all('active')
    const soft = this.all('pending').filter(item => (item.evidenceCount ?? 1) >= 2 && (item.confidence ?? 0) >= 0.8)
    if (active.length === 0 && soft.length === 0) return ''
    const lines = ['## Morrow User Profile', 'These user-confirmed facts are always available. Apply them naturally and do not mention this profile unless relevant.']
    for (const item of active) {
      const label = item.category === '' ? item.key : `${item.category}/${item.key}`
      const line = `- ${label}: ${item.value}`
      if ([...lines, line].join('\n').length > MAX_PROMPT_CHARS) break
      lines.push(line)
    }
    if (soft.length > 0) {
      lines.push('### Soft Signals')
      lines.push('These repeated but unconfirmed signals may tune communication style only. Never state them as facts or use them for consequential decisions.')
      for (const item of soft) {
        const label = item.category === '' ? item.key : `${item.category}/${item.key}`
        const line = `- ${label}: ${item.value}`
        if ([...lines, line].join('\n').length > MAX_PROMPT_CHARS) break
        lines.push(line)
      }
    }
    return lines.join('\n')
  }

  persist() {
    const document = JSON.stringify({ version: 1, items: this.all() }, null, 2) + '\n'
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

const outputSchema = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    action: { type: 'string' },
    item: { type: 'object', additionalProperties: true },
    items: { type: 'array' },
    removed: { type: 'boolean' },
  },
  required: ['ok', 'action'],
  additionalProperties: true,
}

export function profileTool(store) {
  return {
    name: 'morrow_profile',
    host: 'independent',
    description: 'Manage the small always-available Morrow user profile. Use set for stable facts or preferences explicitly confirmed by the user; use propose for useful inferences that should remain pending; use approve after the user confirms a pending item; use remove or list on request. Keys and categories are free-form. Never store secrets, temporary conversation, or uncertain claims as active profile.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['set', 'propose', 'approve', 'remove', 'list'], description: 'Profile operation.' },
        key: { type: 'string', description: 'Short stable key chosen for the fact or preference. Free-form.' },
        value: { type: 'string', description: 'Profile value for set or propose.' },
        category: { type: 'string', description: 'Optional free-form grouping such as identity, communication, locale, or work-style.' },
        reason: { type: 'string', description: 'Brief evidence or reason for saving/proposing this item.' },
        reference: { type: 'string', description: 'Item id or key for approve/remove.' },
        status: { type: 'string', enum: ['active', 'pending', 'all'], description: 'Optional list filter.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: outputSchema,
      render(_args, value) { return [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
    },
    async execute(args) {
      switch (args.action) {
        case 'set': return { ok: true, action: 'set', item: await store.upsert(args, 'active') }
        case 'propose': return { ok: true, action: 'propose', item: await store.upsert(args, 'pending') }
        case 'approve': return { ok: true, action: 'approve', item: await store.approve(args.reference ?? args.key ?? '') }
        case 'remove': return { ok: true, action: 'remove', removed: await store.remove(args.reference ?? args.key ?? '') }
        case 'list': return { ok: true, action: 'list', items: store.all(args.status ?? 'all') }
        default: throw new Error(`Unsupported profile action: ${String(args.action)}`)
      }
    },
  }
}

export const testing = { cleanText, normalizeInput, secretLike, validItem }

function sameKey(left, right) {
  return left.localeCompare(right, undefined, { sensitivity: 'accent' }) === 0
}
