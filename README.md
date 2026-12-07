# @palmui/choice

Framework-independent selection logic for ChoiceChips, RatingPicker, TonePicker and CategoryScroller. CSS is migrated from the public gallery at cba3db0224656edaecef0737e84bd1f5fa418e2e. Import `@palmui/choice/styles.css` after tokens and styles. Native rendering, focus and animation stay in adapters; this first extraction supplies the shared pure selection model.

```ts
import { chooseChip, choiceKey, ratingOptions } from '@palmui/choice'
chooseChip(['a'], { value: 'b' }, 'multiple') // ['a','b']
```

Run `npm test`.
