/* Guanyin Blessings — state machine, rendering and hardware adapter. */
(() => {
'use strict';
const $=s=>document.querySelector(s), root=$('#experience'),panel=$('#panel'),visual=$('#visual'),hint=$('#hint');
const smokeSceneStyle=document.createElement('style');smokeSceneStyle.textContent='#experience[data-scene="wishSmoke"] #particles{visibility:hidden!important}';document.head.append(smokeSceneStyle);
const names={sacred:'Sacred Cast',laughing:'Laughing Cast',yin:'Yin Cast'};const castLabels=['First Cast','Second Cast','Third Cast','Final Cast'];
const makeSession=()=>({wish:null,received:0,history:[],angle:0,angleTrace:[0],extra:false,stop:false,motorSent:false,slip:'01',kept:null});
let previewMode=false;let session=makeSession(),scene='idle',selected=0,options=[],confirmAction=null,busy=false,presence=false,serial=null,writer=null,reader=null,epoch=0,analogBin=null,choiceHandler=null,syntheticPresence=false;
// Controller state is deliberately separate from saved visual settings.
const KNOB_REVERSED=false; // Set true only if the hardware direction is reversed.
let lastRaw=null, movement=0, physicalAngle=null, lastPhysicalPress=-Infinity, connecting=false;
const hardwarePaused=()=>previewMode||root.classList.contains('ds-edit');
// Fixed per-attempt schedule, independent of angle, wish, and previous outcomes.
const SIM_ODDS=Object.freeze([.02,.01,.005,.002].map(sacred=>Object.freeze({sacred,laughing:(1-sacred)/2,yin:(1-sacred)/2})));
const pct=p=>Number((100*p).toFixed(3))+'%';
const A=(label,action='confirm')=>`<button type="button" class="action" data-act="${action}">${label}</button>`;
const title=(s,small=false)=>`<h1${small?' class="small"':''}>${s}</h1>`;
const para=s=>`<p>${s}</p>`;
const icon=(type)=>{const p={envelope:'<rect x="12" y="18" width="76" height="54" rx="3"/><path d="m13 20 37 29 37-29M13 71l26-28m48 28L61 43"/>',card:'<rect x="22" y="11" width="56" height="78" rx="3"/><path d="M35 30h30M35 45h30M35 60h18m5 12 6 6 12-15"/>',coin:'<circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="27"/><rect x="42" y="42" width="16" height="16" rx="1"/>',time:'<circle cx="50" cy="50" r="34"/><path d="M50 28v23l15 9"/>',plan:'<path d="M20 22h60v24H20zm30 24v13M31 79h38V59H31z"/>',return:'<path d="M19 40h62v43H19zM13 40l9-12h56l9 12M35 49h30M50 8v24m-8-8 8 8 8-8"/>'};return `<svg viewBox="0 0 100 100" aria-hidden="true">${p[type]||p.card}</svg>`;};
const artIcon=(type)=>`<div class="symbol-visual"><svg viewBox="0 0 400 400" fill="none" stroke="url(#metal)" stroke-width=".65"><defs><linearGradient id="metal" x2="1" y2="1"><stop stop-color="#e46d68"/><stop offset=".5" stop-color="#8a1c19"/><stop offset="1" stop-color="#c54239"/></linearGradient><radialGradient id="halo"><stop stop-color="#b91c1126"/><stop offset="1" stop-color="#0000"/></radialGradient></defs><circle cx="200" cy="200" r="180" stroke="none" fill="url(#halo)"/><circle cx="200" cy="200" r="148" stroke="#3f221b"/><circle cx="200" cy="200" r="162" stroke="#462018" stroke-dasharray="1 12"/><g transform="translate(70 70) scale(2.6)">${icon(type).replace(/<\/?svg[^>]*>/g,'')}</g></svg></div>`;
function token(i){return `<svg class="token" viewBox="0 0 160 180" aria-label="Fortune token"><defs><linearGradient id="tok${i}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d7635c"/><stop offset=".25" stop-color="#9d2925"/><stop offset=".55" stop-color="#6b1a12"/><stop offset="1" stop-color="#bd3931"/></linearGradient></defs><ellipse cx="80" cy="92" rx="67" ry="72" fill="#31110c" stroke="#b74b46" stroke-width="1.4"/><ellipse cx="80" cy="88" rx="64" ry="69" fill="url(#tok${i})" stroke="#e86e66" stroke-width="1.2"/><ellipse cx="80" cy="88" rx="54" ry="59" fill="#8f2519" stroke="#b85048" stroke-width="1"/><ellipse cx="80" cy="88" rx="46" ry="51" fill="none" stroke="#9c4942" stroke-dasharray="1 5"/><path d="M80 42q-20 18-11 35-22-8-29-2 4 28 40 38 36-10 40-38-7-6-29 2 9-17-11-35Z" fill="none" stroke="#e4776d" stroke-width="1.2"/><path d="M80 77v37m-21-6q21 17 42 0M58 133h44" fill="none" stroke="#dc675f" stroke-width="1"/></svg>`;}
function tokens(n){return `<div class="token-stack">${Array.from({length:n},(_,i)=>token(i)).join('')}</div>`;}
const faces=o=>o==='sacred'?['flat','dome']:o==='laughing'?['flat','flat']:['dome','dome'];
const moonImg=face=>`<img src="assets/moon-${face}.png" alt="${face==='flat'?'Flat face':'Curved face'}">`;
function pair(o='sacred',labels=false){return `<span class="pair-render${labels?' labelled':''}" aria-label="${names[o]}">${faces(o).map(f=>labels?`<span class="moon-face">${moonImg(f)}<small>${f==='flat'?'Flat face':'Curved face'}</small></span>`:moonImg(f)).join('')}</span>`;}
function cup(o=null,open=false){return `<div class="cast-visual"><div class="cast-stage${open?' open':''}" style="--tilt:${session.angle}deg;transform:rotate(${open?0:session.angle}deg)"><img class="base-image" src="assets/base.png" alt=""><div class="inside">${faces(o||'sacred').map(moonImg).join('')}</div><img class="cover-image" src="assets/cover.png" alt="Frosted translucent cover"></div></div>`;}
function history(){return `<div class="history" aria-label="Previous casts">${Array.from({length:session.extra?4:3},(_,i)=>`<div class="hist-item" title="${session.history[i]?names[session.history[i].outcome]:'Not cast'}">${session.history[i]?pair(session.history[i].outcome):'—'}</div>`).join('')}</div>`;}
function metrics(){return `<div class="metrics"><div class="metric"><strong>${session.wish}</strong><span>Your Wish</span></div><div class="metric"><strong>${session.received}</strong><span>Received</span></div></div>${history()}`;}
function optionsMarkup(labels){return `<div class="options">${labels.map((s,i)=>`<button type="button" class="choice${i===selected?' selected':''}" data-choice="${i}" aria-pressed="${i===selected}"><span>${s}</span><span class="chev">${i===selected?'›':''}</span></button>`).join('')}</div>`;}
function setOptions(labels,fn,start=0,onChange=null){options=labels;selected=start;confirmAction=()=>fn(selected);choiceHandler=onChange;return optionsMarkup(labels)+A('Confirm');}
function setSelect(n){if(!options.length||busy)return;const next=Math.max(0,Math.min(options.length-1,n));if(next===selected)return;selected=next;panel.querySelectorAll('[data-choice]').forEach((el,i)=>{el.classList.toggle('selected',i===selected);el.setAttribute('aria-pressed',String(i===selected));el.querySelector('.chev').textContent=i===selected?'›':'';});choiceHandler?.(selected);}
function art(o){window.particleArt?.set(o);}
function send(line){if(writer)writer.write(new TextEncoder().encode(line+'\n')).catch(e=>console.warn('Serial output',e));}
function setIncense(on){send('INCENSE:'+ (on?'ON':'OFF'));}
function start(){if(scene!=='idle')return;session=makeSession();syntheticPresence=true;setIncense(true);show('path');window.particleArt?.pulse();}
function reset(){epoch++;setIncense(false);session=makeSession();syntheticPresence=false;show('idle');}
function sampleOutcome(){const odds=SIM_ODDS[session.history.length];const u=Math.random();return u<odds.sacred?'sacred':u<odds.sacred+odds.laughing?'laughing':'yin';}
let audio;
function clickTone(){try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.setValueAtTime(550,audio.currentTime);o.frequency.exponentialRampToValueAtTime(160,audio.currentTime+.06);g.gain.setValueAtTime(.035,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.08);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.09);}catch(e){}}
function updateAngle(a){if(scene!=='cast'||busy)return;let prev=session.angle;session.angle=Math.max(-60,Math.min(60,Math.round(a/15)*15));if(prev!==session.angle){session.angleTrace.push(session.angle);if(Math.abs(session.angle)===45)clickTone();}let v=$('.angle-value'),bar=$('.angle-track span'),cupEl=$('.cast-stage');if(v)v.textContent=session.angle+'°';if(bar)bar.style.left=((session.angle+60)/120*100)+'%';if(cupEl){cupEl.style.setProperty('--tilt',session.angle+'deg');cupEl.style.transform=`rotate(${session.angle}deg)`;}}
function doCast(){if(scene!=='cast'||busy||session.wish===null)return;busy=true;confirmAction=null;const stamp=epoch;let st=$('.cast-stage');st.classList.add('shake');panel.querySelectorAll('button').forEach(b=>b.disabled=true);hint.textContent='Casting…';const result=sampleOutcome();setTimeout(()=>{if(stamp!==epoch)return;session.history.push({outcome:result,angle:session.angle,angles:session.angleTrace.slice(),extra:session.extra,probability:SIM_ODDS[session.history.length].sacred});if(result==='sacred')session.received++;show('result');},900);}
function nextCast(){if(session.history.length<3){session.angle=0;session.angleTrace=[0];show('cast');}else if(session.history.length===3&&session.received<session.wish){show('extra');}else show('control');}
// Independent USB port for the envelope UNO (9600 baud, command E).
let motorPort=null,motorConnecting=false,motorWriting=false,motorReadyAt=0,motorLastSent=-Infinity;
async function connectMotor(){
 if(motorConnecting||motorWriting)return;
 if(hardwarePaused())throw Error('请先退出设计调整和页面预览。');
 if(!navigator.serial)throw Error('请用电脑 Chrome / Edge 通过 Live Server 打开网页。');
 if(motorPort){await motorPort.close();motorPort=null;alert('红包电机已断开。');return;}
 if(scene!=='idle')throw Error('请在首页连接红包电机。');
 if(!serial)throw Error('请先使用原来的 Connect Arduino 连接按钮和旋钮。');
 motorConnecting=true;
 let p=null;
 try{
  p=await navigator.serial.requestPort();
  if(p===serial)throw Error('这是按钮和旋钮的 UNO，请选择另一个 COM 端口。');
  await p.open({baudRate:9600});
  motorPort=p;motorReadyAt=performance.now()+2200;
  // Opening the port may reset the UNO; wait for its sketch to start.
  await new Promise(resolve=>setTimeout(resolve,2200));
  if(motorPort!==p||!p.writable)throw Error('电机串口已断开。');
  alert('红包电机连接成功。');
 }finally{motorConnecting=false;}
}
async function sendMotor(){
 if(hardwarePaused())throw Error('设计调整和预览期间不会出红包。');
 const p=motorPort;
 if(!p||!p.writable||motorConnecting||performance.now()<motorReadyAt)throw Error('红包电机未连接或尚未就绪。');
 if(motorWriting||performance.now()-motorLastSent<1700)throw Error('请等上一次出红包结束。');
 motorWriting=true;
 let w=null;
 try{
  w=p.writable.getWriter();
  motorLastSent=performance.now();
  await w.write(new TextEncoder().encode('E'));
 }finally{if(w)w.releaseLock();motorWriting=false;}
}
function motor(){
 if(hardwarePaused()||scene!=='collect'||session.motorSent)return;
 session.motorSent=true;
 sendMotor().catch(e=>{console.error('Envelope motor:',e);alert('红包电机未能正常发送指令：'+e.message+'\n请检查串口及实际出纸情况，不会自动重试。');});
}
if(navigator.serial)navigator.serial.addEventListener('disconnect',e=>{if(e.target===motorPort||e.port===motorPort){const p=motorPort;motorPort=null;if(p) p.close().catch(()=>{});}});
// Staff-only controls; no new visible interface and no change to saved design.
document.addEventListener('keydown',e=>{
 if(!e.ctrlKey||!e.altKey||e.shiftKey||e.metaKey||e.repeat||!['KeyM','KeyT'].includes(e.code))return;
 if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable=true]'))return;
 e.preventDefault();
 if(e.code==='KeyM')connectMotor().catch(err=>{if(err.name!=='NotFoundError')alert('电机连接失败：'+err.message+'\n请关闭 Arduino IDE 串口监视器。');});
 else if(!hardwarePaused()&&scene==='idle'&&confirm('测试出红包一次？'))sendMotor().catch(err=>alert('电机测试失败：'+err.message));
});
function verse(){return `<div class="slip-art"><div class="slip-number">Fortune Slip · No. 01</div><div class="verse-cn" lang="zh-Hans"><span>浮云聚散皆无定</span><span>唯有青山立此间</span></div><div class="slip-seal" lang="zh-Hans">签</div><div class="verse-en">Clouds gather and drift away,<br>Yet the mountains stand unchanged.</div></div>`;}
function diagram(type){if(type==='control'){let a=session.history[0]?.angle||0;return `<div class="reveal-visual"><svg class="diagram" viewBox="0 0 510 320" fill="none"><path d="M90 237h330" stroke="#4d2821"/><g transform="translate(137 150)"><g><animateTransform attributeName="transform" type="rotate" values="${(session.history[0]?.angles||[a]).concat([a,a]).join(';')}" dur="3s" repeatCount="indefinite"/><rect x="-44" y="-75" width="88" height="150" rx="25" fill="#ac392525" stroke="#e47c61"/><ellipse cy="-58" rx="44" ry="16" fill="#c65b4444" stroke="#e47c61"/><path d="M-28 53q28-18 56 0" stroke="#b45d48"/></g></g><g transform="translate(373 150) rotate(${a>=0?-45:45})"><rect x="-44" y="-75" width="88" height="150" rx="25" fill="#ac392525" stroke="#e47c61"/><ellipse cy="-58" rx="44" ry="16" fill="#c65b4444" stroke="#e47c61"/><path d="M-28 53q28-18 56 0" stroke="#b45d48"/></g><path d="M211 150h88" stroke="#744035" stroke-dasharray="4 6"/><text x="255" y="143" fill="#e59088" text-anchor="middle" font-family="Georgia" font-size="28">=</text><g fill="#e59088" text-anchor="middle" font-family="Georgia" font-size="29"><text x="137" y="273">${pct(SIM_ODDS[0].sacred)}</text><text x="373" y="273">${pct(SIM_ODDS[0].sacred)}</text></g><g fill="#a98b7d" text-anchor="middle" font-family="Arial" font-size="13"><text x="137" y="297">Your first angle: ${a}°</text><text x="373" y="297">Another angle</text></g></svg><span class="diagram-label">Same attempt, same odds</span></div>`;}
 if(type==='fallacy'){return `<div class="reveal-visual"><div class="diagram" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;align-items:center">${session.history.slice(0,3).map((v,i)=>`<div style="text-align:center">${pair(v.outcome)}<span style="font:1.6em Georgia;color:#dd8c84">${pct(v.probability)}</span><p style="color:#a59083;font-size:.65em">CAST 0${i+1}</p></div>`).join('')}</div><span class="diagram-label">Independent outcomes · pre-set odds by cast</span></div>`;}
 const extra=session.extra;return `<div class="reveal-visual"><svg class="diagram" viewBox="0 0 500 320" fill="none"><path d="M65 220H435" stroke="#4d3026"/><g stroke="#aa4a36" fill="#72251c44">${[0,1,2].map(i=>`<circle cx="${95+i*78}" cy="170" r="28"/><path d="M${95+i*78} 170v-16m0 16 11 6"/>`).join('')}<circle cx="380" cy="170" r="38" stroke-dasharray="3 7" fill="${extra?'#bd362a38':'none'}"/><path d="M380 170v-21m0 21 14 8"/></g><path d="M285 170h43" stroke="#b46c53" stroke-dasharray="3 6"/><text x="173" y="250" fill="#db938c" font-family="Georgia" text-anchor="middle" font-size="30">3 casts</text><text x="380" y="250" fill="#db938c" font-family="Georgia" text-anchor="middle" font-size="30">${extra?'4th cast':session.stop?'Stop':'Complete'}</text><text x="380" y="278" fill="#ad8e80" font-family="Arial" text-anchor="middle" font-size="13">${extra?pct(SIM_ODDS[3].sacred)+' sacred cast':session.stop?'No further attempt':'Goal reached'}</text></svg><span class="diagram-label">More attempts · uncertain return</span></div>`;
}
function show(next){epoch++;scene=next;busy=false;selected=0;options=[];choiceHandler=null;confirmAction=null;analogBin=null;movement=0;root.dataset.scene=scene;root.classList.toggle('no-title',!['idle','welcome','path'].includes(scene));let html='',v='',h='',ch='',num='';let a={opacity:0,scale:.88,cx:-.12,cy:.025,smoke:0,burst:0,turn:0};
 switch(scene){
 case'idle': a={opacity:1,scale:.89,cx:-.12,cy:.025,smoke:0,burst:0,turn:0}; html=`${title('Begin Your Ritual')}${A('Begin','start')}`;break;
 case'welcome': ch='The Ritual';num='01';a={opacity:.91,scale:.80,cx:-.13,cy:.035,smoke:0,burst:.08,turn:.40};html=title('Welcome')+para('From wishing for fortune to protecting your fortune.')+A('Continue');confirmAction=()=>show('path');h='Press to continue.';break;
 case'path':ch='The Ritual';num='02';a={opacity:.93,scale:.87,cx:-.12,cy:.025,smoke:0,burst:0,turn:0};html=title('Begin Your Ritual')+setOptions(['Borrow Fortune','Return Fortune'],i=>show(i===0?'rules':'return'));h='Rotate to select. Press to confirm.';break;
 case'wish':ch='Borrow Fortune';num='01';html=title('Make a Wish')+para('How many fortune tokens do you wish to receive?')+setOptions(['1 Fortune Token','2 Fortune Tokens','3 Fortune Tokens'],i=>{if(i<0)return;session.wish=i+1;show('wishSmoke');window.particleArt?.smokeNow();},-1,i=>{visual.innerHTML=tokens(i+1);panel.querySelector('[data-act=confirm]').disabled=false;});html=html.replace('data-act="confirm"','data-act="confirm" disabled');v='<div class="wish-empty">'+[1,2,3].map((i)=>token(i)).join('')+'</div>';h='Rotate to select. Press to confirm.';a.smoke=0;break;
 case'wishSmoke':{ch='';num='';a={opacity:0,scale:.88,cx:-.12,cy:.025,smoke:1,burst:0,turn:0};html='';v='';busy=true;let e=epoch;setTimeout(()=>{if(!previewMode&&e===epoch&&scene==='wishSmoke'){session.angle=0;session.angleTrace=[0];show('cast');}},4100);break;}
 case'rules':ch='The Ritual';num='01';html=title('The Ritual of Moon Blocks',true)+para('Three casts. Each sacred cast grants one symbolic fortune token.')+`<p class="sim-note">Educational simulation. Odds decrease with each cast; not traditional ritual odds.</p>`+A('Continue');confirmAction=()=>show('wish');v=`<div class="rules-visual">${['sacred','laughing','yin'].map(o=>`<div class="rule-row">${pair(o,true)}<div><h3>${names[o]}</h3><p>${o==='sacred'?'One flat · one curved · +1 token':o==='laughing'?'Two flat faces · No token':'Two curved faces · No token'}</p></div></div>`).join('')}</div>`;h='Press to continue.';break;
 case'cast':if(!previewMode&&serial&&physicalAngle!==null){session.angle=physicalAngle;session.angleTrace=[physicalAngle];}ch='Borrow Fortune';num=`0${session.history.length+3}`;html=title(castLabels[session.history.length],true)+`<div class="angle-control"><button data-act="minus" aria-label="Decrease angle">−</button><span class="angle-value">${session.angle}°</span><button data-act="plus" aria-label="Increase angle">+</button></div><div class="angle-track"><span style="left:${(session.angle+60)/120*100}%"></span></div><div class="angle-labels"><span>−60°</span><span>0°</span><span>60°</span></div>`+metrics()+(session.history.length===2&&session.history[0].outcome===session.history[1].outcome?'<p class="micro">Same result twice. Is a different result due?</p>':'')+A('Cast');confirmAction=doCast;v=cup();h='Rotate to adjust the angle. Press to cast.';a.smoke=0;break;
 case'result':{const last=session.history.at(-1);ch='Borrow Fortune';num=`0${session.history.length+2}`;html=`<div class="eyebrow">${castLabels[session.history.length-1]}</div>`+title(names[last.outcome],true)+`<p class="secondary">${last.outcome==='sacred'?'+1 Fortune Token':'No Fortune Token'}</p>`+metrics()+A('Continue');v=cup(last.outcome,true);confirmAction=nextCast;h='Press to continue.';a.smoke=0;if(!previewMode){busy=true;const stamp=epoch;setTimeout(()=>{if(epoch===stamp&&scene==='result')busy=false;},1000);}break;}
 case'extra':ch='Borrow Fortune';num='06';html=title('One More Chance?')+para('You have not reached your wish. Would you like to try once more?')+`<p class="secondary">Chance of a sacred cast: ${pct(SIM_ODDS[3].sacred)}.</p>`+setOptions(['Try Again','Stop Here'],i=>{if(i===0){session.extra=true;session.angle=0;session.angleTrace=[0];show('cast');}else{session.stop=true;show('control');}},1);v=session.received?tokens(session.received):`<div class="reveal-visual"><span style="font:400 11vw Georgia;color:#8d2f24">0</span><span class="diagram-label">Fortune tokens received</span></div>`;h='Turn left: Try Again. Turn right: Stop Here. Press to confirm.';break;
 case'control':ch='Reflection';num='01 / 03';html=title('Illusion of Control',true)+para('Changing the angle did not change the odds.')+`<p class="secondary">Focus on your budget, time and decision to stop.</p>`+A('Continue');v=diagram('control');confirmAction=()=>show('fallacy');h='Press to continue.';break;
 case'fallacy':ch='Reflection';num='02 / 03';html=title('Gambler’s Fallacy',true)+para('Earlier results did not affect the next cast.')+`<p class="secondary">Odds were set by attempt number, not past results.</p>`+A('Continue');v=diagram('fallacy');confirmAction=()=>show('chasing');h='Press to continue.';break;
 case'chasing':ch='Reflection';num='03 / 03';html=title('Loss Chasing',true)+para('Continuing to try does not guarantee recovery.')+`<p class="secondary">${session.extra?'Trying again required more time without guaranteeing a reward.':session.stop?'You chose to stop rather than pursue an uncertain outcome.':'Success today does not guarantee success next time.'}</p><p class="sim-note">Simulated odds: ${SIM_ODDS.map(x=>pct(x.sacred)).join(' → ')}. Not traditional ritual odds.</p>`+A('Continue');v=diagram('chasing');confirmAction=()=>{show('collect');motor();};h='Press to continue.';break;
 case'collect':ch='Commitment';num='01';html=title('Protect Your Fortune',true)+para('Please collect your envelope below.')+`<p class="micro">From wishing for fortune to protecting your fortune.</p>`+A('Continue');v=artIcon('envelope');confirmAction=()=>show('commit');h='Press after collecting.';break;
 case'commit':ch='Commitment';num='02';html=title('Your Commitment',true)+`<p>Complete your commitment card.</p><div class="commit-list">${[['coin','Spending Limit'],['time','Time Limit'],['plan','If–Then Plan']].map(([i,s])=>`<div class="commit-line">${icon(i)}<span>${s}</span></div>`).join('')}</div><p class="micro">A zero gambling budget is also a choice.</p>`+A('I Have Completed My Commitment');v=artIcon('card');confirmAction=()=>show('borrowEnd');h='Press when complete.';break;
 case'borrowEnd':ch='Commitment';num='03';a={opacity:.75,scale:.87,cx:-.12,cy:.025,smoke:0,burst:0,turn:0};html=title('Your Commitment Begins',true)+para('Keep your fortune slip and return after your experience.')+A('Finish');confirmAction=()=>show('closing');h='Press to finish.';break;
 case'return':ch='Return Fortune';num='01';html=title('Return Fortune')+para('Select your fortune slip number.')+setOptions(['No. 01'],()=>show('kept'));v=artIcon('card');h='Rotate to select. Press to confirm.';break;
 case'kept':ch='Return Fortune';num='02';html=title('Did you keep your commitment?',true)+setOptions(['Yes, I did.','No, I didn’t.'],i=>{session.kept=i===0;show('reading');});v=artIcon('card');h='Rotate to select. Press to confirm.';break;
 case'reading':ch='Return Fortune';num='03';v=verse();html=`<div class="eyebrow" lang="zh-Hans">${session.kept?'守心':'归心'}</div>`+title(session.kept?'Stay True':'Return to Your Intention',true)+para(session.kept?'Gains and losses come and go, yet you remain true to your commitment.':'Like passing clouds, gains and losses fade. Let go and return to your original commitment.')+(session.kept?'':`<p class="micro">Please take a CBT self-help booklet beside the installation.</p>`)+A('Continue');confirmAction=()=>show('returnEnd');h='Press to continue.';a.smoke=0;break;
 case'returnEnd':ch='Return Fortune';num='04';html=title('Complete Your Ritual',true)+para('Please return your envelope to the collection box below.')+`<p class="secondary">True fortune lies in knowing when to stop.</p>`+A('Finish');v=artIcon('return');confirmAction=()=>show('closing');h='Press to finish.';break;
 case'closing':{a={opacity:1,scale:.89,cx:-.12,cy:.025,smoke:0,burst:0,turn:0};html=title('Know when to stop.',true);busy=true;let e=epoch;setTimeout(()=>{if(!previewMode&&e===epoch&&scene==='closing')reset();},2200);break;}
 default:return reset();}
 art(a);panel.innerHTML=html;visual.innerHTML=v;hint.textContent=h;$('#chapter').textContent=ch;$('#stepnum').textContent=num;panel.classList.remove('enter');visual.classList.remove('enter');void panel.offsetWidth;panel.classList.add('enter');visual.classList.add('enter');
}
// Mouse and hardware both require explicit confirmation, including the wish quantity.
panel.addEventListener('click',e=>{let b=e.target.closest('button');if(!b||b.disabled||busy)return;if(b.dataset.choice!==undefined){let i=Number(b.dataset.choice);movement=0;setSelect(i);return;}switch(b.dataset.act){case'start':start();break;case'minus':updateAngle(session.angle-15);break;case'plus':updateAngle(session.angle+15);break;default:confirmAction?.();}});
// Optional mouse wheel adjusts the same abstract rotary input used by Arduino.
root.addEventListener('wheel',e=>{if(scene==='cast'&&!root.classList.contains('ds-edit')&&!e.target.closest('#model-tools,#design-tools')){e.preventDefault();updateAngle(session.angle+(e.deltaY>0?15:-15));}},{passive:false});
// Match the existing UNO sketch: KNOB:0..1023, ANGLE:-60..60,
// BUTTON:PRESS, newline delimited, 9600 baud. No proximity start.
function rotate(delta){if(hardwarePaused()||busy||!Number.isFinite(delta)||!delta)return;if(scene==='cast')updateAngle(session.angle+Math.sign(delta)*15);else if(options.length===2)setSelect(delta<0?0:1);else if(options.length>1)setSelect(selected<0?0:selected+Math.sign(delta));}
function analog(raw){
 if(!Number.isFinite(raw)||raw<0||raw>1023)return;
 const prev=lastRaw;lastRaw=raw;
 if(prev===null||hardwarePaused()||busy||scene==='cast'||options.length<2){movement=0;return;}
 const delta=(raw-prev)*(KNOB_REVERSED?-1:1);if(!delta)return;
 if(movement&&Math.sign(delta)!==Math.sign(movement))movement=0;
 movement+=delta;
 const threshold=options.length===2?40:80;
 if(Math.abs(movement)<threshold)return;
 const dir=Math.sign(movement), steps=Math.floor(Math.abs(movement)/threshold);
 movement-=dir*steps*threshold;
 if(options.length===2){setSelect(dir<0?0:1);return;}
 // A newly displayed wish needs an intentional turn or mouse choice.
 // The first turn selects one token; further turns increment/decrement.
 if(selected<0)setSelect(dir>0?steps-1:0);else setSelect(selected+dir*steps);
 if(selected===0&&dir<0||selected===options.length-1&&dir>0)movement=0;
}
function angleInput(value){if(!Number.isFinite(value)||value < -60||value > 60)return;const a=Math.round(value/15)*15*(KNOB_REVERSED?-1:1);physicalAngle=a;if(!hardwarePaused()&&!busy&&scene==='cast')updateAngle(a);}
function press(){if(hardwarePaused()||busy)return;const t=performance.now();if(t-lastPhysicalPress<250)return;lastPhysicalPress=t;if(scene==='idle'){start();return;}if(options.length&&selected<0)return;const b=panel.querySelector('[data-act="confirm"]');if(b?.disabled)return;confirmAction?.();}
function present(){/* Proximity start intentionally disabled. */}
function receive(line){let [k,v]=String(line).trim().split(':');if(!k)return;switch(k.toUpperCase()){case'KNOB':case'ROTARY':if(v?.trim())analog(Number(v));break;case'ANGLE':if(v?.trim())angleInput(Number(v));break;case'ROTATE':if(v?.trim())rotate(Number(v));break;case'BUTTON':if(v==='1'||v==='PRESS')press();break;case'MOTOR_DONE':console.info('Motor cycle complete; delivery not sensed.');break;}}
// Separate maintenance control, outside the page designer / scene DOM.
const serialUI=document.createElement('button');serialUI.type='button';serialUI.id='guanyin-serial-connect';serialUI.textContent='Connect Arduino';serialUI.title='Connect the UNO · 9600 baud';
Object.assign(serialUI.style,{position:'fixed',right:'16px',bottom:'14px',zIndex:'10001',padding:'8px 12px',border:'1px solid #65423e',background:'#171111',color:'#e5d2d0',borderRadius:'5px',font:'12px Arial,sans-serif',cursor:'pointer'});document.body.append(serialUI);
function connectionState(status){serialUI.hidden=status==='connected';serialUI.style.display=status==='connected'?'none':'';serialUI.disabled=status==='connecting';serialUI.textContent=status==='connecting'?'Connecting…':'Connect Arduino';}
async function connectSerial(){
 if(connecting)return false;
 if(!navigator.serial)throw Error('请在电脑 Chrome / Edge 中使用 Live Server（localhost）打开网页。');
 if(previewMode||root.classList.contains('ds-edit'))throw Error('请先关闭设计调整和页面预览。');
 connecting=true;connectionState('connecting');
 try{
  if(serial)await disconnectSerial();
  const port=await navigator.serial.requestPort();if(port===motorPort)throw Error('这是红包电机的 UNO，请选择按钮和旋钮的端口。');serial=port;
  await port.open({baudRate:9600});
  writer=port.writable.getWriter();reader=port.readable.getReader();
  lastRaw=null;physicalAngle=null;movement=0;lastPhysicalPress=-Infinity;
  const r=reader,decoder=new TextDecoder();let buffer='';connectionState('connected');setIncense(scene!=='idle');
  (async()=>{try{while(serial===port){const {value,done}=await r.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let lines=buffer.split(/\r?\n/);buffer=lines.pop();for(const line of lines)if(line.trim())receive(line);if(buffer.length>2048)buffer='';}}catch(e){console.warn('Arduino disconnected',e);}finally{try{r.releaseLock();}catch{}if(serial===port){reader=null;await disconnectSerial();}}})();
  return true;
 }catch(e){await disconnectSerial();throw e;}finally{connecting=false;}
}
async function disconnectSerial(){
 const p=serial,r=reader,w=writer;serial=null;reader=null;writer=null;
 if(r){try{await r.cancel();}catch{}try{r.releaseLock();}catch{}}
 if(w){try{w.releaseLock();}catch{}}
 if(p){try{await p.close();}catch{}}
 lastRaw=null;physicalAngle=null;movement=0;connectionState('disconnected');
}
serialUI.addEventListener('click',async()=>{try{await connectSerial();}catch(e){if(e.name!=='NotFoundError')alert('Arduino 连接失败：'+e.message+'\n请关闭 Arduino IDE 的串口监视器，再试一次。');}});
// Staff-only shortcut: disconnect/reconnect without touching design locks.
document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.altKey&&e.code==='KeyA'&&!e.repeat){e.preventDefault();if(serial)disconnectSerial();else if(!connecting)serialUI.click();}});
// Design-only page previews: no real trial, random outcome or serial output.
function previewPage(key){
 if(serial)throw Error('请先断开 Arduino，再使用页面预览。');
 const [name,a,b]=String(key).split(':');
 const allowed=['idle','path','wish','wishSmoke','rules','cast','result','extra','control','fallacy','chasing','collect','commit','borrowEnd','return','kept','reading','returnEnd','closing'];
 if(!allowed.includes(name))return;
 previewMode=true;session=makeSession();session.wish=3;
 let n=name==='cast'?Math.max(0,Math.min(3,(+a||1)-1)):name==='result'?Math.max(1,Math.min(4,+a||1)):['extra','control','fallacy','chasing','collect','commit','borrowEnd'].includes(name)?3:0;
 if(name==='chasing'&&a==='extra')n=4;
 session.extra=n===4||(name==='cast'&&+a===4);session.stop=name==='chasing'&&a!=='extra'&&a!=='success';
 session.kept=a==='yes';
 for(let i=0;i<n;i++){let o=name==='result'&&i===n-1&&['sacred','laughing','yin'].includes(b)?b:name==='chasing'&&a==='success'?'sacred':i%2?'yin':'laughing';session.history.push({outcome:o,angle:15,angles:[0,15,30,15],extra:i===3,probability:SIM_ODDS[i].sacred});if(o==='sacred')session.received++;}
 show(name);if(name==='wish')setSelect(2);if(name==='wishSmoke')window.particleArt?.smokeNow();
}
function endPreview(){if(!previewMode)return;previewMode=false;session=makeSession();show('idle');}
// No visible test console. The integration surface remains separate from the UI.
window.Guanyin={previewPage,endPreview,isPreview:()=>previewMode,input:{present,rotate,analog,press,receive},connectSerial,disconnectSerial,reset,getState:()=>({scene,selected,busy,session:JSON.parse(JSON.stringify(session))}),odds:SIM_ODDS};
show('idle');
})();
