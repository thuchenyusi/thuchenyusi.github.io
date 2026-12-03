const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('../../games/chupu/track.js');
const C=require('../../games/chupu/engine.js');

test('the 120 stones stay in twelve aligned rows and alternate direction',()=>{
  assert.equal(T.finish,C.FINISH);
  assert.equal(T.steps.length,120);
  const first=T.steps.slice(0,10).map(s=>s.mark[0]);
  for(let row=0;row<12;row++){
    const marks=T.steps.slice(row*10,row*10+10).map(s=>s.mark);
    const expected=row%2?[...first].reverse():first;
    marks.forEach(([x],i)=>assert.ok(Math.abs(x-expected[i])<1e-9));
    assert.ok(marks.every(([,y])=>y===marks[0][1]));
    marks.slice(1).forEach(([x],i)=>assert.equal(Math.abs(x-marks[i][0]),100));
    if(row)assert.equal(marks[0][1]-T.steps[row*10-1].mark[1],100);
  }
  assert.notDeepEqual(T.landing(0),T.steps[0].mark);
  assert.notDeepEqual(T.landing(120),T.steps[119].mark);
});

test('each right turn centers the gate between mirror-image pit and trench landings',()=>{
  for(const n of [40,80]){
    assert.deepEqual([n-1,n,n+1].map(C.hazardAt),['坑','关','堑']);
    const [pit,gate,trench]=[n-1,n,n+1].map(T.landing);
    const [lastStone,nextStone]=[n,n+1].map(i=>T.steps[i-1].mark);
    assert.equal(pit[0],trench[0]);
    assert.equal(lastStone[0],nextStone[0]);
    assert.ok(pit[0]<lastStone[0] && lastStone[0]<gate[0]);
    assert.equal(gate[1]-pit[1],trench[1]-gate[1]);
    assert.equal(pit[1],lastStone[1]);
    assert.equal(trench[1],nextStone[1]);
    assert.ok(T.steps[n-1].commands.endsWith(gate.join(' ')));
    assert.ok(T.steps[n].commands.endsWith(trench.join(' ')));
    assert.ok(T.steps[n-1].commands.startsWith(' L '+lastStone.join(' ')+' C '));
    assert.ok(T.steps[n].commands.includes(nextStone.join(' ')+' L '));
    assert.equal(T.gatePath(n),'M '+pit.join(' ')+T.steps[n-1].commands+T.steps[n].commands);
  }
  assert.equal(T.landing(40)[0],T.landing(80)[0]);
});
