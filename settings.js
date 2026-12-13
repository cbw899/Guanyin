/* Local project settings; bootstrap before any rendering. */
(async()=>{
const KEY='guanyin-v3:confirmed-settings:1';
const fresh=()=>({model:null,modelLocked:false,layout:null,lockedPages:{},allLocked:false});
let data=fresh();
function local(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
function valid(v){return v&&v.version===1&&v.data&&typeof v.data==='object';}
const cached=local(KEY);let disk=null;
try{const r=await fetch('assets/guanyin-locked.json',{cache:'no-store'});if(r.ok){const v=await r.json();if(valid(v))disk=v;}}catch{}
// The committed browser state takes precedence, unless the project copy is newer.
const picked=[cached,disk].filter(valid).sort((a,b)=>(b.savedAt||0)-(a.savedAt||0))[0];
if(picked)data={...data,...picked.data};
else{data.model=local('guanyin-v3:model-view:'+location.pathname)||local('guanyin:model-view:v4');data.layout=local('guanyin-design-v3-20261125');}
let savedAt=picked?.savedAt||0;
function record(){return {version:1,savedAt,data};}
function commit(patch){const prev=data,old=savedAt;data={...data,...patch};savedAt=Date.now();try{const text=JSON.stringify(record());localStorage.setItem(KEY,text);if(localStorage.getItem(KEY)!==text)throw Error('verification failed');return true;}catch(e){data=prev;savedAt=old;alert('保存失败：浏览器本地空间不足或禁止存储。请使用普通浏览器窗口并释放空间，再确认。尚未锁定。');return false;}}
function download(){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(record(),null,2)],{type:'application/json'}));a.href=url;a.download='guanyin-locked.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
window.GuanyinSettings={get:()=>data,commit,download};
for(const path of ['model.js','app.js','designer.js'])await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=path;script.onload=resolve;script.onerror=reject;document.body.append(script);});
})().catch(e=>{console.error(e);document.querySelector('#glnotice').hidden=false;document.querySelector('#glnotice').textContent='Project scripts could not load.';});
