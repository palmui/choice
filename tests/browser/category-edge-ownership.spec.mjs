import { test, expect } from './coverage-fixture.mjs'

async function run({mode, direction, operation, delivery}) {
  const {mountCategoryPickerScroll}=await import('/dist/index.js')
  class ReactiveEdge extends HTMLElement {
    static observedAttributes=['hidden']
    attributeChangedCallback(name,before,after){
      if(before!==null||after===null||!this.react)return
      const callback=this.react;delete this.react;callback()
    }
  }
  customElements.define('palm-category-hidden-reaction', ReactiveEdge)
  const host=document.createElement('section');document.body.append(host)
  const tree=mode==='document'?host:host.attachShadow({mode})
  const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  async function until(predicate,message){
    for(let i=0;i<60;i++){if(predicate())return;await frames()}
    throw new Error(message)
  }
  function scroller(id, reactive=false){
    const root=document.createElement('div');root.style.cssText='position:relative;width:180px;margin:12px;direction:ltr';tree.append(root)
    const viewport=document.createElement('div');viewport.id=id;viewport.style.cssText='width:180px;overflow:auto;scrollbar-width:none;scroll-behavior:auto;direction:'+direction
    const track=document.createElement('div');track.style.cssText='height:30px;width:500px;min-width:0';viewport.append(track)
    function edge(side){
      const wrapper=document.createElement(reactive&&side==='left'?'palm-category-hidden-reaction':'div')
      wrapper.style.cssText='display:block;position:absolute;top:0;z-index:1;'+side+':0'
      // Explicit authored style must still honor native hidden state.
      wrapper.style.removeProperty('display')
      const button=document.createElement('button');button.textContent=side;button.style.cssText='width:32px;height:30px';wrapper.append(button)
      return {wrapper,button}
    }
    const l=edge('left'),r=edge('right');root.append(l.wrapper,viewport,r.wrapper)
    const mount=()=>mountCategoryPickerScroll(viewport,track,l.button,r.button)
    return {root,viewport,track,leftEdge:l.wrapper,rightEdge:r.wrapper,left:l.button,right:r.button,mount}
  }
  const f=scroller('primary',true), other=scroller('secondary')
  const sameOutside=document.createElement('button');sameOutside.textContent='Same-tree outside';tree.append(sameOutside)
  const documentOutside=document.createElement('button');documentOutside.textContent='Document outside';host.after(documentOutside)
  const chosen=operation==='redirect-document'?documentOutside:sameOutside
  const binding=f.mount(), otherBinding=other.mount()
  let replacement, calls=0, focusEvents=0, reactionState
  f.viewport.addEventListener('focus',()=>focusEvents++)
  const focused=node=>node.getRootNode().activeElement===node
  const state=()=>({leftHidden:f.leftEdge.hidden,rightHidden:f.rightEdge.hidden,rightFocused:focused(f.right),viewportFocused:focused(f.viewport),outsideFocused:focused(chosen),otherFocused:focused(other.right),focusEvents,otherScroll:other.viewport.scrollLeft,otherLeftHidden:other.leftEdge.hidden,otherRightHidden:other.rightEdge.hidden})
  const geometry=()=>[f.viewport.scrollWidth,f.viewport.clientWidth,f.viewport.scrollLeft]
  const offset=direction==='rtl'?-110:110
  try{
    f.viewport.scrollLeft=offset;other.viewport.scrollLeft=offset;binding.refresh();otherBinding.refresh();await frames()
    if(operation==='outside-before')chosen.focus()
    else if(operation==='other-before')other.right.focus()
    else f.right.focus()
    const start=state(),startGeometry=geometry()
    if(operation==='destroy'||operation.startsWith('redirect'))f.leftEdge.react=()=>{
      calls++
      const before=state()
      if(operation==='destroy')binding.destroy()
      else chosen.focus({preventScroll:true})
      reactionState={before,after:state()}
    }
    f.track.style.width='160px'
    if(delivery==='explicit')binding.refresh()
    else await until(()=>f.leftEdge.hidden,'Native ResizeObserver did not reconcile geometry')
    const immediately=state();await frames();const settled=state(),endGeometry=geometry()
    let remount
    if(operation==='destroy'){
      f.track.style.width='500px';f.viewport.scrollLeft=offset
      replacement=f.mount();binding.refresh();binding.destroy();await frames()
      remount=state()
    }
    return {start,calls,reactionState,immediately,settled,remount,offset,startGeometry,endGeometry}
  }finally{binding.destroy();replacement?.destroy();otherBinding.destroy();host.remove();documentOutside.remove()}
}

for(const mode of ['document','open','closed'])for(const direction of ['ltr','rtl'])for(const delivery of ['explicit','observer']){
  const operations=['destroy','redirect-same','ordinary','outside-before','other-before',...(mode==='document'?[]:['redirect-document'])]
  for(const operation of operations)test(`Category scroll ${mode} ${direction}: ${delivery} ${operation} during disappearing edges`,async({page})=>{
    await page.goto('/tests/browser/fixture.html')
    const result=await page.evaluate(run,{mode,direction,operation,delivery})
    const secondary={otherScroll:result.offset,otherLeftHidden:false,otherRightHidden:false}
    const start={leftHidden:false,rightHidden:false,viewportFocused:false,focusEvents:0,...secondary,rightFocused:!operation.endsWith('-before'),outsideFocused:operation==='outside-before',otherFocused:operation==='other-before'}
    expect(result.startGeometry).toEqual([500,180,result.offset])
    expect(result.endGeometry).toEqual([180,180,0])
    expect(result.start).toMatchObject(start)
    if(operation==='destroy'){
      expect(result.calls).toBe(1)
      expect(result.reactionState.before).toMatchObject({...start,leftHidden:true})
      expect(result.reactionState.after).toEqual(result.reactionState.before)
      expect(result.immediately).toEqual(result.reactionState.after)
      expect(result.settled).toEqual(result.reactionState.after)
      expect(result.remount).toMatchObject({...start,leftHidden:false,rightHidden:false})
    }else if(operation.startsWith('redirect')){
      expect(result.calls).toBe(1)
      expect(result.reactionState.before).toMatchObject({...start,leftHidden:true})
      expect(result.reactionState.after).toMatchObject({...start,leftHidden:true,rightFocused:false,outsideFocused:true})
      expect(result.immediately).toMatchObject({...start,leftHidden:true,rightHidden:true,rightFocused:false,outsideFocused:true})
      expect(result.settled).toEqual(result.immediately)
    }else{
      expect(result.calls).toBe(0)
      expect(result.immediately).toMatchObject({...start,leftHidden:true,rightHidden:true,rightFocused:false,viewportFocused:operation==='ordinary',focusEvents:operation==='ordinary'?1:0})
      expect(result.settled).toEqual(result.immediately)
    }
  })
}
