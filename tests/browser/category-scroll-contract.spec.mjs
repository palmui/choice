import { test } from './coverage-fixture.mjs'

async function runScrollCase({ name, direction, scale, trigger }) {
  const { mountCategoryPickerScroll, mountChoiceChips } = await import('/dist/index.js')
  const sandbox = document.createElement('section')
  document.body.append(sandbox)
  const bindings = []
  const own = binding => { bindings.push(binding); return binding }
  const eq = (actual, expected, message) => {
    if (!Object.is(actual, expected)) throw new Error(message + ': expected ' + expected + ', got ' + actual)
  }
  const near = (actual, expected, message) => {
    if (Math.abs(actual - expected) > 1) throw new Error(message + ': expected ' + expected + ', got ' + actual)
  }
  async function until(predicate, message) {
    for (let i = 0; i < 40; i++) {
      if (predicate()) return
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    throw new Error(message)
  }
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  function fixture(direction = 'ltr') {
    const root = document.createElement('div')
    root.style.cssText = 'position:relative;width:200px;margin:12px;direction:ltr'
    sandbox.append(root)
    const viewport = document.createElement('div')
    viewport.style.cssText = 'width:200px;overflow:auto;scrollbar-width:none;scroll-behavior:auto;direction:' + direction
    viewport.id = 'category-contract-' + sandbox.children.length
    const track = document.createElement('div')
    track.style.cssText = 'display:flex;width:640px;gap:0;align-items:stretch'
    viewport.append(track)
    const buttons = Array.from({ length: 8 }, (_, index) => {
      const button = document.createElement('button')
      button.style.cssText = 'box-sizing:border-box;flex:0 0 80px;min-width:0;width:80px;height:30px;margin:0'
      button.setAttribute('role', 'radio'); button.textContent = String(index); track.append(button)
      return button
    })
    function edge(side, width) {
      const node = document.createElement('div'), button = document.createElement('button')
      node.style.cssText = 'position:absolute;top:0;z-index:1;' + side + ':0'
      button.style.cssText = 'box-sizing:border-box;width:' + width + 'px;min-width:0;height:30px;margin:0;padding:0'
      button.textContent = side; node.append(button)
      return [node, button]
    }
    const [leftEdge, left] = edge('left', 24), [rightEdge, right] = edge('right', 40)
    root.append(leftEdge, viewport, rightEdge)
    const mount = () => own(mountCategoryPickerScroll(viewport, track, left, right))
    const edges = (l, r) => { eq(leftEdge.hidden, !l, 'left edge'); eq(rightEdge.hidden, !r, 'right edge') }
    return { root, viewport, track, buttons, leftEdge, rightEdge, left, right, mount, edges }
  }
  const click = button => button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  try {
    switch (name) {
      case 'physical scroll arrows work in both directions and ignore canceled and disabled input': {
        for (const direction of ['ltr', 'rtl']) {
          const f = fixture(direction), binding = f.mount(), v = f.viewport
          eq(f.left.getAttribute('aria-controls'), v.id, 'left controls viewport')
          eq(f.right.getAttribute('aria-controls'), v.id, 'right controls viewport')
          eq(f.left.type, 'button', 'left is not a submit control'); eq(f.right.type, 'button', 'right is not a submit control')
          f.edges(direction === 'rtl', direction === 'ltr')
          const extent = v.scrollWidth - v.clientWidth
          v.scrollLeft = direction === 'rtl' ? -extent / 2 : extent / 2
          binding.refresh(); f.edges(true, true)
          const center = v.scrollLeft
          for (const arrow of [f.left, f.right]) {
            arrow.addEventListener('click', event => event.preventDefault(), { capture: true, once: true })
            eq(click(arrow), false, 'canceled click'); near(v.scrollLeft, center, 'canceled click cannot scroll')
            arrow.disabled = true; click(arrow); near(v.scrollLeft, center, 'disabled click cannot scroll'); arrow.disabled = false
          }
          click(f.right); near(v.scrollLeft, center + 120, 'physical right step excludes widest arrow twice')
          click(f.left); near(v.scrollLeft, center, 'physical left restores position')
          v.scrollLeft = direction === 'rtl' ? -extent : 0; binding.refresh(); f.edges(false, true)
          v.scrollLeft = direction === 'rtl' ? 0 : extent; binding.refresh(); f.edges(true, false)
          binding.destroy(); f.root.remove()
        }
        break
      }
      case 'edge focus moves to an enabled rendered choice or the viewport': {
        for (const direction of ['ltr', 'rtl']) {
          const f = fixture(direction), binding = f.mount(), v = f.viewport
          const extent = v.scrollWidth - v.clientWidth
          v.scrollLeft = direction === 'rtl' ? -extent / 2 : extent / 2; binding.refresh()
          f.right.focus(); eq(document.activeElement, f.right, 'right arrow initially focused')
          const rightmost = direction === 'rtl' ? f.buttons[0] : f.buttons[7]
          const neighbor = direction === 'rtl' ? f.buttons[1] : f.buttons[6]
          rightmost.disabled = true
          v.scrollLeft = direction === 'rtl' ? 0 : extent; binding.refresh()
          eq(document.activeElement, neighbor, 'disabled edge choice skipped')
          for (const button of f.buttons) button.disabled = true
          v.scrollLeft = direction === 'rtl' ? -extent / 2 : extent / 2; binding.refresh()
          f.left.focus(); eq(document.activeElement, f.left, 'left arrow initially focused')
          v.scrollLeft = direction === 'rtl' ? -extent : 0; binding.refresh()
          eq(document.activeElement, v, 'viewport fallback when no choice is enabled')
          binding.destroy(); f.root.remove()
        }
        break
      }
      case 'hidden and inert choices cannot strand focus on a disappearing arrow': {
        for (const direction of ['ltr', 'rtl']) for (const unavailable of ['visibility', 'inert']) {
          const f = fixture(direction), binding = f.mount(), v = f.viewport
          const extent = v.scrollWidth - v.clientWidth
          const rightmost = direction === 'rtl' ? f.buttons[0] : f.buttons[7]
          const neighbor = direction === 'rtl' ? f.buttons[1] : f.buttons[6]
          if (unavailable === 'visibility') rightmost.style.visibility = 'hidden'
          else rightmost.inert = true
          v.scrollLeft = direction === 'rtl' ? -extent / 2 : extent / 2; binding.refresh()
          f.right.focus(); eq(document.activeElement, f.right, 'arrow initially focused')
          v.scrollLeft = direction === 'rtl' ? 0 : extent; binding.refresh()
          eq(document.activeElement, neighbor, 'unfocusable edge choice skipped: ' + unavailable + '/' + direction)
          const leftmost = direction === 'rtl' ? f.buttons[7] : f.buttons[0]
          const leftNeighbor = direction === 'rtl' ? f.buttons[6] : f.buttons[1]
          if (unavailable === 'visibility') leftmost.style.visibility = 'hidden'
          else leftmost.inert = true
          v.scrollLeft = direction === 'rtl' ? -extent / 2 : extent / 2; binding.refresh()
          f.left.focus(); eq(document.activeElement, f.left, 'left arrow initially focused')
          v.scrollLeft = direction === 'rtl' ? -extent : 0; binding.refresh()
          eq(document.activeElement, leftNeighbor, 'unfocusable left edge choice skipped')
          for (const button of f.buttons) button.inert = true
          v.scrollLeft = direction === 'rtl' ? -extent / 2 : extent / 2; binding.refresh()
          f.right.focus(); v.scrollLeft = direction === 'rtl' ? 0 : extent; binding.refresh()
          eq(document.activeElement, v, 'viewport fallback when all choices are unfocusable')
          binding.destroy(); f.root.remove()
        }
        break
      }
      case 'focus recovery respects application focus callbacks and teardown': {
        for (const destroy of [false, true]) {
          const f = fixture(), binding = f.mount(), v = f.viewport
          const outside = document.createElement('button'); sandbox.append(outside)
          v.scrollLeft = 220; binding.refresh(); f.right.focus()
          let calls = 0
          f.buttons[7].addEventListener('focus', () => { calls++; if (destroy) binding.destroy(); outside.focus() }, { once: true })
          v.scrollLeft = v.scrollWidth; binding.refresh()
          eq(calls, 1, 'application focus callback ran')
          eq(document.activeElement, outside, 'new application focus wins')
          binding.destroy(); f.root.remove(); outside.remove()
        }
        break
      }
      case 'selection and resize changes reconcile without manual refresh': {
        const f = fixture(), v = f.viewport
        f.buttons[7].setAttribute('aria-checked', 'true')
        const binding = f.mount()
        near(v.scrollLeft, 440, 'initial selection revealed')
        f.buttons[7].setAttribute('aria-checked', 'false'); f.buttons[0].setAttribute('aria-checked', 'true')
        await until(() => v.scrollLeft === 0, 'selected first choice not revealed')
        await until(() => f.leftEdge.hidden && !f.rightEdge.hidden, 'scroll event did not update arrows')
        v.scrollLeft = 220; binding.refresh()
        f.buttons[0].setAttribute('aria-checked', 'true'); await frames()
        near(v.scrollLeft, 220, 'unchanged selection does not override manual scrolling')
        f.buttons[0].setAttribute('aria-checked', 'false')
        await frames()
        const replacement = f.buttons[7].cloneNode(true)
        replacement.setAttribute('aria-checked', 'true'); f.buttons[7].replaceWith(replacement)
        await until(() => v.scrollLeft === 440, 'new selected child not revealed')
        v.style.width = '680px'
        await until(() => f.leftEdge.hidden && f.rightEdge.hidden, 'viewport resize did not remove edges')
        v.style.width = '200px'
        await until(() => !f.rightEdge.hidden, 'viewport resize did not restore edges')
        for (const button of f.track.children) button.style.flexBasis = '20px'
        f.track.style.width = '160px'
        await until(() => f.leftEdge.hidden && f.rightEdge.hidden, 'track resize did not remove edges')
        break
      }
      case 'scaled reveal': {
        const f = fixture(direction), v = f.viewport
        f.root.style.transformOrigin = 'left top'
        f.root.style.transform = 'scale(' + scale + ')'
        const changes = []
        const selection = own(mountChoiceChips(f.track, f.buttons.map((button, value) => ({ button, value })),
          { mode: 'single', value: 0, animate: false, onChange: value => changes.push(value) }))
        f.mount()
        const before = document.createElement('button'); sandbox.prepend(before)
        before.focus()
        const target = f.buttons[4]
        near(v.scrollLeft, 0, 'initial scroll')
        eq(selection.value, 0, 'initial selection')
        eq(document.activeElement, before, 'initial outside focus')
        if (trigger === 'selection') selection.setValue(4)
        else target.focus({ preventScroll: true })
        await frames(); await frames()
        const bounds = v.getBoundingClientRect(), rect = target.getBoundingClientRect()
        near(bounds.width, 200 * scale, 'rendered viewport width')
        near(rect.width, 80 * scale, 'rendered choice width')
        eq(v.clientWidth, 200, 'layout viewport width')
        eq(v.scrollWidth, 640, 'layout scroll width')
        f.edges(true, true)
        const start = f.left.getBoundingClientRect().right
        const end = f.right.getBoundingClientRect().left
        if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1 ||
            rect.left < start - 1 || rect.right > end + 1) {
          throw new Error('choice clipped: ' + JSON.stringify({
            scrollLeft: v.scrollLeft, left: rect.left, right: rect.right, start, end,
            viewportLeft: bounds.left, viewportRight: bounds.right,
          }))
        }
        eq(selection.value, trigger === 'selection' ? 4 : 0, 'authoritative selection')
        eq(target.getAttribute('aria-checked'), String(trigger === 'selection'), 'target checked state')
        eq(changes.length, 0, 'silent setter or focus only')
        eq(document.activeElement, trigger === 'selection' ? before : target, 'focus preserved')
        break
      }
      case 'destroy releases native observers and preserves a new owner': {
        const f = fixture(), v = f.viewport
        const resize = window.ResizeObserver, mutation = window.MutationObserver
        const resources = []
        function observed(Native) {
          return class extends Native {
            constructor(callback) { super(callback); this.record = { targets: new Set(), disconnects: 0 }; resources.push(this.record) }
            observe(target, options) { this.record.targets.add(target); return super.observe(target, options) }
            disconnect() { this.record.disconnects++; return super.disconnect() }
          }
        }
        window.ResizeObserver = observed(resize); window.MutationObserver = observed(mutation)
        try {
          const binding = f.mount()
          eq(resources.length, 2, 'both native observer boundaries acquired')
          eq(resources.some(r => r.targets.has(v) && r.targets.has(f.track)), true, 'both geometry targets observed')
          eq(resources.some(r => r.targets.size === 1 && r.targets.has(f.track)), true, 'track mutation observed')
          let error
          try { f.mount() } catch (cause) { error = cause }
          eq(error instanceof TypeError, true, 'duplicate owner rejected')
          eq(resources.length, 2, 'rejected mount acquires no observers')
          binding.destroy(); binding.destroy()
          eq(resources.every(r => r.disconnects === 1), true, 'native observers disconnected exactly once')
          v.scrollLeft = 220; binding.refresh(); const state = [f.leftEdge.hidden, f.rightEdge.hidden].join(',')
          click(f.right); near(v.scrollLeft, 220, 'destroyed arrow cannot scroll')
          f.buttons[7].setAttribute('aria-checked', 'true'); await frames()
          near(v.scrollLeft, 220, 'destroyed selection observer cannot scroll')
          eq([f.leftEdge.hidden, f.rightEdge.hidden].join(','), state, 'destroyed owner leaves edge state')
          const next = f.mount(); binding.destroy(); next.refresh()
          near(v.scrollLeft, 440, 'new owner reveals current selection')
          eq(resources.length, 4, 'remount acquires independent observers')
          next.destroy(); eq(resources.every(r => r.disconnects === 1), true, 'both owners release only their resources')
        } finally { window.ResizeObserver = resize; window.MutationObserver = mutation }
        break
      }
      default: throw new Error('Unknown scroll case: ' + name)
    }
  } finally {
    for (const binding of bindings.reverse()) binding.destroy()
    sandbox.remove()
  }
}

for (const name of [
  'physical scroll arrows work in both directions and ignore canceled and disabled input',
  'edge focus moves to an enabled rendered choice or the viewport',
  'hidden and inert choices cannot strand focus on a disappearing arrow',
  'focus recovery respects application focus callbacks and teardown',
  'selection and resize changes reconcile without manual refresh',
  'destroy releases native observers and preserves a new owner',
]) {
  test(name, async ({ page }) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runScrollCase, { name })
  })
}

for (const direction of ['ltr', 'rtl']) for (const scale of [0.5, 1, 1.5]) for (const trigger of ['selection', 'focus']) {
  test(`reveal ${direction} scale ${scale} via ${trigger}`, async ({ page }) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runScrollCase, { name: 'scaled reveal', direction, scale, trigger })
  })
}
