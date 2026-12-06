import {fresh,toss,play,rescue,moves} from './engine.mjs?v=hint12';

const scenes=[
 {tab:'掷棒',title:'数亮面，走完再看要不要连掷',pieces:{9:0,16:1},sticks:[1,0,0,0],from:9,to:10,
  rule:'亮几面走几步，全暗算五步。掷一、四、五通常走完可再掷；掷二、三走完就换手。',
  start:'你执深色锥形棋。点「掷四根棒」，数一数亮面。',
  move:'一个亮面，就是一步。点第 9 格的棋子，走到第 10 格。先走完，才可以再掷。',
  again:'掷一走完，没有落水，还是你。点「再掷四根棒」。',
  nextCast:{sticks:[1,0,1,0],from:10,to:12,
   move:'两个亮面，就是两步。点第 10 格，沿棋路到第 11 格，再到第 12 格。',
   finish:'两步走完，换对手掷棒。留意：掷一、四、五如果落水或无棋可走，也要换手。'}},
 {tab:'换位',title:'落到对手孤子上，会换位',pieces:{12:0,15:1},sticks:[1,0,1,1],from:12,to:15,
  rule:'落到对手的孤子上，两枚棋通常会互换位置。孤子指前后两格都没有同方棋相邻的棋子。',
  start:'第 15 格有一枚浅色孤子。掷棒试试怎么换位。',
  move:'掷出三点。点第 12 格的深色棋，看看落到对手孤子上会发生什么。',
  finish:'你到了第 15 格，对手移到了你的原位第 12 格。普通换位不会把对手踢出棋盘。'},
 {tab:'保护',title:'成对的棋子能越过，不能落上去',pieces:{6:0,8:0,9:1,10:1},sticks:[1,1,1,0],from:8,to:11,
  rule:'同方棋沿路线相邻时，互相保护。对手可以从它们上方跨过，但不能落在它们的格子上。',
  start:'浅色棋在第 9、10 格连成一对。掷棒后，比较第 6 格和第 8 格。',
  move:'掷出三点。可以试点第 6 格，看它为什么不能落在第 9 格。也可以点第 8 格，跨过去。',
  wrong:{6:'第 6 格的落点是第 9 格。第 9、10 格是相邻的同方棋，互相保护，不能换位。试试第 8 格。'},
  finish:'第 8 格的棋子跨过第 9、10 格，落到空着的第 11 格。保护只挡落点，不挡经过。'},
 {tab:'必停',title:'进最后一段，要先停在第 26 格',pieces:{24:0,25:0,19:1},sticks:[1,0,0,1],from:24,to:26,
  rule:'第 26 格是美好之屋。每枚棋都得先正好走到这里，不能从前面的格子直接跳过。',
  start:'你的棋在第 24、25 格。掷棒后，找出哪枚棋能正好停在第 26 格。',
  move:'掷出两点。第 25 格会跳过第 26 格，不能这么走；试着点第 24 格。',
  wrong:{25:'第 25 格走两步会落到水格，跳过了必停的第 26 格。点第 24 格，刚好走到。'},
  finish:'停在了第 26 格。以后这枚棋在这里掷到五点，就能直接离盘。'},
 {tab:'落水',title:'落水后，可以救回，也可以掷棒',pieces:{26:0,20:1},sticks:[0,1,0,0],from:26,to:27,
  rule:'落水即换手。下次轮到你：第 15 格空着，可不掷棒直接救回；若选择掷棒，只有四点能直接离盘。',
  start:'你的棋在第 26 格。先掷棒体验落水，再试两种脱困方式。',
  move:'掷出一点。点第 26 格，把棋走到第 27 格的水之屋。',
  water:true},
 {tab:'离盘',title:'把最后一枚棋移出棋盘',pieces:{28:0,22:1},off:[6,0],sticks:[0,1,1,1],from:28,to:31,
  rule:'先把自己的 7 枚棋全部移出棋盘就赢。停在第 28 格时，掷出恰好三点才能离盘。',
  start:'你的最后一枚棋在第 28 格。掷棒，看看能不能把它移出棋盘。',
  move:'第 28 格要恰好掷出三点才能离盘。现在点它，看看什么时候算赢。',
  finish:'第 7 枚棋离盘，你赢了。停在第 30 格还不算离盘；第 30 格掷任意点数才能把棋移出去。'}
];
export const lessons=Object.freeze(scenes);
export function beginLesson(index){
 const lesson=lessons[index],state=fresh();
 state.board.fill(null);
 for(const [i,p] of Object.entries(lesson.pieces))state.board[i]=p;
 state.off=[...(lesson.off||[0,0])];
 return {index,lesson,state,stage:'roll',message:lesson.start,tone:'',recast:false};
}
export function targetFor({lesson,stage,recast,state}){
 if(stage==='opponent-move')return moves(state)[0];
 if(stage==='water-move')return {from:27,to:31};
 return recast?lesson.nextCast:lesson;
}
export function actLesson(ctx,action,from){
 const {state,stage,lesson}=ctx;
 const withState=(state,stage,message,tone='')=>({...ctx,state,stage,message,tone});
 const course=targetFor(ctx);
 const waterResult=(state,branch,message)=>({
  ...withState(state,'done',message,'good'),lastWaterChoice:branch
 });
 if((stage==='roll'||stage==='roll-again')&&action==='roll'){
  return withState(toss(state,course.sticks),'move',course.move);
 }
 if((stage==='move'||stage==='water-move')&&action==='cell'){
  const updated=play(state,from);
  if(updated===state||from!==course.from){
   return withState(state,stage,lesson.wrong?.[from]||'这一步请点有亮边的深色棋。','hint');
  }
  if(stage==='water-move'){
   return waterResult(updated,'roll','棋子从第 27 格直接离盘，计入离盘数。实战没掷到四点，就留在水里并换手。');
  }
  if(lesson.water){
   return withState(updated,'opponent-roll','你的棋落水了。即使掷的是一点，也立即换手。现在由对手掷棒。','hint');
  }
  if(lesson.nextCast&&!ctx.recast){
   return {...withState(updated,'roll-again',lesson.again,'good'),recast:true};
  }
  return withState(updated,'done',course.finish,'good');
 }
 if(stage==='opponent-roll'&&action==='opponent-tick'){
  const opponent=toss(state,[1,0,1,0]);
  return withState(opponent,'opponent-move','对手掷出两点，准备从第 20 格走到第 22 格。');
 }
 if(stage==='opponent-move'&&action==='opponent-tick'){
  const after=play(state,course.from);
  return {...withState(after,'water-choice','对手走完，轮到你了。第 15 格空着，可以直接救回，也可以掷棒试着离盘。'),waterStart:after};
 }
 if(stage==='water-choice'&&action==='rescue'){
  return waterResult(rescue(state),'rescue','不用掷棒，棋子回到第 15 格（重生之屋），然后换手。这不算离盘。');
 }
 if(stage==='water-choice'&&action==='roll'){
  return withState(toss(state,[1,1,1,1]),'water-move','这次掷出四点。点第 27 格的棋子，它可以直接离盘。');
 }
 if(stage==='done'&&lesson.water&&action==='retry-water'){
  return withState(ctx.waterStart,'water-choice','回到刚才的落水局面。可以换一种试试，也可以再试上一次的走法。');
 }
 return ctx;
}
