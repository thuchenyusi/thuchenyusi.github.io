const {test}=require('node:test');
const A=require('node:assert/strict');
const S=require('../../games/chupu/setup.js'), C=require('../../games/chupu/engine.js');
test('five traditional colors, swaps preserve roles/levels and uniqueness',()=>{
  A.deepEqual(Object.values(S.palette),['青','赤','黄','白','黑']);
  const slots=S.defaults();
  slots[1].difficulty='hard';
  A.equal(S.swapColor(slots,0,'green'),1);
  A.deepEqual(slots.slice(0,2),[{color:'green',role:'human',difficulty:'normal'},{color:'red',role:'computer',difficulty:'hard'}]);
  A.equal(S.swapColor(slots,0,'white'),3);
  A.equal(new Set(slots.map(x=>x.color)).size,5);
  A.equal(slots[0].color,'white');
  for(const a of ['red','green','gold','black','white']){
    S.swapColor(slots,2,a);A.equal(new Set(slots.map(x=>x.color)).size,5);
  }
  A.deepEqual(S.defaults().map(s=>s.color),['red','green','gold','white','black']);
  A.deepEqual(S.defaults().map(s=>[s.role,s.difficulty]),[['human','normal'],...Array.from({length:4},()=>['computer','normal'])]);
});
test('seat reorder is reversible, valid after resize, and shuffle samples a permutation',()=>{
  const start=[0,1,2,3,4];
  A.deepEqual(S.moveSeat(start,4,0),[4,0,1,2,3]);
  A.deepEqual(S.moveSeat(start,1,3),[0,2,3,1,4]);
  A.deepEqual(S.moveSeat(start,4,-1),start);
  A.deepEqual(start,[0,1,2,3,4]);
  A.deepEqual(S.fitOrder([4,2,0,2,3],3),[2,0,1]);
  A.deepEqual(S.fitOrder([2,0,1],5),[2,0,1,3,4]);
  A.deepEqual(S.shuffle(start,()=>0),[1,2,3,4,0]);
  A.deepEqual(S.shuffle(start,()=>.999),start);
});
test('custom turn sequence survives moves and passes; computers can play from any seat',()=>{
  let s=C.initial(5);
  s.order=[3,1,4,0,2];
  let p=3,rng=2026,winner;
  const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/2**32);
  const visited=new Set();
  for(let i=0;i<6000;i++){
    visited.add(p);
    const cast=C.roll(random), m=C.choose(s,p,cast,['hard','easy','normal'][p%3],'pass',random);
    if(m){
      s=C.apply(s,p,m);
      A.deepEqual(s.order,[3,1,4,0,2]);
      if(C.won(s,p)){winner=p;break;}
    }
    if(!m||!C.bonus(cast,m)){
      const old=p;p=C.nextPlayer(s,p);A.equal(p,s.order[(s.order.indexOf(old)+1)%5]);
    }
  }
  A.equal(visited.size,5);
  A.notEqual(winner,undefined);
});
