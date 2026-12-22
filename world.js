// The road itself: where it runs, how it falls, and the shape of the ground beside it. Shared by the game and by the offline world build.
import coast from './run-coast.js';
export const RHW=3.75;                       // half width of the asphalt, metres
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,sst=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
// ---------- noise
function h2(i,j){let x=(Math.imul(i,374761393)+Math.imul(j,668265263))|0;x=Math.imul(x^(x>>>13),1274126177);return((x^(x>>>16))>>>0)/4294967295}
export function noise(x,y){const i=Math.floor(x),j=Math.floor(y);let a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);return mix(mix(h2(i,j),h2(i+1,j),a),mix(h2(i,j+1),h2(i+1,j+1),a),b)*2-1}
export function fbm(x,y,o=5){let s=0,a=.5;for(let k=0;k<o;k++){s+=a*noise(x,y);x=x*2.03+17.1;y=y*2.03-9.7;a*=.5}return s}
// ---------- the place. what differs from run to run is in run-<name>.js, use() puts one in. whoever imports these names always sees the run in use
export let RUN,COURSE,TOP,FINISH,PARK,JOINT,hillAt,ledgeAt,profile;
export const use=run=>{RUN=run;({COURSE,TOP,FINISH,PARK,JOINT,hillAt,ledgeAt,profile}=run.make({RHW,clamp,mix,sst,noise,fbm}))};
use(coast);
// JOINT: where a road is tied to the world: at which metre of it, at which place and height, and which way it heads there. without one it starts at 0,0, TOP high, heading 0
export class Path{
  constructor(segs=COURSE,step=.5,tie=segs===COURSE&&JOINT){this.step=step;const X=[],Y=[],Z=[],H=[],K=[],G=[];let x=0,y=0,z=TOP,h=0,k0=0,g0=segs[0][2];
    for(const[len,k1,g1]of segs){const n=Math.round(len/step);for(let i=0;i<n;i++){const w=sst(0,1,(i+.5)/n),k=mix(k0,k1,w),g=mix(g0,g1,w);X.push(x);Y.push(y);Z.push(z);H.push(h);K.push(k);G.push(g);h+=k*step;x+=Math.sin(h)*step;y+=Math.cos(h)*step;z-=g*step}k0=k1;g0=g1}
    if(tie){const i=Math.round(tie.at/step),a=tie.h-H[i],c=Math.cos(a),q=Math.sin(a),x0=X[i],y0=Y[i],z0=Z[i];for(let j=0;j<X.length;j++){const dx=X[j]-x0,dy=Y[j]-y0;X[j]=tie.x+dx*c+dy*q;Y[j]=tie.y-dx*q+dy*c;Z[j]+=tie.z-z0;H[j]+=a}}
    Object.assign(this,{X,Y,Z,H,K,G,n:X.length,len:X.length*step})}
  at(s){const f=clamp(s/this.step,0,this.n-1.001),i=Math.floor(f),t=f-i,L=a=>mix(a[i],a[i+1],t);return{x:L(this.X),y:L(this.Y),z:L(this.Z),h:L(this.H),k:L(this.K),g:L(this.G)}}
}
export const crown=u=>.035*(1-(u/RHW)**2)-(Math.abs(u)>RHW?.03:0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nrm=a=>{const l=Math.hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]},sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export function place(path,s,u,dz=0){const p=path.at(s);return[p.x+Math.cos(p.h)*u,p.y-Math.sin(p.h)*u,p.z+dz]}
