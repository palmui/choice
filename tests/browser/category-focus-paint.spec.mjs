import { test, expect } from './coverage-fixture.mjs'

async function install({ theme, direction, kind, selected }) {
  const { mountCategoryPickerScroll, mountChoiceChips } = await import('/dist/index.js')
  document.documentElement.dataset.palmTheme = theme
  const host = document.createElement('section')
  host.style.cssText = 'width:288px;margin:16px;background:var(--palm-color-bg-canvas)'
  host.dir = direction
  document.body.append(host)
  const before = document.createElement('button'), after = document.createElement('button')
  before.textContent = 'Before'; after.textContent = 'After'
  const track = document.createElement('div')
  track.className = 'palm-ui-choice-chips'
  track.dataset.variant = 'solid'
  const items = [1, 2, 3].map(value => {
    const button = document.createElement('button'), label = document.createElement('span')
    button.className = 'palm-ui-choice-chip'
    label.className = 'palm-ui-choice-chip__label'; label.textContent = 'Item ' + value
    button.append(label); track.append(button)
    return { button, value }
  })
  let root = track, scroll
  if (kind === 'category') {
    root = document.createElement('div'); root.className = 'palm-ui-category-picker'
    const viewport = document.createElement('div'); viewport.className = 'palm-ui-category-picker__viewport'
    track.classList.add('palm-ui-category-picker__track')
    const edge = side => {
      const holder = document.createElement('div'), button = document.createElement('button')
      holder.className = 'palm-ui-category-picker__edge palm-ui-category-picker__edge--' + side
      button.className = 'palm-ui-category-picker__arrow palm-ui-button palm-ui-button--sm palm-ui-button--secondary palm-ui-button--icon'
      button.setAttribute('aria-label', side); holder.append(button)
      return { holder, button }
    }
    const left = edge('left'), right = edge('right')
    viewport.append(track); root.append(left.holder, viewport, right.holder)
    host.append(before, root, after)
    scroll = mountCategoryPickerScroll(viewport, track, left.button, right.button)
  } else host.append(before, root, after)
  const changes = []
  const binding = mountChoiceChips(track, items, { mode: 'single', value: selected ? 2 : null, animate: false, onChange: value => changes.push(value) })
  const index = selected ? 1 : 0, target = items[index].button, next = items[index + 1].button
  function state() {
    const { x, y, width, height } = target.getBoundingClientRect()
    return { value: binding.value, changes: [...changes], checked: target.getAttribute('aria-checked'),
      focus: document.activeElement === target, outside: document.activeElement === before,
      focusVisible: target.matches(':focus-visible'), nextFocus: document.activeElement === next,
      nextChecked: next.getAttribute('aria-checked'), rect: { x, y, width, height },
      arrows: [...root.querySelectorAll('.palm-ui-category-picker__edge')].every(node => node.hidden) }
  }
  before.focus()
  window.categoryPaint = { state, nextValue: items[index + 1].value,
    dispose() { scroll?.destroy(); binding.destroy(); host.remove() } }
}

async function compare(page, first, second) {
  return page.evaluate(async images => {
    async function read(encoded) {
      const image = new Image(); image.src = 'data:image/png;base64,' + encoded; await image.decode()
      const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
      const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0)
      return { width: canvas.width, height: canvas.height, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height).data }
    }
    const [a, b] = await Promise.all(images.map(read))
    if (a.width !== b.width || a.height !== b.height) throw new Error('Compared screenshot dimensions differ')
    const linear = Array.from({ length: 256 }, (_, value) => {
      const c = value / 255
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
    })
    const luminance = (pixels, i) => .2126 * linear[pixels[i]] + .7152 * linear[pixels[i + 1]] + .0722 * linear[pixels[i + 2]]
    let count = 0, maximum = 1
    for (let i = 0; i < a.pixels.length; i += 4) {
      const before = luminance(a.pixels, i), after = luminance(b.pixels, i)
      const contrast = (Math.max(before, after) + .05) / (Math.min(before, after) + .05)
      if (contrast >= 3) count++
      maximum = Math.max(maximum, contrast)
    }
    return { count, maximum, total: a.width * a.height }
  }, [first.toString('base64'), second.toString('base64')])
}

const themes = ['midnight', 'paper', 'ember', 'graphite', 'porcelain', 'smoke', 'carbon', 'slate']
const configurations = []
for (const [index, theme] of themes.entries()) for (const forced of ['active', 'none']) {
  for (const direction of ['ltr', 'rtl']) configurations.push({ theme, forced, direction, kind: 'category', selected: true })
  const direction = index % 2 === 0 ? 'ltr' : 'rtl'
  configurations.push({ theme, forced, direction, kind: 'category', selected: false })
  configurations.push({ theme, forced, direction, kind: 'standalone', selected: true })
}
for (const config of configurations) {
  const { theme, forced, direction, kind, selected } = config
  test(`category focus contrast ${kind} ${theme} ${forced} ${direction} ${selected ? 'selected' : 'unselected'}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 400 })
    await page.emulateMedia({ forcedColors: forced, reducedMotion: 'reduce' })
    await page.goto('/tests/browser/category-layout-fixture.html')
    await page.locator('body[data-ready=true]').waitFor({ state: 'attached' })
    const active = await page.evaluate(() => matchMedia('(forced-colors: active)').matches)
    test.skip(forced === 'active' && !active, 'Browser does not implement forced-colors emulation')
    expect(active).toBe(forced === 'active')
    await page.evaluate(install, config)
    const read = () => page.evaluate(() => categoryPaint.state())
    const settle = () => page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))))
    try {
      await page.mouse.move(1, 1); await settle()
      const before = await read()
      expect(before).toMatchObject({ value: selected ? 2 : null, changes: [], checked: String(selected), outside: true, focus: false, arrows: true })
      const { x, y, width, height } = before.rect
      const left = Math.floor(x) - 5, top = Math.floor(y) - 5
      const capture = () => page.screenshot({ clip: {x:left,y:top,width:Math.ceil(x+width)+5-left,height:Math.ceil(y+height)+5-top}, animations: 'disabled', caret: 'hide', scale: 'css' })
      const idle = await capture()
      await page.keyboard.press('Tab'); await settle()
      expect(await read()).toMatchObject({ value: before.value, changes: [], checked: String(selected), focus: true, focusVisible: true, rect: before.rect })
      const focused = await capture()
      const delta = await compare(page, idle, focused)
      expect(delta.count, 'focus contrast must reach 3:1 in distinct painted pixels ' + JSON.stringify(delta)).toBeGreaterThanOrEqual(8)
      await page.keyboard.press('Shift+Tab'); await settle()
      expect(await read()).toMatchObject({ value: before.value, changes: [], checked: String(selected), outside: true, rect: before.rect })
      expect((await compare(page, idle, await capture())).count).toBeLessThan(8)
      await page.keyboard.press('Tab'); await page.keyboard.press(direction === 'ltr' ? 'ArrowRight' : 'ArrowLeft')
      const next = await page.evaluate(() => categoryPaint.nextValue)
      expect(await read()).toMatchObject({ value: next, changes: [next], nextFocus: true, nextChecked: 'true', checked: 'false' })
    } finally { await page.evaluate(() => categoryPaint.dispose()) }
  })
}
