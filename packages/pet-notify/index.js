import { spawn } from 'node:child_process'
import { access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { PetStateController, scheduleIdsFromMessage } from './controller.js'

export const name = 'morrow-pet-notify'

async function scheduleTitle(ctx, ids) {
  const service = ctx.get('schedule')
  if (service === undefined || typeof service.catalog !== 'function') return undefined
  const catalog = await service.catalog()
  const names = ids.map(id => catalog.find(task => String(task.id) === id)?.title).filter(title => typeof title === 'string')
  if (names.length === 0) return undefined
  const first = names[0].replaceAll('\r', ' ').replaceAll('\n', ' ')
  return names.length === 1 ? first : `${first} +${String(names.length - 1)}`
}

function petCommand(state, label) {
  if (label === undefined || label === '') return state
  return `${state}\t${Buffer.from(String(label).slice(0, 160), 'utf8').toString('base64')}`
}

export async function apply(ctx) {
  if (process.platform !== 'win32') {
    ctx.logger.info('morrow-pet-notify: desktop companion is available on Windows only')
    return
  }

  const executable = fileURLToPath(new URL('./helper/bin/MorrowPet.exe', import.meta.url))
  await access(executable)
  const child = spawn(executable, ['--connected', '--parent', String(process.pid)], {
    stdio: ['pipe', 'ignore', 'pipe'],
    windowsHide: true,
  })
  let diagnostic = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', chunk => { diagnostic = `${diagnostic}${chunk}`.slice(-2000) })
  child.once('error', error => ctx.logger.warn(`morrow-pet-notify: helper failed: ${String(error)}`))
  child.once('exit', code => {
    if (code !== 0 && code !== null) ctx.logger.warn(`morrow-pet-notify: helper exited with ${code}${diagnostic ? `: ${diagnostic}` : ''}`)
  })

  const controller = new PetStateController((state, label) => {
    if (child.exitCode !== null || child.stdin.destroyed) return
    child.stdin.write(`${petCommand(state, label)}\n`)
  })
  const stopObserving = ctx.on('session/event', (session, event) => controller.observe(session, event))
  const stopScheduleClaims = ctx.on('agent/inbox/claimed', ({ agent, message, turn }) => {
    const ids = scheduleIdsFromMessage(message)
    if (ids.length === 0) return
    controller.observeClaim(agent.id, turn, scheduleTitle(ctx, ids))
  })
  const stopFollowups = ctx.provide('morrowPetNotify', {
    notifyFollowup: title => { controller.notifyFollowup(title) },
  })

  ctx.effect(() => async () => {
    stopObserving()
    stopScheduleClaims()
    stopFollowups()
    controller.dispose()
    child.stdin.end()
    if (child.exitCode === null) child.kill()
  }, 'morrow-pet-notify: companion lifecycle')
}
