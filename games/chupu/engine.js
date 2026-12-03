(function (root) {
  'use strict';

  const FINISH = 120;
  const HORSES = 4;
  const MAX_PLAYERS = 5;
  const GATES = Object.freeze([40, 80]);
  const obstacles = new Map(GATES.flatMap(n => [[n-1,'坑'],[n,'关'],[n+1,'堑']]));
  const hazardAt = n => obstacles.get(n) || '';

  // Two marked woods (black calf / white pheasant), three plain woods.
  // Rows count marked black faces; columns count plain black faces.
  // Names follow the individual throws described in the Five Woods Classic.
  const patterns = [
    [['白',8,true],['塔',5],['撅',3],['雉',14,true]],
    [['開',12],['撅',3],['𢳚',2],['塞',11]],
    [['犢',10,true],['𢳚',2],['禿',4],['盧',16,true]]
  ];
  function draw(mask) {
    const faces = Array.from({length:5}, (_,i)=>Boolean(mask & (1<<i)));
    const a=+faces[0]+ +faces[1], b=faces.slice(2).filter(Boolean).length;
    const [name,steps,king=false]=patterns[a][b];
    return {name,steps,king,faces};
  }
  const odds=new Map();
  for(let mask=0;mask<32;mask++){
    const r=draw(mask), old=odds.get(r.name);
    odds.set(r.name,old?{r:old.r,n:old.n+1}:{r,n:1});
  }
  function roll(random=Math.random){return draw(Math.floor(random()*32));}
  function initial(count=2){
    if(!Number.isInteger(count)||count<2||count>MAX_PLAYERS)throw new RangeError('Player count must be 2–5');
    return {h:Array.from({length:count},()=>Array(HORSES).fill(0)),
      groups:Array.from({length:count},()=>Array.from({length:HORSES},(_,i)=>i))};
  }
  function nextPlayer(state,p){
    const order=state.order;
    return order?order[(order.indexOf(p)+1)%order.length]:(p+1)%state.h.length;
  }
  const randomPlayer=(state,random=Math.random)=>Math.floor(random()*state.h.length);
  function members(g,i){return g.flatMap((v,j)=>v===g[i]?[j]:[]);}
  function legal(state,turn,cast,capture='pass'){
    const {h,groups}=state, own=h[turn], g=groups[turn];
    return own.flatMap((from,i)=>{
      if(g[i]!==i || from===FINISH || (!cast.king && hazardAt(from)))return [];
      const limit=Math.min(FINISH,from+cast.steps);
      let to=from;
      while(to<limit){
        to++;
        if(!cast.king && hazardAt(to))break;
      }
      const hitEnd=capture==='end';
      const captured=h.flatMap((horses,p)=>p===turn?[]:horses.flatMap((n,i)=>
        n>from && n<FINISH && (hitEnd?n===to:n<=to)?[{p,i}]:[]));
      const encounters=own.flatMap((n,j)=>g[j]===j && j!==i && n>GATES[0] && n>from && n<=to && n<FINISH?[{at:n,group:j}]:[])
        .sort((a,b)=>a.at-b.at || a.group-b.group);
      let plans=[[]];
      for(const e of encounters)plans=plans.concat(plans.map(p=>p.concat(e)));
      const hazard=hazardAt(to);
      return plans.map(joins=>({i,crew:members(g,i),from,to,captured,joins,hazard,stopped:to<limit}));
    });
  }
  function apply(state,turn,move){
    const h=state.h.map(s=>s.slice()), groups=state.groups.map(s=>s.slice());
    const g=groups[turn];
    const crew=move.crew.concat(move.joins.flatMap(e=>members(state.groups[turn],e.group)));
    const lead=Math.min(...crew);
    for(const i of crew){
      h[turn][i]=move.to;
      g[i]=move.to===FINISH?i:lead;
    }
    for(const {p,i} of move.captured){
      h[p][i]=0;
      groups[p][i]=i;
    }
    return {...state,h,groups};
  }
  const won=(state,p)=>state.h[p].every(n=>n===FINISH);
  const bonus=(cast,move)=>Boolean(cast.king || move?.captured.length);
  function evaluate(state,p){
    if(won(state,p))return 20000;
    if(state.h.some((_,i)=>i!==p&&won(state,i)))return -20000;
    const score=k=>state.h[k].reduce((total,n,i)=>total+n+(n>40?7:0)+(n>80?10:0)
      +(n===FINISH?35:0)-(hazardAt(n)?12:0)+(state.groups[k][i]!==i?3:0),0);
    return score(p)-Math.max(...state.h.flatMap((_,i)=>i===p?[]:[score(i)]));
  }
  function forecast(state,mover,p,capture){
    const base=evaluate(state,p);
    return [...odds.values()].reduce((sum,{r,n})=>{
      const choices=legal(state,mover,r,capture).map(m=>apply(state,mover,m));
      if(!choices.length)return sum+base*n/32;
      // Predict the next seat playing for itself, not as a teammate of every other opponent.
      const best=choices.reduce((top,option)=>evaluate(option,mover)>evaluate(top,mover)?option:top);
      return sum+evaluate(best,p)*n/32;
    },0);
  }
  function choose(state,p,cast,difficulty,capture='pass',random=Math.random){
    const moves=legal(state,p,cast,capture);
    if(!moves.length)return null;
    if(difficulty==='easy')return moves[Math.floor(random()*moves.length)];
    function score(m){
      const next=apply(state,p,m), base=evaluate(next,p);
      if(won(next,p))return base;
      const again=bonus(cast,m);
      if(difficulty==='normal')return base+(again?5:0);
      return base*.25+.75*forecast(next,again?p:nextPlayer(state,p),p,capture);
    }
    return moves.map(m=>[m,score(m)]).sort((a,b)=>b[1]-a[1])[0][0];
  }
  const api={FINISH,HORSES,MAX_PLAYERS,GATES,hazardAt,draw,odds,roll,initial,nextPlayer,randomPlayer,members,legal,apply,won,bonus,choose};
  if(typeof module==='object')module.exports=api;
  else root.Chupu=api;
})(globalThis);
