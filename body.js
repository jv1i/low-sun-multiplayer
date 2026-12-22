// One body: sixteen stiff parts with the weight, middle and inertia of a man's, held together at the joints, moved by muscles that sit at the joints and by nothing else.
// What throws, turns and stops him comes from outside: the speed he has, feet that are held back, ground, rocks, poles and cars, each with friction. No part of the code acts on him as a whole.
// He starts as he rides: pose and speed are those of the moment before. A crash is the first use of it (class Fall, called from main.js).
// The joints are solved in small steps on positions, turns included, as in Mueller, Macklin et al. 2020, Detailed Rigid Body Simulation with Extended Position Based Dynamics: with steps this small it cannot run away.
// Units: metres, kilograms, seconds, newtons, newton metres. angles in the tables are degrees. Every part's own axes are right, ahead and up in a man who stands with his arms hanging.
import {RHW,crown,profile,clamp,cross,nrm,sub,add,mul,dot} from './world.js';
const RAD=Math.PI/180,STEP=1/240,SUB=4,h=STEP/SUB,h2=h*h,G=9.81,len=a=>Math.hypot(a[0],a[1],a[2]),mix=(a,b,t)=>a+(b-a)*t,F64=n=>new Float64Array(n);
// ---------- turns. a part holds its middle x, its turn q (w,x,y,z), both as a matrix R (rows), its inverse inertia in the world K (xx yy zz xy xz yz), speed v and turning speed w
const qmul=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]],conj=q=>[q[0],-q[1],-q[2],-q[3]];
const qaxes=(X,Y,Z)=>{const a=X[0],b=Y[1],c=Z[2],t=a+b+c;let q;if(t>0){const s=2*Math.sqrt(t+1);q=[s/4,(Y[2]-Z[1])/s,(Z[0]-X[2])/s,(X[1]-Y[0])/s]}else if(a>b&&a>c){const s=2*Math.sqrt(1+a-b-c);q=[(Y[2]-Z[1])/s,s/4,(Y[0]+X[1])/s,(Z[0]+X[2])/s]}
  else if(b>c){const s=2*Math.sqrt(1+b-a-c);q=[(Z[0]-X[2])/s,(Y[0]+X[1])/s,s/4,(Z[1]+Y[2])/s]}else{const s=2*Math.sqrt(1+c-a-b);q=[(X[1]-Y[0])/s,(Z[0]+X[2])/s,(Z[1]+Y[2])/s,s/4]}return q};
const slerp=(a,b,t)=>{const s=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0?-1:1,q=a.map((x,i)=>x*(1-t)+s*b[i]*t),l=Math.hypot(...q);return q.map(x=>x/l)};
// a joint's turn from three angles: how far the limb has swung about the right-hand axis and about the one ahead, and how far it is turned about itself
const swung=(x,y,z)=>{const a=Math.hypot(x,y),s=a>1e-6?Math.sin(a/2)/a:.5,c=Math.cos(a/2),w=Math.cos(z/2),e=Math.sin(z/2);return[c*w,s*x*w+s*y*e,s*y*w-s*x*e,c*e]};
const setR=b=>{const[w,x,y,z]=b.q,R=b.R;R[0]=1-2*(y*y+z*z);R[1]=2*(x*y-w*z);R[2]=2*(x*z+w*y);R[3]=2*(x*y+w*z);R[4]=1-2*(x*x+z*z);R[5]=2*(y*z-w*x);R[6]=2*(x*z-w*y);R[7]=2*(y*z+w*x);R[8]=1-2*(x*x+y*y)};
const setK=b=>{const R=b.R,a=b.J[0],c=b.J[1],d=b.J[2],K=b.K;K[0]=a*R[0]*R[0]+c*R[1]*R[1]+d*R[2]*R[2];K[1]=a*R[3]*R[3]+c*R[4]*R[4]+d*R[5]*R[5];K[2]=a*R[6]*R[6]+c*R[7]*R[7]+d*R[8]*R[8];K[3]=a*R[0]*R[3]+c*R[1]*R[4]+d*R[2]*R[5];K[4]=a*R[0]*R[6]+c*R[1]*R[7]+d*R[2]*R[8];K[5]=a*R[3]*R[6]+c*R[4]*R[7]+d*R[5]*R[8]};
const turn=(b,x,y,z)=>{const q=b.q,w=q[0],i=q[1],j=q[2],k=q[3];x*=.5;y*=.5;z*=.5;const a=w-x*i-y*j-z*k,c=i+x*w+y*k-z*j,d=j+y*w+z*i-x*k,e=k+z*w+x*j-y*i,l=1/Math.sqrt(a*a+c*c+d*d+e*e);q[0]=a*l;q[1]=c*l;q[2]=d*l;q[3]=e*l;setR(b)};
// a push p (kilogram metres in one small step) at r from a part's middle
const push=(b,rx,ry,rz,px,py,pz)=>{const i=b.i,K=b.K,x=b.x;x[0]+=i*px;x[1]+=i*py;x[2]+=i*pz;const a=ry*pz-rz*py,c=rz*px-rx*pz,d=rx*py-ry*px;turn(b,K[0]*a+K[3]*c+K[4]*d,K[3]*a+K[1]*c+K[5]*d,K[4]*a+K[5]*c+K[2]*d)};
// how easily a part gives way along n when it is pushed at r
const ease=(b,rx,ry,rz,x,y,z)=>{const K=b.K,a=ry*z-rz*y,c=rz*x-rx*z,d=rx*y-ry*x;return b.i+a*(K[0]*a+K[3]*c+K[4]*d)+c*(K[3]*a+K[1]*c+K[5]*d)+d*(K[4]*a+K[5]*c+K[2]*d)};
// turns part b against part a by t about the axis u, both as their inertia lets them. give: how soft (0 stiff), most: the largest pull. what one gets the other loses
const spin=(a,b,x,y,z,t,give,most)=>{const A=a.K,B=b.K,ax=A[0]*x+A[3]*y+A[4]*z,ay=A[3]*x+A[1]*y+A[5]*z,az=A[4]*x+A[5]*y+A[2]*z,bx=B[0]*x+B[3]*y+B[4]*z,by=B[3]*x+B[1]*y+B[5]*z,bz=B[4]*x+B[5]*y+B[2]*z;let l=t/(x*(ax+bx)+y*(ay+by)+z*(az+bz)+give);if(l>most)l=most;else if(l<-most)l=-most;turn(b,bx*l,by*l,bz*l);turn(a,-ax*l,-ay*l,-az*l)};
const M6=F64(6),S3=F64(3),add6=(b,x,y,z)=>{const K=b.K,i=b.i,a=K[0],c=K[1],d=K[2],e=K[3],f=K[4],g=K[5],c0=z*c-y*g,c1=z*g-y*d,a0=-z*a+x*f,a1=-z*e+x*g,a2=-z*f+x*d;M6[0]+=i+z*c0-y*c1;M6[1]+=i-z*a0+x*a2;M6[2]+=i+y*(y*a-x*e)-x*(y*e-x*c);M6[3]+=-z*(z*e-y*f)+x*c1;M6[4]+=y*(z*e-y*f)-x*c0;M6[5]+=y*a0-x*a1};
const solve3=(a,b,c)=>{const[p,q,r,d,e,f]=M6,A=q*r-f*f,B=e*f-d*r,C=d*f-q*e,D=1/(p*A+d*B+e*C);S3[0]=(A*a+B*b+C*c)*D;S3[1]=(B*a+(p*r-e*e)*b+(d*e-p*f)*c)*D;S3[2]=(C*a+(d*e-p*f)*b+(p*q-d*d)*c)*D};
// ---------- the man
// share of the body's mass, and how far the mass lies from the middle (radius of gyration, metres) about the axes right, ahead, up: de Leva 1996 (J Biomech 29:1223), table 4, men, on 75 kg and 1.75 m. the helmet, .9 kg, is counted with the head
const KG=75,MASS={pelvis:[.1117,.080,.090,.086],belly:[.1633,.083,.104,.101],chest:[.1596,.055,.086,.079],head:[.0694+.012,.077,.074,.064],upperarm:[.0271,.076,.080,.045],forearm:[.0162,.071,.074,.033],hand:[.0061,.044,.054,.035],thigh:[.1416,.139,.139,.063],shin:[.0433,.108,.110,.045],foot:[.0137,.063,.032,.066]};
// the joints, in degrees. x: swing about the right-hand axis (a leg or arm brought forward counts up, a back or neck bent forward counts down), y: sideways, away from the middle and toward it, z: turned about itself.
// limits: what a joint gives when it is pushed. Soucie et al. 2011 (Haemophilia 17:500), AAOS; the back's bend is shared by two joints
// pull: the most its muscles can do, newton metres, for x up, x down, y, z. legs: Anderson, Madigan, Nussbaum 2007 (J Biomech 40:3105), men of 18 to 25, share of weight times height: hip .161 back, .113 forward, knee .163 straight, .087 bent.
//   neck: Vasavada, Li, Delp 2001 (Spine 26:1904), men. back: medians of men in Eur J Med Res 2025, s40001-025-02742-w. arms: Holzbaur et al. 2007 (J Biomech 40:2442), upper part of their range, as he is fit. what stands in none of them (hip sideways and turned, ankle and hand sideways) is an estimate
// drag: what the joint brakes by itself, newton metres for a radian a second; an estimate
const WH=KG*G*1.75,JOINT={waist:{x:[-36,18],y:[17,17],z:[17,17],pull:[118,87,67,48],drag:3},back:{x:[-36,18],y:[17,17],z:[32,32],pull:[118,87,67,48],drag:3},neck:{x:[-50,50],y:[40,40],z:[65,65],pull:[52,30,36,15],drag:.6},
  hip:{x:[-22,125],y:[50,30],z:[42,42],pull:[.113*WH,.161*WH,120,45],drag:1.6},knee:{x:[-148,0],pull:[.163*WH,.087*WH],drag:1},ankle:{x:[-50,32],y:[22,22],z:[20,20],pull:[44,126,25,20],drag:.5},
  shoulder:{x:[-55,165],y:[150,42],z:[88,88],pull:[80,95,75,45],drag:.7},elbow:{x:[0,146],pull:[78,60],drag:.35},wrist:{x:[-24,34],y:[78,78],z:[85,85],pull:[15,15,14,9],drag:.12}};
