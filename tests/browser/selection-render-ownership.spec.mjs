import { test, expect } from './coverage-fixture.mjs'

async function install({mode, kind, operation, attribute}) {
  const {mountChoiceChips,mountRadioChoices,mountRatingPicker} = await import('/dist/index.js')
  class ReactiveChoiceGroup extends HTMLElement {
    static observedAttributes = ['role','data-rating-tone']
    attributeChangedCallback(name) {
      if (name !== attribute || !this.react) return
      const callback = this.react; delete this.react; callback()
    }
  }
  customElements.define('palm-choice-render-reaction', ReactiveChoiceGroup)
  const host = document.createElement('section'); document.body.append(host)
  const tree = mode === 'document' ? host : host.attachShadow({mode})
  const root = document.createElement('palm-choice-render-reaction'); tree.append(root)
  const values = [1,kind === 'rating' ? 9 : 2]
  const items = values.map(value => {
    const button = document.createElement('button'); button.textContent = String(value); root.append(button); return {button,value}
  })
  const [a,b] = items.map(item=>item.button), multiple = kind === 'multiple'
  const initial = multiple ? [1] : 1, changes = [], replacementChanges = []
  const mount = onChange => {
    const options = {value:initial,animate:false,onChange}
    if (kind === 'rating') return mountRatingPicker(root,items,options)
    if (kind === 'radio') return mountRadioChoices(root,items,options)
    return mountChoiceChips(root,items,{...options,mode:multiple?'multiple':'single'})
  }
  const old = mount(value=>changes.push(value)); let current = old, calls = 0, reactionState, setterReturnedVoid
  const read = () => ({
    value:current.value,
    role:root.getAttribute('role'), ariaDisabled:root.getAttribute('aria-disabled'), ariaReadonly:root.getAttribute('aria-readonly'), tone:root.getAttribute('data-rating-tone'),
    selected:items.map(item=>item.button.hasAttribute('data-selected')),
    checked:items.map(item=>item.button.getAttribute('aria-checked')), pressed:items.map(item=>item.button.getAttribute('aria-pressed')),
    roles:items.map(item=>item.button.getAttribute('role')), tabs:items.map(item=>item.button.getAttribute('tabindex')),
    disabled:items.map(item=>item.button.disabled), sameNodes:root.children.length===items.length&&[...root.children].every((node,index)=>node===items[index].button),
    changes:[...changes], replacementChanges:[...replacementChanges],
  })
  function react() {
    calls++
    switch(operation) {
      case 'restore': setterReturnedVoid=old.setValue(initial)===undefined; break
      case 'retire': old.destroy(); break
      case 'replace': old.destroy(); current = mount(value=>replacementChanges.push(value)); break
      case 'disable': old.setDisabled(true); break
      case 'readonly': old.setReadonly(true); break
    }
    reactionState=read()
  }
  const point=button=>{const r=button.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}}
  window.choiceRenderOwnership = {
    read:()=>({state:read(),calls,reactionState,setterReturnedVoid}),
    arm:()=>{root.react=react}, pointA:()=>point(a),pointB:()=>point(b),
    focusA:()=>a.focus(), focusIsA:()=>a.getRootNode().activeElement===a,
    recover(){
      if(operation==='retire') current=mount(value=>replacementChanges.push(value))
      if(operation==='disable') current.setDisabled(false)
      if(operation==='readonly') current.setReadonly(false)
      if(operation==='replace'||operation==='retire'){old.setValue(values[1]);old.setDisabled(true);old.setReadonly(true);old.destroy()}
    },
    dispose(){current.destroy();old.destroy();host.remove()},
  }
}

function selectedState(kind, value, disabled=false, readonly=false) {
  const multiple=kind==='multiple', values=[1,kind==='rating'?9:2]
  const selected=values.map(entry=>multiple?value.includes(entry):entry===value)
  return {value,role:multiple?'group':'radiogroup', ariaDisabled:disabled?'true':null, ariaReadonly:!multiple&&readonly?'true':null,
    tone:kind==='rating'?(value===1?'low':'high'):null,selected,checked:multiple?[null,null]:selected.map(String),pressed:multiple?selected.map(String):[null,null],
    roles:multiple?[null,null]:['radio','radio'],tabs:multiple?[null,null]:selected.map(active=>active&&!disabled?'0':'-1'),disabled:[disabled,disabled],sameNodes:true}
}
const cases=[]
for(const mode of ['document','open','closed']) for(const kind of ['chips','radio','rating','multiple']) {
  for(const operation of ['restore','retire','replace','disable','readonly']) cases.push({mode,kind,operation,attribute:'role',input:kind==='multiple'?'click':'keyboard'})
  if(kind==='rating') for(const operation of ['restore','replace']) cases.push({mode,kind,operation,attribute:'data-rating-tone',input:'click'})
}
for(const config of cases) {
  const {mode,kind,operation,attribute,input}=config
  test(`Choice ${mode} ${kind}: ${operation} during ${attribute} render owns final state`,async({page})=>{
    await page.goto('/tests/browser/fixture.html');await page.evaluate(install,config)
    const read=()=>page.evaluate(()=>choiceRenderOwnership.read())
    const click=async target=>{const p=await page.evaluate(target=>target==='a'?choiceRenderOwnership.pointA():choiceRenderOwnership.pointB(),target);await page.mouse.click(p.x,p.y)}
    const multiple=kind==='multiple', initial=multiple?[1]:1, chosen=multiple?[1,2]:kind==='rating'?9:2
    try{
      expect((await read()).state).toMatchObject({...selectedState(kind,initial),changes:[],replacementChanges:[]})
      await page.evaluate(()=>choiceRenderOwnership.arm())
      if(input==='keyboard'){
        await page.evaluate(()=>choiceRenderOwnership.focusA());await page.keyboard.press('ArrowRight')
      }else await click('b')
      const result=await read()
      expect(result.calls).toBe(1)
      if(operation==='restore')expect(result.setterReturnedVoid).toBe(true)
      // A newer rendering transaction (or retirement) must win at every DOM
      // surface, and the superseded input must not publish the silent write.
      expect(result.state).toEqual(result.reactionState)
      expect(result.state.changes).toEqual([]);expect(result.state.replacementChanges).toEqual([])
      if(input==='keyboard'&&operation!=='disable')expect(await page.evaluate(()=>choiceRenderOwnership.focusIsA())).toBe(true)
      if(operation==='retire'){
        await click('b');expect((await read()).state).toEqual(result.state)
      }else{
        const value=['restore','replace'].includes(operation)?initial:chosen
        expect(result.state).toMatchObject(selectedState(kind,value,operation==='disable',operation==='readonly'))
      }
      if(operation==='readonly') { await click('a'); expect((await read()).state).toEqual(result.state) }
      await page.evaluate(()=>choiceRenderOwnership.recover())
      const recovered=['restore','replace','retire'].includes(operation)?initial:chosen
      expect((await read()).state).toMatchObject({...selectedState(kind,recovered),changes:[],replacementChanges:[]})
      const fromInitial=['restore','replace','retire'].includes(operation)
      await click(fromInitial?'b':'a')
      const final=fromInitial?chosen:multiple?[2]:1, replacement=['replace','retire'].includes(operation)
      expect((await read()).state).toMatchObject({...selectedState(kind,final),changes:replacement?[]:[final],replacementChanges:replacement?[final]:[]})
    }finally{await page.evaluate(()=>choiceRenderOwnership.dispose())}
  })
}
