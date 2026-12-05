const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.resolve(__dirname,'../..',f),'utf8');
const client=read('assets/js/site-release.js');
const worker=read('_plugins/site-cache-layer.js');
const oldRev='0123456789abcdef',newRev='abcdef0123456789';
async function idle(){await new Promise(resolve=>setImmediate(resolve));}
function page({url='https://site.test/labs/?keep=1#web', stamp=oldRev,latest={revision:oldRev,issued:10}, hidden=false, warning='' }={}){
 let time=50_000,navigate, clean, monitor,inter,probe;const events={}, nodeEvents=new Map();
 const node=()=>({
   events:{},children:[],hidden:false,textContent:'',setAttribute(){},
   addEventListener(n,f){this.events[n]=f;},append(...xs){this.children.push(...xs);}
 });
 const root={getAttribute(){return warning;}};
 const body=node(),loc={href:url,origin:new URL(url).origin,replace(h){navigate=h;}};
 const document={hidden,documentElement:root,body,createElement:node,
   querySelector:()=>({content:stamp,dataset:{issued:'10',manifest:'/site-release.json',worker:'/sw.min.js'}}),
   addEventListener(n,f){events[n]=f;}
 };
 vm.runInNewContext(client,{
  document,URL,AbortController,location:loc,navigator:{},setTimeout:()=>0,clearTimeout:()=>{},
  setInterval(fn){inter=fn;},Date:{now:()=>time},history:{replaceState(a,b,h){clean=h;}},
  window:{addEventListener(n,f){events[n]=f;}},
  MutationObserver:class{constructor(fn){monitor=fn;}observe(){}},
  fetch:async(u,o)=>{probe=[String(u),o.cache];if(!latest)throw Error('offline');return {ok:true,json:async()=>latest};}
 });
 return {notice:body.children[0],navigate:()=>navigate,clean:()=>clean,probe:()=>probe,events,
  set(value){latest=value;time+=4000;}, warn(value){warning=value;monitor();},
  tick(){return inter();},visible(){document.hidden=false;return events.visibilitychange();}};
}
test('detects a shared release across Labs, Games, and an article',async()=>{
 for(const route of ['/labs/','/games/','/posts/entry/','/games/senet/']){
  const f=page({url:'https://site.test'+route,latest:{revision:newRev,issued:20}});
  await idle();assert.equal(f.notice.hidden,false);
  assert.match(f.probe()[0],/^https:\/\/site.test\/site-release.json\?check=/);
  assert.equal(f.probe()[1],'no-store');
  assert.equal(f.navigate(),undefined);
 }
});
test('preserves route and query, ignores stale releases, and dismisses only that release',async()=>{
 const f=page();await idle();assert.equal(f.notice.hidden,true);
 f.set({revision:newRev,issued:9});await f.tick();assert.equal(f.notice.hidden,true);
 f.set({revision:newRev,issued:20});await f.events.focus();assert.equal(f.notice.hidden,false);
 f.notice.children[1].events.click();assert.equal(f.notice.hidden,true);
 f.set({revision:newRev,issued:20});await f.tick();assert.equal(f.notice.hidden,true);
 f.set({revision:'ffabef0123456789',issued:30});await f.tick();assert.equal(f.notice.hidden,false);
 f.notice.children[2].events.click();
 const h=new URL(f.navigate());assert.equal(h.pathname,'/labs/');assert.equal(h.searchParams.get('keep'),'1');
 assert.ok(h.searchParams.has('site_refresh'));assert.equal(h.hash,'#web');
});
test('keeps the game intact offline or until confirming an unsaved warning',async()=>{
 const f=page({hidden:true,latest:null});await idle();assert.equal(f.probe(),undefined);
 await f.visible();assert.equal(f.notice.hidden,true);
 f.set({revision:newRev,issued:20});await f.events.online();f.warn('刷新会结束当前对局。');
 assert.match(f.notice.children[0].textContent,/结束当前对局/);
 f.notice.children[2].events.click();assert.equal(f.navigate(),undefined);
 assert.equal(f.notice.children[2].textContent,'仍然刷新');
 f.notice.children[2].events.click();assert.ok(f.navigate());
 const g=page({url:'https://site.test/labs/?site_refresh=xyz&x=1#tab'});
 await idle();assert.equal(g.clean(),'https://site.test/labs/?x=1#tab');
});
function cacheFixture({offline=false,response=null}={}){
 const saved=[],requests=[],stored={kind:'old'},listeners={};
 const self={registration:{scope:'https://site.test/'},location:{origin:'https://site.test'},addEventListener(n,f){listeners[n]=f;}};
 vm.runInNewContext(worker,{self,URL,Response,swconf:{purge:false,cacheName:'test'},
  caches:{match:async()=>stored,open:async()=>({put:async(k,v)=>saved.push([k,v])})},
  fetch:async(req,opts)=>{requests.push(opts.cache);if(offline)throw Error('offline');return response||
    {ok:true,redirected:false,status:200,kind:'new',clone(){return this;} };}
 });
 function dispatch(url,mode='navigate',destination='document'){
  let result,stopped=false;
  listeners.fetch({request:{url,mode,destination,method:'GET',headers:{has:()=>false}},
   respondWith(x){result=x;},stopImmediatePropagation(){stopped=true;}});
  return {result,stopped};
 }
 return {dispatch,saved,requests};
}
test('navigation is network first and can still read a cached page offline',async()=>{
 const f=cacheFixture(),r=f.dispatch('https://site.test/labs/?site_refresh=abc&keep=1');
 assert.equal(r.stopped,true);assert.equal((await r.result).kind,'new');
 assert.deepEqual(f.requests,['no-cache']);
 assert.equal(f.saved[0][0],'https://site.test/labs/?keep=1');
 const offline=cacheFixture({offline:true});
 assert.equal((await offline.dispatch('https://site.test/labs/').result).kind,'old');
});
test('manifest is never cached; unrelated files pass through',async()=>{
 const f=cacheFixture(),r=f.dispatch('https://site.test/site-release.json?check=1','cors','');
 assert.equal(r.stopped,true);await r.result;assert.deepEqual(f.requests,['no-store']);assert.equal(f.saved.length,0);
 assert.equal(f.dispatch('https://site.test/image.webp','cors','image').stopped,false);
 assert.equal(f.dispatch('https://elsewhere.test/page').stopped,false);
});
