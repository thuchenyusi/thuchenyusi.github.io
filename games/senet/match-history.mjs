import {names} from './engine.mjs?v=hint12';

const WIDTH=720, MAX_HEIGHT=7600, INSET=36;
const TOP=148, BOTTOM=54, HEADER=52, LINE=37, ROW_PAD=12, GAP=14;
const FONT='system-ui, "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
const BODY='26px '+FONT;
const CONTENT_WIDTH=WIDTH-2*(INSET+16);
const roundName=round=>'第 '+round+' 回合';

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
   section.rows.push({lines,y:page.height,height});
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
function drawPage(page,index,total,summary){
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
  text(ctx,names[side],INSET+16,y+23,'700 24px '+FONT,'#332a20');
  const label=roundName(round)+(continued?'（续）':'');
  ctx.font='22px '+FONT;
  text(ctx,label,WIDTH-INSET-16-ctx.measureText(label).width,y+23,ctx.font,'#615747');
  for(const row of section.rows){
   row.lines.forEach((line,i)=>text(ctx,line,INSET+16,row.y+LINE/2+i*LINE,BODY,'#30261e'));
   ctx.fillStyle='#eae0ce';ctx.fillRect(INSET+16,row.y+row.height-2,CONTENT_WIDTH,1);
  }
 }
 text(ctx,'宜有阁 · 塞尼特棋'+(total>1?'　'+(index+1)+' / '+total:''),INSET,
  canvas.height-24,'20px '+FONT,'#615747');
 return canvas;
}

export function mountHistory({getTurns,getSummary,onOpen,onClose}){
 const $=id=>document.getElementById(id);
 const dialog=$('match-history'),scroll=$('history-scroll'),content=$('history-content');
 const open=$('history-open'),close=$('history-close'),save=$('history-export'),downloads=$('history-downloads');
 let turns=[],summary='',generation=0,urls=[];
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
   round.textContent=roundName(turn.round);title.append(piece,names[turn.side],round);
   list.setAttribute('role','list');
   for(const line of turn.rows){
    const row=document.createElement('li');row.textContent=line;list.append(row);
   }
   section.append(title,list);fragment.append(section);
  }
  content.replaceChildren(fragment);
 }
 open.addEventListener('click',()=>{
  if(dialog.open)return;
  onOpen();
  turns=getTurns();summary=getSummary().join(' · ');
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
  const record=turns,caption=summary;
  clearDownloads();save.disabled=true;
  downloads.textContent='正在生成长图…';downloads.hidden=false;
  try{
   const measure=document.createElement('canvas').getContext('2d');
   if(!measure)throw Error('Canvas unavailable');
   measure.font=BODY;
   const pages=planPages(record,line=>wrapLine(line,CONTENT_WIDTH,t=>measure.measureText(t).width));
   const links=document.createDocumentFragment();
   for(const [i,page] of pages.entries()){
    const canvas=drawPage(page,i,pages.length,caption);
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
    links.append(link,preview);
   }
   downloads.replaceChildren(links);
  }catch{
   if(task!==generation)return;
   clearDownloads();downloads.textContent='长图生成失败，请重试。';downloads.hidden=false;
  }finally{
   if(task===generation)save.disabled=!turns.length;
  }
 });
 return {isOpen:()=>dialog.open};
}
