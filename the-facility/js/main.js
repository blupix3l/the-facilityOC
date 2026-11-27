import * as THREE from '../vendor/three.module.min.js';
import {CELL,WH,W,Hh,GRID,NAMES,DOORS,EDGES,reg,room,path,bfs} from './map.js';
const $=i=>document.getElementById(i),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rnd=(a,b)=>a+Math.random()*(b-a);
const S={br:1,ms:1,fov:75,gq:'Medium',fx:true,mm:true,diff:'Standard',...JSON.parse(localStorage.getItem('fac_set')||'{}')};
const DF={Casual:{hun:.045,bat:.28,sp:3.0,pen:20},Standard:{hun:.067,bat:.4,sp:3.6,pen:35},Nightmare:{hun:.09,bat:.55,sp:4.2,pen:50}};
let D=DF[S.diff];
let sd=1;const R_=()=>{sd=(sd+0x6D2B79F5)|0;let t=Math.imul(sd^sd>>>15,1|sd);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
// ---------- renderer + bodycam post pass ----------
const R=new THREE.WebGLRenderer({canvas:$('gl'),antialias:false,powerPreference:'high-performance'});
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(S.fov,1,.1,70);scene.add(cam);
scene.fog=new THREE.FogExp2(0x05070a,.05);scene.background=new THREE.Color(0x05070a);
const rt=new THREE.WebGLRenderTarget(2,2);
const pm=new THREE.ShaderMaterial({uniforms:{t:{value:rt.texture},time:{value:0},br:{value:1},fx:{value:1}},depthTest:false,
vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
fragmentShader:`varying vec2 v;uniform sampler2D t;uniform float time,br,fx;
void main(){vec2 c=v*2.-1.;float r=dot(c,c);vec2 u=(c*(1.-.14*fx)*(1.+.14*fx*r))*.5+.5;
if(u.x<0.||u.x>1.||u.y<0.||u.y>1.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
vec3 col=texture2D(t,u).rgb*br;float g=fract(sin(dot(u*vec2(1234.,987.)+time,vec2(12.9,78.2)))*43758.5);
col+=(g-.5)*.05*fx;col*=1.-.4*fx*r;gl_FragColor=vec4(pow(max(col,0.),vec3(1./2.2)),1.);}`});
const pscene=new THREE.Scene(),pcam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);pscene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),pm));
function resize(){const w=innerWidth,h=innerHeight,q={Low:.55,Medium:.8,High:1}[S.gq];R.setPixelRatio(1);R.setSize(w,h,false);rt.setSize(Math.max(2,w*q|0),Math.max(2,h*q|0));cam.aspect=w/h;cam.fov=S.fov;cam.updateProjectionMatrix();}
addEventListener('resize',resize);
// ---------- materials ----------
function tex(base){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,64,64);
 for(let i=0;i<450;i++){g.fillStyle=`rgba(0,0,0,${Math.random()*.28})`;g.fillRect(Math.random()*64,Math.random()*64,1+Math.random()*4,1+Math.random()*3);}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;return t;}
const mk=(c,b)=>new THREE.MeshLambertMaterial({color:c,map:tex(b)});
const M={wall:mk(0x8d9088,'#aaa'),floor:mk(0x5c5b56,'#999'),ceil:mk(0x4a4a48,'#999'),door:mk(0x5d4c3b,'#ba8'),wood:mk(0x5c4a38,'#bbb'),metal:mk(0x5a5f61,'#bbb'),bed:mk(0x8a8a80,'#ddd'),
 food:new THREE.MeshLambertMaterial({color:0x9a4a30,emissive:0x2a0e06}),batt:new THREE.MeshLambertMaterial({color:0x4a9a50,emissive:0x0e3010}),
 win:new THREE.MeshBasicMaterial({color:0x3a4a63}),hat:new THREE.MeshLambertMaterial({color:0x090909}),it:new THREE.MeshLambertMaterial({color:0x060606})};
