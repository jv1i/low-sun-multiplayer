// What the slide leaves behind: urethane dust off the wheels, scrapings off the hand puck, and the lines the wheels draw on the road.
const {sin,cos,min,max,hypot,exp,random}=Math,rnd=(a,b)=>a+(b-a)*random();
export const NP=1300,NMOTE=640,NRAIN=640,NM=4*220,PS=12,MS=8;
export class Fx{
  constructor(){this.P=[];this.data=new Float32Array(NP*PS);this.marks=new Float32Array(NM*MS);this.n=this.n0=0;this.mi=0;this.mn=0;this.dirty=false;this.last=[];this.due=new Float32Array(8)}
  clear(){this.P.length=0;this.lim=1.4;this.room=14;this.ring=3;this.n=this.n0=0;this.mi=this.mn=0;this.last=[];this.sc=[];this.due.fill(0)}
  // m, what it is made of: 0 pale dust, .3 the same in torn shreds, 1 dry earth, 2 a clod or stone, 3 a torn blade of grass
  puff(p,v,size,life,a,kind,grow,m=0){if(this.P.length<NP-NMOTE)this.P.push({x:p[0],y:p[1],z:p[2],vx:v[0],vy:v[1],vz:v[2],s:size,g:grow,t:0,l:life,a,k:kind,m,e:random()})}
  // what a sliding body leaves on the asphalt: a faint smear from where a hip or shoulder was to where it is. a 0: it has left the ground
  scrape(i,p,a){const L=this.sc||(this.sc=[]),l=L[i];if(!a){L[i]=null;return}if(!l){L[i]=[...p,0];return}const d=hypot(p[0]-l[0],p[1]-l[1]);if(d<.14)return;if(d<1.2){this.marks.set([l[0],l[1],l[2],l[3],p[0],p[1],p[2],a],this.mi*MS);this.mi=(this.mi+1)%NM;this.mn=min(NM,this.mn+1);this.dirty=true}L[i]=[...p,a]}
  // pts: world positions of the four wheels, then the left and right puck. vel: the board's velocity. d: how far into the slide, 0 to 1. side: which hand is down
  // room: how many puffs a fall may still raise off the asphalt. without a limit they piled up in one place into a solid patch
  step(dt,pts,vel,d,side,up){this.room=min(14,(this.room??14)+26*dt);this.ring=min(3,(this.ring??3)+2.5*dt);const v=hypot(...vel),k=min(1.4,v/18),emit=(i,rate)=>{this.due[i]+=rate*dt;const n=this.due[i]|0;this.due[i]-=n;return n},jit=(p,r)=>[p[0]+rnd(-r,r),p[1]+rnd(-r,r),p[2]+rnd(0,r)];
    if(d>.25)for(let i=0;i<4;i++){const q=pts[i],c=[q[0]-up[0]*.033,q[1]-up[1]*.033,q[2]-up[2]*.033+.004];
      for(let n=emit(i,64*d*k);n>0;n--){const f=rnd(.10,.55),t=random()*dt;this.puff(jit([c[0]-vel[0]*t,c[1]-vel[1]*t,c[2]-vel[2]*t],.03),[vel[0]*f+rnd(-.9,.9),vel[1]*f+rnd(-.9,.9),vel[2]*f+rnd(.05,.75)],rnd(.025,.075),rnd(.40,1.0),rnd(.006,.026)*d,0,rnd(.35,1.0))}
      // behind the wheels a low veil of dust stays over the road, and grit skips along in it
      for(let n=emit(i,i>1?46*d*k:16*d*k);n>0;n--){const f=rnd(.02,.22),t=random()*dt;this.puff(jit([c[0]-vel[0]*t,c[1]-vel[1]*t,c[2]-vel[2]*t+.02],.07),[vel[0]*f+rnd(-.55,.55),vel[1]*f+rnd(-.55,.55),vel[2]*f+rnd(.02,.28)],rnd(.05,.12),rnd(.8,1.7),rnd(.014,.040)*d,0,rnd(.45,1.05),.3)}
      if(random()<14*dt*d*k)this.puff(jit(c,.03),[vel[0]*rnd(.35,.95)+rnd(-1.1,1.1),vel[1]*rnd(.35,.95)+rnd(-1.1,1.1),vel[2]*.6+rnd(.5,2.1)],rnd(.0022,.0052),rnd(.35,.8),1,0,0,2);
      const l=this.last[i];if(l&&hypot(c[0]-l[0],c[1]-l[1])>.10){const o=this.mi*MS;this.marks.set([l[0],l[1],l[2],l[3],c[0],c[1],c[2],min(1,d*k)],o);this.mi=(this.mi+1)%NM;this.mn=min(NM,this.mn+1);this.dirty=true;this.last[i]=[...c,min(1,d*k)]}else if(!l)this.last[i]=[...c,0]}
    else this.last.length=0;
    if(d>.62&&side){const q=pts[side>0?5:4];if(q[2]<pts[0][2]+.10){for(let n=emit(4,55*k);n>0;n--){const f=rnd(.15,.7);this.puff(jit([q[0],q[1],pts[0][2]-.03],.03),[vel[0]*f+rnd(-.4,.4),vel[1]*f+rnd(-.4,.4),vel[2]*f+rnd(.15,.7)],rnd(.022,.045),rnd(.30,.70),rnd(.010,.028),0,rnd(.3,.7))}
      for(let n=emit(5,80*k);n>0;n--){const f=rnd(.35,.95);this.puff(jit([q[0],q[1],pts[0][2]-.028],.03),[vel[0]*f+rnd(-.9,.9),vel[1]*f+rnd(-.9,.9),vel[2]*f+rnd(.4,2.2)],rnd(.0016,.0034),rnd(.2,.5),1,1,0)}}}
    const D=this.data,cs=this.cam||[0,0,0];let n=0,j=0;for(const p of this.P){p.t+=dt;if(p.t>=p.l)continue;const heavy=p.k||p.m>1,dr=exp(-(p.m===3?3.5:heavy?1.2:p.m?3.2:5)*dt);p.vx*=dr;p.vy*=dr;p.vz=p.vz*dr-(heavy?p.m===3?6:9.8:-.12)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.s+=p.g*dt;this.P[j++]=p}this.P.length=j}
  // the list for the graphics card. cam velocity sets how far each speck streaks while the shutter is open
  // a puff that has grown to half the picture costs as much as everything else in it, and at the end of a fall forty of them lay over one another. so the whole of the dust may cover the picture five times and no more: past that the largest go first, faded out as they grow
  pack(cv,sh,cam,fw,t,eye,T=.5){const D=this.data,lim=this.lim??=1.4;let o=0,all=0;for(const p of this.P){const f=p.t/p.l;let a=p.a*min(1,p.t/.03)*(p.k||p.m>1?1:(1-f)*(1-f));
    if(eye&&!p.k&&p.s>.05){const x=p.x-eye[0],y=p.y-eye[1],z=p.z-eye[2],d=max(.05,x*fw[0]+y*fw[1]+z*fw[2]),h=p.s/d/T,off=hypot(x-fw[0]*d,y-fw[1]*d,z-fw[2]*d)/d/T;const k=(lim-h)/(lim*.45);if(k<=0)continue;if(k<1)a*=k*k*(3-2*k);if(off-h<2.04)all+=min(1,h)*min(1,h/1.78)*(off>1.2?.5:1)}D[o]=p.x;D[o+1]=p.y;D[o+2]=p.z;D[o+3]=p.s;D[o+4]=(p.vx-cv[0])*sh;D[o+5]=(p.vy-cv[1])*sh;D[o+6]=(p.vz-cv[2])*sh;D[o+7]=a;D[o+8]=p.k;D[o+9]=p.e;D[o+10]=f;D[o+11]=p.m;o+=PS}this.lim=all>4.5?max(.12,lim*.92):min(1.4,lim*1.03);this.n0=o/PS;if(cam)o=this.rain>0?this.fall(o,cv,sh,cam,fw,t):this.motes(o,cv,sh,cam,fw,t);this.n=o/PS;return D.subarray(0,o)}
  // rain: a box of drops that travels with the camera. they fall fast, and at speed they come straight at it
  fall(o,cv,sh,cam,fw,t){const D=this.data,B=[15,15,6],n=Math.round(NRAIN*this.rain),C=[cam[0]+fw[0]*6.2,cam[1]+fw[1]*6.2,cam[2]+.9];if(!this.R)this.R=Array.from({length:NRAIN},()=>[random()*15,random()*15,random()*6,random()]);
    for(let i=0;i<n;i++){const m=this.R[i],q=[m[0]+1.8*t,m[1]+3.4*t,m[2]-9.2*t];for(let j=0;j<3;j++){const d=q[j]-C[j];q[j]=C[j]+d-B[j]*Math.round(d/B[j])}
      D[o]=q[0];D[o+1]=q[1];D[o+2]=q[2];D[o+3]=.0019+.0021*m[3];D[o+4]=(1.8-cv[0])*sh;D[o+5]=(3.4-cv[1])*sh;D[o+6]=(-9.2-cv[2])*sh;D[o+7]=.50+.45*m[3];D[o+8]=3;D[o+9]=m[3];D[o+10]=0;D[o+11]=0;o+=PS}return o}
  // seeds and gnats that hang in the evening air. they stay where they are in the world and only catch the light against the sun; a box of them travels with the camera, and those that leave it come back in on the far side
  motes(o,cv,sh,cam,fw,t){const D=this.data,B=[20,20,4.4],M=this.M||(this.M=Array.from({length:180},(_,i)=>{const h=k=>{const x=sin(i*127.1+k*311.7)*43758.5453;return x-Math.floor(x)};return{b:[h(1)*20,h(2)*20,h(3)*4.4],r:.0022+.0042*h(4)**2,a:.22+1.5*h(5)**3,w:.6+2.6*h(6),p:h(7)*6.28,g:h(8)<.35?1:0,e:h(9)}}));
    const C=[cam[0]+fw[0]*7,cam[1]+fw[1]*7,cam[2]+.75];for(const m of M){const q=[0,0,0];for(let j=0;j<3;j++){const d=m.b[j]-C[j];q[j]=C[j]+d-B[j]*Math.round(d/B[j])}
      const k=m.g?.16:.03,x=sin(t*m.w*2.1+m.p)*k,y=cos(t*m.w*1.7+m.p*2)*k,z=sin(t*m.w*2.9+m.p*3)*k*.7,f=min(1,(B[0]/2-Math.max(Math.abs(q[0]-C[0]),Math.abs(q[1]-C[1])))/2);
      D[o]=q[0]+x;D[o+1]=q[1]+y;D[o+2]=q[2]+z;D[o+3]=m.r;D[o+4]=-cv[0]*sh*.35;D[o+5]=-cv[1]*sh*.35;D[o+6]=-cv[2]*sh*.35;D[o+7]=m.a*f*.6;D[o+8]=2;D[o+9]=m.e;D[o+10]=0;D[o+11]=0;o+=PS}return o}
}
