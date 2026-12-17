// Offline deterministic simulation. No real media decoder or YouTube network.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/player.js','utf8');
const popup=fs.readFileSync(__dirname+'/popup.js','utf8');
const KEY='soloaudio.tab.v3',RESUME='soloaudio.resume.v3';
function setup(mode='audio',opts={},storage=new Map()){
  if(mode!==null)storage.set(KEY,JSON.stringify({mode,lite:true}));
  let url=new URL(opts.url||'https://www.youtube.com/watch?v=a'),reloads=0,clock=0,seq=0,reads=0,calls=0,quality=opts.quality||'hd720';
  const timers=new Map(),events=new Map(),listeners=new Map();
  const add=(m,n,f)=>{if(!m.has(n))m.set(n,new Set());m.get(n).add(f)};
  const del=(m,n,f)=>m.get(n)?.delete(f);
  const emit=(m,n,e)=>{for(const f of [...(m.get(n)||[])])f(e)};
  function makeVideo(){const v={paused:!!opts.paused,ended:false,seeking:false,readyState:opts.stall?0:4,currentTime:0,duration:300,videoWidth:opts.video?1280:0,videoHeight:opts.video?720:0,getVideoPlaybackQuality:()=>({totalVideoFrames:opts.noCounter?undefined:(opts.video||opts.frameOnly)?Math.floor(v.currentTime*30):0}),pause(){this.paused=true;}};return v}
  let v=makeVideo();
  const p={querySelector:()=>opts.noVideo?null:v,classList:{contains:()=>!!opts.ad},getVideoData:()=>({video_id:opts.stale?'other':url.searchParams.get('v'),isLive:!!opts.live}),getAvailableQualityLevels:()=>opts.levels||['hd720','small','tiny'],getPlaybackQuality:()=>quality,setPlaybackQualityRange(a,b){calls++;if(!opts.ignoreQuality && calls>(opts.ignoreQualityCalls||0))quality=a;emit(listeners,'onPlaybackQualityChange',a)},addEventListener(n,f){add(listeners,n,f)},removeEventListener(n,f){del(listeners,n,f)}};
  if(opts.legacy){delete p.setPlaybackQualityRange;p.setPlaybackQuality=a=>{calls++;quality=a;}}
  const root={dataset:{}},document={readyState:opts.ready?'complete':'loading',documentElement:root,getElementById:()=>opts.noPlayer?null:p,addEventListener(n,f){add(events,n,f)},removeEventListener(n,f){del(events,n,f)}};
  const location={get href(){return url.href},get pathname(){return url.pathname},reload(){reloads++;if(opts.reloadThrows)throw Error('reload')}};
  const ss={getItem:k=>{reads++;if(opts.storageBlocked)throw Error('denied');return storage.get(k)||null},setItem:(k,x)=>{if(opts.writeBlocked)throw Error('denied');storage.set(k,x)},removeItem:k=>storage.delete(k)};
  const ctx=vm.createContext({URL,Date,document,location,window:{},sessionStorage:ss,setTimeout(fn,delay){timers.set(++seq,{fn,at:clock+delay});return seq},clearTimeout(n){timers.delete(n)}});
  if(opts.existingHook)vm.runInContext("Object.defineProperty(Object.prototype,'audio_only',{value:'external',configurable:true})",ctx);
  vm.runInContext(src,ctx);if(!opts.ready)emit(events,'DOMContentLoaded',{});
  return {storage,root,p,opts,ctx,get v(){return v},get reads(){return reads},get reloads(){return reloads},get calls(){return calls},get quality(){return quality},get timers(){return timers.size},get listenerCount(){return [...events.values()].reduce((n,s)=>n+s.size,0)},get status(){return root.dataset.saStatus},hook:()=>vm.runInContext('({}).audio_only',ctx),descriptor:()=>vm.runInContext("Object.getOwnPropertyDescriptor(Object.prototype,'audio_only')",ctx),advance(ms=2000){clock+=ms;if(!v.paused&&!v.seeking&&!opts.stall)v.currentTime+=ms/1000;const batch=[...timers];for(const [k,t] of batch)if(t.at<=clock&&timers.delete(k))t.fn()},emit(n){emit(events,n,{type:n,target:v})},drift(){quality='hd720';emit(listeners,'onPlaybackQualityChange',quality)},navigate(next){emit(events,'yt-navigate-start',{});url=new URL(next.startsWith('https:')?next:'https://www.youtube.com/watch?v='+next);emit(events,'yt-navigate-finish',{})},replace(){v=makeVideo();return v;}};
}
let n=0;function test(name,fn){fn();n++;console.log('PASS '+name)}
const ticks=(a,num=12)=>{for(let i=0;i<num;i++)a.advance()};
test('default normal: no hook, listeners, timers, CSS state',()=>{const a=setup(null);assert.equal(a.hook(),undefined);assert.equal(a.timers,0);assert.equal(a.listenerCount,0);assert.equal(a.status,undefined)});
test('normal remains clean when storage denied',()=>{const a=setup(null,{storageBlocked:true});assert.equal(a.descriptor(),undefined);assert.equal(a.listenerCount,0)});
test('audio hook is nonenumerable and supports ordinary own assignment',()=>{const a=setup();assert.equal(a.hook(),'1');assert.equal(a.descriptor().enumerable,false);assert.equal(vm.runInContext("(()=>{let x={};x.audio_only='0';return x.audio_only})()",a.ctx),'0')});
test('hot getter performs zero storage reads',()=>{const a=setup();const before=a.reads;vm.runInContext('for(let i=0;i<10000;i++)({}).audio_only',a.ctx);assert.equal(a.reads,before)});
test('audio evidence needs time advance; no steady-state timer',()=>{const a=setup();assert.equal(a.status,'pending');a.advance();assert.equal(a.status,'audio-observed');assert.equal(a.timers,0);a.emit('playing');assert.equal(a.timers,0)});
test('missing frame counter never confirms audio',()=>{const a=setup('audio',{noCounter:true});a.advance();assert.equal(a.status,'audio-unconfirmed');assert.equal(a.reloads,0)});
test('video dimensions trigger one reload; sticky fallback across playlist',()=>{const a=setup('audio',{video:true});a.advance();assert.equal(a.reloads,1);assert.equal(a.descriptor(),undefined);ticks(a);assert.equal(a.reloads,1);const b=setup(null,{video:true},a.storage);assert.equal(b.quality,'tiny');assert.equal(b.descriptor(),undefined);b.navigate('b');assert.equal(b.reloads,0);assert.equal(b.quality,'tiny')});
test('increasing frames alone trigger fallback',()=>{const a=setup('audio',{frameOnly:true});a.advance();assert.equal(a.reloads,1)});
test('independent tab has normal mode',()=>{setup();assert.equal(setup(null).hook(),undefined)});
test('existing property is not overwritten',()=>{const a=setup('audio',{existingHook:true});assert.equal(a.hook(),'external');assert.equal(a.quality,'tiny');assert.equal(a.reloads,0)});
test('externally replaced hook is not deleted',()=>{const a=setup();vm.runInContext("Object.defineProperty(Object.prototype,'audio_only',{value:'site',configurable:true})",a.ctx);a.advance();assert.equal(a.hook(),'site');assert.equal(a.reloads,1)});
test('live route avoids hook and reload',()=>{const a=setup('audio',{url:'https://www.youtube.com/live/abc'});assert.equal(a.hook(),undefined);assert.equal(a.reloads,0);assert.equal(a.quality,'tiny')});
test('live watch auto-recovers only once',()=>{const a=setup('audio',{live:true});assert.equal(a.reloads,1);const b=setup(null,{live:true},a.storage);assert.equal(b.reloads,0);assert.equal(b.quality,'tiny')});
test('home to watch SPA and back resets evidence',()=>{const a=setup('audio',{url:'https://www.youtube.com/'});assert.equal(a.hook(),undefined);assert.equal(a.timers,0);a.navigate('b');assert.equal(a.hook(),'1');a.advance();assert.equal(a.status,'audio-observed');a.navigate('https://www.youtube.com/');assert.equal(a.hook(),undefined);assert.equal(a.timers,0)});
test('stale SPA player data does not trigger video fallback',()=>{const a=setup('audio',{stale:true,video:true});ticks(a);assert.equal(a.reloads,0);assert.equal(a.status,'audio-unconfirmed');a.opts.stale=false;a.emit('playing');a.advance();assert.equal(a.reloads,1)});
test('ad is not mistaken for failed audio; after ad rechecks',()=>{const a=setup('audio',{ad:true,video:true});ticks(a);assert.equal(a.reloads,0);assert.equal(a.status,'ad');a.opts.ad=false;a.v.videoWidth=a.v.videoHeight=0;a.opts.video=false;a.emit('playing');a.advance();assert.equal(a.status,'audio-observed')});
test('paused and seeking never cause a recovery',()=>{const a=setup('audio',{paused:true,stall:true});ticks(a);assert.equal(a.reloads,0);assert.equal(a.timers,0);a.v.paused=false;a.v.seeking=true;a.emit('seeking');ticks(a);assert.equal(a.reloads,0)});
test('initial stall has bounded fallback',()=>{const a=setup('audio',{stall:true});ticks(a);assert.equal(a.reloads,1);assert.equal(JSON.parse(a.storage.get(KEY)).fallback,'stall')});
test('temporary wait after verified audio does not reload',()=>{const a=setup();a.advance();a.v.readyState=1;a.emit('waiting');ticks(a);assert.equal(a.reloads,0);assert.equal(a.timers,0)});
test('actual error even if paused triggers recovery',()=>{const a=setup('audio',{paused:true});a.emit('error');assert.equal(a.reloads,1)});
test('blocked storage does not enter reload loop',()=>{const a=setup('audio',{video:true,writeBlocked:true});a.advance();assert.equal(a.reloads,0);assert.equal(a.hook(),undefined);assert.equal(a.quality,'tiny')});
test('failed reload degrades locally',()=>{const a=setup('audio',{video:true,reloadThrows:true});a.advance();assert.equal(a.reloads,1);assert.equal(a.quality,'tiny');ticks(a);assert.equal(a.reloads,1)});
test('quality lower drift: eight attempts maximum per video',()=>{const a=setup('low');assert.equal(a.quality,'tiny');a.drift();assert.equal(a.quality,'tiny');for(let i=0;i<20;i++)a.drift();assert.equal(a.calls,8);assert.equal(a.status,'low-unconfirmed');assert.equal(a.timers,0)});
test('does not invent unsupported 144p quality',()=>{const a=setup('low',{levels:['hd720','medium']});assert.equal(a.quality,'medium');assert.equal(a.calls,1)});
test('unknown quality list does not issue a request; bounded retries',()=>{const a=setup('low',{levels:[]});ticks(a);assert.equal(a.calls,0);assert.equal(a.timers,0);assert.equal(a.status,'low-unconfirmed')});
test('quality fallback supports older setter',()=>{const a=setup('low',{legacy:true});assert.equal(a.quality,'tiny');assert.equal(a.status,'low-active')});
test('late player appearance gets detected',()=>{const a=setup('low',{noPlayer:true});a.advance();a.opts.noPlayer=false;a.advance();assert.equal(a.quality,'tiny');assert.equal(a.timers,0)});
test('ad does not force quality',()=>{const a=setup('low',{ad:true});assert.equal(a.calls,0);a.opts.ad=false;a.emit('playing');assert.equal(a.quality,'tiny')});
test('new video element invalidates old evidence',()=>{const a=setup();a.advance();a.opts.video=true;a.replace();a.emit('playing');a.advance();assert.equal(a.reloads,1)});
test('normal restores position and pause exactly once',()=>{const s=new Map([[RESUME,JSON.stringify({id:'a',time:42,paused:true,at:Date.now()})]]);const a=setup(null,{},s);assert.equal(a.v.currentTime,42);assert.equal(a.v.paused,true);assert.equal(a.timers,0);assert.equal(a.listenerCount,0);assert.equal(s.has(RESUME),false)});
test('position restoration deferred through ad',()=>{const s=new Map([[RESUME,JSON.stringify({id:'a',time:42,paused:false,at:Date.now()})]]);const a=setup(null,{ad:true},s);assert.equal(a.v.currentTime,0);a.opts.ad=false;a.emit('playing');assert.equal(a.v.currentTime,42);assert.equal(a.listenerCount,0)});
test('wrong video or expired position ignored',()=>{for(const r of [{id:'b',time:42,at:Date.now()},{id:'a',time:42,at:Date.now()-100000}]){const a=setup(null,{},new Map([[RESUME,JSON.stringify(r)]]));assert.equal(a.v.currentTime,0);assert.equal(a.listenerCount,0)}});
test('immediate DOM readiness keeps computed status',()=>{const a=setup('low',{ready:true});assert.equal(a.status,'low-active')});
// Test the real self-contained popup injection functions in the same VM.
function popupFns(a){vm.runInContext(popup.slice(popup.indexOf('function getState()'),popup.indexOf('async function run(')),a.ctx)}
test('popup stores mode and playback position without external state',()=>{const a=setup(null);popupFns(a);a.v.currentTime=12;const result=vm.runInContext("setState('audio',true,location.href)",a.ctx);assert.equal(result.ok,true);assert.equal(JSON.parse(a.storage.get(KEY)).mode,'audio');assert.equal(JSON.parse(a.storage.get(RESUME)).time,12)});
test('popup refuses stale navigation',()=>{const a=setup(null);popupFns(a);assert.equal(vm.runInContext("setState('audio',true,'https://www.youtube.com/watch?v=wrong').ok",a.ctx),false);assert.equal(a.storage.has(KEY),false)});
test('popup normal clears sticky fallback',()=>{const a=setup(null,{},new Map([[KEY,JSON.stringify({mode:'audio',fallback:'video'})]]));popupFns(a);assert.equal(vm.runInContext("setState('normal',true,location.href).ok",a.ctx),true);assert.equal(a.storage.has(KEY),false)});
test('popup does not save ad position',()=>{const a=setup(null,{ad:true});popupFns(a);a.v.currentTime=12;assert.equal(vm.runInContext("setState('low',false,location.href).ok",a.ctx),true);assert.equal(a.storage.has(RESUME),false)});
test('popup detects saved mode not yet applied',()=>{const a=setup('audio');popupFns(a);vm.runInContext("setState('normal',false,location.href)",a.ctx);assert.equal(vm.runInContext('getState().status',a.ctx),'reload-required')});
test('popup reports applied audio mode',()=>{const a=setup();popupFns(a);a.advance();assert.equal(vm.runInContext('getState().status',a.ctx),'audio-observed')});
test('quality request ignored at startup is retried without another event',()=>{
  const a=setup('low',{ignoreQualityCalls:1});
  assert.equal(a.quality,'hd720'); assert.equal(a.calls,1);
  a.advance(); assert.equal(a.calls,2); assert.equal(a.quality,'tiny');
  assert.equal(a.status,'low-active'); assert.equal(a.timers,0);
});
test('silent quality refusals stop at eight attempts',()=>{
  const a=setup('low',{ignoreQuality:true});
  ticks(a,20); assert.equal(a.calls,8); assert.equal(a.timers,0);
  assert.equal(a.status,'low-unconfirmed'); assert.equal(a.reloads,0);
});
test('no retry while an ad or pause interrupts the initial request',()=>{
  for(const kind of ['ad','pause']){
    const a=setup('low',{ignoreQualityCalls:1});
    if(kind==='ad') a.opts.ad=true; else {a.v.paused=true;a.emit('pause');}
    ticks(a,12); assert.equal(a.calls,1); assert.equal(a.timers,0);
    a.opts.ad=false;a.v.paused=false;a.emit('playing');
    assert.equal(a.quality,'tiny'); assert.equal(a.timers,0);
  }
});
console.log(`${n} tests passed (simulated media and popup functions).`);
