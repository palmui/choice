import { test, expect } from './coverage-fixture.mjs'

async function install({ mode, direction, side, split, collision }) {
  const { mountCategoryPickerScroll, mountChoiceChips } = await import('/dist/index.js')
  const host = document.createElement('section')
  document.body.append(host)
  const shadowHost = document.createElement('div')
  host.append(shadowHost)
  const tree = mode === 'document' ? host : shadowHost.attachShadow({ mode })
  const root = document.createElement('div')
  root.style.cssText = 'position:relative;width:200px;margin:12px;direction:ltr'
  tree.append(root)
  const viewport = document.createElement('div')
  viewport.id = 'category-root-contract'
  viewport.setAttribute('role', 'region')
  viewport.setAttribute('aria-label', 'Category viewport')
  viewport.style.cssText = 'width:200px;overflow:auto;scrollbar-width:none;scroll-behavior:auto;direction:' + direction
  const track = document.createElement('div')
  track.style.cssText = 'display:flex;width:640px;gap:0'
  viewport.append(track)
  const items = Array.from({ length: 8 }, (_, value) => {
    const button = document.createElement('button')
    button.style.cssText = 'box-sizing:border-box;flex:0 0 80px;width:80px;height:30px;margin:0'
    button.textContent = String(value); track.append(button)
    return { button, value }
  })
  function edge(name) {
    const wrapper = document.createElement('div'), button = document.createElement('button')
    wrapper.style.cssText = 'position:absolute;top:0;z-index:1;' + name + ':0'
    button.style.cssText = 'box-sizing:border-box;width:24px;height:30px;padding:0'
    button.textContent = name
    button.type = 'submit'
    button.setAttribute('aria-controls', 'original-' + name)
    wrapper.append(button)
    return { wrapper, button }
  }
  const left = edge('left'), right = edge('right')
  root.append(left.wrapper, viewport, right.wrapper)
  let foreign = host
  if (split === 'sibling-shadow' || (mode === 'document' && split)) {
    const otherHost = document.createElement('div')
    host.append(otherHost); foreign = otherHost.attachShadow({ mode: 'open' })
  }
  if (split) {
    const displaced = split === 'left' ? [left] : split === 'right' ? [right] : [left, right]
    for (const { wrapper } of displaced) foreign.append(wrapper)
    if (collision) {
      const unrelated = document.createElement('div')
      unrelated.id = viewport.id; unrelated.setAttribute('role', 'region')
      unrelated.setAttribute('aria-label', 'Unrelated region'); foreign.append(unrelated)
    }
  }
  const changes = []
  const choice = mountChoiceChips(track, items, { mode: 'single', value: 3, animate: false, onChange: value => changes.push(value) })
  const target = side === 'left' ? left : right
  const offset = direction === 'rtl' ? -220 : 220
  const expectedEdge = (side === 'left') === (direction === 'ltr') ? 0 : 7
  const geometry = () => [viewport.scrollWidth, viewport.clientWidth, viewport.scrollLeft]
  const markup = () => ({
    viewport: viewport.outerHTML, left: left.wrapper.outerHTML, right: right.wrapper.outerHTML,
  })
  const relation = button => ({
    attribute: button.getAttribute('aria-controls'),
    sameRoot: button.getRootNode() === viewport.getRootNode(),
    treeTarget: button.getRootNode().getElementById?.(viewport.id) === viewport,
    reflected: 'ariaControlsElements' in button ? button.ariaControlsElements?.length === 1 && button.ariaControlsElements[0] === viewport : null,
  })
  function state() {
    return { geometry: geometry(), hidden: [left.wrapper.hidden, right.wrapper.hidden],
      focus: viewport.getRootNode().activeElement === items[expectedEdge].button,
      arrowFocus: target.button.getRootNode().activeElement === target.button,
      value: choice.value, changes: [...changes], checked: items.map(({ button }) => button.getAttribute('aria-checked')),
      relations: [relation(left.button), relation(right.button)] }
  }
  const mount = () => mountCategoryPickerScroll(viewport, track, left.button, right.button)
  const position = binding => { viewport.scrollLeft = offset; binding.refresh() }
  let binding
  function attempt() {
    viewport.scrollLeft = offset
    const before = markup()
    const oldGeometry = geometry()
    const observers = []
    const resize = window.ResizeObserver, mutation = window.MutationObserver
    const watch = Native => class extends Native {
      constructor(callback) { super(callback); observers.push(this) }
    }
    window.ResizeObserver = watch(resize)
    window.MutationObserver = watch(mutation)
    let exception
    try { binding = mount() } catch (error) { exception = { name: error.name, message: error.message } }
    finally { window.ResizeObserver = resize; window.MutationObserver = mutation }
    const after = markup()
    target.button.click()
    const result = { exception, unchangedMarkup: JSON.stringify(before) === JSON.stringify(after),
      unchangedScroll: JSON.stringify(oldGeometry) === JSON.stringify(geometry()), observers: observers.length,
      value: choice.value, changes: [...changes] }
    binding?.destroy(); binding = undefined
    return result
  }
  function repair() {
    root.prepend(left.wrapper); root.append(right.wrapper)
    binding = mount(); position(binding)
  }
  window.categoryRoot = {
    attempt, repair,
    start() { binding = mount(); position(binding) },
    focus() { target.button.focus() },
    state,
    dispose() { binding?.destroy(); choice.destroy(); host.remove() }
  }
}

