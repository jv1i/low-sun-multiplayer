export const COMMON=/*wgsl*/`
struct Frame{vp:mat4x4f,vpN:mat4x4f,vpP:mat4x4f,sunR:mat4x4f,sunW:mat4x4f,rm:mat4x4f,rmP:mat4x4f,
 cam:vec4f,camP:vec4f,cR:vec4f,cU:vec4f,cF:vec4f,pR:vec4f,pU:vec4f,pF:vec4f,
 sun:vec4f,sunE:vec4f,res:vec4f,t:vec4f,ex:vec4f,brd:vec4f,sunS:vec4f,dbg:vec4f,siz:vec4f,shw:vec4f,
 hurt:vec4f, // where a body has fallen onto a car: across and along it, how much of the dent is there by now, which car
 rush:vec4f, // blur toward the edges of the picture: how much more, from where, to where, and how much more everywhere
 free:array<vec4f,4>,
 sunN:mat4x4f,shn:vec4f, // the fine shadow map close to the camera: texel size x, y, bias, on
 bod:array<vec4f,6>, // a body that lies or rolls on the ground: hips, chest, head, a knee, feet as balls. radius 0: nobody has fallen
 sunR2:mat4x4f,who:vec4f,mate:array<vec4f,2>, // the other rider: the light's view of him, which half of the riders' shade map belongs to sunR (x) and whose clothes these are (y), where his board is and which way it points
 loo:vec4f,lo:array<vec4f,12>, // stones and cones on the road: a ball round all of them (radius 0: none), then each: middle and radius, or for a standing cone its middle and -1
 wx:array<vec4f,4>, // the weather of a run, see run-<name>.js
 carA:array<vec4f,3>,carB:array<vec4f,3>,carC:array<vec4f,3>, // traffic: place and heading now, one frame ago, paint and slope. z below -9000 = no car
 bdy:array<vec4f,8>, // and his other knee, shoulders, elbows, wrists and one foot
 bn:array<vec4u,256>, // 64 x 64 dither values, a byte each
 // from light.js, see there. prb: the soft light round him, the other rider and three cars, six colours low and six high above the road. key: where most of it comes from, and how much of the road's share that is
 // bar: eighteen bars with round ends per rider, the last four his wheels. dck: his board as a plate. rnd: a ball round it all
 prb:array<vec4f,60>,key:array<vec4f,2>,bar:array<vec4f,72>,dck:array<vec4f,8>,rnd:array<vec4f,2>};
@group(0) @binding(0) var<uniform> F:Frame;
@group(0) @binding(1) var sL:sampler; @group(0) @binding(2) var sW:sampler; @group(0) @binding(3) var sC:sampler_comparison;
@group(0) @binding(4) var skyT:texture_2d<f32>; @group(0) @binding(5) var envT:texture_2d_array<f32>;
@group(0) @binding(6) var shR:texture_depth_2d; @group(0) @binding(7) var shW:texture_depth_2d;
@group(0) @binding(8) var tG:texture_2d_array<f32>; // ground: 0 asphalt 1 stony soil 2 rock wall 3 dead grass 4 cracked rock 5 gravel 6 smoother asphalt
@group(0) @binding(9) var tGN:texture_2d_array<f32>; // the same, their relief. 7 = waves: slope x, slope y, height. 8 = distance to the shore
@group(0) @binding(10) var tSkyD:texture_2d<f32>; @group(0) @binding(11) var shN:texture_depth_2d;
@group(0) @binding(12) var tCl:texture_2d_array<f32>; @group(0) @binding(13) var tClN:texture_2d_array<f32>; // the big rock scans
@group(0) @binding(15) var tProp:texture_2d_array<f32>; @group(0) @binding(16) var tPropN:texture_2d_array<f32>;
@group(0) @binding(17) var tArt:texture_2d_array<f32>; // 0 shirt print, then relief and colour of jeans, canvas trousers and arms (bl/skinmaps.py)
@group(0) @binding(18) var tTree:texture_2d_array<f32>; @group(0) @binding(19) var tTreeN:texture_2d_array<f32>; // sheets of scanned leaves: colour and cover, then relief x y, openness, leaf or bark
const PI=3.14159265;
fn sat(x:f32)->f32{return clamp(x,0.,1.);}
fn h21(p:vec2f)->f32{var q=fract(p*vec2f(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
fn vn2(p:vec2f)->f32{let i=floor(p);var f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2f(1,0)),f.x),mix(h21(i+vec2f(0,1)),h21(i+vec2f(1,1)),f.x),f.y);}
fn fb2(p0:vec2f)->f32{var p=p0;var s=0.;var a=.5;for(var i=0;i<4;i++){s+=a*vn2(p);p=p*2.03+17.;a*=.5;}return s;}
fn ign(p:vec2f)->f32{return fract(52.9829189*fract(dot(p,vec2f(.06711056,.00583715))));}
fn noiseT(p:vec2f)->f32{let q=vec2u(p)&vec2u(63u);let i=q.y*64u+q.x;let w=F.bn[i>>4u][(i>>2u)&3u];return fract((f32((w>>((i&3u)*8u))&255u)+.5)/256.+.61803399*f32(u32(F.t.w)%64u));} // each pixel walks evenly through its range, so a few frames together leave no pattern
fn sph(d:vec3f)->vec2f{return vec2f(fract(atan2(d.x,d.y)/(2.*PI)),0);}
fn sky(d:vec3f)->vec3f{let el=asin(clamp(d.z,-1.,1.));return textureSampleLevel(skyT,sW,vec2f(sph(d).x,.5+.5*sign(el)*sqrt(abs(el)/(PI*.5))),0.).rgb;}
var<private> stn:i32=0;
fn near_(x:f32,j:f32){stn=clamp(i32(floor(x+j)),0,i32(F.brd.y)-1);}
fn env(d:vec3f,l:i32)->vec3f{return textureSampleLevel(envT,sW,vec2f(sph(d).x,(f32(l)+clamp(.5+asin(clamp(d.z,-1.,1.))/PI,.02,.98))/6.),stn,0.).rgb;}
fn envR(d:vec3f,r:f32)->vec3f{let x=1.+clamp(r,0.,1.)*4.;let i=i32(floor(min(x,4.999)));return mix(env(d,i),env(d,min(i+1,5)),fract(min(x,4.999)));}
fn fog(c:vec3f,P:vec3f)->vec3f{let v=P-F.cam.xyz;let d=length(v);let dir=v/max(d,1e-3);let low=mix(1.,1.9,smoothstep(40.,-150.,P.z)*smoothstep(300.,1500.,d));let to=sat(dot(dir.xy,F.sun.xy)/max(length(dir.xy)*length(F.sun.xy),1e-4));let g=to*to*to;let hi=smoothstep(-149.,-125.,P.z);let e=mix(vec3f(5.2e-5,6.6e-5,9.5e-5),vec3f(5.6e-5,6.5e-5,8.0e-5),hi)*1.5*low*d*mix(1.,mix(.40,.78,g),hi*(1.-smoothstep(900.,5500.,d)))*(1.-.62*smoothstep(.30,.95,dot(dir.xy,F.sun.xy)/max(length(dir.xy)*length(F.sun.xy),1e-4)));let k=1.-exp(-e);var hz=sky(normalize(vec3f(dir.xy,max(dir.z,.015))));let land=hi*smoothstep(150.,900.,d);hz=mix(hz,dot(hz,vec3f(.2126,.7152,.0722))*vec3f(.90,1.,1.17)*mix(1.,1.25,sat(dot(dir.xy,F.sun.xy)*1.5)),land*(.66-.34*g));return mix(c,mix(hz,dot(hz,vec3f(.2126,.7152,.0722))*vec3f(1.02,1.,.94),.80*g)*(1.-.32*g),k);}
fn D_ggx(nh:f32,a:f32)->f32{let a2=a*a;let d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
fn V_ggx(nl:f32,nv:f32,a:f32)->f32{let a2=a*a;return .5/max(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2),1e-5);}
fn fres(f0:vec3f,u:f32)->vec3f{return f0+(1.-f0)*pow(1.-u,5.);}
fn envB(f0:vec3f,r:f32,nv:f32)->vec3f{let c0=vec4f(-1.,-.0275,-.572,.022);let c1=vec4f(1.,.0425,1.04,-.04);let q=r*c0+c1;let a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;let ab=vec2f(-1.04,1.04)*a+q.zw;return f0*ab.x+ab.y;}
fn rot2(a:f32)->mat2x2f{let c=cos(a);let s=sin(a);return mat2x2f(c,s,-s,c);}
const PD=array<vec2f,12>(vec2f(-.326,-.406),vec2f(-.840,-.074),vec2f(-.696,.457),vec2f(-.203,.621),vec2f(.962,-.195),vec2f(.473,-.480),vec2f(.519,.767),vec2f(.185,-.893),vec2f(.507,.064),vec2f(.896,.412),vec2f(-.322,-.933),vec2f(-.792,-.598));
// rider's shadow: softens with distance from the caster, as the real sun's does. y = metres of blocker behind the surface
var<private> soft_:f32=.0021;
fn shadowR(P:vec3f,N:vec3f,px:vec2f)->vec2f{let nl=dot(N,F.sun.xyz);let P1=vec4f(P+N*(.004+.010*(1.-sat(nl))),1.);
 // the map holds two views side by side, one round each rider
 for(var k=0;k<2;k++){var q:vec4f;if(k==0){q=F.sunR*P1;}else{q=F.sunR2*P1;}if(any(abs(q.xy)>vec2f(.99))||q.z>1.){continue;}let uv=vec2f((q.x*.5+.5+abs(F.who.x-f32(k)))*.5,q.y*-.5+.5);let R=rot2(noiseT(px)*6.283);let S=vec2f(.5,1.)/F.sunS.zw;var bz=0.;var bn=0.;let dim=vec2f(textureDimensions(shR));
  for(var i=0;i<12;i++){let o=R*PD[i]*min(.035,.012+q.z*F.sunS.y*.004)*S;let z=textureLoad(shR,vec2i(clamp((uv+o)*dim,vec2f(0.),dim-1.)),0);if(z<q.z-.0002){bz+=z;bn+=1.;}}
  if(bn<.5){continue;}bz/=bn;let dist=(q.z-bz)*F.sunS.y;let rad=clamp(dist*.0047,soft_,.09)*S;var s=0.;for(var i=0;i<12;i++){s+=textureSampleCompareLevel(shR,sC,uv+R*PD[i]*rad,q.z-.0002);}return vec2f(s/12.,dist);}
 return vec2f(1.,0.);}
// sun on the still world: a fine shadow map close to the rider, a wide one round that, the traced value stored in the ground further off.
// the sun is half a degree wide, so a tree forty metres away throws a soft shade and a stone beside the wheel a sharp one. edge*: x = how wide the soft edge is here, from how far off the thing is
// that stands in the light. yz = how the ground runs on in the light's own frame, so that a wide look doesn't take the ground itself for something in the way
fn tilt(M:mat4x4f,N:vec3f,deep:f32)->vec2f{return vec2f(dot(N,normalize(vec3f(M[0][0],M[1][0],M[2][0]))),-dot(N,normalize(vec3f(M[0][1],M[1][1],M[2][1]))))/(max(dot(N,F.sun.xyz),.11)*deep);}
fn edgeF(P:vec3f,N:vec3f,j:f32)->vec3f{let v=P-F.cam.xyz;let q=F.sunW*vec4f(P+N*.05,1.);if(dot(v,v)>4900.||max(abs(q.x),abs(q.y))>.985||q.z>1.||q.z<0.){return vec3f(.1,0.,0.);}let g=tilt(F.sunW,N,320.);let uv=q.xy*vec2f(.5,-.5)+.5;let R=rot2(j*6.283);var b=vec2f(0.);
 for(var i=0;i<4;i++){let p=(R*PD[i*3])*.28;let z=textureLoad(shW,vec2i(clamp((uv+p*F.shw.xy/.11)*2048.,vec2f(0.),vec2f(2047.))),0);let f=q.z+dot(p,g)-F.shw.z;if(z<f){b+=vec2f(f-z,1.);}}return vec3f(select(.10,clamp(b.x/max(b.y,1.)*1.8,.05,.30),b.y>.5),g);}
fn edgeN(P:vec3f,N:vec3f,j:f32)->vec3f{if(F.shn.w<.5){return vec3f(0.);}let q=F.sunN*vec4f(P+N*.010,1.);if(max(abs(q.x),abs(q.y))>.985||q.z>1.||q.z<0.){return vec3f(.024,0.,0.);}let g=tilt(F.sunN,N,90.);let uv=q.xy*vec2f(.5,-.5)+.5;let R=rot2(j*6.283);var b=vec2f(0.);
 for(var i=0;i<4;i++){let p=(R*PD[i*3])*.07;let z=textureLoad(shN,vec2i(clamp((uv+p*F.shn.xy/vec2f(.024,.020))*2048.,vec2f(0.),vec2f(2047.))),0);let f=q.z+dot(p,g)-F.shn.z;if(z<f){b+=vec2f(f-z,1.);}}return vec3f(select(.024,clamp(b.x/max(b.y,1.)*.5,.014,.085),b.y>.5),g);}
fn shadowN(P:vec3f,N:vec3f,j:f32,n:i32,h:vec3f)->f32{if(F.shn.w<.5){return 1.;}let q=F.sunN*vec4f(P+N*.010,1.);let e=max(abs(q.x),abs(q.y));if(e>.985||q.z>1.||q.z<0.){return 1.;}let uv=q.xy*vec2f(.5,-.5)+.5;let R=rot2(j*6.283);var s=0.;for(var i=0;i<n;i++){let p=(R*PD[i*2])*h.x;s+=textureSampleCompareLevel(shN,sC,uv+p*F.shn.xy/vec2f(.024,.020),q.z+dot(p,h.yz)-F.shn.z);}return mix(s/f32(n),1.,smoothstep(.86,.985,e));}
fn shadowF(P:vec3f,N:vec3f,j:f32,n:i32,far:f32,h:vec3f)->f32{let q=F.sunW*vec4f(P+N*.05,1.);let e=max(abs(q.x),abs(q.y));if(e>.985||q.z>1.||q.z<0.){return far;}let uv=q.xy*vec2f(.5,-.5)+.5;let R=rot2(j*6.283);var s=0.;for(var i=0;i<n;i++){let p=(R*PD[i])*h.x;s+=textureSampleCompareLevel(shW,sC,uv+p*F.shw.xy/.11,q.z+dot(p,h.yz)-F.shw.z);}return mix(s/f32(n),far,smoothstep(.90,.985,e));}
fn shadowW(P:vec3f,N:vec3f,j:f32,n:i32,far:f32)->f32{let s=shadowF(P,N,j,n,far,edgeF(P,N,j));if(s<.004){return s;}return s*shadowN(P,N,j,5,edgeN(P,N,j));}
// ---------- traffic: a car as two boxes, for its shadow and for the dark ground under it
fn carP(i:i32,d:vec3f)->vec3f{let a=F.carA[i].w;let s=sin(a);let c=cos(a);let y=d.x*s+d.y*c;return vec3f(d.x*c-d.y*s,y,d.z+F.carC[i].w*y);}
fn slab(p:vec3f,l:vec3f,lo:vec3f,hi:vec3f)->f32{let a=(lo-p)/l;let b=(hi-p)/l;let m=min(a,b);let k=max(a,b);return select(0.,1.,min(min(k.x,k.y),k.z)>max(max(max(m.x,m.y),m.z),0.));}
fn carNear(i:i32,P:vec3f)->bool{let a=F.carA[i];let d=P.xy-a.xy;return a.z>-9e3&&dot(d,d)<340.;}
// does the way to the sun come by this car at all
fn carWay(i:i32,P:vec3f)->bool{if(!carNear(i,P)){return false;}let d=F.carA[i].xyz+vec3f(0.,0.,.65)-P;let t=dot(d,F.sun.xyz);return t>-2.7&&dot(d,d)-t*t<7.;}
// the soft edge of a car's shadow, worked out from how far the ray runs through its two boxes: no grain, whatever the angle. the boxes grow with the distance to the car, so that the middle of the edge lies where a sharp one would
fn chord(p:vec3f,l:vec3f,lo:vec3f,hi:vec3f,e:f32)->f32{let a=(lo-e-p)/l;let b=(hi+e-p)/l;let m=min(a,b);let k=max(a,b);return max(min(min(k.x,k.y),k.z)-max(max(max(m.x,m.y),m.z),0.),0.);}
// the lesser of two, with the corner between them rounded over k
fn smn(a:f32,b:f32,k:f32)->f32{let h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
// the same way through the body, whose edges are all round
fn chordR(p:vec3f,l:vec3f,lo:vec3f,hi:vec3f,e:f32)->f32{let a=(lo-e-p)/l;let b=(hi+e-p)/l;let m=min(a,b);let k=max(a,b);return max(smn(smn(k.x,k.y,.55),k.z,.55)-max(-smn(smn(-m.x,-m.y,.55),-m.z,.55),0.),0.);}
// the cabin leans in on all sides, a surfboard lies on its roof, and a sun this low shines through between floor and road past the four wheels
fn cabin(p:vec3f,l:vec3f,e:f32)->f32{var a=-99.;var b=99.;let N=array<vec4f,6>(vec4f(.969,0.,.247,1.003),vec4f(-.969,0.,.247,1.003),vec4f(0.,.479,.878,1.383),vec4f(0.,-.796,.605,2.371),vec4f(0.,0.,1.,1.398),vec4f(0.,0.,-1.,-.90));
 for(var i=0;i<6;i++){let n=N[i];let k=dot(n.xyz,l);let t=(n.w+e-dot(n.xyz,p))/select(min(k,-1e-5),max(k,1e-5),k>0.);if(k>0.){b=smn(b,t,.35);}else{a=-smn(-a,-t,.35);}}return max(b-max(a,0.),0.);}
fn carS(P:vec3f)->f32{var v=1.;for(var i=0;i<3;i++){if(!carWay(i,P)){continue;}let p=carP(i,P-F.carA[i].xyz);let l=carP(i,F.sun.xyz);let e=.0065*max(dot(vec3f(0.,0.,.65)-p,l),0.)+.002;
  var q=chordR(p,l,vec3f(-.85,-2.29,.15),vec3f(.85,2.31,.92),e)+cabin(p,l,e);for(var k=0;k<4;k++){let s=select(-1.,1.,(k&1)==1);let y=select(-1.32,1.36,k>1);q+=chord(p,l,vec3f(s*.735-.085,y-.27,-.05),vec3f(s*.735+.085,y+.27,.55),e);}
  v*=1.-smoothstep(0.,e*7.,q);let t=(1.52-p.z)/l.z;let h=length((p.xy+l.xy*t-vec2f(0.,-.62))/vec2f(.262,1.24));let w=e*5.+.03;v*=1.-smoothstep(1.+w,1.-w,h)*step(0.,t)*min(1.,.05/e);}return v;}
// how much of the sky a fallen body takes from the ground beneath it, ball by ball
// the fallen rider's trunk as one round bar from hips to shoulders: under the hollow of the waist a sun this low would shine through, where cloth and flesh in truth close the gap
fn bodS(P:vec3f)->f32{if(F.bod[0].w<=0.){return 1.;}let a=F.bod[0].xyz;let w=P-a;if(dot(w,w)>16.){return 1.;}let v=F.bod[1].xyz-a;let L=F.sun.xyz;let B=dot(L,v);let C=dot(v,v);let D=dot(L,w);let E=dot(v,w);let k=clamp((E-B*D)/max(C-B*B,1e-4),-.45,1.);let q=a+v*k-P;let t=dot(q,L);return mix(1.,smoothstep(.10,.15,length(q-L*t)),step(0.,t));}
fn bodAO(P:vec3f,N:vec3f)->f32{if(F.bod[0].w<=0.){return 1.;}let q=P-F.bod[0].xyz;if(dot(q,q)>9.){return 1.;}var v=1.;for(var i=0;i<6;i++){let b=F.bod[i];let d=b.xyz-P;let l=dot(d,d)+1e-4;let r2=b.w*b.w;v*=1.-.92*sat(dot(N,d)/sqrt(l)*.75+.25)*min(r2*1.7/l,1.);}
 for(var i=0;i<8;i++){let b=F.bdy[i];let d=b.xyz-P;let l=dot(d,d)+1e-4;v*=1.-.86*sat(dot(N,d)/sqrt(l)*.75+.25)*min(b.w*b.w*1.7/l,1.);}return v;}
// how much sun and sky the stones and cones on the road take from the ground
fn looS(P:vec3f)->f32{let R=F.loo.w;if(R<=0.){return 1.;}let L=F.sun.xyz;let g=F.loo.xyz-P;let t0=dot(g,L);if(t0<-R||length(g-L*t0)>R){return 1.;}var v=1.;
 for(var i=0;i<12;i++){let b=F.lo[i];if(b.w==0.){break;}let w=b.xyz-P;if(b.w<0.){let t=dot(w.xy,L.xy)/dot(L.xy,L.xy);let h=(P.z+L.z*t-b.z)/.72+.5;let d=abs(w.x*L.y-w.y*L.x)/length(L.xy);let e=.006+max(t,0.)*.0055;let r=select(mix(.150,.028,h),.19,h<.045);v*=1.-(1.-smoothstep(r-e,r+e,d))*step(.02,t)*(1.-smoothstep(.98-e,1.+e,h));continue;}
  let t=dot(w,L);let q=w-L*t;let d=length(q);let e=.006+max(t,0.)*.0055;let a=atan2(q.z,dot(q.xy,vec2f(L.y,-L.x)));let r=b.w*(1.02+.09*sin(a*3.+f32(i)*2.)+.05*sin(a*5.+f32(i)*4.));v*=1.-(1.-smoothstep(r-e,r+e,d))*smoothstep(-.5,.1,t/b.w);}return v;}
fn looAO(P:vec3f,N:vec3f)->f32{if(F.loo.w<=0.){return 1.;}let g=P-F.loo.xyz;if(dot(g,g)>(F.loo.w+1.2)*(F.loo.w+1.2)){return 1.;}var v=1.;for(var i=0;i<12;i++){let b=F.lo[i];if(b.w==0.){break;}if(b.w<0.){let d=max(length(P.xy-b.xy)-.17,0.);v*=1.-.45*exp(-d*d/.008);continue;}let d=b.xyz-P;let l=dot(d,d)+1e-4;v*=1.-.85*sat(dot(N,d)/sqrt(l)*.7+.3)*min(b.w*b.w*1.35/l,1.);}return v;}
fn carAO(P:vec3f)->f32{var v=1.;for(var i=0;i<3;i++){if(!carNear(i,P)){continue;}let p=carP(i,P-F.carA[i].xyz);let h=max(.21-p.z,.05);let q=abs(p.xy)-vec2f(.70,1.33);let w=length(vec2f(max(abs(q.x)-.09,0.),max(abs(q.y)-.13,0.))); // the floor a hand's breadth above the road, and the four places where the tyres stand
  v*=(1.-.97*edge2(p.x,h,.84)*edge2(p.y,h,2.15))*(1.-.75*exp(-w*w/.006));let u=max(length(max(abs(p.xy)-vec2f(.80,2.1),vec2f(0.))),0.);v*=1.-.30*exp(-u*u/.45);}return v;}
// ---------- soft light and the shade bodies throw into it
// what a surface facing n gets of the light traced round him (k 0), the other rider (1) or a car (2 to 4)
fn soft(k:u32,P:vec3f,n:vec3f)->vec3f{let o=k*12u;let q=n*n;let x=o+select(1u,0u,n.x>0.);let y=o+select(3u,2u,n.y>0.);let z=o+select(5u,4u,n.z>0.);let h=sat((P.z-F.prb[o].w)*F.prb[o+1u].w);
 return mix(F.prb[x].rgb*q.x+F.prb[y].rgb*q.y+F.prb[z].rgb*q.z,F.prb[x+6u].rgb*q.x+F.prb[y+6u].rgb*q.y+F.prb[z+6u].rgb*q.z,h);}
// the same as it falls on a rider: what turns toward the bright side stands out from what turns away, as far as the place's own light says (its mean is kept in the picture's data), so that back, waist and sleeve have form in shade
// sky blue counts half, as on the road; what road and lit banks throw back keeps its warmth
// the bright ground just ahead and beside him, finer than the traced points can hold, comes on top from below: faint on shin, forearm and chin
// 1 where hardly any light gets down to him, as between the walls of a gorge, 0 in shade under an open sky. GLOOM: where it begins. the darkest place on the coast has .086. main.js puts in what the run says
const GLOOM=.084;
fn deep(k:u32)->f32{return smoothstep(GLOOM,.060,F.prb[k*12u+3u].w);}
fn lit(k:u32,P:vec3f,n:vec3f)->vec3f{let e=soft(k,P,n)+F.prb[k*12u+11u].rgb*vec3f(1.15,1.,.8)*1.5*pow(sat(.62-.62*n.z),1.5);let l=dot(e,vec3f(.2126,.7152,.0722));let warm=smoothstep(-.05,.35,(e.r-e.b)/max(e.r,1e-5));
 return mix(e,l*vec3f(1.10,.955,1.),mix(.42,0.,warm))*mix(clamp(pow(l/max(F.prb[k*12u+3u].w,1e-5),1.15),.42,2.0),1.,.7*deep(k));}
// what a bar with round ends leaves of the light at a point. b.w: its length squared. x: of an even sky, taken as a ball at the bar's nearest place, more the longer it is
// y: of the bright part of the sky in direction K, sharp where the bar touches, wide and faint far below it
fn barL(P:vec3f,N:vec3f,K:vec3f,a:vec4f,b:vec4f)->vec2f{let v=b.xyz-a.xyz;let w=P-a.xyz;let C=b.w;let E=dot(v,w);let r=a.w;let d=v*sat(E/C)-w;let l2=dot(d,d)+1e-6;let l=sqrt(l2);
 let B=dot(K,v);let q=v*sat((E-B*dot(K,w))/max(C-B*B,1e-4))-w;let t=dot(q,K);let s=max(t,0.)*.42+.004;let e=q-K*t;
 return 1.-vec2f(min(r/l*sqrt((r*r+.25*C)/(l2+.25*C)),1.)*sat((dot(d,N)+r*.4)/(l+r*.4)),min(1.,r/s)*(1.-smoothstep(max(r-s,0.),r+s,sqrt(dot(e,e))))*sat(t/(1.3*r)+.77));}
fn edge2(x:f32,h:f32,w:f32)->f32{let a=w-x;let b=w+x;return .5*(a/sqrt(a*a+h*h)+b/sqrt(b*b+h*h));}
// where a wheel stands on the road neither sun nor sky gets in: black at the line it touches, gone a hand's breadth away. under() leaves it here
var<private> touch_:f32=1.;
// what is left of the soft light on the ground under and beside a rider
fn under(P:vec3f,N:vec3f)->f32{var o=1.;for(var k=0u;k<2u;k++){let c=F.rnd[k];let g=P-c.xyz;let gg=dot(g,g);if(c.w<=0.||gg>c.w*c.w){continue;}let K=F.key[k];var s=1.;var u=1.;let i0=k*36u;
  let D=F.dck[k*4u];let nr=dot(P-D.xyz,P-D.xyz)<.9;let bn=select(14u,18u,nr); // wheels and board shade the ground right round them only
  for(var i=0u;i<bn;i++){let q=barL(P,N,K.xyz,F.bar[i0+i*2u],F.bar[i0+i*2u+1u]);s*=q.x;u*=q.y;}
  if(nr){for(var i=14u;i<18u;i++){let a=F.bar[i0+i*2u];let b=F.bar[i0+i*2u+1u];let d=b.xyz-a.xyz;let w=P-a.xyz;let q=w-d*sat(dot(w,d)/b.w);let x=dot(q,q)-a.w*a.w;if(x<.02){touch_*=(1.-.90*exp(-max(x,0.)/.00045))*(1.-.45*exp(-max(x,0.)/.0042));}}
  let X=F.dck[k*4u+1u];let Y=F.dck[k*4u+2u];let Z=F.dck[k*4u+3u].xyz;let d=P-D.xyz;let x=dot(d,X.xyz);let y=dot(d,Y.xyz);let h=max(abs(dot(d,Z)),.004);s*=1.-edge2(x,h,X.w)*edge2(y,h,Y.w);
  let kz=dot(K.xyz,Z);let t=-dot(d,Z)/select(min(kz,-.05),max(kz,.05),kz>0.);let e=max(t,0.)*.42+.004;let qx=abs(x+dot(K.xyz,X.xyz)*t);let qy=abs(y+dot(K.xyz,Y.xyz)*t);u*=1.-min(1.,X.w*1.3/e)*smoothstep(-e,e,X.w-qx)*smoothstep(-e,e,Y.w-qy)*step(0.,t);}
  o*=mix(1.,mix(s,u,K.w),smoothstep(c.w,c.w-.45,sqrt(gg)));}return o;}
// how much sun still gets under someone who lies on the ground: where his soft shade is deepest, flesh and cloth press on it and close the gap that bones and mesh leave
fn pressed(ao:f32)->f32{return select(1.,smoothstep(.06,.42,ao),F.bod[0].w>0.);}
// the same between the parts of one body. own: the bars this place itself belongs to
// x: of the whole sky, y: of its bright part
fn among(k:u32,P:vec3f,N:vec3f,own:u32)->vec2f{var s=1.;var u=1.;let K=F.key[k].xyz;for(var i=0u;i<14u;i++){if(((own>>i)&1u)==1u){continue;}let q=barL(P,N,K,F.bar[k*36u+i*2u],F.bar[k*36u+i*2u+1u]);s*=q.x;u*=q.y;}return vec2f(s,u);}
struct Mat{alb:vec3f,rough:f32,f0:vec3f,sheen:vec3f,sr:f32,coat:f32,tr:vec3f,occ:f32};
fn sunSpec(N:vec3f,V:vec3f,L:vec3f,r:f32,f0:vec3f)->vec3f{let H=normalize(V+L);let nl=sat(dot(N,L));let nv=max(abs(dot(N,V)),1e-3);let nh=sat(dot(N,H));let a=max(r*r,.002);return fres(f0,sat(dot(V,H)))*min(D_ggx(nh,a),4000.)*V_ggx(nl,nv,a)*nl;}
`;
export const SKIN=/*wgsl*/`
struct U{n:u32,ncl:u32,kp:u32,kl:u32,kw:u32,oc:u32,ob:u32,on:u32,od:u32,ns:u32,x:u32,y:u32}; // kw parts of the crease field: their amounts start at dyn[oc], their shapes at bP[ob]. the net that moves the shirt (cloth.js): which of its points move each of the first ns points, from bP[on]. from dyn[od] on two for each point of it: how far it is off and how loose it hangs, and where the stored shape has it
@group(0) @binding(0) var<uniform> U_:U;
@group(0) @binding(1) var<storage,read> rest:array<vec4f>;   // xyz, part
@group(0) @binding(2) var<storage,read> bind_:array<vec4u>;  // bone ids, weights packed, then the two directions of the cloth at this point
@group(0) @binding(3) var<storage,read> bP:array<u32>;
@group(0) @binding(4) var<storage,read> bL:array<u32>;
@group(0) @binding(5) var<storage,read> mL:array<vec4f>;
@group(0) @binding(6) var<storage,read> dyn:array<vec4f>;    // coefP (kp/4), coefL (kl/4), then dual quats 2 per bone
@group(0) @binding(7) var<storage,read_write> pos:array<vec4f>;
@group(0) @binding(8) var<storage,read_write> prt:array<vec4f>;
fn rq(q:vec4f,v:vec3f)->vec3f{return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g:vec3u){let i=g.x;if(i>=U_.n){return;}
 var v=rest[i].xyz;
 if(i<U_.ncl){let g4=U_.kp/4u;for(var k=0u;k<g4;k++){let c=dyn[k];let o=i*g4*3u+k*3u;let a=unpack4x8snorm(bP[o])*127.;let b=unpack4x8snorm(bP[o+1u])*127.;let d=unpack4x8snorm(bP[o+2u])*127.;
  v+=c.x*a.xyz+c.y*vec3f(a.w,b.xy)+c.z*vec3f(b.zw,d.x)+c.w*d.yzw;}}
 let pt=rest[i].w;if(pt<1.5||(pt>10.5&&pt<13.5)){let h=rest[i].z;let k=smoothstep(.64,.84,h)*(1.-smoothstep(.97,1.14,h));v.x*=1.-.075*k;v.y-=.07*k*max(v.y,0.);}
 // in a fall legs come to stand apart. the seam between them is pulled up then, where bones alone would leave it hanging like a bag
 {let f=dyn[U_.oc+U_.kw/4u];if(f.w>0.&&pt>.5&&pt<1.5){let R=rest[i].xyz;v.z+=f.w*.085*smoothstep(.115,.02,abs(R.x))*smoothstep(.90,.80,R.z)*smoothstep(.58,.70,R.z);}}
 // a fall raises and turns the arms farther than the sleeves were made for. there the arm is a little thinner under its sleeve, so that it doesn't come through near the hem
 {if(dyn[U_.oc+U_.kw/4u].z>0.&&pt>4.5&&pt<5.5&&abs(rest[i].x)>.19){let R=rest[i].xyz;let ax=vec3f(sign(R.x)*.6575,.007,-.7533);let q=R-vec3f(sign(R.x)*.198,-.0177,1.387);let al=dot(q,ax);if(al>-.05&&al<.19){v-=(q-ax*al)*.16*smoothstep(.188,.110,al);}}}
 // the sock's leg is as wide as the trousers over it, and came through as a pale patch on the calf. above the hem it is drawn in
 if(pt>1.5&&pt<2.5){let R=rest[i].xyz;let c=vec2f(sign(R.x)*mix(.192,.183,smoothstep(.10,.21,R.z)),-.008);v=vec3f(mix(v.xy,c,.30*smoothstep(.112,.16,R.z)),v.z);}
 // the wind of the ride runs down the back of the shirt in small waves, wider toward the hem and the sleeves' ends. it also fills the shirt a little
 // the net that moves the shirt: how far it is off here, and how loosely the cloth hangs. a detail of the stored shape stands a tenth as high where the cloth hangs loose, or a low sun draws it as sharp crumples along flank and hem, and only as far as the net allows
 var off=vec4f(0.);var mid=vec4f(0.);if(i<U_.ns){let o=U_.on+i*8u;for(var k=0u;k<8u;k++){let s=16u*(k&1u);let j=U_.od+2u*((bP[o+k/2u]>>s)&65535u);let w=f32(bitcast<i32>(bP[o+4u+k/2u]<<(16u-s))>>16u)/16384.;off+=dyn[j]*w;mid+=dyn[j+1u]*w;}}
 let wf=dyn[U_.oc+U_.kw/4u];var crisp=1.;
 // where it hangs loose, small waves run down over it with the air, in patches: 2 mm high on the back, 5 at the hem and the sleeves' ends. higher than that their slopes catch a low sun, burn out the print and look like film. the wide folds come from the net
 if(i<U_.ns&&off.w>.01){let R=rest[i].xyz;let sl=smoothstep(.215,.27,abs(R.x));let sx=sign(R.x);let ax=vec3f(sx*.6575,.007,-.7533);let q=R-vec3f(sx*.198,-.0177,1.387);let al=dot(q,ax);let out=normalize(mix(vec3f(R.x*.55,R.y+.01,0.),q-ax*al,sl)+vec3f(1e-5));
  let u=mix(-R.z,al,sl);let a=mix(R.x,atan2(out.y,out.z)*.06,sl);let S=wf.x;let gust=smoothstep(-.35,.9,sin((u-S)*23.+a*13.+1.7*sin(a*21.+S*5.))*.6+sin((u-S*.8)*14.-a*29.+2.)*.4);crisp=1.-.35*off.w;
  let z=(u-S*.52)*74.+a*21.+1.9*sin(a*33.+u*9.);let y=(u-S*.45)*86.-a*37.+1.6*sin(a*27.-u*15.+S*3.);let end=mix(smoothstep(.93,.84,R.z),smoothstep(.13,.235,al),sl);
  v+=out*off.w*(1.5-.6*off.w)*gust*((.0020+.0035*end)*(sin(z)+.35)+(.0008+.0014*end)*sin(y));}
 if(U_.ns==0u&&pt<.5&&wf.y>0.){let R=rest[i].xyz;let sl=smoothstep(.215,.27,abs(R.x));let sx=sign(R.x);let ax=vec3f(sx*.6575,.007,-.7533);let q=R-vec3f(sx*.198,-.0177,1.387);let al=dot(q,ax);
  let out=normalize(mix(vec3f(R.x*.55,R.y+.01,0.),q-ax*al,sl)+vec3f(1e-5));let loose=mix(mix(.35,1.,smoothstep(1.36,.98,R.z))*mix(.40,1.,smoothstep(-.06,.05,R.y))*smoothstep(1.42,1.33,R.z),smoothstep(.03,.20,al),sl);
  let u=mix(R.z,-al,sl);let a=mix(R.x,atan2(out.y,out.z)*.06,sl);let t=wf.x;let g=.55+.45*sin(t*3.1+a*9.)*sin(t*1.7+2.);
  let w=sin(u*33.+a*11.+t*21.)*.62+sin(u*52.-a*17.+t*29.+1.3)*.26+sin(u*19.+a*27.+t*13.+4.)*.40;let ruck=mix(smoothstep(.90,1.06,R.z),1.,sl);v+=out*wf.y*loose*ruck*mix(1.,.42,sl)*(.0025+.0046*g*(w+.55));
  // the air that runs in at neck and sleeves lifts the back off him between the shoulder blades and the hem: a flat bag that breathes and leans from side to side
  let bag=(1.-sl)*smoothstep(1.34,1.17,R.z)*mix(.55,1.,smoothstep(.93,1.06,R.z))*smoothstep(.015,.085,R.y)*smoothstep(.185,.07,abs(R.x));v+=out*wf.y*bag*.4*(.022+.007*sin(t*5.3+R.x*9.)+.006*sin(t*8.9-R.z*17.+1.)+.004*sin(t*14.1+R.x*23.));
  // the hem at the back and the ends of the sleeves are free, so they snap: faster and wider, and only outward, never into what lies under them
  let fr=mix(smoothstep(.985,.85,R.z)*mix(.30,1.,smoothstep(-.05,.04,R.y)),smoothstep(.10,.235,al)*.62,sl);v+=out*wf.y*fr*fr*(.003+.021*g*(.5+.5*sin(u*46.+a*15.+t*57.+1.8*sin(a*31.+t*8.3))));}
 let o1=U_.kp/4u;var l=mL[i];for(var k=0u;k<U_.kl;k++){l+=dyn[o1+k/4u][k%4u]*unpack4x8snorm(bL[i*U_.kl+k])*127.;}
 let o2=o1+U_.kl/4u;let bi=unpack4xU8(bind_[i].x);let bw=unpack4x8unorm(bind_[i].y);let q0=dyn[o2+bi.x*2u];let falls=dyn[U_.oc+U_.kw/4u].z>0.;var r=vec4f(0.);var d=vec4f(0.);
 for(var k=0u;k<4u;k++){let w0=bw[k];if(w0==0.){continue;}let q=dyn[o2+bi[k]*2u];let w=select(-w0,w0,dot(q,q0)>=0.||falls);r+=q*w;d+=dyn[o2+bi[k]*2u+1u]*w;}
 let n=1./length(r);r*=n;d*=n;d-=r*dot(r,d);
 var soil=0.;if(falls){let o4=U_.oc+U_.kw/4u+1u;for(var k=0u;k<4u;k++){soil+=bw[k]*dyn[o4+bi[k]/4u][bi[k]%4u];}}
 var p=rq(r,v)+2.*(r.w*d.xyz-d.w*r.xyz+cross(r.xyz,d.xyz));if(i<U_.ns){let e=(p-mid.xyz)*mix(1.,.1,smoothstep(.05,.45,off.w));p=mid.xyz+off.xyz+e*min(1.,(.014+mid.w*(1.-smoothstep(.006,.045,length(off.xyz))))/max(length(e),1e-5));}
 pos[i]=vec4f(p,soil);prt[i]=vec4f(rq(r,l.yzw),l.x);
 // creases finer than the mesh: slope times d d^T, d being the way the cloth is squeezed here, as the six numbers of a symmetric matrix over the body at rest
 if(i<U_.ncl){var w=mL[U_.n+i].xyz;let g4=U_.kw/4u;for(var k=0u;k<g4;k++){let c=dyn[U_.oc+k];let o=U_.ob+i*g4*3u+k*3u;let a=unpack4x8snorm(bP[o])*127.;let b=unpack4x8snorm(bP[o+1u])*127.;let d=unpack4x8snorm(bP[o+2u])*127.;w+=c.x*a.xyz+c.y*vec3f(a.w,b.xy)+c.z*vec3f(b.zw,d.x)+c.w*d.yzw;}
  w*=crisp;let s=unpack4x8snorm(bind_[i].z).xyz;let t=unpack4x8snorm(bind_[i].w).xyz;prt[U_.n+i]=vec4f(w.x*s*s+2.*w.y*s*t+w.z*t*t,0.);prt[U_.n+U_.ncl+i]=vec4f(w.x*s.xxy*s.yzz+w.y*(s.xxy*t.yzz+t.xxy*s.yzz)+w.z*t.xxy*t.yzz,0.);}}`;
export const NORM=/*wgsl*/`
@group(0) @binding(0) var<storage,read> pos:array<vec4f>;@group(0) @binding(1) var<storage,read> off:array<u32>;@group(0) @binding(2) var<storage,read> adj:array<u32>;@group(0) @binding(3) var<storage,read_write> nor:array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g:vec3u){let i=g.x;if(i+1u>=arrayLength(&off)){return;}let p=pos[i].xyz;var n=vec3f(0.);var c=vec3f(0.);var e=0.;var m=0.;for(var k=off[i];k<off[i+1u];k++){let a=pos[adj[2u*k]].xyz-p;let b=pos[adj[2u*k+1u]].xyz-p;n+=cross(a,b);c+=a+b;e+=dot(a,a)+dot(b,b);m+=2.;}
 // w: how hollow the surface is here, as a share of the mesh spacing. positive in a fold's valley
 let N=n/max(length(n),1e-12);nor[i]=vec4f(N,dot(c,N)/max(sqrt(e*m),1e-7));}`;
export const RIDER=/*wgsl*/`
@group(1) @binding(0) var<storage,read> pos:array<vec4f>;@group(1) @binding(1) var<storage,read> posP:array<vec4f>;@group(1) @binding(2) var<storage,read> nor:array<vec4f>;@group(1) @binding(3) var<storage,read> prt:array<vec4f>;@group(1) @binding(4) var<storage,read> rst:array<vec4f>;
@vertex fn vsS(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return F.sunR*(F.rm*vec4f(pos[i].xyz-nor[i].xyz*.0015,1.));}
struct VO{@builtin(position) p:vec4f,@location(0) w:vec3f,@location(1) n:vec3f,@location(2) l:vec4f,@location(3) r:vec3f,@location(4) c:vec4f,@location(5) q:vec4f,@location(6) @interpolate(flat) id:u32,@location(7) rn:vec3f,@location(8) wa:vec3f,@location(9) wb:vec3f,@location(10) oc:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->VO{var o:VO;let nv_=arrayLength(&pos);let nc_=(arrayLength(&prt)-nv_)/2u;o.wa=vec3f(0.);o.wb=vec3f(0.);if(i<nc_){o.wa=prt[nv_+i].xyz;o.wb=prt[nv_+nc_+i].xyz;}let P=F.rm*vec4f(pos[i].xyz,1.);o.p=F.vp*P;o.w=P.xyz;o.n=(F.rm*vec4f(nor[i].xyz,0.)).xyz;o.l=vec4f((F.rm*vec4f(prt[i].xyz,0.)).xyz,prt[i].w);o.r=rst[i].xyz;o.c=F.vpN*P;o.q=F.vpP*(F.rmP*vec4f(select(posP[i].xyz,pos[i].xyz,F.cU.w<0.),1.));o.id=u32(rst[i].w+.5);o.rn=vec3f(nor[i].w,pos[i].w,0.);
 // the other parts of him stand in the way of the soft light: an arm before the trunk, the knee over the board, the shoe on it. each place knows which bars (light.js) it is part of itself
 {let lf=o.r.x>0.;var own=0u;switch(o.id){case 0u:{own=select(3u,select(8u,4u,lf),abs(o.r.x)>.215&&o.r.z>1.1);}case 1u,12u,13u:{own=select(select(0xa00u,0x500u,lf),0x301u,o.r.z>.80);}case 2u:{own=select(0x2800u,0x1400u,lf);}case 3u,10u:{own=select(0xa0u,0x50u,lf);}case 4u:{own=3u;}case 5u,11u:{own=select(select(0xa8u,0x54u,lf),3u,abs(o.r.x)<.17);}default:{}}
  let bk=normalize(o.n);if(dot(bk,normalize(F.cam.xyz-o.w))<-.35){o.oc=vec2f(.45,.30);}else{o.oc=among(u32(F.who.y),o.w,bk,own);}}
 // belt and waistband count as three centimetres farther away than they are, so that they never show through the shirt lying on them. in a fall so does the skin under shirt and sleeves
 let bk=select(select(0.,.03*smoothstep(.82,.90,o.r.z),o.id==1u),.03,o.id==12u||o.id==13u)+select(0.,.055,o.id==11u)+select(0.,.03*smoothstep(.196,.176,dot(vec3f(abs(o.r.x),o.r.yz)-vec3f(.198,-.018,1.387),vec3f(.6556,.008,-.7550)))*smoothstep(.90,1.0,o.r.z)*smoothstep(1.52,1.47,o.r.z),o.id==5u&&F.bod[0].w>0.);o.p.z*=o.p.w/(o.p.w+bk);return o;}
struct FO{@location(0) c:vec4f,@location(1) v:vec4f};
fn bump(P:vec3f,N:vec3f,h:f32)->vec3f{let a=dpdx(P);let b=dpdy(P);let r1=cross(b,N);let r2=cross(N,a);let d=dot(a,r1);let g=sign(d)*(dpdx(h)*r1+dpdy(h)*r2);return normalize(abs(d)*N-g+N*1e-12);}
fn rbox(p:vec2f,b:vec2f,r:f32)->f32{let q=abs(p)-b+r;return length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)-r;}
fn cap(p:vec2f,a:vec2f,b:vec2f)->f32{let q=p-a;let e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.));}
var<private> hgt:f32=0.; // relief in metres, set by material()
// also from material(): how much print lies on the shirt, where it hangs as a single layer (sleeve ends, hem), how much hair stands here. dX, dY: the garment at rest from one dot to the next
var<private> band_:f32=0.; // on the ribbed collar, which is too thick for small folds
var<private> loose_:f32=1.; // 0 at a hem, where two layers sewn together lie flat, 1 a hand's breadth away from it
var<private> inside_:f32=0.; // 1 on the inside of the shirt, where the print hardly comes through
var<private> ink_:f32=0.;var<private> thin_:f32=0.;var<private> hair_:f32=0.;var<private> dX:vec3f;var<private> dY:vec3f;
// the arm at rest: elbow, along the forearm, towards the thumb, towards the palm, length (bl/armshape.py; export.py checks them)
const ARM_E=vec3f(.38314,-.01585,1.17461);const ARM_V=vec3f(.50356,-.71770,-.48098);const ARM_T=vec3f(-.42721,-.69073,.58342);const ARM_P=vec3f(-.75094,-.08831,-.65444);const ARM_L=.25677;
fn rnd(a:f32)->f32{return a-6.2831853*round(a/6.2831853);} // an angle as the short way round
fn line(x:f32,w:f32,px:f32)->f32{return 1.-smoothstep(w-px,w+px,abs(x));}
fn x3(r:vec3f)->f32{return r.x;}
var<private> hgtF:f32=0.;
// denim folds, as relief in metres and how deep in a crease: stacked behind the knee and over the shoe, curved under the seat, slack and slanting on the calf, pulled tight across the seat and the hip
// no two folds are pressed in equally deep, or they read as lines on a map
fn crease(t:f32,w:f32)->vec2f{let s=abs(sin(PI*t));let k=w*(.15+1.05*fract(sin(round(t)*12.9898+4.1)*43758.5453));return vec2f((sqrt(s*s+.03)-1.)*k,(1.-smoothstep(0.,.85,s))*k);}
fn sq(x:f32)->f32{return x*x;}
fn pcg3(v0:vec3u)->vec3u{var v=v0*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>vec3u(16u);v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
// creases of the cloth: patches of waves strewn over the garment at rest, all turned the way the cloth is squeezed there. x: height from -1 to 1, yzw: its slope over the garment. lam: metres from fold to fold
fn waves(r:vec3f,d:vec3f,lam:f32)->vec4f{let s=lam*2.25;let ra=1./(.52*s);let rt=1./(.75*s);let b=floor(r/s-.5);var n=vec4f(0.);var w=vec4f(.10,0.,0.,0.);
 for(var i=0;i<8;i++){let c=b+vec3f(f32(i&1),f32((i>>1)&1),f32(i>>2));var u=pcg3(vec3u(vec3i(c)+vec3i(4096)));for(var k=0;k<2;k++){let x=r-(c+.75+vec3f(u>>vec3u(16u))/131072.-.25*vec3f(1.)-.0)*s;let q=vec3f(u&vec3u(65535u))/65536.;u=pcg3(u);
  let a=dot(x,d);let t=x-d*a;let m=1.-a*a*ra*ra-dot(t,t)*rt*rt;if(m<=0.){continue;}let g=m*m*(.5+q.z);let dg=-4.*m*(.5+q.z)*(d*a*ra*ra+t*rt*rt);let kk=6.2831853/(lam*(.72+.62*q.x));let sg=select(-1.,1.,q.y>.5);let cs=cos(kk*a)*sg;
  n+=vec4f(g*cs,dg*cs-g*sin(kk*a)*sg*kk*d);w+=vec4f(g,dg);}}
 let h=n.x/w.x;return vec4f(h,(n.yzw-h*w.yzw)/w.x);}
// the direction the cloth is squeezed in and how steep its folds are, from the crease field
fn squeeze(A:vec3f,B:vec3f,n:vec3f)->vec4f{let a=normalize(cross(n,select(vec3f(0.,0.,1.),vec3f(1.,0.,0.),abs(n.z)>.9)));let b=cross(n,a);let Ta=vec3f(A.x*a.x+B.x*a.y+B.y*a.z,B.x*a.x+A.y*a.y+B.z*a.z,B.y*a.x+B.z*a.y+A.z*a.z);let Tb=vec3f(A.x*b.x+B.x*b.y+B.y*b.z,B.x*b.x+A.y*b.y+B.z*b.z,B.y*b.x+B.z*b.y+A.z*b.z);
 let p=dot(a,Ta);let q=dot(a,Tb);let s=dot(b,Tb);let R=length(vec2f(.5*(p-s),q));let th=.5*atan2(2.*q,p-s+1e-6);return vec4f(a*cos(th)+b*sin(th),max(.5*(p+s)+R,0.));}
fn folds(r:vec3f)->vec2f{let ax=abs(r.x);let sd=sign(r.x)*3.7;let z=r.z;let bk=smoothstep(-.015,.045,r.y);let u=atan2(r.y+.005,ax-.105)*.085;let n0=vn2(vec2f(u*24.+sd,z*19.));let n1=vn2(vec2f(u*41.-sd,z*37.+5.));let n2=vn2(vec2f(u*9.+sd,z*7.+2.));var o=vec2f(0.);
 var g=exp(-sq((z-.505)/.075))*bk;if(g>.02){o+=crease(z*29.+.9*sin(u*31.+sd)+1.9*n0,g*(.25+1.25*n1))*vec2f(.0024,1.);}
 g=exp(-sq((z-.785)/.055))*bk;if(g>.02){o+=crease(z*33.-26.*sq(ax-.10)*3.+1.3*n0,g*(.2+1.1*n1))*vec2f(.0021,.9);}
 g=smoothstep(.10,.15,z)*(1.-smoothstep(.36,.47,z));if(g>.02){o+=crease(z*17.+u*19.*sign(n2-.5)+1.9*n0+sd,g*smoothstep(.30,.62,n2)*(.35+n1))*vec2f(.0024,.8);}
 g=exp(-sq((z-.150)/.036));if(g>.02){o+=crease(z*52.+.8*sin(u*37.+sd)+1.4*n0,g*(.35+1.1*n1))*vec2f(.0024,1.);}
 let c=vec2f(ax,z-.785);let d=length(c);g=smoothstep(.035,.085,d)*(1.-smoothstep(.15,.24,d))*step(.0,c.y+.02);if(g>.02){o+=crease(atan2(c.y,c.x)*2.7+2.9*n2+.9*n0+sd,g*smoothstep(.25,.75,n0)*(.25+.9*n1))*vec2f(.0013,.42);}
 g=smoothstep(.53,.60,z)*(1.-smoothstep(.70,.76,z));if(g>.02){o+=crease(z*11.-u*17.+2.2*n0+sd,g*smoothstep(.45,.75,n2)*(.3+n1))*vec2f(.0019,.6);}
 return o;}
fn deckW(y:f32)->f32{let a=abs(y);let e=clamp((a-.82)/.18,0.,1.);return .119*(1.-.07*pow(max(y,1e-6),1.5))*(1.-.13*pow(max(-y,1e-6),1.6))*(1.-(1.-sqrt(max(0.,1.-pow(max(e,1e-6),2.4))))*.72);}
var<private> rel:vec3f; // relief from a picture: how fast the surface rises over the garment at rest, metres a metre
// the middle line of a leg at rest, as in bl/skinmaps.py
fn legC(z:f32)->vec2f{if(z<.511){return mix(vec2f(.198,-.014),vec2f(.149,-.027),(z-.072)/.439);}return mix(vec2f(.149,-.027),vec2f(.109,-.025),(z-.511)/.418);}
const TAU=6.2831853;
// a picture wound round a limb. p: across it, d: dots per metre along it. gives colour, and writes the relief
fn wound(l:i32,p:vec2f,px_:vec2f,py_:vec2f,v:f32,vx:f32,vy:f32)->array<vec4f,2>{let q=1./(max(dot(p,p),1e-6)*TAU);let uv=vec2f(atan2(p.y,p.x)/TAU,v);let gx=vec2f((p.x*px_.y-p.y*px_.x)*q,vx);let gy=vec2f((p.x*py_.y-p.y*py_.x)*q,vy);return array<vec4f,2>(textureSampleGrad(tArt,sW,uv,l,gx,gy),textureSampleGrad(tArt,sW,uv,l+1,gx,gy));}
// upper arm at rest: shoulder, along it, two directions across
const UP_S=vec3f(.19839,-.01765,1.38684);const UP_V=vec3f(.65657,.0064,-.75423);const UP_T=vec3f(.75425,0.,.65659);const UP_P=vec3f(.0042,-.99998,-.00482);
fn material(o:VO,N0:ptr<function,vec3f>,px:f32)->Mat{var m:Mat;m.f0=vec3f(.04);m.rough=.8;m.sheen=vec3f(0.);m.sr=.5;m.coat=0.;m.tr=vec3f(0.);m.occ=1.;let r=o.r;let ax=abs(r.x);
 switch(o.id){
 case 0u:{ // sun-bleached cotton T-shirt with a worn screen print on the back
  let mt=fb2(vec2f(r.x*9.+r.y*3.,r.z*9.));m.alb=vec3f(.495,.476,.434)*(.88+.20*mt);m.rough=.92;m.f0=vec3f(.030);m.sheen=vec3f(.014,.013,.012);m.sr=.42;m.tr=vec3f(.150,.137,.115);
   // the yarn is uneven: thick threads run across and down for half a centimetre or so
   // on a sleeve they follow the sleeve. where cloth is seen edge on they would close up into steps along the outline, so there they fade
   var su=r.x+r.y*.8;var sv=r.z;if(ax>.17&&r.z>1.10){let d=vec3f(ax,r.y,r.z)-UP_S;let w=smoothstep(.17,.215,ax);let ra=atan2(dot(d,UP_P),dot(d,UP_T))*.062;su=mix(su,ra,step(.5,w));sv=mix(sv,dot(d,UP_V),step(.5,w));}
   let gz=max(length(dX),length(dY));let slub=(vn2(vec2f(su*150.,sv*440.))*.8+vn2(vec2f(su*420.+7.,sv*120.))*1.2-1.)*smoothstep(.0036,.0014,px)*smoothstep(3.2,1.6,gz/max(px,1e-5));m.alb*=1.+.11*slub;
  let hz=hemZ(r);let q=vec3f(ax,r.y,r.z)-vec3f(.198,-.018,1.387);let t=dot(q,vec3f(.6556,.008,-.7550));let onArm=step(.17,ax)*step(1.10,r.z);let e=px+.0003;
  // hems are sewn twice, the collar is a ribbed band, the rest single seams
  let sl=(.1837-t);let hem=r.z-hz;var s=max(line(sl-.020,.0008,px),line(sl-.0255,.0008,px))*onArm;s=max(s,max(line(hem-.020,.0008,px),line(hem-.0255,.0008,px))*(1.-onArm));
  let cd=dot(vec3f(r.x,r.y,r.z)-vec3f(0.,-.023,1.487),vec3f(0.,-.4886,.8725));let nearN=1.-smoothstep(.16,.17,length(r-vec3f(0.,-.02,1.48)));let col_=smoothstep(-.0225-e,-.0225+e,cd)*nearN;
  var sm=line(t-.004,.0012,px)*step(.15,ax);sm=max(sm,line(r.y+.022,.0010,px)*step(r.z,1.26)*step(.10,ax));sm=max(sm,line(cd+.0235,.0011,px)*nearN);
  let ph=atan2(r.x,-(r.y+.03));let fn_=smoothstep(.0021,.0007,px);hgt=(-.0010*sm-.0005*s)*fn_+.0007*smoothstep(.0205,.0195,select(hem,sl,onArm>.5))*mix(.4,1.,fn_)+(.0010+.0004*sin(ph*190.)*smoothstep(.0022,.0010,px))*col_;band_=col_;loose_=smoothstep(.012,.055,select(hem,sl,onArm>.5));m.alb*=1.-.26*sm-.24*s-.06*col_;hgt+=.00016*slub;thin_=max(smoothstep(.055,.0,sl)*onArm,smoothstep(.075,.005,hem)*(1.-onArm));
  if(r.y>-.01&&F.dbg.x!=4.&&F.who.y<.5){let uv=vec2f(.5-r.x/.315,(1.405-r.z)/.315);if(all(uv>vec2f(0.))&&all(uv<vec2f(1.))){let k=textureSampleGrad(tArt,sW,uv,0,dX.xz/-.315,dY.xz/-.315);let cr=fb2(r.xz*vec2f(170.,150.));let old=fb2(r.xz*13.+4.);let wear=smoothstep(.20+.16*old,.42+.16*old,cr+.10);let ink=k.a*mix(.45,1.,wear)*(1.-.88*inside_);
   m.alb=mix(m.alb,pow(k.rgb/max(k.a,.02),vec3f(2.2))*(.80+.2*mt),ink*.93);m.tr*=1.-.8*ink;m.rough=mix(m.rough,.66,ink);m.sheen*=1.-.7*ink;ink_=ink;}}}
 case 1u:{ // trousers: his old jeans, or the other rider's work trousers of canvas. folds, seams, pockets and wear are worked out ahead of time (bl/skinmaps.py), threads come on top close up
  let c=legC(r.z);let p=vec2f(ax-c.x,r.y-c.y);let sx=sign(r.x);let other=F.who.y>.5;let k=wound(select(1,3,other),p,vec2f(dX.x*sx,dX.y),vec2f(dY.x*sx,dY.y),(1.045-r.z)/.96,dX.z/-.96,dY.z/-.96);let g=(k[0].xy*2.-1.00392)*.9;let e=normalize(p);rel=vec3f(-e.y*g.x*sx,e.x*g.x,g.y);
  m.alb=k[1].rgb*k[1].rgb;let up_=k[0].z*2.-1.;m.occ=1.-.55*sat(-up_*3.2);m.f0=vec3f(.014);
  let wv=vn2(vec2f((r.x+r.y)*1700.,r.z*620.));m.alb*=.82+.36*mix(.5,wv,smoothstep(.002,.0009,px));
  if(other){m.rough=.92;m.sheen=vec3f(.022,.018,.012);m.sr=.55;hgt=.00012*wv*smoothstep(.0014,.0006,px);}
  else{m.rough=.95;m.sheen=vec3f(.0022,.0025,.0034);m.sr=.6;let tw=sin((r.x+r.y+r.z*.62)*2*PI/.0019);m.alb*=1.+.20*tw*smoothstep(.0013,.0005,px);
   let pt=rbox(vec2f(r.x+.078,r.z-.977),vec2f(.033,.017),.003);m.alb=mix(m.alb,vec3f(.23,.115,.046)*(.65+.7*k[0].z),smoothstep(px,-px,pt)*smoothstep(.03,.06,r.y));}}
 case 2u:{ // skate shoes: washed black suede, one cream wave along the side, cream laces and foxing with a dark line, gum sole, a rust tab at the heel, a charcoal sock with two rust rings
  let z=r.z;let y=r.y;let fx=ax-.203;let af=abs(fx);let su=fb2(r.xz*90.+y*70.);let e=px+.0005;let hx=1.-smoothstep(.0032,.0014,px);
  if(z>.0965){let rb=sin(atan2(r.y+.012,fx+.006)*60.)*smoothstep(.0022,.0010,px);m.alb=vec3f(.052,.052,.056)*(.84+.22*su)*(1.+.16*rb);m.alb=mix(m.alb,vec3f(.30,.062,.024)*(.8+.3*su),max(line(z-.1235,.0042,px),line(z-.1385,.0042,px)));m.rough=.95;m.sheen=vec3f(.006);m.sr=.5;hgt=.0002*rb;}
  else{let nap=fb2(vec2f(y*23.+fx*9.,z*31.)+3.);m.alb=select(vec3f(.036,.035,.036),vec3f(.170,.112,.064),F.who.y>.5)*(.62+.42*su+.42*nap);m.rough=.90;m.sheen=vec3f(.013,.013,.014);m.sr=.5;m.f0=vec3f(.028);
   // panels, lapped over each other: toe, side, heel. each edge is a step with a row of stitches beside it
   let toe=y+.150+fx*fx*9.;let qu=y-.004-.35*(z-.05);let eye=af-.0255-.05*(y+.11);let st=step(.42,fract((y*1.+z*1.+fx*.6)*210.))*mix(1.,.55,hx);
   let lap=smoothstep(-.0008,.0008,toe)*.0010+smoothstep(-.0008,.0008,qu)*step(.030,z)*.0011;hgt=lap+.00035*su+.0005*nap;
   let sw=max(line(toe-.0038,.0006,px),max(line(toe-.0072,.0006,px),line(qu-.0040,.0006,px)*step(.026,z)))*(1.-hx*.5);m.alb=mix(m.alb,vec3f(.33,.30,.25),sw*st*.9);m.alb*=1.-.45*max(line(toe+.0008,.0008,px),line(qu+.0008,.0008,px)*step(.026,z));
   // the saddle: a pale leather panel across the middle, sewn over the suede
   let s1=y+.112-.42*(z-.03);let s2=.75*(z-.03)-.026-y;let sd=min(s1,s2);let sa=smoothstep(-e*.6,e*.6,sd)*step(.0245,af);
   m.alb=mix(m.alb,select(vec3f(.158,.148,.132),vec3f(.085,.058,.036),F.who.y>.5)*(.70+.28*su+.36*nap),sa);m.alb*=1.-.40*sa*(line(sd-.0036,.0006,px)*st+line(sd-.0072,.0006,px)*st);m.alb*=1.-.5*line(sd+.0012,.0012,px)*step(.0245,af);m.rough=mix(m.rough,.56,sa);m.sheen*=1.-sa;hgt+=.0013*sa;
   // tongue and laces, the lining that shows at the collar
   let on_=step(-.152,y)*step(y,-.058)*step(.034,z);let tg=on_*(1.-smoothstep(.0235-e,.0235+e,af));m.alb=mix(m.alb,vec3f(.060,.058,.057)*(.75+.4*su),tg);hgt-=.0012*tg;
   let ly=fract((y+.150)/.0135+af*3.)-.5;let la=0.;m.occ=1.-.5*tg;
   let hv=length(vec2f(af-.0285,(fract((y+.1435)/.0135)-.5)*.0135));m.alb=mix(m.alb,vec3f(.30,.28,.25),on_*(1.-smoothstep(.0014,.0014+e,hv))*(1.-hx));
   let col=smoothstep(.0855-e,.0855+e,z+.06*(y+.02))*step(-.058,y);m.alb=mix(m.alb,vec3f(.105,.100,.094)*(.8+.4*su),col);hgt+=.0012*col;
   let tab=step(F.who.y,.5)*(1.-smoothstep(.0065,.0065+e,af))*step(.03,y)*smoothstep(.056,.056+e,z)*step(z,.092);m.alb=mix(m.alb,vec3f(.36,.068,.024)*(.75+.4*su),tab);hgt+=.0009*tab;
   // rubber: foxing with a dark line, a bumper over the toe, gum below. black streaks from the grip and the road
   let ztop=.0118+.0125*smoothstep(-.135,-.205,y)+.0022*smoothstep(.03,.06,y);let rub=1.-smoothstep(ztop,ztop+e,z);if(rub>.0){hgt*=1.-rub;let ln=line(z-.0062,.0011,px);let gr=fb2(vec2f(r.x*60.+y*50.,z*120.));let rib_=(.5+.5*sin(atan2(y+.13,fx)*150.))*smoothstep(-.165,-.185,y)*step(.0076,z)*step(z,ztop-.0028)*smoothstep(.0016,.0007,px);
    let scuf=smoothstep(.50,.72,fb2(vec2f(r.x*31.+y*37.,z*260.)+11.));let stk=smoothstep(.56,.82,fb2(vec2f((y+fx)*44.,z*210.+9.)))*.55;var ru=vec3f(.55,.515,.445)*(.66+.42*gr)*mix(1.,.14,ln)*(1.-.35*rib_)*(1.-.52*scuf)*(1.-stk);ru=mix(ru,vec3f(.235,.112,.045)*(.7+.5*gr),1.-smoothstep(-.0045,-.0045+e,z));
    // the sole from below: diamonds pressed into gum, rubbed flat and grey under the ball of the foot and the heel, a plain arch between them
    if(z<-.0045){let q=vec2f(fx+y,fx-y)/.0125;let d=abs(fract(q)-.5);let pq=px/.0125;let ball=length(vec2f(fx,(y+.115)*.75));let heel=length(vec2f(fx,y-.045));let worn=smoothstep(.050,.016,min(ball,heel)+.018*gr);let arch=smoothstep(.052,.046,abs(y+.034)*2.6);
     let gv_=smoothstep(.36-pq,.36+pq,max(d.x,d.y))*(1.-.75*worn)*(1.-arch);let bar=line(abs(y+.034)-.021,.0011,px);ru=mix(vec3f(.235,.112,.045)*(.75+.5*gr),vec3f(.120,.092,.068)*(.8+.4*gr),worn*.75);ru*=(1.-.62*gv_)*(1.-.5*bar);hgt-=.0011*gv_*smoothstep(.0045,.0020,px);}
    m.alb=mix(m.alb,ru,rub);m.rough=mix(m.rough,.50+.25*scuf,rub);m.sheen*=1.-rub;m.f0=mix(m.f0,vec3f(.04),rub);hgt+=.0014*rub-.0008*ln*rub;}
   m.occ*=1.-.45*line(z-ztop-.0016,.0022,px)*(1.-rub);
   // dust lies low and in the nap, the toe is rubbed pale by the grip
   {let gd_=fb2(vec2f(r.x*47.+y*39.,z*61.)+7.);let k=smoothstep(.34,.80,gd_+.42*smoothstep(.050,.008,z)-.16)*.34;m.alb=mix(m.alb,vec3f(.200,.165,.125)*(.7+.6*su),k*(1.-.6*la));let sc=smoothstep(.50,.72,fb2(vec2f(y*70.+fx*50.,fx*90.-z*60.)+21.))*smoothstep(-.125,-.175,y)*(1.-rub);m.alb=mix(m.alb,vec3f(.125,.118,.110),sc*.55);m.rough=mix(m.rough,.95,k);}}}
 case 3u:{ // slide gloves: a stretch back with a ribbed panel over the knuckles, a goatskin palm that comes round the edge of the hand and over the finger tips, cream stitches where they meet, a webbing strap at the wrist. the other rider's: tan hide with a dark palm
  let other=F.who.y>.5;let g=fb2(vec2f(r.x*70.+r.y*31.,r.z*70.-r.y*20.));let fi=fb2(vec2f(r.x*260.+r.y*120.,r.z*260.-r.y*80.));let q=vec3f(ax,r.y,r.z);let wr=length(q-vec3f(.5124,-.2001,1.0511));let gq=q-ARM_E;let gt=dot(gq,ARM_V)/ARM_L;let ga=atan2(dot(gq,ARM_T),dot(gq,ARM_P));
  let pn=dot(q-vec3f(.54628,-.27806,.98607),vec3f(-.7542,-.0159,-.6564));let pd=pn+.004*(g-.5)-.002+.016*smoothstep(.115,.150,wr);let pm=smoothstep(-px,px,pd);
  let tw=(.5+.5*sin((r.x-r.z)*2900.)*sin(r.y*2900.))*smoothstep(.0020,.0009,px);
  m.alb=mix(select(vec3f(.036,.036,.039),vec3f(.205,.122,.062),other)*(.68+.5*g)*(1.+.25*tw),select(vec3f(.185,.108,.055),vec3f(.052,.043,.037),other)*(.55+.55*g+.35*fi),pm);
  m.alb=mix(m.alb,vec3f(.060,.054,.048),pm*smoothstep(.45,.75,fb2(vec2f(r.y*90.,r.x*70.-r.z*60.)+5.))*.75);
  m.rough=mix(.78,.52+.22*g,pm);m.f0=vec3f(.036);m.sheen=vec3f(.016)*(1.-pm);m.sr=.5;hgt=.0005*g+.0011*pm+.00025*fi*pm+.0001*tw;
  let sm_=line(pd-.0035,.0006,px)*step(.38,fract((wr+r.y*.5)*230.));m.alb=mix(m.alb,vec3f(.40,.36,.28),sm_*.8*step(1.075,gt));m.alb*=1.-.5*line(pd+.0008,.0010,px);
  // the joints of the fingers crease the back
  let jo=sin(wr*620.+2.*g)*smoothstep(.108,.118,wr)*(1.-pm)*smoothstep(.0022,.0010,px);hgt+=.00035*jo;
  // the stretch cuff, finely ribbed, and the webbing strap with its hook-and-loop end
  if(gt<1.075){let rib=sin(ga*150.)*smoothstep(.0016,.0007,px);m.alb=vec3f(.034,.034,.036)*(1.+.22*rib)*(.8+.4*g);m.rough=.86;m.sheen=vec3f(.030,.030,.032);m.sr=.5;hgt=.00022*rib;
   if(gt>.9205&&gt<.9945){let wb=sin(gt*ARM_L*3900.)*sin(ga*110.)*smoothstep(.0014,.0006,px);let ed=max(line((gt-.9275)*ARM_L,.0004,px),line((gt-.9875)*ARM_L,.0004,px));m.alb=vec3f(.105,.101,.095)*(1.+.20*wb)*(1.-.45*ed)*(.75+.5*g);m.rough=.78;hgt=.0009+.0002*wb-.0003*ed;
    let ta=rnd(ga+2.1);if(abs(ta)<.42){m.alb=vec3f(.024,.024,.026)*(.8+.5*g);m.rough=.62;hgt+=.0009;m.alb=mix(m.alb,vec3f(.40,.080,.022),smoothstep(.335,.335+px*30.,ta)*(1.-ed));}}}
  let kn=abs(wr-.0827);let pa=smoothstep(.0137+px,.0137,kn)*(1.-pm);let rb=sin(wr*2400.)*smoothstep(.0018,.0008,px);m.alb=mix(m.alb,vec3f(.120,.117,.114)*(1.+.3*rb)*(.8+.4*g),pa);m.rough=mix(m.rough,.66,pa);hgt+=.0014*pa+.0003*rb*pa;
  m.alb=mix(m.alb,vec3f(.42,.085,.022),line(kn-.0151,.0011,px)*.9*(1.-pm));}
 case 4u:{ // full-face helmet: gloss shell, smoked visor with a rubber gasket, vents, rubber rim
  let z=r.z;let y=r.y;let q=vec2f(y+.128,z-1.617-.10*(y+.12));let v=rbox(q,vec2f(.088,.047),.034)+smoothstep(.0,.03,y+.03)*.1;
  let sd=ax/.11;let stripe=line(ax,.021,px);let pin=line(ax-.028,.0022,px);let low=smoothstep(-px,px,-(z-1.592+.35*(y-.02)-.018*sin(y*22.)));
  let oth=F.who.y>.5;m.alb=mix(select(vec3f(.0135,.0145,.017),vec3f(.50,.475,.42),oth),select(vec3f(.44,.41,.35),vec3f(.030,.095,.105),oth),max(stripe,0.));m.alb=mix(m.alb,select(vec3f(.42,.045,.018),vec3f(.030,.095,.105),oth),max(pin,low*step(.03,ax)*(1.-stripe)));m.rough=.30;m.coat=1.;
  // vents: two on the crown, two at the back
  let c1=cap(vec2f(ax-.052,y),vec2f(0.,-.045),vec2f(.006,.018))+step(z,1.70)*.05;let c2=cap(vec2f(ax-.040,z),vec2f(0.,1.632),vec2f(.004,1.682))+step(y,.02)*.05;let ve=min(c1,c2)-.0062;
  let rim=z-(1.5535+.16*(y-.08)+select(0.,.22*(y+.02),y<-.02));
  hgt=-.0030*smoothstep(.0035,-.0035,ve)+.0014*smoothstep(-.001,.003,.0105-rim)-.0012*line(v,.0016,.001)+.0012*smoothstep(.0055,.0035,abs(v-.0045))-.0006*line(z-1.592+.35*(y-.02)-.018*sin(y*22.),.0010,.0008)*step(.03,ax);
  if(ve<0.){m.alb=vec3f(.002);m.coat=0.;m.rough=.9;m.occ=.15;}
  if(rim<.0105||abs(v-.0035)<.0028){m.alb=vec3f(.012);m.coat=0.;m.rough=.72;m.f0=vec3f(.03);}
  if(v<0.){m.alb=vec3f(.0025);m.rough=.09;m.coat=1.;}
  let sc=length(vec2f(y+.052,z-1.622));if(sc<.0125&&ax>.06){m.alb=vec3f(.03);m.coat=0.;m.f0=vec3f(.42);m.rough=.34;hgt+=.0016*smoothstep(.0125,.0105,sc)-.0012*line(y+.052,.0012,.0006)*step(sc,.007);}
  // stickers on the side, and road grime
  let st=rbox(vec2f(y-.028,z-1.668),vec2f(.020,.009),.002);if(st<0.&&ax>.05){let sp_=vec2f(y-.028,z-1.6635);let hs=length(sp_);m.alb=mix(vec3f(.40,.38,.33),vec3f(.42,.085,.022),smoothstep(.0088+px*.4,.0088-px*.4,hs)*step(0.,sp_.y)*(1.-line(sp_.y-.0030,.0007,px)));m.coat=.6;}
  let dirt=fb2(vec2f(y*38.+x3(r)*21.,z*34.));m.rough+=.10*dirt;let du_=smoothstep(.42,.72,fb2(vec2f(y*17.+x3(r)*13.,z*19.)+4.)+.16*smoothstep(1.66,1.75,z)+.10*smoothstep(1.60,1.56,z))*step(.5,m.coat);m.alb=mix(m.alb,vec3f(.20,.165,.125),.13*du_*(.5+dirt));m.coat*=1.-.42*du_*(.4+dirt);
  let q1=vec2f(y*.8+z*.6,z*.8-y*.6+ax*.5);let ss=smoothstep(.972,.992,vn2(q1*vec2f(26.,1500.)))+smoothstep(.975,.994,vn2(q1.yx*vec2f(34.,1700.)+31.));m.alb+=vec3f(.10,.095,.09)*sat(ss)*step(.5,m.coat)*smoothstep(.0030,.0010,px);let scr=smoothstep(.985,1.,vn2(vec2f(y*900.+z*260.,z*40.-y*30.)));m.alb+=vec3f(.05)*scr;}
 case 5u:{ // skin: tanned below the sleeve and paler under it. hair, veins, cords, creases, freckles and red patches of the arm are drawn ahead of time (bl/skinmaps.py)
  let q=vec3f(ax,r.y,r.z);let sx=vec3f(sign(r.x),1.,1.);let qx=dX*sx;let qy=dY*sx;let t=dot(q-vec3f(.198,-.018,1.387),vec3f(.6556,.008,-.7550));let el=q-ARM_E;let mo=fb2(vec2f(r.x*31.+r.y*17.,r.z*27.));
  // along the forearm from elbow to wrist, and round its middle: 0 the inner side, a quarter turn the thumb's, half the back of the arm
  let s_=dot(el,ARM_V);let u=s_/ARM_L;let pf=vec2f(dot(el,ARM_P),dot(el,ARM_T));let ph=atan2(pf.y,pf.x);
  let nk=step(ax,.13)*smoothstep(1.43,1.47,r.z);let tan=max(smoothstep(.150,.192,t+.02*(mo-.5)),nk);let outer=smoothstep(-.6,.7,-cos(ph)+.35*sin(ph));let fo_=max(smoothstep(-.65,.55,u)*mix(.45,1.,outer)*step(.13,ax),nk*.8);
  m.alb=mix(mix(vec3f(.455,.318,.245),vec3f(.362,.226,.154),tan),vec3f(.304,.182,.118),fo_)*(.80+.40*mo);m.alb*=mix(vec3f(1.),vec3f(1.03,.91,.88),smoothstep(.050,.012,abs(s_+.005))*step(.17,ax)*.6);var hi_=0.;
  if(ax>.17){let w=smoothstep(-.016,.022,s_+.010*(mo-.5));var c=vec3f(0.);
   if(w>0.){let k=wound(5,pf,vec2f(dot(qx,ARM_P),dot(qx,ARM_T)),vec2f(dot(qy,ARM_P),dot(qy,ARM_T)),.5*clamp((s_+.03)/(ARM_L+.05),.004,.996),.5*dot(qx,ARM_V)/(ARM_L+.05),.5*dot(qy,ARM_V)/(ARM_L+.05));let g=(k[0].xy*2.-1.00392)*.9;let e=normalize(pf);rel+=((ARM_T*e.x-ARM_P*e.y)*g.x+ARM_V*g.y)*w;c+=k[1].rgb*k[1].rgb*w;hi_+=(k[0].z*2.-1.)*w;}
   if(w<1.){let d=q-UP_S;let p2=vec2f(dot(d,UP_T),dot(d,UP_P));let k=wound(5,p2,vec2f(dot(qx,UP_T),dot(qx,UP_P)),vec2f(dot(qy,UP_T),dot(qy,UP_P)),.5+.5*clamp((dot(d,UP_V)-.02)/.29138,.004,.996),.5*dot(qx,UP_V)/.29138,.5*dot(qy,UP_V)/.29138);let g=(k[0].xy*2.-1.00392)*.9;let e=normalize(p2);rel+=((UP_P*e.x-UP_T*e.y)*g.x+UP_V*g.y)*(1.-w);c+=k[1].rgb*k[1].rgb*(1.-w);hi_+=(k[0].z*2.-1.)*(1.-w);}
   rel*=sx*1.25;m.alb*=mix(vec3f(1.),c/.7,1.15);}
  let ha=smoothstep(-.35,.55,-cos(ph)+.25*sin(ph))*smoothstep(-.10,.12,u)*tan*step(.13,ax);hair_=ha;
  // from three metres single hairs are thinner than a dot: what is left of them is a brown shade in tufts that run along the arm
  {let tu=vn2(vec2f(ph*7.+u*2.,u*9.))*.6+vn2(vec2f(ph*19.-u*5.,u*21.+3.))*.4;m.alb*=1.-vec3f(.34,.41,.46)*ha*smoothstep(.25,.75,tu)*smoothstep(.0010,.0024,px);}
  let wet=tan*smoothstep(.38,.72,fb2(vec2f(r.x*47.-r.y*31.,r.z*39.+r.y*20.)+9.))*step(.13,ax);
  if(nk>0.&&r.y>-.03){let hl=fb2(vec2f(r.x*260.,r.z*34.));let line_=r.z-1.519-.010*cos(r.x*70.)-.016*smoothstep(.03,-.01,r.y);let hd=smoothstep(-.012,.020,line_+.018*(hl-.5));let st=vn2(vec2f(r.x*820.+r.y*500.,r.z*70.));m.alb=mix(m.alb,select(vec3f(.050,.031,.019),vec3f(.014,.011,.010),F.who.y>.5)*(.55+.9*st),hd*(.55+.45*smoothstep(.30,.60,hl)));hgt+=.0006*hd*st;}
  if(F.who.y>.5){m.alb*=vec3f(.56,.50,.47);} // the other rider is darker
  m.rough=.45+.14*mo+.05*ha-.17*wet;m.f0=vec3f(.028)+.020*wet;m.sheen=vec3f(.009,.0065,.004)*tan*(.35+1.1*ha);m.sr=.36;m.occ=1.-.45*sat(-hi_*5.);hgt=.00025*(mo-.5);}
 case 6u:{ // deck: grip on top, maple edge, painted bottom
  let yn=r.y/.47;let hf=deckW(yn);let dW=(deckW(yn+.004)-deckW(yn-.004))/.00376;let ed=min((hf-ax)/sqrt(1.+dW*dW),.47-abs(r.y));let dz=.010*pow(clamp(ax/max(hf,.001),0.,1.),2.4)*(1.-.3*pow(abs(yn),6.))-r.z;let wn=fb2(r.xy*vec2f(150.,70.))+.5*fb2(r.xy*vec2f(33.,21.));let rim=smoothstep(px,-px,ed-.0015-.0042*smoothstep(.70,1.05,wn)*(.18+.82*smoothstep(.36,.45,abs(r.y))));
  if(dz<.0009){// grip: black grit that the sky greys, rubbed smooth where the shoes turn, dust ground in along the board, scrapes across it
   let sp=mix(.5,vn2(r.xy*1500.),smoothstep(.0016,.0006,px));let wear=fb2(r.xy*vec2f(18.,9.)+3.);let du=fb2(r.xy*vec2f(46.,7.)+11.);let ft=max(exp(-dot((r.xy-vec2f(.01,.19))*vec2f(13.,9.),(r.xy-vec2f(.01,.19))*vec2f(13.,9.))),exp(-dot((r.xy-vec2f(-.01,-.20))*vec2f(12.,8.),(r.xy-vec2f(-.01,-.20))*vec2f(12.,8.))));
   m.alb=vec3f(.060,.062,.067)*(.55+.9*sp);m.rough=.84;m.alb+=vec3f(.050,.046,.040)*smoothstep(.42,.74,wear)*(.5+.7*du);m.alb=mix(m.alb,vec3f(.098,.092,.083)*(.6+.8*du),ft*.55);let sk_=smoothstep(.80,.93,vn2(vec2f(r.y*210.+r.x*60.,r.x*9.+r.y*3.)))*smoothstep(.45,.7,wear);m.alb=mix(m.alb,vec3f(.17,.165,.155),sk_*.5);m.f0=vec3f(.05);hgt=.00018*sp;m.alb=mix(m.alb,vec3f(.46,.31,.17)*(.65+.5*wn),rim*.92);}
  // plies thinner than a dot run together, or the edge falls apart into beads
  else if(dz<.0116){let ply=dz/.00166;let k_=floor(ply);m.alb=select(vec3f(.52,.355,.195),vec3f(.30,.165,.075),fract(k_*.5)>.25);m.alb=mix(m.alb,vec3f(.45,.10,.03),step(2.5,k_)*step(k_,3.5));m.alb*=.86+.28*fb2(vec2f(r.x+r.y,r.z)*vec2f(60.,900.));m.alb=mix(vec3f(.41,.235,.120),m.alb,smoothstep(.0020,.0009,px));m.rough=.55;}else{m.alb=vec3f(.02,.09,.12);m.rough=.35;}}
 case 7u:{ // cast aluminium, dull from the road, with a rust-red bushing between hanger and baseplate
  let g=fb2(r.xy*80.+r.z*60.);let gs=smoothstep(.66,.88,vn2(vec2f(r.x*70.+r.z*40.,(r.y+r.z)*900.)))*smoothstep(.0024,.0010,px);m.alb=vec3f(.125,.121,.114)*(.6+.7*g)*(1.+.5*gs);m.f0=vec3f(.42,.41,.395)*(1.-.35*smoothstep(.45,.7,g));m.rough=.40+.24*g-.10*gs;hgt=.0004*g-.00015*gs;
  if(length(vec2f(ax,abs(r.y)-.335))<.0145&&r.z<-.0312&&r.z>-.0562){m.alb=vec3f(.42,.085,.022);m.f0=vec3f(.04);m.rough=.5;}
  if(ax>.066){m.alb=vec3f(.05);m.f0=vec3f(.55,.54,.52);m.rough=.30;}}
 case 8u:{let y=vec2f(r.y-sign(r.y)*.335,r.z+.083);let d=length(y);if(d<.0178){m.alb=vec3f(.35,.34,.32);m.rough=.45;}else{m.alb=vec3f(.72,.085,.018);m.rough=.42;m.tr=vec3f(.13,.012,.002);let dust=fb2(r.xy*vec2f(50.,120.));m.alb=mix(m.alb,vec3f(.30,.26,.22),smoothstep(.030,.0349,d)*(.35+.3*dust));let e=max(px,.0004);m.alb=mix(m.alb,vec3f(.62,.55,.46),(smoothstep(.0212-e,.0212+e,d)-smoothstep(.0272-e,.0272+e,d))*.42*step(.066,ax));}if(ax>.066&&d<.0118){m.alb=mix(vec3f(.05),vec3f(.42),smoothstep(.0102,.0112,d));m.f0=vec3f(.42);m.rough=.34;if(d<.0052){m.alb=vec3f(.14,.135,.13);m.rough=.42;}}}
 case 10u:{ // slide puck: a white plastic disc with a coloured heart, its face ground dull and scored one way by the road, tar in the scores, its rim chipped
  let d=vec3f(ax,r.y,r.z)-vec3f(.51326,-.25601,.9909);let hn=dot(d,vec3f(.7542,.0159,.6564));let p=vec2f(dot(d,vec3f(.429,-.769,-.474)),dot(d,vec3f(-.4972,-.6391,.5868)));let l=length(p);let face=smoothstep(-.0035,-.0050,hn);
  let sc_=vn2(vec2f(p.y*900.+vn2(p*70.)*4.,p.x*26.))*.6+vn2(vec2f(p.y*2100.,p.x*50.))*.4;let gr_=fb2(p*85.+7.);let e=px+.0004;m.alb=vec3f(.60,.575,.52)*(.72+.40*gr_);
  let heart=1.-smoothstep(.0195-e*.5,.0195+e*.5,l+.0018*(gr_-.5));m.alb=mix(m.alb,select(vec3f(.46,.080,.022),vec3f(.035,.26,.17),F.who.y>.5)*(.7+.5*gr_),heart);
  let sr_=smoothstep(.60,.86,sc_)*(.35+.65*face);m.alb*=1.-.50*sr_;let ch=smoothstep(.0385,.0420,l+.004*(gr_-.5));m.alb=mix(m.alb,vec3f(.115,.108,.098),ch*face*.75);
  m.rough=.46+.26*gr_*face+.1*sr_;m.f0=vec3f(.040);m.tr=vec3f(.10,.08,.06)*(1.-heart);hgt=(-.00030*sr_)*smoothstep(.0022,.0009,px)-.0006*ch*gr_-.0005*line(l-.0195,.0006,px);}
 case 12u:{ // belt: plain dark brown webbing
  let ph=atan2(r.y+.02,r.x)*.165;let w=sin(ph*6.283/.0021)*smoothstep(.0016,.0007,px);m.alb=vec3f(.060,.044,.032)*(1.+.3*w);m.rough=.60;m.sheen=vec3f(.020);m.sr=.5;hgt=.0004*w;}
 case 13u:{let mt=fb2(r.xz*90.);m.alb=vec3f(.045,.062,.100)*(.8+.4*mt);m.rough=.80;m.sheen=vec3f(.022,.022,.024);m.sr=.55;}
 case 11u:{let mt=fb2(r.xz*30.);m.alb=vec3f(.30,.30,.31)*(.85+.25*mt);m.rough=.92;m.sheen=vec3f(.03);}
 case 14u:{ // shoe laces: flat woven cotton, grey where fingers and road have been
  let g=fb2(r.xy*vec2f(150.,150.)+r.z*90.);let wv=sin((r.x*sign(r.x)+r.y)*2100.)*sin((ax-r.y)*2100.)*smoothstep(.0018,.0008,px);m.alb=select(vec3f(.50,.47,.40),vec3f(.40,.35,.27),F.who.y>.5)*(.62+.55*g)*(1.+.22*wv);m.rough=.90;m.sheen=vec3f(.02);m.sr=.5;hgt=.00015*wv;}
 default:{m.alb=vec3f(.02);m.f0=vec3f(.5);m.rough=.3;}}
 return m;}
// where the shirt ends. its front is a hand shorter than it was simulated: hanging free under a rider bent forward it showed below the seat as a pale rim
fn hemZ(r:vec3f)->f32{return F.brd.w+.118*smoothstep(.055,-.115,r.y);}
// what gloss shows: the traced light of this place knows hills and trees but is blurred, so where it lets the sky through the sky itself is drawn, clouds and all
fn mirror(d:vec3f,px:f32)->vec3f{let e=env(d,1);if(d.z<.004){return e;}let s=sky(d);let k=vec3f(.2126,.7152,.0722);let q=vec2f(textureDimensions(tSkyD));let y=clamp(1.-sqrt(asin(min(d.z,1.))/(PI*.5)),.5/q.y,1.-.5/q.y);let t=textureSampleLevel(tSkyD,sW,vec2f(sph(d).x,y),clamp(log2(px*2.7*q.x),0.,6.)).rgb;return mix(e,s*exp2((t-.5)*3.),smoothstep(.40,.80,dot(e,k)/max(dot(s,k),1e-4)));}
@fragment fn fs(o:VO,@builtin(front_facing) ff_:bool)->FO{let V=normalize(F.cam.xyz-o.w);var N=normalize(o.n);var ff=ff_;if(o.id<2u&&!ff){ff=o.id==0u&&dot(o.l.xyz,V)>.1*length(o.l.xyz); // a fold of the shirt lying upside down, but on the outside of him, is as light as the cloth around it
 N=-N;if(o.id==1u&&o.r.z>.21){discard;}}if(o.id==1u&&o.r.z>1.018){discard;}if(o.id==0u&&o.r.z<hemZ(o.r)){discard;} // where a fold of the jeans pokes through the cloth in front of it, its inside is not drawn. the jeans end behind the belt
 let ds=length(F.cam.xyz-o.w);let px=ds*F.cR.w;var N1=N;dX=dpdx(o.r)*F.cF.w*.8;dY=dpdy(o.r)*F.cF.w*.8;inside_=select(0.,1.,o.id==0u&&!ff);var m=material(o,&N1,px*F.cF.w*.7);let gn=N;
 // the other rider: rust red shirt, tan canvas trousers, natural leather gloves, pale helmet, green wheels. dark clothes made one black shape of him wherever the sun stood in front
 if(F.who.y>.5){let l=dot(m.alb,vec3f(.2126,.7152,.0722));switch(o.id){case 0u:{m.alb=vec3f(.170,.046,.038)*l/.46;m.tr=vec3f(.250,.036,.015);m.sheen=vec3f(.010,.005,.004);}case 8u:{if(m.alb.r>m.alb.g*2.){m.alb=vec3f(.050,.33,.20);m.tr=vec3f(.01,.06,.03);}}default:{}}}
 // what a fall leaves on him: dust of the road in patches, dark rub marks on the shirt, pale ones on denim and helmet
 if(o.rn.y>.01&&(o.id<6u||o.id>9u)){let q=o.r;let n=fb2(vec2f(q.x*19.+q.y*13.,q.z*17.-q.y*7.)+3.);let f=fb2(vec2f((q.x-q.y)*150.,q.z*140.));let k=select(smoothstep(.10,.62,o.rn.y*1.25-n*.75+.10*f),smoothstep(-.10,.95,o.rn.y*1.35-n*.95+.12*f),o.id==1u);// scraped places: patches with ragged edges, inside them hairlines side by side and grit rubbed in, thinning out at the rim
  let pa=smoothstep(.46,.70,fb2(vec2f(q.x*8.5+q.y*6.,q.z*7.5)+7.)+.16*(f-.5))*smoothstep(.25,.8,k+.3*(n-.5));let hl=vn2(vec2f((q.x+q.y*.7)*26.+q.z*60.,q.z*620.-(q.x+q.y)*160.));let gt=h21(floor(vec2f((q.x-q.y)*620.,q.z*620.)));let st=pa*mix(.45,smoothstep(.38,.72,hl)*.75+.5*step(.80,gt),smoothstep(.0030,.0012,px));
  m.alb=mix(m.alb,select(vec3f(.245,.205,.158),vec3f(.128,.114,.097),o.id==1u)*(.62+.76*f),k*select(select(select(.58,.42,o.id==1u||o.id==5u),.30,o.id==4u),.15,o.id==2u||o.id==14u));m.alb=mix(m.alb,select(vec3f(.27,.255,.24),vec3f(.085,.078,.070),o.id==0u),st*select(select(.40,.62,o.id==0u),.15,o.id==2u)*step(f32(o.id),4.5));m.rough=mix(m.rough,.95,k*.8);m.coat*=1.-.75*max(k,st);m.sheen*=1.-.6*k;m.tr*=1.-.5*k;}
 // fine weave and creases the cloth mesh is too coarse to hold
 let hv=o.rn.x*4.5;let hollow=select(0.,sign(hv)*clamp((abs(hv)-.24)*1.2,0.,1.),o.id<2u);
 if(o.id<2u){let q=o.r*vec3f(1.,1.,1.)*44.;let e=.35;let a=vec2f(q.x+q.y*.6,q.z);let h0=fb2(a);let g=vec2f(fb2(a+vec2f(e,0.))-h0,fb2(a+vec2f(0.,e))-h0);let T=normalize(cross(vec3f(0.,0.,1.),N)+vec3f(1e-4));N=normalize(N-(T*g.x+cross(N,T)*g.y)*select(.13,.15,o.id==0u));}
 // folds the cloth is squeezed into: denim in broad rounds that hardly rise, cotton in soft round ones five centimetres apart. narrower or steeper ones look like stripes painted on or like satin in a low sun
 var dp=0.;let rx=dpdx(o.r);let ry=dpdy(o.r);let Pa=dpdx(o.w);let Pb=dpdy(o.w);if(o.id<2u){let sq_=squeeze(o.wa,o.wb,normalize(cross(rx,ry)+vec3f(0.,0.,1e-12)));if(sq_.w>.03){let lam=select(.034,.080,o.id==0u);let be=select(.32,0.,o.id==0u);var w=waves(o.r,sq_.xyz,lam);let am=min(sq_.w*select(1.,.6,o.id==0u),select(.17,.20,o.id==0u)*mix(.40,1.,smoothstep(.05,.5,abs(dot(N,F.sun.xyz)))))*mix(.25,1.,smoothstep(.08,.50,abs(dot(gn,V))))*select(1.,mix(.15,1.,smoothstep(.16,.30,o.r.z)),o.id==1u)*mix(.45,1.30,smoothstep(.30,.62,fb2(vec2f(o.r.x*11.+o.r.y*8.,o.r.z*10.)+3.)))*lam/6.2831853*F.siz.z*(1.-.85*band_)*mix(.15,1.,loose_)*select(1.,.65,o.id==0u&&F.who.y>.5); // where the sun only brushes cloth, narrow ridges stand out like the barbs of a feather or like crumpled paper, so they lie flatter there
   let g=w.yzw*(1.-2.*be*w.x)*am;let r1=cross(Pb,N);let r2=cross(N,Pa);let dt=dot(Pa,r1);N=normalize(abs(dt)*N-sign(dt)*(dot(g,rx)*r1+dot(g,ry)*r2)+N*1e-12);dp=sat(-w.x*.9+.1)*min(sq_.w*1.6,1.);if(dot(N,V)<.02){N=normalize(N+V*(.02-dot(N,V)));}}}
 m.occ*=1.-.50*dp;if(o.id==1u){m.alb*=1.-.22*dp;}else if(o.id==0u&&F.who.y>.5){m.alb*=1.-.20*max(dp,max(hollow,0.));}
 // white cotton lights up its own folds: light that misses the eye bounces on to the cloth opposite, so a hollow is never as deep as it is dark (Jimenez 2016)
 if(o.id==0u){let a=m.occ;m.occ=max(a,((a*(2.0404*.6-.3324)-(4.7951*.6-.6417))*a+(2.7552*.6+.6903))*a);}
 if(o.id==1u){rel*=mix(.45,1.,smoothstep(.05,.5,abs(dot(gn,F.sun.xyz))))*mix(.5,1.,smoothstep(.12,.26,o.r.z));}
 if(o.id==1u||o.id==5u){let r1=cross(Pb,N);let r2=cross(N,Pa);let dt=dot(Pa,r1);N=normalize(abs(dt)*N-sign(dt)*(dot(rel,rx)*r1+dot(rel,ry)*r2)+N*1e-12);}
 N=bump(o.w,N,hgt);
 let L=F.sun.xyz;let nv=max(dot(N,V),.02);near_(F.brd.x,noiseT(o.p.xy+17.));let sw=shadowW(o.w,gn,noiseT(vec2f(9.,5.)),12,1.)*carS(o.w);soft_=select(.0021,select(.0065,.0105,o.id==0u),o.id<2u||o.id==11u);let sr=shadowR(o.w,gn,select(o.p.xy,vec2f(23.,41.),o.id==0u&&!ff));let vis=sw*sr.x;let nl=dot(N,L);let gv=dot(gn,V);let gg=vec2f(dpdx(gv),dpdy(gv));
 var c=vec3f(0.);let E=F.sunE.rgb;
 let wrap=sat(nl)*smoothstep(0.,.16,nl);var dif=vec3f(wrap*vis)*(1.-.16*max(hollow,0.));
 // skin: light spreads a little way round the edge of the shade, red furthest
 if(o.id==5u){let w=vec3f(.085,.036,.020);let x=clamp((vec3f(nl)+w)/(1.+w),vec3f(0.),vec3f(1.));let own=1.-smoothstep(.008,.035,sr.y);let vk=sw*max(sr.x,own*(1.-smoothstep(.05,.36,nl))*.92);dif=x*x*(1.+w)*vec3f(pow(vk,.85),pow(vk,.96),vk);}
 if(o.id<2u||o.id==11u){let w=select(.05,.12,o.id==0u);let x=sat((nl+w)/(1.+w));let own=1.-smoothstep(.010,.055,sr.y);dif=vec3f(pow(x,select(1.35,1.45,o.id==0u))*(1.+w)*.93*sw*max(sr.x,own*(1.-smoothstep(.05,.42,nl))*.85))*(1.-.16*max(hollow,0.))*select(.62,1.,ff);}
 let ks=select(1.,.22,o.id==6u);// skin takes part of the light in and gives it back elsewhere, thin cotton lets part of it through, and between the ribs of denim the blue threads lie in shade: none of them gets as bright in full sun as paint of its colour
 if(o.id==5u){dif*=vec3f(1.)-.38*sat(dif.g);}else if(o.id==0u){dif*=vec3f(1.)-.22*sat(dif.g);}else if(o.id==1u){dif*=vec3f(1.)-vec3f(.46,.40,.34)*sat(dif.g);}
 c+=m.alb/PI*E*dif;c+=sunSpec(N,V,L,m.rough,m.f0)*E*vis*ks*select(1.,select(1.,.62,o.id==5u)*(1.-.85*sat(dot(-V,L)*1.3)),o.id<2u||o.id==5u); // fuzz and down break up the mirror that smooth things turn into when light grazes them
 if(m.sheen.x>0.&&wrap*vis>0.){let H=normalize(V+L);let nh=sat(dot(N,H));let ia=1./m.sr;let sn=sqrt(max(1.-nh*nh,0.));let D=(2.+ia)*pow(sn,ia)/(2.*PI);let Vz=1./(4.*max(sat(nl)+nv-sat(nl)*nv,.02));c+=m.sheen*4.*D*Vz*wrap*E*vis;}
 var rim=vec3f(0.);let bk_=pow(sat(.5-.5*dot(V,L)),2.);if(o.id<=5u&&bk_*sw>.002){let k=select(vec3f(0.),select(select(select(vec3f(.024,.023,.021),select(vec3f(.062,.058,.050)*(1.-.85*ink_),vec3f(.016,.0042,.0032),F.who.y>.5),o.id==0u),vec3f(.014,.013,.012),o.id==3u),vec3f(.018,.011,.007),o.id==5u),o.id!=4u);let own_=max(sr.x,1.-smoothstep(.03,.09,sr.y));let nr=select(nv,mix(nv,max(dot(gn,V),.02),.75),o.id==1u);c+=k*E*pow(1.-nr,select(3.,2.,o.id==0u))*sat(nl*.72+.34)*bk_*sw*own_;
  // against the sun the fuzz on cotton and the down on skin catch fire along the outline: a line three millimetres wide, many times as bright as the cloth beside it, broken where the fuzz is thin. it is measured from the outline, or it would spread into a patch where an arm points at the camera
  let fz=select(select(select(vec3f(1.60,1.45,1.18)*(1.-.7*ink_),vec3f(.52,.155,.10),F.who.y>.5),vec3f(.62,.59,.56),o.id==1u),select(select(vec3f(.34,.31,.27),vec3f(.50,.44,.35),o.id==4u),vec3f(2.0,1.04,.54)*(.55+.6*hair_),o.id==5u),o.id>1u);let edge=sat(1.-max(gv,nv*.8));
   // ol is how far off the outline is, in dots. the line belongs to the long sides of an arm, not to the bend of the elbow that crosses it, and a flat side seen edge on is no outline
   let gl=max(length(gg),1e-4);let ol=.5*abs(gv)/gl;var along=smoothstep(.006,.030,gl);if(o.id==5u&&abs(o.r.x)>.13){let aa=vec3f(.622*sign(o.r.x),-.381,-.663);let ga=vec2f(dot(dX,aa),dot(dY,aa));let au=dot(vec3f(abs(o.r.x),o.r.y,o.r.z)-ARM_E,ARM_V)/ARM_L;along*=1.-.9*smoothstep(.55,.90,abs(dot(ga,gg))/max(length(ga)*gl,1e-9))*(1.-smoothstep(.10,.30,au));}
   // cloth stacked over the shoe is seen edge on all over: there it has no outline to glow. nor has a leg of the jeans below the seat but on its outer side: elsewhere the edges are folds between thigh and thigh or thigh and calf, and glowing they look torn
   let e2=edge*edge;let lw=.0030/max(ds*F.cR.w,1e-5);let ln=ol/clamp(lw,1.6,3.);let line_=exp(-ln*ln)*min(lw*lw,1.)*clamp(lw,1.,1.6)/1.6*along;let lint=.58+.9*(vn2(vec2f((o.r.x+o.r.y)*430.,(o.r.z-o.r.y)*390.))-.5)*smoothstep(.0040,.0015,px);rim=select(1.,1.-.94*smoothstep(.0,.14,.5-.5*(abs(o.r.x)-legC(o.r.z).x)/max(distance(vec2f(abs(o.r.x),o.r.y),legC(o.r.z)),1e-4))*(1.-smoothstep(.80,.88,o.r.z)),o.id==1u)*fz*E*(line_+select(.05,.015,o.id<2u)*e2*e2)*lint*select(1.,smoothstep(.28,.44,o.r.z),o.id==1u||(o.id==2u&&o.r.z>.0965))*smoothstep(-.5,.1,nl)*bk_*bk_*sw*max(sr.x,1.-smoothstep(.012,.05,sr.y))*select(1.,smoothstep(.0050,.0022,px),o.id==4u);}
 // light coming through thin cloth, skin and rubber
 if(m.tr.x>0.&&sw>0.&&nl<.12){let th=select(sr.y,0.,sr.x>.99);c+=m.tr*select(1.,mix(.02,1.,thin_),o.id==0u)/PI*E*sat(-nl*.9+.1)*exp(-th*70.*(1.-.75*thin_))*sw;}
 // soft light: traced ahead of time for this pose
 let bl=length(o.l.xyz);let bd=normalize(mix(N,o.l.xyz/max(bl,1e-4),.22));let open=sat(o.l.w)*m.occ;
 let sk=u32(F.who.y);var e0=lit(sk,o.w,bd);
 // where the road lies in the sun, white cotton lit from below by it alone takes the road's own colour and brightness, and vanishes in front of it like glass: only a third of that light is used
 if(o.id==0u){e0=mix(e0,soft(sk,o.w,bd),.65*sw);}
let up=soft(sk,o.w,vec3f(0.,0.,1.));
 let oc_=o.oc;
 // the soft light comes mostly from one side: what faces it is bright, what turns away or lies in the shade of an arm or the head is dark. that gives him his round shape where no sun reaches him
 // deep in a gorge the walls all round give him light as well, and his far side does not go black
 let dp_=deep(sk)*(1.-sw);let kd=dot(mix(gn,N,.55),F.key[sk].xyz);var oc=mix(select(mix(.18,.45,sw),.78,o.id==1u||o.id==2u),mix(1.6,1.42,sw),sat(kd*.62+.38)*mix(.30,1.,oc_.y));oc=mix(oc,max(oc,1.15),.6*dp_);let a0_=max(o.l.w,select(select(select(.05,.16,o.id==5u),.10,o.id<2u),select(.12,.18,ff),o.id==0u));
 // the traced shade of the pose and that of the bars tell mostly of the same limbs: the darker one counts, and a little of both
 var am_=mix(a0_*oc_.x,min(a0_,oc_.x),.7)*m.occ*(1.-select(.46,.26,o.id==0u)*max(hollow,0.)+.10*max(-hollow,0.))*oc;
 // light that misses the eye strikes the cloth opposite, so a hollow in something pale is never as deep as it is dark, and it takes on the colour (Jimenez 2016)
 let mb=max(vec3f(am_),((am_*(2.0404*m.alb-.3324)-(4.7951*m.alb-.6417))*am_+(2.7552*m.alb+.6903))*am_);
 let el=dot(e0,vec3f(.2126,.7152,.0722));var amb=e0*mb;
 if(o.id==5u){amb=mix(amb,dot(amb,vec3f(.2126,.7152,.0722))*vec3f(1.21,.97,.69),.55)*1.42;} // light that has gone through skin comes out red, wherever it came from: in shade an arm keeps its warmth
 // road and rock are drawn brighter in deep shade than traced (fsRoad, lift), so he is too, dark cloth most, or he stands before them like a cut-out
 amb*=1.+dp_*select(select(.30,.45,o.id==5u),1.5,o.id==1u||o.id==2u);
 // relief shows in shade too: a slope turned to the bright side gets more than its neighbour
 {let k=vec3f(.2126,.7152,.0722);amb*=clamp(pow(dot(soft(sk,o.w,N),k)/max(dot(soft(sk,o.w,gn),k),1e-5),select(.8,mix(1.7,.9,sw),o.id<2u)),.35,2.);}
 // seen against the sun he is lit by all that shines toward the camera's side of him: the bright road, the haze, the sky behind the camera. without it the dark clothes sink into black
 let ag=pow(sat(dot(-V,L)*1.15),2.);{let k=vec3f(.2126,.7152,.0722);let u0=dot(up,k);let x=dot(amb,k)/max(u0,1e-6);amb*=1.+ag*select(select(3.2,select(3.0,3.6,F.who.y>.5),o.id==0u),5.6,o.id==1u||o.id==2u)/(1.+6.*x*x); // what already sees the sky needs none of it
  amb*=clamp(1.+ag*select(select(1.9,1.4,o.id==0u),.8,F.bod[0].w>0.||(o.id==0u&&F.who.y>.5))*(N.z-gn.z),.45,1.9); // the folds of a back in shade are drawn by the sky above
  // the side turned to the camera looks at blue sky behind it, so his back is cool. what turns away from the camera, the edge of an arm, flank or shin, looks at the road that glares under the sun: that light is warm and wraps softly round him, wider than the fine line of the fuzz
  let sh_=dot(normalize(L.xy),N.xy);amb=mix(amb,dot(amb,k)*vec3f(.90,1.,1.20),ag*.75*sat(-sh_*1.4+.1)*select(1.,.35,o.id==5u));let gl_=sat(sh_*.62+.55);amb+=u0*vec3f(1.45,1.04,.60)*5.5*ag*gl_*gl_*gl_*(.75-.25*N.z)*mix(.2,1.,sw)*mix(.35,1.,am_);}
 if(F.bod[0].w>0.){amb=mix(amb,dot(amb,vec3f(.2126,.7152,.0722))*mix(vec3f(1.16,.98,.84),vec3f(1.03,1.,.97),max(sat(ag*1.6),.35)),(1.-sw*sr.x)*.85);
  // what already looks at the sky or at the sunlit slope needs none of it, or a knee stands out white from a leg in shade
  let xl=dot(amb,vec3f(.2126,.7152,.0722))/max(dot(up,vec3f(.2126,.7152,.0722)),1e-6);amb*=1.+select(.25,1.1,o.id==1u||o.id==2u)*(1.-ag)*(1.-sw*sr.x)/(1.+3.*xl*xl);if(o.id==1u){amb/=1.+.12*xl;}} // lying on a shaded slope he also gets what the sunlit ground round about throws back, not sky alone
 // in a shaded bend the road ahead still lies in the sun: it lights what is turned that way, his sides and the far edge of every fold
 if(sw<.99&&o.id<6u){let fw=normalize(vec3f(-V.xy,-.10*length(V.xy)));let q=sat(dot(N,fw)*.60+.42);amb+=env(fw,2)*vec3f(1.12,1.,.80)*1.8*q*q*(1.-sw)*mix(.3,1.,am_)*(1.-inside_);}
 // inside a sleeve or under the hem hardly any sky comes in, and what comes through the cotton is warm. as bright as the outside it would look like glass
 amb*=mix(vec3f(1.),vec3f(.54,.48,.41),inside_);
 c+=m.alb*amb;
 let R=reflect(-V,N);let so=sat(open*1.15+.05)*smoothstep(-.35,.45,dot(R,o.l.xyz/max(bl,1e-4))-(1.-open)*.5);c+=envR(R,m.rough)*envB(m.f0,m.rough,nv)*so*ks*select(select(1.,.4,o.id<2u),.80,o.id==5u);c+=e0*m.sheen*3.*pow(1.-nv,3.)*open;
 if(m.coat>0.){let f=.10+.90*pow(1.-nv,5.);c=c*(1.-f)+mirror(R,px)*f*so+sunSpec(N,V,L,.13,vec3f(.04))*E*vis;}
 // no bright rim inside a sleeve or under the hem: his own body shades it
 if(o.id==0u){rim*=1.-.8*inside_;}
 c+=rim;
 var fo:FO;fo.c=vec4f(fog(c,o.w),1.);let a=o.c.xy/o.c.w;let b=o.q.xy/o.q.w;fo.v=vec4f((a-b)*vec2f(.5,-.5),.985,0.);if(F.dbg.x==1.){fo.c=vec4f(vec3f(open),1.);}if(F.dbg.x==2.){fo.c=vec4f(N*.5+.5,1.);}if(F.dbg.x==6.){fo.c=vec4f(fract(f32(o.id)*vec3f(.37,.61,.83)+.1),1.);}return fo;}`;
export const WORLD=/*wgsl*/`
const DEEP=false; // whether land far toward the sun, on other legs of the road or on the hills behind it, throws its shade as well. main.js puts in what the run says (RUN.SHADE)
const LINE=1088.; // the metre of the road the finish is painted on. main.js puts in that of the run
struct VI{@location(0) p:vec3f,@location(1) n:vec3f,@location(2) a:vec4f};
struct IN{@location(3) i0:vec4f,@location(4) i1:vec4f,@location(5) l:vec4f};
struct VO{@invariant @builtin(position) p:vec4f,@location(0) w:vec3f,@location(1) n:vec3f,@location(2) a:vec4f,@location(3) c:vec4f,@location(4) q:vec4f,@location(5) sd:vec3f,@location(6) l:vec4f};
struct FO{@location(0) c:vec4f,@location(1) v:vec4f};
fn fin(P:vec3f,n:vec3f,a:vec4f,sd:vec3f,l:vec4f)->VO{var o:VO;o.l=l;let W=vec4f(P,1.);o.p=F.vp*W;o.w=P;o.n=n;o.a=a;o.c=F.vpN*W;o.q=F.vpP*W;o.sd=sd;return o;}
@vertex fn vs(v:VI,@location(5) l:vec4f)->VO{return fin(v.p,v.n,v.a,vec3f(0.),l);}
// what stands nearer to the sun than the wide shade map reaches is laid flat on its near side, so that its shade is not lost
fn wideP(p:vec3f)->vec4f{var o=F.sunW*vec4f(p,1.);if(DEEP){o.z=max(o.z,0.);}return o;}
@vertex fn vsS(v:VI)->@builtin(position) vec4f{return wideP(v.p);}
@vertex fn vsN(v:VI)->@builtin(position) vec4f{return F.sunN*vec4f(v.p,1.);}
fn turn(i:IN,q:vec3f)->vec3f{let c=cos(i.i1.x*6.2831853);let s=sin(i.i1.x*6.2831853);return vec3f(q.x*c-q.y*s,q.x*s+q.y*c,q.z);}
fn inst(v:VI,i:IN)->vec3f{var q=v.p*i.i0.w;if(v.a.z>5.9&&v.a.z<6.3){q.z*=min(1.36,(.64+.72*fract(i.i1.y*7.31))*mix(.62,1.50,.5+.5*sin(i.i0.x*.47+1.9*sin(i.i0.y*.37+i.i0.x*.11))));q=vec3f(q.xy*(.8+.5*fract(i.i1.y*13.7)),q.z);}let k=max(q.z,0.);return turn(i,q+vec3f((i.i1.w-.50196)*.75*k*(.6+.05*k),(fract(i.i1.y*9.7)-.5)*abs(i.i1.w-.50196)*.5*k,0.))+i.i0.xyz;}
fn windo(P:vec3f,h:f32)->vec3f{let t=F.t.x;return vec3f(sin(t*2.3+P.x*.7+P.y*.4)+.5*sin(t*5.1+P.y*1.7),cos(t*1.9+P.y*.6)+.4*sin(t*6.3+P.x*2.1),0.)*h*h*.10;}
// gusts run over the slopes from the sea, and everything that rushes past drags the grass at the road's edge along with it. xy: how far a blade a metre tall is pushed, z: how hard the gust blows here
fn gust(P:vec2f)->f32{return smoothstep(.46,.80,vn2((P-vec2f(.80,.60)*F.t.x*7.5)*vec2f(.085,.13))*.72+vn2((P-vec2f(.80,.60)*F.t.x*9.)*.31+5.)*.28);}
fn sway(P:vec2f)->vec2f{let g=gust(P);var o=vec2f(.80,.60)*g*(.30+.07*sin(F.t.x*9.+P.x*1.3+P.y*.9));
 let go=F.cam.xy-F.camP.xy;let sp=length(go)/max(F.cU.w,.004);if(sp>4.&&F.cU.w>0.){let f=normalize(go);let e=P-F.rm[3].xy;let a=dot(e,f);let c=abs(e.x*f.y-e.y*f.x);let k=exp(-sq2(c/2.6))*smoothstep(1.2,-.6,a)*smoothstep(-11.,-1.5,a)*min(sp/26.,1.2);o+=f*k*(.42+.16*sin(F.t.x*31.+P.x*5.+P.y*3.));}
 for(var i=0;i<3;i++){let q=F.carA[i];if(q.z<-9e3){continue;}let f=vec2f(sin(q.w),cos(q.w));let e=P-q.xy;let a=dot(e,f);let c=abs(e.x*f.y-e.y*f.x);if(c<6.&&a<4.&&a>-16.){o+=f*exp(-sq2(c/3.6))*smoothstep(3.4,1.,a)*smoothstep(-15.,-2.5,a)*(.55+.2*sin(F.t.x*27.+P.x*4.+P.y*3.));}}return o;}
fn sq2(x:f32)->f32{return x*x;}
// blade of grass: a = height 0..1, random, 6, half width with sign. never thinner than about a pixel, and turned a little to face the camera, so a field stays full far away. from four to sixty metres the tip keeps half a pixel too, or seed heads float as loose dots over a stalk that is not there
@vertex fn vsI(v:VI,i:IN)->VO{var P=inst(v,i);var a=v.a;var z=i.i0.w;
 if(v.a.z>5.9&&v.a.z<6.3){let T=turn(i,vec3f(-v.n.y,v.n.x,0.)/max(length(v.n.xy),1e-4));let W0=v.a.w*i.i0.w;P-=T*W0;let e=F.cam.xyz-P;let d=length(e);let W=W0*mix(.62,1.,smoothstep(2.,9.,d));let F_=cross(e/d,vec3f(0.,0.,1.));let tt=normalize(T+F_*select(-.8,.8,dot(T,F_)>=0.));let w=max(abs(W),d*F.cR.w*.62*(1.-.8*v.a.x+.42*v.a.x*smoothstep(4.,9.,d)*smoothstep(60.,35.,d)));P+=tt*sign(W)*w+windo(i.i0.xyz,v.p.z*i.i0.w);if(d<70.){let h=max(v.p.z*i.i0.w,0.);let y=sway(i.i0.xy)*(1.-smoothstep(45.,70.,d));P+=vec3f(y*h,-.42*dot(y,y)*h);}}
 if(F.bod[0].w>0.&&v.a.z>5.9&&v.a.z<6.3){let b0=i.i0.xyz;let q=b0.xy-F.bod[0].xy;if(dot(q,q)<6.){var dm=9.;var aw=vec2f(0.);for(var j=0;j<6;j++){let e=b0.xy-F.bod[j].xy;let l=length(e)-F.bod[j].w;if(l<dm){dm=l;aw=e;}}let k=1.-smoothstep(.10,.62,dm);let h=max(P.z-b0.z,0.);P+=vec3f(normalize(aw+vec2f(1e-4))*h*.75*k,-h*.93*k);}
  // and between the body and the camera it is pushed down as far as the view needs, or seed heads speckle whoever lies in it
  let m=(F.bod[0].xyz+F.bod[1].xyz+F.bod[3].xyz)/3.;let g=F.cam.xyz-m;let L=max(length(g.xy),.1);let u=g.xy/L;let e=b0.xy-m.xy;let al=dot(e,u);if(al>0.&&al<min(L,3.6)){let k=(1.-smoothstep(.55,1.05,abs(e.x*u.y-e.y*u.x)))*smoothstep(0.,.35,al)*(1.-smoothstep(2.6,3.6,al));let h=max(P.z-b0.z,0.);let r=max(m.z-.12+g.z*al/L-b0.z,.05);if(h>r){P+=vec3f(-u.yx*vec2f(1.,-1.)*sign(e.x*u.y-e.y*u.x+1e-4)*(h-r)*.6*k,-(h-r)*k);}}}
 var N=turn(i,v.n);
 if(v.a.z>9.9&&v.a.z<20.){let k=max(P.z-i.i0.z,0.);P+=vec3f(sin(F.t.x*1.3+i.i0.x*.7)+.4*sin(F.t.x*4.1+P.x*1.7+P.z*2.1),cos(F.t.x*1.1+i.i0.y*.6)+.4*cos(F.t.x*3.7+P.y*1.9),0.)*.0035*k;}
 if(abs(v.a.z-9.3)<.05){let t=F.t.x*6.3+i.i0.x*1.7;let q=v.a.x*4.4-t;let k=v.a.x*(.35+.65*v.a.x);let d=k*(.115*sin(q+v.a.y*1.6)+.045*sin(q*1.9+v.a.y*7.+1.));let dd=(k*(.51*cos(q+v.a.y*1.6)+.37*cos(q*1.9+v.a.y*7.+1.))+.13*sin(q+v.a.y*1.6))/.78;P+=turn(i,vec3f(0.,d,0.))*z;N=turn(i,normalize(vec3f(dd,-1.,.25*k*cos(q*1.9+v.a.y*7.+1.))));}
 if(v.a.z>39.5){let e=normalize(vec3f(F.cam.xy-i.i0.xy,0.));let R=vec3f(-e.y,e.x,0.);P=i.i0.xyz+R*v.p.x*z+vec3f(0.,0.,v.p.z*z);N=normalize(R*v.n.x*.95+vec3f(0.,0.,v.n.y*1.25-.25)+e*.55);}
 return fin(P,N,a,vec3f(i.i1.y,i.i1.z,z),i.l);}
@vertex fn vsIS(v:VI,i:IN)->@builtin(position) vec4f{return wideP(inst(v,i));}
@vertex fn vsIN(v:VI,i:IN)->@builtin(position) vec4f{return F.sunN*vec4f(inst(v,i),1.);}
// stones and cones: turned any way about their own middle (c), and where they were one picture ago
struct LI{@location(3) a:vec4f,@location(4) q:vec4f,@location(5) b:vec4f,@location(6) qb:vec4f,@location(7) c:vec4f};
fn rq(q:vec4f,v:vec3f)->vec3f{let t=2.*cross(q.yzw,v);return v+q.x*t+cross(q.yzw,t);}
@vertex fn vsLoose(v:VI,i:LI)->VO{let p=(v.p-i.c.xyz)*i.a.w;var o=fin(i.a.xyz+rq(i.q,p),rq(i.q,v.n),v.a,vec3f(i.c.w,1.,-1.),vec4f(vec3f(up0()),1.));o.q=F.vpP*vec4f(i.b.xyz+rq(i.qb,p),1.);return o;}
// a cone that has stood on roads for years: faded orange, two white bands that throw the light back, scuffs, a black foot
@fragment fn fsCone(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;let N=normalize(o.n);near_(F.brd.x,.5);let h=o.a.x;let foot=o.a.w>1.5;let q=vec2f(o.a.y*9.+o.sd.x*31.,h*6.);let n=fb2(q*2.1);let n2=vn2(q*vec2f(9.,31.));
 let band=select(0.,1.,!foot&&((h>.44&&h<.60)||(h>.70&&h<.82)));var alb=mix(vec3f(.62,.105,.018),vec3f(.66,.62,.56),band);alb=mix(alb,vec3f(lum3(alb))*vec3f(1.1,.92,.78),.16+.22*n);alb*=1.-.55*smoothstep(.62,.86,n2*.6+n*.55);alb=mix(alb,vec3f(.21,.165,.115),smoothstep(.30,.02,h)*(.35+.5*n));if(foot){alb=mix(vec3f(.030,.029,.028),vec3f(.17,.14,.10),.25+.5*fb2(o.w.xy*14.));}
 let nl=dot(N,L);let sh=shadowW(o.w,N,noiseT(o.p.xy),6,1.)*shadowR(o.w,N,o.p.xy).x*carS(o.w);let nv=max(dot(N,V),.03);let rg=select(select(.46,.30,band>.5),.78,foot);let f0=vec3f(.04);let op=select(.62+.38*smoothstep(0.,.5,h),.5,foot);
 let am=alb*env(N,0)*op;var c=(alb/PI*sat(nl)+sunSpec(N,V,L,rg,f0))*E*sh+am+envR(reflect(-V,N),rg)*envB(f0,rg,nv)*op;
 if(!foot){c+=alb*alb*E/PI*.16*sat(-nl)*sh;} // thin plastic: the lit side glows through a little
 c+=band*vec3f(.80,.78,.72)*E/PI*pow(sat(dot(V,L)),24.)*sh*.8;
 var fo:FO;fo.v=vel(o,1.,shr(am,c));fo.c=vec4f(fog(c,o.w),1.);return fo;}
// leaves let light through their gaps: the shadow maps draw them with the holes
struct LS{@builtin(position) p:vec4f,@location(0) uv:vec3f};
@vertex fn vsLS(v:VI,i:IN)->LS{var o:LS;o.p=wideP(inst(v,i));o.uv=v.a.xyz;return o;}
@vertex fn vsLN(v:VI,i:IN)->LS{var o:LS;o.p=F.sunN*vec4f(inst(v,i),1.);o.uv=v.a.xyz;return o;}
@fragment fn fsLS(o:LS){let a=textureSample(tTree,sW,o.uv.xy,i32(clamp(o.uv.z-9.5,0.,9.))).a;if(o.uv.z<19.5&&a<.08+.84*ign(o.p.xy)){discard;}}
fn vel(o:VO,k:f32,sh:f32)->vec4f{let a=o.c.xy/o.c.w;let b=o.q.xy/max(o.q.w,1e-3);return vec4f((a-b)*vec2f(.5,-.5),k,sh);}
// where on the ground this pixel was looking one frame ago; the blur follows the true path of the camera
fn drift(P:vec3f,n:vec3f,c:vec4f)->vec3f{let nd=c.xy/c.w;let d=F.pF.xyz+F.pR.xyz*nd.x+F.pU.xyz*nd.y;let dn=dot(d,n);if(abs(dn)<1e-5){return vec3f(0.);}let t=dot(P-F.camP.xyz,n)/dn;if(t<=0.){return vec3f(0.);}var m=P-(F.camP.xyz+d*t);let l=length(m);return m*min(1.,3./max(l,1e-3))*F.t.z;}
fn lum3(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
fn shr(a:vec3f,c:vec3f)->f32{return sat(lum3(a)/max(lum3(c),1e-6));} // how much of the light here is soft light, which the corner shading may take away
fn up0()->f32{return lum3(env(vec3f(0.,0.,1.),0));}
// a bank in shade close by is lit by the sunny half of the road as well: warmer and brighter than the sky alone makes it. there the blur is halved too, or the wall beside the rider turns into a dark smear
fn close(P:vec3f)->f32{return smoothstep(26.,7.,distance(F.cam.xyz,P));}
fn dim(l:vec3f)->f32{return smoothstep(.95,.35,lum3(l)/up0());} // 1 in deep shade, 0 under the open sky
// earth and dry grass are yellow, the open sky's light is blue, and the two multiplied make green. in truth the sunny slopes round about light every shade as well and take the blue out of it
fn calm(l:vec3f,k:f32)->vec3f{return mix(l,lum3(l)*vec3f(1.09,.99,.90),k);}
fn lift(l:vec3f,P:vec3f)->vec3f{let far=distance(F.cam.xyz,P);let mid=smoothstep(2.,14.,far)*smoothstep(260.,110.,far); // dry grass and stones under an evening sky are grey, never teal
 return l*mix(vec3f(1.),vec3f(1.12,1.01,.88),mid)*mix(vec3f(1.),vec3f(2.60,1.94,1.38),smoothstep(75.,16.,distance(F.cam.xyz,P))*dim(l))+up0()*vec3f(.085,.060,.038)*dim(l)*smoothstep(75.,16.,distance(F.cam.xyz,P));}
fn gd(l:i32,uv:vec2f,ga:vec2f,gb:vec2f)->vec3f{return textureSampleGrad(tG,sW,uv,l,ga,gb).rgb;}
fn gn(l:i32,uv:vec2f,ga:vec2f,gb:vec2f)->vec3f{return textureSampleGrad(tGN,sW,uv,l,ga,gb).rgb*2.-1.;}
fn frameOf(P:vec3f,N:vec3f,uv:vec2f)->mat3x3f{let a=dpdx(P);let b=dpdy(P);let u=dpdx(uv);let v=dpdy(uv);let p=cross(b,N);let q=cross(N,a);let T=p*u.x+q*v.x;let B=p*u.y+q*v.y;let k=inverseSqrt(max(max(dot(T,T),dot(B,B)),1e-20));return mat3x3f(T*k,B*k,N);}
// what faces the ground is lit by warm earth and road, what faces up by the sky: relief that shows in the shade too
fn facing(z:f32)->vec3f{return mix(vec3f(1.22,1.,.76),vec3f(.93,1.,1.10),sat(z*.5+.5));}
// small scanned rocks, bushes, the parked car
// a second, finer rock laid over a scan from three sides, so that a big one holds up close by. xyz: the normal with its relief, w: light and dark
fn grit(P:vec3f,N0:vec3f,near:f32,gx:vec3f,gy:vec3f)->vec4f{let q=P/2.1;if(near<=.01){return vec4f(N0,1.);}var w=pow(abs(N0),vec3f(6.));w/=w.x+w.y+w.z;var h=vec3f(0.);var t=vec3f(0.);
  if(w.x>.08){t+=w.x*gd(4,q.yz,gx.yz,gy.yz);let k=gn(4,q.yz,gx.yz,gy.yz);h+=w.x*vec3f(0.,k.x,k.y);}
  if(w.y>.08){t+=w.y*gd(4,q.xz,gx.xz,gy.xz);let k=gn(4,q.xz,gx.xz,gy.xz);h+=w.y*vec3f(k.x,0.,k.y);}
  if(w.z>.08){t+=w.z*gd(4,q.xy,gx.xy,gy.xy);let k=gn(4,q.xy,gx.xy,gy.xy);h+=w.z*vec3f(k.x,k.y,0.);}
  return vec4f(normalize(N0+(h-N0*dot(h,N0))*.75*near),mix(1.,clamp(lum3(t)/.165,.35,1.7),.75*near));}
// what stands between the camera and a fallen rider, or right in front of the lens, is left out pixel by pixel
fn inTheWay(w:vec3f,px:vec2f)->bool{if(F.bod[0].w<=0.){return false;}let c=w-F.cam.xyz;let b=(F.bod[0].xyz+F.bod[1].xyz)*.5-F.cam.xyz;let L=length(b);let u=b/L;let al=dot(c,u);let k=min(smoothstep(1.1,2.6,length(c)),1.-.97*smoothstep(1.15,.55,length(c-u*al))*smoothstep(.22,.60,L-al)*step(0.,al));return k<.5+.34*(noiseT(px)-.5);} // a narrow seam, and nothing left beyond it: a few stray dots of a thing gone by would dance on him
// stones have nothing cut out of them. kept apart from the plants, a card that looks what is in front before it colours in can leave out all they hide
@fragment fn fsRock(o:VO,@builtin(front_facing) ff:bool)->FO{return prop(o,ff,false);}
@fragment fn fsProp(o:VO,@builtin(front_facing) ff:bool)->FO{let plant=i32(o.a.w+.5)==6;if(plant&&inTheWay(o.w,o.p.xy)){discard;}return prop(o,ff,plant);}
fn prop(o:VO,ff:bool,plant:bool)->FO{let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;var G=normalize(o.n);let ly=i32(o.a.w+.5);let uv=o.a.xy;let M3=frameOf(o.w,G,uv);if(plant&&!ff){G=-G;}let wx=dpdx(o.w)*F.cF.w/2.1;let wy=dpdy(o.w)*F.cF.w/2.1;
 let tx=textureSampleBias(tProp,sW,uv,ly,F.pF.w).rgb;let tn=textureSampleBias(tPropN,sW,uv,ly,F.pF.w).rgb*2.-1.;let lo=o.sd.z<0.;var N=normalize(M3*vec3f(tn.xy*select(1.25,.75,lo),max(tn.z,.15)));if(plant&&!ff){N=-N;}near_(F.brd.x,.5);
 var alb=tx*(.86+.30*o.sd.x);var gr_=1.;
 // a stone fallen from the slope carries the fine grain of its break with it, and earth in patches
 let gx=dpdx(uv)*F.cF.w*2.7;let gy=dpdy(uv)*F.cF.w*2.7;if(lo){let q=uv*2.7+o.sd.x*5.;let k=gn(4,q,gx,gy);N=normalize(N+M3*vec3f(k.xy,0.)*.70);gr_=clamp(lum3(gd(4,q,gx,gy))/.165,.45,1.6);}
 if(ly<4){alb=mix(vec3f(lum3(alb))*vec3f(1.12,1.,.83),alb,.16);alb=alb*mix(vec3f(1.12,1.10,1.06),vec3f(1.08,.97,.84),o.sd.x)*(.72+.5*fract(o.sd.x*7.3));let du=smoothstep(.35,.95,N.z)*.35;alb=mix(alb,vec3f(.30,.232,.158),du);alb=mix(alb,vec3f(.150,.118,.082),smoothstep(.25,-.45,G.z)*.65*step(1.5,f32(ly))*select(1.,0.,lo)); // dust on top, earth at the foot
  if(lo){alb=mix(alb*1.25*gr_,vec3f(.27,.195,.120)*(.6+.4*gr_),smoothstep(.42,.68,fb2(uv*4.3+o.sd.x*17.))*.6);}
 
  // living rock on the slope: weathered grey with rust and lichen, and dirt in its hollows
  if(ly<2&&o.sd.z>.9){let g=grit(o.w,N,1.-smoothstep(30.,95.,distance(F.cam.xyz,o.w)),wx,wy);N=g.xyz;let lu=lum3(tx);let pat=fb2(vec2f(dot(o.w.xy,vec2f(.83,.56))*.55,o.w.z*.62)+9.);let str_=vn2(vec2f(dot(o.w.xy,vec2f(.83,.56))*.95,o.w.z*.16+3.));let sp=vn2(o.w.xy*3.1+o.w.z*2.3);
   alb=mix(vec3f(lu)*mix(vec3f(1.02,1.,.97),vec3f(1.10,.99,.86),o.sd.x),tx,.12)*(.74+.34*fract(o.sd.x*7.3))*g.w;alb*=mix(vec3f(1.),vec3f(.52,.49,.47),smoothstep(.50,.80,str_)*.8);alb*=mix(vec3f(1.),vec3f(1.07,.93,.79),smoothstep(.50,.68,pat)*.7);alb=mix(alb,vec3f(.225,.225,.175)*(.7+.6*sp),smoothstep(.58,.78,sp*.5+pat*.62)*.5);alb*=1.-.45*smoothstep(.55,.15,lu/.24);alb=mix(alb,vec3f(.31,.235,.145)*(.6+.8*sp),smoothstep(.70,.95,N.z)*.6);}}
 let nl=dot(N,L);let sh=shadowW(o.w,G,noiseT(o.p.xy),6,o.sd.y)*shadowR(o.w,G,o.p.xy).x;let nv=max(dot(N,V),.03);let rg=select(select(.82,.62,ly==5),.7,plant);let f0=vec3f(.035);
 let op=clamp(lum3(o.l.rgb)/up0(),.30,1.25);let cav=.55+.45*tn.z*sat(lum3(tx)*4.+.35);
 // a stone that rolls over the road takes the light traced there, as the riders do
 var en=env(N,0);if(ly<4){en=calm(en,.35);}let am=select(alb*en*op*cav*(1.+.45*(1.-sh))*mix(vec3f(1.),vec3f(1.16,1.,.82),(1.-sh)*.8),alb*calm(soft(0u,o.w,N),.45)*cav*mix(.22,1.35,smoothstep(-.85,.25,N.z)),lo);// a low sun just grazes the flat top of a small stone: lit in full it would shine out of shaded ground like a disc in the air
 let flat_=select(smoothstep(.55,.85,G.z)*step(o.sd.z,.9),0.,plant||lo);var c=(alb/PI*sat(nl)*(1.-.55*flat_)+sunSpec(N,V,L,rg,f0)*(1.-.85*flat_))*E*sh+am;if(plant){c+=alb*vec3f(1.1,1.2,.6)/PI*E*sat(-nl)*.6*sh;}
 c+=envR(reflect(-V,N),rg)*envB(f0,rg,nv)*op*cav*.8;var fo:FO;fo.v=vel(o,1.,shr(am,c));fo.c=vec4f(fog(c,o.w),1.);return fo;}
// space broken into blocks: xyz how the nearest block's face leans, w how far its edge is
// cliffs: big scans with light traced to every corner beforehand, and a second, finer rock laid over them so they hold up close by
@fragment fn fsCliff(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;let G=normalize(o.n);let ly=i32(o.a.w+.5);let uv=o.a.xy;let M3=frameOf(o.w,G,uv);let d=distance(F.cam.xyz,o.w);
 let tx=textureSampleBias(tCl,sW,uv,ly,F.pF.w).rgb;let tn=textureSampleBias(tClN,sW,uv,ly,F.pF.w).rgb*2.-1.;var N=normalize(M3*vec3f(tn.xy*1.35,max(tn.z,.15)));near_(F.brd.x,.5);
 let q=o.w/2.6+o.sd.x*7.;let gx=dpdx(q)*F.cF.w;let gy=dpdy(q)*F.cF.w;let near=1.-smoothstep(22.,70.,d);var dl=1.;
 if(near>.01){var w=pow(abs(N),vec3f(6.));w/=w.x+w.y+w.z;var h=vec3f(0.);var t=vec3f(0.);
  if(w.x>.08){t+=w.x*gd(4,q.yz,gx.yz,gy.yz);let k=gn(4,q.yz,gx.yz,gy.yz);h+=w.x*vec3f(0.,k.x,k.y);}
  if(w.y>.08){t+=w.y*gd(4,q.xz,gx.xz,gy.xz);let k=gn(4,q.xz,gx.xz,gy.xz);h+=w.y*vec3f(k.x,0.,k.y);}
  if(w.z>.08){t+=w.z*gd(4,q.xy,gx.xy,gy.xy);let k=gn(4,q.xy,gx.xy,gy.xy);h+=w.z*vec3f(k.x,k.y,0.);}
  dl=mix(1.,clamp(lum3(t)/.165,.35,1.7),.72*near);N=normalize(N+(h-N*dot(h,N))*.62*near);}
 let sd_=dot(o.w.xy,vec2f(.83,.56));let str_=vn2(vec2f(sd_*.95+.5*vn2(vec2f(sd_*.4,o.w.z*.5)),o.w.z*.13+3.));let pat=fb2(vec2f(sd_*.55,o.w.z*.62)+9.);let spk=vn2(vec2f(sd_*7.,o.w.z*7.5));let lu=lum3(tx);let deep_=smoothstep(.62,.20,lu/.24);
 // one kind of stone all the way down the road: the scans bring their light and dark, and only a hint of their own colours, which are pink, teal and orange side by side
 var alb=min(mix(vec3f(lu)*mix(vec3f(1.05,.99,.89),vec3f(1.13,.985,.82),o.sd.x),tx,.13)*(.68+.20*o.sd.x)*dl,vec3f(.60));alb*=mix(vec3f(1.),vec3f(.52,.49,.46),smoothstep(.52,.80,str_)*.85);alb*=mix(vec3f(1.),vec3f(1.07,.93,.79),smoothstep(.50,.68,pat)*.75);alb=mix(alb,vec3f(.235,.228,.180)*(.7+.6*spk),smoothstep(.60,.78,spk*.55+pat*.62)*.45);alb*=1.-.55*deep_;
 // dust and dead grass lie on the ledges
 let top=smoothstep(.62,.92,N.z);alb=mix(alb,vec3f(.33,.255,.150)*(.6+.8*vn2(o.w.xy*9.)),top*.55);
 let nl=dot(N,L);let sh=shadowW(o.w,G,noiseT(o.p.xy),6,o.l.w)*shadowR(o.w,G,o.p.xy).x*step(-.05,dot(G,L));let nv=max(dot(N,V),.03);
 let dir=clamp(lum3(env(N,0))/max(lum3(env(G,0)),1e-5),.45,1.9);let cav=.45+.55*tn.z;let li=lift(o.l.rgb,o.w);let am=alb*mix(vec3f(lum3(li))*vec3f(1.07,1.,.90),li,.35)*facing(N.z)*dir*cav*(1.+.75*(1.-sh));
 var c=(alb/PI*sat(nl)+sunSpec(N,V,L,.80,vec3f(.035)))*E*sh+am;c+=envR(reflect(-V,N),.8)*envB(vec3f(.035),.8,nv)*sat(lum3(o.l.rgb)/up0())*cav*.7;
 var fo:FO;fo.v=vel(o,1.-.62*close(o.w),shr(am,c)*.8);fo.c=vec4f(fog(c,o.w),1.);if(F.dbg.x==3.){fo.c=vec4f(o.l.rgb,1.);}return fo;}
// a stripe of half width w seen through a slit of half width e: how much of the slit it fills. true as well where the stripe is thinner than a pixel, or where speed draws the picture out
fn stripe(d:f32,w:f32,e:f32)->f32{return (clamp(d+w,-e,e)-clamp(d-w,-e,e))/(2.*e);}
fn boxOf(d:vec2f,w:vec2f,e:vec2f)->f32{return stripe(d.x,w.x,e.x)*stripe(d.y,w.y,e.y);}
// one point of the road surface: colour, how much of it is paint, how much it shines
struct Rd{a:vec3f,p:f32,k:f32};
// q: along and across the road. e: half of what the pixel and the movement cover there. ms: the movement. det: the stones, 1 on average. h: their height. gx, gy: the pixel's sides. j: a dice for this pixel. the clouds and cracks lie in picture 6 of the reliefs (build/road.py)
fn roadAt(q:vec2f,e:vec2f,ms:vec2f,gx:vec2f,gy:vec2f,det:vec3f,h:f32,j:f32)->Rd{var o:Rd;var whole=1.;let px=max(abs(gx),abs(gy));let ay=abs(q.y);let sd=sign(q.y);let gm=gx+ms*select(-1.,1.,dot(gx,ms)>=0.); // gm: the pixel's side with the movement in it, so that dirt is drawn out like the stones
 let c1=gn(6,vec2f(q.y/11.+.2,q.x/83.),gx.yx/vec2f(11.,83.),gy.yx/vec2f(11.,83.));let c2=gn(6,vec2f(q.y/2.9+.4,q.x/17.3),gx.yx/vec2f(2.9,17.3),gy.yx/vec2f(2.9,17.3));
 // each lane was laid in lengths of its own, some older, some darker. where two lengths meet runs a seam
 let z=(q.x+31.+sd*17.)/87.;let zb=round(z);let zd=(z-zb)*87.;let old=mix(h21(vec2f(zb-1.,sd+4.)),h21(vec2f(zb,sd+4.)),sat(.5+zd/(2.*e.x)));
 // tyres have worn two tracks into each lane: darker, smoother, with more shine than the rough stone between them. oil has dripped in the middle
 let tw=ay-1.85+.13*c1.z;let trk=exp(-sq((abs(tw)-.78)/.33))*(.75+.5*c1.x);let oil=exp(-sq(tw/.25));let base=vec3f(.230,.226,.216)*mix(det,vec3f(1.),.30*trk);
 var a=base*(.80+.34*old)*(1.+.25*c1.x+.16*c2.z)*(1.-.46*trk)*(1.-.15*oil*(1.+.8*c2.x))*(1.-.35*stripe(zd,.02,e.x));o.k=1.+.7*trk;
 // repairs: squares of another age with a sealed edge
 let id=floor(q.x/19.);if(h21(vec2f(id,3.1))<.55){let rc=vec2f((id+.32+.36*h21(vec2f(id,7.7)))*19.,select(-1.95,1.95,h21(vec2f(id,5.3))>.5));let rs=vec2f(1.6+4.2*h21(vec2f(id,9.1)),1.05+.75*h21(vec2f(id,1.9)));let d=q-rc+vec2f(.012*sin(q.y*1.9),.008*sin(q.x*1.1)+.012*c2.x);
  // the younger ones are nearly black, the old ones paler than the road, and neither shares its tracks and cracks
  let in_=boxOf(d,rs,e);let ed=boxOf(d,rs+.022,e)-boxOf(d,rs-.012,e);let v=fract(h21(vec2f(id,4.7))*7.31);let t=select(.40+.42*v,1.12+.18*v,v>.70);a=mix(a,base*t*(1.+.14*c1.x+.10*c2.z)*(1.-.12*trk),in_);a=mix(a,vec3f(.036,.035,.034),sat(ed)*sat(.66+.5*c2.x+.4*c2.z));o.k=mix(o.k,1.,in_);whole=1.-in_;}
 // cracks: long ones and joints across the road, both sealed with tar in a wide dark band that wanders, and in a few places crazed asphalt where the wheels have run
 let sw_=sin(q.x*.037+1.3)+.7*sin(q.x*.091+.4);let on=whole*max(smoothstep(.30,.60,sw_),smoothstep(-.62,-.90,sw_));if(on>0.){let w=vec4f(.049,.117,.53,1.37)*q.x+vec4f(.7,2.1,0.,1.);let y=sign(sw_)*dot(sin(w),vec4f(1.25,.8,.15,.05));let sl=sign(sw_)*dot(cos(w),vec4f(.0613,.0936,.0795,.0685));let d=q.y-y;
  if(abs(d)<.3+e.y+.2*abs(ms.x)){let jg=gn(6,vec2f(q.x/4.6,.13),vec2f((abs(gx.x)+abs(gy.x)+abs(ms.x)+.16)/4.6,0.),vec2f(0.));let t=stripe(d+.040*jg.x+.02*jg.z,.023+.012*jg.z,e.y+.5*abs(ms.y-sl*ms.x))*on;a=mix(a,vec3f(.030,.029,.028),t*.90);o.k=mix(o.k,1.5,t);}}
 {let t=stripe((fract(q.x/13.7+.012*sin(q.y*1.7)+.004*sin(q.y*5.3+q.x*.1)+.002*c2.x)-.5)*13.7,.024+.010*c2.z,e.x)*whole;if(t>0.){let v=gn(6,vec2f(q.y/11.+.2,q.x/83.),vec2f(.125,0.),vec2f(0.,.125)).z;a=mix(a,vec3f(.030,.029,.028),t*.88*smoothstep(-.1,.3,v+.3*sin(q.x*.21)));}} // looked up coarsely, so that a joint is there over a whole lane or not at all
 // the shutter draws them out with the stones: they are looked up at four places along the movement
 let cz=whole*smoothstep(.34,.52,c1.z*.8+c2.z*.30+.20*trk)*smoothstep(.022,.007,px.y);if(cz>0.){var k=0.;let n=select(1,4,abs(ms.x)>px.x*.5+.008);for(var i=0;i<n;i++){let c=gn(6,(q+ms*((f32(i)+j)/f32(n)-.5)).yx/4.2,gx.yx/4.2,gy.yx/4.2).y*.032+.032;k+=1.-smoothstep(.0015,.0045+px.y*.55,c);}a*=1.-.62*cz*k/f32(n);}
 // dust the wind has left along the edge
 let du=smoothstep(2.75,3.85,ay+.55*c2.x+.5*c1.x)*.60;a=mix(a,vec3f(.262,.232,.190)*mix(vec3f(1.),det,.6),du);
 // paint: tyres and sun have worn it thin, the stones come through
 let yl=stripe(ay-.105,.052,e.y);let wl=stripe(ay-3.38,.055,e.y);if(yl+wl>0.){let w=sat(.90-.30*smoothstep(-.1,.6,c2.x+.6*c1.z)-1.1*max(det.g-1.05,0.)-.30*max(h,0.)-.45*smoothstep(.25,.6,c2.z));let k=max(yl,wl)*w;
  a=mix(a,select(vec3f(.55,.54,.50),vec3f(.56,.365,.085),yl>wl)*(.86+.14*det.g)*(1.+.12*c2.x),k);o.p=k;}
 // the finish: four rows of checks from line to line
 if(abs(q.x-(LINE+.9))<1.3){var ck=0.;for(var i=0;i<4;i++){let b=vec2f((q.x+ms.x*(f32(i)-1.5)*.25-LINE)/.45,(q.y+3.38)/.4507);ck+=.25*step(0.,b.x)*step(b.x,4.)*select(-1.,1.,fract(floor(b.x)*.5+floor(b.y)*.5)<.5);}let k=stripe(q.y,3.38,e.y)*(.86+.2*c2.x);a=mix(a,vec3f(.58,.57,.53)*(.8+.2*det.g),max(ck,0.)*k);a=mix(a,vec3f(.022),max(-ck,0.)*k);}
 // the edge: broken asphalt, gravel and blown sand
 if(ay>2.5){let b1=gn(6,vec2f(q.y/7.+sd*.2,q.x/8.3),gm.yx/vec2f(7.,8.3),gy.yx/vec2f(7.,8.3));let b2=gn(6,vec2f(q.y/2.1,q.x/2.6+.3),gm.yx/2.3,gy.yx/2.3);let cut=.26*b1.x+.17*b1.z+.09*b2.x+.33*smoothstep(.15,.65,b1.z);let rim=smoothstep(3.76,4.03,ay+.10*(cut+.1));let eg=ay-3.84+cut+.75*rim;
  if(eg>-.6){let ga=gm.yx/1.5;let t5=gd(5,q.yx/1.5,ga,gy.yx/1.5);let l5=max(lum3(t5),.01);let g=smoothstep(-.34-e.y-1.1*abs(ms.x),.02+e.y+1.1*abs(ms.x),eg+(l5-.25)*.8);
   // single stones have rolled in from there, and the asphalt breaks off in a dark lip
   let grit=smoothstep(.17,.34,l5)*smoothstep(-.60,-.12,eg+.30*b2.z);a=mix(a,t5*min(1.,.40/l5)*vec3f(1.05,.95,.82),grit*.75);a*=1.-.28*smoothstep(-.40,-.20,eg)*(1.-g);
   var gr=mix(t5*min(1.,.42/l5)*vec3f(.80,.70,.58),vec3f(.250,.226,.190)*(.72+1.7*l5),.80*(1.-rim)); // what lies on the asphalt is dry dust and grit, paler than the earth it comes from
   let gt=t5*min(1.,.20/l5);gr=mix(gr,mix(vec3f(lum3(gt)),gt,.56)*vec3f(1.55,1.36,1.10),rim*.9);a=mix(a,gr,g);o.k*=1.-.8*g;o.p*=1.-g;}}
 o.a=a;return o;}
@fragment fn fsRoad(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);let N0=normalize(o.n);let hd=normalize(o.a.zw);let fw=vec3f(hd,-dot(N0.xy,hd)/N0.z);let rt=vec3f(hd.y,-hd.x,0.);near_(o.a.x*.05,noiseT(o.p.xy+17.));let L=F.sun.xyz;
 let M=drift(o.w,N0,o.c)*mix(.34,.92,smoothstep(1.6,6.5,length(o.w.xy-F.rm[3].xy)));let ms=vec2f(dot(M,fw),dot(M,rt));let su=o.a.xy;let gx=dpdx(su)*F.cF.w;let gy=dpdy(su)*F.cF.w;let j=noiseT(o.p.xy);
 let ml=length(ms);let px=max(abs(gx),abs(gy));let e=px*.55+abs(ms)*.5+1e-4;let foot=max(px.x,px.y);
 // the stones. at speed they come from a picture that already is drawn out along the road, as long as the shutter stays open: one look at it gives lines without gaps or grain. standing still they lie there sharp. in between one gives way to the other
 let still=1.-smoothstep(.025,.085,ml);let fast=smoothstep(.09,.22,ml);let us=vec2f(2.1,51.2);let st=gd(6,su.yx/us,gx.yx/us,gy.yx/us);var det=vec3f(1.+(mix(st.r,st.g,fast)-.5)*.80);var rel=vec2f(0.);var h=0.;var gl=st.b*10.;
 if(still>0.){let dir=select(vec2f(1.,0.),ms/max(ml,1e-6),ml>1e-4);let cr=vec2f(-dir.y,dir.x);let ga=dir.yx*max(max(abs(dot(gx,dir)),abs(dot(gy,dir))),ml)/2.1;let gb=cr.yx*max(abs(dot(gx,cr)),abs(dot(gy,cr)))/2.1;let t=gd(0,su.yx/2.1,ga,gb)/.16;let k=gn(0,su.yx/2.1,ga,gb);det=mix(det,t,still);rel=k.xy*still;h=k.z*still;gl=mix(gl,t.g*t.g*t.g*.7,still);}
 let m=roadAt(su,e,ms,gx,gy,det,h,j);let E=F.sunE.rgb;let lh=vec3f(L.xy/length(L.xy),0.);let rl=dot(rt*rel.x+fw*rel.y,lh)*(1.-.7*m.p);
 // the sun: shade is looked up along the movement as well
 let hF=edgeF(o.w+M*(j-.5),N0,j);var hN=vec3f(0.);var fine_=false;var sh=0.;let n=select(1,2,ml>foot*.6);
 for(var i=0;i<n;i++){let Sp=o.w+M*((f32(i)+j)/f32(n)-.5);let j2=fract(j+f32(i)*.618);var s=1.;s=shadowF(Sp,N0,j2,2,o.l.w,hF);if(s>0.){if(!fine_){hN=edgeN(o.w+M*(j-.5),N0,j);fine_=true;}s*=shadowN(Sp,N0,j2,3,hN)*carS(Sp);}sh+=s;}
 sh/=f32(n);var sr=1.;if(sh>0.){sr=shadowR(o.w,N0,o.p.xy).x;sh*=sr*bodS(o.w)*looS(o.w+M*(j-.5));}
 // its path on the road: a strip toward it that ends well before the camera. dry stone shines grain by grain, so the strip is made of the few stones that face the sun, and speed draws each into a line. against the light the stones turn their shaded sides to the camera
 // sky light, dimmed under and beside the riders by their own bodies
 var ao=under(o.w,N0);let press=pressed(ao);
 var c=vec3f(0.);if(sh>0.){let vh=-V.xy/max(length(V.xy),1e-4);let to=clamp(dot(vh,lh.xy),-1.,1.);let az=acos(to);let path=(.04+.96*exp(-sq(az/.145)))*(.09+1.3*exp(-V.z*12.));
  c=(m.a/PI*sat(dot(N0,L))*(1.-.24*to)*clamp(1.+3.*rl,.15,2.5)*E+m.k*sunSpec(N0,V,L,.58,vec3f(.045))*mix(E,vec3f(lum3(E)),.40)*path*1.30*mix(1.,gl,mix(.12,.32,smoothstep(.022,.007,px.y)))*mix(1.,.30,smoothstep(120.,180.,distance(F.cam.xyz,o.w))))*sh;}
 // in the sun his lit side throws back most of the sky light he takes: sunny road beside him stays grey instead of turning amber
 c*=press;ao=mix(ao,1.,.72*min(sh,1.)*press);let tw=touch_;c*=tw;ao*=tw*carAO(o.w)*looAO(o.w,N0);
 // in shade the stones still show, because the sky is brightest on the sun's side. what the sky gives the road is taken half as blue as it is, in the sun as in the shade, because the sunny ground around gives light as well. beside the road the shade is as warm as on the ground it runs into
 let dark=1.-min(sh,1.);let wm=smoothstep(2.9,4.0,abs(su.y))*dark*smoothstep(110.,40.,distance(F.cam.xyz,o.w));let dk=smoothstep(.55,1.,dark);let big=dk*(1.-o.l.w);let ye=m.p*smoothstep(.3,.7,1.-m.a.b/max(m.a.r,1e-3))*dk;let sk=mix(o.l.rgb,lum3(o.l.rgb)*mix(vec3f(1.05,.99,.95),mix(vec3f(1.12,.965,.93),vec3f(1.17,.945,.90),ye),max(big,ye)),mix(.45+.17*big,.85,ye))*(1.+.50*big);let am=clamp(1.+1.5*rl*dark,.55,1.6)*mix(vec3f(1.),vec3f(1.34,1.06,.70),wm)*m.a*mix(vec3f(1.),det,.35*dark)*sk*ao;c+=am;
 let ev=envR(normalize(reflect(-V,N0)+vec3f(0.,0.,.10)),.62)*envB(vec3f(.04),.62,max(dot(N0,V),.02))*ao*.45*m.k;c+=ev;
 var fo:FO;fo.v=vel(o,0.,shr(am+ev,c)*sat(distance(o.w,F.rm[3].xyz)*.7-.6));fo.c=vec4f(fog(c,o.w),1.);return fo;}
@fragment fn fsTerr(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);near_(o.a.x*.05,.5);let L=F.sun.xyz;let G=normalize(o.n);var N=G;let ru=vec2f(o.a.x,o.a.z);let P1=o.w;let vv=vel(o,1.,0.);
 // smear the texture along the direction of travel as well, so the speed blur stays smooth
 let mvs=length(F.cam.xyz-F.camP.xyz)*F.t.z;let bl=mvs*sat(length(vv.xy)*F.res.x*F.t.z/40.);
 // the ground is laid out along the road and up the slope. round a tight bend that draws it out on the outside and squeezes it on the inside: where it does, it lies by the map instead
 let ax=dpdx(o.a.xy);let ay=dpdy(o.a.xy);let px=dpdx(P1.xy);let py=dpdy(P1.xy);let gx=dpdx(ru)*F.cF.w;let gy=dpdy(ru)*F.cF.w;let det=ax.x*ay.y-ay.x*ax.y;let ex=select(length(px*ay.y-py*ax.y)/abs(det),1.,abs(det)<1e-12);let mapped=smoothstep(1.22,1.6,max(ex,1./max(ex,.05)))>noiseT(o.p.xy+29.);
 var uv=ru;var ga=vec2f(max(max(abs(gx.x),abs(gy.x)),bl*.22),0.);var gb=vec2f(0.,max(abs(gx.y),abs(gy.y)));let d=abs(o.a.y)-4.1;
 if(mapped){uv=P1.xy;let go=F.cam.xy-F.camP.xy;let t=select(vec2f(1.,0.),go/max(length(go),1e-6),length(go)>1e-4);let n=vec2f(-t.y,t.x);ga=t*max(max(abs(dot(px,t)),abs(dot(py,t)))*F.cF.w,bl*.22);gb=n*max(abs(dot(px,n)),abs(dot(py,n)))*F.cF.w;}
 // a face too steep for either is papered from the side
  let gz=max(abs(dpdx(P1.z)),abs(dpdy(P1.z)))*F.cF.w;if(smoothstep(.66,.50,G.z)>noiseT(o.p.xy+61.)){uv=vec2f(ru.x,P1.z*1.1);ga=vec2f(max(max(abs(gx.x),abs(gy.x)),bl*.22),0.);gb=vec2f(0.,gz*1.1);}
  let wide=length(ga);
 let n1=fb2(uv*vec2f(.55,.85)+30.);let n2=fb2(uv*1.9+3.);let nz=fb2(uv*.35);
 // what lies here: gravel by the road, then thatch and stony soil, bare rock where it is steep and nowhere else: laid on flat ground its layers look like grained wood
 let rk=smoothstep(.40,.62,(1.-N.z)*1.1+(nz-.45)*1.3)*step(0.,o.a.y)*smoothstep(.10,.24,1.-G.z)*smoothstep(.7,1.7,d+(n2-.5)*1.4);let gv=(1.-smoothstep(.25,1.5,d+(n2-.5)*1.7))*(1.-rk);let st=smoothstep(.36,.54,n1+.10*(n2-.5))*(1.-gv)*(1.-rk);let so=max(1.-rk-gv-st,0.);
 var alb=vec3f(0.);var nn=vec3f(0.);var w=0.;
 if(gv>.02){let gu=uv/1.5+vec2f(0.,.52);var t=gd(5,gu,ga/1.5,gb/1.5);t*=min(1.,.20/max(lum3(t),.01));let k=gv*(.25+1.5*lum3(t));alb+=t*mix(vec3f(1.95,1.76,1.52),vec3f(1.15,1.02,.86),smoothstep(.35,.65,n2))*k;nn+=gn(5,gu,ga/1.5,gb/1.5)*k;w+=k;} // shifted, so that along the rim lies its fine gravel and not its slabs
 if(st>.02){let t=gd(3,uv/1.7,ga/1.7,gb/1.7);let k=st*(.25+1.5*lum3(t));alb+=t*mix(vec3f(1.30,1.23,1.14),vec3f(1.05,1.08,.93),smoothstep(.52,.80,vn2(P1.xy*.071+vec2f(41.,7.)))*.7)*(.62+.44*n2)*k;nn+=gn(3,uv/1.7,ga/1.7,gb/1.7)*k;w+=k;}
 if(so>.02){let t=gd(1,uv/2.4,ga/2.4,gb/2.4);let k=so*(.25+1.5*lum3(t));alb+=t*vec3f(1.12,1.10,1.06)*(.75+.5*nz)*k;nn+=gn(1,uv/2.4,ga/2.4,gb/2.4)*k;w+=k;}
 if(rk>.02){let t=gd(2,uv/3.7+.3,ga/3.7,gb/3.7);let k=rk*(.25+1.5*lum3(t));alb+=mix(vec3f(lum3(t)),t,.42)*vec3f(1.10,1.,.88)*k;nn+=gn(2,uv/3.7+.3,ga/3.7,gb/3.7)*k;w+=k;}
 alb/=w;nn/=w;alb=mix(vec3f(lum3(alb))*vec3f(1.06,1.,.88),alb,.28);
 let stp=smoothstep(.05,.26,1.-N.z)*(1.-gv)*step(0.,o.a.y)*smoothstep(.5,1.9,d+(n2-.5)*1.2);if(stp>.01){let q=vec2f(ru.x+.55*fb2(ru*.45),ru.y);let r0=vn2(q*vec2f(1.7,.20))+.5*vn2(q*vec2f(4.3,.42)+9.);let r1=vn2((q+vec2f(.05,0.))*vec2f(1.7,.20))+.5*vn2((q+vec2f(.05,0.))*vec2f(4.3,.42)+9.);alb*=mix(1.,.62+.55*r0,stp*.8);let t0=normalize(vec3f(-N.y,N.x,0.)+vec3f(1e-4));N=normalize(N+t0*(r1-r0)*3.4*stp*exp(-max(wide-.05,0.)*3.)*smoothstep(3.,22.,distance(F.cam.xyz,P1)));}
 if(stp>.01){let q=vec2f(uv.x+.8*fb2(uv*.31+7.),P1.z*2.1);let ly=vn2(vec2f(q.x*.11,q.y*1.9))*.6+vn2(vec2f(q.x*.35,q.y*5.3)+4.)*.4;alb=mix(alb,mix(vec3f(lum3(alb)),alb,.62)*vec3f(.86,.83,.80),stp*.8)*mix(1.,.60+.72*ly,stp*.75*smoothstep(.13,.34,1.-G.z));
  let far_=smoothstep(.55,.10,wide);let c0=uv*vec2f(1.35,1.75);let ci=floor(c0);var bd=9.;var br=vec2f(0.);var bi=0.;if(far_>0.){let wb=.18*vec2f(vn2(c0*5.)-.5,vn2(c0*5.+9.)-.5);for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let c=ci+vec2f(f32(x),f32(y));let h=h21(c+13.);if(h<.45){continue;}let ce=c+.25+.5*vec2f(h21(c+3.),h21(c+8.));let e=(c0-ce)*vec2f(1.,1.25)/(.12+.26*fract(h*7.7));let d=length(e+wb);if(d<bd){bd=d;br=e;bi=h;}}}}
  let k=(1.-smoothstep(.86,1.02,bd))*stp*far_;if(bd<1.35){alb*=1.-.42*(1.-smoothstep(1.,1.35,bd))*(1.-k)*stp*far_;}if(k>.01){let t4=gd(4,uv/1.3,ga/1.3,gb/1.3);alb=mix(alb,mix(vec3f(.205,.190,.172),vec3f(.120,.108,.098),fract(bi*17.))*clamp(lum3(t4)/.157,.4,1.8),k);nn+=vec3f(gn(4,uv/1.3,ga/1.3,gb/1.3).xy*1.4+br*.95*bd,0.)*k;}}
 // steep ground is broken rock at the size of an outcrop, so it does not turn smooth from afar: one scan laid down large, its dark cracks and its relief
 let ou=sat(max(stp*1.25-.12,rk))*step(0.,o.a.y);if(ou>.02){let m=vec2f(11.3,8.1);let q=uv/m+vec2f(.17+.05*n1,.31);let t=pow(lum3(gd(4,q,ga/m,gb/m))/.157,1.35);let k=gn(4,q,ga/m,gb/m);let m2=vec2f(4.1,3.1);let t2=lum3(gd(2,uv/m2+.6,ga/m2,gb/m2))/.111;let k2=gn(2,uv/m2+.6,ga/m2,gb/m2);
  alb*=mix(1.,clamp(t*mix(1.,t2,.6),.30,1.6)*.80,ou*.9);nn+=vec3f(k.xy*1.5+k2.xy*.8,0.)*ou;}
 // right before the camera the same earth lies once more, four times finer: crumbs and cracks where the big picture has run out of dots
 let fine=smoothstep(24.,5.,distance(F.cam.xyz,P1))*smoothstep(.04,.012,wide);if(fine>.01){let gr=n2+.30*(noiseT(o.p.xy+5.)-.5)>.52;let l=select(1,5,gr);let m=select(vec2f(.61,.57),vec2f(.83,.79),gr);let q=uv/m+vec2f(.31*n1,.43);let t=lum3(gd(l,q,ga/m,gb/m))/select(.215,.150,gr);alb*=mix(1.,clamp(t,.38,2.1),fine);nn+=vec3f(gn(l,q,ga/m,gb/m).xy*1.25*fine,0.);}
 // the outer slope below the road as it is seen across a bend; somebody who falls down it has real plants round him and sees it from so near that painted brush would look like holes torn in the slope (sunE.w: how far down he is). under the rim a strip of broken earth, then dry grass in patches, brush that stands up out of it with its shadow on the ground, and pale stones between. laid out along the road and down the slope, so nothing is drawn out on the steep parts
 var bs=0.;var bn=vec3f(0.);let bx=dpdx(P1);let by=dpdy(P1);let ux=dpdx(ru);let uy=dpdy(ru);let ba=smoothstep(1.6,3.6,d+(n2-.5)*2.2)*step(o.a.y,0.)*smoothstep(.05,.17,1.-G.z)*smoothstep(38.,75.,distance(F.cam.xyz,P1));if(ba>.01){let pw=distance(F.cam.xyz,P1)*F.cR.w*F.cF.w;let sg=select(-1.,1.,ux.x*uy.y-uy.x*ux.y>0.);let ta=normalize((bx*uy.y-by*ux.y)*sg+vec3f(1e-7));let tb=normalize((by*ux.x-bx*uy.x)*sg+vec3f(1e-7));
  let hw=vn2(ru*.085+11.)*.62+n2*.38;let ed=1.-smoothstep(1.2,2.6,d-1.8-2.6*vn2(vec2f(ru.x*.42,3.))+(n2-.5)*2.);let gs=smoothstep(.34,.56,hw+.30*(vn2(ru*.8+5.)-.5)-.25*smoothstep(.45,.75,1.-G.z))*(1.-ed);let fd=smoothstep(.55,.14,pw);  let tu=mix(.5,vn2(ru*vec2f(1.5,.95))*.55+vn2(ru*vec2f(3.9,2.3)+7.)*.45,fd);alb=mix(alb,vec3f(.318,.232,.112)*(.42+1.15*tu)*(.75+.5*n1),gs*ba*.82);alb=mix(alb,alb*vec3f(.72,.60,.50),ed*ba*.8);
  let to=-normalize(vec2f(dot(L,ta),dot(L,tb))+vec2f(1e-4));let ey=-normalize(vec2f(dot(V,ta),dot(V,tb))+vec2f(1e-4));let st=clamp(1./max(dot(G,V),.05),1.,2.4);let wb=ru+(n2-.5)*.9;let th=smoothstep(.30,.68,vn2(ru*.055+31.)*.6+n1*.4);
  let ey3=vec2f(0.,select(-1.,1.,ey.y>0.));let bd_=ba*(1.-F.sunE.w);let c1=scrub(wb/3.1,(.10+.58*th)*bd_,to,ey,st,pw/3.6)*smoothstep(1.4,.6,pw);let c2=scrub(wb/7.3+4.,.58*th*bd_,to,ey,st,pw/8.5);let c3=scrub(ru/1.7+9.,(.03+.26*sat(1.-gs))*bd_,to,ey3,1.,pw/1.9)*smoothstep(.7,.25,pw);
  bs=max(max(c1.y,c2.y),c3.y*.8);alb=mix(alb,vec3f(.250,.205,.150)*(.7+.6*n2),c3.x*.9);bn+=(ta*(c3.z*ey3.y+c3.w*ey3.x)+tb*(c3.w*ey3.y-c3.z*ey3.x))*.6*c3.x;
  var cr=c1;if(c2.x>c1.x){cr=c2;}alb=mix(alb,mix(vec3f(.070,.076,.033),vec3f(.140,.110,.053),vn2(ru*.21+3.))*(.40+1.2*mix(.5,vn2(ru*3.1+P1.z),fd)),cr.x*.90);bs*=1.-cr.x;bn=mix(bn,(ta*(cr.z*ey.y+cr.w*ey.x)+tb*(cr.w*ey.y-cr.z*ey.x))*.75+vec3f(0.,0.,.35),cr.x);}
 let T=select(normalize(vec3f(-N.y,N.x,0.)+vec3f(1e-4)),normalize(vec3f(1.,0.,0.)-N*N.x),mapped);let B=cross(N,T);N=normalize(N*max(nn.z,.2)+(T*nn.x+B*nn.y)*1.35+bn);
 let sh=shadowW(P1,G,noiseT(o.p.xy),8,o.l.w)*carS(P1)*looS(P1);let un=under(P1,G);let sr=shadowR(P1,N,o.p.xy).x*bodS(P1)*pressed(un);let E=F.sunE.rgb;var c=alb/PI*E*sat(dot(N,L))*sh*sr*(1.-.85*bs);let oc=(.55+.45*nn.z)*mix(un,1.,.72*sh*sr)*looAO(P1,G)*(1.-.40*bs);let li=lift(o.l.rgb,P1);let am=alb*mix(vec3f(lum3(li))*vec3f(1.05,1.,.92),li,.35)*oc*mix(vec3f(1.),mix(vec3f(1.40,1.01,.74),vec3f(1.16,1.,.84),gv),(1.-sh*sr)*smoothstep(110.,40.,distance(F.cam.xyz,P1)));let nv=max(dot(N,V),.04);let ev=envR(reflect(-V,N),.88)*envB(vec3f(.035),.88,nv)*sat(lum3(o.l.rgb)/up0())*oc*.8;c+=am+ev; // dry soil and stones throw back a little sky as well, else the shade beside a shining road is black
 var fo:FO;fo.c=vec4f(fog(c,P1),1.);fo.v=vec4f(vv.xy,vv.z*(1.-.5*close(P1)),shr(am+ev,c));return fo;}
const SW3=vec2f(0.7431,-0.6691);const SW1=vec2f(0.8988,-0.4384);const SW2=vec2f(0.5150,-0.8572);
// rocks that stand in the sea: middle, radius, height (written in from world.json). 1 = nothing in the way in that direction
const NSTK=0;const STK=array<vec4f,1>(vec4f(0.));const STKB=vec4f(0.); //STACKS
fn past_(P:vec2f,dir:vec3f,w:f32)->f32{let n=max(length(dir.xy),1e-4);let h=dir.xy/n;let e=dir.z/n;var c=1.;for(var i=0;i<NSTK;i++){let k=STK[i];let q=k.xy-P;let t=dot(q,h);if(t<0.){continue;}let l=abs(dot(q,vec2f(-h.y,h.x)))-k.z;let a=w*t*.35+1.;let b=w*t+1.;if(l<a&&t*e-k.w<b){c*=1.-(1.-smoothstep(-a,a,l))*(1.-smoothstep(-b,b,t*e-k.w));}}return c;}
// whitecaps: every cell of the sea breaks once in a few seconds if the wind there is strong enough. a cap comes up fast, runs a little way with its wave and thins out behind it. one too small for the pixel keeps its share of white
fn caps(P:vec2f,cell:vec2f,sz:vec2f,g:f32,t:f32,f:vec2f,lace:f32,seed:f32)->f32{let q=vec2f(dot(P,SW1),dot(P,vec2f(-SW1.y,SW1.x)))/cell;let far=max(smoothstep(.22,.5,f.x/cell.x),smoothstep(.22,.5,f.y/cell.y));let pr=clamp((g-.56)*.62,.008,.6);var c=0.;
 if(far<1.){let i=floor(q-.5);for(var a=0;a<2;a++){for(var b=0;b<2;b++){let j=i+vec2f(f32(a),f32(b));let r0=h21(j+seed);let life=t/(6.+4.*r0)+r0*7.;let k=floor(life);let u=life-k;let r1=h21(j*1.7+k*3.1+seed+5.);if(r1>pr){continue;}
   let r2=h21(j+k*7.3+seed+11.);let r3=h21(j*2.3+k*1.9+seed+23.);let at=j+.5+(vec2f(r2,r3)-.5)*vec2f(.44,.40);var d=(q-at)*cell;d.x-=1.7*sz.x*(1.-exp(-u*5.))+(r1-.3)*d.y*.3-d.y*d.y*.018/sz.x;let z=sz*(.55+.9*r3)*vec2f(1.+1.6*u,1.);let w=sqrt(z*z+f*f*.36);let env_=smoothstep(0.,.07,u)*pow(1.-smoothstep(.12,.95,u),1.5);let e=min(exp(-dot(d/w,d/w)*1.3)*1.7*z.x*z.y/(w.x*w.y),1.);
   let near=1.-smoothstep(.25,1.2,max(f.x/z.x,f.y/z.y));c+=env_*mix(e,smoothstep(.18+.42*u,.62+.2*u,e*(.35+1.15*lace)),near);}}}
 return mix(c,pr*.36*sz.x*sz.y*3./(cell.x*cell.y),far);}
// the open sea. waves are one tile of real sea spectrum laid down at three sizes; what a pixel is too coarse to show becomes roughness
@fragment fn fsSea(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;near_(F.brd.x,.5);let d=distance(F.cam.xyz,o.w);let P=o.w.xy;let t=F.t.x;var fo:FO;
 let u1=(P+vec2f(5.5,-3.1)*t)/410.;let u2=(rot2(.7)*P+vec2f(-1.9,3.4)*t)/97.;let u3=(rot2(-1.1)*P+vec2f(1.3,1.6)*t)/23.;
 let a=textureSampleBias(tGN,sW,u1,7,F.pF.w).rgb*2.-1.;let b=textureSampleBias(tGN,sW,u2,7,F.pF.w).rgb*2.-1.;let e=textureSampleBias(tGN,sW,u3,7,F.pF.w).rgb*2.-1.;
 let g1=length(fwidth(u1))*1024.*F.cF.w;let g2=length(fwidth(u2))*1024.*F.cF.w;let g3=length(fwidth(u3))*1024.*F.cF.w;let lost=vec3f(smoothstep(1.,90.,g1),smoothstep(1.,60.,g2),smoothstep(1.,40.,g3));
 let gust=.42+.95*smoothstep(.22,.80,fb2(P*.0011+vec2f(t*.004,0.)))+.16*(vn2(P*vec2f(.011,.006)+vec2f(t*.03,0.))-.5);let sl=(a.xy*.30+(b.xy*rot2(.7))*.26+(e.xy*rot2(-1.1))*.22)*gust;
 // the long swell from far out, in sets that rise and die away: two trains a little across each other. where a wave is narrower than a pixel only its roughness is left
 let q1=vn2(P*.0034+vec2f(t*.006,0.));let q2=vn2(P*.0105+vec2f(3.,t*.012));let sw0=3.4*q1+2.1*q2;let sa=dot(P,SW1)*.0698+sw0;let sb=dot(P,SW2)*.1083-sw0*1.4;let set1=smoothstep(.25,.80,q1*.55+q2*.45);let set2=smoothstep(.30,.80,(1.-q1)*.5+q2*.5);let ka=1.-smoothstep(.5,2.4,fwidth(sa)*F.cF.w);let kb=1.-smoothstep(.5,2.4,fwidth(sb)*F.cF.w);
 let ha=sin(sa-t*.83);let hb_=sin(sb-t*1.03);let sc=dot(P,SW3)*.235+sw0*2.1+1.6*vn2(P*.031);let kc=1.-smoothstep(.5,2.4,fwidth(sc)*F.cF.w);let set3=smoothstep(.25,.75,vn2(P*.0062+vec2f(-t*.02,9.)));let ct=cos(sc-t*1.52);
 let swl=SW1*cos(sa-t*.83)*(.010+.064*set1)*ka+SW2*cos(sb-t*1.03)*(.006+.044*set2)*kb+SW3*ct*(.012+.050*set3)*(.72+.28*ct)*kc;let up_=ha*set1*.6*ka+hb_*set2*.4*kb;
 var N=normalize(vec3f(-sl-swl,1.));
 let ms=(.0040+.010*lost.x+.012*lost.y+.012*lost.z)*gust*gust;let nv=max(dot(N,V),.03);let R0=reflect(-V,N);let rf=sqrt(sqrt(ms*2.));
 // seen this flat, the far waves show mostly their near faces: tilt the mirror up with roughness
 let R=normalize(vec3f(R0.xy,abs(R0.z)+1.25*sqrt(ms)+.03));let fr=.02+.98*pow(1.-max(nv,sqrt(ms)*.55),5.);
 // the shore map counts as land some ground beside the rock that lies under water. from the road one never looks there; to somebody who has fallen down the bank it is water, not a sheet of foam. from high on the bank the water seen beyond a sunlit slope would be black: there it is lifted
 let su=(P-1500.)/8000.+.5;let dp0=select(200.,textureSampleLevel(tGN,sW,su,8,0.).r*200.,all(abs(su-.5)<vec2f(.495)));let dp=mix(dp0,max(dp0,9.),F.sunE.w*smoothstep(3.,.4,dp0));let deep=mix(vec3f(.020,.060,.058),vec3f(.0040,.0175,.0195),smoothstep(0.,26.,dp));let body=deep*(env(vec3f(0.,0.,1.),0)*1.25+E*L.z*.8)+vec3f(.004,.020,.016)*E*sat(a.z*.5+.1)*pow(sat(dot(-V,L)*.5+.5),4.)*.35;
 let f0=fwidth(P);let fq=vec2f(abs(SW1.x)*f0.x+abs(SW1.y)*f0.y,abs(SW1.y)*f0.x+abs(SW1.x)*f0.y)*F.cF.w;
 // the rocks out there stand mirrored in the swell, drawn out toward the eye, and keep the sun off a long strip of water
 var mir=1.;var sunny=1.;if(NSTK>0&&all(P>STKB.xy)&&all(P<STKB.zw)){mir=past_(P,R,.10);sunny=past_(P,L,.012);}
 let sk_=mix(vec3f(.030,.031,.034),sky(R),mix(1.,mir,.86));var c=mix(body,mix(sk_,vec3f(lum3(sk_)),.30)*vec3f(.76,.86,.86),fr)+sunSpec(N,V,L,rf,vec3f(.02))*E*o.l.w*.9*sunny;c*=1.+1.6*F.sunE.w*smoothstep(.02,.2,V.z);
 // foam: caps on the highest waves where it gusts, and lines of surf that run in to the shore
 var lc=fb2(P*.42+e.xy*.6);if(d<900.){let l2=fb2(P*1.7+e.xy*1.5+b.xy);lc=mix(lc,sat((lc*.45+l2*.75-.60)*2.1+.42),smoothstep(900.,350.,d));} // torn into strands and holes, or from the slope above they look like lily pads
 let Pc=P+e.xy*2.2+b.xy*3.;let cap=min(caps(Pc,vec2f(38.,46.),vec2f(2.4,9.),gust,t,fq,lc,0.)+caps(Pc,vec2f(17.,21.),vec2f(1.,3.1),gust,t,fq,lc,40.),1.);let far=sat(d/2600.);var ln=0.;
 if(dp<34.){let wsh=dp*mix(.42,.27,far)-t*.55+3.4*vn2(P*.012)+1.3*vn2(P*.041+7.);ln=pow(sat(sin(wsh)*.5+.5),mix(5.,2.6,far))*smoothstep(9.+21.*far,1.,dp)*(.55+.75*smoothstep(.30,.62,vn2(P*.0085+t*.01)))+smoothstep(2.6+15.*far*(.25+1.3*vn2(P*.013)),.2,dp);if(NSTK>0&&all(P>STKB.xy)&&all(P<STKB.zw)){ln*=.03+1.2*smoothstep(.50,.70,vn2(P*.045+vec2f(t*.05,3.))*.6+vn2(P*.17-vec2f(t*.09))*.4);}} // round a rock the surf breaks here and there, not on every side
 var foam=0.;if(ln+cap>.004){let lace=fb2(P*.09+a.xy*2.);foam=sat(cap+sat(ln*1.5)*smoothstep(.30-.22*far,.62-.18*far,lace+.22*ln));}
 let fa=vec3f(.76,.79,.80);c=mix(c,fa/PI*mix(E,vec3f(lum3(E)),.55)*(sat(L.z)*.9+.17+.30*pow(sat(dot(-V,L)),4.))*o.l.w*sunny+fa*env(vec3f(0.,0.,1.),0)*.9,foam*.92);
 fo.v=vel(o,1.,0.);fo.c=vec4f(mix(c,fog(c,o.w),mix(.50,.86,smoothstep(5000.,16000.,d))),1.);return fo;}
// the mountains along the coast. a = height above the sea, how much grows here, 5, bare rock
// noise in the volume, so that nothing is drawn out along a steep face
fn vn3(p:vec3f)->f32{let i=floor(p.z);let f=p.z-i;return mix(vn2(p.xy+i*17.31),vn2(p.xy+(i+1.)*17.31),f*f*(3.-2.*f));}
// the same noise together with the way it rises: x = height, yzw = slope. e: how far apart two points are that are to be told apart, so that what is finer fades out
fn vn2d(p:vec2f)->vec3f{let i=floor(p);let f=p-i;let u=f*f*(3.-2.*f);let w=6.*f*(1.-f);let a=h21(i);let b=h21(i+vec2f(1.,0.))-a;let c=h21(i+vec2f(0.,1.))-a;let k=h21(i+vec2f(1.,1.))-a-b-c;return vec3f(a+b*u.x+c*u.y+k*u.x*u.y,w.x*(b+k*u.y),w.y*(c+k*u.x));}
fn fb3d(p0:vec3f,e0:f32)->vec4f{var p=p0;var e=e0*1.3;var s=vec4f(0.);var a=.535;var q=1.;for(var i=0;i<3;i++){let z=floor(p.z);let f=p.z-z;let l=vn2d(p.xy+z*17.31);let h=vn2d(p.xy+(z+1.)*17.31);let v=mix(l,h,f*f*(3.-2.*f));s+=a*vec4f(v.x,vec3f(v.yz,(h.x-l.x)*6.*f*(1.-f))*q/(1.+e*e));p=p*2.03+17.;q*=2.03;e*=2.03;a*=.5;}return s;}
fn fb3(p0:vec3f)->f32{var p=p0;var s=0.;var a=.535;for(var i=0;i<3;i++){s+=a*vn3(p);p=p*2.03+17.;a*=.5;}return s;}
// shrubs seen from across the valley: round tops of very different size, as many as dens asks for. ey: level direction away from the eye, st: how much longer than wide a round top covers the slope as seen from there, so that it stands up and does not lie flat. x: covered by a crown, y: in the shadow of one, zw: where on the crown, across and up
fn scrub(p:vec2f,dens:f32,to:vec2f,ey:vec2f,st:f32,w:f32)->vec4f{let b=floor(p-.5);let rag=(vn2(p*11.)-.5)*.75;var o=vec4f(0.);for(var i=0;i<4;i++){let c=b+vec2f(f32(i&1),f32(i>>1u));let h=h21(c+3.7);if(h>dens){continue;}let g=h21(c*1.7+19.3);let r=.085+.20*g*g+.08*(1.-h/max(dens,.01));let q=p-c-.5-(vec2f(fract(h*57.3+g),fract(g*91.7))-.5)*.62;let u=vec2f(dot(q,vec2f(ey.y,-ey.x)),dot(q,ey)/st-r*.55)/r;let ln_=length(u)+rag;let k=1.-smoothstep(1.-w/r,1.+w/r,ln_);if(k>o.x){o=vec4f(k,o.y,u);}let t=(q-to*r)/r;o.y=max(o.y,1.-smoothstep(.55,1.15+w/r,length(vec2f(dot(t,to)*.52,dot(t,vec2f(-to.y,to.x))))));}return o;}
@fragment fn fsFar(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;let G=normalize(o.n);near_(F.brd.x,.5);let d=distance(F.cam.xyz,o.w);let px=d*F.cR.w*F.cF.w;var N=G;
 let P=o.w;let n1=fb2(P.xy*.012);let n2=fb2(P.xy*.055+vec2f(P.z*.02,0.));let n3=fb3(P*.23);
 // brush and trees: clumps with their own round tops and shaded sides
 let e=max(1.2,px);let cd=fb3d(P*.16,e*.16);let ch=cd.x;
 let sl=G.xy/max(G.z,.15);let ls=max(length(sl),1e-4);let stk=o.a.z>5.5;
 let big=fb2(P.xy*.0033+7.); // the shape of the land carries the ridges and valleys, what grows on it is all that is drawn here
 // brush: thick where water gathers and on slopes turned from the sun, thinning out in patches of every size toward the ridges
 let grow=o.a.y*2.05+.09+(big-.5)*1.05+(n1-.5)*.66+(n2-.5)*.34;var veg=smoothstep(.66,.84,grow+(n3-.5)*.42);let dens=smoothstep(.08,.74,grow);var rock=smoothstep(.50,.66,o.a.w+(n2-.5)*.75+(n3-.5)*.35+.55*smoothstep(.62,.74,fb2(P.xy*.0085+63.))*smoothstep(.25,.6,ls))*(1.-veg*.6);
 if(stk){veg=0.;rock=1.;}
 let st=vn2(vec2f(P.z*.16+n1*9.,dot(P.xy,vec2f(.02,.013))));let kin=vn2(P.xy*.031+n3*2.+77.);
 // dry grass, longer and darker in the dips, worn down to the soil in places
 var alb=mix(vec3f(.325,.216,.078),vec3f(.205,.144,.058),sat(n2*.7+big*.6-.15))*(.80+.40*n3);let tf0=smoothstep(1.5,.45,px);if(tf0>.01&&!stk){let tu=smoothstep(.50,.72,vn2(P.xy*.62+n2*3.)*.6+vn2(P.xy*1.63+9.)*.4);alb*=1.+.10*tf0-.42*tu*tf0*(.45+.55*smoothstep(.35,.6,n1));}alb=mix(alb,vec3f(.262,.176,.102)*(.8+.4*n3),smoothstep(.56,.70,vn2(P.xy*.019+13.)*.55+n2*.30+ls*.28)*.8);
 let lb=mix(mix(vec3f(.046,.052,.026),vec3f(.090,.086,.042),n3),mix(vec3f(.105,.102,.066),vec3f(.118,.084,.044),smoothstep(.35,.65,n2)),smoothstep(.46,.68,kin)*.85);alb=mix(alb,lb,veg*.90);
 var cr=vec4f(0.);if(!stk&&px<9.){let to=-L.xy/max(length(L.xy),.01);let ey=-V.xy/max(length(V.xy),.01);let st=clamp(1./max(dot(G,V),.05),1.,2.6);let wb=P.xy+(n3-.5)*2.6;let f1=smoothstep(2.6,1.1,px);let f2=smoothstep(9.,4.,px)*smoothstep(260.,480.,d);if(f1>.01){cr=scrub(wb/7.5,dens*.92*(1.-.7*rock),to,ey,st,px/9.)*f1;}let c2=scrub(wb/23.+5.,dens*dens*.85*(1.-.7*rock),to,ey,st,px/28.)*f2;if(c2.x>cr.x){cr=vec4f(c2.x,max(cr.y,c2.y),c2.zw);}else{cr.y=max(cr.y,c2.y);}}
 cr=vec4f(cr.x*(1.-.6*veg),cr.y*(1.-.6*veg),cr.zw*cr.x);alb=mix(alb,lb*(.55+.75*vn2(P.xy*1.9+P.z)),cr.x*.95);
 alb=mix(alb,mix(vec3f(.265,.225,.170),vec3f(.150,.125,.098),st)*(.7+.6*n3),rock*(1.-.8*cr.x));
 // a dirt track that climbs along the slope, cut into its upper side
 var cutb=0.;if(!stk){let lv=P.z+62.-.045*dot(P.xy,vec2f(.62,.78))-26.*(vn2(P.xy*.0042+3.)-.5);let td=lv/max(ls,.10);let on=smoothstep(.08,.16,ls)*smoothstep(4200.,2600.,d)*smoothstep(14.,30.,o.a.x);let tw=2.1;let tr=(1.-smoothstep(tw-px*.7,tw+px*.7+.3,abs(td)))*min(1.,tw*1.5/px)*on;cutb=(1.-smoothstep(1.4,2.2+px*.5,abs(td-tw-1.6)))*min(1.,2./px)*on;alb=mix(alb,vec3f(.34,.25,.155),tr*.9);alb=mix(alb,vec3f(.240,.165,.100),cutb*.7);cr*=1.-tr;veg*=1.-tr;}
 let shore=smoothstep(7.,1.5,o.a.x);alb=mix(alb,vec3f(.33,.28,.20)*(.8+.3*n3),shore*(1.-rock));alb*=1.-.45*smoothstep(2.4,.4,o.a.x);
 // on the rocks in the sea birds have whitened the brow and the ledges, weed darkens the foot, and the swell runs up and falls back white
 var surf=0.;if(stk){let hi=fract(o.a.z);let run_=vn2(vec2f((P.x+P.y)*.55,(P.x-P.y)*.55+P.z*.07));
  // beds of harder and softer stone, tilted, the soft ones worn back into dark grooves under pale ledges
  let bz=P.z+.21*(P.x*.8+P.y*.6)*.5+2.2*(n2-.5)+1.1*(n3-.5);let H=max(.95*o.a.x/max(hi,.02),4.);let bk=min(1.,24./H);let b1=vn2(vec2f(bz*.30*bk,3.+n2*1.3));let b2=vn2(vec2f(bz*.95*bk,17.+n2*2.));let bd_=b1*.58+b2*.42;let grv=smoothstep(.30,.62,bd_);alb*=.30+1.15*grv;alb*=1.-.45*smoothstep(.56,.72,vn2(vec2f((P.x-P.y)*.21*bk+n3*1.5,P.z*.05*bk+9.)));N=normalize(N+vec3f(0.,0.,(vn2(vec2f((bz-1.2/bk)*.30*bk,3.+n2*1.3))-b1)*2.2));alb*=mix(vec3f(.92,.97,1.04),vec3f(1.16,1.,.80),smoothstep(.35,.65,b1));
  alb=mix(alb,vec3f(.42,.40,.36)*(.75+.5*n3),.65*sat(smoothstep(.45,.85,hi+(n2-.5)*.5)*smoothstep(.15,.75,G.z+(n3-.5)*.5)+.42*smoothstep(.35,.8,hi)*smoothstep(.52,.74,run_)));alb*=mix(vec3f(1.),vec3f(.20,.21,.19),smoothstep(1.25,.80,(o.a.x+(n3-.5)*3.2+(n2-.5)*4.)/clamp(.16*H,3.4,9.))); // wet to where the last swell reached
  let t=F.t.x;let ph=sin(-t*.55+3.4*vn2(P.xy*.012)+1.3*vn2(P.xy*.041+7.)+.9)*.5+.5;let top=-1.2+5.2*ph*(.25+1.3*vn2(P.xy*.17+t*.12))*smoothstep(.46,.72,vn2(P.xy*.055*bk+vec2f(t*.05,3.)));surf=smoothstep(top,top-1.1,o.a.x+(n3-.5)*1.8);let drip=smoothstep(4.6,1.,o.a.x)*smoothstep(.52,.70,vn2(vec2f((P.x-P.y)*1.1,P.z*.22-t*.35)));surf=max(surf,drip*.55);}
 // where these hills come within a few hundred metres, behind the crest of the roadside slope, they get the broken ground of the slope itself, laid on from three sides
 let q=P/9.;let ga=dpdx(q)*F.cF.w;let gb=dpdy(q)*F.cF.w;let nr=smoothstep(900.,240.,d);var nn=vec3f(0.);if(nr>.01){var t=0.;var t2=0.;var w=pow(abs(G),vec3f(5.));w=max(w/(w.x+w.y+w.z)-.06,vec3f(0.));w/=w.x+w.y+w.z;
  if(w.x>0.){let u=q.yz;let a=ga.yz;let b=gb.yz;t+=w.x*lum3(gd(4,u,a,b));t2+=w.x*lum3(gd(2,u*2.7+.6,a*2.7,b*2.7));let k=gn(4,u,a,b).xy*1.4+gn(2,u*2.7+.6,a*2.7,b*2.7).xy*.9;nn+=w.x*vec3f(0.,k);}
  if(w.y>0.){let u=q.xz;let a=ga.xz;let b=gb.xz;t+=w.y*lum3(gd(4,u,a,b));t2+=w.y*lum3(gd(2,u*2.7+.6,a*2.7,b*2.7));let k=gn(4,u,a,b).xy*1.4+gn(2,u*2.7+.6,a*2.7,b*2.7).xy*.9;nn+=w.y*vec3f(k.x,0.,k.y);}
  if(w.z>0.){let u=q.xy;let a=ga.xy;let b=gb.xy;t+=w.z*lum3(gd(4,u,a,b));t2+=w.z*lum3(gd(2,u*2.7+.6,a*2.7,b*2.7));let k=gn(4,u,a,b).xy*1.4+gn(2,u*2.7+.6,a*2.7,b*2.7).xy*.9;nn+=w.z*vec3f(k,0.);}
  alb=mix(alb,mix(alb,vec3f(.235,.205,.160)*(.8+.4*n3),.75*veg)*clamp(t/.157*mix(1.,t2/.111,.65),.30,1.7),nr);nn*=nr;
  // a wall across a gully, less than two hundred metres off, shows its soil and single tufts of grass, each with a dark foot below it
  let cl=smoothstep(190.,80.,d);if(cl>.01){var t3=0.;var k3=vec3f(0.);let m3=max(lum3(textureSampleLevel(tG,sW,vec2f(.5),1,12.).rgb),.01);
   if(w.x>0.){t3+=w.x*lum3(gd(1,q.yz*6.9,ga.yz*6.9,gb.yz*6.9));k3+=w.x*vec3f(0.,gn(1,q.yz*6.9,ga.yz*6.9,gb.yz*6.9).xy);}
   if(w.y>0.){t3+=w.y*lum3(gd(1,q.xz*6.9,ga.xz*6.9,gb.xz*6.9));let k=gn(1,q.xz*6.9,ga.xz*6.9,gb.xz*6.9).xy;k3+=w.y*vec3f(k.x,0.,k.y);}
   if(w.z>0.){t3+=w.z*lum3(gd(1,q.xy*6.9,ga.xy*6.9,gb.xy*6.9));k3+=w.z*vec3f(gn(1,q.xy*6.9,ga.xy*6.9,gb.xy*6.9).xy,0.);}
   alb*=mix(1.,clamp(t3/m3,.45,1.7),cl*.85);nn+=k3*1.1*cl;
   let dw=sl/ls*.42;let c0=P.xy*1.05+vec2f(P.z*.31,P.z*.17);let fine_=smoothstep(.9,.25,px);let tf=smoothstep(.57,.68,vn2(c0)*.55+vn2(c0*2.7+7.)*.45);let ft=smoothstep(.57,.68,vn2(c0+dw)*.55+vn2((c0+dw)*2.7+7.)*.45);let on=cl*fine_*smoothstep(.35,.62,G.z)*(1.-.6*rock);
   alb*=1.-.55*ft*(1.-tf)*on;alb=mix(alb,mix(vec3f(.265,.225,.135),vec3f(.115,.120,.062),smoothstep(.45,.75,vn2(c0*.21+3.)))*(.65+.7*vn2(c0*9.)),tf*on*.85);}}
 N=normalize(N-cd.yzw*(2.3*veg+.22+1.7*rock)*.256+nn*mix(.55,1.,rock)+(vec3f(-V.y,V.x,0.)*cr.z+vec3f(0.,0.,cr.w))*1.1);
 let sh=o.l.w*smoothstep(-.02,.06,dot(G,L));let am=alb*select(calm(o.l.rgb,mix(.88,.34,smoothstep(1100.,5200.,d))),calm(o.l.rgb,.72)*(.62+.45*sat(dot(N,vec3f(L.xy*.8,.6)))),stk)*mix(1.,.58+.90*sat(dot(N,normalize(vec3f(L.xy*.75,.6)))*.55+.45),select(smoothstep(3200.,700.,d)*.9,0.,stk))*(1.-.35*max(cr.y*(1.-cr.x),cutb*.6))*(1.-.30*veg*smoothstep(.62,.30,ch))*clamp(1.+1.15*dot(nn,vec3f(-.45,-.45,.55)),.45,1.75)*mix(vec3f(1.),vec3f(1.12,.96,.70),nr*select(1.,0.,stk));var c=alb/PI*E*sat(dot(N,L))*sh*(1.-.78*cr.y*(1.-cr.x))+am;if(surf>0.){c=mix(c,vec3f(.74,.76,.77)*(E/PI*(.10+.55*sat(dot(G,L)*.6+.4)*o.l.w)+env(vec3f(0.,0.,1.),0)*.95),surf*.92);}var fo:FO;fo.v=vel(o,1.,0.);let fg=fog(c,select(o.w,vec3f(o.w.xy,-150.),stk));fo.c=vec4f(select(fg,mix(c,mix(fg,lum3(fg)*vec3f(1.04,1.,.97),.6),.60),stk),1.);return fo;} // the haze before the sea rocks has the colour of the horizon behind them, not the blue of the hills, and is thin enough to show their beds
// gulls: thirteen triangles each, gliding in slow circles over the sea with a few wingbeats now and then. x = how far along the wing (0 shoulder, 1 wrist, 2 tip), y = forward, z = side; w = 0: a point of the body as it is
const GU=array<vec4f,39>(vec4f(0.,0.15,1.,1.),vec4f(1.,0.22,1.,1.),vec4f(1.,-0.035,1.,1.),
 vec4f(0.,0.15,1.,1.),vec4f(1.,-0.035,1.,1.),vec4f(0.,-0.15,1.,1.),
 vec4f(1.,0.22,1.,1.),vec4f(1.55,0.1,1.,1.),vec4f(1.,-0.035,1.,1.),
 vec4f(1.55,0.1,1.,1.),vec4f(2.,-0.1,1.,1.),vec4f(1.,-0.035,1.,1.),
 vec4f(0.,0.15,-1.,1.),vec4f(1.,0.22,-1.,1.),vec4f(1.,-0.035,-1.,1.),
 vec4f(0.,0.15,-1.,1.),vec4f(1.,-0.035,-1.,1.),vec4f(0.,-0.15,-1.,1.),
 vec4f(1.,0.22,-1.,1.),vec4f(1.55,0.1,-1.,1.),vec4f(1.,-0.035,-1.,1.),
 vec4f(1.55,0.1,-1.,1.),vec4f(2.,-0.1,-1.,1.),vec4f(1.,-0.035,-1.,1.),
 vec4f(0.,.32,0.,0.),vec4f(-.065,.07,0.,0.),vec4f(.065,.07,0.,0.),vec4f(.065,.07,0.,0.),vec4f(-.065,.07,0.,0.),vec4f(0.,-.26,0.,0.),vec4f(0.,.32,0.,0.),vec4f(0.,.07,.060,0.),vec4f(0.,.07,-.075,0.),vec4f(0.,.07,-.075,0.),vec4f(0.,.07,.060,0.),vec4f(0.,-.26,0.,0.),vec4f(0.,-.15,0.,0.),vec4f(-.10,-.37,0.,0.),vec4f(.10,-.37,0.,0.));
// h.y 0: one that stands on the road's edge until somebody comes too close, then beats its way up and out to sea. g.w: when it leaves the ground, h.x: which way
fn gullUp(q:vec4f,g:vec4f,h:vec4f,t0:f32)->vec3f{let t=max(t0-g.w,0.);let e=smoothstep(0.,.16,t);let f=vec3f(sin(h.x),cos(h.x),0.);let rt=vec3f(f.y,-f.x,0.);let ph=t0*(27.+3.*h.w)+h.w*6.;let be=mix(1.,.45,smoothstep(1.6,3.2,t));let w1=.25+be*.95*sin(ph);let w2=w1-.35+be*.75*sin(ph-1.1);
 var p=vec3f(q.xyz);if(q.w>.5){let k=clamp(q.x,0.,1.);let m=max(q.x-1.,0.);let open=vec3f(q.z*(.045+.33*k*cos(w1)+.39*m*cos(w2)),q.y,.33*k*sin(w1)+.39*m*sin(w2));let fold=vec3f(q.z*(.055+.025*k-.03*m),q.y*.55-.10*k-.17*m,.045-.02*m);p=mix(fold,open,e);}
 let nose=mix(.10+.12*sin(t0*1.3+h.w*9.)*step(t,.001),.62*(1.-smoothstep(.2,1.5,t))+.12,e);let F2=f*cos(nose)+vec3f(0.,0.,sin(nose));let U2=vec3f(0.,0.,cos(nose))-f*sin(nose);let sp=2.2*t*t/(1.+.42*t)+1.2*t*e;
 let rise=e*(2.9*t*smoothstep(-.1,.5,t)/(1.+.22*t)+.05*sin(ph+1.6)*be);return g.xyz+f*sp+vec3f(0.,0.,.17+rise)+(rt*p.x+F2*p.y+U2*p.z)*h.z;}
fn gull(i:u32,g:vec4f,h:vec4f,t:f32)->vec3f{let q=GU[i];if(h.y==0.){return gullUp(q,g,h,t);}let a=h.x+h.y*t;let r=vec3f(cos(a),sin(a),0.);let f=vec3f(-r.y,r.x,0.)*sign(h.y);let b=.24+.07*sin(t*.8+h.w);let up=vec3f(0.,0.,cos(b))-r*sin(b);let rt=cross(f,up);
 let beat=smoothstep(.15,.75,sin(t*.75+h.w*5.));let w1=.13+beat*.60*sin(t*17.+h.w*9.);let w2=w1-.30+beat*.42*sin(t*17.+h.w*9.-1.2);var p=vec3f(q.x,q.y,q.z);
 if(q.w>.5){let k=clamp(q.x,0.,1.);let m=max(q.x-1.,0.);p=vec3f(q.z*(.045+.33*k*cos(w1)+.39*m*cos(w2)),q.y,.33*k*sin(w1)+.39*m*sin(w2));}
 return g.xyz+r*g.w+vec3f(0.,0.,1.1*sin(t*.5+h.w*2.))+(rt*p.x+f*p.y+up*p.z)*h.z*smoothstep(152.,122.,length(g.xyz-F.cam.xyz));} // farther off they would be white dashes before the hills
@vertex fn vsGull(@builtin(vertex_index) i:u32,@location(3) g:vec4f,@location(4) h:vec4f)->VO{var o:VO;let P=vec4f(gull(i,g,h,F.t.x),1.);o.p=F.vp*P;o.w=P.xyz;o.n=vec3f(0.,0.,1.);let q=GU[i];o.a=vec4f(q.x*q.w,q.w,0.,0.);o.c=F.vpN*P;o.q=F.vpP*vec4f(gull(i,g,h,F.t.x-max(F.cU.w,0.)),1.);o.sd=vec3f(0.);o.l=vec4f(1.);return o;}
@fragment fn fsGull(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;near_(F.brd.x,.5);var N=normalize(cross(dpdx(o.w),dpdy(o.w)));if(dot(N,V)<0.){N=-N;}let nl=dot(N,L);
 let alb=mix(vec3f(.70,.70,.68),vec3f(.045),smoothstep(1.62,1.80,o.a.x));let c=alb/PI*E*(sat(nl)+sat(-nl)*.30*o.a.y)+alb*env(N,0);var fo:FO;fo.v=vel(o,1.,0.);fo.c=vec4f(fog(c,o.w),1.);return fo;}
// the bend warning: a black rule round a yellow diamond, and an arrow that goes up and leans over
fn seg(p:vec2f,a:vec2f,b:vec2f)->f32{let q=p-a;let e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.));}
fn plate(p:vec2f,e:f32)->vec3f{let d=abs(p.x)+abs(p.y);let rule=1.-smoothstep(.0085-e,.0085+e,abs(d-.527)*.7071);let A=vec2f(-.115,-.27);let B=vec2f(-.115,-.07);let C=vec2f(-.092,.015);let D=vec2f(-.030,.085);let T=vec2f(.045,.150);
 var a=min(min(seg(p,A,B),seg(p,B,C)),min(seg(p,C,D),seg(p,D,T)))-.041;let f=normalize(T-D);let r=p-T;let u=dot(r,f);let v=abs(r.x*f.y-r.y*f.x);a=min(a,max(-u,(v-.125+u*.83)*.77));let ink=max(rule,1.-smoothstep(-e,e,a));
 let dirt=fb2(p*vec2f(9.,3.)+3.);return mix(vec3f(.60,.325,.016)*(.80+.35*dirt),vec3f(.014),ink*.96);}
// the arrow boards round a hairpin: one fat black arrow on yellow. x runs the way it points
fn arrow(p:vec2f,e:f32)->vec3f{let x=p.x+abs(p.y)*.66;let ink=smoothstep(-.045-e,-.045+e,x)*(1.-smoothstep(.185-e,.185+e,x));let rim=max(smoothstep(.288-e,.288+e,abs(p.x)),smoothstep(.378-e,.378+e,abs(p.y)));
 let dirt=fb2(p*vec2f(11.,4.)+7.);return mix(vec3f(.66,.365,.018)*(.80+.35*dirt),vec3f(.014),max(ink,rim)*.96);}
// the sails at the finish: burnt orange running to ember red, half a low sun cut by slits, checks at the foot
fn sail(q:vec2f,e:f32)->vec3f{let p=vec2f(q.x*.78,q.y*3.6);var c=mix(vec3f(.62,.060,.018),vec3f(.80,.235,.020),smoothstep(.55,2.9,p.y));let d=p-vec2f(.40,1.42);let sun_=1.-smoothstep(.285-e,.285+e,length(d));let y=d.y/.285;let sl=smoothstep(-.16-e*5.,-.16+e*5.,sin(y*17.+.9)*.5+.30+y*.55);c=mix(c,vec3f(.86,.73,.47),sun_*step(0.,d.y)*sl);
 let b=p/.13;let ck=step(.5,fract(floor(b.x)*.5+floor(b.y)*.5));let cs=1.-smoothstep(.78-e,.78+e,p.y);c=mix(c,mix(vec3f(.80,.78,.72),vec3f(.018),ck),cs);c*=1.-.7*smoothstep(.028,.012,q.x*.78)*(1.-cs);return c;}
@fragment fn fsMisc(o:VO,@builtin(front_facing) ff:bool)->FO{if(inTheWay(o.w,o.p.xy)){discard;}let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;var N=normalize(o.n);let E=F.sunE.rgb;var fo:FO;
 if(!ff){N=-N;}near_(select(F.brd.x,o.a.x*.05,o.a.z==2.),.5);let sh=shadowW(o.w,N,noiseT(o.p.xy),6,1.)*shadowR(o.w,N,o.p.xy).x;var m:Mat;m.f0=vec3f(.04);m.rough=.7;let q=vec2f(o.a.x,o.a.y);var glow=1.;var wd=0.;
 if(o.a.z==2.){let ru=fb2(vec2f(q.x*1.2,q.y*14.));m.alb=mix(vec3f(.05),vec3f(.13,.06,.025),smoothstep(.55,.75,ru));m.f0=mix(vec3f(.46,.47,.47),vec3f(.05),smoothstep(.55,.75,ru)*.8);m.rough=.42+.2*ru;}
 else if(abs(o.a.z-9.)<.1){m.alb=vec3f(o.a.x,o.a.y,o.a.w);m.rough=.45;} // painted
 else if(abs(o.a.z-9.5)<.1){m.alb=plate(q,distance(F.cam.xyz,o.w)*F.cR.w*.8);m.rough=.42;glow=2.5;}   // the yellow sheet of a real sign is bright even in the shade
 else if(abs(o.a.z-9.7)<.05){m.alb=arrow(q,distance(F.cam.xyz,o.w)*F.cR.w*.8);m.rough=.42;glow=2.5;}
 else if(abs(o.a.z-9.3)<.05){m.alb=sail(q,distance(F.cam.xyz,o.w)*F.cR.w*.8);m.rough=.75;m.tr=m.alb*mix(m.alb/max(m.alb.r,.01),vec3f(1.),.30)*.62;}
 else{let g=fb2(o.w.xy*vec2f(37.,37.)+vec2f(o.w.z*1.3,0.));m.alb=vec3f(.165,.135,.105)*(.45+1.0*g);m.rough=.85;
  // old wood from close by: long fibres, dry cracks that run up it, silver grey where the weather gets at it
  let cl=smoothstep(11.,3.5,distance(F.cam.xyz,o.w));if(cl>0.){let tu=vec2f(-N.y,N.x);let u=atan2(N.y,N.x)*.15;let z=o.w.z;let f=vn2(vec2f(u*310.,z*11.))*.55+vn2(vec2f(u*120.+7.,z*3.6))*.45;let k=vec2f(u*38.+.5*vn2(vec2f(z*2.1,u*9.)),z*1.25);let c0=abs(vn2(k)-.5);let c1=abs(vn2(k+vec2f(.16,0.))-.5);let cr=smoothstep(.045,.0,c0);
   m.alb=mix(m.alb,mix(vec3f(.115,.088,.066),vec3f(.265,.238,.205),f)*(.75+.5*g)*(1.-.82*cr),cl);N=normalize(N+vec3f(tu*((f-.5)*.55+(c1-c0)*2.2*smoothstep(.14,.0,c0)),0.)*cl);}
  wd=1.;}
 let nv=max(dot(N,V),.02);// sunny ground all round throws warm light on the side of a post that lies in its own shade
 let am=m.alb*(env(N,0)*.8*glow+wd*vec3f(1.25,1.,.66)*up0()*1.35*sat(.6-.5*N.z)*clamp(lum3(o.l.rgb)/up0(),.15,1.));let c=(m.alb/PI*E*sat(dot(N,L))+m.tr/PI*E*sat(-dot(N,L))+sunSpec(N,V,L,m.rough,m.f0)*E)*sh+am+envR(reflect(-V,N),m.rough)*envB(m.f0,m.rough,nv)*.8;fo.v=vel(o,1.,shr(am,c));fo.c=vec4f(fog(c,o.w),1.);return fo;}
@fragment fn fsLeaf(o:VO)->FO{let b=o.sd.x;near_(F.brd.x,.5);let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;var fo:FO;
 // dry grass: straw, grey and a little green, in drifts; pale seed heads; darker towards the root
 let r=o.a.y;let dr=vn2(o.w.xy*.16+3.);let mo=vn2(o.w.xy*.47+20.);let gp=vn2(o.w.xy*.071+vec2f(41.,7.));var alb=mix(vec3f(.470,.440,.385),vec3f(.350,.320,.268),b);alb=mix(alb,vec3f(.372,.350,.298),smoothstep(.40,.72,dr)*.85);alb=mix(alb,vec3f(.225,.232,.150),smoothstep(.52,.80,gp)*(.40+.35*b));let dc=distance(F.cam.xyz,o.w);let nf=smoothstep(4.,20.,dc);alb=mix(alb,vec3f(.560,.530,.470),step(.80,r)*mix(.8,.35,nf));alb=mix(alb,vec3f(.250,.165,.090),step(r,.12)*.65);alb=mix(alb,vec3f(.175,.186,.100),max(step(.86,fract(b*7.3)),smoothstep(.62,.85,mo))*(1.-.75*o.a.x)*.8);
 if(o.a.z>6.1){alb=mix(vec3f(.100,.130,.046),vec3f(.190,.200,.090),r)*(.8+.4*b);}else if(o.a.z>6.02){alb=mix(alb,vec3f(.290,.262,.168),.40);}
 // farther than a few metres single blades are thinner than a pixel: their own differences only make noise there, and what shows is the tufts, light on top and dark between
 let tuft=vn2(o.w.xy*2.3+7.)*.62+vn2(o.w.xy*5.9+3.)*.38;alb*=mix(.70+.55*fract(r*17.3),.965,nf*.72)*mix(1.,mix(.34,1.46,smoothstep(.28,.70,tuft)),smoothstep(2.,10.,dc)*mix(.95,.60,smoothstep(.1,.9,o.a.x)))*mix(vec3f(.50,.50,.44),vec3f(1.05),smoothstep(0.,.55,o.a.x));let ff=mix(smoothstep(10.,46.,dc),smoothstep(5.,17.,dc),dim(o.l.rgb));let ao=mix(.24+.76*smoothstep(0.,.75,o.a.x),.70,ff*.72);
 if(o.a.z<6.1){alb=mix(alb,mix(mix(vec3f(.350,.328,.285),vec3f(.300,.284,.242),smoothstep(.40,.72,dr)),vec3f(.205,.212,.142),smoothstep(.52,.80,gp)*.62)*mix(.70,1.03,smoothstep(0.,.6,o.a.x)),ff*.80);}
 // what grows here changes every few metres: straw, bleached dead stalks, rust-brown seed stems and low green, each a little darker than the straw
 if(o.a.z<6.1){let l=lum3(alb);alb=mix(alb,l*vec3f(1.,.98,.96)*.66,smoothstep(.55,.70,dr)*.85);alb=mix(alb,l*vec3f(.86,1.08,.56)*.60,smoothstep(.43,.29,dr)*(1.-.45*smoothstep(.5,.9,r))*.85);alb=mix(alb,l*vec3f(1.08,.83,.62)*.52,smoothstep(.38,.27,mo+.12*(b-.5))*smoothstep(.15,.45,r)*.85);}
 alb*=1.+(gust(o.w.xy)-.30)*.42*smoothstep(.15,.7,o.a.x)*step(o.a.z,6.1); // bent over it shows its pale side, so the gusts are seen running up the slope
 let N=normalize(mix(normalize(o.n),vec3f(0.,0.,1.),max(ff*.6,nf*.45)));let nl=dot(N,L);let sh=shadowW(o.w,vec3f(0.,0.,1.),noiseT(o.p.xy),4,o.sd.y)*shadowR(o.w,vec3f(0.,0.,1.),o.p.xy).x;
 alb=mix(alb,mix(vec3f(lum3(alb)),alb,.4)*vec3f(1.22,1.,.68),.80*max(dim(o.l.rgb),1.-sh)*smoothstep(110.,40.,dc)); // straw stays straw in the shade: under a blue sky its grey share alone would show
 let am=alb*lift(mix(o.l.rgb,env(normalize(N+vec3f(0.,0.,.7)),0)*clamp(lum3(o.l.rgb)/up0(),.35,1.3),.5),o.w)*ao*mix(vec3f(1.),vec3f(1.38,1.10,.76),max(dim(o.l.rgb),1.-sh)*smoothstep(90.,30.,dc)); // the sunlit road throws warm light into the straw
 let tr=alb*vec3f(1.0,.99,.93);var c=(alb*sat(nl*.8+.2)+tr*sat(-nl*.8+.2)*1.1+tr*.40*pow(sat(dot(-V,L)),6.))/PI*E*sh*mix(.35,1.,ao)+am;
 c+=vec3f(.04)*pow(1.-abs(dot(N,V)),4.)*E*.10*sh*(1.-ff);fo.v=vel(o,1.,shr(am,c)*.6);
 // stalks close by keep their shape: the blur still says speed, but does not wipe them out. small tufts at the asphalt's rim go with the ground they stand in
 fo.v.z=mix(1.,.72*(1.-.4*close(o.w)),smoothstep(.45,.75,o.sd.z));fo.c=vec4f(fog(c,o.w),1.);return fo;}
// the colour of dry-coast leaves: dull grey-green to brown, a little different on every tree and every spray
fn leafy(c:vec3f,uv:vec2f,b:f32,lf:f32)->vec3f{let k=vn2(uv*34.+b*61.);var a=c*mix(vec3f(.84,.95,1.08),vec3f(1.16,1.00,.92),b*b)*(.80+.34*fract(b*13.7));a=mix(vec3f(lum3(a))*mix(vec3f(1.),vec3f(.93,1.02,.84),lf),a,mix(.72,.50,lf));let kd=fract(b*7.9);a*=mix(vec3f(1.),select(select(vec3f(.94,.92,.90),vec3f(.80,.92,1.02),kd<.70),vec3f(.56,.68,.60),kd<.36),lf);a=mix(a,vec3f(lum3(a))*vec3f(1.04,1.02,.86),.26*lf);return a*mix(vec3f(1.),mix(vec3f(.80,.86,.98),vec3f(1.24,1.12,.92),k),lf);}
// right before the camera a scanned leaf is eight dots long and melts into a blob. there single leaves are drawn into the green instead: pointed, each turned its own way and folded along its middle.
// x: how far outside the nearest leaf, yz: which way that leaf leans on the card, w: its number
fn leaf1(uv:vec2f)->vec4f{let p=uv*vec2f(330.);let b=floor(p-.5);var o=vec4f(9.,0.,0.,0.);for(var i=0;i<4;i++){let c=b+vec2f(f32(i&1),f32(i>>1u));for(var k=0;k<2;k++){let h=h21(c*1.31+f32(k)*17.+3.);let g=h21(c*2.17+f32(k)*31.+9.);let a=h*6.2831853;let e=p-c-.5-vec2f(cos(g*40.),sin(g*40.))*.34;let q=vec2f(e.x*cos(a)+e.y*sin(a),e.y*cos(a)-e.x*sin(a));let l=.74+.34*g;let d=abs(q.y)-.27*l*(1.-sq2(q.x/l))*(1.+.35*q.x/l);if(d<o.x&&abs(q.x)<l){let f=clamp(q.y*9.,-1.,1.)*.42;o=vec4f(d,vec2f(-sin(a),cos(a))*f+vec2f(cos(g*70.),sin(g*70.))*.38,g);}}}return o;}
fn near1(gx:vec2f,gy:vec2f,mo:f32,j:f32)->bool{return -.5*log2(max(max(dot(gx,gx),dot(gy,gy))*4194304.,1e-9))-mo*3.>.75+j*.6;}
// scanned trees and scrub: cards of real leaves, with bark on the limbs
// a crown is boughs with air between them, not one ball: whole sprays are left away, always the same ones
fn air(P:vec3f)->bool{return sin(P.x*2.1+1.6*sin(P.y*1.7+P.z*.6))*sin(P.z*2.3+1.4*sin(P.x*1.3+P.y*1.1))>.38;}
// cut out first, coloured in afterwards: this pass only says where there is a leaf, so that of all the leaves behind one another only the front one is lit, and nothing behind a crown is
@fragment fn fsTreeZ(o:VO){let V=normalize(F.cam.xyz-o.w);let uv=o.a.xy;let gx=dpdx(uv)*F.cF.w;let gy=dpdy(uv)*F.cF.w;let G=normalize(cross(dpdx(o.w),dpdy(o.w)));if(inTheWay(o.w,o.p.xy)){discard;}if(o.a.z>19.5){return;}
 let ly=i32(o.a.z-9.5);let mo=smoothstep(1.5,9.,length((o.c.xy/o.c.w-o.q.xy/o.q.w)*F.res.xy)*.5);let gk=mix(.35,.80,mo); // what rushes past is never seen twice in one place, so its dots can't average out: there the leaf is drawn softer and cut cleaner
 let t=textureSampleGrad(tTree,sW,uv,ly,gx*gk,gy*gk);let mip=max(0.,.5*log2(max(dot(gx,gx),dot(gy,gy))*4194304.)); // farther off the picture shrinks and its cover thins: make up for it
 if(near1(gx,gy,mo,noiseT(o.p.xy+11.))&&t.g>t.r*.9){if(t.a*smoothstep(.14,.42,abs(dot(G,V)))<.16||air(o.w)||leaf1(uv).x>0.){discard;}return;}
 if(min(t.a*(1.+.22*mip),1.)*smoothstep(.14,.42,abs(dot(G,V)))<mix(.42,mix(.22+.46*noiseT(o.p.xy),.34+.14*noiseT(o.p.xy),mo),sat(mip*.7+.15))||air(o.w)){discard;}}
@fragment fn fsTree(o:VO)->FO{let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;near_(F.brd.x,.5);let uv=o.a.xy;let gx=dpdx(uv)*F.cF.w;let gy=dpdy(uv)*F.cF.w;var G=normalize(cross(dpdx(o.w),dpdy(o.w)));G*=select(-1.,1.,dot(G,V)>0.);let M=frameOf(o.w,G,uv);var fo:FO;let b=o.sd.x;
 if(o.a.z>19.5){let ly=i32(o.a.z-19.5);let G2=normalize(o.n);let M2=mat3x3f(M[0],M[1],G2);let t=textureSampleGrad(tProp,sW,uv,ly,gx,gy).rgb;let n=textureSampleGrad(tPropN,sW,uv,ly,gx,gy).rgb*2.-1.;let N=normalize(M2*vec3f(n.xy*1.2,max(n.z,.2)));let alb=t*(.80+.35*b);let sh=shadowW(o.w,G2,noiseT(o.p.xy),6,o.sd.y)*shadowR(o.w,G2,o.p.xy).x;let ao=clamp(o.a.w*1.5,.30,1.);let am=alb*mix(o.l.rgb,env(N,0)*clamp(lum3(o.l.rgb)/up0(),.35,1.3),.6)*ao*(.6+.4*n.z);
  // where boughs fork the bark is a few broad flat faces. right beside the road one of them in full sun would streak past as an orange blot: there it is as grey and dim as the crown round it
  let by=smoothstep(24.,10.,distance(F.cam.xyz,o.w));let c=(mix(alb,vec3f(lum3(alb)),.55*by)/PI*sat(dot(N,L))+sunSpec(N,V,L,.8,vec3f(.035)))*E*sh*(1.-.86*by)+am;fo.v=vel(o,1.,shr(am,c)*.8);fo.c=vec4f(fog(c,o.w),1.);return fo;}
 let ly=i32(o.a.z-9.5);let mo=smoothstep(1.5,9.,length((o.c.xy/o.c.w-o.q.xy/o.q.w)*F.res.xy)*.5);let gk=mix(.35,.80,mo); // what rushes past is never seen twice in one place, so its dots can't average out: there the leaf is drawn softer and cut cleaner
 let t=textureSampleGrad(tTree,sW,uv,ly,gx*gk,gy*gk);let mip=max(0.,.5*log2(max(dot(gx,gx),dot(gy,gy))*4194304.)); // farther off the picture shrinks and its cover thins: make up for it
 let q=textureSampleGrad(tTreeN,sW,uv,ly,gx*.45,gy*.45);let xy=q.xy*2.-1.;let U=M[0];let W=-M[1];var N=normalize(U*xy.x+W*xy.y+normalize(cross(U,W))*sqrt(max(1.-dot(xy,xy),.04)));if(dot(N,V)<0.){N=-N;}var own=1.;if(near1(gx,gy,mo,.35)&&t.g>t.r*.9){let l=leaf1(uv);if(l.x<9.){N=normalize(N+(U*l.y+W*l.z)*1.1);own=(.72+.56*l.w)*(1.+.35*smoothstep(.02,.0,abs(l.x+.27)));}}
 // far off one card is the whole tree: its light goes round the crown as round a ball, and with the sun behind it the middle is in its own shade
 let wh=smoothstep(60.,125.,distance(F.cam.xyz,o.w));let C=normalize(normalize(o.n)+V*.45*wh);let S=normalize(N*.62+C*.55);let self_=mix(1.,.30+.70*smoothstep(-.70,.40,dot(C,L)),wh);
 let lf=smoothstep(.84,.94,t.g/max(t.r,1e-4));let alb=leafy(t.rgb,uv,b,lf)*.92*own;let tr=alb*vec3f(.88,1.08,.50)*lf;let ao=clamp(q.z*1.35,.12,1.);
 // with the sun behind it a crown glows where it is thin, along its edge, and stays dark in the middle, where the light has many leaves to pass
 let thin=smoothstep(.30,.92,1.-abs(dot(normalize(o.n),V)));
 let sh=shadowW(o.w,vec3f(0.,0.,1.),noiseT(o.p.xy),4,o.sd.y)*shadowR(o.w,vec3f(0.,0.,1.),o.p.xy).x;let nl=dot(N,L);
 let dk=max(dim(o.l.rgb),(1.-sh)*.6)*smoothstep(80.,20.,distance(F.cam.xyz,o.w)); // scrub on a shaded bank is lit by the sunny half of the road as well, or its grey leaves turn teal
 let am=alb*mix(vec3f(1.),vec3f(3.30,2.95,1.95),dk)*mix(o.l.rgb,env(normalize(S+vec3f(0.,0.,.35)),0)*clamp(lum3(o.l.rgb)/up0(),.42,1.3),.6)*mix(ao,max(ao,.45),dk);
 let Es=E*sh*self_;var c=(alb*sat(dot(S,L)*.85+.15)*smoothstep(-.35,.25,nl)*1.34+tr*sat(-nl*.8+.25)*mix(.55,1.05,thin)+tr*mix(.20,1.25,thin)*pow(sat(dot(-V,L)),5.))/PI*Es*(.22+.78*ao)+am;
 // a hard, waxy leaf: a glint of the sun, and a little of the sky along its flat side, which is what turns these trees grey-green
 let gl=sat(mip*.55); // farther off the glints of a thousand leaves average out to little, or sunlit crowns turn white
 c+=(min(sunSpec(N,V,L,mix(.44,.62,gl),vec3f(.04)),vec3f(mix(.095,.014,gl)))*Es+o.l.rgb*(.012+.10*pow(1.-abs(dot(N,V)),4.)))*ao*(.25+.75*lf);
 fo.v=vel(o,1.,shr(am,c)*.6);fo.v.z=.97;fo.c=vec4f(fog(c,o.w),1.);return fo;}
// the same plants as flat pictures, on the hills
@fragment fn fsFarT(o:VO)->FO{let L=F.sun.xyz;let E=F.sunE.rgb;near_(F.brd.x,.5);let ly=i32(o.a.z-39.5);let gx=dpdx(o.a.xy)*F.cF.w;let gy=dpdy(o.a.xy)*F.cF.w;let t=textureSampleGrad(tTree,sW,o.a.xy,ly,gx,gy);let mip=max(0.,.5*log2(max(dot(gx,gx),dot(gy,gy))*4194304.));if(min(t.a*(1.+.25*mip),1.)<.06+.88*noiseT(o.p.xy)){discard;}
 let q=textureSampleGrad(tTreeN,sW,o.a.xy,ly,gx,gy);let V=normalize(F.cam.xyz-o.w);let C=normalize(o.n);let xy=q.xy*2.-1.;let U=normalize(vec3f(-V.y,V.x,1e-5));let N=normalize(U*xy.x+vec3f(0.,0.,xy.y)+normalize(vec3f(V.xy,1e-5))*sqrt(max(1.-dot(xy,xy),.04)));let S=normalize(N*.55+C*.7);
 let lf=smoothstep(.84,.94,t.g/max(t.r,1e-4));let b=o.sd.x;let alb=leafy(t.rgb,o.a.xy,b,lf)*.92;let ao=clamp(q.z*1.3,.08,1.)*(.35+.65*smoothstep(0.,.45,o.a.w));let nl=dot(S,L);
 let sh=o.l.w;let am=alb*mix(o.l.rgb,env(normalize(S+vec3f(0.,0.,.35)),0)*clamp(lum3(o.l.rgb)/up0(),.35,1.3),.5)*ao;let back=pow(sat(dot(-V,L)),5.);let thin=smoothstep(.30,.92,1.-abs(dot(C,V)));
 let c=(alb*sat(nl*.85+.15)+alb*vec3f(.98,1.12,.55)*lf*(mix(.16,.34,thin)*sat(-nl*.7+.3)+mix(.14,1.15,thin)*back))/PI*E*sh*(.30+.70*smoothstep(-.70,.40,dot(C,L)))*(.20+.80*ao)+am;var fo:FO;fo.v=vel(o,1.,0.);fo.v.z=.97;fo.c=vec4f(fog(c,o.w),1.);return fo;}
// ---------- the station wagon: everything on the shell is drawn from where the point sits on the car
struct CV{@builtin(position) p:vec4f,@location(0) w:vec3f,@location(1) n:vec3f,@location(2) r:vec3f,@location(3) rn:vec3f,@location(4) c:vec4f,@location(5) q:vec4f,@location(6) @interpolate(flat) k:vec2f};
fn carW(a:vec4f,g:f32,p:vec3f)->vec3f{let s=sin(a.w);let c=cos(a.w);let f=normalize(vec3f(s,c,-g));let r=vec3f(c,-s,0.);return a.xyz+r*p.x+f*p.y+cross(r,f)*p.z;}
@vertex fn vsCar(v:VI,@builtin(instance_index) ii:u32)->CV{var o:CV;let i=i32(ii);let a=F.carA[i];let g=F.carC[i].w;let W=vec4f(carW(a,g,v.p),1.);o.w=W.xyz;o.p=F.vp*W;o.c=F.vpN*W;o.q=F.vpP*vec4f(carW(F.carB[i],g,v.p),1.);o.n=carW(vec4f(0.,0.,0.,a.w),g,v.n);o.r=v.p;o.rn=v.n;o.k=vec2f(v.a.x,f32(i));return o;}
fn bx(p:vec2f,c:vec2f,h:vec2f,r:f32)->f32{let q=abs(p-c)-h+r;return length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)-r;}
fn ln(x:f32,w:f32,e:f32)->f32{return 1.-smoothstep(w-e,w+e,abs(x));}
// what the paint and glass of a car mirror. d is seen from the car: x to its right, y forward. below the horizon the road it drives on, with the line in its middle, the car's own shade and the grass beyond;
// above it the sky of this place, with a dark uneven row of brush and trees standing against it
fn mirror(ci:i32,p:vec3f,d:vec3f,R:vec3f,r:f32)->vec3f{let up=env(vec3f(0.,0.,1.),0);
 // outside the glare of the sun the sky is warm only in a low band and turns blue above it, so paint and glass show that band and do not take one colour all over
 let sk=mix(envR(R,r),up*vec3f(.92,1.02,1.12),smoothstep(.95,.35,dot(R.xy,F.sun.xy))*smoothstep(.0,.20+r*.3,d.z)*.90);
 let az=atan2(d.x,d.y);let sc=F.carA[ci].xy;let v=az*5.5+dot(sc,vec2f(.021,.017));let tl=.030+.085*sq(vn2(vec2f(v,3.)))+.085*smoothstep(.55,.9,vn2(vec2f(v*.43,9.)))+.022*vn2(vec2f(v*5.3,1.))+smoothstep(.30,.75,abs(d.x))*(.03+.10*vn2(vec2f(v*.8,5.)));let w=.012+r*.25;
 var c=mix(sk,mix(vec3f(.030,.027,.016),vec3f(.075,.060,.030),vn2(vec2f(v*9.,d.z*40.)))*(up*.9+F.sunE.rgb*.05),(1.-smoothstep(tl-w,tl+w,d.z))*smoothstep(.02,.35,abs(d.x))*.9);
 if(d.z<.03){let t=(p.z+.02)/max(-d.z,.004);let h=p.xy+d.xy*t;let b=.02+r*t*.5;let m=h.x+1.88;var g=mix(vec3f(.075,.070,.066),vec3f(.185,.150,.090),smoothstep(1.65-b,1.95+b,h.x)+smoothstep(-5.45+b,-5.7-b,h.x))*(.80+.4*vn2(vec2f(h.x*3.,h.y*.35+sc.y)));
  g=mix(g,vec3f(.52,.29,.035),(1.-smoothstep(.05,.05+b,abs(abs(m)-.105)))*min(1.,.06/b));g=mix(g,vec3f(.42,.41,.38),(1.-smoothstep(.05,.05+b,abs(h.x-1.50)))*min(1.,.06/b));
  let l=carP(ci,F.sun.xyz);let H=vec3f(h,-.02);let sh=1.-max(slab(H,l,vec3f(-.86,-2.27,.10),vec3f(.86,2.29,.93)),slab(H,l,vec3f(-.67,-1.98,.92),vec3f(.67,.66,1.385)));
  let q=abs(h)-vec2f(.70,2.0);let ao=smoothstep(-.4,.7,length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.));let gr=g*(F.sunE.rgb*sat(F.sun.z)/PI*sh+up*ao*.85)+F.sunE.rgb*sh*.014*pow(sat(dot(R*vec3f(1.,1.,-1.),F.sun.xyz)),24.);c=mix(gr,c,smoothstep(-.03,.03,d.z));}
 // the rider going by slides along the doors: legs, back and helmet as round bars
 let rp_=F.rm[3].xyz-F.carA[ci].xyz;if(F.bod[0].w<=0.&&dot(rp_,rp_)<40.){let a=carP(ci,rp_);let f=carP(ci,F.rm[1].xyz);let u=carP(ci,F.rm[2].xyz);let D=normalize(d);
  // soft all round, as paint that was never polished flat shows him: one dark figure, not a set of shapes
  let li=up*.9+F.sunE.rgb*.05;c=mix(c,vec3f(.020)*li,.85*near2(p,D,a+u*.07-f*.42,a+u*.07+f*.42,.05,.03));c=mix(c,vec3f(.050,.062,.090)*li,.9*near2(p,D,a+u*.14,a+u*.60-f*.08,.12,.06));
  c=mix(c,vec3f(.20,.185,.165)*li,.9*near2(p,D,a+u*.68-f*.12,a+u*.87+f*.28,.15,.07));c=mix(c,vec3f(.05,.022,.020)*li,.9*near2(p,D,a+u*.93+f*.43,a+u*.94+f*.47,.12,.04));}
 return c;}
fn sq(x:f32)->f32{return x*x;}
// how much of a round bar with a soft edge a ray meets: 1 through its middle, 0 beside it
fn near2(o:vec3f,d:vec3f,a:vec3f,b:vec3f,r:f32,w:f32)->f32{let u=b-a;let v=a-o;let B=dot(u,d);let A=dot(u,u);let k=sat((B*dot(d,v)-dot(u,v))/max(A-B*B,1e-5));let q=v+u*k;let t=dot(q,d);return (1.-smoothstep(r-w,r+w,length(q-d*t)))*step(0.,t);}
// where a ray meets a round bar from a to b, and how far along it: for the driver's arms and neck. behind the eye when it misses
fn bar(o:vec3f,d:vec3f,a:vec3f,b:vec3f,r:f32)->vec2f{let ba=b-a;let oa=o-a;let bb=dot(ba,ba);let bd=dot(ba,d);let bo=dot(ba,oa);let A=bb-bd*bd;let B=bb*dot(d,oa)-bo*bd;let h=B*B-A*(bb*dot(oa,oa)-bo*bo-r*r*bb);if(h<0.){return vec2f(-1.);}let t=(-B-sqrt(h))/A;let y=bo+t*bd;if(y<0.||y>bb){return vec2f(-1.);}return vec2f(t,y/bb);}
// the same for an egg with half-axes e
fn egg(o:vec3f,d:vec3f,c:vec3f,e:vec3f)->f32{let q=(o-c)/e;let k=d/e;let A=dot(k,k);let B=dot(q,k);let h=B*B-A*(dot(q,q)-1.);if(h<0.){return -1.;}return (-B-sqrt(h))/A;}
const GLY=array<u32,32>(0xa33ae62eu,0x3u,0x884210c4u,0x3u,0xc226422eu,0x7u,0xa306422eu,0x3u,0x11f4a988u,0x2u,0xa3083c3fu,0x3u,0xa317842eu,0x3u,0x8422221fu,0x0u,0xa317462eu,0x3u,0xa10f462eu,0x3u,0x52519531u,0x4u,0xc2108421u,0x7u,0x5257c62fu,0x4u,0x842109fu,0x1u,0x1518c631u,0x1u,0x631fc631u,0x4u);
fn gly(i:u32,p:vec2f)->f32{if(p.x<0.||p.x>4.||p.y<0.||p.y>6.){return 0.;}let k=u32(p.y)*5u+u32(p.x);return f32((GLY[i*2u+k/32u]>>(k%32u))&1u);}
// a plate with a digit, three letters and three digits. p: metres from its upper left corner as one reads it
fn plateC(ci:i32,p:vec2f,e:f32)->vec3f{let q=vec2f(p.x/.256*7.,p.y/.062);let ce=floor(q.x);let f=vec2f((fract(q.x)-.5)*6.6+2.,q.y*7.-.5);var ink=0.;if(ce>=0.&&ce<7.){let u=h21(vec2f(f32(ci)*17.+3.,ce*7.+1.));let gi=select(u32(u*9.99),10u+u32(u*5.99),ce>.5&&ce<3.5);
    let b0=floor(f);let fr=f-b0;let v=mix(mix(gly(gi,b0),gly(gi,b0+vec2f(1.,0.)),fr.x),mix(gly(gi,b0+vec2f(0.,1.)),gly(gi,b0+vec2f(1.,1.)),fr.x),fr.y);ink=smoothstep(.36,.50,v);}return mix(vec3f(.60,.58,.50),vec3f(.02,.035,.09),ink*smoothstep(.02,.006,e));}
// the bonnet a body has fallen onto: sheet metal gives way in a few flat faces that meet in sharp creases. xy: how steep the face is here, z: how deep
fn hollow(p:vec2f)->vec3f{let D=.046*F.hurt.z;let q=p-F.hurt.xy+(vec2f(vn2(p*4.3+3.),vn2(p*4.3+17.))-.5)*.17+(vec2f(vn2(p*13.+5.),vn2(p*13.+31.))-.5)*.022;
 // xy: which way a face rises, z: how steeply, w: how far it lies from the middle, so that they meet along lines and not in one point
 let C=array<vec4f,5>(vec4f(.95,.31,.15,-.004),vec4f(-.30,.95,.17,.003),vec4f(-.98,-.18,.085,.010),vec4f(-.34,-.94,.16,-.006),vec4f(.62,-.78,.11,.006));
 var m=-9.;for(var i=0;i<5;i++){m=max(m,dot(q,C[i].xy)*C[i].z+C[i].w);}var g=vec2f(0.);var k=0.;for(var i=0;i<5;i++){let w=exp((dot(q,C[i].xy)*C[i].z+C[i].w-m)*1100.);g+=C[i].xy*C[i].z*w;k+=w;}
 // its rim runs out softly on one side and stands as an edge on the other. one crease goes on from there toward the wing
 let so=mix(.004,.030,smoothstep(-.12,.16,q.x*.8-q.y*.6));let f=vec2f(dot(q,vec2f(.86,.51)),dot(q,vec2f(-.51,.86))+.03);let r=smoothstep(-.005,.005,f.y)*2.-1.;
 return vec3f(g/k*smoothstep(0.,so,D-m)-vec2f(-.51,.86)*r*exp(-abs(f.y)*24.)*smoothstep(.16,.26,f.x)*smoothstep(.62,.30,f.x)*F.hurt.z*.075,max(D-m,0.));}
@fragment fn fsCar(o:CV,@builtin(front_facing) ff_:bool)->FO{let r=o.r;let ax=abs(r.x);var rn=normalize(o.rn);let kd=i32(o.k.x+.5);let ff=ff_;let ci=i32(o.k.y+.5);let yw=select(-1.32,1.36,r.y>0.);let wd=length(vec2f(r.y-yw,r.z-.318));
 let V=normalize(F.cam.xyz-o.w);let L=F.sun.xyz;let E=F.sunE.rgb;var N=normalize(o.n);if(!ff){N=-N;}let e=distance(F.cam.xyz,o.w)*F.cR.w+.0004;near_(F.prb[ci*12+26].w,.5);if(kd==0&&ax>.50&&r.z<.72&&wd<.366&&ff){discard;} // the far side stays whole seen from within, or one looks through both wheel arches at the road beyond
 let stp=step(1.5,F.carC[ci].r);var alb=F.carC[ci].rgb-vec3f(2.*stp,0.,0.);var rg=.40;var film=0.;var f0=vec3f(.04);var coat=1.;var emi=vec3f(0.);var occ=mix(.62,1.,smoothstep(.10,.80,r.z));var flat_=vec4f(0.);var thru=vec3f(0.);var gl=0.;
 if(kd==0){let side=smoothstep(.45,.65,abs(rn.x));let spl=smoothstep(.80,.25,wd)*step(r.y,yw+.1)+smoothstep(.55,.20,abs(r.z-.36))*.4;let dn=fb2(r.yz*vec2f(2.2,8.)+vec2f(r.x,f32(ci)*7.));alb*=.78;let dirt=sat(smoothstep(.80,.22,r.z)*(.25+.95*dn)*.85+spl*side*(.35+.6*fb2(r.yz*vec2f(6.,17.)+3.))*.55+.16*fb2(r.yx*5.)*(1.-side)+.10*vn2(r.yz*90.)*side);alb=mix(alb,vec3f(.27,.215,.150),dirt*.52);rg=mix(.38,.78,sat(dirt));coat=1.-.8*sat(dirt);
  var k=max(max(ln(r.y-.72,.0032,e),ln(r.y+.44,.0032,e)),ln(r.y+1.16,.0032,e))*side*step(.30,r.z);k=max(k,ln(r.z-.305,.0030,e)*side*step(.41,wd)*step(abs(r.y),2.12));k=max(k,ln(r.y-1.13,.0032,e)*step(.6,rn.z));
  let fl=bx(vec2f(r.y,r.z),vec2f(-1.66,.800),vec2f(.075,.065),.02);k=max(k,ln(fl,.0022,e)*side*step(0.,r.x));k=max(k,ln(ax-.700+.02*(r.y-1.13),.0030,e)*step(1.14,r.y)*step(.6,rn.z)*.9);k*=min(1.,.0044/e+.25); // a gap thinner than a dot is a faint line, not a black one
  {var g=9.;var gn_=vec2f(0.);let dl=vec3f(r.y-.72,r.y+.44,r.y+1.16);for(var i=0;i<3;i++){if(abs(dl[i])<abs(g)&&r.z>.30){g=dl[i];gn_=vec2f(1.,0.);}}if(abs(r.z-.305)<abs(g)){g=r.z-.305;gn_=vec2f(0.,1.);}
   occ*=1.-.40*exp(-sq(g/.011))*side;let lip=exp(-sq((abs(g)-.0062)/.0026))*side*sign(g)*(1.-smoothstep(.0015,.005,e));N=normalize(N-carW(vec4f(0.,0.,0.,F.carA[ci].w),0.,vec3f(0.,gn_.x*lip*.30,gn_.y*lip*.30)));
   // doors and wings bulge: below their widest line they mirror the road, above it bank and sky, and the horizon runs along them. sheet metal is never quite flat, so it wavers
   let pw=vec2f(r.y*2.1+f32(ci)*3.,r.z*4.7);N=normalize(N+carW(vec4f(0.,0.,0.,F.carA[ci].w),0.,vec3f(0.,.011*sin(pw.x*2.7+pw.y*.8),.011*sin(pw.y*1.6-pw.x*1.9)+(r.z-.60)*.95*step(r.z,.93)))*side);}
  let rs=bx(vec2f(r.z,0.),vec2f(.520,0.),vec2f(.017,1.),.004);let rub=(1.-smoothstep(-e,e,rs))*side*step(.40,wd);let ml=(1.-smoothstep(-e,e,bx(vec2f(r.y,r.z),vec2f(select(-2.02,1.93,r.y>0.),.600),vec2f(.045,.019),.006)))*side;
  alb*=1.-.94*k;coat*=1.-k;f0*=1.-.9*k;occ*=1.-.85*k;if(rub>.01){alb=mix(alb,vec3f(.016),rub);rg=mix(rg,.55,rub);coat*=1.-.85*rub;}if(ml>.01){alb=mix(alb,select(vec3f(.42,.012,.008),vec3f(.60,.20,.012),r.y>0.),ml);rg=mix(rg,.18,ml);}
  let hr=min(bx(r.yz,vec2f(-.27,.829),vec2f(.074,.036),.03),bx(r.yz,vec2f(-1.02,.829),vec2f(.074,.036),.03))+(1.-side);{let dp=1.-smoothstep(-.012,.006+e,hr);alb*=1.-.75*dp;occ*=1.-.65*dp;coat*=1.-.8*dp;}
  let ch=ln(r.z-.664,.0060,e)*side*step(.405,wd);
  // creases: along the flank under the handles, and two that run up the bonnet
  {let cr=(r.z-.742)/.012;let k1=exp(-cr*cr)*side;let hd=(ax-.40+.05*(r.y-1.13))/.018;let k2=exp(-hd*hd)*step(1.14,r.y)*step(.6,rn.z);N=normalize(N+carW(vec4f(0.,0.,0.,F.carA[ci].w),0.,vec3f(sign(r.x)*k2*.17,0.,-k1*.34)));}
  if(F.hurt.z>0.&&i32(F.hurt.w)==ci&&r.y>1.14&&rn.z>.5){let h=hollow(r.xy);flat_=vec4f(N,sat(h.z*60.));N=normalize(N-carW(vec4f(0.,0.,0.,F.carA[ci].w),0.,vec3f(h.xy,0.)));occ*=1.-.25*sat(h.z*14.);rg=min(rg+.13*sat(h.z*60.),.8);} // stretched paint goes dull
  // glass, seen as where the windows are cut out of the shell
  let yf=.34+(1.392-r.z)*1.82;let yr=-1.93-(1.380-r.z)*.76;var g=1.;if(abs(rn.x)>.55){g=max(max(.968-r.z,r.z-1.312),max(r.y-yf+.19,yr+.19-r.y));g=max(g,max(.056-abs(r.y+.44),.052-abs(r.y+1.16)));}else if(rn.y>.18&&r.y<1.14){g=max(max(.990-r.z,r.z-1.360),ax-.742+.30*(r.z-.975));}else if(rn.y<-.2&&r.z>.96){g=max(max(1.03-r.z,r.z-1.345),ax-.725+.30*(r.z-.975));}
  gl=1.-smoothstep(-e,e,g);let ru=(1.-smoothstep(.021-e,.021+e,g))*(1.-gl);
  if(ch>.01){N=normalize(N+vec3f(0.,0.,.55*ch));alb=mix(alb,vec3f(.02),ch);f0=mix(f0,vec3f(.58,.57,.55),ch);rg=mix(rg,.22,ch);coat*=1.-ch;}
  if(ru>.01){alb=mix(alb,vec3f(.012),ru);rg=mix(rg,.7,ru);coat*=1.-ru;}
  if(r.y>2.19){let p=vec2f(ax,r.z);let pan=bx(p,vec2f(0.,.700),vec2f(.790,.098),.03);let lc=p-vec2f(.612,.701);let lr=length(lc);let gr=bx(p,vec2f(0.,.700),vec2f(.500,.076),.012);let ts=bx(p,vec2f(.745,.701),vec2f(.030,.076),.012);let itk=bx(p,vec2f(0.,.312),vec2f(.46,.034),.015);
   if(pan<0.||itk<0.){alb=vec3f(.050,.048,.046);f0=vec3f(.04);rg=.42;coat=.35;occ*=.9;if(itk<0.){alb*=.4;occ*=.5;}}
   let W0=vec4f(0.,0.,0.,F.carA[ci].w);let D0=-carP(ci,V);let sl0=D0.xz/max(-D0.y,.15);
   // the grille: six satin bars, each rounded, with the dark of the radiator behind them. what lies deeper is looked up where the eye's ray gets to, so the gaps open and close as the car comes
   if(gr<0.){let pt=.02533;let y=(r.z-.624)/pt;let v=(fract(y)-.5)*2.;let w=.62;let sl=1.-smoothstep(w-e*70.,w+e*70.,abs(v));let up=clamp(v/w,-1.,1.);let yb=(r.z+sl0.y*.030-.624)/pt;let bk=ln(fract(yb)-.5,.30,e*40.);let xb=r.x+sl0.x*.045;let fin=.6+.4*sin(xb*900.)*(1.-smoothstep(.001,.004,e));
    let post=ln(abs(r.x)-.250,.006,e)+ln(r.x,.007,e);let front=max(sl,sat(post));alb=mix(vec3f(.016,.015,.014)*fin*(1.-.55*bk),vec3f(.215,.210,.200),front);f0=mix(vec3f(.015),vec3f(.50,.49,.47),front);rg=.36;coat=0.;occ*=mix(.30,mix(.62,1.,sat(up*.5+.5)),front);N=normalize(N+carW(W0,0.,vec3f(0.,0.,up*.95))*sl);
    occ*=.5+.5*smoothstep(0.,.018,.776-r.z);let bd=length(vec2f(r.x,r.z-.700));if(bd<.044){let sun_=step(bd,.030)*step(0.,r.z-.694);alb=mix(vec3f(.02,.05,.09),vec3f(.62,.24,.03),sun_);f0=mix(vec3f(.04),vec3f(.58),step(.037,bd));rg=.2;occ=.9;coat=.5;}}
   if(ts<0.){let fl=.80+.30*sin(r.z*620.)*(1.-smoothstep(.002,.007,e));alb=vec3f(.92,.30,.018)*fl;f0=vec3f(.05);rg=.12;occ=1.;coat=.8;emi=vec3f(1.,.33,.025)*E.g*.028*fl;}
   // the lamps: a chrome ring, then clear glass over a hollow mirror with the bulb in its middle. by day the mirror shows sky below and road above, and the light is only a point in it
   if(lr<.104){let sx=sign(r.x);let q=lc/.094;if(lr>.094){alb*=.35;occ*=.45;}
    else if(lr<.080){let rk=1.-smoothstep(.002,.008,e);let x=vec2f(lc.x*sx,lc.y);let deep_=.050*(1.-sq(lr/.080));let p2=x+sl0*deep_+vec2f(sin(r.x*430.)*.0035*rk,0.);let n2=normalize(vec3f(-p2.x*7.5,1.,-p2.y*7.5));let rr_=reflect(D0,n2);let sk2=mirror(ci,r,rr_,normalize(carW(W0,F.carC[ci].w,rr_)),.12);let l2=length(p2);
     alb=vec3f(.012);f0=vec3f(.05);rg=.06;occ=1.;coat=1.;N=normalize(carW(W0,F.carC[ci].w,vec3f(q.x*sx*.34,1.,q.y*.34)));let cap=1.-smoothstep(.013-e,.013+e,l2);let hot=exp(-l2*l2*5200.);let halo=exp(-l2*l2*700.);let rib=1.-.38*rk*ln(abs(fract(r.x/.0125)-.5)-.5,.12,.10);
     emi=sk2*.80*mix(vec3f(1.,.98,.94),vec3f(.35),cap)*rib*mix(.45,1.,smoothstep(.080,.066,lr))+vec3f(1.,.84,.60)*(5.5*hot+.42*halo+.05)*pow(sat(-D0.y),5.)*E.g*.15;}
    else{let k=(lr-.0865)/.0075;alb=vec3f(.05);f0=vec3f(.62,.61,.59);rg=.13;occ=1.;coat=0.;N=normalize(N+carW(W0,0.,vec3f(q.x*sx,0.,q.y))*k*1.1);}}
   let c2=1.-smoothstep(.0055-e,.0055+e,min(abs(pan+.005),min(abs(gr),abs(ts))));alb=mix(alb,vec3f(.10),c2);f0=mix(f0,vec3f(.60),c2);rg=mix(rg,.2,c2);occ=mix(occ,1.,c2);emi*=1.-c2;}
  if(r.y<-2.17){// the tailgate is pressed: it bulges a little and breaks over a crease, so that sky, brush and road lie on it one above the other
   let W0=vec4f(0.,0.,0.,F.carA[ci].w);if(r.z<.96){N=normalize(N+carW(W0,0.,vec3f(r.x*.10,0.,(r.z-.74)*1.35+.30*exp(-sq((r.z-.862)/.014)))));}
   let hd=bx(vec2f(r.x,r.z),vec2f(0.,.792),vec2f(.115,.017),.012);{let dp=1.-smoothstep(-.006,.002+e,hd);alb*=1.-.85*dp;occ*=1.-.75*dp;coat*=1.-.9*dp;}
   let tl=bx(vec2f(ax,r.z),vec2f(.690,.705),vec2f(.105,.095),.015);let pt=bx(vec2f(ax,r.z),vec2f(0.,.665),vec2f(.155,.055),.01);if(tl<0.){let am=step(.755,r.z);let wh=step(r.z,.655);let D0=-carP(ci,V);let sl=D0.xz/max(D0.y,.2);let q=vec2f(ax-.690,r.z-.705);let q2=q+vec2f(sl.x*sign(r.x),sl.y)*.035;
    // ribbed glass over a hollow with the bulb in it: dark toward the walls, one hot place that moves as one goes by
    let near=1.-smoothstep(.002,.007,e);let g=abs(fract(q/vec2f(.0150,.0125))-.5)*2.;let rb=1.-near*.55*max(sq(g.x*g.x),sq(g.y*g.y));let bowl=mix(.30,1.,smoothstep(.115,.03,length(q2*vec2f(1.,1.15))));let l2=dot(q2,q2);
    alb=mix(mix(vec3f(.25,.007,.005),vec3f(.42,.13,.008),am),vec3f(.42,.41,.39),wh)*bowl*rb;f0=vec3f(.05);rg=.10;coat=1.;N=normalize(N+carW(W0,0.,vec3f(sign(r.x)*q.x*2.2,0.,q.y*2.4)));
    emi=(vec3f(1.,.040,.012)*(.012*bowl+stp*(.055*bowl+.50*exp(-l2/.0013)))+vec3f(1.,.30,.12)*stp*.75*exp(-l2/.00022))*(1.-am)*(1.-wh)*E.g*rb*sat(dot(normalize(o.n),V)*1.3);
    {let w=q-vec2f(-.052,.018)+sl*.02;emi+=env(vec3f(0.,0.,1.),0)*.55*exp(-(w.x*w.x*.35+w.y*w.y)/.00009);} // the sky stands as one bright spot in the curved glass
    let dv=max(ln(r.z-.755,.0028,e),ln(r.z-.655,.0028,e));alb*=1.-.85*dv;emi*=1.-.9*dv;let bz=1.-smoothstep(.0042-e,.0042+e,abs(tl+.0042));alb=mix(alb,vec3f(.05),bz);f0=mix(f0,vec3f(.58,.57,.55),bz);rg=mix(rg,.18,bz);emi*=1.-bz;}
   if(pt<0.){alb=plateC(ci,vec2f(r.x+.128,.696-r.z),e);rg=.45;coat=.25;}
   let k2=max(max(ln(r.z-.955,.004,e),ln(r.z-.585,.004,e)),ln(ax-.572,.0036,e)*step(.585,r.z)*step(r.z,.955))+1.-smoothstep(.005-e,.005+e,min(abs(tl),abs(pt)));alb*=1.-.85*sat(k2);}
 }else if(kd==1){if(wd<.206){let rr=wd/.206;alb=vec3f(.03);f0=vec3f(.42,.41,.39);rg=.34;occ*=mix(.35,1.,smoothstep(.25,.6,abs(sin(rr*9.))));if(rr<.30){f0=vec3f(.58);rg=.18;}
    // eight slots in the steel, which run together into grey as soon as it rolls
    let sl_=smoothstep(.10,.02,distance(F.carA[ci].xyz,F.carB[ci].xyz));let u_=fract(atan2(r.z-.318,r.y-yw)*1.27324)-.5;let hole=1.-smoothstep(-.03,.03,length(vec2f(u_*2.9*rr,(rr-.66)*3.2))-.36);let hv_=mix(.45*exp(-sq((rr-.66)/.09)),hole,sl_);occ*=1.-.92*hv_;f0*=1.-.85*hv_;alb=mix(alb,vec3f(.17,.135,.095),.35*fb2(r.yz*40.)*(1.-hv_));}else{let an=atan2(r.z-.318,r.y-yw);let dq=fb2(vec2f(wd*60.,an*4.));alb=vec3f(.019,.0185,.018)+vec3f(.075,.062,.047)*sq(dq)*.75;rg=.82;
    // rings on the wall of the tyre, and round its tread three grooves cut across by fine ones
    let w1=smoothstep(.309,.302,wd);let ri=exp(-sq((wd-.238)/.003))+exp(-sq((wd-.268)/.0022))+exp(-sq((wd-.276)/.0022))+exp(-sq((wd-.299)/.003));N=normalize(N+carW(vec4f(0.,0.,0.,F.carA[ci].w),0.,vec3f(0.,normalize(r.yz-vec2f(yw,.318)))*(exp(-sq((wd-.241)/.003))-exp(-sq((wd-.235)/.003))+exp(-sq((wd-.302)/.003))-exp(-sq((wd-.296)/.003)))*.6*w1));alb*=1.+.9*ri*w1;
    let tx=ax-.735;let sp_=distance(F.carA[ci].xyz,F.carB[ci].xyz);let gv=max(max(ln(tx,.0042,e),ln(abs(tx)-.034,.0042,e)),ln(fract(an*28.+tx*22.)-.5,.10,e*30.)*smoothstep(.10,.02,sp_)*.8)*(1.-w1);alb*=1.-.8*gv;occ*=1.-.6*gv;}coat=0.;occ*=.8;}
 else if(kd==2){let st=1.-smoothstep(.022-e,.022+e,abs(r.z-.440));alb=vec3f(.02);f0=mix(vec3f(.55,.54,.52),vec3f(.03),st);rg=mix(.13,.8,st);coat=0.;{let u=vec2f(r.x*2.3+r.y*1.7+f32(ci),r.z*9.);let w=vn2(u);N=normalize(N+carW(vec4f(0.,0.,0.,F.carA[ci].w),0.,vec3f(vn2(u+vec2f(.2,0.))-w,0.,(vn2(u+vec2f(0.,.2))-w)*1.3))*.28*(1.-st));} // pressed steel, chromed: what it mirrors breaks up along it
 
  if(r.y>2.3&&ax<.155){// seen from in front the plate's left is the car's right
   alb=plateC(ci,vec2f(.128-r.x,.465-r.z),e);alb*=1.-.8*step(.149,ax);f0=vec3f(.04);rg=.45;}}
 else if(kd==3){alb=vec3f(.012);rg=.6;coat=0.;}else if(kd==4){alb=vec3f(.02);f0=vec3f(.40);rg=.35;coat=0.;occ=1.;}else if(kd==6){alb=vec3f(.02);f0=vec3f(.60,.585,.56);rg=.17+.12*vn2(r.yz*60.);coat=0.;occ=select(1.,smoothstep(2.235,2.262,r.y),r.y>2.1);}
 else{let st=ln(r.x,.004,e);let pn=ln(ax-.095-.03*sin(r.y*2.),.012,e);alb=mix(vec3f(.66,.62,.52),vec3f(.40,.07,.03),pn);alb=mix(alb,vec3f(.12,.05,.02),st);rg=.25;occ=1.;}
 // through the windows: a dark cabin with a driver, seats and wheel, and the far windows bright behind them
 if(gl>.01){let D=-carP(ci,V);let lo=vec3f(-.72,-1.96,.70);let hi=vec3f(.72,1.02,1.36);let a=max((lo-r)/D,(hi-r)/D);let t1=min(min(a.x,a.y),a.z);let q=r+D*t1;var in_=vec3f(.030,.026,.022);var lit=.30;
  // what the ray leaves by: glass if it is at window height, trim if not
  let wy=smoothstep(1.00,1.02,q.z)*(1.-smoothstep(1.315,1.33,q.z));let sideW=a.x<=min(a.y,a.z);let pil=select(1.,smoothstep(.05,.065,abs(q.y+.44))*smoothstep(.05,.065,abs(q.y+1.16)),sideW);let endW=a.y<min(a.x,a.z);var op=wy*pil*select(0.,1.,sideW||endW);
  var tn=t1;for(var i=0;i<2;i++){let ys=select(-1.22,-.28,i==0);let tt=(ys-r.y)/D.y;if(tt>0.&&tt<tn){let h=r+D*tt;let sx=abs(abs(h.x)-.36);let seat=select(bx(vec2f(h.x,h.z),vec2f(0.,.76),vec2f(.64,.29),.06),min(bx(vec2f(sx,h.z),vec2f(0.,.80),vec2f(.24,.29),.09),bx(vec2f(sx,h.z),vec2f(0.,1.15),vec2f(.115,.080),.045)),i==0);if(seat<0.){tn=tt;op=0.;in_=vec3f(.052,.050,.041);lit=.45;}}}
  // the driver, on the left, no more than a dark shape behind the mirrored sky (seen clearly, a man of round bars looks like a dummy): a cap with a peak, face in its shade, dark glasses, a canvas jacket down to the wrists, both hands closed round the wheel. light comes in from the front and from above
  if(F.carC[ci].x+1.>0.){let c0=vec3f(-.36,-.06,0.);let two=ci==1;let skin=select(vec3f(.340,.205,.125),vec3f(.215,.125,.075),two);let coat_=select(vec3f(.082,.066,.044),vec3f(.044,.056,.074),two);let cap_=select(vec3f(.115,.030,.020),vec3f(.150,.140,.115),two);var m=vec3f(0.);var nq=vec3f(0.,1.,0.);var hitD=false;
   {let c=c0+vec3f(0.,.01,1.205);let ex=vec3f(.072,.094,.115);let t=egg(r,D,c,ex);if(t>0.&&t<tn){tn=t;hitD=true;let h=r+D*t-c;nq=normalize(h/(ex*ex));m=mix(skin,vec3f(.045,.028,.018),step(h.y,-.010)*step(-.060,h.z)); // hair behind the ears
     let gx=abs(abs(h.x)-.030);let gs=(1.-smoothstep(.022,.026,gx))*(1.-smoothstep(.011,.015,abs(h.z-.012+.10*gx)))+step(abs(h.z-.019),.0030);m=mix(m,vec3f(.012),sat(gs)*step(0.,h.y));
     let fc=step(.03,h.y);m*=mix(1.,.42,fc*smoothstep(-.030,.012,h.z));m*=1.-fc*(.45*smoothstep(-.036,-.058,h.z)+.30*exp(-sq((h.z+.040)/.007)-sq(h.x/.020))+.30*exp(-sq((h.z+.060)/.005)-sq(h.x/.022)));m*=1.-.55*smoothstep(.038,.070,abs(h.x));}} // the peak's shade, stubble, under the nose, lips, cheeks that turn away
   {let c=c0+vec3f(0.,.004,1.242);let ex=vec3f(.079,.101,.090);let t=egg(r,D,c,ex);if(t>0.&&t<tn){let h=r+D*t-c;if(h.z>-.006){tn=t;hitD=true;nq=normalize(h/(ex*ex));m=cap_*(.8+.4*vn2(h.xy*90.))*(1.-.4*ln(h.x,.002,.002));}}}
   {let c=c0+vec3f(0.,.110,1.236);let ex=vec3f(.066,.072,.011);let t=egg(r,D,c,ex);if(t>0.&&t<tn){tn=t;hitD=true;let h=r+D*t-c;nq=normalize(h/(ex*ex));m=cap_*.85;}}
   {let k=bar(r,D,c0+vec3f(0.,-.02,1.02),c0+vec3f(0.,.005,1.14),.047);if(k.x>0.&&k.x<tn){tn=k.x;hitD=true;let h=r+D*tn;nq=normalize(vec3f(h.x-c0.x,h.y-c0.y+.01,0.));m=skin*.45;}}
   for(var i=0;i<2;i++){let g=select(-1.,1.,i==0);let k=bar(r,D,c0+vec3f(0.,-.035,1.075),c0+vec3f(g*.175,-.05,1.000),.056);if(k.x>0.&&k.x<tn){tn=k.x;hitD=true;let h=r+D*tn;nq=normalize(h-mix(c0+vec3f(0.,-.035,1.075),c0+vec3f(g*.175,-.05,1.000),k.y));m=coat_*(.8+.4*vn2(h.xz*70.));}} // shoulders that slope away from the collar
   {let e_=vec3f(.172,.108,.255);let t=egg(r,D,c0+vec3f(0.,-.06,.845),e_);if(t>0.&&t<tn){tn=t;hitD=true;let h=r+D*t-c0-vec3f(0.,-.06,.845);nq=normalize(h/(e_*e_));let op_=smoothstep(.012,.016,abs(h.x)-.16*max(h.z-.10,0.));m=mix(vec3f(.085,.078,.066),coat_*(.75+.5*vn2(h.xz*vec2f(34.,16.))),op_)*(1.-.5*ln(abs(h.x)-.16*max(h.z-.10,0.)-.016,.003,.003));}} // open at the neck over a pale shirt
   for(var i=0;i<2;i++){let g=select(-1.,1.,i==0);let a=c0+vec3f(g*.180,-.045,.985);let b=c0+vec3f(g*.225,.200,.865);let h_=c0+vec3f(g*.150,.450,1.015);
    let k=bar(r,D,a,b,.052);if(k.x>0.&&k.x<tn){tn=k.x;hitD=true;let h=r+D*tn;nq=normalize(h-mix(a,b,k.y));m=coat_*(.75+.5*vn2(vec2f(k.y*13.,h.x*30.)));}
    let w_=mix(b,h_,.86);let k2=bar(r,D,b,w_,.041);if(k2.x>0.&&k2.x<tn){tn=k2.x;hitD=true;let h=r+D*tn;nq=normalize(h-mix(b,w_,k2.y));m=coat_*(.7+.6*vn2(vec2f(k2.y*15.,h.x*30.+5.)))*(1.-.4*step(.90,k2.y));}
    let t3=egg(r,D,h_,vec3f(.026,.030,.037));if(t3>0.&&t3<tn){tn=t3;hitD=true;let h=r+D*tn-h_;nq=normalize(h/vec3f(.026,.030,.037));m=skin*.58*(1.-.35*ln(fract((h.z+h.x*g*.5)/.0165)-.5,.10,.08)*step(0.,h.y));}} // knuckles
   if(hitD){op=0.;in_=m*.27;lit=.20+.80*sat(.05+.62*nq.y+.45*nq.z);}}
  {let tw=(.40-r.y)/D.y;if(tw>0.&&tw<tn){let h=r+D*tw;let wr=length(vec2f(h.x+.36,(h.z-.93)*1.1));if(abs(wr-.180)<.013||(wr<.18&&abs(h.z-.925)<.016)){tn=tw;op=0.;in_=vec3f(.012);lit=.4;}}}
  // the dashboard, a slab under the windscreen
  {let td=(.955-r.z)/D.z;if(td>0.&&td<tn){let h=r+D*td;if(h.y>.46&&abs(h.x)<.74){tn=td;op=0.;in_=vec3f(.020,.018,.016);lit=.55;}}}
  let W=normalize(vec3f(-V.xy,-V.z+.03));let ls=carP(ci,L);let sunin=smoothstep(.0,.25,ls.y)*step(r.y+D.y*tn,.9)*smoothstep(.80,1.05,r.z+D.z*tn);let up_=env(vec3f(0.,0.,1.),0);thru=mix(in_*(mix(up_,vec3f(lum3(up_))*vec3f(1.10,1.,.90),.72)*lit*1.9+E*sunin*.085),env(W,1)*select(vec3f(.075,.090,.092),vec3f(.20,.22,.20),rn.y>.18),op);film=.008+.012*fb2(r.xz*vec2f(7.,5.)+r.y)+.025*smoothstep(1.06,.97,r.z);if(rn.y>.18){let wz=(r.z-.975)*1.9;let a1=length(vec2f(r.x+.52,wz));let a2=length(vec2f(r.x-.12,wz));let wp=max((1.-smoothstep(.60,.612,a1))*smoothstep(.13,.14,a1),(1.-smoothstep(.60,.612,a2))*smoothstep(.13,.14,a2))*step(-.02,wz);film=mix(.020+.030*fb2(r.xz*6.),.008+.008*vn2(vec2f(min(a1,a2)*150.,2.)),wp);}else if(rn.y<-.2){film=.022+.035*fb2(r.xz*vec2f(5.,9.))+.06*smoothstep(1.11,1.03,r.z);}
  thru*=(1.-film)*vec3f(.60,.70,.64);alb=mix(alb,vec3f(.34,.29,.22)*film,gl);f0=mix(f0,vec3f(.04),gl);rg=mix(rg,.05,gl);coat=mix(coat,(1.-1.6*film)*select(1.,.34,rn.y>.18),gl);
  if(rn.y>.18){N=normalize(N+carW(vec4f(0.,0.,0.,F.carA[ci].w),0.,vec3f(r.x*.26,0.,0.)));}}
 // the inside of the wheel arches and the floor behind them are bare, dirty metal
 if((!ff&&kd==0)||(kd==3&&r.z<.29)){alb=vec3f(.030,.027,.023);f0=vec3f(.02);rg=.9;coat=0.;occ*=.5;}
 // an end that is turned away from the sun is lit by the whole bright road and sky around whoever looks at it
 let away=1.+.95*smoothstep(.25,.75,abs(rn.y))*smoothstep(.1,-.5,dot(N,L))*(1.-gl);
 let nl=dot(N,L);let nv=max(dot(N,V),.02);var sh=shadowW(o.w,N,noiseT(o.p.xy),4,1.);if(kd==1||(kd==3&&r.z<.5)||(!ff&&kd==0)){let l=carP(ci,L);let t=(.86*sign(l.x)-r.x)/(l.x+1e-5*sign(l.x));let h=r+l*t;sh*=max(1.-smoothstep(.340,.366,length(h.yz-vec2f(yw,.318))),1.-smoothstep(.24,.30,h.z));} // what lies inside an arch sees the sun only through its opening or under the sill
 var R=reflect(-V,N);if(flat_.w>0.){R=normalize(R+flat_.xyz*max(.06-dot(R,flat_.xyz),0.)*flat_.w);} // a dent mirrors the metal round it and the sky, never the road below
 let dl_=carP(ci,R);let mR=vec3f(dl_.xy,dl_.z);var c=(alb/PI*sat(nl)+sunSpec(N,V,L,rg,f0))*E*sh+away*alb*soft(u32(ci)+2u,o.w,N)*occ+mix(mirror(ci,r,mR,R,rg),envR(R,rg),smoothstep(.3,.6,rg))*envB(f0,rg,nv)*occ*away+thru*gl;c+=film*gl*vec3f(.34,.29,.22)*E*.35*pow(sat(dot(-V,L)),3.)*sh;
 if(gl>.5&&rn.y>.18){ // the windscreen leans back and mirrors what is overhead: evening sky, and the crowns of the trees he drives under
  let q=F.carA[ci].xy+r.xy+dl_.xy*(5.5/max(dl_.z,.25));let br=smoothstep(.50,.57,fb2(q*.42+3.)+.34*(fb2(q*2.3)-.5));let up=env(vec3f(0.,0.,1.),0);let sk_=envR(R,.05)*(.75+.7*smoothstep(.35,.75,fb2(q*.16+40.)));let f=.13+.87*pow(1.-nv,5.);c=c*(1.-f)+mix(sk_,vec3f(.050,.052,.030)*up,br*.85)*f+sunSpec(N,V,L,.12,vec3f(.04))*E*sh;}
 else if(coat>0.){// haze and clear coat take the colour out of what the paint mirrors, glass keeps it
  let f0_=mix(mix(.23,.105,sat(abs(rn.z)*3.-1.)),.15,gl);let f=(f0_+(1.-f0_)*pow(1.-nv,5.))*coat;let mc=mirror(ci,r,mR,R,.03);c=c*(1.-f)+mix(lum3(mc)*vec3f(1.03,1.,.95),mc,mix(.15,.85,gl))*f*mix(occ,1.,.5)*mix(1.,away,.6)+sunSpec(N,V,L,.12,vec3f(.04))*E*sh*coat;}c+=emi;
 var fo:FO;fo.c=vec4f(fog(c,o.w),1.);let a=o.c.xy/o.c.w;let b=o.q.xy/max(o.q.w,1e-3);fo.v=vec4f((a-b)*vec2f(.5,-.5),mix(.24,.46,smoothstep(3.,14.,distance(F.cam.xyz,o.w))),1.);return fo;} // it closes at forty metres a second: a full share of blur would leave only a smear, least of all right beside the camera
struct SO{@builtin(position) p:vec4f,@location(0) q:vec2f};
@vertex fn vsSky(@builtin(vertex_index) i:u32)->SO{var o:SO;o.q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.);o.p=vec4f(o.q,0.,1.);return o;}
@fragment fn fsSky(o:SO)->FO{let d=normalize(F.cF.xyz+F.cR.xyz*o.q.x+F.cU.xyz*o.q.y);var c=sky(vec3f(d.xy,max(d.z,.0)));let cs=dot(d,F.sun.xyz);let el=max(asin(clamp(d.z,-1.,1.)),0.);
 // the clouds of a real evening sky, kept as what the soft sky lacks
 c*=exp2((textureSampleLevel(tSkyD,sW,vec2f(sph(d).x,clamp(1.-sqrt(el/(PI*.5)),.5/1280.,1.-.5/1280.)),0.).rgb-.5)*3.);let a=acos(clamp(cs,-1.,1.));let disc=1.-smoothstep(.0044,.0052,a);
 c+=F.sunE.rgb*disc*900.;var fo:FO;fo.c=vec4f(c,1.);let P=F.cam.xyz+d*1e5;let b=F.vpP*vec4f(P,1.);fo.v=vec4f((o.q-b.xy/b.w)*vec2f(.5,-.5),1.,1.);return fo;}`;
const WIDE=/*wgsl*/`
// how much longer than the shutter things streak: more so toward the edges, and the more the faster the ride. at the height of the road most, there the speed is felt. above it hardly, or trees and rocks beside the road smear until neither trunk nor mass is left
fn wide_(u:vec2f)->f32{let k=smoothstep(.48,.74,u.y);return 1.+F.rush.w*mix(.12,1.,k)+F.rush.x*mix(.12,.62,k)*smoothstep(F.rush.y,F.rush.z,length((u-vec2f(.5,.46))*vec2f(1.,.72)));}
`;
export const POST=/*wgsl*/`${WIDE}
@group(0) @binding(0) var<uniform> F:Frame;@group(0) @binding(1) var s:sampler;@group(0) @binding(2) var a:texture_2d<f32>;@group(0) @binding(3) var b:texture_2d<f32>;@group(0) @binding(4) var v:texture_2d<f32>;@group(0) @binding(5) var z:texture_depth_2d;@group(0) @binding(6) var lo:texture_2d<f32>;
struct O{@builtin(position) p:vec4f,@location(0) uv:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->O{var o:O;let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.);o.p=vec4f(q,0.,1.);o.uv=q*vec2f(.5,-.5)+.5;return o;}
fn lum(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
fn tmw(c:vec3f)->vec3f{return c/(1.+lum(c)*F.ex.x);}fn itm(c:vec3f)->vec3f{return c/max(1.-lum(c)*F.ex.x,1e-3);}
fn ycc(c:vec3f)->vec3f{return vec3f(dot(c,vec3f(.25,.5,.25)),dot(c,vec3f(.5,0.,-.5)),dot(c,vec3f(-.25,.5,-.25)));}fn iyc(c:vec3f)->vec3f{return vec3f(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
fn cat(uv:vec2f)->vec3f{let r=vec2f(textureDimensions(b));let sp=uv*r;let t1=floor(sp-.5)+.5;let f=sp-t1;let g=1.-f;let w0=-.65*f*g*g;let w3=-.65*f*f*g;let w1=1.+f*f*(1.35*f-2.35);let w2=1.-w0-w1-w3;let w12=w1+w2;let o=w2/w12;let t0=(t1-1.)/r;let t3=(t1+2.)/r;let tm=(t1+o)/r;
 var c=textureSampleLevel(b,s,vec2f(tm.x,t0.y),0.).rgb*w12.x*w0.y+textureSampleLevel(b,s,vec2f(t0.x,tm.y),0.).rgb*w0.x*w12.y+textureSampleLevel(b,s,tm,0.).rgb*w12.x*w12.y+textureSampleLevel(b,s,vec2f(t3.x,tm.y),0.).rgb*w3.x*w12.y+textureSampleLevel(b,s,vec2f(tm.x,t3.y),0.).rgb*w12.x*w3.y;let w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;return max(c/w,vec3f(0.));}
// where the screen has more pixels than are drawn, every picture is drawn shifted by another part of a pixel, and this pass puts what they saw where it belongs on the finer grid: up: shown / drawn width
// how much a dot counts by its distance: a little sharper than round, with a rim below nothing, so that weave and grit survive
fn lobe(x:vec3f)->vec3f{let a=abs(x);return select(((-.5*a+2.5)*a-4.)*a+2.,(1.5*a-2.5)*a*a+1.,a<vec3f(1.))*step(a,vec3f(2.));}
// the fourth value keeps two things: how far off the surface is, to one part in 64, and in how many pictures in a row it has been seen, up to 15
fn keep_(z:f32,n:f32)->f32{let e=exp2(floor(log2(z)));return e*(1.+floor((z/e-1.)*64.)/64.+n/1024.);}
fn seen(q:f32)->vec2f{let e=exp2(floor(log2(max(q,1e-3))));let i=u32((q/e-1.)*1024.+.5);return vec2f(e*(1.+(f32(i>>4u)+.5)/64.),f32(i&15u));}
@fragment fn taa(o:O)->@location(0) vec4f{let hd_=vec2f(textureDimensions(b));let up=hd_.x/F.res.x;let pd=o.uv*F.res.xy;let p=vec2i(pd);let off=vec2f(p)+.5-pd;let mx=vec2i(F.res.xy)-1;var m1=vec3f(0.);var m2=vec3f(0.);var bz=0.;var bp=p;var wsum=0.;var cur=vec3f(0.);var wd=0.;var cw=vec3f(0.);var best=0.;var ws=0.;var cs=vec3f(0.);var mn=vec3f(1e9);var mx_=vec3f(-1e9);let ox=vec3f(-1.,0.,1.)+off.x+F.ex.z;let oy=vec3f(-1.,0.,1.)+off.y+F.ex.w;let Ax=lobe(ox*up);let Ay=lobe(oy*up);let Bx=exp(-2.9*ox*ox);let By=exp(-2.9*oy*oy);
 for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let q=clamp(p+vec2i(x,y),vec2i(0),mx);let raw=min(textureLoad(a,q,0).rgb,vec3f(3000.));let c=ycc(tmw(raw));m1+=c;m2+=c*c;mn=min(mn,c);mx_=max(mx_,c);let d=textureLoad(z,q,0);if(d>bz){bz=d;bp=q;}let e2=ox[x+1]*ox[x+1]+oy[y+1]*oy[y+1];let w=Ax[x+1]*Ay[y+1];cur+=c*w;wsum+=w;best=max(best,w);let w1=Bx[x+1]*By[y+1];cw+=c*w1;wd+=w1;let w2=max(1.-e2*.36,0.);cs+=c*w2*w2;ws+=w2*w2;}}
 cur=clamp(cur/max(wsum,.05),mn,mx_);cw/=wd;cs/=ws;m1/=9.;m2/=9.;let sg=sqrt(max(m2-m1*m1,vec3f(0.)));let vb=textureLoad(v,bp,0);let dc=textureLoad(z,p,0);let zc=.05/max(dc,1e-6);let beside=bz>dc*1.12+1e-7;let lf=abs(vb.z-.97)<.004;let quick=beside&&!lf&&abs(vb.z-.985)>.004&&bz>5.5e-5&&length(vb.xy*F.res.xy)>4.;var vl=select(vb,textureLoad(v,p,0),quick);let fast=length(vl.xy*F.res.xy);
 // tar streaming past close by: its own marks are already streaked, while the rider's shadow lies still on it, so it is averaged where it is seen, not where it came from
 var keep=.86;if(vl.z==0.){let g=smoothstep(7.,16.,fast);vl=vec4f(vl.xy*(1.-g),vl.zw);keep=mix(.86,.965,g*smoothstep(9.,5.,zc));}let uv=o.uv-vl.xy;if(F.t.w<1.||any(uv<vec2f(0.))||any(uv>vec2f(1.))){return vec4f(itm(iyc(cw)),keep_(zc,0.));}
 // leaves (marked .97): what shows through a gap one frame is covered the next, so the gaps are blended along with the leaves around them, or bright ground sparkles through every crown
 // ground or sky that something nearer covered one frame ago has no past worth keeping; without this outlines are dragged along behind things.
 // (only what stands within 900 m counts as nearer: the sea against the sky is no outline that covers anything)
 // next to an outline that holds still the outline's own motion is used, so it stays smooth; one that streaks past is left to the motion blur
 if(!beside||quick||lf){let zr=select(zc,.05/max(bz,1e-6),lf);let hp=vec2i(uv*hd_);var hz=1e9;for(var i=0;i<5;i++){let e=array<vec2i,5>(vec2i(0,0),vec2i(2,0),vec2i(-2,0),vec2i(0,2),vec2i(0,-2))[i];hz=min(hz,seen(textureLoad(b,clamp(hp+e,vec2i(0),vec2i(hd_)-1),0).a).x);}if(hz<zr*keep-mix(.05,.01,step(.9,keep))&&(hz<14.||quick)){return vec4f(itm(iyc(mix(cw,cs,select(.75,.3,quick)))),keep_(zc,0.));}}
 // moving leaves are looked up in the past again and again and turn to mush, so the faster they go the more the newest picture counts
 let quickL=clamp(fast/12.,0.,1.);var h=ycc(tmw(cat(uv)));let g=select(1.15,mix(1.15,.88,quickL),lf);let lo=max(m1-sg*g,mn);let hi=min(m1+sg*g,mx_);let ce=.5*(lo+hi);let ex=.5*(hi-lo)+1e-5;let q=h-ce;let u=abs(q/ex);let mm=max(u.x,max(u.y,u.z));if(mm>1.){h=ce+q/mm;}
 // the finer grid fills up dot by dot. where a place has only just come into view, or leaves rush past, the dots would show: there all of them take the smooth picture alike
 let sp=fast;let age=seen(textureLoad(b,clamp(vec2i(uv*hd_),vec2i(0),vec2i(hd_)-1),0).a).y;let even=max(max(1.-age*.125,0.),select(smoothstep(12.,45.,sp)*.6,max(quickL,.6),lf)); // leaves are single dots at best: on the finer grid each would stand alone as a dark speck, so they always share some
 // every picture a place has been seen in counts the same, until there are enough of them
 let k=max(select(mix(.12,.25,clamp(sp/30.,0.,1.)),mix(.09,.32,quickL),lf),1./(min(age,F.t.w)+2.))*select(1.,mix(1.35*best/(best+.25),1.,even),up>1.02);return vec4f(max(itm(iyc(mix(h,select(cur,mix(cur,cw,even),up>1.02),k))),vec3f(0.)),keep_(zc,min(age+1.,15.)));}
// screen blur only for what really streaks past: slow drift, such as the rider's own, stays sharp
// the riders (marked .985) may wander through the picture and stay sharp. everything else streaks sooner the faster the ride, so that a bend sweeps past. counted in points of a picture 1920 wide, whatever the size it is drawn at
fn mv(q:vec4f)->vec2f{let own=abs(q.z-.985)<.004;let m=q.xy*select(q.z,1.,own);let k=select(min(F.rush.w*2.23,1.),0.,own);return m*smoothstep(mix(3.,1.6,k),mix(18.,7.,k),length(m*F.res.xy)*F.t.z*select(1.,1920./F.res.x,F.rush.x>1.1));}
// longest motion in each 16-pixel tile, then spread to the neighbours
@fragment fn tile(o:O)->@location(0) vec4f{let p=vec2i(o.p.xy)*16;let mx=vec2i(F.res.xy)-1;var m=vec2f(0.);var l=0.;for(var y=0;y<16;y+=2){for(var x=0;x<16;x+=2){let q=textureLoad(v,min(p+vec2i(x,y),mx),0);let w=mv(q);let d=dot(w*F.res.xy,w*F.res.xy);if(d>l){l=d;m=w;}}}return vec4f(m,0.,1.);}
@fragment fn near(o:O)->@location(0) vec4f{let p=vec2i(o.p.xy);let mx=vec2i(textureDimensions(a))-1;var m=vec2f(0.);var l=0.;let wd=F.t.z*wide_(o.uv)*.5;for(var y=-9;y<=9;y++){for(var x=-9;x<=9;x++){let q=textureLoad(a,clamp(p+vec2i(x,y),vec2i(0),mx),0).xy;let px=q*F.res.xy*wd;let d=dot(px,px);if(d<=l){continue;}let rc=vec2f(f32(x),f32(y))*16.;let reach=sqrt(d)+24.;if(length(rc)<=reach){l=d;m=q;}}}return vec4f(m,0.,1.);}
// what each pixel saw while the shutter was open. at every moment it shows whatever streaks across in front of it, otherwise its own surface at that moment
fn zl(q:vec2i)->f32{return .05/max(textureLoad(z,q,0),1e-7);}
// what stands still in the picture, such as the rider. the road doesn't: it draws its own streaks and so asks for no blur, but it rushes by like the grass beside it. taken for still, it left tufts at its rim standing sharp
fn rests(q:vec2i,r:vec2f)->bool{let w=textureLoad(v,q,0);return length(mv(w)*r)*F.t.z<1.5&&length(w.xy*r)*F.t.z<9.;}
@fragment fn blur(o:O)->@location(0) vec4f{let p=vec2i(o.p.xy);let r=F.res.xy;let mx=vec2i(r)-1;let c0=textureLoad(a,p,0).rgb;let sp=F.t.z*wide_(o.uv);let nm=textureSampleLevel(b,s,o.uv,0.).xy*sp;let pl=length(nm*r);if(pl<1.5){return vec4f(c0,1.);}
 let dv=nm*min(1.,420./pl);let len=length(dv*r);let ov0=mv(textureLoad(v,p,0))*sp;let z0=zl(p);let ol=length(ov0*r);let ov=ov0*min(1.,420./max(ol,1.));let j=.5+.3*(ign(o.p.xy)-.5);let n=select(12,clamp(i32(pl*.28)+5,6,22),F.rush.x>1.1);let two=length((ov-dv)*r)>2.;var c=vec4f(0.);var cw=0.;var g=vec4f(0.);var gw=0.;
 // two sums. what passes in front counts for as much of the moment as it really was there: the readings are spread over the longest streak round about, and a slower blade meets few of them. the dot's own surface, and what shows behind it, is read along its own way.
 // in one sum the gaps between blades kept their own dark and stood still in the smear
 for(var i=0;i<n;i++){let t=(f32(i)+j)/f32(n)-.5;let u1=o.uv+dv*t;var hit=false;
  if(all(u1>vec2f(0.))&&all(u1<vec2f(1.))){let q=min(vec2i(u1*r),mx);let zq=zl(q);if(zq<z0*.9){let m=length(mv(textureLoad(v,q,0))*r)*sp;if(m>2.&&m*.5+1.>abs(t)*len){let w=clamp(len/m,1.,6.);g+=vec4f(min(textureLoad(a,q,0).rgb,vec3f(60.)),smoothstep(45.,120.,zq))*w;gw+=w;hit=true;}}}
  if(!hit&&ol>1.5){let u2=clamp(select(u1,o.uv+ov*t,two),vec2f(0.),vec2f(.9999));let q=vec2i(u2*r);let zq=zl(q);if(zq>=z0*.9){c+=vec4f(min(textureLoad(a,q,0).rgb,vec3f(60.)),smoothstep(45.,120.,zq));cw+=1.;}}}
 let own=select(vec4f(min(c0,vec3f(60.)),smoothstep(45.,120.,z0)),c/max(cw,1.),cw>0.);return mix(own,g/max(gw,1e-3),min(gw/f32(n),1.));}
// the grain between those moments, smoothed along the same streak, in steps of most of a dot at least, or a short streak would keep it. the moments are all but the same for every dot: the nine readings here fall between them almost evenly and fill the gaps. full noise there left a weave of dots that no reading along the streak could take out. the trace that is left covers what still lies between, and stays the same from picture to picture. fourth value: 0 to 1 how much of the pixel streaks, and up to 1 more for how much of what it shows is far away
@fragment fn blur2(o:O)->@location(0) vec4f{let p=vec2i(o.p.xy);let r=F.res.xy;let mx=vec2i(r)-1;let a0=textureLoad(a,p,0);let c0=a0.rgb;let sp=F.t.z*wide_(o.uv);let nm=textureSampleLevel(b,s,o.uv,0.).xy*sp;let pl=length(nm*r);if(pl<1.5){return vec4f(c0,0.);}let am=smoothstep(1.5,4.5,pl);
 let ow=mv(textureLoad(v,p,0))*sp;let own=length(ow*r);let z0=zl(p);if(z0<9.&&rests(p,r)){return vec4f(c0,0.);}let ed=edge(p,z0,mx);
 if(pl<8.){return vec4f(over(c0,ed),am*(1.+a0.a));}
 let st=select(nm*min(1.,420./pl),ow*min(1.,420./max(own,1.)),z0<9.&&own>3.&&own<pl*.4)/12.*max(1.,2.2/max(min(pl,420.)/12.,.1));var c=tk(c0);var far=a0.a;var w=1.;let sd=normalize(st*r+vec2f(1e-6,0.));let ha=sd/r*.5;let ac=vec2f(-sd.y,sd.x)/r*.35*smoothstep(8.,20.,pl);
 for(var i=-4;i<=4;i++){let g=select(-1.,1.,(i&1)!=0);let u=o.uv+st*f32(i)*.30+ha*g+ac*select(-1.,1.,(i&3)==1||(i&3)==2);if(any(u<vec2f(0.))||any(u>vec2f(1.))){continue;}let q=min(vec2i(u*r),mx);if(zl(q)<9.&&rests(q,r)){continue;}let k=textureSampleLevel(a,s,u,0.);c+=tk(k.rgb);far+=k.a;w+=1.;}
 return vec4f(over(utk(c/w),ed),1.+far/w);}
// the finer picture brought down to the size the blur works at
@fragment fn low(o:O)->@location(0) vec4f{let e=.25/F.res.xy;return vec4f(.25*(textureSampleLevel(a,s,o.uv+e,0.).rgb+textureSampleLevel(a,s,o.uv-e,0.).rgb+textureSampleLevel(a,s,o.uv+vec2f(e.x,-e.y),0.).rgb+textureSampleLevel(a,s,o.uv+vec2f(-e.x,e.y),0.).rgb),1.);}
struct UO{@location(0) c:vec4f,@builtin(frag_depth) d:f32};
// the finer picture where things hold still, the blurred one where they streak, and the depth for what is drawn on top
@fragment fn both(o:O)->UO{var u:UO;let q=textureSampleLevel(b,s,o.uv,0.);var c=textureLoad(a,vec2i(o.p.xy),0).rgb;if(q.a>.01){c=mix(c,max(cat(o.uv),q.rgb*.5),min(q.a,1.));}u.c=vec4f(c,q.a);u.d=textureLoad(z,vec2i(o.uv*F.res.xy),0);return u;}
// how much of this pixel belongs to the nearer, still thing beside it, read from the smoothed picture before the blur: its colour, and the share
fn edge(p:vec2i,z0:f32,mx:vec2i)->vec4f{var d=vec2f(0.);for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let q=clamp(p+vec2i(x,y),vec2i(0),mx);let zq=zl(q);if(zq<9.&&zq<z0*.85&&rests(q,F.res.xy)){d+=vec2f(f32(x),f32(y));}}}
 if(dot(d,d)<.5){return vec4f(0.);}let o=vec2i(round(normalize(d)*1.7));let T=tmw(textureLoad(lo,p,0).rgb);let R=textureLoad(lo,clamp(p+o,vec2i(0),mx),0).rgb;let r=tmw(R);let g=tmw(textureLoad(lo,clamp(p-o,vec2i(0),mx),0).rgb);let e=r-g;return vec4f(R,clamp(dot(T-g,e)/max(dot(e,e),1e-6),0.,1.));}
fn over(c:vec3f,e:vec4f)->vec3f{return itm(mix(tmw(c),tmw(e.rgb),e.a));}
fn tk(c:vec3f)->vec3f{return c/(1.+lum(c)*F.ex.x);}fn utk(c:vec3f)->vec3f{return c/max(1.-lum(c)*F.ex.x,1e-3);}
@fragment fn down(o:O)->@location(0) vec4f{let t=1./vec2f(textureDimensions(a));var c=vec3f(0.);let P=array<vec3f,13>(vec3f(0,0,.125),vec3f(-1,-1,.125),vec3f(1,-1,.125),vec3f(-1,1,.125),vec3f(1,1,.125),vec3f(-2,-2,.03125),vec3f(2,-2,.03125),vec3f(-2,2,.03125),vec3f(2,2,.03125),vec3f(0,-2,.0625),vec3f(-2,0,.0625),vec3f(2,0,.0625),vec3f(0,2,.0625));for(var i=0;i<13;i++){c+=min(textureSampleLevel(a,s,o.uv+P[i].xy*t,0.).rgb,vec3f(45.))*P[i].z;}return vec4f(c,1.);}
@fragment fn up(o:O)->@location(0) vec4f{let t=1./vec2f(textureDimensions(b));var c=vec3f(0.);for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let w=f32((2-abs(x))*(2-abs(y)))/16.;c+=textureSampleLevel(b,s,o.uv+vec2f(f32(x),f32(y))*t,0.).rgb*w;}}return vec4f(textureSampleLevel(a,s,o.uv,0.).rgb+c*F.dbg.y,1.);}
fn wn(p:vec2f,f:f32)->f32{var h=(u32(p.x)*1597334677u)^(u32(p.y)*3812015801u)^((u32(f)+1u)*2798796415u);h=(h^(h>>16u))*2654435769u;h=(h^(h>>15u))*2246822519u;return f32((h^(h>>13u))&0xffffffu)/16777215.;}
fn aces(c0:vec3f)->vec3f{let m1=mat3x3f(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);let m2=mat3x3f(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);let c=m1*c0;let q=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(m2*q,vec3f(0.),vec3f(1.));}
struct CO{@builtin(position) p:vec4f,@location(0) uv:vec2f,@location(1) @interpolate(flat) sn:vec4f,@location(2) @interpolate(flat) core:f32};
fn meter()->f32{var l=0.;var w=0.;for(var y=0;y<5;y++){for(var x=0;x<7;x++){let u=vec2f((f32(x)+.5)/7.,(f32(y)+.5)/5.);let k=(.25+smoothstep(.75,.1,length(u-vec2f(.5,.62))))*mix(.30,1.,smoothstep(.15,.5,u.y));l+=k*log2(lum(textureSampleLevel(v,s,u,0.).rgb)*F.cam.w+1e-4);w+=k;}}let q=-1.30-l/w;return clamp(exp2(q*select(.36,.70,q>0.)),.75,3.6);}
// how much of the sun's disc is clear of rock and leaves, from 49 looks at the depth picture
fn sunAt()->vec4f{return F.vpN*vec4f(F.cam.xyz+F.sun.xyz*1e5,1.);}
fn sunOpen()->f32{let S=sunAt();if(S.w<=0.){return 0.;}let c=S.xy/S.w*vec2f(.5,-.5)+.5;var n=0.;for(var k=0;k<49;k++){let q=c+(vec2f(f32(k%7),f32(k/7))-3.)*vec2f(.0011*F.res.y/F.res.x,.0011);if(all(q>vec2f(0.))&&all(q<vec2f(1.))){n+=select(0.,1./49.,textureLoad(z,vec2i(q*F.res.xy),0)<=1e-7);}}return n;}
// how much of the sky within about four degrees of the sun is open, the nearest part counting most: the bright air round it reaches the lens before the disc does
fn sunNear()->f32{let S=sunAt();if(S.w<=0.){return 0.;}let c=S.xy/S.w*vec2f(.5,-.5)+.5;var n=0.;var w=0.;for(var k=0;k<64;k++){let a=f32(k)*2.3999632;let r=(f32(k)+.5)/64.;let q=c+vec2f(cos(a)*F.res.y/F.res.x,sin(a))*sqrt(r)*.072;let g=1.-r*.8;w+=g;if(all(q>vec2f(0.))&&all(q<vec2f(1.))){n+=g*select(0.,1.,textureLoad(z,vec2i(q*F.res.xy),0)<=1e-7);}}let x=n/w;return x*x;}
// deep in a gorge (deep() above) the camera opens by a third of a stop
// x: exposure, y: how much light the sun throws into the lens, z: how much of its disc shows. all ease, so the picture never jumps, but a covered disc is gone at once
@fragment fn adapt(o:O)->@location(0) vec4f{let n=meter()*exp2(.33*smoothstep(.084,.060,F.prb[3].w));let w=sunOpen();let hz_=max(w,.42*sunNear());let p=textureLoad(lo,vec2i(0),0);if(F.cU.w<0.||!(p.x>.1&&p.x<9.)){return vec4f(n,w,w,1.);}return vec4f(exp2(mix(log2(p.x),log2(n),1.-exp(-F.cU.w/select(.50,.24,n<p.x)))),mix(p.y,hz_,1.-exp(-F.cU.w/select(.12,.27,hz_>p.y))),mix(p.z,w,1.-exp(-F.cU.w/select(.028,.12,w>p.z))),1.);}
@vertex fn vsC(@builtin(vertex_index) i:u32)->CO{var o:CO;let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.);o.p=vec4f(q,0.,1.);o.uv=q*vec2f(.5,-.5)+.5;let S=sunAt();let c=S.xy/S.w*vec2f(.5,-.5)+.5;let k=textureLoad(v,vec2i(0),0);let e=max(abs(c.x-.5),abs(c.y-.5));o.core=select(0.,k.z*(1.-smoothstep(.49,.55,e)),S.w>0.);o.sn=vec4f(c,select(0.,k.y*(1.-smoothstep(.49,.55,e)),S.w>0.),select(k.x,F.pU.w,F.pU.w>0.));return o;}
fn tl(c:vec3f)->f32{let l=lum(c)*F.cam.w*1.6;return l/(1.+l);}
fn sq_(c:vec3f)->vec3f{return c/(1./(F.cam.w*1.6)+lum(c));}fn un_(c:vec3f)->vec3f{return c/max(1.-lum(c),1e-3)/(F.cam.w*1.6);} // squeezed like tl, so a bright neighbour does not take over the average
// the middle of the picture is seen a twentieth larger through the lens. read with four neighbours a side, or all of it would go soft once more
fn pc(uv:vec2f)->vec3f{let r=vec2f(textureDimensions(a));let sp=uv*r;let t1=floor(sp-.5)+.5;let f=sp-t1;let w0=f*(-.5+f*(1.-.5*f));let w1=1.+f*f*(-2.5+1.5*f);let w2=f*(.5+f*(2.-1.5*f));let w3=f*f*(-.5+.5*f);let w12=w1+w2;let t0=(t1-1.)/r;let t3=(t1+2.)/r;let tm=(t1+w2/w12)/r;
 let m=textureSampleLevel(a,s,tm,0.).rgb;let c=textureSampleLevel(a,s,vec2f(tm.x,t0.y),0.).rgb*w12.x*w0.y+textureSampleLevel(a,s,vec2f(t0.x,tm.y),0.).rgb*w0.x*w12.y+m*w12.x*w12.y+textureSampleLevel(a,s,vec2f(t3.x,tm.y),0.).rgb*w3.x*w12.y+textureSampleLevel(a,s,vec2f(tm.x,t3.y),0.).rgb*w12.x*w3.y;let w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;return clamp(c/w,m*.6,m*1.6);}
fn px(uv:vec2f)->vec3f{let e=1.5/vec2f(textureDimensions(a));return textureSampleLevel(a,s,clamp(uv,e,1.-e),0.).rgb;}
@fragment fn comp(o:CO)->@location(0) vec4f{let as_=F.res.x/F.res.y;var d=(o.uv-.5)*vec2f(as_,1.);let r2=dot(d,d);let k=(1.+F.dbg.z*r2)/(1.+F.dbg.z*(as_*as_*.25+.25));var uv=.5+(d*k)/vec2f(as_,1.);let ca=(uv-.5)*r2*.0016;let e=1./vec2f(textureDimensions(a));
 let m=pc(uv);var c=m;if(max(abs(ca.x)/e.x,abs(ca.y)/e.y)>.12){c=vec3f(px(uv+ca).r,m.g,px(uv-ca).b);}
 // outlines: where one thing ends before another and the edge runs in steps, look along it and average, so the rider stands clean against a road that streaks past. a print or a seam is no outline and stays sharp
 let es=1./F.res.xy;let q0=px(uv-es);let q1=px(uv+vec2f(es.x,-es.y));let q2=px(uv+vec2f(-es.x,es.y));let q3=px(uv+es);let a0=tl(q0);let a1=tl(q1);let a2=tl(q2);let a3=tl(q3);let am=tl(m);let el=min(am,min(min(a0,a1),min(a2,a3)));let eh=max(am,max(max(a0,a1),max(a2,a3)));let jag=smoothstep(.06,.16,(eh-el)/max(eh,.12));var crisp=1.;
 if(jag>0.){var g=vec2f((a2+a3)-(a0+a1),(a0+a2)-(a1+a3));g=clamp(g/(min(abs(g.x),abs(g.y))+max((a0+a1+a2+a3)*.03125,.0078)),vec2f(-6.),vec2f(6.))*es;
  let s1=.5*(sq_(px(uv-g/6.))+sq_(px(uv+g/6.)));let s2=.5*s1+.25*(sq_(px(uv-g*.5))+sq_(px(uv+g*.5)));let l2=lum(s2);let f=un_(select(s2,s1,l2<el||l2>eh));
  let zz=vec2i(uv*F.res.xy);let nr=min(min(zl(zz),zl(zz+vec2i(1,1))),min(zl(zz+vec2i(-1,1)),min(zl(zz+vec2i(1,-1)),zl(zz-vec2i(1,1)))));let z2=min(nr,min(min(zl(zz+vec2i(2,0)),zl(zz-vec2i(2,0))),min(zl(zz+vec2i(0,2)),zl(zz-vec2i(0,2)))));let fr=max(max(zl(zz+vec2i(2,0)),zl(zz-vec2i(2,0))),max(zl(zz+vec2i(0,2)),zl(zz-vec2i(0,2))));let k2=jag*mix(.35,1.,smoothstep(11.,8.,nr))*smoothstep(select(1.04,1.018,z2<9.),select(1.14,1.042,z2<9.),max(fr,nr)/z2);c=mix(c,f+c-m,k2);crisp=1.-.85*k2;}
 // sharpen: as far as the four neighbours allow without ringing. a pixel that differs from all four is noise, and is left as it is
 {let n0=tl(px(uv+vec2f(0.,-e.y)));let n1=tl(px(uv+vec2f(-e.x,0.)));let n2=tl(px(uv+vec2f(e.x,0.)));let n3=tl(px(uv+vec2f(0.,e.y)));let l0=tl(m);let mn=min(min(n0,n1),min(n2,n3));let mx=max(max(n0,n1),max(n2,n3));let lb=max(-.1875,min(max(-mn/max(4.*mx,1e-4),(1.-mx)/min(4.*mn-4.,-1e-4)),0.))*F.shw.w*crisp*(1.-.85*smoothstep(.42,.90,abs(.25*(n0+n1+n2+n3)-l0)/max(max(mx,l0)-min(mn,l0),1e-4)));let ql=min(mn,l0);let qh=max(mx,l0);let l1=clamp((lb*(n0+n1+n2+n3)+l0)/(4.*lb+1.),max(ql-.12*(qh-ql),0.),min(qh+.12*(qh-ql),.995));c*=clamp((l1/(1.-l1))/max(l0/(1.-l0),1e-5),.5,2.);}
 let bl=textureSampleLevel(b,s,uv,0.).rgb;c=mix(c,bl,F.ex.y);
 // star rays and glare when the sun is in view
 let q=(uv-o.sn.xy)*vec2f(as_,1.);let l=length(q);let an=atan2(q.y,q.x);let E=F.sunE.rgb;if(o.sn.z>0.){// rays run out to a point, some long, some short. they stand out most while something covers part of the disc
  let ak=round((an+.31)*2.5464791);let da=an+.31-ak/2.5464791;let hr=fract(sin((ak+7.)*12.9898)*43758.5453);let ln=mix(.10,.27,hr*hr)*(1.+.25*sin(an*2.+1.));let st=exp(-pow(l*sin(da)/(.0021+.0034*exp(-l*30.)),2.))*pow(max(1.-l/ln,0.),1.6);let half_=4.*o.sn.z*(1.-o.sn.z);let vz=pow(o.sn.z,.92);let Ew=mix(E,vec3f(lum(E)),.62);c+=Ew*vz*(st*(.15+.58*half_)+.0085/(1.+l*l*130.))+Ew*o.core*(6.*exp(-l*l*1480.)+1.1/pow(1.+l*l*278.,2.1)); // the disc, and round it glare that thins out without an end. a rim would make a ball of it
  var gh=vec3f(0.);
  // specks on the front glass, far out of focus: they stay where they are in the picture and light up as the sun comes near them
  for(var i=0;i<6;i++){let k=array<vec3f,6>(vec3f(.085,.120,.026),vec3f(.196,.352,.016),vec3f(.405,.062,.013),vec3f(.560,.245,.020),vec3f(.300,.205,.010),vec3f(.745,.130,.023))[i];let d_=length((uv-k.xy)*vec2f(as_,1.));if(d_<k.z){let far_=length((k.xy-o.sn.xy)*vec2f(as_,1.));gh+=vec3f(1.,.90,.74)*smoothstep(k.z,k.z*.84,d_)*(.55+.45*smoothstep(k.z*.35,k.z*.9,d_))*.0105*exp(-far_*3.4);}}
  c+=E*gh*vz;}
 // the way a camera develops a scene: shade is lifted and sky held back a little by their own surroundings
 let wd=textureSampleLevel(lo,s,uv,0.).rgb;let la=lum(wd)*.313*F.cam.w*o.sn.w;c*=clamp(pow(max(la,.01)/.24,-F.camP.w*.0062*mix(.72,.42,o.sn.z)),.75,1.45);
 // one white balance for what is near in sun, one for what is near in shade, one for the distance. which of them holds is read from the light round about, never from the paint of the single dot, or a yellow line in shade turns blue
 // where a near twig streaks across the sea, most of what shows is sea (the picture's fourth value past 1), whatever the depth says
 let zc_=zl(vec2i(uv*F.res.xy));let hue=(wd.b-wd.r)/max(max(wd.b,wd.r),1e-5);let near_=smoothstep(120.,45.,zc_)*(1.-select(0.,clamp(textureSampleLevel(a,s,uv,0.).a*1.5-1.5,0.,1.),F.rush.x>1.1));let shd=near_*smoothstep(-.45,.05,hue);
 c*=F.cam.w*o.sn.w*1.05*mix(1.,.84,o.sn.z)*(1.-.26*pow(r2/.95,1.35));
 // far away: blue air over sea and hills. what is blue already takes less of it, the sky all
 let sk=smoothstep(2000.,9000.,zc_);let cool=smoothstep(.30,-.10,(c.b-c.r)/max(c.b,1e-5));let tf=mix(vec3f(.97,1.,1.06),vec3f(.79,1.,1.35),smoothstep(.015,.30,lum(c))*mix(mix(.35,1.,cool),1.12,sk));
 c*=mix(tf,mix(vec3f(.925,1.,1.13),vec3f(1.045,1.,.96),shd),near_)*(1.+.10*shd);
 // contrast of a finished film: below middle grey everything falls faster, so that shade is dark and paint is rich
 {let lc=vec3f(lum(c));c=c*pow(min(mix(c,lc,.6)/.36,vec3f(1.)),vec3f(mix(.23,.19,o.sn.z)));}
 let cl=c;var g=aces(c*1.06);
 let y=lum(g);let co=clamp((g.b-g.r)/(g.b+.001),0.,1.);let wb=(sk+.4*(1.-sk)*(1.-near_))*smoothstep(.02,.22,co); // open blue sky, and less so the sea under it, is a full blue without violet. white haze round the sun is not touched
 g=max(vec3f(y)+(g-y)*mix(.80,1.10,smoothstep(.004,.12,y))*mix(1.,.74,smoothstep(.60,.97,y))*(1.-.30*smoothstep(.35,.85,co)*(1.-.75*sk)+.10*sk)*(1.+.45*wb),vec3f(0.));
 g*=vec3f(1.-co*(.12*(1.-near_)+.25*wb),1.+.02*co*(1.-near_),1.);
 let nz=wn(o.p.xy,F.t.w)+wn(o.p.xy+71.,F.t.w)-1.;g+=nz*.013*(1.-.6*y)*sqrt(y+.02);
 // a screen that can go past white (up to so many times): what was brighter than the film can hold gets its light back, the sun most, a wet glint a little
 let pk=abs(F.pR.w);if(pk>1.){g*=1.+(pk-1.)*(1.-exp(-max(lum(cl)-1.1,0.)/7.));if(F.pR.w<0.){g*=.28;}}
 var out=select(1.055*pow(max(g,vec3f(0.)),vec3f(1./2.4))-.055,g*12.92,g<vec3f(.0031308));
 return vec4f(out,1.);}`;

export const FX=/*wgsl*/`${WIDE}
@group(1) @binding(0) var dep:texture_depth_2d;@group(1) @binding(1) var vol:texture_2d<f32>;@group(1) @binding(2) var vlT:texture_2d<f32>;@group(1) @binding(3) var aoT:texture_2d<f32>;
// sunlight caught by the haze: walk along each line of sight and ask the shadow map which stretches are lit. drawn at quarter size
struct SO{@builtin(position) p:vec4f,@location(0) q:vec2f};
@vertex fn vsV(@builtin(vertex_index) i:u32)->SO{var o:SO;o.q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.);o.p=vec4f(o.q,0.,1.);return o;}
fn lz(p:vec2i)->f32{return .05/max(textureLoad(dep,clamp(p,vec2i(0),vec2i(F.res.xy)-1),0),1e-6);} // sky counts as 50 km, which a half float still holds
@fragment fn fsV(o:SO)->@location(0) vec4f{let d0=F.cF.xyz+F.cR.xyz*o.q.x+F.cU.xyz*o.q.y;let l=length(d0);let dir=d0/l;let z=lz(vec2i(o.p.xy*4.));let tm=min(z*l,130.);let c=dot(dir,F.sun.xyz);let g=.74;let ph=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)/(4.*PI)+.02;var s=0.;let j=noiseT(o.p.xy);const n=14;
 for(var i=0;i<n;i++){let t=(f32(i)+j)/f32(n);let d=tm*t*t;let P=F.cam.xyz+dir*d;let q=F.sunW*vec4f(P,1.);var v=1.;if(max(abs(q.x),abs(q.y))<.985&&q.z>0.&&q.z<1.){v=textureSampleCompareLevel(shW,sC,q.xy*vec2f(.5,-.5)+.5,q.z-.001);}s+=v*2.*t*exp(-d*.004-max(P.z-F.cam.z-6.,0.)*.03);}
 // close round the sun it glows; a hand's breadth away the air of the near hundred metres is clear, or trunks and shaded crowns go flat. dry haze scatters nearly white
 let gl=mix(.36,1.,smoothstep(.93,.996,c));
 return vec4f(mix(F.sunE.rgb,dot(F.sunE.rgb,vec3f(.2126,.7152,.0722))*vec3f(1.05,1.,.90),.25)*ph*gl*F.siz.w*s*tm/f32(n),z);}
@fragment fn fsU(o:SO)->@location(0) vec4f{let z=lz(vec2i(o.p.xy));let q=o.p.xy*.25-.5;let b=vec2i(floor(q));let f=fract(q);let mx=vec2i(textureDimensions(vol))-1;var c=vec3f(0.);var w=1e-5;for(var i=0;i<4;i++){let k=vec2i(i&1,i>>1);let t=textureLoad(vol,clamp(b+k,vec2i(0),mx),0);let a=mix(1.-f,f,vec2f(k));let e=(a.x*a.y+.01)/(.04+abs(t.a-z)/max(z,.1));c+=t.rgb*e;w+=e;}return vec4f(c/w,0.);}
// shade in corners and under things, found from the depth picture: how much each point's surroundings stand above its own surface. drawn at half size
fn vp(p:vec2f,z:f32,tv:vec2f)->vec3f{let n=(p*F.res.zw*2.-1.)*vec2f(1.,-1.);return vec3f(n*tv*z,z);}
@fragment fn fsA(o:SO)->@location(0) vec4f{let p=vec2i(o.p.xy)*2;let z=lz(p);if(z>1500.){return vec4f(1.,z,0.,1.);}let tv=vec2f(length(F.cR.xyz),length(F.cU.xyz));let f=vec2f(p)+.5;let P=vp(f,z,tv);
 let l=vp(f+vec2f(-2.,0.),lz(p+vec2i(-2,0)),tv);let r=vp(f+vec2f(2.,0.),lz(p+vec2i(2,0)),tv);let u=vp(f+vec2f(0.,-2.),lz(p+vec2i(0,-2)),tv);let d=vp(f+vec2f(0.,2.),lz(p+vec2i(0,2)),tv);
 let dx=select(P-l,r-P,abs(r.z-z)<abs(l.z-z));let dy=select(P-u,d-P,abs(d.z-z)<abs(u.z-z));var N=normalize(cross(dy,dx));if(N.z>0.){N=-N;}
 let R=clamp(.38+.045*z,.4,6.);let rp=min(R/(z*tv.x)*F.res.x*.5,190.);if(rp<2.){return vec4f(1.,z,0.,1.);}let Rw=rp*2.*z*tv.x*F.res.z;let j=noiseT(o.p.xy)*6.2831853;let j2=fract(noiseT(o.p.xy+31.)*1.618);var s=0.;const n=14;
 for(var i=0;i<n;i++){let k=(f32(i)+j2)/f32(n);let a=j+f32(i)*2.3999632;let q=f+vec2f(cos(a),sin(a))*rp*pow(k,1.35);if(any(q<vec2f(0.))||any(q>=F.res.xy)){continue;}let v=vp(q,lz(vec2i(q)),tv)-P;let vv=dot(v,v);let h=dot(v,N)-.0025*z-.006;let w=max(1.-vv/(Rw*Rw),0.);s+=w*w*max(h,0.)/sqrt(vv+1e-6);}
 return vec4f(pow(sat(1.-s*2.6/f32(n)),1.25),z,0.,1.);}
@fragment fn fsB(o:SO)->@location(0) vec4f{let sh=textureLoad(vlT,vec2i(o.p.xy),0).w;if(sh<=.01){return vec4f(1.);}let z=lz(vec2i(o.p.xy));let q=o.p.xy*.5-.5;let b=vec2i(floor(q+.5));let mx=vec2i(textureDimensions(aoT))-1;var c=0.;var w=1e-5;
 for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let t=textureLoad(aoT,clamp(b+vec2i(x,y),vec2i(0),mx),0);let e=1./(.02+abs(t.y-z)/z);c+=t.x*e;w+=e;}}let a=c/w;if(F.dbg.x==5.){return vec4f(vec3f(a),1.);}return vec4f(vec3f(1.-sh*(1.-a))*mix(vec3f(1.),vec3f(1.03,1.,.96),sh*(1.-a)),1.);}
struct PO{@builtin(position) p:vec4f,@location(0) q:vec2f,@location(1) @interpolate(flat) k:vec4f,@location(2) @interpolate(flat) l:vec4f,@location(3) w:vec3f,@location(4) @interpolate(flat) r:f32,@location(5) @interpolate(flat) s:vec2f,@location(6) h:vec3f};
@vertex fn vsP(@builtin(vertex_index) i:u32,@location(0) p:vec4f,@location(1) v:vec4f,@location(2) k:vec4f)->PO{let q=vec2f(f32((0x32u>>i)&1u),f32((0x2cu>>i)&1u))*2.-1.;let V=normalize(F.cam.xyz-p.xyz);let a=v.xyz-V*dot(v.xyz,V);let la=length(a);let X=select(normalize(F.cR.xyz),a/max(la,1e-6),la>1e-4);let Y=cross(V,X);let dust_=k.w>.2&&k.w<1.5;let hl=select(p.w+la*.5,p.w*1.12+min(la*.5,p.w*.45),dust_);var o:PO;let W=p.xyz+X*q.x*hl+Y*q.y*p.w;o.p=F.vp*vec4f(W,1.);o.h=o.p.xyw;o.q=q;o.k=k;o.r=hl/p.w;o.w=W;o.s=vec2f(dot(F.sun.xyz,X),dot(F.sun.xyz,Y));
 let dn=distance(F.cam.xyz,p.xyz);let c=dot(-V,F.sun.xyz);let g=.62;let ph=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)/(4.*PI)+.05;near_(F.brd.x,.5);let vis=shadowW(p.xyz,vec3f(0.,0.,1.),fract(k.y*7.),4,1.)*mix(.22,1.,shadowR(p.xyz,vec3f(0.,0.,1.),vec2f(k.y*64.,k.x*640.)).x)*carS(p.xyz);let mt=k.x>1.5&&k.x<2.5;o.l=vec4f(vec3f(.80,.77,.73)*(F.sunE.rgb*select(ph,(ph-.05)*.7*smoothstep(.86,.985,c),mt)*vis+env(vec3f(0.,0.,1.),0)*select(.55,0.,mt)),v.w*smoothstep(select(.35,1.8,mt),select(1.4,5.5,mt),dn)*min(1.,2.2*p.w/hl+.18)*select(1.,smoothstep(3.,9.,la/p.w),k.x>.5));
 if(F.bod[0].w>0.&&k.x<.5&&k.w<1.5){let b=(F.bod[0].xyz+F.bod[1].xyz)*.5-F.cam.xyz;let L=length(b);let u=b/L;let c_=p.xyz-F.cam.xyz;let al=dot(c_,u);o.l.w*=1.-.72*smoothstep(1.3,.5,length(c_-u*al))*smoothstep(L+.5,L-.1,al);} // dust never hides whoever fell
 if(k.w>.5){o.l=vec4f(o.l.rgb*vec3f(.88,.76,.63),o.l.w*mix(.25,1.,smoothstep(1.2,3.6,dn)));}if(k.w>1.5){let h=fract(k.y*37.);let al=select(mix(vec3f(.16,.115,.078),vec3f(.34,.29,.235),h*h),mix(vec3f(.37,.285,.135),vec3f(.17,.165,.070),h),k.w>2.5);o.l=vec4f(al*(F.sunE.rgb*vis*select(.115,.19,k.w>2.5)+env(vec3f(0.,0.,1.),0)*.7),smoothstep(.25,.6,dn)*min(1.,2.2*p.w/hl+.18)*smoothstep(1.,.85,k.z));}
 return o;}
@fragment fn fsP(o:PO)->@location(0) vec4f{let fw_=length(fwidth(o.q))*.7;if(o.k.x>.5){let a=(1.-smoothstep(.5,1.,abs(o.q.y)))*(1.-abs(o.q.x))*o.l.w;return vec4f(o.l.rgb*1.6*a,0.);}
 // a clod is an uneven lump, a blade of grass a thin strip that turns over as it falls
 if(o.k.w>1.5){let an=o.k.y*40.+o.k.z*(o.k.y-.5)*26.;let e=vec2f(o.q.x,o.q.y);let q=vec2f(e.x*cos(an)-e.y*sin(an),e.x*sin(an)+e.y*cos(an));
  if(o.k.w>2.5){let e_=max(fw_,.012);let w=(.018+.040*abs(sin(an*1.7)))*(1.-.80*sat(q.x*.5+.5));let bow=(o.k.y-.5)*1.1;let a=smoothstep(1.,.93,abs(q.x))*(1.-smoothstep(max(w-e_*.5,0.),w+e_,abs(q.y+bow*q.x*q.x-bow*.4)))*min(1.,(w+.4*e_)/e_)*o.l.w;return vec4f(o.l.rgb*(.62+.65*fract(o.k.y*13.))*(.8+.3*q.x)*a,a);}
  let r=length(q)*(1.+.45*(fb2(q*1.7+o.k.y*91.)-.5));let a=smoothstep(.92,.74,r)*o.l.w;return vec4f(o.l.rgb*(.75+.5*fb2(q*3.+o.k.y*17.))*a,a);}
 // a puff: soft all round, a little uneven inside, and it melts into whatever it touches
 let x=max(abs(o.q.x)*o.r-(o.r-1.),0.);let r=length(vec2f(x,o.q.y));let uv=vec2f(o.q.x*o.r*.55,o.q.y);let n=fb2(uv*1.15+o.k.y*61.);var a=pow(sat(1.-r*r),1.5)*mix(.45,1.25,n)*o.l.w;var lit=1.;
 // dry earth hangs in torn shreds: wisps eat into the edge, more and more as it thins out
 if(o.k.w>.2){let R_=rot2(o.k.y*47.+o.k.z*(o.k.y-.5)*1.6);let v=R_*(o.q*vec2f(min(o.r,1.6),1.)*.8);let w=vec2f(fb2(v*1.2+o.k.y*61.),fb2(v*1.4+o.k.y*17.+9.))-.5;let m=fb2(v*2.2+w*2.6+o.k.y*37.);let rr=length(o.q)*(1.+1.1*w.x+.5*w.y);let e=sat(1.-rr*rr)*1.25*smoothstep(1.,.72,length(o.q))-(1.-m)*mix(.72,1.12,o.k.z);a=smoothstep(.0,.72,e)*mix(.55,1.35,fb2(v*5.3+w*3.+o.k.y*7.))*o.l.w; // a round cloud, turned by chance and eaten into from its edge: as a capsule along the slide it had straight sides
  // the side toward the sun is bright, what lies behind thick dust stays darker
  let ms=fb2((v+R_*o.s*.30)*2.2+w*2.6+o.k.y*37.);lit=clamp(1.+2.1*(m-ms)+.35*dot(o.q,o.s),.42,1.7);}
 // it thins out toward the road by its height above it: by depth alone the road cut it off in a straight line
 let z=.05/max(textureLoad(dep,vec2i((o.h.xy/o.h.z*vec2f(.5,-.5)+.5)*F.res.xy),0),1e-6);let m=.05/max(o.p.z,1e-6);let up=abs(normalize(F.cam.xyz-o.w).z);a*=select(sat((z-m)/.20+.10),smoothstep(0.,1.,(z-m)*(up+.10)/.15+.04),o.k.w>.2);return vec4f(o.l.rgb*lit*a,a);}
struct WO{@builtin(position) p:vec4f,@location(0) s:f32,@location(1) k:vec3f};
// a wire is a strip a little wider than itself: how much of each pixel it covers is worked out from its true width, and from how far it moved while the shutter was open
@vertex fn vsW(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) a:vec4f)->WO{var o:WO;let e=F.cam.xyz-p;let A=F.vpN*vec4f(p,1.);let B=F.vpP*vec4f(p,1.);let C=F.vpN*vec4f(p+n*.3,1.);let u=max(A.w,.05)*F.cR.w;var m=0.;
 if(A.w>.3&&B.w>.3&&C.w>.3){let d=(A.xy/A.w-B.xy/B.w)*F.res.xy*.5*F.t.z;let t=(C.xy/C.w-A.xy/A.w)*F.res.xy;m=min(abs(d.x*t.y-d.y*t.x)/max(length(t),1e-4),60.);}
 let h=abs(a.w)/u;let H=max(max(h,m*.5),.42);let W=H+1.5;o.p=F.vpN*vec4f(p+normalize(cross(n,e))*sign(a.w)*W*u,1.);o.s=sign(a.w)*W;o.k=vec3f(H,min(h/H,1.)*exp(-length(e)*.0025),0.);return o;}
// for how much of the moment a wire was in sight. what stands before it hides it, and what streaks past before it only while it was there: asked dot by dot, every gap between two leaves would leave a black dot on the streaks.
// first the longest streak of anything in front round about, then along that how often something was in front
fn clear_(p:vec2f,z:f32)->f32{let mx=vec2i(F.res.xy)-1;let sp=F.t.z*wide_(p*F.res.zw);let hid=textureLoad(dep,clamp(vec2i(p),vec2i(0),mx),0)>=z;var m=vec2f(0.);var l=9.;
 for(var i=0;i<13;i++){let a=f32(i)*2.4;let q=clamp(vec2i(p+vec2f(cos(a),sin(a))*3.8*sqrt(f32(i))),vec2i(0),mx);if(textureLoad(dep,q,0)>=z){let v=textureLoad(vlT,q,0);let d=v.xy*v.z*F.res.xy*sp;if(dot(d,d)>l){l=dot(d,d);m=d;}}}
 if(l<=9.){return select(1.,0.,hid);}
 m*=min(1.,420./sqrt(l));let j=ign(p);var c=0.;for(var i=0;i<12;i++){if(textureLoad(dep,clamp(vec2i(p+m*((f32(i)+j)/12.-.5)),vec2i(0),mx),0)<z){c+=1.;}}return c/12.;}
@fragment fn fsW(o:WO)->@location(0) vec4f{let see=clear_(o.p.xy*F.cF.w,o.p.z);if(see<.02){discard;}let s=abs(o.s);
 // soft over a dot and a half to each side, and even in the brightness the eye sees: cut off hard, or shared out in light, a thin line before a bright sky turns into a row of beads that crawls
 let c=smoothstep(-1.5,1.5,o.k.x-s)-smoothstep(-1.5,1.5,-o.k.x-s);let d=1.-.68*see*min(c*o.k.y*min(1.4/min(2.*o.k.x,1.4),1.6),1.);return vec4f(vec3f(pow(d,2.2)),1.);}
struct MO{@builtin(position) p:vec4f,@location(0) q:vec2f,@location(1) a:f32,@location(2) w:vec3f,@location(3) @interpolate(flat) b:vec3f};
@vertex fn vsM(@builtin(vertex_index) i:u32,@location(0) a:vec4f,@location(1) b:vec4f)->MO{let q=vec2f(f32((0x32u>>i)&1u),f32((0x2cu>>i)&1u)*2.-1.);let d=normalize(b.xyz-a.xyz);let s=normalize(vec3f(d.y,-d.x,0.));let bo=max(a.w,b.w)>1.5;let P=mix(a.xyz,b.xyz,q.x)+s*q.y*select(.031,.088,bo)+vec3f(0.,0.,.004);var o:MO;o.p=F.vp*vec4f(P,1.);o.p.z*=1.0006;o.q=q;o.a=mix(a.w-select(0.,2.,a.w>1.5),b.w-select(0.,2.,b.w>1.5),q.x);o.w=P;o.b=vec3f(select(0.,1.,bo),d.xy);return o;}
@fragment fn fsM(o:MO)->@location(0) vec4f{
 // a body that slides rubs the road pale in threads: cloth, dust and skin
 if(o.b.x>.5){let al=dot(o.w.xy,o.b.yz);let ac=dot(o.w.xy,vec2f(o.b.z,-o.b.y));let th=smoothstep(.40,.74,vn2(vec2f(ac*95.,al*1.1)))*.75+smoothstep(.45,.70,vn2(vec2f(ac*38.+9.,al*.6)))*.6;let k=sat(o.a*smoothstep(1.,.45,abs(o.q.y))*(.16+th)*(.55+.75*vn2(o.w.xy*9.)))*smoothstep(60.,14.,distance(F.cam.xyz,o.w));return vec4f(mix(vec3f(1.),vec3f(2.10,2.02,1.88),k),1.);}
 let e=smoothstep(1.,.55,abs(o.q.y));let g=(.50+.55*vn2(vec2f(o.q.y*4.3+7.,3.)))*(.70+.45*vn2(o.w.xy*2.3));let k=sat(o.a*e*g)*smoothstep(60.,14.,distance(F.cam.xyz,o.w));return vec4f(mix(vec3f(1.),vec3f(1.62,1.58,1.50),k),1.);}`;
