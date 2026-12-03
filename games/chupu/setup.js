(function (root) {
  'use strict';
  const palette=Object.freeze({
    green:'青',red:'赤',gold:'黄',white:'白',black:'黑'
  });
  function defaults(){
    return ['red','green','gold','white','black'].map((color,i)=>({
      color,role:i===0?'human':'computer',difficulty:'normal'
    }));
  }
  function swapColor(seats,index,color){
    if(!Object.hasOwn(palette,color)||!seats[index])return -1;
    const other=seats.findIndex(seat=>seat.color===color);
    if(other===index)return -1;
    if(other>=0)seats[other].color=seats[index].color;
    seats[index].color=color;
    return other;
  }
  function fitOrder(order,count){
    const valid=new Set(order.filter(n=>Number.isInteger(n)&&n>=0&&n<count));
    for(let i=0;i<count;i++)valid.add(i);
    return [...valid];
  }
  function moveSeat(order,seat,to){
    const from=order.indexOf(seat);
    const next=order.slice();
    if(from<0||!Number.isInteger(to)||to<0||to>=order.length)return next;
    next.splice(from,1);
    next.splice(to,0,seat);
    return next;
  }
  function shuffle(order,random=Math.random){
    const next=order.slice();
    for(let i=next.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [next[i],next[j]]=[next[j],next[i]];
    }
    return next;
  }
  const api={palette,defaults,swapColor,fitOrder,moveSeat,shuffle};
  if(typeof module==='object')module.exports=api;
  else root.ChupuSetup=api;
})(globalThis);