const BOX=new THREE.BoxGeometry(1,1,1);
const amb=new THREE.AmbientLight(0x18202c,.55);scene.add(amb);
const fl=new THREE.SpotLight(0xfff1d0,2.4,30,.5,.6,1.5);cam.add(fl);fl.target.position.set(0,0,-5);cam.add(fl.target);
// IT model
const itMesh=new THREE.Group();itMesh.visible=false;scene.add(itMesh);
{const b=(w,h,d,x,y,z)=>{const o=new THREE.Mesh(BOX,M.it);o.scale.set(w,h,d);o.position.set(x,y,z);itMesh.add(o)};
 b(.55,2.3,.3,0,1.75,0);b(.12,.7,.12,-.12,.35,0);b(.12,.7,.12,.12,.35,0);b(.09,1.9,.09,-.34,1.8,0);b(.09,1.9,.09,.34,1.8,0);b(.24,.3,.24,0,3.05,0);b(.04,1.6,.04,.4,.8,.25);
 const cy=(r1,r2,h,y)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,10),M.it);o.position.y=y;itMesh.add(o)};cy(.32,.32,.03,3.22);cy(.19,.2,.4,3.42);}
// ---------- world ----------
let world=null,COL=[],TALL=[],beds=[],picks=[],accs=[],hangers=[],holeL=[];
const HOLES=[[2,2],[10,2],[11,2],[14,2],[6,4],[12,4],[3,6]];
const box=(x,y,z,w,h,d,m,col=1)=>{const o=new THREE.Mesh(BOX,m);o.scale.set(w,h,d);o.position.set(x,y,z);world.add(o);
 if(col){const c={x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2};COL.push(c);if(h>=1.8)TALL.push(c);}return o;};
function build(seed){
 if(world){world.traverse(o=>o.isInstancedMesh&&o.dispose());scene.remove(world);}
 world=new THREE.Group();scene.add(world);COL=[];TALL=[];beds=[];picks=[];accs=[];hangers=[];holeL=[];sd=seed;
 box(W*CELL/2,-.1,Hh*CELL/2,W*CELL,.2,Hh*CELL,M.floor,0);
 const cells=[];for(let z=0;z<Hh;z++)for(let x=0;x<W;x++)if(reg(x,z)!=='#'&&!HOLES.some(h=>h[0]===x&&h[1]===z))cells.push([x,z]);
 const im=new THREE.InstancedMesh(BOX,M.ceil,cells.length),m4=new THREE.Matrix4(),q=new THREE.Quaternion();
 cells.forEach(([x,z],i)=>{m4.compose(new THREE.Vector3((x+.5)*CELL,3.3,(z+.5)*CELL),q,new THREE.Vector3(CELL,.2,CELL));im.setMatrixAt(i,m4)});im.frustumCulled=false;world.add(im);
 EDGES.forEach(e=>{const ax=e.d==='z',cx=ax?(e.x+.5)*CELL:(e.x+1)*CELL,cz=ax?(e.z+1)*CELL:(e.z+.5)*CELL,T=.3;
  const seg=(o,len,h,y)=>box(ax?cx+o:cx,y,ax?cz:cz+o,ax?len:T,h,ax?T:len,M.wall);
  if(!e.door){seg(0,CELL+T,WH,WH/2);
   if((e.a==='#'||e.b==='#')&&(e.x+e.z)%2===0){const o=e.b==='#'?-.17:.17;box(ax?cx:cx+o,1.8,ax?cz+o:cz,ax?1.8:.05,1.1,ax?.05:1.8,M.win,0);}}
  else{seg(-1.5,1,WH,WH/2);seg(1.5,1,WH,WH/2);seg(0,2,.7,2.85);}});
 DOORS.forEach(d=>{const ax=d.d==='z';d.ax=ax;d.cx=ax?(d.x+.5)*CELL:(d.x+1)*CELL;d.cz=ax?(d.z+1)*CELL:(d.z+.5)*CELL;d.portal=R_()<.2;d.open=false;d.t=0;
  const g=new THREE.Group();g.position.set(d.cx,1.25,d.cz);const p=new THREE.Mesh(BOX,M.door);p.scale.set(ax?2:.12,2.5,ax?.12:2);g.add(p);d.g=g;world.add(g);
  d.col={x0:d.cx-(ax?1:.06),x1:d.cx+(ax?1:.06),z0:d.cz-(ax?.06:1),z1:d.cz+(ax?.06:1),door:d};COL.push(d.col);TALL.push(d.col);});
 furnish();
 // pickups
 const tables=[];for(const x of[39,43,47])for(const z of[7,11])tables.push([x,z]);
 tables.forEach(([x,z])=>pick('f',x+.3,.97,z));
 const L='RSCPDMTOHA';for(let i=0;i<10;i++){const r=room(L[Math.floor(R_()*L.length)]);pick('b',r.x0+1.5+R_()*(r.x1-r.x0-3),.15,r.z0+1.5+R_()*(r.z1-r.z0-3));}
 // accessories: 3 hats on beds/hangers, 1 cane embedded in a door
 const spots=beds.map(b=>({x:b.x,y:.78,z:b.z+.3})).concat(hangers);
 for(let k=0;k<3;k++){const s=spots.splice(Math.floor(R_()*spots.length),1)[0],g=new THREE.Group();
  const a=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.03,10),M.hat),b=new THREE.Mesh(new THREE.CylinderGeometry(.2,.21,.3,10),M.hat);b.position.y=.16;g.add(a,b);g.position.set(s.x,s.y,s.z);world.add(g);accs.push({type:'hat',x:s.x,z:s.z,seen:false});}
 {const d=DOORS[Math.floor(R_()*DOORS.length)],g=d.g,ax=d.ax;const st=new THREE.Mesh(BOX,M.hat);st.scale.set(ax?.05:1.6,.05,ax?1.6:.05);st.position.set(ax?.4:0,.1,ax?0:.4);
  const cr=new THREE.Mesh(BOX,M.hat);cr.scale.set(ax?.2:.05,.05,ax?.05:.2);cr.position.set(ax?.4:(.8),.1,ax?.8:.4);g.add(st,cr);accs.push({type:'cane',x:d.cx,z:d.cz,seen:false});}
 const spawn=room('P');
 HOLES.forEach(([x,z])=>{const s=new THREE.SpotLight(0x7f9bd0,1.8,14,.55,.5,1.2),px=(x+.5)*CELL,pz=(z+.5)*CELL;s.position.set(px,6,pz);s.target.position.set(px,0,pz);world.add(s,s.target);holeL.push(s);});
 return spawn;}
