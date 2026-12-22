// The upper run of the coast: a canyon road that comes down from the rim through three hairpins and a gorge, and ends sixty metres before the first metre of the coast road, on the same mountain and under the same sun.
// What a run may hold is told in run-coast.js. Everything here follows from ROAD: change a radius there and cars, events, camera and walls move along. Only Nico's times have to be found again (test/nico.mjs)
import ROCKS from './run-canyon-rocks.js';
const D=Math.PI/180;
// ---------- the road, piece by piece. [length in m, grade]: straight. [radius in m, degrees round, + to the right, grade]: a bend
// the hairpins lie almost flat: whoever has braked for them must not gain speed again halfway round. the fast bends turn by 45 to 55 degrees: in a longer one riders fold up again before its end and are carried out
const ROAD=[
  [90,.20],                                     // 0  the rim, open to the sea on the right
  [85,50,.17],[60,.21],
  [45,-75,.155],[40,.20],                       // 3
  [32,160,.045],[85,.215],                      // 5  the first hairpin: folded up with a slide at its beginning, or a late one all the way
  [30,-165,.045],[110,.22],                     // 7  the second
  [34,150,.05],[55,.205],                       // 9  the third, and the gorge closes in
  [70,-50,.17],[30,.17],[80,45,.17],[130,.215],  // 11 a fast S, and the long straight
  [95,-45,.175],[45,.20],[75,50,.17],[70,.20]]; // 15 the last S, and the line
