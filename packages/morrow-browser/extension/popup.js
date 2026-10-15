const urlInput = document.querySelector('#url')
const statusDot = document.querySelector('#status-dot')
const statusTitle = document.querySelector('#status-title')
const statusDetail = document.querySelector('#status-detail')
const connectButton = document.querySelector('#connect')
const disconnectButton = document.querySelector('#disconnect')

function renderStatus(response = {}) {
  const state = response.state || 'disconnected'
  const views = {
    connected: ['Morrow is connected', response.tabId ? `Ready on Chrome tab ${response.tabId}.` : 'Ready to find or open a Chrome tab.'],
    waiting: ['Waiting for Morrow', 'Open Morrow and enable the Morrow Browser plugin.'],
    selected: ['Tab selected', `Chrome tab ${response.tabId} is selected; reconnecting to Morrow.`],
    disabled: ['Connection is off', 'Connect when you want Morrow to use Chrome.'],
    disconnected: ['Not connected', response.message || 'Open Morrow and try connecting again.'],
  }
  const [title, detail] = views[state] || views.disconnected
  statusTitle.textContent = title
  statusDetail.textContent = detail
  statusDot.className = `status-dot ${state === 'connected' ? 'connected' : state === 'waiting' || state === 'selected' ? 'waiting' : ''}`
  connectButton.textContent = state === 'connected' ? 'Reconnect' : 'Connect to Morrow'
  disconnectButton.disabled = state === 'disabled'
}

async function refresh() {
  const saved = await chrome.storage.local.get(['serverUrl'])
  const serverUrl = !saved.serverUrl || saved.serverUrl === 'ws://127.0.0.1:8765' ? 'ws://127.0.0.1:8766' : saved.serverUrl
  if (serverUrl !== saved.serverUrl) await chrome.storage.local.set({ serverUrl })
  urlInput.value = serverUrl
  renderStatus(await chrome.runtime.sendMessage({ type: 'popupStatus' }))
}

connectButton.addEventListener('click', async () => {
  const serverUrl = urlInput.value.trim()
  if (!serverUrl) return renderStatus({ state: 'disconnected', message: 'Enter a local bridge address first.' })
  connectButton.disabled = true
  await chrome.storage.local.set({ serverUrl })
  renderStatus(await chrome.runtime.sendMessage({ type: 'enableBridge' }))
  connectButton.disabled = false
})

disconnectButton.addEventListener('click', async () => {
  disconnectButton.disabled = true
  renderStatus(await chrome.runtime.sendMessage({ type: 'disconnect' }))
})

void refresh()