function pick(t,x,y,z){const m=new THREE.Mesh(BOX,t==='f'?M.food:M.batt);m.scale.set(t==='f'?.26:.16,t==='f'?.3:.3,t==='f'?.26:.16);m.position.set(x,y,z);world.add(m);picks.push({t,x,z,m,on:true});}
function furnish(){
 const bed=(x,z)=>{box(x,.3,z,1,.5,2,M.metal);COL[COL.length-1].bed=1;box(x,.62,z,.9,.15,1.9,M.bed,0);box(x,.75,z-.8,.5,.1,.3,M.bed,0);beds.push({x,z});};
 const desk=(x,z,w=1.8,d=.8)=>box(x,.4,z,w,.8,d,M.wood),cab=(x,z)=>box(x,.9,z,.9,1.8,.5,M.metal);
 const hang=(x,z)=>{box(x,.9,z,.08,1.8,.08,M.metal);box(x,1.75,z,.6,.05,.05,M.metal,0);hangers.push({x,y:1.85,z});};
 desk(12,7,6,1);box(10,.25,9,.5,.5,.5,M.wood);box(14,.25,9,.5,.5,.5,M.wood);hang(6,5);hang(7,5);box(17,.25,13,2.4,.5,1,M.bed);
 desk(25,6);desk(31,6);desk(30,10,2,1);cab(34,4.5);cab(35,4.5);hang(22,5);
 box(44,.5,4.8,10,1,.8,M.metal);for(const x of[39,43,47])for(const z of[7,11]){desk(x,z,2.4,1);box(x,.2,z+.9,2.2,.4,.4,M.wood);}
 [54.5,58.5,62.5,66.5].forEach(x=>bed(x,6));[56.5,60.5,64.5].forEach(x=>box(x,1.1,6,.15,2.2,4,M.wall));box(64,.4,13,2,.8,1,M.metal);box(56,.4,13,.7,.8,.7,M.metal);
 [6,10,14,17].forEach(x=>{bed(x,26.5);bed(x,30)});[5,15,17].forEach(x=>cab(x,20.4));
 [24,28,32].forEach(x=>bed(x,29));cab(33,20.4);cab(34,20.4);cab(35,20.4);
 [40,44,48].forEach(x=>box(x,1.2,29,1,2.4,5,M.metal));box(38.5,.3,22,1,.6,1,M.wood);
 desk(56,29);desk(61,29);desk(66,29);desk(61,24);cab(55,31.6);cab(56,31.6);hang(66,22);
 [[8,19.3],[30,16.7],[47,19.3],[62,16.7]].forEach(([x,z])=>box(x,.4,z,.8,.8,.8,M.wood));}
