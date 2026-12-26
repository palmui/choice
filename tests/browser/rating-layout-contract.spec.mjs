import { test, expect } from './coverage-fixture.mjs'

async function install({ width, textSize, variant, clip, direction, bordered }) {
  const { mountRatingPicker } = await import('/dist/index.js')
  document.documentElement.style.fontSize = textSize + 'px'
  const card = document.createElement('section')
  card.style.cssText = 'width:' + width + 'px;margin:16px;overflow:' + (clip ? 'hidden' : 'visible')
  card.dir = direction
  document.body.append(card)
  const before = document.createElement('button')
  before.textContent = 'Before'
  const root = document.createElement('div')
  root.className = 'palm-ui-rating-picker'; root.dataset.scale = variant
  const heading = document.createElement('span')
  heading.className = 'palm-ui-rating-picker__label'; heading.textContent = 'Rating'
  const options = document.createElement('div')
  options.className = 'palm-ui-choice-chips palm-ui-rating-picker__options'
  options.dataset.variant = 'solid'; options.setAttribute('aria-label', 'Rating')
  if (bordered) options.setAttribute('data-bordered', '')
  const firstValue = variant === 'nps' ? 0 : 1
  const items = Array.from({ length: 11 - firstValue }, (_, i) => {
    const value = i + firstValue
    const button = document.createElement('button'), label = document.createElement('span')
    button.className = 'palm-ui-choice-chip'
    label.className = 'palm-ui-choice-chip__label'; label.textContent = String(value)
    button.append(label); options.append(button)
    return { button, label, value }
  })
  const endpoints = document.createElement('div')
  endpoints.className = 'palm-ui-rating-picker__endpoints'
  for (const text of ['Not likely', 'Very likely']) {
    const node = document.createElement('span'); node.textContent = text; endpoints.append(node)
  }
  root.append(heading, options, endpoints); card.append(before, root)
  const changes = []
  const binding = mountRatingPicker(options, items, { value: 7, onChange: value => changes.push(value) })
  before.focus()
  function measure({ button, label, value }) {
    const range = document.createRange(); range.selectNodeContents(label)
    const text = range.getBoundingClientRect(), box = button.getBoundingClientRect()
    const viewport = options.getBoundingClientRect(), wrapper = card.getBoundingClientRect()
    const horizontalClip = getComputedStyle(options).overflowX !== 'visible'
    const left = Math.max(0, clip ? wrapper.left : -Infinity, horizontalClip ? viewport.left + options.clientLeft : -Infinity)
    const right = Math.min(innerWidth, clip ? wrapper.right : Infinity, horizontalClip ? viewport.left + options.clientLeft + options.clientWidth : Infinity)
    const center = document.elementFromPoint((text.left + text.right) / 2, (text.top + text.bottom) / 2)
    return { value, text: label.textContent, checked: button.getAttribute('aria-checked'),
      focused: document.activeElement === button, rowTop: button.offsetTop, boxWidth: box.width, labelWidth: text.width,
      ownLeft: text.left - box.left, ownRight: box.right - text.right, ownTop: text.top - box.top, ownBottom: box.bottom - text.bottom,
      visibleLeft: text.left - left, visibleRight: right - text.right, hit: center !== null && button.contains(center) }
  }
  window.ratingLayout = {
    read: () => ({ value: binding.value, changes: [...changes], outside: document.activeElement === before,
      items: items.map(measure), scrollWidth: options.scrollWidth, clientWidth: options.clientWidth, scroll: options.scrollLeft,
      optionsHeight: options.clientHeight }),
    dispose() { binding.destroy(); card.remove(); document.documentElement.style.fontSize = '' }
  }
}

