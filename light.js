// The soft light that reaches whatever moves on the road, and the shade its own body throws into it.
// Along the road stand points whose light was traced beforehand (build/probes.mjs): six colours each, one for every way a surface can face. Every picture, the light at each rider and car is blended from the points round it.
// The bodies themselves are bars with round ends that follow the bones. The shaders ask them how much of the sky they take from the road and from each other (barL in shaders.js).
import {place,crown,clamp,mix} from './world.js';
import {xf} from './motion.js';
export const SOFT=60+2+72+8+2;           // vec4s, as in Frame after bn: prb, key, bar, dck, rnd
const BARS=[ // from joint to joint: radius, how far along the first end sits, how far the second
  ['pelvis','neck_01',.135,-.06,.90],['neck_01','head',.118,.95,1.75],
  ['upperarm_l','lowerarm_l',.047,.30,1],['upperarm_r','lowerarm_r',.047,.30,1],['lowerarm_l','hand_l',.038,0,1],['lowerarm_r','hand_r',.038,0,1],['hand_l','palm_l',.036,.1,1],['hand_r','palm_r',.036,.1,1],
  ['thigh_l','calf_l',.082,.08,1],['thigh_r','calf_r',.082,.08,1],['calf_l','foot_l',.056,0,1],['calf_r','foot_r',.056,0,1],['heel_l','toe_l',.040,0,1],['heel_r','toe_r',.040,0,1]];