// ---------- state ----------
const P={x:0,z:0,yaw:0,pitch:0,vx:0,vz:0,h:100,st:100,bt:100,on:true,exh:false,wake:0,bob:0};
const IT={x:0,z:0,state:'roaming',path:[],wait:0,rested:false,last:null,sN:0,mT:0,hideT:0,seenT:0,rep:0,face:0,cool:0};
let gm=0,evNext=10,ev=0,seed=1,state='menu',seq=null,seedUsed=0,tgt=null,saveT=0,noteT=0;
const keys={};
const cellOf=(x,z)=>[clamp(Math.floor(x/CELL),0,W-1),clamp(Math.floor(z/CELL),0,Hh-1)];
const hit=(x,z,r)=>{for(const c of COL){if(c.door&&c.door.open)continue;if(x>c.x0-r&&x<c.x1+r&&z>c.z0-r&&z<c.z1+r)return true}return false};
function free(x,z){for(let k=0;k<30;k++){const tx=x+(k?rnd(-1.8,1.8):0),tz=z+(k?rnd(-1.8,1.8):0);if(!hit(tx,tz,.45))return[tx,tz]}return[x,z]}
function los(ax,az,bx,bz){const d=Math.hypot(bx-ax,bz-az),n=Math.ceil(d/.5);for(let i=1;i<n;i++){const x=ax+(bx-ax)*i/n,z=az+(bz-az)*i/n;
 for(const c of TALL){if(c.door&&c.door.open)continue;if(x>c.x0&&x<c.x1&&z>c.z0&&z<c.z1)return false}}return true}
function resolve(){const r=.35;for(const c of COL){if(c.door&&c.door.open)continue;if(c.bed&&P.wake>0)continue;
 const nx=clamp(P.x,c.x0,c.x1),nz=clamp(P.z,c.z0,c.z1),ex=P.x-nx,ez=P.z-nz,d2=ex*ex+ez*ez;
 if(d2<r*r){if(d2>1e-6){const d=Math.sqrt(d2);P.x+=ex/d*(r-d);P.z+=ez/d*(r-d);}else{const l=P.x-c.x0,rr=c.x1-P.x,t=P.z-c.z0,b=c.z1-P.z,m=Math.min(l,rr,t,b);
  if(m===l)P.x=c.x0-r;else if(m===rr)P.x=c.x1+r;else if(m===t)P.z=c.z0-r;else P.z=c.z1+r;}}}}
// ---------- IT AI ----------
const psychCells=[];for(let z=0;z<Hh;z++)for(let x=0;x<W;x++)if(reg(x,z)==='P')psychCells.push([x,z]);
const planTo=(tx,tz)=>{const[cx,cz]=cellOf(IT.x,IT.z);IT.path=path(cx,cz,tx,tz)};
const goLast=()=>{if(IT.last){const[x,z]=cellOf(...IT.last);planTo(x,z)}};
function search(cx,cz){const{dist}=bfs(cx,cz),c=[];for(let i=0;i<W*Hh;i++)if(dist[i]>=1&&dist[i]<=4)c.push(i);if(c.length){const i=c[Math.floor(Math.random()*c.length)];planTo(i%W,(i/W)|0);}}
function itNext(){const[cx,cz]=cellOf(IT.x,IT.z),s=IT.state;
 if(s==='investigating'){IT.state='searching';IT.sN=3;search(cx,cz);}
 else if(s==='searching'){if(--IT.sN>0)search(cx,cz);else{IT.state='returning';const c=psychCells[Math.floor(Math.random()*psychCells.length)];planTo(c[0],c[1]);}}
 else if(s==='pursuing'){IT.state='investigating';goLast();}
 else{if(!IT.rested){IT.rested=true;IT.wait=reg(cx,cz)==='P'?rnd(10,20):rnd(2,5);return}
  IT.rested=false;IT.state='roaming';
  if(Math.random()<.45){const c=psychCells[Math.floor(Math.random()*psychCells.length)];planTo(c[0],c[1]);}
  else{let x,z;do{x=Math.floor(Math.random()*W);z=Math.floor(Math.random()*Hh)}while(reg(x,z)==='#');planTo(x,z);}}}
