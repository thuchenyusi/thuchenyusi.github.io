'use strict';
const C=globalThis.Chupu;
const $=id=>document.getElementById(id);
const S=globalThis.ChupuSetup;
const R=globalThis.ChupuRecord;
const H=globalThis.ChupuHistory;
const {horseTags,hanNumber,crewLabel}=R;
const ui=Object.fromEntries(['setup-panel','seat-settings','seat-feedback','setup-random','setup-start','mobile-restart','player-count','capture','board','stables','match-recent','cast-king-list','cast-common-list','turn-title','status','dice','result','roll','moves','log','ending','ending-title','ending-seal','ending-horses','ending-sparks','ending-view','ending-restart','game-page','ending-preview','preview-color','preview-player','preview-computer'].map(id=>[id,$(id)]));
const seats=S.defaults();
const stables=[];
let seatOrder=[], draggedSetupSeat=null;
let state, player, cast, last, phase, message, history, timer, gallop, selected;
let turnIndex=0, deferredForHistory=null;
let hoveredMove=null, focusedMove=null, shownTarget=null;
let endingExample=null;
const calm=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const accents={
  '盧':{key:'lu',pace:730},
  '雉':{key:'zhi',pace:660},
  '犢':{key:'du',pace:570},
  '白':{key:'bai',pace:520},
};
function castName(name,tag='span'){
  const el=document.createElement(tag);
  el.className='cast-name';el.lang='zh-Hant';el.textContent=name;
  return el;
}
// The surrounding interface stays in simplified Chinese and in the system font.
const castPhrase=/(掷出|投得)([盧雉開塞犢白塔禿撅𢳚])(?=[（，])/u;
function paintCastPhrase(el,text,{badge=false}={}){
  const match=castPhrase.exec(text);
  if(!match){el.textContent=text;return;}
  const name=match[2], label=castName(name);
  if(badge){
    const royal=accents[name];
    label.classList.add('cast-badge');
    label.dataset.cast=royal?.key||'common';
    label.title=royal?'王采':'甿采';
  }
  el.replaceChildren(text.slice(0,match.index)+match[1],label,text.slice(match.index+match[0].length));
}
const cells=[];
const T=globalThis.ChupuTrack;
const svgNS='http://www.w3.org/2000/svg';
const {width:trackWidth,height:trackHeight}=T;
function positionMarker(el,x,y){
  el.style.left=(100*x/trackWidth)+'%';
  el.style.top=(100*y/trackHeight)+'%';
}
function layStones(){
  const layer=document.createElement('div');
  layer.className='stone-layer';layer.setAttribute('aria-hidden','true');
  for(let n=1;n<=C.FINISH;n++){
    const mark=document.createElement('span'), index=document.createElement('span');
    const {mark:[x,y]}=T.steps[n-1];
    mark.dataset.stone=n;
    mark.className='stone-mark';
    mark.title='第 '+n+' 矢';
    index.className='stone-index';index.textContent=n;
    positionMarker(mark,x,y);
    mark.append(index);layer.append(mark);
  }
  const start=document.createElement('span');
  start.className='waypoint board-start';start.dataset.landing='0';
  start.title='起点 · 第一矢前';
  start.innerHTML='<span class="hazard-name">起</span>';
  positionMarker(start,...T.landing(0));
  layer.append(start);
  return layer;
}

