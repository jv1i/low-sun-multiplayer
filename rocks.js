// Rocks that come down the bank and across the road. Each is a ball that rolls unevenly: it falls, bounces off the ground as it is at that place, loses a part of its speed with every knock, and stays where it stops.
import {RHW,clamp,crown,cross,nrm,mul,dot} from './world.js';
import * as W from './world.js';
const {sin,cos,abs,sign,min,max,sqrt,hypot,PI}=Math;
const REST=1.3,STEP=1/120;      // the last one lies still this many seconds before the rider gets there. they move in steps of their own, so that a fall ends the same way at every frame rate
// the shapes they are drawn with, and the size of each in metres from the middle
export const KINDS=['boulB','rockA','rockB','stoneA'],CONE=4;
export const dice=n=>()=>{n=Math.imul(n^(n>>>15),2246822519)+0x9e3779b9|0;let x=Math.imul(n^(n>>>13),3266489917);return((x^(x>>>16))>>>0)/4294967296};
export class Rocks{
  constructor(path){this.path=path;this.list=[];this.hits=[];this.due=[];this.done=[]}
  // sites: places on the road where some come down on this ride. skip: a stone that is left out, but still thrown, so that the others end where they always did. at, and from build/falls.mjs: which throw of the dice, how long it takes until they lie, and between which places across the road one gets through
  clear(sites=[]){this.list.length=this.hits.length=0;this.due=[...sites];this.done=[];this.t=this.left=0}
  high(s,u){return this.path.at(s).z+(abs(u)<RHW?crown(u):W.profile(s,u))}
  // where a point of the world lies along the road and beside it
  find(q){for(let i=0;i<2;i++){const p=this.path.at(q.s);q.s+=clamp((q.x[0]-p.x)*sin(p.h)+(q.x[1]-p.y)*cos(p.h),-4,4)}const p=this.path.at(q.s);q.u=(q.x[0]-p.x)*cos(p.h)-(q.x[1]-p.y)*sin(p.h);q.h=p.h}
  start(site){const{at,n=11,u=1,seed=1}=site,r=this.r=dice(seed*7919+13);this.done.push(site);for(let i=0;i<n;i++){const big=i===2,size=big?.50+.16*r():i<7?.18+.18*r():.07+.07*r(),u0=(8.6+4.2*r()+(big?.8:0))*u,s=at+(r()-.5)*13,p=this.path.at(s),side=-(3.4+2.6*r())*u,on=(r()-.5)*2.4;
      const x=[p.x+cos(p.h)*u0,p.y-sin(p.h)*u0,this.high(s,u0)+size+.2];this.list.push({s,u:u0,h:p.h,x,v:[cos(p.h)*side+sin(p.h)*on,-sin(p.h)*side+cos(p.h)*on,.6],q:nrm4([r()-.5,r()-.5,r()-.5,r()-.5]),w:[0,0,0],r:size,k:big?0:size>.16?1+(i%2):3,wait:(big?.2:0)+.75*r()*r()+(i>7?.3:0),t:0,e:r(),rest:0,lie:0,...(site.skip===i?{ghost:1}:{})});if(size>.16&&site.skip!==i)this.hits.push({x:[x[0],x[1],x[2]-size],v:[cos(p.h)*side,-sin(p.h)*side,.4],k:1,road:false,first:1,r:size,u:u0,s})}}
  step(dt,g){for(let i=this.due.length-1;i>=0;i--){const d=this.due[i];const v=max(d.v||24,g.v*.93);if(d.at-7-g.s<(d.t+REST)*v&&d.at>g.s-5){this.start(d);this.due.splice(i,1)}}
    if(!this.list.length)return;this.left=min(this.left+dt,.1);while(this.left>=STEP){this.left-=STEP;this.move(STEP)}}
  move(dt){this.t+=dt;let gone=false;for(const q of this.list){if(q.wait>0){q.wait-=dt;continue}q.t+=dt;if(q.lie)continue;
      q.v[2]-=9.81*dt;for(let j=0;j<3;j++)q.x[j]+=q.v[j]*dt;this.find(q);
      // it isn't round: how far its middle is from the ground changes as it turns
      const r=q.r*(.80+.16*sin(q.e*6.28+q.turn*1.9||0)),z=this.high(q.s,q.u);if(q.x[2]-r<z){const e=.22,c=cos(q.h),s_=sin(q.h),a=(this.high(q.s+e,q.u)-this.high(q.s-e,q.u))/(2*e),b=(this.high(q.s,q.u+e)-this.high(q.s,q.u-e))/(2*e),N=nrm([-(s_*a+c*b),-(c*a-s_*b),1]),vn=dot(q.v,N);q.x[2]=z+r;
        const road=abs(q.u)<RHW;if(vn<0){const soft=road?.34:.24,k=min(1,-vn/2.5),t=q.v.map((x,j)=>x-N[j]*vn),f=1-(road?.10:.17)*k,n=-soft*vn*(vn<-.5?1:0);for(let j=0;j<3;j++)q.v[j]=t[j]*f+N[j]*n;if(k>.35){const l=hypot(...t),o=(this.r()-.5)*.35*l*k;q.v[0]+=cos(q.h)*0+sin(q.h)*o;q.v[1]+=cos(q.h)*o}
          if(-vn>1&&!q.ghost&&this.hits.length<40)this.hits.push({x:[q.x[0],q.x[1],z],v:q.v.slice(),k:min(1.3,(-vn/5)*sqrt(q.r/.2)),road,r:q.r,u:q.u,s:q.s})}
        else if(!road&&(q.puff=(q.puff||0)-dt)<0&&hypot(...q.v)>2.2&&q.r>.1&&!q.ghost&&this.hits.length<40){q.puff=.07+.05*r;this.hits.push({x:[q.x[0],q.x[1],z],v:q.v.slice(),k:.3+min(.4,q.r),road:0,roll:1,r:q.r,u:q.u,s:q.s})}
        // rolling costs a little on the road and more in the dirt, and the uneven shape stops it for good once it is slow
        const l=hypot(...q.v);if(l>1e-3){const d=(abs(q.u)<RHW?q.k?7.2:4.6:3.6)*dt/l;for(let j=0;j<3;j++)q.v[j]*=max(0,1-d)}const w=mul(cross(N,q.v),1/q.r);for(let j=0;j<3;j++)q.w[j]+=(w[j]-q.w[j])*min(1,dt*18);
        q.rest=l<.45?q.rest+dt:0;if(q.rest>.35&&abs(q.u)<RHW+1){q.lie=1;q.v=[0,0,0]}}
      const w=q.w,a=hypot(...w)*dt;if(a>1e-5){const s=sin(a/2)/(a/dt),d=[cos(a/2),w[0]*s,w[1]*s,w[2]*s],Q=q.q;q.q=nrm4([d[0]*Q[0]-d[1]*Q[1]-d[2]*Q[2]-d[3]*Q[3],d[0]*Q[1]+d[1]*Q[0]+d[2]*Q[3]-d[3]*Q[2],d[0]*Q[2]-d[1]*Q[3]+d[2]*Q[0]+d[3]*Q[1],d[0]*Q[3]+d[1]*Q[2]-d[2]*Q[1]+d[3]*Q[0]]);q.turn=(q.turn||0)+a}
      if(abs(q.u)>17||q.t>12){q.off=1;gone=true}}
    if(gone)this.list=this.list.filter(q=>!q.off)}
  // the first one the rider's board or body would touch
  touch(g){for(const q of this.list){if(q.wait>0||q.met||q.ghost)continue;if(abs(q.s-g.s)<.42+q.r*.8&&abs(q.u-g.u)<.17+q.r*.85&&q.x[2]-q.r<this.high(g.s,g.u)+1.1)return q}return null}
  // between which places across the road one gets past the fall ahead. null: nothing there
  way(s,v){for(const d of[...this.due,...this.done])if(d.at-s<v*4.2&&d.at-s>-9&&d.free)return d.free;return null}
  view(){const e=this.left;return this.list.filter(q=>!(q.wait>0)&&!q.ghost).map(q=>({P:q.lie?q.x.slice():q.x.map((x,i)=>x+q.v[i]*e),q:q.q,r:q.r,k:q.k,o:q,c:q.e,...(q.rest>.05||q.lie?{lie:this.high(q.s,q.u)}:{})}))}
}
function nrm4(q){const l=hypot(...q)||1;return q.map(x=>x/l)}
// Traffic cones: they close the right-hand lane, first slanting in from the edge, then along the middle. Whoever touches one sends it flying and loses a little speed.
export class Cones{
  constructor(ground){this.G=ground;this.list=[];this.site=null}
  set(site){this.site=site;this.list.length=0;if(!site)return;const P=this.G.path,{at,len,u}=site,put=(s,x)=>{const p=P.at(s),h=nrm4([1,-p.g*.5*cos(p.h),p.g*.5*sin(p.h),0]);this.list.push({s,u:x,h:p.h,x:[p.x+cos(p.h)*x,p.y-sin(p.h)*x,this.G.high(s,x)+.36],q:h,e:abs(sin(s*7.7)),up:1})};
    for(let i=0;i<5;i++)put(at+i*3.4,3.45+(u-3.45)*i/4);for(let s=at+13.6+5.6;s<=at+len;s+=5.6)put(s,u+.06*sin(s*3.1))}
  way(s,v){const d=this.site;return d&&d.at-s<v*3.4&&d.at+d.len-s>-3?[-3.6,d.u-.17]:null}
  step(dt,g){if(!this.site||abs(g.s-this.site.at)>140)return;for(const q of this.list){
      if(q.up){if(!g.crash&&abs(q.s-g.s)<.48&&abs(q.u-g.u)<.30){q.up=0;const p=this.G.path.at(q.s),h=p.h+(g.slip||0),o=sign(q.u-g.u)||1,v=g.v*.62;q.v=[sin(h)*v+cos(p.h)*o*2.6,cos(h)*v-sin(p.h)*o*2.6,2.3];q.w=[cos(h)*-9+3*o,sin(h)*9,7*o];g.v=max(3,g.v-2.2);g.hit=max(g.hit||0,.55);g.coned=(g.coned||0)+1;g.events.push(['cone'])}continue}
      if(q.lie)continue;q.v[2]-=9.81*dt;for(let j=0;j<3;j++)q.x[j]+=q.v[j]*dt;this.G.find(q);const z=this.G.high(q.s,q.u),r=.13;
      if(q.x[2]-r<z){q.x[2]=z+r;const hard=-q.v[2];if(hard>0)q.v[2]=hard>.8?hard*.38:0;const l=hypot(q.v[0],q.v[1]),k=l>1e-3?max(0,1-(hard>.8?.12:0)-5.2*dt/l):0;q.v[0]*=k;q.v[1]*=k;
        // on the ground it rolls about its length and comes to lie on its side
        const Q=q.q,ax=[2*(Q[1]*Q[3]+Q[0]*Q[2]),2*(Q[2]*Q[3]-Q[0]*Q[1]),1-2*(Q[1]*Q[1]+Q[2]*Q[2])],flat=cross(ax,[ax[0],ax[1],0]);for(let j=0;j<3;j++)q.w[j]=q.w[j]*max(0,1-6*dt)+flat[j]*40*dt;q.rest=l<.25&&abs(ax[2])<.12?(q.rest||0)+dt:0;if(q.rest>.25)q.lie=1}
      const w=q.w,a=hypot(...w)*dt;if(a>1e-5){const s=sin(a/2)/(a/dt),d=[cos(a/2),w[0]*s,w[1]*s,w[2]*s],Q=q.q;q.q=nrm4([d[0]*Q[0]-d[1]*Q[1]-d[2]*Q[2]-d[3]*Q[3],d[0]*Q[1]+d[1]*Q[0]+d[2]*Q[3]-d[3]*Q[2],d[0]*Q[2]-d[1]*Q[3]+d[2]*Q[0]+d[3]*Q[1],d[0]*Q[3]+d[1]*Q[2]-d[2]*Q[1]+d[3]*Q[0]])}}}
  view(){return this.list.map(q=>({P:q.x.slice(),q:q.q,scale:1,r:.15,k:CONE,o:q,c:q.e,up:q.up}))}
}
