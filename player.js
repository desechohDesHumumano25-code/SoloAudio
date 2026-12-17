(() => {
  'use strict';
  const KEY = 'soloaudio.tab.v3', RESUME = 'soloaudio.resume.v3';
  const safe = (fn, fallback = null) => { try { return fn(); } catch { return fallback; } };
  const read = k => safe(() => JSON.parse(sessionStorage.getItem(k)), null);
  const write = (k, v) => safe(() => { sessionStorage.setItem(k, JSON.stringify(v)); return true; }, false);
  const remove = k => safe(() => sessionStorage.removeItem(k));
  const cfg = read(KEY) || {};
  const requested = ['audio','low'].includes(cfg.mode) ? cfg.mode : 'normal';
  let fallback = requested === 'audio' && typeof cfg.fallback === 'string' ? cfg.fallback : '';
  const id = () => new URL(location.href).searchParams.get('v') || '';
  const watch = () => location.pathname === '/watch' && !!id();
  const liveRoute = () => location.pathname === '/live' || location.pathname.startsWith('/live/');
  const supported = () => watch() || liveRoute();
  const p = () => document.getElementById('movie_player');
  const media = player => player?.querySelector('video');
  const ad = player => !!(player?.classList?.contains('ad-showing') || player?.classList?.contains('ad-interrupting'));
  const data = player => safe(() => player?.getVideoData?.()) || {};
  const matching = player => { const d = data(player); return !id() || !d.video_id || d.video_id === id(); };
  function live(player) {
    if (liveRoute()) return true;
    const d = data(player), r = safe(() => player?.getPlayerResponse?.()) || window.ytInitialPlayerResponse;
    return (matching(player) && (d.isLive === true || d.isLiveNow === true)) ||
      (!!id() && r?.videoDetails?.videoId === id() && (r.videoDetails.isLive === true || r.microformat?.playerMicroformatRenderer?.liveBroadcastDetails?.isLiveNow === true));
  }
  // Position restoration is one-shot and only for the same non-live video.
  let pendingResume = read(RESUME);
  function restore(player, v) {
    if (!pendingResume) return;
    const r = pendingResume;
    if (!watch() || r.id !== id() || Date.now() - r.at > 90000 || !Number.isFinite(r.time) || r.time < 0) { pendingResume = null; remove(RESUME); return; }
    if (!v || v.readyState < 1 || ad(player) || !matching(player) || live(player)) return;
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;
    pendingResume = null; remove(RESUME);
    safe(() => { if (Math.abs(v.currentTime - r.time) > 0.5 && r.time < v.duration) v.currentTime = r.time; if (r.paused && !v.paused) v.pause(); });
  }
  function save(player, v) {
    if (watch() && v && !ad(player) && matching(player) && !live(player) && Number.isFinite(v.currentTime) && v.currentTime >= 0) {
      return write(RESUME, {id:id(), time:v.currentTime, paused:v.paused, at:Date.now()});
    }
    remove(RESUME); return false;
  }
  // Normal mode adds no hook, CSS state, timer or active listener except a bounded resume.
  if (requested === 'normal') {
    if (pendingResume) {
      const resume = () => { restore(p(), media(p())); if (!pendingResume) cleanup(); };
      const cleanup = () => { clearTimeout(expiry); for (const e of ['loadedmetadata','playing','yt-navigate-finish']) document.removeEventListener(e,resume,true); };
      const expiry = setTimeout(()=>{pendingResume=null;remove(RESUME);cleanup();},90000);
      for (const e of ['loadedmetadata','playing','yt-navigate-finish']) document.addEventListener(e,resume,true);
      resume();
    }
    return;
  }
  let hook = null, reloading = false, navigating = false;
  if (requested === 'audio' && !fallback && liveRoute()) fallback='live';
  // One read from storage at startup; the getter does not parse storage, inspect DOM, or allocate objects.
  // Non-enumerable inherited property only in opted-in documents. This is NOT a public YouTube API.
  if (requested === 'audio' && !fallback) {
    try {
      if (!Object.getOwnPropertyDescriptor(Object.prototype,'audio_only')) {
        hook = function () { return !fallback && !reloading && location.pathname === '/watch' ? '1' : undefined; };
        Object.defineProperty(Object.prototype,'audio_only',{
          configurable:true, enumerable:false, get:hook,
          set(value) { Object.defineProperty(this,'audio_only',{value,writable:true,enumerable:true,configurable:true}); }
        });
      }
    } catch { hook = null; }
    if (!hook) fallback = 'hook';
  }
  function dropHook() {
    if (hook && safe(() => Object.getOwnPropertyDescriptor(Object.prototype,'audio_only')?.get) === hook) safe(() => delete Object.prototype.audio_only);
    hook = null;
  }
  let timer = null, bound = null, video = null, route = '', baseline = null, attempts = 0, verified = false;
  let target = '', qualityTries = 0, busy = false, status = 'pending';
  const low = () => requested === 'low' || !!fallback;
  function show(next) {
    status = next;
    const d = document.documentElement?.dataset;
    if (!d) return;
    d.saMode = supported() ? (low()?'low':'audio') : 'normal';
    d.saRequested = requested; d.saStatus = next; d.saReason = fallback; d.saLite = cfg.lite && supported() ? 'on' : 'off';
  }
  function cancel() { if (timer !== null) clearTimeout(timer); timer = null; }
  function schedule(ms = 1800) { if (timer === null && !reloading && !navigating) timer = setTimeout(() => {timer=null; probe();},ms); }
  function recover(why) {
    if (reloading || low()) return;
    fallback = why; dropHook(); cancel();
    // Sticky for the entire tab: never reload once per song, never repeat automatically.
    if (!write(KEY,{mode:'audio',lite:!!cfg.lite,fallback:why})) { show('manual'); bind(p()); lower(p()); return; }
    save(p(),media(p())); reloading = true; show('recovering');
    try { location.reload(); } catch { reloading=false; show('manual'); bind(p()); lower(p()); }
  }
  const order = ['tiny','small','medium','large','hd720','hd1080','hd1440','hd2160','hd2880','highres'];
  function detach() { if (bound) safe(() => bound.removeEventListener('onPlaybackQualityChange',onQuality)); bound = null; }
  function bind(player) { if (!player || player === bound) return; detach(); bound=player; safe(() => player.addEventListener('onPlaybackQualityChange',onQuality)); }
  function lower(player) {
    if (!player || !low() || ad(player) || !matching(player) || busy || reloading) return;
    const levels = safe(() => player.getAvailableQualityLevels(),[]);
    const wanted = Array.isArray(levels) ? order.find(q => levels.includes(q)) : null;
    if (!wanted) { show('low-unconfirmed'); return; }
    const actual = safe(() => player.getPlaybackQuality());
    if (target === wanted && actual === wanted) { show('low-active'); return; }
    if (qualityTries >= 8) { show('low-unconfirmed'); return; }
    target=wanted; qualityTries++; busy=true;
    try {
      if (typeof player.setPlaybackQualityRange === 'function') player.setPlaybackQualityRange(wanted,wanted);
      else if (typeof player.setPlaybackQuality === 'function') player.setPlaybackQuality(wanted);
    } catch {} finally { busy=false; }
    show(safe(() => player.getPlaybackQuality()) === wanted ? 'low-active':'low-unconfirmed');
  }
  function onQuality() { if (!busy && !navigating && supported() && p()===bound) lower(bound); }
  function snapshot(v) {
    const frames = safe(() => v.getVideoPlaybackQuality().totalVideoFrames);
    return {time:v.currentTime, frames:Number.isFinite(frames)?frames:null, width:v.videoWidth, height:v.videoHeight};
  }
  function resetEvidence() { baseline=null; attempts=0; verified=false; }
  function probe() {
    if (reloading || navigating || !supported()) return;
    const player=p(), v=media(player);
    if (player && matching(player)) restore(player,v);
    if (!low() && live(player)) { recover('live'); return; }
    if (!low() && safe(() => Object.getOwnPropertyDescriptor(Object.prototype,'audio_only')?.get) !== hook) { recover('hook'); return; }
    if (v !== video) { video=v; resetEvidence(); qualityTries=0; target=''; }
    if (low()) {
      bind(player); lower(player);
      if ((!player || !target) && ++attempts < 6) schedule();
      else if (target && status === 'low-unconfirmed' && qualityTries < 8 &&
               v && !v.paused && !v.ended && !v.seeking && !ad(player) && matching(player)) schedule();
      return;
    }
    if (!v || !matching(player)) { if (++attempts < 6) schedule(); else show('audio-unconfirmed'); return; }
    if (ad(player)) { cancel(); resetEvidence(); show('ad'); return; }
    if (v.paused || v.ended || v.seeking) { cancel(); baseline=null; if (!verified) show('pending'); return; }
    if (verified) return; // no polling during steady playback
    if (v.readyState >= 2) {
      const now=snapshot(v);
      if (!baseline || now.time < baseline.time) baseline=now;
      else if (now.time-baseline.time >= 0.5) {
        const counted = now.frames !== null && baseline.frames !== null;
        if (now.width>0 || now.height>0 || (counted && now.frames>baseline.frames)) { recover('video'); return; }
        if (counted && now.frames===baseline.frames && now.width===0 && now.height===0) { verified=true; cancel(); show('audio-observed'); return; }
        show('audio-unconfirmed'); return;
      }
    } else baseline=null;
    if (++attempts < 8) schedule();
    else if (v.readyState < 2) recover('stall');
    else show('audio-unconfirmed');
  }
  function navigate() {
    if (reloading) return;
    const next=location.pathname+'?v='+id();
    if (navigating || next!==route) { route=next; navigating=false; cancel(); detach(); video=null; target=''; qualityTries=0; resetEvidence(); show(supported()?(low()?'low-unconfirmed':'pending'):'not-watch'); }
    probe();
  }
  function onMedia(e) {
    const player=p(), v=media(player);
    if (reloading || navigating || !supported() || e.target!==v) return;
    if (e.type==='pause' || e.type==='ended' || e.type==='seeking') { cancel(); baseline=null; return; }
    if (e.type==='loadedmetadata' || e.type==='playing' || e.type==='seeked' || e.type==='emptied' || e.type==='resize') {
      if (e.type!=='playing' || !verified || status==='ad') { cancel(); resetEvidence(); }
    }
    if (ad(player)) { cancel(); resetEvidence(); show('ad'); return; }
    if (e.type==='error') { if (!low() && !v.ended && matching(player)) recover('error'); return; }
    // Transient network stalls after verified playback are not a reason to reload.
    if (e.type==='waiting' && verified) return;
    probe();
  }
  document.addEventListener('yt-navigate-start',()=>{navigating=true;cancel();detach();});
  document.addEventListener('yt-navigate-finish',navigate);
  document.addEventListener('yt-page-data-updated',()=>{if(!navigating) navigate();});
  for (const e of ['loadedmetadata','playing','waiting','pause','error','resize','seeking','seeked','ended','emptied']) document.addEventListener(e,onMedia,true);
  show(supported()?(low()?'low-unconfirmed':'pending'):'not-watch');
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',navigate,{once:true}); else navigate();
})();