function itUpdate(dt){
 const can=P.st>=70&&accs.some(a=>a.seen);IT.mT=can?IT.mT+dt:0;IT.hideT=Math.max(0,IT.hideT-dt);IT.cool=Math.max(0,IT.cool-dt);
 const d=Math.hypot(IT.x-P.x,IT.z-P.z),vis=can&&IT.mT>1.5&&IT.hideT<=0;let sees=false;
 if(vis){sees=los(IT.x,IT.z,P.x,P.z);const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);
  if(d>16&&sees&&((IT.x-P.x)*fx+(IT.z-P.z)*fz)/d>Math.cos(S.fov*.0087)){IT.hideT=10;itMesh.visible=false;}
  else itMesh.visible=true;}else itMesh.visible=false;
 if(!can&&IT.state==='pursuing'){IT.state='investigating';goLast();}
 if(itMesh.visible&&sees&&d<14&&IT.cool<=0&&IT.state!=='pursuing'){IT.state='pursuing';IT.seenT=0;IT.last=[P.x,P.z];}
 if(IT.state==='pursuing'){if(sees){IT.last=[P.x,P.z];IT.seenT=0;IT.rep-=dt;if(IT.rep<=0){IT.rep=.4;const[x,z]=cellOf(P.x,P.z);planTo(x,z);}
   if(d<1.4&&IT.cool<=0&&!seq){seq={k:'cap',t:0};}}else{IT.seenT+=dt;if(IT.seenT>4){IT.state='investigating';goLast();}}}
 const spd={roaming:1.5,returning:1.8,searching:1.9,investigating:2.6,pursuing:D.sp}[IT.state];
 if(ev>0&&IT.state!=='pursuing'){IT.state='investigating';if(IT.rep<=0){IT.rep=.5;goLast();}IT.rep-=dt;IT.wait=0;}
 if(IT.state==='pursuing'&&sees&&d<5){const dx=P.x-IT.x,dz=P.z-IT.z;IT.x+=dx/d*spd*dt;IT.z+=dz/d*spd*dt;IT.face=Math.atan2(dx,dz);}
 else if(IT.wait>0){IT.wait-=dt;if(IT.wait<=0)itNext();}
 else if(!IT.path.length)itNext();
 else{const[cx,cz]=IT.path[0],tx=(cx+.5)*CELL,tz=(cz+.5)*CELL,dx=tx-IT.x,dz=tz-IT.z,dd=Math.hypot(dx,dz);
  if(dd<=spd*dt+.05){IT.x=tx;IT.z=tz;IT.path.shift();}else{IT.x+=dx/dd*spd*dt;IT.z+=dz/dd*spd*dt;IT.face=Math.atan2(dx,dz);}}
 itMesh.position.set(IT.x,0,IT.z);itMesh.rotation.y=IT.face;}
// ---------- sequences ----------
const fade=$('fade');
function portalJump(){const[cx,cz]=cellOf(IT.x,IT.z),{dist}=bfs(cx,cz),c=[];for(let i=0;i<W*Hh;i++)if(dist[i]>=2&&dist[i]<=4)c.push(i);
 const i=c[Math.floor(Math.random()*c.length)],p=free((i%W+.5)*CELL,((i/W|0)+.5)*CELL);P.x=p[0];P.z=p[1];P.vx=P.vz=0;}
function respawn(){let b=beds[0],bd=1e9;beds.forEach(o=>{const d=Math.hypot(o.x-P.x,o.z-P.z);if(d<bd){bd=d;b=o}});
 P.x=b.x;P.z=b.z;P.h=Math.max(5,P.h-D.pen);P.st=Math.min(P.st,20);P.exh=true;P.wake=3;P.vx=P.vz=0;IT.cool=15;IT.hideT=15;IT.state='returning';IT.last=null;IT.path=[];IT.wait=0;
 const c=psychCells[Math.floor(Math.random()*psychCells.length)];planTo(c[0],c[1]);note('You wake on a bed. You do not remember lying down.');}
function seqUpdate(dt){if(!seq)return;seq.t+=dt;const t=seq.t;
 if(seq.k==='portal'){fade.style.opacity=t<.15?t/.15:Math.max(0,1-(t-.15)/.5);if(!seq.done&&t>=.15){seq.done=1;portalJump();}if(t>.65){fade.style.opacity=0;seq=null;}}
 else{fade.style.opacity=t<1.5?t/1.5:(t<2.2?1:Math.max(0,1-(t-2.2)/2));if(!seq.done&&t>=1.5){seq.done=1;respawn();}if(t>4.2){fade.style.opacity=0;seq=null;}}}
