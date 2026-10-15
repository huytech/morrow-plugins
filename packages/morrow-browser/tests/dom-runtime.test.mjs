import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { parseHTML } from 'linkedom'

const worker = await readFile(new URL('../extension/service-worker.js', import.meta.url), 'utf8')
const match = worker.match(/const DOM_RUNTIME_SOURCE = `([\s\S]*?)`\r?\n\r?\nfunction debuggee/)
assert.ok(match, 'DOM runtime source must remain extractable')

const { window } = parseHTML(`<!doctype html><html><head><title>Fixture</title></head><body>
  <section data-testid="left-panel"><button aria-label="Save">Left save</button></section>
  <section data-testid="right-panel"><button aria-label="Save">Right save</button></section>
  <input aria-label="Email address" placeholder="Email" value="before">
  <div role="treeitem" aria-label="IT Group">IT Group preview</div>
</body></html>`)

window.location = new URL('https://example.test/page')
window.getComputedStyle = (element) => ({
  display: element.getAttribute('data-display') ?? 'block',
  visibility: 'visible',
  opacity: '1',
  overflowY: element.getAttribute('data-overflow') ?? 'visible',
})
window.Element.prototype.getBoundingClientRect = function () {
  const index = Array.from(window.document.querySelectorAll('body *')).indexOf(this)
  return { left: 10, top: 10 + Math.max(0, index) * 40, width: 180, height: 30, x: 10, y: 10 + Math.max(0, index) * 40 }
}
window.Element.prototype.scrollIntoView = function () {}
window.document.elementFromPoint = (x, y) => Array.from(window.document.querySelectorAll('body *')).find((element) => {
  const rect = element.getBoundingClientRect()
  return x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height
}) ?? null

const context = vm.createContext(window)
vm.runInContext(match[1], context)
const runtime = context.__morrowDomRuntime
assert.equal(runtime.version, 1)

const snapshot = runtime.snapshot({ interactiveOnly: false, max: 50 })
assert.equal(snapshot.title, 'Fixture')
assert.ok(snapshot.nodes.some((node) => node.testId === 'left-panel'))
assert.ok(snapshot.nodes.some((node) => node.placeholder === 'Email'))

const ambiguous = runtime.locate({ role: 'button', name: 'Save', exact: true, interactiveOnly: true })
assert.equal(ambiguous.count, 2)

const leftPanel = snapshot.nodes.find((node) => node.testId === 'left-panel')
const scoped = runtime.locate({ role: 'button', name: 'Save', withinRef: leftPanel.ref, exact: true, interactiveOnly: true })
assert.equal(scoped.count, 1)
assert.equal(scoped.matches[0].name, 'Save')

const input = runtime.locate({ placeholder: 'Email', exact: true, interactiveOnly: true })
assert.equal(input.count, 1)
assert.equal(input.matches[0].value, 'before')

const oldRef = input.matches[0].ref
runtime.snapshot({ interactiveOnly: true, max: 50 })
assert.throws(() => runtime.inspect(oldRef), /stale/)

const recovered = runtime.snapshot({ rootRef: leftPanel.ref, interactiveOnly: false, max: 50 })
assert.equal(recovered.rootRefRecovered, true)
assert.equal(recovered.requestedRootRef, leftPanel.ref)
assert.ok(recovered.nodes.some((node) => node.placeholder === 'Email'))

console.log('DOM runtime tests passed')
