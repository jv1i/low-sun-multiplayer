// Blends the rider's clips. Every bone keeps to its own joint: turns are mixed from bone to bone and the places follow from them, so that arms and fingers keep their length halfway between two poses that have little in common.
const side=k=>{const s=n=>n+'_'+k,o={[s('clavicle')]:'spine_03',[s('upperarm')]:s('clavicle'),[s('upperarm_twist')]:s('upperarm'),[s('lowerarm')]:s('upperarm'),[s('lowerarm_twist1')]:s('lowerarm'),[s('lowerarm_twist2')]:s('lowerarm'),[s('hand')]:s('lowerarm'),[s('thigh')]:'pelvis',[s('calf')]:s('thigh'),[s('foot')]:'deck',[s('ball')]:s('foot')};
  for(const f of['index','middle','ring','pinky','thumb'])for(const i of[1,2,3])o[f+'_0'+i+'_'+k]=i>1?f+'_0'+(i-1)+'_'+k:s('hand');return o};
// what hangs from what. the feet go with the board
export const HANGS={spine_01:'pelvis',spine_02:'spine_01',spine_03:'spine_02',neck_01:'spine_03',head:'neck_01',...side('l'),...side('r'),wheel_fl:'deck',wheel_fr:'deck',wheel_bl:'deck',wheel_br:'deck'};
// joints of the left side that the rider's file does not name, at rest, in metres (build/joints.mjs finds them). the right side is their mirror image
const LEFT={clavicle:[0.0229,-0.0231,1.4163],upperarm_twist:[0.2797,-0.0169,1.2934],lowerarm_twist1:[0.4154,-0.0619,1.1438],lowerarm_twist2:[0.4436,-0.102,1.1169],ball:[0.1947,-0.1502,0.0201],index_01:[0.541,-0.2985,1.0125],index_02:[0.5443,-0.3205,0.9979],index_03:[0.5438,-0.3381,0.9817],middle_01:[0.5569,-0.2821,1.0014],middle_02:[0.5646,-0.3038,0.9755],middle_03:[0.5673,-0.3222,0.9543],ring_01:[0.5658,-0.2626,0.992],ring_02:[0.5748,-0.2795,0.9681],ring_03:[0.5796,-0.2925,0.9467],pinky_01:[0.5672,-0.2427,0.9823],pinky_02:[0.5729,-0.2528,0.9636],pinky_03:[0.575,-0.2581,0.9487],thumb_01:[0.5134,-0.2458,1.0448],thumb_02:[0.4921,-0.2677,1.0368],thumb_03:[0.4793,-0.3004,1.0237]};
export class Skeleton{
  // names: the bones in their order, known: joints the file names, wheels: name and centre of each wheel
  constructor(names,known,wheels){const at=n=>known[n]||wheels[n]||(n.endsWith('_l')&&LEFT[n.slice(0,-2)])||(n.endsWith('_r')&&LEFT[n.slice(0,-2)]?.map((x,i)=>i?x:-x))||[0,0,0],n=this.n=names.length;
    this.up=names.map(b=>HANGS[b]?names.indexOf(HANGS[b]):-1);this.J=names.map(at);this.free=names.map(b=>!HANGS[b]||/^(foot|wheel)/.test(b)); // free: its place is mixed as well, seen from the board
    const done=new Set([-1]);this.order=[];while(this.order.length<n)for(let b=0;b<n;b++)if(!done.has(b)&&done.has(this.up[b])){done.add(b);this.order.push(b)}
    this.legs=['l','r'].map(k=>{const b=n=>names.indexOf(n+'_'+k),J=n=>this.J[b(n)];return{hip:b('thigh'),knee:b('calf'),foot:b('foot'),S:J('thigh'),E:J('calf'),W:J('foot')}});this.one=new Float64Array(n*7);this.sum=new Float64Array(n*7)}
  // list: [{clip frame before, share of the next one, weight}], bq and bt the clips' turns and places. out: turn and place of each bone, seven numbers each
  mix(list,bq,bt,out){const{n,up,J,free,order,one,sum}=this;sum.fill(0);let W=0;
    for(const{i,f,w}of list){W+=w;for(let b=0;b<n;b++){const a=(i*n+b)*4,c=a+n*4,g=(i*n+b)*3,h=g+n*3,o=b*7,s=bq[a]*bq[c]+bq[a+1]*bq[c+1]+bq[a+2]*bq[c+2]+bq[a+3]*bq[c+3]<0?-f:f;let l=0;for(let k=0;k<4;k++){const x=one[o+k]=bq[a+k]*(1-f)+bq[c+k]*s;l+=x*x}l=1/Math.sqrt(l);for(let k=0;k<4;k++)one[o+k]*=l;for(let k=0;k<3;k++)one[o+4+k]=bt[g+k]*(1-f)+bt[h+k]*f}
      if(list.length===1){out.set(one);return out}
      for(let b=0;b<n;b++){const o=b*7,p=up[b]*7;let q=one.subarray(o,o+4),x=null;if(free[b])x=put(one,o,J[b]);if(p>=0){const r=[one[p],-one[p+1],-one[p+2],-one[p+3]];q=qm(r,q);if(x)x=rot(r,[x[0]-one[p+4],x[1]-one[p+5],x[2]-one[p+6]])}
        const s=q[0]*sum[o]+q[1]*sum[o+1]+q[2]*sum[o+2]+q[3]*sum[o+3]<0?-w:w;for(let k=0;k<4;k++)sum[o+k]+=s*q[k];if(x)for(let k=0;k<3;k++)sum[o+4+k]+=w*x[k]}}
    for(const b of order){const o=b*7,p=up[b]*7,l=1/Math.hypot(sum[o],sum[o+1],sum[o+2],sum[o+3]);let q=[sum[o]*l,sum[o+1]*l,sum[o+2]*l,sum[o+3]*l],x=free[b]?[sum[o+4]/W,sum[o+5]/W,sum[o+6]/W]:J[b];if(p>=0){x=put(out,p,x);q=qm(out.subarray(p,p+4),q)}set(out,o,q,J[b],x)}
    // the hips and the feet are where they are: the knees bend to suit
    for(const g of this.legs){const S=put(out,g.hip*7,g.S),W=put(out,g.foot*7,g.W),E=put(out,g.hip*7,g.E),A=len(sub(g.E,g.S)),B=len(sub(g.W,g.E)),v=sub(W,S),d=len(v),n=v.map(x=>x/d),D=Math.min(d,A+B-.0015),c=Math.max(-1,Math.min(1,(A*A+D*D-B*B)/(2*A*D))),h=sub(E,S),k=dot(h,n),e=h.map((x,i)=>x-n[i]*k),l=len(e)||1,E1=S.map((x,i)=>x+n[i]*A*c+e[i]/l*A*Math.sqrt(1-c*c));
      const T=(b,P,Q,R)=>{const q=[...out.subarray(b*7,b*7+4)];set(out,b*7,qm(arc(unit(sub(put(out,b*7,Q),put(out,b*7,P))),unit(sub(R,P===g.S?S:E1))),q),P,P===g.S?S:E1)};T(g.hip,g.S,g.E,E1);T(g.knee,g.E,g.W,W)}
    return out}
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const l=1/len(a);return[a[0]*l,a[1]*l,a[2]*l]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const qm=(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
const rot=(q,a)=>{const u=cross([q[1],q[2],q[3]],a).map(x=>2*x),v=cross([q[1],q[2],q[3]],u);return[a[0]+q[0]*u[0]+v[0],a[1]+q[0]*u[1]+v[1],a[2]+q[0]*u[2]+v[2]]};
const arc=(a,b)=>{const c=cross(a,b),w=1+dot(a,b),l=1/Math.hypot(w,...c);return[w*l,c[0]*l,c[1]*l,c[2]*l]};
const put=(m,o,a)=>{const r=rot([m[o],m[o+1],m[o+2],m[o+3]],a);return[r[0]+m[o+4],r[1]+m[o+5],r[2]+m[o+6]]}; // where a point of the bone is
const set=(m,o,q,J,x)=>{const r=rot(q,J);m[o]=q[0];m[o+1]=q[1];m[o+2]=q[2];m[o+3]=q[3];m[o+4]=x[0]-r[0];m[o+5]=x[1]-r[1];m[o+6]=x[2]-r[2]}; // turn a bone and put its joint in a place