// with a straight knee the hamstrings stop the hip sooner: at so many degrees, and so much more for each degree the knee is bent (straight leg raise 90, Soucie 2011)
const HAM=[90,.4];
// how far from its aim a muscle pulls with all it has, and in what time it brakes a swing toward it. estimates
const FULL=.55,CALM=.07;
// flesh: how hard a part is pressed back by what it meets, newton a metre, what that brakes (newton for a metre a second), and after how much of it bone meets the ground, metres. a hip gives way at about 70 kN/m (Robinovitch, Hayes, McMahon 1991); skin that sinks so far into the road would be seen, so it is stiffer here
const FLESH=1.6e5,DULL=1600,BONE=.022;
// the thickness of the drawn man: a rounded rod in each part, from where to where (right, ahead, up from the part's middle) and its radius, or one for each end, metres; the last: what alone it meets, for the top of the arm sits in the shoulder. measured on the skin of rider.bin, without the slack of the shirt
const SHAPE={pelvis:[[[-.07,0,-.04],[.07,0,-.04],.102],[[-.07,0,.045],[.07,0,.045],.102]],belly:[[[-.065,0,-.055],[.065,0,-.055],.102],[[-.065,0,.04],[.065,0,.04],.102]],chest:[[[-.06,0,-.10],[.06,0,-.10],.112],[[-.055,0,-.01],[.055,0,-.01],.102]],head:[[[0,.025,-.055],[0,-.005,0],.110],[[-.035,.07,-.115],[.035,.07,-.115],.062]],
  thigh:[[[0,.002,.05],[0,.006,-.235],.099,.073]],shin:[[[0,-.022,.15],[0,-.012,-.22],.070,.050]],foot:[[[0,-.05,-.01],[0,.10,-.01],.040]],upperarm:[[[0,0,.03],[0,0,-.115],.048,.040],[[0,0,.10],[0,0,.03],.052,.048,/head|thigh/]],forearm:[[[0,0,.10],[0,0,-.135],.038,.026]],hand:[[[0,0,.03],[0,0,-.065],.036]]};
// how flesh between two of his parts gives: newton a metre, what it brakes (newton for a metre a second), how deep it can be pressed, metres (head and shins, bone under thin skin, half of it), and how fast what lies deeper goes apart, metres a second. estimates
const OWN={k:4e4,dull:500},FAT=.010,PART=.3;
// friction: cloth, skin and leather on asphalt .6 (sliding riders and people on foot are reckoned with .5 to .7), dry earth and grass more, as it gives way and holds; paint and glass less
const RUB={road:.62,earth:1,car:.35,thing:.5};
// how far ahead of its middle a rolling part presses on what it lies on, metres: rolling friction. estimates
const ROLL={road:.012,earth:.045};
// how he turns over from his belly, pushed by the arm on one side (degrees: forward, out, turned in, elbow; then how hard, 0 to 1): first the hand comes under the shoulder (for so many seconds), then it pushes; the arm underneath; the leg that is drawn up with it and swings over, and the one that lies (forward, out, knee, how hard); the trunk (bend of each half, twist, how hard, sideways). what does not work in a second he tries another way, over the other side. the ways were found by a search over sixty bodies lying on their belly (each turns about six in ten)
// after so many seconds of turning and stretching he is tired and stays as he lies: flat on the belly is allowed, up on knees and face is not
const TRY=1,EFFORT=3;
// how often the stops of wrists and ankles are asked again in a small step
const ENDS=2;
export const WAYS=[{load:[48,59,60,116,0.62,0.39],push:[138,4,33,6,1],under:[100,-8,60,75,0.92],gather:[58,32,102,0.5],swing:[27,-8,10,0.83],lie:[44,5,33,0.51],trunk:[-30,17,1,11]},
  {load:[104,29,-13,118,1,0.13],push:[92,16,-41,0,1],under:[45,-5,19,95,1],gather:[23,8,96,0.88],swing:[5,-23,15,0.3],lie:[37,29,8,0.52],trunk:[-28,50,0.69,-2]},
  {load:[28,12,-37,103,0.83,0.17],push:[54,0,-39,23,1],under:[88,5,30,13,0.81],gather:[46,21,47,0.79],swing:[32,-24,6,0.82],lie:[20,-23,17,0.97],trunk:[-17,50,0.68,14]},
  {load:[120,19,19,102,0.66,0.2],push:[-5,0,30,0,1],under:[85,12,-0.36,52,0.98],gather:[29,46,131,0.89],swing:[38,4,108,0.93],lie:[-11,-14,59,0.24],trunk:[-21,-48,0.66,-3]}];
