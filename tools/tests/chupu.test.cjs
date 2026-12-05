const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../../games/chupu/engine.js');
const king=steps=>({steps,king:true});
const common=steps=>({steps,king:false});
const state=(a,b=[0,0,0,0],u=[0,1,2,3],v=[0,1,2,3])=>({h:[a,b],groups:[u,v]});
const plan=(s,c,i=0,mode='pass',n=0)=>C.legal(s,0,c,mode).filter(x=>x.i===i)[n];

test('32 faces, all counts and royal signature examples',()=>{
  const target={'盧':1,'白':1,'雉':1,'犢':1,'開':2,'塞':2,'塔':3,'禿':3,'撅':9,'𢳚':9};
  assert.deepEqual(Object.fromEntries([...C.odds].map(([k,v])=>[k,v.n])),target);
  for(const [mask,expected,steps] of [[31,'盧',16],[0,'白',8],[28,'雉',14],[3,'犢',10]]){
    const cast=C.draw(mask);
    assert.equal(cast.name,expected);assert.equal(cast.steps,steps);assert.ok(cast.king);
  }
  // Independent count-key table transcribed as golden outcomes of reference v2.
  const expected=['白','開','塔','禿','犢','撅','𢳚','雉','盧','塞'];
  const byKey={'00':0,'11':1,'10':2,'42':3,'22':4,'20':5,'21':5,'31':6,'32':6,'30':7,'52':8,'41':9};
  for(let i=0;i<32;i++){
    const r=C.draw(i);const key=''+r.faces.filter(Boolean).length+r.faces.slice(0,2).filter(Boolean).length;
    assert.equal(r.name, expected[byKey[key]]);
    assert.deepEqual(C.roll(()=>i/32+.001),r);
  }
});
test('four per side and six distinct named positions',()=>{
  assert.deepEqual(C.initial(),state([0,0,0,0]));
  assert.deepEqual([39,40,41,79,80,81].map(C.hazardAt),['坑','关','堑','坑','关','堑']);
  assert.deepEqual([38,42,78,82,120].map(C.hazardAt),['','','','','']);
});
test('every reachable start and every throw match gate range and finish',()=>{
  const hazards=[39,40,41,79,80,81];
  for(let pos=0;pos<=120;pos++)for(const {r} of C.odds.values()){
    const mv=plan(state([pos,0,0,0]),r);
    if(pos===120||(!r.king&&hazards.includes(pos))){assert.equal(mv,undefined);continue;}
    const tentative=Math.min(pos+r.steps,120);
    const first=hazards.find(x=>x>pos&&x<=tentative);
    assert.equal(mv.to,!r.king&&first?first:tentative,JSON.stringify({pos,r}));
  }
});
test('ordinary stops on first pit, can be blocked at a gate, royal can leave every special spot',()=>{
  for(const g of [40,80]){
    const blocked=plan(state([g-2,0,0,0]),common(2));
    assert.equal(blocked.to,g-1);assert.ok(blocked.stopped);
    assert.equal(plan(state([g-3,0,0,0]),common(2)).stopped,false);
    assert.equal(plan(state([g-1,0,0,0]),common(3)),undefined);
    for(const off of [-1,0,1])assert.equal(plan(state([g+off,0,0,0]),king(8)).to,g+off+8);
    assert.equal(plan(state([g-8,0,0,0]),king(8)).hazard,'关');
  }
});
test('path and destination hits differ; forced stop counts as a destination',()=>{
  const h=state([42,0,0,0],[47,47,53,120],[0,1,2,3],[0,0,2,3]);
  const pass=plan(h,common(11)), end=plan(h,common(11),0,'end');
  assert.deepEqual(pass.captured,[{p:1,i:0},{p:1,i:1},{p:1,i:2}]);assert.deepEqual(end.captured,[{p:1,i:2}]);
  const next=C.apply(h,0,pass);
  assert.deepEqual(next.h[1],[0,0,0,120]);assert.deepEqual(next.groups[1],[0,1,2,3]);
  assert.deepEqual(h.h[1],[47,47,53,120]);
  for(const mode of ['pass','end']){
    const forced=plan(state([78,0,0,0],[79,79,80,0],[0,1,2,3],[0,0,2,3]),common(2),0,mode);
    assert.equal(forced.to,79);assert.deepEqual(forced.captured,[{p:1,i:0},{p:1,i:1}]);
    assert.deepEqual(plan(state([119,0,0,0],[120,0,0,0]),common(2),0,mode).captured,[]);
  }
});
test('stack is optional only after the first gate and can merge two encountered groups',()=>{
  assert.equal(C.legal(state([29,36,40,0]),0,king(14)).filter(x=>x.i===0).length,1);
  const h=state([42,45,50,50],[0,0,0,0],[0,1,2,2]);
  const opts=C.legal(h,0,common(11)).filter(x=>x.i===0);
  assert.equal(opts.length,4);
  assert.deepEqual(opts.at(-1).joins,[{at:45,group:1},{at:50,group:2}]);
  assert.deepEqual(C.apply(h,0,opts[0]).h[0],[53,45,50,50]);
  const next=C.apply(h,0,opts.at(-1));
  assert.deepEqual(next.h[0],[53,53,53,53]);assert.deepEqual(next.groups[0],[0,0,0,0]);
  assert.equal(C.legal(next,0,common(3)).length,1);
  assert.deepEqual(C.apply(next,0,plan(next,common(3))).h[0],[56,56,56,56]);
});
test('extra roll, no-move and win boundary',()=>{
  const h=state([118,118,120,120],[120,0,0,0],[0,0,2,3]);
  const m=plan(h,common(12));
  assert.equal(m.to,120);assert.equal(C.bonus(common(12),m),false);
  const next=C.apply(h,0,m);
  assert.ok(C.won(next,0));assert.equal(C.legal(next,0,king(8)).length,0);
  assert.equal(C.bonus(king(8),m),true);
  const hit=plan(state([0,0,0,0],[2,0,0,0]),common(3));
  assert.equal(C.bonus(common(3),hit),true);assert.equal(C.bonus(king(8),hit),true);
  assert.equal(C.legal(state([39,40,79,81]),0,common(3)).length,0);
});
test('each of three AI levels completes full games in both capture modes',()=>{
  for(const level of ['easy','normal','hard'])for(const mode of ['pass','end'])for(let seed=1;seed<=5;seed++){
    let s=C.initial(),p=seed%2,rng=seed;
    const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/2**32);
    for(let i=0;i<1200;i++){
      const roll=C.roll(random), m=C.choose(s,p,roll,level,mode,random);
      if(m){
        assert.ok(C.legal(s,p,roll,mode).some(x=>JSON.stringify(x)===JSON.stringify(m)));
        s=C.apply(s,p,m);
        for(let k=0;k<2;k++)for(let j=0;j<4;j++){
          assert.equal(s.h[k][j],s.h[k][s.groups[k][j]]);
          assert.equal(s.groups[k][j],s.groups[k][s.groups[k][j]]);
        }
      }
      if(C.won(s,p))break;
      if(!m||!C.bonus(roll,m))p=1-p;
    }
    assert.ok(C.won(s,p),JSON.stringify({level,mode,seed}));
  }
});


