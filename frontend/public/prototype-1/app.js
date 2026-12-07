const $ = (id) => document.getElementById(id);
const paths = {
  play:'<path d="m8 5 11 7-11 7Z"/>', pause:'<path d="M9 5v14M15 5v14"/>', x:'<path d="m6 6 12 12M18 6 6 18"/>',
  step:'<path d="m5 5 10 7-10 7ZM19 5v14"/>',forward:'<path d="m3 5 8 7-8 7Zm10 0 8 7-8 7Z"/>',reset:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  sliders:'<path d="M4 7h8m4 0h4M4 17h3m4 0h9"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  expand:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
  'volume-off':'<path d="m11 5-6 4H2v6h3l6 4V5Zm5 4 5 6m0-6-5 6"/>',volume:'<path d="m11 5-6 4H2v6h3l6 4V5Zm4 3a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  'arrow-right':'<path d="M4 12h16m-6-6 6 6-6 6"/>','arrow-up-right':'<path d="M6 18 18 6M6 6h12v12"/>',
  back:'<path d="m14 6-6 6 6 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',chart:'<path d="M4 4v16h16M8 15l4-5 4 2 4-6"/>'
};
function icon(name){return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]||paths.spark}</svg>`;}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const palettes=[['glacier','Glacier','#8cbcff','Graphite & ice blue. The original, with a softer edge.'],['sage','Sage','#b8d8a4','Forest charcoal & pale green. Grounded, gentle, understated.'],['ember','Ember','#efb18a','Warm black & apricot. A little warmth after dark.'],['iris','Iris','#c4b2f5','Ink & lavender. Quietly expressive.'],['pearl','Pearl','#28656c','Warm white & deep teal. An airy daytime alternative.']];
let settings={palette:'glacier',type:'modern',glass:55};
// Keep the selected Prototype 1 visual identity for this refinement.
$('palette-options').innerHTML=palettes.map(([id,name,color])=>`<button class="palette-option" data-palette="${id}" aria-label="${name} palette" aria-pressed="false"><i style="--swatch:${color}"></i>${name}</button>`).join('');
function applySettings(){document.body.dataset.palette=settings.palette;document.body.dataset.type=settings.type;document.documentElement.style.setProperty('--glass-opacity',String(1-settings.glass*.0032));document.documentElement.style.setProperty('--blur',`${8+settings.glass*.3}px`);$('palette-description').textContent=palettes.find(p=>p[0]===settings.palette)[3];document.querySelectorAll('.palette-option').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.palette===settings.palette)));document.querySelectorAll('.type-options button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===settings.type)));$('glass-range').value=settings.glass;$('glass-value').textContent=settings.glass<25?'Solid':settings.glass>75?'Airy':'Balanced';try{localStorage.setItem('matchlens-oncue-appearance',JSON.stringify(settings));}catch{}}
applySettings();
document.querySelectorAll('.palette-option').forEach(b=>b.onclick=()=>{settings.palette=b.dataset.palette;applySettings();});document.querySelectorAll('.type-options button').forEach(b=>b.onclick=()=>{settings.type=b.dataset.type;applySettings();});$('glass-range').oninput=e=>{settings.glass=Number(e.target.value);applySettings();};$('reset-appearance').onclick=()=>{settings={palette:'glacier',type:'modern',glass:55};applySettings();};
function appearance(open){$('appearance').hidden=!open;$('appearance-toggle').setAttribute('aria-expanded',String(open));if(open)$('close-appearance').focus();else $('appearance-toggle').focus();}
$('appearance-toggle').onclick=()=>appearance($('appearance').hidden);$('close-appearance').onclick=()=>appearance(false);
document.addEventListener('pointerdown',e=>{if(!$('appearance').hidden&&!$('appearance').contains(e.target)&&!$('appearance-toggle').contains(e.target))appearance(false);});
const action=(name,title,desc,target)=>`<button class="context-action" data-view="${target}">${icon(name)}<span>${title}${desc?`<small>${desc}</small>`:''}</span>${icon('arrow-right')}</button>`;
const back=`<button class="back-button" data-back="true">${icon('back')}Back</button>`;
const demo=window.MATCHLENS_DEMO;
const simulation={index:demo.deliveries.filter(d=>d.over<14).length,speed:1,playing:false,timer:null};
let inspectedIndex=null;
const escapeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function matchAt(index=simulation.index){
  const delivered=demo.deliveries.slice(0,index);
  const runs=delivered.reduce((n,d)=>n+d.runs,0), wickets=delivered.reduce((n,d)=>n+d.wickets.length,0);
  const balls=delivered.filter(d=>d.legal).length, remaining=Math.max(0,demo.overs*6-balls),needed=Math.max(0,demo.target-runs);
  return {runs,wickets,balls,remaining,needed,overs:`${Math.floor(balls/6)}.${balls%6}`,finished:needed===0||remaining===0||wickets>=10||index===demo.deliveries.length};
}
function equation(s=matchAt()){
  if(!s.needed)return `CSK win by ${10-s.wickets} wickets`;
  if(s.finished)return `Chase complete · ${s.runs}/${s.wickets}`;
  return `${s.needed} needed from ${s.remaining} ${s.remaining===1?'ball':'balls'}`;
}
function deliveryDescription(d){
  if(d.wickets.length)return `${d.wickets.join(', ')} dismissed. ${d.bowler} to ${d.batter}.`;
  if(d.extras.wides)return `${d.runs} wide${d.runs===1?'':'s'}. ${d.bowler} to ${d.batter}.`;
  if(d.extras.noballs)return `No-ball, ${d.runs} run${d.runs===1?'':'s'} in total. ${d.bowler} to ${d.batter}.`;
  const outcome=d.batterRuns===6?'Six':d.batterRuns===4?'Four':d.runs===0?'Dot ball':`${d.runs} run${d.runs===1?'':'s'}`;
  return `${outcome}. ${d.bowler} to ${d.batter}.`;
}
function latestContext(){
  const d=demo.deliveries[simulation.index-1];
  return d?deliveryDescription(d):'The chase is ready to begin. CSK’s revised target is 171 in 15 overs.';
}
const screens={
home:()=>`<h2>Match context</h2><p class="intro lead"><strong>${equation()}</strong>.</p><p class="intro">${escapeText(latestContext())}</p>${action('clock','What did I miss?','A short match recap','catchup')}${action('spark','Latest delivery','','moment')}${action('chart','Chase equation','','analysis')}`,
catchup:()=>{const s=matchAt(),start=Math.max(0,simulation.index-6),before=matchAt(start);return `${back}<div class="eyebrow">Match recap</div><h2>The chase so far</h2><p class="intro lead">CSK ${s.runs}/${s.wickets} after ${s.overs} overs.</p><div class="story-list"><div class="story-line"><small>Recent deliveries</small><p>${s.runs-before.runs} runs and ${s.wickets-before.wickets} wickets in the last ${simulation.index-start} deliveries.</p></div><div class="story-line"><small>Latest</small><p>${escapeText(latestContext())}</p></div><div class="story-line"><small>Now</small><p>${equation(s)}.</p></div></div><button class="primary-action" data-view="analysis">View chase equation ${icon('arrow-right')}</button><p class="detail-note">Recorded match data · local demo</p>`;},
moment:()=>{const index=inspectedIndex??simulation.index-1,d=demo.deliveries[index];if(!d)return `${back}<h2>Ready for the first ball</h2><p class="intro">Advance the simulator to explore a delivery.</p>`;const s=matchAt(index+1);return `${back}<div class="eyebrow">Delivery ${d.over}.${d.delivery}</div><h2>${d.wickets.length?'Wicket':d.extras.wides?'Wide':d.extras.noballs?'No-ball':d.batterRuns===6?'Six runs':d.batterRuns===4?'Four runs':d.runs===0?'Dot ball':`${d.runs} run${d.runs===1?'':'s'}`}</h2><p class="intro lead">${escapeText(deliveryDescription(d))}</p><p class="intro">CSK ${s.runs}/${s.wickets} after this delivery. ${equation(s)}.</p><button class="context-action" data-view="analysis">${icon('chart')}<span>View current chase equation</span>${icon('arrow-right')}</button><p class="detail-note">Match context only · footage continues unchanged</p>`;},
analysis:()=>{const s=matchAt();return `${back}<div class="eyebrow">Chase equation</div><h2>${equation(s)}</h2>${s.finished?'':`<div class="context-equation"><span><strong>${(s.needed/s.remaining*6).toFixed(2)}</strong><small>runs per over needed</small></span><span><strong>${s.remaining}</strong><small>balls remaining</small></span></div>`}<p class="intro">${s.finished?'The recorded chase has ended.':`CSK are ${s.runs}/${s.wickets} after ${s.overs} overs.`}</p><p class="detail-note">Revised target 171 in 15 overs (D/L) · recorded match data</p>`;}
};
let view='home';
let history=[];
function renderView(next,remember=true){
  if(remember && next!==view)history.push(view);
  const content=$('companion-content'),active=document.activeElement;
  const focusKey=content.contains(active)?active.dataset.view||(active.dataset.back?'back':active.tagName==='H2'?'heading':null):null;
  const scroll=content.scrollTop;view=next;content.innerHTML=screens[view]();
  content.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(view==='home'&&b.dataset.view==='moment')inspectedIndex=null;navigate(b.dataset.view);});
  content.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>navigate(history.pop()||'home',false));
  if(focusKey){const replacement=content.querySelector(focusKey==='back'?'[data-back]':focusKey==='heading'?'h2':`[data-view="${focusKey}"]`);if(replacement){if(focusKey==='heading')replacement.tabIndex=-1;replacement.focus({preventScroll:true});}}
  content.scrollTop=scroll;
}
function navigate(next,remember=true){renderView(next,remember);const heading=$('companion-content').querySelector('h2');heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}
let lensOpener=null;
function openLens(next=view,opener=$('lens-toggle')){lensOpener=opener;if(next!==view){history=next==='home'?[]:['home'];renderView(next,false);}else renderView(view,false);$('companion').hidden=false;$('watch-room').classList.add('is-open');$('lens-toggle').setAttribute('aria-expanded','true');$('invitation').hidden=true;$('close-companion').focus({preventScroll:true});if(matchMedia('(max-width:850px)').matches)$('companion').scrollIntoView({block:'start',behavior:'instant'});}
function closeLens(){$('companion').hidden=true;$('watch-room').classList.remove('is-open');$('lens-toggle').setAttribute('aria-expanded','false');const opener=lensOpener&&lensOpener.isConnected&&!lensOpener.closest('[hidden]')?lensOpener:$('lens-toggle');opener.focus({preventScroll:true});if(matchMedia('(max-width:850px)').matches)opener.scrollIntoView({block:'center',behavior:'instant'});}
$('lens-toggle').onclick=()=>$('companion').hidden?openLens():closeLens();$('close-companion').onclick=closeLens;$('show-insight').onclick=()=>{inspectedIndex=null;openLens('moment',$('trigger-moment'));};$('dismiss-insight').onclick=()=>{$('invitation').hidden=true;$('trigger-moment').focus();};$('trigger-moment').onclick=()=>{$('invitation').querySelector('.insight-dot+span').textContent='Explore the latest delivery.';$('invitation').hidden=false;$('show-insight').focus({preventScroll:true});};
document.addEventListener('keydown',e=>{if(e.target.matches('input,textarea,select')||e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='Escape'){if(!$('appearance').hidden)appearance(false);else if(!$('companion').hidden)closeLens();}if(e.key.toLowerCase()==='l'){$('companion').hidden?openLens():closeLens();}});
const video=$('broadcast');const time=n=>Number.isFinite(n)?`${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,'0')}`:'0:00';
async function togglePlayback(){try{if(video.paused)await video.play();else video.pause();}catch{$('video-error').hidden=false;}}
$('play').onclick=togglePlayback;$('center-play').onclick=togglePlayback;
function syncPlayback(){const playing=!video.paused;$('play').innerHTML=icon(playing?'pause':'play');$('play').setAttribute('aria-label',playing?'Pause demo footage':'Play demo footage');$('play').title=playing?'Pause footage':'Play footage';$('center-play').hidden=playing;}
function syncDuration(){$('duration').textContent=Number.isFinite(video.duration)?time(video.duration):'–:––';}
video.addEventListener('durationchange',syncDuration);video.addEventListener('loadeddata',syncDuration);
video.addEventListener('play',syncPlayback);video.addEventListener('pause',syncPlayback);video.addEventListener('loadedmetadata',()=>{$('duration').textContent=Number.isFinite(video.duration)?time(video.duration):'–:––';});video.addEventListener('timeupdate',()=>{const percent=video.duration?video.currentTime/video.duration*100:0;$('elapsed').textContent=time(video.currentTime);$('seek').value=percent;$('seek').style.setProperty('--progress',`${percent}%`);});video.addEventListener('error',()=>{$('video-error').hidden=false;});$('seek').oninput=e=>{if(Number.isFinite(video.duration))video.currentTime=Number(e.target.value)/100*video.duration;};$('mute').onclick=()=>{video.muted=!video.muted;$('mute').innerHTML=icon(video.muted?'volume-off':'volume');$('mute').setAttribute('aria-label',video.muted?'Unmute footage':'Mute footage');};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('watch-room').requestFullscreen();}catch{$('player-message').textContent='Fullscreen is unavailable in this browser.';$('player-message').hidden=false;}};document.addEventListener('fullscreenchange',()=>{$('fullscreen').setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen');$('player-message').hidden=true;});

function videoReady(){ $('video-status').hidden=true; $('play').disabled=false; $('center-play').disabled=false; $('seek').disabled=false; }
video.addEventListener('waiting',()=>{if(!video.error){$('video-status').textContent='Loading footage…';$('video-status').hidden=false;}});
video.addEventListener('canplay',videoReady);
video.addEventListener('playing',videoReady);
video.addEventListener('error',()=>{$('video-status').hidden=true;$('play').disabled=true;$('center-play').hidden=true;$('seek').disabled=true;});
if(video.readyState>=3)videoReady();

// This mirrors the existing simulator controls with a local match fixture.
// The illustrative footage has its own transport and is never sought or paused here.
function renderSimulation(announce=false){
  const s=matchAt();
  $('simulation-state').textContent=s.finished?'Chase complete':simulation.playing?'Playing':'Paused';
  $('simulation-state').classList.toggle('is-playing',simulation.playing);
  $('simulation-play').innerHTML=`${icon(simulation.playing?'pause':'play')}<span>${simulation.playing?'Pause':'Run'}</span>`;
  $('simulation-play').setAttribute('aria-label',simulation.playing?'Pause simulation':'Run simulation');
  $('simulation-play').title=simulation.playing?'Pause simulation':'Run simulation';
  $('simulation-play').setAttribute('aria-pressed',String(simulation.playing));
  $('simulation-play').disabled=s.finished;$('simulation-step').disabled=s.finished;
  document.querySelectorAll('[data-speed]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.speed)===simulation.speed)));
  const last=demo.deliveries[simulation.index-1],over=last?last.over:0;
  const deliveries=demo.deliveries.map((d,index)=>({...d,index})).filter(d=>d.over===over&&d.index<simulation.index);
  const complete=deliveries.filter(d=>d.legal).length===6;
  $('over-label').textContent=`Over ${over+1}`;
  const overRuns=deliveries.reduce((n,d)=>n+d.runs,0);
  $('over-summary').textContent=`${overRuns} ${overRuns===1?'run':'runs'} · ${complete?'completed':deliveries.length?'in progress':'ready'}`;
  // Keep every recorded delivery, including wides/no-balls, and reserve six legal-ball positions.
  const activeIndex=document.activeElement?.dataset.deliveryIndex;
  let legalBall=0;
  const chips=deliveries.map(d=>{
    if(d.legal)legalBall++;
    const label=d.wickets.length?'W':d.extras.wides?`${d.runs}wd`:d.extras.noballs?`${d.runs}nb`:String(d.runs);
    const type=d.wickets.length?'wicket':d.batterRuns>=4?'boundary':d.runs===0?'dot':'run';
    return `<button class="delivery-chip ${type}" data-delivery-index="${d.index}" aria-pressed="${inspectedIndex===d.index}" aria-label="Inspect delivery ${d.over}.${d.delivery}: ${escapeText(deliveryDescription(d))}" title="Inspect match context; footage continues"><strong>${label}</strong><small>${d.legal?`Ball ${legalBall}`:'Extra'}</small></button>`;
  });
  for(let n=legalBall+1;n<=6;n++)chips.push(`<span class="delivery-chip pending" aria-label="Ball ${n}, not yet bowled"><strong>–</strong><small>Ball ${n}</small></span>`);
  $('over-deliveries').innerHTML=chips.join('');
  $('over-deliveries').querySelectorAll('[data-delivery-index]').forEach(b=>b.onclick=()=>{
    inspectedIndex=Number(b.dataset.deliveryIndex);
    $('over-deliveries').querySelectorAll('button').forEach(chip=>chip.setAttribute('aria-pressed',String(chip===b)));
    openLens('moment',b);
  });
  if(activeIndex!==undefined)$('over-deliveries').querySelector(`[data-delivery-index="${activeIndex}"]`)?.focus({preventScroll:true});
  $('delivery-commentary').classList.toggle('is-result',s.finished);
  $('delivery-commentary').textContent=s.finished?equation(s):last?`${last.over}.${last.delivery} · ${deliveryDescription(last)}`:'Advance one ball or play the chase. Select a delivered ball for context.';
  if(!$('companion').hidden)renderView(view,false);
  if(announce)$('simulation-announcement').textContent=`CSK ${s.runs} for ${s.wickets}, ${s.overs} overs. ${equation(s)}.`;
}
function stopSimulation(){clearTimeout(simulation.timer);simulation.timer=null;simulation.playing=false;}
function advanceSimulation(){
  if(!matchAt().finished)simulation.index++;
  if(matchAt().finished)stopSimulation();
  renderSimulation(true);
}
function scheduleSimulation(){
  clearTimeout(simulation.timer);
  if(simulation.playing)simulation.timer=setTimeout(()=>{advanceSimulation();scheduleSimulation();},2500/simulation.speed);
}
$('simulation-play').onclick=()=>{if(simulation.playing)stopSimulation();else if(!matchAt().finished)simulation.playing=true;renderSimulation();scheduleSimulation();};
$('simulation-step').onclick=()=>{stopSimulation();advanceSimulation();};
$('simulation-jump').onclick=()=>{stopSimulation();simulation.index=demo.deliveries.filter(d=>d.over<14).length;inspectedIndex=null;renderSimulation(true);};
$('simulation-reset').onclick=()=>{stopSimulation();simulation.index=0;inspectedIndex=null;renderSimulation(true);};
document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{simulation.speed=Number(b.dataset.speed);renderSimulation();scheduleSimulation();});
renderSimulation();
