import {names,moveOutcome,keepsTurn} from './engine.mjs?v=hint12';

const WIDTH=720, MAX_HEIGHT=7600, INSET=36;
const TOP=148, BOTTOM=54, HEADER=52, LINE=37, ROW_PAD=12, GAP=14;
const FONT='system-ui, "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
const BODY='26px '+FONT;
const CONTENT_WIDTH=WIDTH-2*(INSET+16);
const roundName=round=>'第 '+round+' 回合';

const events={
 roll:['掷棒','neutral'],move:['行棋','neutral'],back:['后退','switch'],swap:['换位','switch'],
 blocked:['停走','switch'],rescue:['救回','good'],water:['落水','loss'],strike:['击落','good'],exit:['离盘','goal'],
};
const flows={again:['再掷','again'],pass:['换手','switch'],end:['获胜','goal']};
const palette={
 neutral:['#f6edde','#65533e'],switch:['#efe6db','#684e42'],again:['#e5ede5','#345842'],
 good:['#dceee8','#235b48'],goal:['#fbecb9','#77500d'],loss:['#f7ddd8','#8b3a34'],
};
const badgeWidth=98,flowWidth=91,bodyX=INSET+16+badgeWidth;
const route=(from,to)=>from+' → '+to;

export function describeHistoryStep(before,after,added){
 if(before.last!==after.last&&after.last){
  const {from,to}=after.last;
  if(before.phase==='roll')return [{kind:'rescue',text:route(from,to)+'（重生之屋）',flow:'pass'}];
  const outcome=moveOutcome(before,after.last).kind;
  const kind=to===27?'water':outcome==='empty'?(to<from?'back':'move'):outcome;
  const text=to===31?'从第 '+from+' 格离盘 · '+after.off[before.turn]+'/7'
   :route(from,to)+(kind==='strike'?' · 对手落水':kind==='swap'?' · 对手回第 '+from+' 格':kind==='water'&&outcome==='swap'?' · 换位后落水':'');
  const flow=after.phase==='done'?'end':to===27||!keepsTurn(before.roll)?'pass':'again';
  return [{kind,text,flow}];
 }
 const rows=[{kind:'roll',text:after.roll+' 点'+(after.roll===5?'（四棒全暗）':'')}];
 if(added>1)rows.push({kind:'blocked',text:before.board[27]===before.turn?'水中须掷四点':'没有可走的棋子',flow:'pass'});
 return rows;
}
export function eventTone(kind,side,viewer){
 const base=events[kind]?.[1]||'neutral';
 if(viewer===null||viewer===side)return base;
 return base==='loss'?'good':(base==='good'||base==='goal')?'loss':base;
}
const sideName=(side,viewer)=>names[side]+(viewer===null?'':side===viewer?' · 你':' · 电脑');

export function wrapLine(value, width, measure){
 const lines=[];
 let line='';
 for(const char of value){
  if(line&&measure(line+char)>width){
   lines.push(line.trimEnd());line=char.trimStart();
  }else line+=char;
 }
 if(line)lines.push(line);
 return lines;
}

export function planPages(turns, wrap, heightLimit=MAX_HEIGHT){
 const pages=[];
 let page={sections:[],height:TOP};
 for(const turn of turns){
  let section=null,continued=false;
  for(const row of turn.rows){
   const lines=wrap(row),height=lines.length*LINE+ROW_PAD;
   if(page.sections.length&&page.height+(section?0:HEADER)+height+GAP+BOTTOM>heightLimit){
    pages.push(page);page={sections:[],height:TOP};section=null;
   }
   if(!section){
    section={round:turn.round,side:turn.side,continued,y:page.height,rows:[]};
    page.sections.push(section);page.height+=HEADER;
   }
   section.rows.push({item:row,lines,y:page.height,height});
   page.height+=height;continued=true;
  }
  if(section)page.height+=GAP;
 }
 if(page.sections.length)pages.push(page);
 return pages;
}

