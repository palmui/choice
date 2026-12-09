import {test,expect} from './coverage-fixture.mjs'
test.beforeEach(async({page})=>{await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true')})
test('single choice supports numeric identity, wrapping, RTL, readonly, disabled and cleanup',async({page})=>{
  const root=page.locator('#chips'),one=root.getByRole('radio',{name:'One'}),three=root.getByRole('radio',{name:'Three'})
  await expect(one).toHaveAttribute('aria-checked','true');await one.focus();await page.keyboard.press('ArrowRight')
  await expect(three).toBeFocused();await expect(three).toHaveAttribute('aria-checked','true')
  await page.evaluate(()=>document.getElementById('chips').dir='rtl')
  await page.keyboard.press('ArrowRight');await expect(one).toBeFocused()
  await page.evaluate(()=>chips.setReadonly(true));await three.click();await expect(one).toHaveAttribute('aria-checked','true')
  await page.evaluate(()=>{chips.setReadonly(false);chips.setDisabled(true)})
  await expect(one).toBeDisabled();await page.evaluate(()=>chips.setDisabled(false))
  await expect(root.getByRole('radio',{name:'Two'})).toBeDisabled()
  await page.evaluate(()=>{chips.setValue(3);chips.destroy();chips.destroy()})
  await one.click();await expect(three).toHaveAttribute('aria-checked','true')
  expect(await page.evaluate(()=>changes)).toEqual([3,1])
})
test('nullable tone and rating style follow model',async({page})=>{
  const defaultTone=page.getByRole('radio',{name:'Default'});await expect(defaultTone).toHaveAttribute('aria-checked','true')
  await page.getByRole('radio',{name:'Blue'}).click();await expect(defaultTone).toHaveAttribute('aria-checked','false')
  await page.evaluate(()=>tones.setValue(undefined));await expect(defaultTone).toHaveAttribute('aria-checked','false')
  await page.locator('#rating').getByRole('radio',{name:'Seven'}).click();await expect(page.locator('#rating')).toHaveAttribute('data-rating-tone','high')
  await page.evaluate(()=>rating.setValue(null));await expect(page.locator('#rating')).not.toHaveAttribute('data-rating-tone')
})
test('scroll chrome responds to scroll position and releases listeners',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  const viewport=page.locator('#viewport'),left=page.locator('#left'),right=page.locator('#right')
  await expect(left).toBeHidden();await expect(right).toBeVisible()
  await right.click()
  await expect.poll(()=>viewport.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0)
  await viewport.evaluate(el=>{el.scrollLeft=el.scrollWidth})
  await expect(right).toBeHidden();await expect(left).toBeVisible()
  const end=await viewport.evaluate(el=>el.scrollWidth-el.clientWidth)
  expect(end).toBeGreaterThan(0)
  await expect.poll(()=>viewport.evaluate(el=>el.scrollLeft)).toBe(end)
  await page.evaluate(()=>{scroller.destroy();scroller.destroy()})
  await left.click()
  await viewport.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  expect(await viewport.evaluate(el=>el.scrollLeft)).toBe(end)
  await viewport.evaluate(async el=>{el.scrollLeft=0;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))})
  expect(await viewport.evaluate(el=>el.scrollLeft)).toBe(0)
  await expect(left).toBeVisible();await expect(right).toBeHidden()
})

