import {mountTutorial} from './tutorial.mjs';
import {mountHistory,describeHistoryStep} from './match-history.mjs?v=record20';
import {chooseMove,difficultyNames} from './ai-levels.mjs?v=levels16';
import {rescuePolicy} from './ai.mjs?v=levels16';
import {fresh,names,special,toss,moves,play,rescue,moveOutcome,keepsTurn,rollName} from './engine.mjs?v=hint12';
const $=id=>document.getElementById(id);
const order=[...Array.from({length:10},(_,i)=>i+1),...Array.from({length:10},(_,i)=>20-i),...Array.from({length:10},(_,i)=>21+i)];
let s=fresh(),mode='solo',seat='cone',difficulty='easy',human=0,timer=0,turnLog=[];
const setup=$('setup'),form=$('setup-form'),confirm=$('confirm');
const signs={
 blue:{26:['b26','葬床上的木乃伊','葬床下有三个「善」图符。'],27:['b27','河马','水之险。'],28:['b28','三位神','托特、舒与玛阿特（推测）。'],29:['b29','两位神','拉与阿图姆（推测）。'],30:['b30','荷鲁斯隼','棋盘末格。']},
 wood:{26:['w26','三个「善」图符','大都会藏 01.4.1a 的第 26 格。'],27:['w27','水纹','大都会藏 01.4.1a 的第 27 格。']}
};
const meta={
 blue:{title:'蓝釉塞尼特棋盘',museum:'沃尔特斯艺术博物馆',number:'48.408',href:'https://art.thewalters.org/object/48.408/'},
 wood:{title:'塔伊棋盒',museum:'大都会艺术博物馆',number:'12.182.72a, b',href:'https://www.metmuseum.org/art/collection/search/548482'}
};
const signFrames={
 b26:'3 19 87 68',b27:'3 24 97 57',b28:'8 7 89 78',b29:'17 6 72 80',b30:'13 21 74 65',
 w26:'12 17 78 74',w27:'5 22 88 49'
};
function symbol(id){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
 svg.setAttribute('viewBox',signFrames[id]||'0 0 100 100');svg.setAttribute('preserveAspectRatio','xMidYMid meet');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');use.setAttribute('href','art/senet-signs.svg#'+id);use.setAttribute('width','100');use.setAttribute('height','100');svg.append(use);return svg;
}
const outcomeLabels={
 empty:['空','走空格'],swap:['换','与对手换位'],strike:['击','击对手入水'],exit:['出','离盘'],water:['水','自己落水']
};
const cells=new Map();
for(const i of order){
 const b=document.createElement('button');b.type='button';b.className='cell';
 if(i===27)b.dataset.water='';if(i>=28||i===15)b.dataset.ritual='';if(i===26)b.dataset.gate='';
 const n=document.createElement('span');n.className='idx';n.textContent=i;n.setAttribute('aria-hidden','true');b.append(n);
 const glyph=document.createElement('span');glyph.className='sigil';glyph.textContent=({15:'重生',26:'出·五',27:'出·四',28:'出·三',29:'出·二',30:'出'})[i]||'';glyph.setAttribute('aria-hidden','true');b.append(glyph);
 if(i===26||i===27){const stop=document.createElement('span');stop.className='sigil gate-stop';stop.textContent=i===26?'必停':'水';stop.setAttribute('aria-hidden','true');b.append(stop);}
 const art=document.createElement('span');art.className='board-sign';art.setAttribute('aria-hidden','true');b.append(art);
 const piece=document.createElement('span');piece.setAttribute('aria-hidden','true');b.append(piece);
 const marker=document.createElement('span');marker.className='move-tag';marker.setAttribute('aria-hidden','true');marker.hidden=true;b.append(marker);
 b.addEventListener('click',()=>{if(!ai())advance(play(s,i));});
 $('board').append(b);cells.set(i,{b,piece,art,marker});
}
function setStyle(style){
 if(!Object.hasOwn(meta,style))style='blue';
 const board=document.querySelector('.board-panel');
 board.dataset.boardStyle=style;
 board.closest('.shell').dataset.pieceTheme=style;
 $('board-title').textContent=meta[style].title;
 const source=$('board-source');source.href=meta[style].href;source.textContent=meta[style].title+' · '+meta[style].museum+'（'+meta[style].number+'）';
 for(const choice of document.querySelectorAll('[data-style-choice]'))choice.setAttribute('aria-pressed',String(choice.dataset.styleChoice===style));
 for(const [i,{b,art}] of cells){
  const sign=signs[style][i];
  art.replaceChildren(...(sign?[symbol(sign[0])]:[]));
  b.toggleAttribute('data-inscribed',!!sign);
  b.dataset.artTitle=[sign?.[1],special[i]?.[1]].filter(Boolean).join(' · ');
 }
 $('glyph-list').replaceChildren(...Object.entries(signs[style]).map(([index,[glyph,title,caption]])=>{
  const li=document.createElement('li'),label=document.createElement('span');
  const b=document.createElement('strong');b.textContent=index+' · '+title;
  const t=document.createElement('small');t.textContent=caption;label.append(b,t);li.append(symbol(glyph),label);return li;
 }));
 $('blue-reference').hidden=style!=='blue';$('wood-reference').hidden=style!=='wood';
 try{localStorage.setItem('senet-board-style',style);}catch{}
}
for(const choice of document.querySelectorAll('[data-style-choice]'))choice.onclick=()=>{setStyle(choice.dataset.styleChoice);draw();};
let initialStyle='blue';try{initialStyle=localStorage.getItem('senet-board-style')||'blue';}catch{}
setStyle(initialStyle);
const ai=()=>mode==='solo'&&s.turn!==human&&s.phase!=='done';
const cast=()=>Array.from({length:4},()=>Number(Math.random()<.5));
const history=mountHistory({
 getTurns:()=>turnLog,
 getViewer:()=>mode==='solo'?human:null,
 getSummary:()=>[$('mode-summary').textContent,s.phase==='done'?names[s.winner]+'获胜':'对局进行中'],
 onOpen:()=>clearTimeout(timer),
 onClose:draw,
});
function advance(t){
 if(t===s)return;
 const lines=t.history.slice(s.history.length);
 if(lines.length){
  let turn=turnLog.at(-1);
  if(turn?.round!==s.round){
   turn={round:s.round, side:s.turn, rows:[]};turnLog.push(turn);
  }
  turn.rows.push(...describeHistoryStep(s,t,lines.length));
 }
 s=t;draw();
}
function draw(){
 const root=document.documentElement;
 if(s.phase!=='done'&&s.history.length){if(!root.hasAttribute('data-site-unsaved'))root.setAttribute('data-site-unsaved','刷新会结束当前对局。');}
 else root.removeAttribute('data-site-unsaved');
 clearTimeout(timer);
 const legal=new Map(s.phase==='move'?moves(s).map(m=>[m.from,m.to]):[]);
 const outcomes=new Map([...legal].map(([from,to])=>[from,moveOutcome(s,{from,to})]));
 let hint=s.hint,rule='';
 if(legal.size){
  const active=!ai(),options=[...legal];
  const retreat=options.every(([from,to])=>to<from);
  const waterOption=options.some(([,to])=>to===27);
  if(active){
   if(s.board[27]===s.turn)hint='水中掷四，可离盘。';
   else if(waterOption)hint=retreat?'只能后退；落水即换手。':'点亮边行棋；落水即换手。';
   else hint=retreat?'无法前进，只能后退。':'点亮边行棋（'+legal.size+' 枚可选）。';
  }else hint='电脑正在选棋。';
  rule=rollName(s.roll)+(keepsTurn(s.roll)?'：走完可再掷。':'：走完换手。');
  if(waterOption&&keepsTurn(s.roll))rule=rollName(s.roll)+'：未落水可再掷。';
 }
 for(const [i,{b,piece,marker}] of cells){
  const p=s.board[i],available=legal.has(i)&&!ai(),outcome=available?outcomes.get(i):null;
  piece.className=p===null?'':'piece '+(p?'ivory':'ink');piece.hidden=p===null;b.toggleAttribute('data-occupied',p!==null);
  b.toggleAttribute('data-legal',available);b.toggleAttribute('data-last',s.last?.to===i);
  const dest=legal.get(i),markerKind=dest===27?'water':outcome?.kind;
  if(outcome)b.dataset.outcome=markerKind;else delete b.dataset.outcome;
  marker.hidden=!outcome;
  marker.textContent=outcome?outcomeLabels[markerKind][0]:'';
  b.disabled=!available;
  const plan=outcome?(dest===31?'可离盘':'到第 '+dest+' 格，'+outcomeLabels[outcome.kind][1]
   +(outcome.kind==='swap'?'，对手到第 '+i+' 格'+(dest===27?'，自己落水':''):'')):'';
  b.setAttribute('aria-label','第 '+i+' 格'+(special[i]?'，'+special[i][1]:'')+(i===26?'，必停，掷五可离盘':i===27?'，水中掷四可离盘':'')+(p!==null?'，'+names[p]:'')+(plan?'，'+plan:''));
  const base=b.dataset.artTitle||'';
  if(plan||base)b.title=[plan,base].filter(Boolean).join(' · ');else b.removeAttribute('title');
 }
 for(let p=0;p<2;p++){
  $('p'+p).classList.toggle('active',s.turn===p);
  $('n'+p).textContent='离盘 '+s.off[p]+' / 7';
  $('role'+p).textContent=mode==='local'?'':p===human?'你':'电脑';
 }
 $('mode-summary').textContent=mode==='solo'?'人机对战 · '+difficultyNames[difficulty]:'双人同屏';
 $('turn').textContent=s.phase==='done'?names[s.winner]+'获胜':('第 '+s.round+' 回合 · '+names[s.turn]+(ai()?'（电脑）':''));
 $('hint-main').textContent=hint;
 $('hint-rule').textContent=rule;
 $('roll').disabled=s.phase!=='roll'||ai();
 const canRescue=s.phase==='roll'&&s.board[27]===s.turn&&s.board[15]===null&&!ai();
 $('rescue').disabled=!canRescue;
 $('rescue').setAttribute('aria-hidden',String(!canRescue));
 $('steps').textContent=s.roll===null?'尚未掷棒':'掷出 '+s.roll+' 点';
 if($('sticks').dataset.current!==s.sticks.join(',')){
  $('sticks').dataset.current=s.sticks.join(',');
  $('sticks').replaceChildren(...Array.from({length:4},(_,i)=>{const e=document.createElement('span');e.className='stick '+(s.sticks[i]===undefined?'':(s.sticks[i]?'light cast':'dark cast'));return e;}));
 }
 if(ai()&&!confirm.open&&!setup.open&&!history.isOpen()&&!$('tutorial').open)timer=setTimeout(computer,s.phase==='roll'?550:450);
}
function computer(){
 if(!ai()||setup.open||confirm.open||history.isOpen()||$('tutorial').open)return;
 if(s.phase==='roll'){
  if(rescuePolicy(s))advance(rescue(s));else advance(toss(s,cast()));
 } else {
  const m=chooseMove(s,difficulty);
  if(m)advance(play(s,m.from));
 }
}
$('labels').onchange=()=>{
 const enabled=$('labels').checked;
 $('board').classList.toggle('teaching',enabled);

};
$('roll').onclick=()=>{if(!ai())advance(toss(s,cast()));};
$('rescue').onclick=()=>{if(!ai())advance(rescue(s));};
function reset(){
 human=seat==='random'?Number(Math.random()<.5):Number(seat==='spool');
 turnLog=[];s=fresh();draw();
}
function confirmReset(){clearTimeout(timer);confirm.returnValue='';confirm.showModal();}
$('restart').onclick=()=>{s.history.length?confirmReset():reset();};
confirm.addEventListener('close',()=>{if(confirm.returnValue==='yes')reset();else draw();});