const lum=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
export class Soft{
  constructor(head,M,bnd,spots,path){const e=new Uint32Array(Uint8Array.from(atob(head.light),c=>c.charCodeAt(0)).buffer),f=this.C=new Float32Array(e.length*3);for(let i=0;i<e.length;i++){const v=e[i],k=2**((v>>>27)-24);f[i*3]=(v&511)*k;f[i*3+1]=(v>>>9&511)*k;f[i*3+2]=(v>>>18&511)*k}
    Object.assign(this,{head,path,spots,a:new Float32Array(SOFT*4),bone:n=>M.bones.indexOf(n)});
    const J=this.J={...M.joints};for(const s of['l','r']){const x=s==='l'?1:-1,E=J['lowerarm_'+s],W=J['hand_'+s];J['palm_'+s]=W.map((w,i)=>w+(w-E[i])*.42);J['heel_'+s]=[x*.198,.030,.042];J['toe_'+s]=[x*.206,-.165,.034]}
    this.of={palm_l:'middle_01_l',palm_r:'middle_01_r',heel_l:'foot_l',heel_r:'foot_r',toe_l:'foot_l',toe_r:'foot_r'};
    const p=M.parts.find(q=>q.name==='deck'),lo=[9,9,9],hi=[-9,-9,-9];for(let i=p.off;i<p.off+p.n;i++)for(let j=0;j<3;j++){const v=bnd[i*3+j];lo[j]=Math.min(lo[j],v);hi[j]=Math.max(hi[j],v)}this.deck={c:lo.map((v,i)=>(v+hi[i])/2),h:lo.map((v,i)=>(hi[i]-v)/2)};this.P=[null,null]}
  // the six colours at a place, low and high above the road, into a at o
  at(x,y,s,o){const{ds,n,u:U,h:H}=this.head;let p=this.path.at(s);for(let i=0;i<2;i++){s=clamp(s+(x-p.x)*Math.sin(p.h)+(y-p.y)*Math.cos(p.h),0,this.path.len-2);p=this.path.at(s)}const u=(x-p.x)*Math.cos(p.h)-(y-p.y)*Math.sin(p.h),S=clamp(s/ds,0,n-1.001),i=Math.floor(S),fs=S-i,V=clamp((u-U[0])/(U[1]-U[0]),0,U.length-1.001),j=Math.floor(V),fu=V-j,a=this.a,C=this.C,nu=U.length;
    for(let h=0;h<2;h++)for(let k=0;k<6;k++){const q=(o+h*6+k)*4;for(let c=0;c<3;c++){const g=(I,J)=>C[(((I*2+h)*nu+J)*6+k)*3+c];a[q+c]=mix(mix(g(i,j),g(i,j+1),fu),mix(g(i+1,j),g(i+1,j+1),fu),fs)}}
    a[o*4+3]=p.z+crown(clamp(u,-3.7,3.7))+H[0];a[o*4+7]=1/(H[1]-H[0]);a[o*4+11]=s/20}
  // called once a rider's bones are set: which = 0 himself, 1 the other one. Qb turns a point of the body at rest into his own frame, v.r.m that one into the world
  body(which,v,Qb){const m=v.r.m,w=(b,p)=>{const q=xf(Qb[b],p);return[0,1,2].map(i=>m[i]*q[0]+m[4+i]*q[1]+m[8+i]*q[2]+m[12+i])},J=n=>w(this.bone(this.of[n]||n),this.J[n]),a=this.a,O=(62+which*36)*4,c=[0,0,0];let n=0;
    for(const[A,B,r,s,e]of BARS){const p=J(A),q=J(B),o=O+n*8;for(let i=0;i<3;i++){a[o+i]=mix(p[i],q[i],s);a[o+4+i]=mix(p[i],q[i],e)}a[o+3]=r;n++}
    const D=this.bone('deck'),d=this.deck,o1=w(D,d.c),ax=[0,1,2].map(j=>{const q=w(D,d.c.map((x,i)=>x+(i===j)));return q.map((x,i)=>x-o1[i])});
    for(const q of this.spots.slice(0,4)){const p=w(q.b,q.c),o=O+n*8;for(let i=0;i<3;i++){a[o+i]=p[i]-ax[0][i]*.017;a[o+4+i]=p[i]+ax[0][i]*.017}a[o+3]=.034;n++}
    const o=(134+which*4)*4;a.set([...o1,1],o);a.set([...ax[0],d.h[0]*.93],o+4);a.set([...ax[1],d.h[1]*.93],o+8);a.set([...ax[2],0],o+12);
    for(let k=0;k<14;k++)for(let i=0;i<3;i++)c[i]+=(a[O+k*8+i]+a[O+k*8+4+i])/28;let R=0;for(let k=0;k<18;k++)for(const e of[0,4])R=Math.max(R,Math.hypot(a[O+k*8+e]-c[0],a[O+k*8+e+1]-c[1],a[O+k*8+e+2]-c[2]));
    for(let k=0;k<18;k++){const e=O+k*8;a[e+7]=(a[e]-a[e+4])**2+(a[e+1]-a[e+5])**2+(a[e+2]-a[e+6])**2+1e-7}a.set([...c,R+.48],(142+which)*4);this.P[which]=c}
  // everything of this picture. mt: the other rider, if he is drawn. cars: up to three
  pack(cur,mt){const a=this.a;for(const[k,v]of[[0,cur],[1,mt]]){if(!v||!this.P[k]){a[(142+k)*4+3]=0;continue}const P=this.P[k];this.at(P[0],P[1],v.r.s,k*12);
      // where most of the soft light comes from, and how much of what reaches the road that is
      const g=i=>lum(a.subarray((k*12+i)*4,(k*12+i)*4+3)),x=g(0)-g(1),y=g(2)-g(3),z=Math.max(g(4),1e-4),h=Math.hypot(x,y),up=Math.max(z*.8,h*.55),l=Math.hypot(h,up);let sum=0;for(let i=0;i<12;i++)sum+=g(i);a[(k*12+3)*4+3]=sum/12;a.set([x/l,y/l,up/l,clamp(.30+.55*h/(h+z),.3,.62)],(60+k)*4)}
    for(let i=0;i<3;i++){const c=cur.cars?.[i];if(c)this.at(c.P[0],c.P[1],c.s,(2+i)*12)}return a}
}