test('two through five seats have four independent horses and a full circular turn order',()=>{
  for(const count of [2,3,4,5]){
    const s=C.initial(count);
    assert.equal(s.h.length,count);
    for(const a of s.h)assert.deepEqual(a,[0,0,0,0]);
    assert.equal(new Set(s.h).size,count);
    assert.equal(new Set(s.groups).size,count);
    for(let p=0;p<count;p++){
      assert.equal(C.nextPlayer(s,p),(p+1)%count);
      assert.equal(C.randomPlayer(s,()=>(p+.25)/count),p);
      assert.equal(C.legal(s,p,common(2)).length,4);
    }
  }
  assert.throws(()=>C.initial(6),RangeError);
  assert.throws(()=>C.initial(1),RangeError);
});
test('five seats: hit distinct opponents and a stack without moving teammates',()=>{
  const s=C.initial(5);
  s.h=[[43,50,0,0],[45,45,0,0],[47,0,0,0],[53,54,0,0],[53,0,0,0]];
  s.groups[1]=[0,0,2,3];
  const pass=plan(s,common(10)), end=plan(s,common(10),0,'end');
  assert.deepEqual(pass.captured,[{p:1,i:0},{p:1,i:1},{p:2,i:0},{p:3,i:0},{p:4,i:0}]);
  assert.deepEqual(end.captured,[{p:3,i:0},{p:4,i:0}]);
  const result=C.apply(s,0,pass);
  assert.deepEqual(result.h,[[53,50,0,0],[0,0,0,0],[0,0,0,0],[0,54,0,0],[0,0,0,0]]);
  assert.deepEqual(result.groups[1],[0,1,2,3]);
  assert.ok(C.bonus(common(10),pass));
  assert.equal(s.h[1][1],45);
  const purple=C.apply({...result,h:result.h.map((a,i)=>i===4?[119,120,120,120]:a)},4,
    {crew:[0],joins:[],captured:[],to:120});
  assert.ok(C.won(purple,4));
  assert.equal(C.won(purple,0),false);
});
test('3-, 4- and 5-seat games reach victory under both capture modes',()=>{
  for(const count of [3,4,5])for(const mode of ['pass','end']){
    let s=C.initial(count),p=count-1,rng=101+count;
    const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/2**32);
    for(let i=0;i<5000;i++){
      const cast=C.roll(random), m=C.choose(s,p,cast,'normal',mode,random);
      if(m)s=C.apply(s,p,m);
      if(C.won(s,p))break;
      if(!m||!C.bonus(cast,m))p=C.nextPlayer(s,p);
    }
    assert.ok(C.won(s,p), JSON.stringify({count,mode}));
  }
});

test('expert holds its reserves on small throws when crossing paths can capture',()=>{
  const s=state([0,20,0,0],[0,0,0,0]);
  const cast=common(2);
  assert.equal(C.choose(s,0,cast,'hard','pass').from,20);
});

test('expert takes immediate winning moves in both capture modes for every player count',()=>{
  for(let n=2;n<=5;n++) for(const mode of ['pass','end']){
    const s=C.initial(n), p=n-1;
    s.h[p]=[117,120,120,120];
    const m=C.choose(s,p,common(3),'hard',mode);
    assert.ok(C.won(C.apply(s,p,m),p));
  }
});