function updateSetup(){
 const local=form.elements.mode.value==='local';
 for(const id of ['side-options','difficulty-options']){
  $(id).hidden=local;
  $(id).disabled=local;
 }
}
$('setup-open').onclick=()=>{
 clearTimeout(timer);
 form.elements.mode.value=mode;
 form.elements.side.value=seat;
 form.elements.difficulty.value=difficulty;
 updateSetup();
 $('setup-note').textContent=s.history.length?'开始对局后，本局进度和记录将清空。':'锥形方按规则先掷。';
 setup.returnValue='';
 setup.showModal();
};
form.addEventListener('change',updateSetup);
$('setup-cancel').onclick=()=>setup.close('cancel');
form.addEventListener('submit',event=>{event.preventDefault();setup.close('start');});
setup.addEventListener('close',()=>{
 if(setup.returnValue==='start'){
  mode=form.elements.mode.value;
  if(mode==='solo'){seat=form.elements.side.value;difficulty=form.elements.difficulty.value;}
  reset();
 }else draw();
});
mountTutorial({
 getStyle:()=>document.querySelector('.board-panel').dataset.boardStyle,
 getBox:()=>document.querySelector('.board-panel .box-model'),
 onOpen:()=>clearTimeout(timer),onClose:draw
});
draw();
