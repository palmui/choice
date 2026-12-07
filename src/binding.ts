import { choiceKey, choiceTabStop, enabledChoices, chooseChip, selectedChoices, ratingTone, scrollEdges, type ChoiceChipsValue, type ChoiceChipValue, type ChoiceChipsMode } from './model.js'

export interface ChoiceButton<T = ChoiceChipValue> {
  readonly value: T
  readonly button: HTMLButtonElement
}
export interface SelectionBinding<T> {
  readonly value: T
  setValue(value: T): void
  setDisabled(disabled: boolean): void
  setReadonly(readonly: boolean): void
  destroy(): void
}
interface SelectionOptions<T> {
  readonly disabled?: boolean
  readonly readonly?: boolean
  readonly onChange?: (value: T) => void
}
interface SelectionModel<T, V> {
  readonly single: boolean
  copy(value: V): V
  selected(value: V): ReadonlySet<T>
  choose(value: V, item: T): V
  render?(value: V): void
}
function bindSelection<T, V>(root: HTMLElement, buttons: readonly ChoiceButton<T>[], initial: V, options: SelectionOptions<V>, model: SelectionModel<T,V>): SelectionBinding<V> {
  const items = [...buttons]
  const elements = new Set<HTMLButtonElement>(), values = new Set<T>()
  for (const {button,value} of items) {
    if (!root.contains(button) || elements.has(button) || values.has(value)) throw new TypeError('Expected distinct choice buttons and values inside root')
    elements.add(button);values.add(value)
  }
  const originallyDisabled = items.map(({button})=>button.disabled)
  let disabled = options.disabled ?? false, readonly = options.readonly ?? false, destroyed = false
  let value = model.copy(initial)
  function render() {
    const selected = model.selected(value)
    root.setAttribute('role',model.single ? 'radiogroup' : 'group')
    if (disabled) root.setAttribute('aria-disabled','true'); else root.removeAttribute('aria-disabled')
    if (model.single && readonly) root.setAttribute('aria-readonly','true'); else root.removeAttribute('aria-readonly')
    for (const [index,{button}] of items.entries()) {
      button.type='button'
      button.disabled=disabled || originallyDisabled[index]!
    }
    const records=items.map(({value,button})=>({value,disabled:button.disabled}))
    const stop=choiceTabStop(records,selected,disabled)
    for(const [index,{button,value}] of items.entries()) {
      const active=selected.has(value)
      button.toggleAttribute('data-selected',active)
      if(model.single) {
        button.setAttribute('role','radio')
        button.setAttribute('aria-checked',String(active))
        button.removeAttribute('aria-pressed')
        button.tabIndex=index===stop?0:-1
      } else {
        button.removeAttribute('role')
        button.removeAttribute('aria-checked')
        button.setAttribute('aria-pressed',String(active))
        button.removeAttribute('tabindex')
      }
    }
    model.render?.(value)
  }
  function setValue(next: V) {
    if(destroyed)return
    value=model.copy(next);render()
  }
  function select(index: number) {
    const item=items[index]
    if(destroyed || disabled || readonly || !item || item.button.disabled)return
    const next=model.choose(value,item.value)
    if(Object.is(next,value))return
    setValue(next);options.onChange?.(model.copy(value))
  }
  const cleanup: (()=>void)[]=[]
  for(const [index,{button}] of items.entries()) {
    function click(){select(index)}
    function keyboard(event:KeyboardEvent){
      if(!model.single || disabled || readonly || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)return
      const enabled=enabledChoices(items.map(item=>({value:item.value,disabled:item.button.disabled})),disabled)
      const rtl=button.ownerDocument.defaultView?.getComputedStyle(button).direction==='rtl'
      const next=choiceKey(enabled,index,event.key,rtl)
      if(next===undefined)return
      event.preventDefault()
      select(next)
      if(!destroyed)items[next]?.button.focus()
    }
    button.addEventListener('click',click);button.addEventListener('keydown',keyboard)
    cleanup.push(()=>{button.removeEventListener('click',click);button.removeEventListener('keydown',keyboard)})
  }
  render()
  return {
    get value(){return model.copy(value)},
    setValue,
    setDisabled(next){if(!destroyed){disabled=next;render()}},
    setReadonly(next){if(!destroyed){readonly=next;render()}},
    destroy(){if(destroyed)return;destroyed=true;for(const dispose of cleanup)dispose()},
  }
}
function copyChips(value:ChoiceChipsValue):ChoiceChipsValue {
  return typeof value==='string'||typeof value==='number'||value===null?value:[...value]
}
export interface ChoiceChipsOptions extends SelectionOptions<ChoiceChipsValue> {
  readonly value?: ChoiceChipsValue
  readonly mode?: ChoiceChipsMode
}
/** Bind existing buttons. Values retain their numeric or string identity. */
export function mountChoiceChips(root:HTMLElement,buttons:readonly ChoiceButton[],options:ChoiceChipsOptions={}):SelectionBinding<ChoiceChipsValue>{
  const mode=options.mode??'multiple'
  return bindSelection(root,buttons,options.value??null,options,{
    single:mode==='single',copy:copyChips,selected:value=>selectedChoices(value,mode),choose:(value,item)=>chooseChip(value,{value:item},mode),
  })
}
export interface RadioChoicesOptions<T> extends SelectionOptions<T|undefined> {
  readonly value?: T
}
/** Generic single choice. Undefined means no selection; null can be a selectable value (e.g. default tone). */
export function mountRadioChoices<T extends string|number|null>(root:HTMLElement,buttons:readonly ChoiceButton<T>[],options:RadioChoicesOptions<T>={}):SelectionBinding<T|undefined>{
  return bindSelection<T,T|undefined>(root,buttons,options.value,options,{
    single:true,copy:value=>value,selected:value=>new Set(value===undefined?[]:[value]),choose:(_,item)=>item,
  })
}
export interface RatingPickerOptions extends SelectionOptions<number|null>{
  readonly value?:number|null
}
export function mountRatingPicker(root:HTMLElement,buttons:readonly ChoiceButton<number>[],options:RatingPickerOptions={}):SelectionBinding<number|null>{
  return bindSelection<number,number|null>(root,buttons,options.value??null,options,{
    single:true,copy:value=>value,selected:value=>new Set(value===null?[]:[value]),choose:(_,item)=>item,
    render(value){const tone=ratingTone(value);if(tone)root.setAttribute('data-rating-tone',tone);else root.removeAttribute('data-rating-tone')},
  })
}
export interface CategoryScrollBinding { refresh():void; destroy():void }
/** Bind the scroll chrome independently of selection. Each edge contains its arrow button. */
export function mountCategoryScroller(viewport:HTMLElement,track:HTMLElement,left:HTMLButtonElement,right:HTMLButtonElement):CategoryScrollBinding{
  const leftEdge=left.parentElement,rightEdge=right.parentElement
  const view=viewport.ownerDocument.defaultView
  if(!view||!leftEdge||!rightEdge||leftEdge===rightEdge||!viewport.contains(track)||viewport.contains(left)||viewport.contains(right))throw new TypeError('Invalid category scroller markup')
  let destroyed=false
  const rtl=()=>view.getComputedStyle(viewport).direction==='rtl'
  function refresh(){
    if(destroyed)return
    const edges=scrollEdges(viewport.scrollLeft,viewport.scrollWidth,viewport.clientWidth,rtl())
    const active=viewport.ownerDocument.activeElement
    const lostLeft=!edges.left&&active===left, lostRight=!edges.right&&active===right
    if(lostLeft||lostRight){
      const bounds=viewport.getBoundingClientRect()
      const visible=[...track.querySelectorAll<HTMLButtonElement>('[role="radio"]:enabled')].filter(button=>{
        const rect=button.getBoundingClientRect();return rect.left>=bounds.left-1&&rect.right<=bounds.right+1
      })
      const target=((lostRight!==rtl())?visible.at(-1):visible[0])??viewport
      target.focus({preventScroll:true})
    }
    leftEdge!.hidden=!edges.left;rightEdge!.hidden=!edges.right
  }
  function scroll(direction: -1|1){if(destroyed)return;const arrowWidth=Math.max(left.offsetWidth,right.offsetWidth);viewport.scrollBy({left:direction*Math.max(viewport.clientWidth-arrowWidth*2,viewport.clientWidth/2)})}
  const prev=()=>scroll(-1), next=()=>scroll(1)
  function reveal(event:FocusEvent){
    const target=event.target as HTMLElement|null
    if(!target||target.getAttribute('role')!=='radio'||!track.contains(target))return
    const rect=target.getBoundingClientRect(), bounds=viewport.getBoundingClientRect()
    const start=bounds.left+(!leftEdge!.hidden?left.offsetWidth:0),end=bounds.right-(!rightEdge!.hidden?right.offsetWidth:0)
    const delta=rect.left<start?rect.left-start:Math.max(0,rect.right-end)
    if(delta)viewport.scrollBy({left:delta,behavior:'instant'})
  }
  if(viewport.tabIndex<0)viewport.tabIndex=-1
  left.type=right.type='button'
  viewport.addEventListener('scroll',refresh,{passive:true});viewport.addEventListener('focusin',reveal)
  left.addEventListener('click',prev);right.addEventListener('click',next)
  const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(refresh)
  observer?.observe(viewport);observer?.observe(track)
  if(!observer)view.addEventListener('resize',refresh)
  refresh()
  return {refresh,destroy(){if(destroyed)return;destroyed=true;observer?.disconnect();view.removeEventListener('resize',refresh);viewport.removeEventListener('scroll',refresh);viewport.removeEventListener('focusin',reveal);left.removeEventListener('click',prev);right.removeEventListener('click',next)}}
}
