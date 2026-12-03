'use strict';
(function(root){
  const width=1180, height=1260, columns=10, finish=120;
  const left=140, right=width-left, rowGap=100, firstY=80;
  // Standard cubic semicircle, split at a landing at the outermost point.
  const bend=rowGap*2/3;
  const yFor=row=>firstY+row*rowGap;
  const edgeFor=row=>row%2===0?left:right;
  const outFor=row=>row%2===0?-bend:bend;
  const rightTerminal=1125;
  const cubicMid=(a,b,c,d)=>a.map((v,i)=>(v+3*b[i]+3*c[i]+d[i])/8);

  // Ten stones per row, with the same pitch at the edges and in the middle.
  function stone(n){
    const row=Math.floor((n-1)/columns), col=(n-1)%columns;
    const dx=(right-left)*col/(columns-1);
    return [row%2===0?right-dx:left+dx,yFor(row)];
  }

  // The turn runs between the edge stones of adjacent rows, not through a stone.
  // Its apex is itself a landing. The right-hand turns at 40 and 80 are gates.
  function landing(n){
    if(n===0)return [rightTerminal,yFor(0)];
    if(n===finish)return [rightTerminal,yFor(finish/columns-1)];
    const [x,y]=stone(n);
    if(n%columns===0){
      const row=n/columns-1;
      return [x+outFor(row)*.75,y+rowGap/2];
    }
    return [(x+stone(n+1)[0])/2,y];
  }

  function step(n){
    const end=landing(n), mark=stone(n);
    const [x,y]=mark;
    if(n%columns===0 && n<finish){
      const out=outFor(n/columns-1);
      const a=[x+out*0.4142135624,y], b=[x+out*.75,y+rowGap*0.2238576251];
      return {mark,via:[mark,cubicMid(mark,a,b,end)],commands:' L '+mark.join(' ')+' C '+[...a,...b,...end].join(' ')};
    }
    if(n>1 && (n-1)%columns===0){
      const out=outFor((n-1)/columns-1);
      const a=[x+out*.75,y-rowGap*0.2238576251], b=[x+out*0.4142135624,y];
      return {mark,via:[cubicMid(landing(n-1),a,b,mark),mark],commands:' C '+[...a,...b,...mark].join(' ')+' L '+end.join(' ')};
    }
    return {mark,via:[mark],commands:' L '+end.join(' ')};
  }
  const steps=Array.from({length:finish},(_,i)=>step(i+1));
  const path='M '+landing(0).join(' ')+steps.map(s=>s.commands).join('');
  const gatePath=n=>'M '+landing(n-1).join(' ')+steps[n-1].commands+steps[n].commands;
  const track={width,height,columns,finish,landing,steps,path,gatePath};
  if(typeof module!=='undefined'&&module.exports)module.exports=track;
  else root.ChupuTrack=track;
})(globalThis);