function text(ctx,value,x,y,font,color){
 ctx.font=font;ctx.fillStyle=color;ctx.fillText(value,x,y);
}
function paintBadge(ctx,label,tone,x,y,width){
 const [background,ink]=palette[tone];
 ctx.fillStyle=background;
 if(ctx.roundRect){ctx.beginPath();ctx.roundRect(x,y,width,29,7);ctx.fill();}
 else ctx.fillRect(x,y,width,29);
 ctx.textAlign='center';
 text(ctx,label,x+width/2,y+14.5,'700 20px '+FONT,ink);
 ctx.textAlign='left';
}
function drawPage(page,index,total,summary,viewer){
 const canvas=document.createElement('canvas');
 canvas.width=WIDTH;canvas.height=page.height+BOTTOM;
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Canvas unavailable');
 ctx.textBaseline='middle';
 ctx.fillStyle='#fbf5e6';ctx.fillRect(0,0,WIDTH,canvas.height);
 text(ctx,'塞尼特棋 · 对局记录',INSET,54,'700 35px '+FONT,'#483423');
 text(ctx,summary,INSET,102,'23px '+FONT,'#615747');
 ctx.fillStyle='#daccb2';ctx.fillRect(INSET,126,WIDTH-2*INSET,1);
 for(const section of page.sections){
  const {y,round,side,continued}=section;
  ctx.fillStyle=side===0?'#e0e9e9':'#eee1c6';ctx.fillRect(INSET,y,WIDTH-2*INSET,HEADER-6);
  text(ctx,sideName(side,viewer),INSET+16,y+23,'700 24px '+FONT,'#332a20');
  const label=roundName(round)+(continued?'（续）':'');
  ctx.font='22px '+FONT;
  text(ctx,label,WIDTH-INSET-16-ctx.measureText(label).width,y+23,ctx.font,'#615747');
  for(const row of section.rows){
   const item=row.item,[label]=events[item.kind],tone=eventTone(item.kind,side,viewer);
   if(['good','goal','loss'].includes(tone)){
    const grad=ctx.createLinearGradient(INSET,row.y,WIDTH-INSET,row.y);
    grad.addColorStop(0,palette[tone][0]);grad.addColorStop(1,'#fbf5e6');
    ctx.fillStyle=grad;ctx.fillRect(INSET,row.y,WIDTH-2*INSET,row.height-2);
   }
   paintBadge(ctx,label,tone,INSET+16,row.y+4,76);
   if(item.flow){
    const [next,flowTone]=flows[item.flow];
    paintBadge(ctx,next,item.flow==='end'?tone:flowTone,WIDTH-INSET-86,row.y+4,70);
   }
   row.lines.forEach((line,i)=>text(ctx,line,bodyX,row.y+LINE/2+i*LINE,BODY,'#30261e'));
   ctx.fillStyle='#eae0ce';ctx.fillRect(INSET+16,row.y+row.height-2,CONTENT_WIDTH,1);
  }
 }
 text(ctx,'宜有阁 · 塞尼特棋'+(total>1?'　'+(index+1)+' / '+total:''),INSET,
  canvas.height-24,'20px '+FONT,'#615747');
 return canvas;
}

export function shareButton(png,name,label,isCurrent,status){
 if(typeof navigator.share!=='function'||typeof navigator.canShare!=='function'||typeof File!=='function')return null;
 const data={files:[new File([png],name,{type:'image/png'})]};
 try{if(!navigator.canShare(data))return null;}catch{return null;}
 const button=document.createElement('button');
 button.type='button';button.className='quiet';button.textContent=label;
 button.addEventListener('click',async()=>{
  status.textContent='';button.disabled=true;
  try{await navigator.share(data);}
  catch(error){if(error?.name!=='AbortError'&&isCurrent())status.textContent='未能打开分享菜单。请下载或打开图片。';}
  finally{button.disabled=false;}
 });
 return button;
}

