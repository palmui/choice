import { test, expect } from './coverage-fixture.mjs'

async function install({ kind, selected, narrow }) {
  const { mountRadioChoices, mountRatingPicker } = await import('/dist/index.js')
  const host = document.createElement('section')
  host.style.cssText = 'padding:16px;margin:16px;width:520px;max-width:90%;background:var(--palm-color-bg-canvas)'
  document.body.append(host)
  const before = document.createElement('button'), after = document.createElement('button')
  before.textContent = 'Before'; after.textContent = 'After'
  const container = document.createElement('div'), root = document.createElement('div')
  container.style.marginBlock = '12px'
  host.append(before, container, after); container.append(root)
  const isTone = kind === 'tone'
  const values = isTone ? ['default', 'blue', 'accent', 'green'] :
    Array.from({ length: kind === 'nps' ? 11 : 10 }, (_, index) => index + (kind === 'compact' ? 1 : 0))
  const initial = selected ? (isTone ? 'blue' : 2) : (isTone ? undefined : null)
  if (isTone) root.className = 'palm-ui-tone-picker'
  else {
    container.className = 'palm-ui-rating-picker'; container.dataset.scale = kind
    if (narrow) container.style.inlineSize = '228px'
    root.className = 'palm-ui-choice-chips palm-ui-rating-picker__options'
    root.dataset.variant = 'solid'
  }
  const items = values.map(value => {
    const button = document.createElement('button'), label = document.createElement('span')
    button.type = 'button'
    if (isTone) {
      button.className = 'palm-ui-tone-picker__option'
      const name = value[0].toUpperCase() + value.slice(1)
      button.setAttribute('aria-label', name)
      const swatch = document.createElement('span')
      swatch.className = 'palm-ui-tone-picker__swatch palm-ui-tone-picker__swatch--' + value
      swatch.setAttribute('aria-hidden', 'true')
      label.className = 'palm-ui-tone-picker__label'; label.textContent = name
      swatch.append(label); button.append(swatch)
    } else {
      button.className = 'palm-ui-choice-chip'
      label.className = 'palm-ui-choice-chip__label'; label.textContent = String(value); button.append(label)
    }
    root.append(button)
    return { button, value }
  })
  const changes = []
  const options = { value: initial, onChange: value => changes.push(value) }
  const binding = isTone ? mountRadioChoices(root, items, options) : mountRatingPicker(root, items, options)
  const index = selected ? values.indexOf(initial) : 0, target = items[index].button
  const next = values[index + 1]
  function rectangle() {
    const rect = target.getBoundingClientRect()
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
  }
  function read() {
    return { value: binding.value, changes: [...changes], checked: target.getAttribute('aria-checked'),
      selected: target.hasAttribute('data-selected'), focused: document.activeElement === target,
      focusVisible: target.matches(':focus-visible'), outside: document.activeElement === before,
      focusNext: document.activeElement === items[index + 1].button,
      nextChecked: items[index + 1].button.getAttribute('aria-checked'), rect: rectangle() }
  }
  before.focus()
  window.focusPaint = { read, next, initial, rectangle,
    labelWidth: () => target.querySelector('.palm-ui-tone-picker__label')?.getBoundingClientRect().width,
    dispose: () => { binding.destroy(); host.remove() } }
}

async function comparePaint(page, before, after) {
  return page.evaluate(async ([first, second]) => {
    async function pixels(encoded) {
      const img = new Image()
      img.src = 'data:image/png;base64,' + encoded
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return { w: canvas.width, h: canvas.height, rgba: ctx.getImageData(0, 0, canvas.width, canvas.height).data }
    }
    const a = await pixels(first), b = await pixels(second)
    if (a.w !== b.w || a.h !== b.h) throw new Error('Compared screenshot dimensions differ')
    let strong = 0, max = 0
    for (let i = 0; i < a.rgba.length; i += 4) {
      const delta = Math.max(...[0, 1, 2].map(channel => Math.abs(a.rgba[i + channel] - b.rgba[i + channel])))
      if (delta >= 32) strong++
      max = Math.max(max, delta)
    }
    return { strong, max, total: a.w * a.h }
  }, [before.toString('base64'), after.toString('base64')])
}

const cases = []
for (const kind of ['compact', 'nps', 'tone']) for (const forced of ['active', 'none']) for (const selected of [true, false]) {
  cases.push({ kind, forced, selected, narrow: false })
}
for (const selected of [true, false]) cases.push({ kind: 'compact', forced: 'active', selected, narrow: true })

for (const config of cases.filter(row => row.kind !== 'tone')) {
  const { kind, forced, selected, narrow } = config
  test(`focus paint ${kind} ${forced} ${selected ? 'selected' : 'unselected'} ${narrow ? 'narrow' : 'standard'}`, async ({ page }) => {
    await verifyPaint(page, config)
  })
}

async function verifyPaint(page, config) {
  const { kind, forced, selected } = config
  await page.emulateMedia({ forcedColors: forced, reducedMotion: 'reduce' })
  await page.goto('/tests/browser/fixture.html')
  const active = await page.evaluate(() => matchMedia('(forced-colors: active)').matches)
  test.skip(forced === 'active' && !active, 'Browser does not implement forced-colors emulation')
  expect(active).toBe(forced === 'active')
  await page.evaluate(install, config)
  const read = () => page.evaluate(() => focusPaint.read())
  try {
    await page.mouse.move(1, 1)
    const settled = async () => { await page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))) }
    await settled()
    const base = await read()
    expect(base).toMatchObject({ checked: String(selected), selected, focused: false, outside: true, changes: [] })
    if (kind === 'tone' && forced === 'active') expect(await page.evaluate(() => focusPaint.labelWidth())).toBeGreaterThan(1)
    const rect = base.rect, margin = 7
    const x = Math.floor(rect.x) - margin, y = Math.floor(rect.y) - margin
    const clip = { x, y, width: Math.ceil(rect.x + rect.width) + margin - x, height: Math.ceil(rect.y + rect.height) + margin - y }
    const capture = () => page.screenshot({ clip, animations: 'disabled', caret: 'hide', scale: 'css' })
    const before = await capture()
    await page.keyboard.press('Tab'); await settled()
    expect(await read()).toMatchObject({ value: base.value, changes: [], checked: String(selected),
      selected, focused: true, focusVisible: true, rect })
    const focused = await capture()
    const delta = await comparePaint(page, before, focused)
    expect(delta.strong, `focus must add distinct paint: ${JSON.stringify(delta)}`).toBeGreaterThanOrEqual(8)
    await page.keyboard.press('Shift+Tab'); await settled()
    expect(await read()).toMatchObject({ value: base.value, changes: [], checked: String(selected), selected, outside: true, rect })
    const restored = await comparePaint(page, before, await capture())
    expect(restored.strong, `focus removal must restore paint: ${JSON.stringify(restored)}`).toBeLessThan(8)
    await page.keyboard.press('Tab')
    await page.keyboard.press('ArrowRight')
    const next = await page.evaluate(() => focusPaint.next)
    expect(await read()).toMatchObject({ value: next, changes: [next], focusNext: true, nextChecked: 'true', checked: 'false' })
  } finally { await page.evaluate(() => focusPaint.dispose()) }
}
