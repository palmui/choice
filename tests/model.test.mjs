import test from 'node:test'
import assert from 'node:assert/strict'
import { selectedChoices, chooseChip, enabledChoices, choiceTabStop, choiceKey, ratingOptions, ratingTone, scrollEdges } from '../dist/index.js'
test('choice supports single, multiple, null and disabled options without mutating input', () => {
  const initial=Object.freeze(['a','a',2])
  assert.deepEqual([...selectedChoices(initial,'single')],['a'])
  assert.deepEqual(chooseChip(initial,{value:'b'}),['a',2,'b'])
  assert.deepEqual(chooseChip(initial,{value:'a'}),[2])
  assert.equal(chooseChip(null,{value:0},'single'),0)
  assert.equal(chooseChip(initial,{value:'b',disabled:true}),initial)
  assert.equal(chooseChip(initial,{value:'b'},'multiple',true),initial)
})
test('radio navigation respects disabled options, wrap, RTL and nullable tone', () => {
  const options=[{value:null},{value:'blue',disabled:true},{value:'red'}]
  assert.deepEqual(enabledChoices(options),[0,2])
  assert.equal(choiceTabStop(options,new Set([null])),0)
  assert.equal(choiceTabStop(options,new Set(['blue'])),0)
  assert.equal(choiceKey([0,2],0,'ArrowLeft'),2)
  assert.equal(choiceKey([0,2],2,'ArrowRight',true),0)
  assert.equal(choiceKey([],0,'Home'),undefined)
  assert.equal(choiceTabStop(options,new Set(),true),undefined)
})
test('ratings retain existing ranges and presentation thresholds', () => {
  assert.equal(ratingOptions()[0].value,1)
  assert.equal(ratingOptions('nps')[0].value,0)
  assert.equal(ratingOptions('nps').at(-1).value,10)
  assert.deepEqual([null,4,5,6,7].map(ratingTone),[undefined,'low','medium','medium','high'])
})
test('category scroller edges work for LTR and negative-scroll RTL', () => {
  assert.deepEqual(scrollEdges(0,300,100),{left:false,right:true})
  assert.deepEqual(scrollEdges(200,300,100),{left:true,right:false})
  assert.deepEqual(scrollEdges(0,300,100,true),{left:true,right:false})
  assert.deepEqual(scrollEdges(-200,300,100,true),{left:false,right:true})
  assert.deepEqual(scrollEdges(0,100,100),{left:false,right:false})
})