async function verifyAccepted(page, { direction, side }) {
  const state = () => page.evaluate(() => categoryRoot.state())
  const initial = await state()
  expect(initial.geometry).toEqual([640, 200, direction === 'rtl' ? -220 : 220])
  expect(initial.hidden).toEqual([false, false])
  for (const relation of initial.relations) {
    expect(relation).toMatchObject({ attribute: 'category-root-contract', sameRoot: true, treeTarget: true })
    if (relation.reflected !== null) expect(relation.reflected).toBe(true)
  }
  await page.evaluate(() => categoryRoot.focus())
  expect((await state()).arrowFocus).toBe(true)
  // Two real keyboard activations reach the physical edge.
  await page.keyboard.press('Space')
  await page.keyboard.press('Space')
  const edge = side === 'left' ? (direction === 'rtl' ? -440 : 0) : (direction === 'rtl' ? 0 : 440)
  await expect.poll(async () => (await state()).geometry[2]).toBe(edge)
  await expect.poll(async () => (await state()).focus).toBe(true)
  expect(await state()).toMatchObject({
    hidden: side === 'left' ? [true, false] : [false, true], arrowFocus: false,
    value: 3, changes: [], checked: initial.checked
  })
}

for (const mode of ['document', 'open', 'closed']) for (const direction of ['ltr', 'rtl']) for (const side of ['left', 'right']) {
  const config = { mode, direction, side }
  test(`Category same-root ${mode} ${direction} ${side}: ARIA and edge focus`, async ({ page }) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(install, config)
    try { await page.evaluate(() => categoryRoot.start()); await verifyAccepted(page, config) }
    finally { await page.evaluate(() => categoryRoot.dispose()) }
  })
}

for (const [mode, split] of [['open', 'left'], ['open', 'right'], ['open', 'both'], ['open', 'sibling-shadow'], ['document', 'both'], ['closed', 'both']]) {
  for (const collision of [false, true]) {
    const direction = collision ? 'rtl' : 'ltr', side = split === 'left' ? 'left' : 'right'
    const config = { mode, direction, side, split, collision }
    test(`Category rejects split root ${mode} ${split} ${collision ? 'with' : 'without'} same-ID region before effects`, async ({ page }) => {
      await page.goto('/tests/browser/fixture.html')
      await page.evaluate(install, config)
      try {
        expect(await page.evaluate(() => categoryRoot.attempt())).toMatchObject({
          exception: { name: 'TypeError' }, unchangedMarkup: true, unchangedScroll: true,
          observers: 0, value: 3, changes: []
        })
        await page.evaluate(() => categoryRoot.repair())
        await verifyAccepted(page, config)
      } finally { await page.evaluate(() => categoryRoot.dispose()) }
    })
  }
}