function contained(state) {
  expect(state.items.map(item => item.text)).toEqual(state.items.map(item => String(item.value)))
  for (const item of state.items) {
    for (const edge of ['ownLeft', 'ownRight', 'ownTop', 'ownBottom']) {
      expect(item[edge], JSON.stringify({ item, edge })).toBeGreaterThanOrEqual(-1)
    }
  }
}
function selected(state, score, notifications) {
  expect(state.value).toBe(score)
  expect(state.changes).toEqual(notifications)
  expect(state.items.filter(item => item.checked === 'true').map(item => item.value)).toEqual([score])
  const item = state.items.find(item => item.value === score)
  expect(item.focused).toBe(true)
}
function focusedVisible(state) {
  const item = state.items.find(item => item.focused)
  expect(item, JSON.stringify(state)).toBeDefined()
  expect(item.visibleLeft, JSON.stringify(item)).toBeGreaterThanOrEqual(-1)
  expect(item.visibleRight, JSON.stringify(item)).toBeGreaterThanOrEqual(-1)
  expect(item.hit, JSON.stringify(item)).toBe(true)
}
function allVisible(state) {
  for (const item of state.items) {
    expect(item.visibleLeft, JSON.stringify(item)).toBeGreaterThanOrEqual(-1)
    expect(item.visibleRight, JSON.stringify(item)).toBeGreaterThanOrEqual(-1)
    expect(item.hit, JSON.stringify(item)).toBe(true)
  }
}
const configs = []
for (const width of [240, 288, 388, 808]) for (const textSize of [16, 24, 32]) for (const clip of [false, true]) {
  configs.push({ width, textSize, clip, variant: 'nps', direction: 'ltr', bordered: false, motion: 'reduce' })
}
for (const width of [240, 288, 388]) for (const textSize of [16, 32]) for (const variant of ['nps', 'compact']) {
  configs.push({ width, textSize, clip: true, variant, direction: 'rtl', bordered: true, motion: 'no-preference' })
}
for (const width of [240, 288, 388]) for (const textSize of [16, 32]) {
  configs.push({ width, textSize, clip: true, variant: 'compact', direction: 'ltr', bordered: true, motion: 'no-preference' })
}
for (const config of configs) {
  const { width, textSize, clip, variant, direction, bordered, motion } = config
  test(`rating layout ${variant} ${width}px text ${textSize}px ${direction} ${clip ? 'clipped' : 'open'} ${bordered ? 'bordered' : 'plain'}`, async ({ page }) => {
    await page.setViewportSize({ width: Math.max(320, width + 32), height: 650 })
    await page.emulateMedia({ reducedMotion: motion })
    await page.goto('/tests/browser/category-layout-fixture.html')
    await page.locator('body[data-ready=true]').waitFor({ state: 'attached' })
    await page.evaluate(install, config)
    const read = () => page.evaluate(() => ratingLayout.read())
    const settle = () => page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))))
    try {
      await settle()
      expect(await read()).toMatchObject({ value: 7, changes: [], outside: true })
      await page.keyboard.press('Tab'); await settle()
      selected(await read(), 7, [])
      if (variant === 'compact') focusedVisible(await read())
      await page.keyboard.press('End'); await settle()
      const high = await read()
      contained(high); selected(high, 10, [10])
      if (variant === 'nps') allVisible(high)
      else focusedVisible(high)
      await page.keyboard.press('Home'); await settle()
      const first = variant === 'nps' ? 0 : 1
      const low = await read()
      contained(low); selected(low, first, [10, first])
      if (variant === 'compact') focusedVisible(low)
      if (variant === 'nps') {
        allVisible(low)
        expect(low.scrollWidth).toBeLessThanOrEqual(low.clientWidth + 1)
        if (width >= 288 && textSize === 16) expect(new Set(low.items.map(item => item.rowTop)).size).toBe(1)
        if (width === 288 && textSize === 32) expect(new Set(low.items.map(item => item.rowTop)).size).toBeGreaterThan(1)
      }
    } finally { await page.evaluate(() => ratingLayout.dispose()) }
  })
}

for (const direction of ['ltr', 'rtl']) {
  test(`rating focus scroll ownership ${direction}: manual scroll, moved focus and teardown`, async ({ page }) => {
    await page.goto('/tests/browser/category-layout-fixture.html')
    const result = await page.evaluate(async direction => {
      const { mountRatingFocusScroll } = await import('/dist/index.js')
      const host = document.createElement('div')
      const root = document.createElement('div'), target = document.createElement('button'), outside = document.createElement('button')
      const track = document.createElement('div')
      root.style.cssText = 'width:120px;overflow-x:auto;direction:' + direction
      track.style.cssText = 'width:480px;display:flex;justify-content:flex-end'
      target.style.cssText = 'width:40px;height:30px'; target.setAttribute('role','radio'); target.textContent = '10'
      track.append(target); root.append(track); host.append(root, outside); document.body.append(host)
      const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const visible = () => { const r = root.getBoundingClientRect(), b = target.getBoundingClientRect(); return b.left >= r.left-1 && b.right <= r.right+1 }
      let stop = mountRatingFocusScroll(root)
      try {
        outside.focus()
        root.scrollLeft = 0
        target.focus({preventScroll:true})
        await frames()
        const revealed = visible()
        root.scrollLeft = 0
        await frames()
        const manual = root.scrollLeft === 0 && !visible()
        outside.focus()
        target.focus({preventScroll:true})
        outside.focus({preventScroll:true})
        await frames()
        const redirected = root.scrollLeft === 0 && document.activeElement === outside
        target.focus({preventScroll:true})
        stop(); stop()
        await frames()
        const cancelled = root.scrollLeft === 0 && document.activeElement === target
        outside.focus()
        stop = mountRatingFocusScroll(root)
        target.focus({preventScroll:true})
        await frames()
        return { revealed, manual, redirected, cancelled, remount: visible() }
      } finally { stop(); host.remove() }
    }, direction)
    expect(result).toEqual({ revealed: true, manual: true, redirected: true, cancelled: true, remount: true })
  })
}
