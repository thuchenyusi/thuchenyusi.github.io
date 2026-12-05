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
  function raceScore(horses,groups,reserve=0,stack=0){
    return horses.reduce((total,n,i)=>total+n+(n===0?reserve:0)+(n>40?7:0)+(n>80?10:0)
      +(n===FINISH?35:0)-(hazardAt(n)?12:0)+(groups[i]!==i?3+stack*distance[n]:0),0);
  }
  // Collapse the 32 throws into their exact frequencies and precompute each
  // legal endpoint. This uses the same stops and hazards as legal().
  const casts=[...odds.values()].map(({r,n})=>{
    const to=Array.from({length:FINISH+1},(_,from)=>{
      if(from===FINISH||(!r.king&&hazardAt(from)))return from;
      const target=Math.min(FINISH,from+r.steps);
      for(let i=from+1;i<target;i++)if(!r.king&&hazardAt(i))return i;
      return target;
    });
    return {weight:n/32,to};
  });
  const distance=Array(FINISH+1).fill(0);
  for(let from=FINISH-1;from>=0;from--){
    let time=1, stuck=0;
    for(const c of casts){
      const to=c.to[from];
      if(to===from)stuck+=c.weight;
      else time+=c.weight*distance[to];
    }
    distance[from]=time/(1-stuck);
  }
  function danger(horses,opponents,capture){
    let loss=0;
    const own=horses.filter(n=>n>0&&n<FINISH);
    for(const {to,weight} of casts){
      let worst=0;
      for(const opponent of opponents){
        for(const from of opponent){
          const end=to[from];
          if(end===from)continue;
          let hit=0;
          for(const n of own){
            if(n>from&&(capture==='end'?n===end:n<=end))hit+=5+n;
          }
          worst=Math.max(worst,hit);
        }
      }
      loss+=worst*weight;
    }
    return loss;
  }

  function scorePosition(state,p,again,expert,capture){
    if(won(state,p))return 20000;
    const own=state.h[p], opponents=[];
    let leader=-Infinity;
    // Passing hits make an unlaunched horse a useful counterattack. Exact
    // landing hits make convoys safer, so value the throws saved by grouping.
    const exact=expert&&capture==='end';
    const reserve=expert&&!exact?20:0, stack=exact?10:0;
    for(let i=0;i<state.h.length;i++){
      if(i===p)continue;
      opponents.push(state.h[i]);
      leader=Math.max(leader,raceScore(state.h[i],state.groups[i],reserve,stack));
    }
    const race=raceScore(own,state.groups[p],reserve,stack)-(expert?(exact?.5:.4):1)*leader;
    const exposed=exact?danger(own,opponents,capture):0;
    return race+(again?5:0)-(again?.033:.15)*exposed;
  }
  function choose(state,p,cast,difficulty,capture='pass',random=Math.random){
    const moves=legal(state,p,cast,capture);
    if(!moves.length)return null;
    if(difficulty==='easy')return moves[Math.floor(random()*moves.length)];
    let best=moves[0],top=-Infinity;
    for(const m of moves){
      const next=apply(state,p,m);
      if(won(next,p))return m;
      const score=scorePosition(next,p,bonus(cast,m),difficulty==='hard',capture);
      if(score>top){top=score;best=m;}
    }
    return best;
  }
  const api={FINISH,HORSES,MAX_PLAYERS,GATES,hazardAt,draw,odds,roll,initial,nextPlayer,randomPlayer,members,legal,apply,won,bonus,choose};
  if(typeof module==='object')module.exports=api;
  else root.Chupu=api;
})(globalThis);
