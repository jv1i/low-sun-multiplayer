// An original old station wagon with a surfboard on the roof, built from cross-sections. y forward, x right, z up, wheels on z = 0.
// what each vertex belongs to (first shader value): 0 shell, 1 tyre and rim, 2 bumper, 3 black trim, 4 roof rack, 5 surfboard, 6 bright metal: lamp rings, gutters, handles
// it is built when the page loads. build/car.mjs hands the same shape to the light tracer
import {mix,sst,clamp,cross,nrm,sub,add,mul} from './world.js';
const {abs,pow,cos,sin,min,max,PI,sqrt,hypot}=Math;
class Mesh{
  constructor(){this.v=[];this.i=[];this.n=0}
  vert(p,n,a){this.v.push(...p,...n,...a);return this.n++}
  quad(a,b,c,d){this.i.push(a,b,c,a,c,d)}
  done(){return{v:new Float32Array(this.v),i:new Uint32Array(this.i)}}
}
export const CAR={front:2.28,axF:1.36,axR:-1.32,r:.318,track:.735};
const half=y=>.862*(1-.040*pow(abs(y)/2.2,3)),belt=y=>y>.9?mix(.925,.845,sst(.9,2.25,y)):.925+.012*sst(-.5,-2.2,y);
const roof=y=>{const b=belt(y);return y>1.10?b+.050-.03*sst(1.7,2.28,y):y>.34?mix(1.392,b+.050,(y-.34)/.76):y>-1.93?1.405-.018*pow((y+.75)/1.2,2):mix(1.380,.985,clamp((-1.93-y)/.30,0,1))};
function section(y){const w=half(y),b=belt(y),t=roof(y),h=t-b,xe=w-.062-.30*max(0,h-.05),P=[[w-.075,.235],[w-.030,.265],[w-.010,.33],[w-.002,.43],[w+.002,.55],[w+.004,.655],[w-.006,.672],[w-.008,.76],[w-.016,.84],[w-.032,b-.022],[w-.046,b-.004],[w-.058,b+min(.012,h*.2)]];
  const z0=b+min(.012,h*.2),z1=t-min(.070,h*.45);for(let i=1;i<=5;i++)P.push([mix(w-.062,xe,i/5),mix(z0,z1,i/5)]);P.push([xe-.018,mix(z1,t,.45)],[xe-.055,mix(z1,t,.75)],[xe-.13,mix(z1,t,.90)],[xe*.55,t-.004],[0,t]);return P}
function skin(m,rows,kind){const n=rows[0].length,b=m.n,N=rows.map(r=>r.map(()=>[0,0,0]));const F=[];for(let j=0;j<rows.length-1;j++)for(let i=0;i<n-1;i++){const a=rows[j][i],c=rows[j][i+1],d=rows[j+1][i+1],e=rows[j+1][i],f=cross(sub(d,a),sub(e,c));for(const[J,I]of[[j,i],[j,i+1],[j+1,i+1],[j+1,i]])N[J][I]=add(N[J][I],f)}
  rows.forEach((r,j)=>r.forEach((p,i)=>m.vert(p,nrm(N[j][i]),[kind,0,0,1])));for(let j=0;j<rows.length-1;j++)for(let i=0;i<n-1;i++){const a=b+j*n+i;m.quad(a,a+1,a+n+1,a+n)}}
