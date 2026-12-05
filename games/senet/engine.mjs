export const names=['锥形方','轴形方'];
export const special={15:['☥','重生之屋'],26:['✦','美好之屋'],27:['≈','水之屋'],28:['Ⅲ','三真理之屋'],29:['Ⅱ','拉-阿图姆之屋'],30:['Ⅰ','末格']};
export function fresh(){return {board:Array.from({length:31},(_,i)=>i>0&&i<15?(i%2?1:0):null),turn:0,off:[0,0],phase:'roll',roll:null,sticks:[],winner:null,round:1,history:[],hint:'锥形方先行。掷棒后，选择亮起的棋子。',last:null};}
export const score=sticks=>sticks.reduce((a,b)=>a+b,0)||5;
const at=(b,i)=>i>0&&i<=30?b[i]:null;
export function protectedAt(b,i){const p=at(b,i);return i!==27&&p!==null&&(at(b,i-1)===p||at(b,i+1)===p);}
export function moves(state){
 const {board:b,turn:p,roll:n}=state;
 if(!n)return [];
 if(at(b,27)===p)return n===4?[{from:27,to:31}]:[];
 const valid=(to,from)=>to>=1&&to<=30&&at(b,to)!==p&&!protectedAt(b,to)&&!(to>26&&from<26);
 const f=[],back=[];
 for(let i=1;i<=30;i++){
  if(at(b,i)!==p)continue;
  if(i===30||(i>=26&&i+n===31)){f.push({from:i,to:31});continue;}
  if(i<=26&&valid(i+n,i))f.push({from:i,to:i+n});
  if(i===28||i===29){if(at(b,27)===null)back.push({from:i,to:27});}
  else if(i<=26&&valid(i-n,i))back.push({from:i,to:i-n});
 }
 return f.length?f:back;
}
export function moveOutcome(s,{from,to}){
 if(to===31)return {kind:'exit'};
 const enemy=at(s.board,to)===1-s.turn;
 if(enemy){
  const splash=from===26&&to>=28&&at(s.board,27)===null;
  return {kind:splash?'strike':'swap',displaced:splash?27:from};
 }
 return {kind:to===27?'water':'empty'};
}
export const keepsTurn=n=>n===1||n===4||n===5;
export const rollName=n=>n===5?'全暗算五':n+'点';
const append=(s,line)=>{s.history=[...s.history,line];};
function pass(s,hint){s.turn=1-s.turn;s.round++;s.phase='roll';s.hint=hint;return s;}
export function toss(s,sticks){
 if(s.phase!=='roll'||sticks.length!==4||sticks.some(x=>x!==0&&x!==1))return s;
 const t={...s,phase:'move',sticks:[...sticks],roll:score(sticks)};
 append(t,names[t.turn]+'掷出 '+t.roll+' 点'+(t.roll===5?'（四棒全暗）':'')+'。');
 if(!moves(t).length){
  const why=t.board[27]===t.turn?'水中需四点':'无合法走法';
  const msg=rollName(t.roll)+'：'+why+'，换手。';
  append(t,msg);return pass(t,msg);
 }
 t.hint=t.board[27]===t.turn?'掷出四点，点水中的棋子离盘。':moves(t).every(m=>m.to<m.from)?'不能前进，选择一枚棋子后退。':'选择亮起的棋子。';
 return t;
}
export function rescue(s){
 if(s.phase!=='roll'||s.board[27]!==s.turn||s.board[15]!==null)return s;
 const t={...s,board:s.board.slice(),last:{from:27,to:15},roll:null,sticks:[]};
 t.board[27]=null;t.board[15]=s.turn;append(t,names[s.turn]+'将水中的棋子移回第 15 格');return pass(t,'救回棋子，不掷棒，换手。');
}
export function play(s,from){
 if(s.phase!=='move')return s;
 const m=moves(s).find(x=>x.from===from);
 if(!m)return s;
 const {to}=m,p=s.turn,t={...s,board:s.board.slice(),off:[...s.off],last:m},b=t.board,target=at(b,to),outcome=moveOutcome(s,m);
 b[from]=null;
 let desc=names[p]+'：第 '+from+' 格';
 if(to===31){t.off[p]++;desc+=' → 离盘';}
 else {
  if(target!==null){b[outcome.displaced]=target;desc+=' → 第 '+to+' 格（'+(outcome.kind==='strike'?'对手被击入水格':'与对手换位')+'）';}
  else desc+=' → 第 '+to+' 格';
  b[to]=p;
 }
 if(t.off[p]===7){append(t,desc);t.winner=p;t.phase='done';t.hint='七枚棋子全部离盘。';return t;}
 const why=to===27?'棋子落水，立即换手。':rollName(s.roll)+(keepsTurn(s.roll)?'：同方再掷。':'：走完换手。');
 append(t,desc+'。'+why);
 if(to===27||!keepsTurn(s.roll))return pass(t,why);
 t.phase='roll';t.hint=why;return t;
}