function note(t){const n=$('note');n.textContent=t;n.style.opacity=1;noteT=4;}
// ---------- update ----------
function update(dt){
 gm+=dt*.2;if(gm>=360)return win();
 if(gm>=evNext){evNext+=10;ev=5;document.body.classList.add('ev');$('mm').classList.add('ev');IT.last=[P.x,P.z];}
 if(ev>0){IT.last=[P.x,P.z];ev-=dt;if(ev<=0){ev=0;document.body.classList.remove('ev');$('mm').classList.remove('ev');}}
 const lock=P.wake>0||(seq&&seq.k==='cap');
 const ix=(keys.KeyD?1:0)-(keys.KeyA?1:0),iz=(keys.KeyS?1:0)-(keys.KeyW?1:0),mv=(ix||iz)&&!lock;
 if(P.st<=0)P.exh=true;else if(P.st>=20)P.exh=false;
 const spr=mv&&keys.ShiftLeft&&!P.exh&&P.st>0;
 if(spr)P.st=Math.max(0,P.st-18*dt);
 else if(P.h<20)P.st=Math.max(5,P.st-2*dt);
 else P.st=Math.min(100,P.st+(mv?5:10)*clamp(P.h/40,.3,1)*dt);
 const sp=(spr?5.4:3.2)*(.75+.25*P.st/100),fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),rx=Math.cos(P.yaw),rz=-Math.sin(P.yaw);
 let wx=rx*ix-fx*iz,wz=rz*ix-fz*iz;const wl=Math.hypot(wx,wz)||1;wx=wx/wl*sp*(mv?1:0);wz=wz/wl*sp*(mv?1:0);
 const a=Math.min(1,dt*10);P.vx+=(wx-P.vx)*a;P.vz+=(wz-P.vz)*a;
 P.x+=P.vx*dt;resolve();P.z+=P.vz*dt;resolve();
 P.h=Math.max(0,P.h-D.hun*dt);
 if(P.on&&P.bt>0){P.bt=Math.max(0,P.bt-D.bat*dt);if(P.bt<=0)P.on=false;}
 fl.intensity=P.on?(P.bt<15?2.4*(Math.random()<.15?.1:1):2.4):0;
 P.wake=Math.max(0,P.wake-dt);
 const spdN=Math.hypot(P.vx,P.vz);P.bob+=spdN*dt*2.2;
 // pickups
 for(const p of picks)if(p.on&&Math.hypot(p.x-P.x,p.z-P.z)<1.1){p.on=false;p.m.visible=false;if(p.t==='f'){P.h=Math.min(100,P.h+35);note('You eat.');}else{P.bt=Math.min(100,P.bt+40);note('Battery replaced.');}}
 // doors + accessories
 tgt=null;let best=1e9;for(const d of DOORS){const dd=Math.hypot(d.cx-P.x,d.cz-P.z);if(dd<2.6&&dd<best&&((d.cx-P.x)*fx+(d.cz-P.z)*fz)/dd>.45){best=dd;tgt=d}}
 $('prompt').textContent=tgt&&!seq?'[E] '+(tgt.open?'Close':'Open'):'';
 for(const d of DOORS){d.t+=((d.open?1:0)-d.t)*Math.min(1,dt*8);const o=d.t*1.9;d.g.position.set(d.cx+(d.ax?o:0),1.25,d.cz+(d.ax?0:o));}
 for(const ac of accs)if(!ac.seen){const dd=Math.hypot(ac.x-P.x,ac.z-P.z);if(dd<3.5&&((ac.x-P.x)*fx+(ac.z-P.z)*fz)/dd>.75&&los(P.x,P.z,ac.x,ac.z)){ac.seen=true;note(ac.type==='hat'?'A top hat. It does not belong here.':'Something is lodged in the door.');}}
 itUpdate(dt);seqUpdate(dt);
 if(noteT>0){noteT-=dt;if(noteT<=0)$('note').style.opacity=0;}
 saveT+=dt;if(saveT>5){saveT=0;save();}
 // camera
 const eye=P.wake>0?.5+1.15*(1-P.wake/3):1.65;
 cam.position.set(P.x,eye+Math.sin(P.bob)*.04*Math.min(1,spdN/3),P.z);cam.rotation.set(P.pitch,P.yaw,Math.sin(P.bob*.5)*.008*Math.min(1,spdN/3),'YXZ');
 light();}
