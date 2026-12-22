// The ride: how the board moves, which way the rider throws it, and where the camera flies. Knows nothing about the graphics card.
import {RUN,Path,RHW,FINISH,PARK,profile,clamp,mix,sst,place,crown,cross,nrm,sub,add,mul,dot} from './world.js';
import {Rocks,Cones,dice} from './rocks.js';
import {Feel,STYLES,drift} from './motion.js';
const {sin,cos,abs,sign,min,max,sqrt,atan2,round,PI}=Math;
const G=9.81;
// what belongs to one road comes out of its run file (what each of these is for is told in run-coast.js). begin() fills them, and everybody else holds on to them
export const START=[],CARS=[],MEET=[],PAIRS=[],EVENTS={},FLOCKS=[],OPENING={},FLY=[];
export const begin=r=>{for(const[t,n]of[[START,r.START],[CARS,r.CARS],[MEET,r.MEET],[PAIRS,r.PAIRS],[FLOCKS,r.FLOCKS],[FLY,r.FLY]])t.splice(0,t.length,...(n||[]));for(const k of['rocks','works','slow','queue'])EVENTS[k]=r.EVENTS?.[k]||[];Object.assign(OPENING,r.OPENING)};
begin(RUN);
export const wob=(t,seed,f)=>{let r=0;for(let k=0;k<4;k++){const a=sin(seed*12.9898+k*78.233)*43758.5453,h=a-Math.floor(a);r+=sin(6.283*(f*(.6+.8*h)*t+h*7.1))*(.5+h)}return r/4};
const ease=(x,to,rate,dt)=>to+(x-to)*Math.exp(-rate*dt);

// ---------- the rider's moves. every clip runs: tuck to 1.15 s, throw the board to 2.30, hold, let go from 3.35, back in the tuck by 4.75
const T0=1.15,HOLD0=2.34,HOLD1=3.26,OFF=3.38,HOME=4.66;
const outOf=t=>t<1.62?mix(4.75,4.12,(t-T0)/.47):t<1.98?mix(4.12,3.72,(t-1.62)/.36):mix(3.72,OFF,clamp((t-1.98)/.36,0,1));   // same pose on the way out
const backIn=t=>t<3.72?mix(HOLD0,1.98,clamp((t-OFF)/.34,0,1)):t<4.12?mix(1.98,1.62,(t-3.72)/.40):mix(1.62,T0,clamp((t-4.12)/.63,0,1));
// clip 2 is the way up on the board: out of the tuck from UP0 to UP1, upright with the arms to the wind until UP2, then the arms go wide, which is for the end of a ride
const UP0=.20,UP1=1.10,UP2=3.05,WIDE=4.02,END=5.1;
// how much of that clip has gone by after each sixteenth of the way up. half of the way lies between .2 and .4 of it: played evenly, his head would shoot up in the middle. measured on head, back, hips, arms and knees together, with both ends a little softer
const PACE=[0,.097,.142,.183,.221,.26,.302,.344,.392,.451,.526,.598,.663,.724,.783,.85,1],even=x=>{const q=clamp(x,0,1)*(PACE.length-1),i=min(PACE.length-2,Math.floor(q));return mix(PACE[i],PACE[i+1],q-i)};
export class Moves{
  constructor(){this.idle=.2;this.uv=0;this.key=0;this.t=T0;this.clip=0;this.w=0;this.state='tuck';this.old=[];this.show=0;this.sv=0;this.up=0;this.from=0;this.hold=1.4;this.sway=1}
  jump(t,fade=.13){this.old.unshift({t:this.t,clip:this.clip,w:1,fade});this.t=t} // what he was doing fades out in an eighth of a second, also when the next change comes sooner than that. straight into another slide it takes longer
  // the way up and down follows what the hands want with some weight: whoever eases off and tucks again ten times a second stays half folded and doesn't shake. on the way into a slide he comes from where he was, without getting up first
  // the wish itself takes an eighth of a second to go over: that makes the start soft, and lets him be quick after it. half way comes .16 s after the key
  rise(up,dt){const w=16;this.key+=clamp(up-this.key,-dt/.12,dt/.12);this.uv+=(w*w*(this.key-this.up)-2*w*this.uv)*dt;this.up=clamp(this.up+this.uv*dt,0,1);if(this.up===0||this.up===1)this.uv=0;return this.up}
  // slide: 0 none, 1 right (toes, right hand down), -1 left (heels, left hand down). up: 0 folded up in the tuck, 1 standing. wide: the ride is over
  step(dt,slide,want_=0,wide=false){const up=this.rise(this.state==='in'||this.state==='hold'?this.from:want_,dt);
    this.idle+=dt;this.hold+=wide&&this.hold<WIDE?dt*(this.hold<UP2?6:2.4):dt*this.sway;if(this.hold>(wide?END:UP2-.05))this.sway=-1;else if(this.hold<(wide?WIDE:UP1+.05))this.sway=1;for(const o of this.old)o.w-=dt/o.fade;this.old=this.old.filter(o=>o.w>0);
    const want=slide!==0,clip=slide<0?1:0;
    if(want){
      if(this.state==='tuck'||(this.clip!==clip&&this.w<.02)){this.from=this.up;if(this.show>.02)this.jump(T0,.30);else{this.t=T0;this.old=[]}this.clip=clip;this.state='in';this.w=0}
      else if(this.clip!==clip){if(this.state==='in'||this.state==='hold'){this.jump(this.state==='in'?outOf(this.t):OFF);this.state='out'}this.t+=dt*.9}
      else if(this.state==='out'){this.jump(backIn(this.t));this.state='in'}
    }else if(this.state==='in'){this.jump(outOf(this.t));this.state='out'}
    else if(this.state==='hold'){this.jump(OFF);this.state='out'}
    if(this.state==='in'){this.w=min(1,this.w+dt/.17);this.t+=dt*mix(1.4,1.85,sst(1.3,1.75,this.t));if(this.t>=HOLD0){this.t=HOLD0;this.state='hold'}}
    else if(this.state==='hold'){this.w=1;this.t=clamp(this.t+(mix(HOLD0,HOLD1,.56+.30*drift(this.idle*.5,60))-this.t)*min(1,dt*2.4),HOLD0,HOLD1)} // deeper into it, and then to and fro without a beat
    else if(this.state==='out'){this.t+=dt*1.45;if(this.t>HOME)this.w=max(0,this.w-dt/.34);if(this.t>5.18)this.t=5.18;if(this.w<=0)this.state='tuck'}
    // how much of the slide is seen: the same to and fro as w, but with the weight of a body: from upright he doesn't drop any faster than he can fall. he comes back up without folding up first
    const on=this.state==='in'||this.state==='hold'||this.state==='out'&&this.t<=mix(HOME-.12,3.9,up),f=on?mix(17,14,up):mix(11,9.5,up),A=mix(66,46,up);this.sv+=clamp(f*f*((on?1:0)-this.show)-1.9*f*this.sv,-A,A)*dt;this.show=clamp(this.show+this.sv*dt,0,1);if(this.show===0&&this.sv<0||this.show===1&&this.sv>0)this.sv=0}
  get depth(){return this.state==='tuck'?0:this.w*(this.t<HOLD0?sst(1.35,2.25,this.t):this.t<=OFF?1:1-sst(OFF,4.1,this.t))} // 0 rolling, 1 fully sideways
  cursors(){const a=[],q=this.idle*.92%2,i=.06+.98*(q<1?q:2-q),w=this.show,u=even(this.up),b=(1-w)*min(1,u/.10),h=b*clamp((u-.86)/.14,0,1),put=(clip,t,w)=>{if(w>1e-4)a.push({clip,t,w})};
    put(0,i,1-w-b);put(2,mix(UP0,UP1,u),b-h);put(2,this.hold,h);let l=w,c=this;for(const o of this.old){put(c.clip,c.t,l*(1-o.w*o.w*(3-2*o.w)));l*=o.w*o.w*(3-2*o.w);c=o}put(c.clip,c.t,l);return a}
}

