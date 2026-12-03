'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const R=require('../../games/chupu/record.js'), C=require('../../games/chupu/engine.js'), S=require('../../games/chupu/setup.js');
function format(m,state,seat=0){
  return R.advance(m,{
    position:n=>n===C.FINISH?'终点':R.hanNumber(n)+'矢后',
    mates:i=>C.members(state.groups[seat],i),
    colorOf:i=>['赤','青','黄','白','黑'][i]
  });
}
const cast=n=>Array.from({length:32},(_,i)=>C.draw(i)).find(c=>c.steps===n);
test('cast and horse selection use the approved classical wording',()=>{
  assert.equal(R.cast('塞',11),'投得塞，厥策十一。');
  assert.equal(R.choose([0]),'择马甲。');
  assert.equal(R.choose([0,1]),'择甲、乙一叠。');
});
test('ordinary advances and finish keep 行至; obstacles distinguish exact and short stops',()=>{
  let s=C.initial(2);
  assert.equal(format(C.legal(s,0,cast(11))[0],s),'马甲行至十一矢后。');
  s.h[0][0]=36;
  assert.equal(format(C.legal(s,0,cast(3))[0],s),'马甲止于坑（三十九矢后）；非王采不出。');
  assert.equal(format(C.legal(s,0,cast(5))[0],s),'马甲止于坑（三十九矢后）；余策不行；非王采不出。');
  s.h[0][0]=119;
  assert.equal(format(C.legal(s,0,cast(16))[0],s),'马甲行至终点。');
});
test('joining and hits still share one entry and retain affected horse identities',()=>{
  let s=C.initial(3);
  s.h[0][0]=43; s.h[0][1]=48; s.h[1][0]=47; s.h[2][1]=51;
  const plans=C.legal(s,0,cast(8));
  assert.equal(format(plans.find(m=>m.i===0&&m.joins.length===1),s),'马甲于四十八矢后叠马乙，同行至五十一矢后，击青马甲、黄马乙。');
  const only=C.legal(s,0,cast(8),'end');
  assert.equal(format(only.find(m=>m.i===0&&!m.joins.length),s),'马甲行至五十一矢后，击黄马乙。');
});
test('ending labels name the winning seat regardless of other seats',()=>{
  const seats=S.defaults();
  const winner=i=>R.winner(S.palette[seats[i].color],seats[i].role);
  assert.equal(winner(0),'赤方（玩家）胜');
  assert.equal(winner(1),'青方（电脑）胜');
  seats[1].role='human';
  assert.equal(winner(1),'青方（玩家）胜');
  seats.forEach(s=>s.role='computer');
  assert.equal(winner(4),'黑方（电脑）胜');
});
