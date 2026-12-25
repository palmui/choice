import { test, expect } from './coverage-fixture.mjs'

async function install({ kind, unavailable, direction, initiallyHidden }) {
  const { mountChoiceChips, mountRadioChoices, mountRatingPicker } = await import('/dist/index.js')
  const host = document.createElement('section')
  document.body.append(host)
  const before = document.createElement('button'), after = document.createElement('button')
  before.textContent = 'Before'; after.textContent = 'After'
  const root = document.createElement('div')
  root.dir = direction
  root.hidden = initiallyHidden
  host.append(before, root, after)
  const items = [1, 2, 3].map(value => {
    const wrapper = document.createElement('span'), button = document.createElement('button')
    button.textContent = String(value); wrapper.append(button); root.append(wrapper)
    return { button, value }
  })
  const [a, b, c] = items.map(item => item.button)
  if (unavailable === 'disabled') b.disabled = true
  const changes = []
  const options = { value: 1, animate: false, onChange: value => changes.push(value) }
  const binding = kind === 'chips' ? mountChoiceChips(root, items, { ...options, mode: 'single' }) :
    kind === 'rating' ? mountRatingPicker(root, items, options) : mountRadioChoices(root, items, options)
  // The consumer may change its own wrapper after the binding was mounted.
  if (unavailable === 'hidden') b.parentElement.hidden = true
  if (unavailable === 'inert') b.parentElement.inert = true
  if (unavailable === 'visibility') b.parentElement.style.visibility = 'hidden'
  root.hidden = false
  function read() {
    return {
      value: binding.value, changes: [...changes],
      checked: items.map(({ button }) => button.getAttribute('aria-checked')),
      tabs: items.map(({ button }) => button.tabIndex),
      disabled: items.map(({ button }) => button.disabled),
      focus: document.activeElement === a ? 1 : document.activeElement === b ? 2 :
        document.activeElement === c ? 3 : document.activeElement === before ? 'before' :
        document.activeElement === after ? 'after' : 'outside',
    }
  }
  window.choiceAvailability = {
    read, focusAfter: () => after.focus(), focusBefore: () => before.focus(),
    selectMiddle: () => binding.setValue(2),
    dispose: () => { binding.destroy(); host.remove() },
  }
}

for (const kind of ['chips', 'radio', 'rating']) for (const direction of ['ltr', 'rtl']) {
  for (const unavailable of ['hidden', 'inert', 'visibility', 'disabled', 'visible']) {
    test(`${kind} ${direction}: navigation and tab entry with ${unavailable} middle choice`, async ({ page }) => {
      await page.goto('/tests/browser/fixture.html')
      await page.evaluate(install, { kind, direction, unavailable, initiallyHidden: false })
      const read = () => page.evaluate(() => choiceAvailability.read())
      const chosen = unavailable === 'visible' ? 2 : 3
      const checked = [1, 2, 3].map(value => String(value === chosen))
      const tabs = [1, 2, 3].map(value => value === chosen ? 0 : -1)
      const disabled = [false, unavailable === 'disabled', false]
      try {
        await page.evaluate(() => choiceAvailability.focusBefore())
        await page.keyboard.press('Tab')
        expect(await read()).toEqual({ value: 1, changes: [], checked: ['true', 'false', 'false'],
          tabs: [0, -1, -1], disabled, focus: 1 })
        await page.keyboard.press(direction === 'ltr' ? 'ArrowRight' : 'ArrowLeft')
        expect(await read()).toEqual({ value: chosen, changes: [chosen], checked, tabs, disabled, focus: chosen })
        await page.evaluate(() => choiceAvailability.focusAfter())
        await page.keyboard.press('Shift+Tab')
        expect(await read()).toEqual({ value: chosen, changes: [chosen], checked, tabs, disabled, focus: chosen })
        await page.evaluate(() => choiceAvailability.selectMiddle())
        // Owner-driven selection remains legal even if the selected button is
        // unavailable. There must still be a reachable entry to the group.
        expect(await read()).toMatchObject({ value: 2, changes: [chosen], checked: ['false', 'true', 'false'],
          tabs: unavailable === 'visible' ? [-1, 0, -1] : [0, -1, -1], disabled })
        await page.evaluate(() => choiceAvailability.focusAfter())
        await page.keyboard.press('Shift+Tab')
        expect((await read()).focus).toBe(unavailable === 'visible' ? 2 : 1)
      } finally { await page.evaluate(() => choiceAvailability.dispose()) }
    })
  }
}

// Binding a group while its entire host is hidden must not permanently
// remove the logical tab entry when the consumer later shows the group.
for (const kind of ['chips', 'radio', 'rating']) {
  test(`${kind}: all hidden at mount then shown keeps reachable tab entry`, async ({ page }) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(install, { kind, direction: 'ltr', unavailable: 'visible', initiallyHidden: true })
    try {
      await page.evaluate(() => choiceAvailability.focusBefore())
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => choiceAvailability.read())).toMatchObject({
        value: 1, changes: [], checked: ['true', 'false', 'false'], tabs: [0, -1, -1], focus: 1,
      })
    } finally { await page.evaluate(() => choiceAvailability.dispose()) }
  })
}
