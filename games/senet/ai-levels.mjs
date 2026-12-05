import {fresh,moves,play,protectedAt} from './engine.mjs?v=hint12';
import {baseline,protective,scoreBaseline,exposure} from './ai.mjs?v=levels15';

export const difficultyNames=Object.freeze({easy:'入门',normal:'进阶',hard:'高手'});
const throwWeights=[4,6,4,1,1];
const remaining=Array.from({length:32},(_,i)=>i===31?0:(31-i)/2);
const transition=Array.from({length:31},(_,i)=>i&&throwWeights.map((weight,j)=>{
 const s=fresh();s.board.fill(null);s.board[i]=0;s.roll=j+1;
 return [moves(s)[0]?.to??i,weight];
}));
// Expected actions for one unopposed piece, including failed throws. This is
// a feature of a position, not an exact multi-piece endgame solver.
for(let sweep=0;sweep<500;sweep++){
 for(let i=30;i>=1;i--){
  const expected=1+transition[i].reduce((sum,[to,weight])=>sum+remaining[to]*weight/16,0);
  remaining[i]=i===27?Math.min(expected,1+remaining[15]):expected;
 }
}
export const remainingEstimate=n=>remaining[n];

function evaluate(s,p){
 const scores=s.off.map(n=>35*n);
 for(let i=1;i<=30;i++){
  const q=s.board[i];
  if(q===null)continue;
  const progress=i===27?16:i===28?26:i===29?27:i===30?32:i===26?27:i;
  scores[q]+=.5*(progress+35-2.3*remaining[i])+(protectedAt(s.board,i)?1:0);
 }
 return scores[p]-scores[1-p]+(s.turn===p?1:-1);
}
function expert(s){
 const p=s.turn;let picked, top=-Infinity;
 for(const m of moves(s)){
  const next=play(s,m.from);
  if(next.phase==='done')return m;
  const risk=exposure(next,p)*(next.turn===p?.5:1);
  const value=.05*scoreBaseline(s,m)/4+.95*evaluate(next,p)-.35*risk;
  if(value>top){picked=m;top=value;}
 }
 return picked;
}
export function chooseMove(s,difficulty,random=Math.random){
 if(difficulty==='hard')return expert(s);
 // Keep a measurable step between the basic and endgame-aware opponents.
 if(difficulty==='normal'&&random()<.68)return protective(s);
 return baseline(s);
}
