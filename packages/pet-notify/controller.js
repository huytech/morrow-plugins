export function scheduleIdsFromMessage(message) {
  if (message?.source?.kind !== 'schedule' || !Array.isArray(message.content)) return []
  const text = message.content.find(block => block?.type === 'text')?.text
  if (typeof text !== 'string') return []
  const lines = text.split('\n')
  if (lines[0] === '[SCHEDULE REMINDER]') {
    const line = lines.find(value => value.startsWith('schedule_id_json: '))
    if (line === undefined) return []
    try {
      const id = JSON.parse(line.slice('schedule_id_json: '.length))
      return typeof id === 'string' && id.length > 0 ? [id] : []
    } catch { return [] }
  }
  if (lines[0] !== '[SCHEDULE REMINDER BATCH]') return []
  const line = lines.find(value => value.startsWith('reminders_json: '))
  if (line === undefined) return []
  try {
    const reminders = JSON.parse(line.slice('reminders_json: '.length))
    if (!Array.isArray(reminders)) return []
    return reminders.map(item => item?.schedule_id).filter(id => typeof id === 'string' && id.length > 0)
  } catch { return [] }
}

export class PetStateController {
  constructor(write, schedule = setTimeout, cancel = clearTimeout) {
    this.write = write
    this.schedule = schedule
    this.cancel = cancel
    this.running = new Map()
    this.approvals = new Set()
    this.scheduledTurns = new Map()
    this.disposed = false
    this.last = undefined
    this.resetTimer = undefined
    this.publish('idle')
  }

  observe(session, event) {
    const sessionId = String(session.id)
    if (event.type === 'turn/start') {
      this.running.set(sessionId, 'thinking')
      this.clearTransient()
      this.publishBase()
      return
    }
    if (event.type === 'approval/asked') {
      this.approvals.add(`${sessionId}:${String(event.data.id)}`)
      this.clearTransient()
      this.publishBase()
      return
    }
    if (event.type === 'approval/decided') {
      this.approvals.delete(`${sessionId}:${String(event.data.id)}`)
      this.publishBase()
      return
    }
    if (event.type === 'assistant/message' && this.approvals.size === 0) {
      this.publishTransient('speaking', 2500)
      return
    }
    if (event.type === 'tool/call') {
      this.clearTransient()
      this.running.set(sessionId, 'working')
      this.publishBase()
      return
    }
    if (event.type === 'tool/result' || event.type === 'step/start') {
      this.clearTransient()
      this.running.set(sessionId, 'thinking')
      this.publishBase()
      return
    }
    if (event.type !== 'turn/end') return

    const scheduleTitle = this.scheduledTurns.get(`${sessionId}:${String(event.data.turn)}`)
    this.scheduledTurns.delete(`${sessionId}:${String(event.data.turn)}`)
    this.running.delete(sessionId)
    for (const key of this.approvals) {
      if (key.startsWith(`${sessionId}:`)) this.approvals.delete(key)
    }
    const kind = event.data.reason?.kind
    if (scheduleTitle !== undefined && kind === 'error') this.publishSchedule('schedule_error', 7000, scheduleTitle)
    else if (scheduleTitle !== undefined && kind === 'completed') this.publishSchedule('schedule_done', 6000, scheduleTitle)
    else if (this.approvals.size > 0 || this.running.size > 0) this.publishBase()
    else if (kind === 'error') this.publishTransient('error', 7000)
    else if (kind === 'completed') this.publishTransient('done', 5000)
    else this.publishBase()
  }

  observeClaim(sessionId, turn, title) {
    this.scheduledTurns.set(`${String(sessionId)}:${String(turn)}`, Promise.resolve(title).catch(() => undefined))
  }

  notifyFollowup(title) {
    this.publishTransient('followup_due', 9000, typeof title === 'string' ? title : undefined)
  }

  publishBase() {
    if (this.approvals.size > 0) this.publish('attention')
    else if ([...this.running.values()].includes('working')) this.publish('working')
    else if (this.running.size > 0) this.publish('thinking')
    else this.publish('idle')
  }

  publishSchedule(state, duration, title) {
    void title.then(label => {
      if (!this.disposed) this.publishTransient(state, duration, label)
    })
  }

  publishTransient(state, duration, label) {
    this.clearTransient()
    this.publish(state, label)
    this.resetTimer = this.schedule(() => {
      this.resetTimer = undefined
      this.publishBase()
    }, duration)
  }

  publish(state, label) {
    const key = label === undefined ? state : `${state}\u0000${label}`
    if (this.last === key) return
    this.last = key
    this.write(state, label)
  }

  clearTransient() {
    if (this.resetTimer === undefined) return
    this.cancel(this.resetTimer)
    this.resetTimer = undefined
  }

  dispose() {
    this.disposed = true
    this.clearTransient()
    this.scheduledTurns.clear()
    this.write('exit')
  }
}