// ---------- traffic. each car is timed so that it meets the rider at the same stretch of road every ride, however fast they come
// a slide let go of within TAP seconds was a tap. TIGHT: how hard it pulls the rider toward the hand that is down, m/s2
const TAP=.24,TIGHT=8;
// how much the wind holds him back, standing and in the tuck
const DRAG=[.0068,.0028];
// how hard the wheels hold before the rider is carried outward, m/s2: upright, and folded up, where there is no room to lean. LETGO: folded up they let go when the bend asks for more than the first number, and from the second on they hold only the third. whoever stays folded up in such a bend is carried off the road
// EDGE: how much more they hold close to the edge line, in a slide and carving upright. small enough that the way through the inside of a bend is the faster one
// RUN.MILD [from, to]: up to the first place a ride forgives staying folded up: the wheels shake but don't let go, and hold close to the edge as in a slide. from the second on all of the above holds. a run without it is never mild
const EDGE=[7.5,3.75],HOLDS=[9,6.4],LETGO=[5,9,3.2],mild=s=>RUN.MILD?1-sst(...RUN.MILD,s):0,holds=(tuck,need,s)=>mix(HOLDS[0],mix(HOLDS[1],LETGO[2],sst(LETGO[0],LETGO[1],abs(need))*(1-mild(s))),tuck),bites=(tuck,s)=>mix(EDGE[1],EDGE[0]*mild(s),tuck);
// points for a metre of slide: none up to 30 mph (13.4 m/s), then more the faster it is, fifteen at 63 mph. need: how hard the bend pulls, m/s2. on a straight a slide is only a brake and pays nothing
export const worth=(v,need=9)=>15*clamp((v-13.4)/14.8,0,1.2)*sst(3,8,abs(need));
// and what the time is worth at the line: nothing at a minute, and each second more than the one before, since the last ones are the hardest to find
export const timeWorth=t=>round(max(0,(RUN.PAR||60)-t)**2*2.5)*10;
// the time Nico sets out to ride. it belongs to the road: found once, when that road comes up, from the best time ridden so far, and kept until he is beaten there. the very first road has a time of its own, one that a careful beginner just misses
// lost: how often he has come down first on this road. after PATIENCE of them he takes it a little easier each time
// every number here that holds for one road only is in RUN.NICO, in that road's file (run-coast.js says what each one means)
export const goalFor=best=>{const{FIRST,FASTEST,SLOWEST,NEAR}=RUN.NICO;return best?clamp(best+mix(SPARE[0],SPARE[1],sst(NEAR[0],NEAR[1],best)),FASTEST,SLOWEST):FIRST},goalOf=(goal,lost=0)=>goal===undefined?undefined:max(goal,RUN.NICO.FASTEST)+min(max(0,lost-PATIENCE)*.3,3);
const SPARE=[-.2,.65],PATIENCE=8;   // SPARE: how much slower than the best time, for somebody at the first and at the second time of NEAR: who rides that fast loses to the road more often than to him
// the next link of the chain has to come within this many seconds
const CHAIN=4.5;
// the farthest the camera stays from someone who has fallen, in metres
const REACH=6;
// how far the camera turns toward the road ahead in a bend, 1 would be straight at it
const TURN=.62;
// the lowest place in the picture where the board may be: 1 is the bottom edge
const FRAME=.90;
// how strongly the camera is held by hand: 0 glides, 1 as somebody who rides along holds it, 2 rougher
// measured against a real run filmed from a board: that hand is steady, hardly tips in the bends and looks down the road, and it is the rider who wanders through the picture
export const HAND={k:1};const SIDES=.85,FOOT=.91;const GRASP=[0,1,1.65],ROUGH=[0,1,2.6];
const LANE=1.88;
// from the second ride on the cars are drawn anew from places where one sees far enough, each a little earlier or later. PAIRS: where one may be overtaken just as another comes the other way
const PAINT=[[.34,.045,.028],[.40,.40,.38],[.58,.52,.40],[.030,.13,.16],[.52,.21,.025],[.050,.10,.050],[.09,.10,.12],[.42,.30,.10],[.16,.035,.05]];
// what else a ride holds: one of these, with calm road around it. rocks: falls worth having, found by build/falls.mjs: where, which throw of the dice, after how many seconds everything lies, between which places across the road one gets past, and how fast riders usually come up to it. the best places are the outer side of a left bend: there one looks straight at the slope.
// works: cones close the right lane, with a car standing behind them and another coming the other way. slow: somebody creeps through the bend ahead of you. queue: two cars going your way, and mostly somebody coming up the other lane who gets there just as you reach the second one
export class Traffic{
  constructor(path){this.path=path;this.list=[];this.cars=CARS}
  clear(){this.list.length=0}
  // three at a time. one that has gone by makes way as soon as the next is due
  room(g){if(this.list.length<3)return true;const i=g.crash?-1:this.list.findIndex(q=>!q.parked&&q.s<g.s-14);if(i<0)return false;this.list.splice(i,1);return true}
  step(dt,g){for(let id=0;id<this.cars.length;id++){const c=this.cars[id],ahead=c.at-g.s;let q=this.list.find(x=>x.id===id);
      // one that stands behind cones is there from afar
      if(c.stand){if(!q&&ahead<240&&ahead>-20&&this.room(g))this.list.push({id,s:c.at,v:0,u:LANE+.25,dir:1,col:c.col,seen:1,stop:1});if(!q)continue}
      if(!q){if(ahead<135+max(0,g.mate?.gap||0)&&ahead>(g.time<.1?40:100)&&this.room(g)){const n=(g.mate?.gap||0)+g.s;let s=c.at-c.dir*ahead*c.v/max(g.v,14);if(c.dir>0&&n>g.s&&s<n+45&&s>n-30)s=min(c.at,n+45);   // never out of nothing beside Nico
        this.list.push({id,s,v:c.v,u:LANE*c.dir,dir:c.dir,col:c.col,seen:0})}continue}
      // speed that brings both to the meeting place together, within what a car would do
      if(ahead<(c.lock||c.keep))q.set=q.set||q.v;const want=q.set||(c.stand?0:ahead>4?clamp(g.v*(c.at-q.s)*c.dir/ahead,c.v*.62,c.v*1.25):c.v),b=q.s;if(!q.stop)q.v+=clamp(want-q.v,-6*dt,6*dt);q.s+=q.v*q.dir*dt;
      const d0=b-g.ps,d1=q.s-g.s,du=abs(q.u-g.u);if(!g.crash&&abs(d1)<2.55&&du<1.13)g.tumble(q);// a hard stop once somebody lies in the road ahead: the nose goes down, and comes back up as the car stands
      const v0=q.v,far=(g.s-q.s)*q.dir;if(g.fall&&(g.fall.by===q||far>-2&&far<60)){q.v=max(0,q.v-(g.fall.by===q?11:8)*dt);q.stop=1}q.dip=ease(q.dip||0,clamp((v0-q.v)/dt,0,10)*.0036,q.v>0?9:6,dt);
      if(!q.seen&&d0>0&&d1<=0){q.seen=1;if(!g.crash&&du<2.45){const pts=round((2.6-du)*400*clamp(g.v/27,.2,1.3)/10)*10*g.link();g.score+=pts;g.passes+=pts;g.near={t:g.time,gap:max(0,du-1.13),pts};g.close=min(g.close,g.near.gap);g.events.push(['near',q])}}
      if(q.s<g.s-45||q.s>this.path.len-6||q.s<6)this.list.splice(this.list.indexOf(q),1)}
    // whoever came to fetch the rider stands past the line. it moves for nobody and pays nothing
    if(g.s>FINISH-150&&this.list.length<3&&!this.list.some(q=>q.parked))this.list.push({id:9,s:PARK[0],u:PARK[1],v:0,dir:1,col:[.42,.40,.34],parked:1,stop:1})}
  // where each one stands in the world
  view(){return this.list.map(q=>{const p=this.path.at(q.s);return{id:q.id,s:q.s,P:place(this.path,q.s,q.u,q.parked?profile(q.s,q.u):crown(q.u)),h:p.h+(q.dir<0?PI:0)-(q.parked?.05:0),g:p.g*q.dir+(q.dip||0),col:q.col,stop:q.stop?1:0,v:q.v}})}
}
// where the camera flies while the rider is tucked, by place on the road: metres to the rider's right, height, metres behind. it glides from one to the next.
// from the right the whole tuck shows against the sun and the sea; from behind the road rushes at you, which is best with traffic
export const fly=s=>{let i=0;while(i<FLY.length-2&&FLY[i+1][0]<=s)i++;const[a,p]=FLY[i],[b,q]=FLY[i+1],t=sst(a,b,s);return p.map((x,j)=>mix(x,q[j],t))};
// ---------- the other rider, Nico: rides by the same rules as whoever plays, sees the same traffic, and never falls. he is quick on the straights: folded up as soon as a bend lets go of him. into the bends he comes too fast, throws the board late and slides round their outer half,
// which is the longer way. so the way past him is the inside of a bend, and on the straight he comes back
// how he rides is one number, z: 0 takes it easy (stands up early, slides long), 1 is all he has. each z is a time for the road, see pace(). z follows a plan made before the start that brings him down in g.goal, see LEAD, and is picked again as he goes: what traffic cost him he makes up by riding harder, for everyone to see
const AHEAD=14,WIDE_=3.9,TOP=41.5,TOPS=[26,42],NERVE={fear:[.85,-.1],brake:[8.5,5,5],up:1.15};   // TOP: the fastest rides with keys come to 92 mph, he is held to that as well. NERVE: how late he brakes, unless the road's file has its own. fear: how much faster than he is he takes himself to be, at z 0 and 1. brake: how hard he would have to brake for the next bend before he slides, goes on sliding, gets up, m/s2. up: how much too fast for carving he ends a slide
// on the first road, where nobody knows yet how fast the player is, he takes it easy when he is far in front and lets the other one come up. what he gives away so is gone for good. over the stretch OWN he stops doing that. WAIT: from how many metres on, seconds for each metre more, and how many at most
const WAIT=[64,.25,6];
// his plan for the road, drawn from his goal time alone: he rides the first part harder than an even pace would ask, is LEAD seconds in front of it from the end of RISE on, tires over the stretch TIRE and comes to the line at his goal time. so whoever ends level with him has him in sight for two thirds of the road and catches him in the last. LEAD: for a goal of the first time in TIGHT, where he has next to nothing to spare, and for one of the second time and more. AIM: how many metres ahead he looks at the plan. DEMO: his goal while nobody is at the keys
const LEAD=[.4,1.6],AIM=200;
// SMALL: how much wind he catches folded up, 1 is as much as the player: he folds up smaller, which is what makes him quick on the straights
const SMALL=.7;
// PUSH: what he gets beyond slope, wind and wheels, m/s2, at most. HOLD: how long he stays folded up or upright at least, and how long a slide lasts, seconds
const PUSH=.5,HOLD=.8,THROW=.5,CLEAR=1.5,MORE=.45;
// what becomes of him in the next bend if he doesn't slide: how far out he is carried, folded up or upright, leaning in for all he is worth. v: how fast he takes himself to be. left, right: how much of that half of the road is free, 1 is all of it
const CARRY=.06;export const carried=(r,fold,line,v,n,left=1,right=1)=>{let{u,vu,s,tuck}=r,m=0;for(let i=0;i<n&&m<4;i++){const k=r.path.at(s).k,o=sign(u),need=v*v*k,to=clamp((line-u)*1.18-vu*.43,-1,1),g=holds(tuck,need,s);tuck=ease(tuck,fold?1:0,fold?4.5:3.4,CARRY);let a=clamp(need*mix(.82,.70,tuck)+to*mix(9.4,6.2,tuck)-vu*1.5,-g,g);if(vu*o>-.4&&to*o<-.2)a-=o*bites(tuck,s)*sst(1.5,3.3,abs(u));vu+=(a-need)*CARRY;u+=vu*CARRY;v+=(fold?.4:-1)*CARRY;s+=v*CARRY;m=max(m,u<0?-u/left:u/right)}return m};
const nico=(r,z,dt)=>{const q=r.pose||(r.pose={go:2,tuck:false,t:0,slide:true,st:0});r.wide=WIDE_;r.room=.4;r.small=SMALL;const{fear:FE,brake:BR,up:UP}=RUN.NICO.NERVE||NERVE;r.brake=[99,99,...BR];const a=autopilot(r),top=mix(TOPS[0],TOPS[1],z),v=r.v;q.t+=dt;q.st+=dt;
  // about to touch a car: he throws the board away from it, which pulls him over and brakes
  const risk=r.traffic.list.find(c=>{const d=c.s-r.s-2.5,w=v-c.v*c.dir;return !c.parked&&d>-1&&w>1&&d/w<1.3&&abs(r.u+r.vu*min(d/w,.8)*.8-c.u)<1.35&&abs(a.line-c.u)>1.3});if(risk){const o=sign(a.line-risk.u);if(!q.slide){q.slide=true;q.st=0;q.tuck=false;q.t=0;q.side=o}q.go=2;return{steer:max(o*a.to,-.2)*o,slide:true,tuck:false,side:q.side,line:a.line,risk}}
  // folded up if that holds him on the road, else upright, else a slide. the less he hurries, the faster he takes himself to be, and the sooner he brakes
  const kn=[3,19,38,57].map(b=>r.path.at(r.s+b).k).reduce((a,b)=>abs(b)>abs(a)?b:a),fear=v*(1+mix(FE[0],FE[1],z)),
    care=abs(a.line-r.u)>(q.tuck?1.2:.7)&&r.traffic.list.some(c=>!c.parked&&c.s-r.s>-3&&c.s-r.s<120&&(c.dir<0?r.u<.1:r.u>-.3)),   // folded up he can't lean much: with a car ahead and far from his line he gets up at once
    comes=o=>r.traffic.list.some(c=>!c.parked&&c.dir===o&&c.s-r.s>-2&&(c.s-r.s)/max(2,v-c.v*o)<3),way=r.rocks.way(r.s,v)||r.cones.way(r.s,v)||[-4,4],left=clamp(-way[0]/3.68,.12,comes(-1)?.24:1),right=clamp((way[1]+.2)/3.68,.12,comes(1)?.24:1),ok=(f,x=1)=>carried(r,f,a.line,fear*x,21,left,right)<3.68,go=v<11?0:a.slide?2:!care&&v<(q.go===0?top+.8:top-1.2)&&ok(true,q.go===0?1.1:1.14)?0:ok(false,q.go===2?UP:1)?1:2;
  if(go!==q.go&&(go===2?q.t>(q.go===0?.7:.3):q.t>(q.go===2?THROW:HOLD)||care&&q.go===0)){q.go=go;q.t=0}
  q.slide=q.go===2;q.tuck=q.go===0;return{steer:q.slide?clamp(a.to*.7,-1,1):clamp((a.line-r.u)*1.18-r.vu*.43,-1,1),slide:q.slide,tuck:q.tuck,side:abs(kn)>.004?sign(kn):sign(a.to)||1,line:a.line}};
