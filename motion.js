// How the riders' bodies move on top of the stored clips. Feel is what a body does from moment to moment: it follows the ride with springs, so that hips lead, shoulders come after and arms swing last.
// Figure puts that on the bones: feet stay on the board, a hand that is down stays on the road, hands in the tuck stay on the back. Neither knows of the graphics card, both run in Node (test/motion.mjs).
import {clamp,mix,sst,cross,nrm,sub,add,mul,dot,place,crown} from './world.js';
import {Skeleton} from './skeleton.js';
const {sin,cos,abs,min,max,sqrt,atan2,exp,floor,PI}=Math,G=9.81;
// ---------- how each of them rides. a style of his own goes in here: every number is a share of what the other one does, seed sets when things happen to him
export const STYLES={
  rider:{seed:1,lean:1,sink:1,arms:1,loose:1,slide:1,turn:1,crouch:0,head:0,keys:1},
  nico:{seed:2,lean:.92,sink:1.12,arms:.88,loose:1.12,slide:1.06,turn:1.1,crouch:.012,head:.03,keys:0}};
// right hand down: how far the trunk comes up over the hand in the hold, on top of the stored clip, which hangs lower and reaches farther out. 0 leaves the clip as it is
const TRUNK=1;
// smooth and without a beat: -1 to 1, a new place to go to with every whole x. k: which one of many
const h1=(i,k)=>{const a=sin(i*127.1+k*311.7)*43758.5453;return(a-floor(a))*2-1};
export const drift=(x,k)=>{const i=floor(x),f=x-i;return mix(h1(i,k),h1(i+1,k),f*f*(3-2*f))};
// up from a, highest at b, gone at c
const hump=(a,b,c,x)=>x<b?sst(a,b,x):1-sst(b,c,x);
// a number that follows another as a weight on a spring does. f: swings a second, z: how soon it is still, 1 without swinging past. kick: speed that a knock gives it, over a twentieth of a second and not all at once
class Spring{constructor(){this.x=0;this.v=0;this.kick=0}to(goal,f,z,dt){const w=6.2832*f,k=this.kick*min(1,dt*28);this.kick-=k;this.v+=k+(w*w*(goal-this.x)-2*z*w*this.v)*dt;this.x+=this.v*dt;return this.x}}
export class Feel{
  constructor(style=STYLES.rider){this.k=style;const t0=this.t=style.seed*37.7;this.n=style.seed*7919;for(const s of['bank','side','touch','turn','dip','stay','high','lift','hang','quick','start','late','hip','top','z','nod','x','y','yaw','roll','board','up','back','bend','chin','eye','elbow'])this[s]=new Spring();
    this.bump=this.t+.4;this.grip=0;this.move=this.t;this.to=[0,0];this.push=0;this.was='tuck';this.held=0;this.free=-9;this.eager=0;this.tk=0;this.tall=0;this.sg=1;this.side.x=1;this.want=[0,0,0,0,0,0];this.next=[0,0,0,0,0,0];this.look=t0;this.eyes=[0,0];this.lean=[.5,-.5,.5,-.5,.5];this.due=[0,.2,.4,.6,.8].map(x=>x+t0)}
  // each of these numbers goes over to the other side in its own time, after lo to hi seconds: never still, and no beat either
  turns(l,due,t,lo,hi){for(let i=0;i<l.length;i++)if(t>due[i]){l[i]=(l[i]>0?-1:1)*(.40+.60*this.any());due[i]=t+mix(lo,hi,this.any())}}
  any(){this.n=(this.n*48271+11)%2147483647;return this.n/2147483647}
  // everything here follows from the ride and changes nothing in it
  step(dt,g){const k=this.k,m=g.moves,d=g.slideW,q=sst(6,24,g.v),stand=m.up*(1-m.show),fold=(1-m.up)*(1-m.show),still=g.done?.45:1,t=this.t+=dt,S=this;
    // the wheels are about to let go: the board shakes from side to side under him, five to six times a second, and his shoulders work against it
    this.shake=(this.shake||0)+(g.strain-(this.shake||0))*min(1,dt*(g.strain>(this.shake||0)?14:6));
    // which way the bend pushes, a moment before the board and the body have followed
    const push=clamp(atan2(g.acc,G),-.55,.55)*(1-sst(0,.85,d)),load=abs(push)/.55,sg=this.sg=m.state==='tuck'?this.sg:m.clip?-1:1,mt=m.t,into=m.state==='in',out=m.state==='out';
    if(m.state!==this.was){
      if(into){S.z.kick+=.42*k.slide;this.held=0;this.grip=t+.55;this.next.fill(0);this.want=[-.6,.5*sg,.6,.7,.5,.9*sg]}   // light on his feet for a moment, so that the board comes round
      if(m.state==='hold'){S.board.kick-=sg*1.5*k.slide;S.z.kick-=.26;if(sg>0)S.up.kick+=.4;this.grip=t+.30+.3*this.any()}   // it swings past where it should stop, and he drops into it
      if(out){S.z.kick+=.10;S.y.kick+=.30;this.free=t+1.2;this.eager=t+.15}   // the wheels bite again: that throws him up and forward
      this.was=m.state}
    if(m.state==='hold')this.held+=dt;const far=1-exp(-this.held/.95);
    // rolling: the road comes up through the knees every now and then
    if(t>this.bump){const a=(.35+.65*this.any())*(this.any()<.14?1.7:1)*q*(1-d);S.z.kick-=(.46-.34*fold)*a*k.loose;S.nod.kick-=(.8-.5*fold)*a*k.loose;S.x.kick+=(this.any()-.5)*.34*a;S.roll.kick+=(this.any()-.5)*1.1*a;this.bump=t+mix(.30,1.15,this.any())/(.55+.6*q)}
    // sliding: the wheels catch and let go. it goes from the board into the hips, from there into the shoulders and the free arm
    if(d>.6&&t>this.grip){const a=(.45+.55*this.any())*k.slide,o=this.any()<.5?-1:1;S.board.kick+=o*.95*a;S.z.kick+=(this.any()<.6?.36:-.30)*a;S.x.kick-=o*.20*a;S.yaw.kick-=o*.75*a;S.up.kick+=o*.9*a;S.back.kick-=o*1.0*a;this.grip=t+mix(.26,.72,this.any())}
    // in the slide he works on: hips up and down, weight on the hand or on the board, shoulders open or shut, the arm high or low, the board more or less across. each in its own time and every time to the other side, so that he is never still and never does the same twice
    if(m.state==='hold')this.turns(this.want,this.next,t,.34,.78);const[hz,hx,hy,ch,ar,bo]=this.want;
    // rolling he works too, more slowly, and faster the faster it goes: the back leans, turns and gives, the elbows are never quite level
    this.turns(this.lean,this.due,t,.55-.15*q,1.30-.35*q);const[rl,ty,nd,ri,el]=this.lean,w=(1-d)*k.loose*(.45+.55*q);
    // he never stands still: every second or two the weight goes somewhere else
    if(t>this.move){this.to=this.to.map(x=>(x>0?-1:1)*(.45+.55*this.any()));this.move=t+mix(.6,1.6,this.any())}
    // and every now and then he lifts his chin and has a look down the road
    if(t>this.look){const up=this.eyes[0]<.5;this.eyes=[up?.6+.4*this.any():.3*this.any(),this.any()*2-1];this.look=t+(up?mix(.5,1.1,this.any()):mix(.6,1.4,this.any()))}S.chin.to(this.eyes[0],1.5,.75,dt);S.eye.to(this.eyes[1],1.2,.75,dt);
    const wind=into?hump(1.18,1.46,1.86,mt):0,thrown=into?hump(1.72,2.12,2.6,mt):0,rise=out?hump(3.55,4.00,4.50,mt):0,land=out?hump(4.25,4.60,5.05,mt):0,n=(f,i)=>drift(t*f,i),D=d*k.slide;
    // how far the whole of him leans, board and all: he can't be tipped over any faster than his weight goes, and on the way into a slide he only ever goes to the side of the hand
    this.push+=clamp(((into?sg*max(0,sg*push):push)-this.push)*min(1,dt*20),-3.2*dt,3.2*dt);S.side.to(sg,2.4,1,dt);S.bank.to(this.push,1.8,.9,dt);S.hip.to(this.push*k.lean,2.1,.72,dt);S.top.to(S.bank.x*k.lean,1.5,.60,dt);
    // into a slide he looks round first. then the shoulder on that side goes down, so that the hand is on the road before the board swings. out of it he stays low, and the hand stays down until the wheels roll again
    S.turn.to(into?-sg*.38*(1-sst(1.70,2.25,mt)):0,2.5,.9,dt);S.dip.to((into?hump(1.15,1.68,2.25,mt)*(sg>0?1.15:1.5):out?hump(3.15,3.70,4.45,mt):0)*k.slide,2.4,.85,dt);S.stay.to(out?sst(3.30,3.72,mt)*(1-.45*sst(4.15,5.00,mt)):m.state==='tuck'&&t<this.free-.35?.55*(1-sst(.05,.5,m.up)):0,t<this.free?1.6:2.2,.95,dt);S.touch.to(m.show*(into?sst(1.27,1.70,mt):out?1-sst(sg>0?3.76:3.86,sg>0?4.08:4.16,mt):m.state==='hold'?1:0),3.2,1,dt);
    // when the wheels roll again both arms hang down beside the shins and take their time to the back. whoever presses the key for the tuck only then doesn't wait for that
    if(t>this.eager&&g.tuck>this.tk&&this.tk<.02)this.free=min(this.free,t);
    // the first answer to a key is there in the first picture: the chest goes toward the bend and the head turns there, chest and chin come up or go down. it is small, and gone when the weight has followed. keys: only whoever has keys needs that
    if(g.tuck!==this.tk)this.tall=g.tuck<this.tk?1:0;S.quick.to(((into?sg*max(0,sg*push):push)-S.bank.x)*(1-d)*k.keys,3.6,.85,dt);S.start.to(into||m.state==='hold'?0:(this.tall-m.up)*(1-m.show)*still*k.keys,3.6,.9,dt);this.tk=g.tuck;S.late.to(m.up,2.2,1,dt);
    S.hang.to((out?sst(3.40,3.85,mt):m.state==='tuck'?1:0)*(1-sst(0,.35,t-this.free))*(1-sst(.35,.85,m.up*(1-m.show))),t<this.free?2.0:1.5,.95,dt);
    // down into the bend, up between two bends. in the slide down at first, then he works his way up over the board
    const W=min(1,this.held*2.5)*D;
    S.z.to(w*mix(.022,.012,fold)*ri+still*(-load*k.sink*(fold*.016+stand*.070)-k.crouch*(1-d)+.034*stand*min(1,abs(S.hip.v)/2.2))+D*(-.022+.040*far)+S.high.x*.080+S.lift.x*.035+W*.062*hz+.050*wind-.032*thrown+.060*rise-.045*land,1.45+.40*fold,.42-.08*fold,dt);
    S.high.to(m.state==='hold'&&sg>0?sst(0,.6,this.held)*k.slide:0,1.4,.8,dt);
    S.lift.to(sg>0?(m.state==='hold'?.72*sst(-.08,.38,this.held)+.28*sst(.3,1.8,this.held):0)*TRUNK:0,1.9,.85,dt);
    S.nod.to(w*(.054-.034*fold)*nd-.10*load*(1-d)-1.1*(S.z.x-.03*q*stand)*(1-d)-.05*stand+W*(.07*n(.75,2)-.05*hz)-.05*far*D-.10*thrown+.10*rise,1.15,.45,dt);
    S.x.to((1-d)*mix(.016,.030,stand)*this.to[0]*k.loose+D*sg*(-.018*far+.03*thrown)+W*sg*.040*hx,.70+.5*d,.80-.25*d,dt);
    S.y.to((1-d)*mix(.026,.036,stand)*this.to[1]*k.loose+D*.012*far+W*.040*hy+.050*rise,.65+.5*d,.80-.25*d,dt);
    // the shoulders turn away first, then with the throw, and open the longer it lasts
    S.yaw.to(w*(.075+.03*fold)*ty+k.turn*(-.36*S.top.x+.24*(S.hip.x-S.top.x))+sg*(.24*wind-.17*thrown-.16*rise)+D*sg*mix(.10,.03,S.lift.x)*far+W*sg*mix(.17,.10,S.lift.x)*ch-.40*S.board.x,1.45,.46,dt);
    S.roll.to(w*(.060+.035*fold)*rl+D*sg*-.03*far+W*sg*.085*hx,1.2,.5,dt);
    S.board.to(D*sg*(.055-.130*far)+W*.115*bo,1.45,.40,dt);
    // the free arm: drawn in, flung up as the board comes round, right hand down more than left, and down again at once. from there it works along at the height of the shoulder and below
    const toe=sg>0?1:0,peak=into?sst(1.80,2.10,mt):m.state==='hold'?1-sst(.04,.36,this.held):0;S.up.to(peak*mix(-.05,.34,toe)*k.arms+D*(1-peak)*(mix(-.22,-.42,toe)+.17*ar)-.14*wind,1.5,.6,dt);S.back.to(D*(.05+.16*far)+peak*.30*toe+W*(1-peak)*.26*(.6*ch+.4*ar)-.22*wind,1.15,.5,dt);S.elbow.to(w*mix(.22,.09,fold)*el,1.1,.6,dt);S.bend.to(W*(1-peak)*(.26*n(.8,11)-.12*ar)+.22*wind-.40*peak*toe,1.4,.6,dt)}
  // the body at this moment, for Figure. metres (right, ahead, up) and radians (nod back, lean to the right, turn to the left)
  life(g){const S=this,k=this.k,m=g.moves,t=this.t,d=g.slideW,q=sst(6,24,g.v),w=1-d,stand=m.up*(1-m.show),fold=(1-m.up)*(1-m.show),sg=S.side.x,n=(f,i)=>drift(t*f,i),L=S.bank.x,lead=(S.hip.x-L)*(1-.8*d),lag=(S.top.x-L)*(1-.6*d),dip=S.dip.x*(1-.85*clamp(sg*L/.45,0,1)),lift=S.lift.x,gaze=g.gaze,l=k.loose,bend=sst(.04,.30,abs(gaze));
    const gust=q*q*(.55+.45*n(.42,20))*stand,air=sin(t*2.7+k.seed+2.4*n(.35,58))*(.55+.45*n(.3,59)),z=clamp(S.z.x-stand*(.060+.030*q)*(g.done?.45:1)-.055*dip-.15*S.stay.x+w*l*mix(1,.45,fold)*(.024*n(.9,21)+q*(.016*n(2.1,22)+.0060*n(3.6,23)))+.003*air*w,-mix(.12,.26,max(m.up,S.stay.x)),.16);
    const buzz=d*k.slide,sk=(this.shake||0)*w,wag=sk*(.8*sin(t*35.2)+.35*n(7.5,61)),hip=[.35*S.nod.x+w*.03*n(.8,24),-mix(.14,.03,stand)*L+.40*lead+(.5*d-.45*w)*S.roll.x+sg*.10*dip-.12*lift+w*.03*n(.6,25),clamp(-mix(.16,.26,m.up)*S.hip.x*k.turn+(.25*d-.15*w)*S.yaw.x+.35*S.board.x,-.35,.35)];
    const body=[clamp(S.nod.x+w*l*mix(1,.4,fold)*(.055*n(.7,26)+q*.028*n(2.2,27))+mix(.014,.008,fold)*air+.075*gust+fold*.022*S.chin.x,-.36,.30)+.34*lift+.042*S.start.x,clamp(-mix(.25,-.22,stand)*L*k.lean+.45*lag+S.roll.x+sg*(.30*dip+.16*S.high.x)+w*l*.065*n(.6,28)-.055*wag,-.50,.50)+mix(.17,.10,m.show)*S.quick.x*k.lean-lift*(.40-(z-.075)/.50),clamp(S.yaw.x-.07*wag-.18*gaze*w+w*l*.08*n(.5,29),-.45,.45)];
    // the head stays quieter than what carries it, and looks where the road goes
    const head=[.30*body[0]+k.head+.12*lift+w*(.04*n(.55,30)+q*.016*n(2.4,31)+fold*(.20*S.chin.x+.12*bend))+.07*S.start.x,.30*body[1]-.22*L,clamp(.22*body[2]-1.05*gaze*mix(1,.6,d)+(.14*w+.07*d)*S.eye.x+S.turn.x-.30*S.quick.x,-.75,.75)];
    // the arms balance: the one outside the bend goes up and back, the one inside reaches down and forward. a hand in the slide is on the road, the other one is free
    const x=S.top.x-.05*S.top.v,a=stand*k.arms,arm=(o,i)=>{const s=o*x,free=clamp(.5+.5*o*sg,0,1);return[a*((s>0?1.15:.62)*s+.13*n(.55,34+i)+.05*q*n(1.9,36+i)+.10*gust)+free*.80*Math.tanh(S.up.x/.80),a*(.42*x+o*(.16*gust+.12*n(.5,38+i)))+free*o*S.back.x,a*(.24*abs(s)+.14*n(.6,40+i)+.07*gust*n(2.7,42+i)-.05)+free*S.bend.x,a*(.10*n(.9,44+i)+.09*gust*n(3.1,46+i)-.05*o*S.top.v)-free*.07*S.up.v]};
    // rolling, board, shins and thighs lean as one piece, the knees stay where they are between hips and feet, and the body on top of them does the work
    return{d:[lead*mix(mix(.20,.45,m.up),mix(.55,.80,m.up),m.show)+L*(.05+.025*stand-.04*fold)*k.lean+S.x.x+mix(.04,.17,m.show)*S.quick.x*k.lean,S.y.x-.02*gust+buzz*.004*n(3.1,51),z+.007*sk*n(6.5,62)+.015*S.start.x+.12*max(0,S.late.x-m.up)*w+buzz*.006*n(3.7,50)],hip,body,head,deck:clamp(S.board.x+.014*n(3.8,52),-.28,.28)*d+.15*wag,one:(1-sst(0,.5,m.show))*(1-sst(0,.5,d)),knee:[[.9,48,1],[.8,49,-1]].map(([f,i,o])=>.03*w*n(f,i)+.30*S.hip.x*m.show+.35*S.board.x+o*d*sg*(.08+1.1*(S.z.x-.05))),low:.104,touch:clamp(S.touch.x,0,1),side:this.sg,hand:[-.08*lift,.08*lift],arm:[arm(1,0),arm(-1,1)],flare:[S.elbow.x+q*.05*n(2.3,53),q*.05*n(2.1,54)-S.elbow.x],
      // how firmly the hands lie on his back. on the way down they get there first, then the hips follow
      hang:clamp(S.hang.x,0,1),sway:[S.top.x-.12*S.top.v,.16*n(.7,55),.16*n(.8,56),.10*n(1.1,57)],rest:(1-sst(.15,1,m.up))*(1-sst(0,.35,m.show))*(1-clamp(S.hang.x,0,1))}}
}
// ---------- turning bones. a bone is seven numbers: turn (w x y z) and place
export const rotv=(q,a)=>{const w=q[0],x=q[1],y=q[2],z=q[3],u0=2*(y*a[2]-z*a[1]),u1=2*(z*a[0]-x*a[2]),u2=2*(x*a[1]-y*a[0]);return[a[0]+w*u0+y*u2-z*u1,a[1]+w*u1+z*u0-x*u2,a[2]+w*u2+x*u1-y*u0]};
export const xf=(q,a)=>{const r=rotv(q,a);r[0]+=q[4];r[1]+=q[5];r[2]+=q[6];return r};
export const qm=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
export const arc=(a,b)=>{const c=cross(a,b),w=1+dot(a,b),l=1/Math.hypot(w,c[0],c[1],c[2]);return[w*l,c[0]*l,c[1]*l,c[2]*l]}; // shortest turn from one direction to another
export const about=(q,R,at,to)=>{const n=qm(R,q),t=rotv(R,[q[4]-at[0],q[5]-at[1],q[6]-at[2]]);q[0]=n[0];q[1]=n[1];q[2]=n[2];q[3]=n[3];q[4]=t[0]+to[0];q[5]=t[1]+to[1];q[6]=t[2]+to[2]}; // turn a bone by R about a point, and carry that point to another
const spin=(a,g)=>{const s=sin(g/2);return[cos(g/2),a[0]*s,a[1]*s,a[2]*s]},len=a=>sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]),UPW=[0,0,1],DOWN=[0,0,-1];
const turnBy=(p,r,y)=>qm([cos(y/2),0,0,sin(y/2)],qm([cos(r/2),0,sin(r/2),0],[cos(p/2),sin(p/2),0,0])); // nod about x, lean about the direction of travel, turn about the upright
const part=(e,n)=>{const k=dot(e,n);return nrm([e[0]-n[0]*k,e[1]-n[1]*k,e[2]-n[2]*k])}; // what of e stands square to n
// the turn that takes direction a to b and, with it, the hinge of the joint from g to h: a knee bends in one plane only
const hinged=(a,g,b,h)=>{a=nrm(a);b=nrm(b);const q=arc(a,b),c=part(rotv(q,g),b),e=part(h,b);return qm(spin(b,atan2(dot(cross(c,e),b),dot(c,e))),q)};
// how high a point of the rider is over the road, which slopes to both sides
const aloft=(r,path,p)=>{const m=r.m,P=[0,1,2].map(i=>m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]+m[12+i]);let s=r.s,u=r.u;for(let i=0;i<3;i++){const H=path.at(s).h,q=place(path,s,u,0),x=P[0]-q[0],y=P[1]-q[1];s+=x*sin(H)+y*cos(H);u+=x*cos(H)-y*sin(H)}return P[2]-place(path,s,u,crown(u))[2]};
const NEAR=.526; // the shoulder is this far above the road at most while the hand is on it, else the hand comes off
const TURN=[.663,.122,.6]; // the back turns freely this far, then ever less, and never by the second number more. what is left over: this share of it the hips turn along, the rest the shoulder blades
const PV=.118;   // the lean of a carve turns about the travel axis at this height, that of the deck
export class Figure{
  // names, joints: from the rider's file. spots: the four wheels and the two pucks, each with its bone and its middle at rest
  constructor(names,joints,spots){const b=n=>names.indexOf(n),J=joints;this.n=names.length;this.J=J;this.bone=b;this.skel=new Skeleton(names,J,Object.fromEntries(spots.slice(0,4).map(q=>[names[q.b],q.c])));this.acc=new Float64Array(this.n*7);this.Q=names.map(()=>new Float64Array(7));
    // how much each bone joins the lean of a carve: the wheels stay on the road, the deck tilts on its trucks, the feet with it, the legs come after
    this.leanOf=names.map(n=>/^wheel/.test(n)?0:n==='deck'?.42:/foot|ball/.test(n)?.46:/calf/.test(n)?.68:/thigh/.test(n)?.9:1);
    this.arms=['l','r'].map((k,i)=>{const a=n=>b(n+'_'+k);return{cl:a('clavicle'),C:this.skel.J[a('clavicle')],up:a('upperarm'),ut:a('upperarm_twist'),lo:a('lowerarm'),lt:[[a('lowerarm_twist1'),.46],[a('lowerarm_twist2'),.94]],hand:a('hand'),fingers:names.map((n,j)=>[n,j]).filter(([n])=>/^(index|middle|pinky|ring|thumb)/.test(n)&&n.endsWith('_'+k)).map(q=>q[1]),S:J['upperarm_'+k],E:J['lowerarm_'+k],W:J['hand_'+k],puck:spots[4+i].c,side:i?-1:1,...((x,p,W)=>({along:nrm(sub(mul(add(x,p),.5),W)),palm:mul(nrm(cross(sub(x,W),sub(p,W))),i?1:-1)}))(this.skel.J[a('index_01')],this.skel.J[a('pinky_01')],J['hand_'+k]),A:len(sub(J['lowerarm_'+k],J['upperarm_'+k])),B:len(sub(J['hand_'+k],J['lowerarm_'+k])),down:0,flat:new Float64Array(7),at:null,wrist:null}});
    this.legs=['l','r'].map(k=>({th:b('thigh_'+k),ca:b('calf_'+k),ft:b('foot_'+k),S:J['thigh_'+k],E:J['calf_'+k],W:J['foot_'+k],A:len(sub(J['calf_'+k],J['thigh_'+k])),B:len(sub(J['foot_'+k],J['calf_'+k]))}));
    this.back=['pelvis','spine_01','spine_02','spine_03'].map(n=>[b(n),J[n]]);this.upper=names.map((n,i)=>[n,i]).filter(([n])=>/^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(n)).map(q=>q[1]);this.board=names.map((n,i)=>[n,i]).filter(([n])=>/^(deck|wheel|foot|ball)/.test(n)).map(q=>q[1]);this.sideOf=names.map(n=>n.endsWith('_r')?1:0);this.neck=b('neck_01');this.head=b('head');this.root=b('Root');this.deck=b('deck')}
  mix(list,bq,bt){this.skel.mix(list,bq,bt,this.acc)}
  // one bone of the mixed clips, with the lean of the ride
  leaned(lean,b,r){const A=this.acc,o=b*7;let w=A[o],x=A[o+1],y=A[o+2],z=A[o+3];const l=1/sqrt(w*w+x*x+y*y+z*z);w*=l;x*=l;y*=l;z*=l;let t0=A[o+4],t2=A[o+6];const an=lean*this.leanOf[b];
    if(an){const c=cos(an/2),s=sin(an/2),W=c*w-s*y,X=c*x+s*z,Y=c*y+s*w,Z=c*z-s*x,ca=cos(an),sa=sin(an),h=t2-PV,n0=t0*ca+h*sa;t2=-t0*sa+h*ca+PV;t0=n0;w=W;x=X;y=Y;z=Z}
    r[0]=w;r[1]=x;r[2]=y;r[3]=z;r[4]=t0;r[5]=A[o+5];r[6]=t2;return r}
  // all bones of the rider as he is in this view: v.lean, v.life, v.r (where he is on the road) and v.fall. path: the road under his hand
  pose(v,path){const Q=this.Q;for(let b=0;b<this.n;b++)this.leaned(v.lean,b,Q[b]);
    for(const a of this.arms){const z=v.r&&!v.fall?xf(this.leaned(0,a.hand,a.flat),a.puck)[2]:1;a.near=1-sst(.02,.14,z);a.touch=v.r&&!v.fall&&v.life?.side===-a.side?v.life.touch:0;a.down=max(a.near,a.touch);if(a.down>0){a.at=xf(Q[a.hand],a.puck);a.wrist=xf(Q[a.hand],a.W);if(a.touch>0)for(let i=0;i<2;i++){a.at[i]+=v.life.hand[i];a.wrist[i]+=v.life.hand[i]}const road=a.at[2]-aloft(v.r,path,a.at);a.wrist[2]+=road;a.foot=.05+road}}
    if(v.life)this.live(Q,v.life);
    // a hand that the lean brings down to the road anyway stops there
    for(const a of this.arms)if(a.down>0||v.r&&!v.fall&&xf(Q[a.hand],a.puck)[2]<.2)this.plant(a,v,Q,path);return Q}
  live(Q,{d,hip,body,head,deck,knee,one,low,arm,flare,rest,hang,sway}){
    if(deck){const D=Q[this.deck],c=[D[4],D[5],D[6]],R=spin(UPW,deck);for(const b of this.board)about(Q[b],R,c,c)}
    // hips and chest, and the back bent evenly between them. he can't go down any farther than his heels: the lower he sits already, the less room there is
    const at=this.back.map(([b,j])=>xf(Q[b],j)),R=[0,.35,.72,1].map(w=>turnBy(mix(hip[0],body[0],w),mix(hip[1],body[1],w),mix(hip[2],body[2],w))),room=max(.03,at[0][2]-.36),to=[add(at[0],[d[0],d[1],d[2]<0?d[2]/sqrt(1+(d[2]/room)**2):d[2]])],blades=R[3];
    // hips and chest turned against each other about the length of the chest: that takes away from the turn alone, the back stays as bent as it is
    const ax=i=>a=>rotv(R[i],rotv(Q[this.back[i][0]],a)),px=ax(0)([1,0,0]),turn=atan2(-dot(px,ax(3)([0,1,0])),dot(px,ax(3)([1,0,0]))),far=abs(turn)-TURN[0];
    if(far>0){const u=ax(3)(UPW),x=Math.sign(turn)*(far-TURN[1]*(1-exp(-far/TURN[1])));[0,.35,.72,1].forEach((w,i)=>R[i]=qm(spin(u,x*(TURN[2]-w)),R[i]))}
    for(let i=1;i<4;i++)to[i]=add(to[i-1],rotv(R[i-1],sub(at[i],at[i-1])));
    const go=(i,x)=>add(to[i],rotv(R[i],sub(x,at[i]))),leg=this.legs.map(g=>({S:xf(Q[g.th],g.S),E:xf(Q[g.th],g.E),W:xf(Q[g.ft],g.W),K:xf(Q[g.ca],g.E),F:xf(Q[g.ca],g.W)}));
    // no farther than legs and the arm on the road reach, and no deeper than knees fold
    const e=[0,0,0],hold=(p,q,lo,hi,k)=>{const v=sub(q,add(p,e)),l=len(v),o=l>hi?l-hi:l<lo?l-lo:0;if(o)for(let i=0;i<3;i++)e[i]+=v[i]/l*o*k},held=(p,q,hi)=>{const v=sub(q,p),l=len(v),x=max(0,l-hi+.03),o=x*x/(x+.03);return mul(v,.16*Math.tanh(o/.16)/l)},soft=(p,q,hi)=>{const l=len(sub(q,p)),x=l-hi+.04;return x>0?hi-.04*exp(-x/.04):hi},deep=(p,q,lo)=>{const x=lo+.05-len(sub(q,p));return x>0?lo+.05*exp(-x/.05):lo};
    const hips=leg.map(l=>go(0,l.S));
    for(const a of this.arms)if(a.down>0){const o=held(go(3,xf(Q[a.up],a.S)),[a.wrist[0],a.wrist[1],mix(a.wrist[2],min(a.wrist[2],a.foot),a.touch)],a.A+a.B-.012);for(let i=0;i<3;i++)e[i]+=o[i]*a.down}
    const long=this.legs.map((g,j)=>soft(add(hips[j],e),leg[j].W,(g.A+g.B)*.985)),short=this.legs.map((g,j)=>deep(add(hips[j],e),leg[j].W,.25));for(let i=0;i<3;i++)this.legs.forEach((g,j)=>hold(hips[j],leg[j].W,short[j],long[j],1));
    for(const p of to)for(let i=0;i<3;i++)p[i]+=e[i];
    // the knees bend to suit, in the plane they were in, and are pushed to one side with the turn
    this.legs.forEach((g,j)=>{const{S,E,W,K,F}=leg[j],S1=add(hips[j],e),v=sub(W,S1),l=len(v),n=mul(v,1/l),D=min(l,g.A+g.B-.0015),c=clamp((g.A*g.A+D*D-g.B*g.B)/(2*g.A*D),-1,1),s=sqrt(1-c*c),n0=nrm(sub(W,S)),
      // when the hips go to the side over the feet the leg tilts with them about the line of travel. the shortest turn would twist it, and the knee would swing out
      t0=atan2(n0[0],-n0[2])-atan2(n[0],-n[2]),tilt=spin([0,1,0],atan2(sin(t0),cos(t0))*one);
      let u=part(rotv(qm(spin(n,knee[j]),qm(arc(rotv(tilt,n0),n),tilt)),part(sub(E,S),n0)),n),o=cross(n,u),r=Math.hypot(u[2],o[2]),need=(low-S1[2]-n[2]*g.A*c)/(g.A*s);if(u[2]<need&&r>1e-3){const top=atan2(o[2],u[2]),a=abs(top),f=need<r?Math.acos(need/r):0;u=rotv(spin(n,Math.sign(top)*(a-min(a,f))*(1-sst(2.7,PI,a))),u)}   // a knee doesn't go through the board or into the road: it swings out just as far as it has to
      const E1=add(S1,add(mul(n,g.A*c),mul(u,g.A*s)));
      const h0=nrm(cross(n0,sub(E,S))),h1=cross(n,u);about(Q[g.th],hinged(sub(E,S),h0,sub(E1,S1),h1),S,S1);about(Q[g.ca],hinged(sub(F,K),h0,sub(W,E1),h1),K,E1)});
    const N=xf(Q[this.neck],this.J.neck_01),H=xf(Q[this.head],this.J.head),N1=go(3,N),Rn=turnBy((head[0]+body[0])/2,(head[1]+body[1])/2,(head[2]+body[2])/2),H1=add(N1,rotv(Rn,sub(H,N)));
    const lay=rest>.001?this.arms.map(a=>({W:go(1,xf(Q[a.hand],a.W)),q:qm(R[1],Q[a.hand])})):null;
    about(Q[this.root],R[0],at[0],to[0]);this.back.forEach(([b],i)=>about(Q[b],R[i],at[i],to[i]));const cs=this.arms.map(a=>{const C=xf(Q[a.cl],a.C);return[C,go(3,C)]});for(const b of this.upper){const[C,C1]=cs[this.sideOf[b]];about(Q[b],blades,C,C1)}about(Q[this.neck],Rn,N,N1);about(Q[this.head],turnBy(head[0],head[1],head[2]),H,H1);
    this.arms.forEach((a,i)=>{if(rest<1)this.swing(Q,a,arm[i],1-rest);if(lay){const h=Q[a.hand],W=xf(h,a.W),p=lay[i];this.reach(Q,a,[0,1,2].map(j=>mix(W[j],p.W[j],rest)),between(h,p.q,rest),flare[i]*rest)}if(hang>.001)this.hang(Q,a,hang,sway,sway[1+i])})}
  // an arm that is free: up, round (to the left, seen from above), bent at the elbow, and the hand after it. the shoulder blade comes along a little
  swing(Q,a,[up,round,bend,hand],w){const C=xf(Q[a.cl],a.C),S=xf(Q[a.up],a.S),E=xf(Q[a.up],a.E),W=xf(Q[a.hand],a.W),u=sub(E,S),f=sub(W,E),x=cross(u,UPW),ax=mul(x,1/max(len(x),.4*a.A)),k=len(ax),R=qm(spin(UPW,round*w),spin(mul(ax,1/(k||1)),up*w*k)),Rc=qm(spin(UPW,round*w*.18),spin(mul(ax,1/(k||1)),up*w*k*(up>0?.32:.08))),S1=add(C,rotv(Rc,sub(S,C))),E1=add(S1,rotv(R,u));
    const h=cross(u,f),l=len(h),now=atan2(l,dot(u,f)),g=clamp(now+bend*w,.16,2.3)-now,hx=rotv(R,mul(h,1/(l||1))),F=qm(spin(hx,g),R),W1=add(E1,rotv(F,f)),P=qm(spin(hx,clamp(hand*w,-.35,.35)),F);
    about(Q[a.cl],Rc,C,C);about(Q[a.up],R,S,S1);about(Q[a.ut],R,S,S1);about(Q[a.lo],F,E,E1);for(const[b]of a.lt)about(Q[b],F,E,E1);for(const b of a.fingers)about(Q[b],P,W,W1);about(Q[a.hand],P,W,W1)}
  // an arm that hangs: down beside the shin, the elbow a little bent, the palm inward, swinging a little with the lean. w: how much of that. the elbow only ever bends as an elbow does
  hang(Q,a,w,[lean,,,nod],own){const h=Q[a.hand],S=xf(Q[a.up],a.S),E=xf(Q[a.up],a.E),W=xf(h,a.W),o=-a.side,u=sub(E,S),f=sub(W,E),x=cross(u,f),l=len(x),id=[1,0,0,0],hx=mul(x,1/(l||1)),
      R1=between(id,hinged(u,hx,[o*.30-.35*lean,.10+own,-1],[1,0,0]),w),E1=add(S,rotv(R1,u)),R2=qm(spin(rotv(R1,hx),(.42+nod-atan2(l,dot(u,f)))*w),R1),fd=rotv(R2,f),q=qm(R2,h),R3=qm(between(id,hinged(rotv(q,a.along),rotv(q,a.palm),fd,[-o,.25,0]),w),R2);this.turn(Q,a,S,E,W,R1,E1,R2,add(E1,fd),R3)}
  // brings the wrist to a place and the hand to a turn r: elbow and shoulder give way. flare: how far the elbow is turned up or down
  reach(Q,a,wt,r,flare=0){const h=Q[a.hand],S=xf(Q[a.up],a.S),E=xf(Q[a.up],a.E),W=xf(h,a.W),A=a.A,B=a.B,v=sub(wt,S),d0=len(v),d=clamp(d0,abs(A-B)+.02,A+B-.0015),n=mul(v,1/d0),n0=nrm(sub(W,S)),end=add(S,mul(n,d)),e=part(rotv(qm(spin(n,flare),arc(n0,n)),part(sub(E,S),n0)),n),c=clamp((A*A+d*d-B*B)/(2*A*d),-1,1),E1=add(S,add(mul(n,A*c),mul(e,A*sqrt(1-c*c))));
    const R1=arc(nrm(sub(E,S)),nrm(sub(E1,S))),w1=rotv(R1,sub(W,E)),R2=qm(arc(nrm(w1),nrm(sub(end,E1))),R1),R3=qm(r,[h[0],-h[1],-h[2],-h[3]]);
    this.turn(Q,a,S,E,W,R1,E1,R2,end,R3)}
  turn(Q,a,S,E,W,R1,E1,R2,end,R3){about(Q[a.up],R1,S,S);about(Q[a.ut],R1,S,S);about(Q[a.lo],R2,E,E1);
    // the forearm's skin turns with the hand, more and more towards the wrist (see bl/armshape.py)
    const ax=nrm(sub(end,E1)),X=qm(R3,[R2[0],-R2[1],-R2[2],-R2[3]]),tw=2*atan2(X[1]*ax[0]+X[2]*ax[1]+X[3]*ax[2],X[0]),tn=tw-2*PI*Math.round(tw/(2*PI));for(const[b,w]of a.lt)about(Q[b],qm(spin(ax,tn*w),R2),E,E1);
    for(const b of a.fingers)about(Q[b],R3,W,end);about(Q[a.hand],R3,W,end)}
  // the slide was posed on flat ground. in the game the body also leans and moves and the road is cambered, so the hand that is near the road stays where it was posed, at the height it was posed at.
  // near: how close to the road the clip has it. touch: how much the ride wants it on the road, sooner and longer than the clip does
  plant(a,v,Q,path){const h=Q[a.hand],k=a.down,p=xf(h,a.puck);if(k>0)for(let i=0;i<3;i++)p[i]=mix(p[i],a.at[i],k);
    const z0=xf(a.flat,a.puck)[2],z=aloft(v.r,path,p),T=[p[0],p[1],p[2]-z+mix(.02+(z-.02+Math.hypot(z-.02,.03))/2,mix(z0,min(z0,.018),a.touch)+.009,k)];let r=between(h,a.flat,k);
    // on the road the palm lies flat
    const pn=rotv(r,a.palm),c=clamp(-pn[2],-1,1),tip=Math.acos(c)-.30;if(tip>0)r=qm(spin(nrm(cross(pn,DOWN)),tip*a.touch*(1-a.near)),r);
    // what the arm can't reach out there it takes closer in: the hand rather slides nearer than comes off the road
    const S=xf(Q[a.up],a.S),L=a.A+a.B-.010,go=()=>{const w=sub(T,rotv(r,sub(a.puck,a.W))),x=w[0]-S[0],y=w[1]-S[1],z=w[2]-S[2],l=Math.hypot(x,y),o=-z-NEAR+.02,d=o>0?NEAR-.02*exp(-o/.02):-z,n=sqrt(L*L-d*d);if(o>0)w[2]=S[2]-d;if(l>n){w[0]=S[0]+x*n/l;w[1]=S[1]+y*n/l}this.reach(Q,a,w,r)};go();
    // the hand lies as it was posed, but turns on the road after the forearm before the wrist has to bend sideways any farther than it can
    const f=sub(xf(h,a.W),xf(Q[a.up],a.E)),al=rotv(r,a.along),fl=Math.hypot(f[0],f[1])/len(f),up=rotv(r,a.palm)[2]>0?1:-1,b=-up*a.side*atan2(f[0]*al[1]-f[1]*al[0],f[0]*al[0]+f[1]*al[1]),over=b>.45?b-.45:b<-.30?b+.30:0;
    if(over){r=qm(spin(UPW,up*a.side*clamp(over,-.75,.75)*sst(.05,.25,fl)*k),r);go()}}
}
const between=(a,b,t)=>{const s=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0?-t:t,q=[a[0]*(1-t)+b[0]*s,a[1]*(1-t)+b[1]*s,a[2]*(1-t)+b[2]*s,a[3]*(1-t)+b[3]*s],l=1/Math.hypot(q[0],q[1],q[2],q[3]);return[q[0]*l,q[1]*l,q[2]*l,q[3]*l]};
