const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../games/chupu/engine.js');
const {draw, legal, apply, won, choose} = C;
const plain = {steps:5, king:false};
const king = {steps:8, king:true};

test('all 64 equally weighted draws map to the ten named casts or zero', () => {
  assert.equal([...C.odds.values()].reduce((a,{n})=>a+n,0),64);
  assert.deepEqual(Object.fromEntries([...C.odds].map(([k,{r}])=>[k,r.steps])), {
    白:8,犊:10,开:12,'𢳚':2,杂采:0,塔:5,秃:4,橛:3,塞:11,卢:16,雉:14,
  });
  assert.equal(draw(31,false).name,'卢');
  assert.equal(draw(31,true).name,'雉');
  assert.equal(draw(0,false).name,'白');
  assert.equal(draw(0,true).name,'犊');
  assert.equal([...C.odds.values()].filter(({r})=>r.king).length,4);
});

test('gates, pit, capture, stacking, and overshoot', () => {
  assert.deepEqual(legal([[49],[0]],0,plain),[]);
  assert.deepEqual(legal([[52],[0]],0,plain),[]);
  assert.equal(legal([[49],[0]],0,king)[0].to,57);
  const fall = legal([[44],[52]],0,king)[0];
  assert.equal(fall.raw,52); assert.equal(fall.to,48); assert.equal(fall.pit,true);
  assert.deepEqual(apply([[44],[52]],0,fall),[[48],[52]]);
  const h=[[5,10,0],[10,10,20]];
  const hit=legal(h,0,plain).find(m=>m.i===0);
  assert.deepEqual(apply(h,0,hit),[[10,10,0],[0,0,20]]);
  assert.deepEqual(h,[[5,10,0],[10,10,20]]);
  const goal=[[119,120,120],[120,88,0]];
  assert.deepEqual(legal(goal,0,plain)[0].captured,[]);
  assert.equal(won(apply(goal,0,legal(goal,0,plain)[0]),0),true);
});

test('AI policies can choose differently, all choose a legal move', () => {
  const h=[[0,5,30],[10,85,0]];
  assert.equal(choose(h,0,plain,'easy',()=>0).i,0);
  assert.equal(choose(h,0,plain,'normal').i,1);
  let divergent=false;
  for(let i=1;i<50&&!divergent;i++)for(let j=0;j<50&&!divergent;j++){
    const h=[[i,45,28],[j,57,0]];
    const hard=choose(h,0,plain,'hard'), normal=choose(h,0,plain,'normal');
    assert.ok(legal(h,0,plain).some(m=>m.i===hard.i));
    divergent=hard.i!==normal.i;
  }
  assert.equal(divergent,true);
});

test('all three AI levels can complete seeded games', () => {
  for (const difficulty of ['easy','normal','hard']) {
    for (let seed=1;seed<=16;seed++) {
      let rng=seed;
      const random=()=>{rng=(Math.imul(1664525,rng)+1013904223)>>>0;return rng/2**32;};
      let h=[[0,0,0],[0,0,0]],p=0,count=0;
      while(!won(h,p)&&count++<3000){
        const r=C.roll(random), m=choose(h,p,r,difficulty,random);
        assert.equal(Boolean(m),Boolean(legal(h,p,r).length));
        h=apply(h,p,m);
        if(!won(h,p)&&!r.king&&!m?.captured.length)p=1-p;
      }
      assert.ok(count<3000);
    }
  }
});