// how long he needs from each metre of the road to the line, for five values of z, on an empty road
const Z=[0,.25,.5,.75,1];let plans=null;const pace=path=>plans=plans||Z.map(z=>{const r=new Ride(path,true),t=[];r.traffic={list:[],step(){},clear(){}};r.reset(START[0]+AHEAD,START[1]+.5,START[2]*.5);enter(r);r.tumble=stay(r);for(let i=0;i<(RUN.NICO.MOST||75)*120&&!r.done;i++){r.step(1/120,nico(r,z,1/120));for(let k=t.length;k<=r.s;k++)t.push(r.time)}const end=r.done?.t??r.time;return t.map(x=>end-x)});
const enter=r=>{r.pose=null;r.moves.idle=1.3;if(RUN.ENTRY!=='tuck'){r.held=1;Object.assign(r.moves,{state:'in',t:1.3,w:1,show:1})}},stay=r=>()=>{r.saved=(r.saved||0)+1;r.u=clamp(r.u,-RHW+.05,RHW-.05);r.vu*=.3};
export class Mate{
  constructor(g){this.g=g;const r=this.r=new Ride(g.path,true),t=g.traffic;r.traffic={list:t.list,step(){},clear(){}};r.rocks=g.rocks;r.cones=g.cones;r.camera=()=>{};r.tumble=stay(r)}
  reset(){const g=this.g,r=this.r;r.reset(g.s+AHEAD,g.v+.5,g.u*.5);r.wx=g.wx?{step(){},get grip(){return g.wx.grip},get brake(){return g.wx.brake},pay:1}:null;r.pose=null;r.moves.idle=1.3;this.led=true;this.passed=0;this.z=null;this.given=0;this.by=this.o=0;if(g.s<START[0]+15)enter(r)}
  get gap(){return this.r.s-this.g.s}
  // how long it is from s to the line for each z. need: what he has to ride so that he gets from s to the place 'to' in t seconds, and by how much even that is too slow (+) or too fast (-)
  left(s){return pace(this.g.path).map(p=>{const i=clamp(s|0,0,p.length-2);return mix(p[i],p[i+1],clamp(s-i,0,1))})}
  need(s,t,to=1e4){const b=this.left(to),T=this.left(s).map((x,i)=>x-b[i]);let k=0;while(k<Z.length-2&&T[k+1]>t)k++;const z=clamp(mix(Z[k],Z[k+1],(T[k]-t)/max(.01,T[k]-T[k+1])),0,1);return[z,t>T[0]?T[0]-t:t<T.at(-1)?T.at(-1)-t:0]}
  step(dt){const g=this.g,r=this.r,{OWN,RISE,TIRE,TIGHT,DEMO}=RUN.NICO,d=this.gap,cars=g.traffic.list.filter(q=>!q.parked);r.traffic.list=g.traffic.list;
    // in front, on a straight, he keeps out of the line from the camera through the rider, or he would be hidden behind him: his own line is moved to that side of it on which he already is. cars, stones and cones come first
    r.aside=d>1.5&&d<40&&!g.crash&&!cars.some(q=>q.s-r.s>-4&&q.s-r.s<(q.dir<0?95:55))?(x,bend)=>{const c=g.cam,L=max(g.s-c.s,1.5),k=g.path.at((g.s+r.s)/2).k,l=g.u+((g.u-c.u)/L-k*L/2)*d-k*d*d/2,w=min(1.9,.4+.13*d)*(1-bend);if(abs(x-l)>=w)return x;const o=r.u>l?1:-1,a=l+o*w,b=l-o*w;return abs(a)<2.9?a:abs(b)<2.9?b:x}:null;
    // beside the player he picks a line of his own, on the side where he is. the inside of a bend he gives up: he falls back there and goes round behind the other one
    const soon=q=>(q.s-r.s)/max(3,r.v-q.v*q.dir),met=cars.filter(q=>q.s-r.s>-2&&soon(q)<4),onto=d<1&&met.some(q=>q.dir<0);let yields=false;const kn=[3,12,24].map(a=>g.path.at(r.s+a).k).reduce((a,b)=>abs(b)>abs(a)?b:a);if(!g.crash&&d>-(r.v>g.v+2?7:3)&&d<4){const to=r.aside,o=(r.u===g.u?1:sign(r.u-g.u)),at=clamp(g.u+g.vu*.35,-3,3);yields=d<1.5&&abs(kn)>.009&&o===sign(kn)&&abs(r.u-g.u)<2;r.aside=(x,bend)=>{x=to?to(x,bend):x;const y=at+o*1.45;if(o<0&&onto)return x;return(x-y)*o>=0?x:abs(y)<3.05?y:x}}
    // whoever is behind the player rides into the camera's view of him. so he keeps CLEAR of the line from the camera to the player, on the side where there is room, all the way from the camera to the player's shoulder. a stone, a cone or a car on that side leaves no room, then he waits behind the camera. being passed, he makes room before the player is there. he moves over calmly while he is ahead and firmly once they are close
    const c=g.cam,dv=g.v-r.v,B=max(2,g.s-c.s),lat=x=>mix(g.u+g.vu*.25,c.u,clamp(x/B,0,1)),beyond=(o,a,b)=>o<0?min(lat(a),lat(b))-CLEAR:max(lat(a),lat(b))+CLEAR,T=min(4,.9+(dv>.8&&d>-(B+1.8)?(d+B+1.8)/dv:dv<-.8&&d<1?(1-d)/-dv:4)),way=r.rocks.way(r.s,r.v)||r.cones.way(r.s,r.v)||[-4,4],lane=o=>min(met.some(q=>q.dir===o&&soon(q)<T)?.5:3.55,o<0?-way[0]-.4:way[1]-.35),fits=o=>beyond(o,0,B)*o<lane(o),wake=!g.crash&&!g.done&&d>-(B+14)&&d<max(3.5,dv*2.4);
    const inside=wake&&d<.6&&d>-(B+1.5);let hold=false,room=null;if(wake){const here=r.u<lat(clamp(-d,0,B))?-1:1;if(!this.by||inside&&here!==this.by&&abs(r.u-lat(clamp(-d,0,B)))>.3||!inside&&(d<0||!fits(this.by)&&d>max(1.8,dv*.9)))this.by=fits(here)?here:fits(-here)&&(d>1.5||!inside)?-here:here;const o=this.by;
      if(d>-.2){if(dv>-1||d<1.2)room=beyond(o,0,clamp(dv*.6,1.5,B))}else room=inside?beyond(o,-d-1,-d+1.6):beyond(o,0,B);
      if(!inside&&d<0)hold=!fits(o)||(room-r.u)*o>.3;else if(inside)hold=(room-r.u)*o>.08||d<.6&&dv>-1.5;
      const shut=cars.some(q=>q.dir===o&&q.s-r.s>-3.2&&(soon(q)<1.4||q.s-r.s<7));if(shut&&room!==null&&room*o>.55){room=null;hold=d<.6}if(room!==null){room=o<0?max(room-MORE,min(room,-2.9)):min(room+MORE,max(room,2.9));room=clamp(o*min(o*room,shut?.5:lane(o)),way[0]+.4,way[1]-.35);r.aside=x=>o<0?min(x,room):max(x,room);r.keep=null}this.o=o}else this.by=0;
    const wait=g.ride>1?0:1-sst(OWN[0],OWN[1],r.s),[from,slope,most]=WAIT,given=this.given=max(this.given,g.crash?0:wait*clamp((d-from)*slope,0,most)),goal=(g.goal||DEMO)+given,to=r.s+AIM,even=this.need(START[0]+AHEAD,goal)[0]*(Z.length-1),k=min(even|0,Z.length-2),L=this.left(to),lead=mix(LEAD[0],LEAD[1],sst(TIGHT[0],TIGHT[1],goal))*sst(RISE[0],RISE[1],to)*(1-sst(TIRE[0],TIRE[1],to)),[z,over]=r.done?[1,0]:this.need(r.s,max(goal-mix(L[k],L[k+1],even-k)-lead-g.time,.3),to);this.z=ease(this.z??z,z,1.5,dt);
    // room for the player: beside each other they each keep to their own side. a car on his side and somebody beside him: he throws the board and lets that one go first. the same where two cars meet and leave room for one rider only
    const du=r.u-g.u,near=(q,a,b)=>q.s-r.s>-3&&q.s-r.s<(q.dir>0?a:b),busy=cars.some(q=>near(q,34,60)),tight=met.some(q=>q.dir>0&&met.some(o=>o.dir<0&&abs(soon(q)-soon(o))<.9)),pinned=!g.crash&&d<(tight?2.6:1.5)&&d>(tight?-6:-5)&&(tight||(du>0?cars.some(q=>q.dir>0&&near(q,55,0)):met.some(q=>q.dir<0&&soon(q)<3)));if(room===null)r.keep=pinned&&!tight&&d>-1.8?x=>du>0?max(x,min(g.u+1.3,2.9)):x:null;
    const inp=nico(r,this.z,dt);const clash=!g.crash&&d<1&&d>-4&&abs(du)<1.7&&abs(inp.line-g.u)<.9;if(!g.crash&&!pinned&&!inp.risk&&abs(d)<(busy?2.4:7)&&abs(du)<1.5){const o=abs(du)>.1?sign(du):g.u>0?-1:1;inp.steer=clamp(inp.steer+o*(1.5-abs(du))*1.1*(1-abs(d)/7),-1,1)}
    r.push=r.done?0:clamp(over*.6,-PUSH,PUSH);
    if(r.v>TOP){inp.tuck=false;r.push=min(r.push,0)}
    // right behind somebody he can't get past yet he gets up and waits for room
    if(!g.crash&&d<0&&d>-4&&abs(du)<.8&&r.v>g.v-.5){inp.tuck=false;r.push=min(r.push,-PUSH*.8)}
    if(yields&&d>-3&&r.v>g.v-3){inp.slide=r.v>11;inp.tuck=false;r.push=min(r.push,-PUSH*.8)}
    if((pinned||clash&&busy)&&d>-5&&r.v>g.v-6){inp.slide=true;inp.tuck=false;r.push=-PUSH}
    if(hold&&r.v>g.v+clamp((-(B+2.4)-d)*(inside?3:.6),-9,6)){inp.tuck=false;inp.slide=r.v>11;r.push=min(r.push,-PUSH)}
    if(room!==null&&!inp.risk&&(room-r.u)*this.o>0&&d>-(B+1.5)){const near=d<1;r.vu+=clamp((room-r.u)*(near?40:16)-(r.vu-g.vu*.8)*(near?10:8),near?-30:-14,near?30:14)*dt}
    r.step(dt,inp);r.events.length=0;
    // shoulder to shoulder: both are pushed apart, and it is felt. he braces himself where a car comes on the side he is pushed to
    const e=r.s-g.s,f=r.u-g.u;if(!g.crash&&!g.done&&abs(e)<1.15&&abs(f)<.62){const o=f<0?-1:1,k=(.62-abs(f));g.vu-=o*k*26*dt+o*.25*dt*20*k;r.vu+=o*k*(met.some(q=>q.dir===o&&soon(q)<2.5)?30:110)*dt;g.hit=max(g.hit||0,.22)}
    if(this.led&&d<-1.2){this.led=false;if(!g.crash&&!g.done&&!this.passed){this.passed=1;const pts=300;g.score+=pts;g.passes+=pts;g.events.push(['mate','past',pts])}}else if(d>1.6)this.led=true}
  // he is worked out only where he can be seen or throws a shadow into the picture
  get seen(){const d=this.gap;return d>-6&&d<140}
  view(){const r=this.r;return{t:r.time+60,r:r.root(),cur:r.moves.cursors(),life:r.life(),lean:r.feel.bank.x,v:r.v,s:r.s,grit:sst(2.45,2.95,r.u)*r.slideW,depth:r.slideW,side:r.moves.clip?-1:1}}
}
// ---------- the ride itself
export class Ride{
  constructor(path=new Path(),alone=false){this.path=path;this.alone=alone;this.traffic=new Traffic(this.path);this.rocks=new Rocks(this.path);this.cones=new Cones(this.rocks);this.ride=1;this.salt=0;this.mate=null;if(!alone)this.mate=new Mate(this);this.reset(...START)}
  reset(s=START[0],v=START[1],u=START[2],lead=0){ // lead: how many seconds before the picture opens to stop
    Object.assign(this,{s,u,v,vu:0,lean:0,slideW:0,slip:0,tuck:1,flick:0,down:0,thrown:-9,time:0,moves:new Moves(),score:0,slideM:0,slideRun:0,runPts:0,lastRun:null,slides:0,passes:0,mine:false,done:null,crash:0,fall:null,near:null,gaze:0,feel:new Feel(this.alone?STYLES.nico:STYLES.rider),ps:s,events:[],chain:0,chainT:-9,close:9,top:0});this.traffic.clear();this.wx=this.alone?null:RUN.weather?.(this)||null;this.back=0;if(!this.alone)this.plan();
    this.cam={s:s-3.1,u:u*.8,up:s===START[0]?OPENING.up:1.04,roll:-.03,fov:64,back:3.1,sh:0,look:0,side:s===START[0]?0:fly(s)[0],lv:s===START[0]?0:1};this.held=0;this.flick=0;this.down=0;
    // a run may begin in the tuck, on a straight, instead of in the middle of a slide
    if(s===START[0]&&RUN.ENTRY==='tuck'){this.cam.lv=1;this.cam.side=fly(s)[0];this.mate?.reset();this.time=-lead;for(let i=0;i<30;i++)this.camera(1/60);this.events.length=0;return}
    if(s===START[0]){this.held=1;this.vu=-.3;Object.assign(this.moves,{state:'in',t:1.42,w:1,show:1});this.mate?.reset();
      let n=Ride.pre;if(n===undefined){Ride.pre=0;const r=new Ride(this.path,true);for(n=0;r.s<RUN.OPEN;n++)r.step(1/60,autopilot(r));Ride.pre=n}
      for(let i=Math.round(lead*60);i<n;i++)this.step(1/60,autopilot(this));this.time=-lead;this.events.length=this.score=this.slideM=this.slideRun=this.runPts=this.slides=0}else this.mate?.reset()}
  // what comes on this ride. it depends on two numbers only, so that the same ride can be ridden until Nico is beaten. ride: which one, 1 is where everybody begins. salt: another number, other rides
  plan(){const n=this.ride,r=dice(n*104729+this.salt*7919+7);r();const any=l=>l[Math.min(l.length-1,r()*l.length|0)];
    // the kinds take turns, in an order of their own for each salt. rocks were on the first ride, so they don't come first again, and the queue waits until the third
    let kind,site,cars;const kinds=Object.keys(EVENTS).filter(k=>EVENTS[k].length);if(n<=1){kind=kinds[0];site=kind&&EVENTS[kind][0];cars=CARS}else{
      const o=dice(this.salt*7919+3);o();const l=kinds.map(k=>[o(),k]).sort((a,b)=>a[0]-b[0]).map(q=>q[1]),late=k=>k==='rocks'||k==='queue';while(l.length>2&&l.some(k=>!late(k))&&late(l[0]))l.push(l.shift());
      kind=l[(n-2)%Math.max(1,l.length)];site=kind&&any(EVENTS[kind]);
      const busy=site?kind==='slow'?[site.at-110,site.at+90]:[site.at-85,site.at+(site.len||0)+85]:[0,0],free=p=>p<busy[0]||p>busy[1],pairs=PAIRS.filter(free),two=any(pairs);cars=[];
      if(kind==='queue'){const at=site.at+(r()-.5)*16,v=12.5+1.5*r(),b=at+36+6*r();cars.push({at,dir:1,v,col:any(PAINT)},{at:b,dir:1,v,keep:62,col:any(PAINT)},...(r()<.67?[{at:b+(r()-.5)*8,dir:-1,v:14.5,keep:62,col:any(PAINT)}]:[]))}
      if(kind==='works')cars.push({at:site.at+site.len*.62,dir:1,v:0,stand:1,col:[.50,.24,.02]},{at:site.at+site.len*.45,dir:-1,v:14.5,lock:95,col:any(PAINT)});
      if(kind==='slow')cars.push({at:site.at,dir:1,v:site.v,slow:1,col:any(PAINT)});
      if(CARS[0]&&CARS[0].at<START[0]+90&&r()<.6)cars.push(CARS[0]);const want=5+r()*2.99|0,l2=MEET.filter(p=>free(p)&&p!==two).map(p=>[r(),p]).sort((a,b)=>a[0]-b[0]).map(q=>q[1]);if(two)l2.unshift(two);
      for(const p of l2){if(cars.length>=want+(two?1:0))break;const at=p+(r()-.5)*(p===two?14:36);if(cars.some(c=>Math.abs(c.at-at)<46)||!free(at))continue;cars.push({at,dir:-1,v:13.5+2.5*r(),col:any(PAINT)});if(p===two)cars.push({at,dir:1,v:12+r(),col:any(PAINT)})}
      cars.sort((a,b)=>a.at-b.at)}
    const f=n<=1?FLOCKS[0]:r()<.7?any(FLOCKS):0;this.birds=f?{s:f,age:-1,list:Array.from({length:7+r()*2.9|0},()=>{const s=f+(r()-.5)*13,u=-(3.05+1.45*r()**.7),p=this.path.at(s),q=place(this.path,s,u,crown(u));return{x:[q[0],q[1],q[2]],h:p.h-.42+(r()-.5)*1.1,k:.95+.2*r(),r:r(),wait:.45*r()*r()}})}:null;   // they go up when somebody comes near, and are out over the water before anyone is where they stood
    this.now={kind,site,cars};this.parts=site?[{kind,site,past:kind==='slow'||kind==='queue'}]:[];this.traffic.cars=cars;this.rocks.clear(kind==='rocks'?[{...site}]:[]);this.cones.set(kind==='works'?site:null)}
  // on the first road, for a person: where one car is to be overtaken just as another comes the other way, only the first of them is there
  ease(){const k=this.now;if(this.ride>1||!k)return;const l=k.cars;k.cars=this.traffic.cars=l.map(c=>c.dir<0&&!c.lock&&l.some(q=>q.dir>0&&q.at===c.at)?{...c,at:-999}:c)}
  // close passes and whatever else was got past, each within CHAIN seconds of the one before, count once, twice, three times. slides don't: who brakes most would have the longest chain
  link(){this.chain=this.time-this.chainT<CHAIN?min(3,this.chain+1):1;this.chainT=this.time;return this.chain}
  // how near the wheels are to letting go, 0 to 1: folded up a moment before they do, upright only when hardly anything is left. the bend is felt six tenths of a second ahead, so that whoever sees it can still get up or throw a slide. he shakes, the camera shivers and the wheels chatter by this number: it is the only warning
  get strain(){if(this.crash||this.done||this.intro)return 0;const v=this.v*this.v,x=v*max(...[0,.3,.6].map(t=>abs(this.path.at(this.s+this.v*t).k)));return mix(.6*sst(HOLDS[0]*.85,HOLDS[0]*1.25,x),sst(LETGO[0]*.8,LETGO[1]*.85,x)*(1-.75*mild(this.s+this.v*.6)),this.tuck)*(1-this.slideW)}   // where the road forgives it he hardly shakes: a warning has to mean something
  get guided(){return this.s<(RUN.GUIDED??138)&&!this.mine}              // the first bend steers and slides by itself, keys only nudge it: nobody falls in the first two seconds. who has ridden before can take over at once (mine)
  get intro(){return RUN.ENTRY!=='tuck'&&this.time<1.5&&this.s<START[0]+60}   // the opening slide holds itself until the rider is steered
  step(dt,inp){ // inp: steer -1..1 (right +), slide bool, tuck bool, side: force which hand goes down (+1 right)
    const P=this.path,p=P.at(this.s),v=this.v,k=p.k;this.time+=dt;this.ps=this.s;const W=this.wx;W?.step(dt,this);if(this.crash){this.crash+=dt;this.sprawl(dt);this.traffic.step(dt,this);if(!this.alone){this.rocks.step(dt,this);this.cones.step(dt,this)}this.mate?.step(dt);this.camera(dt);return}
    // over the line: up on the board, slowing down, on into the sun
    if(!this.done&&this.s>FINISH){this.done={t:this.time-(this.s-FINISH)/v};this.events.push(['finish'])}
    if(this.done){inp={steer:clamp((-.4-this.u)*.5-this.vu*.5,-.6,.6)}}
    let steer=inp.steer,sl=inp.slide&&v>7;
    // a tap throws the board out for a moment and pulls the line in, holding on is the long slide that burns speed. which of the two it was is known when the key comes up
    if(sl)this.down=this.down||this.time;else if(this.down){if(this.time-this.down<TAP&&this.held)this.flick=.40-(this.time-this.down);this.down=0}
    if(this.flick>0){this.flick-=dt;sl=v>7}
    // up on the board the wind brakes and there is room to lean, folded up small it hardly does either
    this.tuck=ease(this.tuck,inp.tuck&&!sl?1:0,inp.tuck?4.5:3.4,dt);
    // which way to throw it: where the rider steers, else where the road goes
    let side=0;if(sl){if(!this.held)this.thrown=this.time;side=this.held||inp.side||(abs(steer)>.35?sign(steer):abs(P.at(this.s+9).k)>.004?sign(P.at(this.s+9).k):steer<0?-1:1);this.held=side}else this.held=0;
    // the body follows the key itself: this.tuck, which wind and steering go by, is eased already, and twice eased is late
    this.moves.step(dt,side,inp.tuck&&!sl?0:1,!!this.done);const d=this.moves.depth;this.slideW=d;const sd=this.moves.clip?-1:1;
    // turning force: carving holds a little under one g, less from a tuck, where there is no room to lean. a slide holds more and burns speed
    const need=v*v*k,grip=mix(holds(this.tuck,need,this.s),15,d)*(W?.grip??1);let a=need*mix(mix(.82,.70,this.tuck),.95,d)+steer*mix(mix(9.4,6.2,this.tuck),9.5,d)-this.vu*mix(1.5,2.2,d);a=clamp(a,-grip,grip);
    // the first moment of any slide pulls the line in
    const j=this.held?this.time-this.thrown:9;if(j<TAP+.16)a+=this.held*TIGHT*sst(0,.09,j)*(1-sst(TAP,TAP+.16,j));
    // close to the edge the tyres bite a little harder, but only for a rider who slides, or who is up on the board and steers back in. nobody else is saved
    const o=sign(this.u);if(this.vu*o>-.4)a-=o*sst(1.5,3.3,abs(this.u))*max(EDGE[0]*d,steer*o<-.2?bites(this.tuck,this.s):0);
    this.acc=a;this.vu+=(a-need)*dt;this.u+=this.vu*dt;
    const pull=G*p.g*2.9,drag=mix(DRAG[0],DRAG[1]*(this.small||1),this.tuck)*v*v,scrub=d*(1.2+.30*v)*(W?.brake??1);this.v=this.done?ease(v,15,.9,dt):max(3,v+(pull-drag-scrub-(abs(a)>5?.5:0)+(this.push||0))*dt);
    if(!this.done)this.top=max(this.top,this.v);this.s+=this.v*cos(atan2(this.vu,this.v))*dt/max(.6,1-k*this.u);
    this.lean=ease(this.lean,clamp(atan2(a,G)*(1-sst(0,.85,d)),-.52,.52),mix(7,14,d),dt);this.slip=atan2(this.vu,this.v);
    this.gaze=ease(this.gaze,clamp((P.at(this.s+24).h-p.h)*.55-this.slip,-.42,.42),3.2,dt);this.feel.step(dt,this);
    if(this.chain&&this.time-this.chainT>CHAIN)this.chain=0;
    if(d>.5){this.slideM+=this.v*dt;this.slideRun+=this.v*dt;const q=this.v*dt*worth(this.v,need)*(W?.pay??1);this.score+=q;this.runPts+=q;this.slides+=q}else if(d<.05&&this.slideRun){this.lastRun=[this.slideRun,this.runPts];this.slideRun=this.runPts=0}
    // edges: nothing holds the rider in. a warning shiver on the white line, and the first wheel in the gravel ends the ride
    const e=abs(this.u)-RHW;if(e>-.28)this.hit=max(this.hit||0,.10+.5*(e+.28));if(e>.20){this.tumble();return}
    this.traffic.step(dt,this);if(!this.alone){this.rocks.step(dt,this);for(const h of this.rocks.hits)if(!h.told){h.told=1;if(!h.roll)this.events.push(['stone',h])}
      // a pebble rattles the board and costs a little speed, anything the size of a fist stops it dead
      const q=this.crash?null:this.rocks.touch(this);if(q){q.met=1;if(q.r>.125&&!this.done){this.tumble();this.fall.rock=q;}else{this.v*=.98;this.hit=max(this.hit||0,.5);this.events.push(['knock',.3])}}
      const b=this.birds;if(b){if(b.age>=0)b.age+=dt;else if(b.s-this.s<max(30,this.v*1.95)&&b.s>this.s-20||b.s-this.s<75&&this.traffic.list.some(q=>q.v>1&&abs(q.s-b.s)<20)){b.age=0;if(abs(b.s-this.s)<60)this.events.push(['birds'])}if(b.age>6||this.s>b.s+30)this.birds=null}
      if(!this.crash){this.cones.step(dt,this);for(const w of this.parts)if(!w.past&&this.s>w.site.at+(w.site.len||9)){w.past=true;const pts=(w.kind==='works'?200:250)*this.link();this.score+=pts;this.passes+=pts;this.events.push(['clear',w.kind,pts])}}else this.cones.step(dt,this)}
    this.mate?.step(dt);this.camera(dt)}
  // off the board: into the gravel, or into a car. the body then moves by itself (fall.js) and this place on the road follows it
  tumble(by=null){const p=this.path.at(this.s),h=p.h+this.slip,o=sign(this.u)||1;this.crash=1e-3;this.hit=1;
    this.fall={by,s:this.s,u:this.u,v:[sin(h)*this.v,cos(h)*this.v,-p.g*this.v],out:[cos(p.h)*o,-sin(p.h)*o,0],car:by?[sin(p.h)*by.v*by.dir,cos(p.h)*by.v*by.dir,0]:null,root:this.root(),cur:this.moves.cursors(),life:this.life(),lean:this.feel.bank.x,low:this.slideW,P:null,V:null};
    this.events.push(['crash',by])}
  // far down the bank, or so deep inside a hairpin that the road is no longer a place to look from
  // why he went off the road, for whoever hasn't learnt it yet: 'fast' for the bend, or 'cut' it on the inside. nothing on a straight, and nothing for cars and stones, which can be seen
  get why(){if(!this.crash||this.fall?.by||this.fall?.rock)return'';let k=0;for(let a=-14;a<8;a+=2){const q=this.path.at(this.s+a).k;if(abs(q)>abs(k))k=q}return abs(k)<.006?'':this.u*k>0?'cut':this.v*this.v*abs(k)>5?'fast':''}
  get gone(){return this.u<-30||this.u*this.path.at(this.s).k>.6}
  sprawl(dt){const f=this.fall;if(f.P){for(let i=0;i<2;i++){const q=this.path.at(this.s),x=f.P[0]-q.x,y=f.P[1]-q.y;this.s+=clamp(x*sin(q.h)+y*cos(q.h),-20*dt,20*dt);this.u=x*cos(q.h)-y*sin(q.h)}this.v=Math.hypot(...f.V);f.off=abs(this.u);
      // every hard knock shakes the camera and is heard. the fall is over once the body has lain still for a moment
      const j=f.sim?.jolt||0;if(j>.25){this.hit=max(this.hit||0,.95*j);this.events.push(['knock',j])}if(f.sim)f.sim.jolt=0;f.still=this.v<.9&&(f.sim?.rest??1)>.95?(f.still||0)+dt:0}
    else{this.v=max(0,this.v-(6+(f.by?40:0))*dt);this.s+=this.v*dt}
    this.slideW=ease(this.slideW,0,3,dt);this.lean=ease(this.lean,0,3,dt)}
  camera(dt){
    // a fall is watched from the road beside it. the body slows and the camera does not at once, so it comes closer. when the body goes far down the bank the camera goes after it: never farther off than REACH,
    // high enough to see it over the ground, and zoomed so that it stays about the same size
    if(this.crash){const c=this.cam,P=this.path,B=this.fall.P||this.root().P,V=this.fall.V||[0,0,0];c.lv=ease(c.lv,.3,3,dt);c.back=ease(c.back,this.fall.by?4.8:3.0,this.fall.by?6:2.6,dt);c.side=ease(c.side,0,2.6,dt);c.roll=ease(c.roll,0,2.5,dt);c.turn=ease(c.turn||0,0,4,dt);
      if(!c.at){const a=place(P,c.s,clamp(c.u,-RHW-.3,RHW+.3),0);c.at=[a[0],a[1]];c.vel=[V[0],V[1]]}
      const q=P.at(this.s),S=sin(q.h),C=cos(q.h),lat=clamp(this.u*.62,-RHW+1,RHW-1)-this.u,o=[-S*c.back+C*lat,-C*c.back-S*lat],far=Math.hypot(...o),k=far>REACH?REACH/far:1,w=[0,0];
      for(let i=0;i<2;i++){c.vel[i]=ease(c.vel[i],V[i],8,dt);c.at[i]+=c.vel[i]*dt;c.at[i]=ease(c.at[i],B[i]+o[i]*k,2.8,dt)}
      // where that is beside the road: not inside the rock, and how high the ground is there
      const land=(x,y)=>{let s=c.s;for(let i=0;i<2;i++){const p=P.at(s);s+=clamp((x-p.x)*sin(p.h)+(y-p.y)*cos(p.h),-4,4)}const p=P.at(s),u=(x-p.x)*cos(p.h)-(y-p.y)*sin(p.h);return[s,u,p.z+(abs(u)<RHW?crown(u):profile(s,u))]};
      let[s,u,z]=land(...c.at);c.s=s;const T=this.fall.sim?.wall;if(T){const l=T[u>0?'R':'L'],m=l[clamp(round(s/2),0,l.length-1)]-.7;if(abs(u)>m&&m>0){const p=P.at(s),d=(abs(u)-m)*sign(u);c.at[0]-=cos(p.h)*d;c.at[1]+=sin(p.h)*d;u-=d;z=land(...c.at)[2]}}c.u=u;
      // it steps around trunks, poles and signs, both those it would stand against and those between it and the body, and looks up to half a second ahead, since it flies along with the body
      const A=c.at,lx=B[0]-A[0],ly=B[1]-A[1],L=Math.hypot(lx,ly)||1;
      for(const T of this.fall.sim?.things||[]){if(abs(A[0]-T[0])>16||abs(A[1]-T[1])>16||T[3]<z+c.up-.6)continue;let m=0,wx=0,wy=0;for(const t of[0,.15,.3,.45]){const x=A[0]+V[0]*t-T[0],y=A[1]+V[1]*t-T[1],a=clamp(-(x*lx+y*ly)/L,0,L-.6),px=x+lx/L*a,py=y+ly/L*a,d=Math.hypot(px,py)||1e-3,room=T[4]+mix(1.15,.3,a/L),k=(room-d)/max(.35,1-a/L)*(1-t);if(k>m){m=k;wx=px/d*k;wy=py/d*k}}w[0]+=wx;w[1]+=wy}
      // all of him stays in the picture until he lies still: from helmet to shoes, wherever he is thrown. first the aim gives way, and only what is still outside then opens the view a little
      {const N=this.fall.sim?.N,q=c.seen;let go=0,wide=1;if(N&&q){let lo=9,hi=-9,sd=0;for(const p of Object.values(N)){const d=sub(p.x,q.at),z=max(.6,dot(d,q.f)),y=dot(d,q.U)/z/q.T,e=(p.r+.05)/z/q.T;lo=min(lo,y-e);hi=max(hi,y+e);sd=max(sd,abs(dot(d,q.R))/z/q.T*.5625+e)}
        const half=(hi-lo)/2;wide=clamp(max(half/.86,sd/.92),1,1.7);go=half>.86?(hi+lo)/2:lo<-.90?lo+.90:hi>.82?hi-.82:0}
        c.aim=ease(c.aim||0,clamp(go,-1.2,1.2),abs(go)>abs(c.aim||0)?16:3,dt);c.wide=ease(c.wide||1,wide,wide>(c.wide||1)?12:1.6,dt)}
      {const q=Math.hypot(...w),k=q>1.8?1.8/q:1;c.av=[0,1].map(i=>ease(c.av?.[i]||0,w[i]*k,6,dt))}
      let up=(this.fall.by?1.25:1.02)+.25*clamp(L-2.6,0,2.4);for(const k of[.2,.35,.5,.65,.8]){const g=land(A[0]+lx*k,A[1]+ly*k)[2];up=max(up,(g+.34-(B[2]+.1)*k)/(1-k)-z)}c.up=ease(c.up,min(up,3.6),up>c.up?5:2.4,dt);c.z=ease(c.z??z,z,9,dt);
      const D=Math.hypot(A[0]+c.av[0]-B[0],A[1]+c.av[1]-B[1],c.z+c.up-B[2]);c.fov=ease(c.fov,clamp(114.6*Math.atan(1.5/D),24,54),2.4,dt);
      c.hit=ease(c.hit||0,0,5,dt);if(this.hit){c.hit=max(c.hit,this.hit);this.hit=0}return}
    const c=this.cam,d=this.slideW,k=this.path.at(this.s+4).k,[side,up,back]=fly(this.s);
    // how much of a bend is coming up in the next second and a half: the camera then moves in behind the rider and turns to where the road goes, before the rider gets there
    let b=0;for(let a=-3;a<this.v*1.5;a+=3)b=max(b,abs(this.path.at(this.s+a).k)*(a>this.v?1.5-a/this.v/2*1:1));c.bend=ease(c.bend||0,sst(1/150,1/70,b),3.2,dt);
    const o=this.intro?1:0;c.lv=ease(c.lv,o?0:1,1.6,dt);c.back=ease(c.back,mix(mix(back+OPENING.room+.022*(this.v-18)+.55*(1-this.tuck),3.55+OPENING.room*.6,d),OPENING.back,o),2.6,dt);c.s=this.s-c.back;c.side=ease(c.side,side*(1-d)*(1-.62*c.bend),2.6,dt);
    // it keeps up with the rider: aimed a little ahead of the sideways move, so that nothing trails behind
    c.u=ease(c.u,(this.u+this.vu*.13)*mix(.94,.80,o)-k*16*.35-.30*d*sign(k||1)+c.side,mix(8,3.4,o),dt);c.up=ease(c.up,mix(mix(up+.12*(1-this.tuck),.94,d),OPENING.up,o),mix(1.7,2.4,o),dt);
    c.roll=ease(c.roll,-.055*k*44-.05*this.lean,3,dt);c.fov=ease(c.fov,mix(62,72,sst(14,34,this.v))+2*d,1.5,dt);c.look=ease(c.look,clamp(k*30,-1,1),2.5,dt);this.look(dt,o);
    c.hit=max(ease(c.hit||0,0,5,dt),.36*this.strain);if(this.hit){c.hit=max(c.hit,this.hit);this.hit=0}this.hold(dt)}
  // somebody rides behind with the camera in his hand. all of it is kept in c.h, which only view() reads: Nico keeps clear of the line from c.s and c.u through the rider, so those stay what the ride makes of them
  hold(dt){const K=GRASP[HAND.k]||0,Q=ROUGH[HAND.k],c=this.cam;if(!K){c.h=null;return}
    const P=this.path,t=this.time,v=this.v,d=this.slideW,q=sst(8,27,v),on=c.lv,h=c.h=c.h||{v,gap:0,x:0,z:0,nod:0,yaw:0,tip:0,gust:0,in:0,low:0,wide:0,turn:0,road:0,step:0,off:[0,0,0]};
    // a weight on a spring, pushed: f swings a second, z how soon they die away
    const swing=(k,push,f,z)=>{const w=2*PI*f,V=k+'_';h[V]=(h[V]||0)+(push-w*w*h[k]-2*z*w*(h[V]||0))*dt;h[k]+=h[V]*dt},kick=(k,x)=>{h[k+'_']=(h[k+'_']||0)+x};
    // he gets away while he gains speed and is caught up with while he brakes, both a moment late
    const acc=(v-h.v)/dt;h.v=v;swing('gap',1.9*K*Math.tanh(acc/3.2),.27,.62);
    // the road comes through to the hand: a small knock every few metres, a harder one now and then
    const i=Math.floor(this.s/5.5);if(i!==h.step){h.step=i;const a=sin(i*91.7)*43758.5453,r=a-Math.floor(a),b=sin(i*47.3)*24634.633,e=b-Math.floor(b),j=Q*q*(r>.86?1:.42*r);kick('nod',.11*j);kick('z',-.10*j);kick('tip',.13*j*(e-.5));kick('yaw',.06*j*(e-.5))}
    // a car that rips past pushes the air before it and drags some behind: away from it, then back
    let w=0;const cs=c.s+h.in*c.back;for(const o of this.traffic.list){const a=(o.s-cs)/3,r=abs(v-o.v*o.dir);if(o.parked||abs(a)>3||r<4)continue;const e=Math.exp(-a*a)*(r/40)**2/max(.8,abs(o.u-c.u)-.6);w+=sign(c.u-o.u)*e*(a>0?1:-.35);h.gust=max(h.gust,min(1,1.5*e))}
    h.gust=ease(h.gust,0,3.2,dt);swing('x',16*K*w,1.1,.42);swing('yaw',-2.8*K*w,1.7,.30);swing('tip',5*K*w,1.5,.32);swing('nod',0,4.6,.26);swing('z',0,3.4,.32);
    // the way into a bend: he looks to where the road goes a second and a half ahead, sooner than the rider
    {const L=clamp(v*1.45,18,44),a=place(P,c.s,c.u),b=place(P,this.s+L,0),p=P.at(this.s+2).h;let u=atan2(b[0]-a[0],b[1]-a[1])-p;u-=2*PI*round(u/2/PI);let m=0;for(let a=0;a<v*2;a+=4)m=max(m,abs(P.at(this.s+a).k));h.turn=ease(h.turn,on*sst(1/170,1/75,m)*clamp(u*.62-c.turn,-.13,.13),3.4,dt)}
    h.in=ease(h.in,on*min(.36,.25*q+.05*d+.03*(K-1)),2.2,dt);h.low=ease(h.low,on*(.13*d*clamp((c.up-.55)/.4,0,1)-.08*q),2.4,dt);h.wide=ease(h.wide,on*(9*sst(11,28,v)-2*d)*mix(1,K,.5),1.3,dt);
    // low in a slide, and at speed a hand higher than it would be, so that he sees past the back in front of him: to the inner side of the next bend and to whoever rides ahead (test/eye.mjs --rides counts it)
    // where that puts the camera: along the line to the rider, hardly ever nearer than two and a half metres, farther back while he holds it high, and beside it. nearer, the board would leave the picture and the view would have to dip after it
    const near=2.5+1.4*sst(1.0,1.4,c.up-h.low),D=c.back*(1-h.in)+(h.gap+.9*K*q*wob(t,36,.13))*on,x=1-(near+.3*Math.log(1+Math.exp((D-near)/.3)))/c.back*on-(1-on)*(D/c.back),m=K*on*mix(.4,1,q),A=place(P,c.s,clamp(c.u,-RHW-.3,RHW+.3),0),B=place(P,c.s+x*c.back,clamp(mix(c.u,this.u,x)+h.x+m*(.62*wob(t,21,.15)+.10*wob(t,22,.5)),-RHW-.2,RHW+.2),0);
    h.off=sub(B,A);h.off[2]+=h.z-h.low+m*.05*wob(t,23,.33)+on*Q*.006*wob(t,24,1.7);
    // the hand itself: it drifts, it corrects, it trembles. nothing of it is faster than thirty pictures a second can show
    const g=Q*on*mix(.4,1,q)*(1+.9*d)*(1+1.8*h.gust);h.a=[h.yaw+m*.034*wob(t,25,.24)+g*(.0085*wob(t,26,.9)+.0016*wob(t,27,2.7)+.0006*wob(t,28,6.1)),h.nod+m*.010*wob(t,29,.3)+g*(.0045*wob(t,30,1.1)+.0014*wob(t,31,2.9)+.0008*wob(t,32,6.4)),h.tip+m*.016*wob(t,33,.35)+g*(.0045*wob(t,34,1.3)+.0012*wob(t,35,4.1))-(K-1)*on*1.5*(.040*P.at(this.s+4).k*44+.055*this.lean)];
    // he looks down the road, to where it is in a second and a third, about as much as at the rider: so the rider wanders through the picture, and a bend opens before it is reached
    {const b=place(P,this.s+clamp(v*1.35,18,40),0);h.far=atan2(b[0]-A[0]-h.off[0],b[1]-A[1]-h.off[1]);h.road=ease(h.road,.5*on,1.6,dt)}}
  // the turn, to the right, that brings the road two thirds of a second to a second ahead toward the middle of the picture. only in bends: on a straight the picture stays as it was
  look(dt,o){const c=this.cam,P=this.path,a=place(P,c.s,c.u),L=clamp(this.v*.9,12,28),q=place(P,this.s+L,c.u*.5),t=atan2(q[0]-a[0],q[1]-a[1])-P.at(this.s+2).h;
    c.turn=ease(c.turn||0,(1-o)*c.bend*clamp((t-2*PI*round(t/2/PI))*TURN,-.36,.36),5,dt)}
  // what his body does on top of the clip that runs (motion.js)
  life(){return this.feel.life(this)}
  // where the rider's own frame sits in the world
  // the three directions stand exactly at right angles. a fall keeps this frame while the body slides on, and half a degree off had put him 30 cm into the bank after 40 m
  root(){const p=this.path.at(this.s),P=place(this.path,this.s,this.u,crown(this.u)),h=p.h+this.slip,f=nrm([sin(h),cos(h),-p.g*cos(this.slip)]),up=nrm(cross(nrm([cos(h),-sin(h),p.g*sin(this.slip)]),f)),r=cross(f,up);return{P,r,f,up,s:this.s,u:this.u,m:this.fall?this.fall.root.m:new Float32Array([...r,0,...f,0,...up,0,...P,1])}}
  // on a steep road a camera that looks at the rider looks down the hill, the horizon leaves the picture and the road seems flat. it is turned back up by most of the slope,
  // so that the rider stands low in the picture and the road falls away under the horizon
  level(){const g=this.path.at(this.s).g,w=.27;return OPENING.level*g*(this.cam.back*(1-w)+(this.cam.back+7)*w)*this.cam.lv}
  // how far the picture has to turn to the right and down so that all of him stays in it, with room to the edge: tail and wheels of the board, the hand on the road, the helmet, the free hand (to the side of that hand, ahead, up, in metres).
  // it gives way softly and a little before it has to. T: half the picture's width at one metre. a narrower window shows as much to the sides and more above and below
  fit(r,at,R,U,F,T){const d=this.slideW,g=this.moves.clip?-1:1,m=sst(0,.3,d),w=.05,soft=o=>o>w?o:o<-w?0:(o+w)**2/(4*w);let lo=9,hi=-9,low=9;
    for(const[x,y,z]of[[-mix(.18,.61,d),mix(-.35,.05,d),0],[-mix(.10,.45,d),mix(-.47,-.11,d),.11*(1-d)],[mix(.10,.86,m),-.05,0],[mix(.20,.95,m),.42,.75],[-.45*m,.2,1]]){const q=sub(add(add(add(r.P,mul(r.r,x*g)),mul(r.f,y)),mul(r.up,z)),at),n=dot(q,F),a=dot(q,R)/n;lo=min(lo,a);hi=max(hi,a);low=min(low,dot(q,U)/n)}
    const b=Math.atan(SIDES*T);return[soft(Math.atan(hi)-b)-soft(-Math.atan(lo)-b),soft(-Math.atan(low)-Math.atan(FOOT*T*.5625))]}
  view(){const c=this.cam,t=this.time,P=this.path,fall=this.fall,h=c.h,e=h?fall?1-sst(0,.45,this.crash):1:0,sh=mix(.55,1.6,sst(12,34,this.v))*(1+.5*this.slideW)*(1-e)+3*(c.hit||0),r=this.root();   // e: how much of the hand is in it. in a crash it lets go within half a second
    const at=c.at?[c.at[0]+c.av[0],c.at[1]+c.av[1],c.z]:place(P,c.s,clamp(c.u+.05+.08*wob(t,5,.5),-RHW-.3,RHW+.3),0);at[2]+=c.up+.025*wob(t,1,1.1)+sh*(.005*wob(t,2,6.5)+.0020*wob(t,3,17));const from=at.slice();if(e)for(let i=0;i<3;i++)at[i]+=h.off[i]*e;
    const ah=place(P,this.s+7,mix(this.u,.5,.35)+c.look*.5,.55),w=mix(.28,.23,sst(0,1.6,c.side))*(fall?mix(1,.4,sst(.15,1,this.crash)):1),lift=this.level()*(fall?mix(1,.42,sst(.05,.5,this.crash)):1),l=add(mul(add(fall?.P||r.P,mul(r.up,fall?mix(.56,.12,sst(0,.6,this.crash)):.56+.20*(1-this.tuck)*(1-this.slideW))),1-w),mul(ah,w));l[2]+=lift;let f=nrm(sub(l,from));   // how far up or down it looks goes by the place on its path, not by where the hand is: the horizon holds still, and the rider sinks in the picture as he comes near
    // within half a second it looks at the body alone, which then lies a little under the middle of the picture
    if(fall?.P){const m=sst(.05,.6,this.crash),b=nrm(sub(add(fall.P,[0,0,.08]),at)),a=Math.tan(c.fov*PI/360)*.20,R=nrm(cross(b,[0,0,1]));f=nrm(add(mul(f,1-m),mul(nrm(add(b,mul(cross(R,b),a))),m)))}
    let zoom=c.fov+(e?h.wide*e:0);if(fall?.sim){const T=Math.tan(c.fov*PI/360)*.5625,R=nrm(cross(f,[0,0,1])),U=cross(R,f);c.seen={at,f,R,U,T};if(c.aim)f=nrm(add(f,mul(U,c.aim*T)));if(c.wide>1)zoom=2*Math.atan(Math.tan(zoom*PI/360)*c.wide)*180/PI}
    f=nrm(add(f,mul([.0030*wob(t,7,5.5)+.0012*wob(t,8,15),.0030*wob(t,9,5.1),.0035*wob(t,10,6.2)+.0014*wob(t,11,18)],sh)));
    const turn=(c.turn||0)+(e?(h.turn+h.a[0])*e:0);if(e)f=nrm(add(f,[0,0,h.a[1]*e]));
    let q=turn;if(e&&!fall){const b=sub(r.P,at),g=sub(l,at),to=a=>a-2*PI*round(a/2/PI),y=atan2(g[0],g[1]),z=atan2(b[0],b[1]),k=Math.atan(.62*Math.tan(zoom*PI/360));let a=to(y+q+h.road*to(h.far-y-q)-z);a/=(1+(abs(a)/k)**4)**.25;h.more=to(z+a-atan2(f[0],f[1])-q)}if(e)q+=(h.more||0)*e;   // never so far that he leaves the picture
    if(q){const x=f[0],y=f[1];f=[x*cos(q)+y*sin(q),y*cos(q)-x*sin(q),f[2]]}
    // the board never leaves the picture at the bottom: on a steep hairpin the aim gives way, and the horizon moves up instead. in the hand, fit() sees to that and to the sides as well
    if(!fall&&!e){const q=sub(sub(r.P,mul(r.f,.5)),at),R=nrm(cross(f,[0,0,1])),U=cross(R,f),a=-Math.atan2(dot(q,U),dot(q,f)),b=Math.atan(Math.tan(zoom*PI/360)*.5625)*FRAME,o=a-b,w=.05,x=o>w?o:o<-w?0:(o+w)**2/(4*w);if(x)f=nrm(sub(mul(f,cos(x)),mul(U,sin(x))))}
    const roll=c.roll+.009*wob(t,12,1.3)*(1-e)+.003*sh*wob(t,13,8)+(e?h.a[2]*e:0),R0=nrm(cross(f,[0,0,1])),U0=cross(R0,f),cr=cos(roll),sr=sin(roll);let R=add(mul(R0,cr),mul(U0,sr)),U=sub(mul(U0,cr),mul(R0,sr));
    if(e){if(!fall)h.fit=this.fit(r,at,R,U,f,Math.tan(zoom*PI/360));const[x,y]=h.fit||[0,0],turn=(a,b,q)=>[add(mul(a,cos(q)),mul(b,sin(q))),sub(mul(b,cos(q)),mul(a,sin(q)))];[f,R]=turn(f,R,x*e);[U,f]=turn(U,f,y*e)}
    const o={t,r,c:{c:at,R,U,F:f,fov:zoom},cur:fall?fall.cur:this.moves.cursors(),life:fall?fall.life:this.life(),lean:fall?fall.lean:this.feel.bank.x,fall,depth:this.slideW,side:this.moves.clip?-1:1,v:this.v,rush:e*(GRASP[HAND.k]||0)*sst(12,27,this.v),cars:this.traffic.view(),mate:this.mate?.seen?this.mate.view():null,loose:this.alone?null:[...this.rocks.view(),...this.cones.view()],knocks:this.alone?null:this.rocks.hits,birds:this.birds,wx:this.wx?.view()};return RUN.shot?RUN.shot(this,o):o}
}
// ---------- a rider that plays by itself: used before anyone takes over, and for test pictures
const dodge=(g,u)=>{let lo=-9,hi=9;for(const q of g.traffic.list){if(q.parked)continue;const d=q.s-g.s;if(d<-3||d>(q.dir<0?95:46)+(g.room?25:0))continue;if(q.dir<0)lo=.05+(g.room||0);else hi=-.36-(g.room||0)}u=lo>hi?(lo+hi)/2+.15:clamp(u,lo,hi);
  // stones or cones ahead leave one way past. with a car coming as well it goes between the two
  const w=g.rocks?.way(g.s,g.v)||g.cones?.way(g.s,g.v);if(w){g.duck=true;return clamp(u,lo>-9?-.60:w[0]+.75,w[1]-(lo>-9?.35:.75))}
  g.duck=false;return u};
