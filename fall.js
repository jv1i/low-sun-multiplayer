// A crash. The board goes its own way, the rider tumbles, slides and comes to lie. A body is a handful of points held apart by rods; the bones are then laid along them.
// Works in world metres and starts from whatever pose the rider was in.
// Nothing holds the body as a whole. Every joint has a muscle of its own that pulls toward an aim of its own: strong just before and at a blow, weak between blows. What a muscle gives to a limb it takes from what the limb hangs on, so muscles alone
// never turn or move the whole: that comes from the feet that catch, from the ground and from what stands in the way. In the air a body drawn in turns faster, one stretched out slower.
import {RHW,crown,profile,clamp,cross,nrm,sub,add,mul,dot} from './world.js';
const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],len=a=>Math.hypot(a[0],a[1],a[2]);
// the turn that takes one set of three axes to another, as a quaternion
const quat=(A,B)=>{const m=(i,j)=>B[0][i]*A[0][j]+B[1][i]*A[1][j]+B[2][i]*A[2][j],a=m(0,0),b=m(1,1),c=m(2,2),t=a+b+c;let q;
  if(t>0){const s=2*Math.sqrt(t+1);q=[s/4,(m(2,1)-m(1,2))/s,(m(0,2)-m(2,0))/s,(m(1,0)-m(0,1))/s]}else if(a>b&&a>c){const s=2*Math.sqrt(1+a-b-c);q=[(m(2,1)-m(1,2))/s,s/4,(m(0,1)+m(1,0))/s,(m(0,2)+m(2,0))/s]}
  else if(b>c){const s=2*Math.sqrt(1+b-a-c);q=[(m(0,2)-m(2,0))/s,(m(0,1)+m(1,0))/s,s/4,(m(1,2)+m(2,1))/s]}else{const s=2*Math.sqrt(1+c-a-b);q=[(m(1,0)-m(0,1))/s,(m(0,2)+m(2,0))/s,(m(1,2)+m(2,1))/s,s/4]}return q};
const slerp=(a,b,t)=>{const s=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0?-1:1,q=a.map((x,i)=>x*(1-t)+s*b[i]*t),l=Math.hypot(...q);return q.map(x=>x/l)};
const STEP=1/240;
// the braced pose, for a body that lies on its right (o=1) or left (o=-1) side. metres from the middle of the hips: right, ahead, towards the head.
// chin in, back rounded, the leg underneath longer than the one on top, the arm underneath in front of the face, the other across the chest
// z: how far the tension has gone out of it again (0 tight, 1 spent): the legs trail out, the back straightens
const brace=(o,z)=>{const G={},dir=(a,l)=>[0,Math.sin(a)*l,-Math.cos(a)*l],R=Math.PI/180;
  G.n=[-.03*o,.235-.12*z,.505+.04*z];G.d=[-.055*o,.385-.20*z,.655+.09*z];
  for(const k of'lr'){const x=k==='l'?-1:1,low=x===o,h=[.109*x,0,0],kn=add(h,add([(low?.03:.07)*x,0,0],dir((low?36-24*z:62-34*z)*R,.417))),c=(low?-28+8*z:-40+2*z)*R,an=add(kn,dir(c,.44));G['h'+k]=h;G['k'+k]=kn;G['a'+k]=an;G['b'+k]=add(an,add(dir(c,.05),dir(c+90*R,.15)));
    const s=[.195*x,.165-.04*z,.425+.01*z],e=add(s,mul(nrm(low?[.45*x,.80-.25*z,.05+.60*z]:[.12*x,.72-.10*z,-.62-.12*z]),.281)),f=nrm(low?[.08*x,.22,.90]:[-.74*x,.50,.30-.25*z]);G['s'+k]=s;G['e'+k]=e;G['w'+k]=add(e,mul(f,.257));G['t'+k]=add(e,mul(f,.41))}
  return G};
// hit head-on by a car: the bumper takes the legs, the hips come onto the bonnet and the chest comes down on it, arms out ahead. one leg hangs over the grille, the other is thrown out behind
const flop=o=>{const G={};G.n=[.02*o,.06,.51];G.d=[.07*o,.13,.70];for(const k of'lr'){const x=k==='l'?-1:1,out=x===o,h=[.109*x,0,0],kn=add(h,mul(nrm(out?[.24*x,.04,-.95]:[.08*x,.62,-.78]),.412)),an=add(kn,mul(nrm(out?[.10*x,-.62,-.78]:[.10*x,.30,-.95]),.435));G['h'+k]=h;G['k'+k]=kn;G['a'+k]=an;G['b'+k]=add(an,mul(nrm(out?[.2*x,-.35,-.9]:[.1*x,.75,-.65]),.15));
    const s=[.19*x,.05,.44],e=add(s,mul(nrm(out?[.62*x,.12,.77]:[.95*x,.10,.28]),.281)),f=nrm(out?[-.10*x,.10,.98]:[.45*x,.12,.88]);G['s'+k]=s;G['e'+k]=e;G['w'+k]=add(e,mul(f,.257));G['t'+k]=add(e,mul(f,.41))}return G};
// how he comes to lie in the end, no two falls in a row alike. the joints pull toward it while there is strength left; ground and luck decide the rest. at: how far he is turned from his back, in radians (0 on the back, 1.57 on the side). own: the arm that keeps its place, the other one goes limp and slides off him
// 0 spent, as braced; 1 curled up on his side, hands before the chest; 2 on his back, one knee up, a hand on the belly, the other arm flung out; 3 on his side, both hands at the helmet, the upper knee drawn up
const ENDS=[o=>({G:brace(o,1),at:[.85,1.2],own:''}),
  o=>{const G={},R=Math.PI/180,dir=(a,l)=>[0,Math.sin(a*R)*l,-Math.cos(a*R)*l];G.n=[-.02*o,.17,.51];G.d=[-.04*o,.33,.665];for(const k of'lr'){const x=k==='l'?-1:1,low=x===o,h=[.109*x,0,0],kn=add(h,add([(low?.03:-.15)*x,0,0],dir(low?54:82,low?.411:.384))),an=add(kn,add([low?0:-.04*x,0,0],dir(low?-46:-24,low?.44:.438)));G['h'+k]=h;G['k'+k]=kn;G['a'+k]=an;G['b'+k]=add(an,add([low?0:-.02*x,0,0],dir(low?20:48,.148)));
    const s=[.19*x,.13,.43],e=add(s,mul(nrm(low?[.10*x,.96,-.16]:[-.30*x,.80,-.52]),.281)),f=nrm(low?[-.10*x,.42,.90]:[-.50*x,.72,.42]);G['s'+k]=s;G['e'+k]=e;G['w'+k]=add(e,mul(f,.257));G['t'+k]=add(e,mul(f,.41))}return{G,at:[1.38,1.52],own:'lr'}},
  o=>{const G={},R=Math.PI/180;G.n=[0,.03,.525];G.d=[.05*o,.055,.735];for(const k of'lr'){const x=k==='l'?-1:1,up=x!==o,h=[.109*x,0,0],kn=add(h,up?[.05*x,Math.sin(50*R)*.415,-Math.cos(50*R)*.415]:[.10*x,.05,-.401]),an=add(kn,up?[-.01*x,-Math.sin(56*R)*.44,-Math.cos(56*R)*.44]:[.05*x,-.045,-.435]);G['h'+k]=h;G['k'+k]=kn;G['a'+k]=an;G['b'+k]=add(an,up?[.02*x,.015,-.148]:[.085*x,.12,-.02]);
    const s=[.195*x,.015,.43],e=add(s,mul(nrm(up?[.50*x,.16,-.85]:[.93*x,-.06,.36]),.281)),f=nrm(up?[-.86*x,.48,-.06]:[.55*x,.02,.83]);G['s'+k]=s;G['e'+k]=e;G['w'+k]=add(e,mul(f,.257));G['t'+k]=add(e,mul(f,.41))}return{G,at:[.10,.34],own:o>0?'l':'r'}},
  o=>{const G={},R=Math.PI/180,dir=(a,l)=>[0,Math.sin(a*R)*l,-Math.cos(a*R)*l];G.n=[-.02*o,.12,.52];G.d=[-.04*o,.24,.70];for(const k of'lr'){const x=k==='l'?-1:1,low=x===o,h=[.109*x,0,0],kn=add(h,add([(low?.02:-.16)*x,0,0],dir(low?16:70,low?.412:.380))),an=add(kn,add([low?0:-.03*x,0,0],dir(low?-22:-34,.439)));G['h'+k]=h;G['k'+k]=kn;G['a'+k]=an;G['b'+k]=add(an,add([low?0:-.02*x,0,0],dir(low?30:44,.148)));
    const s=[.19*x,.11,.44],e=add(s,mul(nrm(low?[.05*x,.93,.34]:[.10*x,.84,.02]),.281)),f=nrm(low?[-.35*x,-.08,.93]:[-.52*x,.10,.85]);G['s'+k]=s;G['e'+k]=e;G['w'+k]=add(e,mul(f,.257));G['t'+k]=add(e,mul(f,.41))}return{G,at:[1.2,1.42],own:'lr'}}];