test('choice motion honors reduced motion, cleans only owned animations, and rejects duplicate mounts',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'})
  const one=page.locator('#chips').getByRole('radio',{name:'One'}),three=page.locator('#chips').getByRole('radio',{name:'Three'})
  await page.evaluate(()=>document.getElementById('chips').style.setProperty('--palm-choice-chip-motion-duration','60s'))
  expect(await page.evaluate(()=>{try{remountChips();return false}catch(error){return error.message==='Choice group already mounted'}})).toBe(true)
  const ownedCount=()=>page.locator('#chips').evaluate(el=>el.getAnimations({subtree:true}).filter(a=>a.id==='palm-ui-choice-chip-pop').length)
  const externalActive=()=>three.evaluate(el=>el.getAnimations().some(a=>a.id==='external'))
  await three.click()
  await expect.poll(()=>three.evaluate(el=>el.getAnimations().some(a=>a.id==='palm-ui-choice-chip-pop'))).toBe(true)
  await three.evaluate(el=>{const a=el.animate([{opacity:1},{opacity:.9}],{duration:60000});a.id='external'})
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect.poll(ownedCount).toBe(0)
  expect(await externalActive()).toBe(true)
  await one.click();await expect(one).toHaveAttribute('aria-checked','true')
  expect(await ownedCount()).toBe(0)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await three.click()
  await expect.poll(ownedCount).toBeGreaterThan(0)
  await page.evaluate(()=>{chips.destroy();chips.destroy()})
  await expect.poll(ownedCount).toBe(0)
  expect(await externalActive()).toBe(true)
  await page.evaluate(()=>{window.chips=remountChips()})
  await expect(one).toHaveAttribute('aria-checked','true')
  await page.evaluate(()=>chips.destroy())
})
test('native choices ignore prevented events and disabled fieldsets, and normalize invalid ratings',async({page})=>{
  const three=page.locator('#chips').getByRole('radio',{name:'Three'})
  const canceled=await three.evaluate(button=>{
    button.addEventListener('click',event=>event.preventDefault(),{capture:true,once:true})
    return button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))
  })
  expect(canceled).toBe(false)
  await expect(three).toHaveAttribute('aria-checked','false')
  expect(await page.evaluate(()=>({value:chips.value,changes}))).toEqual({value:1,changes:[]})
  await page.evaluate(()=>{
    const root=document.getElementById('chips'),fieldset=document.createElement('fieldset')
    root.before(fieldset);fieldset.append(root);fieldset.disabled=true
  })
  await expect(three).toBeDisabled()
  // Synthetic dispatch reaches handlers even inside a disabled fieldset.
  expect(await three.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})))).toBe(true)
  await expect(three).toHaveAttribute('aria-checked','false')
  expect(await page.evaluate(()=>({value:chips.value,changes}))).toEqual({value:1,changes:[]})
  await page.evaluate(()=>{document.querySelector('#chips').closest('fieldset').disabled=false})
  await three.click();await expect(three).toHaveAttribute('aria-checked','true')
  expect(await page.evaluate(()=>({value:chips.value,changes}))).toEqual({value:3,changes:[3]})
  await page.evaluate(()=>rating.setValue(NaN));await expect(page.locator('#rating')).not.toHaveAttribute('data-rating-tone')
  expect(await page.evaluate(()=>rating.value)).toBe(null)
})
test('category picker reveals a programmatically selected option',async({page})=>{
  await page.evaluate(()=>{window.scrollerChoices=makeScrollerChoices();scrollerChoices.setValue(1)})
  await expect.poll(()=>page.locator('#viewport').evaluate(el=>el.scrollLeft)).toBeGreaterThan(300)
  await page.evaluate(()=>scrollerChoices.setValue(0))
  await expect.poll(()=>page.locator('#viewport').evaluate(el=>el.scrollLeft)).toBeLessThan(5)
  await page.evaluate(()=>{scrollerChoices.destroy();scroller.destroy()})
})

test('native chip mark follows selection without replacing SVG',async({page})=>{
  const three=page.locator('#chips').getByRole('radio',{name:'Three'})
  const selected=three.locator('[data-choice-mark="selected"]'),unselected=three.locator('[data-choice-mark="unselected"]')
  await expect(selected).toHaveCount(1);await expect(unselected).toHaveCount(1)
  await expect(selected).toBeHidden();await expect(unselected).toBeVisible()
  const svg=three.locator('svg'),original=await svg.elementHandle()
  try{
    await three.click()
    await expect(selected).toBeVisible();await expect(unselected).toBeHidden()
    await expect(selected).toHaveCount(1);await expect(unselected).toHaveCount(1)
    expect(await svg.evaluate((node,initial)=>node===initial,original)).toBe(true)
    await page.evaluate(()=>chips.setValue(1))
    await expect(selected).toBeHidden();await expect(unselected).toBeVisible()
    expect(await svg.evaluate((node,initial)=>node===initial,original)).toBe(true)
  }finally{await original.dispose()}
})