// what scrub takes from the speed of a part in a second, near the ground: share. estimates
const SCRUB={flat:.15,steep:2.5};
// the car's shape, metres from its middle and from the road: half its length and width, where the windscreen stands, how high bonnet and roof are (mesh 'wagon' in world.json)
const NOSE=2.36,HALF=.90,SCREEN=.75,BONNET=.90,ROOF=1.55;
const ROW=.6,EDGE=RHW+.32,COLS=[[130,1.065],[48,1.045]].map(([to,wider])=>{const o=[];let u=EDGE,d=.2;while(u<to){o.push(u);u+=d;d*=wider}return o});   // the terrain mesh, left and right of the road
export class Fall{
  // Q: every bone's turn and shift in the rider's own frame, m: that frame in the world, J: resting joints, wheels: the four wheels {c,b}, at: how it began (see Ride.tumble). at.seed: other luck for the same fall
  constructor(Q,m,J,bone,wheels,path,at,tools){Object.assign(this,{m,path,bone,at,J,...tools,t:0,over:0,age:0,hits:[],blows:[],jolt:0,rest:0,go:0,lax:0,tight:.6});this.corners=new Map();this.Q0=Q.map(q=>Float64Array.from(q));
    // luck comes from the place and the speed of the crash: the same crash falls the same way again
    let seed=(Math.floor(Math.abs(at.s*7919+at.u*104729+at.v[0]*1299709+at.v[1]*15485863)*64)+(at.seed||0)*48271)%2147483646+1;const luck=this.luck=()=>(seed=seed*16807%2147483647)/2147483647;for(let i=0;i<5;i++)luck();
    const {xf,rotv}=this,out=p=>[0,1,2].map(i=>m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]+m[12+i]),way=p=>[0,1,2].map(i=>m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]),on=(b,p)=>out(xf(Q[bone(b)],p)),along=(b,p)=>way(rotv(Q[bone(b)],p)),B=this.parts={},all=this.all=[],C=this.C=[],N=this.N={};
    // the axes of a part from the way up along it and the way right
    const axes=(z,x)=>{z=nrm(z);x=nrm(sub(x,mul(z,dot(x,z))));return[x,cross(z,x),z]};
    const part=(n,kind,x,A,mass)=>{const s=mass||MASS[kind],kg=mass?s[0]:s[0]*KG,b=B[n]={n,m:kg,i:1/kg,x:F64(3),q:Float64Array.from(qaxes(...A)),R:F64(9),K:F64(6),J:Float64Array.from([1,2,3].map(i=>1/(kg*s[i]*s[i]))),v:F64(3),w:F64(3),ox:F64(3),oq:F64(4)};b.x.set(x);setR(b);setK(b);b.x0=x.slice();b.q0=Array.from(b.q);all.push(b);return b};
    const local=(b,p)=>{const d=[p[0]-b.x[0],p[1]-b.x[1],p[2]-b.x[2]],R=b.R;return Float64Array.of(R[0]*d[0]+R[3]*d[1]+R[6]*d[2],R[1]*d[0]+R[4]*d[1]+R[7]*d[2],R[2]*d[0]+R[5]*d[1]+R[8]*d[2])};
    const joins=this.joins=[],join=(n,kind,a,b,p)=>{const L=JOINT[kind],s=n.endsWith('l')&&/ /.test(n)?-1:1,j={n,a,b,la:local(a,p),lb:local(b,p),hinge:kind==='knee'||kind==='elbow',s,pull:L.pull,drag:L.drag,f:.15,aim:[0,0,0],q:[1,0,0,0],lim:F64(6),x:F64(3),past:F64(2)};
      const y=L.y||[0,0],z=L.z||[0,0];j.own=Float64Array.of(L.x[0]*RAD,L.x[1]*RAD,(s>0?-y[0]:-y[1])*RAD,(s>0?y[1]:y[0])*RAD,-z[0]*RAD,z[1]*RAD);this.see(j);
      // where the ride holds a joint farther than its limit the fall starts from there, and the room closes within half a second
      j.wide=Float64Array.from(j.own,(l,i)=>i%2?Math.max(0,j.x[i>>1]-l+.01):Math.min(0,j.x[i>>1]-l-.01));
      // swings forward and sideways share one oval
      if(!j.hinge){const w=j.wide,o=j.own,p=j.x[0]/(j.x[0]>0?o[1]+w[1]:-o[0]-w[0]),q=j.x[1]/(j.x[1]>0?o[3]+w[3]:-o[2]-w[2]),f=Math.hypot(p,q)*1.01-1;if(f>0)for(let i=0;i<4;i++)w[i]+=f*(o[i]+w[i])}
      j.home=p.slice();j.first=Array.from(j.x);joins.push(j);return j};
    const ball=(n,b,p,r,more)=>{const c={n,b:B[b],l:local(B[b],p),r,x:p.slice(),v:[0,0,0],s:at.s,u:at.u,on:0,free:9,soil:0,m:0,imp:0,off:F64(5),tk:F64(5).fill(-9),...more};C.push(c);return c};
    // trunk and head. the model stands with its left side at +x and looks toward -y
    const up=[0,0,1],right=[-1,0,0],tr=(n,b,c,mass)=>part(n,n,on(b,c),axes(along(b,up),along(b,right)),mass),pel=tr('pelvis','pelvis',[0,-.005,.976]),bel=tr('belly','spine_02',[0,0,1.165]),che=tr('chest','spine_03',[0,-.005,1.37]),hea=tr('head','head',[0,-.035,1.675]);
    join('waist','waist',pel,bel,on('spine_01',J.spine_01));join('back','back',bel,che,on('spine_03',add(J.spine_03,[0,0,.09])));join('neck','neck',che,hea,on('neck_01',J.neck_01));
    for(const k of'lr'){const o=k==='l'?-1:1,S=on('upperarm_'+k,J['upperarm_'+k]),E=on('lowerarm_'+k,J['lowerarm_'+k]),W=on('hand_'+k,J['hand_'+k]),H=on('thigh_'+k,J['thigh_'+k]),K=on('calf_'+k,J['calf_'+k]),A=on('foot_'+k,J['foot_'+k]),lerp=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
      // the axis a knee or an elbow bends about: as the bones have it, square to the limb before and behind it
      const hinge=(U,V,g)=>{const u=nrm(sub(V[0],U)),f=nrm(sub(V[1],V[0])),c=cross(u,f),l=len(c),s=dot(c,g)<0?-1:1;return l>.12?mul(c,s/l):nrm(sub(g,mul(u,dot(g,u))))},rest=(n,m)=>nrm(cross(sub(J[m[0]],J[n]),sub(J[m[1]],J[m[0]])));
      const eh=hinge(S,[E,W],along('upperarm_'+k,rest('upperarm_'+k,['lowerarm_'+k,'hand_'+k]))),kh=hinge(H,[K,A],along('thigh_'+k,mul(rest('thigh_'+k,['calf_'+k,'foot_'+k]),-1)));
      const ua=part('upperarm '+k,'upperarm',lerp(S,E,.577),axes(sub(S,E),eh)),fa=part('forearm '+k,'forearm',lerp(E,W,.457),axes(sub(E,W),eh)),al=[-o*.4255,-.7197,-.5486],palm=[o*.7754,.0226,-.6310];   // which way the model's fingers and palms point at rest
      const ha=part('hand '+k,'hand',on('hand_'+k,add(J['hand_'+k],mul(al,.075))),axes(along('hand_'+k,mul(al,-1)),along('hand_'+k,mul(palm,-o))));
      const th=part('thigh '+k,'thigh',lerp(H,K,.41),axes(sub(H,K),kh)),sh=part('shin '+k,'shin',lerp(K,A,.446),axes(sub(K,A),kh)),fo=part('foot '+k,'foot',on('foot_'+k,add(J['foot_'+k],[0,-.05,-.035])),axes(along('foot_'+k,up),along('foot_'+k,right)));
      join('shoulder '+k,'shoulder',che,ua,S);join('elbow '+k,'elbow',ua,fa,E);join('wrist '+k,'wrist',fa,ha,W);join('hip '+k,'hip',pel,th,H);join('knee '+k,'knee',th,sh,K);join('ankle '+k,'ankle',sh,fo,A);
      N['h'+k]=ball('h'+k,'pelvis',H,.088,{big:1,m:8});N['s'+k]=ball('s'+k,'chest',S,.066,{big:1,m:7});N['e'+k]=ball('e'+k,'upperarm '+k,E,.045,{m:1.6});N['w'+k]=ball('w'+k,'forearm '+k,W,.034,{m:.8});N['t'+k]=ball('t'+k,'hand '+k,on('hand_'+k,add(J['hand_'+k],mul(al,.15))),.026,{m:.3});
      N['k'+k]=ball('k'+k,'thigh '+k,K,.060,{m:7});N['a'+k]=ball('a'+k,'shin '+k,A,.055,{m:2});N['b'+k]=ball('b'+k,'foot '+k,on('foot_'+k,[(k==='l'?1:-1)*.215,-.165,.03]),.040,{m:.6});
      ball('a'+k,'foot '+k,on('foot_'+k,add(J['foot_'+k],[0,.05,-.042])),.034);ball('k'+k,'thigh '+k,lerp(H,K,.52),.070);ball('k'+k,'shin '+k,lerp(K,A,.42),.050);ball('w'+k,'forearm '+k,lerp(E,W,.5),.038);ball('s'+k,'chest',on('spine_03',[(k==='l'?1:-1)*.075,-.005,1.33]),.118,{big:1})}
    N.n=ball('n','chest',on('neck_01',J.neck_01),.055,{big:1,m:4});N.d=ball('d','head',on('head',[0,-.035,1.70]),.140,{big:1,m:6.1,bare:1});ball('d','head',on('head',[0,-.075,1.69]),.112,{big:1});ball('d','head',on('head',[0,.010,1.71]),.112,{big:1});ball('hl','belly',on('spine_02',[0,-.005,1.15]),.108,{big:1});ball('hr','pelvis',on('pelvis',[0,.005,.975]),.112,{big:1});
    this.by=Object.fromEntries(joins.map(j=>[j.n,j]));for(const k of'lr')this.by['hip '+k].knee=this.by['knee '+k];
    // his parts stop each other: every pair of SHAPE that is not joined. where the ride has two of them closer than their flesh allows they go apart at PART metres a second
    this.lean=[];this.ends=this.joins.filter(j=>/wrist|ankle/.test(j.n));{const S=[];for(const k in SHAPE)for(const s of/pelvis|belly|chest|head/.test(k)?['']:[' l',' r'])for(const c of SHAPE[k])S.push({n:k,s,b:B[k+s],a:Float64Array.from(c[0]),e:Float64Array.from(c[1]),r:c[2],k:(c[3]||c[2])-c[2],only:c[4],R:Math.max(len(c[0]),len(c[1]))+c[2]});
      for(let i=0;i<S.length;i++)for(let j=i+1;j<S.length;j++){const p=S[i],q=S[j],same=p.s===q.s,t=p.n+' '+q.n;if(p.b===q.b||p.only&&!p.only.test(q.n)||q.only&&!q.only.test(p.n)||/^(pelvis|belly|chest|head) (pelvis|belly|chest|head)$|^pelvis thigh/.test(t)||same&&/^(thigh shin|thigh foot|shin foot|upperarm forearm|upperarm hand|forearm hand)$/.test(t))continue;this.lean.push({p,q,g:t==='chest upperarm'?.025:0,fat:/head|shin/.test(t)?FAT/2:FAT,u:-1})}}
    // the board: 4 kg, .95 m long. its wheels roll along it and hold sideways
    const w=wheels.map(q=>out(q.p)),c=mul(w.reduce(add),.25),bx=sub(add(w[1],w[3]),add(w[0],w[2])),fw=sub(add(w[0],w[1]),add(w[2],w[3])),bz=nrm(cross(bx,fw)),bd=this.board=part('board','',add(c,mul(bz,.05)),axes(bz,bx),[4,.27,.09,.28]);all.pop();this.B=w.map(x=>ball('board','board',x,.035,{board:1}));this.B.push(ball('board','board',add(c,mul(bz,.16)),.03,{board:1}));for(const e of[-1,1])ball('board','board',add(add(c,mul(bz,.07)),mul(nrm(fw),.45*e)),.03,{board:1});
    // how he moves in that moment: at the speed of the ride, turning with the road. the parts have no speed of their own against each other
    const V=this.V0v=at.v.slice(),car=at.car,k0=path.at(at.s).k||0,yaw=-k0*len(V);this.V0=len(V);for(const b of all){const r=sub(Array.from(b.x),Array.from(pel.x));b.v.set([V[0]-yaw*r[1],V[1]+yaw*r[0],V[2]]);b.w[2]=yaw}
    this.head=!!car&&dot(V,car)<0;const r=(a,b)=>a+(b-a)*luck();this.o=luck()<.5?-1:1;this.late=luck()<.5?'l':'r';this.mood={};for(const k of'lr')this.mood[k]={a:r(0,6.28),b:r(0,6.28),wa:r(5,9),wb:r(4,8),slow:r(.8,1.35),f:.6,c:0,r:0};
    this.back();this.start(r);
    // the board is flicked up from under the feet and goes end over end, back across the road
    {const nose=r(3.6,4.8),tail=r(.6,1.4),f=nrm(fw),x=nrm(bx),V1=mul(V,car?.25:.97),side=car?r(-1.6,-.9):r(-2.7,-1.7);bd.v.set(add(add(V1,[0,0,(nose+tail)/2*(car?.55:.85)]),mul(at.out,side)));bd.w.set(add(mul(x,(nose-tail)/.62*(car?.55:.85)),mul(f,this.o*r(1.5,4))))}
    this.sync()}
  // what a blow or a hold does to him in the first moments
  start(r){const V=this.V0v,at=this.at,s=this.V0,a=.28+.44*r(0,1);
    // head-on the bumper takes the legs. within a hundredth of a second he has most of the car's speed, goes up, and tips over the bonnet head first, never quite straight
    if(this.head){const X=this.parts.pelvis.R,ax=[X[0],X[3],0],V1=mul(at.car,.74),up=r(2.9,3.4),pitch=-r(3,5),yaw=r(1.2,3)*this.o,c=this.parts.belly.x;for(const b of this.all){const d=[b.x[0]-c[0],b.x[1]-c[1],b.x[2]-c[2]],w=[ax[0]*pitch,ax[1]*pitch,yaw],u=cross(w,d);for(let i=0;i<3;i++){b.v[i]=V1[i]+u[i]+(i===2?up:0);b.w[i]=w[i]}}}
    // the board stops short and the feet are held back on it, one more than the other, until they come off. the soles hold as much as they are pressed down (grip about 1): twice his weight between them, as he stands against it
    else this.hold={t:clamp(.03+.0022*s,0,.085)*(1-.3*(at.low||0)),f:{l:2*KG*G*a,r:2*KG*G*(1-a)},v:mul(V,.30)}}
  // the three angles of a joint as it stands: into j.x. for a hinge only the first
  see(j){const a=j.a.q,b=j.b.q,w=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],x=a[0]*b[1]-a[1]*b[0]-a[2]*b[3]+a[3]*b[2],y=a[0]*b[2]+a[1]*b[3]-a[2]*b[0]-a[3]*b[1],z=a[0]*b[3]-a[1]*b[2]+a[2]*b[1]-a[3]*b[0],X=j.x;j.rw=w;j.rx=x;j.ry=y;j.rz=z;
    if(j.hinge){let t=2*Math.atan2(x,w);if(t>Math.PI)t-=2*Math.PI;else if(t<-Math.PI)t+=2*Math.PI;X[0]=t;X[1]=X[2]=0;return}
    const n=Math.sqrt(w*w+z*z)||1e-9,c=w/n,s=z/n,sx=x*c-y*s,sy=y*c+x*s,l=Math.sqrt(sx*sx+sy*sy),f=2*Math.atan2(l,n)/(l||1e-9);let t=2*Math.atan2(z,w);if(t-X[2]>Math.PI)t-=2*Math.PI;else if(t-X[2]<-Math.PI)t+=2*Math.PI;let u=l<1e-9?0:sx*f,v=l<1e-9?0:sy*f;const a1=l*f;
    // an arm that goes on past straight up has not jumped to the other side
    if(a1>2.2&&u*X[0]+v*X[1]<0){const k=1-2*Math.PI/a1;u*=k;v*=k}X[0]=u;X[1]=v;X[2]=t>Math.PI*1.5?t-2*Math.PI:t<-Math.PI*1.5?t+2*Math.PI:t}
  // sets the aim of a joint in degrees (forward, out, turned in, for the side it is on) and how tight its muscles are, 0 to 1
  want(n,f,x,y=0,z=0){const j=this.by[n];j.f=f;j.aim[0]=x*RAD;j.aim[1]=-y*j.s*RAD;j.aim[2]=z*j.s*RAD}
  // height and slope of the ground under a point. its place along the road is sought with short steps: far outside a bend a full step would jump over it, back and forth, ever farther. s and u, its place along and beside the road, are kept from step to step
  // beside the road he lies on what is drawn: flat facets between the points of the terrain mesh (COLS across, a row every ROW metres, cut from the first point of a row to the second of the next, as in terrain() and gridIndex() of build/scenery.mjs). the profile itself has bumps between them that nobody sees
  ground(p){const P=this.path;let c;for(let i=0;i<2;i++){c=P.at(p.s);const x=p.x[0]-c.x,y=p.x[1]-c.y,S=Math.sin(c.h),C=Math.cos(c.h);p.s=clamp(p.s+.6*(x*S+y*C),1,P.len-3);p.u=x*C-y*S}
    const a=Math.abs(p.u),S=Math.sin(c.h),C=Math.cos(c.h),T=this.wall?.[p.u>0?'R':'L'],w=p.s/2,i=Math.min(T?T.length-2:0,Math.floor(w)),far=T?T[i]+(T[i+1]-T[i])*(w-i):99;let z,g,k;
    if(a<=EDGE){z=c.z+crown(p.u);k=(crown(p.u+.06)-crown(p.u-.06))/.12;g=c.g}
    else{const L=p.u>0?1:0,U=COLS[L],o=L?1:-1,j=Math.floor(p.s/ROW);let q=0;while(q<U.length-2&&U[q+1]<a)q++;const H=this.corners,at=(j,q)=>{const key=(j*256+q)*2+L;let v=H.get(key);if(v===undefined){const s=j*ROW;H.set(key,v=P.at(s).z+profile(s,o*U[q]))}return v},du=U[q+1]-U[q],fs=p.s/ROW-j,fu=(a-U[q])/du,A=at(j,q),D=at(j+1,q+1),low=fs<=fu,B=low?at(j,q+1):at(j+1,q),zs=low?D-B:B-A,zu=low?B-A:D-B;z=A+fs*zs+fu*zu;k=o*zu/du;g=-zs/ROW/Math.max(.2,1-p.u*(c.k||0))}
    return{e:[C,-S],far,z,n:nrm([S*g-C*k,C*g+S*k,1]),soft:a>RHW}}
  to(t){let dt=Math.min(.1,t-this.t);this.t=t;this.over+=Math.max(0,dt);while(this.over>=STEP){this.over-=STEP;this.step()}}
  // where every point of him is and how fast it moves
  sync(){for(const c of this.C){const b=c.b,R=b.R,l=c.l,x=R[0]*l[0]+R[1]*l[1]+R[2]*l[2],y=R[3]*l[0]+R[4]*l[1]+R[5]*l[2],z=R[6]*l[0]+R[7]*l[1]+R[8]*l[2],w=b.w,v=b.v;c.x[0]=b.x[0]+x;c.x[1]=b.x[1]+y;c.x[2]=b.x[2]+z;c.v[0]=v[0]+w[1]*z-w[2]*y;c.v[1]=v[1]+w[2]*x-w[0]*z;c.v[2]=v[2]+w[0]*y-w[1]*x}
    const p=this.parts.pelvis;this.P=Array.from(p.x);this.V=Array.from(p.v)}
  // a sphere of a part meets something that lies d deep in it, with the normal n. s: how far that something moved in this small step
  touch(c,kind,nx,ny,nz,d,mu,sx,sy,sz){const b=c.b,R=b.R,l=c.l,r=c.r,x=R[0]*l[0]+R[1]*l[1]+R[2]*l[2]-nx*r,y=R[3]*l[0]+R[4]*l[1]+R[5]*l[2]-ny*r,z=R[6]*l[0]+R[7]*l[1]+R[8]*l[2]-nz*r;
    // how the point that touches has moved in this step
    const q=b.q,o=b.oq,tx=2*(-q[0]*o[1]+q[1]*o[0]-q[2]*o[3]+q[3]*o[2]),ty=2*(-q[0]*o[2]+q[1]*o[3]+q[2]*o[0]-q[3]*o[1]),tz=2*(-q[0]*o[3]-q[1]*o[2]+q[2]*o[1]+q[3]*o[0]),e=q[0]*o[0]+q[1]*o[1]+q[2]*o[2]+q[3]*o[3]<0?-1:1;
    let mx=b.x[0]-b.ox[0]+e*(ty*z-tz*y)-sx,my=b.x[1]-b.ox[1]+e*(tz*x-tx*z)-sy,mz=b.x[2]-b.ox[2]+e*(tx*y-ty*x)-sz;const vn=mx*nx+my*ny+mz*nz,w=ease(b,x,y,z,nx,ny,nz),k=c.board?6e4:FLESH,g=1/(k*h2),q1=DULL/(k*h);
    // what was inside from the start comes out at one metre a second, and nothing pushes it
    if(c.tk[kind]!==this.tick-1)c.off[kind]=Math.max(0,d-Math.max(0,-vn)-.004);else if(c.off[kind]>0)c.off[kind]=Math.max(0,Math.min(d,c.off[kind])-h);c.tk[kind]=this.tick;
    // the sheet metal of a car stays dented and throws nobody back
    if(kind>2&&nz<.5&&vn>.5*h&&d>c.off[kind])c.off[kind]=d;d-=c.off[kind];if(d<=0)return 0;
    let f=(d-q1*vn)/((1+q1)*w+g);if(f<0)f=0;const left=d-f*w-BONE;if(left>0)f+=left/w;if(f<=0)return 0;push(b,x,y,z,nx*f,ny*f,nz*f);
    mx-=nx*vn;my-=ny*vn;mz-=nz*vn;const m=Math.sqrt(mx*mx+my*my+mz*mz);if(m>1e-9){mx/=m;my/=m;mz/=m;const t=Math.min(m/ease(b,x,y,z,mx,my,mz),mu*f);push(b,x,y,z,-mx*t,-my*t,-mz*t)}
    // a round part does not roll on for nothing: what it lies on gives way, cloth more on earth than on a road
    const a=Math.sqrt(tx*tx+ty*ty+tz*tz);if(a>1e-7&&!c.board){const i=tx*e/a,j=ty*e/a,k=tz*e/a,K=b.K,u=K[0]*i+K[3]*j+K[4]*k,v=K[3]*i+K[1]*j+K[5]*k,q=K[4]*i+K[5]*j+K[2]*k,l=Math.min(a/(u*i+v*j+q*k),(kind?.01:c.g.soft?ROLL.earth:ROLL.road)*f);turn(b,-u*l,-v*l,-q*l)}
    c.imp+=f/h;return f}
  // where the car is that he ran into, which way it points (f) and what is its right (e), how fast it goes
  where(){const by=this.at.by;if(by){const s=by.s-by.dir*by.v*this.over,c=this.path.at(s),S=Math.sin(c.h)*by.dir,K=Math.cos(c.h)*by.dir;this.Car={x:c.x+Math.cos(c.h)*by.u,y:c.y-Math.sin(c.h)*by.u,z:c.z,f:[S,K],e:[K,-S],v:[S*by.v,K*by.v]}}}
  // the ride knows a crash by the distance to the car, and by then he can be partly in it. the fall begins where he first touched it: back along the way he came, as the car sees it, for 4 hundredths of a second at most. what is still in its flank goes out sideways within .05 s, without any speed from it
  back(){this.where();const K=this.Car;if(!K)return;const all=[...this.all,this.board],v=[K.v[0]-this.V0v[0],K.v[1]-this.V0v[1]],deep=(tx,ty)=>{let m=0;for(const c of this.C){if(c.board)continue;const b=c.b,R=b.R,l=c.l,r=c.r,X=b.x[0]+R[0]*l[0]+R[1]*l[1]+R[2]*l[2]+tx-K.x,Y=b.x[1]+R[3]*l[0]+R[4]*l[1]+R[5]*l[2]+ty-K.y,z=b.x[2]+R[6]*l[0]+R[7]*l[1]+R[8]*l[2]-K.z,a=X*K.f[0]+Y*K.f[1],s=X*K.e[0]+Y*K.e[1];for(let i=0;i<2;i++)if(!i||z>BONNET)m=Math.max(m,Math.min((i?SCREEN:NOSE)+r-a,NOSE+r+a,HALF+r-Math.abs(s),(i?ROOF:BONNET)+r-z))}return m};
    let t=0;while(t<.04&&deep(v[0]*t,v[1]*t)>.015)t+=.002;const d=deep(v[0]*t,v[1]*t),p=this.parts.pelvis.x,s=(p[0]-K.x)*K.e[0]+(p[1]-K.y)*K.e[1],o=(s<0?-1:1)*Math.min(.3,d>.02?d:0);const z=q=>this.ground({x:[p[0]+v[0]*q,p[1]+v[1]*q,p[2]],s:this.at.s,u:this.at.u}).z,up=z(t)-z(0);for(const b of all){b.x[0]+=v[0]*t;b.x[1]+=v[1]*t;b.x[2]+=up}this.slip=o?[K.e[0]*o,K.e[1]*o]:null}
  step(){const C=this.C,N=this.N,near=this.near;this.age+=STEP;
    // trunks, poles and boulders: upright cylinders [x, y, radius, top]. only those close by are asked
    if(!near||(this.look=(this.look||0)+1)%12===0)this.near=(this.things||[]).filter(T=>Math.abs(T[0]-this.P[0])<T[2]+4&&Math.abs(T[1]-this.P[1])<T[2]+4);
    this.where();
    for(const c of C){c.was=dot(c.v,(c.g||(c.g=this.ground(c))).n);if(!c.bare||(this.look&3)===0)c.g=this.ground(c);c.imp=0;c.shut=0;c.what='';c.sp=Math.hypot(c.v[0],c.v[1],c.v[2])}
    this.scrub();this.reflex();for(const j of this.joins){const w=Math.max(0,1-this.age/.5);for(let i=0;i<6;i++)j.lim[i]=j.own[i]+j.wide[i]*w;if(!j.hinge)j.q=swung(j.aim[0],j.aim[1],j.aim[2]);if(j.knee){this.see(j.knee);j.lim[1]=Math.min(j.lim[1],(HAM[0]-HAM[1]*j.knee.x[0]/RAD)*RAD+j.wide[1]*w)}}
    for(const q of this.lean){const a=q.p.b.x,b=q.q.b.x,x=a[0]-b[0],y=a[1]-b[1],z=a[2]-b[2],r=q.p.R+q.q.R+.05;q.on=false;if(x*x+y*y+z*z<r*r)this.rest_(q,1);if(!q.on)q.u=0}
    for(let i=0;i<SUB;i++)this.small();
    this.sync();this.feel()}
  small(){this.tick=(this.tick||0)+1;const all=this.all,bd=this.board,H=this.hold,held=H&&this.age<H.t;
    // what of him lies too deep in him moves apart before the step begins, so that no speed comes of it
    let deep=0;for(const q of this.lean)if(q.on&&q.u>q.fat){this.rest_(q,2);deep=1}if(deep)for(let i=0;i<2;i++)for(const j of this.joins)this.hang(j);
    for(let k=0;k<=all.length;k++){const b=k<all.length?all[k]:bd,v=b.v,w=b.w,J=b.J,R=b.R;b.ox.set(b.x);b.oq.set(b.q);v[2]-=G*h;b.x[0]+=v[0]*h;b.x[1]+=v[1]*h;b.x[2]+=v[2]*h;
      // a part that turns about none of its own axes wobbles
      const a=R[0]*w[0]+R[3]*w[1]+R[6]*w[2],c=R[1]*w[0]+R[4]*w[1]+R[7]*w[2],d=R[2]*w[0]+R[5]*w[1]+R[8]*w[2],A=a/J[0],B=c/J[1],D=d/J[2],p=-h*J[0]*(c*D-d*B),q=-h*J[1]*(d*A-a*D),s=-h*J[2]*(a*B-c*A);w[0]+=R[0]*p+R[1]*q+R[2]*s;w[1]+=R[3]*p+R[4]*q+R[5]*s;w[2]+=R[6]*p+R[7]*q+R[8]*s;turn(b,w[0]*h,w[1]*h,w[2]*h);setK(b)}
    if(this.slip&&this.age<=.05+STEP)for(const b of all){const x=this.slip[0]*h/.05,y=this.slip[1]*h/.05;b.x[0]+=x;b.x[1]+=y;b.ox[0]+=x;b.ox[1]+=y}
    if(held)for(const k of'lr'){const b=this.parts['foot '+k],x=H.v[0]*h-(b.x[0]-b.ox[0]),y=H.v[1]*h-(b.x[1]-b.ox[1]),z=H.v[2]*h-(b.x[2]-b.ox[2]),l=Math.sqrt(x*x+y*y+z*z)||1e-9,f=Math.min(l*b.m,H.f[k]*h2)/l;b.x[0]+=x*f*b.i;b.x[1]+=y*f*b.i;b.x[2]+=z*f*b.i}
    for(const j of this.joins)this.bend(j);
    for(const j of this.joins)this.hang(j);
    for(const c of this.C)if(!c.bare)this.meet(c);
    for(const q of this.lean)if(q.on)this.rest_(q);
    // the ground has the first word, his own bones the last: stops and own parts are asked after it, so that they hold under load
    for(const j of this.joins){this.see(j);this.halt(j)}
    for(const j of this.joins)this.hang(j);
    for(const q of this.lean)if(q.on&&q.u>0)this.rest_(q,3);
    for(const j of this.joins)this.hang(j);
    // hand and foot are light and lie between the ground and a heavy limb: their stops are asked again after the ground has pushed
    for(let i=0;i<ENDS;i++)for(const j of this.ends){this.see(j);this.halt(j);this.hang(j)}
    for(let k=0;k<=all.length;k++){const b=k<all.length?all[k]:bd,q=b.q,o=b.oq,e=(q[0]*o[0]+q[1]*o[1]+q[2]*o[2]+q[3]*o[3]<0?-2:2)/h;for(let i=0;i<3;i++)b.v[i]=(b.x[i]-b.ox[i])/h;b.w[0]=e*(-q[0]*o[1]+q[1]*o[0]-q[2]*o[3]+q[3]*o[2]);b.w[1]=e*(-q[0]*o[2]+q[1]*o[3]+q[2]*o[0]-q[3]*o[1]);b.w[2]=e*(-q[0]*o[3]-q[1]*o[2]+q[2]*o[1]+q[3]*o[0]);setK(b)}
    for(const q of this.lean)if(q.hit===this.tick)this.still(q);
    for(const j of this.joins)this.brake(j)}
  // grass, scrub and bushes drag at whatever goes through them, up to knee height: more on a steep bank, which nobody mows
  scrub(){for(const c of this.C){if(!c.g.soft||c.board||c.bare)continue;const u=c.x[2]-c.g.z;if(u>.5)continue;const b=c.b,k=Math.exp(-(SCRUB.flat+SCRUB.steep*clamp((.93-c.g.n[2])/.18,0,1))*(1-u*2)*STEP);b.v[0]*=k;b.v[1]*=k;b.v[2]*=k}}
  // two parts are held together where they join
  hang(j){const a=j.a,b=j.b,A=a.R,B=b.R,l=j.la,m=j.lb,ax=A[0]*l[0]+A[1]*l[1]+A[2]*l[2],ay=A[3]*l[0]+A[4]*l[1]+A[5]*l[2],az=A[6]*l[0]+A[7]*l[1]+A[8]*l[2],bx=B[0]*m[0]+B[1]*m[1]+B[2]*m[2],by=B[3]*m[0]+B[4]*m[1]+B[5]*m[2],bz=B[6]*m[0]+B[7]*m[1]+B[8]*m[2];M6.fill(0);add6(a,ax,ay,az);add6(b,bx,by,bz);solve3(a.x[0]+ax-b.x[0]-bx,a.x[1]+ay-b.x[1]-by,a.x[2]+az-b.x[2]-bz);const x=S3[0],y=S3[1],z=S3[2];push(b,bx,by,bz,x,y,z);push(a,ax,ay,az,-x,-y,-z)}
  // the turning side of a joint: hinge, limits, muscle
  bend(j){const a=j.a,b=j.b,A=a.R,B=b.R,L=j.lim,X=j.x,P=j.pull;if(j.hinge){const x=B[3]*A[6]-B[6]*A[3],y=B[6]*A[0]-B[0]*A[6],z=B[0]*A[3]-B[3]*A[0],l=Math.sqrt(x*x+y*y+z*z);if(l>1e-7)spin(a,b,x/l,y/l,z/l,Math.asin(Math.min(1,l)),0,9)}
    this.see(j);
    if(j.hinge){const t=X[0],e=j.aim[0]-t,k=j.f*(e>0?P[0]:P[1]);if(k>0)spin(a,b,A[0],A[3],A[6],e,FULL/(k*h2),k*h2);this.halt(j);return}
    if(j.f>0){const q=j.q,w=j.rw,x=j.rx,y=j.ry,z=j.rz;let c=q[0]*w+q[1]*x+q[2]*y+q[3]*z,d=-q[0]*x+q[1]*w-q[2]*z+q[3]*y,e=-q[0]*y+q[1]*z+q[2]*w-q[3]*x,f=-q[0]*z-q[1]*y+q[2]*x+q[3]*w;if(c<0){c=-c;d=-d;e=-e;f=-f}const l=Math.sqrt(d*d+e*e+f*f);if(l>1e-6){const t=2*Math.atan2(l,c);d/=l;e/=l;f/=l;const p=d/(d>0?P[0]:P[1]),r=e/P[2],s=f/P[3],k=j.f/Math.sqrt(p*p+r*r+s*s);spin(a,b,A[0]*d+A[1]*e+A[2]*f,A[3]*d+A[4]*e+A[5]*f,A[6]*d+A[7]*e+A[8]*f,t,FULL/(k*h2),k*h2)}}
    this.halt(j)}
  // the stops. a stop pushes along the steepest way back, or it would drive the limb round its own oval
  halt(j){const a=j.a,b=j.b,A=a.R,B=b.R,L=j.lim,X=j.x;if(j.hinge){const t=X[0];this.stop(j,0,t<L[0]?L[0]-t:t>L[1]?L[1]-t:0,A[0],A[3],A[6]);return}
    {const x=X[0],y=X[1],lx=x>0?L[1]:-L[0],ly=y>0?L[3]:-L[2],p=x/lx,q=y/ly,f=Math.sqrt(p*p+q*q),l=Math.sqrt(x*x+y*y);if(f>1){const u=x/l,v=y/l,m=p/lx/f,n=q/ly/f,r=m*u+n*v,s=(n*u-m*v)*clamp((2.8-l)/.9,0,1),k=s&&s*l*Math.cos(l)/Math.sin(l),a0=r*u-k*v,a1=r*v+k*u,a2=s*l,g=Math.sqrt(a0*a0+a1*a1+a2*a2);this.stop(j,0,(1-f)/g,(A[0]*a0+A[1]*a1+A[2]*a2)/g,(A[3]*a0+A[4]*a1+A[5]*a2)/g,(A[6]*a0+A[7]*a1+A[8]*a2)/g)}else j.past[0]=0;
      const t=X[2],e=t<L[4]?L[4]-t:t>L[5]?L[5]-t:0;if(e){const x=A[2]+B[2],y=A[5]+B[5],z=A[8]+B[8],g=Math.sqrt(x*x+y*y+z*z);if(g>.1)this.stop(j,1,e*g/2,x/g,y/g,z/g)}else j.past[1]=0}}
  // a joint at its stop goes no farther. what a hard blow has pushed past it comes back at 6 radians a second, not at one stroke
  stop(j,i,e,x,y,z){const past=Math.abs(e),old=Math.max(0,j.past[i]-6*h),k=Math.min(past,Math.max(past-old,0),.06);j.past[i]=past-k;if(k>0)spin(j.a,j.b,x,y,z,e<0?-k:k,0,9)}
  // what a joint brakes: by itself, and by its muscles as far as they are tight
  brake(j){const a=j.a,b=j.b,A=a.K,B=b.K,m=j.f*(j.pull[0]+j.pull[1])*.5/FULL*CALM,g=1/((j.drag+m)*h);M6[0]=A[0]+B[0]+g;M6[1]=A[1]+B[1]+g;M6[2]=A[2]+B[2]+g;M6[3]=A[3]+B[3];M6[4]=A[4]+B[4];M6[5]=A[5]+B[5];solve3(a.w[0]-b.w[0],a.w[1]-b.w[1],a.w[2]-b.w[2]);const x=S3[0],y=S3[1],z=S3[2];
    b.w[0]+=B[0]*x+B[3]*y+B[4]*z;b.w[1]+=B[3]*x+B[1]*y+B[5]*z;b.w[2]+=B[4]*x+B[5]*y+B[2]*z;a.w[0]-=A[0]*x+A[3]*y+A[4]*z;a.w[1]-=A[3]*x+A[1]*y+A[5]*z;a.w[2]-=A[4]*x+A[5]*y+A[2]*z}
  // two parts that have pressed on each other part no faster than they did before: flesh takes energy and gives none back
  still(q){const a=q.p.b,b=q.q.b,[ax,ay,az,bx,by,bz,x,y,z,was]=q.c,v=a.v,o=a.w,V=b.v,O=b.w,e=x*(V[0]+O[1]*bz-O[2]*by-v[0]-o[1]*az+o[2]*ay)+y*(V[1]+O[2]*bx-O[0]*bz-v[1]-o[2]*ax+o[0]*az)+z*(V[2]+O[0]*by-O[1]*bx-v[2]-o[0]*ay+o[1]*ax)-was;if(e<=0)return;
    const f=e/(ease(a,ax,ay,az,x,y,z)+ease(b,bx,by,bz,x,y,z)),kick=(b,rx,ry,rz,k)=>{const K=b.K,i=b.i*k,p=(ry*z-rz*y)*k,c=(rz*x-rx*z)*k,d=(rx*y-ry*x)*k;b.v[0]+=x*i;b.v[1]+=y*i;b.v[2]+=z*i;b.w[0]+=K[0]*p+K[3]*c+K[4]*d;b.w[1]+=K[3]*p+K[1]*c+K[5]*d;b.w[2]+=K[4]*p+K[5]*c+K[2]*d};kick(b,bx,by,bz,-f);kick(a,ax,ay,az,f)}
  // two of his own parts press on each other: the nearest points of their two axes. flesh gives as on the ground, FAT deep, then nothing gives any more. what is deeper already (the ride, a hard blow) comes out at PART metres a second, not at one stroke
  // look 1: only whether they can meet within this step, at 12 metres a second. 2: only the way out. 3: only the hard stop
  rest_(q,look){const P=q.p,Q=q.q,a=P.b,b=Q.b,A=a.R,B=b.R,k=P.a,l=P.e,m=Q.a,n=Q.e;
    const px=A[0]*k[0]+A[1]*k[1]+A[2]*k[2],py=A[3]*k[0]+A[4]*k[1]+A[5]*k[2],pz=A[6]*k[0]+A[7]*k[1]+A[8]*k[2],ux=A[0]*l[0]+A[1]*l[1]+A[2]*l[2]-px,uy=A[3]*l[0]+A[4]*l[1]+A[5]*l[2]-py,uz=A[6]*l[0]+A[7]*l[1]+A[8]*l[2]-pz;
    const qx=B[0]*m[0]+B[1]*m[1]+B[2]*m[2],qy=B[3]*m[0]+B[4]*m[1]+B[5]*m[2],qz=B[6]*m[0]+B[7]*m[1]+B[8]*m[2],vx=B[0]*n[0]+B[1]*n[1]+B[2]*n[2]-qx,vy=B[3]*n[0]+B[4]*n[1]+B[5]*n[2]-qy,vz=B[6]*n[0]+B[7]*n[1]+B[8]*n[2]-qz;
    const wx=a.x[0]+px-b.x[0]-qx,wy=a.x[1]+py-b.x[1]-qy,wz=a.x[2]+pz-b.x[2]-qz,aa=ux*ux+uy*uy+uz*uz,ee=vx*vx+vy*vy+vz*vz,bb=ux*vx+uy*vy+uz*vz,c=ux*wx+uy*wy+uz*wz,f=vx*wx+vy*wy+vz*wz,D=aa*ee-bb*bb;
    let s=D>1e-9?(bb*f-c*ee)/D:.5;s=s<0?0:s>1?1:s;let t=(bb*s+f)/ee;if(t<0){t=0;s=-c/aa;s=s<0?0:s>1?1:s}else if(t>1){t=1;s=(bb-c)/aa;s=s<0?0:s>1?1:s}
    const ax=px+ux*s,ay=py+uy*s,az=pz+uz*s,bx=qx+vx*t,by=qy+vy*t,bz=qz+vz*t;let x=b.x[0]+bx-a.x[0]-ax,y=b.x[1]+by-a.x[1]-ay,z=b.x[2]+bz-a.x[2]-az;const d=Math.sqrt(x*x+y*y+z*z)||1e-9,u=P.r+P.k*s+Q.r+Q.k*t-q.g-d;if(look===1){q.on=u>-.05;return}if(u<=0){q.u=0;return}
    x/=d;y/=d;z/=d;if(q.u<0)q.u=u;const w=ease(a,ax,ay,az,x,y,z)+ease(b,bx,by,bz,x,y,z),g=OWN.dull/(OWN.k*h),most=Math.max(q.fat,q.u);let F=look===2?Math.min(PART*h,Math.max(0,u-q.fat))/w:look===3?0:Math.max(0,(Math.min(u,q.fat)+g*(u-q.u))/((1+g)*w+1/(OWN.k*h2)));if(look!==2&&u-F*w>most)F=(u-most)/w;q.u=u-F*w;if(look!==2&&F>0){const c=q.c||(q.c=F64(10)),v=a.v,o=a.w,V=b.v,O=b.w;if(q.hit!==this.tick){q.hit=this.tick;c[9]=Math.max(0,x*(V[0]+O[1]*bz-O[2]*by-v[0]-o[1]*az+o[2]*ay)+y*(V[1]+O[2]*bx-O[0]*bz-v[1]-o[2]*ax+o[0]*az)+z*(V[2]+O[0]*by-O[1]*bx-v[2]-o[0]*ay+o[1]*ax))}c[0]=ax;c[1]=ay;c[2]=az;c[3]=bx;c[4]=by;c[5]=bz;c[6]=x;c[7]=y;c[8]=z}push(b,bx,by,bz,x*F,y*F,z*F);push(a,ax,ay,az,-x*F,-y*F,-z*F)}
  // a sphere against everything round him: ground, the rock beside the road, trunks, poles and boulders, the car
  meet(c){const b=c.b,R=b.R,l=c.l,g=c.g,n=g.n,r=c.r;let x=b.x[0]+R[0]*l[0]+R[1]*l[1]+R[2]*l[2],y=b.x[1]+R[3]*l[0]+R[4]*l[1]+R[5]*l[2],z=b.x[2]+R[6]*l[0]+R[7]*l[1]+R[8]*l[2];
    const d=r-((x-c.x[0])*n[0]+(y-c.x[1])*n[1]+(z-g.z)*n[2]);if(d>0){const w=c.board;   // a steep bank is overgrown and holds more
      if(this.touch(c,0,n[0],n[1],n[2],d,w?(g.soft?.45:.14):g.soft?RUB.earth*(1+clamp((.93-n[2])/.18,0,1)):RUB.road,0,0,0))c.what=g.soft?'earth':'road'}
    if(g.far<90){const o=c.u<0?-1:1,e=g.e,u=c.u+(x-c.x[0])*e[0]+(y-c.x[1])*e[1],d=Math.abs(u)+r-g.far;if(d>0&&this.touch(c,1,-o*e[0],-o*e[1],0,d,RUB.thing,0,0,0)){c.what='rock';c.wall=1}}
    for(const T of this.near){const X=x-T[0],Y=y-T[1],a=Math.sqrt(X*X+Y*Y);if(a>T[2]+r||z>T[3]+r)continue;let nx=X/(a||1),ny=Y/(a||1),nz=0,e;const side=a-T[2],top=z-T[3];if(side>0&&top>0){const q=Math.sqrt(side*side+top*top);nx*=side/q;ny*=side/q;nz=top/q;e=r-q}else if(top>0||top>side){nx=ny=0;nz=1;e=r-top}else e=r-side;if(e>0&&this.touch(c,2,nx,ny,nz,e,RUB.thing,0,0,0))c.what=T[5]||'rock'}
    // the car: a body with its bonnet, and a cabin on it. a part that has got into it leaves through the face it came in by. the first quarter of a second after a head-on blow the bumper has him already: he is on his way up over it
    const K=this.Car;if(K&&!(c.board&&z-c.g.z<.3)){const X=x-K.x,Y=y-K.y,a=X*K.f[0]+Y*K.f[1],s=X*K.e[0]+Y*K.e[1],t=z-g.z,sg=(c.sg||s)<0?-1:1,D2=HALF+r-s*sg,D1=NOSE+r+a;for(let i=0;i<2;i++){const D0=(i?SCREEN:NOSE)+r-a,D3=(i?ROOF:BONNET)+r-t,key=i?'f1':'f0';if(D0<=0||D1<=0||D2<=0||D3<=0||(i?t<BONNET:t>BONNET&&a<SCREEN)){c[key]=-1;if(c.f0<0&&c.f1<0)c.sg=0;continue}
        let F=c[key];if(!(F>=0)){c.sg=(HALF+r-Math.abs(s)>.15?(this.P[0]-K.x)*K.e[0]+(this.P[1]-K.y)*K.e[1]:s)<0?-1:1;F=2;let m=D2;if(D0<m){m=D0;F=0}if(D1<m){m=D1;F=1}if((i||a>SCREEN)&&D3<m)F=3;c[key]=F}const d=F===0?D0:F===1?D1:F===2?D2:D3,o=F===0?1:F===1?-1:0;
        if(this.touch(c,3+i,F===2?K.e[0]*sg:K.f[0]*o,F===2?K.e[1]*sg:K.f[1]*o,F===3?1:0,d,RUB.car,K.v[0]*h,K.v[1]*h,0)){c.what='car';c.shut=Math.max(c.shut||0,F===3?-c.v[2]:((K.v[0]-c.v[0])*(F===2?K.e[0]*sg:K.f[0]*o)+(K.v[1]-c.v[1])*(F===2?K.e[1]*sg:K.f[1]*o)));if(this.head&&F===3&&c.big&&this.b0===undefined&&a>SCREEN)this.b0=clamp(s,-.58,.58)}}}}   // b0: where the bonnet is dented (shaders.js)
  // what was struck in this step, for ear, eye and dust. blows: every part that strikes something: how fast (v, metres a second), with what push (j, newton seconds, over the first hundredth of a second), and on what: 'road', 'earth', 'car' or the kind of thing. sound.js empties the list. hits is the dust's own and holds small sliding contacts as well
  feel(){const t=this.age,luck=this.luck;for(const c of this.C){const on=c.what?1:0;
      if(c.e){c.e.j+=c.imp;if(t>=c.e.t+.0125){const e=c.e,k=Math.min(1,e.v/5);c.e=null;if(this.blows.length<80)this.blows.push(e);if(this.hits.length<40)this.hits.push({x:e.x.slice(),v:c.v.slice(),k,j:e.j,soft:e.on!=='road'&&e.on!=='car'});if(c.big&&!c.board)this.jolt=Math.max(this.jolt,k);if(!c.board)this.hurt=1}}
      else if(on&&c.free>.08&&c.imp>0){const v=Math.max(c.what==='road'||c.what==='earth'?-c.was:c.what==='car'?c.shut:c.imp*c.b.i,0);if(v>1.2)c.e={n:c.n,on:c.what,v:Math.min(v,this.V0),x:c.x.slice(),t,j:c.imp}}
      c.free=on?0:c.free+STEP;c.on=on;if(!on)continue;if(!c.board){c.soil=Math.min(1,c.soil+STEP*(.12+c.sp*(c.g.soft?.16:.075)));const N=this.N[c.n];if(N&&N!==c){N.on=1;N.free=0;N.soil=Math.max(N.soil,c.soil)}}
      if(c.sp>2.5&&this.hits.length<40&&luck()<STEP*(c.g.soft?16:12))this.hits.push({x:c.x.slice(),v:c.v.slice(),k:clamp(c.sp/40,.2,.55),j:0,soft:c.g.soft})}
    // lying still
    let m=0;for(const b of this.all)m=Math.max(m,Math.abs(b.v[0])+Math.abs(b.v[1])+Math.abs(b.v[2]));this.rest=clamp(this.rest+(t<.8||m>(this.rest>.5?1.2:.7)?-STEP/.2:STEP/.45),0,1)}
  // ---------- what he does about it. the muscles get aims and tension, no more than that
  reflex(){const N=this.N,t=this.age,p=this.parts;if(this.at.limp){for(const j of this.joins)j.f=0;return}const n=N.hl.g.n,hi=c=>(c.x[2]-c.g.z)*c.g.n[2]-c.r,dn=c=>-dot(c.v,c.g.n),row=(b,i)=>[b.R[i],b.R[3+i],b.R[6+i]],H=[0,1,2].map(i=>row(p.pelvis,i)),X=[0,1,2].map(i=>row(p.chest,i)),big=[N.hl,N.hr,N.sl,N.sr,N.d],h=STEP;
    let blow=0;for(const c of big)if(dn(c)>1.2&&hi(c)/dn(c)<.12)blow=1;if(this.hurt){blow=1;this.hurt=0}const e=this.tight=blow?Math.min(1,this.tight+h/.05):this.tight*Math.exp(-h/.22);
    let M=0,v=[0,0,0];for(const b of this.all){M+=b.m;for(let i=0;i<3;i++)v[i]+=b.m*b.v[i]}v=mul(v,1/M);const vh=sub(v,mul(n,dot(v,n))),s=len(vh),inv=-dot(H[2],n),face=-dot(X[1],n);
    // slow and on the ground he stops himself: arms and legs go out as soon as he comes to lie on back or side, a round body would only roll on. over his face he rolls on with his limbs drawn in. if he stays on it he turns over the way his hips and shoulders already lean, downhill on a bank, pushed up by the arm of the side that is higher, and strength leaves him once he lies on side or back
    const down=Math.min(hi(N.hl),hi(N.hr),hi(N.sl),hi(N.sr))<.25,go=mul(vh,1/(s||1));this.brakes=clamp((this.brakes||0)+(t>.4&&down&&s<5&&face<.15?h/.2:s>6||face>.3?-h/.15:0),0,1);
    const lies=(face-dot(H[1],n))/2,prone=lies>(this.side?-.25:.2);
    // lies: 1 flat on the belly, -1 on the back, hips and chest together
    const high=Math.max(hi(N.hl),hi(N.hr))>.18||Math.abs(dot(H[2],n))>.36||hi(N.n)>.29,tired=(this.over_||0)+(this.long||0)>=EFFORT;
    if(down&&s<4&&prone&&!tired){this.over_=(this.over_||0)+h;const up=X[0][2]+1.2*H[0][2],n1=Math.floor(this.over_/TRY);if(!this.side)this.side=Math.abs(up)>.12?Math.sign(up):this.o;if(n1!==this.turnt){if(n1)this.side=Math.abs(up)>.5?Math.sign(up):-this.side;this.turnt=n1}}else if(!prone||tired)this.side=0
    // nor does he stay crouched on knees, seat or head: he stretches, and a stretched body topples. with his hips up over his knees (hump) that comes before any turning over: the legs slide out behind him
    const hump=lies>.2&&Math.min(hi(N.hl),hi(N.hr))>.18,bent=down&&s<2.6&&(!this.side||hump)&&!tired&&high;if(bent)this.long=(this.long||0)+h;this.reach=clamp((this.reach||0)+(bent?h/.12:-h/.3),0,1);
    const busy=this.side&&!this.spent||bent;if(this.lax>=1)this.spent=1;else if(s>3)this.spent=0;this.lax=clamp(this.lax+(busy||s>3?-h/.3:t>.5&&down&&s<2.2?h/.6:0),0,1);
    // soft: as soon as both hips are off the ground he stops pushing with arm, legs and trunk, or he would come up on hands and feet
    const soft=1-clamp((Math.min(hi(N.hl),hi(N.hr))-.15)/.1,0,1),live=this.live=1-this.lax,w=this.brakes,A=bent?0:this.side,TURN=WAYS[Math.floor((this.over_||0)/TRY)%WAYS.length],T=(a,b)=>(a+b*e)*live;
    const tuck=clamp((inv-.1)/.35,0,1)*(1-w);if(A){const q=TURN.trunk;this.want('waist',q[2]*live*soft,q[0],A*q[3],A*q[1]*.35);this.want('back',q[2]*live*soft,q[0],A*q[3],A*q[1]*.65)}else{const u=this.reach,q=mix(T(.12,.6),.6*live,u);this.want('waist',q,mix(mix(-16,-2,w),4,u));this.want('back',q,mix(mix(-20,-4,w),4,u))}this.want('neck',T(Math.max(.25,.8*tuck),.6),-18-26*tuck);
    for(const k of'lr'){const o=k==='l'?-1:1,m=this.mood[k],K=N['k'+k],F=N['a'+k],to=(c,on,up,down)=>{m[c]+=(on-m[c])*Math.min(1,h/((on>m[c]?up:down)*m.slow))};
      const near=K.on||F.on||Math.min(hi(K),hi(F))<.3&&Math.max(dn(K),dn(F))>1.5,free=.36+.28*Math.sin(m.wa*t+m.a);to('f',inv>.3?.9:near?.85:free,.10,.18);
      let f=m.f,out=10-4*f,hf=18+82*f,kf=22+92*f,lt=T(.10,.45);const lone=k===this.late;hf=mix(hf,lone?34:10,w);kf=mix(kf,lone?52:16,w);out=mix(out,24,w);if(w)lt=Math.max(lt,.22*w*live);{const u=this.reach;hf=mix(hf,k===this.late?14:2,u);kf=mix(kf,k===this.late?18:4,u);out=mix(out,10,u);lt=mix(lt,.6*live,u)}
      // turning over: the leg on the side that comes up swings across, the other one lies long
      if(A){const q=TURN[A===o?this.over_%TRY<TURN.load[5]?'gather':'swing':'lie'];hf=q[0];out=q[1];kf=q[2];lt=q[3]*live*soft}
      if(!A&&down&&t>.6&&!F.on&&!K.on)lt*=clamp((s-.8)/1.7,0,1);
      this.want('hip '+k,lt,hf,out);this.want('knee '+k,lt,-kf);this.want('ankle '+k,T(.08,.3),-12);
      const S=N['s'+k],hd=hi(N.d),side=-dot(X[0],n)*o,sh=hi(S);to('c',hd<.42&&(dn(N.d)>.9||N.d.on)&&w<.5?1:0,.07,.15);to('r',t<.35||dn(S)>.7&&sh>.15&&sh<1.2&&side+.8*face>.2?1:0,.06,.2);
      const d=nrm(add(mul(n,-1),mul(go,.55))),fw=Math.max(.3,dot(X[1],d)),ot=Math.max(.05,dot(X[0],d)*o),u=dot(X[2],d),a0=Math.acos(clamp(-u/Math.hypot(fw,ot,u),-1,1))/RAD,l=Math.hypot(fw,ot),wv=Math.sin(m.wb*t+m.b);
      // the arm that is uppermost while he lies on his side stays by the body instead of pointing at the sky (z)
      const z=clamp((dot(X[0],n)*o-.3)/.4,0,1)*Math.max(this.reach,w),loose=[mix(mix(40+14*wv,26,w),8,z),mix(mix(24,62,w),12,z),mix(mix(20,0,w),0,z),mix(mix(62+26*wv,34,w),20,z)],reach=[a0*fw/l,a0*ot/l,0,24],cover=[128,18,20,122];let P=loose.map((x,i)=>mix(mix(x,reach[i],m.r*(1-m.c)),cover[i],m.c)),q=T(.08+.35*m.r+.4*m.c+.12*w,.35);
      // an arm in the air has nothing to do once he hardly moves: it falls by its own weight
      if(down&&t>.6&&!N['w'+k].on&&!N['t'+k].on&&!N['e'+k].on)q*=clamp((s-.8)/1.7,0,1);const fall=down&&t>.6&&!N['w'+k].on&&!N['t'+k].on?clamp((s-.8)/1.7,0,1):1;
      if(A){P=TURN[A===o?this.over_%TRY<TURN.load[5]?'load':'push':'under'];q=P[4]*live*soft;if(A===o&&this.over_%TRY>TURN.load[5]+0.25&&!(N['t'+k].on||N['w'+k].on||N['e'+k].on))q*=0.1}
      this.want('shoulder '+k,q,P[0],P[1],P[2]);this.want('elbow '+k,A?q:q*fall,P[3]);this.want('wrist '+k,T(.1,.3),0,-10,0)}}
  // how much of the road each bone's cloth and skin has picked up, 0 to 1. what slid or rolled over the ground carries its dust
  soils(at,out){const N=this.N,v=n=>N[n].soil||0,s=(n,x)=>{const i=this.bone(n);if(i>=0)out[at+i]=1-Math.exp(-3.4*x)},H=Math.max(v('hl'),v('hr')),S=Math.max(v('sl'),v('sr'));s('pelvis',H);s('spine_01',.8*H);s('spine_02',.35*H+.35*S);s('spine_03',.75*S);s('neck_01',.3*v('d'));s('head',v('d'));
    for(const k of'lr'){const h=v('h'+k),kn=v('k'+k),a=Math.max(v('a'+k),v('b'+k)),sh=v('s'+k),e=v('e'+k),w=Math.max(v('w'+k),v('t'+k));s('thigh_'+k,.5*h+.6*kn);s('calf_'+k,.75*kn+.4*a);s('foot_'+k,a);s('ball_'+k,a);s('clavicle_'+k,sh);s('upperarm_'+k,.7*sh+.3*e);s('upperarm_twist_'+k,.45*sh+.6*e);s('lowerarm_'+k,.8*e+.2*w);s('lowerarm_twist1_'+k,.5*e+.5*w);s('lowerarm_twist2_'+k,.2*e+.8*w);s('hand_'+k,w)}}
  // lays every bone where its part is: each keeps its place on the part from the last picture of the ride (x0, q0 and home), before anything moved
  put(Q){const {m,bone,Q0,about,parts:B}=this,M=this.Mq||(this.Mq=conj(qaxes([m[0],m[1],m[2]],[m[4],m[5],m[6]],[m[8],m[9],m[10]]))),loc=p=>{const a=p[0]-m[12],b=p[1]-m[13],c=p[2]-m[14];return[m[0]*a+m[1]*b+m[2]*c,m[4]*a+m[5]*b+m[6]*c,m[8]*a+m[9]*b+m[10]*c]},turned=b=>qmul(qmul(M,b.q),conj(qmul(M,b.q0))),
      go=(n,R,a,b)=>{const i=bone(n);if(i<0)return;Q[i].set(Q0[i]);about(Q[i],R,a,b)},joint=(j,p='a')=>{const b=j[p],l=j['l'+p],R=b.R;return loc([0,1,2].map(i=>b.x[i]+R[3*i]*l[0]+R[3*i+1]*l[1]+R[3*i+2]*l[2]))},T={};for(const n in B){const b=B[n];T[n]={R:turned(b),a:loc(b.x0),b:loc(b.x)}}
    for(const j of this.joins)j.p0??=loc(j.home);const J=this.by,put=(n,p)=>go(n,T[p].R,T[p].a,T[p].b);
    put('Root','pelvis');put('pelvis','pelvis');go('spine_01',slerp(T.pelvis.R,T.belly.R,.5),J.waist.p0,joint(J.waist));put('spine_02','belly');put('spine_03','chest');go('neck_01',slerp(T.chest.R,T.head.R,.5),J.neck.p0,joint(J.neck));put('head','head');
    for(const k of'lr'){go('clavicle_'+k,T.chest.R,T.chest.a,T.chest.b);const f='forearm '+k,h='hand '+k,s=J['shoulder '+k],e=J['elbow '+k],w=J['wrist '+k];go('upperarm_'+k,T['upperarm '+k].R,s.p0,joint(s));go('upperarm_twist_'+k,T['upperarm '+k].R,s.p0,joint(s));put('lowerarm_'+k,f);
      // the forearm turns with the hand, more toward the wrist
      const dz=w.x[2]-w.first[2],ax=nrm(sub(joint(e),joint(w)));for(const[n,q]of[['lowerarm_twist1_',.35],['lowerarm_twist2_',.7]])go(n+k,qmul([Math.cos(dz*q/2),...mul(ax,Math.sin(dz*q/2))],T[f].R),e.p0,joint(e));
      for(const n of this.names)if(n==='hand_'+k||/^(index|middle|ring|pinky|thumb)/.test(n)&&n.endsWith('_'+k))go(n,T[h].R,w.p0,joint(w));
      const q=J['hip '+k],kn=J['knee '+k],a=J['ankle '+k];go('thigh_'+k,T['thigh '+k].R,q.p0,joint(q));go('calf_'+k,T['shin '+k].R,kn.p0,joint(kn));go('foot_'+k,T['foot '+k].R,a.p0,joint(a));go('ball_'+k,T['foot '+k].R,a.p0,joint(a))}
    // how far the thighs stand apart, 0 to 1: the seam of the trousers is pulled up by it (see the skinning in shaders.js)
    {const l=B['thigh l'].R,r=B['thigh r'].R;this.apart=clamp((.90-(l[2]*r[2]+l[5]*r[5]+l[8]*r[8]))/.65,0,1)}
    for(const n of['deck','wheel_fl','wheel_fr','wheel_bl','wheel_br'])put(n,'board')}
}
