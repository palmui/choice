import test from 'node:test'
import assert from 'node:assert/strict'
import { selectedChoices, chooseChip, enabledChoices, choiceTabStop, choiceKey, ratingOptions, ratingTone, scrollEdges } from '../dist/index.js'

test('choice normalization keeps scalar values and distinguishes typed selections', () => {
  assert.deepEqual([...selectedChoices(null)], [])
  for (const scalar of [0, '', 'long label', 42]) assert.deepEqual([...selectedChoices(scalar)], [scalar])
  const values = Object.freeze([1, '1', 1, 0, ''])
  assert.deepEqual([...selectedChoices(values)], [1, '1', 0, ''])
  assert.deepEqual([...selectedChoices(values, 'single')], [1])
  const first = selectedChoices(values)
  first.clear()
  assert.deepEqual([...selectedChoices(values)], [1, '1', 0, ''])
  assert.deepEqual(chooseChip(values, { value: '1' }), [1, 0, ''])
  assert.deepEqual(chooseChip(null, { value: 0 }), [0])
  assert.deepEqual(chooseChip(0, { value: 0 }), [])
  assert.equal(chooseChip(0, { value: 0 }, 'single'), 0)
  assert.equal(chooseChip('1', { value: 1 }, 'single'), 1)
})

test('tab stop is the first enabled selected option in option order or the first enabled fallback', () => {
  const options = Object.freeze([{ value: 'disabled', disabled: true }, { value: 1 }, { value: '1' }, { value: 'last' }])
  assert.deepEqual(enabledChoices(options), [1, 2, 3])
  assert.deepEqual(enabledChoices(options, true), [])
  assert.equal(choiceTabStop(options, new Set(['1'])), 2)
  assert.equal(choiceTabStop(options, new Set(['last', 1])), 1)
  assert.equal(choiceTabStop(options, new Set(['disabled', 'last'])), 3)
  assert.equal(choiceTabStop(options, new Set(['unknown'])), 1)
  assert.equal(choiceTabStop(options, new Set(['last']), true), undefined)
  assert.equal(choiceTabStop([{ value: 'disabled', disabled: true }], new Set(['disabled'])), undefined)
  assert.equal(choiceTabStop([], new Set()), undefined)
})

test('navigation resolves every direction and wrap on three nonconsecutive enabled indices', () => {
  const indices = Object.freeze([1, 4, 8])
  for (const [rtl, key, expected] of [
    [false, 'ArrowLeft', [8, 1, 4]], [false, 'ArrowRight', [4, 8, 1]],
    [true, 'ArrowLeft', [4, 8, 1]], [true, 'ArrowRight', [8, 1, 4]],
    [false, 'ArrowUp', [8, 1, 4]], [true, 'ArrowUp', [8, 1, 4]],
    [false, 'ArrowDown', [4, 8, 1]], [true, 'ArrowDown', [4, 8, 1]],
    [false, 'Home', [1, 1, 1]], [true, 'Home', [1, 1, 1]],
    [false, 'End', [8, 8, 8]], [true, 'End', [8, 8, 8]],
  ]) {
    assert.deepEqual(indices.map(index => choiceKey(indices, index, key, rtl)), expected, `${rtl}: ${key}`)
  }
  for (const key of ['Enter', ' ', 'Tab', 'Escape', 'PageUp']) assert.equal(choiceKey(indices, 4, key), undefined)
  assert.equal(choiceKey(indices, 2, 'ArrowRight'), undefined)
  assert.equal(choiceKey(indices, 2, 'Home'), undefined)
  assert.equal(choiceKey([4], 4, 'ArrowLeft'), 4)
})

test('rating options expose every score and label and tones reject invalid scores', () => {
  const scores = Array.from({ length: 10 }, (_, index) => ({ value: index + 1, label: String(index + 1) }))
  assert.deepEqual(ratingOptions(), scores)
  assert.deepEqual(ratingOptions('compact'), scores)
  assert.deepEqual(ratingOptions('nps'), [{ value: 0, label: '0' }, ...scores])
  assert.deepEqual(Array.from({ length: 11 }, (_, score) => ratingTone(score)), [
    'low', 'low', 'low', 'low', 'low', 'medium', 'medium', 'high', 'high', 'high', 'high',
  ])
  for (const invalid of [null, -1, 11, 0.5, 5.5, NaN, Infinity, -Infinity]) assert.equal(ratingTone(invalid), undefined)
})

test('scroll edges tolerate one CSS pixel, clamp overscroll and handle nonfinite geometry', () => {
  for (const [offset, expected] of [
    [-100, { left: false, right: true }], [0.5, { left: false, right: true }],
    [1, { left: false, right: true }], [1.01, { left: true, right: true }],
    [198.99, { left: true, right: true }], [199, { left: true, right: false }],
    [199.5, { left: true, right: false }], [300, { left: true, right: false }],
  ]) {
    assert.deepEqual(scrollEdges(offset, 300, 100), expected)
    assert.deepEqual(scrollEdges(offset - 200, 300, 100, true), expected)
  }
  for (const invalid of [NaN, Infinity, -Infinity]) {
    assert.deepEqual(scrollEdges(invalid, 300, 100), { left: false, right: true })
    assert.deepEqual(scrollEdges(0, invalid, 100), { left: false, right: false })
    assert.deepEqual(scrollEdges(0, 300, invalid), { left: false, right: false })
  }
  assert.deepEqual(scrollEdges(20, 50, 100), { left: false, right: false })
})

test('single choice preserves empty and scalar states and respects both disabling conditions', () => {
  for (const empty of [null, Object.freeze([])]) {
    assert.deepEqual([...selectedChoices(empty, 'single')], [])
    assert.deepEqual([...selectedChoices(empty, 'multiple')], [])
  }
  for (const scalar of [0, '', 1, '1', 'long label']) {
    assert.deepEqual([...selectedChoices(scalar, 'single')], [scalar])
    assert.equal(chooseChip(scalar, { value: 'next', disabled: true }, 'single'), scalar)
    assert.equal(chooseChip(scalar, { value: 'next' }, 'single', true), scalar)
    assert.equal(chooseChip(scalar, { value: 'next', disabled: false }, 'single'), 'next')
  }
  assert.equal(chooseChip(null, { value: 1, disabled: true }, 'single'), null)
  const options = Object.freeze([{ value: 'enabled', disabled: false }, { value: 'disabled', disabled: true }, { value: 'implicit' }])
  assert.deepEqual(enabledChoices(options), [0, 2])
  assert.equal(choiceTabStop(options, new Set()), 0)
  assert.equal(choiceTabStop(options, new Set(['enabled'])), 0)
})

test('multiple choice adds a distinct typed key even when its string representation matches', () => {
  for (const [initial, other] of [[1, '1'], ['1', 1], [0, '0'], ['0', 0]]) {
    const added = chooseChip(initial, { value: other }, 'multiple')
    assert.deepEqual(added, [initial, other])
    assert.deepEqual(chooseChip(Object.freeze(added), { value: initial }, 'multiple'), [other])
  }
})

test('fractional scroll extent is retained at the one-pixel edge threshold', () => {
  for (const extent of [0.75, 1, 1.25, 1.5]) {
    const width = 100 + extent
    const visible = extent > 1
    assert.deepEqual(scrollEdges(0, width, 100), { left: false, right: visible })
    assert.deepEqual(scrollEdges(extent, width, 100), { left: visible, right: false })
    assert.deepEqual(scrollEdges(-extent, width, 100, true), { left: false, right: visible })
    assert.deepEqual(scrollEdges(0, width, 100, true), { left: visible, right: false })
  }
})
