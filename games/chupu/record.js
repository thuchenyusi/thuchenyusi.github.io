'use strict';
(function(root){
  const horseTags=['甲','乙','丙','丁'];
  const digits='零一二三四五六七八九';
  function hanNumber(n){
    if(n<10)return digits[n];
    if(n>=100)return '一百'+(n%100?(n%100<10?'零':'')+hanNumber(n%100):'');
    return (n<20?'':digits[Math.floor(n/10)])+'十'+(n%10?digits[n%10]:'');
  }
  const actor=(color,role)=>color+'方'+(role==='computer'?'（电脑）':'（玩家）');
  const winner=(color,role)=>actor(color,role)+'胜';
  const crewLabel=crew=>crew.length===1?'马'+horseTags[crew[0]]:crew.map(i=>horseTags[i]).join('、')+'一叠';
  const cast=(name,steps)=>'投得'+name+'，厥策'+hanNumber(steps)+'。';
  const choose=crew=>'择'+crewLabel(crew)+'。';
  function advance(move,{position,mates,colorOf}){
    const joining=move.joins.map(({at,group})=>
      '于'+position(at)+'叠'+mates(group).map(i=>'马'+horseTags[i]).join('、'));
    const blocked=Boolean(move.hazard);
    const place=blocked?'止于'+move.hazard+'（'+position(move.to)+'）':'行至'+position(move.to);
    const phrases=[crewLabel(move.crew)+(joining.length?joining.join('，')+'，同':'')+place];
    if(blocked){
      if(move.stopped)phrases.push('余策不行');
      phrases.push('非王采不出');
    }
    if(move.captured.length){
      phrases.push('击'+move.captured.map(({p,i})=>colorOf(p)+'马'+horseTags[i]).join('、'));
    }
    return phrases.join(blocked?'；':'，')+'。';
  }
  const api={actor,winner,hanNumber,horseTags,crewLabel,cast,choose,advance};
  if(typeof module==='object')module.exports=api;
  else root.ChupuRecord=api;
})(globalThis);
