const test=require('node:test');
const assert=require('node:assert/strict');
const {lessons,beginLesson,actLesson}=require('../../games/senet/tutorial-scenes.mjs');
const {moves,fresh,protectedAt}=require('../../games/senet/engine.mjs');

for(const [index,scene] of lessons.entries()){
 test(scene.tab,()=>{
  const actual=fresh();
  let c=beginLesson(index);
  assert.notEqual(c.state.board,actual.board);
  assert.equal(actLesson(c,'cell',scene.from),c);
  c=actLesson(c,'roll');
  assert.equal(c.stage,'move');
  assert.equal(moves(c.state).find(m=>m.from===scene.from)?.to,scene.to);
  for(const n of Object.keys(scene.wrong||{})){
   assert.equal(moves(c.state).some(m=>m.from===+n),false);
   const miss=actLesson(c,'cell',+n);
   assert.equal(miss.stage,'move');
   assert.equal(miss.state,c.state);
   assert.equal(miss.message,scene.wrong[n]);
  }
  if(index===2)assert.equal(protectedAt(c.state.board,9),true);
  c=actLesson(c,'cell',scene.from);
  if(index===1)assert.equal(c.state.board[12],1);
  if(index===4){
   assert.equal(c.state.turn,1);
   assert.equal(c.state.board[27],0);
   assert.equal(c.stage,'opponent-roll');
   const afterFall=c;
   assert.equal(actLesson(c,'roll'),c);
   c=actLesson(c,'opponent-tick');
   assert.equal(c.stage,'opponent-move');
   assert.equal(c.state.turn,1);
   assert.equal(c.state.roll,2);
   assert.equal(c.state.history.length,afterFall.state.history.length+1);
   assert.deepEqual(moves(c.state),[{from:20,to:22}]);
   c=actLesson(c,'opponent-tick');
   assert.equal(c.state.board[20],null);
   assert.equal(c.state.board[22],1);
   assert.equal(c.state.board[27],0);
   assert.equal(c.state.turn,0);
   assert.equal(c.stage,'water-choice');
   const choice=c;
   for (const branches of [['rescue','roll'],['roll','rescue']]){
    c=choice;
    for (const [i,branch] of branches.entries()){
     c=actLesson(c,branch);
     if(branch==='roll'){
      assert.equal(c.state.roll,4);
      assert.deepEqual(moves(c.state),[{from:27,to:31}]);
      c=actLesson(c,'cell',27);
      assert.equal(c.state.off[0],1);
     }else{
      assert.equal(c.state.board[15],0);
      assert.equal(c.state.roll,null);
      assert.equal(c.state.turn,1);
      assert.equal(c.state.off[0],0);
     }
     assert.equal(c.stage,'done');
     if(!i){
      c=actLesson(c,'retry-water');
      assert.equal(c.state,choice.state);
      assert.notEqual(actLesson(c,branch),c);
     }
    }
    assert.equal(c.stage,'done');
   }
  }
  if(index===0){
   assert.equal(c.stage,'roll-again');
   assert.equal(c.state.turn,0);
   assert.equal(c.state.round,1);
   c=actLesson(c,'roll');
   assert.equal(c.state.roll,2);
   assert.equal(c.state.history.length,3);
   c=actLesson(c,'cell',10);
   assert.equal(c.state.board[12],0);
   assert.equal(c.state.turn,1);
  }
  if(index===5){
   assert.equal(c.state.off[0],7);
   assert.equal(c.state.winner,0);
  }
  assert.equal(c.stage,'done');
  assert.equal(beginLesson(index).stage,'roll');
 });
}
