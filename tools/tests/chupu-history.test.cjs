const {test}=require('node:test');
const assert=require('node:assert/strict');
const {groupTurns,planPages}=require('../../games/chupu/history.js');
const row=(turn,round,actor,action)=>({turn,round,actor,action,color:'red'});

test('the transcript keeps every cast in chronological order, including bonus throws',()=>{
  const castNames=['盧','盧','𢳚'];
  const records=Array.from({length:40},(_,i)=>row(0,1,'赤方（玩家）','投得'+castNames[i%3]));
  records.push(row(1,1,'青方（电脑）','投得開'),row(2,2,'赤方（玩家）','投得白'));
  const turns=groupTurns(records);
  assert.deepEqual(turns.map(t=>[t.turn,t.round,t.rows.length]),[[0,1,40],[1,1,1],[2,2,1]]);
  assert.deepEqual(turns.flatMap(t=>t.rows),records);
  assert.deepEqual(groupTurns([]),[]);
});

test('long-image export repeats the player on a continuation page and loses no rows',()=>{
  const records=Array.from({length:250},(_,i)=>row(0,1,'赤方（玩家）',String(i)));
  records.push(row(1,1,'青方（电脑）','最後一行'));
  const pages=planPages(groupTurns(records),({action})=>[[{char:action}]]);
  assert(pages.length>1);
  assert(pages.every(p=>p.y+58<=10000));
  assert.equal(pages[1].sections[0].actor,'赤方（玩家）');
  assert.equal(pages[1].sections[0].continued,true);
  assert.equal(pages[0].sections[0].continued,false);
  assert.deepEqual(pages.flatMap(p=>p.sections.flatMap(s=>s.rows.map(r=>r.lines[0][0].char))),records.map(r=>r.action));
});