// where two parts of the shell meet, they share one direction, so that the light runs round the corner
function weld(m,from,at){const K=new Map(),key=i=>[0,1,2].map(j=>Math.round(m.v[i*10+j]*2e3)).join();for(let i=from;i<at;i++)K.set(key(i),[...(K.get(key(i))||[]),i]);for(let i=at;i<m.n;i++){const l=K.get(key(i));if(!l)continue;const n=nrm([i,l[0]].map(q=>[3,4,5].map(j=>m.v[q*10+j])).reduce(add));for(const q of[i,...l])for(let j=0;j<3;j++)m.v[q*10+3+j]=n[j]}}
// how far out the flank stands at y, z
const flank=(y,z)=>{const P=section(y);for(let i=1;i<P.length;i++)if(z<=P[i][1])return mix(P[i-1][0],P[i][0],clamp((z-P[i-1][1])/max(1e-6,P[i][1]-P[i-1][1]),0,1));return 0};
// a thin round bar along the points of a line, closed at both ends
function bar(m,L,r,kind,n=6){const R=L.map((p,i)=>{const d=nrm(sub(L[min(i+1,L.length-1)],L[max(0,i-1)])),u=nrm(cross(d,abs(d[2])>.8?[1,0,0]:[0,0,1])),v=cross(u,d);return Array.from({length:n+1},(_,k)=>{const a=k/n*2*PI;return add(p,add(mul(u,cos(a)*r),mul(v,sin(a)*r)))})});skin(m,[R[0].map(()=>L[0]),...R,R[0].map(()=>L.at(-1))],kind)}
export function wagon(){const m=new Mesh();
  const Y=[-2.27,-2.262,-2.248,-2.225,-2.19,-2.14,-2.04,-1.96,-1.93,-1.90,-1.82,-1.68,-1.5,-1.3,-1.1,-.9,-.7,-.5,-.3,-.1,.1,.24,.31,.34,.37,.44,.56,.7,.84,.98,1.06,1.10,1.14,1.18,1.22,1.31,1.4,1.5,1.6,1.7,1.8,1.88,1.96,2.01,2.06,2.12,2.17,2.21,2.238,2.256,2.265];
  const rows=Y.map(y=>{const e=clamp((abs(y)-2.06)/.212,0,1),k=1-.105*(1-sqrt(max(0,1-e*e)));const P=section(y).map(([x,z])=>[x*k,y,mix(z,.60,(1-sqrt(max(0,1-e*e)))*.10)]);return[...P.map(p=>[-p[0],p[1],p[2]]),...P.slice(0,-1).reverse()]});
  skin(m,rows,0);
  // nose and tail. the panel with grille and lamps is let into the nose by PAN metres, with walls all round, so that its depth is real
  const half_=(rows[0].length+1)/2,PAN=.034,XS=[0,.12,.24,.36,.48,.60,.66,.700,.7055,.711,.722,.735,.748,9];
  for(const[r,s]of[[rows[0],-1],[rows.at(-1),1]]){const O=r.slice(half_-1).map(p=>[abs(p[0]),p[2]]).reverse(),E=r.slice(0,half_).map(p=>[abs(p[0]),p[2]]),wide=z=>{for(let i=1;i<E.length;i++)if(z<=E[i][1]){const a=E[i-1],b=E[i];return mix(a[0],b[0],clamp((z-a[1])/max(1e-6,b[1]-a[1]),0,1))}return 0};
    const Z=[...new Set([E[0][1],.262,.33,.43,.51,.56,.594,.5995,.605,.65,.70,.75,.795,.8005,.806])].map(z=>[wide(z),z]),g=[...Z,...E.filter(p=>p[1]>.812)].map(([x,z],j,l)=>{const q=[],edge=min(1,(l.length-1-j)/4,j/2),dip=s>0?sst(.5975,.603,z)*(1-sst(.797,.8025,z)):0;
      for(let c=-13;c<=13;c++){const X=min(XS[abs(c)],x),t=x?X/x:0;q.push([Math.sign(c)*X,r[0][1]+s*(.022*(1-t*t)*edge-PAN*dip*(1-sst(.7025,.7085,X))),z])}return q});
    const a=m.n;skin(m,s>0?g.map(q=>q.reverse()):g,0);if(m.v[(a+27*5+13)*10+4]*s<0)throw Error('the '+(s>0?'nose':'tail')+' of the car is inside out');weld(m,0,a)}
  // floor, so no light gets under the shell. it reaches the nose, or the sunny road shows through a slit between them, seen through the wheel arch
  {const i=m.vert([-.757,-2.284,.274],[0,0,-1],[3,0,0,1]);m.vert([.757,-2.284,.274],[0,0,-1],[3,0,0,1]);m.vert([.757,2.284,.274],[0,0,-1],[3,0,0,1]);m.vert([-.757,2.284,.274],[0,0,-1],[3,0,0,1]);m.quad(i,i+1,i+2,i+3)}
  // wheels
  const prof=[[.02,.070],[.10,.072],[.14,.060],[.170,.066],[.200,.078],[.206,.090],[.214,.092],[.225,.088],[.285,.098],[.306,.090],[.318,.070],[.318,-.070],[.306,-.090],[.20,-.09]];
  for(const y of[CAR.axF,CAR.axR])for(const s of[-1,1]){const n=36,R=[];for(let i=0;i<=n;i++){const a=i/n*2*PI*s;R.push(prof.map(([r,x])=>[s*(CAR.track+x),y+cos(a)*r,CAR.r+sin(a)*r]))}skin(m,R,1)}
  // bumpers: a rounded bar bent round the corners, its ends closed: open, one saw the sun in the hollow chrome
  for(const s of[1,-1]){const path=[[-.875,1.845],[-.878,1.868],[-.868,2.24],[-.82,2.315],[-.70,2.345],[-.35,2.362],[0,2.368],[.35,2.362],[.70,2.345],[.82,2.315],[.868,2.24],[.878,1.868],[.875,1.845]],sec=[[-.05,.385],[.0,.375],[.018,.392],[.022,.44],[.018,.488],[0,.505],[-.05,.495]];
    skin(m,path.map(([x,y],i)=>{const a=path[max(0,i-1)],b=path[min(path.length-1,i+1)],d=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(...d),nx=-d[1]/l,ny=d[0]/l;const end=i===0||i===path.length-1;return sec.map(([o,z])=>end?[-.05,mix(z,.44,.25)]:[o,z]).map(([o,z])=>[(x+nx*o)*(s>0?1:-1),(y+ny*o)*s,z])}),2)}
  const box=(c,h,k)=>{for(let ax=0;ax<3;ax++)for(const s of[-1,1]){const u=(ax+1)%3,v=(ax+2)%3,N=[0,0,0];N[ax]=s;const q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const p=c.slice();p[ax]+=s*h[ax];p[u]+=a*h[u];p[v]+=b*h[v];return m.vert(p,N,[k,0,0,1])});s>0?m.quad(...q):m.quad(...q.reverse())}};
  for(const s of[-1,1]){{const R=[],pw=(v,e)=>Math.sign(v)*pow(abs(v),e);for(let i=0;i<=8;i++){const t=max(0,(i-1)/7),k=i?sqrt(max(0,1-pow(t,2.8))):0,r=[];for(let j=0;j<=20;j++){const a=j/20*2*PI;r.push([s*.945+.084*k*pw(cos(a),.62),.668+.082*t,.992+.055*k*pw(sin(a),.62)])}R.push(r)}skin(m,R,3);box([s*.872,.70,.952],[.034,.018,.013],3)}
    box([s*.56,-.75,1.445],[.014,.95,.012],4);for(const y of[-1.55,.05])box([s*.56,y,1.42],[.016,.03,.03],4)}for(const y of[-1.35,-.15])box([0,y,1.468],[.62,.02,.011],4);
  // surfboard, fin up
  {const n=30,R=[];for(let i=0;i<=n;i++){const t=i/n*2-1,y=-.62+t*1.24,w=.262*pow(max(0,1-pow(abs(t),2.3)),.62)*(1-.10*t),h=.034*pow(max(0,1-pow(abs(t),4)),.5),z=1.52+.07*t*t*(t>0?1.1:.35),r=[];for(let k=0;k<=16;k++){const a=k/16*2*PI;r.push([cos(a)*w,y,z+sin(a)*h])}R.push(r)}skin(m,R,5);box([0,-1.62,1.60],[.004,.055,.055],3)}
  // lips round the wheel openings: pressed out of the wing and rolled in
  for(const y0 of[CAR.axF,CAR.axR])for(const s of[-1,1]){const R=[];for(let i=0;i<=26;i++){const a=mix(-.06,PI+.06,i/26);R.push([[.3668,-.020],[.3668,.009],[.3705,.0135],[.379,.0125],[.388,.006],[.398,-.002]].map(([r,o])=>{const y=y0+cos(a)*r*s,z=CAR.r+sin(a)*r;return[s*(flank(y,max(z,.30))+o),y,z]}))}skin(m,R,0)}
  for(const s of[-1,1]){
    // rain gutter over the doors, door handles on two feet
    bar(m,Array.from({length:12},(_,i)=>{const y=mix(-1.88,.30,i/11),P=section(y)[16];return[s*(P[0]+.003),y,P[1]+.012]}),.0065,6,5);
    for(const y of[-.27,-1.02]){const x=s*(flank(y,.835)+.020);bar(m,[[x-s*.022,y-.072,.835],[x,y-.062,.835],[x,y+.062,.835],[x-s*.022,y+.072,.835]],.0085,6)}
    // the ring round the lamp
    const R=[];for(let i=0;i<=30;i++){const a=i/30*2*PI*s;R.push([[.079,.004],[.082,.018],[.0875,.026],[.0935,.022],[.0975,.002]].map(([r,o])=>[s*.612+cos(a)*r,2.246+o,.701+sin(a)*r]))}skin(m,R,6);
    // wipers at rest
    const g=(x,y)=>[x,y,roof(y)+.010-.022*pow(abs(x)/.7,3)],o=s<0?-.66:-.03;bar(m,[g(o,1.085),g(o+.26,1.035),g(o+.52,.985)],.0055,3,4);bar(m,[g(o+.30,1.13),g(o+.27,1.036)],.007,3,4)}
  return m.done()}
