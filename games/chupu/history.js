(function(root){
  'use strict';

  const badgePalettes={
    lu:['#302a2d','#fff0ce','#292529','#866f58'],
    zhi:['#74363f','#fff1e7','#622a32','#ad7470'],
    du:['#88502e','#fff2dc','#704024','#c3905e'],
    bai:['#fff9ed','#44382b','#725a40','#d7bb88'],
    common:['#fffaf0','#534d43','#9e9587',null]
  };
  const teamColors={green:'#3e7067',red:'#963b33',gold:'#95732b',white:'#dfcda6',black:'#544b42'};
  // A narrow image reads well on phones. Limit each page well below iOS canvas area limits.
  const width=720, maxHeight=10000, padding=32, bodyWidth=width-2*padding-40;
  const top=116, bottom=58, headingHeight=58, lineHeight=37;
  const bodyFont='26px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
  const badgeFont='700 26px "Chupu Ming", serif';

  function groupTurns(records){
    const turns=[];
    for(const row of records){
      const prev=turns[turns.length-1];
      if(prev?.turn===row.turn)prev.rows.push(row);
      else turns.push({turn:row.turn,round:row.round,actor:row.actor,color:row.color,rows:[row]});
    }
    return turns;
  }
  function roundLabel(n,hanNumber){
    return '第'+(n<200?hanNumber(n):String(n))+'回合';
  }

  function box(ctx,x,y,w,h,r){
    ctx.beginPath();
    ctx.moveTo(x+r,y);
    ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r);
    ctx.arcTo(x,y,x+w,y,r);
    ctx.closePath();
  }
  function text(ctx,txt,x,y,font,color){
    ctx.font=font;ctx.fillStyle=color;ctx.fillText(txt,x,y);
  }
  function typeset(ctx,row,style){
    const offset=row.castName?row.action.indexOf(row.castName,2):-1;
    const tokens=[];
    const plain=value=>{for(const char of value)tokens.push({char});};
    if(offset<0)plain(row.action);
    else{
      plain(row.action.slice(0,offset));
      tokens.push({char:row.castName,badge:style(row.castName)});
      plain(row.action.slice(offset+row.castName.length));
    }
    const lines=[[]];let x=0;
    for(const token of tokens){
      ctx.font=token.badge?badgeFont:bodyFont;
      const advance=ctx.measureText(token.char).width+(token.badge?16:0);
      if(x && x+advance>bodyWidth){lines.push([]);x=0;}
      lines[lines.length-1].push({...token,x,advance});x+=advance;
    }
    return lines;
  }
  function planPages(turns,layout,{heightLimit=maxHeight}={}){
    const pages=[];
    let page={sections:[],y:top};
    for(const turn of turns){
      let section=null,continued=false;
      for(const row of turn.rows){
        const lines=layout(row), height=14+lineHeight*lines.length;
        const startHeight=section?0:headingHeight;
        if(page.y+startHeight+height+bottom+12>heightLimit&&page.sections.length){
          pages.push(page);page={sections:[],y:top};section=null;
        }
        if(!section){
          section={actor:turn.actor,color:turn.color,round:turn.round,continued,y:page.y,rows:[]};
          page.sections.push(section);page.y+=headingHeight;
        }
        section.rows.push({lines,y:page.y,height});
        page.y+=height;continued=true;
      }
      page.y+=12;
    }
    if(page.sections.length)pages.push(page);
    return pages;
  }
  function drawPage(page,index,total,hanNumber){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=page.y+bottom;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Canvas unavailable');
    ctx.textBaseline='middle';
    ctx.fillStyle='#fcf7e9';ctx.fillRect(0,0,width,canvas.height);
    text(ctx,'樗蒲 · 对局记录',padding,57,'700 34px system-ui, sans-serif','#754450');
    ctx.fillStyle='#ded1b5';ctx.fillRect(padding,91,width-2*padding,1);
    for(const section of page.sections){
      const x=padding,y=section.y,w=width-2*padding;
      ctx.fillStyle='#f3e9d2';box(ctx,x,y,w,46,10);ctx.fill();
      ctx.fillStyle=teamColors[section.color]||teamColors.black;
      ctx.beginPath();ctx.arc(x+19,y+23,5,0,2*Math.PI);ctx.fill();
      text(ctx,section.actor,x+33,y+23,'650 24px system-ui, sans-serif','#383a2c');
      const label=roundLabel(section.round,hanNumber)+(section.continued?'（续）':'');
      ctx.font='21px system-ui, sans-serif';
      text(ctx,label,x+w-16-ctx.measureText(label).width,y+23,ctx.font,'#655b50');
      for(const row of section.rows){
        const baseX=x+20;
        for(let i=0;i<row.lines.length;i++){
          const yy=row.y+24+i*lineHeight;
          for(const {char,badge,x:offset,advance} of row.lines[i]){
            if(!badge){text(ctx,char,baseX+offset,yy,bodyFont,'#342e26');continue;}
            const [paper,ink,line,rim]=badgePalettes[badge]||badgePalettes.common;
            box(ctx,baseX+offset+2,yy-17,advance-4,34,5);
            ctx.fillStyle=paper;ctx.fill();
            if(!rim)ctx.setLineDash([4,3]);
            ctx.strokeStyle=line;ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
            if(rim){box(ctx,baseX+offset+4,yy-15,advance-8,30,4);ctx.strokeStyle=rim;ctx.lineWidth=1;ctx.stroke();}
            text(ctx,char,baseX+offset+8,yy,badgeFont,ink);
          }
        }
        ctx.fillStyle='#efe9dc';ctx.fillRect(baseX,row.y+row.height-1,bodyWidth,1);
      }
    }
    text(ctx,'宜有阁 · 樗蒲'+(total>1?'　'+(index+1)+' / '+total:''),padding,canvas.height-26,'20px system-ui, sans-serif','#746a5b');
    return canvas;
  }
  function mount({records,paintAction,castStyle,hanNumber,onClose}){
    const $=id=>document.getElementById(id);
    const dialog=$('match-history'), close=$('history-close'), save=$('history-export');
    const scroll=$('history-scroll'), content=$('history-content'), downloads=$('history-downloads');
    let snapshot=[],generation=0,urls=[];
    function shareButton(png,name,label,isCurrent,status){
     if(typeof navigator.share!=='function'||typeof navigator.canShare!=='function'||typeof File!=='function')return null;
     const data={files:[new File([png],name,{type:'image/png'})]};
     try{if(!navigator.canShare(data))return null;}catch{return null;}
     const button=document.createElement('button');
     button.type='button';button.className='history-button';button.textContent=label;
     button.addEventListener('click',async()=>{
      status.textContent='';button.disabled=true;
      try{await navigator.share(data);}
      catch(error){if(error?.name!=='AbortError'&&isCurrent())status.textContent='未能打开分享菜单。请下载或打开图片。';}
      finally{button.disabled=false;}
     });
     return button;
    }
    function clearDownloads(){
      for(const url of urls)URL.revokeObjectURL(url);
      urls=[];
      downloads.replaceChildren();
      downloads.hidden=true;
    }
    function render(turns){
      const fragment=document.createDocumentFragment();let round=null,roundSection=null;
      for(const turn of turns){
        if(round!==turn.round){
          round=turn.round;roundSection=document.createElement('section');roundSection.className='history-round';
          const title=document.createElement('h3');title.textContent=roundLabel(round,hanNumber);
          roundSection.append(title);fragment.append(roundSection);
        }
        const card=document.createElement('section');card.className='history-card';card.dataset.color=turn.color;
        const title=document.createElement('h4'), dot=document.createElement('i');
        dot.className='history-color';dot.setAttribute('aria-hidden','true');
        title.append(dot,turn.actor);
        const rows=document.createElement('ul');rows.setAttribute('role','list');
        for(const row of turn.rows){
          const li=document.createElement('li');
          if(row.castName)li.className='history-cast';
          paintAction(li,row.action);rows.append(li);
        }
        card.append(title,rows);roundSection.append(card);
      }
      content.replaceChildren(fragment);
    }
    function open(){
      if(dialog.open)return;
      snapshot=groupTurns(records());
      if(!snapshot.length)return;
      render(snapshot);dialog.showModal();
      // On reopening a long game, jump to the newest entry without moving the background page.
      scroll.scrollTop=scroll.scrollHeight;
      requestAnimationFrame(()=>{if(dialog.open)scroll.scrollTop=scroll.scrollHeight;});
    }
    for(const id of ['history-open','history-mobile-open'])$(id).addEventListener('click',open);
    close.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      generation++;save.disabled=false;clearDownloads();onClose();
    });
    save.addEventListener('click',async()=>{
      const task=++generation;
      const turns=snapshot;
      clearDownloads();save.disabled=true;
      try{
        await document.fonts?.load(badgeFont,'盧雉開塞犢白塔禿撅𢳚');
        if(!dialog.open||task!==generation)return;
        const measure=document.createElement('canvas').getContext('2d');
        if(!measure)throw Error('Canvas unavailable');
        const pages=planPages(turns,row=>typeset(measure,row,castStyle));
        const status=document.createElement('div');status.className='history-share-status';
        for(const [i,part] of pages.entries()){
          const canvas=drawPage(part,i,pages.length,hanNumber);
          const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
          canvas.width=1;canvas.height=1;
          if(!dialog.open||task!==generation)return;
          if(!png)throw Error('PNG export failed');
          const url=URL.createObjectURL(png);urls.push(url);
          const group=document.createElement('div');group.className='history-export-actions';
          const link=document.createElement('a');
          const number=pages.length>1?'-'+(i+1):'';
          link.href=url;link.download='樗蒲-对局记录'+number+'.png';
          link.textContent=pages.length>1?'下载第 '+(i+1)+' 张':'下载长图';
          const share=shareButton(png,link.download,pages.length>1?'分享第 '+(i+1)+' 张':'分享图片',()=>task===generation,status);
          if(share)group.append(share);
          group.append(link);
          if(pages.length===1){
            const preview=document.createElement('a');
            preview.href=url;preview.target='_blank';preview.rel='noopener';preview.textContent='打开图片';
            group.append(preview);
          }
          downloads.append(group);
        }
        downloads.append(status);downloads.hidden=false;
      }catch{
        if(task!==generation)return;
        clearDownloads();downloads.textContent='无法生成长图，可以直接截取当前画面。';downloads.hidden=false;
      }finally{if(task===generation)save.disabled=false;}
    });
  }
  const api={groupTurns,planPages,mount};
  if(typeof module==='object')module.exports=api;
  else root.ChupuHistory=api;
})(globalThis);