// brake: from what force in a bend it slides and down to what, and how hard it lets itself have to brake for the next one, before and during a slide, and folded up, m/s2
export function autopilot(g){const P=g.path,v=g.v,W=g.wx?.grip??1,B=g.brake||[9,6.4,4.4,3,1.3];let kmax=0;for(let a=2;a<14+v*(g.wide?1.1:.55);a+=3){const k=P.at(g.s+a).k;if(abs(k)>abs(kmax))kmax=k}
  const now=P.at(g.s+3).k,L=g.wide?2.6:2.5;let kk=now;for(const a of[7,12,17]){const k=P.at(g.s+a*v/22).k;if(abs(k)>abs(kk)&&(abs(now)<.004||sign(k)===sign(now)))kk=k}   // the bend it is in, or about to be in
  const out=-sign(kmax)*min(g.wide?3:1.8,abs(kmax)*(g.wide?167:90)),apex=sign(now)*min(1.7,abs(now)*70),bend=sst(.004,.016,abs(now)),line=(g.keep||(x=>x))(dodge(g,(g.aside||(x=>x))(clamp(mix(abs(kmax)>.006?out:.9*sin(g.s*.021),apex,bend)-(g.wide||0)*sign(now)*bend,-L,L),bend))),steer=clamp((line-g.u)*(g.duck?.95:g.aside?1.1:.55)-g.vu*(g.duck?.5:g.aside?.55:.38),-1,1);
  // slide while a bend holds more than carving can take, or when there is only just room left to brake for the next one
  const on=g.slideW>.3||g.held;let sl=v>12&&v*v*abs(kk)>(on?B[1]:B[0])*W;for(let a=6;a<62&&!sl;a+=4){const k=P.at(g.s+a).k,vm=sqrt(12*W/max(1e-4,abs(k)));if(v>vm&&(v*v-vm*vm)/(2*a)>(on?B[3]:B[2])*W){sl=true;kk=k}}
  // folded up where the road runs free, up on the board before a bend and while there is much to steer
  let soon=0;for(let a=0;a<v*1.1;a+=4)soon=max(soon,abs(P.at(g.s+a).k));let free=!sl;for(let a=4;a<v*2.6&&free;a+=5){const k=P.at(g.s+a).k,vm=sqrt(13*W/max(1e-4,abs(k)));if(v>vm&&(v*v-vm*vm)/(2*a)>B[4])free=false}let tuck=free&&v*v*soon<(g.fold||5.5)*W&&abs(steer)<(g.tuck>.5?.7:.4),sure=false;
  // carried toward a car although it leans all it can: the board is thrown out
  if(!sl&&v>14&&abs(steer)>.85&&g.vu*steer<-.3&&g.traffic.list.some(q=>!q.parked&&q.s-g.s>-3&&q.s-g.s<(q.dir>0?34:60))){sl=sure=true;tuck=false;kk=steer}
  return{steer:sl?clamp(steer*.7+sign(kk)*.12,-1,1):steer,slide:sl,tuck,side:sign(kk),to:steer,line,need:v*v*soon,free,sure}}
