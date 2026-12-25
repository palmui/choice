import { test, expect } from './coverage-fixture.mjs'

async function install({ direction, width }) {
  const { mountCategoryPickerScroll, mountChoiceChips } = await import('/dist/index.js')
  const host = document.createElement('section')
  host.style.cssText = 'width:' + width + 'px;margin:16px;'
  document.body.append(host)
  const before = document.createElement('button'), after = document.createElement('button')
  before.textContent = 'Before'; after.textContent = 'After'
  const root = document.createElement('div')
  root.className = 'palm-ui-category-picker'
  root.dir = direction
  const viewport = document.createElement('div'), track = document.createElement('div')
  viewport.className = 'palm-ui-category-picker__viewport'
  track.className = 'palm-ui-category-picker__track palm-ui-choice-chips'
  track.dataset.variant = 'solid'
  const items = Array.from({ length: 12 }, (_, value) => {
    const button = document.createElement('button'), label = document.createElement('span')
    button.className = 'palm-ui-choice-chip'
    label.className = 'palm-ui-choice-chip__label'
    label.textContent = 'Item ' + (value + 1)
    button.append(label); track.append(button)
    return { button, value, label }
  })
  function edge(side) {
    const parent = document.createElement('div'), button = document.createElement('button')
    parent.className = 'palm-ui-category-picker__edge palm-ui-category-picker__edge--' + side
    button.className = 'palm-ui-category-picker__arrow palm-ui-button palm-ui-button--sm palm-ui-button--secondary palm-ui-button--icon'
    button.setAttribute('aria-label', side)
    parent.append(button); return { parent, button }
  }
  const left = edge('left'), right = edge('right')
  viewport.append(track); root.append(left.parent, viewport, right.parent)
  host.append(before, root, after)
  const changes = []
  const selection = mountChoiceChips(track, items, { mode: 'single', value: 5, animate: false, onChange: value => changes.push(value) })
  const scroll = mountCategoryPickerScroll(viewport, track, left.button, right.button)
  const target = items[5].button
  function state(button = target) {
    const bounds = viewport.getBoundingClientRect(), rect = button.getBoundingClientRect()
    const start = left.parent.hidden ? bounds.left : Math.max(bounds.left, left.button.getBoundingClientRect().right)
    const end = right.parent.hidden ? bounds.right : Math.min(bounds.right, right.button.getBoundingClientRect().left)
    const hits = [0.2, 0.5, 0.8].map(fraction => button.contains(document.elementFromPoint(rect.left + rect.width * fraction, rect.top + rect.height / 2)))
    return { scroll: viewport.scrollLeft, viewportWidth: viewport.clientWidth, trackWidth: track.offsetWidth,
      width: rect.width, clearWidth: end - start, leftGap: rect.left - start, rightGap: end - rect.right,
      hits, value: selection.value, changes: [...changes], focus: document.activeElement === button,
      outside: document.activeElement === before, focusVisible: button.matches(':focus-visible'),
      checked: button.getAttribute('aria-checked'), tabs: items.map(({ button }) => button.tabIndex) }
  }
  before.focus()
  window.layoutFocus = {
    read: () => state(), next: () => state(items[6].button),
    change(action) {
      switch (action) {
        case 'grow-before': items.slice(0, 5).forEach(({ label }, index) => { label.textContent = 'Extended category description ' + (index + 1) }); break
        case 'resize': host.style.width = '180px'; break
        case 'grow-selected': items[5].label.textContent = 'Extended category description six'; break
        case 'manual': viewport.scrollLeft = 0; break
        case 'equal': items[5].label.textContent = items[5].label.textContent; break
      }
    },
    dispose() { scroll.destroy(); selection.destroy(); host.remove() }
  }
}

async function settle(page) {
  await page.evaluate(() => new Promise(resolve => {
    let count = 0
    function frame() { if (++count === 5) resolve(); else requestAnimationFrame(frame) }
    requestAnimationFrame(frame)
  }))
}

function assertVisible(state) {
  expect(state.width, JSON.stringify(state)).toBeLessThanOrEqual(state.clearWidth + 1)
  expect(state.leftGap, JSON.stringify(state)).toBeGreaterThanOrEqual(-1)
  expect(state.rightGap, JSON.stringify(state)).toBeGreaterThanOrEqual(-1)
  expect(state.hits, JSON.stringify(state)).toEqual([true, true, true])
}

const configurations = []
for (const direction of ['ltr', 'rtl']) for (const width of [288, 640]) {
  for (const action of ['grow-before', 'resize', 'grow-selected']) {
    for (const focus of [true, false]) configurations.push({ direction, width, action, focus })
  }
  configurations.push({ direction, width, action: 'equal', focus: true })
}
for (const direction of ['ltr', 'rtl']) for (const focus of [true, false]) {
  configurations.push({ direction, width: 288, action: 'manual', focus })
}
for (const config of configurations) {
  const { direction, width, action, focus } = config
  test(`category layout ${direction} ${width} ${action} ${focus ? 'focused' : 'outside'}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/tests/browser/category-layout-fixture.html')
    await page.locator('body[data-ready=true]').waitFor({ state: 'attached' })
    await page.evaluate(install, config)
    const read = () => page.evaluate(() => layoutFocus.read())
    try {
      await settle(page)
      if (focus) {
        for (let count = 0; count < 4 && !(await read()).focus; count++) await page.keyboard.press('Tab')
        await settle(page)
      }
      const initial = await read()
      expect(initial).toMatchObject({ value: 5, changes: [], focus, outside: !focus, checked: 'true' })
      if (focus) expect(initial.focusVisible).toBe(true)
      assertVisible(initial)
      await page.evaluate(action => layoutFocus.change(action), action)
      await settle(page)
      const current = await read()
      expect(current).toMatchObject({ value: 5, changes: [], focus, outside: !focus, checked: 'true', tabs: initial.tabs })
      if (action === 'resize') expect(current.viewportWidth).toBe(180)
      if (action === 'grow-before' || action === 'grow-selected') expect(current.trackWidth).toBeGreaterThan(initial.trackWidth)
      if (focus && action !== 'manual') {
        assertVisible(current)
        // The next native keyboard change still has exactly one model notification.
        await page.keyboard.press(direction === 'ltr' ? 'ArrowRight' : 'ArrowLeft')
        await settle(page)
        const next = await page.evaluate(() => layoutFocus.next())
        expect(next).toMatchObject({ value: 6, changes: [6], focus: true, checked: 'true' })
        assertVisible(next)
      } else if (action === 'manual') {
        expect(current.scroll).toBe(0)
        expect(current.hits).toEqual([false, false, false])
      } else {
        expect(current.scroll).toBeCloseTo(initial.scroll, 0)
      }
    } finally { await page.evaluate(() => layoutFocus.dispose()) }
  })
}
