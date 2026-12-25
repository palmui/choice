export interface ChoiceMotionItem<T> { readonly value: T; readonly button: HTMLButtonElement }
export interface ChoiceMotion<T> {
  update(items: readonly ChoiceMotionItem<T>[], selected: ReadonlySet<T>, enabled: boolean): void
  destroy(): void
}
/** Owns only the animations it creates; never cancels application animations. */
export function createChoiceMotion<T>(root: HTMLElement): ChoiceMotion<T> {
  const view = root.ownerDocument.defaultView
  const preference = view?.matchMedia?.('(prefers-reduced-motion: reduce)')
  const animations = new Map<HTMLButtonElement, Animation>()
  let previous = new Map<HTMLButtonElement, {value:T; selected:boolean}>()
  let destroyed = false
  function stop(button:HTMLButtonElement) {
    const animation=animations.get(button)
    if(!animation)return
    animations.delete(button);animation.onfinish=null;animation.oncancel=null;animation.cancel()
  }
  function stopAll(){for(const button of animations.keys())stop(button)}
  function changed(){if(preference?.matches)stopAll()}
  preference?.addEventListener('change',changed)
  return {
    update(items, selected, enabled) {
      if(destroyed)return
      const next = new Map(items.map(item=>[item.button,{value:item.value,selected:selected.has(item.value)}]))
      for(const button of animations.keys())if(!next.has(button)||button.matches(':disabled'))stop(button)
      if(!enabled||preference?.matches||!view){stopAll();previous=next;return}
      const css=view.getComputedStyle(root)
      const time=css.getPropertyValue('--palm-choice-chip-motion-duration').trim()
      // Validate the entire CSS <time> token before converting its unit.
      const match=/^([+-]?(?:\d*\.\d+|\d+)(?:[eE][+-]?\d+)?)(ms|s)$/i.exec(time)
      const duration=match?Number(match[1])*(match[2]?.toLowerCase()==='ms'?1:1000):NaN
      const easing=css.getPropertyValue('--palm-motion-easing-standard').trim()||'ease-out'
      if(!Number.isFinite(duration)||duration<=0){stopAll();previous=next;return}
      for(const [button,state] of next){
        const before=previous.get(button)
        if(!before||!Object.is(before.value,state.value)||before.selected===state.selected||button.matches(':disabled')||typeof button.animate!=='function')continue
        stop(button)
        let animation:Animation
        try{animation=button.animate([{scale:'1',easing},{scale:'1.12',offset:.35,easing},{scale:'1'}],{duration})}
        catch{continue} // Invalid consumer motion tokens must not prevent selection.
        animation.id='palm-ui-choice-chip-pop'
        animations.set(button,animation)
        const release=()=>{if(animations.get(button)===animation)animations.delete(button)}
        animation.onfinish=release;animation.oncancel=release
      }
      previous=next
    },
    destroy(){if(destroyed)return;destroyed=true;preference?.removeEventListener('change',changed);stopAll();previous.clear()},
  }
}
