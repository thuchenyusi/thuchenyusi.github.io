'use strict';
const C=globalThis.Chupu;
const $=id=>document.getElementById(id);
const ui=Object.fromEntries(['mode','level','level-field','reset','scores','board','positions','start-red','start-green','stable-red','stable-green','cast-king-list','cast-common-list','cast-mixed','turn-title','status','dice','result','roll','moves','log'].map(id=>[id,$(id)]));
const side=['朱方','青方'];
let h, player, cast, last, phase, message, history, timer, gallop;
const calm=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const accents={
  '卢':{key:'lu',pace:730},
  '雉':{key:'zhi',pace:660},
  '犊':{key:'du',pace:570},
  '白':{key:'bai',pace:520},
};
const castLabel=x=>x==='𢳚'?'捣':x;
const cells=[];
const columns=12, rows=10;
const svgNS='http://www.w3.org/2000/svg';
function stitchTrail(){
  const svg=document.createElementNS(svgNS,'svg');
  svg.setAttribute('viewBox','0 0 1200 1000');
  svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class','stitch-trail');
  let d='M 50 50';
  for(let row=0;row<rows;row++){
    const y=50+100*row;
    const right=row%2===0;
    const x=right?1150:50;
    const out=right?1202:-2;
    d+=' H '+x;
    if(row<rows-1) d+=' C '+out+' '+y+' '+out+' '+(y+100)+' '+x+' '+(y+100);
  }
  for(const kind of ['thread-bed','thread-stitch']){
    const thread=document.createElementNS(svgNS,'path');
    thread.setAttribute('class',kind);
    thread.setAttribute('d',d);
    svg.append(thread);
  }
  return svg;
}
const gateArch='<svg viewBox="0 0 42 23" aria-hidden="true"><path d="M10 13v8m22-8v8M6 22h30M13 16h16" class="gate-post"/><path d="M2 13C8 11 9 7 12 4c6 2 12 2 18 0 3 3 4 7 10 9-11 4-27 4-38 0Z" class="gate-roof"/><path d="M14 8h14m-17 3h20" class="gate-ridge"/></svg>';
ui.board.append(stitchTrail());
for(let row=0;row<rows;row++) for(let col=0;col<columns;col++){
  const n=row*columns+(row%2?columns-col:col+1);
  const el=document.createElement('div'), label=document.createElement('span'), pieces=document.createElement('div');
  const gate=C.GATES.includes(n),pit=n===C.PIT,finish=n===C.FINISH;
  el.className='cell'+(gate?' gate':pit?' pit':finish?' finish':n===1?' entry':'');
  el.dataset.step=n;
  const marker=document.createElement('span');
  marker.className='waypoint';
  label.className='waypoint-number';
  label.textContent=n;
  marker.append(label);
  if(gate){
    const arch=document.createElement('span');
    arch.className='gate-arch';
    arch.innerHTML=gateArch;
    marker.append(arch);
  }
  el.title=gate?'第 '+n+' 格 · 关':pit?'第 '+n+' 格 · 坑':finish?'第 '+n+' 格 · 终点':'第 '+n+' 格';
  pieces.className='pieces';
  el.append(marker,pieces);ui.board.append(el);cells[n]={el,pieces};
}
function name(p){return side[p]+(p===1&&ui.mode.value==='ai'?'（电脑）':'');}
function position(n){return n===0?'起点':n===C.FINISH?'终点':String(n);}
function log(t){history.unshift(t);history=history.slice(0,30);}
function isComputer(){return player===1&&ui.mode.value==='ai';}
function schedule(fn,ms){
  clearTimeout(timer);timer=setTimeout(fn,ms);
}
// Original round-bodied ceramic horse, inspired by Tang sancai glazing and saddles.
const horseSilhouette='<svg viewBox="0 0 48 44" aria-hidden="true" focusable="false"><ellipse class="hoof-base" cx="24" cy="40" rx="21" ry="3"/><path class="mane" d="M13 22C7 22 5 25 3 32c6 0 9-3 10-6m14-14c-1-4 2-8 7-9l1 4c-5 2-4 6-4 9z"/><path class="horse-body" d="M8 28c0-6 4-10 11-10 4 0 7 1 10 3l1-4c-1-4 0-7 3-10l-1-5 4 2 2-3 2 5c4 1 6 5 6 9 0 3-3 5-7 4l-2 7c-1 4-3 6-5 7l-1 6h-5l-1-5H15l-1 5H9L8 28Z"/><path class="ceramic-saddle" d="M11 22c4-4 12-4 17-1l1 7c-1 2-3 3-5 1-2 3-5 3-7 0-4 2-6-1-7-3Z"/><path class="glaze-light" d="M13 23c5-2 9-2 13-1m9-14c2 0 4 1 5 2M16 32h6"/><path class="bridle" d="m40 9-4 7m-2-2 9 3m-24 5-1 8"/><circle class="horse-eye" cx="39.2" cy="10.9" r="1.42"/><path class="glaze-drip" d="M12 35c1 1 1 3 2 3H10v-3m16 1c2 1 3 2 5 2h-4Z"/></svg>';
function horsePiece(p,i){
  const piece=document.createElement('span');
  piece.className='horse-piece '+(p?'green':'red');
  piece.setAttribute('aria-hidden','true');
  piece.dataset.horse=p+'-'+i;
  piece.innerHTML=horseSilhouette;
  const seal=document.createElement('small');
  seal.className='horse-seal';
  seal.textContent=i+1;
  piece.append(seal);
  return piece;
}
function renderStables(){
  h.forEach((horses,p)=>{
    const stable=p?ui['stable-green']:ui['stable-red'];
    const row=p?ui['start-green']:ui['start-red'];
    stable.classList.toggle('current-stable',p===player);
    row.replaceChildren(...horses.map((n,i)=>{
      const slot=document.createElement('div');
      slot.className='stable-slot'+(n===0?'':' vacant');
      const label=side[p]+(i+1)+'号马：'+position(n);
      slot.title=label;
      if(n===0){
        slot.append(horsePiece(p,i));
        slot.setAttribute('role','img');
        slot.setAttribute('aria-label',label);
      } else {
        slot.setAttribute('aria-hidden','true');
      }
      return slot;
    }));
  });
}
function render(){
  ui['level-field'].hidden=ui.mode.value!=='ai';
  ui['turn-title'].textContent=phase==='won'?name(player)+'获胜':name(player)+'行棋';
  ui.status.textContent=message;
  ui.roll.disabled=phase!=='roll'||isComputer();
  const active=phase==='move'?C.legal(h,player,cast):[];
  const targets=new Set(active.map(m=>m.raw));
  for(let n=1;n<=C.FINISH;n++){
    cells[n].el.classList.toggle('target',targets.has(n));
    cells[n].el.classList.remove('occupied','landed','landed-hit','landed-pit');
    cells[n].pieces.replaceChildren();
  }
  renderStables();
  h.forEach((horses,p)=>horses.forEach((n,i)=>{
    if(n===0||n===C.FINISH)return;
    cells[n].el.classList.add('occupied');
    const piece=horsePiece(p,i);
    piece.title=side[p]+(i+1)+'号马';
    cells[n].pieces.append(piece);
  }));
  const payout=h.map((horses,p)=>side[p]+' '+horses.filter(n=>n===C.FINISH).length+'/3').join(' · ');
  ui.scores.textContent=payout;
  const positions=h.map((horses,p)=>side[p]+'：'+horses.map((n,i)=>(i+1)+'号 '+position(n)).join('、')).join('　');
  ui.positions.textContent=positions;
  ui.board.setAttribute('aria-label','绣毡棋路，一百二十个蛇形落点。'+positions);
  const rolling=phase==='rolling';
  ui.dice.classList.toggle('rolling',rolling);
  ui.dice.replaceChildren(...woodFaces(rolling?null:last).map(makeWood));
  markCurrentCast();
  ui.result.dataset.cast=rolling?'rolling':(accents[last?.name]?.key||'plain');
  ui.result.classList.toggle('cast-reveal',phase==='reveal');
  ui.result.textContent=rolling?'五木翻滚中…':last?castLabel(last.name)+' · '+last.steps+' 步'+(last.king?' · 王采':''):'尚未投木';
  ui.moves.replaceChildren();
  if(!isComputer()) for(const m of active){
    const b=document.createElement('button');
    b.type='button';
    const label=document.createElement('span');
    label.textContent=(m.i+1)+'号马：'+position(m.from)+' 走到 '+position(m.to)+(m.pit?'（落坑）':m.captured.length?'（击马 ×'+m.captured.length+'）':'');
    b.append(horsePiece(player,m.i),label);
    b.addEventListener('click',()=>move(m,true));
    ui.moves.append(b);
  }
  ui.log.replaceChildren(...history.map(line=>{
    const el=document.createElement('li');el.textContent=line;return el;
  }));
}
function clearGallop(){
  if(!gallop)return;
  gallop.animation.cancel();
  gallop.ghost.remove();
  gallop.source?.classList.remove('horse-in-transit');
  gallop=null;
}
function start(){
  clearTimeout(timer);
  clearGallop();
  h=[[0,0,0],[0,0,0]];player=0;cast=null;last=null;phase='roll';history=[];
  message='朱方先投。';render();
}
function next(again, note, focus=false){
  cast=null;
  if(!again)player=1-player;
  phase='roll';
  message=note+'。'+name(player)+(again?'再投。':'投木。');
  render();
  if(isComputer())schedule(toss,calm()?240:520);
  else if(focus)ui.roll.focus({preventScroll:true});
}
function toss(){
  if(phase!=='roll')return;
  // Sample once. The animation never draws or changes the actual cast.
  const pending=C.roll();
  phase='rolling';last=null;
  message=name(player)+'投出了五枚木子。';
  render();
  if(calm())reveal(pending);
  else schedule(()=>reveal(pending),660);
}
function reveal(pending){
  if(phase!=='rolling')return;
  cast=pending;last=cast;
  const who=name(player);
  const call=who+'掷出'+castLabel(cast.name)+'（'+cast.steps+'步）';
  log(call);
  const active=C.legal(h,player,cast);
  phase='reveal';
  message=call+(cast.king?'，王采。':'。');
  render();
  function ready(){
    if(!active.length){
      next(cast.king,call+'，'+(cast.steps?'无马可走':'杂采不走'),!isComputer());
      return;
    }
    phase='move';message=call+'。'+(isComputer()?'正在择马。':'请选择一匹马。');
    render();
    if(isComputer())schedule(()=>move(C.choose(h,player,cast,ui.level.value)),calm()?260:470);
    else ui.moves.firstElementChild?.focus({preventScroll:true});
  }
  const pause=calm()?(active.length?0:240):Math.max(accents[cast.name]?.pace||260,active.length?0:420);
  if(pause)schedule(ready,pause);
  else ready();
}
function walk(m){
  if(calm()||typeof ui.board.animate!=='function')return 0;
  const from=m.from?cells[m.from].pieces:ui[player?'start-green':'start-red'];
  const source=from.querySelector('[data-horse="'+player+'-'+m.i+'"]');
  if(!source)return 0;
  const boardBox=ui.board.getBoundingClientRect();
  const loc=node=>{
    const box=node.getBoundingClientRect();
    return [box.left+box.width/2-boardBox.left,box.top+box.height/2-boardBox.top];
  };
  const path=[loc(source)];
  for(let i=m.from+1;i<=m.raw;i++)path.push(loc(cells[i].el.querySelector('.waypoint')));
  if(m.pit)for(let i=m.raw-1;i>=m.to;i--)path.push(loc(cells[i].el.querySelector('.waypoint')));
  const frame=([x,y])=>({transform:'translate('+x+'px,'+y+'px)'});
  const keyframes=[frame(path[0])];
  for(let i=1;i<path.length;i++){
    const [x,y]=path[i], [px,py]=path[i-1];
    const turn=(i>1||m.from>0)&&Math.abs(x-px)<1&&Math.abs(y-py)>2;
    const elbow=turn?(x<boardBox.width/2?-1:1)*boardBox.width/columns*.37:0;
    keyframes.push(frame([(x+px)/2+elbow,(y+py)/2-(i===path.length-1&&m.pit?10:4)]),frame([x,y]));
  }
  const ghost=horsePiece(player,m.i);
  ghost.classList.add('horse-running');
  ui.board.append(ghost);
  source.classList.add('horse-in-transit');
  const duration=Math.min(1020,340+44*(path.length-1));
  const animation=ghost.animate(keyframes,{duration,easing:'linear',fill:'forwards'});
  gallop={ghost,animation,source};
  return duration;
}
function move(m,focus=false){
  if(phase!=='move'||!m)return;
  const who=name(player);
  phase='walking';message=who+'的'+(m.i+1)+'号马'+(m.pit?'走向坑格。':'走向'+position(m.to)+'。');
  log(who+'选择'+(m.i+1)+'号马');
  render();
  const duration=walk(m);
  function settle(){
    clearGallop();
    h=C.apply(h,player,m);
    const note=who+(m.i+1)+'号马到'+position(m.to)+(m.pit?'（落坑退回）':m.captured.length?'，击马 '+m.captured.length+' 匹':'');
    log(note);
    if(C.won(h,player)){
      phase='won';message=who+'将三匹马全部送入终点。';render();
      if(focus)ui.reset.focus({preventScroll:true});
    }else next(cast.king||m.captured.length>0,note,focus);
    cells[m.to].el.classList.add(m.pit?'landed-pit':m.captured.length?'landed-hit':'landed');
  }
  if(duration)schedule(settle,duration);
  else settle();
}
ui.roll.addEventListener('click',()=>{if(!isComputer())toss();});
function resetIfConfirmed(){
  if((history.length||phase!=='roll') && phase!=='won' && !window.confirm('结束当前对局并重新开局？'))return;
  start();
}
ui.reset.addEventListener('click',resetIfConfirmed);
let previousMode=ui.mode.value;
ui.mode.addEventListener('change',()=>{
  if((history.length||phase!=='roll') && phase!=='won' && !window.confirm('切换模式会结束当前对局，继续吗？')){
    ui.mode.value=previousMode;return;
  }
  previousMode=ui.mode.value;start();
});
const guideRows=new Map();
function woodFaces(value){
  const mixed=value?.faces.some(face=>face!==value.faces[0]);
  return Array.from({length:5},(_,i)=>{
    if(!value)return '·';
    const black=value.faces[i];
    if(i<2&&(mixed||value.marked))return black?'雉':'犊';
    return black?'玄':'白';
  });
}
function makeWood(label){
  const wood=document.createElement('span');
  wood.className='die'+(label==='玄'||label==='雉'?' black':'');
  wood.textContent=label;
  return wood;
}
function buildCastGuide(){
  const examples=[...C.odds.values()].map(({r})=>r)
    .filter(r=>r.steps)
    .sort((a,b)=>b.steps-a.steps);
  for(const sample of examples){
    const row=document.createElement('li');
    row.className='cast-card';
    const title=document.createElement('strong');
    title.textContent=castLabel(sample.name);
    if(sample.name==='𢳚')title.title='《五木经》传本作𢳚';
    const count=document.createElement('span');
    count.className='cast-count';
    count.textContent=sample.steps+' 步';
    const top=document.createElement('div');
    top.className='cast-head';
    top.append(title,count);
    const wood=document.createElement('div');
    wood.className='cast-woods';
    const faces=woodFaces(sample);
    wood.setAttribute('role','img');
    wood.setAttribute('aria-label','示例木面：'+faces.join('、'));
    wood.replaceChildren(...faces.map(makeWood));
    row.append(top,wood);
    ui[sample.king?'cast-king-list':'cast-common-list'].append(row);
    guideRows.set(sample.name,row);
  }
  guideRows.set('杂采',ui['cast-mixed']);
}
function markCurrentCast(){
  for(const [name,row] of guideRows){
    if(last?.name===name)row.setAttribute('aria-current','true');
    else row.removeAttribute('aria-current');
  }
}
buildCastGuide();
start();
