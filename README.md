# Palm UI Choice

Choice chips, radio-like tone and rating selection, and category scrolling without a framework runtime. Provides pure selection utilities and native DOM bindings.

## Setup

Source-package documentation for 0.1.0; registry availability is not assumed. Obtain compatible source-built archives of tokens, styles, choice; the [gallery bootstrap](https://github.com/palmui/palmui.github.io/blob/main/scripts/bootstrap.mjs) records the pinned dependency set and packaging order. Install the matching archives in the consumer application. For styled DOM controls, import:

```ts
import '@palmui/tokens/palm.css';
import '@palmui/styles/index.css';
import '@palmui/choice/styles.css';
```

## Usage

```ts
import { chooseChip } from '@palmui/choice';

chooseChip(['a'], { value: 'b' }, 'multiple'); // ['a', 'b']
```

## Model API

| Function | Contract |
| --- | --- |
| `selectedChoices(value, mode = 'multiple')` | Returns a new Set of selected string/number values. |
| `chooseChip(current, option, mode = 'multiple', disabled = false)` | Returns the next selection, or the unchanged value when disabled. |
| `enabledChoices(options, disabled = false)` | Returns enabled indices. |
| `choiceTabStop(options, selected, disabled = false)` | Returns the selected enabled index, first enabled index or undefined. |
| `choiceKey(indices, index, key, rtl = false)` | Resolves keyboard navigation to an enabled index, or undefined. |
| `ratingOptions(variant = 'compact')` | Generates 1–10 ratings, or 0–10 for 'nps'. |
| `ratingTone(score)` | Returns low, medium, high or undefined for invalid/unselected scores. |
| `scrollEdges(scrollLeft, scrollWidth, clientWidth, rtl = false)` | Computes horizontal scroll-edge state. |

`ChoiceChipsValue` is a string, number, readonly array of those values, or null. `ChoiceOption` has a value and optional disabled flag. Single and multiple selection use the corresponding mode.

## Native DOM bindings

- `mountChoiceChips(root, [{value, button}], {mode, value, onChange})` for single or multiple chips.
- `mountRadioChoices(root, buttons, {value})` for generic single selection, including nullable tones (undefined is unselected).
- `mountRatingPicker(root, buttons, {value})` for numeric ratings with the shared tone thresholds. A horizontal rating scrollport reveals the focused radio; adapters with their own selection binding can use `mountRatingFocusScroll(root)` and call its returned cleanup function.
- `mountCategoryPickerScroll(viewport, track, leftButton, rightButton)` for scroll edges only; compose it with `mountChoiceChips` in single-selection mode to create a category picker. Wrap each arrow in an edge element; the track must be inside the viewport, and all four elements must share the same DOM root (a document or the same shadow root; assemble detached markup together before mounting). Split-root markup is rejected before binding, because arrow ID references and focus recovery are tree-scoped. Provide a viewport ID unique within that root to associate the arrows via `aria-controls`. Destroy and remount if moving elements between roots. The scroller exposes `refresh()` and `destroy()`.

Pass existing buttons and accessible group labels, with the corresponding Palm CSS classes. The fixed membership is validated before binding. Programmatic changes are silent; `setValue`, `setDisabled`, `setReadonly` and idempotent `destroy` are available on selection bindings. Remount to change membership. Original button-level disabled states are retained when toggling group disabled state. After destroy, the rendered state stays in the DOM.

ChoiceChips shares `createChoiceMotion` with framework adapters. The binding animates changed selections by default (`animate:false` opts out), honors reduced motion, and cancels only animations it created. Duplicate mounts of the same group/buttons are rejected. The category picker follows programmatic ARIA selection changes as well as keyboard focus. Invalid rating values normalize to null. Readonly single-choice controls consume navigation keys without changing selection.

For a native soft/outline chip, include a `.palm-ui-choice-chip__mark` SVG with two paths or groups marked `data-choice-mark="selected"` and `data-choice-mark="unselected"`. Shared CSS switches the glyph using the binding's `data-selected` state. Keep the SVG aria-hidden. The consumer retains control of icon markup.

## Component guides

[choice chips](https://github.com/palmui/palmui.github.io/blob/main/docs/components/choice-chips.md) · [rating picker](https://github.com/palmui/palmui.github.io/blob/main/docs/components/rating-picker.md) · [tone picker](https://github.com/palmui/palmui.github.io/blob/main/docs/components/tone-picker.md) · [category picker](https://github.com/palmui/palmui.github.io/blob/main/docs/components/category-picker.md). [Vue adapter](https://github.com/palmui/vue/tree/main/packages/choice). The gallery uses pinned dependencies; its examples are not a complete reference for every source revision.

MIT — [license](LICENSE).
