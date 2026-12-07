# @palmui/choice

Framework-independent selection logic for ChoiceChips, RatingPicker, TonePicker and CategoryScroller. CSS is migrated from the public gallery at cba3db0224656edaecef0737e84bd1f5fa418e2e. Import `@palmui/choice/styles.css` after tokens and styles. Native bindings now manage selection, ARIA, focus, keyboard navigation and scroll edges on existing markup; Vue owns its rendering and animation.

```ts
import { chooseChip, choiceKey, ratingOptions } from '@palmui/choice'
chooseChip(['a'], { value: 'b' }, 'multiple') // ['a','b']
```

Run `npm test`.

## Native DOM bindings

- `mountChoiceChips(root, [{value, button}], {mode, value, onChange})` for single or multiple chips.
- `mountRadioChoices(root, buttons, {value})` for generic single selection, including nullable tones (undefined is unselected).
- `mountRatingPicker(root, buttons, {value})` for numeric ratings with the shared tone thresholds.
- `mountCategoryScroller(viewport, track, leftButton, rightButton)` for independent scroll edges. Wrap each arrow in an edge element.

Pass existing buttons and accessible group labels, with the corresponding Palm CSS classes. The fixed membership is validated before binding. Programmatic changes are silent; `setValue`, `setDisabled`, `setReadonly` and idempotent `destroy` are available on selection bindings. Remount to change membership. Original button-level disabled states are retained when toggling group disabled state. After destroy, the rendered state stays in the DOM. Run `npm test` and `npm run test:browser`.

ChoiceChips now shares `createChoiceMotion` with framework adapters. The binding animates changed selections by default (`animate:false` opts out), honors reduced motion, and cancels only animations it created. Duplicate mounts of the same group/buttons are rejected. The category scroller follows programmatic ARIA selection changes as well as keyboard focus. Invalid rating values normalize to null. Readonly single-choice controls consume navigation keys without changing selection.

For a native soft/outline chip, include a `.palm-ui-choice-chip__mark` SVG with two paths or groups marked `data-choice-mark="selected"` and `data-choice-mark="unselected"`. Shared CSS switches the glyph using the binding's `data-selected` state. Keep the SVG aria-hidden. The consumer retains control of icon markup.
