/* GLB point cloud: area-weighted surface sampling, soft volumetric particles and persistent view. */
(()=>{
'use strict';
window.GuanyinModelBuild='local-flow-v6';
const $=s=>document.querySelector(s),cv=$('#particles'),video=$('#smoke'),status=$('#model-status'),notice=$('#glnotice');
const gl=cv.getContext('webgl2',{alpha:false,antialias:true,depth:true});
let target={opacity:1,scale:.89,cx:-.12,cy:.025,smoke:0,burst:0,turn:0},cur={...target},pulse=0,parts=[],center=[0,0,0],radius=1,loaded=false,stamp=0;
const say=s=>{status.textContent=s;};
// A diagnostic separate from editable page elements; never silently hides a failed model.
const diagnostic=document.createElement('div');diagnostic.id='model-load-diagnostic';diagnostic.setAttribute('role','status');diagnostic.style.cssText='position:fixed;left:25%;bottom:5%;width:46%;padding:10px;color:#eee;background:#211717e8;border:1px solid #74443f;font:13px/1.5 Arial,sans-serif;text-align:center;z-index:9000;pointer-events:none;display:none';document.querySelector('#experience').append(diagnostic);
const showNotice=s=>{say(s);notice.hidden=true;diagnostic.textContent=s;diagnostic.style.display='block';};
const clearNotice=()=>{notice.hidden=true;diagnostic.style.display='none';};
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();showNotice('图形渲染上下文已丢失。请刷新网页；原始模型和排版设置不会被删除。');});