export function mountHistory({getTurns,getViewer,getSummary,onOpen,onClose}){
 const $=id=>document.getElementById(id);
 const dialog=$('match-history'),scroll=$('history-scroll'),content=$('history-content');
 const open=$('history-open'),close=$('history-close'),save=$('history-export'),downloads=$('history-downloads');
 let turns=[],viewer=null,summary='',generation=0,urls=[];
 function clearDownloads(){
  for(const url of urls)URL.revokeObjectURL(url);
  urls=[];downloads.replaceChildren();downloads.hidden=true;
 }
 function render(){
  const fragment=document.createDocumentFragment();
  $('history-summary').textContent=summary;
  if(!turns.length){
   const p=document.createElement('p');p.className='history-empty';p.textContent='本局还没有记录，掷棒后即可查看。';fragment.append(p);
  }
  for(const turn of turns){
   const section=document.createElement('section'),title=document.createElement('h3'),round=document.createElement('small');
   const piece=document.createElement('i'),list=document.createElement('ul');
   section.className='history-turn';piece.className='swatch '+(turn.side===0?'ink':'ivory');
   piece.setAttribute('aria-hidden','true');
   round.textContent=roundName(turn.round);title.append(piece,sideName(turn.side,viewer),round);
   list.setAttribute('role','list');
   for(const item of turn.rows){
    const row=document.createElement('li'),tag=document.createElement('span'),detail=document.createElement('span');
    const tone=eventTone(item.kind,turn.side,viewer);
    row.dataset.tone=tone;
    tag.className='history-tag';tag.dataset.tone=tone;tag.textContent=events[item.kind][0];
    detail.className='history-detail';detail.textContent=item.text;
    row.append(tag,detail);
    if(item.flow){
     const flow=document.createElement('span'),[label,flowTone]=flows[item.flow];
     flow.className='history-tag history-flow';flow.textContent=label;
     flow.dataset.tone=item.flow==='end'?tone:flowTone;row.append(flow);
    }
    list.append(row);
   }
   section.append(title,list);fragment.append(section);
  }
  content.replaceChildren(fragment);
 }
 open.addEventListener('click',()=>{
  if(dialog.open)return;
  onOpen();
  turns=getTurns();viewer=getViewer();summary=getSummary().join(' · ');
  render();save.disabled=!turns.length;dialog.showModal();
  scroll.scrollTop=scroll.scrollHeight;
 });
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{
  if(dialog.open)return;
  generation++;clearDownloads();open.focus({preventScroll:true});onClose();
 });
 save.addEventListener('click',async()=>{
  const task=++generation;
  const record=turns,caption=summary,perspective=viewer;
  clearDownloads();save.disabled=true;
  downloads.textContent='正在生成长图…';downloads.hidden=false;
  try{
   const measure=document.createElement('canvas').getContext('2d');
   if(!measure)throw Error('Canvas unavailable');
   measure.font=BODY;
   const pages=planPages(record,item=>wrapLine(item.text,CONTENT_WIDTH-badgeWidth-(item.flow?flowWidth:0),t=>measure.measureText(t).width));
   const links=document.createDocumentFragment();
   const status=document.createElement('div');status.className='history-share-status';
   for(const [i,page] of pages.entries()){
    const canvas=drawPage(page,i,pages.length,caption,perspective);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    canvas.width=canvas.height=1;
    if(!dialog.open||task!==generation)return;
    if(!png)throw Error('PNG export unavailable');
    const url=URL.createObjectURL(png);urls.push(url);
    const number=pages.length>1?'-'+(i+1):'';
    const link=document.createElement('a'),preview=document.createElement('a');
    link.href=url;link.download='塞尼特棋-对局记录'+number+'.png';
    link.textContent=pages.length===1?'下载 PNG':'下载第 '+(i+1)+' 张';
    preview.href=url;preview.target='_blank';preview.rel='noopener';
    preview.textContent=pages.length===1?'打开图片':'查看第 '+(i+1)+' 张';
    const group=document.createElement('div');group.className='history-export-actions';
    const share=shareButton(png,link.download,pages.length>1?'分享第 '+(i+1)+' 张':'分享图片',()=>task===generation,status);
    if(share)group.append(share);
    group.append(link,preview);links.append(group);
   }
   links.append(status);downloads.replaceChildren(links);
  }catch{
   if(task!==generation)return;
   clearDownloads();downloads.textContent='长图生成失败，请重试。';downloads.hidden=false;
  }finally{
   if(task===generation)save.disabled=!turns.length;
  }
 });
 return {isOpen:()=>dialog.open};
}
