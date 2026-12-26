import { createChoiceMotion } from './motion.js'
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
  readonly animate?: boolean
  readonly onChange?: (value: T) => void
}
interface SelectionModel<T, V> {
  readonly single: boolean
  copy(value: V): V
  selected(value: V): ReadonlySet<T>
  choose(value: V, item: T): V
  render?(value: V): void
}
const mountedGroups = new WeakSet<HTMLElement>()
const mountedButtons = new WeakSet<HTMLButtonElement>()
const mountedScrollers = new WeakSet<HTMLElement>()
/** Eligibility for keyboard navigation is narrower than owner-driven selection. */
function keyboardAvailable(button: HTMLButtonElement): boolean {
  if(button.matches(':disabled'))return false
  if(typeof button.checkVisibility==='function'){
    if(!button.checkVisibility({visibilityProperty:true}))return false
  }else if(!button.getClientRects().length||button.ownerDocument.defaultView?.getComputedStyle(button).visibility!=='visible')return false
  // Inertness follows the composed tree, including slots and shadow hosts.
  for(let node:Element|null=button;node;){
    if(node.hasAttribute('inert'))return false
    const tree=node.getRootNode()
    node=node.assignedSlot??node.parentElement??('host' in tree?(tree as ShadowRoot).host:null)
  }
  return true
}
function bindSelection<T, V>(root: HTMLElement, buttons: readonly ChoiceButton<T>[], initial: V, options: SelectionOptions<V>, model: SelectionModel<T,V>): SelectionBinding<V> {
  if(mountedGroups.has(root))throw new Error('Choice group already mounted')
  const items = [...buttons]
  const elements = new Set<HTMLButtonElement>(), values = new Set<T>()
  for (const {button,value} of items) {
    if (button===root || button.tagName!=='BUTTON' || !root.contains(button) || mountedButtons.has(button) || elements.has(button) || values.has(value)) throw new TypeError('Expected distinct choice buttons and values inside root')
    elements.add(button);values.add(value)
  }
  const originallyDisabled = items.map(({button})=>button.disabled)
  let disabled = options.disabled ?? false, readonly = options.readonly ?? false, destroyed = false, revision = 0
  let value = model.copy(initial)
  const motion=options.animate?createChoiceMotion<T>(root):undefined
  function render(ticket:number) {
    // Native attribute writes can synchronously invoke application reactions.
    // The latest transaction (or replacement owner) must keep its DOM state.
    const current=()=>!destroyed&&revision===ticket
    if(!current())return
    const selected = model.selected(value)
    root.setAttribute('role',model.single ? 'radiogroup' : 'group')
    if(!current())return
    if (disabled) root.setAttribute('aria-disabled','true'); else root.removeAttribute('aria-disabled')
    if(!current())return
    if (model.single && readonly) root.setAttribute('aria-readonly','true'); else root.removeAttribute('aria-readonly')
    if(!current())return
    for (const [index,{button}] of items.entries()) {
      button.type='button'
      if(!current())return
      button.disabled=disabled || originallyDisabled[index]!
      if(!current())return
    }
    let stop:number|undefined
    if(model.single&&!disabled){
      const available=items.map(({value,button})=>({value,disabled:!keyboardAvailable(button)}))
      // If the entire group is not rendered yet, retain its logical tab
      // stop so showing it later does not require another model update.
      stop=choiceTabStop(available,selected)??choiceTabStop(items.map(({value,button})=>({value,disabled:button.matches(':disabled')})),selected)
    }
    for(const [index,{button,value}] of items.entries()) {
      const active=selected.has(value)
      button.toggleAttribute('data-selected',active)
      if(!current())return
      if(model.single) {
        button.setAttribute('role','radio')
        if(!current())return
        button.setAttribute('aria-checked',String(active))
        if(!current())return
        button.removeAttribute('aria-pressed')
        if(!current())return
        button.tabIndex=index===stop?0:-1
        if(!current())return
      } else {
        button.removeAttribute('role')
        if(!current())return
        button.removeAttribute('aria-checked')
        if(!current())return
        button.setAttribute('aria-pressed',String(active))
        if(!current())return
        button.removeAttribute('tabindex')
        if(!current())return
      }
    }
    model.render?.(value)
    if(current())motion?.update(items,selected,!disabled&&!readonly)
  }
  function applyValue(next: V) {
    if(destroyed)return
    value=model.copy(next)
    const ticket=++revision
    render(ticket)
    return ticket
  }
  function select(index: number) {
    const item=items[index]
    if(destroyed || disabled || readonly || !item || item.button.matches(':disabled'))return
    const next=model.choose(value,item.value)
    if(Object.is(next,value))return
    const ticket=applyValue(next)
    if(!destroyed&&ticket===revision)options.onChange?.(model.copy(value))
  }
  const cleanup: (()=>void)[]=[]
  for(const [index,{button}] of items.entries()) {
    function click(event:MouseEvent){if(!event.defaultPrevented)select(index)}
    function keyboard(event:KeyboardEvent){
      if(!model.single || disabled || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)return
      const enabled=enabledChoices(items.map(item=>({value:item.value,disabled:!keyboardAvailable(item.button)})),disabled)
      const rtl=button.ownerDocument.defaultView?.getComputedStyle(button).direction==='rtl'
      const next=choiceKey(enabled,index,event.key,rtl)
      if(next===undefined)return
      event.preventDefault()
      if(readonly)return
      select(next)
      const chosen=items[next]
      // Consumer callbacks may replace the selection or intentionally move focus.
      if(!destroyed&&!disabled&&!readonly&&chosen&&model.selected(value).has(chosen.value)&&
         (button.getRootNode() as Document|ShadowRoot).activeElement===button&&keyboardAvailable(chosen.button))chosen.button.focus()
    }
    button.addEventListener('click',click);button.addEventListener('keydown',keyboard)
    cleanup.push(()=>{button.removeEventListener('click',click);button.removeEventListener('keydown',keyboard)})
  }
  mountedGroups.add(root);for(const {button} of items)mountedButtons.add(button)
  try{render(revision)}catch(error){motion?.destroy();mountedGroups.delete(root);for(const {button} of items)mountedButtons.delete(button);for(const dispose of cleanup)dispose();throw error}
  return {
    get value(){return model.copy(value)},
    setValue(next){applyValue(next)},
    setDisabled(next){if(!destroyed){disabled=next;render(++revision)}},
    setReadonly(next){if(!destroyed){readonly=next;render(++revision)}},
    destroy(){if(destroyed)return;destroyed=true;motion?.destroy();mountedGroups.delete(root);for(const {button} of items)mountedButtons.delete(button);for(const dispose of cleanup)dispose()},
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
  return bindSelection(root,buttons,options.value??null,{...options,animate:options.animate??true},{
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
/** Keep a focused rating radio inside its own horizontal scrollport.
 * Independent of selection rendering, so framework adapters can share it. */
export function mountRatingFocusScroll(root: HTMLElement): () => void {
  const view = root.ownerDocument.defaultView
  if (!view) return () => {}
  let frame: number | undefined
  function cancel() {
    if (frame !== undefined) view!.cancelAnimationFrame(frame)
    frame = undefined
  }
  function focus(event: FocusEvent) {
    const target = event.target
    if (!(target instanceof view!.HTMLButtonElement) || target.getAttribute('role') !== 'radio') return
    cancel()
    // Native focus scrolling and framework rendering may finish after focusin.
    frame = view!.requestAnimationFrame(() => {
      frame = undefined
      if (!root.isConnected || !root.contains(target) || target.matches(':disabled') ||
          (root.getRootNode() as Document | ShadowRoot).activeElement !== target) return
      if (root.scrollWidth <= root.clientWidth ||
          !['auto', 'scroll'].includes(view!.getComputedStyle(root).overflowX)) return
      const bounds = root.getBoundingClientRect()
      const scale = root.offsetWidth ? bounds.width / root.offsetWidth : 0
      if (!Number.isFinite(scale) || scale <= 0) return
      const start = bounds.left + root.clientLeft * scale
      const end = start + root.clientWidth * scale
      const rect = target.getBoundingClientRect()
      const delta = rect.left < start ? rect.left - start : Math.max(0, rect.right - end)
      if (delta) root.scrollBy({ left: delta / scale, behavior: 'instant' })
    })
  }
  root.addEventListener('focusin', focus)
  return () => { cancel(); root.removeEventListener('focusin', focus) }
}
export interface RatingPickerOptions extends SelectionOptions<number|null>{
  readonly value?:number|null
}
export function mountRatingPicker(root:HTMLElement,buttons:readonly ChoiceButton<number>[],options:RatingPickerOptions={}):SelectionBinding<number|null>{
  const allowed=new Set(buttons.map(item=>item.value))
  const normalize=(value:number|null)=>value!==null&&Number.isInteger(value)&&allowed.has(value)&&value>=0&&value<=10?value:null
  const binding=bindSelection<number,number|null>(root,buttons,options.value??null,{...options,animate:false},{
    single:true,copy:normalize,selected:value=>new Set(value===null?[]:[value]),choose:(_,item)=>item,
    render(value){const tone=ratingTone(value);if(tone)root.setAttribute('data-rating-tone',tone);else root.removeAttribute('data-rating-tone')},
  })
  const stop=mountRatingFocusScroll(root)
  return {
    get value(){return binding.value},setValue:binding.setValue,setDisabled:binding.setDisabled,setReadonly:binding.setReadonly,
    destroy(){stop();binding.destroy()},
  }
}
/** A disappearing edge may recover focus only while no new owner has accepted it. */
function canRecoverEdgeFocus(viewport:HTMLElement,previous:Element|null):boolean {
  if(!viewport.isConnected)return false
  const document=viewport.ownerDocument
  let tree=viewport.getRootNode() as Document|ShadowRoot
  if(previous&&tree.activeElement===previous)return true
  for(;;){
    const active=tree.activeElement
    if(active&&active!==document.body&&active!==document.documentElement)return false
    if(!('host' in tree))return true
    tree=tree.host.getRootNode() as Document|ShadowRoot
  }
}
export interface CategoryPickerScrollBinding { refresh():void; destroy():void }
/** Bind the scroll chrome independently of selection. Each edge contains its arrow button. */
export function mountCategoryPickerScroll(viewport:HTMLElement,track:HTMLElement,left:HTMLButtonElement,right:HTMLButtonElement):CategoryPickerScrollBinding{
  const leftEdge=left.parentElement,rightEdge=right.parentElement
  const view=viewport.ownerDocument.defaultView
  if(!view||mountedScrollers.has(viewport)||!leftEdge||!rightEdge||left===right||leftEdge===rightEdge||leftEdge.contains(rightEdge)||rightEdge.contains(leftEdge)||!viewport.contains(track)||viewport===track||viewport.contains(left)||viewport.contains(right)||left.ownerDocument!==viewport.ownerDocument||right.ownerDocument!==viewport.ownerDocument)throw new TypeError('Invalid category picker scroll markup')
  // String ID references and activeElement are scoped to a DOM tree.
  const root=viewport.getRootNode()
  if(left.getRootNode()!==root||right.getRootNode()!==root)throw new TypeError('Category picker scroll elements must share a DOM root')
  let destroyed=false
  const rtl=()=>view.getComputedStyle(viewport).direction==='rtl'
  function refresh(){
    if(destroyed)return
    const edges=scrollEdges(viewport.scrollLeft,viewport.scrollWidth,viewport.clientWidth,rtl())
    const tree=viewport.getRootNode() as Document|ShadowRoot
    const active=tree.activeElement
    const lostLeft=!edges.left&&active===left, lostRight=!edges.right&&active===right
    // A native hidden-attribute reaction may retire this owner or move
    // focus before the second edge is written.
    leftEdge!.hidden=!edges.left
    if(destroyed)return
    rightEdge!.hidden=!edges.right
    if(destroyed)return
    if((lostLeft||lostRight)&&canRecoverEdgeFocus(viewport,active)){
      const bounds=viewport.getBoundingClientRect()
      const visible=[...track.querySelectorAll<HTMLButtonElement>('[role="radio"]:enabled')].filter(button=>{
        const rect=button.getBoundingClientRect();return rect.left>=bounds.left-1&&rect.right<=bounds.right+1
      })
      if(lostRight!==rtl())visible.reverse()
      // A geometrically visible radio may still be unfocusable (e.g. inert
      // or visibility:hidden). Try candidates in edge order. Once focus is
      // accepted, respect any reentrant application focus change.
      for(const target of visible){
        const before=tree.activeElement
        let focused=false
        const accepted=()=>{focused=true}
        target.addEventListener('focus',accepted,{capture:true,once:true})
        try{target.focus({preventScroll:true})}finally{target.removeEventListener('focus',accepted,true)}
        if(destroyed||focused||tree.activeElement!==before||tree.activeElement===target)return
      }
      viewport.focus({preventScroll:true})
    }
  }
  function scroll(direction: -1|1){if(destroyed||(direction===-1?left:right).matches(':disabled'))return;const arrowWidth=Math.max(left.offsetWidth,right.offsetWidth);viewport.scrollBy({left:direction*Math.max(viewport.clientWidth-arrowWidth*2,viewport.clientWidth/2)})}
  const prev=(event:MouseEvent)=>{if(!event.defaultPrevented)scroll(-1)}, next=(event:MouseEvent)=>{if(!event.defaultPrevented)scroll(1)}
  function reveal(target:HTMLElement|null){
    if(destroyed||!target||target.getAttribute('role')!=='radio'||!track.contains(target))return
    const rect=target.getBoundingClientRect(), bounds=viewport.getBoundingClientRect()
    // Rectangles are in rendered coordinates; scrollBy uses layout pixels.
    // Keep both arrow insets and the reveal delta in the same coordinate
    // space for an axis-aligned scaled scroller.
    const scale=viewport.offsetWidth?bounds.width/viewport.offsetWidth:0
    if(!Number.isFinite(scale)||scale<=0)return
    const start=bounds.left+(!leftEdge!.hidden?left.getBoundingClientRect().width:0)
    const end=bounds.right-(!rightEdge!.hidden?right.getBoundingClientRect().width:0)
    const delta=rect.left<start?rect.left-start:Math.max(0,rect.right-end)
    if(delta)viewport.scrollBy({left:delta/scale,behavior:'instant'})
  }
  const focus=(event:FocusEvent)=>reveal(event.target as HTMLElement|null)
  // ResizeObserver also delivers an initial notification. Only a genuine
  // width change may restore an already-focused choice; ordinary scroll
  // events and the initial notification must respect manual exploration.
  const geometry=()=>[viewport.clientWidth,viewport.scrollWidth,track.getBoundingClientRect().width]
  let previousGeometry=geometry()
  function refreshGeometry(){
    if(destroyed)return
    const next=geometry()
    const changed=next.some((value,index)=>value!==previousGeometry[index])
    previousGeometry=next
    const tree=viewport.getRootNode() as Document|ShadowRoot
    const active=tree.activeElement
    refresh()
    // Refresh can recover edge focus or trigger application reactions.
    // Do not move the scroll position for a new owner or outside focus.
    if(changed&&!destroyed&&active&&tree.activeElement===active&&
       active.getAttribute('aria-checked')==='true'&&!active.matches(':disabled'))reveal(active as HTMLElement)
  }
  let selected:HTMLElement|null=null
  function revealSelection(){
    const next=track.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
    if(next===selected)return
    selected=next;reveal(next)
  }
  if(viewport.tabIndex<0)viewport.tabIndex=-1
  left.type=right.type='button'
  if(viewport.id){left.setAttribute('aria-controls',viewport.id);right.setAttribute('aria-controls',viewport.id)}
  viewport.addEventListener('scroll',refresh,{passive:true});viewport.addEventListener('focusin',focus)
  left.addEventListener('click',prev);right.addEventListener('click',next)
  const observer=view.ResizeObserver?new view.ResizeObserver(refreshGeometry):undefined
  const mutation=view.MutationObserver?new view.MutationObserver(revealSelection):undefined
  mutation?.observe(track,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-checked']})
  observer?.observe(viewport);observer?.observe(track)
  if(!observer)view.addEventListener('resize',refreshGeometry)
  mountedScrollers.add(viewport);refresh();revealSelection()
  return {refresh,destroy(){if(destroyed)return;destroyed=true;mountedScrollers.delete(viewport);mutation?.disconnect();observer?.disconnect();view.removeEventListener('resize',refreshGeometry);viewport.removeEventListener('scroll',refresh);viewport.removeEventListener('focusin',focus);left.removeEventListener('click',prev);right.removeEventListener('click',next)}}
}
