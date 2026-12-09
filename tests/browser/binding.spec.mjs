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
  await expect(page.locator('#left')).toBeHidden();await expect(page.locator('#right')).toBeVisible()
  await page.locator('#right').click()
  await expect.poll(()=>page.locator('#viewport').evaluate(el=>el.scrollLeft)).toBeGreaterThan(0)
  await page.evaluate(()=>{const el=document.getElementById('viewport');el.scrollLeft=el.scrollWidth})
  await expect(page.locator('#right')).toBeHidden();await expect(page.locator('#left')).toBeVisible()
  await page.evaluate(()=>scroller.destroy());await page.locator('#left').click()
  expect(await page.locator('#viewport').evaluate(el=>el.scrollLeft)).toBeGreaterThan(400)
})

test('choice motion honors reduced motion, cleans only owned animations, and rejects duplicate mounts',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'})
  const one=page.locator('#chips').getByRole('radio',{name:'One'}),three=page.locator('#chips').getByRole('radio',{name:'Three'})
  await page.evaluate(()=>document.getElementById('chips').style.setProperty('--palm-choice-chip-motion-duration','2s'))
  expect(await page.evaluate(()=>{try{remountChips();return false}catch{return true}})).toBe(true)
  await three.click()
  await expect.poll(()=>three.evaluate(el=>el.getAnimations().some(a=>a.id==='palm-ui-choice-chip-pop'))).toBe(true)
  await one.evaluate(el=>{const a=el.animate([{opacity:1},{opacity:.9}],{duration:5000});a.id='external'})
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect.poll(()=>one.evaluate(el=>el.getAnimations().map(a=>a.id))).toEqual(['external'])
  await page.evaluate(()=>{chips.destroy();window.chips=remountChips()})
  await expect(one).toHaveAttribute('aria-checked','true')
  await page.evaluate(()=>chips.destroy())
})
test('native choices ignore prevented events and disabled fieldsets, and normalize invalid ratings',async({page})=>{
  const three=page.locator('#chips').getByRole('radio',{name:'Three'})
  await page.evaluate(()=>{
    document.querySelector('#chips button:last-child').addEventListener('click',event=>event.preventDefault(),{capture:true})
    const root=document.getElementById('chips'),fieldset=document.createElement('fieldset')
    root.before(fieldset);fieldset.append(root);fieldset.disabled=true
    root.querySelector('button:last-child').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))
    fieldset.disabled=false
  })
  await three.click();await expect(three).toHaveAttribute('aria-checked','false')
  expect(await page.evaluate(()=>changes)).toEqual([])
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
  await expect(selected).toBeHidden();await expect(unselected).toBeVisible()
  await three.click()
  await expect(selected).toBeVisible();await expect(unselected).toBeHidden()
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
