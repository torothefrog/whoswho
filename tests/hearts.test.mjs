import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptHeart, packHeart, newHeartState, HEART_MS, HEART_RADIUS } from '../castle-hill/heart-rules-v1.mjs';
import { validFrame, validHeartEvent } from '../castle-hill/flock-room-v3.mjs';
import { FLOCK_SIZE } from '../castle-hill/flock-rules-v1.mjs';

const at = (now, options={}) => ({now,x:0,z:0,creeperPresent:true,guestActive:true,...options});

test('one near activation scores, stays visible for two seconds, and never scores again on retry',()=>{
  const first=acceptHeart(newHeartState(),[1,9,0],at(100));
  assert.equal(HEART_RADIUS,9);
  assert.deepEqual(packHeart(first,100),[1,HEART_MS,1,true]);
  assert.deepEqual(packHeart(first,2101),[1,0,1,true]);
  assert.equal(acceptHeart(first,[1,9,0],at(2400)),first);
  assert.equal(acceptHeart(first,[2,0,0],at(2099)),first);
  assert.deepEqual(packHeart(acceptHeart(first,[2,0,0],at(2100)),2100),[2,HEART_MS,2,true]);
});

test('out of range and respawn activations reveal without points; inactive guests cannot activate',()=>{
  for(const [event,context] of [[[1,9,.1],at(50)],[[1,0,0],at(50,{creeperPresent:false})]]) {
    assert.deepEqual(packHeart(acceptHeart(newHeartState(),event,context),50),[1,HEART_MS,0,false]);
  }
  const fresh=newHeartState();
  assert.equal(acceptHeart(fresh,[1,0,0],at(50,{guestActive:false})),fresh);
  assert.deepEqual(packHeart(fresh,200),[0,0,0,false]);
});

test('heart events are bounded and only guest rows carry heart state',()=>{
  const pose=[0,0,0,0,false], animal=[...pose,0];
  const valid={seq:1,round:1,phase:'ready',elapsed:0,host:pose,npcs:Array(FLOCK_SIZE).fill(animal),
    guests:[['a'.repeat(16),animal,[1,2000,0,false]]],blasts:0,humansHit:0,npcsHit:0};
  assert.equal(validFrame(valid),true);
  assert.equal(validFrame({...valid,npcs:[[...animal,[1,1000,1,true]],...valid.npcs.slice(1)]}),false);
  for(const data of [[1,2001,0,false],[1,2000,2,true],[1,-1,0,false],null]) {
    assert.equal(validFrame({...valid,guests:[['a'.repeat(16),animal,data]]}),false);
  }
  for(const data of [null,[1,0,0],[2,-64,5]]) assert.equal(validHeartEvent(data),true);
  for(const data of [[0,0,0],[1,70,0],[3,0,Infinity],[1.1,2,3],undefined]) assert.equal(validHeartEvent(data),false);
});
