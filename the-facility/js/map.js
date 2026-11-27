// Static facility layout. One char per 4m cell. '#' = void. Layout never changes at runtime.
export const CELL=4,WH=3.2,W=18,Hh=9;
export const GRID=[
"##################",
"#RRRRSSSSCCCCPPPP#",
"#RRRRSSSSCCCCPPPP#",
"#RRRRSSSSCCCCPPPP#",
"#HHHHHHHHAAAAAAAA#",
"#DDDDMMMMTTTTOOOO#",
"#DDDDMMMMTTTTOOOO#",
"#DDDDMMMMTTTTOOOO#",
"##################"];
export const NAMES={R:'Reception',S:'Security Office',C:'Cafeteria',P:'Psych Ward',D:'Dormitories',M:'Medical',T:'Storage',O:'Offices',H:'Main Hall',A:'Maintenance Corridor'};
export const reg=(x,z)=>GRID[z]?.[x]??'#';
const corr=c=>c==='H'||c==='A';
export const same=(a,b)=>a===b||(corr(a)&&corr(b));
// d:'z' = door on the edge between (x,z) and (x,z+1); d:'x' = between (x,z) and (x+1,z)
export const DOORS=[[2,3,'z'],[6,3,'z'],[10,3,'z'],[14,3,'z'],[2,4,'z'],[6,4,'z'],[10,4,'z'],[14,4,'z'],[12,2,'x'],[4,2,'x'],[4,6,'x'],[8,6,'x'],[12,6,'x']].map(([x,z,d],id)=>({x,z,d,id}));
export const doorAt=(x,z,d)=>DOORS.find(o=>o.x===x&&o.z===z&&o.d===d)||null;
export const EDGES=[];
for(let z=0;z<Hh;z++)for(let x=0;x<W;x++)for(const d of['x','z']){
 const nx=d==='x'?x+1:x,nz=d==='z'?z+1:z,a=reg(x,z),b=reg(nx,nz);
 if(same(a,b))continue;EDGES.push({x,z,d,a,b,door:doorAt(x,z,d)});}
export function canStep(ax,az,bx,bz){
 const a=reg(ax,az),b=reg(bx,bz);if(b==='#'||a==='#')return false;if(same(a,b))return true;
 return !!(bx!==ax?doorAt(Math.min(ax,bx),az,'x'):doorAt(ax,Math.min(az,bz),'z'));}
export function bfs(sx,sz){
 const k=(x,z)=>z*W+x,dist=new Int16Array(W*Hh).fill(-1),prev=new Int16Array(W*Hh).fill(-1);dist[k(sx,sz)]=0;const q=[[sx,sz]];
 for(let i=0;i<q.length;i++){const[x,z]=q[i];for(const[dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz;
  if(nx<0||nz<0||nx>=W||nz>=Hh||dist[k(nx,nz)]>=0||!canStep(x,z,nx,nz))continue;dist[k(nx,nz)]=dist[k(x,z)]+1;prev[k(nx,nz)]=k(x,z);q.push([nx,nz]);}}
 return{dist,prev};}
export function path(sx,sz,tx,tz){const{dist,prev}=bfs(sx,sz);if(dist[tz*W+tx]<0)return[];const o=[];let c=tz*W+tx;while(c!==sz*W+sx){o.push([c%W,(c/W)|0]);c=prev[c];}return o.reverse();}
export function room(L){let x0=99,x1=-1,z0=99,z1=-1;for(let z=0;z<Hh;z++)for(let x=0;x<W;x++)if(reg(x,z)===L){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}
 const r={x0:x0*CELL,x1:(x1+1)*CELL,z0:z0*CELL,z1:(z1+1)*CELL};r.cx=(r.x0+r.x1)/2;r.cz=(r.z0+r.z1)/2;return r;}
