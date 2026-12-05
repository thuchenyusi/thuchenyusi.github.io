import {moves,play,protectedAt,moveOutcome} from './engine.mjs?v=hint12';

// Exact four-stick distribution used in this implementation.
const outcomes=[[1,4],[2,6],[3,4],[4,1],[5,1]];
export function scoreBaseline(s,m){
 return m.to===31?150:m.to===27?-70:(m.to-m.from)*4+(s.board[m.to]===1-s.turn?10:0)+(m.to===26?15:0)+m.to/15;
}
export function baseline(s){
 return moves(s).sort((a,b)=>scoreBaseline(s,b)-scoreBaseline(s,a))[0];
}
export function rescuePolicy(s){
 return s.board[27]===s.turn&&s.board[15]===null&&s.off[s.turn]<6;
}
function sheltered(board,p){
 let result=0;
 for(let i=1;i<=30;i++)
  if(board[i]===p&&protectedAt(board,i))result++;
 return result;
}
export function exposure(s,defender){
 const enemy=1-defender, b=s.board;
 // Skip the exact move generation if no capturable target is within reach.
 let potential=false;
 for(let i=1;i<=30&&!potential;i++){
  if(i===27||b[i]!==defender||protectedAt(b,i))continue;
  for(let j=Math.max(1,i-5);j<=Math.min(30,i+5);j++)
   if(b[j]===enemy){potential=true;break;}
 }
 if(!potential)return 0;
 let expected=0;
 for(const [roll,weight] of outcomes){
  let worst=0;
  const reply={...s,turn:enemy,roll,phase:'move'};
  for(const m of moves(reply)){
   if(m.to===27||b[m.to]!==defender)continue;
   const kind=moveOutcome(reply,m).kind;
   // Swapping sets a piece back (unless the enemy is retreating). A strike
   // adds a separate water penalty even when the geometric setback is small.
   const damage=kind==='strike'?13:Math.max(0,m.to-m.from)*2;
   worst=Math.max(worst,damage);
  }
  expected+=worst*weight/16;
 }
 return expected;
}
export function protective(s,{pairs=1,risk=0.6,continuation=0.5,opponentPairs=0}={}){
 const player=s.turn;
 let best, high=-Infinity;
 for(const m of moves(s)){
  let quality=scoreBaseline(s,m);
  const next=play(s,m.from);
  if(next.phase==='done')return m;
  if(pairs)quality+=pairs*sheltered(next.board,player);
  if(opponentPairs)quality-=opponentPairs*sheltered(next.board,1-player);
  if(risk)quality-=risk*(next.turn===player?continuation:1)*exposure(next,player);
  if(quality>high){best=m;high=quality;}
 }
 return best;
}
