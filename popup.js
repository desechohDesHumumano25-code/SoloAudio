'use strict';
const $ = id => document.getElementById(id);
let tab, initial;
// Functions injected in MAIN must be self-contained (Chrome serializes the function body).
function getState() {
  let cfg={}; try { cfg=JSON.parse(sessionStorage.getItem('soloaudio.tab.v3'))||{}; } catch {}
  const ds=document.documentElement.dataset, p=document.getElementById('movie_player'),v=p?.querySelector('video');
  let quality=null; try { quality=p?.getPlaybackQuality?.()??null; } catch {}
  const mode=['audio','low'].includes(cfg.mode)?cfg.mode:'normal';
  const applied=ds.saRequested||'normal';
  return {mode,lite:mode!=='normal'&&!!cfg.lite,status:applied!==mode?'reload-required':(ds.saStatus||'normal'),reason:ds.saReason||cfg.fallback||'',quality,paused:v?.paused};
}
function setState(mode,lite,expectedUrl) {
  if (location.href!==expectedUrl) return {ok:false,reason:'stale'};
  if (!['audio','low','normal'].includes(mode)) return {ok:false,reason:'invalidMode'};
  const key='soloaudio.tab.v3',resume='soloaudio.resume.v3';
  const p=document.getElementById('movie_player'),v=p?.querySelector('video'),id=new URL(location.href).searchParams.get('v');
  let d={},r={}; try {d=p?.getVideoData?.()||{};r=p?.getPlayerResponse?.()||window.ytInitialPlayerResponse||{};}catch{}
  const matching=!d.video_id||d.video_id===id;
  const live=(matching&&(d.isLive||d.isLiveNow))||(r.videoDetails?.videoId===id&&(r.videoDetails?.isLive||r.microformat?.playerMicroformatRenderer?.liveBroadcastDetails?.isLiveNow));
  try {
    sessionStorage.removeItem(resume);
    if (location.pathname==='/watch'&&id&&v&&matching&&!live&&!p?.classList.contains('ad-showing')&&!p?.classList.contains('ad-interrupting')&&Number.isFinite(v.currentTime)&&v.currentTime>=0) {
      sessionStorage.setItem(resume,JSON.stringify({id,time:v.currentTime,paused:v.paused,at:Date.now()}));
    }
    if(mode==='normal') sessionStorage.removeItem(key); else sessionStorage.setItem(key,JSON.stringify({mode,lite:!!lite}));
    return {ok:true};
  } catch {return {ok:false,reason:'storage'};}
}
async function run(func,args=[]) {
  const result=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func,args});
  if (!result?.length) throw new Error('tabUnavailable');
  return result[0].result;
}
const reasons=['live','video','stall','error','hook'];
let language='es', custom=null, readError=null, applyError=null, feedback=null;
try{custom=SoloLang.validate(JSON.parse(localStorage.getItem('solo-language-pack')||'null'));const saved=localStorage.getItem('solo-language');if(saved==='en'||saved==='custom'&&custom)language=saved;}catch{}
const t=key=>SoloLang.phrase(language,key,custom);
function selected(){return document.querySelector('input[name="mode"]:checked').value;}
function update(){
  const mode=selected(); $('lite').disabled=mode==='normal';
  const same=initial&&mode===initial.mode&&(mode==='normal'||$('lite').checked===initial.lite);
  const retry=same&&(initial.status==='reload-required'||(mode!=='normal'&&(initial.reason||['audio-unconfirmed','low-unconfirmed','manual'].includes(initial.status))));
  $('apply').disabled=!!same&&!retry;
  $('apply').textContent=t(retry?'retry':same?'same':'apply');
}
function render(){
  document.documentElement.lang=language==='en'?'en':'es';
  $('lang').options[2].hidden=!custom;
  $('lang').value=language;
  for(const e of document.querySelectorAll('[data-t]'))e.textContent=t(e.dataset.t);
  let status=t('checking');
  if(applyError)status=t('applyFailed')+(SoloLang.known(applyError)?' '+t(applyError):'');
  else if(readError)status=t(SoloLang.known(readError)?readError:'readFailed');
  else if(initial){
    let key=initial.status==='normal'?'normalStatus':initial.status;
    status=t(SoloLang.known(key)?key:'pending')+
      (initial.reason?' · '+t(reasons.includes(initial.reason)?initial.reason:'recovery'):'')+
      (initial.quality?' · '+t('quality')+': '+initial.quality:'')+
      (initial.paused?' · '+t('paused'):'');
  }
  $('status').textContent=status;
  $('lang-status').hidden=!feedback;
  $('lang-status').textContent=feedback?t(feedback):'';
  update();
}
function saveLanguage(){try{localStorage.setItem('solo-language',language);if(custom)localStorage.setItem('solo-language-pack',JSON.stringify(custom));}catch{}}
async function init(){
  try {
    [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.url||new URL(tab.url).origin!=='https://www.youtube.com'){readError='needYoutube';$('open').hidden=false;render();return;}
    initial=await run(getState);
    const mode=['audio','low','normal'].includes(initial.mode)?initial.mode:'normal';
    document.querySelector(`input[value="${mode}"]`).checked=true;
    $('lite').checked=initial.lite; $('modes').disabled=false;
  }catch(e){readError=SoloLang.known(e.message)?e.message:'readFailed';}
  render();
}
$('lang').addEventListener('change',()=>{
  const pick=$('lang').value;if(!['es','en'].includes(pick)&&!(pick==='custom'&&custom))return;
  language=pick;feedback=null;saveLanguage();render();
});
$('import').addEventListener('click',()=>$('pack').click());
$('pack').addEventListener('change',async()=>{
  const file=$('pack').files?.[0];$('pack').value='';if(!file)return;
  try{
    if(file.size>16384)throw new Error();
    const pack=SoloLang.validate(JSON.parse(await file.text()));if(!pack)throw new Error();
    custom=pack;language='custom';feedback='loaded';saveLanguage();
  }catch{feedback='badPack';}
  render();
});
$('modes').addEventListener('change',update);
$('apply').addEventListener('click',async()=>{
  const mode=selected(),lite=mode!=='normal'&&$('lite').checked;
  $('modes').disabled=true;
  try {
    const result=await run(setState,[mode,lite,tab.url]);
    if(!result?.ok)throw new Error(result?.reason||'notSaved');
    await chrome.tabs.reload(tab.id);window.close();
  }catch(e){applyError=e.message;$('modes').disabled=false;render();}
});
$('open').addEventListener('click',()=>chrome.tabs.create({url:'https://www.youtube.com/'}));
render();
init();