window.particleArt={set(o){Object.assign(target,o);},pulse(){pulse=1;},smokeNow(){target.smoke=1;cur.smoke=1;video.currentTime=0;video.style.opacity='1';video.play().catch(()=>{});}};
$('#model-toggle').onclick=()=>{$('#model-settings').hidden=!$('#model-settings').hidden;};
const settings=window.GuanyinSettings;
const viewIds=['model-axis','model-yaw','model-elev','model-solid','model-bright','model-size','model-flow','model-speed','model-spread','model-wind'];
const viewDefaults={'model-axis':'standard','model-yaw':'0','model-elev':'0','model-solid':'0','model-bright':'.85','model-size':'1','model-flow':'.85','model-speed':'1','model-spread':'1','model-wind':'0'};
const axisInput=$('#model-axis');Object.assign($('#model-settings').style,{maxHeight:'80vh',overflowY:'auto'});
for(const [value,label] of [['ydown','−Y-up'],['xup','X-up'],['xdown','−X-up']]){const option=document.createElement('option');option.value=value;option.textContent=label;axisInput.append(option);}
$('#model-elev').min='-180';$('#model-elev').max='180';
const newControls=document.createElement('div');newControls.innerHTML='<label>粒子亮度 <input id="model-bright" type="range" min="0.25" max="1.6" step="0.05" value="0.85"></label><label>粒子大小 <input id="model-size" type="range" min="0.45" max="2" step="0.05" value="1"></label><label>流动强度 <input id="model-flow" type="range" min="0" max="1" step="0.05" value="0.85"></label><label>动画速度（0 = 暂停） <input id="model-speed" type="range" min="0" max="2.5" step="0.05" value="1"></label><label>向外扩散范围 <input id="model-spread" type="range" min="0" max="1.8" step="0.05" value="1"></label><label>气流方向（左 / 右） <input id="model-wind" type="range" min="-1" max="1" step="0.05" value="0"></label>';
$('#model-reset').before(newControls);
for(const input of newControls.querySelectorAll('input')){const out=document.createElement('output');out.style.cssText='display:inline-block;margin-left:8px;color:#ddd;font-variant-numeric:tabular-nums';input.after(out);const sync=()=>out.value=Number(input.value).toFixed(2);input.addEventListener('input',sync);sync();}
const help=document.createElement('p');help.textContent='使用 assets/guanyin.glb 中的原始模型。速度与扩散范围可实时预览，满意后确定锁定。';help.style.cssText='font-size:12px;line-height:1.5;color:#bbb';newControls.before(help);
const lockButton=document.createElement('button');lockButton.type='button';lockButton.id='model-lock';lockButton.textContent='确定并锁定模型';lockButton.style.cssText='display:block;width:100%;margin-top:8px;padding:9px;background:#8b211d;color:#fff;border:1px solid #bc6a63;cursor:pointer';
$('#model-reset').after(lockButton);
function values(){return {...Object.fromEntries(viewIds.map(id=>[id,document.getElementById(id).value])),motionRevision:6};}
function applyView(v){if(!v||typeof v!=='object')return;for(const id of viewIds){const el=document.getElementById(id),x=v[id];if(x===undefined)continue;if(id==='model-axis'){if(Array.from(el.options).some(o=>o.value===x))el.value=x;}else if(String(x).trim()&&Number.isFinite(Number(x)))el.value=String(Math.min(Number(el.max),Math.max(Number(el.min),Number(x))));el.dispatchEvent(new Event('input'));}}
applyView(viewDefaults);applyView(settings.get().model);
// A new motion version reopens ONLY the model settings once. Keep all saved orientation and layout data.
const isUpgrade=settings.get().model?.motionRevision!==6;
if(isUpgrade){applyView({'model-flow':'.85','model-solid':'0','model-speed':'1','model-spread':'1','model-wind':'0'});}
let fixedView=null;
function readView(){return {axis:$('#model-axis').value,yaw:+$('#model-yaw').value,elevation:+$('#model-elev').value,solid:+$('#model-solid').value,bright:+$('#model-bright').value,psize:+$('#model-size').value,flow:+$('#model-flow').value,speed:+$('#model-speed').value,spread:+$('#model-spread').value,wind:+$('#model-wind').value};}
function hideModel(){fixedView=readView();$('#model-settings').hidden=true;$('#model-tools').style.setProperty('display','none','important');}
lockButton.onclick=()=>{if(!loaded){alert('模型尚未加载成功，请先检查模型文件。');return;}if(settings.commit({model:values(),modelLocked:true}))hideModel();};
$('#model-reset').onclick=()=>{if(!fixedView)applyView(viewDefaults);};
if(!isUpgrade&&(settings.get().modelLocked||settings.get().allLocked))hideModel();
window.guanyinModelLock={values,hide:hideModel};
if(!gl){showNotice('无法启动 WebGL 2：请在 Chrome 或 Edge 中启用图形加速并重启浏览器。');return;}
const vs=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 world;uniform vec3 center;uniform float radius,scale,aspect,cx,cy,yaw,elev,axis,t,mode,dpr,pulse,psize,flow,spread,wind;
out vec3 n;out float k;out vec3 p;out float wisp;out float lifeAlpha;
vec3 orient(vec3 v){if(axis==1.)return v;if(axis==3.)return vec3(v.x,-v.z,v.y);if(axis==4.)return vec3(v.x,-v.y,-v.z);if(axis==5.)return vec3(-v.y,v.x,v.z);if(axis==6.)return vec3(v.y,-v.x,v.z);return vec3(v.x,v.z,-v.y);}
float hash(float x){return fract(sin(x*12.9898+78.233)*43758.5453);}
vec3 field(vec3 q,float time){
 vec3 a=vec3(sin(q.y*5.1+q.z*3.1-time*1.2),sin(q.z*5.3+q.x*3.5+time*.83),sin(q.x*5.8+q.y*3.2-time*.91));
 return a+ .45*vec3(cos(q.z*11.1-q.y*7.3+time*.82),cos(q.x*10.4-q.z*6.2-time*.76),cos(q.y*10.1-q.x*6.3+time*.9));
}
void main(){
 vec3 v=orient(((world*vec4(position,1.)).xyz-center)/radius);
 vec3 nn=orient(normalize(transpose(inverse(mat3(world)))*normal));
 float c=cos(yaw),s=sin(yaw),a=cos(elev),b=sin(elev);
 mat3 ry=mat3(c,0.,-s,0.,1.,0.,s,0.,c),rx=mat3(1.,0.,0.,0.,a,b,0.,-b,a);
 v=rx*ry*v;nn=normalize(rx*ry*nn);
 k=hash(float(gl_VertexID));float r2=hash(float(gl_VertexID)*.79+17.3),r3=hash(float(gl_VertexID)*.173+93.7);
 vec3 q=v;lifeAlpha=1.;wisp=0.;
 float strength=clamp(flow,0.,1.);
 float envelope=pow(.5-.5*cos(t*.89),1.35);
 float extent=clamp(spread,0.,1.8);
 float amp=(.025+.60*envelope)*strength*extent;
 if(mode>1.5){
   vec3 f=field(q,t*.82);
   vec3 f2=field(q+f*amp*.86,t*.82+.46);
   float layer=.68+.32*sin(q.y*7.4+q.x*4.2+q.z*3.0-t*1.24);
   vec3 radial=vec3(q.x*1.7,q.y*.12,q.z*.7);
   vec3 drift=(f*.43+f2*.57)*amp*layer;
   v=q+drift+radial*envelope*.52*strength*extent;
   v.x+=wind*envelope*.42*strength*extent;
   v+=field(q*2.3+f*.35,t*.92)*envelope*.095*strength*extent;
   v+=nn*(r3-.5)*(.014+.095*envelope)*strength*extent;
   v.y+=(envelope*.065*sin(q.x*5.-t)+envelope*.045)*strength*extent;
   if(mode>3.5){
      float phase=fract(t*.25+r2*.7+sin(q.y*4.+q.z*3.)*.15);
      float dist=pow(sin(phase*3.14159265),1.15)*(.18+.62*envelope)*strength*extent;
      vec3 dir=normalize(vec3(q.x*1.1+.16*sin(q.y*6.),.12+q.y*.10,q.z*.7)+nn*.23+vec3(.0001));
      v+=dir*dist+field(q+dir*dist,t+phase)*dist*.38;
      v.x+=wind*dist*.7;
      lifeAlpha=smoothstep(.04,.25,phase)*(1.-smoothstep(.70,.99,phase))*(.40+.60*envelope)*strength*min(extent,1.);
      if(k>.27)lifeAlpha=0.;
   }
   wisp=envelope*strength*min(extent,1.);
 }
 p=v;n=nn;
 float fit=scale*.96;
 gl_Position=vec4(cx+v.x*fit/aspect,cy+v.y*fit,-v.z*.48,1.);
 float pointScale=mode>3.5?(.65+.55*r3):(.72+.60*k);
 gl_PointSize=clamp(dpr*psize*pointScale*1.45,1.25,3.0);
 if(lifeAlpha<.001)gl_Position=vec4(3.,3.,3.,1.);
}`;
const fs=`#version 300 es
precision highp float;in vec3 n;in float k;in vec3 p;in float wisp;in float lifeAlpha;uniform float mode,opacity,solid,t,bright;out vec4 color;
void main(){
 float shade=.28+.72*max(0.,dot(normalize(n),normalize(vec3(-.4,.65,.8))));
 if(mode<1.5){color=vec4(vec3(.38,.025,.035)*solid*opacity*shade,1.);return;}
 float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;
 float fade=exp(-d*d*2.5)*(1.-smoothstep(.55,1.,d));
 float shimmer=.80+.20*sin(k*60.+t*1.5+sin(p.y*12.));
 vec3 red=mix(vec3(.36,.018,.033),vec3(.88,.14,.19),shade);
 float alpha=opacity*bright*fade*(.23+.38*shade)*shimmer;
 if(mode>3.5){alpha*=.72*lifeAlpha;red=vec3(.73,.075,.115);}
 color=vec4(red,clamp(alpha,0.,.5));
}`;
function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
const prog=gl.createProgram();try{gl.attachShader(prog,compile(gl.VERTEX_SHADER,vs));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);}catch(e){showNotice('粒子渲染启动失败：'+e.message);console.error(e);return;}const loc={};const u=(k,v)=>{loc[k]??=gl.getUniformLocation(prog,k);gl.uniform1f(loc[k],v);};const u3=(k,v)=>{loc[k]??=gl.getUniformLocation(prog,k);gl.uniform3fv(loc[k],v);};const um=(k,v)=>{loc[k]??=gl.getUniformLocation(prog,k);gl.uniformMatrix4fv(loc[k],false,v);};
const ident=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function mul(a,b){let r=new Float32Array(16);for(let c=0;c<4;c++)for(let i=0;i<4;i++)for(let j=0;j<4;j++)r[c*4+i]+=a[j*4+i]*b[c*4+j];return r;}
function local(n){if(n.matrix)return new Float32Array(n.matrix);let [x,y,z,w]=n.rotation||[0,0,0,1], [a,b,c]=n.scale||[1,1,1], [tx,ty,tz]=n.translation||[0,0,0];return new Float32Array([(1-2*y*y-2*z*z)*a,(2*x*y+2*z*w)*a,(2*x*z-2*y*w)*a,0,(2*x*y-2*z*w)*b,(1-2*x*x-2*z*z)*b,(2*y*z+2*x*w)*b,0,(2*x*z+2*y*w)*c,(2*y*z-2*x*w)*c,(1-2*x*x-2*y*y)*c,0,tx,ty,tz,1]);}
function parse(ab){let d=new DataView(ab);if(d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2)throw Error('Please choose a glTF 2.0 binary (.glb) file.');let p=12,j,bin;while(p+8<=ab.byteLength){let len=d.getUint32(p,true),type=d.getUint32(p+4,true);p+=8;if(p+len>ab.byteLength)throw Error('Incomplete GLB.');if(type===0x4e4f534a)j=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,p,len)));if(type===0x004e4942)bin=p;p+=len;}if(!j||bin==null)throw Error('Missing GLB geometry.');if(j.extensionsRequired?.some(x=>/draco|meshopt/i.test(x)))throw Error('Export an uncompressed GLB from Blender (disable Draco).');
const kinds={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},sizes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
function acc(i){const a=j.accessors[i],b=j.bufferViews[a.bufferView],T=kinds[a.componentType],n=sizes[a.type],off=bin+(b.byteOffset||0)+(a.byteOffset||0);if(!T||!n||a.sparse||!b||b.buffer!==0)throw Error('Unsupported accessor; export ordinary GLB.');let stride=b.byteStride||n*T.BYTES_PER_ELEMENT;if(stride===n*T.BYTES_PER_ELEMENT&&off%T.BYTES_PER_ELEMENT===0)return {v:new T(ab,off,a.count*n),a};let v=new T(a.count*n);for(let k=0;k<a.count;k++)for(let m=0;m<n;m++){const at=off+k*stride+m*T.BYTES_PER_ELEMENT;v[k*n+m]=a.componentType===5126?d.getFloat32(at,true):a.componentType===5125?d.getUint32(at,true):a.componentType===5123?d.getUint16(at,true):a.componentType===5122?d.getInt16(at,true):a.componentType===5120?d.getInt8(at):d.getUint8(at);}return {v,a};}
let out=[],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],total=0;
function visit(i,parent){const n=j.nodes[i],mat=mul(parent,local(n));if(n.mesh!==undefined)for(const prim of j.meshes[n.mesh].primitives){if(prim.mode!==undefined&&prim.mode!==4)continue;let {v:pos,a}=acc(prim.attributes.POSITION);if(!(pos instanceof Float32Array))throw Error('Export float vertex positions.');let norm=prim.attributes.NORMAL===undefined?null:acc(prim.attributes.NORMAL).v;if(!norm||!(norm instanceof Float32Array))throw Error('Export normals from Blender.');let ind=prim.indices===undefined?null:acc(prim.indices).v;let mn=a.min,mx=a.max;if(mn&&mx){for(let z of [mn[2],mx[2]])for(let y of [mn[1],mx[1]])for(let x of [mn[0],mx[0]]){let q=[mat[0]*x+mat[4]*y+mat[8]*z+mat[12],mat[1]*x+mat[5]*y+mat[9]*z+mat[13],mat[2]*x+mat[6]*y+mat[10]*z+mat[14]];for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],q[k]);hi[k]=Math.max(hi[k],q[k]);}}}else for(let k=0;k<pos.length;k+=3){let x=pos[k],y=pos[k+1],z=pos[k+2];for(let m=0;m<3;m++){let q=mat[m]*x+mat[4+m]*y+mat[8+m]*z+mat[12+m];lo[m]=Math.min(lo[m],q);hi[m]=Math.max(hi[m],q);}}out.push({pos,norm,ind,mat,count:a.count});total+=a.count;}for(let c of n.children||[])visit(c,mat);}
for(let i of j.scenes[j.scene||0].nodes)visit(i,ident());if(!out.length)throw Error('No triangle mesh found.');return {out,center:lo.map((x,i)=>(x+hi[i])/2),radius:Math.max(...hi.map((x,i)=>(x-lo[i])/2)),total};}
// Sample by actual triangle surface area, not by mesh vertex density. This avoids wireframe-like edges.
function areaTable(p){let m=p.mat,v=p.pos,idx=p.ind,N=Math.floor((idx?idx.length:p.count)/3),cdf=new Float64Array(N);let sum=0;for(let i=0;i<N;i++){let a=(idx?idx[i*3]:i*3)*3,b=(idx?idx[i*3+1]:i*3+1)*3,c=(idx?idx[i*3+2]:i*3+2)*3;let x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2],X=v[c]-v[a],Y=v[c+1]-v[a+1],Z=v[c+2]-v[a+2];let u0=m[0]*x+m[4]*y+m[8]*z,u1=m[1]*x+m[5]*y+m[9]*z,u2=m[2]*x+m[6]*y+m[10]*z,w0=m[0]*X+m[4]*Y+m[8]*Z,w1=m[1]*X+m[5]*Y+m[9]*Z,w2=m[2]*X+m[6]*Y+m[10]*Z;let ar=Math.hypot(u1*w2-u2*w1,u2*w0-u0*w2,u0*w1-u1*w0);if(Number.isFinite(ar))sum+=ar;cdf[i]=sum;}return {cdf,sum};}
function sampleSurface(p,table,count){let pos=new Float32Array(count*3),norm=new Float32Array(count*3),idx=p.ind,v=p.pos,n=p.norm;let seed=123456789;const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<count;i++){let value=rand()*table.sum,lo=0,hi=table.cdf.length-1;while(lo<hi){let mid=(lo+hi)>>>1;if(table.cdf[mid]<=value)lo=mid+1;else hi=mid;}let a=(idx?idx[lo*3]:lo*3)*3,b=(idx?idx[lo*3+1]:lo*3+1)*3,c=(idx?idx[lo*3+2]:lo*3+2)*3;let r=Math.sqrt(rand()),q=rand(),A=1-r,B=r*(1-q),C=r*q;for(let k=0;k<3;k++){pos[i*3+k]=v[a+k]*A+v[b+k]*B+v[c+k]*C;norm[i*3+k]=n[a+k]*A+n[b+k]*B+n[c+k]*C;}}return {pos,norm};}
function makeVAO(pos,norm,ind){let vao=gl.createVertexArray();gl.bindVertexArray(vao);let bufs=[];for(let [i,v] of [pos,norm].entries()){let b=gl.createBuffer();bufs.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0);}let indexType;if(ind){let b=gl.createBuffer();bufs.push(b);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ind,gl.STATIC_DRAW);indexType=ind instanceof Uint32Array?gl.UNSIGNED_INT:ind instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_BYTE;}return {vao,bufs,indexType,indexCount:ind?.length||0,count:pos.length/3};}
function release(p){if(!p)return;gl.deleteVertexArray(p.vao);for(let b of p.bufs)gl.deleteBuffer(b);}
function upload(parsed){for(let p of parts){release(p.mesh);release(p.cloud);}parts=[];const tables=parsed.out.map(areaTable),totalArea=tables.reduce((s,p)=>s+p.sum,0);if(!(totalArea>0))throw Error('Model has no valid triangle surface.');const budget=340000;let points=0;for(let i=0;i<parsed.out.length;i++){let p=parsed.out[i],tab=tables[i],count=Math.round(budget*tab.sum/totalArea);if(count<1)continue;let cloud=sampleSurface(p,tab,count);parts.push({mesh:makeVAO(p.pos,p.norm,p.ind),cloud:makeVAO(cloud.pos,cloud.norm),mat:p.mat});points+=count;}gl.bindVertexArray(null);center=parsed.center;radius=parsed.radius||1;const err=gl.getError();if(err!==gl.NO_ERROR)throw Error('GPU buffer error '+err+'; try closing other graphics applications.');loaded=true;clearNotice();window.guanyinVertexCount=parsed.total;window.guanyinParticleCount=points;}
async function load(ab,name,token){if(token!==stamp)return;await new Promise(r=>setTimeout(r,20));if(token!==stamp)return;const parsed=parse(ab);upload(parsed);say(`${name} · ${window.guanyinParticleCount.toLocaleString()} surface particles. 调整后点击确定并锁定。`);}
async function importFile(file){if(!file)return;let token=++stamp;showNotice('正在读取观音模型…');try{await load(await file.arrayBuffer(),file.name,token);}catch(e){if(!loaded)showNotice('模型导入失败：'+e.message);else{showNotice('新模型导入失败：'+e.message);}console.error(e);}}
$('#model-file').onchange=e=>importFile(e.target.files[0]);
window.GuanyinModel={importFile,view:()=>fixedView||readView()};
if(location.protocol!=='file:'){let token=stamp;showNotice('正在读取 assets/guanyin.glb，请等待模型加载完成…');fetch('assets/guanyin.glb',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.arrayBuffer();}).then(ab=>load(ab,'guanyin.glb',token)).catch(e=>{if(token===stamp&&!loaded){showNotice('观音模型加载失败：请检查 assets/guanyin.glb。 '+(e.message||''));console.error(e);}});}else{showNotice('请使用 VS Code 的 Live Server 打开网页。');}
let last=0,animationStart=null,motionTime=0;gl.clearColor(0,0,0,1);gl.depthFunc(gl.LEQUAL);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);function draw(ms){requestAnimationFrame(draw);let dt=Math.min(.1,(ms-last)/1000||.016);last=ms;for(let k in cur)cur[k]+=(target[k]-cur[k])*(1-Math.exp(-dt*5));pulse*=Math.exp(-dt*1.2);video.style.opacity=String(cur.smoke);if(cur.smoke>.03&&video.paused)video.play().catch(()=>{});if(cur.smoke<.015&&!video.paused)video.pause();let dpr=Math.min(devicePixelRatio||1,1.5),w=Math.round(cv.clientWidth*dpr),h=Math.round(cv.clientHeight*dpr);if(!w||!h)return;if(w!==cv.width||h!==cv.height){cv.width=w;cv.height=h;}gl.viewport(0,0,w,h);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);if(!loaded||cur.opacity<.01)return;if(animationStart===null)animationStart=ms;gl.useProgram(prog);let view=window.GuanyinModel.view();motionTime+=dt*view.speed;let axis={original:0,standard:1,zup:2,zdown:3,ydown:4,xup:5,xdown:6}[view.axis];u3('center',center);for(let [k,v] of Object.entries({radius,scale:cur.scale,aspect:w/h,cx:cur.cx,cy:cur.cy,yaw:view.yaw*Math.PI/180,elev:view.elevation*Math.PI/180,axis,t:motionTime,opacity:cur.opacity,solid:view.solid,bright:view.bright,psize:view.psize,flow:view.flow,spread:view.spread,wind:view.wind,dpr,pulse}))u(k,v);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
u('mode',2);for(const p of parts){const c=p.cloud;gl.bindVertexArray(c.vao);um('world',p.mat);gl.drawArrays(gl.POINTS,0,c.count);}
u('mode',4);for(const p of parts){const c=p.cloud;gl.bindVertexArray(c.vao);um('world',p.mat);gl.drawArrays(gl.POINTS,0,c.count);}
if(view.solid>.01){const e=.5-.5*Math.cos(motionTime*.89);u('solid',view.solid*(1-e)*.12);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.blendFunc(gl.ONE,gl.ONE);u('mode',0);for(const p of parts){const q=p.mesh;gl.bindVertexArray(q.vao);um('world',p.mat);if(q.indexCount)gl.drawElements(gl.TRIANGLES,q.indexCount,q.indexType,0);else gl.drawArrays(gl.TRIANGLES,0,q.count);}}
window.GuanyinFlowFrame={seconds:motionTime,amplitude:(.5-.5*Math.cos(motionTime*.89))*view.flow*view.spread};
gl.depthMask(true);gl.bindVertexArray(null);}
requestAnimationFrame(draw);
})();