function light(){const t=gm/360,d=clamp((t-.7)/.3,0,1),c=new THREE.Color();
 c.setHex(0x05070a).lerp(new THREE.Color(0xa7b2b4),d);scene.background.copy(c);scene.fog.color.copy(c);scene.fog.density=.05-.03*d;
 amb.color.setHex(0x18202c).lerp(new THREE.Color(0x9aa0a0),d);amb.intensity=.55+.55*d;
 holeL.forEach(s=>{s.color.setHex(0x7f9bd0).lerp(new THREE.Color(0xfff0d0),d);s.intensity=1.8+1.2*d});
 M.win.color.setHex(0x3a4a63).lerp(new THREE.Color(0xdbe6ee),d);}
function win(){state='end';document.exitPointerLock();localStorage.removeItem('fac_save');document.body.classList.remove('ev');show('end');}
// ---------- minimap ----------
const mmc=$('mm'),mx=mmc.getContext('2d'),mb=document.createElement('canvas');mb.width=260;mb.height=140;
(function(){const g=mb.getContext('2d'),s=14,ox=4,oy=7;g.fillStyle='#07090a';g.fillRect(0,0,260,140);
 for(let z=0;z<Hh;z++)for(let x=0;x<W;x++){const r=reg(x,z);if(r==='#')continue;g.fillStyle=r==='H'||r==='A'?'#1c2420':'#2a2f35';g.fillRect(ox+x*s,oy+z*s,s,s);}
 g.lineWidth=1.5;EDGES.forEach(e=>{const ax=e.d==='z',x0=ox+(ax?e.x:e.x+1)*s,y0=oy+(ax?e.z+1:e.z)*s,x1=ax?x0+s:x0,y1=ax?y0:y0+s;
  const seg=(a,b,c,d2,col)=>{g.strokeStyle=col;g.beginPath();g.moveTo(a,b);g.lineTo(c,d2);g.stroke()};
  if(!e.door)seg(x0,y0,x1,y1,'#9aa39c');else{const k=s*.25;if(ax){seg(x0,y0,x0+k,y0,'#9aa39c');seg(x1-k,y0,x1,y0,'#9aa39c');seg(x0+k,y0,x1-k,y0,'#c9a64a');}
   else{seg(x0,y0,x0,y0+k,'#9aa39c');seg(x0,y1-k,x0,y1,'#9aa39c');seg(x0,y0+k,x0,y1-k,'#c9a64a');}}});
 g.font='7px monospace';g.textAlign='center';g.fillStyle='#8fa29a';for(const L in NAMES){const r=room(L);g.fillText(NAMES[L],ox+r.cx/CELL*s,oy+r.cz/CELL*s+2);}})();
function drawMM(){mmc.style.display=S.mm?'':'none';if(!S.mm)return;mx.drawImage(mb,0,0);
 mx.save();mx.translate(4+P.x/CELL*14,7+P.z/CELL*14);mx.rotate(-P.yaw);mx.fillStyle='#f0f0d8';mx.beginPath();mx.moveTo(0,-5);mx.lineTo(3.5,4);mx.lineTo(-3.5,4);mx.fill();mx.restore();
 if(ev>0){const x=4+IT.x/CELL*14,z=7+IT.z/CELL*14,p=Math.sin(performance.now()/90);mx.fillStyle='#e22';mx.beginPath();mx.arc(x,z,4+p*1.5,0,7);mx.fill();mx.strokeStyle='#e22';mx.beginPath();mx.arc(x,z,9+p*2,0,7);mx.stroke();}}
// ---------- HUD / loop ----------
function hud(){$('bH').style.width=P.h+'%';$('bS').style.width=P.st+'%';$('bB').style.width=P.bt+'%';
 const s=gm*60|0,p=n=>String(n).padStart(2,'0');$('clock').textContent=`${p(s/3600|0)}:${p(s/60%60|0)}:${p(s%60)}`;const[cx,cz]=cellOf(P.x,P.z);$('room').textContent=NAMES[reg(cx,cz)]||'';}
let last=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;
 if(state==='play'){update(dt);hud();drawMM();}
 pm.uniforms.br.value=S.br;pm.uniforms.fx.value=S.fx?1:0;pm.uniforms.time.value=Math.random()*100;
 R.setRenderTarget(rt);R.render(scene,cam);R.setRenderTarget(null);R.render(pscene,pcam);}