function stitchTrail(){
  const svg=document.createElementNS(svgNS,'svg');
  svg.setAttribute('viewBox','0 0 '+trackWidth+' '+trackHeight);
  svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class','stitch-trail');
  const draw=(kind,d)=>{
    const thread=document.createElementNS(svgNS,'path');
    thread.setAttribute('class',kind);
    thread.setAttribute('d',d);
    svg.append(thread);
  };
  const gates=Array.from({length:C.FINISH},(_,i)=>i+1).filter(n=>C.hazardAt(n)==='关');
  gates.forEach(n=>draw('thread-gate-band',T.gatePath(n)));
  draw('thread-bed',T.path);
  gates.forEach(n=>draw('thread-gate',T.gatePath(n)));
  draw('thread-stitch',T.path);
  return svg;
}
ui.board.append(stitchTrail(),layStones());
for(let n=1;n<=C.FINISH;n++){
  const el=document.createElement('div'), pieces=document.createElement('div');
  const hazard=C.hazardAt(n),finish=n===C.FINISH;
  el.className='cell'+(hazard?' hazard '+({'坑':'pit','堑':'trench','关':'gate'}[hazard]):finish?' finish':'');
  el.dataset.step=n;
  positionMarker(el,...T.landing(n));
  if(hazard)el.dataset.landmark=hazard;
  const marker=document.createElement('span');
  marker.className='waypoint';
  marker.dataset.landing=n;
  if(hazard||finish){
    const sign=document.createElement('span');
    sign.className='hazard-name';
    sign.textContent=finish?'终':hazard;
    marker.append(sign);
  }
  el.title=finish?'终点 · 第 120 矢后':(hazard?hazard+' · ':'')+'第 '+n+' 矢与第 '+(n+1)+' 矢之间';
  pieces.className='pieces';
  el.append(marker,pieces);ui.board.append(el);cells[n]={el,pieces};
}
const colorName=p=>S.palette[seats[p].color];
const sideName=p=>colorName(p)+'方';
const winnerTitle=p=>R.winner(colorName(p),seats[p].role);
function name(p){return sideName(p)+(seats[p].role==='computer'?'（电脑）':'');}
function position(n){return n===0?'起点':n===C.FINISH?'终点':hanNumber(n)+'矢后';}
function hazardNote(m){return m.hazard?'停在'+m.hazard+(m.stopped?'，余步不走':'')+'；下次须王采':'';}
const legal=()=>C.legal(state,player,cast,ui.capture.value);
function captureNote(m){
  if(!m.captured.length)return '';
  const hits=new Map();
  for(const {p} of m.captured)hits.set(p,(hits.get(p)||0)+1);
  return '击落'+[...hits].map(([p,n])=>sideName(p)+' '+n+' 匹').join('、');
}
function log(p,action,castName=null){
  const actor=R.actor(colorName(p),seats[p].role);
  history.push({actor,action,castName,color:seats[p].color,turn:turnIndex,round:1+Math.floor(turnIndex/state.h.length)});
}
function isComputer(){return player!==null&&seats[player].role==='computer';}
function schedule(fn,ms){
  clearTimeout(timer);
  timer=setTimeout(()=>{
    if($('match-history').open)deferredForHistory=fn;
    else fn();
  },ms);
}
// Original round-bodied ceramic horse, inspired by Tang sancai glazing and saddles.
const horseSilhouette='<svg viewBox="0 0 48 44" aria-hidden="true" focusable="false"><ellipse class="hoof-base" cx="24" cy="40" rx="21" ry="3"/><path class="mane" d="M13 22C7 22 5 25 3 32c6 0 9-3 10-6m14-14c-1-4 2-8 7-9l1 4c-5 2-4 6-4 9z"/><path class="horse-body" d="M8 28c0-6 4-10 11-10 4 0 7 1 10 3l1-4c-1-4 0-7 3-10l-1-5 4 2 2-3 2 5c4 1 6 5 6 9 0 3-3 5-7 4l-2 7c-1 4-3 6-5 7l-1 6h-5l-1-5H15l-1 5H9L8 28Z"/><path class="ceramic-saddle" d="M11 22c4-4 12-4 17-1l1 7c-1 2-3 3-5 1-2 3-5 3-7 0-4 2-6-1-7-3Z"/><path class="glaze-light" d="M13 23c5-2 9-2 13-1m9-14c2 0 4 1 5 2M16 32h6"/><path class="bridle" d="m40 9-4 7m-2-2 9 3m-24 5-1 8"/><circle class="horse-eye" cx="39.2" cy="10.9" r="1.42"/><path class="glaze-drip" d="M12 35c1 1 1 3 2 3H10v-3m16 1c2 1 3 2 5 2h-4Z"/></svg>';
function horsePiece(p,i=null,count=1){
  const piece=document.createElement('span');
  piece.className='horse-piece '+seats[p].color;
  piece.setAttribute('aria-hidden','true');
  piece.innerHTML=horseSilhouette;
  if(i===null)return piece;
  piece.dataset.horse=p+'-'+i;
  const seal=document.createElement('small');
  seal.className='horse-seal';
  seal.textContent=count>1?'×'+hanNumber(count):horseTags[i];
  piece.append(seal);
  return piece;
}
function buildStables(count){
  stables.length=0;
  for(let p=0;p<count;p++){
    const stable=document.createElement('div'), key=document.createElement('span'), row=document.createElement('div');
    stable.className='stable stable-'+seats[p].color;
    stable.setAttribute('role','group');stable.setAttribute('aria-label',name(p));
    key.className='stable-key team-'+seats[p].color;key.textContent=S.palette[seats[p].color];
    key.setAttribute('aria-hidden','true');
    row.className='stable-slots';row.dataset.seat=p;
    stable.append(key,row);stables.push({stable,row});
  }
  ui.stables.replaceChildren(...seatOrder.map(p=>stables[p].stable));
}
function renderStables(){
  state.h.forEach((horses,p)=>{
    const {stable,row}=stables[p];
    stable.querySelector('.stable-key').dataset.operator=seats[p].role==='computer'?'机':'人';
    stable.classList.toggle('current-stable',phase!=='ready'&&p===player);
    row.replaceChildren(...horses.map((n,i)=>{
      const slot=document.createElement('div'), label=sideName(p)+'马'+horseTags[i]+'：'+position(n);
      slot.className='stable-slot'+(n===0?'':' vacant')+(n===C.FINISH?' arrived':'');
      slot.title=label;
      slot.dataset.summary=horseTags[i]+' '+(n===0?'起':n===C.FINISH?'终':n);
      slot.setAttribute('role','img');slot.setAttribute('aria-label',label);
      if(n===0)slot.append(horsePiece(p,i));
      else{
        const tag=document.createElement('strong'), pos=document.createElement('span');
        tag.textContent=horseTags[i];pos.textContent=position(n);
        slot.append(tag,pos);
      }
      return slot;
    }));
  });
}
function paintMovePreview(){
  const to=(hoveredMove||focusedMove)?.to??null;
  if(shownTarget===to)return;
  if(shownTarget!==null)cells[shownTarget].el.classList.remove('target-preview');
  if(to!==null)cells[to].el.classList.add('target-preview');
  shownTarget=to;
  ui.board.classList.toggle('previewing',to!==null);
}
function render(){
  const ready=phase==='ready';
  ui['game-page'].dataset.screen=ready?'setup':'play';
  const root=document.documentElement;
  if(!ready&&phase!=='won'){if(!root.hasAttribute('data-site-unsaved'))root.setAttribute('data-site-unsaved','刷新会结束当前对局。');}
  else root.removeAttribute('data-site-unsaved');
  ui['game-page'].dataset.phase=phase;
  ui['game-page'].style.setProperty('--match-seats',state.h.length);
  const recent=history[history.length-1];
  for(const id of ['history-open','history-mobile-open'])$(id).disabled=!recent;
  paintCastPhrase(ui['match-recent'],recent?recent.actor+'　'+recent.action:'尚无行棋记录',{badge:true});
  ui['turn-title'].dataset.team=ready?'':seats[player].color;
  ui['turn-title'].textContent=ready?'投五木':phase==='won'?winnerTitle(player):name(player)+'行棋';
  paintCastPhrase(ui.status,message);
  ui.status.hidden=ready||phase==='won';
  ui.roll.hidden=ready;
  ui.roll.disabled=phase!=='roll'||isComputer();
  const actionLabel=ready?'开局':'重新开局';
  if(ui['setup-start'].textContent!==actionLabel)ui['setup-start'].textContent=actionLabel;
  ui['setup-random'].hidden=!ready;
  ui['setup-panel'].classList.toggle('setup-locked',!ready);
  updateSetup();
  ui.capture.disabled=!ready;
  ui['player-count'].disabled=!ready;
  hoveredMove=focusedMove=null;paintMovePreview();
  const active=phase==='move'?legal():[];
  const targets=new Set(isComputer()?[]:active.filter(m=>selected===null||m.i===selected).map(m=>m.to));
  for(let n=1;n<=C.FINISH;n++){
    cells[n].el.classList.toggle('target',targets.has(n));
    cells[n].el.classList.remove('occupied','landed','landed-hit','landed-pit');
    cells[n].pieces.replaceChildren();
  }
  renderStables();
  state.h.forEach((horses,p)=>horses.forEach((n,i)=>{
    if(n===0||n===C.FINISH||state.groups[p][i]!==i)return;
    cells[n].el.classList.add('occupied');
    const crew=C.members(state.groups[p],i);
    const piece=horsePiece(p,i,crew.length);
    piece.title=sideName(p)+crewLabel(crew);
    cells[n].pieces.append(piece);
  }));
  const positions=state.h.map((horses,p)=>sideName(p)+'：'+horses.flatMap((n,i)=>state.groups[p][i]===i?[crewLabel(C.members(state.groups[p],i))+' '+position(n)]:[]).join('；')).join('　');
  ui.board.setAttribute('aria-label','绣毡棋路。有编号的是矢，圈在矢之间供落子。第四十矢后、第八十矢后为关，前一处为坑，后一处为堑。'+positions);
  const rolling=phase==='rolling';
  ui.dice.classList.toggle('rolling',rolling);
  ui.dice.replaceChildren(...woodFaces(rolling?null:last).map(makeWood));
  markCurrentCast();
  ui.result.hidden=!rolling&&!last;
  ui.result.dataset.cast=rolling?'rolling':(accents[last?.name]?.key||'plain');
  ui.result.classList.toggle('cast-reveal',phase==='reveal');
  if(!rolling&&last)ui.result.replaceChildren(castName(last.name),' · '+last.steps+' 步 · ',castName(last.king?'王采':'甿采'));
  else ui.result.textContent=rolling?'五木翻滚中…':'';
  ui.moves.replaceChildren();
  if(!isComputer()&&active.length)renderChoices(active);
  ui.log.replaceChildren(...history.slice(-30).reverse().map(({actor,action})=>{
    const row=document.createElement('li'), who=document.createElement('span'), what=document.createElement('span');
    who.className='log-actor';who.textContent=actor;
    what.className='log-action';paintCastPhrase(what,action,{badge:true});
    row.append(who,what);return row;
  }));
}
function renderChoices(active){
  const btn=(str,action,plan,showHorse=false,compact=null)=>{
    const b=document.createElement('button');
    b.type='button';
    if(showHorse)b.append(horsePiece(player,plan.i,plan.crew.length));
    const label=document.createElement('span');label.textContent=str;b.append(label);
    if(compact){
      const phoneLabel=document.createElement('span');
      label.className='full-move-label';
      phoneLabel.className='mobile-ui compact-move-label';
      phoneLabel.textContent=compact;
      phoneLabel.setAttribute('aria-hidden','true');
      b.setAttribute('aria-label',str);
      b.append(phoneLabel);
    }
    if(plan){
      b.dataset.destination=plan.to;
      b.addEventListener('pointerenter',e=>{
        if(e.pointerType==='touch')return;
        hoveredMove=plan;paintMovePreview();
      });
      b.addEventListener('pointerleave',()=>{
        if(hoveredMove===plan)hoveredMove=null;
        paintMovePreview();
      });
      b.addEventListener('focus',()=>{
        if(b.matches(':focus-visible'))focusedMove=plan;
        paintMovePreview();
      });
      // A pointer-focused button can become keyboard-active without changing focus.
      b.addEventListener('keydown',()=>{focusedMove=plan;paintMovePreview();});
      b.addEventListener('blur',()=>{
        if(focusedMove===plan)focusedMove=null;
        paintMovePreview();
      });
    }
    b.addEventListener('click',action);ui.moves.append(b);
  };
  if(selected!==null){
    const plans=active.filter(m=>m.i===selected);
    const intro=document.createElement('p');
    intro.className='stack-prompt';intro.textContent='途中遇到己方马，可选择叠行。';
    ui.moves.append(intro);
    for(const m of plans){
      const label=m.joins.length?m.joins.map(e=>position(e.at)+'叠入'+crewLabel(C.members(state.groups[player],e.group))).join('，'):'不叠，继续走';
      btn(label,()=>move(m,true),m);
    }
    btn('返回选马',()=>{selected=null;render();ui.moves.querySelector('button')?.focus({preventScroll:true});},null);
    return;
  }
  for(const m of active.filter(x=>!x.joins.length)){
    const note=[hazardNote(m),captureNote(m)].filter(Boolean).join('；');
    const hasChoice=active.some(x=>x.i===m.i&&x.joins.length);
    btn(crewLabel(m.crew)+'：'+position(m.from)+' → '+position(m.to)+(note?'（'+note+'）':''),()=>{
      if(!hasChoice){move(m,true);return;}
      selected=m.i;render();ui.moves.querySelector('button')?.focus({preventScroll:true});
    },m,true,(m.crew.length>1?m.crew.map(i=>horseTags[i]).join(''):'马'+horseTags[m.i])+' · '+(m.to===C.FINISH?'终点':m.to+'矢后')+(hasChoice?' · 叠':m.captured.length?' · 击':''));
  }
}
function clearGallop(){
  if(!gallop)return;
  gallop.animation.cancel();
  gallop.ghost.remove();
  gallop.source?.classList.remove('horse-in-transit');
  gallop=null;
}
function start(order=null){
  const previousPhase=phase;
  clearTimeout(timer);
  clearGallop();
  if(ui.ending.open)ui.ending.close();
  const count=Number(ui['player-count'].value);
  seatOrder=S.fitOrder(order||seatOrder,count);
  state=C.initial(count);
  state.order=seatOrder.slice();
  player=order===null?null:seatOrder[0];
  buildStables(count);
  cast=null;last=null;phase=order===null?'ready':'roll';history=[];selected=null;turnIndex=0;deferredForHistory=null;
  message=order===null?'':name(player)+'先投。';
  syncSetupOrder();
  render();
  if(previousPhase&&(previousPhase==='ready')!==(phase==='ready')&&matchMedia('(max-width:760px), (max-width:1050px) and (max-height:540px) and (orientation:landscape)').matches){
    window.scrollTo(0,0);
    if(phase==='ready')ui['setup-start'].focus({preventScroll:true});
    else if(isComputer())ui['turn-title'].focus({preventScroll:true});
  }
  if(isComputer())schedule(toss,calm()?240:520);
}
function makeSelect(id,kind,options){
  const select=document.createElement('select');
  select.id=id;select.className='seat-select '+kind;
  for(const [value,caption] of options){
    const option=document.createElement('option');option.value=value;option.textContent=caption;select.append(option);
  }
  return select;
}
const seatControls=[];
function buildSetup(){
  seatControls.length=0;
  const count=Number(ui['player-count'].value);
  for(let p=0;p<count;p++){
    const card=document.createElement('div'), badge=document.createElement('div'), icon=document.createElement('button');
    card.className='seat-card';card.setAttribute('role','group');
    card.dataset.seat=p;
    badge.className='seat-badge';icon.className='seat-icon';icon.type='button';
    const color=makeSelect('seat-color-'+p,'seat-color',Object.entries(S.palette));
    const role=makeSelect('seat-role-'+p,'seat-role',[['human','真人'],['computer','电脑']]);
    const difficulty=makeSelect('seat-level-'+p,'seat-level',[['easy','入门'],['normal','进阶'],['hard','高手']]);
    badge.append(icon,color);card.append(badge,role,difficulty);
    color.addEventListener('change',()=>{
      if(phase!=='ready')return;
      const other=S.swapColor(seats,p,color.value);
      buildStables(state.h.length);render();
      ui['seat-feedback'].textContent=other>=0&&other<count?sideName(p)+'和'+sideName(other)+'已互换棋色。':'';
    });
    role.addEventListener('change',()=>{
      if(phase!=='ready')return;
      seats[p].role=role.value;buildStables(state.h.length);render();
    });
    difficulty.addEventListener('change',()=>{if(phase==='ready')seats[p].difficulty=difficulty.value;});
    bindSetupDrag(card,icon,p);
    seatControls.push({card,icon,color,role,difficulty});
  }
  seatOrder=S.fitOrder(seatOrder,count);
  syncSetupOrder();
  ui['seat-feedback'].textContent='';
  updateSetup();
}
function syncSetupOrder(focusSeat=null){
  const ordered=seatOrder.map(p=>seatControls[p]?.card).filter(Boolean);
  const current=Array.from(ui['seat-settings'].children);
  if(current.length!==ordered.length||current.some((el,i)=>el!==ordered[i])){
    ui['seat-settings'].replaceChildren(...ordered);
  }
  if(focusSeat!==null)seatControls[focusSeat]?.icon.focus({preventScroll:true});
}
function applySetupOrder(order,focusSeat=null){
  if(phase!=='ready')return;
  seatOrder=order;
  syncSetupOrder(focusSeat);
  buildStables(state.h.length);render();
  ui['seat-feedback'].textContent='行棋顺序：'+seatOrder.map(sideName).join('、')+'。';
}
function bindSetupDrag(card,handle,p){
  const container=ui['seat-settings'];
  const targetAt=e=>{
    const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('.seat-card');
    return over?.parentElement===container?over:null;
  };
  const clear=()=>{
    draggedSetupSeat=null;
    container.querySelectorAll('.seat-dragging,.seat-drop').forEach(el=>el.classList.remove('seat-dragging','seat-drop'));
  };
  card.addEventListener('pointerdown',e=>{
    if(phase!=='ready'||e.button!==0||draggedSetupSeat!==null||e.target.closest('select'))return;
    if(e.pointerType==='touch'&&!handle.contains(e.target))return;
    e.preventDefault();
    draggedSetupSeat=p;
    card.setPointerCapture(e.pointerId);
    card.classList.add('seat-dragging');
  });
  card.addEventListener('pointermove',e=>{
    if(draggedSetupSeat!==p||!card.hasPointerCapture(e.pointerId))return;
    const over=targetAt(e);
    container.querySelectorAll('.seat-card').forEach(el=>el.classList.toggle('seat-drop',el===over&&el!==card));
  });
  card.addEventListener('pointerup',e=>{
    if(draggedSetupSeat!==p)return;
    const over=targetAt(e);
    clear();
    const to=over?seatOrder.indexOf(Number(over.dataset.seat)):-1;
    if(to>=0&&seatOrder[to]!==p)applySetupOrder(S.moveSeat(seatOrder,p,to));
  });
  card.addEventListener('pointercancel',()=>{if(draggedSetupSeat===p)clear();});
  card.addEventListener('lostpointercapture',()=>{if(draggedSetupSeat===p)clear();});
  handle.addEventListener('keydown',e=>{
    if(phase!=='ready')return;
    const from=seatOrder.indexOf(p);
    const to=({ArrowLeft:from-1,ArrowRight:from+1,Home:0,End:seatOrder.length-1})[e.key];
    if(to===undefined)return;
    e.preventDefault();
    if(to>=0&&to<seatOrder.length&&to!==from)applySetupOrder(S.moveSeat(seatOrder,p,to),p);
  });
}
function updateSetup(){
  const locked=phase!=='ready';
  seatControls.forEach(({card,icon,color,role,difficulty},p)=>{
    const seat=seats[p], who=sideName(p);
    if(card.dataset.color!==seat.color)icon.replaceChildren(horsePiece(p));
    card.dataset.color=seat.color;
    card.classList.toggle('seat-active',locked&&p===player);
    card.classList.toggle('seat-first',!locked&&p===seatOrder[0]);
    const orderLabel=p===seatOrder[0]?'先手':'第 '+hanNumber(seatOrder.indexOf(p)+1)+' 位';
    icon.disabled=locked;
    icon.setAttribute('aria-label',who+'，'+orderLabel+'。用左右键调整顺序');
    icon.title=locked?'':who+' · '+orderLabel+' · 可拖动';
    card.setAttribute('aria-label',who);
    color.value=seat.color;role.value=seat.role;difficulty.value=seat.difficulty;
    for(const [control,label] of [[color,'棋色'],[role,'操作方'],[difficulty,'电脑难度']]){
      control.setAttribute('aria-label',who+label);
      control.title=who+label;
      control.disabled=locked;
    }
    difficulty.hidden=seat.role!=='computer';
  });
}
function next(again, note, focus=false){
  cast=null;selected=null;
  if(!again){player=C.nextPlayer(state,player);turnIndex++;}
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
  const call=who+'掷出'+cast.name+'（'+cast.steps+'步）';
  log(player,R.cast(cast.name,cast.steps),cast.name);
  const active=legal();
  phase='reveal';
  message=call+(cast.king?'，王采。':'。');
  render();
  function ready(){
    if(!active.length){
      next(false,call+'，无马可走',!isComputer());
      return;
    }
    phase='move';message=call+'。'+(isComputer()?'正在择马。':'请选择一匹马。');
    render();
    if(isComputer())schedule(()=>move(C.choose(state,player,cast,seats[player].difficulty,ui.capture.value)),calm()?260:470);
    else ui.moves.querySelector('button')?.focus({preventScroll:true});
  }
  const pause=calm()?(active.length?0:240):Math.max(accents[cast.name]?.pace||260,active.length?0:420);
  if(pause)schedule(ready,pause);
  else ready();
}
function walk(m){
  if(calm()||typeof ui.board.animate!=='function')return 0;
  const from=m.from?cells[m.from].pieces:stables[player].row;
  const source=from.querySelector('[data-horse="'+player+'-'+m.i+'"]');
  if(!source)return 0;
  const boardBox=ui.board.getBoundingClientRect();
  const loc=node=>{
    const box=node.getBoundingClientRect();
    return [box.left+box.width/2-boardBox.left,box.top+box.height/2-boardBox.top];
  };
  const frame=([x,y])=>({transform:'translate('+x+'px,'+y+'px)'});
  const keyframes=[frame(loc(source))];
  if(m.from===0)keyframes.push(frame(loc(ui.board.querySelector('.board-start'))));
  for(let i=m.from+1;i<=m.to;i++){
    const through=T.steps[i-1].via.map(([x,y])=>frame([x*boardBox.width/trackWidth,y*boardBox.height/trackHeight]));
    keyframes.push(...through,frame(loc(cells[i].el.querySelector('.waypoint'))));
  }
  const ghost=horsePiece(player,m.i,m.crew.length);
  ghost.classList.add('horse-running');
  ui.board.append(ghost);
  source.classList.add('horse-in-transit');
  const duration=Math.min(1020,340+44*(m.to-m.from+(m.from===0?1:0)));
  const animation=ghost.animate(keyframes,{duration,easing:'linear',fill:'forwards'});
  gallop={ghost,animation,source};
  return duration;
}
function showEnding(){
  if(phase!=='won'||ui.ending.open)return;
  openEnding({winner:player});
}
function openEnding(outcome){
  endingExample=outcome.example?outcome:null;
  paintEnding(outcome);
  ui.ending.classList.add('ending-animate');
  ui.ending.showModal();
}
function paintEnding({winner,example=false,exampleRole=null}){
  ui.ending.dataset.winnerColor=seats[winner].color;
  ui['ending-view'].textContent=example?'关闭预览':'查看棋局';
  ui['ending-restart'].textContent=example?'重播动画':'再开一局';
  ui['ending-seal'].textContent='胜';
  ui['ending-title'].textContent=exampleRole?R.winner(colorName(winner),exampleRole):winnerTitle(winner);

  ui['ending-horses'].replaceChildren(...Array.from({length:C.HORSES},(_,i)=>{
    const horse=horsePiece(winner,i);
    horse.style.setProperty('--parade-delay',(i*100)+'ms');
    return horse;
  }));
  const bursts=calm()?[]:Array.from({length:18},(_,i)=>{
    const ray=document.createElement('i'), angle=(i*360/18-10)*Math.PI/180;
    const reach=i%2?92:128;
    ray.style.setProperty('--dx',(Math.cos(angle)*reach).toFixed(0)+'px');
    ray.style.setProperty('--dy',(Math.sin(angle)*reach*.66).toFixed(0)+'px');
    ray.style.setProperty('--spin',(i*43)+'deg');
    return ray;
  });
  ui['ending-sparks'].replaceChildren(...bursts);
}
function move(m,focus=false){
  if(phase!=='move'||!m)return;
  const who=name(player);
  const moving=crewLabel(m.crew);
  phase='walking';selected=null;message=who+' '+moving+'走向'+position(m.to)+'。';
  log(player,R.choose(m.crew));
  render();
  const duration=walk(m);
  function settle(){
    clearGallop();
    const record=R.advance(m,{position,colorOf:colorName,mates:group=>C.members(state.groups[player],group)});
    state=C.apply(state,player,m);
    const extra=[hazardNote(m),...m.joins.map(e=>'在 '+e.at+' 矢后叠马'),captureNote(m)].filter(Boolean);
    const action=moving+'到'+position(m.to)+(extra.length?'（'+extra.join('；')+'）':'');
    const note=who+' '+action;
    log(player,record);
    const won=C.won(state,player);
    if(won){
      phase='won';message='';render();
    }else next(C.bonus(cast,m),note,focus);
    cells[m.to].el.classList.add(m.hazard?'landed-pit':m.captured.length?'landed-hit':'landed');
    if(won){
      if(calm())showEnding();
      else schedule(showEnding,300);
    }
  }
  if(duration)schedule(settle,duration);
  else settle();
}
ui['ending-view'].addEventListener('click',()=>ui.ending.close());
ui['ending-restart'].addEventListener('click',()=>{
  if(endingExample){
    ui.ending.classList.remove('ending-animate');
    void ui.ending.offsetWidth;
    paintEnding(endingExample);
    ui.ending.classList.add('ending-animate');
  }else if(phase==='won')start();
});
ui.ending.addEventListener('close',()=>{
  if(ui.ending.open)return;
  ui.ending.classList.remove('ending-animate');
  if(endingExample){
    const trigger=endingExample.exampleRole==='human'?'preview-player':'preview-computer';
    endingExample=null;
    ui[trigger].focus({preventScroll:true});
  }else if(phase==='ready')ui['setup-start'].focus({preventScroll:true});
  else if(phase==='won'){
    const target=ui['mobile-restart'].getClientRects().length?'mobile-restart':'setup-start';
    ui[target].focus({preventScroll:true});
  }
});
ui['mobile-restart'].addEventListener('click',()=>{if(phase!=='ready')start();});
ui['setup-start'].addEventListener('click',e=>{
  if(e.detail>1)return; // Do not restart and immediately start on a double-click.
  if(phase!=='ready'){
    start();
    return;
  }
  start(seatOrder.slice());
  if(!isComputer())ui.roll.focus({preventScroll:true});
});
ui['setup-random'].addEventListener('click',()=>applySetupOrder(S.shuffle(seatOrder)));
ui.roll.addEventListener('click',()=>{if(!isComputer())toss();});
ui['player-count'].addEventListener('change',()=>{buildSetup();start();});
const guideRows=new Map();
function woodFaces(value){
  return Array.from({length:5},(_,i)=>{
    if(!value)return '·';
    const black=value.faces[i];
    if(i<2)return black?'犊':'雉';
    return black?'玄':'白';
  });
}
const woodArt={
  '雉':'<path d="M3 19c3.1-4 6-6.5 9-7.5l.2-2.1a3 3 0 0 1 3-2.7h1.1l2.2-1.6.2 2.1 2.2 1.3-2.8.8-.7 2.7a5.4 5.4 0 0 1-5 4l-3 3m4-4-1.5 5m3.3-5 .8 4M5 16l5-1.9m2.8-.8 2.9-1.7"/><circle cx="16.45" cy="8.55" r=".54" fill="currentColor" stroke="none"/>',
  '犊':'<path d="M8 8C5 8 3 6 3 4.5c1.5 1.1 3 1 4.6.8M16 8c3 0 5-2 5-3.5-1.5 1.1-3 1-4.6.8M8.3 7.1c-2.4 0-4.8 1-5.1 3.1 1.1 1 2.5 1 3.9.5m8.6-3.6c2.4 0 4.8 1 5.1 3.1-1.1 1-2.5 1-3.9.5M9 6.4Q12 5.3 15 6.4c2.5 1.2 2.6 4.7 1.8 7.1l-.7 3.1c-.3 1.7-2 2.6-4.1 2.6s-3.8-.9-4.1-2.6l-.7-3.1c-.8-2.4-.7-5.9 1.8-7.1ZM8 15q4-2.3 8 0"/><path d="M9.6 11h.3m4.2 0h.3m-3.6 5.5h.2m2 0h.2" stroke-width="1.5"/>',
  '玄':'<path d="M4 13c3-4.5 7.8-6 15-4.5M4 16c4-3.3 8.4-4.3 15-3.2m-10 4c3.2-1.1 6.2-1.4 9.3-1" opacity=".7"/>',
  '白':'<path d="M4 13c3-4.5 7.8-6 15-4.5M4 16c4-3.3 8.4-4.3 15-3.2m-10 4c3.2-1.1 6.2-1.4 9.3-1" opacity=".7"/>'
};
function makeWood(label){
  const wood=document.createElement('span');
  wood.className='die'+(label==='玄'||label==='犊'?' black':'');
  const art=woodArt[label];
  if(art){
    wood.dataset.face=label;
    wood.innerHTML='<svg class="wood-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">'+art+'</svg>';
  }
  const caption=document.createElement('span');caption.className='wood-label';caption.textContent=label;
  wood.append(caption);
  return wood;
}
function buildCastGuide(){
  const examples=[...C.odds.values()].map(({r})=>r)
    .filter(r=>r.steps)
    .sort((a,b)=>b.steps-a.steps);
  for(const sample of examples){
    const row=document.createElement('li');
    row.className='cast-card';
    const title=castName(sample.name,'strong');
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
}
function markCurrentCast(){
  for(const [name,row] of guideRows){
    if(last?.name===name)row.setAttribute('aria-current','true');
    else row.removeAttribute('aria-current');
  }
}
H.mount({
  records:()=>history,
  paintAction:(el,action)=>paintCastPhrase(el,action,{badge:true}),
  castStyle:name=>accents[name]?.key||'common',
  hanNumber,
  onClose:()=>{
    const resume=deferredForHistory;
    deferredForHistory=null;
    if(resume)schedule(resume,0);
  }
});
buildCastGuide();
buildSetup();
start();

const previewParams=new URLSearchParams(location.search);
const previewMode=previewParams.get('preview');
const previewRoles=new Map([
  ['ending-player','human'],['ending-computer','computer'],
  // Keep older direct links working.
  ['ending-victory','human'],['ending-defeat','computer']
]);
if(previewMode==='ending'||previewRoles.has(previewMode)){
  ui['game-page'].hidden=true;
  ui['ending-preview'].hidden=false;
  document.title='樗蒲 · 终局预览';
  const colorSelect=ui['preview-color'];
  for(const [color,label] of Object.entries(S.palette)){
    colorSelect.add(new Option(label,color));
  }
  const requestedColor=previewParams.get('color');
  const presetRole=previewRoles.get(previewMode);
  colorSelect.value=Object.hasOwn(S.palette,requestedColor)?requestedColor:presetRole==='computer'?'green':'red';
  const play=exampleRole=>openEnding({
    winner:seats.findIndex(seat=>seat.color===colorSelect.value),
    example:true,
    exampleRole
  });
  ui['preview-player'].addEventListener('click',()=>play('human'));
  ui['preview-computer'].addEventListener('click',()=>play('computer'));
  if(presetRole)play(presetRole);
}