test('keyboard choice does not steal focus or focus a superseded selection',async({page})=>{
  const one=page.locator('#chips').getByRole('radio',{name:'One'}),three=page.locator('#chips').getByRole('radio',{name:'Three'})
  await page.evaluate(()=>{
    chips.destroy();window.chips=remountChips(()=>chips.setValue(1))
  })
  await one.focus();await one.press('ArrowRight')
  await expect(one).toHaveAttribute('aria-checked','true');await expect(one).toBeFocused()
  await page.evaluate(()=>{
    chips.destroy();window.chips=remountChips(()=>document.querySelector('#tones button').focus())
  })
  await one.focus();await one.press('ArrowRight')
  await expect(three).toHaveAttribute('aria-checked','true')
  await expect(page.getByRole('radio',{name:'Default'})).toBeFocused()
})
test('invalid custom animation tokens never block chip selection or its change event',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'})
  const three=page.locator('#chips').getByRole('radio',{name:'Three'})
  await page.evaluate(()=>{
    const root=document.getElementById('chips')
    root.style.setProperty('--palm-choice-chip-motion-duration','2s')
    root.style.setProperty('--palm-motion-easing-standard','invalid-easing')
  })
  await three.click()
  await expect(three).toHaveAttribute('aria-checked','true')
  expect(await page.evaluate(()=>changes)).toEqual([3])
})

for (const mode of ['open','closed']) {
 test('choice keyboard navigation and category edge focus work in '+mode+' nested roots',async({page})=>{
  const result=await page.evaluate(async mode=>{
   const {mountRadioChoices,mountCategoryPickerScroll}=await import('/dist/index.js');
   const outer=document.createElement('div');document.body.prepend(outer);
   const inner=document.createElement('div');outer.attachShadow({mode:'closed'}).append(inner);
   const tree=inner.attachShadow({mode}),root=document.createElement('div'),one=document.createElement('button'),two=document.createElement('button'),outside=document.createElement('button');
   one.textContent='One';two.textContent='Two';root.append(one,two);tree.append(root,outside);
   let steal=false;
   const binding=mountRadioChoices(root,[{value:1,button:one},{value:2,button:two}],{value:1,onChange(){if(steal)outside.focus()}});
   const key=button=>button.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,composed:true,cancelable:true}));
   const chrome=document.createElement('div'),viewport=document.createElement('div'),track=document.createElement('div'),leftEdge=document.createElement('div'),rightEdge=document.createElement('div'),left=document.createElement('button'),right=document.createElement('button'),first=document.createElement('button'),last=document.createElement('button');
   viewport.style.cssText='width:200px;overflow:auto';track.style.cssText='width:600px;display:flex;justify-content:space-between';
   first.setAttribute('role','radio');last.setAttribute('role','radio');first.textContent='First';last.textContent='Last';
   leftEdge.append(left);rightEdge.append(right);track.append(first,last);viewport.append(track);chrome.append(leftEdge,viewport,rightEdge);tree.append(chrome);
   const scroller=mountCategoryPickerScroll(viewport,track,left,right);
   try{
    one.focus();key(one);const moved=binding.value===2&&tree.activeElement===two;
    steal=true;key(two);const respected=binding.value===1&&tree.activeElement===outside;
    right.focus();viewport.scrollLeft=viewport.scrollWidth;scroller.refresh();
    const edge=rightEdge.hidden&&tree.activeElement===last;
    return {moved,respected,edge};
   }finally{scroller.destroy();binding.destroy();outer.remove();}
  },mode);
  expect(result).toEqual({moved:true,respected:true,edge:true});
 });
}
