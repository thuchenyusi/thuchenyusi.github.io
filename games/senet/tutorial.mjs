import {names,special,moves,moveOutcome,protectedAt} from './engine.mjs?v=hint12';
import {lessons,beginLesson,actLesson,targetFor} from './tutorial-scenes.mjs';

export function mountTutorial({getStyle,getBox,onOpen,onClose}){
 const dialog=document.getElementById('tutorial'),open=document.getElementById('tutorial-open');
 const get=name=>dialog.querySelector('[data-tutorial="'+name+'"]');
 const tabs=get('chapters'),instructions=get('instructions'),practice=get('practice'),roll=get('roll'),
       rescue=get('rescue'),primary=get('primary'),back=get('back'),replay=get('replay'),tryOther=get('try-other');
 const labels={empty:'空',swap:'换',water:'水',exit:'出',strike:'击'};
 let ctx,boardCells,opponentTimer;
 const buttons=lessons.map((item,i)=>{
  const node=document.createElement('button');
  node.type='button';node.className='quiet';node.textContent=item.tab;
  node.setAttribute('aria-label','第 '+(i+1)+' 节：'+item.tab);
  node.onclick=()=>load(i,'caption');
  tabs.append(node);return node;
 });
 function load(index,focus='roll'){
  ctx=beginLesson(index);draw();get(focus).focus();
 }
 function show(){
  const {style,box}= {style:getStyle(),box:getBox().cloneNode(true)};
  const board=box.querySelector('.board');
  board.id='tutorial-board';board.classList.add('teaching');
  board.setAttribute('aria-label','独立的练习棋盘，深色锥形棋是你');
  practice.dataset.boardStyle=style;
  get('layout').dataset.pieceTheme=style;
  boardCells=new Map([...board.children].map(cell=>{
   const i=Number(cell.querySelector('.idx').textContent);
   cell.removeAttribute('title');
   cell.onclick=()=>apply('cell',i);
   return [i,cell];
  }));
  practice.replaceChildren(box);
  onOpen();ctx=beginLesson(0);draw();dialog.showModal();get('caption').focus();
 }
 function apply(action,from){
  const old=ctx,updated=actLesson(ctx,action,from);
  if(old===updated)return;
  ctx=updated;draw();
  if(old.stage!==ctx.stage){
   if(ctx.stage==='move'||ctx.stage==='water-move')boardCells.get(targetFor(ctx).from).focus({preventScroll:true});
   if(ctx.stage==='done')(ctx.lesson.water?tryOther:primary).focus({preventScroll:true});
   if(ctx.stage==='roll-again')roll.focus({preventScroll:true});
   if(ctx.stage==='water-choice')(ctx.lastWaterChoice==='roll'?rescue:roll).focus({preventScroll:true});
  }
 }
 function draw(){
  clearTimeout(opponentTimer);
  const {lesson,index,state,stage,tone,message}=ctx;
  const opponentMoving=stage==='opponent-move';
  if(stage==='opponent-roll'||opponentMoving){
   const scheduled=ctx;
   opponentTimer=setTimeout(()=>{
    if(dialog.open&&ctx===scheduled)apply('opponent-tick');
   },opponentMoving?950:620);
  }
  const moving=stage==='move'||stage==='water-move';
  const move=moving?moves(state).find(m=>m.from===targetFor(ctx).from):null;
  const opponent=opponentMoving?targetFor(ctx):null;
  const kind=move?(move.to===27?'water':moveOutcome(state,move).kind):null;
  get('count').textContent=(index+1)+' / '+lessons.length;
  get('caption').textContent=lesson.title;
  if(get('rule').textContent!==lesson.rule)get('rule').textContent=lesson.rule;
  get('score').textContent='你的棋子离盘 '+state.off[0]+' / 7';
  instructions.dataset.tone=tone;
  if(instructions.textContent!==message)instructions.textContent=message;
  const meaningful=index===2;
  for(const [i,cell] of boardCells){
   const p=state.board[i],piece=cell.querySelector('.board-sign').nextElementSibling,marker=cell.querySelector('.move-tag');
   cell.toggleAttribute('data-occupied',p!==null);
   cell.toggleAttribute('data-legal',move?.from===i);
   cell.toggleAttribute('data-last',state.last?.to===i);
   cell.toggleAttribute('data-tutorial-opponent',opponent?.from===i);
   cell.toggleAttribute('data-tutorial-target',opponent?.to===i||move?.to===i||(stage==='water-choice'&&i===15));
   cell.toggleAttribute('data-tutorial-protected',meaningful&&p===1&&protectedAt(state.board,i));
   cell.toggleAttribute('data-tutorial-confirmed',stage==='done'&&state.last?.to===i);
   if(move?.from===i)cell.dataset.outcome=kind;else delete cell.dataset.outcome;
   piece.className=p===null?'':'piece '+(p?'ivory':'ink');piece.hidden=p===null;
   marker.hidden=move?.from!==i;marker.textContent=marker.hidden?'':labels[kind];
   cell.disabled=!moving||p!==0;cell.tabIndex=move?.from===i||lesson.wrong?.[i]?0:-1;
   cell.setAttribute('aria-label',[
    '第 '+i+' 格',special[i]?.[1],p===null?'空格':names[p],
    move?.from===i?(move.to===31?'可离盘':'可走到第 '+move.to+' 格，'+labels[kind]):null,
    opponent?.from===i?'对手将走到第 '+opponent.to+' 格':null,
    meaningful&&p===1&&protectedAt(state.board,i)?'受保护':null
   ].filter(Boolean).join('，'));
  }
  for(const [i,b] of buttons.entries()){
   if(i===index)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
  }
  back.disabled=index===0;
  replay.disabled=stage==='roll';
  get('copy').toggleAttribute('data-water-lesson',!!lesson.water);
  tryOther.hidden=!(stage==='done'&&lesson.water);
  roll.disabled=!(stage==='roll'||stage==='roll-again'||stage==='water-choice');
  roll.textContent=ctx.recast?'再掷四根棒':'掷四根棒';
  const cast=state.sticks.join(',');
  if(get('sticks').dataset.cast!==cast){
   get('sticks').dataset.cast=cast;
   get('sticks').replaceChildren(...Array.from({length:4},(_,i)=>{
    const elem=document.createElement('span');
    elem.className='stick'+(state.sticks[i]===undefined?'':(state.sticks[i]?' light cast':' dark cast'));
    return elem;
   }));
  }
  get('result').textContent=(opponentMoving||stage==='water-choice')?'对手 · '+state.roll+' 点':state.roll===null?'尚未掷棒':(state.roll===5?'全暗，算五点':state.roll+' 个亮面');
  rescue.disabled=stage!=='water-choice';
  rescue.setAttribute('aria-hidden',String(rescue.disabled));
  primary.disabled=stage!=='done';
  primary.textContent=index===lessons.length-1?'完成教学':'下一节';
 }
 open.onclick=show;
 get('close').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{clearTimeout(opponentTimer);onClose();open.focus({preventScroll:true});});
 back.onclick=()=>load(ctx.index-1,'caption');
 replay.onclick=()=>load(ctx.index);
 tryOther.onclick=()=>apply('retry-water');
 roll.onclick=()=>apply('roll');
 rescue.onclick=()=>apply('rescue');
 primary.onclick=()=>{
  if(ctx.stage==='done'){
   if(ctx.index+1===lessons.length)dialog.close();else load(ctx.index+1,'caption');
  }
 };
}
