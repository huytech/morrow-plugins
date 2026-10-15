(() => {
  const REF_ATTRIBUTE = 'data-morrow-browser-ref'

  function isVisible(element) {
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0
  }

  function snapshot() {
    const selector = [
      'a[href]', 'button', 'input', 'textarea', 'select',
      '[role="button"]', '[contenteditable="true"]',
    ].join(',')
    const elements = [...document.querySelectorAll(selector)].filter(isVisible).slice(0, 250)
    const interactive = elements.map((element, index) => {
      const ref = `e${index + 1}`
      element.setAttribute(REF_ATTRIBUTE, ref)
      return {
        ref,
        tag: element.tagName.toLowerCase(),
        role: element.getAttribute('role'),
        text: (element.innerText || element.getAttribute('aria-label') || element.getAttribute('placeholder') || '').trim().slice(0, 200),
        type: element.getAttribute('type'),
        href: element.href || null,
      }
    })
    return {
      url: location.href,
      title: document.title,
      text: document.body?.innerText?.trim().slice(0, 12_000) || '',
      interactive,
    }
  }

  function findByRef(ref) {
    const element = document.querySelector(`[${REF_ATTRIBUTE}="${CSS.escape(ref)}"]`)
    if (!element) throw new Error(`Element ref not found: ${ref}. Take a new snapshot.`)
    return element
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    try {
      if (message.action === '__ping') sendResponse({ ok: true })
      else if (message.action === 'snapshot') sendResponse({ ok: true, result: snapshot() })
      else if (message.action === 'click') {
        const element = findByRef(message.payload.ref)
        element.scrollIntoView({ block: 'center', inline: 'center' })
        element.click()
        sendResponse({ ok: true, result: { clicked: message.payload.ref } })
      } else if (message.action === 'type') {
        const element = findByRef(message.payload.ref)
        element.focus()
        if (!('value' in element) && !element.isContentEditable) throw new Error('Element is not editable')
        if ('value' in element) element.value = message.payload.text
        else element.textContent = message.payload.text
        element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: message.payload.text }))
        element.dispatchEvent(new Event('change', { bubbles: true }))
        if (message.payload.submit) element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }))
        sendResponse({ ok: true, result: { typed: message.payload.ref } })
      } else if (message.action === 'pressKey') {
        const target = document.activeElement || document.body
        for (const type of ['keydown', 'keyup']) {
          target.dispatchEvent(new KeyboardEvent(type, { key: message.payload.key, bubbles: true }))
        }
        sendResponse({ ok: true, result: { key: message.payload.key } })
      } else return false
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) })
    }
    return true
  })
})()
