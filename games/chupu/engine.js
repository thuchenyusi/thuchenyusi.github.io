(function (root) {
  'use strict';
  const FINISH = 120;
  const GATES = [51, 54];
  const PIT = 52;
  // Index: the two marked pieces showing black, then the three plain pieces showing black.
  const patterns = [
    [['白',8,1],['𢳚',2,0],['秃',4,0],['杂采',0,0]],
    [['开',12,0],['杂采',0,0],['杂采',0,0],['塞',11,0]],
    [['杂采',0,0],['塔',5,0],['橛',3,0],['卢',16,1]]
  ];
  function draw(mask, marked = true) {
    const faces = Array.from({length:5}, (_,i) => Boolean(mask & (1<<i)));
    const a = +faces[0] + +faces[1], b = faces.slice(2).filter(Boolean).length;
    let [name, steps, king] = patterns[a][b];
    if (marked && mask === 31) [name,steps,king] = ['雉',14,1];
    if (marked && mask === 0) [name,steps,king] = ['犊',10,1];
    return {name,steps,king:Boolean(king),faces,marked};
  }
  const odds = new Map();
  for(let i=0;i<32;i++) for(const m of [false,true]){
    const r=draw(i,m); odds.set(r.name,{r,n:(odds.get(r.name)?.n || 0)+1});
  }
  function roll(random = Math.random) { return draw(Math.floor(random()*32), random()<0.5); }
  function legal(horses, turn, cast) {
    if (!cast.steps) return [];
    return horses[turn].flatMap((from,i) => {
      const projected = from+cast.steps;
      if(from===FINISH || (!cast.king && GATES.some(g => from<g && projected>=g))) return [];
      const raw = Math.min(FINISH,projected);
      const pit = raw===PIT;
      const to = pit ? PIT-4 : raw;
      const captured = !pit && to!==FINISH ? horses[1-turn].flatMap((p,j)=>p===to?[j]:[]) : [];
      return [{i,from,to,raw,pit,captured}];
    });
  }
  function apply(horses, turn, move) {
    const next = horses.map(p=>p.slice());
    if(move){
      next[turn][move.i]=move.to;
      for(const i of move.captured) next[1-turn][i]=0;
    }
    return next;
  }
  const won = (h,p)=>h[p].every(x=>x===FINISH);
  function evaluate(h,p) {
    if(won(h,p))return 10000;
    if(won(h,1-p))return -10000;
    const value=x=>x+(x>=GATES[0]?5:0)+(x>=GATES[1]?9:0)+(x===FINISH?32:0);
    const score=side=>side.reduce((acc,x)=>acc+value(x),0)+new Set(side).size*1.3;
    return score(h[p])-score(h[1-p]);
  }
  function forecast(h, mover, p) {
    const base=evaluate(h,p);
    return [...odds.values()].reduce((sum,{r,n})=>{
      const choices=legal(h,mover,r).map(m=>evaluate(apply(h,mover,m),p));
      const best=choices.length?(p===mover?Math.max(...choices):Math.min(...choices)):base;
      return sum+best*n/64;
    },0);
  }
  function choose(h,p,cast,difficulty,random=Math.random) {
    const moves=legal(h,p,cast);
    if(!moves.length)return null;
    if(difficulty==='easy')return moves[Math.floor(random()*moves.length)];
    function score(m){
      const next=apply(h,p,m);
      const base=evaluate(next,p);
      if(won(next,p))return base;
      const again=cast.king || m.captured.length>0;
      if(difficulty==='normal')return base+(again?5:0);
      return base*.25 + .75*forecast(next,again?p:1-p,p);
    }
    return moves.map(m=>[m,score(m)]).sort((a,b)=>b[1]-a[1])[0][0];
  }
  const api={FINISH,GATES,PIT,draw,odds,roll,legal,apply,won,choose};
  if(typeof module==='object')module.exports=api;
  else root.Chupu=api;
})(globalThis);
