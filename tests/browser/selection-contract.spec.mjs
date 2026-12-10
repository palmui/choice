import { test } from './coverage-fixture.mjs'

async function runSelectionCase(name) {
  const { mountChoiceChips, mountRadioChoices, mountRatingPicker } = await import('/dist/index.js')
  const sandbox = document.createElement('section')
  document.body.append(sandbox)
  const bindings = []
  const own = binding => { bindings.push(binding); return binding }
  const eq = (actual, expected, message) => {
    if (!Object.is(actual, expected)) throw new Error(message)
  }
  const list = (actual, expected, message) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(message + ': ' + JSON.stringify(actual))
  }
  function group(values, parent = sandbox) {
    const root = document.createElement('div'); parent.append(root)
    const items = values.map(value => {
      const button = document.createElement('button'); button.textContent = String(value); root.append(button)
      return { button, value }
    })
    return { root, items, buttons: items.map(item => item.button) }
  }
  function press(button, key, options = {}) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...options })
    button.dispatchEvent(event)
    return event.defaultPrevented
  }
  function click(button) {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  function rejected(fn, kind) {
    let error
    try { own(fn()) } catch (cause) { error = cause }
    eq(error instanceof kind, true, 'invalid mount must reject with the expected error class')
  }
  try {
    switch (name) {
      case 'multiple selection isolates input output and notification arrays': {
        const { root, items, buttons: [a, b, c] } = group([1, '1', 'c'])
        c.disabled = true
        for (const { button } of items) {
          button.setAttribute('role', 'radio'); button.setAttribute('aria-checked', 'true'); button.tabIndex = -1
        }
        const initial = [1], notifications = []
        const binding = own(mountChoiceChips(root, items, { value: initial, animate: false, onChange(value) {
          notifications.push([...value]); value.push('corrupted')
        } }))
        initial.push('1'); binding.value.push('c')
        list(binding.value, [1], 'mount input and getter must be independent')
        eq(root.getAttribute('role'), 'group', 'multiple choice group role')
        for (const { button } of items) {
          eq(button.hasAttribute('role'), false, 'stale radio role removed')
          eq(button.hasAttribute('aria-checked'), false, 'stale checked state removed')
          eq(button.hasAttribute('tabindex'), false, 'normal button tab order restored')
        }
        list([a, b, c].map(button => button.getAttribute('aria-pressed')), ['true', 'false', 'false'], 'rendered selection')
        click(b); list(binding.value, [1, '1'], 'typed values remain distinct')
        list(notifications, [[1, '1']], 'callback mutation must not affect binding')
        const replacement = ['c']; binding.setValue(replacement); replacement.push(1)
        list(binding.value, ['c'], 'programmatic input must be independent')
        eq(c.getAttribute('aria-pressed'), 'true', 'disabled option can be selected by owner')
        click(c); list(binding.value, ['c'], 'disabled user action ignored')
        binding.setReadonly(true); click(a); list(binding.value, ['c'], 'readonly click ignored')
        binding.setReadonly(false); binding.setDisabled(true); click(b)
        list(binding.value, ['c'], 'group disabled click ignored')
        binding.setDisabled(false); list([a.disabled, b.disabled, c.disabled], [false, false, true], 'original disabled states restored')
        click(a); list(binding.value, ['c', 1], 'enabled user can change again')
        list(notifications, [[1, '1'], ['c', 1]], 'programmatic updates and rejected actions are silent')
        break
      }
      case 'invalid membership never takes ownership and destroy permits remount': {
        const { root, items, buttons: [a, b] } = group([1, '1'])
        const outside = document.createElement('button'); sandbox.append(outside)
        const nonButton = document.createElement('span'); root.append(nonButton)
        const bad = [
          [items[0], { value: 2, button: a }],
          [items[0], { value: 1, button: b }],
          [items[0], { value: 2, button: outside }],
          [items[0], { value: 2, button: nonButton }],
          [items[0], { value: 2, button: root }],
        ]
        const self = document.createElement('button'); sandbox.append(self)
        rejected(() => mountChoiceChips(self, [{ value: 1, button: self }]), TypeError)
        const changes = []
        for (const entries of bad) {
          rejected(() => mountChoiceChips(root, entries, { animate: false, onChange: value => changes.push(value) }), TypeError)
          eq(root.hasAttribute('role'), false, 'invalid membership must not render')
          eq(a.hasAttribute('aria-pressed'), false, 'invalid membership must not alter earlier button')
          click(a); list(changes, [], 'invalid mount has no listeners')
        }
        const binding = own(mountChoiceChips(root, items, { mode: 'single', value: 1, animate: false, onChange: value => changes.push(value) }))
        const extra = document.createElement('button'); root.append(extra)
        rejected(() => mountChoiceChips(root, [{ value: 2, button: extra }]), Error)
        eq(extra.hasAttribute('aria-pressed'), false, 'duplicate group with disjoint buttons must not render')
        rejected(() => mountRadioChoices(sandbox, [items[0]]), TypeError)
        click(b); eq(binding.value, '1', 'valid mount still active')
        list(changes, ['1'], 'only one owner notified')
        binding.destroy(); binding.destroy()
        const markup = root.outerHTML
        binding.setValue(1); binding.setDisabled(true); binding.setReadonly(true); click(a)
        eq(binding.value, '1', 'destroyed binding remains inert'); eq(root.outerHTML, markup, 'destroyed binding leaves DOM intact')
        list(changes, ['1'], 'destroyed binding no longer notifies')
        const next = own(mountRadioChoices(root, items, { value: 1, onChange: value => changes.push(value) }))
        click(b); eq(next.value, '1', 'new owner active'); list(changes, ['1', '1'], 'only new owner notified')
        break
      }
      case 'keyboard gates ignore modified composing and canceled actions': {
        const { root, items, buttons: [a, b] } = group([1, 2])
        const changes = []
        const binding = own(mountRadioChoices(root, items, { value: 1, onChange: value => changes.push(value) }))
        a.focus()
        for (const options of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { isComposing: true }]) {
          eq(press(a, 'ArrowRight', options), false, 'modified action must not consume event')
          eq(binding.value, 1, 'modified action must not change value')
          eq(document.activeElement, a, 'modified action must not move focus')
        }
        eq(press(a, 'Escape'), false, 'unhandled key remains available')
        a.addEventListener('keydown', event => event.preventDefault(), { capture: true, once: true })
        eq(press(a, 'ArrowRight'), true, 'caller canceled event'); eq(binding.value, 1, 'canceled key must not select')
        binding.setReadonly(true); eq(press(a, 'ArrowRight'), true, 'readonly radio consumes navigation'); eq(binding.value, 1, 'readonly key must not select')
        binding.setReadonly(false); binding.setDisabled(true); eq(press(a, 'ArrowRight'), false, 'disabled group does not consume navigation')
        binding.setDisabled(false); a.focus(); list(changes, [], 'no rejected action notified')
        eq(press(a, 'ArrowRight'), true, 'ordinary key consumed'); eq(binding.value, 2, 'ordinary key selects'); eq(document.activeElement, b, 'ordinary key focuses selected control')
        list(changes, [2], 'one accepted notification')
        break
      }
      case 'reentrant destruction during keyboard callback cannot move focus or affect a remount': {
        const { root, items, buttons: [a, b] } = group([1, 2])
        let replacement
        const changes = []
        const binding = own(mountRadioChoices(root, items, { value: 1, onChange(value) {
          changes.push(value); binding.destroy()
          replacement = own(mountRadioChoices(root, items, { value: 1, onChange: value => changes.push(value) }))
        } }))
        a.focus(); eq(press(a, 'ArrowRight'), true, 'original keyboard event consumed')
        list(changes, [2], 'one original notification'); eq(replacement.value, 1, 'remount owns authoritative value')
        eq(document.activeElement, a, 'destroyed owner must not focus superseded target')
        eq(b.getAttribute('aria-checked'), 'false', 'remount DOM remains authoritative')
        binding.setValue(2); eq(replacement.value, 1, 'old setters cannot affect replacement')
        eq(press(a, 'ArrowRight'), true, 'replacement handles next event'); eq(replacement.value, 2, 'replacement selects')
        eq(document.activeElement, b, 'replacement moves focus'); list(changes, [2, 2], 'replacement notifies exactly once')
        break
      }
      case 'rating boundaries and nullable radio states remain distinct': {
        const { root, items, buttons: [a, b, c] } = group([0, 5, 10])
        const changes = []
        const rating = own(mountRatingPicker(root, items, { value: 0, onChange: value => changes.push(value) }))
        eq(root.getAttribute('data-rating-tone'), 'low', 'zero is a valid rating')
        eq(a.getAttribute('aria-checked'), 'true', 'zero selected')
        for (const invalid of [-1, 11, 0.5, 4, NaN, Infinity, null]) {
          rating.setValue(invalid); eq(rating.value, null, 'invalid or absent rating normalizes')
          eq(root.hasAttribute('data-rating-tone'), false, 'invalid tone cleared')
          list([a, b, c].map(button => button.getAttribute('aria-checked')), ['false', 'false', 'false'], 'invalid rating leaves no selection')
        }
        click(b); eq(rating.value, 5, 'middle score'); eq(root.getAttribute('data-rating-tone'), 'medium', 'middle tone')
        click(c); eq(rating.value, 10, 'maximum score'); eq(root.getAttribute('data-rating-tone'), 'high', 'maximum tone')
        click(c); list(changes, [5, 10], 'same scalar selection and programmatic updates silent')
        const tone = group([null, 'blue']), toneChanges = []
        const binding = own(mountRadioChoices(tone.root, tone.items, { value: null, onChange: value => toneChanges.push(value) }))
        eq(tone.buttons[0].getAttribute('aria-checked'), 'true', 'null is a real radio choice')
        binding.setValue(undefined); eq(tone.buttons[0].getAttribute('aria-checked'), 'false', 'undefined means no selection')
        click(tone.buttons[0]); eq(binding.value, null, 'user can select null'); list(toneChanges, [null], 'one notification')
        break
      }
      default: throw new Error('Unknown selection scenario: ' + name)
    }
  } finally {
    for (const binding of bindings.reverse()) binding.destroy()
    sandbox.remove()
  }
}

for (const name of [
  'multiple selection isolates input output and notification arrays',
  'invalid membership never takes ownership and destroy permits remount',
  'keyboard gates ignore modified composing and canceled actions',
  'reentrant destruction during keyboard callback cannot move focus or affect a remount',
  'rating boundaries and nullable radio states remain distinct',
]) {
  test(name, async ({ page }) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runSelectionCase, name)
  })
}
