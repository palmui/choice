export type ChoiceChipValue = string | number
export type ChoiceChipsValue = ChoiceChipValue | readonly ChoiceChipValue[] | null
export type ChoiceChipsMode = 'single' | 'multiple'
export interface ChoiceOption<T = ChoiceChipValue> { readonly value: T; readonly disabled?: boolean | undefined }
export function selectedChoices(value: ChoiceChipsValue, mode: ChoiceChipsMode = 'multiple'): Set<ChoiceChipValue> {
  if (value === null) return new Set()
  if (typeof value === 'string' || typeof value === 'number') return new Set([value])
  return new Set(mode === 'single' ? value.slice(0, 1) : value)
}
export function chooseChip(current: ChoiceChipsValue, option: ChoiceOption, mode: ChoiceChipsMode = 'multiple', disabled = false): ChoiceChipsValue {
  if (disabled || option.disabled) return current
  if (mode === 'single') return option.value
  const next = selectedChoices(current, mode)
  if (next.has(option.value)) next.delete(option.value)
  else next.add(option.value)
  return [...next]
}
export function enabledChoices(options: readonly ChoiceOption<unknown>[], disabled = false): number[] {
  return disabled ? [] : options.flatMap((option, index) => option.disabled ? [] : [index])
}
export function choiceTabStop<T>(options: readonly ChoiceOption<T>[], selected: ReadonlySet<T>, disabled = false): number | undefined {
  const enabled = enabledChoices(options, disabled)
  return enabled.find(index => selected.has(options[index]!.value)) ?? enabled[0]
}
export function choiceKey(indices: readonly number[], index: number, key: string, rtl = false): number | undefined {
  const position = indices.indexOf(index)
  if (position < 0) return undefined
  if (key === 'Home') return indices[0]
  if (key === 'End') return indices.at(-1)
  if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)) return undefined
  const backwards = key === 'ArrowUp' || key === (rtl ? 'ArrowRight' : 'ArrowLeft')
  return indices[(position + (backwards ? -1 : 1) + indices.length) % indices.length]
}
export function ratingOptions(variant: 'compact' | 'nps' = 'compact') {
  return Array.from({length: variant === 'nps' ? 11 : 10}, (_, index) => { const value = index + Number(variant !== 'nps'); return {value, label: String(value)} })
}
export function ratingTone(score: number | null): 'low' | 'medium' | 'high' | undefined {
  if (score === null || !Number.isInteger(score) || score < 0 || score > 10) return undefined
  if (score <= 4) return 'low'
  if (score <= 6) return 'medium'
  return 'high'
}
export function scrollEdges(scrollLeft: number, scrollWidth: number, clientWidth: number, rtl = false) {
  const max = Number.isFinite(scrollWidth - clientWidth) ? Math.max(0, scrollWidth - clientWidth) : 0
  const offset = Math.max(0, Math.min(max, Number.isFinite(scrollLeft) ? (rtl ? max + scrollLeft : scrollLeft) : 0))
  return { left: offset > 1, right: max - offset > 1 }
}