let LAST=-1;
// for how long he stays on the bonnet, in seconds
const LIE=.34;
// the way a joint's limb x points once the limb before it has swung from n to u by the shortest way
const carry=(n,u,x)=>{const c=cross(n,u),d=1+dot(n,u);if(d<.02)return x;const y=cross(c,x);return add(add(x,y),mul(cross(c,y),1/d))};
// kilograms, by the shares of de Leva 1996 on a man of 75 kg with helmet, each part's weight laid on the joints at its ends
const KG={h:14,s:7.2,n:4,d:6.1,k:6.4,a:1.9,b:.6,e:1.8,w:.75,t:.3};
// a leg by three angles, seen from the hips: brought forward, out to its side, bent at the knee. an arm by two directions seen from the chest (out, ahead, up): upper arm, forearm
const leg=(x,f,o,k)=>{const R=Math.PI/180,s=Math.sin(f*R),c=Math.cos(f*R),g=(f-k)*R,q=Math.cos(o*R),y=Math.sin(o*R)*x;return[[y,s*q,-c*q],nrm([y*.6,Math.sin(g)*q,-Math.cos(g)*q])]},arm=(x,u,f)=>[nrm([u[0]*x,u[1],u[2]]),nrm([f[0]*x,f[1],f[2]])];
const frames=(hl,hr,sl,sr,n)=>{const h=mid(hl,hr),s=mid(sl,sr),fr=(r,u)=>{const x=nrm(r),y=nrm(cross(u,x));return[x,y,cross(x,y)]};return{hip:fr(sub(hr,hl),sub(s,h)),chest:fr(sub(sr,sl),sub(n,h)),h,s}};   // right, ahead, up of hips and chest
const blend=(a,b,t)=>[nrm(add(mul(a[0],1-t),mul(b[0],t))),nrm(add(mul(a[1],1-t),mul(b[1],t)))];
// what the strongest pull of a joint is (newton metres), how much it brakes without any pull, and how far off its aim it pulls with all it has (radians)
const l5=N=>[N.hl,N.hr,N.sl,N.sr,N.d];
const HIP=[280,10,.6],KNEE=[180,4,.6],SHOULDER=[85,3.6,.7],ELBOW=[55,1.1,.7],NECK=[45,3,.5],WAIST=[150,16,.6];
export class Fall{
  // Q: every bone's turn and shift in the rider's own frame, m: that frame in the world, J: resting joints, wheels: the four wheels {c,b}, at: how it began (see Ride.tumble)
  constructor(Q,m,J,bone,wheels,path,at,tools){Object.assign(this,{m,path,bone,at,J,...tools,t:0,over:0,hits:[],blows:[]});this.Q0=Q.map(q=>Float64Array.from(q));
    const {xf}=this,out=p=>[0,1,2].map(i=>m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]+m[12+i]),N=this.N={},put=(n,b,p,r)=>{const x=out(xf(Q[bone(b)],p)),m=KG[n[0]];N[n]={n,x,v:[0,0,0],r,m,w:1/m,big:/^[hsnd]/.test(n),b,p,s:at.s,u:at.u}};
    for(const k of'lr'){const E=J['lowerarm_'+k],W=J['hand_'+k],sx=k==='l'?1:-1;put('h'+k,'thigh_'+k,J['thigh_'+k],.072);put('s'+k,'upperarm_'+k,J['upperarm_'+k],.095);put('e'+k,'lowerarm_'+k,E,.05);put('w'+k,'hand_'+k,W,.045);
      put('t'+k,'hand_'+k,add(W,mul(sub(W,E),.62)),.03);put('k'+k,'calf_'+k,J['calf_'+k],.065);put('a'+k,'foot_'+k,J['foot_'+k],.06);put('b'+k,'foot_'+k,[sx*.215,-.165,.03],.04)}
    put('n','neck_01',J.neck_01,.07);put('d','head',[0,-.035,1.70],.145);
    const rest=(a,b)=>len(sub(N[a].p,N[b].p)),now=(a,b)=>len(sub(N[a].x,N[b].x));this.R=[];this.L=[];
    const rod=(a,b)=>this.R.push([N[a],N[b],now(a,b),now(a,b),1]),bend=(a,b,k,loose=0)=>this.R.push([N[a],N[b],now(a,b),rest(a,b),k,loose]);   // loose: how much of its hold goes once he lies there
    rod('hl','hr');rod('sl','sr');rod('n','sl');rod('n','sr');rod('n','d');for(const k of'lr'){rod('s'+k,'e'+k);rod('e'+k,'w'+k);rod('w'+k,'t'+k);rod('h'+k,'k'+k);rod('k'+k,'a'+k);rod('a'+k,'b'+k);for(const q of'lr')bend('h'+k,'s'+q,.035,.6);bend('n','h'+k,.06,.6);bend('e'+k,'t'+k,.12);bend('k'+k,'b'+k,.15);
      // no closer than this, and a little strength left in arms and legs
      for(const[a,b,d]of[['s','w',.24],['h','a',.27],['s','k',.20],['h','e',.17]])this.L.push([N[a+k],N[b+k],d]);this.L.push([N.d,N['h'+k],.46],[N.d,N['k'+k],.26],[N.d,N['w'+k],.17])}
    for(const[a,b,d]of[['kl','kr',.13],['al','ar',.13],['wl','wr',.10],['el','er',.30],['bl','br',.10]])this.L.push([N[a],N[b],d]);
    this.ARM=[['s','e',.42,.045],['s','e',.70,.055],['e','w',0,.050],['e','w',.5,.040],['w','t',0,.036],['w','t',1,.030]];   // where an arm is held off the trunk: elbow, middle of the forearm, wrist, fingers
    this.X=[[N.kl,N.kr,.60],[N.al,N.ar,.92]];   // and legs never spread farther than this: nobody falls with them apart like scissors
    // shins, thighs and flanks touch the ground between their ends too, or a hump in it comes through them
    this.K=[];for(const k of'lr')for(const[a,b,r]of[['k','a',.058],['h','k',.060],['s','h',.108]])this.K.push({a:N[a+k],b:N[b+k],r,s:at.s,u:at.u});
    // the board: its four wheels and a point above them, all tied to each other
    const B=this.B=wheels.map(w=>({x:out(w.p),v:[0,0,0],r:.035,w:1,s:at.s,u:at.u,board:1})),c=mul(B.reduce((a,b)=>add(a,b.x),[0,0,0]),.25);B.push({x:add(c,mul([m[8],m[9],m[10]],.16)),v:[0,0,0],r:.03,w:1,s:at.s,u:at.u,board:1});
    for(let i=0;i<5;i++)for(let j=0;j<i;j++)this.R.push([B[i],B[j],len(sub(B[i].x,B[j].x)),len(sub(B[i].x,B[j].x)),1]);
    // how each part moves in the first instant: the wheels catch, the rider does not. nothing is thrown upwards, the way is down
    const V=at.v,car=at.car&&mul(at.car,.80),z=[0,0,1],push=(p,a,up,side=0)=>{p.v=add(add(mul(V,a),car?mul(car,1-a):[0,0,0]),add(mul(z,up),mul(at.out,side)))},r=(a,b)=>a+(b-a)*Math.random();
    // a body that is hit head-on takes on the speed of the car, little more
    for(const[n,p]of Object.entries(N)){const k=n[0];car?push(p,(/[dsn]/.test(k)?.16:k==='h'?.10:.05)+(dot(V,car)>0?.30:0),k==='h'?1.2:.8):push(p,/[ab]/.test(k)?.93:k==='k'?.96:1,/[abk]/.test(k)?0:-.5,.3)}
    // the board is flicked up from under the feet and goes end over end, back across the road
    const fl=(Math.random()<.5?-1:1)*r(.5,1),nose=r(3.9,5.2),tail=r(.7,1.5),kick=i=>i>3?(nose+tail)/2:(i<2?nose:tail)+(i%2?fl:-fl);
    B.forEach((p,i)=>car?push(p,.02,kick(i)*.55,r(-1.6,-.9)):push(p,.97,kick(i)*.85,i<2?-1.7:-2.7));
    const X=this.axes(q=>q.x);this.A0=X;
    const H=X.hip,l=this.l=Object.values(N);this.T=[N.hl,N.hr,N.sl,N.sr,N.n];
    const d=H.map(a=>-a[2]);this.o=Math.abs(d[0])>.12?Math.sign(d[0]):-Math.sign(at.u)||1;{const w=globalThis.FIN;this.fin=w??(LAST=LAST<0?Math.floor(Math.random()*4):(LAST+1+Math.floor(Math.random()*3))%4);this.settle(this.o)}
    this.head=car&&dot(V,car)<0;if(this.head)this.flop=this.aims(flop(this.o));
    // with enough speed the first thing that catches turns the body over, and it goes on tumbling until the speed is spent. slower than that it only slides
    this.rest=0;this.V0=len(V);this.wild=car||this.V0>12.5;this.go=0;this.jolt=0;this.bump=.5;this.low=at.low||0;this.tight=.6;this.lax=0;this.calls=[];this.lie=0;this.dull=0;this.off=0;this.dead=0;this.curl=0;this.stuck=0;
    // every limb has its own rhythm and its own delay
    this.mood={};for(const k of'lr')this.mood[k]={f:r(.2,.5),c:0,r:0,ph:r(0,6.28),w:r(5,9),ph2:r(0,6.28),w2:r(4,8),slow:r(.8,1.35)};this.late=Math.random()<.5?'l':'r'}
  // the aims that a shape asks of the joints: thigh and shin seen from the hips, upper arm, forearm and head seen from the chest
  aims(G){const X=frames(G.hl,G.hr,G.sl,G.sr,G.n),see=(A,a,b)=>{const d=nrm(sub(G[b],G[a]));return A.map(x=>dot(x,d))},o={d:see(X.chest,'n','d')};for(const k of'lr'){o['h'+k]=[see(X.hip,'h'+k,'k'+k),see(X.hip,'k'+k,'a'+k)];o['s'+k]=[see(X.chest,'s'+k,'e'+k),see(X.chest,'e'+k,'w'+k)]}return o}
  // which shape he goes over to, lying on that side
  settle(o){this.end=ENDS[this.fin](o);this.laid=this.aims(this.end.G)}
  // the axes of hips, chest and board from their points: right, ahead, up
  axes(f){const N=this.N,B=this.B,h=mid(f(N.hl),f(N.hr)),s=mid(f(N.sl),f(N.sr)),fr=(right,up)=>{const x=nrm(right),y=nrm(cross(up,x));return[x,y,cross(x,y)]};
    const bx=sub(add(f(B[1]),f(B[3])),add(f(B[0]),f(B[2]))),by=sub(add(f(B[0]),f(B[1])),add(f(B[2]),f(B[3])));const y=nrm(by),bz=nrm(cross(bx,y));return{hip:fr(sub(f(N.hr),f(N.hl)),sub(s,h)),chest:fr(sub(f(N.sr),f(N.sl)),sub(f(N.n),h)),board:[cross(y,bz),y,bz],h,c:mid(s,f(N.n)),b:mul(add(add(f(B[0]),f(B[1])),add(f(B[2]),f(B[3]))),.25)}}
  // height and slope of the ground under a point. its place along the road is sought with short steps: far outside a bend a full step would jump over it, back and forth, ever farther. s and u, its place along and beside the road, are kept from step to step
  ground(p){const P=this.path;let c;for(let i=0;i<2;i++){c=P.at(p.s);const x=p.x[0]-c.x,y=p.x[1]-c.y,S=Math.sin(c.h),C=Math.cos(c.h);p.s=clamp(p.s+.6*(x*S+y*C),1,P.len-3);p.u=x*C-y*S}
    const f=u=>Math.abs(u)<RHW?crown(u):profile(p.s,u),z=f(p.u),k=(f(p.u+.06)-f(p.u-.06))/.12,S=Math.sin(c.h),C=Math.cos(c.h),off=Math.abs(p.u)>RHW,g=c.g-(off?(profile(p.s+.4,p.u)-profile(p.s-.4,p.u))/.8:0);const T=this.wall?.[p.u>0?'R':'L'],w=p.s/2,i=Math.min(T?T.length-2:0,Math.floor(w));return{e:[C,-S],far:T?T[i]+(T[i+1]-T[i])*(w-i):99,z:c.z+z,n:nrm([S*g-C*k,C*g+S*k,1]),soft:off}}
  to(t){let dt=Math.min(.1,t-this.t);this.t=t;this.over+=Math.max(0,dt);while(this.over>=STEP){this.over-=STEP;this.step(STEP)}}
  // the car that was hit: bonnet and cabin as two boxes, from front to back, from side to side and up. a body is pushed out by the nearest face and takes on the car's speed there.
  // the board goes under. no more than 12 mm a step, or the parts that began inside would be shot out
  shove(p){const C=this.C,x=p.x[0]-C.x,y=p.x[1]-C.y,a=x*C.f[0]+y*C.f[1],b=x*C.e[0]+y*C.e[1],z=p.x[2]-p.g.z;if(p.board&&z<.3)return;
    for(const[l,t]of[[2.35,.92],[.75,1.55]]){const D=[l+p.r-a,2.35+p.r+a,.88+p.r-Math.abs(b),t+p.r-z],d=Math.min(...D);if(d<=0)continue;const i=D.indexOf(d),n=i===0?C.f:i===1?mul(C.f,-1):i===2?mul(C.e,Math.sign(b)||1):[0,0,1];p.x=add(p.x,mul(n,Math.min(d,.012)));p.cn=n}}
  // arms lie on the trunk or beside it, never in it: chest and belly are an oval bar from the hips to the neck, wider than deep.
  // an arm caught between the trunk and the road slides out in front instead of being pressed into the road
  clear(N,h){const A=mid(N.hl.x,N.hr.x),C=mid(N.sl.x,N.sr.x),Z=sub(C,A),l=len(Z)||1,z=mul(Z,1/l),r=sub(N.sr.x,N.sl.x),x=nrm(sub(r,mul(z,dot(r,z)))),y=cross(z,x),T=[N.hl,N.hr,N.sl,N.sr];
    for(const k of'lr')for(const[a,b,f,R]of this.ARM){const p=N[a+k],q=N[b+k],P=[0,1,2].map(i=>p.x[i]+(q.x[i]-p.x[i])*f),d=sub(P,A),e=dot(d,z)/l;if(e<-.25||e>1.12)continue;
      const u=dot(d,x),v=dot(d,y)-.02,rx=(e<.35?.150:.165)+R,ry=.112+R,m=Math.hypot(u/rx,v/ry);if(m>=1)continue;let n=nrm(add(mul(x,u/(rx*rx)+1e-5),mul(y,v/(ry*ry)+1e-4)));const G=p.g?.n;
      if(G&&dot(n,G)<-.25){const o=add(n,mul(y,1.2));n=nrm(sub(o,mul(G,dot(o,G))))}
      const s=Math.min((1-m)*ry,.007);for(let i=0;i<3;i++){p.x[i]+=n[i]*s*(1-f*.5);q.x[i]+=n[i]*s*(.5+f*.5);for(const t of T)t.x[i]-=n[i]*s*.02}}}
  // how a handful of points moves as a whole: its middle, its speed, how it turns, and what a push of the turning kind adds to that
  whole(l){let M=0;const c=[0,0,0],v=[0,0,0],L=[0,0,0],I=[1e-4,1e-4,1e-4,0,0,0];for(const p of l){M+=p.m;for(let i=0;i<3;i++){c[i]+=p.m*p.x[i];v[i]+=p.m*p.v[i]}}for(let i=0;i<3;i++){c[i]/=M;v[i]/=M}
    for(const p of l){const x=p.x[0]-c[0],y=p.x[1]-c[1],z=p.x[2]-c[2],a=p.v[0]-v[0],b=p.v[1]-v[1],d=p.v[2]-v[2],m=p.m;L[0]+=m*(y*d-z*b);L[1]+=m*(z*a-x*d);L[2]+=m*(x*b-y*a);I[0]+=m*(y*y+z*z);I[1]+=m*(x*x+z*z);I[2]+=m*(x*x+y*y);I[3]-=m*x*y;I[4]-=m*x*z;I[5]-=m*y*z}
    const[a,b,d,e,f,g]=I,X=[a,e,f],Y=[e,b,g],Z=[f,g,d],A=cross(Y,Z),B=cross(Z,X),C=cross(X,Y),D=1/dot(X,A),turn=q=>[dot(q,A)*D,dot(q,B)*D,dot(q,C)*D];return{M,c,v,w:turn(L),turn}}
  // the muscles. each pulls its limb toward an aim that hangs on the part before it, as hard as it is tight, and the part before it gets the same turned the other way
  muscles(h){const N=this.N,t=this.age,n=this.up_||[0,0,1],X=frames(N.hl.x,N.hr.x,N.sl.x,N.sr.x,N.n.x),H=X.hip,C=X.chest,T=this.whole(this.T),R=[0,0,0],out=(A,d)=>[0,1,2].map(i=>A[0][i]*d[0]+A[1][i]*d[1]+A[2][i]*d[2]),give=(M,s=1)=>{for(let i=0;i<3;i++)R[i]-=M[i]*h*s};
    const joint=(P,Q,aim,J,s,wp)=>{const r=sub(Q.x,P.x),l2=dot(r,r)||1e-6,u=mul(r,1/Math.sqrt(l2)),w=mul(cross(r,sub(Q.v,P.v)),1/l2),e=cross(u,aim),k=len(e),a=Math.atan2(k,dot(u,aim)),d=sub(w,wp),M=add(mul(e,J[0]*s*Math.min(1,a/J[2])/(k||1)),mul(sub(d,mul(u,dot(d,u))),-J[1]*(.5+s))),f=mul(cross(M,r),h/l2);
      Q.v=add(Q.v,mul(f,Q.w));P.v=sub(P.v,mul(f,P.w));return{M,w,u,r,l2}},
      second=(a,P,Q,aim,J,s)=>{const b=joint(P,Q,aim,J,s,a.w),f=mul(cross(b.M,a.r),h/a.l2);P.v=sub(P.v,mul(f,P.w));a.P.v=add(a.P.v,mul(f,a.P.w));give(mul(a.u,dot(b.M,a.u)))};
    // how near the ground is, and whether a blow is coming: then everything draws tight, and lets go again after it
    const high=p=>p.g?(p.x[2]-p.g.z)*p.g.n[2]-p.r:1,down=p=>-dot(p.v,n);const inv=-dot(H[2],n),tuck=clamp((inv-.15)/.35,0,1)*(high(N.d)<.5?1:0);let blow=0;for(const p of l5(N))if(down(p)>1.2&&high(p)/down(p)<.12)blow=1;const hit=this.jolt>.3&&!this.told;this.told=this.jolt>.3;this.tight=blow||hit?Math.min(1,this.tight+h/.05):this.tight*Math.exp(-h/.20);
    const vh0=sub(T.v,mul(n,dot(T.v,n))),curl=this.curl=Math.max(0,this.curl-h/.45),e=this.tight,lie=this.lie,ebb=lie?Math.exp(-(this.down=(this.down||0)+(len(vh0)<3?h:0))/.7):1,fl=this.flop?clamp(t/.08,0,1)*(1-clamp((t-LIE-.02)/.16,0,1)):0,vh=sub(T.v,mul(n,dot(T.v,n))),go=nrm(add(vh,[1e-6,0,0])),spent=(1-.88*this.rest)*(.10+.90*ebb);
    {const a=joint(N.n,N.d,out(C,nrm([.12*Math.sin(3.1*t+this.mood.l.ph),.34+.6*tuck,.94-.4*tuck])),NECK,Math.max(tuck,(.30+.6*e)*(1-.9*this.rest)),T.w);give(a.M)}
    // hips against shoulders
    {const z=nrm(sub(X.s,X.h)),tw=dot(cross(H[0],C[0]),z),ys=cross(z,C[0]),yh=cross(z,H[0]),ds=len(sub(N.sr.x,N.sl.x)),dh=len(sub(N.hr.x,N.hl.x)),ws=dot(sub(N.sr.v,N.sl.v),ys)/ds,wh=dot(sub(N.hr.v,N.hl.v),yh)/dh,s=(.10+.6*e)*(1-.7*this.rest),over=Math.sign(tw)*Math.max(0,Math.abs(tw)-.60),M=(-WAIST[0]*s*clamp(tw/WAIST[2],-1,1)-700*over-WAIST[1]*(.4+s)*(ws-wh))*h;
      N.sr.v=add(N.sr.v,mul(ys,M/ds*N.sr.w));N.sl.v=sub(N.sl.v,mul(ys,M/ds*N.sl.w));N.hr.v=sub(N.hr.v,mul(yh,M/dh*N.hr.w));N.hl.v=add(N.hl.v,mul(yh,M/dh*N.hl.w))}
    for(const k of'lr'){const x=k==='l'?-1:1,m=this.mood[k],p=q=>N[q+k],to=(c,on,up,dn)=>m[c]+=(on-m[c])*Math.min(1,h/((on>m[c]?up:dn)*m.slow));
      // a leg folds when it meets the ground and swings out again once it is clear of it
      const K=p('k'),A=p('a'),near=K.on||A.on||Math.min(high(K),high(A))<.30&&Math.max(down(K),down(A))>1.5,free=.34+.30*Math.sin(m.w*t+m.ph);to('f',this.rolling?dot(H[1],n)<-.45?.12:inv>.3?.95:near?.92:high(K)>high(p('h'))+.12?free*.25:free:.6,.10,.18);
      let L=leg(x,14+92*m.f,7+12*(1-m.f),16+98*m.f),s=.10+.42*e+(inv>.3||near&&dot(H[1],n)>-.45?.20:0);if(curl)L=blend(L,leg(x,34,1,52),curl),s+=.25*curl;if(fl)L=blend(L,this.flop['h'+k],fl),s=s+(1-s)*fl;if(lie)L=blend(L,blend(this.laid['h'+k],leg(x,10,6,14),clamp(-2*dot(H[1],n),0,1)),lie),s=s*(1-lie)+lie*(k===this.late?.34:.24)*spent*(1+1.8*clamp(-3*dot(H[1],n),0,1))*(this.sag?.1:1);
      const a=joint(p('h'),K,out(H,L[0]),HIP,s,T.w);a.P=p('h');give(a.M);const b0=out(H,L[0]),b1=out(H,L[1]);second(a,K,A,carry(b0,a.u,b1),KNEE,s);
      // an arm goes out toward ground that comes up on its side. when the head comes near it, it covers that. between blows it only hangs on him
      const S=p('s'),E=p('e'),W=p('w'),hd=high(N.d),side=-dot(C[0],n)*x,face=-dot(C[1],n),sh=high(S);to('c',hd<.42&&(down(N.d)>.9||N.d.on)&&!lie?1:0,.07,.15);to('r',this.age<.35||down(S)>.7&&sh>.18&&sh<1.2&&side+.8*face>.25&&!lie?1:0,.06,.20);
      const d=nrm(add(mul(n,-1),mul(go,.55))),g=C.map(q=>dot(q,d)),rr=nrm([Math.max(g[0]*x,.05)*x,Math.max(g[1],.30),clamp(g[2],-.6,.75)]),wv=Math.sin(m.w2*t+m.ph2);
      let Q=arm(x,[.62,.48+.2*wv,-.40],[.30,.80,.10+.35*wv]);if(face<0)Q=blend(Q,arm(x,[.80,.02+.15*wv,-.55],[.62,.30,-.60+.3*wv]),Math.min(1,-1.6*face));if(side<-.2)Q=blend(Q,arm(x,[.02,.80,-.45],[-.25,.85,-.10+.3*wv]),Math.min(1,-1.5*side-.3));Q=blend(Q,[rr,nrm(add(rr,[-.12*x,.10,.10]))],m.r*(1-m.c));let q=.09+.28*e+.40*m.r;Q=blend(Q,arm(x,[.34,.84,.44],[-.48,.12,.87]),m.c);q=q*(1-m.c)+m.c*(.45+.4*e);
      if(curl)Q=blend(Q,arm(x,[.12,.62,-.77],[-.62,.45,.60]),curl*(1-m.c)),q+=.35*curl*(1-m.c);if(fl)Q=blend(Q,this.flop['s'+k],fl),q=q+(1-q)*fl;if(lie){const f=clamp(2*face,0,1);Q=blend(Q,blend(this.laid['s'+k],arm(x,[.22,.25,-.94],[-.05,.45,-.89]),f),lie);q=q*(1-lie)+lie*((this.end.own.includes(k)?.24:k===this.late?.16:.07)+.2*f)*spent}
      const u=joint(S,E,out(C,Q[0]),SHOULDER,q,T.w);u.P=S;give(u.M);second(u,E,W,carry(out(C,Q[0]),u.u,out(C,Q[1])),ELBOW,q)}
    const w=T.turn(R);for(const p of this.T)p.v=add(p.v,cross(w,sub(p.x,T.c)))}
  // no joint goes farther than it can: what is past it is brought back, half of it at a time, and what it hangs on gives way for that. Soucie 2011, AAOS, a little room added for a blow
  limits(X){const N=this.N,H=X.hip,C=X.chest,seen=(A,d)=>A.map(q=>dot(q,d)),out=(A,d)=>[0,1,2].map(i=>A[0][i]*d[0]+A[1][i]*d[1]+A[2][i]*d[2]),
      shift=(d,ps,qs)=>{let a=0,b=0;const q=len(d);const top=.02-.015*this.rest;if(q>top)d=mul(d,top/q);for(const p of ps)a+=p.m;for(const q of qs)b+=q.m;const f=.5*b/(a+b),g=.5*a/(a+b);for(let i=0;i<3;i++){for(const p of ps)p.x[i]+=d[i]*f*1;for(const q of qs)q.x[i]-=d[i]*g}},
      // a hinge: U joint above, P the hinge, Q the end. fore: which way it bends. ct: how far the bending may turn out of that plane (cotangent), most: cosine of the sharpest bend
      hinge=(U,P,Q,more,fore,ct,most)=>{const th=nrm(sub(P.x,U.x)),r=sub(Q.x,P.x),l=len(r),f=nrm(sub(fore,mul(th,dot(fore,th)))),s=cross(th,f);let c=dot(r,th)/l,y=dot(r,f)/l,z=dot(r,s)/l;const y0=y,z0=z,c0=c,az=Math.abs(z),lo=ct*az-.05;
        if(y<lo){if(ct>0){const k=(lo-y)/(1+ct*ct);y+=k;z-=Math.sign(z)*k*ct}else y=lo}if(c<most)c=most;if(y===y0&&z===z0&&c===c0)return;const m=1/Math.hypot(c,y,z),d=add(add(mul(th,c*m*l),mul(f,y*m*l)),mul(s,z*m*l));shift(sub(d,r),[Q,...more],[P,U])};
    for(const k of'lr'){const x=k==='l'?-1:1,p=q=>N[q+k];
      {const r=sub(p('k').x,p('h').x),l=len(r),d=seen(H,mul(r,1/l)),o=clamp(d[0]*x,-.42,.72),g=Math.hypot(d[1],d[2])||1e-6,a=Math.atan2(d[1],-d[2]),b=a<-2.4?2.30:clamp(a,-.40,2.30);if(o!==d[0]*x||b!==a){const q=Math.sqrt(1-o*o),e=[o*x,Math.sin(b)*q,-Math.cos(b)*q];shift(mul(out(H,sub(e,d)),l),[p('k'),p('a'),p('b')],[N.hl,N.hr,N.sl,N.sr])}}
      hinge(p('h'),p('k'),p('a'),[p('b')],carry(mul(H[2],-1),nrm(sub(p('k').x,p('h').x)),mul(H[1],-1)),1,-.85);
      {const r=sub(p('e').x,p('s').x),l=len(r),d=seen(C,mul(r,1/l)),o=Math.max(d[0]*x,-.72),y=Math.max(d[1],-.78+.53*clamp(.5-1.5*d[0]*x,0,1));if((o!==d[0]*x||y!==d[1])){const e=nrm([o*x,y,d[2]]);shift(mul(out(C,sub(e,d)),l),[p('e'),p('w'),p('t')],[N.sl,N.sr])}}
      {const ua=nrm(sub(p('e').x,p('s').x)),f=carry(C[1],ua,add(mul(C[2],.86),mul(C[0],-.50*x)));hinge(p('s'),p('e'),p('w'),[p('t')],f,.20,-.82)}}
    {const r=sub(N.d.x,N.n.x),l=len(r),z=nrm(add(C[2],mul(C[1],.22))),u=mul(r,1/l),c=dot(u,z);if(c<.60){const s=nrm(sub(u,mul(z,c)));shift(mul(sub(add(mul(z,.60),mul(s,.80)),u),l),[N.d],[N.n,N.sl,N.sr])}}}
  // what acts on him from outside, beside the ground itself: the car under him, feet and hips that catch, and at the end the turn onto side or back
  calm(h){const l=this.l,N=this.N,t=this.age,n=this.up_=nrm(l.reduce((s,p)=>p.g?add(s,p.g.n):s,[0,0,1e-6])),G=this.whole(l),c=G.c,w=G.w,v0=G.v;let v=v0,W=w;
    {const u=Math.max(0,dot(v,n)-(this.rolling?t-this.go<.3?9:2.2:.6)),b=len(v);if(u){v=sub(v,mul(n,u));v=mul(v,b/(len(v)||1))}}   // a bump in the ground must not throw a body into the air
    const on=l.reduce((a,p)=>a+(p.on?p.m:0),0)/G.M;if(!on)v=sub(v,[0,0,5*h]);
    const X=frames(N.hl.x,N.hr.x,N.sl.x,N.sr.x,N.n.x),[x,y,z]=X.hip;
    // on the bonnet he moves with the car: hips up over its edge, turned chest down with the head toward the windscreen, and sliding a little way up it
    if(this.head&&t<LIE){const C=this.C,H=X.h,x0=H[0]-C.x,y0=H[1]-C.y;this.b0??=clamp(x0*C.e[0]+y0*C.e[1],-.58,.58);const a=2.20-.62*Math.min(1,t/.2)*(2-Math.min(1,t/.2)),gz=N.hl.g?.z??H[2]-1,T=[C.x+C.f[0]*a+C.e[0]*this.b0,C.y+C.f[1]*a+C.e[1]*this.b0,gz+1.09],d=sub(T,H),V=add(C.now,mul(d,Math.min(1/.045,9/(len(d)||1)))),
        Z=nrm(add(mul(C.f,-1),[0,0,.24])),Y=nrm(add(mul(C.f,-.24),[0,0,-1])),Q=cross(Y,Z);let q=add(add(cross(x,Q),cross(y,Y)),cross(z,Z));q=mul(q,9);const m=len(q);if(m>11)q=mul(q,11/m);
        W=add(w,mul(sub(q,w),Math.min(1,40*h)));v=add(v,mul(sub(V,v),Math.min(1,45*h)));if(t>.05&&!this.struck){this.struck=1;this.jolt=1}}
    else{const vh=sub(v,mul(n,dot(v,n))),vl=len(vh),dir=mul(vh,1/(vl||1)),pick=f=>{let b=null,s=0;for(const p of l)if(p.on){const q=f(p);if(q>s)s=q,b=p}return b},call=(p,J,T=.04)=>this.calls.push({p,J:mul(J,1/T),t:T});
      // what carries him goes no farther: the feet stay behind, the rest goes on over them. one foot catches more than the other
      if(this.wild&&!this.go&&t>(this.head?LIE:.03)){this.go=t;this.rolling=1;this.jolt=1;const s=this.at.car?(this.head?1.2:2.6):(.65+.030*this.V0)*(1-.45*this.low);v=add(v,mul(n,Math.max(0,s-dot(v,n))));
        if(!this.at.car){const J=Math.min(150,60+3.6*this.V0)*(1-.4*this.low),a=.25+.50*Math.random(),w=(Math.random()-.5)*1.5,back=nrm(add(mul(dir,-1),mul(cross(dir,n),w)));for(const k of'lr'){const f=k==='l'?a:1-a;for(const q of'ab')call(N[q+k],mul(back,J*f*(q==='a'?.7:.3)),.055)}}}
      if(this.rolling){
        // ruts and stones throw up whatever lies on them
        this.bump-=h*(on>.1?1:.3);if(this.bump<0&&on>.1&&vl>7){this.bump=.30+.45*Math.random();const p=pick(p=>p.big?.3+Math.random():0);if(p){const k=.5+.5*Math.random();call(p,mul(n,G.M*k*Math.min(1.5,vl*.075)*clamp((n[2]-.7)/.2,.15,1)),.03);this.jolt=Math.max(this.jolt,.35+.4*k)}}
        // lying stretched out along the way he would only slide. sooner or later a foot, a knee or an elbow catches and swings him round
        // and nobody gets to stand up on his feet at that speed: they stay behind and he goes on over them
        const up=on>.02&&dot(z,n)>.55&&N.d.x[2]-N.hl.x[2]>.4,inv=dot(z,n)<-.55&&len(w)<6;this.dull=on>.02&&(up||inv||len(sub(w,mul(n,dot(w,n))))<4)?this.dull+h:Math.max(0,this.dull-2*h);if(this.dull>(up||inv?.05:.14)&&vl>(up||inv?2.5:4.5)){this.dull=-.15;const flatly=!up&&!inv,long=Math.abs(dot(z,dir))>.72;
          if(flatly&&long&&Math.abs(dot(w,n))>2.2)this.dull=.12;   // already swinging round: wait until he lies across
          else if(flatly&&!long){const k=dot(x,dir)<0?'r':'l',J=G.M*(.55+.018*vl)*(.8+.4*Math.random());for(const p of[N['h'+k],N['s'+k]])call(p,mul(n,J),.05);const f=pick(p=>.02+Math.max(0,dot(sub(p.x,c),dir)));if(f)call(f,mul(dir,-G.M*(.2+.02*vl)),.05);this.curl=1}   // across the way his rear side jumps up from a rut, and he rolls over the front one, limbs drawn in
          else{const p=pick(p=>inv?p===N.d?.3:p===N.sl||p===N.sr?.4:.02:up?p===N.al||p===N.ar?1:.02:p.big&&p!==N.sl&&p!==N.sr?0:.02+Math.abs(dot(cross(sub(p.x,c),dir),n)));if(p)call(p,mul(dir,-G.M*(.5+.06*vl)),.05)}}
        if(vl<2.4||t-this.go>.5&&vl<5&&on>.1&&(dot(n,y)>-.1?len(w)<4:vl<3.2&&len(w)<2.4)||t>7){this.rolling=0;this.wild=false;const s=-Math.sign(dot(n,x))||this.o;this.o=s;this.settle(s)}}
      if(!this.rolling&&!(this.wild&&!this.go)){this.lie=Math.min(1,this.lie+h/.55);
        // which way down is, seen from the body: 0 on the back, 90 degrees on the side. it comes to lie on hip and shoulder blade, not on the belly
        const a=-dot(n,x),b=-dot(n,y),an=Math.atan2(Math.abs(a)<.05?.05*this.o:a,-b),to=Math.sign(an)*clamp(Math.abs(an),this.end.at[0]-.1,this.end.at[1]-.22),off=Math.atan2(Math.sin(an-to),Math.cos(an-to)),flat=1-Math.abs(dot(z,n)),wz=dot(w,z);
        if(Math.sign(an)!==this.o&&Math.abs(an)<2.6&&this.rest<.3){this.o=Math.sign(an);this.settle(this.o)}this.stuck=Math.abs(wz)<.6&&Math.abs(off)>.05&&this.down>.15?this.stuck+h:Math.max(0,this.stuck-h);const late=clamp(Math.max(((this.down||0)-1.3)/.4,(this.stuck-.3)/.2),0,1);this.off=Math.abs(off)*(1-late);const k=h*clamp(on*4,0,1)*(1-late),side=sub(W,mul(z,dot(W,z)));const top=b<0?4.2:6,aim=clamp(3.2*off,-top,top),push=b<0?70:400;W=sub(add(W,mul(z,clamp((aim-wz)*45,-push,push)*flat*(1-.6*this.rest)*k)),mul(side,Math.min(1,(5*this.lie)*k)))}}
    const dv=sub(v,v0),dw=sub(W,w),slow=Math.exp(-(this.sag?1:this.rest*7+.15)*h);for(const p of l){const r=sub(p.x,c);p.v=add(add(p.v,dv),cross(dw,r));if(this.rest>0){const up=(this.sag||!p.big)&&!p.on&&p.g&&(p.x[2]-p.g.z)*p.g.n[2]-p.r>.05,g=add(v,cross(W,r));p.v=add(g,mul(sub(p.v,g),up?1-.8*h:slow));p.v=mul(p.v,up?1-(4+30*this.dead*this.dead)*this.dead*h:Math.exp(-(3*this.rest+200*this.dead*this.dead)*h))}}   // what is still in the air falls as it would
    // no limb outruns the body by more than a joint can take
    for(const p of l){const d=sub(p.v,v),s=len(d);if(s>9)p.v=add(v,mul(d,9/s))}
    // hips that are still up on a knee have to come down first
    {const g=p=>p.g?(p.x[2]-p.g.z)*p.g.n[2]-p.r:0;this.sag=this.rest>.5&&Math.min(g(N.hl),g(N.hr))>.10}
    this.dead=this.rest>.98&&!this.sag?Math.min(1,this.dead+h/.8):Math.max(0,this.dead-h/.2);
    for(const q of this.calls){q.p.v=add(q.p.v,mul(q.J,h*q.p.w));q.t-=h}if(this.calls.length)this.calls=this.calls.filter(q=>q.t>0);
    const s=len(this.V||[9,0,0]);this.rest=clamp(this.rest+(this.rolling||t<.8||this.off>.7||s>(this.rest?2.4:1.6)?-h/.2:h/.45),0,1);this.lax=clamp(this.lax+(this.rolling||t<.8||s>(this.lax?3.4:2.6)?-h/.1:h/.3),0,1)}
  // for the ear: every part that strikes something, how hard (metres a second), and on what: 'road', 'earth', 'car' or the kind of thing. sound.js empties the list. hits is the dust's own and holds small sliding contacts as well
  tell(p,on,v){if(this.blows.length<80)this.blows.push({n:p.board?'board':p.n,on,v,x:p.x.slice(),t:this.age})}
  step(h){const all=this.all||(this.all=[...Object.values(this.N),...this.B]),N=this.N;this.age=(this.age||0)+h;const e=clamp(this.age/1.1,0,.7);
    // trunks, poles and boulders: upright cylinders [x, y, radius, top]. only those close by are asked
    if(!this.near||(this.look=(this.look||0)+1)%12===0)this.near=(this.things||[]).filter(T=>Math.abs(T[0]-N.hl.x[0])<T[2]+4&&Math.abs(T[1]-N.hl.x[1])<T[2]+4);
    this.muscles(h);let E0=0;
    for(const p of all){p.nd=0;p.o=p.x.slice();p.pv=p.v;p.v=p.v.slice();p.v[2]-=9.81*h;for(let i=0;i<3;i++)p.x[i]+=p.v[i]*h;if(p.m)E0+=p.m*dot(p.v,p.v)}
    // once the strength is out of them the arms slide off the trunk and come to lie on the road, away from it: out to their own side when he lies on back or belly, in front of the chest when he lies on his side
    if(this.lax>0){const X=this.axes(q=>q.x).chest,up=N.hl.g?.n||[0,0,1],lay=v=>sub(v,mul(up,dot(v,up))),A=mid(N.hl.x,N.hr.x),z=nrm(sub(mid(N.sl.x,N.sr.x),A)),r=nrm(sub(N.sr.x,N.sl.x)),F=lay(X[1]);
      for(const k of'lr'){if(this.end.own.includes(k))continue;const q=N['s'+k],e=N['e'+k],w=N['w'+k],f=N['t'+k],g=p=>dot(p.x,up)-(p.g?dot([p.x[0],p.x[1],p.g.z],up):dot(p.x,up)-1),d=sub(w.x,A),off=len(lay(sub(d,mul(z,dot(d,z))))),high=Math.max(g(w)-.10,g(e)-.12,g(f)-.09,0),near=Math.max(0,.34-off),c=this.lax*Math.min(1,high*9+near*6);if(c<=0)continue;
        const o=nrm(add(add(mul(lay(r),k==='r'?1:-1),mul(F,.9)),mul(lay(z),.30))),U=len(sub(e.x,q.x)),L=len(sub(w.x,e.x)),E=add(q.x,mul(o,U)),W=add(E,mul(nrm(add(o,mul(lay(z),.35))),L));
        for(const[p,T,m]of[[e,E,1],[w,W,1],[f,add(W,mul(o,.08)),1]]){const t=lay(sub(T,p.x)),l=len(t);p.v=add(p.v,add(mul(t,h*c*m*Math.min(44,150*l)/(l||1)),mul(up,-24*h*c)))}}}
    const by=this.at.by;if(by){const s=by.s-by.dir*by.v*this.over,c=this.path.at(s),S=Math.sin(c.h)*by.dir,K=Math.cos(c.h)*by.dir;this.C={x:c.x+Math.cos(c.h)*by.u,y:c.y-Math.sin(c.h)*by.u,f:[S,K,0],e:[K,-S,0],v:[S*by.v*.80,K*by.v*.80,0],now:[S*by.v,K*by.v,0]}}
    // once he lies there every part rests on its own flesh: a helmet is long and narrow, a trunk is deeper than it is wide. n0 is the way up, seen from the part
    if(this.rest>0){const e=this.rest,X=this.axes(q=>q.x),up=N.hl.g?.n||[0,0,1],to=(p,r)=>{p.r0??=p.r;p.r=p.r0+(r-p.r0)*e},ch=Math.abs(dot(up,X.chest[1])),hp=Math.abs(dot(up,X.hip[1]));for(const k of'lr'){to(N['s'+k],.068+.040*ch);to(N['h'+k],.070+.030*hp);to(N['k'+k],.052)}for(const q of this.K)to(q,q.a===N.sl||q.a===N.sr?.072+.035*ch:q.a===N.hl||q.a===N.hr?.048:.050);
      const z=nrm(sub(N.d.x,N.n.x)),y=nrm(sub(X.chest[1],mul(z,dot(z,X.chest[1])))),x=cross(y,z),a=-dot(up,x),b=-dot(up,y),c=-dot(up,z);to(N.d,Math.hypot(.112*a,.152*b,.115*c)+.025*b-.045*c)}
    const pull=(a,b,d,k)=>{const q=sub(b.x,a.x),l=len(q)||1e-6,f=k*(l-d)/l/(a.w+b.w);for(let i=0;i<3;i++){a.x[i]+=q[i]*f*a.w;b.x[i]-=q[i]*f*b.w}};
    for(let it=0;it<6;it++){for(const[a,b,d0,d1,k,o]of this.R)pull(a,b,k===1?d0:d0+(d1-d0)*e,o?k*(1-o*this.rest):k);for(const[a,b,d]of this.L)if(len(sub(b.x,a.x))<d)pull(a,b,d,.6);for(const[a,b,d]of this.X)if(len(sub(b.x,a.x))>d)pull(a,b,d,.35);this.clear(N,h);if(it%2)this.limits(frames(N.hl.x,N.hr.x,N.sl.x,N.sr.x,N.n.x));
      for(const p of all){const g=it===0||!p.g?p.g=this.ground(p):p.g,d=(g.z+p.r/g.n[2]-p.x[2])*g.n[2];if(d>0){const c=Math.min(d,.04);p.x=add(p.x,mul(g.n,c));p.nd+=c;p.hit=1}
        // the rock beside the road is taken as an upright wall, as near as its closest point (build/wall.mjs)
        const o=p.u<0?-1:1,q=g.far-p.r;if(Math.abs(p.u)>q){const c=(Math.abs(p.u)-q)*o;p.x[0]-=c*g.e[0];p.x[1]-=c*g.e[1];p.u-=c;p.rock=o}
        for(const T of this.near){const x=p.x[0]-T[0],y=p.x[1]-T[1],d=Math.hypot(x,y),c=T[2]+p.r-d;if(c>0&&p.x[2]<T[3]&&d>1e-4){const m=Math.min(c,.05)/d;p.x[0]+=x*m;p.x[1]+=y*m;p.th=[x/d,y/d,0];p.of=T[5]||'rock'}}
        if(by)this.shove(p)}
      for(const q of this.K){q.x=mid(q.a.x,q.b.x);const g=it===0?q.g=this.ground(q):q.g,d=(g.z+q.r/g.n[2]-q.x[2])*g.n[2];if(d>0)for(const p of[q.a,q.b]){p.x=add(p.x,mul(g.n,Math.min(d,.04)));p.nd+=d;p.hit=1}}}
    // what the ground takes: the speed into it, and some of the speed along it, more where it is pressed harder. so it is the part that touches which stays behind, and the rest goes on over it. cloth slides on asphalt, gravel holds more
    let wh=0;for(const p of all)if(p.hit&&p.board)wh++;const roll=5/(wh||1);
    for(const p of all){p.v=mul(sub(p.x,p.o),1/h);
      if(p.cn){const c=dot(this.C.v,p.cn)-dot(p.pv,p.cn);if(c>1.2&&!(this.age-p.met<.1))this.tell(p,'car',c);p.met=this.age;p.v=add(p.v,mul(p.cn,dot(this.C.v,p.cn)-dot(p.v,p.cn)));p.cn=null}
      if(p.th){const e=p.th,was=Math.max(0,-dot(p.pv,e)),vn=dot(p.v,e);p.v=add(p.v,mul(e,was*.30-vn));p.v=mul(p.v,1-Math.min(.3,.02*was));if(was>1.5){const k=Math.min(1,was/7);this.tell(p,p.of,was);if(this.hits.length<40)this.hits.push({x:p.x.slice(),v:mul(p.v,.4),k,soft:true});if(!p.board)this.jolt=Math.max(this.jolt,k)}p.th=null}
      if(p.rock){const e=p.g.e,vn=(p.v[0]*e[0]+p.v[1]*e[1]),was=(p.wv||0)*p.rock;p.v=sub(p.v,[e[0]*vn,e[1]*vn,0]);const l=len(p.v);if(l>1e-6)p.v=mul(p.v,Math.max(0,1-(.5*Math.max(0,was)+4*h)/l));const back=-p.rock*Math.max(0,was)*.10;p.v=add(p.v,[e[0]*back,e[1]*back,0]);if(was>1.5){this.tell(p,'rock',was);if(this.hits.length<40)this.hits.push({x:p.x.slice(),v:mul(p.v,.4),k:Math.min(1,was/6),soft:true})}p.rock=0}
      const fresh=p.hit&&!p.on;p.on=p.hit;if(!p.hit)continue;if(!p.board)p.soil=Math.min(1,(p.soil||0)+h*(.12+len(p.v)*(p.g.soft?.16:.075)));p.hit=0;const n=p.g.n,vn=dot(p.v,n),was=p.was||0;let vt=sub(p.v,mul(n,vn));const l=len(vt),mu=p.board?p.g.soft?.45:.12:(p.g.soft?this.rolling?.58:.85:this.rolling?.34:.55)*(1+1.2*clamp((.93-n[2])/.18,0,1)),take=Math.min(l,p.board?mu*9.81*h*roll+(fresh?mu*Math.max(0,-was)*.4:0):mu*(Math.min(p.nd/h,.3)+.45*clamp(p.nd/h-.3,0,9)));
      if(was<-1.2)this.tell(p,p.g.soft?'earth':'road',-was);
      if(l>1e-6)vt=mul(vt,1-take/l);if(was<-1.2&&this.hits.length<40){const k=Math.min(1,-was/5);this.hits.push({x:p.x.slice(),v:vt,k,soft:p.g.soft});if(p.big)this.jolt=Math.max(this.jolt,k)}else if(l>2.5&&Math.random()<h*(p.g.soft?20:16)&&this.hits.length<40)this.hits.push({x:p.x.slice(),v:vt,k:clamp(l/40,.2,.55),soft:p.g.soft});p.v=add(vt,mul(n,clamp(vn,-1,Math.max(0,-was)*(p.board?.35:this.rolling?.24:.04))))}
    // rods and ground can only take speed out of him, never put any in. where the ground is narrower than he is they would throw him apart otherwise
    {let E=0,met=0;for(const p of this.l){E+=p.m*dot(p.v,p.v);if(p.met===this.age)met=1}if(E>E0&&!met){const k=Math.sqrt(E0/E);for(const p of this.l)p.v=mul(p.v,k)}}
    this.calm(h);
    for(const p of all){p.was=p.g?dot(p.v,p.g.n)-9.81*h:0;p.wv=p.g?p.v[0]*p.g.e[0]+p.v[1]*p.g.e[1]:0;const l=len(p.v);const m=Math.max(9,this.V0*1.15);if(l>m)p.v=mul(p.v,m/l)}
    const a=N.hl,b=N.hr;this.P=mid(a.x,b.x);this.V=mid(a.v,b.v)}
  // lays every bone along its points
  // how much of the road each bone's cloth and skin has picked up, 0 to 1. what slid or rolled over the ground carries its dust
  soils(at,out){const N=this.N,v=n=>N[n].soil||0,s=(n,x)=>{const i=this.bone(n);if(i>=0)out[at+i]=1-Math.exp(-3.4*x)},H=Math.max(v('hl'),v('hr')),S=Math.max(v('sl'),v('sr'));s('pelvis',H);s('spine_01',.8*H);s('spine_02',.35*H+.35*S);s('spine_03',.75*S);s('neck_01',.3*v('d'));s('head',v('d'));
    for(const k of'lr'){const h=v('h'+k),kn=v('k'+k),a=Math.max(v('a'+k),v('b'+k)),sh=v('s'+k),e=v('e'+k),w=Math.max(v('w'+k),v('t'+k));s('thigh_'+k,.5*h+.6*kn);s('calf_'+k,.75*kn+.4*a);s('foot_'+k,a);s('ball_'+k,a);s('clavicle_'+k,sh);s('upperarm_'+k,.7*sh+.3*e);s('upperarm_twist_'+k,.45*sh+.6*e);s('lowerarm_'+k,.8*e+.2*w);s('lowerarm_twist1_'+k,.5*e+.5*w);s('lowerarm_twist2_'+k,.2*e+.8*w);s('hand_'+k,w)}}
  put(Q){const {m,bone,N,B,A0,J,about,qm,arc,xf}=this,loc=p=>{const d=[p[0]-m[12],p[1]-m[13],p[2]-m[14]];return[0,1,2].map(i=>m[i*4]*d[0]+m[i*4+1]*d[1]+m[i*4+2]*d[2])},turn=a=>a.map(v=>[0,1,2].map(i=>m[i*4]*v[0]+m[i*4+1]*v[1]+m[i*4+2]*v[2]));
    const Q0=this.Q0,A=this.axes(q=>q.x),st=k=>quat(turn(A0[k]),turn(A[k])),h0=loc(A0.h),h1=loc(A.h),c0=loc(A0.c),c1=loc(A.c),Rh=st('hip'),Rc=st('chest'),Rb=st('board'),go=(n,R,a,b)=>{const i=bone(n);if(i<0)return;Q[i].set(Q0[i]);about(Q[i],R,a,b)};
    go('Root',Rh,h0,h1);go('pelvis',Rh,h0,h1);const R3=['spine_01','spine_02','spine_03'].map((n,i)=>[n,[.3,.6,1][i]]);for(const[n,w]of R3)w===1?go(n,Rc,c0,c1):go(n,slerp(Rh,Rc,w),add(mul(h0,1-w),mul(c0,w)),add(mul(h1,1-w),mul(c1,w)));
    const dir=(a,b)=>nrm(sub(loc(b.x),loc(a.x))),d0=(a,b)=>nrm(sub(xf(Q0[bone(b.b)],b.p),xf(Q0[bone(a.b)],a.p))),at0=p=>xf(Q0[bone(p.b)],p.p),swing=(R,a,b)=>qm(arc(nrm(this.rotv(R,d0(a,b))),dir(a,b)),R);
    const Rn=swing(Rc,N.n,N.d);go('neck_01',slerp(Rc,Rn,.6),at0(N.n),loc(N.n.x));{const j=J.head,p=xf(Q0[bone('neck_01')],j);const in_=mul(dir(N.n,N.d),-.030*Math.min(1,this.t/.35));go('head',Rn,p,add(add(loc(N.n.x),this.rotv(slerp(Rc,Rn,.6),sub(p,at0(N.n)))),in_))}   // shoulders go up in a fall, so less of the neck shows between shirt and helmet
    // a thigh is turned the way a hip turns it: from a leg held half forward straight to where it points now. swung on from the crouch of the ride, step by step, it ended up twisted against the hips,
    // and the trousers between the legs stood out like a bag. what the ride's own pose adds to that is kept
    const neg=q=>[q[0],-q[1],-q[2],-q[3]],HALF=[Math.cos(.44),-Math.sin(.44),0,0],from=(pel,k,to)=>{const b=qm([pel[0],pel[1],pel[2],pel[3]],HALF);return qm(arc(nrm(this.rotv(b,nrm(sub(J['calf_'+k],J['thigh_'+k])))),to),b)},PEL=bone('pelvis');
    const thigh=(k,h,kn)=>{const o=Q0[bone('thigh_'+k)].slice(0,4),C=(this.tw??={})[k]??=qm(neg(from(Q0[PEL],k,d0(h,kn))),o);return qm(qm(from(Q[PEL],k,dir(h,kn)),C),neg(o))};
    // how far the thighs stand apart, 0 to 1: the seam of the trousers is pulled up by it (see the skinning in shaders.js)
    {const a=dot(dir(N.hl,N.kl),dir(N.hr,N.kr));this.apart=clamp((.90-a)/.65,0,1)}
    const names=this.names;for(const k of'lr'){const p=n=>N[n+k];go('clavicle_'+k,Rc,at0(p('s')),loc(p('s').x));const Ra=swing(Rc,p('s'),p('e')),Rl=swing(Ra,p('e'),p('w')),Rw=swing(Rl,p('w'),p('t'));
      go('upperarm_'+k,Ra,at0(p('s')),loc(p('s').x));go('upperarm_twist_'+k,Ra,at0(p('s')),loc(p('s').x));for(const n of['lowerarm_','lowerarm_twist1_','lowerarm_twist2_'])go(n+k,Rl,at0(p('e')),loc(p('e').x));
      for(const n of names)if(n==='hand_'+k||/^(index|middle|ring|pinky|thumb)/.test(n)&&n.endsWith('_'+k))go(n,Rw,at0(p('w')),loc(p('w').x));
      const Rt=thigh(k,p('h'),p('k')),Rk=swing(Rt,p('k'),p('a')),Rf=swing(Rk,p('a'),p('b'));go('thigh_'+k,Rt,at0(p('h')),loc(p('h').x));go('calf_'+k,Rk,at0(p('k')),loc(p('k').x));go('foot_'+k,Rf,at0(p('a')),loc(p('a').x));go('ball_'+k,Rf,at0(p('a')),loc(p('a').x))}
    const b0=loc(A0.b),b1=loc(A.b);for(const n of['deck','wheel_fl','wheel_fr','wheel_bl','wheel_br'])go(n,Rb,b0,b1)}
}
