import { test } from './coverage-fixture.mjs'

async function runMotionCase({ name, token, expected }) {
  const { createChoiceMotion } = await import('/dist/index.js')
  const root = document.createElement('section')
  document.body.append(root)
  const fieldset = document.createElement('fieldset')
  root.append(fieldset)
  const button = () => { const node = document.createElement('button'); fieldset.append(node); return node }
  const a = button(), b = button(), c = button()
  const items = [{ value: 1, button: a }, { value: '1', button: b }, { value: 'c', button: c }]
  const motion = createChoiceMotion(root)
  const owned = node => node.getAnimations().filter(animation => animation.id === 'palm-ui-choice-chip-pop')
  const eq = (actual, expected, message) => {
    if (!Object.is(actual, expected)) throw new Error(`${message}: expected ${expected}, got ${actual}`)
  }
  const duration = value => root.style.setProperty('--palm-choice-chip-motion-duration', value)
  const update = (selected, enabled = true, entries = items) => motion.update(entries, new Set(selected), enabled)
  const count = (x, y, z) => { eq(owned(a).length, x, 'first animations'); eq(owned(b).length, y, 'second animations'); eq(owned(c).length, z, 'third animations') }
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  duration('60000ms')
  try {
    switch (name) {
      case 'selection transitions and duration units': {
        update([1]); count(0, 0, 0)
        update(['1']); count(1, 1, 0)
        const first = owned(a)[0], second = owned(b)[0]
        eq(first.effect.getTiming().duration, 60000, 'millisecond duration')
        eq(second.effect.getTiming().duration, 60000, 'millisecond duration on second button')
        for (const animation of [first, second]) {
          const keyframes = animation.effect.getKeyframes()
          eq(keyframes[0].computedOffset, 0, 'motion starts at initial offset')
          eq(Number(keyframes[0].scale), 1, 'motion starts at rest')
          eq(keyframes.at(-1).computedOffset, 1, 'motion ends at final offset')
          eq(Number(keyframes.at(-1).scale), 1, 'motion returns to rest')
          eq(keyframes.some(frame => frame.computedOffset > 0 && frame.computedOffset < 1 &&
            Number(frame.scale) > 1), true, 'selection pop has an intermediate scale above rest')
        }
        update(['1']); eq(owned(a)[0], first, 'unchanged selection retains first animation'); eq(owned(b)[0], second, 'unchanged selection retains second animation')
        duration('60s'); update(['c']); count(1, 1, 1)
        eq(owned(a)[0], first, 'unchanged first button is not restarted')
        eq(second.playState, 'idle', 'superseded animation canceled')
        eq(owned(c)[0].effect.getTiming().duration, 60000, 'seconds duration')
        break
      }
      case 'membership and disabled ownership': {
        update([]); update([1, '1']); count(1, 1, 0)
        const external = a.animate([{ opacity: 1 }, { opacity: 0.8 }], { duration: 60000 })
        a.disabled = true; update([1, '1']); count(0, 1, 0)
        eq(a.getAnimations().includes(external), true, 'disabled button retains external animation')
        update([1, '1'], true, [items[0], items[2]]); count(0, 0, 0)
        a.disabled = false; update([1, '1']); count(0, 0, 0)
        fieldset.disabled = true; update([]); count(0, 0, 0)
        fieldset.disabled = false; update([]); count(0, 0, 0)
        update([1]); count(1, 0, 0)
        motion.destroy(); count(0, 0, 0)
        eq(a.getAnimations().includes(external), true, 'destroy retains external animation')
        break
      }
      case 'reused button identity does not animate an unrelated selection': {
        update([])
        const renamed = [{ value: 'new', button: a }, items[1], items[2]]
        update(['new'], true, renamed); count(0, 0, 0)
        update([], true, renamed); count(1, 0, 0)
        const external = b.animate([{ opacity: 1 }, { opacity: 0.8 }], { duration: 60000 })
        fieldset.disabled = true; update(['new'], true, renamed); count(0, 0, 0)
        eq(b.getAnimations().includes(external), true, 'inherited disabled state preserves external motion')
        fieldset.disabled = false; update(['new'], true, renamed); count(0, 0, 0)
        update([], true, renamed); count(1, 0, 0)
        break
      }
      case 'disabled motion consumes state without replay': {
        update([]); update([1]); count(1, 0, 0)
        update(['1'], false); count(0, 0, 0)
        update(['1']); count(0, 0, 0)
        update([1]); count(1, 1, 0)
        motion.destroy(); motion.destroy(); count(0, 0, 0)
        update(['c']); update([]); count(0, 0, 0)
        break
      }
      case 'invalid consumer tokens do not replay stale transitions': {
        update([]); update([1]); count(1, 0, 0)
        for (const token of ['0ms', '-1s', 'invalid']) {
          duration(token); update([1]); count(0, 0, 0)
          update(['1']); count(0, 0, 0)
          duration('60s'); update(['1']); count(0, 0, 0)
          update([1]); count(1, 1, 0)
        }
        root.style.setProperty('--palm-motion-easing-standard', 'not-an-easing')
        update(['c']); count(0, 1, 0)
        root.style.removeProperty('--palm-motion-easing-standard')
        update(['c']); count(0, 1, 0)
        update([1, 'c']); count(1, 1, 0)
        break
      }
      case 'duration token': {
        update([]); update([1]); count(1, 0, 0)
        duration(token)
        update([1, '1'])
        if (expected === null) {
          count(0, 0, 0)
          duration('60s'); update([1, '1']); count(0, 0, 0)
          update(['1']); count(1, 0, 0)
        } else {
          count(1, 1, 0)
          eq(owned(b)[0].effect.getTiming().duration, expected, 'parsed duration')
        }
        break
      }
      case 'retired animation events cannot lose ownership of a replacement': {
        update([]); update([1]); count(1, 0, 0)
        const retired = owned(a)[0]
        retired.cancel()
        update([]); count(1, 0, 0)
        const replacement = owned(a)[0]
        eq(replacement === retired, false, 'replacement is a new animation')
        await frames()
        eq(owned(a)[0], replacement, 'retired cancel event does not remove replacement')
        motion.destroy(); count(0, 0, 0)
        eq(replacement.playState, 'idle', 'replacement canceled by owner')
        break
      }
      default: throw new Error('Unknown motion case: ' + name)
    }
  } finally { motion.destroy(); root.remove() }
}

for (const name of [
  'selection transitions and duration units',
  'membership and disabled ownership',
  'reused button identity does not animate an unrelated selection',
  'disabled motion consumes state without replay',
  'invalid consumer tokens do not replay stale transitions',
  'retired animation events cannot lose ownership of a replacement',
]) {
  test(name, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runMotionCase, { name })
  })
}

for (const [label, token, expected] of [
  ['unknown unit', '0.12bad', null], ['unitless', '120', null],
  ['trailing text', '120ms-extra', null], ['separated unit', '120 ms', null],
  ['trailing decimal point', '1.s', null], ['overflow', '1e309ms', null],
  ['expression', 'calc(60ms + 60ms)', null], ['milliseconds', '120ms', 120],
  ['seconds', '0.12s', 120], ['leading decimal point', '.12s', 120],
  ['explicit positive sign', '+120ms', 120], ['exponent', '1.2e2ms', 120],
  ['uppercase milliseconds', '120MS', 120], ['uppercase seconds', '0.12S', 120],
  ['surrounding whitespace', ' 120ms ', 120],
]) {
  test(`duration token ${label}: ${JSON.stringify(token)}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runMotionCase, { name: 'duration token', token, expected })
  })
}