// ---------- save / start ----------
function save(){if(state!=='play')return;localStorage.setItem('fac_save',JSON.stringify({seed,gm,evNext,h:P.h,st:P.st,bt:P.bt,x:P.x,z:P.z,yaw:P.yaw,on:P.on,it:[IT.x,IT.z],diff:S.diff,
 seen:accs.map(a=>+a.seen),taken:picks.map(p=>+!p.on),open:DOORS.map(d=>+d.open)}));}
function start(cont){let sv=null;if(cont)sv=JSON.parse(localStorage.getItem('fac_save')||'null');seed=sv?sv.seed:Math.floor(Math.random()*1e9);
 if(sv){S.diff=sv.diff;D=DF[S.diff];}
 const ps=build(seed),s=room('S');Object.assign(P,{x:s.cx,z:s.z1-2,yaw:0,pitch:0,vx:0,vz:0,h:100,st:100,bt:100,on:true,exh:false,wake:0,bob:0});
 Object.assign(IT,{x:ps.cx,z:ps.cz,state:'roaming',path:[],wait:3,rested:true,last:null,mT:0,hideT:0,seenT:0,rep:0,cool:0,sN:0});
 gm=0;evNext=10;ev=0;seq=null;fade.style.opacity=0;document.body.classList.remove('ev');
 if(sv){gm=sv.gm;evNext=sv.evNext;Object.assign(P,{h:sv.h,st:sv.st,bt:sv.bt,x:sv.x,z:sv.z,yaw:sv.yaw,on:sv.on});IT.x=sv.it[0];IT.z=sv.it[1];
  accs.forEach((a,i)=>a.seen=!!sv.seen[i]);picks.forEach((p,i)=>{if(sv.taken[i]){p.on=false;p.m.visible=false}});DOORS.forEach((d,i)=>{d.open=!!sv.open[i];d.t=d.open?1:0});}
 show(null);$('hud').classList.remove('hidden');state='play';$('gl').requestPointerLock();}
// ---------- UI ----------
const screens=['main','settings','credits','pause','end'];let cur='main',prev='main';
function show(id){cur=id;screens.forEach(s=>$(s).classList.toggle('hidden',s!==id));}
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{const g=b.dataset.go;if(g==='back')show(prev);else{prev=cur;show(g)}});
const refreshCont=()=>$('bCont').disabled=!localStorage.getItem('fac_save');
$('bNew').onclick=()=>start(false);$('bCont').onclick=()=>start(true);
$('bRes').onclick=()=>{show(null);state='play';$('gl').requestPointerLock();};
$('bQuit').onclick=()=>{save();state='menu';$('hud').classList.add('hidden');refreshCont();show('main');};
$('bEnd').onclick=()=>{state='menu';$('hud').classList.add('hidden');refreshCont();show('main');};
document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement!==$('gl')&&state==='play'){state='paused';save();show('pause');}});
const sv=()=>localStorage.setItem('fac_set',JSON.stringify(S));
$('diff').value=S.diff;$('diff').onchange=e=>{S.diff=e.target.value;D=DF[S.diff];sv()};
[['sBr','br'],['sMs','ms'],['sFov','fov']].forEach(([i,k])=>{$(i).value=S[k];$(i).oninput=e=>{S[k]=+e.target.value;if(k==='fov')resize();sv()}});
$('sGq').value=S.gq;$('sGq').onchange=e=>{S.gq=e.target.value;resize();sv()};
$('sFx').checked=S.fx;$('sFx').onchange=e=>{S.fx=e.target.checked;sv()};$('sMm').checked=S.mm;$('sMm').onchange=e=>{S.mm=e.target.checked;sv()};
addEventListener('mousemove',e=>{if(document.pointerLockElement===$('gl')&&state==='play'&&!(seq&&seq.k==='cap')&&P.wake<=0){P.yaw-=e.movementX*.0022*S.ms;P.pitch=clamp(P.pitch-e.movementY*.0022*S.ms,-1.4,1.4);}});
addEventListener('keydown',e=>{keys[e.code]=true;if(state!=='play')return;
 if(e.code==='KeyF'&&P.bt>0)P.on=!P.on;
 if(e.code==='KeyE'&&tgt&&!seq){if(tgt.open){if(Math.hypot(tgt.cx-P.x,tgt.cz-P.z)>1.4)tgt.open=false;}else if(tgt.portal)seq={k:'portal',t:0};else tgt.open=true;}});
addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('blur',()=>{for(const k in keys)keys[k]=false});
resize();refreshCont();show('main');build(1);requestAnimationFrame(frame);
