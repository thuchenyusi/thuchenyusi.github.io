'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const script=fs.readFileSync(path.join(__dirname,'../../games/chupu/update.js'),'utf8');
const first='0123456789abcdef', second='fedcba9876543210', third='ffffffffffffffff';
const turn=()=>new Promise(resolve=>setImmediate(resolve));

function fixture({loaded=first, href='https://example.test/games/chupu/?keep=1', screen='setup', remote=first}={}){
  const prompt={hidden:true}, message={textContent:''}, game={dataset:{screen}};
  const events={}, actions={}, requests=[], navigation=[];
  const elements={
    'release-prompt':prompt, 'release-message':message, 'game-page':game,
    'release-later':{addEventListener:(_e,x)=>actions.later=x},
    'release-apply':{addEventListener:(_e,x)=>actions.apply=x}
  };
  let clock=10_000, observe, payload={revision:remote}, offline=false;
  const document={
    hidden:false, querySelector:()=>({content:loaded}), getElementById:id=>elements[id],
    addEventListener:(e,fn)=>events[e]=fn
  };
  vm.runInNewContext(script,{
    document, URL, URLSearchParams, AbortController,
    Date:{now:()=>clock},
    MutationObserver:class {constructor(f){observe=f;} observe(){}},
    location:{href,search:new URL(href).search,replace:url=>navigation.push(url)},
    fetch:async (url,options)=>{
      requests.push([String(url),options.cache]);
      if(offline) throw Error('offline');
      return {ok:true,json:async()=>payload};
    },
    window:{
      addEventListener:(e,fn)=>events[e]=fn,
      setTimeout:()=>1, clearTimeout(){},
      setInterval:(cb,ms)=>{assert.equal(ms,60_000);events.interval=cb;}
    }
  });
  return {
    document,prompt,message,navigation,requests,actions,
    async probe(next,{hidden=false,fail=false,event='focus'}={}){
      clock+=3500;
      payload={revision:next};document.hidden=hidden;offline=fail;
      await events[event]();
    },
    screen(screen){game.dataset.screen=screen;observe();}
  };
}

test('up-to-date, offline and background games do not show a notice or reload',async()=>{
  const b=fixture();await turn();
  assert.equal(b.prompt.hidden,true);
  assert.equal(b.requests[0][1],'no-store');
  assert.match(b.requests[0][0],/\/games\/chupu\/version\.json\?check=10000$/);
  await b.probe(second,{hidden:true,event:'interval'});
  assert.equal(b.requests.length,1);
  await b.probe(second,{fail:true});
  assert.equal(b.prompt.hidden,true);
  await b.probe('invalid');
  assert.equal(b.prompt.hidden,true);
  assert.deepEqual(b.navigation,[]);
});

test('a notice responds to the current game; later suppresses only that version',async()=>{
  const b=fixture({remote:second});await turn();
  assert.equal(b.prompt.hidden,false);
  assert.equal(b.message.textContent,'有新版本。');
  b.screen('play');
  assert.match(b.message.textContent,/结束当前对局/);
  assert.deepEqual(b.navigation,[]);
  b.actions.later();
  assert.equal(b.prompt.hidden,true);
  await b.probe(second);
  assert.equal(b.prompt.hidden,true);
  await b.probe(third);
  assert.equal(b.prompt.hidden,false);
  b.actions.apply();
  const target=new URL(b.navigation[0]);
  assert.equal(target.pathname,'/games/chupu/');
  assert.equal(target.searchParams.get('keep'),'1');
  assert.equal(target.searchParams.get('v'),third);
  assert.ok(target.searchParams.has('fresh'));
});

test('raw local files and ending demos do not start an update check',async()=>{
  for(const b of [fixture({loaded:'dev'}),fixture({href:'https://example.test/games/chupu/?preview=ending'})]){
    await turn();
    assert.equal(b.requests.length,0);
    assert.equal(b.prompt.hidden,true);
  }
});