const LEAD=60,EASE=18,EASE0=16;                 // road before the first piece, and over how many metres a bend tightens and a grade changes
const COURSE=[[LEAD,0,.14]],AT=[];{let s=LEAD;for(const p of ROAD){const[a,b,c]=p,bend=p.length>2,len=Math.max(bend?EASE+2:EASE0+2,bend?Math.abs(b)*D*a:a),k=bend?Math.sign(b)/a:0,g=bend?c:b,e=bend?EASE:EASE0;COURSE.push([e,k,g],[len-e,k,g]);AT.push({from:s,to:s+len,len,bend,R:a,deg:bend?b:0});s+=len}}
const FINISH=Math.round(AT.at(-1).to);
// the run-out has the shape of the coast's first metres, which it is
COURSE.push([20,0,.12],[40,0,.12],[34,0,.12],[28,0,.17],[16,1/44,.17],[12,1/44,.165]);
const on=(i,t=.5)=>Math.round(AT[i].from+AT[i].len*t),part=x=>Math.round(START+x*(FINISH-START)),START=74;   // a place on piece i, 0 at its beginning, 1 at its end. a place at this share of the whole ride
const tight=AT.filter(p=>p.bend&&p.R<50);
const RIGHT=[1.95,1.08,2.6],LEFT=[-1.95,1.08,2.6],BEHIND=[-.70,1.08,2.95],HIGH=[1.2,1.45,2.9];
export default{name:'canyon',title:'Low Sun',dir:'assets-canyon/',own:/^(world|probes)/,ROAD:AT,
START:[START,20,-.3],ENTRY:'tuck',GUIDED:on(1,.5),OPENING:{up:1.04,back:3.0,level:.6,room:.45},
// only the first sharp bend is announced in words. after that the signs and the shake are enough
BENDS:tight.slice(0,1).map(p=>({at:Math.round(p.from-20),end:Math.round(p.to-10),v:.92*Math.sqrt(15*p.R)})),TIPS:[START+20,Math.round(AT[3].from-30)],
CARS:[
  {at:on(6,.92),dir:-1,v:13,col:[.34,.045,.028]},      // comes out of the second hairpin
  {at:on(8,.94),dir:-1,v:14,col:[.55,.50,.42]},        // and out of the third
  {at:on(14,.6),dir:1,v:12.5,col:[.030,.08,.13]},     // the long straight in the gorge: one to overtake as another comes up
  {at:on(14,.6),dir:-1,v:15,col:[.05,.10,.06]},
  {at:on(16,.9),dir:-1,v:14,col:[.42,.42,.40]}],
// where one sees 85 m and more (build/sight.mjs). never where a hairpin lets go: a rider comes out of it wide and sees 40 m. never in or right after a bend to the right: whoever is too fast there drifts into the lane that comes up
MEET:[on(3,.55),on(6,.92),on(8,.94),on(11,.45),on(14,.6),on(15,.3),on(16,.9)],PAIRS:[on(14,.6)],FLOCKS:[],
// rockfalls: build/throws.mjs looks for them at the places in FALLS (piece, share of it, side) and writes them down
FALLS:[[3,.65,-1],[9,.4,-1],[9,.65,1],[15,.15,1],[16,.65,1],[17,.15,1]],
EVENTS:{rocks:ROCKS,works:[{at:on(14,.35),len:42,u:.75},{at:on(8,.55),len:42,u:.72}],slow:[{at:on(3,.8),v:7.5},{at:on(9,.9),v:7}],queue:[{at:on(14,.45),len:42}]},
// from the outer side of the road, so that the hairpin ahead stays in the picture
FLY:[[0,RIGHT],[on(4),RIGHT],[on(5,.1),BEHIND],[on(5,.9),BEHIND],[on(6),HIGH],[on(7,.1),BEHIND],[on(9,.9),BEHIND],[on(12),RIGHT],[on(14,.2),RIGHT],[on(14,.6),BEHIND],[on(16),RIGHT]],
MIDDLE:[430,-420],PLACES:[on(1),on(3),on(5),on(6),on(7),on(8),on(9),on(11),on(14),on(15),on(18)],STOP:FINISH+37,PAR:78,EVEN:true,LEE:false,HIDDEN:'lee-canyon.js',SHADE:true,GLOOM:.12,
NICO:{FIRST:67.5,FASTEST:56.1,SLOWEST:75.5,NEAR:[56.6,62.4],TIGHT:[56.1,61],DEMO:63.7,NERVE:{fear:[.85,-.2],brake:[10.5,8,7],up:1.07},OWN:[part(.41),part(.62)],RISE:[part(.0),part(.19)],TIRE:[part(.54),part(.91)],MOST:90},
// the shaders of the coast, with what is different up here, and the lining of the tunnel (fsTun).
// steep ground is papered along the road, which draws the picture out where a face runs across it, as inside these bends: there it goes by the distance from the road
shaders(name,s){if(name!=='world')return s;const swap=(a,b)=>{if(!s.includes(a))throw new Error('canyon: not in the shaders: '+a);s=s.replace(a,()=>b)};
  // slopes across a bend are seen from close by: the ground scan laid on them is bent out of line, or its tiles show. only gently, over tens of metres: a bend steeper than the scan's own scale (1/14 a metre) draws it out into rings
  swap('let q=P/9.;let ga=dpdx(q)*F.cF.w;','let q=P/14.+vec3f(.7*(n1-.5)+.15*(n2-.5),1.6*(big-.5)-.15*(n2-.5),.7*(.5-n1))+.5*P.yzx/14.;let ga=dpdx(q)*F.cF.w;');
  // up here the land is dry earth. the coast's yellow grass begins farther off
  swap('var alb=mix(vec3f(.325,.216,.078),vec3f(.205,.144,.058),sat(n2*.7+big*.6-.15))*(.80+.40*n3);','let dry=smoothstep(900.,250.,d)*.55*(1.-smoothstep(.10,.42,o.a.y));var alb=mix(mix(vec3f(.325,.216,.078),vec3f(.300,.222,.140),dry),mix(vec3f(.205,.144,.058),vec3f(.215,.158,.100),dry),sat(n2*.7+big*.6-.15))*(.80+.40*n3);');
  // and close by it has the colour of the earth beside the road, or the two would part along a line
  swap('N=normalize(N-cd.yzw*(2.3*veg','alb=mix(alb,lum3(alb)*vec3f(1.22,1.02,.78),.85*(1.-.6*veg)*smoothstep(170.,55.,d)*f32(!stk));N=normalize(N-cd.yzw*(2.3*veg');swap('vec3f(1.12,.96,.70),nr*','vec3f(1.12,.96,.70),nr*(1.-.8*smoothstep(170.,55.,d))*');
  // the last value of a point tells what it is: 0 falls away from the road, 1 rises beside it, 2 and more a rock wall: what is over 2 is the way along its foot, which runs shorter than the road inside a bend, and its third value is the colour of its bed
  swap('let ru=vec2f(o.a.x,o.a.z);let P1=o.w;','let wall=o.a.w>1.5;let rise=sat(o.a.w);let ru=vec2f(select(o.a.x,o.a.w-2.,wall),select(o.a.z,o.w.z*1.1,wall));let P1=o.w;');
  swap('(nz-.45)*1.3)*step(0.,o.a.y)','(nz-.45)*1.3)*rise');swap('*(1.-gv)*step(0.,o.a.y)','*(1.-gv)*rise');swap('max(stp*1.25-.12,rk))*step(0.,o.a.y)','max(stp*1.25-.12,rk))*rise');swap('(n2-.5)*2.2)*step(o.a.y,0.)','(n2-.5)*2.2)*(1.-rise)');
  swap(' // right before the camera the same earth',' if(wall){let bd=mix(vec3f(.98,.76,.62),vec3f(1.62,1.50,1.32),o.a.z);alb*=mix(vec3f(1.),bd,smoothstep(.10,.45,1.-G.z));}\n // right before the camera the same earth');
  swap('uv=vec2f(ru.x,P1.z*1.1);ga=vec2f(max(max(abs(gx.x),abs(gy.x)),bl*.22),0.);','let al=abs(ax.x)+abs(ay.x)>=abs(ax.y)+abs(ay.y);uv=vec2f(select(o.a.y,ru.x,al),P1.z*1.1);ga=vec2f(max(select(max(abs(ax.y),abs(ay.y))*F.cF.w,max(abs(gx.x),abs(gy.x)),al),bl*.22),0.);');
  // rock walls are split by their beds and joints (build/rock.mjs). the round stones that the coast sets into its steep earth would repeat on them
  swap('let far_=smoothstep(.55,.10,wide);','let far_=smoothstep(.55,.10,wide)*f32(!wall);');
  // above the walls dry grass takes over from bare earth
  swap('let st=smoothstep(.36,.54,n1+.10*(n2-.5))','let high=rise*smoothstep(7.,14.,d)*f32(!wall);let st=smoothstep(.36,.54,n1+.10*(n2-.5)+.16*high)');swap('alb/=w;nn/=w;','alb/=w;nn/=w;alb=mix(alb,alb*vec3f(.92,.80,.50),high*st*.75);');
  // the tunnel: sprayed concrete with water stains down its walls, none over the vault and no joints (from the stop either would make it a ribbed pipe), nearly smooth, for the sun only grazes it, and lit as it was traced (nothing that moves comes between), a lamp in the crown at every twelfth metre of the road, a front of cut stone, and the earth over it
  return s+`
@fragment fn fsTun(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;let G=normalize(o.n);let kind=i32(o.a.w+.5);let P=o.w;near_(F.brd.x,.5);let uv=select(o.a.xy,P.xy,kind==2);let gx=dpdx(uv)*F.cF.w;let gy=dpdy(uv)*F.cF.w;let M3=frameOf(P,G,uv);var alb=vec3f(0.);var tn=vec3f(0.,0.,1.);var cav=1.;let n1=fb2(uv*vec2f(.21,.33)+5.);
 if(kind==0){let t=lum3(gd(6,uv/1.7,gx/1.7,gy/1.7));tn=gn(6,uv/1.7,gx/1.7,gy/1.7);let wet=smoothstep(.52,.74,vn2(vec2f(uv.x*.9,uv.y*.10+3.))*.6+n1*.4)*(1.-smoothstep(3.,5.5,min(uv.y,21.4-uv.y)));alb=vec3f(.225,.208,.182)*(1.+.35*(clamp(t/.13,.5,1.6)-1.))*(.72+.55*n1);alb*=1.-.45*wet;}
 else if(kind==1){let row=floor(uv.y/.46);let q=vec2f(uv.x/.92+.5*fract(row*.5)*1.+.13*h21(vec2f(row,3.)),uv.y/.46);let c=floor(q);let f=abs(fract(q)-.5);let e=max(length(gx),length(gy));let jt=max(smoothstep(.485-e*1.1,.497,f.x),smoothstep(.465-e*2.2,.49,f.y));let h=h21(c+7.);let u=uv/2.3+vec2f(h*3.,h*7.);let t=lum3(gd(4,u,gx/2.3,gy/2.3));tn=gn(4,u,gx/2.3,gy/2.3);tn=vec3f(tn.xy*1.3,tn.z);alb=mix(vec3f(.27,.225,.170),vec3f(.355,.300,.225),h)*clamp(t/.157,.45,1.7)*(.75+.5*n1);alb=mix(alb,vec3f(.115,.098,.078),jt*.75);cav=1.-.4*jt;alb*=1.-.35*smoothstep(.55,.8,vn2(vec2f(uv.x*1.3,uv.y*.16+9.)));}
 else{let t=gd(1,uv/2.4,gx/2.4,gy/2.4);tn=gn(1,uv/2.4,gx/2.4,gy/2.4);alb=mix(vec3f(lum3(t)),t,.4)*vec3f(1.12,1.04,.86)*(.75+.5*n1);}
 let N=normalize(M3*vec3f(tn.xy*select(1.1,.05,kind==0),max(tn.z,.2)));var sh=o.l.w;if(kind!=0){sh=shadowW(P,G,noiseT(o.p.xy),6,o.l.w)*shadowR(P,G,o.p.xy).x;}sh*=step(-.02,dot(G,L));var glow=vec3f(0.);if(kind==0){let q=vec2f(abs(fract(uv.x/12.+.5)-.5)*12.,abs(o.a.z));let e=vec2f(length(gx),length(gx)*.5)+.01;let m=1.-smoothstep(vec2f(.55,.11)-e*.5,vec2f(.55,.11)+e,q);glow=vec3f(2.6,1.75,.95)*m.x*m.y;}
 let am=alb*o.l.rgb*cav*(.75+.25*sat(dot(N,G)))+glow;let c=(alb/PI*sat(dot(N,L))+sunSpec(N,V,L,.8,vec3f(.035)))*E*sh+am;var fo:FO;fo.v=vel(o,1.,shr(am,c));fo.c=vec4f(fog(c,P),1.);return fo;}
`},
make({RHW,clamp,mix,sst,noise,fbm}){
const TOP=0,PARK=[FINISH+21,-(RHW+1.72)],JOINT={at:FINISH+60,x:0,y:0,z:108,h:0};
// ---------- the ground beside the road. on the way down the stack the hill is on one side and the drop on the other: which, follows from where the road heads
const H=[];{let h=0,k0=0;for(const[len,k1]of COURSE){const n=Math.round(len);for(let i=0;i<n;i++){H.push(h);h+=mix(k0,k1,sst(0,1,(i+.5)/n))}k0=k1}}
const spot=s=>{let x=0,y=0;for(let i=0;i<s;i++){x+=Math.sin(H[i]);y+=Math.cos(H[i])}return[x,y]},A=spot(on(5,0)),B=spot(on(9,1)),DOWN=Math.atan2(B[0]-A[0],B[1]-A[1]),SUN=31*D+H[Math.min(H.length-1,JOINT.at)];   // the way the stack goes down, and where the sun is, both as headings of this road
const smooth=(s,f)=>{const i=clamp(Math.round(s),0,H.length-1);let a=0,w=0;for(let j=-24;j<=24;j+=4){a+=f(H[clamp(i+j,0,H.length-1)],i+j);w++}return a/w};
const GORGE=[on(9,.55),on(10,.9)];const gorge=s=>sst(GORGE[0],GORGE[1],s);
// how much hill stands on the right (+) or left (-) side, -1 a drop, 1 a wall. in the gorge there is one on both sides, with gaps toward the sun
const side=(s,o)=>smooth(s,(h,i)=>mix(-Math.sin(DOWN-h)*o,1,gorge(i)));
const GAP=[[on(10,.6),20],[on(14,.4),48],[on(15,.75),76],[FINISH-46,70],[FINISH+60,110]],gap=(s,o)=>{const i=clamp(Math.round(s),0,H.length-1),t=Math.sin(SUN-H[i])*o;return t<=0?0:Math.max(...GAP.map(([a,w])=>Math.exp(-(((s-a)/w)**4))))*sst(.05,.3,t)};
// how much of a bank is bare rock, 0 to 1: all of it in the gorge, most of it in the stack, less up on the rim. how high it stands before the slope above it begins, and how steep
const STACK=on(4),rock=(s,o)=>sst(.06,.36,side(s,o))*mix(mix(.5,.85,sst(STACK-50,STACK,s)),1,gorge(s)),TUNNEL=[FINISH+70,FINISH+142],under=s=>sst(TUNNEL[0]-5,TUNNEL[0]-.6,s)*sst(TUNNEL[1]+5,TUNNEL[1]+.6,s),FOOT=(s,o)=>mix(1.1+1.3*rock(s,o),2.6,under(s));   // under: where a tunnel runs beneath the ground
const bank=(s,o)=>{const n=fbm(s*.021+31*o,4.7,3),k=rock(s,o);return{k,top:mix(mix(6.5,9,k),11,gorge(s)*k)*(1+.55*n),steep:mix(1.25,2.7,k)}};
// how high the rock stands above the road, gaps included. from the last bend to the tunnel no more than a low bank is left of it on the side of the sun, which shines in across the line and the place where he stops. beside the tunnel the ground is as high as its front, and no higher
const brow=(s,o)=>mix(bank(s,o).top,mix(mix(2.4,1,sst(FINISH-110,FINISH-80,s)),7.8,sst(TUNNEL[0]-13,TUNNEL[0]-1,s)),gap(s,o));
const hillAt=s=>Math.max(side(s,1),side(s,-1)),ledgeAt=s=>0;
function profile(s,u){const w=RHW+.35;if(u>=-w&&u<=w)return -.02-.05*sst(RHW-.05,w,Math.abs(u));
  const o=Math.sign(u),d=Math.abs(u)-w,m=side(s,o),n=fbm(s*.05+31*o,d*.07,5),r=fbm(s*.33+7*o,d*.4,4);
  // uphill a ditch, then a cut bank as steep as rock stands, that eases into the slope. downhill a narrow shoulder, then the slope falls away
  const ditch=-.18*Math.exp(-(((d-.7)/.42)**2)),c=Math.max(0,d-FOOT(s,o)),b=bank(s,o),top=brow(s,o),c1=top/b.steep,e=.9,over=c-c1,soft=over>e?over:over<-e?0:(over+e)**2/(4*e),cut=b.steep*(c-soft)+(.42+.1*n)*soft,fall=-(.62+.12*n)*Math.max(0,d-1.4),q=1-.94*gap(s,o),up=c>c1?mix(1,q,sst(0,4,over)):1;
  const slope=m>0?cut*mix(.2,1,sst(.05,.7,m))*up:fall*mix(.3,1,sst(.05,.7,-m));
  return -.05+ditch*sst(-.4,.2,m)-.05*d*sst(0,1.2,d)*sst(.3,-.2,m)+slope+r*.5*sst(1,4,d)+n*1.6*sst(3,14,d)}
this.shape={side,gap,bank,brow,FOOT,gorge,under,TUNNEL};   // for the builders
return{COURSE,TOP,FINISH,PARK,JOINT,hillAt,ledgeAt,profile}}};
